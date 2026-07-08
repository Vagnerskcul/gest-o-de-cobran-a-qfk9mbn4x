export const TABLE_WHITELIST = ['DEBITOSMESV', 'FISICO3', 'GUIAS', 'IMOVEIS', 'CONTRIBUINTES']

export interface TableConfig {
  target: string
  conflictColumn: string
  fieldMap: Record<string, string>
}

export const TABLE_CONFIG: Record<string, TableConfig> = {
  GUIAS: {
    target: 'Guias',
    conflictColumn: 'IdGuia',
    fieldMap: { IDGUIA: 'IdGuia' },
  },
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
      VLRMULTA: 'VlrMulta',
      VLRTOTALGUIA: 'VlrTotalGuia',
      VLRORIGINAL: 'VlrOriginal',
      VLRCORRECAO: 'VlrCorrecao',
      VLRHONORARIOS: 'VlrHonorarios',
      VENCTO: 'Vencto',
      VLRPARCELA: 'VlrParcela',
      DESCONTO: 'Desconto',
      DTCORRECAO: 'DtCorrecao',
      STATUS: 'status',
    },
  },
}

export function mapRecord(
  record: Record<string, any>,
  fieldMap: Record<string, string>,
): Record<string, any> {
  const mapped: Record<string, any> = {}
  for (const [legacyKey, targetKey] of Object.entries(fieldMap)) {
    const value =
      record[legacyKey] ??
      record[legacyKey.toLowerCase()] ??
      record[legacyKey.toUpperCase()] ??
      record[legacyKey.replace(/_/g, '')]
    if (value !== undefined && value !== null) {
      mapped[targetKey] = value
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
      if (t.Abreviacao) tributoMap.set(String(t.Abreviacao), t.IdTributo)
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
    if (docto && tributoMap.has(String(docto))) {
      record.CodTributo = tributoMap.get(String(docto))
    }
    const origem = orig.IDORIGEM ?? orig.idorigem ?? orig.IdOrigem
    if (origem) {
      if (!validFisicos.has(Number(origem))) {
        record.IdOrigem = null
      }
      if (contribuinteMap.has(Number(origem)) && !record.IdDevedor) {
        record.IdDevedor = contribuinteMap.get(Number(origem))
      }
    }
    return record
  })
}
