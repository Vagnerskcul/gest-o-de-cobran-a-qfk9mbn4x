import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { TABLE_CONFIG, mapRecord, enrichDebitos } from './mappers.ts'

const BATCH_SIZE = 50
const BRIDGE_API_URL =
  Deno.env.get('BRIDGE_API_URL') || 'https://api.v3rconsultoria.com.br/obter-debitos'

function jsonResponse(data: any, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders },
  })
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  try {
    const body = await req.json()
    const tabela = (body.tabela || 'DEBITOSMESV').toUpperCase()
    const offset = Number(body.offset ?? 0)
    const limit = Number(body.limit ?? BATCH_SIZE)
    const reset = Boolean(body.reset ?? false)

    const config = TABLE_CONFIG[tabela]
    if (!config) {
      return jsonResponse(
        {
          success: false,
          message: `Tabela inválida: ${tabela}`,
          batch_processed: 0,
          total_records: 0,
          batch_offset: offset,
          has_more: false,
          reset_performed: false,
          error: 'Invalid table',
        },
        400,
      )
    }

    const bridgeKey = Deno.env.get('BRIDGE_API_KEY')
    if (!bridgeKey) {
      return jsonResponse(
        {
          success: false,
          message: 'BRIDGE_API_KEY não configurado no servidor',
          batch_processed: 0,
          total_records: 0,
          batch_offset: offset,
          has_more: false,
          reset_performed: false,
          error: 'Missing API key',
        },
        500,
      )
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    let resetPerformed = false

    if (reset) {
      const { error: resetError } = await supabase.rpc('reset_debt_data')
      if (resetError) {
        console.error('[reset_debt_data] Error:', resetError.message)
      } else {
        resetPerformed = true
      }
    }

    const bridgeResp = await fetch(BRIDGE_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Auth-Token': bridgeKey,
      },
      body: JSON.stringify({ tabela, limit, offset }),
    })

    if (bridgeResp.status === 401) {
      return jsonResponse(
        {
          success: false,
          message: 'Não autorizado: Token do bridge inválido ou expirado',
          batch_processed: 0,
          total_records: 0,
          batch_offset: offset,
          has_more: false,
          reset_performed: resetPerformed,
          error: 'Unauthorized',
        },
        401,
      )
    }

    if (bridgeResp.status === 500) {
      return jsonResponse(
        {
          success: false,
          message: 'Erro interno no servidor do bridge',
          batch_processed: 0,
          total_records: 0,
          batch_offset: offset,
          has_more: false,
          reset_performed: resetPerformed,
          error: 'Bridge server error',
        },
        500,
      )
    }

    if (!bridgeResp.ok) {
      const errBody = await bridgeResp.text().catch(() => '')
      return jsonResponse(
        {
          success: false,
          message: `Erro no bridge: HTTP ${bridgeResp.status}`,
          batch_processed: 0,
          total_records: 0,
          batch_offset: offset,
          has_more: false,
          reset_performed: resetPerformed,
          error: errBody || `HTTP ${bridgeResp.status}`,
        },
        502,
      )
    }

    const bridgeData = await bridgeResp.json()
    const records: any[] = bridgeData.data ?? bridgeData.rows ?? []
    const totalRecords: number = bridgeData.total ?? records.length

    if (!Array.isArray(records) || records.length === 0) {
      return jsonResponse({
        success: true,
        message: 'Nenhum registro encontrado. Sincronização concluída.',
        batch_processed: 0,
        total_records: totalRecords,
        batch_offset: offset,
        has_more: false,
        reset_performed: resetPerformed,
      })
    }

    let mappedRecords = records.map((r: any) => mapRecord(r, config.fieldMap))

    if (tabela === 'DEBITOSMESV') {
      mappedRecords = await enrichDebitos(supabase, mappedRecords, records)

      const guiaIds = new Set<number>()
      mappedRecords.forEach((r: any) => {
        if (r.IdGuia !== undefined && r.IdGuia !== null) {
          guiaIds.add(Number(r.IdGuia))
        }
      })

      if (guiaIds.size > 0) {
        const guiasData = Array.from(guiaIds).map((id) => ({ IdGuia: id }))
        const { error: guiasError } = await supabase
          .from('Guias')
          .upsert(guiasData, { onConflict: 'IdGuia' })
        if (guiasError) {
          console.error('[Guias] Upsert error:', guiasError.message)
        }
      }
    }

    let processedCount = 0

    const { error: upsertError } = await supabase
      .from(config.target)
      .upsert(mappedRecords, { onConflict: config.conflictColumn })

    if (upsertError) {
      console.error(`[${tabela}] Batch upsert error:`, upsertError.message)
      for (const record of mappedRecords) {
        const { error: singleError } = await supabase
          .from(config.target)
          .upsert(record, { onConflict: config.conflictColumn })
        if (singleError) {
          console.error(
            `[${tabela}] Record error (${config.conflictColumn}=${record[config.conflictColumn]}):`,
            singleError.message,
          )
        } else {
          processedCount++
        }
      }
    } else {
      processedCount = mappedRecords.length
    }

    const hasMore = records.length >= limit

    return jsonResponse({
      success: true,
      message: `Lote processado: ${processedCount} de ${records.length} registros inseridos/atualizados`,
      batch_processed: processedCount,
      total_records: totalRecords,
      batch_offset: offset,
      has_more: hasMore,
      reset_performed: resetPerformed,
    })
  } catch (err: any) {
    console.error('Sync error:', err)
    return jsonResponse(
      {
        success: false,
        message: err.message || 'Erro interno no edge function',
        batch_processed: 0,
        total_records: 0,
        batch_offset: 0,
        has_more: false,
        reset_performed: false,
        error: err.message,
      },
      500,
    )
  }
})
