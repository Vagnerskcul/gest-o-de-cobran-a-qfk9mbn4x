import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'
import nodemailer from 'npm:nodemailer@6.9.13'
import { corsHeaders } from '../_shared/cors.ts'
import {
  formatEmailText,
  renderCtaButtonsHtml,
  EmailCtaButton,
} from '../_shared/email-formatter.ts'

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

        // Variáveis declaradas no template (derivadas do texto {{...}} ou do array salvo)
        const varNames = resolveTemplateVariableNames(template)
        const customTestVars = body.testVariables || {}

        if (varNames.length > 0) {
          const isNamedFormat =
            template.parameter_format === 'named' ||
            (template.parameter_format !== 'positional' &&
              template.nome_meta === 'refis_2026_cadastro')

          const bodyParameters = varNames.map((vName) => {
            const rawVal =
              customTestVars[vName] ??
              (vName.toLowerCase() === 'contribuinte' ? contribuinteNome : contribuinteNome)
            const paramObj: any = {
              type: 'text',
              text: sanitizeMetaParam(rawVal),
            }
            if (isNamedFormat) {
              paramObj.parameter_name = vName
            }
            return paramObj
          })

          components.push({
            type: 'body',
            parameters: bodyParameters,
          })
        }

        const templatePayload: any = {
          name: template.nome_meta || 'refis_2026_geral',
          language: { code: 'pt_BR' },
        }

        if (components.length > 0) {
          templatePayload.components = components
        }

        const payload = {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: formattedPhone,
          type: 'template',
          template: templatePayload,
        }

        const token = Deno.env.get('WHATSAPP_API_TOKEN')
        const phoneId = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID')

        if (!token || !phoneId) {
          return new Response(
            JSON.stringify({
              success: true,
              simulated: true,
              message:
                'Simulação de envio (WHATSAPP_API_TOKEN ou PHONE_ID não configurados no servidor)',
              payload,
            }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          )
        }

        const sendRes = await sendWhatsAppMessage(token, phoneId, payload)
        return new Response(
          JSON.stringify({
            success: sendRes.ok,
            error: sendRes.error,
            metaData: sendRes.metaData,
            payload,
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

          const subject = (template.assunto || 'REFIS 2026 OURINHOS').replace(
            /\{\{contribuinte\}\}/gi,
            contribuinteNome,
          )
          const bodyText = (template.corpo || '').replace(
            /\{\{contribuinte\}\}/gi,
            contribuinteNome,
          )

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

    // 2. PROCESSAMENTO DE CAMPANHA EM LOTE
    if (!campanhaId) {
      throw new Error('campanhaId é obrigatório')
    }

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

    // Buscar todos os disparos com status 'Processando' para esta campanha
    const { data: disparos, error: dispErr } = await supabase
      .from('disparos_campanha')
      .select('*')
      .eq('campanha_id', campanhaId)
      .eq('status', 'Processando')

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

    for (let i = 0; i < (disparos || []).length; i += CONCURRENCY) {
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

            const components: any[] = []
            const headerType = String(templateWhatsApp?.header_type || '').toUpperCase()
            const headerMediaUrl =
              campanha.filtros_aplicados?.header_media_url || templateWhatsApp?.header_media_url

            if (headerType === 'IMAGE' && headerMediaUrl) {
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

            // Variáveis declaradas no template WhatsApp
            const varNames = resolveTemplateVariableNames(templateWhatsApp)

            if (varNames.length > 0) {
              const isNamedFormat =
                templateWhatsApp?.parameter_format === 'named' ||
                (templateWhatsApp?.parameter_format !== 'positional' &&
                  templateWhatsApp?.nome_meta === 'refis_2026_cadastro')

              const bodyParameters = varNames.map((vName) => {
                // Se a variável for contribuinte/nome ou se for a única variável, usa o nome do contribuinte
                const isContribuinte =
                  vName.toLowerCase() === 'contribuinte' ||
                  vName.toLowerCase() === 'nome' ||
                  varNames.length === 1
                const textVal = isContribuinte ? nome : 'Contribuinte'

                const paramObj: any = {
                  type: 'text',
                  text: sanitizeMetaParam(textVal),
                }
                if (isNamedFormat) {
                  paramObj.parameter_name = vName
                }
                return paramObj
              })

              components.push({
                type: 'body',
                parameters: bodyParameters,
              })
            }

            const templatePayload: any = {
              name: templateWhatsApp?.nome_meta || 'refis_2026_geral',
              language: { code: 'pt_BR' },
            }

            if (components.length > 0) {
              templatePayload.components = components
            }

            const payload = {
              messaging_product: 'whatsapp',
              recipient_type: 'individual',
              to: formatted,
              type: 'template',
              template: templatePayload,
            }

            if (!WHATSAPP_API_TOKEN || !WHATSAPP_PHONE_NUMBER_ID) {
              // Simulação
              totalEnviados++
              await supabase
                .from('disparos_campanha')
                .update({
                  status: 'Enviado',
                  payload_enviado: payload,
                  mensagem_erro: 'Simulado (Credenciais da Meta não configuradas no servidor)',
                })
                .eq('id', item.id)
            } else {
              const res = await sendWhatsAppMessage(
                WHATSAPP_API_TOKEN,
                WHATSAPP_PHONE_NUMBER_ID,
                payload,
              )
              if (res.ok) {
                totalEnviados++
                const metaId = res.metaData?.messages?.[0]?.id || null
                await supabase
                  .from('disparos_campanha')
                  .update({
                    status: 'Enviado',
                    payload_enviado: payload,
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
                    payload_enviado: payload,
                    mensagem_erro: res.error || 'Erro ao enviar via API da Meta',
                  })
                  .eq('id', item.id)
              }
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

            const subject = (templateEmail?.assunto || 'REFIS 2026 OURINHOS').replace(
              /\{\{contribuinte\}\}/gi,
              nome,
            )
            const bodyText = (templateEmail?.corpo || '').replace(/\{\{contribuinte\}\}/gi, nome)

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

    return new Response(
      JSON.stringify({
        success: true,
        campanhaId,
        totalProcessados,
        totalEnviados,
        totalFalhas,
        totalSemContato,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  } catch (err: any) {
    console.error('Process campanha error:', err)
    return new Response(JSON.stringify({ success: false, error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
