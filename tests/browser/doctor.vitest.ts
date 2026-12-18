import { test } from 'vitest'
import { runBrowserHelper } from './support.js'

test('Extension Doctor diagnoses static, runtime and packaged extension states', async () => {
  await runBrowserHelper('doctor', ['--pack'])
})
