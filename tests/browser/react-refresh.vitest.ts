import { test } from 'vitest'
import { runBrowserHelper } from './support.js'

test('React Fast Refresh preserves content-script component state', async () => {
  await runBrowserHelper('react-refresh')
})
