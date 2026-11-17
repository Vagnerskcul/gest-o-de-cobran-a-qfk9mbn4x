/**
 * Resolvedor de variáveis de template de e-mail compartilhado entre edge functions.
 *
 * Garante que qualquer variável declarada no corpo/assunto ({{nome}}, {{cadastro}},
 * {{endereco}}, {{valor_total}}, etc.) seja substituída pelo valor correto do
 * destinatário no momento do disparo, funcionando para:
 * - Envio de teste (process-campanha, isTest)
 * - Campanhas em lote (process-campanha, canal Email)
 * - Cobrança de carteira (typebot-webhook, canal Email)
 *
 * Regras de resolução (nesta ordem):
 * 1. Mapeamento explícito salvo em `mapeamento_variaveis`
 *    (ex.: { nome: { table: 'Contribuintes', column: 'Nome' } })
 * 2. Atalhos conhecidos pelo nome da variável (nome, cadastro, endereco, valor_total...)
 * 3. Fallback: nome do contribuinte (ou valor de teste informado)
 *
 * Compatível com templates antigos sem mapeamento salvo: os atalhos (2) cobrem
 * as variáveis padrão nome, cadastro, endereco e valor_total.
 */

export interface ContribuinteVarsSource {
  crc?: number | string | null
  nome?: string | null
  cpfCnpj?: string | null
  email?: string | null
  inscricao?: string | null
  endereco?: string | null
  bairro?: string | null
  tributo?: string | null
  valorTotal?: number | string | null
  qtdParcelas?: number | null
  exercicioMaisAntigo?: number | null
  exercicioMaisRecente?: number | null
  /**
   * Linhas adicionais do cadastro (ex.: imóveis vinculados ao CRC, de Fisicos).
   * Quando o mapeamento aponta para uma coluna não coberta pelos campos acima,
   * procura o valor nessas linhas pelo nome da coluna (case-insensitive).
   */
  srcRows?: Array<Record<string, any>> | null
}

export interface ResolveVariableOptions {
  /** Valores de teste por variável (ex.: testName do modal de disparo) */
  overrides?: Record<string, string> | null
  /** Valor usado quando a variável parece ser um nome e não há fonte melhor */
  fallbackNome?: string
}

/** Formata número no padrão BRL (R$ 1.234,56). */
export function formatCurrencyBRL(value: number | string | null | undefined): string {
  const n = Number(value || 0)
  if (!isFinite(n)) return formatCurrencyBRL(0)
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

/**
 * Extrai a lista ordenada de variáveis declaradas nos textos ({{nome}} -> "nome").
 */
export function extractTemplateVariables(...texts: (string | null | undefined)[]): string[] {
  const vars: string[] = []
  for (const text of texts) {
    if (!text) continue
    const regex = /\{\{\s*([\w-]+)\s*\}\}/g
    let match: RegExpExecArray | null
    while ((match = regex.exec(text)) !== null) {
      if (!vars.includes(match[1])) vars.push(match[1])
    }
  }
  return vars
}

function normalizeMapPath(raw: any): string {
  if (typeof raw === 'string') return raw
  if (raw && typeof raw === 'object' && raw.table && raw.column) {
    return `${raw.table}.${raw.column}`
  }
  return ''
}

function normalizeMapping(mapping: any): Record<string, string> {
  const result: Record<string, string> = {}
  if (!mapping || typeof mapping !== 'object') return result
  for (const [key, value] of Object.entries(mapping)) {
    const cleanKey = String(key).trim().replace(/^\{\{/, '').replace(/\}\}$/, '').trim()
    const path = normalizeMapPath(value)
    if (cleanKey && path) result[cleanKey] = path
  }
  return result
}

function mapPathValue(mapPath: string, src: ContribuinteVarsSource): string {
  const path = mapPath.toLowerCase()
  const str = (v: any) => (v === null || v === undefined ? '' : String(v).trim())
  const isCurrency = (p: string) =>
    p.includes('vlrparcela') ||
    p.includes('vlrtotalguia') ||
    p.includes('vlr_total') ||
    p.includes('valor_total') ||
    p.includes('total_debito')

  // Valor de débito consolidado (qualquer mapeamento de valor conhecido)
  if (isCurrency(path)) {
    return src.valorTotal !== null && src.valorTotal !== undefined
      ? formatCurrencyBRL(Number(src.valorTotal))
      : ''
  }

  // Colunas tratadas por campo dedicado da fonte
  const dedicated: Record<string, string> = {
    'contribuintes.nome': str(src.nome),
    'contribuintes.cgccpf': str(src.cpfCnpj),
    'contribuintes.crc': str(src.crc),
    'contribuintes.email': str(src.email),
    'fisicos.inscricao': str(src.inscricao),
    'fisicos.imovelendereco': str(src.endereco),
    'fisicos.imovelbairro': str(src.bairro),
    'fisicos.idfisico': str(src.inscricao),
    'tributos.abreviacao': str(src.tributo),
    'tributos.descricao': str(src.tributo),
    'debitos.exerciciolancto':
      src.exercicioMaisAntigo && src.exercicioMaisRecente
        ? src.exercicioMaisAntigo === src.exercicioMaisRecente
          ? String(src.exercicioMaisRecente)
          : `${src.exercicioMaisAntigo} a ${src.exercicioMaisRecente}`
        : src.exercicioMaisRecente
          ? String(src.exercicioMaisRecente)
          : '',
  }
  for (const [key, value] of Object.entries(dedicated)) {
    if (path.includes(key)) return value
  }

  // Coluna genérica: procura em srcRows pelo nome da coluna (ex.: Fisicos -> Quadra)
  if (Array.isArray(src.srcRows) && src.srcRows.length > 0) {
    const columnName = mapPath.split('.').pop() || ''
    if (columnName) {
      const target = columnName.toLowerCase().replace(/[^a-z0-9]/g, '')
      for (const row of src.srcRows) {
        if (!row || typeof row !== 'object') continue
        for (const [k, v] of Object.entries(row)) {
          if (
            k.toLowerCase().replace(/[^a-z0-9]/g, '') === target &&
            v !== null &&
            v !== undefined
          ) {
            return isCurrency(k.toLowerCase()) ? formatCurrencyBRL(Number(v)) : String(v).trim()
          }
        }
      }
    }
  }

  return ''
}

/**
 * Resolve o valor de UMA variável para um destinatário.
 */
export function resolveEmailVariable(
  varName: string,
  mapping: any,
  src: ContribuinteVarsSource,
  opts: ResolveVariableOptions = {},
): string {
  const cleanName = String(varName || '')
    .trim()
    .replace(/^\{\{/, '')
    .replace(/\}\}$/, '')
    .trim()
  const vLower = cleanName.toLowerCase().replace(/[^a-z0-9_]/g, '')
  const str = (v: any) => (v === null || v === undefined ? '' : String(v).trim())
  const fallbackNome = (opts.fallbackNome || '').trim() || str(src.nome) || 'Contribuinte'

  // 0. Valor de teste informado explicitamente tem prioridade
  if (opts.overrides) {
    for (const [k, val] of Object.entries(opts.overrides)) {
      if (k.toLowerCase().replace(/[^a-z0-9_]/g, '') === vLower && val !== '') {
        return String(val)
      }
    }
  }

  // 1. Mapeamento explícito salvo com o template
  const normMapping = normalizeMapping(mapping)
  const mapPath = normMapping[cleanName] || normMapping[cleanName.toLowerCase()]
  if (mapPath) {
    const mapped = mapPathValue(mapPath, src)
    if (mapped !== '') return mapped
    // Mapeado mas sem valor na fonte: cai nos atalhos conhecidos abaixo
  }

  // 2. Atalhos conhecidos pelo nome da variável (defaults p/ templates antigos)
  if (vLower === 'contribuinte' || vLower === 'nome') return fallbackNome
  if (vLower === 'cadastro' || vLower === 'inscricao')
    return str(src.inscricao) || (src.crc ? `CRC ${src.crc}` : '')
  if (vLower === 'endereco') return str(src.endereco) || 'Endereço cadastral'
  if (vLower === 'bairro') return str(src.bairro)
  if (vLower === 'tributo') return str(src.tributo) || 'Tributos Municipais'
  if (vLower === 'cpf' || vLower === 'cpfcnpj' || vLower === 'cnpj' || vLower === 'cgccpf')
    return str(src.cpfCnpj)
  if (vLower === 'email') return str(src.email)
  if (
    vLower === 'valortotal' ||
    vLower === 'valor_total' ||
    vLower === 'valortotalcadastro' ||
    vLower === 'valor_total_cadastro' ||
    vLower === 'valor_a_pagar' ||
    vLower === 'valorapagar' ||
    vLower === 'valor'
  ) {
    return formatCurrencyBRL(src.valorTotal ? Number(src.valorTotal) : 0)
  }
  if (vLower === 'parcela' || vLower === 'qtd_parcelas' || vLower === 'qtdparcelas') {
    return src.qtdParcelas ? `${src.qtdParcelas} parcelas` : '1 parcela'
  }
  if (vLower === 'exercicio' || vLower === 'exercicios') {
    if (src.exercicioMaisAntigo && src.exercicioMaisRecente) {
      return src.exercicioMaisAntigo === src.exercicioMaisRecente
        ? String(src.exercicioMaisRecente)
        : `${src.exercicioMaisAntigo} a ${src.exercicioMaisRecente}`
    }
    return src.exercicioMaisRecente ? String(src.exercicioMaisRecente) : ''
  }

  // 3. Fallback genérico (mantém compatibilidade com o resolver da carteira)
  return fallbackNome
}

/**
 * Substitui TODAS as variáveis {{...}} de um texto pelos valores do destinatário.
 * Variáveis não reconhecidas recebem o fallback (nunca permanecem literais no e-mail).
 */
export function replaceEmailVariables(
  text: string | null | undefined,
  mapping: any,
  src: ContribuinteVarsSource,
  opts: ResolveVariableOptions = {},
): string {
  if (!text) return ''
  const regex = /\{\{([^{}]+)\}\}/g
  return text.replace(regex, (full, inner: string) => {
    const val = resolveEmailVariable(inner, mapping, src, opts)
    return val === '' ? resolveEmailVariable(inner, mapping, {}, opts) : val
  })
}
