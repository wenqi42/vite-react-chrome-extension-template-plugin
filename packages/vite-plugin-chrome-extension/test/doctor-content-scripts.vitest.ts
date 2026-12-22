import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

// Doctor contract for docs/spec/acceptance/content-script-assets.md, conditions 17 and 18.
// Fixtures are hand-written output directories; only the documented CLI and its --json
// report (code, level, field, file, ok and the exit code) are observed.

type Issue = { code: string; level: string; message: string; hint: string; field?: string; file?: string }
type Report = { ok: boolean; issues: Issue[] }

const roots: string[] = []
afterEach(() => {
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true })
})

function output(manifest: Record<string, unknown>, files: Record<string, string>) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'doctor-content-scripts-')))
  roots.push(root)
  const dist = path.join(root, 'dist')
  const value = { manifest_version: 3, name: 'Doctor content scripts', version: '1.0.0', ...manifest }
  for (const [name, content] of Object.entries({ ...files, 'manifest.json': JSON.stringify(value) })) {
    const file = path.join(dist, name)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, content)
  }
  return { root, dist }
}

async function doctor(item: { root: string; dist: string }) {
  const moduleName = '../doctor.js'
  const api = await import(moduleName)
  const lines: string[] = []
  const code = await api.runDoctorCli(['--root', item.root, '--dist', item.dist, '--json'], (text: string) => lines.push(text))
  return { code: code as number, report: JSON.parse(lines.join('\n')) as Report }
}

const sameFile = (dist: string, file: string | undefined, expected: string) =>
  typeof file === 'string' && path.resolve(dist, file) === path.resolve(dist, expected)

const META = "document.documentElement.dataset.url = new URL('logo.png', import.meta.url).href\n"
const STATIC_IMPORT = "import { value } from './dep.js'\ndocument.documentElement.dataset.value = value\n"
const DYNAMIC_IMPORT = "(function () {\n  import('./lazy.js').then((module) => { document.documentElement.dataset.lazy = module.value })\n})()\n"
const matches = ['https://example.com/*']

const manifestScript = (code: string) => output({
  content_scripts: [{ matches, js: ['content/content.js'] }],
}, { 'content/content.js': code, 'content/logo.png': 'png', 'content/dep.js': "export const value = 'dep'\n" })

const dynamicScript = (code: string) => output({}, {
  'chrome-extension-dynamic-scripts.json': JSON.stringify({ version: 1, scripts: { reader: { js: ['scripts/reader.js'], css: [] } } }),
  'scripts/reader.js': code,
  'scripts/logo.png': 'png',
  'scripts/dep.js': "export const value = 'dep'\n",
})

describe('Doctor CONTENT_SCRIPT_MODULE_SYNTAX', () => {
  it.each([
    ['import.meta.url', META],
    ['a top-level import declaration', STATIC_IMPORT],
  ])('condition 17: a Manifest content script with %s is an error with the script path and exit code 1', async (_label, code) => {
    const item = manifestScript(code)
    const result = await doctor(item)
    const issues = result.report.issues.filter((issue) => issue.code === 'CONTENT_SCRIPT_MODULE_SYNTAX')

    expect(issues, JSON.stringify(result.report.issues)).toContainEqual(expect.objectContaining({ code: 'CONTENT_SCRIPT_MODULE_SYNTAX', level: 'error' }))
    expect(issues.some((issue) => issue.level === 'error' && sameFile(item.dist, issue.file, 'content/content.js')), 'file is content/content.js').toBe(true)
    expect(result.code).toBe(1)
  })

  it.each([
    ['import.meta.url', META],
    ['a top-level import declaration', STATIC_IMPORT],
  ])('condition 17: a script listed in chrome-extension-dynamic-scripts.json with %s is an error with the script path and exit code 1', async (_label, code) => {
    const item = dynamicScript(code)
    const result = await doctor(item)
    const issues = result.report.issues.filter((issue) => issue.code === 'CONTENT_SCRIPT_MODULE_SYNTAX')

    expect(issues, JSON.stringify(result.report.issues)).toContainEqual(expect.objectContaining({ code: 'CONTENT_SCRIPT_MODULE_SYNTAX', level: 'error' }))
    expect(issues.some((issue) => issue.level === 'error' && sameFile(item.dist, issue.file, 'scripts/reader.js')), 'file is scripts/reader.js').toBe(true)
    expect(result.code).toBe(1)
  })

  it('condition 17: classic scripts, including ones with import(), are not reported and the otherwise valid output passes', async () => {
    const item = output({
      content_scripts: [{ matches, js: ['content/content.js'] }],
      web_accessible_resources: [
        { matches, resources: ['content/lazy.js'] },
        { matches: ['http://*/*', 'https://*/*'], resources: ['scripts/lazy.js', 'scripts/reader.js'] },
      ],
    }, {
      'content/content.js': DYNAMIC_IMPORT,
      'content/lazy.js': "export const value = 'lazy'\n",
      'chrome-extension-dynamic-scripts.json': JSON.stringify({ version: 1, scripts: { reader: { js: ['scripts/reader.js'], css: [] } } }),
      'scripts/reader.js': DYNAMIC_IMPORT,
      'scripts/lazy.js': "export const value = 'lazy'\n",
    })
    const result = await doctor(item)

    expect(result.report.issues.map((issue) => issue.code), JSON.stringify(result.report.issues)).not.toContain('CONTENT_SCRIPT_MODULE_SYNTAX')
    expect(result.report.ok).toBe(true)
    expect(result.code).toBe(0)
  })
})

describe('Doctor WAR_MATCH_PATH', () => {
  const war = (pattern: string) => output({
    web_accessible_resources: [{ matches: [pattern], resources: ['assets/logo.png'] }],
  }, { 'assets/logo.png': 'png' })

  it('condition 18: a WAR match pattern with a path is a warning on its field, and the report stays ok with exit code 0', async () => {
    const result = await doctor(war('https://example.com/docs/*'))

    expect(result.report.issues, JSON.stringify(result.report.issues)).toContainEqual(expect.objectContaining({
      code: 'WAR_MATCH_PATH',
      level: 'warning',
      field: 'manifest.web_accessible_resources[0].matches',
    }))
    expect(result.report.issues.filter((issue) => issue.level === 'error'), 'no other errors in this output').toEqual([])
    expect(result.report.ok).toBe(true)
    expect(result.code).toBe(0)
  })

  it.each(['https://example.com/*', '*://*/*', '<all_urls>', 'file:///*'])('condition 18: %s is not reported', async (pattern) => {
    const result = await doctor(war(pattern))

    expect(result.report.issues.map((issue) => issue.code), JSON.stringify(result.report.issues)).not.toContain('WAR_MATCH_PATH')
  })
})
