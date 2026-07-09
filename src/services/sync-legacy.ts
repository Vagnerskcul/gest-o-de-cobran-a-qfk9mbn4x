import { supabase } from '@/lib/supabase/client'

export interface BatchSyncResult {
  success: boolean
  message: string
  batch_processed: number
  total_records: number
  batch_offset: number
  has_more: boolean
  reset_performed: boolean
  error?: string
}

export async function syncBatch(options: {
  offset: number
  size: number
  reset: boolean
}): Promise<BatchSyncResult> {
  const { data, error } = await supabase.functions.invoke('sync-legacy-data', {
    method: 'POST',
    body: {
      tabela: 'DEBITOSMESV',
      offset: options.offset,
      limit: options.size,
      reset: options.reset,
    },
  })

  if (error) {
    throw new Error(error.message || 'Erro ao invocar função de sincronização')
  }

  return data as BatchSyncResult
}

export async function recordImportHistory(
  userId: string | undefined,
  recordCount: number,
  status: string,
): Promise<void> {
  if (!userId) return
  await supabase.from('historico_importacoes').insert({
    nome_arquivo: 'Sincronização Legado - DEBITOSMESV',
    tipo_operacao: 'Sincronização',
    quantidade_registros: recordCount,
    status_processamento: status,
    user_id: userId,
  })
}
