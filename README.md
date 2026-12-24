# Vite React Chrome Extension

**English** · [简体中文](https://github.com/wenqi42/vite-react-chrome-extension-template-plugin/blob/master/README.zh-CN.md)

[![plugin](https://img.shields.io/npm/v/@vite-react-chrome-extension/plugin?label=plugin&style=flat-square&color=0ea5e9)](https://www.npmjs.com/package/@vite-react-chrome-extension/plugin)
[![template](https://img.shields.io/npm/v/@vite-react-chrome-extension/template?label=template&style=flat-square&color=0ea5e9)](https://www.npmjs.com/package/@vite-react-chrome-extension/template)
[![skills](https://img.shields.io/npm/v/@vite-react-chrome-extension/skills?label=skills&style=flat-square&color=8b5cf6)](https://www.npmjs.com/package/@vite-react-chrome-extension/skills)
[![CI](https://github.com/wenqi42/vite-react-chrome-extension-template-plugin/actions/workflows/acceptance.yml/badge.svg?branch=master)](https://github.com/wenqi42/vite-react-chrome-extension-template-plugin/actions/workflows/acceptance.yml)
[![Vite](https://img.shields.io/badge/Vite-5%20%7C%206%20%7C%207-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-22c55e?style=flat-square)](https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3)

**Write less manifest.** Spend the time on features.

A Vite 5 / 6 / 7 toolkit for Chrome MV3 extensions: automatic page discovery, permission inference from `chrome.*` calls, and script path rewriting. Ships with a React + TypeScript template, content-script HMR, Doctor diagnostics, and Agent Skills for coding assistants.

[![Quick start](https://img.shields.io/badge/Quick%20start-0ea5e9?style=for-the-badge&logo=vite&logoColor=white)](#quick-start)
[![Add to existing Vite](https://img.shields.io/badge/Add%20to%20existing%20Vite-1e293b?style=for-the-badge)](#add-it-to-an-existing-vite-project)
[![AI agent skills](https://img.shields.io/badge/AI%20agent%20skills-8b5cf6?style=for-the-badge)](packages/skills/README.md)

[![Animated demo: Write less manifest — code and folders become a Chrome MV3 extension](site/public/hero-demo.gif)](site/public/hero-demo.mp4)

**Already have a Vite project?** Use your existing `index.html` as the extension popup and keep your folders, components and framework plugins. [Add it to your project →](#add-it-to-an-existing-vite-project)

[Docs and guides](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/en/) · [Examples](examples/README.md) · [v0.2 release notes](docs/releases/v0.2.0.md)

## The build writes more than manifest.json

| You write | The build fills in |
| --- | --- |
| Page folders under `modules/` | `action`, `options_ui`, `side_panel`, `devtools_page` |
| `chrome.storage.local` | `permissions: ["storage"]` |
| `chrome.scripting.executeScript({ files: ['./reader.ts'] })` | Compiles `reader.ts` and rewrites the reference to the emitted path |

`pnpm run doctor` shows permission provenance and missing resources. Add `--cdp` to inspect worker / page errors from a loaded extension.

**Pages follow files. Permissions follow calls. Scripts follow references.** When you need precision, `manifest` remains the final layer; explicit permissions merge with inferred ones, and host permissions, `activeTab` and `nativeMessaging` still stay explicit.

> **Where CRXJS fits:** [CRXJS](https://github.com/crxjs/chrome-extension-tools) is the mature, manifest-first route; this project bets on folders and code driving more of the manifest, with permission provenance, diagnostics and Agent Skills on the main path. If you want a well-established, manifest-driven setup, CRXJS remains a strong choice. If you want to write less manifest and let the build infer, this project is for you.

[See the full field reference and examples →](#what-the-build-writes-for-you)

## Quick start

```bash
pnpm dlx @vite-react-chrome-extension/template create my-extension
cd my-extension
pnpm install
pnpm run dev
```

Choose your tools and styles at the prompts. After the first build, open `chrome://extensions`, enable Developer mode and select **Load unpacked**. Choose `my-extension/dist`. Replace `Vite + React + Chrome` in `modules/popup/index.tsx` with your project name, save and reopen the popup.

<img src="site/public/popup-en.png" alt="The edited my-extension popup with the extension ready message and a link to the extension docs" width="360">

Before publishing, stop the dev server and check a fresh production build.

```bash
pnpm run build
pnpm run doctor
```

If a pnpm project reports implicit `any` for `chunk` or `asset` in `vite.config.ts`, try `pnpm exec tsc --noEmit --preserveSymlinks false`. If that passes, set `compilerOptions.preserveSymlinks` to `false` in `tsconfig.json` and rebuild.

## Built for AI agents

Manifest fields should not be guessed. Give the assistant a skill that knows the rules.

The repository ships two Agent Skills you can hand to a coding assistant:

- `chrome-extension-create` — create a project, choose tooling, and check the generated result.
- `chrome-extension-plugin` — add the plugin to an existing Vite project, configure pages, permissions and scripts, and diagnose builds.

```bash
pnpm add -D @vite-react-chrome-extension/skills
```

Copy `node_modules/@vite-react-chrome-extension/skills/chrome-extension-plugin` into your assistant's skills directory, or point it at the `SKILL.md` directly:

```text
Read node_modules/@vite-react-chrome-extension/skills/chrome-extension-plugin/SKILL.md
and follow it to add @vite-react-chrome-extension/plugin to this project.
```

Keep the skills version aligned with plugin and template. [Full guide →](packages/skills/README.md)

## What the build writes for you

This popup saves a setting with `chrome.storage.local`. Its Vite config has no `manifest` option.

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

The build produces this `dist/manifest.json`.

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

`default_popup` comes from `modules/popup/index.html` and `storage` comes from `chrome.storage.local`. As you add pages and scripts, the build also fills in these fields.

| Manifest field | Filled in from |
| --- | --- |
| `action.default_popup`, `options_ui`, `side_panel`, `devtools_page` | `index.html` files under `modules/`. Delete `modules/options` and `options_ui` disappears |
| `icons`, `action.default_icon` | Files such as `icon-16.png` and `icon-128.png` in `public/icon/`. `default_icon` is only added when the extension has an `action` |
| `background` | The worker source passed to `defineBackground('src/background.ts')` |
| `permissions` | `chrome.*` API calls in your code. For example, `chrome.scripting` adds `scripting`. A side panel page adds `sidePanel` |
| `js` and `css` in `content_scripts` | Entries in `modules/contentScripts/` or an explicit list in `manifest.content_scripts`. The build appends imported CSS after any declared stylesheets |
| `web_accessible_resources` | Files your content scripts request from the extension at runtime, such as imported images, background images in their CSS, and modules that `import()` loads as separate files together with their dependencies |

Set the extension name, version and host permissions in `manifest`. Declare `activeTab` and `nativeMessaging` yourself. Explicit permissions merge with inferred ones. Doctor can [show where each permission came from](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/en/guide/#permissions).

Static scripts default to all HTTP and HTTPS sites. Use `allResourceMatch` for one shared scope or `manifest.content_scripts` for separate rules. [Check the matching rules](#where-to-put-content-scripts) before shipping.

The starter generates a React and TypeScript project. The standalone plugin works with other frameworks and Vite 5, 6 or 7. It targets Chrome Manifest V3. There is no Firefox target, and extension page reloads reset page state.

## Template

The CLI accepts these options:

```text
create [directory]
--eslint | --no-eslint
--prettier | --no-prettier
--tailwind | --no-tailwind
--css | --less | --sass
```

ESLint, Prettier, Tailwind CSS and the stylesheet preprocessor are independent choices. The CLI never overwrites a non-empty directory; cancelled input, invalid names, unknown options and conflicting choices fail immediately.

The generated project provides:

- four self-contained page modules — `modules/popup`, `modules/options`, `modules/sidepanel`, `modules/devtools` — each with its own `index.html`, `index.tsx` and stylesheet;
- `modules/background/background.ts`;
- `public/_locales/en/messages.json` and `public/_locales/zh_CN/messages.json`; the Manifest uses `default_locale: 'en'` with `__MSG_extName__` / `__MSG_extDescription__`, and the CLI writes the project name into both catalogs;
- Tailwind CSS 4 (`--no-tailwind` ships a plain stylesheet and removes `tailwindcss` and `@tailwindcss/postcss` from the dependencies);
- `@types/chrome`;
- `pnpm-workspace.yaml` pre-approves esbuild's install script so `pnpm install` works on pnpm 12+;
- `pnpm run dev`, `pnpm run build`, `pnpm run typecheck` and `pnpm run doctor`. In an existing project, use `pnpm exec chrome-extension-doctor --dist dist --json`.

The stylesheet choice applies to all four page modules, and page stylesheets are named after their module (`assets/css/popup.css` and so on). Delete a module directory to drop that entry from the Manifest. See [template modules and i18n](docs/features/case-20-template-modules-and-i18n.md).

## Add it to an existing Vite project

### Use an existing page as the popup

Suppose you built a counter with Vite and React. Your root `index.html` loads `src/main.tsx`. Install the plugin in that project and leave both files in place.

```bash
pnpm add -D @vite-react-chrome-extension/plugin @types/chrome
```

Add `chromeExtension()` alongside `react()` and your other plugins in `vite.config.ts`. This example sets `tailwind: false` to keep your existing CSS setup.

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

Run `pnpm exec vite build`. At `chrome://extensions`, enable Developer mode, click **Load unpacked** and select `dist`. Click the extension icon to open your counter. The plugin writes `"action": { "default_popup": "index.html" }` to `dist/manifest.json`.

An explicit `pages` map replaces directory discovery. Include your options page in the map if you need one. To [inject a script from the popup](#dynamic-content-scripts), pass `files: ['./reader.ts']` directly to `chrome.scripting.executeScript()`. The plugin builds the script and rewrites the path.

### Start reader mode on a toolbar click

This example gives the toolbar icon a different job. Remove the popup so the worker receives `chrome.action.onClicked`. The configuration below sets `pages: false` to disable page discovery.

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

This config matches the click-to-inject example in [Dynamic content scripts](#dynamic-content-scripts).

The plugin discovers `modules/*/index.html` by default:

| Entry | Manifest field |
| --- | --- |
| `modules/popup/index.html` | `action.default_popup` |
| `modules/options/index.html` | `options_ui.page` |
| `modules/sidepanel/index.html` | `side_panel.default_path` |
| `modules/devtools/index.html` | `devtools_page` |
| `modules/contentScripts/**` | Content scripts, injected styles and web-accessible resources |

Pass an object to `pages` for explicit entries, `pageRoot` for a different convention directory, or `pages: false` to disable discovery.

Put extension icons in an `icon/` folder inside Vite's `public/` directory and name them `icon-<size>.png`, for example `public/icon/icon-16.png`, `icon-32.png`, `icon-48.png` and `icon-128.png`. The build writes paths such as `icon/icon-16.png` to `icons`, and to `action.default_icon` when the Manifest has an `action`. It never adds an `action` only for icons. If you write `icons` or `action.default_icon` yourself, that field is emitted exactly as written. Icon discovery is skipped when `publicDir` is `false`.

Without a popup entry, `action` can declare only a title or icon. A side panel project can call `chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })` in its background worker to open the panel from the toolbar action. If the project has an automatically discovered popup page, remove that entry or adjust `pages`.

## Where to put content scripts

To add a reading button to a documentation site, put `reader.ts`, `reader.css` and `icons/read.png` in `modules/contentScripts/` and set the site once.

```ts
chromeExtension({ allResourceMatch: ['https://docs.example.com/*'] })
```

The plugin scans this directory recursively for JS, TS and CSS entries and writes the output paths to `content_scripts[].js` and `css`. Imported helpers, lazy modules and runtime injections do not run as extra static entries. Images, audio and other loose files keep their project-relative paths, so you can use `chrome.runtime.getURL('modules/contentScripts/icons/read.png')`. Entries and loose files join `web_accessible_resources`. Only put files here that matching sites may access.

For different scripts on different sites, list the entries in `manifest.content_scripts`. A non-empty list disables directory scanning. Imports and `import()` dependencies are still collected. Omitting the list or passing `[]` enables scanning. Move any old top-level `contentScripts: [...]` array to `manifest.content_scripts`.

**Match priority**　A non-empty `allResourceMatch` overrides `matches` on static scripts and every site-based resource group, including handwritten rules. Groups restricted to `extension_ids` alone stay unchanged. Omit the option or pass `[]` to keep individual rules. Static scripts and generated groups default to `http://*/*` and `https://*/*`. The option leaves `host_permissions` and runtime registration calls alone.

## Plugin API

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

- `manifest`: the final Manifest layer; accepts an object, a Promise or a Vite env factory.
- `background`: a string keeps a stable output path; `defineBackground()` adds a TS/JS source entry to the build.
- `contentScripts` accepts build settings only. Content scripts default to standalone IIFEs. Set `standalone: false` to manage output yourself. `dynamic: true` keeps automatic collection enabled, and an array or object adds runtime injection entries.
- `contentScripts: { hmr: true }`: enables in-place content-script updates together with the lifecycle API from `@vite-react-chrome-extension/plugin/client`, described below.
- `autoPermissions`: on by default, analyses `chrome.*` / `browser.*` with Babel AST; `false` turns inference off completely.
- `tailwind`: enables Tailwind CSS 4 by default. `@tailwindcss/postcss` is an optional peer dependency the project installs; when it is missing and Tailwind is not disabled, the build fails. Set it to `false` when the project already has its own PostCSS configuration.
- `assetFileNames`: overrides Rollup asset naming; when unset the project's `output.assetFileNames` is kept, and `assets/css/[name][extname]` is used only when the project sets neither.
- `liveReload`: on by default and only active for `vite dev`; `false` keeps ordinary Vite preview.
- `defineDynamicResource()`: declares a WAR group containing `<dynamic_resource>`.

The plugin adds resolvable background, content-script and page source entries from the Manifest to the Vite inputs and writes the real file names back at emit time. CSS imported by a content script, including CSS imported by its static dependencies, is appended to that entry's `content_scripts[].css` after the declared stylesheets, so Chrome injects it into the page. These styles apply to the whole page. To isolate them, import the stylesheet with `?inline` and attach it to a shadow root.

### Images and `import()` in content scripts

Write static ESM imports in your source. The plugin builds a classic entry for Chrome to inject. `type: 'module'` belongs on the background worker and is the default with `defineBackground()`. Workers can use static imports. Doctor reports `SERVICE_WORKER_DYNAMIC_IMPORT` for `import()` in the worker or its static dependencies.

Content scripts can `import` images, use `url()` background images in their CSS and load modules on demand with `import()`. The build points these URLs at the files inside the extension and adds the files to `web_accessible_resources`, in a group that uses the content script's match patterns. As in any Vite build, images under `build.assetsInlineLimit` (4 KB by default) stay inlined as `data:` URLs.

```ts
import logo from './logo.png'

image.src = logo // chrome-extension://<extension id>/assets/...
button.onclick = async () => (await import('./reader')).open()
```

The click handler is ready as soon as Chrome injects the script. `reader` initializes on the first click. Whether it loads as a separate file depends on what it shares with the entry.

| What `reader` imports | What happens on the first click |
| --- | --- |
| No static dependencies shared with the entry | Chrome loads a separate ES module from the extension. The plugin lists it and its dependencies in `web_accessible_resources`. |
| Both `reader` and the entry import `store.ts` | The entry file already contains `reader`. It runs on click and sees the changes the entry made to the same store. |

- Image URLs in JavaScript and the CSS of lazily loaded modules need `base: './'`, which the template already sets. With an absolute `base`, they resolve against the web page and the build prints a warning. Background images in injected stylesheets do not depend on `base`.
- In the ISOLATED world, CSS imported by a lazily loaded module is added to the page with a `<link>`.
- The MAIN world has no `chrome.runtime`. There, `import()` works, and so do images imported by lazily loaded modules that stay separate files. Chrome cannot run a content script file that imports an image above the inline limit, directly or through a lazily loaded module folded into it, and CSS imported by lazily loaded modules is not applied. The build warns about both and Doctor reports the first.
- Scripts injected with `chrome.scripting` are built for the ISOLATED world.

See [images and import() in content scripts](docs/features/case-22-content-script-assets.md) for the full rules.

`manifest.icons` or `action.default_icon` entries pointing at `.svg` produce a build warning: Chrome only loads raster manifest icons and silently replaces SVG entries with a generated letter icon. `pnpm run verify:extension` reports the same references as warnings.

## Automatic permissions

Permissions are derived from AST member expressions, not substring search. A Manifest with `side_panel`, including a discovered side panel page, also gets `sidePanel`. Explicit `manifest.permissions` merge with the inferred set and are deduplicated, while host permissions, `activeTab` and context-dependent permissions stay manual.

`chrome.runtime` lifecycle, ordinary messaging and reload need no extra permission; native messaging APIs such as `connectNative` and `sendNativeMessage` still require explicit `nativeMessaging`. An unknown API namespace only warns and never adds a dangerous permission.

The permission map comes from the `Permissions` section of the official API pages and covers every documented namespace; an empty array means "reviewed, no permission required" and no longer triggers the unknown-namespace warning. A few pages only mention permissions in prose or disagree with the runtime; those entries are overridden by recorded `reviewed` decisions.

```bash
pnpm run generate:permissions                       # re-scrape and rewrite chrome-permission-map.json
pnpm run test:browser -- --suite permission-map  # cross-check against a real Chromium runtime
```

The permission-map browser suite loads two extensions, one without permissions and one with every mapped permission, and reports namespace availability. A namespace that only appears with permissions while the map declares none is an error, as is a permission name Chrome does not recognize. Platform- or context-restricted namespaces are reported as unverifiable.

Builds also emit `chrome-extension-diagnostics.json` with explicit permissions and AST inference sources from modules participating in the build. A permission required by a Manifest field lists that field in `api`, for example `manifest.side_panel`. It feeds Doctor diagnostics, does not change how permissions merge, and never infers host permissions.

## Extension Doctor

Doctor distinguishes bare dynamic imports from missing files. For runtime asset selection, `import.meta.glob` can map a known file set to Vite's emitted URLs. See [resource path checks](docs/features/case-16-extension-doctor.md#静态资源与运行时路径).

Inspect a built extension:

```bash
pnpm exec chrome-extension-doctor --dist dist --json
```

`--root` selects the project directory, `--dev-url http://localhost:5173` checks development status and the output directory, and `--cdp http://localhost:9222 --extension-id <id>` inspects an already loaded Chrome extension with its worker/page contexts and runtime errors. Static and dev-server checks need Node.js 18+; CDP diagnostics need Node.js 22+.

Reports distinguish explicit permissions, AST inference and unknown provenance, and every issue carries a code, a location and a hint; unrequested checks are marked skipped. Errors produce a nonzero exit code. A content script that Chrome cannot run as a classic script is reported as `CONTENT_SCRIPT_MODULE_SYNTAX`. A `web_accessible_resources` match pattern whose path is not `/*` produces a `WAR_MATCH_PATH` warning, because Chrome currently refuses to load such an extension. Doctor checks common MV3 configuration and resource references, is not a complete Chrome schema validator, and never modifies the project or Chrome settings. See [Doctor](docs/features/case-16-extension-doctor.md) for usage and limits.

## Development auto reload

`vite dev` builds the extension into Vite's `build.outDir` through a staging directory and publishes atomically after success:

- page-only edits and their exclusive dependencies: extension pages call `location.reload()` and the worker keeps running;
- background, content-script, Manifest or shared dependency edits: `chrome.runtime.reload()`, which closes existing extension pages — reopen them to see the new version;
- failed builds or late plugin failures: no reload is sent and the last successful output is kept;
- the development worker sends a 20-second WebSocket heartbeat for the Chrome 116+ MV3 worker lifecycle;
- development code is bundled into the local extension and the Vite WebSocket only carries version events;
- the client reconnects after a same host/port restart; a changed port or protocol requires reloading the development extension.

The default path is a full reload without React/Vue state preservation. Without content HMR, a content-script change needs a refresh of the matching host page, and `world: 'MAIN'` follows the same boundary.

The development Manifest temporarily adds the dev-server host permission and a CSP `connect-src`; a production `vite build` contains none of those fields, the reload client or the development worker. Never publish a development directory.

## Content-script in-place HMR

Set `contentScripts: { hmr: true }` in the plugin and use the lifecycle API in the content source entry:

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

An update with the same ID cleans up the old instance before mounting the new one, and values explicitly saved in `data` reach the next mount. Use `signal` or the cleanup function to release listeners, timers and UI. ISOLATED, MAIN, CSS and content-exclusive dependencies update in place inside matching host documents. Arbitrary framework state is not serialized.

When the content-script module graph includes React, `contentScripts: { hmr: true }` enables React Fast Refresh: component implementations are replaced in place with hooks state preserved, and a changed hook signature resets that component's state following React Refresh semantics. A container keeps a single React root, so cleanup should not unmount a root whose state must survive. Other frameworks get no Fast Refresh.

Entries without lifecycle registration or with incompatible shapes emit a diagnostic and fall back to full reload; background, Manifest and inputs shared with other runtime entries still reload the extension. Same-address dev restarts reconnect, and extension pages may refresh on session changes. `liveReload: false` disables this development layer.

In development, HMR adds `scripting` and matching host permissions for injection. Each managed entry gets its own `chrome-extension-hmr/<index>/` directory for hot updates. The build exposes it to the sites that match that entry. Production omits these directories and temporary permissions. See [content-script HMR](docs/features/case-07-content-reload-boundaries.md) for initial CSS timing and fallback behavior.

## Dynamic content scripts

Scripts injected at runtime with `chrome.scripting` are not in `manifest.content_scripts`. The plugin scans project modules with Babel, collects the static paths in those calls and rewrites the literals to output paths. You need no plugin API import, special import suffix or entry list.

Suppose reader mode should run only when someone clicks the toolbar icon. Reference the source file directly in the worker.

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

The plugin finds `src/reader.ts` in the call, builds `dist/scripts/reader.js` and rewrites the worker to reference `scripts/reader.js`. It also infers the `scripting` permission and adds `scripts/reader.js` to `web_accessible_resources`. `action.onClicked` only fires when the extension has no popup. Declare `activeTab` and `action` in the manifest, and delete `modules/popup` if your project has one. See the [complete reader example](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/en/guide/#install).

To run on selected sites, register the script with `registerContentScripts` and declare the matching host permissions in the manifest.

```ts
// modules/background/background.ts
const script = { js: ['../scripts/highlight.ts'], css: ['../scripts/highlight.css'] }
await chrome.scripting.registerContentScripts([{ id: 'highlight', matches: ['https://example.com/*'], js: script.js, css: script.css }])
```

- It collects `executeScript({ files })`, `insertCSS({ files })` and `registerContentScripts([{ js, css }])` (including `browser.scripting.*`); variables in the same module and property reads such as `script.js` are resolved.
- JS entries become stable `scripts/<id>.js` files without top-level imports, and stylesheets go through the Vite pipeline.
- Paths resolve relative to the calling file and then the project root; files under `public/` are left alone, and unresolved TypeScript paths fail the build.
- Cross-module imports, function parameters, template strings and runtime concatenation cannot be collected statically; declare those entries with `contentScripts.dynamic`:

```ts
chromeExtension({ contentScripts: { dynamic: ['modules/scripts/highlight.ts'] } })   // or { marker: 'modules/scripts/highlight.ts' }
```

Both paths add files to `web_accessible_resources` (HTTP and HTTPS by default) and record them in `chrome-extension-dynamic-scripts.json`. Dynamic entries stay out of `manifest.content_scripts`. Your code controls matches, host permissions and registration timing.

`executeScript()` injects JavaScript only. Apply styles with `insertCSS()` or pass `css` alongside `js` to `registerContentScripts()`. Editing a dynamic entry in `vite dev` reloads the extension. After a reload or update, check `chrome.scripting.getRegisteredContentScripts()` and register missing IDs. See [dynamic content scripts](docs/features/case-19-dynamic-content-scripts.md).

## Test local packages

Build the workspace and pack both packages:

```bash
pnpm install
pnpm run build
pnpm --filter @vite-react-chrome-extension/template pack --out .cache/template.tgz
pnpm --filter @vite-react-chrome-extension/plugin pack --out .cache/plugin.tgz
```

Create a project in an empty directory outside the repository from the packed CLI, then install the local plugin tarball:

```bash
pnpm dlx <repo>/.cache/template.tgz create my-extension --eslint --prettier
cd my-extension
pnpm add -D --save-exact <repo>/.cache/plugin.tgz
pnpm run build
```

Replace `<repo>` with the absolute path to this repository. Packed tarballs are for local verification only; never commit machine-specific paths into the template or publish configuration.

## Documentation site

```bash
pnpm run dev:site
pnpm run check:site
pnpm run build:site
```

## Build and verification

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

`pnpm run build` builds every workspace package, including all examples and the site; the example filters above rebuild one fixture. `pnpm test` runs the build, typecheck, every workspace test and the root Vitest suite.

The repository lints JS, MJS, TS and TSX with an ESLint flat config covering the plugin, CLI, template sources, examples, tests and scripts; dependencies, build output, coverage and temporary caches are excluded. The ESLint toolchain requires Node.js 18.18+.

```bash
pnpm run lint:fix   # apply automatic fixes
pnpm run test:lint  # verify issue detection, source scope and ignore rules
```

`pnpm run lint` runs the same check. Dependencies are managed by pnpm with `pnpm-lock.yaml`; CI installs them with `pnpm install --frozen-lockfile`. Repository lint is independent of a generated project's optional `--eslint` setup.

Real extension runtime validation:

1. Build, or start `pnpm run dev`.
2. Load `dist` in Chrome with Developer mode enabled.
3. Open the popup and check the service worker and error messages.
4. Edit code and observe page reloads or extension reloads.
5. Refresh the matching host page after a content-script change.

An HTTP preview only proves page rendering; it cannot replace validation of extension contexts, permissions, the service worker, CSP or content scripts. Browser regression suites use the Playwright-managed Chromium; install it once, then run:

```bash
pnpm exec playwright install chromium
pnpm run test:browser
```

Use `--suite <name>` to run one suite and `--list` to list them. Browser test suites need Node.js 22+ and Playwright Chromium; the plugin, CLI and static Doctor checks support Node.js 18+. No local Chrome installation is required. Per-item status, commands and runtime boundaries live in the [acceptance matrix](docs/acceptance-matrix.md).

Full generated-project acceptance uses real packed tarballs, installs generated projects outside the repository, covers 36 combinations of CSS/Less/Sass × ESLint on/off × Prettier on/off × Vite 5/6/7, and checks pages and the worker in Playwright Chromium:

```bash
pnpm run test:acceptance -- --list --json
pnpm run test:acceptance
```

`--case <id>` selects combinations, `--report <path>` sets the report path and `--keep` keeps generated projects. Reports record run scope, dependency versions, commands and exit codes, tarball/artifact identifiers and browser evidence. A filtered run does not prove the full matrix. CI runs the same checks and uploads diagnostic evidence; see [the acceptance pipeline](docs/features/case-17-acceptance-pipeline.md).

## Project structure

```text
packages/create-chrome-extension/       CLI, template and optional tooling
packages/vite-plugin-chrome-extension/  plugin source, dev reload, dynamic scripts and tests
packages/skills/                        AI integration guides
examples/basic-extension/               React example
examples/vanilla-extension/             plain DOM example
examples/network-rewrite-extension/     side panel network rewriting example
site/                                   bilingual Astro documentation site
tests/                                  browser regression suites, generated-project acceptance and lint self-test
docs/                                   capability, compatibility and acceptance documents
```

- [Plugin skill](packages/skills/chrome-extension-plugin/SKILL.md)
- [Create skill](packages/skills/chrome-extension-create/SKILL.md)
- [Roadmap](docs/feature-roadmap.md)
- Parts of the Manifest-driven build and development experience follow [CRXJS](https://github.com/crxjs/chrome-extension-tools), while permission inference, Tailwind, Doctor, HMR and the CLI are this project's own.
- [Acceptance matrix](docs/acceptance-matrix.md)
- [Auto reload](docs/features/case-06-extension-auto-reload.md)
- [Content-script boundaries](docs/features/case-07-content-reload-boundaries.md)
- [Network rewrite sidebar](docs/features/case-14-network-rewrite-sidebar.md)
- [Repository ESLint](docs/features/case-15-repository-lint.md)
- [Extension Doctor](docs/features/case-16-extension-doctor.md)
- [Packaging and generated-project acceptance](docs/features/case-17-acceptance-pipeline.md)
- [Online documentation](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/)
- [Documentation site](docs/features/case-18-library-site.md)
- [Dynamic content scripts](docs/features/case-19-dynamic-content-scripts.md)
- [Template modules and i18n](docs/features/case-20-template-modules-and-i18n.md)
- [Icon convention and side panel permission](docs/features/case-21-manifest-conventions.md)
- [Examples index](examples/README.md)

The Network Rewrite example requires an HTTP/HTTPS page. Click `Attach active tab` in its side panel, save your rules, then issue a new request. `No tab attached` means interception has not started; saving rules does not attach automatically, and completed responses are never modified retroactively.

```bash
pnpm --filter @example/network-rewrite-extension... run build
pnpm run test:browser -- --suite network-rewrite
```
