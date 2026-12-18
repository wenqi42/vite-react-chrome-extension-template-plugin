import { test } from 'vitest'
import { browserEvidenceDir, packPluginTarball, runBrowserHelper } from './support.js'

test('packed client builds and mounts its production lifecycle in both Chrome worlds', async () => {
  const tarball = await packPluginTarball('content-client-package')
  await runBrowserHelper('content-client-package', [
    '--tarball', tarball,
    '--evidence', browserEvidenceDir('content-client-package'),
  ])
})
