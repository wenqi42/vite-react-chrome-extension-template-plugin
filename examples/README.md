# 示例

三个示例都是仓库 workspace，用于验证插件行为；浏览器回归套件在 Playwright Chromium 中验收，也可以手动加载到 Chrome。它们不发布到 npm，也不是生成项目的模板；新项目请使用 `@vite-react-chrome-extension/template`。

完整的中英文文档和示例说明见在线文档站点：[wenqi42.github.io/vite-react-chrome-extension-template-plugin](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/)。

| 示例 | 覆盖能力 | 构建 | 验收 |
| --- | --- | --- | --- |
| [basic-extension](basic-extension/README.md) | React popup 页面发现、background 稳定输出、Tailwind CSS 4 默认注入 | `pnpm --filter @example/basic-extension... run build` | `pnpm run verify:extension -- --dist examples/basic-extension/dist --json` |
| [vanilla-extension](vanilla-extension/README.md) | 框架无关：原生 DOM popup、content script IIFE + CSS、`tailwind: false`、WAR 收集 | `pnpm --filter @example/vanilla-extension... run build` | `pnpm run verify:extension -- --dist examples/vanilla-extension/dist --json` |
| [network-rewrite-extension](network-rewrite-extension/README.md) | side panel、debugger `Fetch` 响应改写、offscreen + sandbox 脚本、规则导入导出、脚本 console | `pnpm --filter @example/network-rewrite-extension... run build` | `pnpm run test:browser -- --suite network-rewrite` |

## 运行

在仓库根目录执行 `pnpm install` 后构建全部示例：

```bash
pnpm --filter @example/basic-extension... run build
pnpm --filter @example/vanilla-extension... run build
pnpm --filter @example/network-rewrite-extension... run build
```

单独开发某个示例：

```bash
pnpm --filter @example/basic-extension run dev
pnpm --filter @example/vanilla-extension run dev
pnpm --filter @example/network-rewrite-extension run dev
```

开发模式等待首次构建完成后，在 `chrome://extensions` 开启开发者模式并加载对应示例的 `dist`。

## 验证

- 静态产物：`pnpm run verify:extension -- --dist <示例>/dist --json` 检查 Manifest、本地引用和 SVG 图标 warning。
- 单元测试：`pnpm --filter @example/network-rewrite-extension run test`（39 项）。
- 浏览器回归：`pnpm run test:browser -- --suite network-rewrite`；浏览器测试套件需要 Node.js 22+ 与 Playwright Chromium（`pnpm exec playwright install chromium`）。

## 边界

- basic 与 vanilla 示例没有浏览器自动化测试，Chrome 运行证据来自手动加载；自动化浏览器验收集中在 network-rewrite 示例和仓库级浏览器回归套件（`test:browser` 中的 `dev-reload`、`content-hmr`、`react-refresh`、`dynamic-scripts`、`doctor` 等）。
- 示例只覆盖各自用到的能力，不等同于完整能力矩阵；状态与命令见 [验收矩阵](../docs/acceptance-matrix.md)。
