export const TABLE_WHITELIST = [
  'DEBITOSMESV',
  'FISICO3',
  'GUIAS',
  'IMOVEIS',
  'CONTRIBUINTES',
  'FISICOOUTROS',
  'CCM',
  'CCMSOCIOS',
]

export interface TableConfig {
  target: string
  conflictColumn: string
  fieldMap: Record<string, string>
}

const NUMERIC_FIELDS: Record<string, Set<string>> = {
  Guias: new Set(['IdGuia']),
  Contribuintes: new Set(['CRC']),
  Fisicos: new Set(['IdFisico', 'AreaTerreno', 'AreaEdificada']),
  Fisico_outros: new Set(['IdFisicoOutro', 'IdFisico', 'Crc']),
  Debitos: new Set([
    'IdParcela',
    'IdGuia',
    'IdOrigem',
    'CodTributo',
    'ExercicioLancto',
    'IdDevedor',
    'VlrJuros',
    'VlrMulta',
    'VlrTotalGuia',
    'VlrOriginal',
    'VlrCorrecao',
    'VlrHonorarios',
    'VlrParcela',
    'Desconto',
  ]),
}

const DATE_FIELDS: Record<string, Set<string>> = {
  Debitos: new Set(['Vencto', 'DtCorrecao']),
  Fisico_outros: new Set(['DtEntrada', 'DtSaida']),
}

function convertDate(value: any): string | null {
  if (!value) return null
  const str = String(value).trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.split('T')[0]
  const brMatch = str.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  if (brMatch) return `${brMatch[3]}-${brMatch[2]}-${brMatch[1]}`
  const d = new Date(str)
  if (!isNaN(d.getTime())) return d.toISOString().split('T')[0]
  return str
}

function normalizeEncoding(value: string): string {
  let result = value
    .replace(/Propriet\+?\?rio/gi, 'Proprietario')
    .replace(/Compromiss\+?\?rio/gi, 'Compromissario')
  result = result.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  result = result.replace(/[^\x00-\x7F]/g, '')
  return result.trim()
}

export const TABLE_CONFIG: Record<string, TableConfig> = {
  GUIAS: { target: 'Guias', conflictColumn: 'IdGuia', fieldMap: { IDGUIA: 'IdGuia' } },
  CONTRIBUINTES: {
    target: 'Contribuintes',
    conflictColumn: 'CRC',
    fieldMap: {
      CRC: 'CRC',
      NOME: 'Nome',
      CGCCPF: 'CgcCpf',
      EMAIL: 'Email',
      TELEFONES: 'Telefones',
      TPPESSOA: 'TpPessoa',
    },
  },
  FISICO3: {
    target: 'Fisicos',
    conflictColumn: 'IdFisico',
    fieldMap: {
      IDFISICO: 'IdFisico',
      SITUACAO: 'SituacaoFisico',
      INSCRICAO: 'Inscricao',
      ENDERECO: 'ImovelEndereco',
      CEP: 'ImovelCep',
      BAIRRO: 'ImovelBairro',
      LOTEAMENTO: 'ImovelLoteamento',
      QUADRA: 'ImovelQuadra',
      LOTES: 'ImovelLotes',
      AREATEERRENO: 'AreaTerreno',
      AREAEDIFICADA: 'AreaEdificada',
      TPCONSTRUCAO: 'TpConstrucao',
      MATRICULA: 'Matricula',
      CODZONA: 'CodZona',
      IDLOTEAMENTO: 'IdLoteamento',
    },
  },
  IMOVEIS: {
    target: 'Fisicos',
    conflictColumn: 'IdFisico',
    fieldMap: {
      IDFISICO: 'IdFisico',
      SITUACAO: 'SituacaoFisico',
      INSCRICAO: 'Inscricao',
      ENDERECO: 'ImovelEndereco',
      CEP: 'ImovelCep',
      BAIRRO: 'ImovelBairro',
      LOTEAMENTO: 'ImovelLoteamento',
      QUADRA: 'ImovelQuadra',
      LOTES: 'ImovelLotes',
      AREATEERRENO: 'AreaTerreno',
      AREAEDIFICADA: 'AreaEdificada',
      TPCONSTRUCAO: 'TpConstrucao',
      MATRICULA: 'Matricula',
      CODZONA: 'CodZona',
      IDLOTEAMENTO: 'IdLoteamento',
    },
  },
  FISICOOUTROS: {
    target: 'Fisico_outros',
    conflictColumn: 'IdFisicoOutro',
    fieldMap: {
      IDFISICOOUTRO: 'IdFisicoOutro',
      IDFISICO: 'IdFisico',
      CRC: 'Crc',
      IDENTIFICACAO: 'Identificacao',
      DTENTRADA: 'DtEntrada',
      DTSAIDA: 'DtSaida',
      EHPRINCIPAL: 'EhPrincipal',
    },
  },
  DEBITOSMESV: {
    target: 'Debitos',
    conflictColumn: 'IdParcela',
    fieldMap: {
      IDPARCELA: 'IdParcela',
      IDGUIA: 'IdGuia',
      SETORORIGEM: 'SetorOrigem',
      IDORIGEM: 'IdOrigem',
      EXERCICIO: 'ExercicioLancto',
      SETORDEVEDOR: 'SetorDevedor',
      IDDEVEDOR: 'IdDevedor',
      VLRJUROS: 'VlrJuros',
      JUROS: 'VlrJuros',
      VLRMULTA: 'VlrMulta',
      MULTA: 'VlrMulta',
      VLRTOTALGUIA: 'VlrTotalGuia',
      TOTAL: 'VlrTotalGuia',
      VLRORIGINAL: 'VlrOriginal',
      ORIGINAL: 'VlrOriginal',
      VLRCORRECAO: 'VlrCorrecao',
      CORRECAO: 'VlrCorrecao',
      VLRHONORARIOS: 'VlrHonorarios',
      HONORARIOS: 'VlrHonorarios',
      VENCTO: 'Vencto',
      VLRPARCELA: 'VlrParcela',
      DESCONTO: 'Desconto',
      DTCORRECAO: 'DtCorrecao',
      STATUS: 'status',
      DOCTO: 'CodTributo',
    },
  },
}

export function mapRecord(
  record: Record<string, any>,
  fieldMap: Record<string, string>,
  targetTable: string,
): Record<string, any> {
  const numericFields = NUMERIC_FIELDS[targetTable] || new Set()
  const dateFields = DATE_FIELDS[targetTable] || new Set()
  const mapped: Record<string, any> = {}

  for (const [legacyKey, targetKey] of Object.entries(fieldMap)) {
    const value =
      record[legacyKey] ??
      record[legacyKey.toLowerCase()] ??
      record[legacyKey.toUpperCase()] ??
      record[legacyKey.replace(/_/g, '')]

    if (value !== undefined && value !== null && value !== '') {
      if (typeof value === 'string' && value.trim().toUpperCase() === 'NULL') {
        continue
      }

      if (numericFields.has(targetKey)) {
        let numStr = String(value).trim()
        if (numStr.includes(',') && numStr.includes('.')) {
          numStr = numStr.replace(/\./g, '').replace(',', '.')
        } else if (numStr.includes(',')) {
          numStr = numStr.replace(',', '.')
        }

        const num = Number(numStr)
        if (!isNaN(num)) mapped[targetKey] = num
      } else if (dateFields.has(targetKey)) {
        const date = convertDate(value)
        if (date) mapped[targetKey] = date
      } else {
        if (targetKey === 'Identificacao' && typeof value === 'string') {
          mapped[targetKey] = normalizeEncoding(value)
        } else {
          mapped[targetKey] = value
        }
      }
    }
  }
  return mapped
}

export async function enrichDebitos(
  supabase: any,
  mappedRecords: Record<string, any>[],
  originalRecords: Record<string, any>[],
): Promise<Record<string, any>[]> {
  const doctoValues = new Set<string>()
  const origemValues = new Set<number>()

  originalRecords.forEach((r) => {
    const docto = r.DOCTO ?? r.docto ?? r.Docto
    if (docto) doctoValues.add(String(docto))
    const origem = r.IDORIGEM ?? r.idorigem ?? r.IdOrigem
    if (origem) origemValues.add(Number(origem))
  })

  const tributoMap = new Map<string, number>()
  if (doctoValues.size > 0) {
    const { data: tributos } = await supabase
      .from('Tributos')
      .select('IdTributo, Abreviacao')
      .in('Abreviacao', Array.from(doctoValues))
    tributos?.forEach((t: any) => {
      if (t.Abreviacao) tributoMap.set(String(t.Abreviacao), Number(t.IdTributo))
    })
  }

  const validFisicos = new Set<number>()
  const contribuinteMap = new Map<number, number>()

  if (origemValues.size > 0) {
    const { data: fisicos } = await supabase
      .from('Fisicos')
      .select('IdFisico')
      .in('IdFisico', Array.from(origemValues))
    fisicos?.forEach((f: any) => validFisicos.add(Number(f.IdFisico)))

    const { data: fisicoOutros } = await supabase
      .from('Fisico_outros')
      .select('IdFisico, Crc, EhPrincipal')
      .in('IdFisico', Array.from(origemValues))
    fisicoOutros?.forEach((f: any) => {
      if (f.IdFisico && f.Crc) {
        const id = Number(f.IdFisico)
        if (f.EhPrincipal === 'S' || !contribuinteMap.has(id)) {
          contribuinteMap.set(id, Number(f.Crc))
        }
      }
    })
  }

  return mappedRecords.map((record, idx) => {
    const orig = originalRecords[idx]
    const docto = orig.DOCTO ?? orig.docto ?? orig.Docto
    if (docto) {
      if (tributoMap.has(String(docto))) {
        record.CodTributo = Number(tributoMap.get(String(docto)))
      } else if (!isNaN(Number(docto))) {
        record.CodTributo = Number(docto)
      }
    }
    const origem = orig.IDORIGEM ?? orig.idorigem ?? orig.IdOrigem
    if (origem) {
      if (!validFisicos.has(Number(origem))) {
        record.IdOrigem = null
      }
      if (contribuinteMap.has(Number(origem)) && !record.IdDevedor) {
        record.IdDevedor = Number(contribuinteMap.get(Number(origem)))
      }
    }
    return record
  })
}

export async function enrichFisicoOutros(
  supabase: any,
  mappedRecords: Record<string, any>[],
): Promise<Record<string, any>[]> {
  const fisicoIds = new Set<number>()
  const crcValues = new Set<number>()

  mappedRecords.forEach((r) => {
    if (r.IdFisico != null) fisicoIds.add(Number(r.IdFisico))
    if (r.Crc != null) crcValues.add(Number(r.Crc))
  })

  const validFisicos = new Set<number>()
  if (fisicoIds.size > 0) {
    const { data: fisicos } = await supabase
      .from('Fisicos')
      .select('IdFisico')
      .in('IdFisico', Array.from(fisicoIds))
    fisicos?.forEach((f: any) => validFisicos.add(Number(f.IdFisico)))
  }

  const validCrcs = new Set<number>()
  if (crcValues.size > 0) {
    const { data: contribuintes } = await supabase
      .from('Contribuintes')
      .select('CRC')
      .in('CRC', Array.from(crcValues))
    contribuintes?.forEach((c: any) => validCrcs.add(Number(c.CRC)))
  }

  return mappedRecords.map((record) => {
    if (record.IdFisico != null && !validFisicos.has(Number(record.IdFisico))) {
      console.warn(
        `[FISICOOUTROS] IdFisico ${record.IdFisico} not found in Fisicos, setting to NULL`,
      )
      record.IdFisico = null
    }
    if (record.Crc != null && !validCrcs.has(Number(record.Crc))) {
      console.warn(`[FISICOOUTROS] CRC ${record.Crc} not found in Contribuintes, setting to NULL`)
      record.Crc = null
    }
    if (!record.Identificacao) {
      record.Identificacao = 'Nao Informado'
    }
    return record
  })
}
