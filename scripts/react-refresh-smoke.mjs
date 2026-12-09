#!/usr/bin/env node
/** React Fast Refresh acceptance for content scripts. Node 22+ and Chrome for Testing required. */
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
const temporary = await realpath(await mkdtemp(path.join(tmpdir(), 'react-refresh-verifier-')))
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
const app = (label, extraHook = false) => `import React from 'react'
import { useState } from 'react'
export function App() {
  const [count, setCount] = useState(0)
  ${extraHook ? "const [extra] = useState('extra')" : ''}
  return (
    <div id="rfr-app">
      <span id="rfr-label">${label}</span>
      <button id="rfr-inc" onClick={() => setCount(value => value + 1)}>count: {count}</button>
      ${extraHook ? '<span id="rfr-extra">{extra}</span>' : ''}
    </div>
  )
}
`

try {
  await mkdir(fixture)
  await symlink(path.join(repository, 'node_modules'), path.join(fixture, 'node_modules'))
  await write('package.json', '{"type":"module","private":true}')
  await write('vite.config.mjs', `import chromeExtension, { defineBackground } from '@vite-react-chrome-extension/plugin'
export default {
  base: './',
  plugins: [chromeExtension({
    tailwind: false,
    contentScripts: { hmr: true },
    background: defineBackground('modules/background/background.ts'),
    manifest: {
      name: 'React Fast Refresh verifier', version: '1.0.0',
      content_scripts: [{ matches: ['http://127.0.0.1/*'], js: ['modules/content/index.tsx'] }]
    }
  })]
}`)
  await write('modules/background/background.ts', 'globalThis.__workerBoot = crypto.randomUUID()')
  await write('modules/content/index.tsx', `import React from 'react'
import { createRoot } from 'react-dom/client'
import { defineContentScript } from '@vite-react-chrome-extension/plugin/client'
import { App } from './App'

void defineContentScript('react-refresh-verifier', ({ signal }) => {
  const dataset = document.documentElement.dataset
  dataset.rfrExecutions = String(Number(dataset.rfrExecutions || '0') + 1)
  dataset.rfrPersisted = String(Boolean(globalThis.__chromeExtensionReactModules))
  dataset.rfrRoots = String(globalThis.__chromeExtensionReactRoots ? globalThis.__chromeExtensionReactRoots.size : -1)
  const container = document.getElementById('rfr-root')
    ?? document.body.appendChild(Object.assign(document.createElement('div'), { id: 'rfr-root' }))
  // The root stays mounted across replacements so Fast Refresh can update it in place.
  createRoot(container).render(<App />)
  const onPing = () => { dataset.pings = String(Number(dataset.pings || '0') + 1) }
  document.addEventListener('verifier-ping', onPing, { signal })
})
`)
  await write('modules/content/App.tsx', app('version one'))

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
          if (request.url.includes('strict')) response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'none'; style-src 'none'; img-src 'none'; connect-src 'none'")
          response.setHeader('Content-Type', 'text/html')
          response.end('<!doctype html><title>React refresh host</title><body><h1 id="host">host state</h1></body>')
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
  report.devManifest = manifest
  const contentFile = manifest.content_scripts[0].js[0]
  const contentSource = await readFile(path.join(dist, contentFile), 'utf8')
  report.contentScript = {
    file: contentFile,
    refreshRegistrations: (contentSource.match(/\$RefreshReg\$\([^)]*\)/g) || []),
    persistKeys: contentSource.match(/const __persistKeys = (\{.*?\});/)?.[1] ?? null,
    loadsPreambleFirst: /__load\("assets\/chrome-extension-react-refresh-preamble[^"]*"\);\n__load\(/.test(contentSource),
    performsRefresh: contentSource.includes('performReactRefresh'),
  }
  console.log(JSON.stringify(report.contentScript, null, 2))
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
    if (message.type() === 'warning' && /Fast Refresh|shimmed|DevTools/.test(message.text())) report.errors.push({ type: 'warning', message: message.text(), page: message.page()?.url() })
  })
  const manager = await context.newPage()
  await manager.goto('chrome://extensions/')
  await manager.evaluate(async () => { await globalThis.chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true }) })
  const worker = context.serviceWorkers().find(value => value.url().startsWith('chrome-extension://'))
    ?? await context.waitForEvent('serviceworker', { timeout: 20_000 })
  report.worker = worker.url()

  const openHost = async route => {
    const page = await context.newPage()
    const navigations = { count: 0 }
    page.on('framenavigated', frame => { if (frame === page.mainFrame()) navigations.count += 1 })
    await page.goto(`${origin}${route}`)
    await page.evaluate(() => { globalThis.__hostNonce = 'host-' + crypto.randomUUID() })
    return { page, navigations }
  }
  const read = page => page.evaluate(() => {
    const doc = globalThis.document
    return {
      label: doc.querySelector('#rfr-label')?.textContent ?? null,
      button: doc.querySelector('#rfr-inc')?.textContent ?? null,
      apps: doc.querySelectorAll('#rfr-app').length,
      roots: doc.querySelectorAll('#rfr-root > *').length,
      executions: doc.documentElement.dataset.rfrExecutions ?? null,
      persisted: doc.documentElement.dataset.rfrPersisted ?? null,
      cachedRoots: doc.documentElement.dataset.rfrRoots ?? null,
      hostNonce: globalThis.__hostNonce,
    }
  })

  const strict = await openHost('/host/strict')
  await until(async () => (await read(strict.page)).label === 'version one', 'initial React mount under strict CSP')
  await strict.page.locator('#rfr-inc').click()
  await strict.page.locator('#rfr-inc').click()
  await strict.page.locator('#rfr-inc').click()
  assert.equal((await read(strict.page)).button, 'count: 3')
  pass('initial mount and state under strict host CSP', { snapshot: await read(strict.page) })

  await write('modules/content/App.tsx', app('version two'))
  await until(async () => (await read(strict.page)).label === 'version two', 'component update without navigation')
  const updated = await read(strict.page)
  console.log('after update:', JSON.stringify(updated))
  assert.equal(updated.button, 'count: 3', 'hooks state must survive a component edit')
  assert.equal(updated.apps, 1)
  assert.equal(updated.roots, 1)
  assert.equal(strict.navigations.count, 1, 'host page must not navigate')
  assert.ok(updated.hostNonce, 'host page state must survive')
  pass('component edit updates in place and preserves state', { snapshot: updated, navigations: strict.navigations.count })

  await write('modules/content/App.tsx', app('version three', true))
  await until(async () => (await read(strict.page)).label === 'version three', 'hook signature update')
  const signature = await read(strict.page)
  assert.equal(signature.button, 'count: 0', 'a changed hook signature resets that component state')
  assert.equal(signature.apps, 1)
  assert.equal(strict.navigations.count, 1)
  pass('hook signature change resets component state without remounting the root', { snapshot: signature })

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
