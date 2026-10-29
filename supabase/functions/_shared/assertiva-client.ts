// Cliente para integração com a API da Assertiva Soluções
// Conforme especificação e regras validadas pelo usuário:
// 1. Token via POST {{base_url}}/oauth2/v3/token com Basic Auth (client_id:client_secret)
//    e body urlencoded grant_type=client_credentials.
// 2. Expira em 60s -> cache com renovação antecipada (<10s) e retry único em 401.
// 3. LocalizeCPF: GET {{base_url}}/localize/v3/cpf?cpf={cpf}&idFinalidade=1
// 4. LocalizeCNPJ: GET {{base_url}}/localize/v3/cnpj?cnpj={cnpj}&idFinalidade=1 (protocolo vem no header 'protocolo' ou cabecalho.protocolo)
// 5. MaisTelefones: GET {{base_url}}/localize/v3/mais-telefones?tipo=CPF|CNPJ&documento={doc}&protocolo={protocolo}
//    -> REGRA: JAMAIS CHAMADO AUTOMATICAMENTE! Apenas via ação manual separada com aviso de custo.
// 6. Subarrays de telefones: resposta.telefones.moveis[] e resposta.telefones.fixos[].
//    Também suporta telefonesAdicionados (moveis/fixos) na ação MaisTelefones.
// 7. Deduplicação, logs com tempo e status (NUNCA expor API key ou token).

interface TokenCache {
  accessToken: string
  expiresAt: number // timestamp em ms
}

let cachedToken: TokenCache | null = null

export interface AssertivaTelefoneNormalizado {
  ddd: string
  numero: string
  telefoneCompleto: string // somente dígitos com DDD, e.g. "14991216965"
  classificacao: 'Celular' | 'Fixo'
  whatsapp: boolean
  tipoVinculo: 'Titular' | 'Terceiro'
  valido: boolean
  naoPerturbe: boolean
  hotphone: boolean
  operadora?: string
  ultimoContato?: string
  origem: string
  raw?: any
}

export interface AssertivaEmailNormalizado {
  email: string
  origem: string
  classificacao?: string
  raw?: any
}

export interface AssertivaEnderecoNormalizado {
  uf?: string
  cidade?: string
  logradouro?: string
  numero?: string
  bairro?: string
  cep?: string
  complemento?: string
}

export interface AssertivaDadosCadastrais {
  nome?: string
  cpfCnpj?: string
  situacaoCadastral?: string
  dataSituacaoCadastral?: string
  obitoProvavel?: boolean
  dataNascimento?: string
  sexo?: string
  maeNome?: string
  ppe?: boolean
  divergenciaNome?: boolean
  nomeLocal?: string
  raw?: any
}

export interface EnriquecimentoResultado {
  documento: string
  tipoDocumento: 'CPF' | 'CNPJ'
  sucesso: boolean
  protocolo?: string
  dadosCadastrais?: AssertivaDadosCadastrais
  endereco?: AssertivaEnderecoNormalizado
  telefones: AssertivaTelefoneNormalizado[]
  emails: AssertivaEmailNormalizado[]
  erro?: string
  duracaoMs?: number
  fonte?: string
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
    const protocolo =
      data?.cabecalho?.protocolo ||
      data?.protocolo ||
      data?.resposta?.protocolo ||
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

    const headerProtocolo = response.headers.get('protocolo') || undefined
    const data = await response.json()
    const protocolo =
      headerProtocolo ||
      data?.cabecalho?.protocolo ||
      data?.protocolo ||
      data?.resposta?.protocolo ||
      undefined

    return { data, protocolo }
  }

  /**
   * Consulta Mais Telefones usando o protocolo da consulta prévia.
   * REGRA: Chamado SOMENTE via ação manual explícita.
   */
  public async maisTelefones(
    tipo: 'CPF' | 'CNPJ',
    documento: string,
    protocolo: string,
  ): Promise<any> {
    const cleanDoc = documento.replace(/\D/g, '')
    if (!protocolo || !protocolo.trim()) {
      throw new Error('Protocolo da consulta Localize anterior é obrigatório para MaisTelefones.')
    }

    const path = `/localize/v3/mais-telefones?tipo=${tipo}&documento=${encodeURIComponent(cleanDoc)}&protocolo=${encodeURIComponent(protocolo.trim())}`

    const response = await this.request(path, { method: 'GET' })
    if (!response.ok) {
      const errText = await response.text()
      console.warn(
        `[Assertiva] maisTelefones retornou ${response.status}: ${errText.slice(0, 150)}`,
      )
      throw new Error(`Erro em MaisTelefones (${response.status}): ${errText.slice(0, 150)}`)
    }

    return await response.json()
  }

  /**
   * Parser robusto da resposta Assertiva:
   * - Suporta tanto o formato real (resposta.telefones.moveis[], resposta.telefones.fixos[])
   * - Quanto fallback para formatos antigos (telefones[], dados.telefones[], etc.)
   * - Extrai dadosCadastrais, enderecos[0], emails[]
   */
  public parseEnriquecimento(
    raw: any,
    origemPadrao = 'Assertiva',
    nomeLocal?: string,
  ): {
    telefones: AssertivaTelefoneNormalizado[]
    emails: AssertivaEmailNormalizado[]
    endereco?: AssertivaEnderecoNormalizado
    dadosCadastrais?: AssertivaDadosCadastrais
    protocolo?: string
  } {
    const telefones: AssertivaTelefoneNormalizado[] = []
    const emails: AssertivaEmailNormalizado[] = []
    const seenPhones = new Set<string>()
    const seenEmails = new Set<string>()

    const root = raw?.resposta || raw?.dados || raw?.retorno || raw || {}

    // 1. TELEFONES
    const telGroup = root.telefones || raw?.telefones || {}

    const addPhone = (
      item: any,
      classificacaoForcada?: 'Celular' | 'Fixo',
      origemItem = origemPadrao,
    ) => {
      if (!item) return
      const rawNum = String(item.numero || item.telefone || item.Numero || item || '').trim()
      const dddRaw = String(item.ddd || item.DDD || '').trim()
      const digits = (dddRaw ? `${dddRaw}${rawNum}` : rawNum).replace(/\D/g, '')

      // Telefone com DDD no Brasil tem 10 (fixo) ou 11 (móvel) dígitos
      if (!digits || digits.length < 10 || digits.length > 11) return
      if (seenPhones.has(digits)) return
      seenPhones.add(digits)

      // Determinar classificação
      let classificacao: 'Celular' | 'Fixo' = classificacaoForcada || 'Celular'
      if (!classificacaoForcada) {
        if (item.tipo && String(item.tipo).toLowerCase().includes('fixo')) {
          classificacao = 'Fixo'
        } else if (digits.length === 10) {
          classificacao = 'Fixo'
        } else {
          classificacao = 'Celular'
        }
      }

      // WhatsApp boolean: aplicativos.whatsApp ou whatsapp
      const whatsAppBool = Boolean(
        item?.aplicativos?.whatsApp === true ||
        item?.aplicativos?.whatsapp === true ||
        item?.whatsapp === true ||
        item?.whatsApp === true,
      )

      // Relação: "Direto" -> Titular, senão Terceiro
      const relacaoRaw = String(item.relacao || item.vinculo || item.tipoVinculo || '').trim()
      const tipoVinculo: 'Titular' | 'Terceiro' =
        relacaoRaw.toLowerCase() === 'direto' ||
        relacaoRaw.toLowerCase() === 'titular' ||
        !relacaoRaw
          ? 'Titular'
          : 'Terceiro'

      // Não perturbe: boolean
      const naoPerturbeBool = Boolean(
        item.naoPerturbe === true || item.nao_perturbe === true || item.bloqueadoProcon === true,
      )

      // Válido: false se naoPerturbe for true
      const valido = !naoPerturbeBool

      // Hotphone
      const hotphoneBool = Boolean(item.hotphone === true || item.hotPhone === true)

      // Operadora e último contato
      const operadora = item.operadora ? String(item.operadora).trim() : undefined
      const ultimoContato =
        item.ultimoContato || item.ultimo_contato
          ? String(item.ultimoContato || item.ultimo_contato).trim()
          : undefined

      telefones.push({
        ddd: digits.slice(0, 2),
        numero: digits.slice(2),
        telefoneCompleto: digits,
        classificacao,
        whatsapp: whatsAppBool,
        tipoVinculo,
        valido,
        naoPerturbe: naoPerturbeBool,
        hotphone: hotphoneBool,
        operadora,
        ultimoContato,
        origem: origemItem,
        raw: item,
      })
    }

    // A) Formato real: resposta.telefones.moveis[] e resposta.telefones.fixos[]
    if (telGroup && typeof telGroup === 'object' && !Array.isArray(telGroup)) {
      if (Array.isArray(telGroup.moveis)) {
        for (const m of telGroup.moveis) {
          addPhone(m, 'Celular')
        }
      }
      if (Array.isArray(telGroup.fixos)) {
        for (const f of telGroup.fixos) {
          addPhone(f, 'Fixo')
        }
      }
    }

    // B) Formato legado / fallback: array plano em telefones
    if (Array.isArray(telGroup)) {
      for (const t of telGroup) {
        addPhone(t)
      }
    }

    // C) Se vierem telefonesAdicionados (caso de MaisTelefones ou payload misto)
    const telAdd = root.telefonesAdicionados || raw?.telefonesAdicionados
    if (telAdd && typeof telAdd === 'object') {
      const origAdd = 'Assertiva - MaisTelefones'
      if (Array.isArray(telAdd.moveis)) {
        for (const m of telAdd.moveis) addPhone(m, 'Celular', origAdd)
      }
      if (Array.isArray(telAdd.fixos)) {
        for (const f of telAdd.fixos) addPhone(f, 'Fixo', origAdd)
      }
      if (Array.isArray(telAdd)) {
        for (const t of telAdd) addPhone(t, undefined, origAdd)
      }
    }

    // 2. EMAILS
    const emailsRaw = root.emails || raw?.emails || []
    const addEmail = (em: any, orig = origemPadrao) => {
      if (!em) return
      const addr = typeof em === 'string' ? em : em?.email || em?.Email || ''
      const clean = String(addr).trim().toLowerCase()
      if (clean && clean.includes('@') && !seenEmails.has(clean)) {
        seenEmails.add(clean)
        emails.push({
          email: clean,
          origem: orig,
          classificacao: typeof em === 'object' ? em.classificacao || 'Assertiva' : 'Assertiva',
          raw: em,
        })
      }
    }

    if (Array.isArray(emailsRaw)) {
      for (const em of emailsRaw) addEmail(em)
    }

    // Emails adicionados (MaisTelefones)
    const emailsAdd = root.emailsAdicionados || raw?.emailsAdicionados
    if (Array.isArray(emailsAdd)) {
      for (const em of emailsAdd) addEmail(em, 'Assertiva - MaisTelefones')
    }

    // 3. ENDEREÇO (usar enderecos[0])
    let endereco: AssertivaEnderecoNormalizado | undefined
    const enderecosRaw = root.enderecos || raw?.enderecos || []
    if (Array.isArray(enderecosRaw) && enderecosRaw.length > 0) {
      const e0 = enderecosRaw[0]
      if (e0 && typeof e0 === 'object') {
        endereco = {
          uf: e0.uf || e0.UF || e0.estado || undefined,
          cidade: e0.cidade || e0.Cidade || e0.municipio || undefined,
          logradouro: e0.logradouro || e0.Logradouro || e0.endereco || undefined,
          numero: e0.numero !== undefined ? String(e0.numero) : undefined,
          bairro: e0.bairro || e0.Bairro || undefined,
          cep: e0.cep || e0.CEP ? String(e0.cep || e0.CEP).replace(/\D/g, '') : undefined,
          complemento: e0.complemento || e0.Complemento || undefined,
        }
      }
    }

    // 4. DADOS CADASTRAIS
    let dadosCadastrais: AssertivaDadosCadastrais | undefined
    const cadRaw = root.dadosCadastrais || raw?.dadosCadastrais || root.dados_cadastrais || null
    const nomeAssertiva = (
      cadRaw?.nome ||
      cadRaw?.razaoSocial ||
      root.nome ||
      root.razaoSocial ||
      raw?.nome ||
      ''
    ).trim()

    if (cadRaw || nomeAssertiva) {
      const situacao = cadRaw?.situacaoCadastral || cadRaw?.situacao || undefined
      const dataSit = cadRaw?.dataSituacaoCadastral || cadRaw?.dtSituacaoCadastral || undefined
      const obito = Boolean(
        cadRaw?.obitoProvavel === true ||
        cadRaw?.obito === true ||
        cadRaw?.provavelObito === true ||
        (situacao && situacao.toLowerCase().includes('óbito')) ||
        (situacao && situacao.toLowerCase().includes('obito')),
      )

      let divergencia = false
      if (nomeLocal && nomeAssertiva) {
        const cleanLocal = nomeLocal
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]/g, '')
        const cleanAssertiva = nomeAssertiva
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]/g, '')
        // Se as duas primeiras palavras forem muito diferentes
        divergencia =
          cleanLocal !== cleanAssertiva &&
          !cleanAssertiva.includes(cleanLocal) &&
          !cleanLocal.includes(cleanAssertiva)
      }

      dadosCadastrais = {
        nome: nomeAssertiva || undefined,
        cpfCnpj: cadRaw?.cpf || cadRaw?.cnpj || cadRaw?.cpfFormatado || undefined,
        situacaoCadastral: situacao,
        dataSituacaoCadastral: dataSit,
        obitoProvavel: obito,
        dataNascimento: cadRaw?.dataNascimento || cadRaw?.dtNascimento || undefined,
        sexo: cadRaw?.sexo || undefined,
        maeNome: cadRaw?.maeNome || cadRaw?.nomeMae || undefined,
        ppe: Boolean(cadRaw?.ppe === true),
        divergenciaNome: divergencia,
        nomeLocal,
        raw: cadRaw,
      }
    }

    const protocolo =
      raw?.cabecalho?.protocolo ||
      root?.cabecalho?.protocolo ||
      raw?.protocolo ||
      root?.protocolo ||
      undefined

    return {
      telefones,
      emails,
      endereco,
      dadosCadastrais,
      protocolo,
    }
  }

  /**
   * Enriquecimento padrão de um documento:
   * REGRA 1: Chama APENAS LocalizeCPF ou LocalizeCNPJ.
   * REGRA 1: MaisTelefones NÃO deve ser chamado automaticamente.
   */
  public async enriquecerDocumento(
    docRaw: string,
    nomeLocal?: string,
  ): Promise<EnriquecimentoResultado> {
    const t0 = performance.now()
    const cleanDoc = (docRaw || '').replace(/\D/g, '')
    const isCpf = cleanDoc.length <= 11
    const tipoDocumento: 'CPF' | 'CNPJ' = isCpf ? 'CPF' : 'CNPJ'

    try {
      let rawData: any
      let headerProtocolo: string | undefined

      if (isCpf) {
        const res = await this.localizeCPF(cleanDoc)
        rawData = res.data
        headerProtocolo = res.protocolo
      } else {
        const res = await this.localizeCNPJ(cleanDoc)
        rawData = res.data
        headerProtocolo = res.protocolo
      }

      const parsed = this.parseEnriquecimento(rawData, 'Assertiva', nomeLocal)
      const protocoloFinal = headerProtocolo || parsed.protocolo
      const duration = Math.round(performance.now() - t0)

      return {
        documento: cleanDoc,
        tipoDocumento,
        sucesso: true,
        protocolo: protocoloFinal,
        dadosCadastrais: parsed.dadosCadastrais,
        endereco: parsed.endereco,
        telefones: parsed.telefones,
        emails: parsed.emails,
        duracaoMs: duration,
        fonte: isCpf ? 'LocalizeCPF' : 'LocalizeCNPJ',
      }
    } catch (err: any) {
      const duration = Math.round(performance.now() - t0)
      console.error(
        `[Assertiva] Erro ao enriquecer ${cleanDoc} (tempo=${duration}ms): ${err.message}`,
      )
      return {
        documento: cleanDoc,
        tipoDocumento,
        sucesso: false,
        telefones: [],
        emails: [],
        erro: err.message,
        duracaoMs: duration,
      }
    }
  }

  /**
   * Enriquecimento via ação manual MaisTelefones (custo extra explicitado pelo usuário).
   * Usa o protocolo da consulta Localize prévia.
   * Grava os novos telefones/emails com origem 'Assertiva - MaisTelefones'.
   */
  public async enriquecerMaisTelefones(
    docRaw: string,
    protocolo: string,
    nomeLocal?: string,
  ): Promise<EnriquecimentoResultado> {
    const t0 = performance.now()
    const cleanDoc = (docRaw || '').replace(/\D/g, '')
    const isCpf = cleanDoc.length <= 11
    const tipoDocumento: 'CPF' | 'CNPJ' = isCpf ? 'CPF' : 'CNPJ'

    try {
      const rawData = await this.maisTelefones(tipoDocumento, cleanDoc, protocolo)
      const parsed = this.parseEnriquecimento(rawData, 'Assertiva - MaisTelefones', nomeLocal)

      // Garantir que a origem de todos seja 'Assertiva - MaisTelefones'
      const telefonesAjustados = parsed.telefones.map((t) => ({
        ...t,
        origem: 'Assertiva - MaisTelefones',
      }))
      const emailsAjustados = parsed.emails.map((e) => ({
        ...e,
        origem: 'Assertiva - MaisTelefones',
      }))

      const duration = Math.round(performance.now() - t0)

      return {
        documento: cleanDoc,
        tipoDocumento,
        sucesso: true,
        protocolo,
        dadosCadastrais: parsed.dadosCadastrais,
        endereco: parsed.endereco,
        telefones: telefonesAjustados,
        emails: emailsAjustados,
        duracaoMs: duration,
        fonte: 'MaisTelefones',
      }
    } catch (err: any) {
      const duration = Math.round(performance.now() - t0)
      console.error(
        `[Assertiva] Erro em MaisTelefones ${cleanDoc} (tempo=${duration}ms): ${err.message}`,
      )
      return {
        documento: cleanDoc,
        tipoDocumento,
        sucesso: false,
        telefones: [],
        emails: [],
        erro: err.message,
        duracaoMs: duration,
        fonte: 'MaisTelefones',
      }
    }
  }
}
