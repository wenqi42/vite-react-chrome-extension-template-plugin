import { test } from 'vitest'
import { browserEvidenceDir, runBrowserHelper } from './support.js'

test('condition 16: HMR keeps stylesheet images and import() working after each in-place update', async () => {
  await runBrowserHelper('content-script-assets-hmr', ['--evidence', browserEvidenceDir('content-script-assets-hmr')])
})
