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

export function deduplicateDisparos(disparos: any[], tipoAgrupamento: string): any[] {
  const groups = new Map<string, any>()
  const isContribuinte = tipoAgrupamento === 'contribuinte' || tipoAgrupamento === 'cadastro'
  for (const d of disparos) {
    let key: string
    if (d.meta_message_id) {
      key = `meta-${d.meta_message_id}`
    } else if (isContribuinte) {
      key = `crc-${d.contribuinte_crc}-${d.acao_id}-${d.telefone_destino || ''}`
    } else {
      const guiaId = d.Debitos?.IdGuia || d.debito_id
      key = `guia-${guiaId}-${d.acao_id}-${d.telefone_destino || ''}`
    }
    if (!groups.has(key) || new Date(d.created_at) > new Date(groups.get(key).created_at)) {
      groups.set(key, d)
    }
  }
  return Array.from(groups.values())
}

export function calcStats(disparos: any[], tipoAgrupamento: string = 'guia'): DisparoStats {
  const unique = deduplicateDisparos(disparos, tipoAgrupamento)
  return {
    total: unique.length,
    processando: unique.filter((d) => d.status === 'Processando').length,
    enviado: unique.filter((d) => d.status === 'Enviado').length,
    entregue: unique.filter((d) => d.status === 'Entregue').length,
    lido: unique.filter((d) => d.status === 'Lido').length,
    erro: unique.filter((d) => d.status === 'Erro').length,
    invalido: unique.filter((d) => d.status === 'Invalido').length,
    sem_telefone: unique.filter((d) => d.status === 'Sem_Telefone').length,
    sem_email: unique.filter((d) => d.status === 'Sem_Email').length,
  }
}

export function filterDisparosByCanal(disparos: any[], canal: CanalDisparo): any[] {
  if (canal === 'Todos') return disparos
  return disparos.filter((d) => (d.acoes_carteira as any)?.tipo_acao === canal)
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

  const { data: disparosData } = await (supabase as any)
    .from('disparos_meta')
    .select(`
      *,
      Contribuintes ( Nome, CgcCpf ),
      acoes_carteira ( tipo_acao ),
      carteira_itens ( id, id_origem, setor_origem, total_debito )
    `)
    .in('acao_id', acaoIds)
    .order('created_at', { ascending: false })

  let disparos = disparosData || []

  // Também buscar por carteira_id direto se houver disparos associados
  const { data: dispByCarteira } = await (supabase as any)
    .from('disparos_meta')
    .select(`
      *,
      Contribuintes ( Nome, CgcCpf ),
      acoes_carteira ( tipo_acao ),
      carteira_itens ( id, id_origem, setor_origem, total_debito )
    `)
    .eq('carteira_id', carteiraId)
    .order('created_at', { ascending: false })

  if (dispByCarteira) {
    for (const d of dispByCarteira) {
      if (!disparos.some((existing: any) => existing.id === d.id)) {
        disparos.push(d)
      }
    }
  }

  return { acoes: acoesData, disparos }
}
