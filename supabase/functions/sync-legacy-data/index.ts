import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { TABLE_CONFIG, mapRecord, enrichDebitos, enrichFisicoOutros } from './mappers.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, x-supabase-client-platform, apikey, content-type',
}

const BATCH_SIZE = 100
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

function selfInvoke(sb: any, body: Record<string, any>): Promise<void> {
  const functionUrl = `${Deno.env.get('SUPABASE_URL')}/functions/v1/sync-legacy-data`
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  return fetch(functionUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${serviceKey}`,
      apikey: serviceKey,
    },
    body: JSON.stringify(body),
  })
    .then((res) => res.json())
    .catch((err) => {
      console.error('Self-invocation failed:', err)
      throw err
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

      const { data: existing } = await sb
        .from('sync_progress')
        .select('*')
        .eq('status', 'processing')
        .eq('target_table', targetTable)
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
          target_table: targetTable,
        })
        .select()
        .single()

      if (error || !rec)
        return json(
          { success: false, message: 'Erro ao criar registro de sync', error: error?.message },
          500,
        )

      try {
        await selfInvoke(sb, {
          action: 'process',
          syncId: rec.id,
          offset: 0,
          target_table: targetTable,
        })
      } catch (invokeErr: any) {
        await updateProgress(sb, rec.id, {
          status: 'error',
          error_message: `Falha ao iniciar processamento: ${invokeErr.message}`,
          completed_at: new Date().toISOString(),
        })
        return json(
          { success: false, message: 'Falha ao iniciar processamento', error: invokeErr.message },
          500,
        )
      }

      return json({
        success: true,
        syncId: rec.id,
        message: 'Sincronização iniciada em segundo plano',
      })
    }

    if (action === 'resume') {
      const targetTable = body.target_table || 'DEBITOSMESV'

      const { data: active } = await sb
        .from('sync_progress')
        .select('*')
        .eq('status', 'processing')
        .eq('target_table', targetTable)
        .order('started_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (active) {
        return json({
          success: true,
          syncId: active.id,
          message: 'Sincronização já em andamento',
          status: active.status,
          total_records: active.total_records,
          processed_records: active.processed_records,
        })
      }

      const syncId = body.syncId
      let resumeRec: any = null

      if (syncId) {
        const { data: rec } = await sb.from('sync_progress').select('*').eq('id', syncId).single()
        resumeRec = rec
      } else {
        const { data: rec } = await sb
          .from('sync_progress')
          .select('*')
          .in('status', ['failed', 'error', 'cancelled'])
          .eq('target_table', targetTable)
          .order('started_at', { ascending: false })
          .limit(1)
          .maybeSingle()
        resumeRec = rec
      }

      if (!resumeRec) {
        return json(
          { success: false, message: 'Nenhuma sincronização anterior encontrada para retomar' },
          404,
        )
      }

      const resumeOffset = Number(resumeRec.last_offset ?? 0)
      const resumeProcessed = Number(resumeRec.processed_records ?? 0)
      const resumeTotal = Number(resumeRec.total_records ?? 0)

      await updateProgress(sb, resumeRec.id, {
        status: 'processing',
        error_message: null,
        completed_at: null,
      })

      try {
        await selfInvoke(sb, {
          action: 'process',
          syncId: resumeRec.id,
          offset: resumeOffset,
          target_table: targetTable,
        })
      } catch (invokeErr: any) {
        await updateProgress(sb, resumeRec.id, {
          status: 'error',
          error_message: `Falha ao retomar processamento: ${invokeErr.message}`,
          completed_at: new Date().toISOString(),
        })
        return json(
          { success: false, message: 'Falha ao retomar processamento', error: invokeErr.message },
          500,
        )
      }

      return json({
        success: true,
        syncId: resumeRec.id,
        message: 'Sincronização retomada a partir do offset ' + resumeOffset,
        processed_records: resumeProcessed,
        total_records: resumeTotal,
        last_offset: resumeOffset,
      })
    }

    if (action === 'process') {
      const { syncId, offset: startOffset, target_table: targetTableParam } = body
      const targetTableKey = targetTableParam || 'DEBITOSMESV'
      const config = TABLE_CONFIG[targetTableKey]

      if (!config) {
        await updateProgress(sb, syncId, {
          status: 'error',
          error_message: `Tabela não suportada: ${targetTableKey}`,
          completed_at: new Date().toISOString(),
        })
        return json({ success: false, message: `Tabela não suportada: ${targetTableKey}` }, 400)
      }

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

      const currentOffset = Number(startOffset ?? syncData.last_offset ?? 0)
      const currentProcessed = Number(syncData.processed_records ?? 0)
      const currentTotal = Number(syncData.total_records ?? 0)

      const { data: cancelCheck } = await sb
        .from('sync_progress')
        .select('status')
        .eq('id', syncId)
        .single()
      if (cancelCheck?.status === 'cancelled') {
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
            tabela: targetTableKey,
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

      let bridgeData: any
      try {
        const responseText = await bridgeResp.text()

        const isHtml =
          responseText.trim().toLowerCase().startsWith('<!doctype html') ||
          responseText.trim().toLowerCase().startsWith('<html')

        if (isHtml) {
          const cleanError =
            'O servidor de origem retornou uma página HTML em vez de JSON. Possível erro 503 ou indisponibilidade temporária.'
          await updateProgress(sb, syncId, {
            status: 'failed',
            error_message: cleanError,
            completed_at: new Date().toISOString(),
          })
          return json({ success: false, message: cleanError, error: cleanError }, 502)
        }

        try {
          bridgeData = JSON.parse(responseText)
        } catch (parseErr: any) {
          const snippet = responseText.slice(0, 500)
          const cleanError = `Erro ao parsear resposta JSON: ${parseErr.message}. Resposta recebida (primeiros 500 chars): ${snippet}`
          await updateProgress(sb, syncId, {
            status: 'failed',
            error_message: cleanError,
            completed_at: new Date().toISOString(),
          })
          return json(
            {
              success: false,
              message: 'Resposta não-JSON do servidor de origem',
              error: cleanError,
            },
            502,
          )
        }
      } catch (readErr: any) {
        const cleanError = `Erro ao ler resposta do servidor: ${readErr.message}`
        await updateProgress(sb, syncId, {
          status: 'failed',
          error_message: cleanError,
          completed_at: new Date().toISOString(),
        })
        return json({ success: false, message: cleanError, error: cleanError }, 502)
      }

      const records: any[] = bridgeData.data ?? bridgeData.rows ?? []
      const apiTotalCount = bridgeData.total ?? 0

      if (!Array.isArray(records) || records.length === 0) {
        const finalTotal = currentTotal || currentProcessed
        await updateProgress(sb, syncId, {
          status: 'completed',
          total_records: finalTotal,
          processed_records: currentProcessed,
          last_offset: currentOffset,
          completed_at: new Date().toISOString(),
        })

        await sb.from('historico_importacoes').insert({
          nome_arquivo: `Sincronização Legado - ${targetTableKey}`,
          tipo_operacao: 'Sincronização',
          quantidade_registros: currentProcessed,
          status_processamento: 'Concluído',
        })

        return json({
          success: true,
          syncId,
          processed: currentProcessed,
          total: finalTotal,
          hasMore: false,
        })
      }

      let mapped = records.map((r: any) => mapRecord(r, config.fieldMap, config.target))

      if (config.target === 'Fisico_outros') {
        try {
          mapped = await enrichFisicoOutros(sb, mapped)
        } catch (enrichErr: any) {
          console.error('enrichFisicoOutros error:', enrichErr.message)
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
            status: 'failed',
            error_message: `Erro ao inserir no banco (Batch falhou totalmente): ${lastErr}`,
            completed_at: new Date().toISOString(),
          })
          return json({ success: false, message: 'Erro ao inserir no banco', error: lastErr }, 500)
        }
      }

      const newProcessedCount = currentProcessed + batchProcessed
      const newOffset = currentOffset + BATCH_SIZE
      const newTotal =
        currentTotal > 0 ? currentTotal : apiTotalCount > 0 ? apiTotalCount : newProcessedCount

      await updateProgress(sb, syncId, {
        processed_records: newProcessedCount,
        last_offset: newOffset,
        total_records: newTotal,
      })

      const hasMore = records.length === BATCH_SIZE

      if (hasMore) {
        try {
          await selfInvoke(sb, {
            action: 'process',
            syncId,
            offset: newOffset,
            target_table: targetTableKey,
          })
        } catch (invokeErr: any) {
          await updateProgress(sb, syncId, {
            status: 'failed',
            error_message: `Falha ao processar próximo lote: ${invokeErr.message}`,
            completed_at: new Date().toISOString(),
          })
          return json(
            {
              success: false,
              message: 'Falha ao processar próximo lote',
              error: invokeErr.message,
            },
            500,
          )
        }

        return json({
          success: true,
          syncId,
          processed: newProcessedCount,
          total: newTotal,
          hasMore: true,
          batchProcessed,
        })
      } else {
        await updateProgress(sb, syncId, {
          status: 'completed',
          total_records: newTotal,
          processed_records: newProcessedCount,
          last_offset: newOffset,
          completed_at: new Date().toISOString(),
        })

        await sb.from('historico_importacoes').insert({
          nome_arquivo: `Sincronização Legado - ${targetTableKey}`,
          tipo_operacao: 'Sincronização',
          quantidade_registros: newProcessedCount,
          status_processamento: 'Concluído',
        })

        return json({
          success: true,
          syncId,
          processed: newProcessedCount,
          total: newTotal,
          hasMore: false,
        })
      }
    }

    return json({ success: false, message: 'Invalid action' }, 400)
  } catch (err: any) {
    console.error('Sync error:', err)
    return json({ success: false, message: err.message, error: err.message }, 500)
  }
})
