import { describe, expect, it } from 'vitest'
import { matchesUrl } from '../modules/background/url-pattern'

describe('URL pattern matching', () => {
  it('keeps case-sensitive substring semantics without wildcards', () => {
    expect(matchesUrl('/api/data', 'https://example.test/api/data?x=1')).toBe(true)
    expect(matchesUrl('/api/data', 'https://example.test/api/other')).toBe(false)
    expect(matchesUrl('/API/data', 'https://example.test/api/data')).toBe(false)
  })

  it('matches every URL for empty and star-only patterns', () => {
    expect(matchesUrl('', 'https://example.test/anything')).toBe(true)
    expect(matchesUrl('*', 'https://example.test/anything')).toBe(true)
    expect(matchesUrl('***', 'https://example.test/anything')).toBe(true)
  })

  it('treats * as any character sequence including slashes and query strings', () => {
    expect(matchesUrl('*/api/*', 'https://example.test/api/v1/users')).toBe(true)
    expect(matchesUrl('https://*.example.test/api', 'https://cdn.example.test/api')).toBe(true)
    expect(matchesUrl('https://*.example.test/api', 'https://example.test/api')).toBe(false)
    expect(matchesUrl('/api/*/users', 'https://example.test/api/v1/users')).toBe(true)
    expect(matchesUrl('/api/*/users', 'https://example.test/api/v1/orders')).toBe(false)
    expect(matchesUrl('/api/te*t', 'https://example.test/api/text?a=b')).toBe(true)
  })

  it('keeps wildcard matching anchored to the whole pattern order', () => {
    expect(matchesUrl('/api/*users', 'https://example.test/api/v1/users')).toBe(true)
    expect(matchesUrl('/api/*users', 'https://example.test/api/v1/orders')).toBe(false)
  })

  it('matches regular expression metacharacters literally', () => {
    expect(matchesUrl('/data?x=(1)', 'https://example.test/data?x=(1)')).toBe(true)
    expect(matchesUrl('/data?x=(1)', 'https://example.test/dataXx=1')).toBe(false)
    expect(matchesUrl('*.example.test/a+b', 'https://cdn.example.test/a+b')).toBe(true)
    expect(matchesUrl('*.example.test/a+b', 'https://cdn.example.test/aab')).toBe(false)
    expect(matchesUrl('/a|b', 'https://example.test/a|b')).toBe(true)
    expect(matchesUrl('/a|b', 'https://example.test/a')).toBe(false)
    expect(matchesUrl('/a[b]', 'https://example.test/a[b]')).toBe(true)
    expect(matchesUrl('/a[b]', 'https://example.test/ab')).toBe(false)
  })

  it('stays case sensitive with wildcards', () => {
    expect(matchesUrl('*/API/*', 'https://example.test/api/data')).toBe(false)
    expect(matchesUrl('*/API/*', 'https://example.test/API/data')).toBe(true)
  })

  it('spans line terminators and never compiles user input into a regexp', () => {
    expect(matchesUrl('*/api/*', 'https://example.test/api/line\nbreak')).toBe(true)
    // A regexp built from `*a*a*a*a*a*a*a*b` backtracks for seconds on this
    // input; ordered substring matching answers immediately.
    expect(matchesUrl('*a*a*a*a*a*a*a*b', 'a'.repeat(80))).toBe(false)
    expect(matchesUrl('*a*a*a*a*a*a*a*b', `${'a'.repeat(80)}b`)).toBe(true)
  })
})
