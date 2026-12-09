export type RewriteRule = {
  id: string
  enabled: boolean
  urlContains: string
  resourceTypes: string[]
  headerScript: string
  bodyScript: string
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function invalid(position: number, field: string, expected: string) {
  return new Error(`Rule ${position}: "${field}" must be ${expected}.`)
}

function optionalString(value: unknown, position: number, field: string): string | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'string') throw invalid(position, field, 'a string')
  return value
}

function optionalBoolean(value: unknown, position: number, field: string): boolean | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'boolean') throw invalid(position, field, 'a boolean')
  return value
}

function resourceTypes(value: unknown, position: number): string[] {
  if (value === undefined) return []
  if (typeof value === 'string') return value.split(',').map(item => item.trim()).filter(Boolean)
  if (!Array.isArray(value) || value.some(item => typeof item !== 'string')) {
    throw invalid(position, 'resourceTypes', 'an array of strings')
  }
  return value.map(item => (item as string).trim()).filter(Boolean)
}

function normalizeRule(entry: unknown, position: number): RewriteRule {
  if (!isRecord(entry)) throw new Error(`Rule ${position} must be an object.`)
  return {
    id: optionalString(entry.id, position, 'id') || crypto.randomUUID(),
    enabled: optionalBoolean(entry.enabled, position, 'enabled') ?? true,
    urlContains: optionalString(entry.urlContains, position, 'urlContains') ?? '',
    resourceTypes: resourceTypes(entry.resourceTypes, position),
    headerScript: optionalString(entry.headerScript, position, 'headerScript') ?? '',
    bodyScript: optionalString(entry.bodyScript, position, 'bodyScript') ?? '',
  }
}

/** Serializes the editor rules into the versioned import/export document. */
export function serializeRules(rules: RewriteRule[]): string {
  return JSON.stringify({ version: 1, rules }, null, 2)
}

/**
 * Parses an exported document. Throws before returning anything when the file
 * is not valid JSON or any rule is malformed, so callers never apply a partial
 * import.
 */
export function parseRules(text: string): RewriteRule[] {
  let document: unknown
  try {
    document = JSON.parse(text)
  } catch {
    throw new Error('The file is not valid JSON.')
  }
  const list = Array.isArray(document) ? document : isRecord(document) ? document.rules : undefined
  if (!Array.isArray(list)) throw new Error('Expected a "rules" array.')
  return list.map((entry, index) => normalizeRule(entry, index + 1))
}
