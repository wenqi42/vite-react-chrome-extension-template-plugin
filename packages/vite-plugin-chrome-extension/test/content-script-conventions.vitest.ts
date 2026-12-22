import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Script } from 'node:vm'
import { build } from 'vite'
import { afterEach, describe, expect, it } from 'vitest'
import chromeExtension, { defineBackground } from '../index.js'

type Options = NonNullable<Parameters<typeof chromeExtension>[0]>
type Manifest = Extract<Options['manifest'], { content_scripts?: unknown }>
type Entry = NonNullable<Manifest['content_scripts']>[number]
type Group = { resources: string[]; matches?: string[]; use_dynamic_url?: boolean }
const web = ['http://*/*', 'https://*/*']
const limited = ['https://docs.example/*']
const explicit = ['https://private.example/*']
const flags = {
  world: 'ISOLATED',
  run_at: 'document_start',
  all_frames: true,
  match_about_blank: true,
  match_origin_as_fallback: true,
  include_globs: ['*example*'],
  exclude_globs: ['*admin*'],
  exclude_matches: ['https://private.example/admin/*'],
} satisfies Entry

const roots: string[] = []
afterEach(() => {
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true })
})

function project(files: Record<string, string | Buffer>, withPopup = true) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'content-conventions-')))
  roots.push(root)
  const defaults: Record<string, string> = withPopup ? { 'modules/popup/index.html': '<title>Popup</title>' } : {}
  for (const [name, body] of Object.entries({ ...defaults, ...files })) {
    const file = path.join(root, name)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, body)
  }
  return root
}

async function compile(root: string, options: Options = {}) {
  await build({ root, configFile: false, logLevel: 'silent', plugins: [chromeExtension(options)] })
  const bytes = (file: string) => fs.readFileSync(path.join(root, 'dist', file))
  const text = (file: string) => bytes(file).toString()
  const manifest = JSON.parse(text('manifest.json'))
  const scripts: Entry[] = manifest.content_scripts ?? []
  const groups: Group[] = manifest.web_accessible_resources ?? []
  const js = scripts.flatMap((entry) => entry.js ?? [])
  const css = scripts.flatMap((entry) => entry.css ?? [])
  for (const file of js) {
    expect(file).toMatch(/\.js$/)
    expect(() => new Script(text(file))).not.toThrow()
  }
  for (const file of css) {
    expect(file).toMatch(/\.css$/)
    expect(text(file)).not.toBe('')
  }
  function expectAccess(file: string, matches: string[]) {
    expect(groups.filter((group) => group.resources.includes(file)).map((group) => group.matches)).toEqual([matches])
  }
  function expectLazyModule(source: string, matches: string[]) {
    const file = source.match(/import\(\s*['"]\/([^'"]+\.js)['"]\s*\)/)?.[1]
    expect(file).toBeDefined()
    expect(text(file!)).toContain('lazyMarker')
    expectAccess(file!, matches)
  }
  return { bytes, text, manifest, scripts, groups, js, css, expectAccess, expectLazyModule }
}

describe('content script conventions', { timeout: 30_000 }, () => {
  it('1. rejects the old shorthand and points to the Manifest field', async () => {
    const root = project({ 'public/old.js': 'console.log("legacy")' })
    await expect(compile(root, {
      // @ts-expect-error Static scripts belong in manifest.content_scripts.
      contentScripts: [{ matches: web, js: ['old.js'] }],
    })).rejects.toThrow(/manifest\.content_scripts/)
  })

  it('2. discovers entries and copies assets only under modules/contentScripts', async () => {
    const dir = 'modules/contentScripts'
    const image = `${dir}/media/images/logo.png`
    const audio = `${dir}/media/alerts/beep.mp3`
    const assets = { [image]: Buffer.from([137, 80, 78, 71]), [audio]: Buffer.from([73, 68, 51, 0]) }
    const result = await compile(project({
      [`${dir}/reader.js`]: 'globalThis.readerMarker = true',
      [`${dir}/nested/one/mark.ts`]: 'const marker: number = 2; globalThis.markMarker = marker',
      [`${dir}/nested/two/page.css`]: '.pageMarker { color: red }',
      'contentScripts/unrelated.ts': 'globalThis.unrelatedMarker = true',
      'contentScripts/unrelated.css': '.unrelated { color: red }',
      'contentScripts/unrelated.png': 'unrelated',
      ...assets,
    }))
    expect(result.js).toHaveLength(2)
    expect(result.css).toHaveLength(1)
    const source = result.js.map(result.text).join('\n')
    expect(source).toContain('readerMarker')
    expect(source).toContain('markMarker')
    expect(result.text(result.css[0])).toContain('.pageMarker')
    for (const entry of result.scripts) expect(entry.matches).toEqual(web)
    for (const [file, body] of Object.entries(assets)) expect(result.bytes(file)).toEqual(body)
    for (const file of [...result.js, ...result.css, image, audio]) result.expectAccess(file, web)
    expect(result.groups.flatMap((group) => group.resources)).not.toContain('contentScripts/unrelated.png')
  })

  it('2. exposes standalone assets without adding an empty script', async () => {
    const file = 'modules/contentScripts/icons/notice.svg'
    const result = await compile(project({ [file]: '<svg/>' }))
    expect(result.scripts).toEqual([])
    expect(result.text(file)).toBe('<svg/>')
    result.expectAccess(file, web)
  })

  it('2. builds a single content script without a popup or worker', async () => {
    const result = await compile(project({ 'modules/contentScripts/entry.ts': 'globalThis.soloMarker = true' }, false))
    expect(result.js).toHaveLength(1)
    expect(result.text(result.js[0])).toContain('soloMarker')
    result.expectAccess(result.js[0], web)
  })

  it('3. scopes automatic entries and resources', async () => {
    const result = await compile(project({
      'modules/contentScripts/auto.ts': 'globalThis.autoMarker = true',
      'modules/contentScripts/photo.png': 'photo',
    }), { allResourceMatch: limited })
    expect(result.js).toHaveLength(1)
    expect(result.scripts[0].matches).toEqual(limited)
    result.expectAccess(result.js[0], limited)
    result.expectAccess('modules/contentScripts/photo.png', limited)
  })

  it.each([
    { scope: limited, first: limited, fallback: limited },
    { scope: [], first: explicit, fallback: web },
    { scope: undefined, first: explicit, fallback: web },
  ])('3. applies allResourceMatch $scope to static and dynamic entries', async ({ scope, first, fallback }) => {
    const root = project({
      'src/private.ts': 'globalThis.privateMarker = true',
      'src/implicit.ts': 'globalThis.implicitMarker = true',
      'src/dynamic.ts': 'globalThis.dynamicMarker = true',
      'public/manual.txt': 'manual',
      'public/second.txt': 'second',
      'public/extension.txt': 'extension',
    })
    const manual = { resources: ['manual.txt'], matches: ['https://manual.example/*'], use_dynamic_url: true }
    const second = { resources: ['second.txt'], matches: ['https://second.example/*'] }
    const extension = { resources: ['extension.txt'], extension_ids: ['a'.repeat(32)] }
    const result = await compile(root, {
      ...(scope === undefined ? {} : { allResourceMatch: scope }),
      contentScripts: { dynamic: ['src/dynamic.ts'] },
      manifest: {
        content_scripts: [
          { ...flags, matches: explicit, js: ['src/private.ts'] },
          { world: 'MAIN', run_at: 'document_idle', js: ['src/implicit.ts'] },
        ],
        web_accessible_resources: [manual, second, extension],
      },
    })
    expect(result.scripts).toHaveLength(2)
    expect(result.scripts[0]).toMatchObject({ ...flags, matches: first })
    expect(result.scripts[1]).toMatchObject({ world: 'MAIN', run_at: 'document_idle', matches: fallback })
    expect(result.js).toHaveLength(2)
    for (const [index, marker] of ['privateMarker', 'implicitMarker'].entries()) {
      expect(result.text(result.js[index])).toContain(marker)
      result.expectAccess(result.js[index], index === 0 ? first : fallback)
    }
    result.expectAccess('scripts/dynamic.js', fallback)
    result.expectAccess('manual.txt', scope?.length ? limited : ['https://manual.example/*'])
    result.expectAccess('second.txt', scope?.length ? limited : ['https://second.example/*'])
    expect(result.groups.find((group) => group.resources.includes('manual.txt'))?.use_dynamic_url).toBe(true)
    expect(result.groups.filter((group) => group.resources.includes('extension.txt'))).toEqual([
      { resources: ['extension.txt'], extension_ids: ['a'.repeat(32)] },
    ])
    expect(result.manifest.host_permissions ?? []).toEqual([])
  })

  it.each(['https://example.com/*', [42], [''], ['   '], null].map((value) => ({ value })))(
    '3. rejects invalid allResourceMatch $value', async ({ value }) => {
      const root = project({ 'modules/contentScripts/auto.ts': 'globalThis.autoMarker = true' })
      await expect(compile(root, { allResourceMatch: value } as Options)).rejects.toThrow(/allResourceMatch/)
    },
  )

  it('4. builds only declared entries and their lazy dependencies in manual mode', async () => {
    const root = project({
      'modules/contentScripts/selected.ts': `globalThis.selectedMarker = () => import('./lazy')`,
      'modules/contentScripts/lazy.ts': 'export const marker = "lazyMarker"',
      'modules/contentScripts/selected.css': '.selectedMarker { color: blue }',
      'modules/contentScripts/unrelated.js': 'globalThis.unrelatedMarker = true',
      'modules/contentScripts/unrelated.css': '.unrelatedMarker { color: green }',
      'modules/contentScripts/unrelated.png': 'unrelated',
    })
    const result = await compile(root, {
      contentScripts: { dynamic: true },
      manifest: {
        content_scripts: [{
          matches: explicit,
          js: ['./modules/contentScripts/selected.ts'],
          css: ['modules/contentScripts/selected.css'],
        }],
      },
    })
    expect(result.js).toHaveLength(1)
    expect(result.css).toHaveLength(1)
    expect(result.scripts).toHaveLength(1)
    expect(result.scripts[0]).toMatchObject({ matches: explicit, js: [result.js[0]], css: [result.css[0]] })
    expect(result.text(result.css[0])).toContain('.selectedMarker')
    const source = result.text(result.js[0])
    expect(source).toContain('selectedMarker')
    result.expectLazyModule(source, explicit)
    for (const file of [result.js[0], result.css[0]]) result.expectAccess(file, explicit)
    expect(result.groups.flatMap((group) => group.resources)).not.toContain('modules/contentScripts/unrelated.png')
  })

  it('4. ignores hidden paths, declarations and symlinks during automatic discovery', async () => {
    const root = project({
      'modules/contentScripts/auto.js': 'globalThis.autoMarker = true',
      'modules/contentScripts/auto.css': '.autoMarker { color: green }',
      'modules/contentScripts/.hidden.js': 'throw new Error("hidden")',
      'modules/contentScripts/.draft/page.css': '.hidden { color: red }',
      'modules/contentScripts/types.d.ts': 'declare const neverInjected: string',
      'outside/linked.ts': 'throw new Error("linked")',
      'outside/private.png': 'outside',
    })
    fs.symlinkSync(path.join(root, 'outside/linked.ts'), path.join(root, 'modules/contentScripts/linked.ts'))
    fs.symlinkSync(path.join(root, 'outside'), path.join(root, 'modules/contentScripts/link'), 'dir')
    const result = await compile(root)
    expect(result.js).toHaveLength(1)
    expect(result.css).toHaveLength(1)
    for (const file of [...result.js, ...result.css]) {
      expect(result.text(file)).toContain('autoMarker')
      result.expectAccess(file, web)
    }
    const resources = result.groups.flatMap((group) => group.resources)
    expect(resources.sort()).toEqual([...result.js, ...result.css].sort())
  })

  it('4. scans the directory with an explicit empty content_scripts list', async () => {
    const result = await compile(project({
      'modules/contentScripts/auto.ts': 'globalThis.autoMarker = true',
      'modules/contentScripts/auto.css': '.autoMarker { color: red }',
      'modules/contentScripts/auto.png': 'photo',
    }), { manifest: { content_scripts: [] } })
    expect(result.js).toHaveLength(1)
    expect(result.css).toHaveLength(1)
    expect(result.text(result.js[0])).toContain('autoMarker')
    expect(result.text(result.css[0])).toContain('.autoMarker')
    expect(result.text('modules/contentScripts/auto.png')).toBe('photo')
    for (const entry of result.scripts) expect(entry.matches).toEqual(web)
    for (const file of [...result.js, ...result.css, 'modules/contentScripts/auto.png']) result.expectAccess(file, web)
  })

  it('5. keeps imports and both kinds of dynamic entries out of static discovery', async () => {
    const root = project({
      'src/background.ts': `
        chrome.scripting.executeScript({ target: { tabId: 1 }, files: ['../modules/contentScripts/native.ts'] })
        chrome.scripting.insertCSS({ target: { tabId: 1 }, files: ['../modules/contentScripts/native.css'] })
      `,
      'modules/contentScripts/entry.ts': `
        import { marker } from './helper'
        import './style.css'
        globalThis.staticMarker = marker
        globalThis.load = () => import('./lazy').then(mod => mod.read())
      `,
      'modules/contentScripts/helper.ts': 'export const marker = "helperMarker"',
      'modules/contentScripts/lazy.ts': 'export function read() { return "lazyMarker" }',
      'modules/contentScripts/style.css': '.importedMarker { color: green }',
      'modules/contentScripts/native.ts': 'globalThis.nativeMarker = true',
      'modules/contentScripts/native.css': '.nativeMarker { color: red }',
      'modules/contentScripts/manual.ts': 'globalThis.manualMarker = true',
    })
    const result = await compile(root, {
      background: defineBackground('src/background.ts'),
      contentScripts: { dynamic: { declared: 'modules/contentScripts/manual.ts' } },
    })
    expect(result.js).toHaveLength(1)
    expect(result.css).toHaveLength(1)
    expect(result.text(result.css[0])).toContain('.importedMarker')
    const entry = result.text(result.js[0])
    expect(entry).toContain('staticMarker')
    expect(entry).toContain('helperMarker')
    expect(entry).not.toMatch(/nativeMarker|manualMarker/)
    result.expectLazyModule(entry, web)
    const map = JSON.parse(result.text('chrome-extension-dynamic-scripts.json'))
    expect(map).toMatchObject({
      version: 1,
      scripts: { declared: { js: ['scripts/declared.js'] }, native: { js: ['scripts/native.js'] } },
    })
    expect(result.text('scripts/declared.js')).toContain('manualMarker')
    expect(result.text('scripts/native.js')).toContain('nativeMarker')
    expect(map.scripts.native.css).toHaveLength(1)
    const nativeStyle = map.scripts.native.css[0]
    expect(result.text(nativeStyle)).toContain('.nativeMarker')
    expect(result.text(result.css[0])).not.toContain('.nativeMarker')
    const worker = result.text(result.manifest.background.service_worker)
    expect(worker).toContain('scripts/native.js')
    expect(worker).toContain(nativeStyle)
    for (const file of [...result.js, ...result.css, nativeStyle, 'scripts/native.js', 'scripts/declared.js']) {
      result.expectAccess(file, web)
    }
  })
})

// These diagnostics are checked by the package's tsc --noEmit run.
const invalidEntries: Entry[] = [
  // @ts-expect-error A JS path list must be an array.
  { js: 'reader.ts' },
  // @ts-expect-error CSS paths are strings.
  { css: [7] },
  // @ts-expect-error Match patterns are strings.
  { matches: [false], js: ['reader.ts'] },
  // @ts-expect-error Execution worlds are ISOLATED and MAIN.
  { world: 'OTHER', js: ['reader.ts'] },
  // @ts-expect-error run_at must be a Chrome injection time.
  { run_at: 'idle', js: ['reader.ts'] },
  // @ts-expect-error Frame flags are booleans.
  { all_frames: 'yes', js: ['reader.ts'] },
  // @ts-expect-error Globs are string arrays.
  { exclude_globs: 'admin', js: ['reader.ts'] },
]
void invalidEntries

const invalidOptions: Options[] = [
  // @ts-expect-error The default match scope is a list of strings.
  { allResourceMatch: 'https://example.com/*' },
  // @ts-expect-error The Manifest expects a list of script declarations.
  { manifest: { content_scripts: { js: ['reader.ts'] } } },
]
void invalidOptions
