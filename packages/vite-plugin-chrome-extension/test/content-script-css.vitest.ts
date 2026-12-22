import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { build } from 'vite'
import chromeExtension from '../index.js'

// Public-contract suite for docs/spec/acceptance/content-script-css.md,
// conditions 1-6. It observes only real build output. Condition 7 is the
// content-script-css browser suite; condition 8 reruns existing browser suites.

const roots: string[] = []
afterEach(() => {
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true })
})

function fixture(files: Record<string, string>) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'content-script-css-')))
  roots.push(root)
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(root, name)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, content)
  }
  return root
}

function walk(directory: string, prefix = ''): string[] {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => entry.isDirectory()
    ? walk(path.join(directory, entry.name), `${prefix}${entry.name}/`)
    : [`${prefix}${entry.name}`])
}

type ContentScript = { matches: string[]; js: string[]; css?: string[]; world?: string }

async function buildFixture(root: string, contentScripts: ContentScript[], options: Record<string, unknown> = {}) {
  const dist = path.join(root, 'dist')
  await build({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: [chromeExtension({
      tailwind: false,
      pages: false,
      manifest: { name: 'Content script CSS', version: '1.0.0', content_scripts: contentScripts },
      ...options,
    } as never)],
    build: { outDir: dist, emptyOutDir: true },
  })
  const manifest = JSON.parse(fs.readFileSync(path.join(dist, 'manifest.json'), 'utf8')) as Record<string, any>
  const read = (file: string) => fs.readFileSync(path.join(dist, file), 'utf8')
  return {
    dist,
    manifest,
    read,
    exists: (file: string) => fs.existsSync(path.join(dist, file)),
    /** Output stylesheets whose text matches a rule, wherever the build placed them. */
    stylesheetsWith: (rule: RegExp) => walk(dist).filter((file) => file.endsWith('.css') && rule.test(read(file))),
  }
}

type BuildResult = Awaited<ReturnType<typeof buildFixture>>

/** The css list of one Manifest entry; every listed file must exist in the output. */
function referencedStyles(result: BuildResult, index: number) {
  const css = result.manifest.content_scripts?.[index]?.css
  expect(css, `content_scripts[${index}].css`).toEqual(expect.arrayContaining([expect.stringMatching(/\.css$/)]))
  for (const file of css as string[]) expect(result.exists(file), `${file} exists in the output directory`).toBe(true)
  return css as string[]
}

function referencedText(result: BuildResult, index: number) {
  return referencedStyles(result, index).map((file) => result.read(file)).join('\n')
}

/** Matches a minified or unminified rule, also when it shares a selector list. */
function rule(className: string, outlineStyle: string) {
  return new RegExp(`\\.${className}[^{}]*\\{[^}]*outline-style\\s*:\\s*${outlineStyle}`)
}

const PANEL = rule('panel-import-marker', 'dashed')
const BASE = rule('base-handwritten-marker', 'solid')
const THEME = rule('theme-handwritten-marker', 'double')
const WIDGET = rule('widget-transitive-marker', 'groove')
const FIRST = rule('first-entry-marker', 'ridge')
const SECOND = rule('second-entry-marker', 'outset')
const SHARED = rule('shared-widget-marker', 'inset')
const COMMON = rule('common-import-marker', 'dotted')

const matches = ['https://example.com/*']
const panelFiles = {
  'src/content.ts': "import './panel.css'\ndocument.documentElement.dataset.contentCss = 'ready'\n",
  'src/panel.css': '.panel-import-marker { outline-style: dashed; }\n',
}

describe('stylesheets imported by Manifest content scripts', { timeout: 30_000 }, () => {
  it('condition 1: writes the imported stylesheet into content_scripts[0].css', async () => {
    const result = await buildFixture(fixture(panelFiles), [{ matches, js: ['src/content.ts'] }])

    const css = referencedStyles(result, 0)
    expect(css.some((file) => PANEL.test(result.read(file))), 'a referenced file contains the panel.css rule').toBe(true)
  })

  async function expectHandwrittenFirst(handwritten: string[], rules: RegExp[]) {
    const root = fixture({
      ...panelFiles,
      'src/base.css': '.base-handwritten-marker { outline-style: solid; }\n',
      'src/theme.css': '.theme-handwritten-marker { outline-style: double; }\n',
    })
    const result = await buildFixture(root, [{ matches, js: ['src/content.ts'], css: handwritten }])

    const css = referencedStyles(result, 0)
    expect(new Set(css).size, `no duplicate items in ${JSON.stringify(css)}`).toBe(css.length)
    rules.forEach((expected, index) => {
      const text = result.read(css[index])
      expect(text, `css[${index}] is the output of ${handwritten[index]}`).toMatch(expected)
      expect(text, `css[${index}] holds only hand-written rules`).not.toMatch(PANEL)
    })
    const imported = css.findIndex((file) => PANEL.test(result.read(file)))
    expect(imported, `the imported panel.css output follows the hand-written styles in ${JSON.stringify(css)}`)
      .toBeGreaterThanOrEqual(handwritten.length)
  }

  it('condition 2: the hand-written stylesheet output comes first, the imported one after, without duplicates', async () => {
    await expectHandwrittenFirst(['src/base.css'], [BASE])
  })

  it('derived from the failure standard: two hand-written stylesheets keep their order ahead of the imported one', async () => {
    await expectHandwrittenFirst(['src/base.css', 'src/theme.css'], [BASE, THEME])
  })

  it('condition 3: includes a stylesheet imported by a module that the entry imports', async () => {
    const root = fixture({
      'src/content.ts': "import { mountWidget } from './widget'\nmountWidget()\n",
      'src/widget.ts': "import './widget.css'\nexport function mountWidget() { document.documentElement.dataset.widget = 'mounted' }\n",
      'src/widget.css': '.widget-transitive-marker { outline-style: groove; }\n',
    })
    const result = await buildFixture(root, [{ matches, js: ['src/content.ts'] }])

    expect(referencedText(result, 0)).toMatch(WIDGET)
  })

  it('condition 4: each entry references only the stylesheets of its own dependency graph', async () => {
    const root = fixture({
      'src/first.ts': "import './first.css'\ndocument.documentElement.dataset.first = 'ready'\n",
      'src/first.css': '.first-entry-marker { outline-style: ridge; }\n',
      'src/second.ts': "import './second.css'\ndocument.documentElement.dataset.second = 'ready'\n",
      'src/second.css': '.second-entry-marker { outline-style: outset; }\n',
    })
    const result = await buildFixture(root, [
      { matches: ['https://first.example/*'], js: ['src/first.ts'] },
      { matches: ['https://second.example/*'], js: ['src/second.ts'] },
    ])

    const first = referencedText(result, 0)
    const second = referencedText(result, 1)
    expect(first).toMatch(FIRST)
    expect(first).not.toMatch(SECOND)
    expect(second).toMatch(SECOND)
    expect(second).not.toMatch(FIRST)
  })

  it('condition 5: standalone false leaves the entry without css', async () => {
    const result = await buildFixture(fixture(panelFiles), [{ matches, js: ['src/content.ts'] }], {
      contentScripts: { standalone: false },
    })

    // The stylesheet is still built, so the absence below is a decision of the plugin.
    expect(result.stylesheetsWith(PANEL)).not.toEqual([])
    expect(result.manifest.content_scripts[0]).not.toHaveProperty('css')
  })

  it('condition 6: web_accessible_resources still contains the imported stylesheet', async () => {
    const result = await buildFixture(fixture(panelFiles), [{ matches, js: ['src/content.ts'] }])

    const imported = result.stylesheetsWith(PANEL)
    expect(imported).not.toEqual([])
    const resources = (result.manifest.web_accessible_resources ?? [])
      .flatMap((group: { resources?: string[] }) => group.resources ?? [])
    for (const file of imported) expect(resources).toContain(file)
  })
})

describe('content script stylesheets, cases derived from conditions 2-4', { timeout: 30_000 }, () => {
  it('derived from conditions 3 and 4: a module shared by two entries contributes its stylesheet to both', async () => {
    const root = fixture({
      'src/first.ts': "import './first.css'\nimport { mountShared } from './shared-widget'\nmountShared('first')\n",
      'src/first.css': '.first-entry-marker { outline-style: ridge; }\n',
      'src/second.ts': "import './second.css'\nimport { mountShared } from './shared-widget'\nmountShared('second')\n",
      'src/second.css': '.second-entry-marker { outline-style: outset; }\n',
      'src/shared-widget.ts': "import './shared-widget.css'\nexport function mountShared(name: string) { document.documentElement.dataset[name] = 'mounted' }\n",
      'src/shared-widget.css': '.shared-widget-marker { outline-style: inset; }\n',
    })
    const result = await buildFixture(root, [
      { matches: ['https://first.example/*'], js: ['src/first.ts'] },
      { matches: ['https://second.example/*'], js: ['src/second.ts'] },
    ])

    const first = referencedText(result, 0)
    const second = referencedText(result, 1)
    expect(first).toMatch(FIRST)
    expect(first).toMatch(SHARED)
    expect(first).not.toMatch(SECOND)
    expect(second).toMatch(SECOND)
    expect(second).toMatch(SHARED)
    expect(second).not.toMatch(FIRST)
  })

  it('derived from condition 2: two scripts of one entry importing the same stylesheet list it once', async () => {
    const root = fixture({
      'src/first.ts': "import './common.css'\ndocument.documentElement.dataset.first = 'ready'\n",
      'src/second.ts': "import './common.css'\ndocument.documentElement.dataset.second = 'ready'\n",
      'src/common.css': '.common-import-marker { outline-style: dotted; }\n',
    })
    const result = await buildFixture(root, [{ matches, js: ['src/first.ts', 'src/second.ts'] }])

    const css = referencedStyles(result, 0)
    expect(new Set(css).size, `no duplicate items in ${JSON.stringify(css)}`).toBe(css.length)
    expect(css.map((file) => result.read(file)).join('\n')).toMatch(COMMON)
  })
})
