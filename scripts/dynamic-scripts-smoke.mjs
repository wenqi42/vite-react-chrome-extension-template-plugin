#!/usr/bin/env node
/** Dynamic content script acceptance. Node 22+ and Chrome for Testing required. */
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { chromium } from 'playwright-core'

const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const parameters = process.argv.slice(2)
const flag = name => (parameters.includes(name) ? parameters[parameters.indexOf(name) + 1] : undefined)
const chrome = flag('--chrome') ?? process.env.CHROME_PATH
assert.ok(chrome, 'Pass --chrome <Chrome for Testing>')
const temporary = await realpath(await mkdtemp(path.join(tmpdir(), 'dynamic-scripts-verifier-')))
const fixture = path.join(temporary, 'fixture')
const report = { status: 'FAIL', startedAt: new Date().toISOString(), checks: [], errors: [] }
let server
let context
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
const write = async (name, text) => {
  const filename = path.join(fixture, name)
  await mkdir(path.dirname(filename), { recursive: true })
  await writeFile(filename, text)
}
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
const pass = (name, details = {}) => {
  report.checks.push({ name, status: 'PASS', ...details })
  console.log(`PASS ${name}`)
}

try {
  await mkdir(fixture)
  await symlink(path.join(repository, 'node_modules'), path.join(fixture, 'node_modules'))
  await write('package.json', '{"type":"module","private":true}')
  const native = parameters.includes('--native')
  await write('vite.config.mjs', `import chromeExtension, { defineBackground } from '@vite-react-chrome-extension/plugin'
export default {
  base: './',
  plugins: [chromeExtension({
    tailwind: false,
    pages: false,
    background: defineBackground('modules/background/background.ts'),
    ${native ? '' : "contentScripts: { dynamic: ['modules/scripts/highlight.ts'] },"}
    manifest: {
      name: 'Dynamic script verifier', version: '1.0.0',
      permissions: ['scripting'],
      host_permissions: ['http://127.0.0.1/*'],
    }
  })]
}`)
  await write('modules/background/background.ts', native ? `const register = async () => {
  const script = { js: ['../scripts/highlight.ts'], css: ['../scripts/highlight.css'] }
  await chrome.scripting.registerContentScripts([{
    id: 'highlight', matches: ['http://127.0.0.1/*'], js: script.js, css: script.css, runAt: 'document_end',
  }])
  globalThis.__dynamicRegistered = script
}
chrome.runtime.onInstalled.addListener(register)
chrome.runtime.onStartup.addListener(register)
` : `const register = async () => {
  const map = await (await fetch(chrome.runtime.getURL('chrome-extension-dynamic-scripts.json'))).json()
  const script = map.scripts.highlight
  await chrome.scripting.registerContentScripts([{
    id: 'highlight', matches: ['http://127.0.0.1/*'], js: script.js, css: script.css, runAt: 'document_end',
  }])
  globalThis.__dynamicRegistered = script
}
chrome.runtime.onInstalled.addListener(register)
chrome.runtime.onStartup.addListener(register)
`)
  await write('modules/scripts/highlight.ts', `import { label } from './label'
import './highlight.css'
const marker = document.createElement('div')
marker.id = 'dynamic-marker'
marker.textContent = label
document.body.append(marker)
document.documentElement.dataset.dynamic = label
`)
  await write('modules/scripts/label.ts', "export const label = 'dynamic-one'\n")
  await write('modules/scripts/highlight.css', '#dynamic-marker { color: rgb(1, 2, 3); }\n')

  server = await createServer({
    root: fixture,
    configFile: path.join(fixture, 'vite.config.mjs'),
    clearScreen: false,
    logLevel: 'warn',
    server: { host: '127.0.0.1', port: 0, strictPort: false },
    plugins: [{
      name: 'verifier-host',
      configureServer(vite) {
        vite.middlewares.use((request, response, next) => {
          if (!request.url?.startsWith('/host')) return next()
          response.setHeader('Content-Type', 'text/html')
          response.end('<!doctype html><title>Dynamic script host</title><link rel="icon" href="data:,"><body><h1 id="host">host</h1></body>')
        })
      },
    }],
  })
  await server.listen()
  const origin = `http://127.0.0.1:${server.httpServer.address().port}`
  const status = async () => (await fetch(`${origin}/__chrome_extension_dev_status__`)).json()
  await until(async () => {
    const value = await status()
    return value.revision > 0 && !value.building && !value.error && value
  }, 'first successful dev build')

  const dist = path.join(fixture, 'dist')
  const manifest = JSON.parse(await readFile(path.join(dist, 'manifest.json'), 'utf8'))
  const map = JSON.parse(await readFile(path.join(dist, 'chrome-extension-dynamic-scripts.json'), 'utf8'))
  report.manifest = { content_scripts: manifest.content_scripts ?? null, web_accessible_resources: manifest.web_accessible_resources }
  report.map = map
  assert.equal(manifest.content_scripts, undefined, 'dynamic scripts must stay out of the manifest')
  assert.deepEqual(Object.keys(map.scripts), ['highlight'])
  pass('build emits stable script names and the runtime map', { map })

  const profile = path.join(temporary, 'profile')
  await mkdir(path.join(profile, 'Default'), { recursive: true })
  await writeFile(path.join(profile, 'Default', 'Preferences'), JSON.stringify({ extensions: { ui: { developer_mode: true } } }))
  context = await chromium.launchPersistentContext(profile, {
    executablePath: chrome,
    headless: !parameters.includes('--headed'),
    ignoreDefaultArgs: ['--disable-extensions'],
    args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`, '--no-first-run', '--no-default-browser-check'],
  })
  report.browserVersion = context.browser().version()
  context.on('weberror', event => report.errors.push({ type: 'exception', message: event.error().message, page: event.page()?.url() }))
  context.on('console', message => {
    if (message.type() === 'error') report.errors.push({ type: 'console', message: message.text(), page: message.page()?.url() })
  })
  const manager = await context.newPage()
  await manager.goto('chrome://extensions/')
  await manager.evaluate(async () => { await globalThis.chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true }) })
  const worker = context.serviceWorkers().find(value => value.url().startsWith('chrome-extension://'))
    ?? await context.waitForEvent('serviceworker', { timeout: 20_000 })

  const registered = () => worker.evaluate(() => globalThis.__dynamicRegistered ?? null)
  await until(registered, 'worker registers the dynamic script')

  const host = await context.newPage()
  await host.goto(`${origin}/host`)
  await until(async () => (await host.evaluate(() => globalThis.document.documentElement.dataset.dynamic)) === 'dynamic-one', 'registered script runs on a matching page')
  const applied = await host.evaluate(() => {
    const doc = globalThis.document
    return {
      text: doc.querySelector('#dynamic-marker')?.textContent,
      color: globalThis.getComputedStyle(doc.querySelector('#dynamic-marker')).color,
    }
  })
  assert.equal(applied.text, 'dynamic-one')
  assert.equal(applied.color, 'rgb(1, 2, 3)')
  const state = await registered()
  assert.deepEqual(state.js, map.scripts.highlight.js)
  for (const file of [...state.js, ...state.css]) await readFile(path.join(dist, file))
  pass('registerContentScripts injects the script and its css', { applied, state })

  const tabId = await worker.evaluate(async hostOrigin => (await chrome.tabs.query({})).find(tab => tab.url?.startsWith(hostOrigin))?.id, origin)
  const result = await worker.evaluate(
    ({ id, files }) => chrome.scripting.executeScript({ target: { tabId: id }, files })
      .then(results => `injected:${results.length}`, error => `error:${error.message}`),
    { id: tabId, files: map.scripts.highlight.js },
  )
  assert.equal(result, 'injected:1')
  await until(async () => (await host.evaluate(() => globalThis.document.querySelectorAll('#dynamic-marker').length)) === 2, 'executeScript injection')
  pass('executeScript with the mapped file injects without module errors', { result })

  const before = await status()
  await write('modules/scripts/label.ts', "export const label = 'dynamic-two'\n")
  await until(async () => {
    const value = await status()
    return value.revision > before.revision && !value.building && !value.error && value
  }, 'dynamic script rebuild')
  const after = await status()
  assert.notEqual(after.runtimeSnapshot, before.runtimeSnapshot, 'a dynamic script change must change the runtime fingerprint')
  assert.equal(after.reloadExtension, true, 'dynamic script changes reload the extension')
  pass('dynamic script change triggers a full extension reload', { revision: after.revision })

  assert.deepEqual(report.errors, [], 'no page errors')
  report.status = 'PASS'
} catch (error) {
  report.failure = error.stack || String(error)
  console.error(report.failure)
  process.exitCode = 1
} finally {
  report.finishedAt = new Date().toISOString()
  console.log(JSON.stringify({ status: report.status, browser: report.browserVersion, checks: report.checks.map(check => check.name), errors: report.errors, failure: report.failure }, null, 2))
  await context?.close()
  await server?.close()
  await rm(temporary, { recursive: true, force: true })
}
