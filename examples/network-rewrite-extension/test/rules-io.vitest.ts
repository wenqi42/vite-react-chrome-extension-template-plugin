import { describe, expect, it } from 'vitest'
import { parseRules, serializeRules, type RewriteRule } from '../modules/sidepanel/rules-io'

const rule = (changes: Partial<RewriteRule> = {}): RewriteRule => ({
  id: 'rule-1', enabled: true, urlContains: '/api/*', resourceTypes: ['Fetch', 'XHR'],
  headerScript: 'return headers', bodyScript: 'return body', ...changes,
})

describe('rule export', () => {
  it('writes a versioned document that round-trips', () => {
    const text = serializeRules([rule(), rule({ id: 'rule-2', enabled: false })])
    expect(JSON.parse(text)).toEqual({ version: 1, rules: [rule(), rule({ id: 'rule-2', enabled: false })] })
    expect(parseRules(text)).toEqual([rule(), rule({ id: 'rule-2', enabled: false })])
  })

  it('exports an empty rule list', () => {
    expect(parseRules(serializeRules([]))).toEqual([])
  })
})

describe('rule import', () => {
  it('accepts a bare rule array', () => {
    expect(parseRules(JSON.stringify([rule()]))).toEqual([rule()])
  })

  it('fills defaults for omitted fields and drops unknown fields', () => {
    const [imported] = parseRules(JSON.stringify({ rules: [{ urlContains: '/api', extra: 'ignored' }] }))
    expect(imported).toMatchObject({ enabled: true, urlContains: '/api', resourceTypes: [], headerScript: '', bodyScript: '' })
    expect(imported.id).toBeTruthy()
    expect(imported).not.toHaveProperty('extra')
  })

  it('keeps explicit identifiers and accepts comma separated resource types', () => {
    const [imported] = parseRules(JSON.stringify([{ id: 'kept', resourceTypes: 'Fetch, XHR ,' }]))
    expect(imported.id).toBe('kept')
    expect(imported.resourceTypes).toEqual(['Fetch', 'XHR'])
  })

  it('rejects malformed JSON with a readable message', () => {
    expect(() => parseRules('{ not json')).toThrow(/JSON/i)
  })

  it('rejects documents that are not a rule list', () => {
    expect(() => parseRules('null')).toThrow(/rules/i)
    expect(() => parseRules('{"rules":{}}')).toThrow(/rules/i)
    expect(() => parseRules('"text"')).toThrow(/rules/i)
  })

  it('rejects non-object rules and wrongly typed fields', () => {
    expect(() => parseRules('[null]')).toThrow(/Rule 1/)
    expect(() => parseRules('[{}, "text"]')).toThrow(/Rule 2/)
    expect(() => parseRules('[{ "enabled": "yes" }]')).toThrow(/Rule 1: "enabled"/)
    expect(() => parseRules('[{ "urlContains": 5 }]')).toThrow(/Rule 1: "urlContains"/)
    expect(() => parseRules('[{ "headerScript": [] }]')).toThrow(/Rule 1: "headerScript"/)
    expect(() => parseRules('[{ "bodyScript": null }]')).toThrow(/Rule 1: "bodyScript"/)
    expect(() => parseRules('[{ "resourceTypes": 5 }]')).toThrow(/Rule 1: "resourceTypes"/)
    expect(() => parseRules('[{ "resourceTypes": [1] }]')).toThrow(/Rule 1: "resourceTypes"/)
    expect(() => parseRules('[{ "id": 5 }]')).toThrow(/Rule 1: "id"/)
  })

  it('never returns a partially imported list', () => {
    expect(() => parseRules(JSON.stringify([rule(), { urlContains: 5 }]))).toThrow(/Rule 2/)
  })
})
