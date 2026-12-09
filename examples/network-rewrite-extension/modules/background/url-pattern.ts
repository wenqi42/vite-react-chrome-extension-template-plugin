/**
 * `URL contains` matching. `*` matches any character sequence, every other
 * character is literal, matching stays case sensitive and unanchored.
 *
 * Literal parts are located in order with `indexOf`, so user input is never
 * compiled into a regular expression: no metacharacter surprises, no
 * backtracking blow-up on long URLs, and `*` also spans line terminators.
 */
export function matchesUrl(pattern: string, url: string): boolean {
  if (!pattern) return true
  if (!pattern.includes('*')) return url.includes(pattern)
  let index = 0
  for (const part of pattern.split('*')) {
    if (!part) continue
    const found = url.indexOf(part, index)
    if (found === -1) return false
    index = found + part.length
  }
  return true
}
