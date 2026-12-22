import { describe, test } from 'vitest'
import { browserEvidenceDir, runBrowserHelper } from './support.js'

// One production build per scenario; see tests/browser/helpers/content-script-assets.mjs.
const scenarios = [
  ['condition 2: a JS-imported image has an extension URL and loads', 'c2-js-image'],
  ['condition 3: an image imported through a module shared with an extension page loads', 'c3-shared-image'],
  ['condition 4: stylesheet background images load from the extension', 'c4-css-backgrounds'],
  ['condition 8: import() in an ISOLATED entry returns, loads its image and CSS, and adds no modulepreload', 'c8-lazy-isolated'],
  ['condition 9: import() inside a module shared with an extension page returns', 'c9-shared-loader'],
  ['condition 10: two entries on one page both finish their import()', 'c10-two-entries'],
  ['condition 11: import() in a MAIN world entry returns and loads its image', 'c11-main-lazy'],
  ["condition 14: with base: '/' stylesheet background images still load", 'c14-base-root-css'],
  ['condition 15: an executeScript/insertCSS injection loads its images and import()', 'c15-dynamic-reader'],
  ['condition 21: an ISOLATED entry and its import() target share one module instance', 'c21-shared-isolated'],
  ['condition 21: a MAIN world entry and its import() target share one module instance', 'c21-shared-main'],
] as const

describe('content script images and import() in Chromium', () => {
  test.each(scenarios)('%s', async (_title, scenario) => {
    await runBrowserHelper('content-script-assets', ['--scenario', scenario, '--evidence', browserEvidenceDir('content-script-assets')], { logName: scenario })
  })
})
