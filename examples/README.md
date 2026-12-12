# 示例

三个示例都是仓库 workspace，用于验证插件行为并在真实 Chrome 中验收。它们不发布到 npm，也不是生成项目的模板；新项目请使用 `@vite-react-chrome-extension/template`。

| 示例 | 覆盖能力 | 构建 | 验收 |
| --- | --- | --- | --- |
| [basic-extension](basic-extension/README.md) | React popup 页面发现、background 稳定输出、Tailwind CSS 4 默认注入 | `npm run build:example` | `npm run verify:extension -- --dist examples/basic-extension/dist --json` |
| [vanilla-extension](vanilla-extension/README.md) | 框架无关：原生 DOM popup、content script IIFE + CSS、`tailwind: false`、WAR 收集 | `npm run build:vanilla-example` | `npm run verify:extension -- --dist examples/vanilla-extension/dist --json` |
| [network-rewrite-extension](network-rewrite-extension/README.md) | side panel、debugger `Fetch` 响应改写、offscreen + sandbox 脚本、规则导入导出、脚本 console | `npm run build:network-example` | `npm run test:network-rewrite -- --chrome /path/to/chrome-for-testing` |

## 运行

在仓库根目录执行 `pnpm install` 后构建全部示例：

```bash
npm run build:example
npm run build:vanilla-example
npm run build:network-example
```

单独开发某个示例：

```bash
npm run dev --workspace @example/basic-extension
npm run dev --workspace @example/vanilla-extension
npm run dev --workspace @example/network-rewrite-extension
```

开发模式等待首次构建完成后，在 `chrome://extensions` 开启开发者模式并加载对应示例的 `dist`。

## 验证

- 静态产物：`npm run verify:extension -- --dist <示例>/dist --json` 检查 Manifest、本地引用和 SVG 图标 warning。
- 单元测试：`npm test --workspace @example/network-rewrite-extension`（39 项）。
- 真实 Chrome：`npm run test:network-rewrite -- --chrome /path/to/chrome-for-testing`；浏览器验收脚本需要 Node.js 22+ 与 Chrome for Testing。

## 边界

- basic 与 vanilla 示例没有浏览器自动化脚本，Chrome 运行证据来自手动加载；自动化浏览器验收集中在 network-rewrite 示例和仓库级 smoke 脚本（`test:dev-reload`、`test:content-hmr`、`test:react-refresh`、`test:dynamic-scripts`、`test:doctor`）。
- 示例只覆盖各自用到的能力，不等同于完整能力矩阵；状态与命令见 [验收矩阵](../docs/acceptance-matrix.md)。
