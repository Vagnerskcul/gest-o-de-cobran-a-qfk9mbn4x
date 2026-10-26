import { supabase } from '@/lib/supabase/client'

export type SetorOrigemType = 'Imobiliario' | 'Mobiliario' | 'Contribuintes'
export type SituacaoParcelaType = 'Normal' | 'Dividaativa' | 'Ajuizada'

export interface CarteiraDebitoFiltros {
  setorOrigem: SetorOrigemType
  exercicios: string[] // ex: ['2018', '2019', '2020']
  situacoes: SituacaoParcelaType[] // ex: ['Dividaativa', 'Ajuizada']
  tributos?: string // ex: "1, 2, 3"
  idOrigemIni?: string
  idOrigemFim?: string
  valorMin?: string // digitado pelo usuário em pt-BR (ex: "1.500,50") ou já formatado
  valorMax?: string // digitado pelo usuário em pt-BR (ex: "50.000,00")
}

export interface CarteiraDebitoItem {
  IdOrigem: number
  SetorOrigem: string
  TotalDebito: number
  QtdParcelas: number
  ExercicioMaisAntigo: number
  ExercicioMaisRecente: number
}

export interface CarteiraDebitoResponse {
  dados: CarteiraDebitoItem[]
  sucesso: boolean
  erro: {
    codigo?: string | number
    mensagem?: string
    detalhes?: any
  } | null
}

export interface CriarCarteiraResultado {
  success: boolean
  carteiraId?: string
  totalItens?: number
  totalValor?: number
  error?: string
}

/**
 * Cria uma carteira de cobrança a partir dos cadastros selecionados na consulta tributária.
 * Salva a carteira em 'carteiras' e os itens em 'carteira_itens'.
 */
export async function criarCarteiraDeConsulta(params: {
  nome: string
  responsavel?: string | null
  filtrosOrigem: CarteiraDebitoFiltros
  itens: CarteiraDebitoItem[]
  userId?: string | null
}): Promise<CriarCarteiraResultado> {
  const { nome, responsavel, filtrosOrigem, itens, userId } = params

  if (!itens || itens.length === 0) {
    return { success: false, error: 'Nenhum cadastro selecionado para criar a carteira.' }
  }

  const cleanNome = (nome || '').trim()
  if (!cleanNome) {
    return { success: false, error: 'O nome da carteira é obrigatório.' }
  }

  const totalValor = itens.reduce((acc, it) => acc + (Number(it.TotalDebito) || 0), 0)

  // 1. Inserir a carteira
  const { data: carteira, error: cartErr } = await supabase
    .from('carteiras')
    .insert({
      nome: cleanNome,
      responsavel: responsavel || null,
      status: 'Ativa',
      origem_criacao: 'consulta_tributaria',
      filtros_origem: filtrosOrigem as any,
      total_cadastros: itens.length,
      total_valor: totalValor,
      tipo_agrupamento: 'cadastro',
      user_id: userId || null,
    } as any)
    .select()
    .single()

  if (cartErr || !carteira) {
    return { success: false, error: `Erro ao criar carteira: ${cartErr?.message}` }
  }

  // 2. Inserir os itens da carteira em lotes de 500
  const CHUNK_SIZE = 500
  const carteiraItensPayload = itens.map((item) => ({
    carteira_id: carteira.id,
    id_origem: item.IdOrigem,
    setor_origem: item.SetorOrigem,
    total_debito: Number(item.TotalDebito) || 0,
    qtd_parcelas: item.QtdParcelas || 0,
    exercicio_mais_antigo: item.ExercicioMaisAntigo || null,
    exercicio_mais_recente: item.ExercicioMaisRecente || null,
    detalhes: {
      origem_consulta: 'CarteiraDebitos',
    },
  }))

  for (let i = 0; i < carteiraItensPayload.length; i += CHUNK_SIZE) {
    const chunk = carteiraItensPayload.slice(i, i + CHUNK_SIZE)
    const { error: insErr } = await supabase.from('carteira_itens' as any).insert(chunk)

    if (insErr) {
      console.error('Erro ao inserir itens da carteira:', insErr)
      // Se falhar parcialmente, tenta continuar mas loga
    }
  }

  return {
    success: true,
    carteiraId: carteira.id,
    totalItens: itens.length,
    totalValor,
  }
}

/**
 * Normaliza valores em moeda pt-BR ("1.500,50" ou "1500.50") para número com ponto decimal ("1500.50")
 * Retorna "" se vazio.
 */
export function formatMoedaToApi(val?: string | number | null): string {
  if (val === undefined || val === null || val === '') return ''
  if (typeof val === 'number') {
    return isNaN(val) ? '' : val.toFixed(2)
  }
  let str = String(val).trim()
  if (!str) return ''
  // Remove 'R$', espaços
  str = str.replace(/^R\$\s?/, '').trim()
  if (str.includes(',') && str.includes('.')) {
    // 1.500,50 -> 1500.50
    str = str.replace(/\./g, '').replace(',', '.')
  } else if (str.includes(',')) {
    str = str.replace(',', '.')
  }
  const parsed = parseFloat(str)
  if (isNaN(parsed)) return ''
  return parsed.toFixed(2)
}

/**
 * Executa a query CarteiraDebitos na Edge Function backend
 */
export async function consultarCarteiraDebitos(
  filtros: CarteiraDebitoFiltros,
): Promise<CarteiraDebitoResponse> {
  const setor = filtros.setorOrigem || 'Imobiliario'
  const exercicioStr = (filtros.exercicios || []).filter(Boolean).join(',')
  const situacaoStr = (filtros.situacoes || []).filter(Boolean).join(',')
  const tributoStr = (filtros.tributos || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .join(',')

  const idOrigemIniStr = (filtros.idOrigemIni || '').trim()
  const idOrigemFimStr = (filtros.idOrigemFim || '').trim()

  const valorMinStr = formatMoedaToApi(filtros.valorMin)
  const valorMaxStr = formatMoedaToApi(filtros.valorMax)

  // Os 8 parâmetros obrigatórios, todos como texto, "" para sem filtro
  const parameters = [
    { name: '@SetorOrigem', value: setor },
    { name: '@Exercicio', value: exercicioStr },
    { name: '@Situacao', value: situacaoStr },
    { name: '@Tributo', value: tributoStr },
    { name: '@IdOrigemIni', value: idOrigemIniStr },
    { name: '@IdOrigemFim', value: idOrigemFimStr },
    { name: '@ValorMin', value: valorMinStr },
    { name: '@ValorMax', value: valorMaxStr },
  ]

  const { data, error } = await supabase.functions.invoke('consulta-tributaria', {
    body: {
      nomeQuery: 'CarteiraDebitos',
      parameters,
    },
  })
  if (error) {
    return {
      dados: [],
      sucesso: false,
      erro: {
        mensagem: error.message || 'Falha na comunicação com a Edge Function.',
      },
    }
  }

  return (
    data || {
      dados: [],
      sucesso: false,
      erro: { mensagem: 'Nenhum dado retornado da função.' },
    }
  )
}
