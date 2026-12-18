# Basic Extension

最小的 React 示例，验证页面发现、background 稳定输出和 Tailwind CSS 4 默认注入。

## 结构

```text
modules/popup/index.html      页面入口，插件自动映射到 action.default_popup
modules/popup/index.tsx       React 18 popup
modules/popup/popup.css       @import "tailwindcss" source(".")
modules/background/background.ts   service worker 源码
public/favicon.svg            静态资源
```

`vite.config.ts` 通过 `build.rollupOptions.input` 把 background 源码纳入构建，并用 `entryFileNames` 固定输出为 `background.js`；插件配置里的 `background: 'background.js'` 声明稳定路径。Tailwind 未显式配置，插件默认注入 `@tailwindcss/postcss`（可选 peer 依赖）。

## 构建与验证

在仓库根目录执行：

```bash
pnpm --filter @example/basic-extension... run build
pnpm run verify:extension -- --dist examples/basic-extension/dist --json
```

单独开发：`pnpm --filter @example/basic-extension run dev`，首次构建完成后在 `chrome://extensions` 开启开发者模式并加载 `examples/basic-extension/dist`。

## 覆盖与边界

- 覆盖：页面入口发现、background 输出路径、默认 Tailwind 注入、Manifest 生成与诊断文件 `chrome-extension-diagnostics.json`。
- 不覆盖：content script、动态 content script、content HMR 与 React Fast Refresh；这些能力由 vanilla 示例和仓库浏览器回归套件验证。
- 页面样式输出为 `assets/css/index.css`（示例没有按模块命名 CSS）；生成项目模板使用 `assets/css/<module>.css`。
