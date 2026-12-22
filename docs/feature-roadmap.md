# Feature roadmap

本文档说明当前库提供的能力、公开边界和后续方向。它面向使用者和维护者，不记录实现过程。

## v0.2.0

本版把内容脚本入口、样式和资源的配置放到同一条构建流程里。项目只需指定脚本在哪些网站运行。入口仍然同步执行，独立模块按需加载，共用状态的懒加载模块在首次调用时初始化。

- 从旧项目升级时，先看[发布说明与迁移示例](releases/v0.2.0.zh-CN.md)，再核对[匹配范围与资源授权](features/case-04-web-accessible-resources.md)。
- 新项目从[模板目录](features/case-20-template-modules-and-i18n.md)开始。运行 `pnpm run build` 和 `pnpm run doctor` 后，在 Chrome 里验证注入与交互。
- 验收范围见 [v0.2.0 升级检查](acceptance-matrix.md#v020-升级检查)。

## 产品组成

| 模块 | 能力 |
| --- | --- |
| Vite plugin | Manifest V3、页面发现、background/content source entry、动态 content script、权限推导、WAR、Tailwind 和开发 reload |
| CLI/template | React + TypeScript 模板、交互式创建与样式选择菜单、popup/options/sidepanel/devtools/background、`_locales` i18n、CSS/Less/Sass、可选 Tailwind/ESLint/Prettier |
| AI guides | 插件接入、模板创建、构建验证和运行时验收指南 |
| Site | Astro 中英文双语文档站点：首页、能力页与使用指南，说明能力、用法、边界与验证命令；线上站点 <https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/> |

## 已支持能力

- MV3 Manifest 生成、常用字段校验和本地引用诊断。
- `defineManifest` 对象、Promise 和 Vite 环境工厂。
- `modules/*/index.html` 页面发现，以及 popup/options/sidepanel/devtools 映射。
- `defineBackground` 稳定编译 background 输出；字符串路径和 `public/background.js` 仍兼容。
- `modules/contentScripts/` 递归发现静态脚本和资源，手写非空 `manifest.content_scripts` 时只使用声明的入口。`allResourceMatch` 统一设置静态脚本与网站资源的匹配范围。
- 内容脚本源码编译为独立 IIFE。静态入口导入的样式随脚本注入，运行时注入由调用方指定 CSS。图片和独立 `import()` 模块按入口收集。
- CSS、静态资源和动态 chunk 的 WAR 自动收集与用户配置合并。
- `defineDynamicResource` 动态资源占位符。
- Babel AST 权限推导、显式权限合并、未知 namespace warning 和 `autoPermissions: false`；映射覆盖全部已文档化 namespace，空数组表示已确认无需权限，并可用浏览器套件 `permission-map` 在 Playwright Chromium 中交叉验证。
- Tailwind CSS 4 集成（`@tailwindcss/postcss` 为可选 peer 依赖）和独立 PostCSS 配置支持。
- `public/icon/icon-<尺寸>.png` 自动补全图标，手写图标优先。声明 `side_panel` 可自动补上 `sidePanel` 权限。
- `vite dev` 构建到暂存目录，成功后原子发布并自动 reload；content script 可显式 opt-in 原地 HMR，content 模块图含 React 时内置 React Fast Refresh。
- `contentScripts.dynamic` 声明运行时注入的脚本入口，插件同时从原生 `chrome.scripting` 调用中自动收集：稳定文件名、standalone 输出、映射文件与 WAR。
- React 与原生 DOM 示例，以及 CLI 的 CSS/Less/Sass、ESLint/Prettier 组合。
- 模板包含 popup/options/sidepanel/devtools 四个页面模块与 `_locales`（en、zh_CN）i18n 文案。
- 网络改写示例：side panel 规则管理、当前标签页主动 debugger 附加、响应 header/body 改写，带命中和失败反馈及独立 Playwright Chromium/CDP 验收。
- 生成项目自带 `pnpm run doctor`，输出 JSON，检查产物、权限来源和 worker 导入。还可按需连接开发服务和浏览器。
- 打包与生成项目自动验收：CSS/Less/Sass × ESLint/Prettier × Vite 5/6/7 共 36 组合的安装、构建、产物校验与 Playwright Chromium 加载。

## 开发 reload 契约

`liveReload` 默认为 `true`，只在 Vite serve 阶段生效。

- 页面及独占依赖变化：刷新扩展页面。
- background、content script、Manifest 或共享依赖变化：重载扩展。
- 失败构建：保持最后一次成功目录，不发送 reload。
- 服务器同 host/port 重启：客户端重连并同步 session；地址变化需要重新加载扩展。
- Chrome 116+：开发 worker 使用 20 秒 WebSocket 心跳。
- 正式构建：不包含 reload client、开发 host permission 或开发 CSP。

这是真实的完整 reload，不保留组件状态，也不替换已注入到宿主网页的 content script。`contentScripts: { hmr: true }` 启用 content script 原地更新；content 模块图包含 React 时内置 React Fast Refresh，组件实现原地替换并保留 hooks state。动态 content script 始终走完整扩展 reload。

## 后续方向

1. 更多框架对生命周期清理和显式 data 保留的适配，以及 Vue 等框架的 Fast Refresh。
2. 扩展页面状态保留的 HMR 适配。
3. 更完整的 Manifest 类型和 schema diagnostics。
4. 动态 content script 的原地更新（当前为完整扩展 reload）与更多框架 fixture。
5. 可选 Firefox target 和 browser polyfill。
6. Vite 8 / Rolldown 支持与验收矩阵扩展。
7. 将网络改写示例扩展为请求阶段改写和更细粒度的响应类型策略。

每个后续能力都需要同步 API 类型、测试、模板验证、公开文档和浏览器 runtime 证据后再标记为支持。

## 相关文档

- [验收矩阵](acceptance-matrix.md)
- [Content script 编译](features/case-03-content-script-entry.md)
- [WAR 资源图](features/case-04-web-accessible-resources.md)
- [Background verifier](features/case-05-background-verifier.md)
- [开发自动 reload](features/case-06-extension-auto-reload.md)
- [Content script 边界](features/case-07-content-reload-boundaries.md)
- [框架无关 fixture](features/case-13-framework-agnostic.md)
- [Network rewrite sidebar](features/case-14-network-rewrite-sidebar.md)
- [动态 content script 构建](features/case-19-dynamic-content-scripts.md)
- [模板页面入口与 i18n](features/case-20-template-modules-and-i18n.md)
- [图标约定与侧栏权限](features/case-21-manifest-conventions.md)
- [内容脚本里的图片与懒加载](features/case-22-content-script-assets.md)
- [Extension Doctor](features/case-16-extension-doctor.md)
