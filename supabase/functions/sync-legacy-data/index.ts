import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { TABLE_WHITELIST, TABLE_CONFIG, mapRecord, enrichDebitos } from './mappers.ts'

const BATCH_SIZE = 50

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
    const tabela = body.tabela?.toUpperCase()
    const offset = body.offset ?? 0
    const limit = body.limit ?? BATCH_SIZE
    const fullSync = body.fullSync ?? false

    if (!tabela || !TABLE_WHITELIST.includes(tabela)) {
      return jsonResponse(
        { error: `Tabela inválida. Permitidas: ${TABLE_WHITELIST.join(', ')}` },
        400,
      )
    }

    const bridgeUrl = Deno.env.get('BRIDGE_API_URL')
    const bridgeKey = Deno.env.get('BRIDGE_API_KEY')

    if (!bridgeUrl || !bridgeKey) {
      return jsonResponse(
        { error: 'BRIDGE_API_URL ou BRIDGE_API_KEY não configurados no servidor' },
        500,
      )
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    const config = TABLE_CONFIG[tabela]
    let currentOffset = offset
    let totalProcessed = 0
    let batchNum = 0
    let hasMore = true

    do {
      batchNum++

      const bridgeResp = await fetch(bridgeUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-auth-token': bridgeKey,
        },
        body: JSON.stringify({ tabela, limit, offset: currentOffset }),
      })

      if (bridgeResp.status === 401) {
        return jsonResponse(
          { error: 'Não autorizado: Token do bridge inválido ou expirado', code: 401 },
          401,
        )
      }
      if (bridgeResp.status === 500) {
        return jsonResponse({ error: 'Erro interno no servidor do bridge', code: 500 }, 500)
      }
      if (!bridgeResp.ok) {
        return jsonResponse(
          { error: `Erro no bridge: HTTP ${bridgeResp.status}`, code: bridgeResp.status },
          502,
        )
      }

      const bridgeData = await bridgeResp.json()
      const records = bridgeData.data ?? bridgeData.rows ?? bridgeData ?? []

      if (!Array.isArray(records) || records.length === 0) {
        hasMore = false
        break
      }

      let mappedRecords = records.map((r: any) => mapRecord(r, config.fieldMap))

      if (tabela === 'DEBITOSMESV') {
        mappedRecords = await enrichDebitos(supabase, mappedRecords, records)
      }

      const { error: upsertError } = await supabase
        .from(config.target)
        .upsert(mappedRecords, { onConflict: config.conflictColumn })

      if (upsertError) {
        console.error(`[${tabela}] Upsert error:`, upsertError.message)
      }

      totalProcessed += records.length
      currentOffset += limit
      hasMore = records.length >= limit
    } while (fullSync && hasMore)

    return jsonResponse({
      tabela,
      recordsProcessed: totalProcessed,
      hasMore,
      nextOffset: currentOffset,
      batchNum,
    })
  } catch (err: any) {
    console.error('Sync error:', err)
    return jsonResponse({ error: err.message || 'Erro interno no edge function' }, 500)
  }
})
