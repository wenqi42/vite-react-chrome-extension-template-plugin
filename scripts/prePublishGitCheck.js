// prepublishonly前检查 git 是否有未commit文件
import { spawnSync } from "child_process"


const checkGitStatus = () => {
    const result = spawnSync('git', ['status', '--porcelain'], { stdio: 'pipe' })
    if (result.stdout.toString().trim()) {
console.error(`Git 有未 commit 的文件：
${result.stdout.toString().trim()}
`)
        process.exit(1)
    }
}

checkGitStatus()
