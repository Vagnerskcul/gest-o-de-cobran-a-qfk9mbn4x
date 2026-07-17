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
}

export interface TriggerSyncResponse {
  success: boolean
  syncId?: string
  message?: string
  status?: string
  total_records?: number
  processed_records?: number
  error?: string
}

export async function triggerSync(targetTable?: string): Promise<TriggerSyncResponse> {
  try {
    const { data, error } = await supabase.functions.invoke('sync-legacy-data', {
      method: 'POST',
      body: { action: 'start', target_table: targetTable },
    })

    if (error) {
      throw new Error(error.message || 'Erro ao iniciar sincronização')
    }

    if (data && data.success === false) {
      throw new Error(data.message || data.error || 'Erro na resposta da Edge Function')
    }

    return data as TriggerSyncResponse
  } catch (err: any) {
    const errMsg = err.message || 'Erro desconhecido'
    try {
      await supabase.from('sync_progress').insert({
        status: 'error',
        error_message: `Falha ao acionar Edge Function: ${errMsg}`,
        total_records: 0,
        processed_records: 0,
        completed_at: new Date().toISOString(),
      })
    } catch (e) {
      // Ignora erro de insert
    }
    throw err
  }
}

export async function getSyncProgress(syncId: string): Promise<SyncProgress | null> {
  const { data, error } = await (supabase as any)
    .from('sync_progress')
    .select('*')
    .eq('id', syncId)
    .maybeSingle()

  if (error || !data) return null
  return data as SyncProgress
}

export async function getActiveSync(): Promise<SyncProgress | null> {
  const { data, error } = await (supabase as any)
    .from('sync_progress')
    .select('*')
    .eq('status', 'processing')
    .order('started_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error || !data) return null
  return data as SyncProgress
}

export async function getResumableSync(): Promise<SyncProgress | null> {
  const { data, error } = await (supabase as any)
    .from('sync_progress')
    .select('*')
    .in('status', ['failed', 'error', 'cancelled'])
    .order('started_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error || !data) return null
  return data as SyncProgress
}

export async function resumeSync(syncId?: string): Promise<TriggerSyncResponse> {
  try {
    const { data, error } = await supabase.functions.invoke('sync-legacy-data', {
      method: 'POST',
      body: { action: 'resume', syncId },
    })

    if (error) {
      throw new Error(error.message || 'Erro ao retomar sincronização')
    }

    if (data && data.success === false) {
      throw new Error(data.message || data.error || 'Erro na resposta da Edge Function')
    }

    return data as TriggerSyncResponse
  } catch (err: any) {
    throw err
  }
}

export async function cancelSync(syncId: string): Promise<boolean> {
  const { error } = await (supabase as any)
    .from('sync_progress')
    .update({ status: 'cancelled', updated_at: new Date().toISOString() })
    .eq('id', syncId)

  if (error) throw new Error(error.message || 'Erro ao cancelar sincronização')
  return true
}
