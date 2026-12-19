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
 * Playwright disables Chromium's sandbox by default, while raw CDP launches do
 * not. Mirror Playwright on Linux so Ubuntu's AppArmor user-namespace
 * restrictions do not abort Chrome with "No usable sandbox".
 */
export function browserSandboxArgs() {
  return process.platform === 'linux' ? ['--no-sandbox'] : []
}
