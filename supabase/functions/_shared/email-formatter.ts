/**
 * Utilitários para formatação segura de texto em e-mails HTML com auto-linkificação.
 */

/**
 * Escapa caracteres HTML perigosos de texto puro para evitar injeção de tags indesejadas.
 */
export function escapeHtml(text: string): string {
  if (!text) return ''
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * Encontra URLs no texto (já escapado) e converte em links HTML clicáveis.
 * Trata pontuação acidental no final (.,;:!?) e prefixa "https://" quando a URL começar com "www.".
 */
export function linkifyText(escapedText: string): string {
  if (!escapedText) return ''

  // Regex para capturar URLs iniciadas por http://, https:// ou www.
  // [^\s<]+ garante que não ultrapassamos limites de tags ou espaços
  const urlRegex = /(https?:\/\/[^\s<]+|www\.[^\s<]+)/gi

  return escapedText.replace(urlRegex, (matchedUrl) => {
    // Isolar pontuação acidental final (como ponto, vírgula, ponto-e-vírgula, dois-pontos, exclamação, interrogação)
    const punctuationMatch = matchedUrl.match(/[.,;:!?]+$/)
    const trailingPunctuation = punctuationMatch ? punctuationMatch[0] : ''
    const cleanUrl = trailingPunctuation
      ? matchedUrl.slice(0, -trailingPunctuation.length)
      : matchedUrl

    if (!cleanUrl) {
      return matchedUrl
    }

    const href = cleanUrl.toLowerCase().startsWith('www.') ? `https://${cleanUrl}` : cleanUrl

    const anchor = `<a href="${href}" target="_blank" rel="noopener noreferrer" style="color: #2563eb; text-decoration: underline; word-break: break-all;">${cleanUrl}</a>`

    return anchor + trailingPunctuation
  })
}

/**
 * Interface para botões de chamada para ação (CTA) em templates de e-mail.
 */
export interface EmailCtaButton {
  label: string
  url: string
}

/**
 * Renderiza um ou mais botões CTA centralizados usando HTML/tabela seguros para Outlook/Gmail.
 * O rótulo é devidamente escapado para suportar caracteres especiais/acentos com segurança.
 */
export function renderCtaButtonsHtml(buttons?: EmailCtaButton[] | null): string {
  if (!buttons || !Array.isArray(buttons) || buttons.length === 0) {
    return ''
  }

  const validButtons = buttons.filter(
    (b) => b && b.label && b.label.trim() && b.url && b.url.trim(),
  )
  if (validButtons.length === 0) return ''

  const buttonElements = validButtons.map((btn) => {
    const rawUrl = btn.url.trim()
    const href = rawUrl.toLowerCase().startsWith('www.') ? `https://${rawUrl}` : rawUrl
    // Escapar rótulo para evitar quebras/injeção, mantendo emojis e acentuação
    const safeLabel = escapeHtml(btn.label.trim())
    const safeHref = href.replace(/"/g, '%22').replace(/'/g, '%27')

    return `
      <!--[if mso]>
      <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${safeHref}" style="height:44px;v-text-anchor:middle;width:auto;" arcsize="14%" stroke="f" fillcolor="#16a34a">
        <w:anchorlock/>
        <center style="color:#ffffff;font-family:sans-serif;font-size:15px;font-weight:bold;padding:0 24px;">
          ${safeLabel}
        </center>
      </v:roundrect>
      <![endif]-->
      <!--[if !mso]><!-->
      <table border="0" cellspacing="0" cellpadding="0" style="display: inline-block; margin: 6px 8px; vertical-align: middle;">
        <tr>
          <td align="center" bgcolor="#16a34a" style="border-radius: 6px; background-color: #16a34a; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
            <a href="${safeHref}" target="_blank" rel="noopener noreferrer" style="display: inline-block; padding: 12px 24px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 15px; font-weight: bold; color: #ffffff; text-decoration: none; border-radius: 6px; line-height: 1.2;">
              ${safeLabel}
            </a>
          </td>
        </tr>
      </table>
      <!--<![endif]-->
    `.trim()
  })

  return `
    <div style="margin: 28px 0 16px 0; text-align: center;">
      ${buttonElements.join('\n')}
    </div>
  `
}

/**
 * Converte texto simples em HTML seguro com hyperlinks e quebras de linha (<br/>).
 */
export function formatEmailText(text: string): string {
  if (!text) return ''
  // Normalizar quebras de linha Windows (\r\n) para Unix (\n)
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  const escaped = escapeHtml(normalized)
  const linkified = linkifyText(escaped)
  return linkified.replace(/\n/g, '<br/>')
}
