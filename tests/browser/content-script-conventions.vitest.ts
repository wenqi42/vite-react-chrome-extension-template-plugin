import { test } from 'vitest'
import { runBrowserHelper } from './support.js'

const run = (scenario: string, world = 'ISOLATED') =>
  runBrowserHelper('content-script-conventions', [scenario, world], { logName: `${scenario}-${world}` })

test('condition 6: Chromium injects the discovered entry, helpers and styles once', () => run('discovered'))

test.each(['ISOLATED', 'MAIN'])('condition 7: %s directly imports the same dependency as the popup', world => run('direct', world))
test.each(['ISOLATED', 'MAIN'])('condition 7: %s re-imports a shared dependency inside a lazy module', world => run('nested', world))
test('condition 7: nested import() must not run the classic entry as a module', () => run('folded'))
test('condition 7: repeated executeScript calls each reuse their own instance without exposing the folded module', () => run('dynamic'))
