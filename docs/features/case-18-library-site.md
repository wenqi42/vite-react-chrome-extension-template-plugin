# Chrome 扩展脚手架文档站点

## 能力

`site/` 使用 Astro 输出中英文静态文档，通过 [GitHub Pages 工作流](../../.github/workflows/deploy.yml) 发布到[项目文档站](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/)。

- 首页 `/` 以 `Write less manifest.` 为标题，介绍 React + TypeScript 模板和可以省下的 Manifest 配置，并提供新建项目和已有项目两个入口。切换 `executeScript`、`registerContentScripts` 和 `permissions` 示例可以对照源码和构建结果。代码为静态节选，切换时不会运行构建或访问 Chrome。
- 功能页 `/features/` 从无需手写 Manifest 的设置弹窗讲起，再说明页面入口、脚本注入、资源、权限、开发重载、HMR、Doctor 和兼容范围。
- 指南 `/guide/` 分别演示生成 React 项目和在已有 Vite 项目中实现阅读模式。后续章节说明站点注册、权限来源、静态内容脚本草稿保留、构建检查和排错。

每个页面都有中英文两个静态路由（`/`、`/en/`，`/features/`、`/en/features/`，`/guide/`、`/en/guide/`），头部语言切换保持当前页面，`head` 中输出 `canonical` 与 `hreflang`。线上站点以 `/vite-react-chrome-extension-template-plugin/` 为 base，导航、favicon、脚本、样式和字体都带同一前缀。文案集中在 `site/src/content/`，组件只负责渲染。

- 首页由原生单选控件切换源码示例，支持键盘操作和无 JavaScript 环境。代码块通过 Astro 在构建时着色。
- Tailwind CSS 4 通过 PostCSS 处理，站点样式与扩展产物构建互相独立。
- 字体通过 `@fontsource/*` 自托管（Chakra Petch、IBM Plex Sans、IBM Plex Mono），不依赖运行时网络请求。
- `motion` 和 IntersectionObserver 控制文档章节入场和目录高亮。`prefers-reduced-motion` 下关闭入场动效。
- 内容隐藏只发生在脚本运行之后；head 内联脚本带兜底，即使打包失败也不会让内容保持不可见。

## 使用

```bash
pnpm run dev:site
pnpm run check:site
pnpm run build:site
```

`build:site` 输出静态站点，可部署到任意静态托管服务；路由使用目录式 URL（`/features/`、`/en/`）。仓库的 GitHub Pages 工作流构建 `site/` 并发布 `site/dist`；Astro 的 `site` 与 `base` 配置必须和部署路径一致，仓库 Settings → Pages 的 Build and deployment source 需选择 GitHub Actions。

## 验收

见[双语站点内容验收](../spec/acceptance/site-content.md)。

```bash
pnpm run check:site
pnpm run build:site
```

浏览器验收需要确认：三个页面在中英文下都能渲染，语言切换保持当前页面，命令块可以复制并显示已复制状态，入场动效结束后没有残留隐藏元素，窄屏无横向溢出，控制台没有脚本错误，字体实际加载（`document.fonts`）。部署到 GitHub Pages 子路径后，还要确认 favicon、CSS、脚本、字体和站内链接都能在 `/vite-react-chrome-extension-template-plugin/` 下正常加载。

## 边界

- 站点只描述使用者需要的能力和真实用法，不列仓库内部的验收命令；仓库状态仍以 `docs/acceptance-matrix.md` 为准。
- 站点是静态文档页，不加载扩展产物，也不代表扩展运行时验收。
- 动效是渐进增强：脚本未运行或用户关闭动效时，页面仍然完整可读。
