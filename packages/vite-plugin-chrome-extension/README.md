# @vite-react-chrome-extension/plugin

**Write less manifest.**

Build Chrome MV3 extensions in an existing Vite project. The plugin discovers page entries, infers common API permissions and rewrites script paths to point to the built files.

[See what the build writes](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/en/features/#manifest) · [Reader mode example](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/en/guide/#install) · [Trace a permission](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/en/guide/#permissions) · [Content script HMR](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/en/guide/#content-hmr)

[English](#english) · [简体中文](#简体中文)

## English

**[Upgrading to v0.2.0](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/en/guide/#upgrade-0-2)** · Move any top-level `contentScripts` array into `manifest.content_scripts`. An empty list enables directory discovery. Review `modules/contentScripts/` before building.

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

### Icons

Put PNG icons in an `icon/` folder inside Vite's `public/` directory and name them `icon-<size>.png`, for example `public/icon/icon-16.png`, `icon-32.png`, `icon-48.png` and `icon-128.png`. The build writes paths such as `icon/icon-16.png` to `icons`, and to `action.default_icon` when the Manifest has an `action`. It never adds an `action` only for icons. If you write `icons` or `action.default_icon` yourself, that field is emitted exactly as written. Icon discovery is skipped when `publicDir` is `false`.

### Background and content scripts

A background source entry is built with a stable service-worker path:

```ts
chromeExtension({
  manifest: { name: 'My Extension', version: '1.0.0' },
  background: defineBackground('src/background.ts', { fileName: 'background.js' }),
})
```

A string such as `background: 'background.js'` points at an existing output or a `public/background.js` fallback.

Put JS, TS and CSS in `modules/contentScripts/` for automatic injection on HTTP and HTTPS sites. The scan includes nested directories. Imported helpers, lazy modules and runtime injections do not become extra static entries. Loose files such as images and audio keep their project-relative paths and join `web_accessible_resources`. Only store files here that matching sites may access.

Set `allResourceMatch: ['https://example.com/*']` to override matches on all static entries and site-based resource groups, including handwritten ones. Extension-only groups keep their `extension_ids`. Omit the option or pass `[]` to keep individual rules. It never grants host permissions.

Move the legacy `contentScripts` array to `manifest.content_scripts`. A non-empty list selects just those entries and their dependencies. An empty or omitted list enables scanning. Write ESM in source. Chrome injects a classic entry, so the plugin emits a standalone IIFE by default. `defineBackground()` sets the worker's `type` to `module`. Use static imports there. Doctor reports `SERVICE_WORKER_DYNAMIC_IMPORT` for `import()` in the worker graph.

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

The plugin adds every resolvable page, background and content-script source file to the Vite build and rewrites the Manifest references to the emitted files. CSS imported by a content script, including CSS imported by its static dependencies, is appended to that entry's `content_scripts[].css` after the declared stylesheets, so Chrome injects it into the page. These styles apply to the whole page. To isolate them, import the stylesheet with `?inline` and attach it to a shadow root. Use `contentScripts: { standalone: false }` when the project should own content-script output.

Content scripts can import images, use `url()` background images in their CSS and load modules with `import()`. In the default ISOLATED world, `import.meta.url` becomes `chrome.runtime.getURL()` of the original chunk, injected stylesheets point local `url()` values at `chrome-extension://__MSG_@@extension_id__/`, and lazily loaded modules load from the extension. Those files, the static imports of lazily loaded modules and their CSS join `web_accessible_resources` with the content script's match patterns. Images under `build.assetsInlineLimit` (4 KB by default) stay inlined as `data:` URLs, as in any Vite build. Image URLs in JavaScript and the CSS of lazily loaded modules need `base: './'`, and the build warns when an absolute `base` would make a content script resolve them against the web page. Background images in injected stylesheets do not depend on `base`. In the MAIN world, which has no `chrome.runtime`, `import()` works, but Chrome cannot run a content script file that imports an image above the inline limit, and CSS imported by lazily loaded modules is not applied. The build warns about both. A lazily loaded module that shares a module with the content script is folded into the content script file and still runs only when `import()` is called, so the shared module keeps a single instance.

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

Dynamic entries are listed in `chrome-extension-dynamic-scripts.json` and join `web_accessible_resources`. They stay out of `manifest.content_scripts`. Your code controls matches, host permissions and registration timing. Use `insertCSS()` alongside `executeScript()` or pass `css` when registering a script. Use `defineDynamicResource()` for a WAR group containing the `<dynamic_resource>` placeholder.

### Options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `manifest` | object, Promise or `(env) => manifest` | `{}` | Final Manifest layer and source-entry discovery input. |
| `pages` | `Record<string, string>` or `false` | discovered `modules/*/index.html` | Explicit HTML page entries, or disable discovery. |
| `pageRoot` | string | `'modules'` | HTML page discovery only. The content script directory stays at `modules/contentScripts/`. |
| `popup` | string | — | Shortcut for `action.default_popup`. |
| `background` | string or `BackgroundBuildOptions` | — | Existing output path or a source entry from `defineBackground()`. |
| `contentScripts` | `{ standalone?: boolean; hmr?: boolean; dynamic?: true \| string[] \| Record<string, string> }` | — | Build settings only. `dynamic: true` keeps automatic collection. A list or map adds runtime entries. |
| `allResourceMatch` | `string[]` | `[]` | Override site matches for static scripts and web-accessible resources. |
| `autoPermissions` | boolean | `true` | Infer permissions from API references and add `sidePanel` for `manifest.side_panel`. |
| `tailwind` | boolean | `true` | Compile Tailwind CSS 4 in dev and build. |
| `assetFileNames` | string | project `output.assetFileNames`, then `assets/css/[name][extname]` | Rollup asset naming for generated assets. |
| `liveReload` | boolean | `true` in dev | Build to a staging directory and reload the extension after successful writes. |

`manifest` overrides `pages`, `popup` and `background`. Objects merge recursively, arrays replace and explicit `permissions` merge with inferred permissions. A non-empty `allResourceMatch` applies last.

### Permissions

Permissions are inferred from `chrome.*` and `browser.*` member expressions, not substring matching. A Manifest with `side_panel`, including a discovered `modules/sidepanel/index.html`, also gets `sidePanel`. Explicit `manifest.permissions` are merged and deduplicated. Host permissions, `activeTab` and context-dependent permissions remain manual. Set `autoPermissions: false` for complete manual control. Unknown API namespaces only warn and never add a permission.

Builds also emit `chrome-extension-diagnostics.json` with explicit permissions and inference sources from the modules that participated in the build. A permission required by a Manifest field lists the field in `api`, for example `{ "file": "modules/sidepanel/index.html", "api": "manifest.side_panel" }`.

### Development

`vite dev` builds the extension into Vite's `build.outDir` through a staging directory and publishes only after a successful build:

- Page-only edits refresh extension pages.
- Background, content-script, Manifest or shared dependency edits reload the extension.
- Failed builds keep the last successful output and send no reload.

Set `liveReload: false` for ordinary Vite preview or middleware mode. The development Manifest temporarily adds the dev-server host permission and CSP `connect-src`; production output contains none of the development client, worker or permissions.

By default, refresh the matching page after editing a content script. With HMR enabled, the plugin reserves `chrome-extension-hmr/<index>/` in the development output for each managed entry. Only sites matching that entry can fetch its hot-update files. Production builds omit those directories.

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

It checks common Manifest V3 fields, CSP and local resource references, permission provenance and development status. It reports `CONTENT_SCRIPT_MODULE_SYNTAX` when a content script cannot run as a classic script, and warns with `WAR_MATCH_PATH` when a `web_accessible_resources` match pattern has a path other than `/*`, which Chrome currently rejects. Errors produce a nonzero exit code. Static and development checks need Node.js 18+; CDP diagnostics need Node.js 22+. Skipped checks are not proof that the corresponding Chrome runtime scenario passed. Doctor is not a complete Chrome Manifest schema validator and never modifies the project or Chrome settings.

### Imports

The plugin uses esbuild to bundle standalone content scripts. The entry runs synchronously. Independent modules keep native `import()`, while a lazy module that shares a dependency with the entry runs inside the same bundle on first use. If you call the low-level `makeStandaloneContentChunk()` helper directly, use `await` to read its output. Vite handles this automatically.

| Import | Contents |
| --- | --- |
| `@vite-react-chrome-extension/plugin` | Default `chromeExtension()` plugin, `defineManifest`, `defineBackground`, `defineDynamicResource`, types and helpers. |
| `@vite-react-chrome-extension/plugin/client` | `defineContentScript` lifecycle API for opt-in content-script HMR. |
| `@vite-react-chrome-extension/plugin/doctor` | `diagnoseExtension`, `runDoctorCli` and report types. |

### Limits

- Chrome Manifest V3 only; Firefox is not supported.
- Manifest validation covers common fields and local references, not the full Chrome schema.
- Host permissions, `activeTab` and context-dependent permissions are not inferred.
- After reloading or updating the extension, use `chrome.scripting.getRegisteredContentScripts()` to check existing IDs and register missing ones. Refresh open host pages to run the updated scripts.
- Extension pages do not get state-preserving HMR.
- SVG references in `manifest.icons` or `action.default_icon` produce a build warning because Chrome silently replaces them with a generated letter icon.

More details and examples: [documentation site](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/) and [repository README](https://github.com/wenqi42/vite-react-chrome-extension-template-plugin#readme).

## 简体中文

给已有的 Vite 项目加上 Chrome MV3 扩展构建。插件会发现页面入口、推导常用 API 权限，并将脚本源码路径改为产物路径，减少需要手写的 Manifest 配置。

完整指南和示例见在线文档站点：[wenqi42.github.io/vite-react-chrome-extension-template-plugin](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/)。

**[升级到 v0.2.0](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/guide/#upgrade-0-2)** · 请把顶层 `contentScripts` 数组移到 `manifest.content_scripts`。空数组会开启目录扫描，构建前请检查 `modules/contentScripts/` 里的文件。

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

### 图标

把 PNG 图标放在 Vite `public/` 下的 `icon/` 目录，按 `icon-<尺寸>.png` 命名，例如 `public/icon/icon-16.png`、`icon-32.png`、`icon-48.png`、`icon-128.png`。构建会把 `icon/icon-16.png` 这样的路径写进 `icons`，Manifest 有 `action` 时也写进 `action.default_icon`，但不会为了图标新建 `action`。只要手写了 `icons` 或 `action.default_icon`，对应字段就完全按手写的值输出。`publicDir` 为 `false` 时不读取图标。

### Background 与 content script

background 源码入口会生成稳定的 service worker 路径：

```ts
chromeExtension({
  manifest: { name: 'My Extension', version: '1.0.0' },
  background: defineBackground('src/background.ts', { fileName: 'background.js' }),
})
```

`background: 'background.js'` 这样的字符串写法表示使用已有产物，或回退到 `public/background.js`。

把 JS、TS 和 CSS 放进 `modules/contentScripts/`，插件会递归查找入口，默认匹配 HTTP 和 HTTPS。被导入的辅助模块、懒加载模块和运行时注入的脚本不会再独立静态注入。独立图片、音频等文件按项目相对路径复制并加入 `web_accessible_resources`，请只放允许匹配网站访问的文件。

设置 `allResourceMatch: ['https://example.com/*']` 可覆盖所有静态脚本和网站资源分组的 `matches`，包括手写规则。只授权给 `extension_ids` 的分组保持不变。省略或传 `[]` 则沿用具体配置。这个选项不授予主机权限。

请将旧版 `contentScripts` 数组移到 `manifest.content_scripts`。非空列表只构建列出的入口及其依赖，空数组或省略时扫描目录。源码使用 ESM，Chrome 注入经典脚本，默认产物是独立 IIFE。`defineBackground()` 会给 worker 写入 `type: 'module'`。worker 使用静态导入，出现 `import()` 时 Doctor 会报 `SERVICE_WORKER_DYNAMIC_IMPORT`。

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

插件会把所有可解析的页面、background 和 content script 源码加入 Vite 构建，并把 Manifest 中的路径改写为实际产物。内容脚本及其静态依赖 `import` 的 CSS 会追加到该条目的 `content_scripts[].css`，排在手写样式之后，由 Chrome 注入页面。这些样式作用于整个网页，需要隔离时用 `?inline` 导入，再挂到 Shadow DOM 里。如果希望项目自己管理 content script 产物，设置 `contentScripts: { standalone: false }`。

内容脚本可以引入图片、在 CSS 里写 `url()` 背景图，也可以用 `import()` 加载模块。在默认的 ISOLATED world 里，`import.meta.url` 换成原 chunk 的 `chrome.runtime.getURL()`，注入样式里的本地 `url()` 改为 `chrome-extension://__MSG_@@extension_id__/` 开头，懒加载模块从扩展加载。这些文件、懒加载模块的静态依赖和它们的 CSS 会按该内容脚本的匹配规则加入 `web_accessible_resources`。小于 `build.assetsInlineLimit`（默认 4 KB）的图片和普通 Vite 项目一样内联成 `data:` 地址。JS 里的图片地址和懒加载模块的 CSS 需要 `base: './'`，`base` 为绝对路径会让内容脚本按网页解析这些地址，构建会给出警告。注入样式里的背景图不受 `base` 影响。MAIN world 没有 `chrome.runtime`，`import()` 可以用，但内容脚本文件引入超过内联上限的图片时 Chrome 无法运行这个脚本，懒加载模块导入的 CSS 也不会生效，构建会对这两种情况给出警告。和内容脚本共用模块的懒加载模块会并进内容脚本文件，调用 `import()` 时才执行，共用的模块只有一个实例。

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

动态入口会记录在 `chrome-extension-dynamic-scripts.json` 并加入 `web_accessible_resources`，不会写入 `manifest.content_scripts`。匹配规则、主机权限和注册时机由你的代码决定。使用 `executeScript()` 时请用 `insertCSS()` 注入样式，或在注册脚本时传入 `css`。`defineDynamicResource()` 可以声明包含 `<dynamic_resource>` 占位符的 WAR 分组。

### 配置项

| 配置 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `manifest` | object、Promise 或 `(env) => manifest` | `{}` | 最终 Manifest 层，同时用于发现源码入口。 |
| `pages` | `Record<string, string>` 或 `false` | 自动发现 `modules/*/index.html` | 显式页面入口，或关闭自动发现。 |
| `pageRoot` | string | `'modules'` | 只影响 HTML 页面发现。内容脚本目录固定为 `modules/contentScripts/`。 |
| `popup` | string | — | `action.default_popup` 的快捷写法。 |
| `background` | string 或 `BackgroundBuildOptions` | — | 已有产物路径，或 `defineBackground()` 返回的源码入口。 |
| `contentScripts` | `{ standalone?: boolean; hmr?: boolean; dynamic?: true \| string[] \| Record<string, string> }` | — | 只接受构建选项。`dynamic: true` 沿用默认自动收集，数组或对象用于补充运行时入口。 |
| `allResourceMatch` | `string[]` | `[]` | 统一覆盖静态脚本和网页可访问资源的网站匹配范围。 |
| `autoPermissions` | boolean | `true` | 根据 API 引用推导权限，声明 `manifest.side_panel` 时补上 `sidePanel`。 |
| `tailwind` | boolean | `true` | 在 dev 和 build 中编译 Tailwind CSS 4。 |
| `assetFileNames` | string | 项目 `output.assetFileNames`，其次 `assets/css/[name][extname]` | 生成资源的 Rollup 命名规则。 |
| `liveReload` | boolean | dev 下为 `true` | 构建到暂存目录，成功后 reload 扩展。 |

`manifest` 覆盖 `pages`、`popup` 和 `background`。对象递归合并，数组整体替换，显式 `permissions` 与推导出的权限合并。非空 `allResourceMatch` 最后生效。

### 权限

权限通过 `chrome.*` 和 `browser.*` 的成员表达式做 AST 推导，不使用子串匹配。Manifest 声明了 `side_panel`（包括自动发现的 `modules/sidepanel/index.html`）时，还会补上 `sidePanel`。显式 `manifest.permissions` 会合并并去重。host 权限、`activeTab` 和依赖上下文的权限仍需手动配置。设置 `autoPermissions: false` 可完全关闭推导。未知 API namespace 只会告警，不会自动添加权限。

构建还会输出 `chrome-extension-diagnostics.json`，记录显式权限和参与构建模块的推导来源。由 Manifest 字段带来的权限，`api` 记录对应字段，例如 `{ "file": "modules/sidepanel/index.html", "api": "manifest.side_panel" }`。

### 开发

`vite dev` 会先构建到暂存目录，成功后再发布到 Vite 的 `build.outDir`：

- 只改页面：刷新扩展页面。
- 改 background、content script、Manifest 或共享依赖：reload 扩展。
- 构建失败：保留上一次成功产物，不发送 reload。

普通 Vite 预览或 middleware 模式可以设置 `liveReload: false`。开发 Manifest 会临时加入 dev server 的 host 权限和 CSP `connect-src`；生产构建不包含开发 client、worker 或这些权限。

默认情况下，修改内容脚本后需要刷新匹配的网页。显式开启 HMR 后，开发构建会为每个支持热更新的条目保留 `chrome-extension-hmr/<序号>/`，其中的文件只开放给该条目匹配的网站。生产构建不生成这些目录。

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

用于检查常见 Manifest V3 字段、CSP 和本地资源引用、权限来源和开发状态。内容脚本无法按经典脚本运行时报告 `CONTENT_SCRIPT_MODULE_SYNTAX`，`web_accessible_resources` 匹配规则的路径不是 `/*` 时给出 `WAR_MATCH_PATH` 警告，因为 Chrome 目前会拒绝这样的规则。存在 error 时退出码非零。静态和开发检查需要 Node.js 18+；CDP 诊断需要 Node.js 22+。skipped 检查不代表对应 Chrome 运行时场景已通过。Doctor 不是完整的 Manifest schema 校验器，也不会修改项目或 Chrome 配置。

### 导入路径

插件使用 esbuild 打包独立内容脚本。入口同步执行，独立的懒加载模块保留原生 `import()`。与入口共享依赖的懒加载模块会打进入口文件，首次调用时才初始化。直接调用底层辅助函数 `makeStandaloneContentChunk()` 时需要用 `await` 读取结果。常规 Vite 配置无需修改。

| 导入 | 内容 |
| --- | --- |
| `@vite-react-chrome-extension/plugin` | 默认导出的 `chromeExtension()`、`defineManifest`、`defineBackground`、`defineDynamicResource`、类型和辅助函数。 |
| `@vite-react-chrome-extension/plugin/client` | content script HMR 使用的 `defineContentScript` 生命周期 API。 |
| `@vite-react-chrome-extension/plugin/doctor` | `diagnoseExtension`、`runDoctorCli` 和报告类型。 |

### 边界

- 仅支持 Chrome Manifest V3，不支持 Firefox。
- Manifest 校验覆盖常见字段和本地引用，不是完整的 Chrome schema 校验。
- host 权限、`activeTab` 和依赖上下文的权限不会自动推导。
- 重载或更新扩展后，先用 `chrome.scripting.getRegisteredContentScripts()` 查询已有 ID，再补齐缺失的注册。刷新已打开的宿主页面，让新版脚本生效。
- 扩展页面不支持保留状态的 HMR。
- `manifest.icons` 或 `action.default_icon` 引用 `.svg` 时会产生构建 warning，因为 Chrome 会静默替换为生成的字母图标。

更多说明和示例见[在线文档站点](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/)和[仓库 README](https://github.com/wenqi42/vite-react-chrome-extension-template-plugin#readme)。
