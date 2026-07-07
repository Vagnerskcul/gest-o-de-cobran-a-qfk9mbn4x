const VARIABLE_REGEX = /\{\{\s*([\w-]+)\s*\}\}/g

export function extractAllVariables(...texts: string[]): string[] {
  const found = new Set<string>()
  for (const text of texts) {
    if (!text) continue
    let match: RegExpExecArray | null
    VARIABLE_REGEX.lastIndex = 0
    while ((match = VARIABLE_REGEX.exec(text)) !== null) {
      found.add(match[1])
    }
  }
  return Array.from(found)
}
