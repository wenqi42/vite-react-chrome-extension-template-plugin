/**
 * Browser acceptance for docs/spec/acceptance/content-script-assets.md, conditions 2, 3, 4,
 * 8, 9, 10, 11, 14, 15 and 21. Every scenario is its own production build, loaded unpacked
 * into the Playwright-managed Chromium and exercised on a local HTTP page. Node 22+ required.
 *
 * "Loaded" follows the acceptance document: the request URL starts with
 * chrome-extension://<id>/, the request finishes with status 200 and no WAR denial or other
 * error is logged. Only public behavior is observed.
 *
 * Usage: node content-script-assets.mjs [--scenario <name>]... [--evidence <dir>] [--keep] [--headed]
 */
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { chromium } from 'playwright'
import { browserLaunchOptions } from './browser.mjs'

const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const parameters = process.argv.slice(2)
const values = name => parameters.flatMap((value, index) => (parameters[index - 1] === name ? [value] : []))
const evidenceDir = path.resolve(values('--evidence')[0] ?? path.join(repository, '.cache', 'browser-tests', 'content-script-assets'))
const keep = parameters.includes('--keep')
const headed = parameters.includes('--headed')
const extensionName = 'Content script assets verifier'
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))

async function until(operation, description, timeout = 15_000) {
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

const manifest = entries => `manifest: { name: ${JSON.stringify(extensionName)}, version: '1.0.0', content_scripts: ${JSON.stringify(entries)} }`
const local = ['http://127.0.0.1/*']
const popupPage = script => ({
  'modules/popup/index.html': '<!doctype html><html><head><title>Popup</title></head><body><script type="module" src="./main.ts"></script></body></html>\n',
  'modules/popup/main.ts': script,
})
const cssScenario = base => ({
  base,
  options: `pages: false, ${manifest([{ matches: local, js: ['src/content.ts'], css: ['src/base.css'] }])}`,
  files: {
    'src/content.ts': "import './panel.css'\nfor (const name of ['c4-bg', 'c4-stamp', 'c4-base']) {\n  const box = document.createElement('div')\n  box.className = name\n  document.body.append(box)\n}\ndocument.documentElement.dataset.c4Ready = 'yes'\n",
    'src/panel.css': '.c4-bg { width: 44px; height: 44px; background-image: url(./bg.png); }\n.c4-stamp { width: 45px; height: 45px; background-image: url(/stamp.png); }\n',
    'src/base.css': '.c4-base { width: 46px; height: 46px; background-image: url(./base-bg.png); }\n',
    'src/bg.png': png(44, 3),
    'public/stamp.png': png(45, 4),
    'src/base-bg.png': png(46, 5),
  },
  async run(t) {
    const page = await t.open('/c4/page')
    await t.data(page, 'c4Ready', 'the content script creates the styled elements')
    t.measure('computed backgrounds', await page.evaluate(() => Object.fromEntries(['.c4-bg', '.c4-stamp', '.c4-base'].map(selector => {
      const element = globalThis.document.querySelector(selector)
      return [selector, element ? globalThis.getComputedStyle(element).backgroundImage : null]
    }))))
    await t.background(page, '.c4-bg', 44)
    await t.background(page, '.c4-stamp', 45)
    await t.background(page, '.c4-base', 46)
  },
})
// Condition 21: content.ts and lazy.ts both import ./shared. The content script changes the
// shared counter before import(), so the lazy module reads 42 only from the same instance.
const sharedScenario = world => ({
  options: `pages: false, ${manifest([{ matches: local, js: ['src/content.ts'], ...(world === 'MAIN' ? { world } : {}) }])}`,
  files: {
    'src/shared.ts': "export const counter = { value: 1, label: 'shared-counter-marker' }\n",
    'src/content.ts': "import { counter } from './shared'\ncounter.value = 42\nObject.assign(globalThis, { __c21ScriptGlobal: true })\ndocument.documentElement.dataset.c21Before = String(counter.value)\nimport('./lazy').then((module) => { document.documentElement.dataset.c21Seen = String(module.seen) })\n",
    'src/lazy.ts': "import { counter } from './shared'\nexport const seen = counter.value\n",
  },
  async run(t) {
    const page = await t.open('/c21/page')
    assert.equal(await t.data(page, 'c21Before', 'the content script changes the shared counter'), '42')
    const seen = await t.data(page, 'c21Seen', 'the lazy module value reaches the content script')
    const scriptGlobal = await page.evaluate(() => globalThis.__c21ScriptGlobal === true)
    t.measure('c21', { world, seen, pageSeesScriptGlobal: scriptGlobal })
    assert.equal(scriptGlobal, world === 'MAIN', `the entry runs in the ${world} world`)
    assert.equal(seen, '42', 'the lazy module reads the counter value set by the content script')
  },
})

const scenarios = {
  'c2-js-image': {
    options: `pages: false, ${manifest([{ matches: local, js: ['src/content.ts'] }])}`,
    files: {
      'src/content.ts': "import logo from './logo.png'\nconst image = document.createElement('img')\nimage.id = 'c2-logo'\nimage.src = logo\ndocument.body.append(image)\ndocument.documentElement.dataset.c2Logo = logo\n",
      'src/logo.png': png(48, 1),
    },
    async run(t) {
      const page = await t.open('/c2/page')
      const logo = await t.data(page, 'c2Logo', 'the content script reports the imported image URL')
      t.extensionUrl(logo, 'the URL the script received')
      await t.image(page, '#c2-logo', 48)
    },
  },
  'c3-shared-image': {
    options: manifest([{ matches: local, js: ['src/content.ts'] }]),
    files: {
      'src/content.ts': "import { badgeUrl } from './widget'\nconst image = document.createElement('img')\nimage.id = 'c3-badge'\nimage.src = badgeUrl\ndocument.body.append(image)\ndocument.documentElement.dataset.c3Badge = badgeUrl\n",
      'src/widget.ts': "import badge from './badge.png'\nexport const badgeUrl = badge\n",
      'src/badge.png': png(52, 2),
      ...popupPage("import { badgeUrl } from '../../src/widget'\ndocument.body.dataset.badge = badgeUrl\n"),
    },
    async run(t) {
      const page = await t.open('/c3/page')
      t.extensionUrl(await t.data(page, 'c3Badge', 'the content script reports the shared image URL'), 'the URL the script received')
      await t.image(page, '#c3-badge', 52)
    },
  },
  'c4-css-backgrounds': cssScenario('./'),
  'c8-lazy-isolated': {
    options: manifest([{ matches: local, js: ['src/content.ts'] }]),
    files: {
      'src/content.ts': "const box = document.createElement('div')\nbox.id = 'c8-lazy-box'\nbox.textContent = 'lazy box'\ndocument.body.append(box)\nimport('./lazy').then((module) => {\n  const image = document.createElement('img')\n  image.id = 'c8-lazy-image'\n  image.src = module.image\n  document.body.append(image)\n  document.documentElement.dataset.c8Value = module.value\n})\n",
      'src/lazy.ts': "import { helper } from './helper'\nimport './lazy.css'\nimport image from './lazy.png'\nexport const value = 'c8-lazy:' + helper()\nexport { image }\n",
      'src/helper.ts': "export function helper() { return 'helper-ok' }\n",
      'src/lazy.css': '#c8-lazy-box { color: rgb(7, 8, 9); outline: 3px groove rgb(7, 8, 9); }\n',
      'src/lazy.png': png(50, 6),
      ...popupPage("import { helper } from '../../src/helper'\ndocument.body.textContent = helper()\n"),
    },
    async run(t) {
      const page = await t.open('/c8/page')
      assert.equal(await t.data(page, 'c8Value', 'the lazy module value reaches the content script'), 'c8-lazy:helper-ok')
      await t.image(page, '#c8-lazy-image', 50)
      const style = await until(async () => {
        const value = await page.evaluate(() => {
          const computed = globalThis.getComputedStyle(globalThis.document.querySelector('#c8-lazy-box'))
          return { color: computed.color, outlineStyle: computed.outlineStyle }
        })
        return value.color === 'rgb(7, 8, 9)' && value
      }, 'lazy.css applies to #c8-lazy-box').catch(async error => {
        const value = await page.evaluate(() => globalThis.getComputedStyle(globalThis.document.querySelector('#c8-lazy-box')).color)
        throw new Error(`${error.message} (computed color ${value}, expected rgb(7, 8, 9))`)
      })
      t.measure('c8-lazy-box', style)
      assert.equal(style.outlineStyle, 'groove')
      const preloads = await page.evaluate(() => [...globalThis.document.querySelectorAll('link[rel="modulepreload"]')].map(link => link.href))
      t.measure('modulepreload links', preloads)
      assert.deepEqual(preloads, [], 'no link[rel="modulepreload"] added to the page')
    },
  },
  'c9-shared-loader': {
    options: manifest([{ matches: local, js: ['src/content.ts'] }]),
    files: {
      'src/content.ts': "import { loadLazy } from './loader'\nloadLazy().then((value) => { document.documentElement.dataset.c9Value = value })\n",
      'src/loader.ts': "export function loadLazy() { return import('./lazy9').then((module) => module.value) }\n",
      'src/lazy9.ts': "export const value = 'c9-lazy'\n",
      ...popupPage("import { loadLazy } from '../../src/loader'\nloadLazy().then((value) => { document.body.textContent = value })\n"),
    },
    async run(t) {
      const page = await t.open('/c9/page')
      assert.equal(await t.data(page, 'c9Value', 'the lazy module value reaches the content script'), 'c9-lazy')
    },
  },
  'c10-two-entries': {
    options: `pages: false, ${manifest([{ matches: local, js: ['src/first.ts'] }, { matches: local, js: ['src/second.ts'] }])}`,
    files: {
      'src/first.ts': "import('./lazy-first').then((module) => { document.documentElement.dataset.c10First = module.value })\n",
      'src/second.ts': "import('./lazy-second').then((module) => { document.documentElement.dataset.c10Second = module.value })\n",
      'src/lazy-first.ts': "import './lazy-first.css'\nexport const value = 'c10-first'\n",
      'src/lazy-second.ts': "import './lazy-second.css'\nexport const value = 'c10-second'\n",
      'src/lazy-first.css': '.c10-first-marker { outline-style: dashed; }\n',
      'src/lazy-second.css': '.c10-second-marker { outline-style: dotted; }\n',
    },
    async run(t) {
      const page = await t.open('/c10/page')
      assert.equal(await t.data(page, 'c10First', 'the first entry finishes'), 'c10-first')
      assert.equal(await t.data(page, 'c10Second', 'the second entry finishes'), 'c10-second')
    },
  },
  'c11-main-lazy': {
    options: `pages: false, ${manifest([{ matches: local, js: ['src/content.ts'], world: 'MAIN' }])}`,
    files: {
      'src/content.ts': "Object.assign(globalThis, { __c11MainWorld: true })\nimport('./lazy').then((module) => {\n  const image = document.createElement('img')\n  image.id = 'c11-image'\n  image.src = module.image\n  document.body.append(image)\n  document.documentElement.dataset.c11Value = module.value\n})\n",
      'src/lazy.ts': "import image from './lazy.png'\nexport const value = 'c11-lazy'\nexport { image }\n",
      'src/lazy.png': png(54, 7),
    },
    async run(t) {
      const page = await t.open('/c11/page')
      assert.equal(await t.wait(() => page.evaluate(() => globalThis.__c11MainWorld === true), 'the MAIN world script runs'), true)
      assert.equal(await t.data(page, 'c11Value', 'the lazy module value reaches the MAIN world script'), 'c11-lazy')
      await t.image(page, '#c11-image', 54)
    },
  },
  'c14-base-root-css': cssScenario('/'),
  'c15-dynamic-reader': {
    options: `pages: false, background: defineBackground('src/background.ts'), manifest: { name: ${JSON.stringify(extensionName)}, version: '1.0.0', host_permissions: ['http://127.0.0.1/*'] }`,
    files: {
      'src/background.ts': "Object.assign(globalThis, {\n  injectReader: async (tabId: number) => {\n    await chrome.scripting.insertCSS({ target: { tabId }, files: ['src/reader.css'] })\n    await chrome.scripting.executeScript({ target: { tabId }, files: ['src/reader.ts'] })\n    return 'injected'\n  },\n})\n",
      'src/reader.ts': "import readerImage from './reader.png'\nconst image = document.createElement('img')\nimage.id = 'c15-image'\nimage.src = readerImage\ndocument.body.append(image)\nconst box = document.createElement('div')\nbox.className = 'reader-bg'\ndocument.body.append(box)\nimport('./reader-lazy').then((module) => { document.documentElement.dataset.c15Value = module.value })\n",
      'src/reader-lazy.ts': "export const value = 'c15-lazy'\n",
      'src/reader.css': '.reader-bg { width: 57px; height: 57px; background-image: url(./reader-bg.png); }\n',
      'src/reader.png': png(56, 8),
      'src/reader-bg.png': png(57, 9),
    },
    async run(t) {
      const page = await t.open('/c15/page')
      const worker = t.context.serviceWorkers().find(item => item.url().startsWith(`chrome-extension://${t.id}/`))
        ?? await t.context.waitForEvent('serviceworker', { timeout: 20_000 })
      const tabId = await until(() => worker.evaluate(async origin => (await globalThis.chrome.tabs.query({})).find(tab => tab.url?.startsWith(origin))?.id, t.origin), 'the worker finds the host tab')
      t.measure('injectReader', await worker.evaluate(id => globalThis.injectReader(id), tabId))
      assert.equal(await t.data(page, 'c15Value', 'the injected script receives the lazy module value'), 'c15-lazy')
      await t.image(page, '#c15-image', 56)
      await t.background(page, '.reader-bg', 57)
    },
  },
  'c21-shared-isolated': sharedScenario('ISOLATED'),
  'c21-shared-main': sharedScenario('MAIN'),
}

async function installedExtensions(manager) {
  return manager.evaluate(() => new Promise(resolve => {
    globalThis.chrome.developerPrivate.getExtensionsInfo({ includeDisabled: true, includeTerminated: true }, resolve)
  }))
}

async function runScenario(name) {
  const scenario = scenarios[name]
  const report = { scenario: name, status: 'FAIL', startedAt: new Date().toISOString(), measurements: {}, errors: [], network: {} }
  const temporary = await realpath(await mkdtemp(path.join(tmpdir(), `content-script-assets-${name}-`)))
  const fixture = path.join(temporary, 'fixture')
  let context
  let host
  try {
    await mkdir(fixture, { recursive: true })
    await symlink(path.join(repository, 'node_modules'), path.join(fixture, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir')
    const files = {
      'package.json': '{"type":"module","private":true}',
      'vite.config.mjs': `import chromeExtension, { defineBackground } from '@vite-react-chrome-extension/plugin'\nexport default {\n  base: ${JSON.stringify(scenario.base ?? './')},\n  plugins: [chromeExtension({ tailwind: false, ${scenario.options} })],\n}\n`,
      ...scenario.files,
    }
    for (const [file, content] of Object.entries(files)) {
      await mkdir(path.dirname(path.join(fixture, file)), { recursive: true })
      await writeFile(path.join(fixture, file), content)
    }
    const dist = path.join(fixture, 'dist')
    await build({ root: fixture, configFile: path.join(fixture, 'vite.config.mjs'), logLevel: 'warn', build: { outDir: dist, emptyOutDir: true } })
    const built = JSON.parse(await readFile(path.join(dist, 'manifest.json'), 'utf8'))
    report.manifest = { content_scripts: built.content_scripts ?? null, web_accessible_resources: built.web_accessible_resources ?? null }

    host = createServer((_request, response) => {
      response.setHeader('Content-Type', 'text/html; charset=utf-8')
      response.end('<!doctype html><html><head><meta charset="utf-8"><title>Content script assets host</title><link rel="icon" href="data:,"></head><body><h1>Host page</h1></body></html>')
    })
    await new Promise(resolve => host.listen(0, '127.0.0.1', resolve))
    const origin = `http://127.0.0.1:${host.address().port}`
    const profile = path.join(temporary, 'profile')
    await mkdir(path.join(profile, 'Default'), { recursive: true })
    await writeFile(path.join(profile, 'Default', 'Preferences'), JSON.stringify({ extensions: { ui: { developer_mode: true } } }))
    context = await chromium.launchPersistentContext(profile, browserLaunchOptions({
      headless: !headed,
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
    const extension = await until(async () => (await installedExtensions(manager)).find(item => item.name === extensionName), 'Chromium loads the unpacked extension', 10_000)
      .catch(async error => {
        throw new Error(`${error.message}. Chromium rejected or skipped the built Manifest; installed: ${JSON.stringify((await installedExtensions(manager)).map(item => item.name))}`)
      })
    report.extensionId = extension.id

    const t = {
      context,
      origin,
      id: extension.id,
      measure(label, value) { report.measurements[label] = value },
      async open(route) {
        const page = await context.newPage()
        await page.goto(`${origin}${route}`)
        return page
      },
      async wait(operation, description, timeout = 15_000) {
        return until(operation, description, timeout)
          .catch(error => { throw new Error(`${error.message}; errors so far: ${JSON.stringify(report.errors)}`) })
      },
      async data(page, key, description, timeout = 15_000) {
        return this.wait(() => page.evaluate(name => globalThis.document.documentElement.dataset[name] ?? null, key), description, timeout)
      },
      extensionUrl(url, label) {
        assert.ok(typeof url === 'string' && url.startsWith(`chrome-extension://${extension.id}/`), `${label} starts with chrome-extension://${extension.id}/ (got ${url})`)
      },
      async loaded(url) {
        const entry = await until(() => report.network[url], `a request for ${url}`, 10_000)
        assert.deepEqual(entry, { status: 200 }, `request for ${url}`)
      },
      async image(page, selector, width) {
        const state = await until(() => page.evaluate(target => {
          const element = globalThis.document.querySelector(target)
          return element && element.complete ? { src: element.src, naturalWidth: element.naturalWidth } : null
        }, selector), `${selector} finishes loading`)
        this.measure(selector, state)
        this.extensionUrl(state.src, `${selector} src`)
        await this.loaded(state.src)
        assert.equal(state.naturalWidth, width, `${selector} naturalWidth`)
      },
      async background(page, selector, width) {
        const value = await until(() => page.evaluate(target => {
          const element = globalThis.document.querySelector(target)
          return element ? globalThis.getComputedStyle(element).backgroundImage : null
        }, selector), `${selector} has a computed style`)
        const url = /url\("?([^")]+)"?\)/.exec(value)?.[1]
        this.measure(selector, { backgroundImage: value })
        this.extensionUrl(url, `${selector} background-image`)
        await this.loaded(url)
        const probe = await page.evaluate(source => new Promise(resolve => {
          const image = new globalThis.Image()
          image.onload = () => resolve(image.naturalWidth)
          image.onerror = () => resolve(-1)
          image.src = source
        }), url)
        assert.equal(probe, width, `${selector} background image width`)
      },
    }
    await scenario.run(t)
    await pause(300)
    const after = (await installedExtensions(manager)).find(item => item.id === extension.id)
    report.extensionErrors = [...(after?.runtimeErrors ?? []), ...(after?.manifestErrors ?? [])].map(item => item.message)
    assert.deepEqual(report.errors, [], 'pages report no errors')
    assert.deepEqual(report.extensionErrors, [], 'Chromium reports no extension errors')
    report.status = 'PASS'
  } catch (error) {
    report.failure = error.stack || String(error)
    if (context && !report.extensionErrors) {
      const manager = context.pages().find(page => page.url().startsWith('chrome://extensions'))
      const info = manager ? (await installedExtensions(manager).catch(() => [])).find(item => item.name === extensionName) : undefined
      report.extensionErrors = [...(info?.runtimeErrors ?? []), ...(info?.manifestErrors ?? [])].map(item => item.message)
    }
  } finally {
    report.finishedAt = new Date().toISOString()
    await context?.close()
    await new Promise(resolve => (host ? host.close(resolve) : resolve()))
    if (!keep) await rm(temporary, { recursive: true, force: true })
  }
  return report
}

const selected = values('--scenario')
const unknown = selected.filter(name => !scenarios[name])
if (unknown.length > 0) throw new Error(`Unknown scenario ${unknown.join(', ')}. Available: ${Object.keys(scenarios).join(', ')}`)
await mkdir(evidenceDir, { recursive: true })
const reports = []
for (const name of selected.length > 0 ? selected : Object.keys(scenarios)) {
  const report = await runScenario(name)
  reports.push(report)
  await writeFile(path.join(evidenceDir, `report-${name}.json`), JSON.stringify(report, null, 2))
  console.log(`${report.status} ${name}`)
  console.log(JSON.stringify({ browser: report.browserVersion, extensionId: report.extensionId, measurements: report.measurements, errors: report.errors, extensionErrors: report.extensionErrors, failure: report.failure }, null, 2))
}
if (reports.some(report => report.status !== 'PASS')) process.exitCode = 1
