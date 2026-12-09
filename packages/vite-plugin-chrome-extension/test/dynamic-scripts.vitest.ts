import { afterEach, describe, expect, it } from 'vitest'
import { build } from 'vite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import chromeExtension from '../index.js'
import { extensionReloadSnapshot } from '../dev.js'

const roots: string[] = []
afterEach(() => {
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true })
})

function fixture(files: Record<string, string>) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'chrome-extension-dynamic-'))
  roots.push(root)
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(root, name)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, content)
  }
  return root
}

const baseFiles = {
  'modules/background/background.ts': 'globalThis.__boot = 1\n',
  'modules/scripts/highlight.ts': [
    "import { label } from './label'",
    "import './highlight.css'",
    'document.documentElement.dataset.dynamic = label',
    '',
  ].join('\n'),
  'modules/scripts/label.ts': "export const label = 'dynamic-one'\n",
  'modules/scripts/highlight.css': '#dynamic { color: rgb(1, 2, 3); }\n',
  'modules/scripts/reader.ts': "document.documentElement.dataset.reader = 'on'\n",
}

async function buildFixture(root: string, dynamic: unknown, extra: Record<string, unknown> = {}) {
  const dist = path.join(root, 'dist')
  await build({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: [chromeExtension({
      tailwind: false,
      pages: false,
      background: { entry: 'modules/background/background.ts' },
      contentScripts: { dynamic },
      manifest: { name: 'Dynamic scripts', version: '1.0.0' },
      ...extra,
    } as never)],
    build: { outDir: dist, emptyOutDir: true },
  })
  return {
    dist,
    manifest: JSON.parse(fs.readFileSync(path.join(dist, 'manifest.json'), 'utf8')),
    map: JSON.parse(fs.readFileSync(path.join(dist, 'chrome-extension-dynamic-scripts.json'), 'utf8')),
    read: (file: string) => fs.readFileSync(path.join(dist, file), 'utf8'),
    exists: (file: string) => fs.existsSync(path.join(dist, file)),
  }
}

describe('dynamic content script entries', () => {
  it('builds stable standalone outputs and writes the runtime map', async () => {
    const root = fixture(baseFiles)
    const result = await buildFixture(root, ['modules/scripts/highlight.ts', 'modules/scripts/reader.ts'])

    expect(result.exists('scripts/highlight.js')).toBe(true)
    expect(result.exists('scripts/reader.js')).toBe(true)
    const code = result.read('scripts/highlight.js')
    expect(code).not.toMatch(/^\s*import\s/m)
    expect(code).toContain('dynamic-one')
    expect(result.map).toEqual({
      version: 1,
      scripts: {
        highlight: { js: ['scripts/highlight.js'], css: [expect.stringMatching(/\.css$/)] },
        reader: { js: ['scripts/reader.js'], css: [] },
      },
    })
    for (const file of result.map.scripts.highlight.css) expect(result.exists(file)).toBe(true)
  })

  it('keeps dynamic scripts out of the manifest and exposes their files as web accessible resources', async () => {
    const root = fixture(baseFiles)
    const result = await buildFixture(root, ['modules/scripts/highlight.ts'])

    expect(result.manifest.content_scripts).toBeUndefined()
    expect(result.manifest.background.service_worker).toBe('background.js')
    const groups = result.manifest.web_accessible_resources as Array<{ matches?: string[]; resources: string[] }>
    const group = groups.find((entry) => entry.matches?.includes('https://*/*'))
    expect(group?.matches).toEqual(['http://*/*', 'https://*/*'])
    expect(group?.resources).toContain('scripts/highlight.js')
    expect(group?.resources.some((file) => file.endsWith('.css'))).toBe(true)
  })

  it('accepts explicit ids and keeps stable names when the project sets entryFileNames', async () => {
    const root = fixture(baseFiles)
    const result = await buildFixture(root, { marker: 'modules/scripts/highlight.ts' }, {
      build: { rollupOptions: { output: { entryFileNames: 'assets/[name]-[hash].js' } } },
    })

    expect(result.map.scripts.marker.js).toEqual(['scripts/marker.js'])
    expect(result.exists('scripts/marker.js')).toBe(true)
  })

  it('skips standalone wrapping when the project owns the output', async () => {
    const root = fixture(baseFiles)
    const result = await buildFixture(root, ['modules/scripts/highlight.ts'], {
      contentScripts: { standalone: false, dynamic: ['modules/scripts/highlight.ts'] },
    })

    expect(result.exists('scripts/highlight.js')).toBe(true)
    expect(result.map.scripts.highlight.js).toEqual(['scripts/highlight.js'])
  })

  it('rejects missing entries, duplicate ids and invalid ids', async () => {
    const missing = fixture(baseFiles)
    await expect(buildFixture(missing, ['modules/scripts/absent.ts'])).rejects.toThrow(/absent\.ts/)

    const duplicate = fixture({ ...baseFiles, 'modules/other/highlight.ts': "document.title = 'other'\n" })
    await expect(buildFixture(duplicate, ['modules/scripts/highlight.ts', 'modules/other/highlight.ts'])).rejects.toThrow(/highlight/)

    const invalid = fixture(baseFiles)
    await expect(buildFixture(invalid, { 'bad id': 'modules/scripts/highlight.ts' })).rejects.toThrow(/bad id/)
  })

  it('writes no map and no scripts when nothing is declared', async () => {
    const root = fixture(baseFiles)
    const dist = path.join(root, 'dist')
    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [chromeExtension({
        tailwind: false,
        pages: false,
        background: { entry: 'modules/background/background.ts' },
        manifest: { name: 'No dynamic scripts', version: '1.0.0' },
      })],
      build: { outDir: dist, emptyOutDir: true },
    })
    expect(fs.existsSync(path.join(dist, 'chrome-extension-dynamic-scripts.json'))).toBe(false)
  })
})

describe('native chrome.scripting calls', () => {
  const nativeFiles = {
    'modules/background/background.ts': [
      "chrome.scripting.registerContentScripts([{ id: 'highlight', matches: ['https://example.com/*'], js: ['../scripts/highlight.ts'], css: ['../scripts/highlight.css'] }])",
      "chrome.scripting.executeScript({ target: { tabId: 1 }, files: ['../scripts/reader.ts'] })",
      "chrome.scripting.insertCSS({ target: { tabId: 1 }, files: ['../scripts/reader.css'] })",
      "const dynamic = '../scripts/reader.ts'",
      'chrome.scripting.executeScript({ target: { tabId: 2 }, files: [dynamic] })',
      '',
    ].join('\n'),
    'modules/scripts/highlight.ts': "import './highlight.css'\ndocument.title = 'highlight'\n",
    'modules/scripts/highlight.css': '#dynamic-marker { color: rgb(1, 2, 3); }\n',
    'modules/scripts/reader.ts': "document.title = 'reader'\n",
    'modules/scripts/reader.css': '#reader { color: rgb(4, 5, 6); }\n',
  }

  it('builds entries referenced by native calls and rewrites the literals', async () => {
    const root = fixture(nativeFiles)
    const dist = path.join(root, 'dist')
    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [chromeExtension({
        tailwind: false,
        pages: false,
        background: { entry: 'modules/background/background.ts' },
        manifest: { name: 'Native calls', version: '1.0.0' },
      })],
      build: { outDir: dist, emptyOutDir: true },
    })

    const worker = fs.readFileSync(path.join(dist, 'background.js'), 'utf8')
    expect(worker).toContain('"scripts/highlight.js"')
    expect(worker).toContain('"scripts/reader.js"')
    expect(worker).not.toContain('../scripts/highlight.ts')
    expect(worker).not.toContain('../scripts/reader.css')
    expect(fs.existsSync(path.join(dist, 'scripts/highlight.js'))).toBe(true)
    expect(fs.existsSync(path.join(dist, 'scripts/reader.js'))).toBe(true)
    expect(fs.readFileSync(path.join(dist, 'scripts/highlight.js'), 'utf8')).not.toMatch(/^\s*import\s/m)

    const map = JSON.parse(fs.readFileSync(path.join(dist, 'chrome-extension-dynamic-scripts.json'), 'utf8'))
    expect(Object.keys(map.scripts).sort()).toEqual(['highlight', 'reader'])
    for (const id of ['highlight', 'reader']) {
      for (const file of [...map.scripts[id].js, ...map.scripts[id].css]) {
        expect(fs.existsSync(path.join(dist, file)), `${id}: ${file}`).toBe(true)
      }
    }
    const cssLiteral = worker.match(/"([^"]*reader\.css)"/)?.[1]
    expect(cssLiteral && fs.existsSync(path.join(dist, cssLiteral))).toBe(true)
    // The stylesheet went through the Vite CSS pipeline, which minifies colors.
    expect(fs.readFileSync(path.join(dist, cssLiteral as string), 'utf8')).toMatch(/#reader\s*\{\s*color:\s*(?:rgb\(4, 5, 6\)|#040506)/)
  })

  it('resolves registrations built in module-level variables', async () => {
    const root = fixture({
      ...nativeFiles,
      'modules/background/background.ts': [
        "const files = ['../scripts/reader.ts']",
        'const registration = [{ id: "reader", matches: ["https://example.com/*"], js: files, css: ["../scripts/reader.css"] }]',
        'chrome.scripting.registerContentScripts(registration)',
        "chrome.scripting.executeScript({ target: { tabId: 1 }, files })",
        '',
      ].join('\n'),
    })
    const dist = path.join(root, 'dist')
    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [chromeExtension({
        tailwind: false,
        pages: false,
        background: { entry: 'modules/background/background.ts' },
        manifest: { name: 'Variable registrations', version: '1.0.0' },
      })],
      build: { outDir: dist, emptyOutDir: true },
    })
    const worker = fs.readFileSync(path.join(dist, 'background.js'), 'utf8')
    expect(worker).toContain('"scripts/reader.js"')
    expect(fs.existsSync(path.join(dist, 'scripts/reader.js'))).toBe(true)
    const map = JSON.parse(fs.readFileSync(path.join(dist, 'chrome-extension-dynamic-scripts.json'), 'utf8'))
    expect(map.scripts.reader.js).toEqual(['scripts/reader.js'])
    expect(map.scripts.reader.css).toHaveLength(1)
  })

  it('resolves registrations built inside a function and read through a property', async () => {
    const root = fixture({
      ...nativeFiles,
      'modules/background/background.ts': [
        'const register = async () => {',
        "  const script = { js: ['../scripts/reader.ts'], css: ['../scripts/reader.css'] }",
        '  await chrome.scripting.registerContentScripts([{ id: "reader", matches: ["https://example.com/*"], js: script.js, css: script.css }])',
        '}',
        'chrome.runtime.onInstalled.addListener(register)',
        '',
      ].join('\n'),
    })
    const dist = path.join(root, 'dist')
    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [chromeExtension({
        tailwind: false,
        pages: false,
        background: { entry: 'modules/background/background.ts' },
        manifest: { name: 'Scoped registrations', version: '1.0.0' },
      })],
      build: { outDir: dist, emptyOutDir: true },
    })
    const worker = fs.readFileSync(path.join(dist, 'background.js'), 'utf8')
    expect(worker).toContain('"scripts/reader.js"')
    expect(worker).not.toContain('../scripts/reader.css')
    const map = JSON.parse(fs.readFileSync(path.join(dist, 'chrome-extension-dynamic-scripts.json'), 'utf8'))
    expect(map.scripts.reader.js).toEqual(['scripts/reader.js'])
    expect(map.scripts.reader.css).toHaveLength(1)
  })

  it('leaves public files and dynamic paths untouched', async () => {
    const root = fixture({
      ...nativeFiles,
      'modules/background/background.ts': [
        "chrome.scripting.executeScript({ target: { tabId: 1 }, files: ['inject.js'] })",
        "chrome.scripting.executeScript({ target: { tabId: 2 }, files: [`../scripts/${name}.ts`] })",
        '',
      ].join('\n'),
      'public/inject.js': 'console.log("prebuilt")\n',
    })
    const dist = path.join(root, 'dist')
    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [chromeExtension({
        tailwind: false,
        pages: false,
        background: { entry: 'modules/background/background.ts' },
        manifest: { name: 'Untouched literals', version: '1.0.0' },
      })],
      build: { outDir: dist, emptyOutDir: true },
    })
    const worker = fs.readFileSync(path.join(dist, 'background.js'), 'utf8')
    expect(worker).toContain('"inject.js"')
    expect(fs.existsSync(path.join(dist, 'inject.js'))).toBe(true)
    expect(fs.existsSync(path.join(dist, 'chrome-extension-dynamic-scripts.json'))).toBe(false)
  })

  it('fails when a TypeScript literal cannot be resolved', async () => {
    const root = fixture({
      ...nativeFiles,
      'modules/background/background.ts': "chrome.scripting.executeScript({ target: { tabId: 1 }, files: ['../scripts/absent.ts'] })\n",
    })
    await expect(build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [chromeExtension({
        tailwind: false,
        pages: false,
        background: { entry: 'modules/background/background.ts' },
        manifest: { name: 'Missing literal', version: '1.0.0' },
      })],
      build: { outDir: path.join(root, 'dist'), emptyOutDir: true },
    })).rejects.toThrow(/absent\.ts/)
  })

  it('builds a shared entry once when it is both configured and referenced natively', async () => {
    const root = fixture(nativeFiles)
    const dist = path.join(root, 'dist')
    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [chromeExtension({
        tailwind: false,
        pages: false,
        background: { entry: 'modules/background/background.ts' },
        contentScripts: { dynamic: ['modules/scripts/reader.ts'] },
        manifest: { name: 'Shared entry', version: '1.0.0' },
      })],
      build: { outDir: dist, emptyOutDir: true },
    })
    const map = JSON.parse(fs.readFileSync(path.join(dist, 'chrome-extension-dynamic-scripts.json'), 'utf8'))
    expect(map.scripts.reader.js).toEqual(['scripts/reader.js'])
  })

  it('rejects two different files that resolve to the same id', async () => {
    const root = fixture({
      ...nativeFiles,
      'modules/other/reader.ts': "document.title = 'other'\n",
      'modules/background/background.ts': [
        "chrome.scripting.executeScript({ target: { tabId: 1 }, files: ['../scripts/reader.ts'] })",
        "chrome.scripting.executeScript({ target: { tabId: 2 }, files: ['../other/reader.ts'] })",
        '',
      ].join('\n'),
    })
    await expect(build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [chromeExtension({
        tailwind: false,
        pages: false,
        background: { entry: 'modules/background/background.ts' },
        manifest: { name: 'Duplicate id', version: '1.0.0' },
      })],
      build: { outDir: path.join(root, 'dist'), emptyOutDir: true },
    })).rejects.toThrow(/reader/)
  })
})

describe('development runtime fingerprint', () => {
  const bundle = (code: string) => ({
    'background.js': { type: 'chunk', fileName: 'background.js', code: 'worker', imports: [] },
    'scripts/highlight.js': { type: 'chunk', fileName: 'scripts/highlight.js', code, imports: [] },
  }) as never
  const manifest = { manifest_version: 3, name: 'Dynamic', version: '1.0.0', background: { service_worker: 'background.js' } }

  it('changes when a dynamic script output changes', () => {
    const before = extensionReloadSnapshot(manifest as never, bundle('one'), false, new Set(), ['scripts/highlight.js'])
    const after = extensionReloadSnapshot(manifest as never, bundle('two'), false, new Set(), ['scripts/highlight.js'])
    expect(before).not.toBe(after)
  })

  it('stays stable when unrelated outputs change', () => {
    const before = extensionReloadSnapshot(manifest as never, bundle('one'), false, new Set(), ['scripts/highlight.js'])
    const other = { ...(bundle('one') as Record<string, unknown>), 'assets/page.js': { type: 'chunk', fileName: 'assets/page.js', code: 'page', imports: [] } }
    expect(extensionReloadSnapshot(manifest as never, other as never, false, new Set(), ['scripts/highlight.js'])).toBe(before)
  })
})
