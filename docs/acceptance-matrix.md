# Acceptance matrix

本矩阵定义发布前需要验证的行为。状态使用：`现有`、`部分支持`、`待实现`、`不支持`。

## v0.2.0 升级检查

[中文发布说明](releases/v0.2.0.zh-CN.md) · [English release notes](releases/v0.2.0.md) · [发布文档验收](spec/acceptance/release-0.2.0.md)

| 变更 | 复核重点 | 对应验收 |
| --- | --- | --- |
| 静态入口与类型 | 顶层 `contentScripts` 数组构建时报错。迁移后保留 `run_at`、`world` 和过滤条件。省略 `manifest.content_scripts` 或传 `[]` 时检查扫描范围 | BASE-17 [目录与声明](spec/acceptance/content-script-conventions.md) |
| 网站范围 | 非空 `allResourceMatch` 同时覆盖静态脚本、自动与手写的网站资源分组。仅限扩展 ID 的分组保持原样。检查 `host_permissions` 和运行时注册规则未被改写 | BASE-06、BASE-17 [资源分组](features/case-04-web-accessible-resources.md) |
| CSS、图片与懒加载 | 声明的 CSS 排在导入样式之前。浏览器能加载图片及独立模块。共享状态按次注入复用，内联模块首次调用才初始化。直接调用 `makeStandaloneContentChunk()` 时使用 `await` | BASE-05、BASE-15、BASE-16 [二次打包](spec/acceptance/content-script-bundling.md) |
| 图标与侧栏 | 按字段检查手写图标优先级。仅有 `side_panel` 时检查 `sidePanel` 推导来源，并验证关闭推导后的输出 | BASE-13、BASE-14 [Manifest 约定](spec/acceptance/manifest-conventions.md) |
| 开发更新 | 热更新后图片和懒模块使用新产物，网站只能访问对应条目的更新目录。检查单次挂载、输入和 hooks 状态，动态注入入口仍走完整重载 | DEV-05、DEV-08、BASE-11 [热更新](spec/acceptance/content-hmr.md) |
| 模板与诊断 | 生成项目只在 `devDependencies` 中声明一次插件。`build` 后执行 `doctor`，区分 worker 动态导入错误、内容脚本语法错误、资源匹配路径警告与无法静态解析的裸导入 warning | QA-01、DX-01 至 DX-03 [模板检查](spec/acceptance/template-doctor.md) |

本轮运行时独立验收基于 `810a76c` 的本地打包产物。根 Vitest 332 项、Chromium 141.0.7390.37 浏览器回归 29 项，以及 Vite 5.4.21、6.4.6、7.3.8 生成项目 36 组均通过。浏览器回归覆盖 ISOLATED、MAIN、worker、扩展页面与真实侧栏。版本号变更与 npm 发布由维护者另行执行。

发布文档独立验收通过。11 组示例构建及 Doctor 检查符合预期，另验证旧数组会报错。站点六条路由各检查四种视口与动效组合。使用 pnpm 的模板若遇到 `TS7006`，按发布说明调整 `preserveSymlinks` 后可通过完整构建。

## 质量门槛

| 项目 | 标准 | 命令/证据 |
| --- | --- | --- |
| TypeScript | 源码、脚本、CLI、插件、测试和示例无 error | `pnpm run typecheck` |
| ESLint | 仓库 JS/TS/TSX 源码无 error，独立验证检出能力 | `pnpm run lint`；[验收标准](spec/acceptance/repository-lint.md) |
| Unit tests | CLI、Manifest、资源图、reload 核心路径通过 | `pnpm test` |
| Coverage | 核心逻辑 lines/functions ≥90%，statements/branches ≥85% | `pnpm run test:coverage` |
| Build artifacts | Manifest、页面、worker、content script、CSS/WAR 引用闭合 | `pnpm run verify:extension -- --dist <dist>` |
| Template | 四个页面模块、`_locales`、ESLint/Prettier 四组合、CSS/Less/Sass 三种样式可生成和构建 | `pnpm run test:acceptance`；外部空目录验证 |
| Browser runtime | unpacked extension 可加载，页面/worker/content 无新增异常 | `pnpm run test:browser`；Playwright Chromium + CDP |
| Documentation | `README.md` 与 `README.zh-CN.md`、skills、站点、API 类型和 feature 文档一致 | 文档审阅 |

## 功能状态

| ID | 功能 | 状态 | 验收 |
| --- | --- | --- | --- |
| BASE-01 | MV3 Manifest 生成 | 现有 | plugin tests + verifier |
| BASE-02 | Manifest 合并和优先级 | 现有 | deep merge、显式覆盖、权限去重 |
| BASE-03 | 页面发现 | 现有 | popup/options/sidepanel/devtools |
| BASE-04 | background source entry | 现有 | `defineBackground` + worker 文件 |
| BASE-05 | content script IIFE | 现有 | [内容脚本二次打包](spec/acceptance/content-script-bundling.md) 覆盖同步入口、共享依赖延迟初始化、独立模块原生 `import()`、热更新和 React Fast Refresh。独立验收通过 |
| BASE-06 | WAR 资源图 | 现有 | [CASE-04](features/case-04-web-accessible-resources.md) 覆盖入口、CSS、运行时图片、独立动态模块、网站与扩展 ID 分组，内联模块不单独加入自动分组 |
| BASE-07 | AST 权限推导 | 现有 | 显式权限、unknown namespace、关闭开关；映射覆盖全部已文档化 namespace，浏览器套件 `permission-map` 在 Playwright Chromium 中交叉验证 |
| BASE-08 | Tailwind/PostCSS | 现有 | 默认注入、`tailwind:false`、可选 peer 缺失时报错 |
| BASE-09 | CLI 安全创建 | 现有 | 非空目录、非法参数、取消输入、交互式确认与样式选择菜单 |
| BASE-10 | 可选工具与样式 | 现有 | ESLint/Prettier × CSS/Less/Sass |
| BASE-11 | 动态 content script 构建 | 现有 | [验收标准](spec/acceptance/dynamic-content-scripts.md)：原生 `chrome.scripting` 调用收集与字面量改写、`contentScripts.dynamic` 声明、稳定文件名、standalone 输出、映射文件与 WAR；Playwright Chromium 注册与注入 |
| BASE-12 | 模板页面入口与 i18n | 现有 | [验收标准](spec/acceptance/template-modules.md)：popup/options/sidepanel/devtools 四个模块、`_locales` 与 `default_locale`、样式选择对全部模块生效；生成项目 Playwright Chromium 验收 |
| BASE-13 | 图标约定 | 现有 | [验收标准](spec/acceptance/manifest-conventions.md)：`public/icon/icon-<size>.png` 补全 `icons` 和已有 `action` 的 `default_icon`，手写字段优先；独立验收，见 [图标约定与侧栏权限](features/case-21-manifest-conventions.md) |
| BASE-14 | 侧栏权限推导 | 现有 | [验收标准](spec/acceptance/manifest-conventions.md)：声明 `side_panel` 时补上 `sidePanel`，记录 Manifest 来源，遵守 `autoPermissions: false`；独立验收 |
| BASE-15 | content script 导入 CSS | 现有 | [验收标准](spec/acceptance/content-script-css.md)：导入的样式写入对应 `content_scripts[].css`，浏览器套件 `content-script-css` 在 Playwright Chromium 中验证 ISOLATED 和 MAIN 样式生效；独立验收 |
| BASE-16 | 内容脚本图片与懒加载 | 现有 | [验收标准](spec/acceptance/content-script-assets.md) 覆盖图片、背景图、`import()`、共享模块、HMR 与 Doctor 诊断，见 [CASE-22](features/case-22-content-script-assets.md)。独立验收 |
| BASE-17 | 静态脚本目录和匹配范围 | 现有 | [验收标准](spec/acceptance/content-script-conventions.md) 覆盖 `modules/contentScripts/`、`manifest.content_scripts`、`allResourceMatch`、类型和重复注入。独立验收 |
| DEV-01 | 页面自动 reload | 现有 | page-only source edit |
| DEV-02 | worker/extension reload | 现有 | background/content/Manifest edit |
| DEV-03 | 失败构建保护 | 现有 | syntax error、late write error、public 删除 |
| DEV-04 | worker heartbeat/reconnect | 现有 | 36 秒 idle、同端口重启 |
| DEV-05 | Content script 原地 HMR | 现有 | [验收标准](spec/acceptance/content-hmr.md) 覆盖两种 world、清理、状态、CSS 与无导航更新。`content-script-assets-hmr` 另测图片、共享状态、独立懒加载模块与更新目录的授权范围 |
| DEV-08 | Content script React Fast Refresh | 现有 | [验收标准](spec/acceptance/content-hmr.md) 增量章节：content 模块图含 React 时内置启用，组件原地替换并保留 hooks state，单 root，严格 CSP；浏览器套件 `react-refresh` |
| DEV-06 | 扩展页面状态保留 HMR | 不支持 | 后续方向 |
| DEV-07 | Firefox target | 不支持 | 后续方向 |
| APP-01 | Network rewrite sidebar fixture | 现有 | 示例 39 项回归 + Playwright Chromium/CDP 30 项检查；真实 SIDE_PANEL、Fetch/XHR、header/body 改写、失败回退、URL 通配符、规则导入导出和脚本 console，见 [验收标准](spec/acceptance/network-rewrite.md) |
| SITE-01 | Astro 中英文文档站点 | 现有 | `site` workspace 的 Astro/Tailwind/PostCSS 构建、首页/功能/指南三页 × 中英双路由、语言切换、命令复制、自托管字体与 `motion` 动效；面向使用者，不含仓库验收命令；线上站点 <https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/>；见 [技术库文档站点](features/case-18-library-site.md) |
| QA-01 | 打包与生成项目自动验收 | 现有 | [验收标准](spec/acceptance/acceptance-pipeline.md) 覆盖 CSS/Less/Sass × ESLint × Prettier × Vite 5/6/7 共 36 组。每组从本地包创建项目，执行类型检查、构建、Doctor、产物检查与 Playwright Chromium 加载 |
| DX-01 | Extension doctor | 现有 | [验收标准](spec/acceptance/extension-doctor.md)：静态、权限来源、开发服务、浏览器、外部 bin；裸模块 specifier 保持 warning，Node 内置模块不作为本地缺失文件 |
| DX-02 | Worker 导入检查 | 现有 | [验收标准](spec/acceptance/worker-imports.md) 覆盖 worker 及其静态依赖的 `import()`，含循环依赖和转导出。独立验收 |
| DX-03 | 模板 Doctor 命令 | 现有 | [模板验收](spec/acceptance/template-doctor.md) 与 [CLI 验收](spec/acceptance/doctor-cli.md) 覆盖参数、JSON、退出码和 36 个外部项目。独立验收 |

## 必跑命令

```bash
pnpm run lint
pnpm run test:lint
pnpm run typecheck
pnpm test
pnpm run test:coverage
pnpm --filter @example/basic-extension... run build
pnpm --filter @example/vanilla-extension... run build
pnpm run verify:extension -- --dist examples/basic-extension/dist --json
pnpm run verify:extension -- --dist examples/vanilla-extension/dist --json
pnpm --filter @example/network-rewrite-extension... run build
pnpm run verify:extension -- --dist examples/network-rewrite-extension/dist --json
pnpm --filter @example/network-rewrite-extension run test
pnpm run test:browser
pnpm run test:acceptance
pnpm run check:site
pnpm run build:site
```

首次运行浏览器测试前安装 Playwright Chromium：`pnpm exec playwright install chromium`。浏览器套件可以用 `--suite <name>` 单独运行，`--list` 列出全部套件。

## 运行时边界

- 手动在 Chrome 中加载扩展时需要开启开发者模式；浏览器回归套件在独立临时 profile 中自行开启。
- HTTP 页面预览不等于扩展 runtime 验收。
- 整扩展 reload 会关闭已有扩展页面，页面状态不会保留。
- 默认路径的 content script 更新后需刷新匹配宿主网页。原地 HMR 需显式启用、注册生命周期，并单独通过两个 world 的无导航验收。
- React Fast Refresh 只覆盖 content script 组件实现；hook 签名变化会重置该组件 state，模块级副作用仍需显式清理。
- 动态 content script 变化触发完整扩展 reload，运行时注册需要 background 重新建立；扩展更新或 reload 会清空 `registerContentScripts` 注册。
- 有筛选条件的模板验收只代表对应组合。完整矩阵需要 36 项完成记录、最终打包标识及各自 Playwright Chromium 证据。
- Doctor 的 skipped 检查不能代表对应 dev/浏览器场景通过；诊断范围为常见配置、资源和当前运行状态。
- 浏览器测试套件需要 Node 22+ 与 Playwright Chromium（`pnpm exec playwright install chromium`）；库本身支持 Node 18+。
