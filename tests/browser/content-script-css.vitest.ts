import { test } from 'vitest'
import { browserEvidenceDir, runBrowserHelper } from './support.js'

test('stylesheets imported by Manifest content scripts apply in ISOLATED and MAIN worlds', async () => {
  await runBrowserHelper('content-script-css', ['--evidence', browserEvidenceDir('content-script-css')])
})
