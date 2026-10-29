import { formatCurrencyBRL } from './whatsapp-sender.ts'

export interface CarteiraItemWithCadastral {
  id: string
  carteira_id: string
  id_origem: number
  setor_origem: string
  total_debito: number
  qtd_parcelas: number
  exercicio_mais_antigo: number | null
  exercicio_mais_recente: number | null
  detalhes: any
  // Dados cadastrais resolvidos
  crc: number | null
  nome: string
  cpfCnpj: string
  inscricao: string
  endereco: string
  bairro: string
  tributo: string
}

function normalizeMapPath(raw: any): string {
  if (typeof raw === 'string') return raw
  if (raw && typeof raw === 'object' && raw.table && raw.column) {
    return `${raw.table}.${raw.column}`
  }
  return ''
}

/**
 * Resolve o valor de uma variável para um item de carteira.
 * Aceita as variáveis clássicas (contribuinte, cadastro, endereco, tributo, valor_total, valor_total_cadastro, etc.)
 * e também mapeamentos explícitos salvos em `mapeamento_variaveis`.
 */
export function resolveVariableForCarteiraItem(
  mapping: any,
  varName: string,
  item: CarteiraItemWithCadastral,
): string {
  const vLower = varName.toLowerCase().replace(/[^a-z0-9_]/g, '')

  // 1. Atalhos diretos por nome de variável (templates refis_2026_cadastro, refis_2026_geral, cobranca_iptu, etc.)
  if (vLower === 'contribuinte' || vLower === 'nome') {
    return item.nome || 'Contribuinte'
  }
  if (vLower === 'cadastro' || vLower === 'inscricao') {
    return item.inscricao || `Cad. #${item.id_origem}`
  }
  if (vLower === 'endereco') {
    return item.endereco || 'Endereço cadastral'
  }
  if (vLower === 'bairro') {
    return item.bairro || ''
  }
  if (vLower === 'tributo') {
    return item.tributo || item.setor_origem || 'Tributos Municipais'
  }
  if (
    vLower === 'valortotal' ||
    vLower === 'valor_total' ||
    vLower === 'valortotalcadastro' ||
    vLower === 'valor_total_cadastro' ||
    vLower === 'valor_a_pagar' ||
    vLower === 'valorapagador'
  ) {
    return formatCurrencyBRL(item.total_debito)
  }
  if (vLower === 'parcela' || vLower === 'qtd_parcelas' || vLower === 'qtdparcelas') {
    return item.qtd_parcelas ? `${item.qtd_parcelas} parcelas` : '1 parcela'
  }
  if (vLower === 'exercicio' || vLower === 'exercicios') {
    if (item.exercicio_mais_antigo && item.exercicio_mais_recente) {
      return item.exercicio_mais_antigo === item.exercicio_mais_recente
        ? String(item.exercicio_mais_recente)
        : `${item.exercicio_mais_antigo} a ${item.exercicio_mais_recente}`
    }
    return item.exercicio_mais_recente ? String(item.exercicio_mais_recente) : '2026'
  }
  if (vLower === 'data_vencimento' || vLower === 'datavencimento') {
    return 'Conforme REFIS 2026'
  }

  // 2. Mapeamento customizado em mapeamento_variaveis
  const mapPath = normalizeMapPath(mapping?.[varName])
  if (mapPath) {
    if (mapPath.includes('.Nome')) return item.nome || ''
    if (mapPath.includes('.CgcCpf')) return item.cpfCnpj || ''
    if (mapPath.includes('.Inscricao')) return item.inscricao || ''
    if (mapPath.includes('.ImovelEndereco')) return item.endereco || ''
    if (mapPath.includes('.ImovelBairro')) return item.bairro || ''
    if (mapPath.includes('.Abreviacao') || mapPath.includes('.Descricao')) return item.tributo || ''
    if (
      mapPath.includes('.VlrTotalGuia') ||
      mapPath.includes('.VlrParcela') ||
      mapPath.includes('.vlr_total') ||
      mapPath.includes('.total_debito')
    ) {
      return formatCurrencyBRL(item.total_debito)
    }
  }

  // 3. Fallback genérico para a variável
  return item.nome || 'Contribuinte'
}

/**
 * Substitui variáveis em texto corrido (SMS, e-mail)
 */
export function replaceVariablesForCarteiraItem(
  text: string,
  mapping: any,
  item: CarteiraItemWithCadastral,
): string {
  if (!text) return ''
  let replaced = text
  const regex = /\{\{([^}]+)\}\}/g
  const matches = [...text.matchAll(regex)]
  for (const m of matches) {
    const varName = m[1].trim()
    const val = resolveVariableForCarteiraItem(mapping, varName, item)
    replaced = replaced.replace(m[0], val)
  }
  return replaced
}
