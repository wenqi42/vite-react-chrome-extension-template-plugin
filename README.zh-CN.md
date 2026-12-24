# Vite React Chrome Extension

**中文** · [English](https://github.com/wenqi42/vite-react-chrome-extension-template-plugin/blob/master/README.md)

[![plugin](https://img.shields.io/npm/v/@vite-react-chrome-extension/plugin?label=plugin&style=flat-square&color=0ea5e9)](https://www.npmjs.com/package/@vite-react-chrome-extension/plugin)
[![template](https://img.shields.io/npm/v/@vite-react-chrome-extension/template?label=template&style=flat-square&color=0ea5e9)](https://www.npmjs.com/package/@vite-react-chrome-extension/template)
[![skills](https://img.shields.io/npm/v/@vite-react-chrome-extension/skills?label=skills&style=flat-square&color=8b5cf6)](https://www.npmjs.com/package/@vite-react-chrome-extension/skills)
[![CI](https://github.com/wenqi42/vite-react-chrome-extension-template-plugin/actions/workflows/acceptance.yml/badge.svg?branch=master)](https://github.com/wenqi42/vite-react-chrome-extension-template-plugin/actions/workflows/acceptance.yml)
[![Vite](https://img.shields.io/badge/Vite-5%20%7C%206%20%7C%207-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-22c55e?style=flat-square)](https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3)

**Write less manifest.** 少写 Manifest，把时间留给功能。

Vite 5 / 6 / 7 的 Chrome MV3 开发脚手架：自动发现页面入口、从 `chrome.*` 调用推导权限、改写脚本路径。内置 React + TypeScript 模板、Content Script HMR、Doctor 诊断，以及给 AI 编程助手的 Agent Skills。

[![快速开始](https://img.shields.io/badge/%E5%BF%AB%E9%80%9F%E5%BC%80%E5%A7%8B-0ea5e9?style=for-the-badge&logo=vite&logoColor=white)](#快速开始)
[![接入已有 Vite 项目](https://img.shields.io/badge/%E6%8E%A5%E5%85%A5%E5%B7%B2%E6%9C%89%20Vite%20%E9%A1%B9%E7%9B%AE-1e293b?style=for-the-badge)](#接入现有-vite-项目)
[![AI 助手 Skills](https://img.shields.io/badge/AI%20%E5%8A%A9%E6%89%8B%20Skills-8b5cf6?style=for-the-badge)](packages/skills/README.md)

[![动图演示：Write less manifest，代码和目录变成 Chrome MV3 扩展](site/public/hero-demo.gif)](site/public/hero-demo.mp4)

**已经有 Vite 项目？** 把现有的 `index.html` 用作扩展弹窗，保留原来的目录、组件和框架插件。[接入现有项目 →](#接入现有-vite-项目)

[文档与指南](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/) · [示例](examples/README.md) · [v0.2 发布说明](docs/releases/v0.2.0.zh-CN.md)

## 构建替你写的，不止 manifest.json

| 你写下 | 构建补上 |
| --- | --- |
| `modules/` 下的页面目录 | `action`、`options_ui`、`side_panel`、`devtools_page` |
| `chrome.storage.local` | `permissions: ["storage"]` |
| `chrome.scripting.executeScript({ files: ['./reader.ts'] })` | 编译 `reader.ts`，把引用改写为实际输出路径 |

`pnpm run doctor` 会列出权限来源和缺失资源；加 `--cdp` 还能检查已加载扩展的 worker / page 错误。

**页面跟着文件走，权限跟着调用走，脚本跟着引用走。** 需要精确控制时，`manifest` 仍然是最后一层；显式权限会与推导出的权限合并，主机权限、`activeTab` 和 `nativeMessaging` 仍需显式声明。

> **和 CRXJS 的关系：** [CRXJS](https://github.com/crxjs/chrome-extension-tools) 是成熟的 manifest-first 方案；这个项目押注目录/代码优先，把权限来源、诊断和 Agent Skills 放在主路径上。想要生态成熟、manifest 驱动的体验，CRXJS 仍然是很好的选择；想少写配置、让构建替你推导，可以试试这里。

[查看完整字段与示例 →](#构建替你写了什么)

## 快速开始

```bash
pnpm dlx @vite-react-chrome-extension/template create my-extension
cd my-extension
pnpm install
pnpm run dev
```

按提示选择样式和工具。首次构建后，在 `chrome://extensions` 开启开发者模式，点「加载已解压的扩展程序」，选择 `my-extension/dist`。把 `modules/popup/index.tsx` 里的 `Vite + React + Chrome` 改成项目名，保存后重新打开弹窗。

<img src="site/public/popup-zh.png" alt="修改后的 my-extension 弹窗，显示扩展已就绪和阅读扩展文档按钮" width="360">

发布前停止开发服务器，重新构建并检查产物。

```bash
pnpm run build
pnpm run doctor
```

如果 pnpm 项目在 `vite.config.ts` 报 `chunk` 或 `asset` 隐式 `any`，尝试 `pnpm exec tsc --noEmit --preserveSymlinks false`。若通过，将 `tsconfig.json` 的 `compilerOptions.preserveSymlinks` 改为 `false` 再构建。

## 给 AI 编程助手的 Skills

Manifest 字段不该靠猜。给它一份知道规则的 skill。

仓库带两份可以直接交给编程助手的 Agent Skills：

- `chrome-extension-create`：创建新项目、选择工具链、检查生成结果。
- `chrome-extension-plugin`：给现有 Vite 项目接入插件，配置页面、权限和脚本，诊断构建。

```bash
pnpm add -D @vite-react-chrome-extension/skills
```

把 `node_modules/@vite-react-chrome-extension/skills/chrome-extension-plugin` 复制到助手的 skills 目录，或直接把 `SKILL.md` 交给它：

```text
Read node_modules/@vite-react-chrome-extension/skills/chrome-extension-plugin/SKILL.md
and follow it to add @vite-react-chrome-extension/plugin to this project.
```

Skills 的版本应与 plugin、template 对齐。[完整说明 →](packages/skills/README.md)

## 构建替你写了什么

下面这个弹窗用 `chrome.storage.local` 保存设置，它的 Vite 配置里没有 `manifest` 选项。

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import chromeExtension from '@vite-react-chrome-extension/plugin'

export default defineConfig({
  base: './',
  plugins: [react(), chromeExtension()],
})
```

```ts
// modules/popup/index.tsx
function saveTheme() {
  return chrome.storage.local.set({ theme: 'dark' })
}
```

构建后得到这份 `dist/manifest.json`。

```json
{
  "manifest_version": 3,
  "name": "Vite React Chrome Extension",
  "version": "0.1.0",
  "description": "A Chrome extension built with Vite and React.",
  "action": {
    "default_popup": "modules/popup/index.html"
  },
  "permissions": ["storage"]
}
```

`default_popup` 来自 `modules/popup/index.html`，`storage` 来自 `chrome.storage.local`。页面和脚本变多以后，构建还会填写下面这些字段。

| Manifest 字段 | 构建依据 |
| --- | --- |
| `action.default_popup`、`options_ui`、`side_panel`、`devtools_page` | `modules/` 下各页面的 `index.html`。删掉 `modules/options`，`options_ui` 也会随之消失 |
| `icons`、`action.default_icon` | `public/icon/` 里 `icon-16.png`、`icon-128.png` 这类文件。扩展有 `action` 时才写 `default_icon` |
| `background` | `defineBackground('src/background.ts')` 指定的 worker 源码 |
| `permissions` | 代码里的 `chrome.*` API 调用，例如 `chrome.scripting` 对应 `scripting`。有侧栏页面时还会补上 `sidePanel` |
| `content_scripts` 的 `js` 和 `css` | `modules/contentScripts/` 里的入口或手写的 `manifest.content_scripts` 列表。脚本导入的 CSS 追加在手写样式之后 |
| `web_accessible_resources` | 内容脚本运行时要从扩展请求的文件，包括引入的图片、样式里的背景图，以及 `import()` 单独加载的模块和它的依赖 |

扩展名称、版本和主机权限写在 `manifest` 里。`activeTab` 和 `nativeMessaging` 需要自己声明。显式权限会与推导出的权限合并，可以[用 Doctor 查看权限来源](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/guide/#permissions)。

静态脚本默认匹配所有 HTTP 和 HTTPS 网站。用 `allResourceMatch` 统一指定网站，或在 `manifest.content_scripts` 里逐条配置。发布前请[检查匹配范围](#内容脚本放在哪里)。

脚手架生成 React + TypeScript 项目。构建插件可单独安装，支持 Vite 5、6、7，目标是 Chrome Manifest V3。目前没有 Firefox 构建目标，扩展页面刷新时会重置页面状态。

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
- `pnpm run dev`、`pnpm run build`、`pnpm run typecheck`、`pnpm run doctor`。已有项目可直接运行 `pnpm exec chrome-extension-doctor --dist dist --json`。

样式选择对四个页面模块统一生效；页面样式表按模块命名（`assets/css/popup.css` 等）。不需要的入口删除对应模块目录即可，Manifest 会随之少声明一项。详见 [模板页面入口与 i18n](docs/features/case-20-template-modules-and-i18n.md)。

## 接入现有 Vite 项目

### 把现有页面用作弹窗

假设你用 Vite + React 写了一个计数器，根目录的 `index.html` 加载 `src/main.tsx`。直接在这个项目里安装插件，两个文件都可以留在原位。

```bash
pnpm add -D @vite-react-chrome-extension/plugin @types/chrome
```

在现有 `vite.config.ts` 中保留 `react()` 和其他插件，加入 `chromeExtension()`。这个例子用 `tailwind: false` 保留项目自己的样式处理方式。

```ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import chromeExtension from '@vite-react-chrome-extension/plugin'

export default defineConfig({
  base: './',
  plugins: [
    react(),
    chromeExtension({
      pages: { popup: 'index.html' },
      tailwind: false,
    }),
  ],
})
```

运行 `pnpm exec vite build`，在 `chrome://extensions` 开启开发者模式，加载已解压的 `dist` 目录。点击扩展图标就能打开原来的计数器。插件会在 `dist/manifest.json` 中写入 `"action": { "default_popup": "index.html" }`。

`pages` 会替代目录自动发现。需要设置页时，把它也列在 `pages` 里。如果以后想[从弹窗注入脚本](#动态-content-script)，可以在 `chrome.scripting.executeScript()` 的 `files` 里直接写 `['./reader.ts']`，插件会编译脚本并改写路径。

### 点击图标直接开启阅读模式

这是另一种工具栏行为。要让后台收到 `chrome.action.onClicked`，请移除弹窗配置。下面的配置用 `pages: false` 关闭页面发现。

```ts
import { defineConfig } from 'vite'
import chromeExtension, { defineBackground, defineManifest } from '@vite-react-chrome-extension/plugin'

const manifest = defineManifest(({ mode }) => ({
  name: `My Extension (${mode})`,
  version: '1.0.0',
  action: { default_title: 'Reader' },
  permissions: ['activeTab'],
}))

export default defineConfig({
  base: './',
  plugins: [
    chromeExtension({
      manifest,
      pages: false,
      background: defineBackground('src/background.ts'),
      tailwind: false,
    }),
  ],
})
```

这份配置对应下文[动态 content script](#动态-content-script)里的点击注入示例。

插件默认发现 `modules/*/index.html`：

| 入口 | Manifest 字段 |
| --- | --- |
| `modules/popup/index.html` | `action.default_popup` |
| `modules/options/index.html` | `options_ui.page` |
| `modules/sidepanel/index.html` | `side_panel.default_path` |
| `modules/devtools/index.html` | `devtools_page` |
| `modules/contentScripts/**` | 内容脚本、注入样式和网页可访问资源 |

`pages` 可以传对象指定入口，也可以传 `false` 关闭自动发现；`pageRoot` 可以修改约定目录。

扩展图标放在 Vite `public/` 下的 `icon/` 目录，按 `icon-<尺寸>.png` 命名，例如 `public/icon/icon-16.png`、`icon-32.png`、`icon-48.png`、`icon-128.png`。构建会把 `icon/icon-16.png` 这样的路径写进 `icons`，Manifest 有 `action` 时也写进 `action.default_icon`，但不会为了图标新建 `action`。只要手写了 `icons` 或 `action.default_icon`，对应字段就完全按手写的值输出。`publicDir` 为 `false` 时不读取图标。

没有 popup 页面入口时，`action` 可以只配置 `default_title` 或图标，无需声明 popup。例如侧栏项目可在 background 使用 `chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })`，由扩展图标打开侧栏。若存在自动发现的 popup 页面，需移除该入口或调整 `pages` 配置。

## 内容脚本放在哪里

比如给文档站加一个阅读按钮，把 `reader.ts`、`reader.css` 和 `icons/read.png` 放进 `modules/contentScripts/`，再指定网站即可。

```ts
chromeExtension({ allResourceMatch: ['https://docs.example.com/*'] })
```

插件递归查找 JS、TS 和 CSS 入口，把产物写入 `content_scripts[].js` 和 `css`。被其他模块导入的辅助文件、懒加载模块和运行时注入的脚本不会再作为独立入口自动执行。图片、音频等独立文件按项目相对路径复制，例如 `chrome.runtime.getURL('modules/contentScripts/icons/read.png')`。入口和独立资源会加入 `web_accessible_resources`，目录里只放允许匹配网页访问的文件。

要给不同网站指定不同脚本，用 `manifest.content_scripts` 列出入口。非空列表会关闭目录扫描，依赖和 `import()` 仍由构建收集。省略列表或写 `[]` 都会启用扫描。旧版顶层 `contentScripts: [...]` 请移到 `manifest.content_scripts`。

**匹配优先级**　非空 `allResourceMatch` 覆盖静态脚本和所有按网站匹配的资源分组，包括手写的 `matches`。只按 `extension_ids` 授权的分组保持不变。省略或传 `[]` 时保留各自匹配规则，静态脚本和自动资源分组缺省使用 `http://*/*` 和 `https://*/*`。这个选项不写入 `host_permissions`，也不改运行时的注册调用。

## 插件 API

```ts
chromeExtension({
  manifest: {
    content_scripts: [{
      matches: ['https://example.com/*'],
      js: ['src/content.ts'],
      css: ['src/content.css'],
    }],
  },
  pages,
  pageRoot: 'modules',
  popup: 'modules/popup/index.html',
  background: 'background.js',
  contentScripts: { standalone: true },
  autoPermissions: true,
  tailwind: true,
  assetFileNames: 'assets/[name]-[hash][extname]',
  liveReload: true,
})
```

- `manifest`：最终 Manifest 覆盖层，支持对象、Promise 和 Vite 环境工厂。
- `background`：字符串表示稳定输出路径；`defineBackground()` 会把 TS/JS source entry 纳入构建。
- `contentScripts` 只管构建选项。内容脚本默认生成独立 IIFE，`standalone: false` 时自行管理输出。`dynamic: true` 沿用默认自动收集，数组或对象可补充运行时注入入口。
- `contentScripts: { hmr: true }`：显式开启 content script 原地更新，配合 `@vite-react-chrome-extension/plugin/client` 的生命周期 API 管理清理和数据保留，见下文。
- `autoPermissions`：默认开启，使用 Babel AST 分析 `chrome.*` / `browser.*`。`false` 时完全关闭自动补充。
- `tailwind`：默认开启 Tailwind CSS 4。`@tailwindcss/postcss` 是可选 peer 依赖，需要项目自行安装；未安装且未设为 `false` 时构建直接报错。已有独立 PostCSS 配置时设为 `false`。
- `assetFileNames`：覆盖 Rollup 资源命名；未设置时保留项目自己的 `output.assetFileNames`，项目也没设置时使用 `assets/css/[name][extname]`。
- `liveReload`：默认开启，仅对 `vite dev` 生效；设为 `false` 时只运行普通 Vite 预览。
- `defineDynamicResource()`：声明包含 `<dynamic_resource>` 的 WAR 分组。

插件会把 Manifest 中可解析的 background、content script 和页面 source entry 纳入 Vite 输入，并在输出阶段回写真实文件名。内容脚本及其静态依赖 `import` 的 CSS 会追加到该条目的 `content_scripts[].css`，排在手写样式之后，由 Chrome 注入页面。这些样式作用于整个网页，需要隔离时用 `?inline` 导入，再挂到 Shadow DOM 里。

### 内容脚本里的图片和 `import()`

Chrome 按经典脚本执行内容脚本。源码可以写静态 `import`，插件会在构建时处理。`type: 'module'` 用于后台 worker，`defineBackground()` 默认设置它。worker 可以静态导入，使用 `import()` 时 Doctor 会报 `SERVICE_WORKER_DYNAMIC_IMPORT`。

内容脚本可以直接 `import` 图片，在 CSS 里写 `url()` 背景图，也可以用 `import()` 按需加载模块。构建会把这些地址指向扩展里的文件，再把文件加入 `web_accessible_resources`，分组的匹配规则与该内容脚本相同。小于 `build.assetsInlineLimit`（默认 4 KB）的图片和普通 Vite 项目一样内联成 `data:` 地址。

```ts
import logo from './logo.png'

image.src = logo // chrome-extension://<扩展 id>/assets/...
button.onclick = async () => (await import('./reader')).open()
```

Chrome 注入脚本时就会注册点击事件。`reader` 要到第一次点击才初始化。它是否单独加载，取决于它和入口共用了哪些代码。

| `reader` 的依赖 | 第一次点击时会发生什么 |
| --- | --- |
| 和入口没有共享的静态依赖 | 浏览器从扩展加载独立的 ES 模块。插件自动把它和依赖写进 `web_accessible_resources`。 |
| 和入口都导入了 `store.ts` | `reader` 的代码已在入口文件里。点击时才运行，读到的是入口刚更新的同一份状态。 |

- JS 里的图片地址和懒加载模块的 CSS 需要 `base: './'`，模板默认就是这样配置的。`base` 是绝对路径时，它们会按网页解析，构建会给出警告。注入样式里的背景图不受 `base` 影响。
- ISOLATED world 里，懒加载模块导入的 CSS 会以 `<link>` 加到页面上。
- MAIN world 拿不到 `chrome.runtime`。那里的 `import()` 可以用，单独成文件的懒加载模块里的图片也能显示。内容脚本文件直接引入或通过并进来的懒加载模块引入超过内联上限的图片时，Chrome 无法运行这个脚本，懒加载模块导入的 CSS 也不会生效。构建会对这两种情况给出警告，Doctor 也会报告前一种。
- 通过 `chrome.scripting` 注入的脚本按 ISOLATED world 构建。

完整规则见[内容脚本里的图片与 import()](docs/features/case-22-content-script-assets.md)。

`manifest.icons` 或 `action.default_icon` 引用 `.svg` 时，构建会输出 warning：Chrome 只加载栅格格式的 manifest 图标，SVG 会被静默替换为首字母图标且不报错。`pnpm run verify:extension` 也会把这类引用列为 warning。

## 自动权限

插件按 AST 成员访问推导权限，不使用字符串搜索。Manifest 声明了 `side_panel`（包括自动发现的侧栏页面）时，还会补上 `sidePanel`。显式 `manifest.permissions` 会和推导结果去重合并，host permissions、`activeTab` 以及依赖上下文的权限仍需手动声明。

`chrome.runtime` 的生命周期、普通消息和 reload 不需要额外权限；`connectNative`、`sendNativeMessage` 等 native messaging API 仍需显式声明 `nativeMessaging`。未知 API namespace 只产生 warning，不会自动加入危险权限。

权限映射来自官方 API 文档的 `Permissions` 区块，覆盖全部已文档化的 namespace；空数组表示"已确认不需要权限"，不会再触发未知 namespace warning。少量页面只在正文说明权限或与实际运行时不一致，由 `reviewed` 人工决策覆盖并记录原因。

```bash
pnpm run generate:permissions                       # 重新抓取并写入 chrome-permission-map.json
pnpm run test:browser -- --suite permission-map  # 用真实 Chromium 交叉验证（无权限 / 全权限两次加载）
```

权限映射浏览器套件会在 Playwright Chromium 中分别加载"无权限"和"全权限"两个扩展，报告每个 namespace 的可用性：只有加权限才出现但映射为空的 namespace 视为错误，权限名不被 Chrome 识别也会报错。平台或上下文受限的 namespace（例如 ChromeOS 专用 API）标记为无法验证。

构建同时输出 `chrome-extension-diagnostics.json`，记录显式权限和参与构建模块的 AST 推导来源。由 Manifest 字段带来的权限，来源的 `api` 记录对应字段，例如 `manifest.side_panel`。它供 Doctor 诊断，不改变 Manifest 中的权限合并规则，也不推导 host permissions。

## Extension Doctor

Doctor 会区分裸动态导入和缺失文件。需要在运行时选择资源时，可以用 `import.meta.glob` 映射构建时已知的文件集与 Vite 输出 URL，详见[资源路径检查说明](docs/features/case-16-extension-doctor.md#静态资源与运行时路径)。

检查已构建的扩展：

```bash
pnpm exec chrome-extension-doctor --dist dist --json
```

`--root` 指定项目目录；`--dev-url http://localhost:5173` 检查开发服务状态与输出目录；`--cdp http://localhost:9222 --extension-id <id>` 检查 Chrome 中已加载的扩展、worker/page 上下文与运行错误。静态和开发服务检查需要 Node.js 18+，CDP 诊断需要 Node.js 22+。

报告区分显式权限、AST 推导和未知来源，每项问题提供 code、位置与修复提示；未请求的检查标为 skipped。存在 error 时返回非零。内容脚本无法按经典脚本运行时报告 `CONTENT_SCRIPT_MODULE_SYNTAX`。`web_accessible_resources` 的匹配规则路径不是 `/*` 时报告 `WAR_MATCH_PATH` 警告，Chrome 目前会因此拒绝加载扩展。Doctor 检查常见 MV3 配置和资源引用，不提供完整 Chrome schema 验证，也不修改项目或 Chrome 配置。用法和限制见 [Doctor](docs/features/case-16-extension-doctor.md)。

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

开启 HMR 后，开发构建会临时增加注入所需的 `scripting` 和对应的主机权限。每个支持热更新的条目都有独立的 `chrome-extension-hmr/<序号>/`，只开放给该条目匹配的网站。生产构建不包含这些目录和临时权限。首次注入 CSS 的时机和回退条件见 [Content script HMR](docs/features/case-07-content-reload-boundaries.md)。

## 动态 content script

由 background 在运行时用 `chrome.scripting` 注入的脚本不在 `manifest.content_scripts` 里。插件会用 Babel 扫描项目模块，自动收集这些调用里的静态路径并把字面量改写成产物路径。不需要导入插件 API、添加特殊导入后缀，也不需要维护入口清单。

比如做一个阅读模式，用户点击工具栏图标后才执行 `reader.ts`。在 worker 里直接写源码路径即可。

```ts
// src/background.ts
chrome.action.onClicked.addListener(async ({ id: tabId }) => {
  if (tabId == null) return
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ['./reader.ts'],
  })
})
```

插件从这次调用找到 `src/reader.ts`，生成 `dist/scripts/reader.js`，再把 worker 中的路径改为 `scripts/reader.js`。`scripting` 权限会自动推导，`scripts/reader.js` 也会加入 `web_accessible_resources`。`action.onClicked` 只在扩展没有弹窗时触发。在 `manifest` 中声明 `activeTab` 和 `action`，项目里有 `modules/popup` 时先删掉它。完整步骤见[阅读模式示例](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/guide/#install)。

只在指定网站运行时，改用 `registerContentScripts` 注册，并在 `manifest` 里声明对应的主机权限。

```ts
// modules/background/background.ts
const script = { js: ['../scripts/highlight.ts'], css: ['../scripts/highlight.css'] }
await chrome.scripting.registerContentScripts([{ id: 'highlight', matches: ['https://example.com/*'], js: script.js, css: script.css }])
```

- 收集 `executeScript({ files })`、`insertCSS({ files })`、`registerContentScripts([{ js, css }])`（含 `browser.scripting.*`）；同一模块内的变量和 `script.js` 这类属性访问会被解析。
- JS 输出为稳定文件名 `scripts/<id>.js`，没有顶层 `import`；CSS 经过 Vite 管线处理。
- 路径先相对调用方文件、再相对项目根解析；`public/` 下的文件保持原样；解析不到的 TypeScript 路径直接报错。
- 跨模块导入、函数参数、模板字符串和运行时拼接的路径无法静态收集，这类入口用 `contentScripts.dynamic` 显式声明：

```ts
chromeExtension({ contentScripts: { dynamic: ['modules/scripts/highlight.ts'] } })   // 或 { marker: 'modules/scripts/highlight.ts' }
```

两种方式产出的文件都会进入 `web_accessible_resources`（默认匹配 HTTP 和 HTTPS），并记录在 `chrome-extension-dynamic-scripts.json`。动态入口不会写入 `manifest.content_scripts`。匹配规则、主机权限和注册时机由你的代码决定。

`executeScript()` 只注入 JavaScript。样式请用 `insertCSS()` 注入，或在 `registerContentScripts()` 中同时传入 `js` 和 `css`。修改动态入口会在 `vite dev` 下触发整扩展重载。重载或更新后，先用 `chrome.scripting.getRegisteredContentScripts()` 查询已有 ID，再补齐缺失的注册。详见[动态内容脚本构建](docs/features/case-19-dynamic-content-scripts.md)。

## 贡献者本地验证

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

## 文档站点

```bash
pnpm run dev:site
pnpm run check:site
pnpm run build:site
```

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
- 本项目在部分 Manifest 驱动构建和开发体验上参考了 [CRXJS](https://github.com/crxjs/chrome-extension-tools)，同时保留自己的权限推导、Tailwind、Doctor、HMR 和 CLI 能力。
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
- [图标约定与侧栏权限](docs/features/case-21-manifest-conventions.md)
- [示例索引](examples/README.md)

网络改写示例需要先打开 HTTP/HTTPS 网页，在侧栏点击 `Attach active tab`，再保存规则并重新发起请求。`No tab attached` 表示尚未开始拦截，保存规则不会自动附加。已完成的响应不会被追溯修改。

```bash
pnpm --filter @example/network-rewrite-extension... run build
pnpm run test:browser -- --suite network-rewrite
```
