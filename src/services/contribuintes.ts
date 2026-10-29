import { supabase } from '@/lib/supabase/client'

export interface ContatoRow {
  id: string
  tipo: string
  valor: string
  principal: boolean | null
  origem?: string | null
  whatsapp?: boolean | null
  tipo_vinculo?: string | null
  classificacao?: string | null
  valido?: boolean | null
  operadora?: string | null
  hotphone?: boolean | null
  ultimo_contato?: string | null
  nao_perturbe?: boolean | null
}

export interface CarteiraInfo {
  id: string
  nome: string
}

export interface ContribuinteWithContatos {
  CRC: number
  Nome: string | null
  CgcCpf: string | null
  Email: string | null
  Telefones: string | null
  TpPessoa: string | null
  contatos: ContatoRow[]
  carteiras?: CarteiraInfo[]
  situacao_cadastral?: string | null
  data_situacao_cadastral?: string | null
  obito_provavel?: boolean | null
  assertiva_divergencia_nome?: string | null
  assertiva_ultimo_protocolo?: string | null
  assertiva_consultado_em?: string | null
}

export interface FetchResult {
  data: ContribuinteWithContatos[] | null
  count: number
  error: string | null
}

export interface EnriquecimentoFilterState {
  search: string
  cpf: string
  carteiraIds: string[]
  contactFilter: string
}

export async function fetchContribuintesEnriquecimento(
  filters: EnriquecimentoFilterState,
  page: number,
  pageSize: number,
): Promise<FetchResult> {
  const { data, error } = await (supabase.rpc as any)('get_contribuintes_enriquecimento', {
    p_search: filters.search || '',
    p_cpf: filters.cpf || '',
    p_carteira_ids: filters.carteiraIds.length > 0 ? filters.carteiraIds : null,
    p_contact_filter: filters.contactFilter || 'todos',
    p_limit: pageSize,
    p_offset: (page - 1) * pageSize,
  })
  if (error) return { data: null, count: 0, error: error.message }
  const result = data as { data: any[]; total: number }
  const rawList = result.data || []

  const normalizedData: ContribuinteWithContatos[] = rawList.map((item: any) => ({
    CRC: Number(item.CRC ?? item.crc),
    Nome: item.Nome ?? item.nome ?? null,
    CgcCpf: item.CgcCpf ?? item.cgccpf ?? null,
    Email: item.Email ?? item.email ?? null,
    Telefones: item.Telefones ?? item.telefones ?? null,
    TpPessoa: item.TpPessoa ?? item.tppessoa ?? null,
    situacao_cadastral: item.situacao_cadastral ?? null,
    data_situacao_cadastral: item.data_situacao_cadastral ?? null,
    obito_provavel: item.obito_provavel ?? false,
    assertiva_divergencia_nome: item.assertiva_divergencia_nome ?? null,
    assertiva_ultimo_protocolo: item.assertiva_ultimo_protocolo ?? null,
    assertiva_consultado_em: item.assertiva_consultado_em ?? null,
    contatos: item.contatos || [],
    carteiras: item.carteiras || [],
  }))

  return { data: normalizedData, count: result.total || 0, error: null }
}

export async function fetchAllContribuinteCrcs(
  filters: EnriquecimentoFilterState,
): Promise<number[]> {
  const { data, error } = await (supabase.rpc as any)('get_enriquecimento_all_crcs', {
    p_search: filters.search || '',
    p_cpf: filters.cpf || '',
    p_carteira_ids: filters.carteiraIds.length > 0 ? filters.carteiraIds : null,
    p_contact_filter: filters.contactFilter || 'todos',
  })
  if (error || !data) return []
  return data.map((d: any) => d.crc)
}

export async function fetchContribuintesForExport(
  filters: EnriquecimentoFilterState,
): Promise<{ crc: number; cgccpf: string | null }[]> {
  const { data, error } = await (supabase.rpc as any)('get_enriquecimento_export', {
    p_search: filters.search || '',
    p_cpf: filters.cpf || '',
    p_carteira_ids: filters.carteiraIds.length > 0 ? filters.carteiraIds : null,
    p_contact_filter: filters.contactFilter || 'todos',
  })
  if (error || !data) return []
  return data
}

export async function fetchContribuinteWithContatos(
  crc: number,
): Promise<ContribuinteWithContatos | null> {
  const { data, error } = await supabase
    .from('Contribuintes')
    .select(
      `CRC, Nome, CgcCpf, Email, Telefones, TpPessoa,
       situacao_cadastral, data_situacao_cadastral, obito_provavel,
       assertiva_divergencia_nome, assertiva_ultimo_protocolo, assertiva_consultado_em,
       contatos(id, tipo, valor, principal, origem, whatsapp, tipo_vinculo, classificacao, valido, operadora, hotphone, ultimo_contato, nao_perturbe)` as any,
    )
    .eq('CRC', crc)
    .maybeSingle()

  if (error || !data) return null

  const row = data as any
  return {
    CRC: Number(row.CRC),
    Nome: row.Nome || null,
    CgcCpf: row.CgcCpf || null,
    Email: row.Email || null,
    Telefones: row.Telefones || null,
    TpPessoa: row.TpPessoa || null,
    situacao_cadastral: row.situacao_cadastral || null,
    data_situacao_cadastral: row.data_situacao_cadastral || null,
    obito_provavel: row.obito_provavel || false,
    assertiva_divergencia_nome: row.assertiva_divergencia_nome || null,
    assertiva_ultimo_protocolo: row.assertiva_ultimo_protocolo || null,
    assertiva_consultado_em: row.assertiva_consultado_em || null,
    contatos: (row.contatos as any[]) || [],
  }
}

export async function fetchContribuintesByCrcs(
  crcs: number[],
): Promise<{ crc: number; cgccpf: string | null; nome: string | null }[]> {
  const results: { crc: number; cgccpf: string | null; nome: string | null }[] = []
  for (let i = 0; i < crcs.length; i += 500) {
    const chunk = crcs.slice(i, i + 500)
    const { data, error } = await supabase
      .from('Contribuintes')
      .select('CRC, CgcCpf, Nome')
      .in('CRC', chunk)
    if (error || !data) continue
    results.push(...(data as any[]).map((d) => ({ crc: d.CRC, cgccpf: d.CgcCpf, nome: d.Nome })))
  }
  return results
}

const SELECT_COLUMNS =
  'CRC, Nome, CgcCpf, Email, Telefones, TpPessoa, contatos(id, tipo, valor, principal)'

function applySearch(query: any, searchTerm: string) {
  if (!searchTerm) return query
  return query.or(`Nome.ilike.%${searchTerm}%,CgcCpf.ilike.%${searchTerm}%`)
}

async function fetchCrcsByCarteira(carteiraId: string): Promise<number[]> {
  const { data, error } = await supabase.rpc('get_crcs_by_carteira', { p_carteira_id: carteiraId })
  if (error || !data) return []
  return Array.from(new Set(data.map((d: any) => d.crc).filter(Boolean))) as number[]
}

export async function fetchContribuintes(
  page: number,
  limit: number,
  searchTerm: string,
  carteiraId: string,
): Promise<FetchResult> {
  const from = (page - 1) * limit
  const to = from + limit - 1
  const orderBy = { column: 'Nome' as const, ascending: true, nullsFirst: false }

  if (carteiraId !== 'todas') {
    const crcs = await fetchCrcsByCarteira(carteiraId)
    if (crcs.length === 0) return { data: [], count: 0, error: null }
    if (crcs.length <= 500) {
      let q = supabase
        .from('Contribuintes')
        .select(SELECT_COLUMNS, { count: 'exact' })
        .in('CRC', crcs)
      q = applySearch(q, searchTerm)
      const { data, count, error } = await q.range(from, to).order('Nome', orderBy)
      if (error) return { data: null, count: 0, error: error.message }
      return { data: (data as ContribuinteWithContatos[]) || [], count: count || 0, error: null }
    }
    const all: ContribuinteWithContatos[] = []
    for (let i = 0; i < crcs.length; i += 500) {
      const chunk = crcs.slice(i, i + 500)
      let cq = supabase.from('Contribuintes').select(SELECT_COLUMNS).in('CRC', chunk)
      cq = applySearch(cq, searchTerm)
      const { data: cd, error: ce } = await cq.order('Nome', orderBy)
      if (ce) return { data: null, count: 0, error: ce.message }
      if (cd) all.push(...(cd as ContribuinteWithContatos[]))
    }
    all.sort((a, b) => (a.Nome || '').localeCompare(b.Nome || ''))
    return { data: all.slice(from, to + 1), count: all.length, error: null }
  }

  let q = supabase.from('Contribuintes').select(SELECT_COLUMNS, { count: 'exact' })
  q = applySearch(q, searchTerm)
  const { data, count, error } = await q.range(from, to).order('Nome', orderBy)
  if (error) return { data: null, count: 0, error: error.message }
  return { data: (data as ContribuinteWithContatos[]) || [], count: count || 0, error: null }
}

export async function addContato(
  crc: number,
  tipo: string,
  valor: string,
  principal = false,
  origem: string = 'Manual',
) {
  return supabase.from('contatos').insert({
    contribuinte_crc: crc,
    tipo,
    valor,
    principal,
    origem,
  } as any)
}

export async function deleteContato(id: string) {
  return supabase.from('contatos').delete().eq('id', id)
}

export interface AssertivaEnriquecerParams {
  items: Array<{ crc?: number; documento: string; nome?: string }>
}

export interface AssertivaEnriquecerResponse {
  sucesso: boolean
  resumo?: {
    totalConsultados: number
    totalEnriquecidos: number
    totalSemRetorno: number
    totalErros: number
  }
  resultados?: Array<{
    crc?: number
    documento: string
    sucesso: boolean
    protocolo?: string
    telefonesEncontrados: number
    emailsEncontrados: number
    novosTelefones: string[]
    novosEmails: string[]
    dadosCadastrais?: any
    divergenciaNome?: boolean
    obitoProvavel?: boolean
    situacaoCadastral?: string
    erro?: string
  }>
  error?: string
  configPendente?: boolean
}

export interface MaisTelefonesParams {
  crc?: number
  documento: string
  protocolo: string
  nome?: string | null
}

export interface MaisTelefonesResponse {
  sucesso: boolean
  resultado?: any
  gravados?: {
    novosTelefones: string[]
    novosEmails: string[]
  }
  error?: string
}

/**
 * Executa a ação manual MaisTelefones (custo individual explícito com aviso)
 */
export async function consultarMaisTelefonesManual(
  params: MaisTelefonesParams,
): Promise<MaisTelefonesResponse> {
  try {
    const { data, error } = await supabase.functions.invoke(
      'assertiva-client?action=mais-telefones',
      {
        body: params,
      },
    )

    if (error) {
      return {
        sucesso: false,
        error: error.message || 'Erro ao chamar MaisTelefones.',
      }
    }

    return data as MaisTelefonesResponse
  } catch (err: any) {
    return {
      sucesso: false,
      error: err.message || 'Falha ao conectar ao serviço MaisTelefones.',
    }
  }
}

/**
 * Consulta a Edge Function assertiva-client para verificar configuração
 */
export async function checkAssertivaConfig(): Promise<{ configured: boolean; message: string }> {
  try {
    const { data, error } = await supabase.functions.invoke(
      'assertiva-client?action=check-config',
      {
        method: 'GET',
      },
    )
    if (error) {
      return { configured: false, message: error.message }
    }
    return data || { configured: false, message: 'Sem resposta da função' }
  } catch (err: any) {
    return { configured: false, message: err.message }
  }
}

/**
 * Executa o enriquecimento de lote de contribuintes via Assertiva
 */
export async function enriquecerViaAssertiva(
  items: Array<{ crc?: number; documento: string; nome?: string }>,
): Promise<AssertivaEnriquecerResponse> {
  try {
    const { data, error } = await supabase.functions.invoke('assertiva-client', {
      body: { items },
    })

    if (error) {
      return {
        sucesso: false,
        error: error.message || 'Erro ao chamar serviço da Assertiva.',
      }
    }

    return data as AssertivaEnriquecerResponse
  } catch (err: any) {
    return {
      sucesso: false,
      error: err.message || 'Falha na comunicação com o backend da Assertiva.',
    }
  }
}

export async function logHigienizacao(
  crc: number | null,
  acao: string,
  detalhes: Record<string, any>,
  userId?: string,
) {
  return supabase
    .from('logs_higienizacao')
    .insert({ contribuinte_crc: crc, acao, detalhes, user_id: userId })
}
