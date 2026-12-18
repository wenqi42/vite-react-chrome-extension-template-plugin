import { spawn } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const directory = path.dirname(fileURLToPath(import.meta.url))
const repository = path.resolve(directory, '..', '..')
const suites = readdirSync(directory)
  .filter(name => name.endsWith('.vitest.ts'))
  .map(name => name.slice(0, -'.vitest.ts'.length))
  .sort()
const vitest = path.join(repository, 'node_modules', 'vitest', 'vitest.mjs')

function fail(message) {
  console.error(message)
  process.exit(1)
}

const args = process.argv.slice(2)
let list = false
let keep = false
let headed = false
const selected = []

for (let index = 0; index < args.length; index += 1) {
  const argument = args[index]
  if (argument === '--') continue
  if (argument === '--suite') {
    const value = args[++index]
    if (!value) fail('--suite requires a value')
    selected.push(value)
  } else if (argument === '--keep') {
    keep = true
  } else if (argument === '--headed') {
    headed = true
  } else if (argument === '--list') {
    list = true
  } else if (argument === '--help' || argument === '-h') {
    console.log('Usage: pnpm run test:browser -- [--suite <name>] [--keep] [--headed] [--list]')
    console.log(`Suites: ${suites.join(', ')}`)
    process.exit(0)
  } else {
    fail(`Unknown argument: ${argument}`)
  }
}

if (list) {
  console.log(suites.join('\n'))
  process.exit(0)
}

const unknown = selected.filter(name => !suites.includes(name))
if (unknown.length > 0) fail(`Unknown browser suite: ${unknown.join(', ')}. Available: ${suites.join(', ')}`)
if (Number(process.versions.node.split('.')[0]) < 22) fail('Browser acceptance requires Node.js 22 or newer.')
const browser = chromium.executablePath()
if (!browser || !existsSync(browser)) fail('Playwright Chromium is not installed. Run pnpm exec playwright install chromium first.')
if (!existsSync(vitest)) fail('Vitest is not installed. Run pnpm install first.')

const vitestArgs = [vitest, 'run', '--config', path.join(repository, 'vitest.browser.config.ts')]
if (selected.length > 0) vitestArgs.push(...selected.map(name => path.join(directory, `${name}.vitest.ts`)))

const child = spawn(process.execPath, vitestArgs, {
  cwd: repository,
  env: {
    ...process.env,
    BROWSER_KEEP: keep ? '1' : process.env.BROWSER_KEEP,
    BROWSER_HEADED: headed ? '1' : process.env.BROWSER_HEADED,
  },
  stdio: 'inherit',
})
child.once('error', error => fail(`Failed to start Vitest: ${error.message}`))
child.once('close', code => { process.exitCode = code ?? 1 })
