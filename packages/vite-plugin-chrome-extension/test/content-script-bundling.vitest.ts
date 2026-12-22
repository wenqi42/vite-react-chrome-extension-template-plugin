import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { runInNewContext } from 'node:vm'
import { parse } from '@babel/parser'
import { traverseFast } from '@babel/types'
import { build } from 'vite'
import { describe, expect, it } from 'vitest'
import chromeExtension, { makeStandaloneContentChunk } from '../index.js'

const sources = {
  'content.js': `
    import { increment } from './state.js'
    globalThis.increment = increment
    globalThis.loadShared = () => import('./shared.js')
    globalThis.events.push('entry')
  `,
  'state.js': `
    export let count = 0
    export function increment() { ++count }
  `,
  'forward.js': `export * from './state.js'`,
  'shared.js': `
    import { count } from './forward.js'
    globalThis.events.push('shared')
    export function read() { return count }
  `,
}

async function checkLiveBindings(code: string) {
  const sandbox = { events: [] as string[] } as {
    events: string[]
    increment(): void
    loadShared(): Promise<{ read(): number }>
  }
  runInNewContext(code, sandbox)
  expect(sandbox.events).toEqual(['entry'])
  const first = await sandbox.loadShared()
  expect(first.read()).toBe(0)
  sandbox.increment()
  expect(first.read()).toBe(1)
  const again = await sandbox.loadShared()
  sandbox.increment()
  expect(again.read()).toBe(2)
  expect(sandbox.events).toEqual(['entry', 'shared'])
}

describe('standalone content script bundling', () => {
  it('keeps a live export * binding when a lazy chunk shares mutable state with the entry', async () => {
    const chunk = (fileName: keyof typeof sources, imports: string[], dynamicImports: string[] = []) => ({
      type: 'chunk', fileName, code: sources[fileName], imports, dynamicImports,
    })
    const code = await makeStandaloneContentChunk('content.js', {
      'content.js': chunk('content.js', ['state.js'], ['shared.js']),
      'state.js': chunk('state.js', []),
      'forward.js': chunk('forward.js', ['state.js']),
      'shared.js': chunk('shared.js', ['forward.js']),
    })
    expect(code).toBeDefined()
    await checkLiveBindings(code!)
  })

  it.each(['static', 'dynamic'])('emits one synchronous %s script with only the independent lazy file in WAR', async (mode) => {
    const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'content-bundling-')))
    try {
      const files = {
        ...sources,
        'content.js': `${sources['content.js']}\nglobalThis.loadIndependent = () => import('./independent.js')`,
        'independent.js': `export const value = 'independent module'`,
      }
      for (const [file, source] of Object.entries(files)) fs.writeFileSync(path.join(root, file), source)
      const matches = ['https://example.com/*']
      await build({
        root,
        configFile: false,
        logLevel: 'silent',
        plugins: [chromeExtension({
          pages: false,
          tailwind: false,
          ...(mode === 'static'
            ? { manifest: { content_scripts: [{ js: ['content.js'], matches }] } }
            : { contentScripts: { dynamic: ['content.js'] } }),
        })],
      })
      const read = (file: string) => fs.readFileSync(path.join(root, 'dist', file), 'utf8')
      const manifest = JSON.parse(read('manifest.json'))
      const scripts = mode === 'static'
        ? manifest.content_scripts[0].js
        : JSON.parse(read('chrome-extension-dynamic-scripts.json')).scripts.content.js
      expect(scripts).toHaveLength(1)
      const entry = read(scripts[0])
      const { program } = parse(entry, { sourceType: 'script', createImportExpressions: true })
      expect(program.body).toMatchObject([{
        type: 'ExpressionStatement',
        expression: {
          type: 'CallExpression',
          callee: { type: expect.stringMatching(/^(?:FunctionExpression|ArrowFunctionExpression)$/), async: false },
        },
      }])
      await checkLiveBindings(entry)

      const imports: string[] = []
      traverseFast(program, (node) => {
        if (node.type === 'ImportExpression' && node.source.type === 'StringLiteral') imports.push(node.source.value)
      })
      expect(imports).toHaveLength(1)
      const independent = path.posix.resolve('/', path.posix.dirname(scripts[0]), imports[0]).slice(1)
      const resources = manifest.web_accessible_resources.flatMap((group: { resources: string[] }) => group.resources)
      expect(resources.sort()).toEqual([scripts[0], independent].sort())
      const file = pathToFileURL(path.join(root, 'dist', independent)).href
      expect((await import(/* @vite-ignore */ file)).value).toBe('independent module')
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })
})
