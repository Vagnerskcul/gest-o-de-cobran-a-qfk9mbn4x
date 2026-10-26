// Cliente para integração com a API da Assertiva Soluções
// Conforme especificação:
// - Token via POST {{base_url}}/oauth2/v3/token com Basic Auth (client_id:client_secret)
//   e body urlencoded grant_type=client_credentials.
// - Expira em 60s -> cache com renovação antecipada (<10s) e retry único em 401.
// - LocalizeCPF: GET {{base_url}}/localize/v3/cpf?cpf={cpf}&idFinalidade=1
// - LocalizeCNPJ: GET {{base_url}}/localize/v3/cnpj?cnpj={cnpj}&idFinalidade=1 (protocolo vem no header 'protocolo')
// - MaisTelefones: GET {{base_url}}/localize/v3/mais-telefones?tipo=CPF|CNPJ&documento={doc}&protocolo={protocolo}
// - NUNCA expor nem logar credenciais/tokens.

interface TokenCache {
  accessToken: string
  expiresAt: number // timestamp em ms
}

let cachedToken: TokenCache | null = null

export interface AssertivaConfig {
  baseUrl: string
  clientId: string
  clientSecret: string
}

export interface AssertivaTelefone {
  ddd?: string
  numero?: string
  telefoneCompleto?: string
  tipo?: string // Celular / Fixo
  classificacao?: string
  origem?: string
}

export interface AssertivaEmail {
  email?: string
  classificacao?: string
  origem?: string
}

export interface EnriquecimentoResultado {
  documento: string
  tipoDocumento: 'CPF' | 'CNPJ'
  sucesso: boolean
  protocolo?: string
  nome?: string
  telefones: AssertivaTelefone[]
  emails: AssertivaEmail[]
  erro?: string
}

export class AssertivaClient {
  private baseUrl: string
  private clientId: string
  private clientSecret: string

  constructor() {
    this.baseUrl = (
      Deno.env.get('ASSERTIVA_BASE_URL') || 'https://api.assertivasolucoes.com.br'
    ).replace(/\/+$/, '')

    this.clientId = (Deno.env.get('ASSERTIVA_CLIENT_ID') || '').trim()
    this.clientSecret = (Deno.env.get('ASSERTIVA_CLIENT_SECRET') || '').trim()
  }

  public isConfigured(): boolean {
    return Boolean(this.clientId && this.clientSecret)
  }

  /**
   * Obtém token de acesso válido, renovando se expirar em menos de 10 segundos
   */
  public async getAccessToken(forceRefresh = false): Promise<string> {
    const now = Date.now()
    if (!forceRefresh && cachedToken && cachedToken.expiresAt - now > 10000) {
      return cachedToken.accessToken
    }

    if (!this.clientId || !this.clientSecret) {
      throw new Error(
        'Credenciais da Assertiva não configuradas. Cadastre ASSERTIVA_CLIENT_ID e ASSERTIVA_CLIENT_SECRET no cofre de segredos do sistema.',
      )
    }

    const tokenUrl = `${this.baseUrl}/oauth2/v3/token`
    const basicAuth = btoa(`${this.clientId}:${this.clientSecret}`)

    const t0 = performance.now()
    const response = await fetch(tokenUrl, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'client_credentials',
      }).toString(),
    })

    const duration = Math.round(performance.now() - t0)

    if (!response.ok) {
      const errText = await response.text()
      console.error(
        `[Assertiva] Falha ao gerar token: status=${response.status} tempo=${duration}ms erro=${errText.slice(0, 150)}`,
      )
      throw new Error(
        `Falha na autenticação da Assertiva (status ${response.status}). Verifique as credenciais no cofre.`,
      )
    }

    const data = await response.json()
    const accessToken = data.access_token
    const expiresInSec = Number(data.expires_in) || 60

    if (!accessToken) {
      throw new Error('Resposta de autenticação da Assertiva sem access_token.')
    }

    // Armazenar em cache com margem
    cachedToken = {
      accessToken,
      expiresAt: Date.now() + expiresInSec * 1000,
    }

    console.log(
      `[Assertiva] Token gerado com sucesso (expira em ${expiresInSec}s, tempo=${duration}ms)`,
    )
    return accessToken
  }

  /**
   * Executa requisição autenticada com renovação automática em 401
   */
  private async request(
    path: string,
    options: RequestInit = {},
    isRetry = false,
  ): Promise<Response> {
    const token = await this.getAccessToken()
    const url = `${this.baseUrl}${path.startsWith('/') ? path : `/${path}`}`

    const headers = new Headers(options.headers || {})
    headers.set('Authorization', `Bearer ${token}`)
    headers.set('Accept', 'application/json')

    const t0 = performance.now()
    const response = await fetch(url, { ...options, headers })
    const duration = Math.round(performance.now() - t0)

    console.log(
      `[Assertiva] ${options.method || 'GET'} ${path.split('?')[0]} -> status=${response.status} tempo=${duration}ms`,
    )

    if (response.status === 401 && !isRetry) {
      console.warn('[Assertiva] Token 401 não autorizado. Forçando renovação...')
      cachedToken = null
      return this.request(path, options, true)
    }

    return response
  }

  /**
   * Consulta CPF no Localize v3
   */
  public async localizeCPF(cpfRaw: string): Promise<{ data: any; protocolo?: string }> {
    const cleanCpf = cpfRaw.replace(/\D/g, '')
    if (cleanCpf.length !== 11) {
      throw new Error(`CPF inválido: deve conter 11 dígitos (recebido: ${cpfRaw})`)
    }

    const response = await this.request(
      `/localize/v3/cpf?cpf=${encodeURIComponent(cleanCpf)}&idFinalidade=1`,
      { method: 'GET' },
    )

    if (!response.ok) {
      const errText = await response.text()
      throw new Error(`Erro na consulta CPF (${response.status}): ${errText.slice(0, 150)}`)
    }

    const data = await response.json()
    // Captura protocolo do cabecalho da resposta ou do header
    const protocolo =
      data?.cabecalho?.protocolo ||
      data?.protocolo ||
      response.headers.get('protocolo') ||
      undefined

    return { data, protocolo }
  }

  /**
   * Consulta CNPJ no Localize v3
   */
  public async localizeCNPJ(cnpjRaw: string): Promise<{ data: any; protocolo?: string }> {
    const cleanCnpj = cnpjRaw.replace(/\D/g, '')
    if (cleanCnpj.length !== 14) {
      throw new Error(`CNPJ inválido: deve conter 14 dígitos (recebido: ${cnpjRaw})`)
    }

    const response = await this.request(
      `/localize/v3/cnpj?cnpj=${encodeURIComponent(cleanCnpj)}&idFinalidade=1`,
      { method: 'GET' },
    )

    if (!response.ok) {
      const errText = await response.text()
      throw new Error(`Erro na consulta CNPJ (${response.status}): ${errText.slice(0, 150)}`)
    }

    // Protocolo do CNPJ vem no header 'protocolo' ou dentro do corpo
    const headerProtocolo = response.headers.get('protocolo') || undefined
    const data = await response.json()
    const protocolo = headerProtocolo || data?.cabecalho?.protocolo || data?.protocolo || undefined

    return { data, protocolo }
  }

  /**
   * Consulta Mais Telefones usando o protocolo da consulta prévia
   */
  public async maisTelefones(
    tipo: 'CPF' | 'CNPJ',
    documento: string,
    protocolo: string,
  ): Promise<any> {
    const cleanDoc = documento.replace(/\D/g, '')
    const path = `/localize/v3/mais-telefones?tipo=${tipo}&documento=${encodeURIComponent(cleanDoc)}&protocolo=${encodeURIComponent(protocolo)}`

    const response = await this.request(path, { method: 'GET' })
    if (!response.ok) {
      const errText = await response.text()
      console.warn(
        `[Assertiva] maisTelefones retornou ${response.status}: ${errText.slice(0, 100)}`,
      )
      return null
    }

    return await response.json()
  }

  /**
   * Enriquecimento completo de um documento:
   * 1. Consulta Localize (CPF ou CNPJ)
   * 2. Se houver protocolo, consulta mais-telefones opcionalmente
   * 3. Extrai e normaliza todos os telefones e e-mails encontrados
   */
  public async enriquecerDocumento(docRaw: string): Promise<EnriquecimentoResultado> {
    const cleanDoc = (docRaw || '').replace(/\D/g, '')
    const isCpf = cleanDoc.length <= 11
    const tipoDocumento: 'CPF' | 'CNPJ' = isCpf ? 'CPF' : 'CNPJ'

    try {
      let rawData: any
      let protocolo: string | undefined

      if (isCpf) {
        const res = await this.localizeCPF(cleanDoc)
        rawData = res.data
        protocolo = res.protocolo
      } else {
        const res = await this.localizeCNPJ(cleanDoc)
        rawData = res.data
        protocolo = res.protocolo
      }

      const telefonesEncontrados: AssertivaTelefone[] = []
      const emailsEncontrados: AssertivaEmail[] = []

      // 1. Extração de telefones do retorno principal
      // A estrutura da Assertiva varia: pode estar em dados.telefones, retorno.telefones, telefones, contatos, etc.
      const telefonesRaw =
        rawData?.telefones ||
        rawData?.dados?.telefones ||
        rawData?.retorno?.telefones ||
        rawData?.resposta?.telefones ||
        []

      if (Array.isArray(telefonesRaw)) {
        for (const tel of telefonesRaw) {
          const ddd = String(tel.ddd || tel.DDD || '').trim()
          const num = String(tel.numero || tel.telefone || tel.Numero || '').trim()
          if (num) {
            const completo = ddd ? `${ddd}${num}` : num
            telefonesEncontrados.push({
              ddd,
              numero: num,
              telefoneCompleto: completo.replace(/\D/g, ''),
              tipo: tel.tipo || tel.Tipo || (num.startsWith('9') ? 'Celular' : 'Fixo'),
              classificacao: tel.classificacao || tel.score || 'Assertiva',
              origem: 'Assertiva',
            })
          }
        }
      }

      // 2. Extração de e-mails
      const emailsRaw =
        rawData?.emails ||
        rawData?.dados?.emails ||
        rawData?.retorno?.emails ||
        rawData?.resposta?.emails ||
        []

      if (Array.isArray(emailsRaw)) {
        for (const em of emailsRaw) {
          const emailAddr = typeof em === 'string' ? em : em?.email || em?.Email || ''
          const cleanEmail = String(emailAddr).trim().toLowerCase()
          if (cleanEmail && cleanEmail.includes('@')) {
            emailsEncontrados.push({
              email: cleanEmail,
              classificacao: typeof em === 'object' ? em.classificacao || 'Assertiva' : 'Assertiva',
              origem: 'Assertiva',
            })
          }
        }
      }

      // 3. Se temos protocolo, chamar mais-telefones para enriquecer ainda mais
      if (protocolo) {
        try {
          const maisTelsData = await this.maisTelefones(tipoDocumento, cleanDoc, protocolo)
          const maisLista =
            maisTelsData?.telefones ||
            maisTelsData?.dados?.telefones ||
            maisTelsData?.retorno?.telefones ||
            (Array.isArray(maisTelsData) ? maisTelsData : [])

          if (Array.isArray(maisLista)) {
            for (const tel of maisLista) {
              const ddd = String(tel.ddd || tel.DDD || '').trim()
              const num = String(tel.numero || tel.telefone || tel.Numero || '').trim()
              if (num) {
                const completo = (ddd ? `${ddd}${num}` : num).replace(/\D/g, '')
                if (!telefonesEncontrados.some((t) => t.telefoneCompleto === completo)) {
                  telefonesEncontrados.push({
                    ddd,
                    numero: num,
                    telefoneCompleto: completo,
                    tipo: tel.tipo || (num.startsWith('9') ? 'Celular' : 'Fixo'),
                    classificacao: tel.classificacao || 'MaisTelefones',
                    origem: 'Assertiva',
                  })
                }
              }
            }
          }
        } catch (maisErr) {
          console.warn('[Assertiva] Falha ao consultar maisTelefones (não impeditivo):', maisErr)
        }
      }

      // Nome do retorno
      const nomeEncontrado =
        rawData?.nome ||
        rawData?.razaoSocial ||
        rawData?.dados?.nome ||
        rawData?.retorno?.nome ||
        undefined

      return {
        documento: cleanDoc,
        tipoDocumento,
        sucesso: true,
        protocolo,
        nome: nomeEncontrado,
        telefones: telefonesEncontrados,
        emails: emailsEncontrados,
      }
    } catch (err: any) {
      console.error(`[Assertiva] Erro ao enriquecer ${cleanDoc}: ${err.message}`)
      return {
        documento: cleanDoc,
        tipoDocumento,
        sucesso: false,
        telefones: [],
        emails: [],
        erro: err.message,
      }
    }
  }
}
