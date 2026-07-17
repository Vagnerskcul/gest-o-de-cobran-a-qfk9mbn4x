import { supabase } from '@/lib/supabase/client'
import { FiltersState } from '@/components/debitos/AdvancedFiltersSheet'

export interface GroupKey {
  idGuia: number
  codTributo: number | null
  exercicio: number | null
  idOrigem: number | null
  idDevedor: number | null
}

export function makeGroupKey(item: any): string {
  return JSON.stringify({
    idGuia: item.IdGuia,
    codTributo: item.CodTributo ?? null,
    exercicio: item.ExercicioLancto ?? null,
    idOrigem: item.IdOrigem ?? null,
    idDevedor: item.IdDevedor ?? null,
  } as GroupKey)
}

function applyFilters(query: any, searchTerm: string, filters: FiltersState) {
  if (searchTerm) {
    query = query.ilike('Inscricao', `%${searchTerm}%`)
  }

  if (filters.inscricao) query = query.ilike('Inscricao', `%${filters.inscricao}%`)
  if (filters.endereco) query = query.ilike('ImovelEndereco', `%${filters.endereco}%`)
  if (filters.bairro) query = query.ilike('ImovelBairro', `%${filters.bairro}%`)
  if (filters.cep) query = query.ilike('ImovelCep', `%${filters.cep}%`)
  if (filters.loteamento) query = query.ilike('ImovelLoteamento', `%${filters.loteamento}%`)
  if (filters.matricula) query = query.ilike('Matricula', `%${filters.matricula}%`)
  if (filters.quadra) query = query.ilike('ImovelQuadra', `%${filters.quadra}%`)
  if (filters.lotes) query = query.ilike('ImovelLotes', `%${filters.lotes}%`)

  if (filters.nome) query = query.ilike('Nome', `%${filters.nome}%`)
  if (filters.cgccpf) {
    const cleanCpf = filters.cgccpf.replace(/\D/g, '')
    if (cleanCpf) {
      query = query.or(`CgcCpf.ilike.%${cleanCpf}%,CgcCpf.ilike.%${filters.cgccpf}%`)
    } else {
      query = query.ilike('CgcCpf', `%${filters.cgccpf}%`)
    }
  }
  if (filters.crc) query = query.eq('CRC', filters.crc)

  if (filters.tributo)
    query = query.or(
      `tributo_descricao.ilike.%${filters.tributo}%,tributo_abreviacao.ilike.%${filters.tributo}%`,
    )
  if (filters.exercicio) query = query.eq('ExercicioLancto', Number(filters.exercicio))
  if (filters.vlrMin) query = query.gte('vlr_total', Number(filters.vlrMin))
  if (filters.vlrMax) query = query.lte('vlr_total', Number(filters.vlrMax))

  if (filters.tipoContribuinte === 'principal') {
    query = query.eq('has_principal', true)
  } else if (filters.tipoContribuinte === 'todos') {
    // don't filter to include everyone
  } else if (filters.tipoContribuinte) {
    query = query.eq('has_dt_saida_null', true)
  }

  return query
}

export interface GroupedQueryResult {
  data: any[] | null
  count: number
  error: any | null
}

export async function fetchGroupedPage(
  searchTerm: string,
  filters: FiltersState,
  page: number,
  limit: number,
  selectAll = false,
): Promise<GroupedQueryResult> {
  const columns = selectAll ? 'IdGuia,CodTributo,ExercicioLancto,IdOrigem,IdDevedor' : '*'

  let query = (supabase as any).from('view_debitos_agrupados').select(columns, { count: 'exact' })

  query = applyFilters(query, searchTerm, filters)

  const from = (page - 1) * limit
  const to = from + limit - 1

  const { data, count, error } = await query
    .range(from, to)
    .order('Nome', { ascending: true, nullsFirst: false })

  if (error) {
    console.error('Error fetching grouped page:', error)
    return { data: null, count: 0, error }
  }

  return { data: data || [], count: count || 0, error: null }
}

export async function fetchGroupedCount(
  searchTerm: string,
  filters: FiltersState,
): Promise<number> {
  let query = (supabase as any)
    .from('view_debitos_agrupados')
    .select('*', { count: 'exact', head: true })

  query = applyFilters(query, searchTerm, filters)

  const { count, error } = await query

  if (error) {
    console.error('Error fetching count:', error)
    return 0
  }

  return count || 0
}

export async function fetchParcelasByGroups(groups: string[]): Promise<number[]> {
  if (groups.length === 0) return []

  const parsed = groups.map((s) => JSON.parse(s))
  const { data, error } = await supabase.rpc('get_parcelas_by_groups', {
    p_groups: parsed,
  })

  if (error || !data) {
    throw new Error(error?.message || 'Erro ao buscar parcelas')
  }

  return (data as any[]).map((p) => p.id_parcela)
}
