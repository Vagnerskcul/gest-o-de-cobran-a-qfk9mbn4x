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
 * Converte texto simples em HTML seguro com hyperlinks e quebras de linha (<br/>).
 */
export function formatEmailText(text: string): string {
  if (!text) return ''
  const escaped = escapeHtml(text)
  const linkified = linkifyText(escaped)
  return linkified.replace(/\n/g, '<br/>')
}
