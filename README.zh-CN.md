# Vite React Chrome Extension

**中文** · [English](https://github.com/wenqi42/vite-react-chrome-extension-template-plugin/blob/master/README.md)

一个面向 Chrome Manifest V3 的 Vite 工具集，包含：

- `@vite-react-chrome-extension/plugin`：生成 Manifest、编译页面/background/content script，并提供开发自动 reload、content script 原地 HMR、内置 React Fast Refresh 和动态 content script 构建。
- `@vite-react-chrome-extension/template`：创建 React + TypeScript 扩展模板。
- `packages/skills/`：面向 AI 助手的插件接入与模板创建指南。
- `examples/basic-extension`：React 示例。
- `examples/vanilla-extension`：不依赖 React 的原生 DOM 示例。
- `examples/network-rewrite-extension`：side panel 网络响应改写示例。
- `site/`：基于 Astro 的中英文双语文档站点，介绍能力与使用方式（[在线访问](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/)）。
- `docs/`：验收矩阵、能力路线图和 feature 文档。

## 能力概览

状态与命令和 [验收矩阵](docs/acceptance-matrix.md) 保持一致。

| 能力 | 状态 | 入口 / 验证 |
| --- | --- | --- |
| MV3 Manifest 生成与合并 | 现有 | `defineManifest()` |
| 页面入口发现 | 现有 | `modules/{popup,options,sidepanel,devtools}/index.html` |
| background source entry | 现有 | `defineBackground()` |
| content script standalone IIFE | 现有 | `contentScripts` |
| 动态 content script | 现有 | 原生 `chrome.scripting` 调用自动收集；`contentScripts.dynamic` 兜底；浏览器套件 `dynamic-scripts` |
| AST 权限推导 | 现有 | `autoPermissions`；浏览器套件 `permission-map` |
| Tailwind CSS 4 | 现有 | 默认开启，可选 peer；`tailwind: false` 关闭 |
| 开发自动 reload | 现有 | 浏览器套件 `dev-reload` |
| Content script 原地 HMR | 现有 | `contentScripts: { hmr: true }` + `defineContentScript`；浏览器套件 `content-hmr` |
| Content script React Fast Refresh | 现有（内置） | 模块图含 React 时自动启用；浏览器套件 `react-refresh` |
| 扩展页面状态保留 HMR | 不支持 | 后续方向 |
| Firefox target | 不支持 | 后续方向 |
| Extension Doctor | 现有 | `pnpm exec chrome-extension-doctor --dist dist` |
| 模板四模块与 `_locales` | 现有 | `create <dir> --eslint --prettier --tailwind --css` |
| 生成项目自动验收 | 现有 | `pnpm run test:acceptance`（36 组合） |
| 文档站点 | 现有 | `pnpm run dev:site` / `check:site` / `build:site` |

## 文档站点

仓库内置了一套中英文双语的静态文档站点，内容是插件与 CLI 的能力说明和使用方式。在线访问：[wenqi42.github.io/vite-react-chrome-extension-template-plugin](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/)。站点代码在 `site/` workspace 中，不参与扩展产物构建：

```bash
pnpm run dev:site
pnpm run check:site
pnpm run build:site
```

站点使用 Astro 输出静态 HTML，是给使用者看的介绍文档：首页（亮点、快速开始、功能卡片）、功能页（每项功能是什么、怎么用、注意事项）和使用指南页（安装、CLI 参数、项目结构、插件配置项、开发工作流、常见现象）。每个页面都有 `/` 与 `/en/` 两个路由，头部语言切换保持当前页面。Tailwind 4 通过 PostCSS 接入，字体由 `@fontsource/*` 自托管，动效使用 `motion` 并在 `prefers-reduced-motion` 下关闭。详见 [技术库文档站点](docs/features/case-18-library-site.md)。

## 快速开始

```bash
pnpm dlx @vite-react-chrome-extension/template create my-extension --eslint --prettier
cd my-extension
pnpm install
pnpm run dev
```

开发时等待首次构建完成，在 `chrome://extensions` 开启开发者模式并加载 `dist`。修改页面、background 或 content script 后，扩展会根据变更范围刷新页面或重载扩展。生产构建使用：

```bash
pnpm run build
```

## 尚未发布时的本地使用

构建 workspace 并打包两个包：

```bash
pnpm install
pnpm run build
pnpm --filter @vite-react-chrome-extension/template pack --out .cache/template.tgz
pnpm --filter @vite-react-chrome-extension/plugin pack --out .cache/plugin.tgz
```

在仓库外的空目录中使用打包后的 CLI 创建项目，然后安装本地插件 tarball：

```bash
pnpm dlx <repo>/.cache/template.tgz create my-extension --eslint --prettier
cd my-extension
pnpm add -D --save-exact <repo>/.cache/plugin.tgz
pnpm run build
```

`<repo>` 是本仓库的绝对路径。打包产物只用于本地验证；不要把机器相关路径提交到模板或发布配置。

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
- `pnpm-workspace.yaml`，预先允许 esbuild 的安装脚本，让 pnpm 12+ 的 `pnpm install` 直接可用
- `pnpm run dev`、`pnpm run build`、`pnpm run typecheck`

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

`manifest.icons` 或 `action.default_icon` 引用 `.svg` 时，构建会输出 warning：Chrome 只加载栅格格式的 manifest 图标，SVG 会被静默替换为首字母图标且不报错。`pnpm run verify:extension` 也会把这类引用列为 warning。

## 自动权限

插件按 AST 成员访问推导权限，不使用字符串搜索。显式 `manifest.permissions` 会和推导结果去重合并，host permissions、`activeTab` 以及依赖上下文的权限仍需手动声明。

`chrome.runtime` 的生命周期、普通消息和 reload 不需要额外权限；`connectNative`、`sendNativeMessage` 等 native messaging API 仍需显式声明 `nativeMessaging`。未知 API namespace 只产生 warning，不会自动加入危险权限。

权限映射来自官方 API 文档的 `Permissions` 区块，覆盖全部已文档化的 namespace；空数组表示"已确认不需要权限"，不会再触发未知 namespace warning。少量页面只在正文说明权限或与实际运行时不一致，由 `reviewed` 人工决策覆盖并记录原因。

```bash
pnpm run generate:permissions                       # 重新抓取并写入 chrome-permission-map.json
pnpm run test:browser -- --suite permission-map  # 用真实 Chromium 交叉验证（无权限 / 全权限两次加载）
```

权限映射浏览器套件会在 Playwright Chromium 中分别加载"无权限"和"全权限"两个扩展，报告每个 namespace 的可用性：只有加权限才出现但映射为空的 namespace 视为错误，权限名不被 Chrome 识别也会报错。平台或上下文受限的 namespace（例如 ChromeOS 专用 API）标记为无法验证。

构建同时输出 `chrome-extension-diagnostics.json`，记录显式权限和参与构建模块的 AST 推导来源。它供 Doctor 诊断，不改变 Manifest 中的权限合并规则，也不推导 host permissions。

## Extension Doctor

检查已构建的扩展：

```bash
pnpm exec chrome-extension-doctor --dist dist --json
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
pnpm run lint
pnpm run typecheck
pnpm test
pnpm run test:coverage
pnpm --filter @example/basic-extension... run build
pnpm --filter @example/vanilla-extension... run build
pnpm --filter @example/network-rewrite-extension... run build
pnpm run verify:extension -- --dist dist
pnpm run check:site
pnpm run build:site
```

`pnpm run build` 会构建所有 workspace 包（发布包、示例和站点）；上面的示例 filter 命令只重新构建选中的示例。`pnpm test` 会执行构建、类型检查、所有 workspace 的测试和根目录 Vitest 测试。

仓库使用 ESLint flat config 检查 JS、MJS、TS 和 TSX，覆盖插件、CLI、模板源码、示例、测试及脚本；依赖、构建输出、覆盖率与临时缓存不参与检查。ESLint 工具链要求 Node.js 18.18 或更高版本。

```bash
pnpm run lint:fix   # 应用可自动修复的规则
pnpm run test:lint  # 验证问题检出、源码范围和忽略规则
```

`pnpm run lint` 执行同一检查。依赖由 pnpm 和 `pnpm-lock.yaml` 管理，CI 使用 `pnpm install --frozen-lockfile` 安装。仓库自身的检查与 CLI 生成项目的可选 `--eslint` 配置独立。

真实扩展运行验证：

1. 构建或启动 `pnpm run dev`。
2. 在 Chrome 开发者模式加载 `dist`。
3. 打开 popup，检查 Service Worker 和错误信息。
4. 修改代码，观察页面 reload 或扩展重载。
5. content script 修改后刷新匹配的宿主网页。

HTTP 预览只能证明页面渲染，不能替代扩展上下文、权限、Service Worker、CSP 或 content script 验证。浏览器回归套件使用 Playwright 管理的 Chromium；先安装一次，再运行：

```bash
pnpm exec playwright install chromium
pnpm run test:browser
```

用 `--suite <name>` 运行单个套件，`--list` 列出全部套件。浏览器测试套件需要 Node.js 22+ 和 Playwright Chromium；库、CLI 和静态 Doctor 检查支持 Node.js 18+，不再需要本机安装 Chrome。逐项状态、命令和运行时边界见 [验收矩阵](docs/acceptance-matrix.md)。

完整生成项目验收使用真实打包 tarball，在仓库外安装生成项目，覆盖 CSS/Less/Sass × ESLint 开关 × Prettier 开关 × Vite 5/6/7 共 36 个组合，并在 Playwright Chromium 中检查页面和 worker：

```bash
pnpm run test:acceptance -- --list --json
pnpm run test:acceptance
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
site/                                   Astro 中英文双语文档站点
tests/                                  浏览器回归套件、生成项目验收与 lint 自测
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
- [在线文档](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/)
- [技术库文档站点](docs/features/case-18-library-site.md)
- [动态 content script 构建](docs/features/case-19-dynamic-content-scripts.md)
- [模板页面入口与 i18n](docs/features/case-20-template-modules-and-i18n.md)
- [示例索引](examples/README.md)

网络改写示例需要先打开 HTTP/HTTPS 网页，在侧栏点击 `Attach active tab`，再保存规则并重新发起请求。`No tab attached` 表示尚未开始拦截，保存规则不会自动附加。已完成的响应不会被追溯修改。

```bash
pnpm --filter @example/network-rewrite-extension... run build
pnpm run test:browser -- --suite network-rewrite
```
