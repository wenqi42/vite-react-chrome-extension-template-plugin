# Vite React Chrome Extension

**English** · [简体中文](https://github.com/wenqi42/vite-react-chrome-extension-template-plugin/blob/master/README.zh-CN.md)

A Vite toolkit for Chrome Manifest V3 extensions:

- `@vite-react-chrome-extension/plugin`: generates the Manifest, compiles pages, the background worker and content scripts, and provides development auto reload, in-place content-script HMR, built-in React Fast Refresh and dynamic content-script builds.
- `@vite-react-chrome-extension/template`: creates a React + TypeScript extension project.
- `packages/skills/`: AI assistant guides for plugin integration and project creation.
- `examples/basic-extension`: React example.
- `examples/vanilla-extension`: framework-free DOM example.
- `examples/network-rewrite-extension`: side panel network response rewriting example.
- `site/`: bilingual Astro documentation site ([read online](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/)).
- `docs/`: acceptance matrix, roadmap and feature documents.

## Capability overview

Statuses and commands match the [acceptance matrix](docs/acceptance-matrix.md).

| Capability | Status | Entry / verification |
| --- | --- | --- |
| MV3 Manifest generation and merge | Available | `defineManifest()` |
| Page entry discovery | Available | `modules/{popup,options,sidepanel,devtools}/index.html` |
| Background source entry | Available | `defineBackground()` |
| Standalone content-script IIFE | Available | `contentScripts` |
| Dynamic content scripts | Available | native `chrome.scripting` calls are collected automatically, `contentScripts.dynamic` as fallback; browser suite `dynamic-scripts` |
| AST permission inference | Available | `autoPermissions`; browser suite `permission-map` |
| Tailwind CSS 4 | Available | on by default as an optional peer; `tailwind: false` disables it |
| Development auto reload | Available | browser suite `dev-reload` |
| Content-script in-place HMR | Available | `contentScripts: { hmr: true }` + `defineContentScript`; browser suite `content-hmr` |
| Content-script React Fast Refresh | Available (built in) | enabled when the module graph includes React; browser suite `react-refresh` |
| State-preserving HMR for extension pages | Not supported | future direction |
| Firefox target | Not supported | future direction |
| Extension Doctor | Available | `pnpm exec chrome-extension-doctor --dist dist` |
| Template modules and `_locales` | Available | `create <dir> --eslint --prettier --tailwind --css` |
| Generated-project acceptance | Available | `pnpm run test:acceptance` (36 combinations) |
| Documentation site | Available | `pnpm run dev:site` / `check:site` / `build:site` |

## Documentation site

The repository ships a bilingual static documentation site about the plugin and CLI. Read it online at [wenqi42.github.io/vite-react-chrome-extension-template-plugin](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/). It lives in the `site/` workspace and is not part of extension output:

```bash
pnpm run dev:site
pnpm run check:site
pnpm run build:site
```

Astro outputs static HTML written for users: a home page (highlights, quick start, feature cards), a features page (what each capability does, how to write it, what to know) and a usage guide (installation, CLI flags, project structure, plugin options, development workflow, common symptoms). Every page exists at `/` and `/en/`, and the language switch keeps the current page. Tailwind 4 is wired through PostCSS, fonts are self-hosted with `@fontsource/*`, and motion uses `motion` with `prefers-reduced-motion` support. See [the documentation site](docs/features/case-18-library-site.md).

## Quick start

```bash
pnpm dlx @vite-react-chrome-extension/template create my-extension --eslint --prettier
cd my-extension
pnpm install
pnpm run dev
```

Wait for the first build, enable Developer mode in `chrome://extensions` and load `dist`. After editing a page, the background worker or a content script, the extension refreshes pages or reloads itself according to the change scope. For production output:

```bash
pnpm run build
```

## Local use before publishing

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
- `pnpm run dev`, `pnpm run build` and `pnpm run typecheck`.

The stylesheet choice applies to all four page modules, and page stylesheets are named after their module (`assets/css/popup.css` and so on). Delete a module directory to drop that entry from the Manifest. See [template modules and i18n](docs/features/case-20-template-modules-and-i18n.md).

## Add it to an existing Vite project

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

The plugin discovers `modules/*/index.html` by default:

| Entry | Manifest field |
| --- | --- |
| `modules/popup/index.html` | `action.default_popup` |
| `modules/options/index.html` | `options_ui.page` |
| `modules/sidepanel/index.html` | `side_panel.default_path` |
| `modules/devtools/index.html` | `devtools_page` |

Pass an object to `pages` for explicit entries, `pageRoot` for a different convention directory, or `pages: false` to disable discovery.

Without a popup entry, `action` can declare only a title or icon. A side panel project can call `chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })` in its background worker to open the panel from the toolbar action. If the project has an automatically discovered popup page, remove that entry or adjust `pages`.

## Plugin API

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

- `manifest`: the final Manifest layer; accepts an object, a Promise or a Vite env factory.
- `background`: a string keeps a stable output path; `defineBackground()` adds a TS/JS source entry to the build.
- `contentScripts`: an array replaces `content_scripts`; source entries are emitted as standalone IIFEs by default, and `{ standalone: false }` hands output ownership to the project.
- `contentScripts: { hmr: true }`: enables in-place content-script updates together with the lifecycle API from `@vite-react-chrome-extension/plugin/client`, described below.
- `autoPermissions`: on by default, analyses `chrome.*` / `browser.*` with Babel AST; `false` turns inference off completely.
- `tailwind`: enables Tailwind CSS 4 by default. `@tailwindcss/postcss` is an optional peer dependency the project installs; when it is missing and Tailwind is not disabled, the build fails. Set it to `false` when the project already has its own PostCSS configuration.
- `assetFileNames`: overrides Rollup asset naming; when unset the project's `output.assetFileNames` is kept, and `assets/css/[name][extname]` is used only when the project sets neither.
- `liveReload`: on by default and only active for `vite dev`; `false` keeps ordinary Vite preview.
- `defineDynamicResource()`: declares a WAR group containing `<dynamic_resource>`.

The plugin adds resolvable background, content-script and page source entries from the Manifest to the Vite inputs and writes the real file names back at emit time. Content-script CSS, static assets and dynamic chunks are collected into `web_accessible_resources`.

`manifest.icons` or `action.default_icon` entries pointing at `.svg` produce a build warning: Chrome only loads raster manifest icons and silently replaces SVG entries with a generated letter icon. `pnpm run verify:extension` reports the same references as warnings.

## Automatic permissions

Permissions are derived from AST member expressions, not substring search. Explicit `manifest.permissions` merge with the inferred set and are deduplicated, while host permissions, `activeTab` and context-dependent permissions stay manual.

`chrome.runtime` lifecycle, ordinary messaging and reload need no extra permission; native messaging APIs such as `connectNative` and `sendNativeMessage` still require explicit `nativeMessaging`. An unknown API namespace only warns and never adds a dangerous permission.

The permission map comes from the `Permissions` section of the official API pages and covers every documented namespace; an empty array means "reviewed, no permission required" and no longer triggers the unknown-namespace warning. A few pages only mention permissions in prose or disagree with the runtime; those entries are overridden by recorded `reviewed` decisions.

```bash
pnpm run generate:permissions                       # re-scrape and rewrite chrome-permission-map.json
pnpm run test:browser -- --suite permission-map  # cross-check against a real Chromium runtime
```

The permission-map browser suite loads two extensions, one without permissions and one with every mapped permission, and reports namespace availability. A namespace that only appears with permissions while the map declares none is an error, as is a permission name Chrome does not recognize. Platform- or context-restricted namespaces are reported as unverifiable.

Builds also emit `chrome-extension-diagnostics.json` with explicit permissions and AST inference sources from modules participating in the build. It feeds Doctor diagnostics, does not change how permissions merge, and never infers host permissions.

## Extension Doctor

Inspect a built extension:

```bash
pnpm exec chrome-extension-doctor --dist dist --json
```

`--root` selects the project directory, `--dev-url http://localhost:5173` checks development status and the output directory, and `--cdp http://localhost:9222 --extension-id <id>` inspects an already loaded Chrome extension with its worker/page contexts and runtime errors. Static and dev-server checks need Node.js 18+; CDP diagnostics need Node.js 22+.

Reports distinguish explicit permissions, AST inference and unknown provenance, and every issue carries a code, a location and a hint; unrequested checks are marked skipped. Errors produce a nonzero exit code. Doctor checks common MV3 configuration and resource references, is not a complete Chrome schema validator, and never modifies the project or Chrome settings. See [Doctor](docs/features/case-16-extension-doctor.md) for usage and limits.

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

HMR development output adds the `scripting` and matching host permissions needed for injection and uses local extension scripts plus Chrome style injection; production removes the development additions and keeps explicit user permissions. See [content-script HMR](docs/features/case-07-content-reload-boundaries.md) for full usage, initial CSS timing and matching fallbacks.

## Dynamic content scripts

Scripts injected at runtime with `chrome.scripting` are not in `manifest.content_scripts`. The plugin scans project modules with Babel, collects the static paths in those calls and rewrites the literals to output paths — **no plugin API import and no entry list to maintain**:

```ts
// background.ts
const script = { js: ['../scripts/highlight.ts'], css: ['../scripts/highlight.css'] }
await chrome.scripting.registerContentScripts([{ id: 'highlight', matches: ['https://example.com/*'], js: script.js, css: script.css }])
chrome.scripting.executeScript({ target: { tabId }, files: ['../scripts/reader.ts'] })
```

- It collects `executeScript({ files })`, `insertCSS({ files })` and `registerContentScripts([{ js, css }])` (including `browser.scripting.*`); variables in the same module and property reads such as `script.js` are resolved.
- JS entries become stable `scripts/<id>.js` files without top-level imports, and stylesheets go through the Vite pipeline.
- Paths resolve relative to the calling file and then the project root; files under `public/` are left alone, and unresolved TypeScript paths fail the build.
- Cross-module imports, function parameters, template strings and runtime concatenation cannot be collected statically; declare those entries with `contentScripts.dynamic`:

```ts
chromeExtension({ contentScripts: { dynamic: ['modules/scripts/highlight.ts'] } })   // or { marker: 'modules/scripts/highlight.ts' }
```

Files produced either way join `web_accessible_resources` (the default group matches `http://*/*` and `https://*/*`) and are recorded in `chrome-extension-dynamic-scripts.json`. Dynamic scripts are never written to `manifest.content_scripts`; matches, host permissions and registration timing stay in user code, and registrations must be recreated after an extension reload or update. Changing a dynamic entry in `vite dev` reloads the extension instead of updating in place. See [dynamic content scripts](docs/features/case-19-dynamic-content-scripts.md).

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
- Parts of the Manifest-driven build and development experience follow CRXJS, while permission inference, Tailwind, Doctor, HMR and the CLI are this project's own.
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
- [Examples index](examples/README.md)

The Network Rewrite example requires an HTTP/HTTPS page. Click `Attach active tab` in its side panel, save your rules, then issue a new request. `No tab attached` means interception has not started; saving rules does not attach automatically, and completed responses are never modified retroactively.

```bash
pnpm --filter @example/network-rewrite-extension... run build
pnpm run test:browser -- --suite network-rewrite
```
