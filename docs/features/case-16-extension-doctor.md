# CASE-16：Extension Doctor

状态：现有。Doctor 检查已构建的 Chrome MV3 扩展，输出可读诊断或 JSON 报告。它提供常见配置和资源诊断，不是完整的 Chrome schema 校验器。

## 使用

模板项目先运行 `pnpm run build`，再运行 `pnpm run doctor` 读取 JSON 诊断。`-h` 或 `--help` 查看命令参数。路径同时接受 `--dist dist` 和 `--dist=dist`。

安装插件后，可以在扩展项目中运行：

```bash
pnpm exec chrome-extension-doctor --dist dist
pnpm exec chrome-extension-doctor --dist dist --json
```

仓库维护者使用（先构建插件和示例）：

```bash
pnpm run build
pnpm --filter @example/basic-extension exec chrome-extension-doctor --dist dist --json
```

`--root` 指定项目目录，`--dist` 相对于该目录解析。静态与开发服务检查需要 Node.js 18+；Chrome/Chromium CDP 诊断需要 Node.js 22+ 的内置 WebSocket。

## 检查范围

- Manifest 的常见 MV3 字段、扩展页面 CSP 和本地资源引用。
- HTML、JavaScript 静态导入、worker/content script、CSS 中可确定的本地引用。
- Babel 解析 worker 产物及其本地静态依赖。遇到 `import()` 报 `SERVICE_WORKER_DYNAMIC_IMPORT`，包括变量路径。`background.type: "module"` 允许静态导入。扩展页面和内容脚本里的 `import()` 不触发这条检查。
- `content_scripts[].js` 和 `chrome-extension-dynamic-scripts.json` 列出的脚本能否按经典脚本解析，不能时报告 `CONTENT_SCRIPT_MODULE_SYNTAX`。
- `web_accessible_resources[].matches` 的路径是否为 `/*`，不是时给出 `WAR_MATCH_PATH` 警告，Chrome 目前会因此拒绝加载扩展。
- 构建产物中的权限，以及插件生成的权限来源证据。
- 可选的开发服务状态：revision、building、错误、连接地址与输出目录。
- 可选的 Chrome/Chromium 扩展加载、worker/page 上下文、注册错误和运行时错误。

```bash
pnpm exec chrome-extension-doctor \
  --dist dist \
  --dev-url http://localhost:5173 \
  --json

pnpm exec chrome-extension-doctor \
  --dist dist \
  --cdp http://localhost:9222 \
  --extension-id aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa \
  --json
```

使用 `--timeout-ms` 调整请求超时。CDP 检查连接到已启动且开放远程调试的 Chrome/Chromium，不代替加载 unpacked 扩展。Doctor 不修改项目、权限、Chrome 配置或已有标签页；它会关闭自己创建的诊断标签页。

## 报告与退出码

JSON 包含 `ok`、`issues`、`checks` 和 `permissions`。每个 issue 包含稳定的 `code`、`level`、`message`、`hint`，可以附带 `field` 或 `file`。存在 error 时退出码为非零；warning 不单独导致失败。未请求的 dev/CDP 检查标记为 skipped，不能当作运行时通过。

权限报告区分最终 `actual`、显式 `explicit`、AST 推导 `inferred` 和手动配置的 `hostPermissions`。来源读取 `chrome-extension-diagnostics.json`，与构建产物一起检查。来源不可用时明确警告，不把未知权限归类为显式或推导。证据来自参与构建的模块；`autoPermissions: false` 仍关闭自动补充，host 权限仍由用户管理。

## 限制与验证

无法静态确定的运行时 URL、任意脚本生成的路径和完整 Chrome schema 不在静态诊断保证范围内。无活动 worker 时，Doctor 不会把声明了 background 的扩展判定为运行时通过；可先在 Chrome/Chromium 扩展管理页唤醒并检查 worker 后重新诊断。诊断反映当前构建目录和浏览器状态，不是持续监控。

```bash
pnpm exec vitest run packages/vite-plugin-chrome-extension/test/doctor.vitest.ts
pnpm exec vitest run packages/vite-plugin-chrome-extension/test/doctor-cli.vitest.ts packages/vite-plugin-chrome-extension/test/worker-imports.vitest.ts
pnpm run test:browser -- --suite doctor
pnpm run test:coverage
```

详细契约见 [Doctor 验收标准](../spec/acceptance/extension-doctor.md)、[命令行参数](../spec/acceptance/doctor-cli.md)和 [worker 导入检查](../spec/acceptance/worker-imports.md)。支持状态见[能力矩阵](../acceptance-matrix.md)。
