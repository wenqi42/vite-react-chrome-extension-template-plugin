import fsExtra from 'fs-extra'
import { globby } from 'globby'
import { select } from '@inquirer/prompts'
import { spawnSync } from 'child_process'
import { stdout } from 'process'
import './prePublishGitCheck.js'

const versionMatch = /^(\d+)\.(\d+)\.(\d+)(-[a-zA-Z0-9]+\.(\d+))?$/

const checkPnpmLogin = async ()=>{
    const res = spawnSync('npm', ['whoami'], { stdio: 'inherit',shell:true })
    if(res.status !== 0 || res.stdout?.toString?.().includes('npm error')){
        throw new Error('Please login to npm before publishing. Run "npm login" to log in.')
    }
}

const main = async () => {
    await checkPnpmLogin()
    const packageJson = fsExtra.readJsonSync('package.json')
    console.log(`Current version: ${packageJson.version}`)

    const v = packageJson.version.match(versionMatch)
    if (!v) {
        throw new Error(`Current version has invalid format: ${packageJson.version}`)
    }

    // eslint-disable-next-line no-unused-vars
    const [_, major, minor, patch, _beta, betaNum] = v
    const versionBump = await select({
        message: '版本升级类型',
        choices: ['beta', 'patch', 'minor', 'major'],
    })

    switch (versionBump) {
        case 'beta': {
            const newBetaNum = betaNum ? parseInt(betaNum) + 1 : 1
            packageJson.version = `${major}.${minor}.${patch}-beta.${newBetaNum}`
            break
        }
        case 'patch': {
            packageJson.version = `${major}.${minor}.${parseInt(patch) + 1}`
            break
        }
        case 'minor': {
            packageJson.version = `${major}.${parseInt(minor) + 1}.0`
            break
        }
        case 'major': {
            packageJson.version = `${parseInt(major) + 1}.0.0`
            break
        }
    }
    await fsExtra.writeJson('package.json', packageJson, { spaces: 2 })

    // 子packages同步同一版本
    const packages = await globby('packages/*/package.json')
    for (const pkg of packages) {
        const pkgJson = fsExtra.readJsonSync(pkg)
        pkgJson.version = packageJson.version
        await fsExtra.writeJson(pkg, pkgJson, { spaces: 2 })
    }
    const templatedepedencyVersion = fsExtra.readJsonSync('packages/create-chrome-extension/template/package.json')
    templatedepedencyVersion.devDependencies['@vite-react-chrome-extension/plugin'] = packageJson.version
    await fsExtra.writeJson('packages/create-chrome-extension/template/package.json', templatedepedencyVersion, { spaces: 2 })

    spawnSync('pnpm', ['install'], { stdio: 'inherit' })

    spawnSync('pnpm', ['run', 'build'], { stdio: 'inherit' })

    spawnSync('pnpm', ['run', 'build:types'], { stdio: 'inherit' })

    spawnSync('git', ['add', '.'], { stdio: 'inherit' })

    spawnSync('git', ['commit', '-m', `chore: bump version to ${packageJson.version}`], { stdio: 'inherit' })

    for (const pkg of packages) {
        spawnSync('npm', ['publish', pkg, '--access', 'public'], { stdio: 'inherit' })
        stdout.write(`Published ${pkg} successfully,currentVersion: ${packageJson.version}\n`)
    }
}



main()
