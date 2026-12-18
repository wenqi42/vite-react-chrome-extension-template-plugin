import { test } from 'vitest'
import { runBrowserHelper } from './support.js'

test('network response rewriting works in the side panel fixture', async () => {
  await runBrowserHelper('network-rewrite')
})
