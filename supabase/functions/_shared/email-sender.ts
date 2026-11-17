/**
 * Envio de e-mail via SMTP compartilhado entre edge functions.
 * Contém: transporte SMTP, montagem do HTML completo e download de anexos.
 */
import nodemailer from 'npm:nodemailer@6.9.13'
import { formatEmailText, renderCtaButtonsHtml, EmailCtaButton } from './email-formatter.ts'

export function createSmtpTransporter(smtpConfig: any) {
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
export function buildEmailHtml(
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
export async function fetchEmailAttachment(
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

export function formatFriendlySmtpError(err: any): string {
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
