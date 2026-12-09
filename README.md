# Vite React Chrome Extension

一个面向 Chrome Manifest V3 的 Vite 工具集，包含：

- `@vite-react-chrome-extension/plugin`：生成 Manifest、编译页面/background/content script，并提供开发自动 reload、content script 原地 HMR、内置 React Fast Refresh 和动态 content script 构建。
- `create-vite-react-chrome-extension`：创建 React + TypeScript 扩展模板。
- `packages/skills/`：面向 AI 助手的插件接入与模板创建指南。
- `examples/basic-extension`：React 示例。
- `examples/vanilla-extension`：不依赖 React 的原生 DOM 示例。
- `examples/network-rewrite-extension`：side panel 网络响应改写示例。
- `site/`：基于 Astro 的技术库介绍站点，使用 Tailwind/PostCSS、Motion 和 CRT-FX。
- `docs/`：验收矩阵、能力路线图和 feature 文档。

## 能力概览

状态与命令和 [验收矩阵](docs/acceptance-matrix.md) 保持一致。

| 能力 | 状态 | 入口 / 验证 |
| --- | --- | --- |
| MV3 Manifest 生成与合并 | 现有 | `defineManifest()` |
| 页面入口发现 | 现有 | `modules/{popup,options,sidepanel,devtools}/index.html` |
| background source entry | 现有 | `defineBackground()` |
| content script standalone IIFE | 现有 | `contentScripts` |
| 动态 content script | 现有 | 原生 `chrome.scripting` 调用自动收集；`contentScripts.dynamic` 兜底；`npm run test:dynamic-scripts` |
| AST 权限推导 | 现有 | `autoPermissions`；`npm run verify:permission-map` |
| Tailwind CSS 4 | 现有 | 默认开启，可选 peer；`tailwind: false` 关闭 |
| 开发自动 reload | 现有 | `npm run test:dev-reload` |
| Content script 原地 HMR | 现有 | `contentScripts: { hmr: true }` + `defineContentScript`；`npm run test:content-hmr` |
| Content script React Fast Refresh | 现有（内置） | 模块图含 React 时自动启用；`npm run test:react-refresh` |
| 扩展页面状态保留 HMR | 不支持 | 后续方向 |
| Firefox target | 不支持 | 后续方向 |
| Extension Doctor | 现有 | `npx chrome-extension-doctor --dist dist` |
| 模板四模块与 `_locales` | 现有 | `create <dir> --eslint --prettier --tailwind --css` |
| 生成项目自动验收 | 现有 | `npm run test:acceptance`（36 组合） |
| 技术库介绍站点 | 现有 | `npm run site:dev` / `site:build` |

## 技术库介绍站点

仓库内置了一套赛博朋克风格的静态介绍站点，用于展示插件的构建链、模块边界和启动方式。站点代码在 `site/` workspace 中，不参与扩展产物构建：

```bash
npm run site:dev
npm run site:build
```

站点使用 Astro 输出静态 HTML；Tailwind 4 通过 PostCSS 接入。Motion 负责入场动画，CRT-FX 负责首屏 canvas 的扫描线、噪点、辉光和色差滤镜。滤镜只在浏览器端初始化，静态构建不依赖 WebGL。

## 快速开始

```bash
npx create-vite-react-chrome-extension create my-extension --eslint --prettier
cd my-extension
npm install
npm run dev
```

开发时等待首次构建完成，在 `chrome://extensions` 开启开发者模式并加载 `dist`。修改页面、background 或 content script 后，扩展会根据变更范围刷新页面或重载扩展。生产构建使用：

```bash
npm run build
```

## 尚未发布时的本地使用

```bash
npm install
npm run build
npm link --workspace create-vite-react-chrome-extension --workspace @vite-react-chrome-extension/plugin
```

在仓库外的空目录中创建项目，并在安装依赖前链接本地插件：

```bash
create-vite-react-chrome-extension create my-extension --eslint --prettier
cd my-extension
npm link @vite-react-chrome-extension/plugin --save
npm install
```

`npm link` 只用于本地验证，不要把机器路径提交到模板或发布配置。

## 创建模板

CLI 支持以下选项：

```text
create [directory]
--eslint | --no-eslint
--prettier | --no-prettier
--tailwind | --no-tailwind
--css | --less | --sass
```

ESLint、Prettier、Tailwind CSS 和样式预处理器可以独立选择。CLI 不会覆盖非空目录；取消输入、非法名称、未知参数和冲突参数都会直接失败。

模板默认提供：

- `modules/popup`、`modules/options`、`modules/sidepanel`、`modules/devtools` 四个页面模块（各自带 `index.html`、`index.tsx`、样式表）
- `modules/background/background.ts`
- `public/_locales/en/messages.json` 与 `public/_locales/zh_CN/messages.json`；Manifest 使用 `default_locale: 'en'` 和 `__MSG_extName__` / `__MSG_extDescription__`，CLI 会写入项目名
- Tailwind CSS 4（`--no-tailwind` 时改为普通样式表，并从依赖中移除 `tailwindcss` 与 `@tailwindcss/postcss`）
- `@types/chrome`
- `npm run dev`、`npm run build`、`npm run typecheck`

样式选择对四个页面模块统一生效；页面样式表按模块命名（`assets/css/popup.css` 等）。不需要的入口删除对应模块目录即可，Manifest 会随之少声明一项。详见 [模板页面入口与 i18n](docs/features/case-20-template-modules-and-i18n.md)。

## 接入现有 Vite 项目

```ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import chromeExtension, { defineBackground, defineManifest } from '@vite-react-chrome-extension/plugin'

const manifest = defineManifest(({ mode }) => ({
  name: `My Extension (${mode})`,
  version: '1.0.0',
  permissions: ['storage'],
}))

export default defineConfig({
  base: './',
  plugins: [
    react(),
    chromeExtension({
      manifest,
      background: defineBackground('src/background.ts'),
    }),
  ],
})
```

插件默认发现 `modules/*/index.html`：

| 入口 | Manifest 字段 |
| --- | --- |
| `modules/popup/index.html` | `action.default_popup` |
| `modules/options/index.html` | `options_ui.page` |
| `modules/sidepanel/index.html` | `side_panel.default_path` |
| `modules/devtools/index.html` | `devtools_page` |

`pages` 可以传对象指定入口，也可以传 `false` 关闭自动发现；`pageRoot` 可以修改约定目录。

没有 popup 页面入口时，`action` 可以只配置 `default_title` 或图标，无需声明 popup。例如侧栏项目可在 background 使用 `chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })`，由扩展图标打开侧栏。若存在自动发现的 popup 页面，需移除该入口或调整 `pages` 配置。

## 插件 API

```ts
chromeExtension({
  manifest,
  pages,
  pageRoot: 'modules',
  popup: 'modules/popup/index.html',
  background: 'background.js',
  contentScripts: [{
    matches: ['https://example.com/*'],
    js: ['src/content.ts'],
    css: ['src/content.css'],
  }],
  autoPermissions: true,
  tailwind: true,
  assetFileNames: 'assets/[name]-[hash][extname]',
  liveReload: true,
})
```

- `manifest`：最终 Manifest 覆盖层，支持对象、Promise 和 Vite 环境工厂。
- `background`：字符串表示稳定输出路径；`defineBackground()` 会把 TS/JS source entry 纳入构建。
- `contentScripts`：数组替换 `content_scripts`；source entry 默认输出 standalone IIFE。传 `{ standalone: false }` 时由项目自行管理输出。
- `contentScripts: { hmr: true }`：显式开启 content script 原地更新，配合 `@vite-react-chrome-extension/plugin/client` 的生命周期 API 管理清理和数据保留，见下文。
- `autoPermissions`：默认开启，使用 Babel AST 分析 `chrome.*` / `browser.*`。`false` 时完全关闭自动补充。
- `tailwind`：默认开启 Tailwind CSS 4。`@tailwindcss/postcss` 是可选 peer 依赖，需要项目自行安装；未安装且未设为 `false` 时构建直接报错。已有独立 PostCSS 配置时设为 `false`。
- `assetFileNames`：覆盖 Rollup 资源命名；未设置时保留项目自己的 `output.assetFileNames`，项目也没设置时使用 `assets/css/[name][extname]`。
- `liveReload`：默认开启，仅对 `vite dev` 生效；设为 `false` 时只运行普通 Vite 预览。
- `defineDynamicResource()`：声明包含 `<dynamic_resource>` 的 WAR 分组。

插件会把 Manifest 中可解析的 background、content script 和页面 source entry 纳入 Vite 输入，并在输出阶段回写真实文件名。content script 的 CSS、静态资源和动态 chunk 会合并到 `web_accessible_resources`。

`manifest.icons` 或 `action.default_icon` 引用 `.svg` 时，构建会输出 warning：Chrome 只加载栅格格式的 manifest 图标，SVG 会被静默替换为首字母图标且不报错。`npm run verify:extension` 也会把这类引用列为 warning。

## 自动权限

插件按 AST 成员访问推导权限，不使用字符串搜索。显式 `manifest.permissions` 会和推导结果去重合并，host permissions、`activeTab` 以及依赖上下文的权限仍需手动声明。

`chrome.runtime` 的生命周期、普通消息和 reload 不需要额外权限；`connectNative`、`sendNativeMessage` 等 native messaging API 仍需显式声明 `nativeMessaging`。未知 API namespace 只产生 warning，不会自动加入危险权限。

权限映射来自官方 API 文档的 `Permissions` 区块，覆盖全部已文档化的 namespace；空数组表示"已确认不需要权限"，不会再触发未知 namespace warning。少量页面只在正文说明权限或与实际运行时不一致，由 `reviewed` 人工决策覆盖并记录原因。

```bash
npm run generate:permissions                       # 重新抓取并写入 chrome-permission-map.json
npm run verify:permission-map -- --chrome <path>  # 用真实 Chrome 交叉验证（无权限 / 全权限两次加载）
```

`verify:permission-map` 会在真实 Chrome 中分别加载"无权限"和"全权限"两个扩展，报告每个 namespace 的可用性：只有加权限才出现但映射为空的 namespace 视为错误，权限名不被 Chrome 识别也会报错。平台或上下文受限的 namespace（例如 ChromeOS 专用 API）标记为无法验证。

构建同时输出 `chrome-extension-diagnostics.json`，记录显式权限和参与构建模块的 AST 推导来源。它供 Doctor 诊断，不改变 Manifest 中的权限合并规则，也不推导 host permissions。

## Extension Doctor

检查已构建的扩展：

```bash
npx chrome-extension-doctor --dist dist --json
```

`--root` 指定项目目录；`--dev-url http://localhost:5173` 检查开发服务状态与输出目录；`--cdp http://localhost:9222 --extension-id <id>` 检查 Chrome 中已加载的扩展、worker/page 上下文与运行错误。静态和开发服务检查需要 Node.js 18+，CDP 诊断需要 Node.js 22+。

报告区分显式权限、AST 推导和未知来源，每项问题提供 code、位置与修复提示；未请求的检查标为 skipped。存在 error 时返回非零。Doctor 检查常见 MV3 配置和资源引用，不提供完整 Chrome schema 验证，也不修改项目或 Chrome 配置。用法和限制见 [Doctor](docs/features/case-16-extension-doctor.md)。

## 开发自动 reload

`vite dev` 会把扩展构建到 Vite 的 `build.outDir`，先写入暂存目录，成功后原子更新最终目录：

- 仅页面及其独占依赖变化：扩展页面调用 `location.reload()`，worker 保持运行。
- background、content script、Manifest 或共享依赖变化：调用 `chrome.runtime.reload()`，Chrome 会关闭已有扩展页面，重新打开即可看到新版本。
- 构建失败或后置插件失败：不发送 reload，保留上一份成功产物。
- 开发 worker 每 20 秒发送 WebSocket 心跳，支持 Chrome 116+ 的 MV3 worker 生命周期。
- 开发代码全部打包到本地扩展；Vite WebSocket 只传递版本事件。
- 服务器在相同 host/port 重启后会重新连接；端口或协议改变时需要重新加载开发扩展。

默认路径为完整 reload，不提供 React/Vue 状态保留。未启用 content HMR 时，content script 修改后刷新匹配的宿主网页；`world: 'MAIN'` 遵循相同边界。

开发 Manifest 会临时加入开发服务器 host permission 和 CSP `connect-src`；正式 `vite build` 不包含这些字段、reload client 或开发 worker。开发目录不要直接发布。

## Content script 原地 HMR

在插件中设置 `contentScripts: { hmr: true }`，并在 content source entry 使用生命周期 API：

```ts
import { defineContentScript } from '@vite-react-chrome-extension/plugin/client'

void defineContentScript('my-content', ({ data, signal, onDispose }) => {
  const input = document.createElement('input')
  input.value = typeof data.draft === 'string' ? data.draft : ''
  document.body.append(input)
  input.addEventListener('change', () => console.log(input.value), { signal })
  onDispose(previous => {
    previous.draft = input.value
    input.remove()
  })
})
```

相同 ID 的更新先清理旧实例，再挂载新实例；显式存入 `data` 的输入等值会传递给下一次挂载。通过 `signal` 或清理函数释放监听器、定时器和 UI。ISOLATED、MAIN、CSS 和 content 独占依赖可以在匹配宿主文档中原地更新。它不自动保存任意框架状态。

content script 模块图包含 React 时，`contentScripts: { hmr: true }` 内置启用 React Fast Refresh：组件实现原地替换并保留 hooks state，hook 签名变化时按 React Refresh 语义重置该组件 state。同一 container 复用同一个 React root；使用 Fast Refresh 时 cleanup 不应卸载需要保留 state 的 root。其它框架不提供 Fast Refresh。

未使用生命周期或不兼容的条目会诊断并回退到完整 reload；background、Manifest 或与其他运行入口共享的依赖变化仍重载扩展。开发服务同地址重启可重连，扩展页面可能因 session 切换刷新。`liveReload: false` 关闭此开发层。

HMR 开发产物增加注入所需 `scripting` 与匹配 host 权限，使用扩展内的本地脚本和 Chrome 样式注入；生产会移除开发新增部分，保留用户显式权限。完整用法、初始 CSS 时序和匹配回退限制见 [Content script HMR](docs/features/case-07-content-reload-boundaries.md)。

## 动态 content script

由 background 在运行时用 `chrome.scripting` 注入的脚本不在 `manifest.content_scripts` 里。插件会用 Babel 扫描项目模块，自动收集这些调用里的静态路径并把字面量改写成产物路径，**不需要导入任何插件 API，也不需要维护入口清单**：

```ts
// background.ts
const script = { js: ['../scripts/highlight.ts'], css: ['../scripts/highlight.css'] }
await chrome.scripting.registerContentScripts([{ id: 'highlight', matches: ['https://example.com/*'], js: script.js, css: script.css }])
chrome.scripting.executeScript({ target: { tabId }, files: ['../scripts/reader.ts'] })
```

- 收集 `executeScript({ files })`、`insertCSS({ files })`、`registerContentScripts([{ js, css }])`（含 `browser.scripting.*`）；同一模块内的变量和 `script.js` 这类属性访问会被解析。
- JS 输出为稳定文件名 `scripts/<id>.js`，没有顶层 `import`；CSS 经过 Vite 管线处理。
- 路径先相对调用方文件、再相对项目根解析；`public/` 下的文件保持原样；解析不到的 TypeScript 路径直接报错。
- 跨模块导入、函数参数、模板字符串和运行时拼接的路径无法静态收集，这类入口用 `contentScripts.dynamic` 显式声明：

```ts
chromeExtension({ contentScripts: { dynamic: ['modules/scripts/highlight.ts'] } })   // 或 { marker: 'modules/scripts/highlight.ts' }
```

两种方式产出的文件都会进入 `web_accessible_resources`（默认分组匹配 `http://*/*` 与 `https://*/*`），并记录在 `chrome-extension-dynamic-scripts.json`。动态脚本不写入 `manifest.content_scripts`；匹配规则、host 权限和注册时机由用户代码决定，扩展 reload 或更新后需要重新注册。动态入口变化在 `vite dev` 下触发完整扩展 reload，不参与原地 HMR。详见 [动态 content script 构建](docs/features/case-19-dynamic-content-scripts.md)。

## 构建与验证

```bash
npm run lint
npm run typecheck
npm test
npm run test:coverage
npm run build:example
npm run build:vanilla-example
npm run build:network-example
npm run verify:extension -- --dist dist
npm run site:check
npm run site:build
```

仓库使用 ESLint flat config 检查 JS、MJS、TS 和 TSX，覆盖插件、CLI、模板源码、示例、测试及脚本；依赖、构建输出、覆盖率与临时缓存不参与检查。ESLint 工具链要求 Node.js 18.18 或更高版本。

```bash
npm run lint:fix   # 应用可自动修复的规则
npm run test:lint  # 验证问题检出、源码范围和忽略规则
```

也可使用 `pnpm run lint` 执行同一检查。依赖仍通过 npm 安装；pnpm 的运行兼容配置禁用了脚本执行前自动安装依赖。仓库自身的检查与 CLI 生成项目的可选 `--eslint` 配置独立。

真实扩展运行验证：

1. 构建或启动 `npm run dev`。
2. 在 Chrome 开发者模式加载 `dist`。
3. 打开 popup，检查 Service Worker 和错误信息。
4. 修改代码，观察页面 reload 或扩展重载。
5. content script 修改后刷新匹配的宿主网页。

HTTP 预览只能证明页面渲染，不能替代扩展上下文、权限、Service Worker、CSP 或 content script 验证。完整开发验收脚本：

```bash
npm run test:dev-reload -- --chrome /path/to/chrome-for-testing
npm run test:content-hmr -- --chrome /path/to/chrome-for-testing
npm run test:react-refresh -- --chrome /path/to/chrome-for-testing
npm run test:dynamic-scripts -- --chrome /path/to/chrome-for-testing
npm run test:dynamic-scripts -- --native --chrome /path/to/chrome-for-testing
npm run test:network-rewrite -- --chrome /path/to/chrome-for-testing
npm run test:doctor -- --chrome /path/to/chrome-for-testing
npm run verify:permission-map -- --chrome /path/to/chrome-for-testing
npm run test:content-client-package -- --tarball <plugin.tgz> --chrome /path/to/chrome-for-testing
```

浏览器验收脚本需要 Node.js 22+ 和 Chrome for Testing；库、CLI 和静态 Doctor 检查支持 Node.js 18+。逐项状态、命令和运行时边界见 [验收矩阵](docs/acceptance-matrix.md)。

完整生成项目验收使用真实 npm tarball，在仓库外安装生成项目，覆盖 CSS/Less/Sass × ESLint 开关 × Prettier 开关 × Vite 5/6/7 共 36 个组合，并在 Chrome 中检查页面和 worker：

```bash
npm run test:acceptance -- --list --json
npm run test:acceptance -- --chrome /path/to/chrome-for-testing
```

`--case <id>` 选择组合，`--report <path>` 指定报告，`--keep` 保留生成项目。报告记录运行范围、依赖版本、命令与退出码、tarball/产物标识和浏览器证据。筛选运行不代表完整矩阵通过。CI 运行相同检查并上传诊断证据，详见 [自动验收流水线](docs/features/case-17-acceptance-pipeline.md)。

## 项目结构

```text
packages/create-chrome-extension/       CLI、模板和可选工具
packages/vite-plugin-chrome-extension/  插件源码、开发 reload、动态脚本和测试
packages/skills/                        AI 接入指南
examples/basic-extension/               React 示例
examples/vanilla-extension/             原生 DOM 示例
examples/network-rewrite-extension/     side panel 网络改写示例
site/                                   Astro 技术库介绍站点
docs/                                   能力、兼容性和验收文档
```

- [插件接入 Skill](packages/skills/chrome-extension-plugin/SKILL.md)
- [模板创建 Skill](packages/skills/chrome-extension-create/SKILL.md)
- [能力路线图](docs/feature-roadmap.md)
- 本项目在部分 Manifest 驱动构建和开发体验上参考了 CRXJS，同时保留自己的权限推导、Tailwind、Doctor、HMR 和 CLI 能力。
- [验收矩阵](docs/acceptance-matrix.md)
- [自动 reload 说明](docs/features/case-06-extension-auto-reload.md)
- [Content script 边界](docs/features/case-07-content-reload-boundaries.md)
- [Network rewrite sidebar](docs/features/case-14-network-rewrite-sidebar.md)
- [仓库 ESLint](docs/features/case-15-repository-lint.md)
- [Extension Doctor](docs/features/case-16-extension-doctor.md)
- [打包与生成项目自动验收](docs/features/case-17-acceptance-pipeline.md)
- [技术库介绍站点](docs/features/case-18-library-site.md)
- [动态 content script 构建](docs/features/case-19-dynamic-content-scripts.md)
- [模板页面入口与 i18n](docs/features/case-20-template-modules-and-i18n.md)
- [示例索引](examples/README.md)

网络改写示例需要先打开 HTTP/HTTPS 网页，在侧栏点击 `Attach active tab`，再保存规则并重新发起请求。`No tab attached` 表示尚未开始拦截，保存规则不会自动附加。已完成的响应不会被追溯修改。

```bash
npm run build:network-example
npm run test:network-rewrite -- --chrome /path/to/chrome-for-testing
```

## English

This repository provides a Vite plugin and CLI for Chrome Manifest V3 extensions.

## Capability overview

Statuses and commands match the [acceptance matrix](docs/acceptance-matrix.md).

| Capability | Status | Entry / verification |
| --- | --- | --- |
| MV3 Manifest generation and merge | Available | `defineManifest()` |
| Page entry discovery | Available | `modules/{popup,options,sidepanel,devtools}/index.html` |
| Background source entry | Available | `defineBackground()` |
| Standalone content-script IIFE | Available | `contentScripts` |
| Dynamic content scripts | Available | native `chrome.scripting` calls are collected automatically, `contentScripts.dynamic` as fallback; `npm run test:dynamic-scripts` |
| AST permission inference | Available | `autoPermissions`; `npm run verify:permission-map` |
| Tailwind CSS 4 | Available | on by default as an optional peer; `tailwind: false` disables it |
| Development auto reload | Available | `npm run test:dev-reload` |
| Content-script in-place HMR | Available | `contentScripts: { hmr: true }` + `defineContentScript`; `npm run test:content-hmr` |
| Content-script React Fast Refresh | Available (built in) | enabled when the module graph includes React; `npm run test:react-refresh` |
| State-preserving HMR for extension pages | Not supported | future direction |
| Firefox target | Not supported | future direction |
| Extension Doctor | Available | `npx chrome-extension-doctor --dist dist` |
| Template modules and `_locales` | Available | `create <dir> --eslint --prettier --tailwind --css` |
| Generated-project acceptance | Available | `npm run test:acceptance` (36 combinations) |
| Library site | Available | `npm run site:dev` / `npm run site:build` |

For repository development, run `npm run lint` (or `pnpm run lint`), `npm run lint:fix` for automatic fixes, and `npm run test:lint` to verify lint detection and file coverage. The flat config checks JS/MJS/TS/TSX in packages, template sources, examples, tests and scripts, excluding dependencies, build output, coverage and temporary caches. The ESLint toolchain requires Node.js 18.18+. Keep installing dependencies with npm; the pnpm compatibility setting disables automatic dependency installation before running scripts. Repository lint is independent of the generated project's optional `--eslint` setup.

```bash
npx create-vite-react-chrome-extension create my-extension --eslint --prettier
cd my-extension
npm install
npm run dev
```

The CLI also accepts `--tailwind | --no-tailwind` and `--css | --less | --sass`; ESLint, Prettier, Tailwind CSS and the stylesheet preprocessor are independent choices. `--no-tailwind` removes `tailwindcss` and `@tailwindcss/postcss` from the generated project, sets `tailwind: false` in its Vite config and ships a plain stylesheet instead.

The generated project contains four self-contained page modules (`modules/popup`, `modules/options`, `modules/sidepanel`, `modules/devtools`, each with its own HTML, TSX and stylesheet), a `modules/background/background.ts` worker, and `public/_locales/en` plus `public/_locales/zh_CN` message catalogs. The Manifest declares `default_locale: 'en'` with `__MSG_extName__` / `__MSG_extDescription__`, and the CLI writes the project name into both catalogs. The stylesheet choice applies to all four modules, and page stylesheets are named after their module (`assets/css/popup.css` and so on). Delete a module directory to drop that entry from the Manifest.

Enable Developer mode in `chrome://extensions`, then load `dist` after the first successful development build. Use `npm run build` for production output.

The plugin discovers `modules/*/index.html`, supports `defineManifest`, `defineBackground`, `defineDynamicResource`, AST-based permission inference, standalone content-script IIFE output, automatic WAR generation, Tailwind CSS 4 integration, build-backed development reload, built-in React Fast Refresh for content scripts and dynamic content-script collection.

Tailwind CSS 4 is enabled by default and `@tailwindcss/postcss` is an optional peer dependency: install it in the project, or set `tailwind: false`. A build fails with an actionable error when Tailwind is enabled but the package is missing.

`manifest.icons` or `action.default_icon` entries pointing at `.svg` produce a build warning (and a `verify:extension` warning): Chrome only loads raster manifest icons and silently replaces SVG entries with a generated letter icon.

Builds also emit `chrome-extension-diagnostics.json` with explicit permissions and AST inference sources from modules participating in the build. Host permissions remain manually configured.

The permission map is generated from the `Permissions` section of the official API pages and covers every documented namespace; an empty array means "reviewed, no permission required" and no longer triggers the unknown-namespace warning. A few pages only mention permissions in prose or disagree with the runtime; those entries are overridden by recorded `reviewed` decisions.

```bash
npm run generate:permissions                       # re-scrape and rewrite chrome-permission-map.json
npm run verify:permission-map -- --chrome <path>  # cross-check against a real Chrome runtime
```

`verify:permission-map` loads two extensions, one without permissions and one with every mapped permission, and reports namespace availability. A namespace that only appears with permissions while the map declares none is an error, as is a permission name Chrome does not recognize. Platform- or context-restricted namespaces are reported as unverifiable.

Run `npx chrome-extension-doctor --dist dist --json` to inspect a built extension. Add `--dev-url http://localhost:5173` for development status and output-directory checks, or `--cdp http://localhost:9222 --extension-id <id>` to inspect an already loaded Chrome extension and its worker/page contexts. Static/dev checks require Node.js 18+; CDP requires Node.js 22+. Reports include actionable issue codes, distinguish unknown permission provenance, and mark unrequested checks as skipped. Errors produce a nonzero exit code. Doctor checks common MV3 fields and local references, does not provide complete Chrome schema validation, and does not modify projects or Chrome settings.

An `action` can declare only a title or icon, with no popup. A side panel project can call `chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })` in its background worker to open the panel from the toolbar action. If the project has an automatically discovered popup page, remove that entry or adjust `pages`.

`liveReload` defaults to `true` for `vite dev`. Page-only edits refresh extension pages. By default, worker, content-script, Manifest or shared dependency edits reload the extension. Failed builds preserve the previous successful output. Existing content scripts on this default path require a host-page refresh. Production builds omit development clients, host permissions and CSP additions.

Opt into content updates with `contentScripts: { hmr: true }` and register a stable ID using `defineContentScript` from `@vite-react-chrome-extension/plugin/client`. Its setup receives `{ data, signal, onDispose }` and can return synchronous or asynchronous cleanup. Replacements await cleanup, abort old listeners and reuse explicitly saved data. ISOLATED/MAIN, CSS and content-exclusive dependencies update existing matching documents using local extension scripts and Chrome CSS injection. Arbitrary framework state is not serialized. When the content-script module graph includes React, React Fast Refresh is built in: component implementations are replaced in place with hooks state preserved, a changed hook signature resets that component's state, and a container keeps a single React root, so cleanup should not unmount a root whose state must survive. Other frameworks get no Fast Refresh. The basic lifecycle also works in production.

Unsupported entries or scripts without lifecycle registration emit a diagnostic and retain full reload; background, Manifest and inputs shared with other runtime entries also reload the extension. Same-address dev restarts reconnect but may refresh extension pages on session changes. Development HMR temporarily adds `scripting` and matching host permissions; production removes development additions while preserving explicit user permissions. See the [content update guide](docs/features/case-07-content-reload-boundaries.md) for matching limits and initial CSS timing.

Use `liveReload: false` for ordinary web preview, middleware mode or a setup that disables Vite WebSocket. Chrome 116+ is required for the development worker heartbeat.

Run `npm run test:dev-reload -- --chrome /path/to/chrome-for-testing` for the real CDP smoke test. HTTP preview is not extension runtime validation.

Use `npm run test:content-hmr -- --chrome /path/to/chrome-for-testing` for content lifecycle/update acceptance, `npm run test:react-refresh -- --chrome /path/to/chrome-for-testing` for the built-in React Fast Refresh path, `npm run test:dynamic-scripts -- --chrome /path/to/chrome-for-testing` (add `--native` for the native `chrome.scripting` collection path) for dynamic content scripts, and `npm run test:doctor -- --chrome /path/to/chrome-for-testing` for actual Chrome diagnostic scenarios. Browser acceptance scripts need Node.js 22+ and Chrome for Testing; the plugin, CLI and static Doctor checks support Node.js 18+.

Scripts injected at runtime with `chrome.scripting` are not in `manifest.content_scripts`. The plugin scans project modules with Babel, collects the static paths passed to `executeScript({ files })`, `insertCSS({ files })` and `registerContentScripts([{ js, css }])` (including `browser.scripting.*`, module-level variables and property reads), builds them and rewrites the literals to the output paths — no plugin API import and no entry list to maintain. JS entries become stable `scripts/<id>.js` files without top-level imports, stylesheets go through the Vite CSS pipeline, and all of them join `web_accessible_resources` and `chrome-extension-dynamic-scripts.json`. Paths resolve relative to the calling file and then the project root; `public/` files are left alone and unresolved TypeScript paths fail the build. Cross-module imports, function parameters, template strings and runtime concatenation cannot be collected statically; declare those with `contentScripts.dynamic`. Matches, host permissions and registration timing stay in user code, and registrations must be recreated after an extension reload or update. Changing a dynamic entry in `vite dev` reloads the extension instead of updating in place. See [dynamic content scripts](docs/features/case-19-dynamic-content-scripts.md).

Run `npm run test:acceptance -- --chrome /path/to/chrome-for-testing` for all 36 CSS/Less/Sass × ESLint × Prettier × Vite 5/6/7 combinations. It packs the actual CLI/plugin, installs generated projects outside the repository, executes typecheck/build and selected tools, verifies artifacts, and loads each extension in Chrome. Use `--list --json`, repeated `--case <id>`, `--report <path>` and `--keep` to inspect or narrow a run. Reports preserve dependency versions, commands, exit codes, artifact hashes and browser evidence. Selected cases do not prove the full matrix. CI runs the same checks and retains diagnostic artifacts.

The Network Rewrite example requires an HTTP/HTTPS page. Click `Attach active tab` in its side panel, save your rules, then issue a new request. `No tab attached` means interception has not started; saving rules does not attach automatically or modify completed responses. Build with `npm run build:network-example` and run its browser acceptance with `npm run test:network-rewrite -- --chrome /path/to/chrome-for-testing`.

The library site lives in the `site` workspace and is not part of extension output: `npm run site:dev`, `npm run site:check` and `npm run site:build`. See the [examples index](examples/README.md), the [plugin skill](packages/skills/chrome-extension-plugin/SKILL.md), the [create skill](packages/skills/chrome-extension-create/SKILL.md), the [roadmap](docs/feature-roadmap.md) and the [acceptance matrix](docs/acceptance-matrix.md).
