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
