import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'
import nodemailer from 'npm:nodemailer@6.9.13'
import { corsHeaders } from '../_shared/cors.ts'
import {
  formatEmailText,
  renderCtaButtonsHtml,
  EmailCtaButton,
} from '../_shared/email-formatter.ts'
import { sendWhatsAppTemplateWithFallback } from '../_shared/whatsapp-sender.ts'
import {
  ContribuinteVarsSource,
  replaceEmailVariables,
} from '../_shared/email-variable-resolver.ts'

function formatPhone(phone: string): string {
  if (!phone) return ''
  let digits = phone.replace(/\D/g, '')
  if (digits.length === 10 || digits.length === 11) {
    digits = '55' + digits
  }
  return digits
}

function isValidPhone(phone: string): boolean {
  if (!phone) return false
  const formatted = formatPhone(phone)
  return formatted.length >= 12 && formatted.length <= 13
}

function isValidEmail(email: string): boolean {
  if (!email) return false
  const trimmed = email.trim()
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)
}

function sanitizeMetaParam(text: string): string {
  if (text == null) return 'Contribuinte'
  const cleaned = String(text)
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
  return cleaned === '' ? 'Contribuinte' : cleaned
}

/**
 * Extrai a lista ordenada de variáveis declaradas no texto do template (ex.: {{contribuinte}}).
 * Preserva a ordem de ocorrência no texto.
 */
function extractTemplateVariables(textoCompleto: string | null | undefined): string[] {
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
 * Resolve as variáveis finais a serem enviadas como parâmetros para a Meta:
 * Se o texto contém {{...}}, derivamos estritamente do texto (já que a Meta exige
 * exatidão na contagem de parâmetros do template aprovado).
 * Se o texto não tem {{...}}, verificamos o campo `variaveis` do banco. Se também for vazio,
 * retorna 0 variáveis.
 */
function resolveTemplateVariableNames(template: {
  texto_completo?: string | null
  variaveis?: any
}): string[] {
  const fromText = extractTemplateVariables(template?.texto_completo)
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

function createSmtpTransporter(smtpConfig: any) {
  const port = Number(smtpConfig.port) || 587
  // secure should be true for 465 (SSL), false for 587/25 (STARTTLS) unless explicitly configured
  const isSecure = smtpConfig.secure === true || port === 465

  return nodemailer.createTransport({
    host: smtpConfig.host.trim(),
    port: port,
    secure: isSecure,
    auth: {
      user: smtpConfig.user_email?.trim(),
      pass: smtpConfig.password || '',
    },
    tls: {
      rejectUnauthorized: false,
      ciphers: 'SSLv3',
    },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
  })
}

/**
 * Monta o corpo HTML completo do e-mail com imagem de cabeçalho (se houver),
 * corpo com quebras de linha e rodapé/assinatura (se houver).
 */
function buildEmailHtml(
  bodyText: string,
  headerUrl?: string | null,
  signature?: string | null,
  ctaButtons?: EmailCtaButton[] | null,
): string {
  const parts: string[] = []

  const cleanHeader = (headerUrl || '').trim()
  if (cleanHeader) {
    parts.push(`
      <div style="margin-bottom: 24px; text-align: center;">
        <img src="${cleanHeader}" alt="Cabeçalho" style="max-width: 100%; height: auto; border-radius: 6px; display: block; margin: 0 auto;" />
      </div>
    `)
  }

  const rawBody = (bodyText || '').trim()
  const formattedBody = formatEmailText(rawBody)
  // Fallback se o formatter retornar vazio por qualquer razão imprevista mas o texto existia
  const finalBodyHtml =
    formattedBody ||
    rawBody
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\r?\n/g, '<br/>')

  parts.push(`
    <div style="font-size: 14px; line-height: 1.6; color: #1e293b;">
      ${finalBodyHtml}
    </div>
  `)

  // Botões de ação (CTA) configuráveis abaixo do corpo
  const ctaHtml = renderCtaButtonsHtml(ctaButtons)
  if (ctaHtml) {
    parts.push(ctaHtml)
  }

  const cleanSignature = (signature || '').trim()
  if (cleanSignature) {
    const formattedSig = formatEmailText(cleanSignature)
    const finalSigHtml =
      formattedSig ||
      cleanSignature
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\r?\n/g, '<br/>')

    parts.push(`
      <div style="margin-top: 28px; padding-top: 16px; border-top: 1px solid #e2e8f0; font-size: 13px; line-height: 1.5; color: #64748b;">
        ${finalSigHtml}
      </div>
    `)
  }

  return `
    <!DOCTYPE html>
    <html lang="pt-BR">
      <head>
        <meta charset="utf-8" />
        <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      </head>
      <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #1e293b;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f8fafc;">
          <tr>
            <td align="center">
              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 620px; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
                <tr>
                  <td style="padding: 28px; text-align: left;">
                    ${parts.join('')}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `.trim()
}

/**
 * Baixa um anexo a partir de uma URL pública do Storage ou web para anexar via nodemailer
 */
async function fetchEmailAttachment(
  attachmentUrl: string,
  fileName?: string | null,
  contentType?: string | null,
): Promise<{ filename: string; content: Uint8Array; contentType?: string } | null> {
  const url = (attachmentUrl || '').trim()
  if (!url) return null

  try {
    const res = await fetch(url)
    if (!res.ok) {
      console.warn(`Falha ao baixar anexo da URL (${res.status}): ${url}`)
      return null
    }

    const arrayBuffer = await res.arrayBuffer()
    const buffer = new Uint8Array(arrayBuffer)

    let finalName = (fileName || '').trim()
    if (!finalName) {
      const urlPath = new URL(url).pathname
      finalName = urlPath.split('/').pop() || 'anexo'
    }

    const detectedType =
      contentType ||
      res.headers.get('content-type') ||
      (finalName.endsWith('.pdf') ? 'application/pdf' : undefined)

    return {
      filename: finalName,
      content: buffer,
      contentType: detectedType || undefined,
    }
  } catch (err) {
    console.warn('Erro ao processar anexo de e-mail:', err)
    return null
  }
}

function formatFriendlySmtpError(err: any): string {
  if (!err) return 'Erro desconhecido ao conectar ao servidor SMTP.'
  const msg = err.message || String(err)
  const code = err.code || ''
  const response = err.response || ''

  if (code === 'EAUTH' || msg.includes('Invalid login') || msg.includes('authentication failed')) {
    return `Falha de autenticação SMTP: Usuário ou senha incorretos (${msg}).`
  }
  if (code === 'ECONNREFUSED' || msg.includes('ECONNREFUSED')) {
    return `Conexão recusada pelo servidor SMTP. Verifique o host e a porta.`
  }
  if (code === 'ETIMEDOUT' || code === 'ESOCKET' || msg.includes('timeout')) {
    return `Tempo limite de conexão (timeout) com o servidor SMTP. Verifique se o host e a porta estão acessíveis.`
  }
  if (
    code === 'EENVELOPE' ||
    response.includes('Sender address rejected') ||
    msg.includes('Sender address')
  ) {
    return `Endereço de remetente recusado pelo servidor: ${response || msg}`
  }
  if (response.includes('Relay access denied') || msg.includes('Relay')) {
    return `Acesso de relay negado pelo servidor SMTP: ${response || msg}`
  }
  if (msg.includes('greeting') || code === 'EPROTOCOL') {
    return `Erro de protocolo/handshake com o servidor SMTP. Verifique se a opção SSL/TLS condiz com a porta (porta 587 costuma usar STARTTLS com SSL desmarcado, porta 465 usa SSL marcado). Detalhe: ${msg}`
  }
  return `Erro SMTP (${code || 'desconhecido'}): ${msg} ${response ? `[Resposta: ${response}]` : ''}`.trim()
}

async function sendWhatsAppMessage(token: string, phoneId: string, payload: any) {
  if (!token || !phoneId)
    return { ok: false, error: 'Tokens do WhatsApp não configurados nas variáveis de ambiente' }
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
    if (!res.ok) {
      return { ok: false, error: data.error?.message || `Erro Meta: ${res.status}`, metaData: data }
    }
    return { ok: true, metaData: data }
  } catch (err: any) {
    return { ok: false, error: err.message }
  }
}

/**
 * Salva a URL das edge functions e a chave pública (anon) numa tabela interna, para que a
 * rotina agendada do banco (pg_cron + pg_net) consiga chamar esta function a cada minuto.
 */
async function registrarConfigAgendador(supabase: any, supabaseUrl: string) {
  try {
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || ''
    if (!supabaseUrl || !anonKey) return
    await supabase.from('sistema_agendador_config').upsert({
      id: 1,
      functions_url: `${supabaseUrl.replace(/\/$/, '')}/functions/v1`,
      anon_key: anonKey,
      updated_at: new Date().toISOString(),
    })
  } catch (e) {
    console.warn('Não foi possível registrar a configuração do agendador de lotes:', e)
  }
}

async function contarDisparos(supabase: any, campanhaId: string, status: string[]) {
  const { count } = await supabase
    .from('disparos_campanha')
    .select('id', { count: 'exact', head: true })
    .eq('campanha_id', campanhaId)
    .in('status', status)
  return count || 0
}

/**
 * Totais da campanha numa única leitura do banco (função get_campanha_contadores).
 * Se a função ainda não existir no banco, cai nos 4 counts antigos.
 */
async function contarTotaisCampanha(supabase: any, campanhaId: string) {
  const { data, error } = await supabase.rpc('get_campanha_contadores', {
    p_campanha_id: campanhaId,
  })
  const row = Array.isArray(data) ? data[0] : data
  if (!error && row) {
    return {
      enviados: Number(row.enviados) || 0,
      falhas: Number(row.falhas) || 0,
      semContato: Number(row.sem_contato) || 0,
      pendentes: Number(row.pendentes) || 0,
    }
  }
  return {
    enviados: await contarDisparos(supabase, campanhaId, ['Enviado']),
    falhas: await contarDisparos(supabase, campanhaId, ['Falha', 'Invalido']),
    semContato: await contarDisparos(supabase, campanhaId, ['Sem_Contato']),
    pendentes: await contarDisparos(supabase, campanhaId, ['Processando']),
  }
}

/**
 * Processa uma campanha.
 * - Sem registro em campanha_lotes: envia tudo de uma vez (comportamento antigo).
 * - Com registro em campanha_lotes: envia SOMENTE o próximo lote (disparos_por_lote) e agenda
 *   o seguinte para daqui a intervalo_minutos. Respeita o cancelamento a cada bloco enviado.
 */
async function processarCampanha(supabase: any, campanhaId: string): Promise<any> {
  const { data: loteRow } = await supabase
    .from('campanha_lotes')
    .select('*')
    .eq('campanha_id', campanhaId)
    .maybeSingle()

  let lote: any = null
  if (loteRow) {
    // Reserva o lote de forma atômica (evita dois envios simultâneos do mesmo lote)
    const { data: claimed, error: claimErr } = await supabase.rpc('claim_campanha_lote', {
      p_campanha_id: campanhaId,
    })
    lote = Array.isArray(claimed) ? claimed[0] : claimed
    if (claimErr || !lote || !lote.campanha_id) {
      return {
        success: true,
        campanhaId,
        skipped: true,
        motivo: `Lote não está pronto para envio (status: ${loteRow.status})`,
      }
    }
  }

  try {
    return await enviarDisparosCampanha(supabase, campanhaId, lote)
  } catch (err: any) {
    if (lote) {
      await supabase
        .from('campanha_lotes')
        .update({ status: 'Erro', updated_at: new Date().toISOString() })
        .eq('campanha_id', campanhaId)
        .eq('status', 'Processando')
    }
    throw err
  }
}

async function enviarDisparosCampanha(supabase: any, campanhaId: string, lote: any | null) {
  const { data: campanha, error: campErr } = await supabase
    .from('campanhas')
    .select('*')
    .eq('id', campanhaId)
    .single()

  if (campErr || !campanha) {
    throw new Error('Campanha não encontrada')
  }

  const channel = campanha.canal
  const templateIdToUse = campanha.template_id

  let templateWhatsApp: any = null
  let templateEmail: any = null

  if (channel === 'WhatsApp') {
    const { data } = await supabase
      .from('whatsapp_templates')
      .select('*')
      .eq('id', templateIdToUse)
      .single()
    templateWhatsApp = data
  } else if (channel === 'Email') {
    const { data } = await supabase
      .from('email_templates')
      .select('*')
      .eq('id', templateIdToUse)
      .single()
    templateEmail = data
  }

  let smtpTransporter: any = null
  let smtpConfig: any = null

  if (channel === 'Email') {
    const { data } = await supabase.from('configuracoes_smtp').select('*').maybeSingle()

    smtpConfig = data
    if (!smtpConfig || !smtpConfig.host || !smtpConfig.user_email) {
      throw new Error(
        'Servidor SMTP não configurado no sistema em Configurações > Servidores (SMTP/SMS)',
      )
    }

    smtpTransporter = createSmtpTransporter(smtpConfig)
  }

  const WHATSAPP_API_TOKEN = Deno.env.get('WHATSAPP_API_TOKEN')
  const WHATSAPP_PHONE_NUMBER_ID = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID')

  // Buscar os disparos pendentes ('Processando'). Em modo lote, só os do lote atual.
  // Só as colunas usadas no envio (o payload_enviado, que é grande, não precisa ser lido)
  let disparosQuery = supabase
    .from('disparos_campanha')
    .select('id, contribuinte_crc, contribuinte_nome, contribuinte_cpf, destino')
    .eq('campanha_id', campanhaId)
    .eq('status', 'Processando')
    .order('created_at', { ascending: true })
    .order('id', { ascending: true })
  if (lote) {
    disparosQuery = disparosQuery.limit(Math.max(1, Number(lote.disparos_por_lote) || 100))
  }
  const { data: disparos, error: dispErr } = await disparosQuery

  if (dispErr) {
    throw new Error(`Erro ao buscar disparos: ${dispErr.message}`)
  }

  let totalEnviados = 0
  let totalFalhas = 0
  let totalSemContato = 0

  // Pré-carregar anexo de e-mail se a campanha for por e-mail e o template tiver anexo
  let preloadedEmailAttachment: {
    filename: string
    content: Uint8Array
    contentType?: string
  } | null = null
  if (channel === 'Email' && templateEmail) {
    const attUrl = campanha.filtros_aplicados?.attachment_url || templateEmail.attachment_url
    if (attUrl) {
      preloadedEmailAttachment = await fetchEmailAttachment(
        attUrl,
        campanha.filtros_aplicados?.attachment_name || templateEmail.attachment_name,
        campanha.filtros_aplicados?.attachment_type || templateEmail.attachment_type,
      )
    }
  }

  const CONCURRENCY = channel === 'Email' ? 5 : 15

  let canceladoDuranteEnvio = false
  let ultimoSinalDeVida = Date.now()

  for (let i = 0; i < (disparos || []).length; i += CONCURRENCY) {
    // Em modo lote, respeita o cancelamento feito pelo usuário a qualquer momento
    if (lote) {
      const { data: estado } = await supabase
        .from('campanha_lotes')
        .select('status')
        .eq('campanha_id', campanhaId)
        .maybeSingle()
      if (estado?.status === 'Cancelada') {
        canceladoDuranteEnvio = true
        break
      }
      // Sinal de que o lote segue vivo (evita ser retomado como travado). Grava no máximo
      // 1 vez por minuto, em vez de a cada bloco de mensagens.
      if (Date.now() - ultimoSinalDeVida > 60_000) {
        ultimoSinalDeVida = Date.now()
        await supabase
          .from('campanha_lotes')
          .update({ updated_at: new Date().toISOString() })
          .eq('campanha_id', campanhaId)
          .eq('status', 'Processando')
      }
    }

    const chunk = disparos!.slice(i, i + CONCURRENCY)

    await Promise.all(
      chunk.map(async (item: any) => {
        const nome = item.contribuinte_nome || 'Contribuinte'
        const destino = item.destino

        // Sem contato válido
        if (!destino || destino.trim() === '') {
          totalSemContato++
          await supabase
            .from('disparos_campanha')
            .update({
              status: 'Sem_Contato',
              mensagem_erro: 'Nenhum contato válido cadastrado',
            })
            .eq('id', item.id)
          return
        }

        if (channel === 'WhatsApp') {
          const formatted = formatPhone(destino)
          if (!isValidPhone(formatted)) {
            totalFalhas++
            await supabase
              .from('disparos_campanha')
              .update({
                status: 'Invalido',
                mensagem_erro: 'Telefone inválido (deve conter DDD e 8 ou 9 dígitos)',
              })
              .eq('id', item.id)
            return
          }

          const headerMediaUrl =
            campanha.filtros_aplicados?.header_media_url || templateWhatsApp?.header_media_url

          // Variáveis declaradas no template WhatsApp
          const varNames = resolveTemplateVariableNames(templateWhatsApp)
          const variableValues: Record<string, string> = {}
          for (const vName of varNames) {
            const isContribuinte =
              vName.toLowerCase() === 'contribuinte' ||
              vName.toLowerCase() === 'nome' ||
              varNames.length === 1
            variableValues[vName] = isContribuinte ? nome : 'Contribuinte'
          }

          const sendRes = await sendWhatsAppTemplateWithFallback({
            token: WHATSAPP_API_TOKEN || '',
            phoneId: WHATSAPP_PHONE_NUMBER_ID || '',
            to: formatted,
            templateName: templateWhatsApp?.nome_meta || 'refis_2026_geral',
            configuredFormat: templateWhatsApp?.parameter_format,
            headerMediaUrl,
            headerType: templateWhatsApp?.header_type,
            variableNames: varNames,
            variableValues,
          })

          if (sendRes.ok) {
            totalEnviados++
            const metaId = sendRes.metaData?.messages?.[0]?.id || null
            await supabase
              .from('disparos_campanha')
              .update({
                status: 'Enviado',
                payload_enviado: sendRes.finalPayload,
                meta_message_id: metaId,
                mensagem_erro: null,
              })
              .eq('id', item.id)
          } else {
            totalFalhas++
            await supabase
              .from('disparos_campanha')
              .update({
                status: 'Falha',
                payload_enviado: sendRes.finalPayload,
                mensagem_erro: sendRes.error || 'Erro ao enviar via API da Meta',
              })
              .eq('id', item.id)
          }
        } else if (channel === 'Email') {
          const emailDest = destino.trim()
          if (!isValidEmail(emailDest)) {
            totalFalhas++
            await supabase
              .from('disparos_campanha')
              .update({
                status: 'Invalido',
                mensagem_erro: 'Formato de e-mail inválido',
              })
              .eq('id', item.id)
            return
          }

          // Substituir TODAS as variáveis {{...}} (mapeamento salvo + defaults conhecidos)
          const emailVarsSource: ContribuinteVarsSource = {
            crc: item.contribuinte_crc,
            nome: nome,
            cpfCnpj: item.contribuinte_cpf,
            valorTotal: item.valor_total_cadastro ?? null,
          }
          const emailMapping = templateEmail?.mapeamento_variaveis || {}
          const subject = replaceEmailVariables(
            templateEmail?.assunto || 'REFIS 2026 OURINHOS',
            emailMapping,
            emailVarsSource,
          )
          const bodyText = replaceEmailVariables(
            templateEmail?.corpo || '',
            emailMapping,
            emailVarsSource,
          )

          const headerUrl =
            campanha.filtros_aplicados?.header_media_url || templateEmail?.cabecalho_url
          const signature = templateEmail?.rodape_assinatura
          const ctaButtons = templateEmail?.cta_buttons || []

          const fullHtml = buildEmailHtml(bodyText, headerUrl, signature, ctaButtons)

          const fromAddress = smtpConfig.from_name
            ? `"${smtpConfig.from_name}" <${smtpConfig.from_email || smtpConfig.user_email}>`
            : smtpConfig.from_email || smtpConfig.user_email

          const mailAttachments: any[] = []
          if (preloadedEmailAttachment) {
            mailAttachments.push(preloadedEmailAttachment)
          }

          try {
            const mailRes = await smtpTransporter.sendMail({
              from: fromAddress,
              to: emailDest,
              subject: subject,
              text: bodyText,
              html: fullHtml,
              attachments: mailAttachments.length > 0 ? mailAttachments : undefined,
            })

            totalEnviados++
            await supabase
              .from('disparos_campanha')
              .update({
                status: 'Enviado',
                payload_enviado: { to: emailDest, subject },
                meta_message_id: mailRes?.messageId || null,
                mensagem_erro: null,
              })
              .eq('id', item.id)
          } catch (mailErr: any) {
            totalFalhas++
            const friendlyError = formatFriendlySmtpError(mailErr)
            await supabase
              .from('disparos_campanha')
              .update({
                status: 'Falha',
                payload_enviado: { to: emailDest, subject },
                mensagem_erro: friendlyError,
              })
              .eq('id', item.id)
          }
        }
      }),
    )
  }

  // Modo antigo (sem lotes): tudo foi enviado nesta execução
  if (!lote) {
    const totalProcessados = totalEnviados + totalFalhas + totalSemContato

    await supabase
      .from('campanhas')
      .update({
        status: totalFalhas > 0 && totalEnviados === 0 ? 'Erro' : 'Concluída',
        total_processados: totalProcessados,
        total_enviados: totalEnviados,
        total_falhas: totalFalhas,
        total_sem_contato: totalSemContato,
        completed_at: new Date().toISOString(),
      })
      .eq('id', campanhaId)

    return {
      success: true,
      campanhaId,
      totalProcessados,
      totalEnviados,
      totalFalhas,
      totalSemContato,
    }
  }

  // Modo lote: recalcula os totais da campanha inteira a partir do banco
  const { enviados, falhas, semContato, pendentes } = await contarTotaisCampanha(
    supabase,
    campanhaId,
  )
  const agora = new Date()
  const loteNumero = (Number(lote.lote_atual) || 0) + 1
  const intervaloMin = Math.max(0, Number(lote.intervalo_minutos) || 0)

  const contadores = {
    lote_atual: loteNumero,
    lotes_concluidos: loteNumero,
    total_lotes: Math.max(
      Number(lote.total_lotes) || 0,
      loteNumero +
        (pendentes > 0
          ? Math.ceil(pendentes / Math.max(1, Number(lote.disparos_por_lote) || 100))
          : 0),
    ),
    disparos_enviados: enviados,
    disparos_falha: falhas,
    disparos_outros: semContato,
    updated_at: agora.toISOString(),
  }
  const totaisCampanha = {
    total_processados: enviados + falhas + semContato,
    total_enviados: enviados,
    total_falhas: falhas,
    total_sem_contato: semContato,
  }

  let statusLote: string
  if (canceladoDuranteEnvio) {
    statusLote = 'Cancelada'
    await supabase.from('campanha_lotes').update(contadores).eq('campanha_id', campanhaId)
  } else if (pendentes === 0) {
    statusLote = 'Concluída'
    const { data: upd } = await supabase
      .from('campanha_lotes')
      .update({ ...contadores, status: 'Concluída', proximo_lote_em: null })
      .eq('campanha_id', campanhaId)
      .eq('status', 'Processando')
      .select('campanha_id')
    if (!upd || upd.length === 0) statusLote = 'Cancelada'
  } else {
    statusLote = 'Aguardando'
    const proximo = new Date(agora.getTime() + intervaloMin * 60_000)
    const { data: upd } = await supabase
      .from('campanha_lotes')
      .update({
        ...contadores,
        status: 'Aguardando',
        proximo_lote_em: proximo.toISOString(),
      })
      .eq('campanha_id', campanhaId)
      .eq('status', 'Processando')
      .select('campanha_id')
    // Se o usuário cancelou enquanto o lote era enviado, o status já é 'Cancelada'
    if (!upd || upd.length === 0) {
      statusLote = 'Cancelada'
      await supabase.from('campanha_lotes').update(contadores).eq('campanha_id', campanhaId)
    }
  }

  let statusCampanha = 'Processando'
  if (statusLote === 'Cancelada') statusCampanha = 'Cancelada'
  else if (statusLote === 'Concluída')
    statusCampanha = falhas > 0 && enviados === 0 ? 'Erro' : 'Concluída'

  await supabase
    .from('campanhas')
    .update({
      ...totaisCampanha,
      status: statusCampanha,
      completed_at: statusCampanha === 'Processando' ? null : agora.toISOString(),
    })
    .eq('id', campanhaId)

  return {
    success: true,
    campanhaId,
    lote: loteNumero,
    statusLote,
    totalEnviadosNoLote: totalEnviados,
    totalFalhasNoLote: totalFalhas,
    totalSemContatoNoLote: totalSemContato,
    pendentes,
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseKey)

    const body = await req.json()
    const {
      action,
      campanhaId,
      isTest,
      testDestination,
      testName,
      canal,
      templateId,
      smtpOverride,
    } = body

    // 0. AÇÃO: TESTE DE CONEXÃO/ENVIO SMTP DIRETO DAS CONFIGURAÇÕES
    if (action === 'test-smtp') {
      const destination = testDestination || body.to || ''
      if (!destination || !isValidEmail(destination)) {
        return new Response(
          JSON.stringify({
            success: false,
            error: 'Por favor, informe um endereço de e-mail de destino válido para o teste.',
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        )
      }

      // Usar configuração informada ou buscar do banco
      let config = smtpOverride
      if (!config || !config.host) {
        const { data: dbSmtp, error: dbErr } = await supabase
          .from('configuracoes_smtp')
          .select('*')
          .maybeSingle()
        if (dbErr || !dbSmtp) {
          return new Response(
            JSON.stringify({
              success: false,
              error: 'Configurações SMTP não encontradas no sistema.',
            }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          )
        }
        config = dbSmtp
      }

      if (!config.host || !config.user_email) {
        return new Response(
          JSON.stringify({
            success: false,
            error: 'Preencha o servidor (host) e o usuário de autenticação.',
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        )
      }

      const transporter = createSmtpTransporter(config)

      try {
        // 1. Verificar conexão com o servidor
        await transporter.verify()

        // 2. Enviar e-mail de teste
        const fromAddress = config.from_name
          ? `"${config.from_name}" <${config.from_email || config.user_email}>`
          : config.from_email || config.user_email

        const nowStr = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })
        const mailInfo = await transporter.sendMail({
          from: fromAddress,
          to: destination.trim(),
          subject: `[Gestão de Cobrança] Teste de Conexão SMTP - ${nowStr}`,
          text: `Olá!\n\nEste é um e-mail de teste enviado pelo sistema Gestão de Cobrança (REFIS 2026) para validar as configurações do servidor SMTP.\n\nServidor: ${config.host}\nPorta: ${config.port}\nUsuário: ${config.user_email}\nRemetente: ${fromAddress}\nData do envio: ${nowStr}\n\nA conexão e o envio de e-mails estão funcionando perfeitamente!`,
          html: `
            <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
              <h2 style="color: #4f46e5; margin-top: 0;">✓ Teste de Envio SMTP Bem-Sucedido!</h2>
              <p>Este é um e-mail de confirmação enviado pelo sistema <strong>Gestão de Cobrança</strong>.</p>
              <div style="background-color: #f8fafc; padding: 15px; border-radius: 6px; font-size: 13px; line-height: 1.6; border-left: 4px solid #4f46e5; margin: 15px 0;">
                <div><strong>Servidor (Host):</strong> ${config.host}</div>
                <div><strong>Porta:</strong> ${config.port}</div>
                <div><strong>Usuário de Autenticação:</strong> ${config.user_email}</div>
                <div><strong>Remetente:</strong> ${fromAddress}</div>
                <div><strong>Destinatário do Teste:</strong> ${destination}</div>
                <div><strong>Data e Hora:</strong> ${nowStr}</div>
              </div>
              <p style="color: #16a34a; font-weight: bold; margin-bottom: 0;">As configurações de e-mail estão operacionais e prontas para disparos de campanhas.</p>
            </div>
          `,
        })

        return new Response(
          JSON.stringify({
            success: true,
            message: `E-mail de teste enviado com sucesso para ${destination}!`,
            messageId: mailInfo.messageId,
            response: mailInfo.response,
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        )
      } catch (smtpErr: any) {
        console.error('SMTP test error:', smtpErr)
        const friendlyMsg = formatFriendlySmtpError(smtpErr)
        return new Response(
          JSON.stringify({
            success: false,
            error: friendlyMsg,
            detail: smtpErr.message || String(smtpErr),
            code: smtpErr.code,
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        )
      }
    }

    // 1. MODO TESTE RÁPIDO NO MODAL DE CAMPANHA
    if (isTest) {
      const targetChannel = canal || 'WhatsApp'
      const targetDest = testDestination || ''
      const contribuinteNome = testName || 'Contribuinte Teste'

      if (targetChannel === 'WhatsApp') {
        const { data: template } = await supabase
          .from('whatsapp_templates')
          .select('*')
          .eq('id', templateId)
          .single()

        if (!template) throw new Error('Template WhatsApp não encontrado')

        const formattedPhone = formatPhone(targetDest)
        if (!isValidPhone(formattedPhone)) {
          return new Response(
            JSON.stringify({
              success: false,
              error: 'Telefone inválido. Formato esperado: (DDD) 99999-9999',
            }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          )
        }

        const components: any[] = []
        const headerType = String(template.header_type || '').toUpperCase()
        const headerMediaUrl = body.headerMediaUrl || template.header_media_url

        if (headerType === 'IMAGE' && headerMediaUrl) {
          components.push({
            type: 'header',
            parameters: [
              {
                type: 'image',
                image: { link: headerMediaUrl.trim() },
              },
            ],
          })
        }

        const token = Deno.env.get('WHATSAPP_API_TOKEN')
        const phoneId = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID')

        // Variáveis declaradas no template WhatsApp (derivadas do texto {{...}} ou do array salvo)
        const varNames = resolveTemplateVariableNames(template)
        const customTestVars = body.testVariables || {}

        // Montar valores das variáveis
        const variableValues: Record<string, string> = {}
        for (const vName of varNames) {
          const vLower = vName.toLowerCase()
          if (customTestVars[vName] !== undefined && customTestVars[vName] !== '') {
            variableValues[vName] = String(customTestVars[vName])
          } else if (vLower.includes('contribuinte') || vLower.includes('nome')) {
            variableValues[vName] = contribuinteNome
          } else if (vLower.includes('cadastro') || vLower.includes('inscricao')) {
            variableValues[vName] = '12345'
          } else if (vLower.includes('endereco')) {
            variableValues[vName] = 'Rua Teste, 100'
          } else if (vLower.includes('tributo')) {
            variableValues[vName] = 'IPTU/REFIS'
          } else if (vLower.includes('valor')) {
            variableValues[vName] = 'R$ 1.500,00'
          } else {
            variableValues[vName] = contribuinteNome
          }
        }

        // Usar envio compartilhado com suporte a named, positional e auto-fallback
        const sendRes = await sendWhatsAppTemplateWithFallback({
          token: token || '',
          phoneId: phoneId || '',
          to: formattedPhone,
          templateName: template.nome_meta || 'refis_2026_geral',
          configuredFormat: template.parameter_format,
          headerMediaUrl,
          headerType: template.header_type,
          variableNames: varNames,
          variableValues,
        })

        return new Response(
          JSON.stringify({
            success: sendRes.ok,
            error: sendRes.error,
            metaData: sendRes.metaData,
            payload: sendRes.finalPayload,
            usedFormat: sendRes.usedFormat,
            retried: sendRes.retried,
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        )
      } else if (targetChannel === 'Email') {
        const { data: template } = await supabase
          .from('email_templates')
          .select('*')
          .eq('id', templateId)
          .single()

        if (!template) throw new Error('Template de Email não encontrado')
        if (!isValidEmail(targetDest)) {
          return new Response(
            JSON.stringify({ success: false, error: 'E-mail de teste inválido' }),
            {
              status: 200,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            },
          )
        }

        const { data: smtpConfig } = await supabase
          .from('configuracoes_smtp')
          .select('*')
          .maybeSingle()

        if (!smtpConfig || !smtpConfig.host || !smtpConfig.user_email) {
          return new Response(
            JSON.stringify({
              success: false,
              error: 'Servidor SMTP não configurado em Configurações > Servidores (SMTP/SMS)',
            }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          )
        }

        try {
          const transporter = createSmtpTransporter(smtpConfig)

          // Substituir TODAS as variáveis {{...}} do template (teste: usa testName como nome,
          // os demais campos recebem valores de demonstração coerentes com o canal)
          const testVarsSource: ContribuinteVarsSource = {
            nome: contribuinteNome,
            cpfCnpj: '000.000.000-00',
            inscricao: '12345',
            endereco: 'Rua Teste, 100',
            bairro: 'Centro',
            tributo: 'IPTU/REFIS',
            valorTotal: 1500,
          }
          const testMapping = template.mapeamento_variaveis || {}
          const testOverrides: Record<string, string> = {}
          for (const v of extractTemplateVariables(template.assunto, template.corpo)) {
            testOverrides[v] = replaceEmailVariables(`{{${v}}}`, testMapping, testVarsSource)
          }

          const subject = replaceEmailVariables(
            template.assunto || 'REFIS 2026 OURINHOS',
            testMapping,
            testVarsSource,
          )
          const bodyText = replaceEmailVariables(template.corpo || '', testMapping, testVarsSource)

          const headerUrl = body.headerMediaUrl || template.cabecalho_url
          const signature = template.rodape_assinatura
          const ctaButtons = template.cta_buttons || []

          const fullHtml = buildEmailHtml(bodyText, headerUrl, signature, ctaButtons)

          const fromAddress = smtpConfig.from_name
            ? `"${smtpConfig.from_name}" <${smtpConfig.from_email || smtpConfig.user_email}>`
            : smtpConfig.from_email || smtpConfig.user_email

          const attachments: any[] = []
          const attachmentUrl = body.attachmentUrl || template.attachment_url
          if (attachmentUrl) {
            const att = await fetchEmailAttachment(
              attachmentUrl,
              body.attachmentName || template.attachment_name,
              body.attachmentType || template.attachment_type,
            )
            if (att) attachments.push(att)
          }

          const mailInfo = await transporter.sendMail({
            from: fromAddress,
            to: targetDest.trim(),
            subject: subject,
            text: bodyText,
            html: fullHtml,
            attachments: attachments.length > 0 ? attachments : undefined,
          })

          return new Response(
            JSON.stringify({
              success: true,
              message: `E-mail de teste enviado com sucesso para ${targetDest}!`,
              messageId: mailInfo.messageId,
            }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          )
        } catch (smtpErr: any) {
          console.error('Email test error:', smtpErr)
          return new Response(
            JSON.stringify({
              success: false,
              error: formatFriendlySmtpError(smtpErr),
            }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          )
        }
      }
    }

    // 2. PROCESSAMENTO DE CAMPANHA
    // Guarda URL/chave pública das functions para o agendador (pg_cron) disparar os
    // próximos lotes sozinho, mesmo com o navegador fechado.
    await registrarConfigAgendador(supabase, supabaseUrl)

    // 2a. TICK DO AGENDADOR: processa os lotes cujo horário já chegou
    if (action === 'tick') {
      const { data: devidos } = await supabase
        .from('campanha_lotes')
        .select('campanha_id')
        .in('status', ['Na_fila', 'Aguardando', 'Processando'])
        .lte('proximo_lote_em', new Date().toISOString())
        .order('proximo_lote_em', { ascending: true })
        .limit(5)

      const resultados: any[] = []
      for (const row of devidos || []) {
        try {
          resultados.push(await processarCampanha(supabase, row.campanha_id))
        } catch (e: any) {
          console.error('Erro no tick da campanha', row.campanha_id, e)
          resultados.push({
            success: false,
            campanhaId: row.campanha_id,
            error: e.message,
          })
        }
      }
      return new Response(JSON.stringify({ success: true, processadas: resultados }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    if (!campanhaId) {
      throw new Error('campanhaId é obrigatório')
    }

    const resultado = await processarCampanha(supabase, campanhaId)
    return new Response(JSON.stringify(resultado), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err: any) {
    console.error('Process campanha error:', err)
    return new Response(JSON.stringify({ success: false, error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
