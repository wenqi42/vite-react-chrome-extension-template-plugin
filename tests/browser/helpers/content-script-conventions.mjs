import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import chromeExtension, { defineBackground } from '@vite-react-chrome-extension/plugin'
import { chromium } from 'playwright'
import { build } from 'vite'
import { browserLaunchOptions } from './browser.mjs'

const [scenario, world] = process.argv.slice(2)
const discovered = scenario === 'discovered'
const dynamic = scenario === 'dynamic'
const direct = scenario === 'direct'
const folded = scenario === 'folded'
const folder = discovered ? 'modules/contentScripts' : 'src'
const root = await realpath(await mkdtemp(path.join(tmpdir(), 'content-script-conventions-')))
const dist = path.join(root, 'dist')
const readJSON = async file => JSON.parse(await readFile(path.join(dist, file), 'utf8'))
const matches = ['http://127.0.0.1/*']
const manifest = { name: 'Content script conventions', version: '1.0.0' }
const options = { tailwind: false, manifest }
const files = {
  [`${folder}/parts/shared.ts`]: `
    const data = document.documentElement.dataset
    data.helpers = String(Number(data.helpers || 0) + 1)
    export let count = 0
    export function bump() { count++ }
  `,
  [`${folder}/entry.ts`]: `
    import { bump } from './parts/shared'
    const data = document.documentElement.dataset
    globalThis.__contentEntry = true
    data.entries = String(Number(data.entries || 0) + 1)
    bump()
    bump()
    ${direct ? "import('./parts/shared').then(m => m.count)" : "import('./parts/lazy').then(m => m.read())"}
      .then(value => { data.results = (data.results || '') + value }, error => { data.error = String(error) })
  `,
}
if (!direct) {
  files[`${folder}/parts/lazy.ts`] = `
    import { bump, count } from './shared'
    const data = document.documentElement.dataset
    data.lazy = String(Number(data.lazy || 0) + 1)
    bump()
    export async function read() { return ${scenario === 'nested' || folded ? "(await import('./shared')).count" : 'count'} }
  `
}
if (dynamic) {
  options.pages = false
  options.background = defineBackground('background.ts')
  manifest.host_permissions = matches
  files['background.ts'] = `globalThis.inject = tabId => chrome.scripting.executeScript({ target: { tabId }, files: ['src/entry.ts'] })`
} else if (folded) {
  options.pages = false
  manifest.content_scripts = [{ matches, world, js: ['src/entry.ts'] }]
} else {
  files['modules/popup/index.html'] = '<!doctype html><script type="module" src="./main.ts"></script>'
  if (discovered) {
    files['modules/popup/main.ts'] = "document.title = 'Popup'"
    files[`${folder}/style.css`] = '#probe { color: rgb(12, 34, 56) }'
  } else {
    manifest.content_scripts = [{ matches, world, js: ['src/entry.ts'] }]
    files['modules/popup/main.ts'] = `import { count } from '../../src/parts/shared'
      document.title = 'Popup ' + count`
  }
}

const server = createServer((_, response) => {
  response.setHeader('Content-Type', 'text/html')
  response.end('<!doctype html><link rel="icon" href="data:,"><p id="probe">Host</p>')
})
let context
try {
  for (const [name, text] of Object.entries(files)) {
    const file = path.join(root, name)
    await mkdir(path.dirname(file), { recursive: true })
    await writeFile(file, text)
  }
  await build({ root, configFile: false, base: './', logLevel: 'warn', plugins: [chromeExtension(options)] })
  const output = await readJSON('manifest.json')
  const scripts = dynamic
    ? (await readJSON('chrome-extension-dynamic-scripts.json')).scripts.entry.js
    : output.content_scripts?.flatMap(entry => entry.js ?? []) ?? []
  const resources = (output.web_accessible_resources ?? []).flatMap(group => group.resources)
  console.log({ scenario, world, scripts, resources })
  assert.equal(scripts.length, 1, 'one injectable entry, without standalone helpers')

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  context = await chromium.launchPersistentContext(path.join(root, 'profile'), browserLaunchOptions({
    headless: !process.argv.includes('--headed'),
    args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
  }))
  console.log('Chromium', context.browser().version())
  const errors = []
  const states = []
  const expected = []
  context.on('weberror', event => errors.push(event.error().message))
  context.on('console', message => {
    if (message.type() === 'error') errors.push(message.text())
  })
  const page = await context.newPage()
  page.on('request', request => {
    if (request.resourceType() === 'script' && new URL(request.url()).pathname === `/${scripts[0]}`) {
      errors.push(`Imported the classic entry as a module: ${request.url()}`)
    }
  })
  await page.goto(`http://127.0.0.1:${server.address().port}/host`)
  const worker = dynamic && (context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker', { timeout: 15_000 }))
  if (worker) {
    const deadline = Date.now() + 10_000
    while (!await worker.evaluate(() => typeof globalThis.inject === 'function')) {
      if (Date.now() >= deadline) throw new Error('Extension service worker did not initialize inject() within 10s')
      await delay(50)
    }
  }
  for (let run = 1; run <= (dynamic ? 2 : 1); run++) {
    if (worker) {
      await worker.evaluate(async url => {
        const tab = (await globalThis.chrome.tabs.query({})).find(item => item.url === url)
        await globalThis.inject(tab.id)
      }, page.url())
    }
    await page.waitForFunction(n => {
      const data = globalThis.document.documentElement.dataset
      return data.error || data.results?.length >= n
    }, run, { timeout: 10_000 })
    const state = await page.evaluate(() => ({ ...globalThis.document.documentElement.dataset }))
    console.log({ state, errors })
    const times = String(run)
    states.push(state)
    expected.push({
      entries: times, helpers: times, ...(direct ? {} : { lazy: times }), results: (direct ? '2' : '3').repeat(run),
    })
  }
  if (discovered) {
    assert.equal(await page.locator('#probe').evaluate(element => globalThis.getComputedStyle(element).color), 'rgb(12, 34, 56)')
  }
  assert.equal(await page.evaluate(() => globalThis.__contentEntry === true), world === 'MAIN')
  const extraDynamicJS = dynamic ? resources.filter(file => file.endsWith('.js') && !scripts.includes(file)) : []
  assert.deepEqual({ states, errors, extraDynamicJS }, { states: expected, errors: [], extraDynamicJS: [] })
} finally {
  await context?.close()
  server.close()
  if (process.argv.includes('--keep')) console.log('Fixture', root)
  else await rm(root, { recursive: true, force: true })
}
