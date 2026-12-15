import { supabase } from '@/lib/supabase/client'

export interface ContatoInfo {
  id?: string
  tipo: string
  valor: string
  principal?: boolean
}

export interface ContribuinteCampanha {
  CRC: number
  Nome: string | null
  CgcCpf: string | null
  Email: string | null
  Telefones: string | null
  TpPessoa: string | null
  contatos: ContatoInfo[]
  hasValidPhone?: boolean
  hasValidEmail?: boolean
  primaryPhone?: string
  primaryEmail?: string
}

export interface CampanhaFilterState {
  search: string
  cpf: string
  contactFilter: 'todos' | 'com_telefone' | 'com_email' | 'com_ambos' | 'sem_telefone' | 'sem_email'
  /** Filtro independente de telefone: 'com' | 'sem' | 'todos' */
  phoneFilter?: 'todos' | 'com' | 'sem'
  /** Filtro independente de e-mail: 'com' | 'sem' | 'todos' */
  emailFilter?: 'todos' | 'com' | 'sem'
  /** Só quem ainda não recebeu a campanha cadastrada com este id */
  naoRecebeuCadastroId?: string
  crcs?: number[]
}

export interface CampanhaRow {
  id: string
  nome: string
  canal: 'WhatsApp' | 'Email'
  template_id: string | null
  template_nome: string | null
  mensagem_preview: string | null
  total_selecionados: number
  total_processados: number
  total_enviados: number
  total_falhas: number
  total_sem_contato: number
  status:
    | 'Processando'
    | 'Concluída'
    | 'Erro'
    | 'Agendada'
    | 'Cancelada'
    | 'Falha'
    | 'Concluido'
    | 'Cancelado'
    | 'Interrompida'
  filtros_aplicados: any
  user_id: string | null
  tipo_remessa?: 'Campanha' | 'Cobranca_Carteira' | string | null
  carteira_id?: string | null
  cadastro_id?: string | null
  carteiras?: { id: string; nome: string } | null
  created_at: string
  completed_at: string | null
}

export interface UnlockCampanhasResult {
  campanhas_destravadas: number
  disparos_destravados: number
  message?: string
}

/**
 * Chama a rotina do banco de dados que destrava envios de campanhas pausados/travados
 */
export async function unlockStuckCampanhas(
  stuckMinutesThreshold: number = 15,
): Promise<UnlockCampanhasResult> {
  const { data, error } = await (supabase.rpc as any)('unlock_stuck_campanhas', {
    stuck_minutes: stuckMinutesThreshold,
  })

  if (error) {
    console.error('Erro ao chamar unlock_stuck_campanhas:', error)
    throw error
  }

  return (
    (data as unknown as UnlockCampanhasResult) || {
      campanhas_destravadas: 0,
      disparos_destravados: 0,
    }
  )
}

export interface DisparoCampanhaRow {
  id: string
  campanha_id: string
  contribuinte_crc: number
  contribuinte_nome: string | null
  contribuinte_cpf: string | null
  canal: 'WhatsApp' | 'Email'
  destino: string | null
  status: 'Processando' | 'Enviado' | 'Falha' | 'Sem_Contato' | 'Invalido'
  mensagem_erro: string | null
  payload_enviado: any
  meta_message_id: string | null
  created_at: string
}

export interface WhatsAppTemplate {
  id: string
  nome_meta: string
  variaveis: string[]
  texto_completo: string | null
  header_type?: string | null
  header_media_url?: string | null
  mapeamento_variaveis?: Record<string, string>
}

export interface EmailCtaButton {
  label: string
  url: string
}

export interface EmailTemplate {
  id: string
  nome: string
  assunto: string
  corpo: string
  cabecalho_url?: string | null
  rodape_assinatura?: string | null
  tem_anexo?: boolean | null
  attachment_url?: string | null
  attachment_name?: string | null
  attachment_type?: string | null
  mapeamento_variaveis?: Record<string, string>
  cta_buttons?: EmailCtaButton[] | null
}

export function formatPhone(phone: string): string {
  if (!phone) return ''
  let digits = phone.replace(/\D/g, '')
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

export function isValidEmail(email: string): boolean {
  if (!email) return false
  const trimmed = email.trim()
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)
}

export function getBestPhone(c: { Telefones?: string | null; contatos?: ContatoInfo[] }): {
  phone: string
  isValid: boolean
} {
  // Check contatos first (prioritize principal)
  const phoneContatos = (c.contatos || []).filter(
    (ct) =>
      ct.tipo &&
      (ct.tipo.toLowerCase().includes('telefone') || ct.tipo.toLowerCase().includes('celular')),
  )
  const principal = phoneContatos.find((ct) => ct.principal && isValidPhone(ct.valor))
  if (principal) return { phone: principal.valor, isValid: true }

  const validFromContatos = phoneContatos.find((ct) => isValidPhone(ct.valor))
  if (validFromContatos) return { phone: validFromContatos.valor, isValid: true }

  if (phoneContatos.length > 0 && phoneContatos[0].valor) {
    return { phone: phoneContatos[0].valor, isValid: isValidPhone(phoneContatos[0].valor) }
  }

  // Fallback to c.Telefones
  if (c.Telefones && c.Telefones.trim()) {
    const rawList = c.Telefones.split(/[,;/]/)
      .map((t) => t.trim())
      .filter(Boolean)
    const valid = rawList.find((t) => isValidPhone(t))
    if (valid) return { phone: valid, isValid: true }
    return { phone: rawList[0] || '', isValid: false }
  }

  return { phone: '', isValid: false }
}

export function getBestEmail(c: { Email?: string | null; contatos?: ContatoInfo[] }): {
  email: string
  isValid: boolean
} {
  const emailContatos = (c.contatos || []).filter(
    (ct) => ct.tipo && ct.tipo.toLowerCase().includes('email'),
  )
  const principal = emailContatos.find((ct) => ct.principal && isValidEmail(ct.valor))
  if (principal) return { email: principal.valor, isValid: true }

  const validFromContatos = emailContatos.find((ct) => isValidEmail(ct.valor))
  if (validFromContatos) return { email: validFromContatos.valor, isValid: true }

  if (emailContatos.length > 0 && emailContatos[0].valor) {
    return { email: emailContatos[0].valor, isValid: isValidEmail(emailContatos[0].valor) }
  }

  if (c.Email && c.Email.trim()) {
    const rawList = c.Email.split(/[,;/]/)
      .map((e) => e.trim())
      .filter(Boolean)
    const valid = rawList.find((e) => isValidEmail(e))
    if (valid) return { email: valid, isValid: true }
    return { email: rawList[0] || '', isValid: false }
  }

  return { email: '', isValid: false }
}

export async function fetchContribuintesCampanha(
  filters: CampanhaFilterState,
  page: number,
  pageSize: number,
): Promise<{ data: ContribuinteCampanha[]; total: number; error: string | null }> {
  const p_crcs = filters.crcs && filters.crcs.length > 0 ? filters.crcs : null
  const { data, error } = await supabase.rpc('get_contribuintes_campanha', {
    p_search: filters.search || '',
    p_cpf: filters.cpf || '',
    p_contact_filter: filters.contactFilter || 'todos',
    p_phone_filter: filters.phoneFilter || 'todos',
    p_email_filter: filters.emailFilter || 'todos',
    p_nao_recebeu_cadastro: filters.naoRecebeuCadastroId || null,
    p_limit: pageSize,
    p_offset: (page - 1) * pageSize,
    p_crcs: p_crcs,
  })

  if (error) {
    return { data: [], total: 0, error: error.message }
  }

  const result = data as { data: any[]; total: number }
  const rawList = result.data || []

  const processed: ContribuinteCampanha[] = rawList.map((item: any) => {
    const phoneInfo = getBestPhone(item)
    const emailInfo = getBestEmail(item)
    return {
      CRC: Number(item.CRC ?? item.crc),
      Nome: item.Nome ?? item.nome ?? null,
      CgcCpf: item.CgcCpf ?? item.cgccpf ?? null,
      Email: item.Email ?? item.email ?? null,
      Telefones: item.Telefones ?? item.telefones ?? null,
      TpPessoa: item.TpPessoa ?? item.tppessoa ?? null,
      contatos: item.contatos || [],
      hasValidPhone: phoneInfo.isValid,
      hasValidEmail: emailInfo.isValid,
      primaryPhone: phoneInfo.phone,
      primaryEmail: emailInfo.email,
    }
  })

  return { data: processed, total: result.total || 0, error: null }
}

export async function fetchAllCampanhaCrcs(filters: CampanhaFilterState): Promise<number[]> {
  const p_crcs = filters.crcs && filters.crcs.length > 0 ? filters.crcs : null
  // Retorna um único array (bigint[]) para não cair no limite de 1.000 linhas por resposta
  // da API do Supabase, que cortava campanhas grandes em 1.000 destinatários.
  const { data, error } = await (supabase.rpc as any)('get_campanha_crcs_lista', {
    p_search: filters.search || '',
    p_cpf: filters.cpf || '',
    p_contact_filter: filters.contactFilter || 'todos',
    p_phone_filter: filters.phoneFilter || 'todos',
    p_email_filter: filters.emailFilter || 'todos',
    p_nao_recebeu_cadastro: filters.naoRecebeuCadastroId || null,
    p_crcs: p_crcs,
  })

  if (error) {
    console.error('Erro ao buscar CRCs da campanha:', error)
    throw new Error(`Não foi possível carregar a lista de contribuintes: ${error.message}`)
  }
  return ((data as unknown as (number | string)[]) || []).map((c) => Number(c))
}

export async function fetchTemplates(canal: 'WhatsApp' | 'Email') {
  if (canal === 'WhatsApp') {
    const { data, error } = await (supabase as any)
      .from('whatsapp_templates')
      .select(
        'id, nome_meta, variaveis, texto_completo, header_type, header_media_url, mapeamento_variaveis',
      )
      .order('created_at', { ascending: false })
    return { data: (data || []) as WhatsAppTemplate[], error }
  } else {
    const { data, error } = await (supabase as any)
      .from('email_templates')
      .select(
        'id, nome, assunto, corpo, cabecalho_url, rodape_assinatura, tem_anexo, attachment_url, attachment_name, attachment_type, mapeamento_variaveis, cta_buttons',
      )
      .order('created_at', { ascending: false })
    return { data: (data as EmailTemplate[]) || [], error }
  }
}

export async function createAndStartCampanha(params: {
  nome: string
  canal: 'WhatsApp' | 'Email'
  templateId: string
  templateNome: string
  mensagemPreview: string
  selectedCrcs: number[]
  filtrosAplicados?: any
  userId?: string
  /** Quantidade de disparos por lote (padrão 100) */
  disparosPorLote?: number
  /** Intervalo entre lotes, em minutos (padrão 5) */
  intervaloMinutos?: number
  tipoRemessa?: 'Campanha' | 'Cobranca_Carteira'
  carteiraId?: string | null
  /** Campanha cadastrada à qual este disparo pertence */
  cadastroId?: string | null
}): Promise<{ success: boolean; campanhaId?: string; error?: string }> {
  try {
    const {
      nome,
      canal,
      templateId,
      templateNome,
      mensagemPreview,
      selectedCrcs,
      filtrosAplicados,
      userId,
      disparosPorLote = 100,
      intervaloMinutos = 5,
      cadastroId = null,
      tipoRemessa = 'Campanha',
      carteiraId = null,
    } = params

    if (!selectedCrcs || selectedCrcs.length === 0) {
      return { success: false, error: 'Nenhum contribuinte selecionado para o disparo.' }
    }

    // 1. Criar registro da campanha
    const { data: campanha, error: campErr } = await supabase
      .from('campanhas')
      .insert({
        nome,
        canal,
        template_id: templateId,
        template_nome: templateNome,
        mensagem_preview: mensagemPreview,
        total_selecionados: selectedCrcs.length,
        total_processados: 0,
        total_enviados: 0,
        total_falhas: 0,
        total_sem_contato: 0,
        status: 'Processando',
        filtros_aplicados: filtrosAplicados || {},
        user_id: userId || null,
        tipo_remessa: tipoRemessa,
        carteira_id: carteiraId,
        cadastro_id: cadastroId,
      } as any)
      .select()
      .single()

    if (campErr || !campanha) {
      return { success: false, error: `Erro ao criar campanha: ${campErr?.message}` }
    }

    // 2. Buscar dados e contatos dos contribuintes selecionados
    const CHUNK = 500
    const contribuintesDetails: any[] = []

    for (let i = 0; i < selectedCrcs.length; i += CHUNK) {
      const chunk = selectedCrcs.slice(i, i + CHUNK)
      const { data: contribs } = await supabase
        .from('Contribuintes')
        .select('CRC, Nome, CgcCpf, Email, Telefones, contatos(id, tipo, valor, principal)')
        .in('CRC', chunk)

      if (contribs) {
        contribuintesDetails.push(...contribs)
      }
    }

    // 3. Montar disparos_campanha
    const disparosToInsert = contribuintesDetails.map((c) => {
      let destino = ''
      if (canal === 'WhatsApp') {
        const pInfo = getBestPhone(c)
        destino = pInfo.phone
      } else {
        const eInfo = getBestEmail(c)
        destino = eInfo.email
      }

      return {
        campanha_id: campanha.id,
        contribuinte_crc: c.CRC,
        contribuinte_nome: c.Nome || '',
        contribuinte_cpf: c.CgcCpf || '',
        canal,
        destino: destino || null,
        status: 'Processando' as const,
      }
    })

    // Inserir em lotes
    for (let i = 0; i < disparosToInsert.length; i += CHUNK) {
      const chunk = disparosToInsert.slice(i, i + CHUNK)
      const { error: insErr } = await supabase.from('disparos_campanha').insert(chunk)
      if (insErr) {
        console.error('Erro ao inserir lote de disparos:', insErr)
      }
    }

    // 3.5. Agendar o disparo em lotes (tabela campanha_lotes: 1 linha por campanha).
    // Sem esse registro a edge function enviaria tudo de uma vez, então, se falhar,
    // a campanha NÃO é disparada.
    const totalLotes = Math.max(
      1,
      Math.ceil(disparosToInsert.length / Math.max(1, disparosPorLote)),
    )
    const { error: loteErr } = await (supabase as any).from('campanha_lotes').upsert({
      campanha_id: campanha.id,
      status: 'Na_fila',
      total_lotes: totalLotes,
      lotes_concluidos: 0,
      lote_atual: 0,
      total_disparos: disparosToInsert.length,
      disparos_enviados: 0,
      disparos_falha: 0,
      disparos_outros: 0,
      disparos_por_lote: Math.max(1, disparosPorLote),
      intervalo_minutos: Math.max(0, intervaloMinutos),
      proximo_lote_em: new Date().toISOString(),
      cancelado_em: null,
      updated_at: new Date().toISOString(),
    })
    if (loteErr) {
      console.error('Erro ao agendar lotes da campanha:', loteErr)
      await (supabase as any)
        .from('campanhas')
        .update({ status: 'Erro', completed_at: new Date().toISOString() })
        .eq('id', campanha.id)
      throw new Error(
        `Não foi possível agendar os lotes da campanha (${loteErr.message}). Nenhuma mensagem foi enviada.`,
      )
    }
    await (supabase as any).from('campanhas').update({ status: 'Agendada' }).eq('id', campanha.id)

    // Registrar ação no histórico de ações da carteira se for remessa vinculada
    if (tipoRemessa === 'Cobranca_Carteira' && carteiraId) {
      try {
        await (supabase as any).from('acoes_carteira').insert({
          carteira_id: carteiraId,
          tipo_acao: canal,
          template_id: templateId,
          mensagem: mensagemPreview,
          status: 'Processando',
          total_impactado: selectedCrcs.length,
          usuario_id: userId || null,
        })
      } catch (errAcao) {
        console.warn('Erro ao registrar em acoes_carteira (não crítico):', errAcao)
      }
    }

    // 4. Acionar a Edge Function process-campanha para enviar o 1º lote agora.
    // Os lotes seguintes saem pelo agendador do banco (pg_cron, a cada minuto),
    // respeitando o intervalo configurado e o cancelamento.
    supabase.functions
      .invoke('process-campanha', {
        body: {
          campanhaId: campanha.id,
        },
      })
      .catch((err) => console.error('Erro ao invocar process-campanha:', err))

    return { success: true, campanhaId: campanha.id }
  } catch (err: any) {
    return { success: false, error: err.message || 'Erro inesperado' }
  }
}

export async function sendTestMessage(params: {
  canal: 'WhatsApp' | 'Email'
  templateId: string
  testDestination: string
  testName: string
  headerMediaUrl?: string
  attachmentUrl?: string
  attachmentName?: string
  attachmentType?: string
}) {
  return supabase.functions.invoke('process-campanha', {
    body: {
      isTest: true,
      canal: params.canal,
      templateId: params.templateId,
      testDestination: params.testDestination,
      testName: params.testName,
      headerMediaUrl: params.headerMediaUrl,
      attachmentUrl: params.attachmentUrl,
      attachmentName: params.attachmentName,
      attachmentType: params.attachmentType,
    },
  })
}

export async function testSmtpConnection(params: {
  testDestination: string
  smtpOverride?: {
    host: string
    port: number
    secure: boolean
    user_email: string
    password?: string
    from_name?: string
    from_email?: string
  }
}) {
  return supabase.functions.invoke('process-campanha', {
    body: {
      action: 'test-smtp',
      testDestination: params.testDestination,
      smtpOverride: params.smtpOverride,
    },
  })
}

export async function fetchCampanhasList(filtros?: {
  tipoRemessa?: 'all' | 'Campanha' | 'Cobranca_Carteira'
  carteiraId?: string
}): Promise<CampanhaRow[]> {
  let query: any = (supabase as any)
    .from('campanhas')
    .select('*, carteiras ( id, nome )')
    .order('created_at', { ascending: false })

  if (filtros?.tipoRemessa && filtros.tipoRemessa !== 'all') {
    query = query.eq('tipo_remessa', filtros.tipoRemessa)
  }

  if (filtros?.carteiraId) {
    query = query.eq('carteira_id', filtros.carteiraId)
  }

  const { data, error } = await query

  if (error || !data) return []
  return data as CampanhaRow[]
}

export async function fetchCampanhaById(id: string): Promise<CampanhaRow | null> {
  const { data, error } = await (supabase as any)
    .from('campanhas')
    .select('*')
    .eq('id', id)
    .single()
  if (error || !data) return null
  return data as CampanhaRow
}

export async function fetchDisparosByCampanha(campanhaId: string): Promise<DisparoCampanhaRow[]> {
  // A API do Supabase devolve no máximo 1.000 linhas por chamada: busca em páginas
  const PAGE = 1000
  const todos: DisparoCampanhaRow[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await (supabase as any)
      .from('disparos_campanha')
      .select('*')
      .eq('campanha_id', campanhaId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1)

    if (error || !data) break
    todos.push(...(data as DisparoCampanhaRow[]))
    if (data.length < PAGE) break
  }
  return todos
}
