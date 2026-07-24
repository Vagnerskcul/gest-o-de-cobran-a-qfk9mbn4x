export interface ParsedContact {
  type: string
  val: string
}

export function parsePhones(str: string | null): ParsedContact[] {
  if (!str) return []
  const digits = str.replace(/\D/g, '')
  const phones: ParsedContact[] = []
  let current = digits
  let attempts = 0

  while (current.length > 0 && attempts < 10) {
    attempts++
    const m11 = current.match(/^([1-9]{2}9[0-9]{8})(.*)$/)
    if (m11) {
      phones.push({ type: 'telefone_celular', val: m11[1] })
      current = m11[2]
      continue
    }
    const m10 = current.match(/^([1-9]{2}[2-8][0-9]{7})(.*)$/)
    if (m10) {
      phones.push({ type: 'telefone_fixo', val: m10[1] })
      current = m10[2]
      continue
    }
    const m9 = current.match(/^(9[0-9]{8})(.*)$/)
    if (m9) {
      phones.push({ type: 'telefone_celular', val: '14' + m9[1] })
      current = m9[2]
      continue
    }
    const m8 = current.match(/^([2-8][0-9]{7})(.*)$/)
    if (m8) {
      phones.push({ type: 'telefone_fixo', val: '14' + m8[1] })
      current = m8[2]
      continue
    }
    break
  }
  return phones
}

export function parseEmails(str: string | null): ParsedContact[] {
  if (!str) return []
  const matches = str.match(/([a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+\.[a-zA-Z0-9._-]+)/gi)
  if (!matches) return []
  return matches.map((e) => ({ type: 'email', val: e.toLowerCase() }))
}

export function formatContactLabel(type: string): string {
  const labels: Record<string, string> = {
    telefone_fixo: 'Fixo',
    telefone_celular: 'Celular',
    celular_conjuge: 'Cônjuge',
    celular_pai: 'Pai',
    celular_mae: 'Mãe',
    email: 'E-mail',
    outro: 'Outro',
  }
  return labels[type] || type
}
