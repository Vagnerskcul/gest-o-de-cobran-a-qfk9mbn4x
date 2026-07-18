const COLUMN_TO_VIEW_MAP: Record<string, string> = {
  'Debitos.VlrParcela': 'vlr_total',
  'Debitos.VlrOriginal': 'vlr_original',
  'Debitos.VlrJuros': 'vlr_juros',
  'Debitos.VlrMulta': 'vlr_multa',
  'Debitos.VlrCorrecao': 'vlr_correcao',
  'Debitos.VlrHonorarios': 'vlr_honorarios',
  'Debitos.VlrTotalGuia': 'vlr_total_guia',
  'Debitos.ExercicioLancto': 'ExercicioLancto',
  'Debitos.IdGuia': 'IdGuia',
  'Contribuintes.Nome': 'Nome',
  'Contribuintes.CgcCpf': 'CgcCpf',
  'Contribuintes.CRC': 'CRC',
  'Fisicos.Inscricao': 'Inscricao',
  'Fisicos.ImovelEndereco': 'ImovelEndereco',
  'Fisicos.ImovelBairro': 'ImovelBairro',
  'Fisicos.ImovelCep': 'ImovelCep',
  'Fisicos.ImovelLoteamento': 'ImovelLoteamento',
  'Fisicos.Matricula': 'Matricula',
  'Fisicos.ImovelQuadra': 'ImovelQuadra',
  'Fisicos.ImovelLotes': 'ImovelLotes',
  'Tributos.Descricao': 'tributo_descricao',
  'Tributos.Abreviacao': 'tributo_abreviacao',
  'Consolidado.vlr_total': 'vlr_total',
  'Consolidado.vlr_original': 'vlr_original',
  'Consolidado.vlr_juros': 'vlr_juros',
  'Consolidado.vlr_multa': 'vlr_multa',
  'Consolidado.vlr_correcao': 'vlr_correcao',
  'Consolidado.vlr_honorarios': 'vlr_honorarios',
}

const DEFAULT_VAR_MAPPINGS: Record<string, string> = {
  valor_total: 'vlr_total',
  valor_original: 'vlr_original',
  valor_juros: 'vlr_juros',
  valor_multa: 'vlr_multa',
  valor_correcao: 'vlr_correcao',
  valor_honorarios: 'vlr_honorarios',
  valor_total_guia: 'vlr_total_guia',
  num_parcelas: 'num_parcelas',
  exercicio: 'ExercicioLancto',
  nome: 'Nome',
  cgccpf: 'CgcCpf',
  cpf_cnpj: 'CgcCpf',
  inscricao: 'Inscricao',
  endereco: 'ImovelEndereco',
  bairro: 'ImovelBairro',
  cep: 'ImovelCep',
  matricula: 'Matricula',
  tributo: 'tributo_descricao',
  tributo_descricao: 'tributo_descricao',
  tributo_abreviacao: 'tributo_abreviacao',
  valor_total_cadastro: 'vlr_total',
}

const CURRENCY_COLS = new Set([
  'VlrOriginal',
  'VlrJuros',
  'VlrMulta',
  'VlrCorrecao',
  'VlrHonorarios',
  'VlrTotalGuia',
  'VlrParcela',
])
const CURRENCY_VIEW_COLS = new Set([
  'vlr_total',
  'vlr_original',
  'vlr_juros',
  'vlr_multa',
  'vlr_correcao',
  'vlr_honorarios',
  'vlr_total_guia',
])

function formatValue(val: any, column: string, isViewCol: boolean): string {
  if (val == null) return ''
  let strVal = String(val).trim()
  const curSet = isViewCol ? CURRENCY_VIEW_COLS : CURRENCY_COLS
  if (curSet.has(column)) {
    const num = Number(val)
    if (!isNaN(num)) {
      strVal = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(num)
    }
  }
  strVal = strVal.replace(/\s+/g, ' ')
  return strVal
}

function resolveViewField(viewRow: any, viewColumn: string): any {
  if (!viewRow) return null
  if (viewColumn === 'ImovelEndereco') {
    return [
      viewRow.ImovelEndereco,
      viewRow.ImovelQuadra ? `Q. ${viewRow.ImovelQuadra}` : '',
      viewRow.ImovelLotes ? `L. ${viewRow.ImovelLotes}` : '',
    ]
      .filter(Boolean)
      .join(', ')
  }
  return viewRow[viewColumn]
}

export function resolveVariable(mapping: any, varName: string, debito: any): string {
  if (!mapping || !mapping[varName]) return ''
  const { table, column } = mapping[varName]
  let val: any = null
  if (table === 'Debitos') {
    val = debito[column]
  } else if (table === 'Contribuintes' && debito.Contribuintes) {
    val = debito.Contribuintes[column]
  } else if (table === 'Fisicos' && debito.Fisicos) {
    if (column === 'ImovelEndereco') {
      val = [
        debito.Fisicos.ImovelEndereco,
        debito.Fisicos.ImovelQuadra ? `Q. ${debito.Fisicos.ImovelQuadra}` : '',
        debito.Fisicos.ImovelLotes ? `L. ${debito.Fisicos.ImovelLotes}` : '',
      ]
        .filter(Boolean)
        .join(', ')
    } else {
      val = debito.Fisicos[column]
    }
  } else if (table === 'Tributos' && debito.Tributos) {
    val = debito.Tributos[column]
  }
  return formatValue(val, column, false)
}

export function resolveVariableConsolidated(
  mapping: any,
  varName: string,
  viewRow: any,
  debitoFallback: any,
): string {
  if (mapping && mapping[varName]) {
    const { table, column } = mapping[varName]
    const key = `${table}.${column}`
    const viewColumn = COLUMN_TO_VIEW_MAP[key]
    if (viewColumn && viewRow) {
      const val = resolveViewField(viewRow, viewColumn)
      return formatValue(val, viewColumn, true)
    }
    return resolveVariable(mapping, varName, debitoFallback)
  }
  const defaultCol = DEFAULT_VAR_MAPPINGS[varName]
  if (defaultCol && viewRow) {
    const val = resolveViewField(viewRow, defaultCol)
    return formatValue(val, defaultCol, true)
  }
  return ''
}

export function replaceVariables(text: string, mapping: any, debito: any): string {
  if (!text) return ''
  return text.replace(/\{\{\s*([\w-]+)\s*\}\}/g, (_, varName) =>
    resolveVariable(mapping, varName, debito),
  )
}

export function replaceVariablesConsolidated(
  text: string,
  mapping: any,
  viewRow: any,
  debitoFallback: any,
): string {
  if (!text) return ''
  return text.replace(/\{\{\s*([\w-]+)\s*\}\}/g, (_, varName) =>
    resolveVariableConsolidated(mapping, varName, viewRow, debitoFallback),
  )
}

export function consolidateViewRows(rows: any[]): any {
  if (!rows || rows.length === 0) return null
  const f = rows[0]
  const sum = (col: string) => rows.reduce((s, r) => s + (Number(r[col]) || 0), 0)
  const trim = (v: any) => (v != null ? String(v).trim() : null)
  return {
    IdGuia: f.IdGuia,
    CodTributo: f.CodTributo,
    ExercicioLancto: f.ExercicioLancto,
    IdOrigem: f.IdOrigem,
    IdDevedor: f.IdDevedor,
    Inscricao: trim(f.Inscricao),
    ImovelEndereco: trim(f.ImovelEndereco),
    ImovelBairro: trim(f.ImovelBairro),
    ImovelCep: trim(f.ImovelCep),
    ImovelLoteamento: trim(f.ImovelLoteamento),
    Matricula: trim(f.Matricula),
    ImovelQuadra: trim(f.ImovelQuadra),
    ImovelLotes: trim(f.ImovelLotes),
    Nome: trim(f.Nome),
    CgcCpf: trim(f.CgcCpf),
    CRC: f.CRC,
    tributo_descricao: trim(f.tributo_descricao),
    tributo_abreviacao: trim(f.tributo_abreviacao),
    vlr_total: sum('vlr_total'),
    vlr_total_guia: sum('vlr_total_guia'),
    vlr_original: sum('vlr_original'),
    vlr_correcao: sum('vlr_correcao'),
    vlr_juros: sum('vlr_juros'),
    vlr_multa: sum('vlr_multa'),
    vlr_honorarios: sum('vlr_honorarios'),
    num_parcelas: sum('num_parcelas'),
  }
}

export function consolidateDebitos(debitos: any[]): any {
  if (!debitos || debitos.length === 0) return null
  const f = debitos[0]
  const sum = (col: string) => debitos.reduce((s, d) => s + (Number(d[col]) || 0), 0)
  const max = (col: string) => Math.max(...debitos.map((d) => Number(d[col]) || 0))
  const trim = (v: any) => (v != null ? String(v).trim() : null)
  return {
    IdGuia: f.IdGuia,
    CodTributo: f.CodTributo,
    ExercicioLancto: f.ExercicioLancto,
    IdOrigem: f.IdOrigem,
    IdDevedor: f.IdDevedor,
    Inscricao: trim(f.Fisicos?.Inscricao),
    ImovelEndereco: trim(f.Fisicos?.ImovelEndereco),
    ImovelBairro: trim(f.Fisicos?.ImovelBairro),
    ImovelCep: trim(f.Fisicos?.ImovelCep),
    ImovelLoteamento: trim(f.Fisicos?.ImovelLoteamento),
    Matricula: trim(f.Fisicos?.Matricula),
    ImovelQuadra: trim(f.Fisicos?.ImovelQuadra),
    ImovelLotes: trim(f.Fisicos?.ImovelLotes),
    Nome: trim(f.Contribuintes?.Nome),
    CgcCpf: trim(f.Contribuintes?.CgcCpf),
    CRC: f.IdDevedor,
    tributo_descricao: trim(f.Tributos?.Descricao),
    tributo_abreviacao: trim(f.Tributos?.Abreviacao),
    vlr_total: sum('VlrParcela'),
    vlr_total_guia: max('VlrTotalGuia'),
    vlr_original: sum('VlrOriginal'),
    vlr_correcao: sum('VlrCorrecao'),
    vlr_juros: sum('VlrJuros'),
    vlr_multa: sum('VlrMulta'),
    vlr_honorarios: sum('VlrHonorarios'),
    num_parcelas: debitos.length,
  }
}

export interface DebitoGroup {
  key: string
  debitos: any[]
  idDevedor: number | null
  idGuia: number | null
}

export function groupDebitos(debitos: any[], agrupamento: string): DebitoGroup[] {
  const mode = agrupamento || 'guia'
  const map = new Map<string, DebitoGroup>()
  for (const d of debitos) {
    const key = mode === 'cadastro' ? `crc_${d.IdDevedor}` : `guia_${d.IdGuia}`
    if (!map.has(key)) {
      map.set(key, { key, debitos: [], idDevedor: d.IdDevedor, idGuia: d.IdGuia })
    }
    map.get(key)!.debitos.push(d)
  }
  return Array.from(map.values())
}
