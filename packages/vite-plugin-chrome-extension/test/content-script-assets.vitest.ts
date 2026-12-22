import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { parse } from '@babel/parser'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { build, type Logger } from 'vite'
import chromeExtension, { defineBackground } from '../index.js'

// Public-contract suite for docs/spec/acceptance/content-script-assets.md, the build
// parts of conditions 1, 3-7, 11-15, 19 and 21. It observes real build output, the build
// log and the Doctor CLI only. Browser parts live in tests/browser/content-script-assets*.

type DoctorIssue = { code: string; level: string; message: string; field?: string; file?: string }
type WarGroup = { matches?: string[]; resources: string[] }

const roots: string[] = []
afterEach(() => {
  vi.restoreAllMocks()
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true })
})

function crc32(buffer: Buffer) {
  let crc = ~0
  for (const byte of buffer) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1))
  }
  return ~crc >>> 0
}

function pngChunk(type: string, data: Buffer) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const checksum = Buffer.alloc(4)
  checksum.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, checksum])
}

/**
 * A square RGBA PNG. Noise pixels do not compress, so these images stay above
 * Vite's default 4 KB assetsInlineLimit. Solid images stay far below it.
 */
function png(size: number, seed: number, noise = true) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header.set([8, 6, 0, 0, 0], 8)
  let state = seed >>> 0
  const rows: Buffer[] = []
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 4)
    for (let x = 0; x < size; x++) {
      state = noise ? (Math.imul(state, 1664525) + 1013904223) >>> 0 : state
      row.writeUInt32BE(noise ? (state | 0xff) >>> 0 : 0x3366ccff, 1 + x * 4)
    }
    rows.push(row)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', zlib.deflateSync(Buffer.concat(rows))),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
}

const LOGO = png(48, 1)
const BADGE = png(52, 2)
const BG = png(44, 3)
const STAMP = png(45, 4)
const BASE_BG = png(46, 5)
const LAZY = png(50, 6)
const MAIN_LAZY = png(54, 7)
const READER = png(56, 8)
const READER_BG = png(57, 9)
const SMALL = png(16, 10, false)

function fixture(files: Record<string, string | Buffer>) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'content-script-assets-')))
  roots.push(root)
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(root, name)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, content)
  }
  return root
}

function walk(directory: string, prefix = ''): string[] {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => entry.isDirectory()
    ? walk(path.join(directory, entry.name), `${prefix}${entry.name}/`)
    : [`${prefix}${entry.name}`])
}

const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g')
const stripAnsi = (text: string) => text.replace(ANSI, '')

/**
 * Real production build. `base` defaults to './' as the acceptance document requires;
 * pass `omitBase: true` to leave it unset. Every logger and console warning is kept.
 */
async function buildFixture(files: Record<string, string | Buffer>, options: Record<string, unknown>, viteConfig: Record<string, unknown> = {}, omitBase = false) {
  const root = fixture(files)
  const dist = path.join(root, 'dist')
  const warnings: string[] = []
  const record = (message: unknown) => { warnings.push(stripAnsi(String(message))) }
  const customLogger: Logger = {
    info() {},
    warn: record,
    warnOnce: record,
    error: record,
    clearScreen() {},
    hasErrorLogged: () => false,
    hasWarned: false,
  }
  vi.spyOn(console, 'warn').mockImplementation((...args: unknown[]) => { record(args.join(' ')) })
  const config: Record<string, unknown> = {
    root,
    configFile: false,
    logLevel: 'info',
    customLogger,
    base: './',
    ...viteConfig,
    plugins: [chromeExtension({ tailwind: false, ...options } as never)],
    build: { outDir: dist, emptyOutDir: true },
  }
  if (omitBase) delete config.base
  await build(config)
  vi.restoreAllMocks()
  const read = (file: string) => fs.readFileSync(path.join(dist, file), 'utf8')
  const all = walk(dist)
  return {
    root,
    dist,
    warnings,
    manifest: JSON.parse(read('manifest.json')) as Record<string, any>,
    read,
    exists: (file: string) => fs.existsSync(path.join(dist, file)),
    /** Output files whose bytes equal a source image. */
    copiesOf: (image: Buffer) => all.filter((file) => fs.readFileSync(path.join(dist, file)).equals(image)),
    /** Output files with this extension whose text contains a marker. */
    filesContaining: (extension: string, marker: string | RegExp) => all.filter((file) => file.endsWith(extension)
      && (typeof marker === 'string' ? read(file).includes(marker) : marker.test(read(file)))),
  }
}

type BuildResult = Awaited<ReturnType<typeof buildFixture>>

/** Parses an output file the way Chrome runs content scripts: as a classic script. */
function classic(code: string) {
  return parse(code, { sourceType: 'script' })
}

function isIife(statement: any) {
  if (statement?.type !== 'ExpressionStatement') return false
  let call = statement.expression
  if (call?.type === 'UnaryExpression') call = call.argument
  if (call?.type !== 'CallExpression') return false
  const callee = call.callee?.type === 'MemberExpression' ? call.callee.object : call.callee
  return callee?.type === 'FunctionExpression' || callee?.type === 'ArrowFunctionExpression'
}

function warGroup(result: BuildResult, matches: string[]) {
  const groups = (result.manifest.web_accessible_resources ?? []) as WarGroup[]
  const index = groups.findIndex((group) => JSON.stringify(group.matches) === JSON.stringify(matches))
  return { index, group: groups[index] as WarGroup | undefined, groups }
}

function expectListed(result: BuildResult, matches: string[], files: string[], label: string) {
  const { group, groups } = warGroup(result, matches)
  expect(files, `${label} exists in the output directory`).not.toEqual([])
  expect(group, `a WAR group with matches ${JSON.stringify(matches)} in ${JSON.stringify(groups)}`).toBeDefined()
  expect(group?.resources, `${label} in the WAR group for ${JSON.stringify(matches)}`).toEqual(expect.arrayContaining(files))
}

/** For code that may be split or inlined: at least one output file holding it is listed. */
function expectSomeListed(result: BuildResult, matches: string[], files: string[], label: string) {
  const { group, groups } = warGroup(result, matches)
  expect(files, `${label} exists in the output directory`).not.toEqual([])
  expect(group, `a WAR group with matches ${JSON.stringify(matches)} in ${JSON.stringify(groups)}`).toBeDefined()
  expect(files.filter((file) => group?.resources.includes(file)), `${label} (${JSON.stringify(files)}) in the WAR group ${JSON.stringify(group?.resources)}`).not.toEqual([])
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')

async function doctor(result: BuildResult) {
  const moduleName = '../doctor.js'
  const api = await import(moduleName)
  const output: string[] = []
  const code = await api.runDoctorCli(['--root', result.root, '--dist', result.dist, '--json'], (text: string) => output.push(text))
  const report = JSON.parse(output.join('\n')) as { ok: boolean; issues: DoctorIssue[] }
  return { code, report }
}

function sameFile(result: BuildResult, file: string | undefined, expected: string) {
  return typeof file === 'string' && path.resolve(result.dist, file) === path.resolve(result.dist, expected)
}

/**
 * Files among `files` (default: every output .js file) that statically import, re-export
 * or import() one of `targets`.
 * Content script outputs are classic scripts without exports, so a module that imports
 * bindings from one of them cannot load.
 */
function importersOf(result: BuildResult, targets: Set<string>, files = result.filesContaining('.js', '')) {
  const importers: string[] = []
  for (const file of files) {
    let program: any
    try {
      program = parse(result.read(file), { sourceType: 'module' }).program
    } catch {
      continue
    }
    const sources: string[] = []
    const visit = (node: any) => {
      if (!node || typeof node.type !== 'string') return
      if ((node.type === 'ImportDeclaration' || node.type === 'ExportNamedDeclaration' || node.type === 'ExportAllDeclaration') && node.source) sources.push(node.source.value)
      if (node.type === 'ImportExpression' && node.source?.type === 'StringLiteral') sources.push(node.source.value)
      if (node.type === 'CallExpression' && node.callee?.type === 'Import' && node.arguments[0]?.type === 'StringLiteral') sources.push(node.arguments[0].value)
      for (const value of Object.values(node)) {
        if (Array.isArray(value)) value.forEach(visit)
        else if (value && typeof value === 'object') visit(value)
      }
    }
    program.body.forEach(visit)
    const resolved = sources.filter((source) => source.startsWith('.') || source.startsWith('/'))
      .map((source) => source.startsWith('/') ? source.slice(1) : path.posix.join(path.posix.dirname(file), source))
    if (resolved.some((target) => targets.has(target))) importers.push(file)
  }
  return importers
}

const matches = ['https://example.com/*']
const SOURCE = 'src/content.ts'
const popupPage = (script: string) => ({
  'modules/popup/index.html': '<!doctype html><html><head><title>Popup</title></head><body><script type="module" src="./main.ts"></script></body></html>\n',
  'modules/popup/main.ts': script,
})
const manifestWith = (entry: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  manifest: { name: 'Content script assets', version: '1.0.0', content_scripts: [{ matches, js: [SOURCE], ...entry }], ...extra },
})

const logoFiles = {
  [SOURCE]: "import logo from './logo.png'\ndocument.documentElement.dataset.logo = logo\n",
  'src/logo.png': LOGO,
}

const cssFiles = (extraRules = '') => ({
  [SOURCE]: "import './panel.css'\nfor (const name of ['c4-bg', 'c4-stamp', 'c4-base']) { const box = document.createElement('div'); box.className = name; document.body.append(box) }\n",
  'src/panel.css': `.c4-bg { width: 44px; height: 44px; background-image: url(./bg.png); }\n.c4-stamp { width: 45px; height: 45px; background-image: url(/stamp.png); }\n${extraRules}`,
  'src/base.css': '.c4-base { width: 46px; height: 46px; background-image: url(./base-bg.png); }\n',
  'src/bg.png': BG,
  'public/stamp.png': STAMP,
  'src/base-bg.png': BASE_BG,
})

const DATA_URL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
const lazyFiles = {
  [SOURCE]: "import('./lazy').then((module) => { document.documentElement.dataset.lazy = module.value })\n",
  'src/lazy.ts': "import { helper } from './helper'\nimport './lazy.css'\nimport lazyImage from './lazy.png'\nexport const value = 'lazy-module-marker:' + helper() + ':' + lazyImage\n",
  'src/helper.ts': "export function helper() { return 'helper-module-marker' }\n",
  'src/lazy.css': '.lazy-style-marker { outline-style: groove; }\n',
  'src/lazy.png': LAZY,
  ...popupPage("import { helper } from '../../src/helper'\ndocument.body.textContent = 'popup-entry-marker ' + helper()\n"),
}

// The content script reads `label`, so the marker survives tree-shaking and locates shared.ts.
const sharedFiles = {
  'src/shared.ts': "export const counter = { value: 1, label: 'shared-counter-marker' }\n",
  [SOURCE]: "import { counter } from './shared'\ncounter.value = 42\ndocument.documentElement.dataset.label = counter.label\nimport('./lazy').then((module) => { document.documentElement.dataset.seen = String(module.seen) })\n",
  'src/lazy.ts': "import { counter } from './shared'\nexport const seen = counter.value\n",
}

/** Files a content script can run or load: its own scripts and the JS listed in WAR. */
function loadableScripts(result: BuildResult) {
  const scripts = (result.manifest.content_scripts as Array<{ js: string[] }>).flatMap((entry) => entry.js)
  const listed = ((result.manifest.web_accessible_resources ?? []) as WarGroup[]).flatMap((group) => group.resources)
    .filter((file) => file.endsWith('.js') && result.exists(file))
  return { scripts: new Set(scripts), loadable: [...new Set([...scripts, ...listed])] }
}

describe('content script images and import() in production builds', { timeout: 30_000 }, () => {
  it('condition 1: a JS-imported large image leaves a classic script and is listed in the matching WAR group', async () => {
    const result = await buildFixture(logoFiles, { pages: false, ...manifestWith({}) })
    const script = result.manifest.content_scripts[0].js[0] as string
    const code = result.read(script)

    expect(() => classic(code), `${script} parses as a classic script`).not.toThrow()
    expect(code, `${script} has no import.meta`).not.toContain('import.meta')
    expectListed(result, result.manifest.content_scripts[0].matches, result.copiesOf(LOGO), 'logo.png')
  })

  it('condition 3: an image imported by a module shared with an extension page is listed in the WAR group', async () => {
    const result = await buildFixture({
      [SOURCE]: "import { badgeUrl } from './widget'\ndocument.documentElement.dataset.badge = badgeUrl\n",
      'src/widget.ts': "import badge from './badge.png'\nexport const badgeUrl = badge\n",
      'src/badge.png': BADGE,
      ...popupPage("import { badgeUrl } from '../../src/widget'\ndocument.body.dataset.badge = badgeUrl\n"),
    }, manifestWith({}))

    expectListed(result, matches, result.copiesOf(BADGE), 'badge.png')
  })

  it('condition 4: images referenced by imported, public and hand-written stylesheets are listed in the WAR group', async () => {
    const result = await buildFixture(cssFiles(), { pages: false, ...manifestWith({ css: ['src/base.css'] }) })

    expectListed(result, matches, result.copiesOf(BG), 'bg.png')
    expectListed(result, matches, result.copiesOf(STAMP), 'public/stamp.png')
    expectListed(result, matches, result.copiesOf(BASE_BG), 'base-bg.png')
  })

  it('condition 5: data:, https: and unresolved root URLs stay unchanged in the output stylesheet', async () => {
    const extra = `.c5-data { background-image: url(${DATA_URL}); }\n.c5-remote { background-image: url(https://example.com/remote.png); }\n.c5-page { background-image: url(/page-logo.png); }\n`
    const result = await buildFixture(cssFiles(extra), { pages: false, ...manifestWith({ css: ['src/base.css'] }) })
    const sheets = result.filesContaining('.css', 'c5-data')
    expect(sheets, 'the stylesheet with the c5 rules').not.toEqual([])
    const text = sheets.map((file) => result.read(file)).join('\n')

    const unchanged = (selector: string, url: string) => new RegExp(`\\.${selector}\\s*\\{[^}]*url\\(\\s*["']?${escapeRegExp(url)}["']?\\s*\\)`)
    expect(text).toMatch(unchanged('c5-data', DATA_URL))
    expect(text).toMatch(unchanged('c5-remote', 'https://example.com/remote.png'))
    expect(text).toMatch(unchanged('c5-page', '/page-logo.png'))
  })

  it('condition 6: an image below 4 KB is still inlined as a data: URL and stays out of WAR', async () => {
    const result = await buildFixture({ ...logoFiles, 'src/logo.png': SMALL }, { pages: false, ...manifestWith({}) })
    const code = result.read(result.manifest.content_scripts[0].js[0])
    const resources = ((result.manifest.web_accessible_resources ?? []) as WarGroup[]).flatMap((group) => group.resources)

    expect(SMALL.length).toBeLessThan(4096)
    expect(code).toContain('data:image/png;base64,')
    expect(resources.filter((file) => file.endsWith('.png')), 'PNG files in WAR').toEqual([])
  })

  it('condition 7: import() leaves one top-level IIFE and lists the lazy module, its shared chunk, CSS and image in one group', async () => {
    const result = await buildFixture(lazyFiles, manifestWith({}))
    const script = result.manifest.content_scripts[0].js[0] as string
    const code = result.read(script)
    let program: any
    expect(() => { program = classic(code).program }, `${script} parses as a classic script`).not.toThrow()
    expect(program.body.length, `top-level statements of ${script}`).toBe(1)
    expect(isIife(program.body[0]), `the only top-level statement of ${script} is an IIFE`).toBe(true)

    const notContentScript = (file: string) => file !== script
    expectListed(result, matches, result.filesContaining('.js', 'lazy-module-marker').filter(notContentScript), 'the lazy module')
    expectSomeListed(result, matches, result.filesContaining('.js', 'helper-module-marker').filter(notContentScript), 'the file with helper.ts')
    expectListed(result, matches, result.filesContaining('.css', 'lazy-style-marker'), 'the lazy.css output')
    expectListed(result, matches, result.copiesOf(LAZY), 'lazy.png')
  })

  it('condition 11: a MAIN world entry with import() still parses as a classic script', async () => {
    const result = await buildFixture({
      [SOURCE]: "import('./lazy').then((module) => { document.documentElement.dataset.mainLazy = module.value })\n",
      'src/lazy.ts': "import lazyImage from './lazy.png'\nexport const value = 'main-lazy-marker:' + lazyImage\n",
      'src/lazy.png': MAIN_LAZY,
    }, { pages: false, ...manifestWith({ world: 'MAIN' }) })
    const script = result.manifest.content_scripts[0].js[0] as string

    expect(() => classic(result.read(script)), `${script} parses as a classic script`).not.toThrow()
  })

  it('condition 12: a MAIN world static image import warns with the entry path and Doctor reports module syntax', async () => {
    const result = await buildFixture({ ...logoFiles }, { pages: false, ...manifestWith({ world: 'MAIN' }) })
    const script = result.manifest.content_scripts[0].js[0] as string

    expect(result.warnings.filter((warning) => warning.includes(SOURCE) && warning.includes('MAIN')), `build warnings ${JSON.stringify(result.warnings)}`).not.toEqual([])
    const { report } = await doctor(result)
    const issues = report.issues.filter((issue) => issue.code === 'CONTENT_SCRIPT_MODULE_SYNTAX')
    expect(issues.some((issue) => sameFile(result, issue.file, script)), `CONTENT_SCRIPT_MODULE_SYNTAX for ${script} in ${JSON.stringify(report.issues)}`).toBe(true)
  })

  it('condition 13: a MAIN world import() of a module with CSS warns with the entry path and the CSS output path', async () => {
    const result = await buildFixture({
      [SOURCE]: "import('./lazy').then((module) => { document.documentElement.dataset.mainLazy = module.value })\n",
      'src/lazy.ts': "import './lazy.css'\nexport const value = 'main-lazy-css'\n",
      'src/lazy.css': '.main-lazy-style-marker { outline-style: inset; }\n',
    }, { pages: false, ...manifestWith({ world: 'MAIN' }) })
    const sheets = result.filesContaining('.css', 'main-lazy-style-marker')

    expect(sheets, 'the lazy.css output').not.toEqual([])
    expect(result.warnings.filter((warning) => warning.includes(SOURCE) && sheets.some((sheet) => warning.includes(sheet))), `build warnings ${JSON.stringify(result.warnings)}`).not.toEqual([])
  })

  it.each([
    ["base: '/'", { base: '/' }, false],
    ['no base', {}, true],
  ])('condition 14: a static image import with %s warns with the entry path and suggests base: \'./\'', async (_label, viteConfig, omitBase) => {
    const result = await buildFixture(logoFiles, { pages: false, ...manifestWith({}) }, viteConfig, omitBase)

    expect(result.warnings.filter((warning) => warning.includes(SOURCE) && warning.includes("base: './'")), `build warnings ${JSON.stringify(result.warnings)}`).not.toEqual([])
  })

  it("condition 14: base: './' does not produce the base warning", async () => {
    const result = await buildFixture(logoFiles, { pages: false, ...manifestWith({}) })

    expect(result.warnings.filter((warning) => warning.includes("base: './'")), `build warnings ${JSON.stringify(result.warnings)}`).toEqual([])
  })

  it("condition 14: base: '/' with images only in CSS and no lazy CSS does not produce the base warning", async () => {
    const result = await buildFixture(cssFiles(), { pages: false, ...manifestWith({ css: ['src/base.css'] }) }, { base: '/' })

    expect(result.warnings.filter((warning) => warning.includes("base: './'")), `build warnings ${JSON.stringify(result.warnings)}`).toEqual([])
  })

  it('condition 15: executeScript/insertCSS sources build a classic script and list images and the lazy module in the default group', async () => {
    const result = await buildFixture({
      'src/background.ts': "globalThis.injectReader = async (tabId: number) => {\n  await chrome.scripting.insertCSS({ target: { tabId }, files: ['src/reader.css'] })\n  await chrome.scripting.executeScript({ target: { tabId }, files: ['src/reader.ts'] })\n}\n",
      'src/reader.ts': "import readerImage from './reader.png'\nimport('./reader-lazy').then((module) => { document.documentElement.dataset.reader = module.value + ':' + readerImage })\n",
      'src/reader-lazy.ts': "export const value = 'reader-lazy-marker'\n",
      'src/reader.css': '.reader-bg { width: 57px; height: 57px; background-image: url(./reader-bg.png); }\n',
      'src/reader.png': READER,
      'src/reader-bg.png': READER_BG,
    }, {
      pages: false,
      background: defineBackground('src/background.ts'),
      manifest: { name: 'Dynamic reader', version: '1.0.0', host_permissions: ['http://127.0.0.1/*'] },
    })
    const dynamic = ['http://*/*', 'https://*/*']

    expect(result.exists('scripts/reader.js')).toBe(true)
    expect(() => classic(result.read('scripts/reader.js')), 'scripts/reader.js parses as a classic script').not.toThrow()
    expectListed(result, dynamic, result.copiesOf(READER), 'reader.png')
    expectListed(result, dynamic, result.copiesOf(READER_BG), 'reader-bg.png')
    expectListed(result, dynamic, result.filesContaining('.js', 'reader-lazy-marker').filter((file) => file !== 'scripts/reader.js'), 'the lazy module')
  })

  it('condition 19: path matches are copied into the generated WAR group and Doctor warns with WAR_MATCH_PATH', async () => {
    const docs = ['https://example.com/docs/*']
    const result = await buildFixture({
      [SOURCE]: "import './panel.css'\ndocument.documentElement.dataset.docs = 'ready'\n",
      'src/panel.css': '.docs-marker { outline-style: dotted; }\n',
    }, { pages: false, manifest: { name: 'Docs path', version: '1.0.0', content_scripts: [{ matches: docs, js: [SOURCE] }] } })

    expect(result.manifest.content_scripts[0].matches).toEqual(docs)
    const { index, group } = warGroup(result, docs)
    expect(group, `a WAR group with matches ${JSON.stringify(docs)}`).toBeDefined()
    const { report } = await doctor(result)
    expect(report.issues, JSON.stringify(report.issues)).toContainEqual(expect.objectContaining({
      code: 'WAR_MATCH_PATH',
      level: 'warning',
      field: `manifest.web_accessible_resources[${index}].matches`,
    }))
  })

  it.each(['ISOLATED', 'MAIN'])('condition 21: a module shared by the %s entry and its import() target has one copy among loadable scripts, none of which imports the content script file', async (world) => {
    const result = await buildFixture(sharedFiles, { pages: false, ...manifestWith(world === 'MAIN' ? { world } : {}) })
    const { scripts, loadable } = loadableScripts(result)
    const script = result.manifest.content_scripts[0].js[0] as string

    expect(() => classic(result.read(script)), `${script} parses as a classic script`).not.toThrow()
    // Only content scripts and JS listed in WAR can run in the page, so other output
    // files cannot create a second instance or a failing import.
    expect(importersOf(result, scripts, loadable), `content scripts and WAR-listed modules (${JSON.stringify(loadable)}) that import from a content script file`).toEqual([])
    expect(loadable.filter((file) => result.read(file).includes('shared-counter-marker')), `content scripts and WAR-listed modules (${JSON.stringify(loadable)}) holding shared.ts`).toHaveLength(1)
  })
})
