import { supabase } from '@/lib/supabase/client'

export interface ContatoRow {
  id: string
  tipo: string
  valor: string
  principal: boolean | null
}

export interface ContribuinteWithContatos {
  CRC: number
  Nome: string | null
  CgcCpf: string | null
  Email: string | null
  Telefones: string | null
  TpPessoa: string | null
  contatos: ContatoRow[]
}

export interface FetchResult {
  data: ContribuinteWithContatos[] | null
  count: number
  error: string | null
}

const SELECT_COLUMNS =
  'CRC, Nome, CgcCpf, Email, Telefones, TpPessoa, contatos(id, tipo, valor, principal)'

function applySearch(query: any, searchTerm: string) {
  if (!searchTerm) return query
  return query.or(`Nome.ilike.%${searchTerm}%,CgcCpf.ilike.%${searchTerm}%`)
}

async function fetchCrcsByCarteira(carteiraId: string): Promise<number[]> {
  const { data } = await supabase
    .from('view_debitos_agrupados')
    .select('CRC')
    .eq('carteira_id', carteiraId)
    .not('CRC', 'is', null)
    .limit(10000)

  if (!data) return []
  return [...new Set(data.map((d: any) => d.CRC).filter(Boolean))]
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

export async function addContato(crc: number, tipo: string, valor: string, principal = false) {
  return supabase.from('contatos').insert({ contribuinte_crc: crc, tipo, valor, principal })
}

export async function deleteContato(id: string) {
  return supabase.from('contatos').delete().eq('id', id)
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
