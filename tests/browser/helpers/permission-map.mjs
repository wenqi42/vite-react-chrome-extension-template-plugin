/** Cross-checks chrome-permission-map.json against a real Chromium runtime. Node 22+ and the Playwright-managed browser required. */
import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { browserExecutable, browserSandboxArgs } from './browser.mjs'

const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const args = process.argv.slice(2)
const option = name => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined)
const mapPath = path.resolve(option('--map') || path.join(repository, 'packages/vite-plugin-chrome-extension/chrome-permission-map.json'))
if (typeof WebSocket === 'undefined') throw Error('Browser acceptance requires Node 22+')
const chromePath = browserExecutable()

const map = JSON.parse(await fs.readFile(mapPath, 'utf8'))
const namespaces = Object.keys(map.apis)
const permissions = [...new Set(Object.values(map.apis).flat())].sort()
const delay = ms => new Promise(resolve => setTimeout(resolve, ms))

async function writeExtension(directory, declaredPermissions) {
  await fs.mkdir(directory, { recursive: true })
  await fs.writeFile(path.join(directory, 'sw.js'), 'console.log("permission probe ready")\n')
  await fs.writeFile(path.join(directory, 'page.html'), '<!doctype html><meta charset="utf-8"><title>probe</title>')
  await fs.writeFile(path.join(directory, 'manifest.json'), `${JSON.stringify({
    manifest_version: 3,
    name: `Permission probe (${declaredPermissions.length ? 'all' : 'none'})`,
    version: '1.0.0',
    background: { service_worker: 'sw.js' },
    // Keys that expose namespaces which are otherwise absent from the runtime.
    action: { default_title: 'probe' },
    commands: {},
    omnibox: { keyword: 'probe' },
    user_scripts: {},
    permissions: declaredPermissions,
  }, null, 2)}\n`)
}

async function probe(declaredPermissions) {
  const temporary = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'permission-probe-')))
  const dist = path.join(temporary, 'extension')
  const profile = path.join(temporary, 'profile')
  await writeExtension(dist, declaredPermissions)
  await fs.mkdir(profile)
  const chrome = spawn(chromePath, [...browserSandboxArgs(), `--user-data-dir=${profile}`, `--disable-extensions-except=${dist}`, `--load-extension=${dist}`, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--headless=new', 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore'] })
  let socket
  try {
    let port
    for (let attempt = 0; attempt < 150 && !port; attempt++) {
      try { port = Number((await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]) } catch { await delay(100) }
    }
    const browser = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()
    socket = new WebSocket(browser.webSocketDebuggerUrl)
    await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }) })
    let nextId = 0
    const pending = new Map()
    socket.addEventListener('message', ({ data }) => {
      const message = JSON.parse(data)
      const operation = message.id && pending.get(message.id)
      if (!operation) return
      pending.delete(message.id)
      operation(message)
    })
    const request = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
      const id = ++nextId
      const timeout = setTimeout(() => { pending.delete(id); reject(Error(`CDP timeout: ${method}`)) }, 15000)
      pending.set(id, message => { clearTimeout(timeout); if (message.error) reject(Error(message.error.message)); else resolve(message.result) })
      socket.send(JSON.stringify({ id, method, params, sessionId }))
    })
    const targets = async () => (await request('Target.getTargets')).targetInfos
    const worker = await (async () => {
      for (let attempt = 0; attempt < 100; attempt++) {
        const found = (await targets()).find(target => target.type === 'service_worker' && target.url.endsWith('/sw.js'))
        if (found) return found
        await delay(100)
      }
      throw Error('Extension service worker did not start')
    })()
    const extensionId = new URL(worker.url).hostname
    const expression = `JSON.stringify(${JSON.stringify(namespaces)}.map(name => [name, typeof chrome[name] !== 'undefined' ? Object.keys(chrome[name]).sort() : null]))`
    const available = new Set()
    const members = new Map()
    const attachAndEvaluate = async targetId => {
      const { sessionId } = await request('Target.attachToTarget', { targetId, flatten: true })
      await request('Runtime.enable', {}, sessionId)
      const result = await request('Runtime.evaluate', { expression, returnByValue: true }, sessionId)
      for (const [name, keys] of JSON.parse(result.result.value)) {
        if (!keys) continue
        available.add(name)
        const merged = new Set([...(members.get(name) || []), ...keys])
        members.set(name, [...merged].sort())
      }
    }
    await attachAndEvaluate(worker.targetId)
    const { targetId: pageTarget } = await request('Target.createTarget', { url: `chrome-extension://${extensionId}/page.html` })
    await delay(300)
    await attachAndEvaluate(pageTarget)
    const { targetId: managerTarget } = await request('Target.createTarget', { url: 'chrome://extensions' })
    const { sessionId: managerSession } = await request('Target.attachToTarget', { targetId: managerTarget, flatten: true })
    await request('Runtime.enable', {}, managerSession)
    let warnings = []
    for (let attempt = 0; attempt < 100; attempt++) {
      const result = await request('Runtime.evaluate', {
        expression: `chrome.developerPrivate?.getExtensionsInfo ? chrome.developerPrivate.getExtensionsInfo({}).then(list => JSON.stringify((list.find(item => item.id === ${JSON.stringify(extensionId)}) || {}).manifestErrors?.map(error => error.message) || [])) : '[]'`,
        awaitPromise: true,
        returnByValue: true,
      }, managerSession)
      warnings = JSON.parse(result.result.value || '[]')
      if (warnings.length > 0) break
      await delay(100)
    }
    return { available, members, warnings, browser: browser.Browser }
  } finally {
    if (socket?.readyState === WebSocket.OPEN) await new Promise(resolve => { socket.addEventListener('close', resolve, { once: true }); socket.send(JSON.stringify({ id: 999999, method: 'Browser.close' })); setTimeout(resolve, 2000) })
    socket?.close()
    if (chrome.exitCode === null) chrome.kill('SIGTERM')
    await delay(300)
    await fs.rm(temporary, { recursive: true, force: true })
  }
}

const withoutPermissions = await probe([])
const withPermissions = await probe(permissions)

const problems = []
const partial = []
const unverifiable = []
for (const namespace of namespaces) {
  const declared = map.apis[namespace]
  const before = withoutPermissions.available.has(namespace)
  const after = withPermissions.available.has(namespace)
  if (!before && after && declared.length === 0) {
    problems.push(`${namespace}: only available with permissions, but the map declares none`)
  } else if (before && declared.length > 0) {
    const gated = (withPermissions.members.get(namespace) || [])
      .filter(member => !(withoutPermissions.members.get(namespace) || []).includes(member))
    partial.push(`${namespace}: available without permissions, map declares ${declared.join(', ')}${gated.length ? ` (members gated by the permission: ${gated.join(', ')})` : ' (no member difference; verify field-level gating manually)'}`)
  } else if (!before && !after) {
    unverifiable.push(namespace)
  }
}
for (const warning of withPermissions.warnings) {
  if (/permission/i.test(warning)) problems.push(`manifest warning: ${warning}`)
  else console.log(`\nManifest note: ${warning}`)
}

console.log(`Browser: ${withPermissions.browser}`)
console.log(`Namespaces: ${namespaces.length} | permissions declared in map: ${permissions.length}`)
console.log(`\nRequires a permission (unavailable without, available with): ${namespaces.filter(n => !withoutPermissions.available.has(n) && withPermissions.available.has(n)).join(', ') || '(none)'}`)
console.log(`\nAvailable without any permission: ${namespaces.filter(n => withoutPermissions.available.has(n)).join(', ') || '(none)'}`)
console.log(`\nUnavailable in this platform/context: ${unverifiable.join(', ') || '(none)'}`)
console.log(`\nMap declares a permission for an API that exists without permissions (review manually):\n  ${partial.join('\n  ') || '(none)'}`)
console.log(`\nProblems:\n  ${problems.join('\n  ') || '(none)'}`)
if (problems.length > 0) process.exitCode = 1
