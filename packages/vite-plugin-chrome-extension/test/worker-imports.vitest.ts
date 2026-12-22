import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { afterEach, describe, expect, it } from 'vitest'
import chromeExtension, { defineBackground, type BackgroundBuildOptions } from '../index.js'
import { diagnoseExtension, type DoctorReport } from '../doctor.js'

const roots: string[] = []
const manifest = { manifest_version: 3, name: 'Worker imports', version: '1.0.0' }
const background = { service_worker: 'workers/main.js', type: 'module' }
const doctorBin = fileURLToPath(new URL('../dist/doctor.js', import.meta.url))

afterEach(() => {
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true })
})

function fixture(files: Record<string, string>) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'worker-imports-')))
  roots.push(root)
  for (const [name, contents] of Object.entries(files)) {
    const file = path.join(root, name)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, contents)
  }
  return root
}

async function buildWorker(entry?: string | BackgroundBuildOptions) {
  const root = fixture({
    'index.html': '<!doctype html><title>Worker imports</title>',
    'src/main.ts': "import { value } from './helper'\nconsole.log(value)",
    'src/helper.ts': "export const value = 'worker-helper'",
    'public/worker.js': "import { value } from './helper.js'\nconsole.log(value)",
    'public/helper.js': "export const value = 'worker-helper'",
    'public/classic.js': "importScripts('classic-helper.js')",
    'public/classic-helper.js': "console.log('classic-helper')",
  })
  await build({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: [chromeExtension({
      tailwind: false,
      manifest: entry ? manifest : { ...manifest, background: { service_worker: 'classic.js' } },
      background: entry,
    })],
  })
  const read = (file: string) => fs.readFileSync(path.join(root, 'dist', file), 'utf8')
  const { background: worker } = JSON.parse(read('manifest.json'))
  const code = read(worker.service_worker)
  if (!entry) {
    expect(code).toContain("importScripts('classic-helper.js')")
    expect(read('classic-helper.js')).toContain('classic-helper')
  } else if (typeof entry === 'string') {
    expect(code).toContain("from './helper.js'")
    expect(read('helper.js')).toContain('worker-helper')
  } else {
    expect(code).toContain('worker-helper')
  }
  return worker
}

function output(files: Record<string, string>, fields: Record<string, unknown> = { background }) {
  const root = fixture({ 'manifest.json': JSON.stringify({ ...manifest, ...fields }), ...files })
  return { root, dist: root }
}

function expectErrors(report: DoctorReport, dist: string, files: string[]) {
  const issues = report.issues.filter((issue) => issue.code === 'SERVICE_WORKER_DYNAMIC_IMPORT')
  expect(issues.map((issue) => path.resolve(dist, issue.file ?? '')).sort())
    .toEqual(files.map((file) => path.resolve(dist, file)).sort())
  for (const issue of issues) {
    expect(issue.level).toBe('error')
    expect(issue.hint).toMatch(/static\s+imports?/i)
  }
  expect(report.ok).toBe(false)
}

describe('service worker imports', () => {
  it('defaults a public background and a built source entry to module workers', async () => {
    expect(await buildWorker('worker.js')).toMatchObject({ type: 'module', service_worker: 'worker.js' })
    expect(await buildWorker(defineBackground('src/main.ts'))).toMatchObject({ type: 'module' })
  })

  it('preserves a classic worker explicitly configured in the Manifest without type', async () => {
    expect(await buildWorker()).toEqual({ service_worker: 'classic.js' })
  })

  it.each([
    ['literal', "import('./lazy.js')"],
    ['variable', 'import /* comment */ (event.data)'],
  ])('rejects a %s dynamic import through the Doctor CLI and API', async (_kind, expression) => {
    const { root, dist } = output({
      'workers/main.js': `self.onmessage = event => ${expression}`,
      'workers/lazy.js': 'export const value = 1',
    })
    const result = spawnSync(process.execPath, [doctorBin, '--root', root, '--dist', dist, '--json'], {
      encoding: 'utf8',
    })
    expect(result.error).toBeUndefined()
    expectErrors(JSON.parse(result.stdout), dist, [background.service_worker])
    expect(result.status, result.stderr).toBe(1)
    expectErrors(await diagnoseExtension({ root, dist }), dist, [background.service_worker])
  })

  it('follows static imports and re-exports through cycles and reports each offending file once', async () => {
    const project = output({
      'workers/main.js': "import './first.js'\nimport '../shared/index.js'",
      'workers/first.js': "import './main.js'\nimport '../shared/index.js'\nimport('./lazy.js')",
      'workers/lazy.js': 'export const value = 1',
      'shared/index.js': "export { load } from './named.js'\nexport * from './all.js'",
      'shared/named.js': 'export function load(url) { return import(url) }',
      'shared/all.js': "export const other = url => url ? import(url) : import('../workers/lazy.js')",
    })
    expectErrors(await diagnoseExtension(project), project.dist, ['workers/first.js', 'shared/named.js', 'shared/all.js'])
  })

  it.each([true, false])('ignores comments, strings and non-worker lazy imports (worker present: %s)', async (withWorker) => {
    const project = output({
      'workers/main.js': `import './normal.js'
        // import('./missing.js')
        /* import(specifier) */
        console.log("import('./missing.js')")`,
      'workers/normal.js': 'export const value = 1',
      'popup.html': '<!doctype html><script type="module" src="popup.js"></script>',
      'popup.js': "import('./lazy.js')",
      'content.js': "import(chrome.runtime.getURL('lazy.js'))",
      'lazy.js': 'export const value = 1',
    }, {
      ...(withWorker ? { background } : {}),
      action: { default_popup: 'popup.html' },
      content_scripts: [{ matches: ['https://example.com/*'], js: ['content.js'] }],
      web_accessible_resources: [{ matches: ['https://example.com/*'], resources: ['lazy.js'] }],
    })
    const report = await diagnoseExtension(project)
    expect(report.issues.filter((issue) => issue.code === 'SERVICE_WORKER_DYNAMIC_IMPORT')).toEqual([])
    expect(report.ok, JSON.stringify(report.issues)).toBe(true)
  })
})
