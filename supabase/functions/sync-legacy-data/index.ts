import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { TABLE_CONFIG, mapRecord, enrichDebitos } from './mappers.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, x-supabase-client-platform, apikey, content-type',
}

const BATCH_SIZE = 50
const MAX_DURATION_MS = 120000
const BRIDGE_API_URL =
  Deno.env.get('BRIDGE_API_URL') || 'https://api.v3rconsultoria.com.br/obter-debitos'

function json(data: any, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders },
  })
}

function selfInvoke(url: string, body: any, key: string) {
  const p = fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify(body),
  }).catch((e) => console.error('Self-invoke failed:', e))

  try {
    // @ts-ignore
    if (typeof Edge !== 'undefined' && Edge.runtime && Edge.runtime.waitUntil) {
      // @ts-ignore
      Edge.runtime.waitUntil(p)
    }
  } catch {
    /* fallback fire-and-forget */
  }
}

async function updateProgress(sb: any, id: string, updates: Record<string, any>) {
  await sb
    .from('sync_progress')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id)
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
    const selfUrl = `${Deno.env.get('SUPABASE_URL')}/functions/v1/sync-legacy-data`
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

    if (action === 'start') {
      const { data: existing } = await sb
        .from('sync_progress')
        .select('*')
        .eq('status', 'processing')
        .order('started_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (existing) {
        return json({
          success: true,
          syncId: existing.id,
          message: 'Sincronização já em andamento',
          status: existing.status,
          total_records: existing.total_records,
          processed_records: existing.processed_records,
        })
      }

      const { data: rec, error } = await sb
        .from('sync_progress')
        .insert({
          status: 'processing',
          total_records: 0,
          processed_records: 0,
          last_offset: 0,
          batch_size: BATCH_SIZE,
        })
        .select()
        .single()

      if (error || !rec)
        return json(
          { success: false, message: 'Erro ao criar registro de sync', error: error?.message },
          500,
        )

      selfInvoke(selfUrl, { action: 'process', syncId: rec.id, offset: 0 }, serviceKey)
      return json({ success: true, syncId: rec.id, message: 'Sincronização iniciada' })
    }

    if (action === 'process') {
      const { syncId, offset: startOffset } = body
      const config = TABLE_CONFIG['DEBITOSMESV']
      const bridgeKey = Deno.env.get('BRIDGE_API_KEY')

      if (!bridgeKey) {
        await updateProgress(sb, syncId, {
          status: 'error',
          error_message: 'BRIDGE_API_KEY não configurado',
          completed_at: new Date().toISOString(),
        })
        return json({ success: false, message: 'BRIDGE_API_KEY não configurado' }, 500)
      }

      const { data: syncData } = await sb
        .from('sync_progress')
        .select('*')
        .eq('id', syncId)
        .single()
      if (!syncData) return json({ success: false, message: 'Registro de sync não encontrado' })
      if (syncData.status === 'cancelled')
        return json({ success: true, message: 'Sincronização cancelada' })
      if (syncData.status !== 'processing')
        return json({ success: false, message: 'Sync não está em andamento' })

      let currentOffset = Number(startOffset ?? syncData.last_offset ?? 0)
      let totalProcessed = syncData.processed_records || 0
      let totalCount = syncData.total_records || 0
      let hasMore = true
      const startTime = Date.now()

      while (hasMore && Date.now() - startTime < MAX_DURATION_MS) {
        const { data: currentSync } = await sb
          .from('sync_progress')
          .select('status')
          .eq('id', syncId)
          .single()
        if (currentSync?.status === 'cancelled') {
          return json({ success: true, message: 'Sincronização cancelada pelo usuário' })
        }

        let bridgeResp
        try {
          const controller = new AbortController()
          const timeoutId = setTimeout(() => controller.abort(), 30000)

          bridgeResp = await fetch(BRIDGE_API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Auth-Token': bridgeKey },
            body: JSON.stringify({
              tabela: 'DEBITOSMESV',
              limit: BATCH_SIZE,
              offset: currentOffset,
            }),
            signal: controller.signal,
          })
          clearTimeout(timeoutId)
        } catch (fetchErr: any) {
          const isTimeout =
            fetchErr.name === 'AbortError' ||
            (fetchErr.message && fetchErr.message.includes('Timeout'))
          const cleanError = isTimeout
            ? 'Timeout: A API ponte demorou mais de 30 segundos para responder.'
            : `Erro na requisição Bridge: ${fetchErr.message}`
          await updateProgress(sb, syncId, {
            status: 'error',
            error_message: cleanError,
            completed_at: new Date().toISOString(),
          })
          return json(
            { success: false, message: 'Erro na requisição Bridge', error: cleanError },
            502,
          )
        }

        if (!bridgeResp.ok) {
          const errBody = await bridgeResp.text().catch(() => '')
          const isHtml =
            errBody.trim().toLowerCase().startsWith('<!doctype html') ||
            errBody.trim().toLowerCase().startsWith('<html')

          let cleanError = `Bridge HTTP ${bridgeResp.status}`
          let dbErrorMsg = `Bridge HTTP ${bridgeResp.status}: ${errBody}`

          if (bridgeResp.status === 503 || isHtml) {
            cleanError =
              'Bridge Temporariamente Indisponível (Erro 503). O servidor de origem está ocupado. Tente novamente mais tarde.'
            dbErrorMsg = cleanError
          }

          await updateProgress(sb, syncId, {
            status: 'error',
            error_message: dbErrorMsg,
            completed_at: new Date().toISOString(),
          })
          return json({ success: false, message: cleanError, error: dbErrorMsg }, 502)
        }

        const bridgeData = await bridgeResp.json()
        const records: any[] = bridgeData.data ?? bridgeData.rows ?? []
        totalCount = bridgeData.total ?? totalCount

        if (!Array.isArray(records) || records.length === 0) {
          hasMore = false
          break
        }

        let mapped = records.map((r: any) => mapRecord(r, config.fieldMap, config.target))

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

        const { error: upsertErr } = await sb
          .from(config.target)
          .upsert(mapped, { onConflict: config.conflictColumn })
        let batchProcessed = upsertErr ? 0 : mapped.length
        if (upsertErr) {
          console.error('[Batch upsert error]:', upsertErr.message)
          let lastErr = upsertErr.message
          for (const rec of mapped) {
            const { error: e } = await sb
              .from(config.target)
              .upsert(rec, { onConflict: config.conflictColumn })
            if (!e) batchProcessed++
            else lastErr = e.message
          }
          if (batchProcessed === 0) {
            await updateProgress(sb, syncId, {
              status: 'error',
              error_message: `Erro ao inserir no banco (Batch falhou totalmente): ${lastErr}`,
              completed_at: new Date().toISOString(),
            })
            return json(
              { success: false, message: 'Erro ao inserir no banco', error: lastErr },
              500,
            )
          }
        }

        totalProcessed += batchProcessed
        currentOffset += BATCH_SIZE
        hasMore = records.length >= BATCH_SIZE

        await updateProgress(sb, syncId, {
          total_records: totalCount,
          processed_records: totalProcessed,
          last_offset: currentOffset,
        })
      }

      if (hasMore) {
        selfInvoke(selfUrl, { action: 'process', syncId, offset: currentOffset }, serviceKey)
      } else {
        await updateProgress(sb, syncId, {
          status: 'completed',
          total_records: totalCount || totalProcessed,
          processed_records: totalProcessed,
          completed_at: new Date().toISOString(),
        })
        await sb
          .from('historico_importacoes')
          .insert({
            nome_arquivo: 'Sincronização Legado - DEBITOSMESV',
            tipo_operacao: 'Sincronização',
            quantidade_registros: totalProcessed,
            status_processamento: 'Concluído',
          })
      }

      return json({ success: true, syncId, processed: totalProcessed, total: totalCount, hasMore })
    }

    return json({ success: false, message: 'Invalid action' }, 400)
  } catch (err: any) {
    console.error('Sync error:', err)
    return json({ success: false, message: err.message, error: err.message }, 500)
  }
})
