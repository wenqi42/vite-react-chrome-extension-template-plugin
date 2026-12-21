# @vite-react-chrome-extension/plugin

**Write less manifest.**

Build Chrome MV3 extensions in an existing Vite project. The plugin discovers page entries, infers common API permissions and rewrites script paths to point to the built files.

[See what the build writes](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/en/features/#manifest) · [Reader mode example](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/en/guide/#install) · [Trace a permission](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/en/guide/#permissions) · [Content script HMR](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/en/guide/#content-hmr)

[English](#english) · [简体中文](#简体中文)

## English

### Requirements

- Node.js 18 or newer.
- Vite 5, 6 or 7 (peer dependency).
- TypeScript projects: install `@types/chrome` and add `chrome` to `compilerOptions.types`.
- Tailwind CSS 4 is enabled by default. Install `tailwindcss` and `@tailwindcss/postcss`, or set `tailwind: false`.

### Install

```bash
pnpm add -D @vite-react-chrome-extension/plugin
pnpm add -D @types/chrome
pnpm add -D tailwindcss @tailwindcss/postcss   # default Tailwind setup
```

### Quick start

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import chromeExtension, { defineBackground } from '@vite-react-chrome-extension/plugin'

export default defineConfig({
  base: './',
  plugins: [
    react(),
    chromeExtension({
      manifest: {
        name: 'My Extension',
        version: '1.0.0',
      },
      background: defineBackground('src/background.ts'),
    }),
  ],
})
```

```json
// tsconfig.json
{
  "compilerOptions": {
    "types": ["chrome", "vite/client"]
  }
}
```

Keep the Vite plugins your project already uses. React is optional. If `src/background.ts` calls `chrome.storage.local.get()`, the build adds `storage` without a `manifest.permissions` entry.

### Pages

HTML pages under `modules/<name>/index.html` are discovered automatically:

| File | Manifest field |
| --- | --- |
| `modules/popup/index.html` | `action.default_popup` |
| `modules/options/index.html` | `options_ui.page` |
| `modules/sidepanel/index.html` | `side_panel.default_path` |
| `modules/devtools/index.html` | `devtools_page` |

Use `pages` for explicit entries, `pageRoot` for a different convention directory, or `pages: false` to disable discovery. Without a popup, a toolbar action can still declare a title or icon.

### Background and content scripts

A background source entry is built with a stable service-worker path:

```ts
chromeExtension({
  manifest: { name: 'My Extension', version: '1.0.0' },
  background: defineBackground('src/background.ts', { fileName: 'background.js' }),
})
```

A string such as `background: 'background.js'` points at an existing output or a `public/background.js` fallback.

Content scripts declared in the Manifest are compiled as standalone IIFEs by default:

```ts
chromeExtension({
  manifest: {
    name: 'My Extension',
    version: '1.0.0',
    content_scripts: [{
      matches: ['https://example.com/*'],
      js: ['src/content.ts'],
      css: ['src/content.css'],
      run_at: 'document_idle',
    }],
  },
})
```

The plugin adds every resolvable page, background and content-script source file to the Vite build and rewrites the Manifest references to the emitted files. Imported CSS, static assets and dynamic chunks are collected into `web_accessible_resources`. Use `contentScripts: { standalone: false }` when the project should own content-script output.

The plugin looks for static paths in `executeScript({ files })`, `insertCSS({ files })` and `registerContentScripts([{ js, css }])`, including `browser.scripting.*`. Scripts become `scripts/<id>.js`. Stylesheets go through Vite’s CSS pipeline. Both references are rewritten in place.

```ts
// background.ts
await chrome.scripting.registerContentScripts([{
  id: 'highlight',
  matches: ['https://example.com/*'],
  js: ['../scripts/highlight.ts'],
  css: ['../scripts/highlight.css'],
}])
```

Paths that cannot be resolved statically — cross-module variables, function parameters, template strings and runtime concatenation — can be declared explicitly:

```ts
chromeExtension({
  contentScripts: { dynamic: ['modules/scripts/highlight.ts'] },
  // or an explicit id: { dynamic: { highlight: 'modules/scripts/highlight.ts' } }
})
```

Dynamic entries are listed in `chrome-extension-dynamic-scripts.json` and join `web_accessible_resources`; they are never written to `manifest.content_scripts`. Matches, host permissions and registration timing stay in user code, and dynamic registrations must be recreated after an extension reload or update. Use `defineDynamicResource()` for a WAR group that contains the `<dynamic_resource>` placeholder.

### Options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `manifest` | object, Promise or `(env) => manifest` | `{}` | Final Manifest layer and source-entry discovery input. |
| `pages` | `Record<string, string>` or `false` | discovered `modules/*/index.html` | Explicit HTML page entries, or disable discovery. |
| `pageRoot` | string | `'modules'` | Directory used for automatic page discovery. |
| `popup` | string | — | Shortcut for `action.default_popup`. |
| `background` | string or `BackgroundBuildOptions` | — | Existing output path or a source entry from `defineBackground()`. |
| `contentScripts` | array or `{ standalone?: boolean; hmr?: boolean; dynamic?: string[] \| Record<string, string> }` | — | Manifest content scripts, build behavior options and dynamic entries. |
| `autoPermissions` | boolean | `true` | Infer permissions from Chrome API usage with Babel AST. |
| `tailwind` | boolean | `true` | Compile Tailwind CSS 4 in dev and build. |
| `assetFileNames` | string | project `output.assetFileNames`, then `assets/css/[name][extname]` | Rollup asset naming for generated assets. |
| `liveReload` | boolean | `true` in dev | Build to a staging directory and reload the extension after successful writes. |

`manifest` is the final configuration layer: objects merge recursively, arrays replace, and explicit `permissions` merge with inferred permissions. A few shortcuts (`pages`, `popup`, `background`, `contentScripts` as an array) are merged underneath the explicit `manifest`.

### Permissions

Permissions are inferred from `chrome.*` and `browser.*` member expressions, not substring matching. Explicit `manifest.permissions` are merged and deduplicated. Host permissions, `activeTab` and context-dependent permissions remain manual. Set `autoPermissions: false` for complete manual control. Unknown API namespaces only warn and never add a permission.

Builds also emit `chrome-extension-diagnostics.json` with explicit permissions and inference sources from the modules that participated in the build.

### Development

`vite dev` builds the extension into Vite's `build.outDir` through a staging directory and publishes only after a successful build:

- Page-only edits refresh extension pages.
- Background, content-script, Manifest or shared dependency edits reload the extension.
- Failed builds keep the last successful output and send no reload.

Set `liveReload: false` for ordinary Vite preview or middleware mode. The development Manifest temporarily adds the dev-server host permission and CSP `connect-src`; production output contains none of the development client, worker or permissions.

Content-script changes require a refresh of the matching host page by default. In-place updates are opt-in:

```ts
// vite.config.ts
chromeExtension({ contentScripts: { hmr: true } })
```

```ts
// src/content.ts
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

An update with the same ID cleans up the old instance before mounting the new one. Values explicitly saved in `data` survive the remount; release listeners, timers and UI through `signal` or the cleanup function. When the content-script module graph includes React, React Fast Refresh is built in and component state is preserved inside the component. Other frameworks get no Fast Refresh, and extension pages keep the default full reload without state preservation.

### Doctor

The package ships the `chrome-extension-doctor` binary:

```bash
pnpm exec chrome-extension-doctor --dist dist --json
pnpm exec chrome-extension-doctor --root . --dist dist
pnpm exec chrome-extension-doctor --dev-url http://localhost:5173
pnpm exec chrome-extension-doctor --cdp http://localhost:9222 --extension-id <id>
```

It checks common Manifest V3 fields, CSP and local resource references, permission provenance and development status. Errors produce a nonzero exit code. Static and development checks need Node.js 18+; CDP diagnostics need Node.js 22+. Skipped checks are not proof that the corresponding Chrome runtime scenario passed. Doctor is not a complete Chrome Manifest schema validator and never modifies the project or Chrome settings.

### Imports

| Import | Contents |
| --- | --- |
| `@vite-react-chrome-extension/plugin` | Default `chromeExtension()` plugin, `defineManifest`, `defineBackground`, `defineDynamicResource`, types and helpers. |
| `@vite-react-chrome-extension/plugin/client` | `defineContentScript` lifecycle API for opt-in content-script HMR. |
| `@vite-react-chrome-extension/plugin/doctor` | `diagnoseExtension`, `runDoctorCli` and report types. |

### Limits

- Chrome Manifest V3 only; Firefox is not supported.
- Manifest validation covers common fields and local references, not the full Chrome schema.
- Host permissions, `activeTab` and context-dependent permissions are not inferred.
- Runtime `registerContentScripts` registrations and already-injected content-script instances do not survive an extension reload or update.
- Extension pages do not get state-preserving HMR.
- SVG references in `manifest.icons` or `action.default_icon` produce a build warning because Chrome silently replaces them with a generated letter icon.

More details and examples: [documentation site](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/) and [repository README](https://github.com/wenqi42/vite-react-chrome-extension-template-plugin#readme).

## 简体中文

给已有的 Vite 项目加上 Chrome MV3 扩展构建。插件会发现页面入口、推导常用 API 权限，并将脚本源码路径改为产物路径，减少需要手写的 Manifest 配置。

完整指南和示例见在线文档站点：[wenqi42.github.io/vite-react-chrome-extension-template-plugin](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/)。

### 环境要求

- Node.js 18 或更高版本。
- Vite 5、6 或 7（peer dependency）。
- TypeScript 项目需要安装 `@types/chrome`，并在 `compilerOptions.types` 中加入 `chrome`。
- 默认启用 Tailwind CSS 4。需要安装 `tailwindcss` 和 `@tailwindcss/postcss`，或者设置 `tailwind: false`。

### 安装

```bash
pnpm add -D @vite-react-chrome-extension/plugin
pnpm add -D @types/chrome
pnpm add -D tailwindcss @tailwindcss/postcss   # 默认 Tailwind 配置
```

`pnpm add -D ...` 和 `yarn add -D ...` 同样可用。

### 快速开始

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import chromeExtension, { defineBackground } from '@vite-react-chrome-extension/plugin'

export default defineConfig({
  base: './',
  plugins: [
    react(),
    chromeExtension({
      manifest: {
        name: 'My Extension',
        version: '1.0.0',
      },
      background: defineBackground('src/background.ts'),
    }),
  ],
})
```

```json
// tsconfig.json
{
  "compilerOptions": {
    "types": ["chrome", "vite/client"]
  }
}
```

可以保留项目已有的框架插件，上面的 React 配置只是示例。如果 `src/background.ts` 调用了 `chrome.storage.local.get()`，构建时会自动补上 `storage`，无需在 `manifest.permissions` 中再写一次。

### 页面

`modules/<name>/index.html` 下的 HTML 页面会被自动发现：

| 文件 | Manifest 字段 |
| --- | --- |
| `modules/popup/index.html` | `action.default_popup` |
| `modules/options/index.html` | `options_ui.page` |
| `modules/sidepanel/index.html` | `side_panel.default_path` |
| `modules/devtools/index.html` | `devtools_page` |

可以用 `pages` 显式声明页面，用 `pageRoot` 修改约定目录，或用 `pages: false` 关闭自动发现。没有 popup 时，工具栏 action 仍然可以只声明标题或图标。

### Background 与 content script

background 源码入口会生成稳定的 service worker 路径：

```ts
chromeExtension({
  manifest: { name: 'My Extension', version: '1.0.0' },
  background: defineBackground('src/background.ts', { fileName: 'background.js' }),
})
```

`background: 'background.js'` 这样的字符串写法表示使用已有产物，或回退到 `public/background.js`。

Manifest 中声明的内容脚本默认编译为独立的 IIFE：

```ts
chromeExtension({
  manifest: {
    name: 'My Extension',
    version: '1.0.0',
    content_scripts: [{
      matches: ['https://example.com/*'],
      js: ['src/content.ts'],
      css: ['src/content.css'],
      run_at: 'document_idle',
    }],
  },
})
```

插件会把所有可解析的页面、background 和 content script 源码加入 Vite 构建，并把 Manifest 中的路径改写为实际产物。被引用的 CSS、静态资源和动态 chunk 会进入 `web_accessible_resources`。如果希望项目自己管理 content script 产物，设置 `contentScripts: { standalone: false }`。

插件从 `executeScript({ files })`、`insertCSS({ files })` 和 `registerContentScripts([{ js, css }])` 里收集静态路径，也支持 `browser.scripting.*`。脚本输出为 `scripts/<id>.js`，样式由 Vite 处理，两类引用都会改成对应的产物路径。

```ts
// background.ts
await chrome.scripting.registerContentScripts([{
  id: 'highlight',
  matches: ['https://example.com/*'],
  js: ['../scripts/highlight.ts'],
  css: ['../scripts/highlight.css'],
}])
```

无法静态解析的路径（跨模块变量、函数参数、模板字符串、运行时拼接）可以显式声明：

```ts
chromeExtension({
  contentScripts: { dynamic: ['modules/scripts/highlight.ts'] },
  // 或指定 id：{ dynamic: { highlight: 'modules/scripts/highlight.ts' } }
})
```

动态入口会记录在 `chrome-extension-dynamic-scripts.json` 并加入 `web_accessible_resources`，不会写入 `manifest.content_scripts`。匹配规则、host 权限和注册时机仍由用户代码维护；扩展 reload 或更新后需要重新注册。`defineDynamicResource()` 可以声明包含 `<dynamic_resource>` 占位符的 WAR 分组。

### 配置项

| 配置 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `manifest` | object、Promise 或 `(env) => manifest` | `{}` | 最终 Manifest 层，同时用于发现源码入口。 |
| `pages` | `Record<string, string>` 或 `false` | 自动发现 `modules/*/index.html` | 显式页面入口，或关闭自动发现。 |
| `pageRoot` | string | `'modules'` | 自动发现页面使用的目录。 |
| `popup` | string | — | `action.default_popup` 的快捷写法。 |
| `background` | string 或 `BackgroundBuildOptions` | — | 已有产物路径，或 `defineBackground()` 返回的源码入口。 |
| `contentScripts` | 数组，或 `{ standalone?: boolean; hmr?: boolean; dynamic?: string[] \| Record<string, string> }` | — | Manifest 内容脚本、构建选项和动态入口。 |
| `autoPermissions` | boolean | `true` | 使用 Babel AST 根据 Chrome API 调用推导权限。 |
| `tailwind` | boolean | `true` | 在 dev 和 build 中编译 Tailwind CSS 4。 |
| `assetFileNames` | string | 项目 `output.assetFileNames`，其次 `assets/css/[name][extname]` | 生成资源的 Rollup 命名规则。 |
| `liveReload` | boolean | dev 下为 `true` | 构建到暂存目录，成功后 reload 扩展。 |

`manifest` 是最终配置层：对象递归合并，数组整体替换，显式 `permissions` 与推导出的权限合并。`pages`、`popup`、`background` 和数组形式的 `contentScripts` 是快捷配置，会被显式 `manifest` 覆盖。

### 权限

权限通过 `chrome.*` 和 `browser.*` 的成员表达式做 AST 推导，不使用子串匹配。显式 `manifest.permissions` 会合并并去重。host 权限、`activeTab` 和依赖上下文的权限仍需手动配置。设置 `autoPermissions: false` 可完全关闭推导。未知 API namespace 只会告警，不会自动添加权限。

构建还会输出 `chrome-extension-diagnostics.json`，记录显式权限和参与构建模块的推导来源。

### 开发

`vite dev` 会先构建到暂存目录，成功后再发布到 Vite 的 `build.outDir`：

- 只改页面：刷新扩展页面。
- 改 background、content script、Manifest 或共享依赖：reload 扩展。
- 构建失败：保留上一次成功产物，不发送 reload。

普通 Vite 预览或 middleware 模式可以设置 `liveReload: false`。开发 Manifest 会临时加入 dev server 的 host 权限和 CSP `connect-src`；生产构建不包含开发 client、worker 或这些权限。

默认情况下，content script 更新后需要刷新匹配的宿主页面。原地更新需要显式开启：

```ts
// vite.config.ts
chromeExtension({ contentScripts: { hmr: true } })
```

```ts
// src/content.ts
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

相同 ID 更新时，旧实例会先清理，再挂载新实例。显式写入 `data` 的值会跨挂载保留；监听器、定时器和 UI 需要通过 `signal` 或清理函数释放。content script 的模块图包含 React 时，React Fast Refresh 会自动启用并保留组件内部 state。其他框架没有 Fast Refresh；扩展页面仍然走完整 reload，不保留页面状态。

### Doctor

包内提供 `chrome-extension-doctor` 命令：

```bash
pnpm exec chrome-extension-doctor --dist dist --json
pnpm exec chrome-extension-doctor --root . --dist dist
pnpm exec chrome-extension-doctor --dev-url http://localhost:5173
pnpm exec chrome-extension-doctor --cdp http://localhost:9222 --extension-id <id>
```

用于检查常见 Manifest V3 字段、CSP 和本地资源引用、权限来源和开发状态。存在 error 时退出码非零。静态和开发检查需要 Node.js 18+；CDP 诊断需要 Node.js 22+。skipped 检查不代表对应 Chrome 运行时场景已通过。Doctor 不是完整的 Manifest schema 校验器，也不会修改项目或 Chrome 配置。

### 导入路径

| 导入 | 内容 |
| --- | --- |
| `@vite-react-chrome-extension/plugin` | 默认导出的 `chromeExtension()`、`defineManifest`、`defineBackground`、`defineDynamicResource`、类型和辅助函数。 |
| `@vite-react-chrome-extension/plugin/client` | content script HMR 使用的 `defineContentScript` 生命周期 API。 |
| `@vite-react-chrome-extension/plugin/doctor` | `diagnoseExtension`、`runDoctorCli` 和报告类型。 |

### 边界

- 仅支持 Chrome Manifest V3，不支持 Firefox。
- Manifest 校验覆盖常见字段和本地引用，不是完整的 Chrome schema 校验。
- host 权限、`activeTab` 和依赖上下文的权限不会自动推导。
- 扩展 reload 或更新后，运行时 `registerContentScripts` 注册和已经注入的 content script 实例不会被保留。
- 扩展页面不支持保留状态的 HMR。
- `manifest.icons` 或 `action.default_icon` 引用 `.svg` 时会产生构建 warning，因为 Chrome 会静默替换为生成的字母图标。

更多说明和示例见[在线文档站点](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/)和[仓库 README](https://github.com/wenqi42/vite-react-chrome-extension-template-plugin#readme)。
