import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, existsSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const cli = fileURLToPath(new URL('../bin/create.js', import.meta.url))
const run = (cwd: string, args: string[], input = '') =>
  spawnSync(process.execPath, [cli, 'create', ...args], { cwd, input, encoding: 'utf8' })

for (const [style, args, input] of [
  ['css', ['demo', '--css', '--no-tailwind', '--no-eslint', '--no-prettier'], ''],
  ['less', [], 'demo\ny\nn\ny\nless\n'],
  ['sass', ['demo', '--sass', '--tailwind', '--eslint', '--prettier'], ''],
] as const) {
  test(`generated ${style} project provides Doctor after the build`, (t) => {
    const cwd = mkdtempSync(path.join(tmpdir(), 'extension-doctor-cli-'))
    t.after(() => rmSync(cwd, { recursive: true, force: true }))
    const result = run(cwd, [...args], input)
    assert.equal(result.status, 0, result.stderr)
    const pkg = JSON.parse(readFileSync(path.join(cwd, 'demo', 'package.json'), 'utf8'))
    const template = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))
    const plugin = '@vite-react-chrome-extension/plugin'
    const versions = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']
      .flatMap((field) => Object.hasOwn(pkg[field] ?? {}, plugin) ? [pkg[field][plugin]] : [])
    const steps = result.stdout.split(/\r?\n/).map((line) => line.trim())
    assert.equal(pkg.type, 'module')
    assert.deepEqual({
      versions,
      doctor: pkg.scripts.doctor,
      steps: steps.filter((step) => step === 'pnpm run build' || step === 'pnpm run doctor'),
    }, {
      versions: [template.version],
      doctor: 'chrome-extension-doctor --dist dist --json',
      steps: ['pnpm run build', 'pnpm run doctor'],
    })
  })
}

for (const eslint of [false, true]) {
  for (const prettier of [false, true]) {
    test(`interactive creation: eslint=${eslint}, prettier=${prettier}`, () => {
      const cwd = mkdtempSync(path.join(tmpdir(), 'extension-cli-'))
      const result = run(cwd, [], `demo\n${eslint ? 'y' : 'n'}\n${prettier ? 'y' : 'n'}\ny\nless\n`)
      assert.equal(result.status, 0, result.stderr)
      const dir = path.join(cwd, 'demo')
      const pkg = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'))
      assert.equal(pkg.name, 'demo')
      assert.ok(pkg.devDependencies['@types/chrome'])
      assert.ok(existsSync(path.join(dir, 'modules/background/background.ts')))
      for (const moduleName of ['popup', 'options', 'sidepanel', 'devtools']) {
        assert.ok(existsSync(path.join(dir, `modules/${moduleName}/index.html`)), moduleName)
        assert.ok(existsSync(path.join(dir, `modules/${moduleName}/index.tsx`)), moduleName)
        assert.ok(existsSync(path.join(dir, `modules/${moduleName}/${moduleName}.less`)), moduleName)
        const entry = readFileSync(path.join(dir, `modules/${moduleName}/index.tsx`), 'utf8')
        assert.ok(entry.includes(`'./${moduleName}.less'`), moduleName)
        assert.ok(!entry.includes(`${moduleName}.css`), moduleName)
        assert.match(readFileSync(path.join(dir, `modules/${moduleName}/${moduleName}.less`), 'utf8'), /tailwindcss/)
      }
      assert.equal(pkg.devDependencies.less, '^4.4.0')
      assert.equal(pkg.devDependencies.tailwindcss, '^4.1.0')
      assert.equal(pkg.devDependencies['@tailwindcss/postcss'], '^4.1.0')
      assert.ok(!readFileSync(path.join(dir, 'vite.config.ts'), 'utf8').includes('tailwind: false'))
      assert.ok(existsSync(path.join(dir, 'vite.config.ts')))
      const tsconfig = JSON.parse(readFileSync(path.join(dir, 'tsconfig.json'), 'utf8'))
      assert.equal(tsconfig.compilerOptions.preserveSymlinks, true)
      for (const locale of ['en', 'zh_CN']) {
        const messages = JSON.parse(readFileSync(path.join(dir, `public/_locales/${locale}/messages.json`), 'utf8'))
        assert.equal(messages.extName.message, 'demo', locale)
        assert.ok(messages.extDescription.message, locale)
        assert.ok(messages.popupTitle.message, locale)
      }
      const viteConfig = readFileSync(path.join(dir, 'vite.config.ts'), 'utf8')
      assert.match(viteConfig, /default_locale: 'en'/)
      assert.match(viteConfig, /__MSG_extName__/)
      assert.match(viteConfig, /'sidePanel'/)
      assert.equal(Boolean(pkg.devDependencies.eslint), eslint)
      assert.equal(Boolean(pkg.devDependencies.prettier), prettier)
      assert.equal(existsSync(path.join(dir, 'eslint.config.ts')), eslint)
      assert.equal(existsSync(path.join(dir, '.prettierrc.json')), prettier)
      assert.equal(existsSync(path.join(dir, '.prettierignore')), prettier)
      if (prettier) assert.match(readFileSync(path.join(dir, '.prettierignore'), 'utf8'), /pnpm-lock\.yaml/)
      assert.match(readFileSync(path.join(dir, 'pnpm-workspace.yaml'), 'utf8'), /allowBuilds:\s+esbuild: true/)
      assert.equal(Boolean(pkg.scripts.lint), eslint)
      assert.equal(Boolean(pkg.scripts.format), prettier)
      const before = readFileSync(path.join(dir, 'package.json'), 'utf8')
      assert.equal(run(cwd, ['demo', '--no-eslint', '--no-prettier']).status, 1)
      assert.equal(readFileSync(path.join(dir, 'package.json'), 'utf8'), before)
    })
  }
}

test('flags allow unattended use; invalid options and interrupted input do not write files', () => {
  const cwd = mkdtempSync(path.join(tmpdir(), 'extension-cli-'))
  for (const args of [['--unknown'], ['demo', '--eslint', '--no-eslint'], ['demo', '--tailwind', '--no-tailwind'], ['Invalid Name']]) {
    assert.equal(run(cwd, args).status, 1)
  }
  assert.equal(run(cwd, [], 'demo\n').status, 1)
  assert.deepEqual(readdirSync(cwd), [])
  assert.equal(run(cwd, ['demo', '--eslint', '--prettier', '--tailwind', '--sass']).status, 0)
  const created = JSON.parse(readFileSync(path.join(cwd, 'demo', 'package.json'), 'utf8'))
  assert.equal(created.devDependencies.sass, '^1.93.2')
  for (const moduleName of ['popup', 'options', 'sidepanel', 'devtools']) {
    assert.ok(existsSync(path.join(cwd, 'demo', `modules/${moduleName}/${moduleName}.sass`)), moduleName)
  }
})

test('tailwind can be disabled by flag or answer', () => {
  for (const [args, input] of [
    [['demo', '--no-tailwind', '--no-eslint', '--no-prettier', '--css'], ''],
    [[], 'demo\nn\nn\nn\ncss\n'],
  ] as const) {
    const cwd = mkdtempSync(path.join(tmpdir(), 'extension-cli-'))
    assert.equal(run(cwd, [...args], input).status, 0)
    const dir = path.join(cwd, 'demo')
    const pkg = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'))
    assert.equal(pkg.devDependencies.tailwindcss, undefined)
    assert.equal(pkg.devDependencies['@tailwindcss/postcss'], undefined)
    assert.match(readFileSync(path.join(dir, 'vite.config.ts'), 'utf8'), /tailwind: false/)
    const popupStyle = readFileSync(path.join(dir, 'modules/popup/popup.css'), 'utf8')
    assert.ok(!popupStyle.includes('tailwindcss'))
    assert.match(popupStyle, /background: #0f172a/)
    for (const moduleName of ['options', 'sidepanel', 'devtools']) {
      assert.equal(readFileSync(path.join(dir, `modules/${moduleName}/${moduleName}.css`), 'utf8'), popupStyle, moduleName)
    }
  }
})

test('disabling tailwind keeps the selected preprocessor syntax', () => {
  const cwd = mkdtempSync(path.join(tmpdir(), 'extension-cli-'))
  assert.equal(run(cwd, ['demo', '--no-tailwind', '--no-eslint', '--no-prettier', '--sass']).status, 0)
  const sass = readFileSync(path.join(cwd, 'demo', 'modules/popup/popup.sass'), 'utf8')
  assert.ok(!sass.includes('{'))
  assert.match(sass, /background: #0f172a/)
})
