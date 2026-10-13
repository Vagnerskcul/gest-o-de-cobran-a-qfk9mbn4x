// Shared client and helpers for Prefeitura de Ourinhos Tributario API
export interface TribQueryParam {
  name: string
  value: string
}

export interface TribQueryRequest {
  nomeQuery: string
  parameters: TribQueryParam[]
}

export interface TribQueryResponse<T = any> {
  dados: T[]
  sucesso: boolean
  erro: {
    codigo?: string | number
    mensagem?: string
    detalhes?: any
  } | null
}

// In-memory token cache within Edge Runtime worker
let cachedJwtToken: string | null = null
let cachedTokenExpiresAt: number = 0 // epoch ms

/**
 * Decodes the exp field from a JWT token (without verifying signature)
 */
function extractJwtExp(token: string): number | null {
  try {
    const parts = token.split('.')
    if (parts.length < 2) return null
    // Base64Url decode payload
    let base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    while (base64.length % 4 !== 0) {
      base64 += '='
    }
    const decodedJson = atob(base64)
    const payload = JSON.parse(decodedJson)
    if (payload && typeof payload.exp === 'number') {
      return payload.exp * 1000 // to milliseconds
    }
  } catch (err) {
    console.warn('[TribClient] Error decoding JWT exp:', err)
  }
  return null
}

/**
 * Parses JWT from text or JSON response
 */
function extractJwtTokenFromResponse(rawText: string): string | null {
  const trimmed = rawText.trim()
  if (trimmed.startsWith('eyJ')) {
    return trimmed.replace(/^"+|"+$/g, '')
  }

  try {
    const json = JSON.parse(trimmed)
    if (typeof json === 'string' && json.startsWith('eyJ')) {
      return json
    }
    if (typeof json === 'object' && json !== null) {
      // Find any field containing the JWT token
      for (const key of Object.keys(json)) {
        const val = json[key]
        if (typeof val === 'string' && val.startsWith('eyJ')) {
          return val
        }
      }
      // Check common keys
      if (json.token && typeof json.token === 'string') return json.token
      if (json.access_token && typeof json.access_token === 'string') return json.access_token
      if (json.data && typeof json.data === 'string' && json.data.startsWith('eyJ'))
        return json.data
      if (json.data?.token && typeof json.data.token === 'string') return json.data.token
    }
  } catch {
    // not json
  }
  return null
}

/**
 * Obtains a valid JWT token from GET {TRIB_BASE_URL}/api/Integracao/auth
 */
export async function getTribAuthToken(forceRefresh = false): Promise<string> {
  const now = Date.now()
  // Check cache: valid if cached, not expired, and at least 60s remaining
  if (!forceRefresh && cachedJwtToken && cachedTokenExpiresAt > now + 60000) {
    return cachedJwtToken
  }

  const baseUrl = (
    Deno.env.get('TRIB_BASE_URL') || 'https://protocolo.ourinhos.sp.gov.br/gatewayserver'
  ).replace(/\/+$/, '')
  const apiKey = Deno.env.get('TRIB_API_KEY') || ''

  if (!apiKey) {
    throw new Error('A variável de ambiente TRIB_API_KEY não está configurada no backend.')
  }

  const authUrl = `${baseUrl}/api/Integracao/auth`
  const startTime = Date.now()

  const resp = await fetch(authUrl, {
    method: 'GET',
    headers: {
      accept: '*/*',
      'auth-token': apiKey,
    },
  })

  const durationMs = Date.now() - startTime
  console.log(`[TribClient] GET /api/Integracao/auth status=${resp.status} (${durationMs}ms)`)

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '')
    throw new Error(
      `Falha na autenticação da API tributária: HTTP ${resp.status} - ${errText.slice(0, 200)}`,
    )
  }

  const responseText = await resp.text()
  const token = extractJwtTokenFromResponse(responseText)

  if (!token) {
    throw new Error(
      'Resposta de autenticação tributária recebida, mas nenhum JWT válido encontrado.',
    )
  }

  const expMs = extractJwtExp(token)
  // Default fallback expiry: 1 hour if not specified in token
  cachedJwtToken = token
  cachedTokenExpiresAt = expMs || now + 3600 * 1000

  return token
}

/**
 * Generic query executor for POST {TRIB_BASE_URL}/api/Integracao/ExecuteQuery
 * Handles 401/403/503 retry with a fresh token.
 */
export async function executeTribQuery<T = any>(
  nomeQuery: string,
  parameters: TribQueryParam[],
): Promise<TribQueryResponse<T>> {
  const baseUrl = (
    Deno.env.get('TRIB_BASE_URL') || 'https://protocolo.ourinhos.sp.gov.br/gatewayserver'
  ).replace(/\/+$/, '')
  const executeUrl = `${baseUrl}/api/Integracao/ExecuteQuery`

  const payload: TribQueryRequest = {
    nomeQuery,
    parameters: parameters.map((p) => ({
      name: p.name,
      value: p.value ?? '',
    })),
  }

  async function sendRequest(token: string): Promise<Response> {
    const startTime = Date.now()
    const resp = await fetch(executeUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        accept: '*/*',
      },
      body: JSON.stringify(payload),
    })
    const durationMs = Date.now() - startTime
    console.log(
      `[TribClient] POST /api/Integracao/ExecuteQuery (${nomeQuery}) status=${resp.status} (${durationMs}ms)`,
    )
    return resp
  }

  // 1. First attempt with existing or new token
  let token = await getTribAuthToken(false)
  let response = await sendRequest(token)

  // 2. If 401, 403 or 503, refresh token and retry ONCE
  if (response.status === 401 || response.status === 403 || response.status === 503) {
    console.warn(
      `[TribClient] Received HTTP ${response.status}. Refreshing token and retrying once...`,
    )
    token = await getTribAuthToken(true)
    response = await sendRequest(token)
  }

  if (!response.ok) {
    const errorBody = await response.text().catch(() => '')
    return {
      dados: [],
      sucesso: false,
      erro: {
        codigo: response.status,
        mensagem: `Erro de comunicação com o servidor tributário: HTTP ${response.status}`,
        detalhes: errorBody.slice(0, 300),
      },
    }
  }

  try {
    const resultJson = await response.json()
    // The API always returns 200 with { dados: [...], sucesso: bool, erro: ... }
    return resultJson as TribQueryResponse<T>
  } catch (jsonErr: any) {
    return {
      dados: [],
      sucesso: false,
      erro: {
        codigo: 'PARSE_ERROR',
        mensagem: `Erro ao interpretar resposta da API tributária: ${jsonErr.message}`,
      },
    }
  }
}
