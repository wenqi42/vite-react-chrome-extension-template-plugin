# 模板 Doctor 验收

路径 A。基于生成项目的实际构建产物验证。

1. 生成的项目安装一个与模板版本一致的插件依赖。CSS、Less、Sass 及可选工具组合均提供独立 `doctor` 脚本，等价于 `chrome-extension-doctor --dist dist --json`。创建提示在构建后列出 `pnpm run doctor`。
2. 外部打包验收在每个生成项目构建后实际运行 Doctor。进程成功且 JSON `ok` 为真才通过，缺文件时退出非零并给出 JSON 错误。保留已有产物校验和浏览器检查。
3. 生成项目以 ESM 编写，worker 的 Manifest 类型为 `module`。文档区分源码、构建产物和运行环境，说明 Doctor 是静态检查。

任一条件未满足即 FAIL。验证采用 CLI 回归、外部项目、现有 36 个组合及浏览器回归。
