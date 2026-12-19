import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { runInNewContext } from 'node:vm'
import { REACT_REFRESH_PREAMBLE_ID, makeStandaloneContentChunk } from '../index.js'
import {
  REACT_DOM_CLIENT_SHIM_ID,
  createReactRefreshPlugin,
  importSpecifiers,
} from '../dev.js'

const reactBundle = () => ({
  'content.js': {
    type: 'chunk',
    fileName: 'content.js',
    code: 'import "./preamble.js";\nimport { useState } from "./react.js";\nimport { helper } from "./shared.js";\nexport const mount = () => [useState, helper];\n',
    imports: ['preamble.js', 'react.js', 'shared.js'],
    modules: { '/project/modules/content.tsx': { renderedLength: 10 } },
  },
  'preamble.js': {
    type: 'chunk',
    fileName: 'preamble.js',
    code: 'export const install = () => 1;\n',
    modules: { [REACT_REFRESH_PREAMBLE_ID]: { renderedLength: 5 } },
  },
  'react.js': {
    type: 'chunk',
    fileName: 'react.js',
    code: 'export const useState = () => 0;\n',
    modules: {
      '\u0000commonjsHelpers.js': { renderedLength: 1 },
      '/project/node_modules/react/index.js': { renderedLength: 5 },
    },
  },
  'shared.js': {
    type: 'chunk',
    fileName: 'shared.js',
    code: 'export const helper = () => 1;\n',
    modules: { '/project/src/shared.ts': { renderedLength: 5 } },
  },
})

describe('standalone content chunk with React Fast Refresh', () => {
  it('persists React chunks, loads the preamble first and refreshes after the entry', () => {
    const code = makeStandaloneContentChunk('content.js', reactBundle() as never, new Set(), true)
    expect(code).toBeDefined()
    const persistKeys = code?.match(/const __persistKeys = (\{.*?\});/)?.[1] ?? '{}'
    expect(JSON.parse(persistKeys)).toEqual({ 'react.js': 'react' })
    expect(code).toContain('__chromeExtensionReactModules')
    expect(code).toMatch(/__load\("preamble\.js"\);\n__load\("content\.js"\);/)
    expect(code).toContain('__chromeExtensionRefreshRuntime.performReactRefresh()')
  })

  it('keeps the plain wrapper when React Fast Refresh is disabled or React is absent', () => {
    expect(makeStandaloneContentChunk('content.js', reactBundle() as never)).not.toContain('__chromeExtensionReactModules')
    const withoutReact = reactBundle()
    withoutReact['content.js'].code = 'import { helper } from "./shared.js";\nexport const mount = () => helper();\n'
    withoutReact['content.js'].imports = ['shared.js']
    const code = makeStandaloneContentChunk('content.js', withoutReact as never, new Set(), true)
    expect(code).not.toContain('__chromeExtensionReactModules')
    expect(code).not.toContain('performReactRefresh')
  })

  it('reuses a persisted React module across replacements', () => {
    const bundle = reactBundle()
    const code = makeStandaloneContentChunk('content.js', bundle as never, new Set(), true) as string
    const sandbox: Record<string, unknown> = {}
    runInNewContext(code, sandbox)
    const first = (sandbox.__chromeExtensionReactModules as Record<string, unknown>).react
    runInNewContext(code, sandbox)
    expect((sandbox.__chromeExtensionReactModules as Record<string, unknown>).react).toBe(first)
  })
})

describe('React Refresh development plugin', () => {
  const project = () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'chrome-extension-refresh-'))
    fs.mkdirSync(path.join(root, 'modules/content'), { recursive: true })
    fs.writeFileSync(
      path.join(root, 'modules/content/index.tsx'),
      'import { App } from "./App";\nimport { createRoot } from "react-dom/client";\ncreateRoot(document.body).render(App);\n',
    )
    fs.writeFileSync(
      path.join(root, 'modules/content/App.tsx'),
      'import { useState } from "react";\nexport function App() {\n  const [count] = useState(0);\n  return <div>{count}</div>;\n}\n',
    )
    fs.writeFileSync(path.join(root, 'modules/popup.tsx'), 'export const popup = () => <div />;\n')
    return root
  }
  const context = (root: string) => ({
    async resolve(source: string, importer: string) {
      if (source === 'react') return { id: path.join(root, 'node_modules/react/index.js') }
      if (source === 'react-dom/client') return { id: path.join(root, 'node_modules/react-dom/client.js') }
      if (source.startsWith('.')) return { id: path.resolve(path.dirname(importer), `${source}.tsx`) }
      return null
    },
  })
  const pluginFor = async (root: string, entry: string) => {
    const plugin = createReactRefreshPlugin([entry], root) as never as {
      buildStart: (this: unknown) => Promise<void>
      resolveId: (source: string) => string | null
      load: (id: string) => string | null
      transform: (code: string, id: string) => Promise<{ code: string } | null>
    }
    await plugin.buildStart.call(context(root))
    return plugin
  }

  it('collects static and dynamic import specifiers', () => {
    expect(importSpecifiers('import a from "./a";\nexport { b } from "./b";\nconst c = await import("./c");\n', '/x/entry.ts')).toEqual(['./a', './b', './c'])
    expect(importSpecifiers('const broken = ;', '/x/entry.ts')).toEqual([])
  })

  it('registers components, injects the preamble and rewrites react-dom/client', async () => {
    const root = project()
    const entry = path.join(root, 'modules/content/index.tsx')
    const app = path.join(root, 'modules/content/App.tsx')
    // Vite normalizes module IDs to forward slashes; manifest entry paths are
    // native filesystem paths, including on Windows.
    const viteId = (file: string) => file.replaceAll('\\', '/')
    const plugin = await pluginFor(root, entry)
    expect(plugin.resolveId(REACT_REFRESH_PREAMBLE_ID)).toBe(REACT_REFRESH_PREAMBLE_ID)
    expect(plugin.resolveId(REACT_DOM_CLIENT_SHIM_ID)).toBe(REACT_DOM_CLIENT_SHIM_ID)
    expect(plugin.resolveId('unrelated')).toBeNull()
    expect(plugin.load(REACT_REFRESH_PREAMBLE_ID)).toContain('__REACT_DEVTOOLS_GLOBAL_HOOK__')
    expect(plugin.load(REACT_DOM_CLIENT_SHIM_ID)).toContain('__chromeExtensionReactRoots')
    expect(plugin.load('unrelated')).toBeNull()

    const entryResult = await plugin.transform(fs.readFileSync(entry, 'utf8'), viteId(entry))
    // Babel prints the NUL-prefixed specifier as an escape sequence.
    expect(entryResult?.code).toContain('\\0chrome-extension-react-refresh-preamble')
    expect(entryResult?.code).toContain('\\0chrome-extension-react-dom-client-shim')
    const appResult = await plugin.transform(fs.readFileSync(app, 'utf8'), viteId(app))
    expect(appResult?.code).toContain('$RefreshReg$')
    expect(appResult?.code).toContain('$RefreshSig$')
    expect(appResult?.code).not.toContain('react-refresh-preamble')

    const popup = path.join(root, 'modules/popup.tsx')
    expect(await plugin.transform(fs.readFileSync(popup, 'utf8'), viteId(popup))).toBeNull()
    fs.rmSync(root, { recursive: true, force: true })
  })

  it('resolves the refresh runtime from the plugin dependency when the project has none', async () => {
    const root = project()
    const plugin = await pluginFor(root, path.join(root, 'modules/content/index.tsx'))
    const runtime = plugin.resolveId('react-refresh/runtime')
    expect(typeof runtime).toBe('string')
    expect(fs.existsSync(runtime as string)).toBe(true)
    expect((runtime as string).replaceAll('\\', '/')).toMatch(/\/node_modules\/react-refresh\/runtime\.js$/)
    fs.rmSync(root, { recursive: true, force: true })
  })

  it('reuses one root per container and drops it on unmount', async () => {
    const root = project()
    const plugin = await pluginFor(root, path.join(root, 'modules/content/index.tsx'))
    const shim = plugin.load(REACT_DOM_CLIENT_SHIM_ID) as string
    const created: unknown[] = []
    const sandbox: Record<string, unknown> = {
      client: {
        createRoot: () => { const root = { render() {}, unmount() { (root as { unmounted?: boolean }).unmounted = true } }; created.push(root); return root },
        hydrateRoot: () => { const root = { render() {}, unmount() {} }; created.push(root); return root },
        version: '18.3.1',
      },
    }
    const module = { exports: {} as Record<string, unknown> }
    const evaluable = shim
      .replace(/^import \* as client from "react-dom\/client";\n/, '')
      .replace(/export function (\w+)/g, 'exports.$1 = function $1')
      .replace(/export const (\w+) = ([^;]+);/g, 'exports.$1 = $2;')
    runInNewContext(evaluable, Object.assign(sandbox, { exports: module.exports }))
    const createRoot = module.exports.createRoot as (container: unknown) => { unmount(): void }
    const container = {}
    const first = createRoot(container)
    expect(createRoot(container)).toBe(first)
    expect(created).toHaveLength(1)
    first.unmount()
    const second = createRoot(container)
    expect(second).not.toBe(first)
    expect(created).toHaveLength(2)
    fs.rmSync(root, { recursive: true, force: true })
  })

  it('stays inactive for content scripts without React', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'chrome-extension-plain-'))
    const entry = path.join(root, 'content.ts')
    fs.writeFileSync(entry, 'import { helper } from "./helper";\nhelper();\n')
    fs.writeFileSync(path.join(root, 'helper.ts'), 'export const helper = () => 1;\n')
    const plugin = await pluginFor(root, entry)
    expect(await plugin.transform(fs.readFileSync(entry, 'utf8'), entry)).toBeNull()
    fs.rmSync(root, { recursive: true, force: true })
  })
})
