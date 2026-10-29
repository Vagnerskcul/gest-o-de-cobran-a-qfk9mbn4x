/**
 * Utilitários compartilhados para envio de mensagens WhatsApp via Meta Cloud API
 * com suporte a parâmetros nomeados (named), posicionais (positional) e modo automático
 * com retry inteligente quando a Meta retorna erro code 100 de parâmetro.
 */

export interface MetaSendResult {
  ok: boolean
  error?: string
  metaData?: any
  usedFormat?: 'named' | 'positional'
  retried?: boolean
}

export function formatPhone(phone: string): string {
  if (!phone) return ''
  let digits = String(phone).replace(/\D/g, '')
  if (digits.length === 10 || digits.length === 11) {
    digits = '55' + digits
  }
  return digits
}

export function isValidPhone(phone: string): boolean {
  if (!phone) return false
  const formatted = formatPhone(phone)
  return formatted.length >= 12 && formatted.length <= 13
}

export function sanitizeMetaParameter(text: any): string {
  if (text == null) return 'Não informado'
  let val = String(text)
  val = val.replace(/[\n\r\t]/g, ' ')
  val = val.replace(/\s{5,}/g, ' ')
  val = val.trim()
  val = val.replace(/[-,\s]+$/, '')
  if (val === '') return 'Não informado'
  return val
}

export function formatCurrencyBRL(val: any): string {
  const num = Number(val)
  if (isNaN(num)) return 'R$ 0,00'
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(num)
}

/**
 * Extrai nomes ordenados de variáveis do texto do template (ex.: {{contribuinte}}, {{valor_total}})
 */
export function extractTemplateVariableNames(textoCompleto: string | null | undefined): string[] {
  if (!textoCompleto) return []
  const regex = /\{\{\s*([\w-]+)\s*\}\}/g
  const vars: string[] = []
  let match: RegExpExecArray | null
  while ((match = regex.exec(textoCompleto)) !== null) {
    const name = match[1]
    if (!vars.includes(name)) {
      vars.push(name)
    }
  }
  return vars
}

/**
 * Resolve lista ordenada de variáveis do template (do texto ou do array do banco)
 */
export function resolveTemplateVariableNames(template: {
  texto_completo?: string | null
  variaveis?: any
}): string[] {
  const fromText = extractTemplateVariableNames(template?.texto_completo)
  if (fromText.length > 0) {
    return fromText
  }
  const rawVars = template?.variaveis
  if (Array.isArray(rawVars) && rawVars.length > 0) {
    return rawVars
      .map((v) => (typeof v === 'string' ? v.replace(/^\{\{|\}\}$/g, '').trim() : String(v).trim()))
      .filter(Boolean)
  }
  return []
}

/**
 * Constrói payload de envio da Meta com suporte a parâmetros nomeados ou posicionais
 */
export function buildWhatsAppTemplatePayload(options: {
  to: string
  templateName: string
  languageCode?: string
  headerMediaUrl?: string | null
  headerType?: string | null
  variableNames: string[]
  variableValues: Record<string, string>
  format: 'named' | 'positional'
}): any {
  const {
    to,
    templateName,
    languageCode = 'pt_BR',
    headerMediaUrl,
    headerType,
    variableNames,
    variableValues,
    format,
  } = options

  const components: any[] = []

  const cleanHeaderType = String(headerType || '').toUpperCase()
  if (cleanHeaderType === 'IMAGE' && headerMediaUrl) {
    components.push({
      type: 'header',
      parameters: [
        {
          type: 'image',
          image: { link: String(headerMediaUrl).trim() },
        },
      ],
    })
  }

  if (variableNames.length > 0) {
    const bodyParameters = variableNames.map((vName) => {
      const rawVal = variableValues[vName] ?? ''
      const sanitized = sanitizeMetaParameter(rawVal)
      const paramObj: any = {
        type: 'text',
        text: sanitized,
      }
      if (format === 'named') {
        paramObj.parameter_name = vName
      }
      return paramObj
    })

    components.push({
      type: 'body',
      parameters: bodyParameters,
    })
  }

  const templateObj: any = {
    name: templateName,
    language: { code: languageCode },
  }
  if (components.length > 0) {
    templateObj.components = components
  }

  return {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: formatPhone(to),
    type: 'template',
    template: templateObj,
  }
}

/**
 * Envia uma mensagem via Meta Graph API diretamente
 */
export async function rawPostMetaMessage(
  token: string,
  phoneId: string,
  payload: any,
): Promise<{ ok: boolean; status: number; data: any; rawError?: string }> {
  try {
    const res = await fetch(`https://graph.facebook.com/v18.0/${phoneId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })
    const data = await res.json()
    return {
      ok: res.ok,
      status: res.status,
      data,
      rawError: res.ok ? undefined : data?.error?.message || `Erro ${res.status}`,
    }
  } catch (err: any) {
    return {
      ok: false,
      status: 0,
      data: null,
      rawError: err.message,
    }
  }
}

/**
 * Detecta se o erro da Meta indica falta de nome do parâmetro
 * Ex: (#100) Invalid parameter — Parameter name is missing or empty
 */
export function isMissingParameterNameError(metaData: any, rawError?: string): boolean {
  const code = metaData?.error?.code
  const msg = String(metaData?.error?.message || rawError || '').toLowerCase()
  const errorSubcode = metaData?.error?.error_subcode
  const details = String(metaData?.error?.error_data?.details || '').toLowerCase()

  if (code === 100) {
    if (
      msg.includes('parameter name is missing') ||
      msg.includes('parameter name is empty') ||
      msg.includes('parameter_name') ||
      details.includes('parameter name is missing') ||
      details.includes('parameter name is empty')
    ) {
      return true
    }
  }
  if (msg.includes('parameter name is missing or empty')) {
    return true
  }
  return false
}

/**
 * Detecta se o erro da Meta indica parâmetro nomeado inesperado / deve ser posicional
 * Ex: Parameter name is not expected / Named parameters not allowed
 */
export function isUnexpectedParameterNameError(metaData: any, rawError?: string): boolean {
  const code = metaData?.error?.code
  const msg = String(metaData?.error?.message || rawError || '').toLowerCase()
  const details = String(metaData?.error?.error_data?.details || '').toLowerCase()

  if (code === 100) {
    if (
      msg.includes('not expected') ||
      msg.includes('positional') ||
      details.includes('not expected') ||
      details.includes('positional')
    ) {
      return true
    }
  }
  return false
}

/**
 * Envia uma mensagem de template WhatsApp com a lógica de:
 * - 'named': envia direto com parameter_name
 * - 'positional': envia direto sem parameter_name
 * - 'auto':
 *    Tenta no formato padrão (ou 'named' se template for refis_2026_cadastro ou já configurado como named).
 *    Se falhar com erro 100 de missing parameter name, tenta imediatamente 'named'.
 *    Se falhar por named inesperado, tenta imediatamente 'positional'.
 */
export async function sendWhatsAppTemplateWithFallback(options: {
  token: string
  phoneId: string
  to: string
  templateName: string
  configuredFormat?: string | null
  headerMediaUrl?: string | null
  headerType?: string | null
  variableNames: string[]
  variableValues: Record<string, string>
}): Promise<MetaSendResult & { finalPayload: any }> {
  const {
    token,
    phoneId,
    to,
    templateName,
    configuredFormat,
    headerMediaUrl,
    headerType,
    variableNames,
    variableValues,
  } = options

  if (!token || !phoneId) {
    // Simulação quando sem tokens
    const dummyFormat: 'named' | 'positional' =
      configuredFormat === 'named' || templateName === 'refis_2026_cadastro'
        ? 'named'
        : 'positional'
    const dummyPayload = buildWhatsAppTemplatePayload({
      to,
      templateName,
      headerMediaUrl,
      headerType,
      variableNames,
      variableValues,
      format: dummyFormat,
    })
    return {
      ok: false,
      error: 'Tokens do WhatsApp não configurados no servidor (WHATSAPP_API_TOKEN ou PHONE_ID)',
      usedFormat: dummyFormat,
      finalPayload: dummyPayload,
    }
  }

  // Determinar formato inicial
  let initialFormat: 'named' | 'positional'
  if (configuredFormat === 'named') {
    initialFormat = 'named'
  } else if (configuredFormat === 'positional') {
    initialFormat = 'positional'
  } else {
    // Modo auto: se for o refis_2026_cadastro ou outro explicitamente de named, começa com named
    if (templateName === 'refis_2026_cadastro') {
      initialFormat = 'named'
    } else {
      initialFormat = 'positional'
    }
  }

  // 1ª Tentativa
  let payload = buildWhatsAppTemplatePayload({
    to,
    templateName,
    headerMediaUrl,
    headerType,
    variableNames,
    variableValues,
    format: initialFormat,
  })

  const firstAttempt = await rawPostMetaMessage(token, phoneId, payload)
  if (firstAttempt.ok) {
    return {
      ok: true,
      metaData: firstAttempt.data,
      usedFormat: initialFormat,
      retried: false,
      finalPayload: payload,
    }
  }

  // Se falhou, verificar se cabe retry automático
  const canAutoRetry = !configuredFormat || configuredFormat === 'auto'

  if (canAutoRetry) {
    // Caso 1: tentou posicional mas faltava parameter_name
    if (
      initialFormat === 'positional' &&
      isMissingParameterNameError(firstAttempt.data, firstAttempt.rawError)
    ) {
      console.log(
        `[WhatsApp Sender] Retry automático com named parameters para template "${templateName}"`,
      )
      const retryPayload = buildWhatsAppTemplatePayload({
        to,
        templateName,
        headerMediaUrl,
        headerType,
        variableNames,
        variableValues,
        format: 'named',
      })
      const secondAttempt = await rawPostMetaMessage(token, phoneId, retryPayload)
      if (secondAttempt.ok) {
        return {
          ok: true,
          metaData: secondAttempt.data,
          usedFormat: 'named',
          retried: true,
          finalPayload: retryPayload,
        }
      }
      return {
        ok: false,
        error: secondAttempt.data?.error?.message || secondAttempt.rawError,
        metaData: secondAttempt.data,
        usedFormat: 'named',
        retried: true,
        finalPayload: retryPayload,
      }
    }

    // Caso 2: tentou named mas a Meta esperava posicional
    if (
      initialFormat === 'named' &&
      isUnexpectedParameterNameError(firstAttempt.data, firstAttempt.rawError)
    ) {
      console.log(
        `[WhatsApp Sender] Retry automático com positional parameters para template "${templateName}"`,
      )
      const retryPayload = buildWhatsAppTemplatePayload({
        to,
        templateName,
        headerMediaUrl,
        headerType,
        variableNames,
        variableValues,
        format: 'positional',
      })
      const secondAttempt = await rawPostMetaMessage(token, phoneId, retryPayload)
      if (secondAttempt.ok) {
        return {
          ok: true,
          metaData: secondAttempt.data,
          usedFormat: 'positional',
          retried: true,
          finalPayload: retryPayload,
        }
      }
      return {
        ok: false,
        error: secondAttempt.data?.error?.message || secondAttempt.rawError,
        metaData: secondAttempt.data,
        usedFormat: 'positional',
        retried: true,
        finalPayload: retryPayload,
      }
    }
  }

  return {
    ok: false,
    error: firstAttempt.data?.error?.message || firstAttempt.rawError,
    metaData: firstAttempt.data,
    usedFormat: initialFormat,
    retried: false,
    finalPayload: payload,
  }
}
