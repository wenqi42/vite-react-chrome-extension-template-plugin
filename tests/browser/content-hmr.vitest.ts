import { test } from 'vitest'
import { browserEvidenceDir, runBrowserHelper } from './support.js'

test('in-place content-script updates replace both worlds without navigation', async () => {
  await runBrowserHelper('content-hmr', ['--evidence', browserEvidenceDir('content-hmr')])
})
