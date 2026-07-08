import { supabase } from '@/lib/supabase/client'

export interface SyncResult {
  success: boolean
  message: string
  imported: number
  total?: number
  contribuintes?: number
  fisicos?: number
  tributos?: number
  guias?: number
  error?: string
  statusCode?: number
  reset_performed?: boolean
}

export async function syncLegacyData(options?: { reset?: boolean }): Promise<SyncResult> {
  const { data, error } = await supabase.functions.invoke('sync-legacy-data', {
    method: 'POST',
    body: { reset: options?.reset ?? false },
  })

  if (error) {
    throw new Error(error.message || 'Erro ao invocar função de sincronização')
  }

  return data as SyncResult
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
