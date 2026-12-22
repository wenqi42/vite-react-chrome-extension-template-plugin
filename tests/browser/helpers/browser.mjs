import { existsSync } from 'node:fs'
import { chromium } from 'playwright'

export function browserExecutable() {
  const executable = chromium.executablePath()
  if (!executable || !existsSync(executable)) {
    throw new Error('Playwright Chromium is not installed. Run "pnpm exec playwright install chromium" in the repository root.')
  }
  return executable
}

export function browserLaunchOptions({ headless, args }) {
  browserExecutable()
  return {
    channel: 'chromium',
    headless,
    ignoreDefaultArgs: ['--disable-extensions'],
    args,
  }
}

/**
 * Raw CDP launches do not get the flags Playwright adds for Chromium. Mirror
 * Playwright on Linux, where it disables the sandbox so Ubuntu's AppArmor
 * user-namespace restrictions do not abort Chrome with "No usable sandbox",
 * and on macOS, where it uses a mock keychain so startup does not wait for
 * Keychain access.
 */
export function browserSandboxArgs() {
  if (process.platform === 'linux') return ['--no-sandbox']
  if (process.platform === 'darwin') return ['--use-mock-keychain', '--password-store=basic']
  return []
}
