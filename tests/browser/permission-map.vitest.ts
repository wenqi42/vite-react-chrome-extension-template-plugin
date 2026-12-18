import { test } from 'vitest'
import { runBrowserHelper } from './support.js'

test('the permission map matches the Chrome runtime', async () => {
  await runBrowserHelper('permission-map')
})
