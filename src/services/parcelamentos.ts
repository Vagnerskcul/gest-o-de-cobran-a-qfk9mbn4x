import { supabase } from '@/lib/supabase/client'

export interface ParcelamentoWithStats {
  id: string
  carteira_id: string | null
  contribuinte_crc: number | null
  contribuinte_nome: string | null
  setor_origem?: string | null
  id_origem?: number | null
  numero_acordo?: string | null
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
  IdGuia?: number
  numero_parcela: number
  Vencto: string | null
  VlrParcela: number | null
  VlrTotalGuia?: number | null
  status: string | null
  ExercicioLancto?: number | null
  is_paid: boolean
}

export interface BaixaCarteiraItem {
  id: string
  carteira_item_id: string
  valor_pago: number
  data_pagamento: string
  observacao?: string | null
  origem_baixa?: string | null
  created_at: string
}

/**
 * Busca parcelamentos cadastrados.
 * Parcelamentos são acordos municipais independentes, referenciados pelo cadastro do contribuinte.
 */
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

  return parcelamentos.map((p) => {
    const total = p.numero_parcelas || 1
    const computed = p.status || 'Em Dia'
    return {
      ...p,
      computed_status: computed,
      total_portions: total,
      paid_portions: computed === 'Quitado' ? total : 0,
      overdue_portions: computed === 'Atrasado' ? 1 : 0,
    }
  })
}

/**
 * Retorna os detalhes do parcelamento e suas parcelas geradas/estimadas do contrato municipal.
 */
export async function fetchParcelamentoDetails(id: string) {
  const { data: parcelamento, error } = await supabase
    .from('parcelamentos')
    .select('*')
    .eq('id', id)
    .single()

  if (error || !parcelamento) return null

  // Gera a projeção das parcelas baseadas nos dados do contrato do sistema tributário
  const total = parcelamento.numero_parcelas || 1
  const valorParcela = total > 0 ? (parcelamento.valor_total || 0) / total : 0
  const dataInicio = parcelamento.data_contrato ? new Date(parcelamento.data_contrato) : new Date()

  const portions: ParcelamentoPortion[] = []
  for (let i = 1; i <= total; i++) {
    const vencto = new Date(dataInicio)
    vencto.setMonth(vencto.getMonth() + (i - 1))
    portions.push({
      IdParcela: i,
      numero_parcela: i,
      Vencto: vencto.toISOString().split('T')[0],
      VlrParcela: Number(valorParcela.toFixed(2)),
      status: parcelamento.status,
      is_paid: parcelamento.status === 'Quitado',
    })
  }

  return { ...parcelamento, portions }
}

export async function createParcelamento(data: {
  carteira_id?: string | null
  contribuinte_crc?: number | null
  contribuinte_nome?: string | null
  setor_origem?: string | null
  id_origem?: number | null
  numero_acordo?: string | null
  valor_total: number
  numero_parcelas: number
  status?: string
}) {
  const { data: result, error } = await supabase
    .from('parcelamentos')
    .insert({
      carteira_id: data.carteira_id || null,
      contribuinte_crc: data.contribuinte_crc || null,
      contribuinte_nome: data.contribuinte_nome || null,
      setor_origem: data.setor_origem || 'Contribuinte',
      id_origem: data.id_origem || data.contribuinte_crc || null,
      numero_acordo: data.numero_acordo || null,
      valor_total: data.valor_total,
      numero_parcelas: data.numero_parcelas,
      status: data.status || 'Em Dia',
    })
    .select()
    .single()
  if (error) throw error
  return result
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

export async function updateParcelamentoStatus(id: string, status: string) {
  const { error } = await supabase
    .from('parcelamentos')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw error
}

/**
 * Dispara ação de cobrança para parcelas de um parcelamento/acordo.
 */
export async function triggerParcelamentoCobranca(
  parcelaIds: number[],
  carteiraId: string,
  channel: 'WhatsApp' | 'Email' | 'SMS',
  templateId: string,
) {
  // Registra a intenção de disparo em acoes_carteira ou log de disparos
  if (carteiraId) {
    await supabase.from('acoes_carteira').insert({
      carteira_id: carteiraId,
      tipo_acao:
        channel === 'WhatsApp'
          ? 'DISPARO_WHATSAPP'
          : channel === 'Email'
            ? 'DISPARO_EMAIL'
            : 'DISPARO_SMS',
      detalhes: {
        parcelaIds,
        templateId,
        canal: channel,
        origem: 'parcelamentos',
        timestamp: new Date().toISOString(),
      },
    })
  }

  return { sucesso: true, parcelas: parcelaIds.length }
}

// -------------------------------------------------------------
// Baixas e Pagamentos sobre Carteira Itens
// -------------------------------------------------------------

export async function fetchBaixasByCarteiraItemId(
  carteiraItemId: string,
): Promise<BaixaCarteiraItem[]> {
  const { data, error } = await (supabase as any)
    .from('baixas_carteira_itens')
    .select('*')
    .eq('carteira_item_id', carteiraItemId)
    .order('data_pagamento', { ascending: false })

  if (error) throw error
  return data || []
}

export async function registrarBaixaCarteiraItem(params: {
  carteiraItemId: string
  valorPago: number
  dataPagamento?: string
  observacao?: string
  origemBaixa?: string
}) {
  const { data, error } = await (supabase as any)
    .from('baixas_carteira_itens')
    .insert({
      carteira_item_id: params.carteiraItemId,
      valor_pago: params.valorPago,
      data_pagamento: params.dataPagamento || new Date().toISOString().split('T')[0],
      observacao: params.observacao || null,
      origem_baixa: params.origemBaixa || 'Manual',
    })
    .select()
    .single()

  if (error) throw error
  return data
}
