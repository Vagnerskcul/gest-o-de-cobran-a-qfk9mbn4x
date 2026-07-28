import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { TABLE_CONFIG, mapRecord, enrichDebitos, enrichFisicoOutros } from './mappers.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, x-supabase-client-platform, apikey, content-type',
}

const BATCH_SIZE = 100
const MAX_PAGES = 5
const MAX_RUNTIME_MS = 120000
const BRIDGE_API_URL =
  Deno.env.get('BRIDGE_API_URL') || 'https://api.v3rconsultoria.com.br/obter-dados'

function json(data: any, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders },
  })
}

async function updateProgress(sb: any, id: string, updates: Record<string, any>) {
  await sb
    .from('sync_progress')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id)
}

function parseBridgeResponse(responseText: string): { data: any; error: string | null } {
  const lower = responseText.trim().toLowerCase()
  if (lower.startsWith('<!doctype html') || lower.startsWith('<html')) {
    return {
      data: null,
      error:
        'O servidor de origem retornou HTML em vez de JSON. Possível indisponibilidade temporária.',
    }
  }
  try {
    return { data: JSON.parse(responseText), error: null }
  } catch (parseErr: any) {
    return {
      data: null,
      error: `Erro ao parsear JSON: ${parseErr.message}. Resposta (500 chars): ${responseText.slice(0, 500)}`,
    }
  }
}

async function upsertRecords(sb: any, config: any, mapped: Record<string, any>[]): Promise<number> {
  const { error: upsertErr } = await sb
    .from(config.target)
    .upsert(mapped, { onConflict: config.conflictColumn })
  if (!upsertErr) return mapped.length

  console.error('[Batch upsert error]:', upsertErr.message)
  let batchProcessed = 0
  let lastErr = upsertErr.message
  for (const rec of mapped) {
    const { error: e } = await sb
      .from(config.target)
      .upsert(rec, { onConflict: config.conflictColumn })
    if (!e) batchProcessed++
    else lastErr = e.message
  }
  if (batchProcessed === 0) throw new Error(`Erro ao inserir no banco (Batch falhou): ${lastErr}`)
  return batchProcessed
}

async function processPages(
  sb: any,
  syncId: string,
  targetTableKey: string,
  startOffset: number,
  config: any,
): Promise<Response> {
  const bridgeKey = Deno.env.get('BRIDGE_API_KEY')
  if (!bridgeKey) {
    await updateProgress(sb, syncId, {
      status: 'error',
      error_message: 'BRIDGE_API_KEY não configurado',
      completed_at: new Date().toISOString(),
    })
    return json({ success: false, syncId, message: 'BRIDGE_API_KEY não configurado' }, 500)
  }

  const startTime = Date.now()
  let currentOffset = startOffset
  let processedThisInvocation = 0

  const { data: syncData } = await sb.from('sync_progress').select('*').eq('id', syncId).single()
  let cumulativeProcessed = Number(syncData?.processed_records ?? 0)
  let totalCount = Number(syncData?.total_records ?? 0)

  for (let page = 0; page < MAX_PAGES; page++) {
    if (Date.now() - startTime >= MAX_RUNTIME_MS) break

    const { data: cancelCheck } = await sb
      .from('sync_progress')
      .select('status')
      .eq('id', syncId)
      .single()
    if (cancelCheck?.status === 'cancelled') {
      return json({
        success: true,
        syncId,
        processed: processedThisInvocation,
        synced: cumulativeProcessed,
        next_offset: null,
        total: totalCount,
        done: true,
      })
    }

    let bridgeResp: Response
    try {
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 30000)
      bridgeResp = await fetch(BRIDGE_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Auth-Token': bridgeKey },
        body: JSON.stringify({ tabela: targetTableKey, limit: BATCH_SIZE, offset: currentOffset }),
        signal: controller.signal,
      })
      clearTimeout(timeoutId)
    } catch (fetchErr: any) {
      const isTimeout = fetchErr.name === 'AbortError'
      const cleanError = isTimeout
        ? 'Timeout: A API ponte demorou mais de 30 segundos.'
        : `Erro na requisição Bridge: ${fetchErr.message}`
      await updateProgress(sb, syncId, { status: 'error', error_message: cleanError })
      return json(
        {
          success: false,
          syncId,
          message: cleanError,
          error: cleanError,
          processed: processedThisInvocation,
          synced: cumulativeProcessed,
          next_offset: currentOffset,
          total: totalCount,
          done: false,
        },
        502,
      )
    }

    if (!bridgeResp.ok) {
      const errBody = await bridgeResp.text().catch(() => '')
      const isHtml =
        errBody.trim().toLowerCase().startsWith('<!doctype html') ||
        errBody.trim().toLowerCase().startsWith('<html')
      const cleanError =
        bridgeResp.status === 503 || isHtml
          ? 'Bridge Temporariamente Indisponível (503).'
          : `Bridge HTTP ${bridgeResp.status}`
      await updateProgress(sb, syncId, { status: 'error', error_message: cleanError })
      return json(
        {
          success: false,
          syncId,
          message: cleanError,
          error: cleanError,
          processed: processedThisInvocation,
          synced: cumulativeProcessed,
          next_offset: currentOffset,
          total: totalCount,
          done: false,
        },
        502,
      )
    }

    const responseText = await bridgeResp.text()
    const parsed = parseBridgeResponse(responseText)
    if (parsed.error) {
      await updateProgress(sb, syncId, { status: 'error', error_message: parsed.error })
      return json(
        {
          success: false,
          syncId,
          message: parsed.error,
          error: parsed.error,
          processed: processedThisInvocation,
          synced: cumulativeProcessed,
          next_offset: currentOffset,
          total: totalCount,
          done: false,
        },
        502,
      )
    }

    const bridgeData = parsed.data
    const records: any[] = bridgeData.data ?? bridgeData.rows ?? []
    const apiTotalCount = bridgeData.total ?? 0

    if (!Array.isArray(records) || records.length === 0) {
      const finalTotal = totalCount || cumulativeProcessed
      await updateProgress(sb, syncId, {
        status: 'completed',
        total_records: finalTotal,
        processed_records: cumulativeProcessed,
        last_offset: currentOffset,
        completed_at: new Date().toISOString(),
      })
      await sb
        .from('historico_importacoes')
        .insert({
          nome_arquivo: `Sincronização Legado - ${targetTableKey}`,
          tipo_operacao: 'Sincronização',
          quantidade_registros: cumulativeProcessed,
          status_processamento: 'Concluído',
        })
      return json({
        success: true,
        syncId,
        processed: processedThisInvocation,
        synced: cumulativeProcessed,
        next_offset: null,
        total: finalTotal,
        done: true,
      })
    }

    let mapped = records.map((r: any) => mapRecord(r, config.fieldMap, config.target))

    if (config.target === 'Fisico_outros') {
      try {
        mapped = await enrichFisicoOutros(sb, mapped)
      } catch (e: any) {
        console.error('enrichFisicoOutros:', e.message)
      }
    }
    if (config.target === 'Debitos') {
      mapped = await enrichDebitos(sb, mapped, records)
      const guiaIds = new Set<number>()
      mapped.forEach((r: any) => {
        if (r.IdGuia != null) guiaIds.add(Number(r.IdGuia))
      })
      if (guiaIds.size > 0) {
        await sb.from('Guias').upsert(
          Array.from(guiaIds).map((id) => ({ IdGuia: id })),
          { onConflict: 'IdGuia' },
        )
      }
    }

    let batchProcessed: number
    try {
      batchProcessed = await upsertRecords(sb, config, mapped)
    } catch (upsertError: any) {
      await updateProgress(sb, syncId, { status: 'failed', error_message: upsertError.message })
      return json(
        {
          success: false,
          syncId,
          message: 'Erro ao inserir no banco',
          error: upsertError.message,
          processed: processedThisInvocation,
          synced: cumulativeProcessed,
          next_offset: currentOffset,
          total: totalCount,
          done: false,
        },
        500,
      )
    }

    processedThisInvocation += batchProcessed
    cumulativeProcessed += batchProcessed
    currentOffset += BATCH_SIZE
    if (apiTotalCount > 0) totalCount = apiTotalCount
    if (totalCount === 0) totalCount = cumulativeProcessed

    await updateProgress(sb, syncId, {
      processed_records: cumulativeProcessed,
      last_offset: currentOffset,
      total_records: totalCount,
    })

    if (records.length < BATCH_SIZE) {
      await updateProgress(sb, syncId, {
        status: 'completed',
        total_records: totalCount,
        processed_records: cumulativeProcessed,
        last_offset: currentOffset,
        completed_at: new Date().toISOString(),
      })
      await sb
        .from('historico_importacoes')
        .insert({
          nome_arquivo: `Sincronização Legado - ${targetTableKey}`,
          tipo_operacao: 'Sincronização',
          quantidade_registros: cumulativeProcessed,
          status_processamento: 'Concluído',
        })
      return json({
        success: true,
        syncId,
        processed: processedThisInvocation,
        synced: cumulativeProcessed,
        next_offset: null,
        total: totalCount,
        done: true,
      })
    }
  }

  return json({
    success: true,
    syncId,
    processed: processedThisInvocation,
    synced: cumulativeProcessed,
    next_offset: currentOffset,
    total: totalCount,
    done: false,
  })
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })

  try {
    const body = await req.json()
    const action = body.action || 'start'
    const sb = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    if (action === 'start') {
      const targetTable = body.target_table || 'DEBITOSMESV'
      const config = TABLE_CONFIG[targetTable]
      if (!config)
        return json({ success: false, message: `Tabela não suportada: ${targetTable}` }, 400)

      const { data: existing } = await sb
        .from('sync_progress')
        .select('*')
        .eq('status', 'processing')
        .eq('target_table', targetTable)
        .order('started_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      let syncId: string
      if (existing) {
        syncId = existing.id
        await updateProgress(sb, syncId, {
          status: 'processing',
          last_offset: 0,
          processed_records: 0,
          total_records: 0,
          error_message: null,
          completed_at: null,
          started_at: new Date().toISOString(),
        })
      } else {
        const { data: rec, error } = await sb
          .from('sync_progress')
          .insert({
            status: 'processing',
            total_records: 0,
            processed_records: 0,
            last_offset: 0,
            batch_size: BATCH_SIZE,
            target_table: targetTable,
          })
          .select()
          .single()
        if (error || !rec)
          return json(
            { success: false, message: 'Erro ao criar registro de sync', error: error?.message },
            500,
          )
        syncId = rec.id
      }

      return await processPages(sb, syncId, targetTable, 0, config)
    }

    if (action === 'process' || action === 'resume') {
      const { syncId, offset, target_table: targetTableParam } = body
      const targetTableKey = targetTableParam || 'DEBITOSMESV'
      const config = TABLE_CONFIG[targetTableKey]
      if (!config)
        return json({ success: false, message: `Tabela não suportada: ${targetTableKey}` }, 400)

      let actualSyncId = syncId
      let startOffset = Number(offset ?? 0)

      if (action === 'resume' && (!actualSyncId || startOffset === 0)) {
        if (actualSyncId) {
          const { data: rec } = await sb
            .from('sync_progress')
            .select('*')
            .eq('id', actualSyncId)
            .single()
          if (rec) startOffset = Number(rec.last_offset ?? 0)
        } else {
          const { data: rec } = await sb
            .from('sync_progress')
            .select('*')
            .in('status', ['failed', 'error', 'cancelled', 'processing'])
            .eq('target_table', targetTableKey)
            .order('started_at', { ascending: false })
            .limit(1)
            .maybeSingle()
          if (!rec)
            return json(
              { success: false, message: 'Nenhuma sincronização anterior encontrada para retomar' },
              404,
            )
          actualSyncId = rec.id
          startOffset = Number(rec.last_offset ?? 0)
        }
      }

      if (!actualSyncId)
        return json({ success: false, message: 'syncId é obrigatório para action "process"' }, 400)

      const { data: syncData } = await sb
        .from('sync_progress')
        .select('*')
        .eq('id', actualSyncId)
        .single()
      if (!syncData)
        return json({ success: false, message: 'Registro de sync não encontrado' }, 404)
      if (syncData.status === 'cancelled')
        return json({
          success: true,
          syncId: actualSyncId,
          processed: 0,
          synced: syncData.processed_records,
          next_offset: null,
          total: syncData.total_records,
          done: true,
        })

      if (syncData.status !== 'processing') {
        await updateProgress(sb, actualSyncId, {
          status: 'processing',
          error_message: null,
          completed_at: null,
        })
      }

      return await processPages(sb, actualSyncId, targetTableKey, startOffset, config)
    }

    return json({ success: false, message: 'Invalid action' }, 400)
  } catch (err: any) {
    console.error('Sync error:', err)
    return json({ success: false, message: err.message, error: err.message }, 500)
  }
})
