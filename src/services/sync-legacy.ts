import { supabase } from '@/lib/supabase/client'

export interface SyncProgress {
  id: string
  status: string
  total_records: number
  processed_records: number
  last_offset: number
  batch_size: number
  error_message: string | null
  started_at: string
  completed_at: string | null
  updated_at: string
  target_table: string
}

export interface SyncChunkResponse {
  success: boolean
  syncId?: string
  processed?: number
  synced?: number
  next_offset?: number | null
  total?: number
  done?: boolean
  message?: string
  error?: string
}

export async function triggerSync(targetTable: string): Promise<SyncChunkResponse> {
  try {
    const { data, error } = await supabase.functions.invoke('sync-legacy-data', {
      method: 'POST',
      body: { action: 'start', target_table: targetTable },
    })
    if (error) throw new Error(error.message || 'Erro ao iniciar sincronização')
    if (data && data.success === false)
      throw new Error(data.message || data.error || 'Erro na resposta da Edge Function')
    return data as SyncChunkResponse
  } catch (err: any) {
    try {
      await supabase.from('sync_progress').insert({
        status: 'error',
        error_message: `Falha ao acionar Edge Function: ${err.message}`,
        total_records: 0,
        processed_records: 0,
        target_table: targetTable,
        completed_at: new Date().toISOString(),
      })
    } catch {
      /* ignore */
    }
    throw err
  }
}

export async function continueSync(
  syncId: string,
  offset: number,
  targetTable: string,
): Promise<SyncChunkResponse> {
  const { data, error } = await supabase.functions.invoke('sync-legacy-data', {
    method: 'POST',
    body: { action: 'process', syncId, offset, target_table: targetTable },
  })
  if (error) throw new Error(error.message || 'Erro ao continuar sincronização')
  if (data && data.success === false)
    throw new Error(data.message || data.error || 'Erro na resposta da Edge Function')
  return data as SyncChunkResponse
}

export async function resumeSync(targetTable: string, syncId?: string): Promise<SyncChunkResponse> {
  const { data, error } = await supabase.functions.invoke('sync-legacy-data', {
    method: 'POST',
    body: { action: 'resume', target_table: targetTable, syncId },
  })
  if (error) throw new Error(error.message || 'Erro ao retomar sincronização')
  if (data && data.success === false)
    throw new Error(data.message || data.error || 'Erro na resposta da Edge Function')
  return data as SyncChunkResponse
}

export async function getSyncProgress(syncId: string): Promise<SyncProgress | null> {
  const { data, error } = await supabase
    .from('sync_progress')
    .select('*')
    .eq('id', syncId)
    .maybeSingle()
  if (error || !data) return null
  return data as SyncProgress
}

export async function getActiveSyncs(): Promise<SyncProgress[]> {
  const { data, error } = await supabase
    .from('sync_progress')
    .select('*')
    .eq('status', 'processing')
    .order('started_at', { ascending: false })
  if (error || !data) return []
  return data as SyncProgress[]
}

export async function getResumableSyncs(): Promise<SyncProgress[]> {
  const { data, error } = await supabase
    .from('sync_progress')
    .select('*')
    .in('status', ['failed', 'error', 'cancelled'])
    .order('started_at', { ascending: false })
  if (error || !data) return []
  const seen = new Set<string>()
  const result: SyncProgress[] = []
  for (const sync of data as SyncProgress[]) {
    const table = sync.target_table || 'DEBITOSMESV'
    if (!seen.has(table)) {
      seen.add(table)
      result.push(sync)
    }
  }
  return result
}

export async function markSyncsInterrupted(): Promise<void> {
  const { data: activeSyncs } = await supabase
    .from('sync_progress')
    .select('id')
    .eq('status', 'processing')
  if (activeSyncs && activeSyncs.length > 0) {
    await supabase
      .from('sync_progress')
      .update({
        status: 'error',
        error_message: 'Interrompido (página recarregada)',
        updated_at: new Date().toISOString(),
      })
      .in(
        'id',
        activeSyncs.map((s) => s.id),
      )
  }
}

export async function cancelSync(syncId: string): Promise<boolean> {
  const { error } = await supabase
    .from('sync_progress')
    .update({ status: 'cancelled', updated_at: new Date().toISOString() })
    .eq('id', syncId)
  if (error) throw new Error(error.message || 'Erro ao cancelar sincronização')
  return true
}
