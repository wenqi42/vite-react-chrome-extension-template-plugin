#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { createInterface, type Interface } from 'node:readline'
import { confirm, input, select } from '@inquirer/prompts'

const [, , command, ...args] = process.argv
const templateDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../template')
const interactive = Boolean(process.stdin.isTTY && process.stdout.isTTY)
type Style = 'css' | 'less' | 'sass'

function projectNameError(name: string) {
  return !/^[a-z0-9][a-z0-9._-]*$/.test(name) ||
    name.length > 214 ||
    ['node_modules', 'favicon.ico'].includes(name)
    ? 'Project name must be a lowercase npm name (letters, numbers, dots, hyphens or underscores).'
    : undefined
}

function projectName(value: string) {
  return path.basename(path.resolve(process.cwd(), value || 'my-chrome-extension'))
}

function isPromptCancellation(error: unknown) {
  return error instanceof Error &&
    ['ExitPromptError', 'CancelPromptError', 'AbortPromptError'].includes(error.name)
}

async function main() {
  if (command === '--help' || command === '-h') {
    console.log('Usage: @vite-react-chrome-extension/template create [directory] [--eslint|--no-eslint] [--prettier|--no-prettier] [--tailwind|--no-tailwind] [--css|--less|--sass]')
    return
  }
  if (command !== 'create') throw new Error('Usage: @vite-react-chrome-extension/template create [directory]')
  const flags = new Set(args.filter(arg => arg.startsWith('--')))
  const allowed = ['--eslint', '--no-eslint', '--prettier', '--no-prettier', '--tailwind', '--no-tailwind', '--css', '--less', '--sass']
  for (const flag of flags) {
    if (!allowed.includes(flag)) throw new Error(`Unknown option: ${flag}`)
  }
  const positional = args.filter(arg => !arg.startsWith('--'))
  if (positional.length > 1) throw new Error('Only one project directory is allowed.')
  for (const tool of ['eslint', 'prettier', 'tailwind']) {
    if (flags.has(`--${tool}`) && flags.has(`--no-${tool}`)) throw new Error(`Conflicting options for ${tool}`)
  }
  const styleFlags = ['--css', '--less', '--sass'].filter(flag => flags.has(flag))
  if (styleFlags.length > 1) throw new Error('Conflicting stylesheet options.')
  let rl: Interface | undefined
  let lines: AsyncIterableIterator<string> | undefined
  async function ask(question: string) {
    if (!rl) {
      rl = createInterface({ input: process.stdin, crlfDelay: Infinity })
      lines = rl[Symbol.asyncIterator]()
    }
    process.stdout.write(question)
    const answer = await lines!.next()
    if (answer.done) throw new Error('Input ended; creation cancelled. Supply a directory and explicit tool flags for non-interactive use.')
    return answer.value.trim()
  }
  async function askProjectName() {
    if (!interactive) {
      return await ask('Project name (my-chrome-extension): ') || 'my-chrome-extension'
    }
    const answer = await input({
      message: 'Project name',
      default: 'my-chrome-extension',
      validate(value) {
        return projectNameError(projectName(value)) || true
      },
    })
    return answer.trim() || 'my-chrome-extension'
  }
  try {
    if (interactive) console.log('\nCreate a Chrome Manifest V3 extension with Vite\n')
    const projectArg = positional[0] || await askProjectName()
    const targetDir = path.resolve(process.cwd(), projectArg)
    const name = path.basename(targetDir)
    const invalidName = projectNameError(name)
    if (invalidName) throw new Error(invalidName)
    if (fs.existsSync(targetDir) && (!fs.statSync(targetDir).isDirectory() || fs.readdirSync(targetDir).length > 0)) {
      throw new Error(`Target directory is not empty or is not a directory: ${targetDir}`)
    }
    async function choose(tool: 'eslint' | 'prettier') {
      if (flags.has(`--${tool}`)) return true
      if (flags.has(`--no-${tool}`)) return false
      const label = tool === 'eslint' ? 'ESLint' : 'Prettier'
      if (interactive) return confirm({ message: `Enable ${label}?`, default: false })
      while (true) {
        const answer = (await ask(`Enable ${label}? (y/N): `)).toLowerCase()
        if (['', 'n', 'no'].includes(answer)) return false
        if (['y', 'yes'].includes(answer)) return true
        console.log('Please enter y or n.')
      }
    }
    async function chooseStyle(): Promise<Style> {
      const styleFlag = styleFlags[0]?.slice(2) as Style | undefined
      if (styleFlag) return styleFlag
      if (interactive) {
        return select<Style>({
          message: 'Stylesheet format',
          choices: [
            { name: 'CSS', value: 'css', description: 'Plain CSS' },
            { name: 'Less', value: 'less', description: 'Less preprocessor' },
            { name: 'Sass', value: 'sass', description: 'Indented Sass syntax' },
          ],
          default: 'css',
        })
      }
      while (true) {
        const answer = (await ask('Stylesheet format? (css/less/sass, default css): ')).toLowerCase()
        if (['', 'css', 'less', 'sass'].includes(answer)) return (answer || 'css') as Style
        console.log('Please enter css, less or sass.')
      }
    }
    async function chooseTailwind() {
      if (flags.has('--tailwind')) return true
      if (flags.has('--no-tailwind')) return false
      if (interactive) return confirm({ message: 'Enable Tailwind CSS?', default: true })
      while (true) {
        const answer = (await ask('Enable Tailwind CSS? (Y/n): ')).toLowerCase()
        if (['', 'y', 'yes'].includes(answer)) return true
        if (['n', 'no'].includes(answer)) return false
        console.log('Please enter y or n.')
      }
    }
    const eslint = await choose('eslint')
    const prettier = await choose('prettier')
    const tailwind = await chooseTailwind()
    const style = await chooseStyle()
    fs.mkdirSync(targetDir, { recursive: true })
    fs.cpSync(templateDir, targetDir, { recursive: true })
    const packageJsonPath = path.join(targetDir, 'package.json')
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'))
    packageJson.name = name
    packageJson.devDependencies[style === 'less' ? 'less' : style === 'sass' ? 'sass' : 'postcss'] =
      style === 'less' ? '^4.4.0' : style === 'sass' ? '^1.93.2' : '^8.5.6'
    const pageModules = ['popup', 'options', 'sidepanel', 'devtools']
    for (const moduleName of pageModules) {
      const moduleDir = path.join(targetDir, `modules/${moduleName}`)
      fs.renameSync(path.join(moduleDir, `${moduleName}.css`), path.join(moduleDir, `${moduleName}.${style}`))
      const entryPath = path.join(moduleDir, 'index.tsx')
      const entry = fs.readFileSync(entryPath, 'utf8')
      if (!entry.includes(`'./${moduleName}.css'`)) throw new Error(`Template modules/${moduleName}/index.tsx no longer imports ./${moduleName}.css.`)
      fs.writeFileSync(entryPath, entry.replace(`'./${moduleName}.css'`, `'./${moduleName}.${style}'`))
    }
    for (const locale of ['en', 'zh_CN']) {
      const messagesPath = path.join(targetDir, `public/_locales/${locale}/messages.json`)
      const messages = JSON.parse(fs.readFileSync(messagesPath, 'utf8'))
      if (!messages.extName) throw new Error(`Template _locales/${locale}/messages.json no longer contains extName.`)
      messages.extName.message = name
      fs.writeFileSync(messagesPath, `${JSON.stringify(messages, null, 2)}\n`)
    }
    const optionalDir = path.resolve(templateDir, '../optional')
    if (!tailwind) {
      delete packageJson.devDependencies.tailwindcss
      delete packageJson.devDependencies['@tailwindcss/postcss']
      const plainCss = fs.readFileSync(path.join(optionalDir, style === 'sass' ? 'plain.sass' : 'plain.css'), 'utf8')
      for (const moduleName of pageModules) {
        fs.writeFileSync(path.join(targetDir, `modules/${moduleName}/${moduleName}.${style}`), plainCss)
      }
      const viteConfigPath = path.join(targetDir, 'vite.config.ts')
      const viteConfig = fs.readFileSync(viteConfigPath, 'utf8')
      if (!viteConfig.includes('chromeExtension({')) throw new Error('Template vite.config.ts no longer contains chromeExtension({).')
      fs.writeFileSync(viteConfigPath, viteConfig.replace('chromeExtension({', 'chromeExtension({\n      tailwind: false,'))
    }
    if (eslint) {
      Object.assign(packageJson.devDependencies, {
        eslint: '^9.39.0', '@eslint/js': '^9.39.0', 'typescript-eslint': '^8.46.0',
        'eslint-plugin-react-hooks': '^5.2.0', 'eslint-plugin-react-refresh': '^0.4.24', globals: '^16.4.0', jiti: '^2.6.1'
      })
      packageJson.scripts.lint = 'eslint .'
      packageJson.scripts['lint:fix'] = 'eslint . --fix'
      fs.copyFileSync(path.join(optionalDir, 'eslint.config.ts'), path.join(targetDir, 'eslint.config.ts'))
    }
    if (prettier) {
      packageJson.devDependencies.prettier = '^3.6.2'
      packageJson.scripts.format = 'prettier --write .'
      packageJson.scripts['format:check'] = 'prettier --check .'
      fs.copyFileSync(path.join(optionalDir, 'prettier.json'), path.join(targetDir, '.prettierrc.json'))
      fs.writeFileSync(path.join(targetDir, '.prettierignore'), 'node_modules\ndist\npackage-lock.json\npnpm-lock.yaml\n')
    }
    fs.writeFileSync(path.join(targetDir, '.gitignore'), 'node_modules\ndist\n*.local\n')
    fs.writeFileSync(packageJsonPath, `${JSON.stringify(packageJson, null, 2)}\n`)
    console.log(`\nCreated ${name} at ${targetDir}`)
    console.log(`\nNext steps:\n\n  cd ${JSON.stringify(projectArg)}\n  pnpm install\n  pnpm run dev\n\n  pnpm run build\n  pnpm run doctor\n`)
  } finally {
    rl?.close()
  }
}

main().catch((error: unknown) => {
  if (isPromptCancellation(error)) {
    console.log('\nCreation cancelled.')
    process.exitCode = 1
    return
  }
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
