export type InlinePart =
  | { type: 'text'; value: string }
  | { type: 'code'; value: string }
  | { type: 'link'; value: string; href: string }

const TOKEN = /(`[^`]+`)|(\[[^\]]+\]\([^)]+\))/

/** Splits `code` and [label](href) tokens out of a plain content string. */
export function inlineParts(text: string): InlinePart[] {
  const parts: InlinePart[] = []
  let rest = text
  while (rest) {
    const match = TOKEN.exec(rest)
    if (!match) {
      parts.push({ type: 'text', value: rest })
      break
    }
    if (match.index > 0) parts.push({ type: 'text', value: rest.slice(0, match.index) })
    const token = match[0]
    if (token.startsWith('`')) {
      parts.push({ type: 'code', value: token.slice(1, -1) })
    } else {
      const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token)
      parts.push({ type: 'link', value: link?.[1] ?? token, href: link?.[2] ?? '#' })
    }
    rest = rest.slice(match.index + token.length)
  }
  return parts
}
