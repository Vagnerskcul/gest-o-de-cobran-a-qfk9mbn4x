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
  query = query.eq('has_active_wallet', false)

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

  if (filters.idFisicoMode === 'faixa') {
    if (filters.idFisicoMin) query = query.gte('IdOrigem', Number(filters.idFisicoMin))
    if (filters.idFisicoMax) query = query.lte('IdOrigem', Number(filters.idFisicoMax))
  } else {
    if (filters.idFisico) query = query.eq('IdOrigem', Number(filters.idFisico))
  }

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
  if (filters.exercicioMode === 'faixa') {
    if (filters.exercicioMin) query = query.gte('ExercicioLancto', Number(filters.exercicioMin))
    if (filters.exercicioMax) query = query.lte('ExercicioLancto', Number(filters.exercicioMax))
  } else {
    if (filters.exercicio) query = query.eq('ExercicioLancto', Number(filters.exercicio))
  }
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

const MAT_VIEW = 'mat_view_debitos_agrupados'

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
  const from = (page - 1) * limit
  const to = from + limit - 1

  let count: number = 0
  let countError: any = null

  try {
    let countQuery = (supabase as any)
      .from(MAT_VIEW)
      .select('*', { count: 'exact', head: false })
      .limit(0)
    countQuery = applyFilters(countQuery, searchTerm, filters)
    const countResult = await countQuery
    count = countResult.count || 0
    countError = countResult.error
  } catch (err: any) {
    console.warn('Count query failed, continuing with data fetch:', err)
    count = 0
    countError = null
  }

  if (countError) {
    console.warn('Count query returned error, continuing with data fetch:', countError)
    countError = null
    count = 0
  }

  let dataQuery = (supabase as any).from(MAT_VIEW).select(columns)
  dataQuery = applyFilters(dataQuery, searchTerm, filters)
  const { data, error } = await dataQuery
    .range(from, to)
    .order('Nome', { ascending: true, nullsFirst: false })

  if (error) {
    console.error('Error fetching grouped page:', error)
    return { data: null, count: 0, error }
  }

  if (count === 0 && data && data.length > 0) {
    if (data.length === limit) {
      count = page * limit + limit
    } else {
      count = (page - 1) * limit + data.length
    }
  }

  return { data: data || [], count, error: null }
}

export async function fetchGroupedCount(
  searchTerm: string,
  filters: FiltersState,
): Promise<number> {
  try {
    let query = (supabase as any)
      .from(MAT_VIEW)
      .select('*', { count: 'exact', head: false })
      .limit(0)
    query = applyFilters(query, searchTerm, filters)
    const { count, error } = await query

    if (error) {
      console.warn('Error fetching count, returning 0:', error)
      return 0
    }

    return count || 0
  } catch (err: any) {
    console.warn('Count query failed, returning 0:', err)
    return 0
  }
}

export async function fetchParcelasByGroups(groups: string[]): Promise<number[]> {
  if (groups.length === 0) return []

  const parsed = groups.map((s) => JSON.parse(s))

  const BATCH_SIZE = 5000
  const allParcelas = new Set<number>()

  for (let i = 0; i < parsed.length; i += BATCH_SIZE) {
    const batch = parsed.slice(i, i + BATCH_SIZE)
    const { data, error } = await supabase.rpc('get_parcelas_by_groups', {
      p_groups: batch,
    })

    if (error || !data) {
      throw new Error(error?.message || 'Erro ao buscar parcelas')
    }

    data.forEach((p: any) => allParcelas.add(p.id_parcela))
  }

  return Array.from(allParcelas)
}

export async function fetchParcelasByFilters(
  searchTerm: string,
  filters: FiltersState,
): Promise<number[]> {
  const payload = {
    searchTerm,
    filters,
  }
  const { data, error } = await (supabase.rpc as any)('get_parcelas_by_groups', {
    p_groups: payload,
  })

  if (error || !data) {
    throw new Error(error?.message || 'Erro ao buscar parcelas')
  }

  return (data as any[]).map((p) => p.id_parcela)
}

export function fetchGuiasByGroups(groups: string[]): number[] {
  if (groups.length === 0) return []
  const guiaSet = new Set<number>()
  for (const s of groups) {
    const parsed = JSON.parse(s) as GroupKey
    guiaSet.add(parsed.idGuia)
  }
  return Array.from(guiaSet)
}

export async function fetchGuiasByFilters(
  searchTerm: string,
  filters: FiltersState,
): Promise<number[]> {
  const allGuias = new Set<number>()
  let page = 1
  const limit = 1000

  while (true) {
    let query = (supabase as any)
      .from(MAT_VIEW)
      .select('IdGuia')
      .range((page - 1) * limit, page * limit - 1)
    query = applyFilters(query, searchTerm, filters)
    const { data, error } = await query
    if (error || !data) {
      throw new Error(error?.message || 'Erro ao buscar guias')
    }
    data.forEach((d: any) => allGuias.add(d.IdGuia))
    if (data.length < limit) break
    page++
  }

  return Array.from(allGuias)
}

export async function refreshMatView(): Promise<{ error: any | null }> {
  const { error } = await (supabase.rpc as any)('refresh_mat_view_debitos_agrupados')
  return { error }
}

export async function refreshMatViewDebitos(): Promise<void> {
  const { error } = await supabase.rpc('refresh_mat_view_debitos')
  if (error) {
    console.error('Error refreshing materialized view:', error)
  }
}

export async function bulkAssociateDebitos(
  walletId: string,
  guiaIds: number[],
): Promise<{ inserted: number; alreadyLinked: number; alreadyActive: number; total: number }> {
  const CHUNK_SIZE = 5000
  let totalInserted = 0
  let totalAlreadyLinked = 0
  let totalAlreadyActive = 0

  for (let i = 0; i < guiaIds.length; i += CHUNK_SIZE) {
    const chunk = guiaIds.slice(i, i + CHUNK_SIZE)
    const { data, error } = await supabase.rpc('bulk_associate_debitos', {
      p_carteira_id: walletId,
      p_debito_ids: chunk,
    })

    if (error) throw error

    const result = data as any
    totalInserted += result?.inserted ?? 0
    totalAlreadyLinked += result?.already_linked ?? 0
    totalAlreadyActive += result?.already_active ?? 0
  }

  refreshMatViewDebitos().catch(() => {})

  return {
    inserted: totalInserted,
    alreadyLinked: totalAlreadyLinked,
    alreadyActive: totalAlreadyActive,
    total: guiaIds.length,
  }
}
