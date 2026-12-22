/**
 * Condition 16 of docs/spec/acceptance/content-script-assets.md. Under `vite dev` with
 * `contentScripts: { hmr: true }`, a lifecycle content script imports a stylesheet with a
 * large background image and runs import('./lazy'). After the first injection, after a
 * stylesheet edit and after a script edit, the background loads from the extension and the
 * lazy value reaches the script, while the host page is never navigated. Node 22+ required.
 */
import assert from 'node:assert/strict'
import { createServer as createHttpServer } from 'node:http'
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { browserLaunchOptions } from './browser.mjs'

const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const parameters = process.argv.slice(2)
const flag = name => (parameters.includes(name) ? parameters[parameters.indexOf(name) + 1] : undefined)
const evidenceDir = path.resolve(flag('--evidence') ?? path.join(repository, '.cache', 'browser-tests', 'content-script-assets-hmr'))
const temporary = await realpath(await mkdtemp(path.join(tmpdir(), 'content-script-assets-hmr-')))
const fixture = path.join(temporary, 'fixture')
const extensionName = 'Content script assets HMR verifier'
const extensionOnly = { resources: ['extension-only.txt'], extension_ids: ['a'.repeat(32)] }
const report = { status: 'FAIL', startedAt: new Date().toISOString(), phases: [], errors: [], network: {} }
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
let server
let host
let context

async function until(operation, description, timeout = 30_000) {
  const deadline = Date.now() + timeout
  let last
  while (Date.now() < deadline) {
    try {
      const value = await operation()
      if (value) return value
    } catch (error) { last = error }
    await pause(100)
  }
  throw new Error(`${description} timed out${last ? `: ${last.message}` : ''}`)
}
const write = async (name, content) => {
  const filename = path.join(fixture, name)
  await mkdir(path.dirname(filename), { recursive: true })
  await writeFile(filename, content)
}

function crc32(buffer) {
  let crc = ~0
  for (const byte of buffer) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1))
  }
  return ~crc >>> 0
}
function pngChunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const checksum = Buffer.alloc(4)
  checksum.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, checksum])
}
/** Square RGBA noise PNG. It does not compress, so it stays above Vite's 4 KB inline limit. */
function png(size, seed) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header.set([8, 6, 0, 0, 0], 8)
  let state = seed >>> 0
  const rows = []
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 4)
    for (let x = 0; x < size; x++) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      row.writeUInt32BE((state | 0xff) >>> 0, 1 + x * 4)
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

const entry = revision => `import { defineContentScript } from '@vite-react-chrome-extension/plugin/client'
import { setCount } from './shared'
import './assets.css'
const revision = ${revision}
void defineContentScript('assets-hmr', () => {
  const root = globalThis.document.createElement('section')
  root.id = 'hmr-assets'
  root.dataset.revision = String(revision)
  globalThis.document.body.append(root)
  import('./lazy').then((module) => { root.dataset.lazy = module.value + ':' + revision })
  setCount(10 + revision)
  import('./shared-lazy').then(module => {
    setCount(20 + revision)
    root.dataset.shared = module.initial + ':' + module.read()
  })
  return () => { root.remove() }
})
`
const stylesheet = (image, border) => `#hmr-assets { display: block; width: 60px; height: 60px; border-top: ${border} solid rgb(1, 2, 3); background-image: url(./${image}); }\n`

function snapshot() {
  const element = globalThis.document.querySelector('#hmr-assets')
  if (!element) return null
  const computed = globalThis.getComputedStyle(element)
  return {
    count: globalThis.document.querySelectorAll('#hmr-assets').length,
    revision: element.dataset.revision,
    lazy: element.dataset.lazy ?? null,
    shared: element.dataset.shared ?? null,
    backgroundImage: computed.backgroundImage,
    borderTopWidth: computed.borderTopWidth,
  }
}

try {
  await mkdir(evidenceDir, { recursive: true })
  await mkdir(fixture, { recursive: true })
  await symlink(path.join(repository, 'node_modules'), path.join(fixture, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir')
  await write('package.json', '{"type":"module","private":true}')
  await write('vite.config.mjs', `import chromeExtension, { defineBackground } from '@vite-react-chrome-extension/plugin'
export default {
  base: './',
  plugins: [chromeExtension({
    tailwind: false,
    contentScripts: { hmr: true },
    background: defineBackground('modules/background/background.ts'),
    manifest: {
      name: ${JSON.stringify(extensionName)}, version: '1.0.0',
      content_scripts: [{ matches: ['http://127.0.0.1/*'], js: ['modules/content/assets.ts'] }],
      web_accessible_resources: [${JSON.stringify(extensionOnly)}],
    },
  })],
}
`)
  await write('modules/background/background.ts', "console.log('assets HMR worker ready')\n")
  await write('public/extension-only.txt', 'Extension only')
  await write('modules/content/assets.ts', entry(0))
  await write('modules/content/lazy.ts', "export const value = 'lazy-hmr'\n")
  await write('modules/content/counter.ts', 'export let count = 0\nexport function setCount(value: number) { count = value }\n')
  await write('modules/content/shared.ts', "export * from './counter'\n")
  await write('modules/content/shared-lazy.ts', "import { count } from './shared'\nexport const initial = count\nexport const read = () => count\n")
  await write('modules/content/assets.css', stylesheet('bg.png', '1px'))
  await write('modules/content/bg.png', png(58, 11))
  await write('modules/content/bg2.png', png(59, 12))

  server = await createServer({
    root: fixture,
    configFile: path.join(fixture, 'vite.config.mjs'),
    clearScreen: false,
    logLevel: 'warn',
    server: { host: '127.0.0.1', port: 0, strictPort: false },
  })
  await server.listen()
  const devOrigin = `http://127.0.0.1:${server.httpServer.address().port}`
  const status = async () => (await fetch(`${devOrigin}/__chrome_extension_dev_status__`)).json()
  const published = async previous => until(async () => {
    const value = await status()
    return value.revision > previous && !value.building && !value.error && value
  }, `dev build after revision ${previous}`)
  report.initialStatus = await published(0)
  const dist = path.join(fixture, 'dist')

  host = createHttpServer((_request, response) => {
    response.setHeader('Content-Type', 'text/html; charset=utf-8')
    response.end('<!doctype html><html><head><meta charset="utf-8"><title>Assets HMR host</title><link rel="icon" href="data:,"></head><body><h1>Host page</h1></body></html>')
  })
  await new Promise(resolve => host.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${host.address().port}`

  const profile = path.join(temporary, 'profile')
  await mkdir(path.join(profile, 'Default'), { recursive: true })
  await writeFile(path.join(profile, 'Default', 'Preferences'), JSON.stringify({ extensions: { ui: { developer_mode: true } } }))
  context = await chromium.launchPersistentContext(profile, browserLaunchOptions({
    headless: !parameters.includes('--headed'),
    args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`, '--no-first-run', '--no-default-browser-check'],
  }))
  report.browserVersion = context.browser()?.version() ?? null
  context.on('weberror', event => report.errors.push({ type: 'exception', message: event.error().message, page: event.page()?.url() }))
  context.on('console', message => {
    if (message.type() === 'error') report.errors.push({ type: 'console', message: message.text(), page: message.page()?.url() })
  })
  context.on('requestfinished', async request => {
    if (!request.url().startsWith('chrome-extension://')) return
    const response = await request.response().catch(() => null)
    report.network[request.url()] = { status: response?.status() ?? null }
  })
  context.on('requestfailed', request => {
    if (request.url().startsWith('chrome-extension://')) report.network[request.url()] = { failed: request.failure()?.errorText ?? 'failed' }
  })
  const manager = await context.newPage()
  await manager.goto('chrome://extensions/')
  await manager.evaluate(async () => { await globalThis.chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true }) })
  const installed = () => manager.evaluate(() => new Promise(resolve => {
    globalThis.chrome.developerPrivate.getExtensionsInfo({ includeDisabled: true, includeTerminated: true }, resolve)
  }))
  const extension = await until(async () => (await installed()).find(item => item.name === extensionName), 'Chromium loads the development extension', 15_000)
  report.extensionId = extension.id

  const page = await context.newPage()
  let navigations = 0
  page.on('framenavigated', frame => { if (frame === page.mainFrame()) navigations += 1 })
  await page.goto(`${origin}/hmr/page`)

  async function check(phase, expected) {
    const matches = value => value && value.revision === expected.revision && value.lazy === expected.lazy && value.shared !== null && value.borderTopWidth === expected.border && value
    const state = await until(async () => matches(await page.evaluate(snapshot)), `${phase}: revision ${expected.revision}, lazy value ${expected.lazy} and border ${expected.border}`)
      .catch(async error => {
        throw new Error(`${error.message}; current ${JSON.stringify(await page.evaluate(snapshot))}; errors ${JSON.stringify(report.errors)}`)
      })
    const url = /url\("?([^")]+)"?\)/.exec(state.backgroundImage)?.[1]
    const manifest = JSON.parse(await readFile(path.join(dist, 'manifest.json'), 'utf8'))
    const record = { phase, ...state, url, worker: manifest.background.service_worker, war: manifest.web_accessible_resources }
    report.phases.push(record)
    assert.equal(state.count, 1, `${phase}: one mounted element`)
    assert.equal(state.shared, expected.shared, `${phase}: the lazy module reads both updates to this injection's counter`)
    assert.ok(typeof url === 'string' && url.startsWith(`chrome-extension://${extension.id}/`), `${phase}: background-image starts with chrome-extension://${extension.id}/ (got ${state.backgroundImage})`)
    record.request = await until(() => report.network[url], `${phase}: a request for ${url}`, 10_000)
    assert.deepEqual(record.request, { status: 200 }, `${phase}: request for ${url}`)
    record.probeWidth = await page.evaluate(source => new Promise(resolve => {
      const image = new globalThis.Image()
      image.onload = () => resolve(image.naturalWidth)
      image.onerror = () => resolve(-1)
      image.src = source
    }), url)
    assert.equal(record.probeWidth, expected.width, `${phase}: background image width`)
    await page.screenshot({ path: path.join(evidenceDir, `${phase}.png`) })
    console.log(`PASS ${phase}`)
  }

  await check('first-injection', { revision: '0', lazy: 'lazy-hmr:0', shared: '10:20', border: '1px', width: 58 })
  let revision = (await status()).revision
  await write('modules/content/assets.css', stylesheet('bg2.png', '4px'))
  revision = (await published(revision)).revision
  await check('stylesheet-update', { revision: '0', lazy: 'lazy-hmr:0', shared: '10:20', border: '4px', width: 59 })
  await write('modules/content/assets.ts', entry(1))
  revision = (await published(revision)).revision
  await check('script-update', { revision: '1', lazy: 'lazy-hmr:1', shared: '11:21', border: '4px', width: 59 })
  await write('modules/content/lazy.ts', "export const value = 'lazy-updated'\n")
  await published(revision)
  await check('lazy-update', { revision: '1', lazy: 'lazy-updated:1', shared: '11:21', border: '4px', width: 59 })

  report.navigations = navigations
  assert.equal(navigations, 1, 'the host page is never navigated after the first load')
  await pause(300)
  const after = (await installed()).find(item => item.id === extension.id)
  report.extensionErrors = [...(after?.runtimeErrors ?? []), ...(after?.manifestErrors ?? [])].map(item => item.message)
  assert.deepEqual(report.errors, [], 'pages report no errors')
  assert.deepEqual(report.extensionErrors, [], 'Chromium reports no extension errors')
  for (const { phase, worker, war } of report.phases) {
    assert.deepEqual(war.filter(group => group.extension_ids), [extensionOnly], `${phase}: preserve the extension-only group`)
    const resources = war.filter(group => group.matches?.length).flatMap(group => group.resources)
    const exposed = [worker, ...extensionOnly.resources].filter(file => resources.some(resource => {
      const pattern = resource.replace(/^\//, '').replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*')
      return new RegExp(`^${pattern}$`).test(file)
    }))
    assert.deepEqual(exposed, [], `${phase}: worker and extension-only files must stay outside website WAR ${JSON.stringify(resources)}`)
  }
  report.status = 'PASS'
} catch (error) {
  report.failure = error.stack || String(error)
  console.error(report.failure)
  process.exitCode = 1
} finally {
  report.finishedAt = new Date().toISOString()
  await context?.close()
  await server?.close()
  await new Promise(resolve => (host ? host.close(resolve) : resolve()))
  await mkdir(evidenceDir, { recursive: true })
  await writeFile(path.join(evidenceDir, 'report.json'), JSON.stringify(report, null, 2))
  console.log(JSON.stringify({ status: report.status, browser: report.browserVersion, phases: report.phases, errors: report.errors, extensionErrors: report.extensionErrors, failure: report.failure }, null, 2))
  if (!parameters.includes('--keep')) await rm(temporary, { recursive: true, force: true })
}
