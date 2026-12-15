import { supabase } from '@/lib/supabase/client'

export interface CampanhaLoteState {
  campanha_id: string
  status: 'Na_fila' | 'Processando' | 'Aguardando' | 'Concluída' | 'Cancelada' | 'Erro'
  total_lotes: number
  lotes_concluidos: number
  lotes_enviados: number
  total_disparos: number
  disparos_enviados: number
  disparos_falha: number
  disparos_restantes: number
  disparos_por_lote: number
  intervalo_minutos: number
  proximo_lote_em: string | null
  lote_atual: number
  updated_at: string
}

/** Busca o estado atual da fila de lotes de uma campanha (se existir). */
export async function fetchCampanhaLoteState(
  campanhaId: string,
): Promise<CampanhaLoteState | null> {
  const { data, error } = await (supabase as any)
    .from('campanha_lotes')
    .select('*')
    .eq('campanha_id', campanhaId)
    .maybeSingle()

  if (error || !data) return null
  return {
    campanha_id: data.campanha_id,
    status: data.status,
    total_lotes: data.total_lotes ?? 0,
    lotes_concluidos: data.lotes_concluidos ?? 0,
    lotes_enviados: data.lote_atual ?? 0,
    total_disparos: data.total_disparos ?? 0,
    disparos_enviados: data.disparos_enviados ?? 0,
    disparos_falha: data.disparos_falha ?? 0,
    disparos_restantes:
      (data.total_disparos ?? 0) -
      ((data.disparos_enviados ?? 0) + (data.disparos_falha ?? 0) + (data.disparos_outros ?? 0)),
    disparos_por_lote: data.disparos_por_lote ?? 0,
    intervalo_minutos: data.intervalo_minutos ?? 0,
    proximo_lote_em: data.proximo_lote_em ?? null,
    lote_atual: data.lote_atual ?? 0,
    updated_at: data.updated_at,
  }
}

/** Cancela um processo de disparo em lotes em andamento. */
export async function cancelarDisparoLote(campanhaId: string): Promise<boolean> {
  const { error } = await (supabase as any)
    .from('campanha_lotes')
    .update({
      status: 'Cancelada',
      proximo_lote_em: null,
      cancelado_em: new Date().toISOString(),
    })
    .eq('campanha_id', campanhaId)
    .in('status', ['Na_fila', 'Processando', 'Aguardando'])

  if (error) {
    console.error('Erro ao cancelar disparo em lotes:', error)
    return false
  }
  return true
}

/** Reativa o processamento de lotes de uma campanha pausada. */
export async function retomarDisparoLote(campanhaId: string): Promise<boolean> {
  const { error } = await (supabase as any)
    .from('campanha_lotes')
    .update({
      status: 'Na_fila',
      proximo_lote_em: new Date().toISOString(),
      cancelado_em: null,
    })
    .eq('campanha_id', campanhaId)
    .in('status', ['Cancelada', 'Erro'])

  if (error) {
    console.error('Erro ao retomar disparo em lotes:', error)
    return false
  }
  return true
}
