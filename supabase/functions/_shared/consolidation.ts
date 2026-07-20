export function consolidateDebitos(debitos: any[]) {
  if (!debitos || debitos.length === 0) return null
  const first = debitos[0]
  const consolidated = {
    ...first,
    vlr_total: 0,
    vlr_original: 0,
    vlr_juros: 0,
    vlr_multa: 0,
    vlr_correcao: 0,
    vlr_honorarios: 0,
  }

  for (const d of debitos) {
    consolidated.vlr_total += Number(d.VlrTotalGuia || d.VlrParcela || 0)
    consolidated.vlr_original += Number(d.VlrOriginal || 0)
    consolidated.vlr_juros += Number(d.VlrJuros || 0)
    consolidated.vlr_multa += Number(d.VlrMulta || 0)
    consolidated.vlr_correcao += Number(d.VlrCorrecao || 0)
    consolidated.vlr_honorarios += Number(d.VlrHonorarios || 0)
  }
  return consolidated
}

export function consolidateViewRows(rows: any[]) {
  if (!rows || rows.length === 0) return null
  const first = rows[0]
  const consolidated = {
    ...first,
    vlr_total: 0,
    vlr_original: 0,
    vlr_juros: 0,
    vlr_multa: 0,
    vlr_correcao: 0,
    vlr_honorarios: 0,
  }

  for (const r of rows) {
    consolidated.vlr_total += Number(r.vlr_total || 0)
    consolidated.vlr_original += Number(r.vlr_original || 0)
    consolidated.vlr_juros += Number(r.vlr_juros || 0)
    consolidated.vlr_multa += Number(r.vlr_multa || 0)
    consolidated.vlr_correcao += Number(r.vlr_correcao || 0)
    consolidated.vlr_honorarios += Number(r.vlr_honorarios || 0)
  }
  return consolidated
}

export function groupDebitos(debitos: any[], groupMode: string) {
  const groupsMap = new Map<string, any>()
  for (const d of debitos) {
    let key = ''
    if (groupMode === 'cadastro') {
      key = `crc_${d.IdDevedor}`
    } else {
      key = `guia_${d.IdGuia}`
    }

    if (!groupsMap.has(key)) {
      groupsMap.set(key, {
        key,
        idDevedor: d.IdDevedor,
        idGuia: d.IdGuia,
        debitos: [],
      })
    }
    groupsMap.get(key).debitos.push(d)
  }
  return Array.from(groupsMap.values())
}

function normalizeMapPath(raw: any): string {
  if (typeof raw === 'string') return raw
  if (raw && typeof raw === 'object' && raw.table && raw.column) {
    return `${raw.table}.${raw.column}`
  }
  return ''
}

export function resolveVariableConsolidated(
  mapping: any,
  varName: string,
  viewRow: any,
  debitoFallback: any,
) {
  const mapPath = normalizeMapPath(mapping?.[varName])
  if (!mapPath) return ''

  if (viewRow) {
    if (mapPath === 'view_debitos_agrupados.vlr_total') return formatCurrency(viewRow.vlr_total)
    if (mapPath === 'view_debitos_agrupados.vlr_original')
      return formatCurrency(viewRow.vlr_original)
    if (mapPath === 'view_debitos_agrupados.vlr_juros') return formatCurrency(viewRow.vlr_juros)
    if (mapPath === 'view_debitos_agrupados.vlr_multa') return formatCurrency(viewRow.vlr_multa)
    if (mapPath === 'view_debitos_agrupados.vlr_correcao')
      return formatCurrency(viewRow.vlr_correcao)
    if (mapPath === 'view_debitos_agrupados.vlr_honorarios')
      return formatCurrency(viewRow.vlr_honorarios)
    if (mapPath === 'view_debitos_agrupados.Nome') return viewRow.Nome || ''
    if (mapPath === 'view_debitos_agrupados.CgcCpf') return viewRow.CgcCpf || ''
    if (mapPath === 'view_debitos_agrupados.Inscricao') return viewRow.Inscricao || ''
    if (mapPath === 'view_debitos_agrupados.ImovelEndereco') return viewRow.ImovelEndereco || ''
    if (mapPath === 'view_debitos_agrupados.tributo_descricao')
      return viewRow.tributo_descricao || ''
    if (mapPath === 'view_debitos_agrupados.tributo_abreviacao')
      return viewRow.tributo_abreviacao || ''
    if (mapPath === 'view_debitos_agrupados.ImovelBairro') return viewRow.ImovelBairro || ''
    if (mapPath === 'view_debitos_agrupados.ImovelCep') return viewRow.ImovelCep || ''
    if (mapPath === 'view_debitos_agrupados.ImovelLoteamento') return viewRow.ImovelLoteamento || ''
    if (mapPath === 'view_debitos_agrupados.Matricula') return viewRow.Matricula || ''
  }

  if (debitoFallback) {
    if (mapPath.startsWith('Contribuintes.')) {
      const field = mapPath.split('.')[1]
      return debitoFallback.Contribuintes?.[field] || ''
    }
    if (mapPath.startsWith('Fisicos.')) {
      const field = mapPath.split('.')[1]
      return debitoFallback.Fisicos?.[field] || ''
    }
    if (mapPath.startsWith('Tributos.')) {
      const field = mapPath.split('.')[1]
      return debitoFallback.Tributos?.[field] || ''
    }
    if (mapPath.startsWith('Debitos.')) {
      const field = mapPath.split('.')[1]
      const val = debitoFallback[field]
      if (
        [
          'VlrTotalGuia',
          'VlrParcela',
          'VlrOriginal',
          'VlrJuros',
          'VlrMulta',
          'VlrCorrecao',
          'VlrHonorarios',
        ].includes(field)
      ) {
        return formatCurrency(val)
      }
      return val || ''
    }
  }
  return ''
}

export function replaceVariablesConsolidated(
  text: string,
  mapping: any,
  viewRow: any,
  debitoFallback: any,
) {
  if (!text) return ''
  let replaced = text
  const regex = /\{\{([^}]+)\}\}/g
  const matches = [...text.matchAll(regex)]
  for (const m of matches) {
    const varName = m[1]
    const val = resolveVariableConsolidated(mapping, varName, viewRow, debitoFallback)
    replaced = replaced.replace(m[0], val)
  }
  return replaced
}

function formatCurrency(val: any) {
  const num = Number(val)
  if (isNaN(num)) return 'R$ 0,00'
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(num)
}
