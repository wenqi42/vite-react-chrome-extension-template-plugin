import { spawn } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const repositoryRoot = fileURLToPath(new URL('../..', import.meta.url))
const helperDirectory = fileURLToPath(new URL('./helpers/', import.meta.url))
const evidenceRoot = path.join(repositoryRoot, '.cache', 'browser-tests')

export function browserEvidenceDir(name: string): string {
  return path.join(evidenceRoot, name)
}

function requireBrowserEnvironment(): void {
  const nodeMajor = Number(process.versions.node.split('.')[0])
  if (nodeMajor < 22) throw new Error('Browser acceptance requires Node.js 22 or newer.')
}

type CommandResult = { code: number | null; output: string }

function runProcess(command: string, args: string[], options: { cwd: string; shell?: boolean }): Promise<CommandResult> {
  return new Promise((resolve, reject) => {
    const chunks: string[] = []
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: { ...process.env, FORCE_COLOR: '0' },
      shell: options.shell,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    child.stdout.on('data', chunk => chunks.push(String(chunk)))
    child.stderr.on('data', chunk => chunks.push(String(chunk)))
    child.once('error', reject)
    child.once('close', code => resolve({ code, output: chunks.join('') }))
  })
}

export async function runBrowserHelper(name: string, args: string[] = [], options: { logName?: string } = {}): Promise<void> {
  requireBrowserEnvironment()
  const evidenceDir = browserEvidenceDir(name)
  await mkdir(evidenceDir, { recursive: true })
  const helper = path.join(helperDirectory, `${name}.mjs`)
  const helperArgs = [...args]
  if (process.env.BROWSER_KEEP === '1') helperArgs.push('--keep')
  if (process.env.BROWSER_HEADED === '1') helperArgs.push('--headed')
  const result = await runProcess(process.execPath, [helper, ...helperArgs], { cwd: repositoryRoot })
  const logPath = path.join(evidenceDir, `${options.logName ?? name}.log`)
  await writeFile(logPath, result.output)
  if (result.code !== 0) {
    throw new Error(`${name} failed with exit code ${result.code}. See ${logPath}.\n${result.output.slice(-4000)}`)
  }
}

function packageManagerInvocation(): { command: string; baseArgs: string[]; shell: boolean } {
  const npmExecPath = process.env.npm_execpath
  if (npmExecPath) {
    if (/\.(?:[cm]?js)$/i.test(npmExecPath)) return { command: process.execPath, baseArgs: [npmExecPath], shell: false }
    return { command: npmExecPath, baseArgs: [], shell: false }
  }
  return process.platform === 'win32'
    ? { command: 'pnpm.cmd', baseArgs: [], shell: true }
    : { command: 'pnpm', baseArgs: [], shell: false }
}

export async function packPluginTarball(name: string): Promise<string> {
  const evidenceDir = browserEvidenceDir(name)
  await mkdir(evidenceDir, { recursive: true })
  const tarball = path.join(evidenceDir, 'plugin.tgz')
  const packageManager = packageManagerInvocation()
  const result = await runProcess(
    packageManager.command,
    [...packageManager.baseArgs, '--filter', '@vite-react-chrome-extension/plugin', 'pack', '--out', tarball],
    { cwd: repositoryRoot, shell: packageManager.shell },
  )
  const logPath = path.join(evidenceDir, 'pack.log')
  await writeFile(logPath, result.output)
  if (result.code !== 0) {
    throw new Error(`Packing the plugin failed with exit code ${result.code}. See ${logPath}.\n${result.output.slice(-4000)}`)
  }
  return tarball
}
