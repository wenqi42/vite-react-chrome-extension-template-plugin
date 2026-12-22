import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { afterEach, describe, expect, it } from 'vitest'
import { build } from 'vite'
import chromeExtension, { defineBackground } from '../index.js'

// Public-contract suite for docs/spec/acceptance/manifest-conventions.md.
// It observes only real build output (manifest.json, the diagnostics file and
// copied files) and the documented Doctor CLI. Condition 13 is verified with
// the example build, verify:extension and the network-rewrite browser suite.

type DoctorReport = {
  ok: boolean
  issues: Array<{ code: string; level: string; message: string }>
  permissions: {
    actual: string[]
    explicit: string[] | null
    inferred: Array<{ permission: string; sources: Array<{ file: string; api: string }> }>
  }
}

const roots: string[] = []
afterEach(() => {
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true })
})

function crc32(buffer: Buffer) {
  let crc = ~0
  for (const byte of buffer) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1))
  }
  return ~crc >>> 0
}

function pngChunk(type: string, data: Buffer) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const checksum = Buffer.alloc(4)
  checksum.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, checksum])
}

/** A valid size×size RGBA PNG, so fixture icons are real raster files. */
function png(size: number) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header.set([8, 6, 0, 0, 0], 8)
  const row = Buffer.alloc(1 + size * 4)
  for (let x = 0; x < size; x++) row.set([0x1a, 0x73, 0xe8, 0xff], 1 + x * 4)
  const pixels = Buffer.concat(Array.from({ length: size }, () => row))
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', zlib.deflateSync(pixels)),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
}

function fixture(files: Record<string, string | Buffer>) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'manifest-conventions-')))
  roots.push(root)
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(root, name)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, content)
  }
  return root
}

async function buildFixture(root: string, options: Record<string, unknown>, viteConfig: Record<string, unknown> = {}) {
  const dist = path.join(root, 'dist')
  await build({
    root,
    configFile: false,
    logLevel: 'silent',
    ...viteConfig,
    plugins: [chromeExtension({ tailwind: false, ...options } as never)],
    build: { outDir: dist, emptyOutDir: true },
  })
  const raw = fs.readFileSync(path.join(dist, 'manifest.json'), 'utf8')
  return {
    dist,
    raw,
    manifest: JSON.parse(raw) as Record<string, any>,
    diagnostics: () => JSON.parse(fs.readFileSync(path.join(dist, 'chrome-extension-diagnostics.json'), 'utf8')),
    exists: (file: string) => fs.existsSync(path.join(dist, file)),
    bytes: (file: string) => fs.readFileSync(path.join(dist, file)),
  }
}

/** Key order of a flat top-level object as written in manifest.json. */
function writtenKeyOrder(raw: string, field: string) {
  const match = new RegExp(`"${field}"\\s*:\\s*\\{([^{}]*)\\}`).exec(raw)
  return match ? [...match[1].matchAll(/"([^"]+)"\s*:/g)].map((item) => item[1]) : []
}

async function doctor(args: string[]) {
  const moduleName = '../doctor.js'
  const api = await import(moduleName)
  const output: string[] = []
  const code = await api.runDoctorCli(args, (text: string) => output.push(text))
  return { code, report: JSON.parse(output.join('\n')) as DoctorReport }
}

const SIZES = [16, 32, 48, 128]
const conventionIcons = Object.fromEntries(SIZES.map((size) => [`public/icon/icon-${size}.png`, png(size)]))
const expectedIcons = { '16': 'icon/icon-16.png', '32': 'icon/icon-32.png', '48': 'icon/icon-48.png', '128': 'icon/icon-128.png' }
const background = { 'src/background.ts': "console.log('background ready')\n" }
const popupPage = '<!doctype html><html><head><title>Popup</title></head><body><main>Popup</main></body></html>\n'
const sidePanelPage = '<!doctype html><html><head><title>Side panel</title></head><body><main>Side panel</main></body></html>\n'
const svgIcon = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16"/></svg>\n'

function iconOptions(manifest: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) {
  return {
    pages: false,
    background: defineBackground('src/background.ts'),
    manifest: { name: 'Icon conventions', version: '1.0.0', ...manifest },
    ...extra,
  }
}

describe('icon conventions from the icon/ directory of the Vite publicDir', { timeout: 30_000 }, () => {
  it('condition 1: fills icons from public/icon/icon-<size>.png with numeric keys in ascending order', async () => {
    const root = fixture({ ...background, ...conventionIcons })
    const result = await buildFixture(root, iconOptions())

    expect(result.manifest.icons).toStrictEqual(expectedIcons)
    expect(writtenKeyOrder(result.raw, 'icons')).toEqual(['16', '32', '48', '128'])
    for (const size of SIZES) {
      const file = `icon/icon-${size}.png`
      expect(result.exists(file), file).toBe(true)
      expect(result.bytes(file).equals(fs.readFileSync(path.join(root, 'public', file))), file).toBe(true)
    }
  })

  it.each([
    ['a discovered popup page', { files: { 'modules/popup/index.html': popupPage }, options: {}, manifest: {} }],
    ['a hand-written action.default_title', { files: {}, options: { pages: false }, manifest: { action: { default_title: 'Toolbar title' } } }],
  ])('condition 2: copies icons into action.default_icon for %s and keeps the other action fields', async (_label, { files, options, manifest }) => {
    const settings = {
      background: defineBackground('src/background.ts'),
      manifest: { name: 'Icon conventions', version: '1.0.0', ...manifest },
      ...options,
    }
    const without = await buildFixture(fixture({ ...background, ...files }), settings)
    const withIcons = await buildFixture(fixture({ ...background, ...files, ...conventionIcons }), settings)

    expect(without.manifest.action).toEqual(expect.any(Object))
    expect(without.manifest.action).not.toHaveProperty('default_icon')
    expect(withIcons.manifest.icons).toStrictEqual(expectedIcons)
    expect(withIcons.manifest.action?.default_icon).toStrictEqual(withIcons.manifest.icons)
    expect(withIcons.manifest.action).toStrictEqual({ ...without.manifest.action, default_icon: expectedIcons })
  })

  it('condition 3: does not create an action only to hold the icons', async () => {
    const result = await buildFixture(fixture({ ...background, ...conventionIcons }), iconOptions())

    expect(result.manifest).not.toHaveProperty('action')
    // The convention must be active in this fixture, otherwise the check above proves nothing.
    expect(result.manifest.icons).toStrictEqual(expectedIcons)
  })

  it.each([
    ['a string', 'icon/icon-32.png' as string | Record<string, string>],
    ['an object with only some sizes', { '16': 'icon/icon-16.png' }],
  ])('condition 4: keeps hand-written icons and an action.default_icon written as %s exactly as written', async (_label, defaultIcon) => {
    const root = fixture({ ...background, ...conventionIcons, 'public/brand.png': png(128) })
    const result = await buildFixture(root, iconOptions({ icons: { 128: 'brand.png' }, action: { default_icon: defaultIcon } }))

    expect(result.manifest.icons).toStrictEqual({ '128': 'brand.png' })
    expect(result.manifest.action?.default_icon).toStrictEqual(defaultIcon)
  })

  it('condition 5: ignores files that do not match public/icon/icon-<positive integer>.png', async () => {
    const root = fixture({
      ...background,
      'public/icon-16.png': png(16),
      'public/icon/icon.png': png(16),
      'public/icon/icon-16.svg': svgIcon,
      'public/icon/icon-small.png': png(16),
      'public/icon/sub/icon-16.png': png(16),
    })
    const result = await buildFixture(root, iconOptions({ action: { default_title: 'Toolbar title' } }))

    expect(result.manifest).not.toHaveProperty('icons')
    expect(result.manifest.action).toStrictEqual({ default_title: 'Toolbar title' })
  })

  it('condition 6: publicDir false disables the convention even when the files exist', async () => {
    const root = fixture({ ...background, ...conventionIcons })
    const result = await buildFixture(root, iconOptions({ action: { default_title: 'Toolbar title' } }), { publicDir: false })

    expect(result.manifest).not.toHaveProperty('icons')
    expect(result.manifest.action).toStrictEqual({ default_title: 'Toolbar title' })
  })
})

describe('icon conventions, cases derived from the stated file pattern and publicDir source', { timeout: 30_000 }, () => {
  it('derived from condition 5: accepts any positive integer size and rejects icon/icon-0.png', async () => {
    const root = fixture({
      ...background,
      'public/icon/icon-0.png': png(1),
      'public/icon/icon-16.png': png(16),
      'public/icon/icon-24.png': png(24),
    })
    const result = await buildFixture(root, iconOptions())

    expect(result.manifest.icons).toStrictEqual({ '16': 'icon/icon-16.png', '24': 'icon/icon-24.png' })
  })

  it('derived from the scope statement: reads icons from the icon/ directory of a custom Vite publicDir only', async () => {
    const files = Object.fromEntries(SIZES.map((size) => [`static/icon/icon-${size}.png`, png(size)]))
    const root = fixture({ ...background, ...files, 'public/icon/icon-64.png': png(64) })
    const result = await buildFixture(root, iconOptions(), { publicDir: 'static' })

    expect(result.manifest.icons).toStrictEqual(expectedIcons)
    for (const size of SIZES) expect(result.exists(`icon/icon-${size}.png`), `icon/icon-${size}.png`).toBe(true)
  })
})

describe('sidePanel permission from a declared side panel', { timeout: 30_000 }, () => {
  const sidePanelManifest = { name: 'Side panel', version: '1.0.0' }

  it('condition 7: a discovered modules/sidepanel/index.html adds sidePanel', async () => {
    const result = await buildFixture(fixture({ 'modules/sidepanel/index.html': sidePanelPage }), { manifest: sidePanelManifest })

    expect(result.manifest.side_panel).toStrictEqual({ default_path: 'modules/sidepanel/index.html' })
    expect(result.manifest.permissions ?? []).toContain('sidePanel')
  })

  it('condition 8: a hand-written side_panel.default_path adds sidePanel when pages is false', async () => {
    const root = fixture({ 'src/panel.html': sidePanelPage })
    const result = await buildFixture(root, {
      pages: false,
      manifest: { ...sidePanelManifest, side_panel: { default_path: 'src/panel.html' } },
    })

    expect(result.manifest.side_panel?.default_path).toEqual(expect.any(String))
    expect(result.exists(result.manifest.side_panel.default_path)).toBe(true)
    expect(result.manifest.permissions ?? []).toContain('sidePanel')
  })

  it('condition 9: autoPermissions false does not add sidePanel', async () => {
    const result = await buildFixture(fixture({ 'modules/sidepanel/index.html': sidePanelPage }), {
      autoPermissions: false,
      manifest: sidePanelManifest,
    })

    expect(result.manifest.side_panel).toStrictEqual({ default_path: 'modules/sidepanel/index.html' })
    expect(result.manifest.permissions ?? []).not.toContain('sidePanel')
  })

  it.each([
    ['sidePanel', ['sidePanel']],
    ['storage,sidePanel', ['storage', 'sidePanel']],
  ])('condition 10: hand-written permissions [%s] keep one sidePanel and diagnostics explicit equals the list', async (_label, permissions) => {
    const result = await buildFixture(fixture({ 'modules/sidepanel/index.html': sidePanelPage }), {
      manifest: { ...sidePanelManifest, permissions },
    })

    expect(result.manifest.permissions).toEqual(expect.arrayContaining(permissions))
    expect(result.manifest.permissions.filter((permission: string) => permission === 'sidePanel')).toHaveLength(1)
    // The diagnostics file already listed explicit permissions in sorted order
    // before this change, so the comparison covers membership, not order.
    const explicit = result.diagnostics().permissions.explicit as string[]
    expect([...explicit].sort()).toEqual([...permissions].sort())
  })

  it('condition 11: Doctor --json attributes sidePanel to the Manifest side panel page', async () => {
    const root = fixture({ 'modules/sidepanel/index.html': sidePanelPage })
    const result = await buildFixture(root, { manifest: sidePanelManifest })
    const { report } = await doctor(['--root', root, '--dist', result.dist, '--json'])

    expect(report.permissions.inferred).toContainEqual(expect.objectContaining({ permission: 'sidePanel' }))
    const sources = report.permissions.inferred.find((item) => item.permission === 'sidePanel')?.sources ?? []
    expect(sources.length).toBeGreaterThan(0)
    for (const source of sources) {
      expect(source).toMatchObject({ file: result.manifest.side_panel.default_path, api: 'manifest.side_panel' })
    }
    expect(report.issues.map((issue) => issue.code)).not.toContain('PERMISSION_PROVENANCE_UNAVAILABLE')
  })

  it('control for condition 11: Doctor reports PERMISSION_PROVENANCE_UNAVAILABLE when build evidence is missing', async () => {
    const root = fixture({ 'modules/sidepanel/index.html': sidePanelPage })
    const result = await buildFixture(root, { manifest: sidePanelManifest })
    fs.rmSync(path.join(result.dist, 'chrome-extension-diagnostics.json'))
    const { report } = await doctor(['--root', root, '--dist', result.dist, '--json'])

    expect(report.issues.map((issue) => issue.code)).toContain('PERMISSION_PROVENANCE_UNAVAILABLE')
  })

  it('condition 12: no side panel and no chrome.sidePanel call adds no sidePanel', async () => {
    const root = fixture({
      'src/background.ts': "chrome.storage.local.get('settings')\nconsole.log('chrome.sidePanel.open is only mentioned here')\n",
    })
    const result = await buildFixture(root, {
      pages: false,
      background: defineBackground('src/background.ts'),
      manifest: { name: 'No side panel', version: '1.0.0' },
    })

    expect(result.manifest).not.toHaveProperty('side_panel')
    // Inference is active in this build: storage comes from the AST.
    expect(result.manifest.permissions ?? []).toContain('storage')
    expect(result.manifest.permissions ?? []).not.toContain('sidePanel')
  })
})
