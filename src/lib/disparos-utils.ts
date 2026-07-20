import { supabase } from '@/lib/supabase/client'

export type CanalDisparo = 'WhatsApp' | 'Email' | 'SMS' | 'Todos'

export interface DisparoStatusInfo {
  label: string
  color: string
}

export const STATUS_STYLES: Record<string, DisparoStatusInfo> = {
  Processando: { label: 'Processando', color: 'bg-blue-50 text-blue-700 border-blue-200' },
  Enviado: { label: 'Enviado', color: 'bg-cyan-50 text-cyan-700 border-cyan-200' },
  Entregue: { label: 'Entregue', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  Lido: { label: 'Lido', color: 'bg-violet-50 text-violet-700 border-violet-200' },
  Erro: { label: 'Erro', color: 'bg-red-50 text-red-700 border-red-200' },
  Invalido: { label: 'Inválido', color: 'bg-amber-50 text-amber-700 border-amber-200' },
  Sem_Telefone: { label: 'Sem Telefone', color: 'bg-slate-100 text-slate-600 border-slate-200' },
  Sem_Email: { label: 'Sem E-mail', color: 'bg-slate-100 text-slate-600 border-slate-200' },
}

export interface DisparoStats {
  total: number
  processando: number
  enviado: number
  entregue: number
  lido: number
  erro: number
  invalido: number
  sem_telefone: number
  sem_email: number
}

export const EMPTY_STATS: DisparoStats = {
  total: 0,
  processando: 0,
  enviado: 0,
  entregue: 0,
  lido: 0,
  erro: 0,
  invalido: 0,
  sem_telefone: 0,
  sem_email: 0,
}

export function calcStats(disparos: any[]): DisparoStats {
  const seen = new Set<string>()
  const uniqueDisparos = disparos.filter((d) => {
    if (d.meta_message_id) {
      if (seen.has(d.meta_message_id)) return false
      seen.add(d.meta_message_id)
      return true
    }
    const keyId = d.debito_id || d.contribuinte_crc
    const key = `${d.acao_id}-${d.telefone_destino || 'sem-tel'}-${keyId}-${d.status}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })

  return {
    total: uniqueDisparos.length,
    processando: uniqueDisparos.filter((d) => d.status === 'Processando').length,
    enviado: uniqueDisparos.filter((d) => d.status === 'Enviado').length,
    entregue: uniqueDisparos.filter((d) => d.status === 'Entregue').length,
    lido: uniqueDisparos.filter((d) => d.status === 'Lido').length,
    erro: uniqueDisparos.filter((d) => d.status === 'Erro').length,
    invalido: uniqueDisparos.filter((d) => d.status === 'Invalido').length,
    sem_telefone: uniqueDisparos.filter((d) => d.status === 'Sem_Telefone').length,
    sem_email: uniqueDisparos.filter((d) => d.status === 'Sem_Email').length,
  }
}

export function filterDisparosByCanal(disparos: any[], canal: CanalDisparo): any[] {
  if (canal === 'Todos') return disparos
  return disparos.filter((d) => {
    const tipoAcao = (d.acoes_carteira as any)?.tipo_acao
    return tipoAcao === canal
  })
}

export async function loadCarteiraDisparos(carteiraId: string) {
  const { data: acoesData } = await supabase
    .from('acoes_carteira')
    .select('*')
    .eq('carteira_id', carteiraId)
    .order('created_at', { ascending: false })

  if (!acoesData || acoesData.length === 0) {
    return { acoes: [], disparos: [] }
  }

  const acaoIds = acoesData.map((a) => a.id)

  const { data: disparosData } = await supabase
    .from('disparos_meta')
    .select(`
      *,
      Contribuintes ( Nome, CgcCpf ),
      acoes_carteira ( tipo_acao ),
      Debitos ( IdGuia )
    `)
    .in('acao_id', acaoIds)
    .order('created_at', { ascending: false })

  return { acoes: acoesData, disparos: disparosData || [] }
}
