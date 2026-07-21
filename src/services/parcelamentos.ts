import { supabase } from '@/lib/supabase/client'

export interface ParcelamentoWithStats {
  id: string
  carteira_id: string | null
  contribuinte_crc: number | null
  contribuinte_nome: string | null
  valor_total: number
  numero_parcelas: number
  data_contrato: string
  status: string
  created_at: string
  computed_status: string
  total_portions: number
  paid_portions: number
  overdue_portions: number
}

export interface ParcelamentoPortion {
  IdParcela: number
  IdGuia: number
  Vencto: string | null
  VlrParcela: number | null
  VlrTotalGuia: number | null
  status: string | null
  ExercicioLancto: number | null
  is_paid: boolean
}

export async function fetchParcelamentos(
  search?: string,
  statusFilter?: string,
): Promise<ParcelamentoWithStats[]> {
  let query = supabase.from('parcelamentos').select('*').order('created_at', { ascending: false })

  if (search) {
    query = query.or(`contribuinte_nome.ilike.%${search}%`)
  }
  if (statusFilter && statusFilter !== 'all') {
    query = query.eq('status', statusFilter)
  }

  const { data: parcelamentos, error } = await query
  if (error) throw error
  if (!parcelamentos || parcelamentos.length === 0) return []

  const ids = parcelamentos.map((p) => p.id)
  const { data: portions } = await supabase
    .from('Debitos')
    .select('IdParcela, parcelamento_id, Vencto, VlrParcela, status')
    .in('parcelamento_id', ids)

  const parcelaIds = portions?.map((p) => p.IdParcela) || []
  const { data: baixas } = await supabase
    .from('baixas_debitos')
    .select('debito_id')
    .in('debito_id', parcelaIds.length > 0 ? parcelaIds : [0])

  const paidIds = new Set(baixas?.map((b) => b.debito_id) || [])
  const portionsMap = new Map<string, any[]>()
  portions?.forEach((p) => {
    const arr = portionsMap.get(p.parcelamento_id) || []
    arr.push(p)
    portionsMap.set(p.parcelamento_id, arr)
  })

  const today = new Date().toISOString().split('T')[0]

  return parcelamentos.map((p) => {
    const pPortions = portionsMap.get(p.id) || []
    const total = pPortions.length
    const paid = pPortions.filter((pp) => paidIds.has(pp.IdParcela)).length
    const overdue = pPortions.filter(
      (pp) => !paidIds.has(pp.IdParcela) && pp.Vencto && pp.Vencto < today,
    ).length

    let computed = p.status
    if (p.status === 'Revogado') computed = 'Revogado'
    else if (total > 0 && paid === total) computed = 'Quitado'
    else if (overdue > 0) computed = 'Atrasado'
    else computed = 'Em Dia'

    return {
      ...p,
      computed_status: computed,
      total_portions: total,
      paid_portions: paid,
      overdue_portions: overdue,
    }
  })
}

export async function fetchParcelamentoDetails(id: string) {
  const { data: parcelamento } = await supabase
    .from('parcelamentos')
    .select('*')
    .eq('id', id)
    .single()

  if (!parcelamento) return null

  const { data: portions } = await supabase
    .from('Debitos')
    .select('IdParcela, IdGuia, Vencto, VlrParcela, VlrTotalGuia, status, ExercicioLancto')
    .eq('parcelamento_id', id)
    .order('Vencto', { ascending: true })

  const parcelaIds = portions?.map((p) => p.IdParcela) || []
  const { data: baixas } = await supabase
    .from('baixas_debitos')
    .select('debito_id, valor_pago, data_pagamento')
    .in('debito_id', parcelaIds.length > 0 ? parcelaIds : [0])

  const paidMap = new Map<number, any>()
  baixas?.forEach((b) => paidMap.set(b.debito_id, b))

  const mappedPortions: ParcelamentoPortion[] =
    portions?.map((p) => ({
      ...p,
      is_paid: paidMap.has(p.IdParcela),
    })) || []

  return { ...parcelamento, portions: mappedPortions }
}

export async function createParcelamento(data: {
  carteira_id: string
  contribuinte_crc: number
  contribuinte_nome: string
  valor_total: number
  numero_parcelas: number
}) {
  const { data: result, error } = await supabase
    .from('parcelamentos')
    .insert({
      ...data,
      status: 'Em Dia',
    })
    .select()
    .single()
  if (error) throw error
  return result
}

export async function linkDebitosToParcelamento(parcelamentoId: string, parcelaIds: number[]) {
  const { error } = await supabase
    .from('Debitos')
    .update({ parcelamento_id: parcelamentoId })
    .in('IdParcela', parcelaIds)
  if (error) throw error
}

export async function unlinkDebitoFromParcelamento(parcelaId: number) {
  const { error } = await supabase
    .from('Debitos')
    .update({ parcelamento_id: null })
    .eq('IdParcela', parcelaId)
  if (error) throw error
}

export async function fetchUnlinkedDebitos(carteiraId: string) {
  const { data: cds } = await supabase
    .from('carteira_debitos')
    .select('guia_id')
    .eq('carteira_id', carteiraId)

  if (!cds || cds.length === 0) return []
  const guiaIds = cds.map((cd) => cd.guia_id)

  const { data: debitos } = await supabase
    .from('Debitos')
    .select('IdParcela, IdGuia, Vencto, VlrParcela, ExercicioLancto, parcelamento_id')
    .in('IdGuia', guiaIds)
    .is('parcelamento_id', null)
    .order('Vencto', { ascending: true })

  return debitos || []
}

export async function fetchParcelamentoRules() {
  const { data, error } = await supabase
    .from('rotinas_cobranca')
    .select('*')
    .eq('tipo', 'parcelamento')
    .maybeSingle()

  if (error && error.code !== 'PGRST116') throw error
  return data
}

export async function saveParcelamentoRules(config: any) {
  const existing = await fetchParcelamentoRules()
  if (existing) {
    const { data, error } = await supabase
      .from('rotinas_cobranca')
      .update({ configuracao: config, updated_at: new Date().toISOString() })
      .eq('id', existing.id)
      .select()
      .single()
    if (error) throw error
    return data
  }
  const { data, error } = await supabase
    .from('rotinas_cobranca')
    .insert({
      nome: 'Régua Automática de Parcelamentos',
      tipo: 'parcelamento',
      descricao: 'Regras automáticas de cobrança para parcelamentos',
      configuracao: config,
      ativo: true,
    })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function triggerParcelamentoCobranca(
  parcelaIds: number[],
  carteiraId: string,
  channel: string,
  templateId: string,
) {
  const { data: acao, error: acaoError } = await supabase
    .from('acoes_carteira')
    .insert({
      carteira_id: carteiraId,
      tipo_acao: channel,
      status: 'Em Andamento',
      template_id: templateId,
    } as any)
    .select()
    .single()

  if (acaoError || !acao) throw new Error('Erro ao registrar ação.')

  const chunkSize = 500
  for (let i = 0; i < parcelaIds.length; i += chunkSize) {
    const chunk = parcelaIds.slice(i, i + chunkSize)
    const acaoDebitos = chunk.map((id) => ({ acao_id: acao.id, debito_id: id }))
    await supabase.from('acao_debitos').insert(acaoDebitos)
  }

  const { error: funcError } = await supabase.functions.invoke('typebot-webhook', {
    body: {
      actionId: acao.id,
      carteiraId,
      selectedIds: parcelaIds,
      tipoAcao: channel,
      destinatario: 'principal',
      filtroContatos: 'todos',
      agrupamento: 'guia',
    },
  })

  if (funcError) throw funcError
  return acao
}

export async function updateParcelamentoStatus(id: string, status: string) {
  const { error } = await supabase
    .from('parcelamentos')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw error
}
