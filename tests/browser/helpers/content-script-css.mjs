/**
 * Content script CSS acceptance, condition 7 of docs/spec/acceptance/content-script-css.md.
 * A production build whose Manifest content scripts import stylesheets is loaded into the
 * Playwright-managed Chromium. Local HTTP pages then report computed styles for an ISOLATED
 * and a MAIN world entry. Node 22+ required. Only public plugin behavior is observed.
 */
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { chromium } from 'playwright'
import { browserLaunchOptions } from './browser.mjs'

const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const parameters = process.argv.slice(2)
const flag = name => {
  const index = parameters.indexOf(name)
  return index < 0 ? undefined : parameters[index + 1]
}
const evidenceDir = path.resolve(flag('--evidence') ?? path.join(repository, '.cache', 'browser-tests', 'content-script-css'))
const temporary = await realpath(await mkdtemp(path.join(tmpdir(), 'content-script-css-verifier-')))
const fixture = path.join(temporary, 'fixture')
const extensionName = 'Content script CSS verifier'
const report = { status: 'FAIL', startedAt: new Date().toISOString(), checks: [], errors: [], worlds: {} }
let context
let host
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
const write = async (name, text) => {
  const filename = path.join(fixture, name)
  await mkdir(path.dirname(filename), { recursive: true })
  await writeFile(filename, text)
}
async function until(operation, description, timeout = 20_000) {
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

// Each world has its own route, entry and imported stylesheet. Routes are separated with
// exclude_matches because web_accessible_resources only accepts match patterns ending in
// "/*". The host page also has a static #host-probe element that each stylesheet styles
// on a different side, so a stylesheet injected for the wrong entry shows in the margins.
const worlds = {
  isolated: { world: 'ISOLATED', color: 'rgb(10, 20, 30)', border: '3px', ownMargin: 'marginLeft', otherMargin: 'marginRight', margin: '11px' },
  main: { world: 'MAIN', color: 'rgb(40, 50, 60)', border: '5px', ownMargin: 'marginRight', otherMargin: 'marginLeft', margin: '22px' },
}
const cssMargin = { marginLeft: 'margin-left', marginRight: 'margin-right' }

async function installedExtensions(manager) {
  return manager.evaluate(() => new Promise(resolve => {
    globalThis.chrome.developerPrivate.getExtensionsInfo({ includeDisabled: true, includeTerminated: true }, resolve)
  }))
}
async function extensionInfo(manager) {
  return (await installedExtensions(manager)).find(item => item.name === extensionName)
}

try {
  await mkdir(evidenceDir, { recursive: true })
  await mkdir(fixture)
  await symlink(path.join(repository, 'node_modules'), path.join(fixture, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir')
  await write('package.json', '{"type":"module","private":true}')
  await write('vite.config.mjs', `import chromeExtension from '@vite-react-chrome-extension/plugin'
export default {
  base: './',
  plugins: [chromeExtension({
    tailwind: false,
    pages: false,
    manifest: {
      name: ${JSON.stringify(extensionName)}, version: '1.0.0',
      content_scripts: [
        { matches: ['http://127.0.0.1/*'], exclude_matches: ['http://127.0.0.1/main/*'], js: ['src/isolated.ts'], world: 'ISOLATED' },
        { matches: ['http://127.0.0.1/*'], exclude_matches: ['http://127.0.0.1/isolated/*'], js: ['src/main.ts'], world: 'MAIN' },
      ],
    },
  })],
}
`)
  for (const [name, expected] of Object.entries(worlds)) {
    await write(`src/${name}.ts`, `import './${name}.css'
const probe = document.createElement('section')
probe.id = 'css-probe'
probe.dataset.world = '${name}'
probe.textContent = '${name} content script'
document.body.append(probe)
Object.assign(globalThis, { __contentCssWorld_${name}: true })
`)
    await write(`src/${name}.css`, `#css-probe[data-world="${name}"] { color: ${expected.color}; border-top: ${expected.border} solid ${expected.color}; }
#host-probe { ${cssMargin[expected.ownMargin]}: ${expected.margin}; }
`)
  }

  const dist = path.join(fixture, 'dist')
  await build({ root: fixture, configFile: path.join(fixture, 'vite.config.mjs'), logLevel: 'warn', build: { outDir: dist, emptyOutDir: true } })
  const manifest = JSON.parse(await readFile(path.join(dist, 'manifest.json'), 'utf8'))
  report.manifest = { content_scripts: manifest.content_scripts, web_accessible_resources: manifest.web_accessible_resources ?? null }
  pass('production build', { content_scripts: manifest.content_scripts })

  host = createServer((request, response) => {
    if (!/^\/(?:isolated|main)\/page$/.test(request.url ?? '')) {
      response.statusCode = 404
      response.end('not found')
      return
    }
    response.setHeader('Content-Type', 'text/html; charset=utf-8')
    response.end('<!doctype html><html><head><meta charset="utf-8"><title>Content CSS host</title><link rel="icon" href="data:,"></head><body><h1>Host page</h1><div id="host-probe">host</div></body></html>')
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
  const manager = await context.newPage()
  await manager.goto('chrome://extensions/')
  await manager.evaluate(async () => { await globalThis.chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true }) })
  const loaded = await until(() => extensionInfo(manager), 'Chromium loads the unpacked extension', 10_000).catch(async error => {
    const names = (await installedExtensions(manager)).map(item => item.name)
    throw new Error(`${error.message}. Chromium rejected or skipped the built Manifest; installed extensions: ${JSON.stringify(names)}`)
  })
  report.extension = { id: loaded.id, state: loaded.state }
  pass('Chromium loads the unpacked extension', report.extension)

  for (const name of Object.keys(worlds)) {
    const page = await context.newPage()
    await page.goto(`${origin}/${name}/page`)
    await page.locator(`#css-probe[data-world="${name}"]`).waitFor({ timeout: 20_000 })
    report.worlds[name] = await page.evaluate(world => {
      const doc = globalThis.document
      const probe = globalThis.getComputedStyle(doc.querySelector('#css-probe'))
      const hostProbe = globalThis.getComputedStyle(doc.querySelector('#host-probe'))
      return {
        url: globalThis.location.href,
        probes: doc.querySelectorAll('#css-probe').length,
        color: probe.color,
        borderTopWidth: probe.borderTopWidth,
        hostMarginLeft: hostProbe.marginLeft,
        hostMarginRight: hostProbe.marginRight,
        pageSeesScriptGlobal: globalThis[`__contentCssWorld_${world}`] === true,
        userAgent: globalThis.navigator.userAgent,
      }
    }, name)
    await page.screenshot({ path: path.join(evidenceDir, `${name}.png`) })
  }
  console.log(`Measured: ${JSON.stringify(report.worlds, null, 2)}`)

  for (const [name, expected] of Object.entries(worlds)) {
    const measured = report.worlds[name]
    const capitalized = margin => `host${margin[0].toUpperCase()}${margin.slice(1)}`
    assert.deepStrictEqual({
      world: expected.world,
      probes: measured.probes,
      color: measured.color,
      borderTopWidth: measured.borderTopWidth,
      ownHostRule: measured[capitalized(expected.ownMargin)],
      otherEntryHostRule: measured[capitalized(expected.otherMargin)],
      pageSeesScriptGlobal: measured.pageSeesScriptGlobal,
    }, {
      world: expected.world,
      probes: 1,
      color: expected.color,
      borderTopWidth: expected.border,
      ownHostRule: expected.margin,
      otherEntryHostRule: '0px',
      // MAIN shares globals with the page; ISOLATED keeps its own.
      pageSeesScriptGlobal: expected.world === 'MAIN',
    })
    pass(`${expected.world} world: imported stylesheet rules are applied`, measured)
  }

  const after = await extensionInfo(manager)
  report.extensionErrors = [...(after?.runtimeErrors ?? []), ...(after?.manifestErrors ?? [])]
  assert.deepEqual(report.errors, [], 'pages must not report script errors')
  assert.deepEqual(report.extensionErrors, [], 'Chromium must not report extension errors')
  pass('no page script errors and no extension errors')
  report.status = 'PASS'
} catch (error) {
  report.failure = error.stack || String(error)
  console.error(report.failure)
  process.exitCode = 1
} finally {
  report.finishedAt = new Date().toISOString()
  await context?.close()
  await new Promise(resolve => host ? host.close(resolve) : resolve())
  await mkdir(evidenceDir, { recursive: true })
  await writeFile(path.join(evidenceDir, 'report.json'), JSON.stringify(report, null, 2))
  console.log(JSON.stringify({ status: report.status, browser: report.browserVersion, checks: report.checks.map(check => check.name), errors: report.errors, failure: report.failure }, null, 2))
  if (!parameters.includes('--keep')) await rm(temporary, { recursive: true, force: true })
  console.log(`Evidence: ${path.join(evidenceDir, 'report.json')}`)
}
