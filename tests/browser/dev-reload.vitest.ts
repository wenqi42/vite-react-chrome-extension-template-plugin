import { test } from 'vitest'
import { runBrowserHelper } from './support.js'

test('development reload refreshes pages or reloads the extension according to the change scope', async () => {
  await runBrowserHelper('dev-reload')
})
