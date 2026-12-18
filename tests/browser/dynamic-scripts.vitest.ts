import { test } from 'vitest'
import { runBrowserHelper } from './support.js'

test('declared dynamic content scripts rebuild and reload the extension', async () => {
  await runBrowserHelper('dynamic-scripts')
})

test('native chrome.scripting calls are collected and loaded in Chrome', async () => {
  await runBrowserHelper('dynamic-scripts', ['--native'], { logName: 'native' })
})
