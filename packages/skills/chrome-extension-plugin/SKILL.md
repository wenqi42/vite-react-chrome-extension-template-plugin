---
name: chrome-extension-plugin
description: "Integrate the Vite Chrome extension plugin into an existing project, configure Manifest V3 entries and permissions, and diagnose built extensions or development updates."
---

# Chrome extension plugin

Use this skill when adding `@vite-react-chrome-extension/plugin` to an existing Vite project or diagnosing its generated extension output.

## Supported boundaries

Describe capabilities as the [acceptance matrix](../../../docs/acceptance-matrix.md) records them.

- Available: Manifest generation and merge, page discovery, background and content source entries, WAR collection, AST permission inference, Tailwind CSS 4, development reload, content-script in-place HMR, built-in React Fast Refresh for React content scripts, dynamic content-script builds, Extension Doctor and the generated-project acceptance pipeline.
- Not supported: state-preserving HMR for extension pages, in-place updates for dynamic content scripts, Fast Refresh for non-React frameworks, Firefox targets and complete Chrome Manifest schema validation.

## Inspect the project

Read the Vite config, package.json, tsconfig and existing Manifest before editing. Identify the project root, `build.outDir`, page inputs, background source, content scripts, permissions, `publicDir` and any existing PostCSS configuration.

Keep the existing Vite plugins and inputs. Use `@types/chrome` for TypeScript types and add `chrome` to `compilerOptions.types` without removing existing entries.

## Basic configuration

```ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import chromeExtension, { defineBackground } from '@vite-react-chrome-extension/plugin'

export default defineConfig({
  base: './',
  plugins: [
    react(),
    chromeExtension({
      manifest: { name: 'My Extension', version: '1.0.0' },
      background: defineBackground('src/background.ts'),
    }),
  ],
})
```

`defineBackground(entry, { fileName })` compiles a source entry with a stable service-worker path. The string form `background: 'background.js'` remains available for an existing output or `public/background.js` fallback.

Tailwind CSS 4 is enabled by default and `@tailwindcss/postcss` is an optional peer dependency: the project installs it, or sets `tailwind: false`. A build fails with an actionable error when Tailwind is enabled and the package is missing. Existing PostCSS plugins are preserved. The plugin only supplies `assets/css/[name][extname]` when the project has no `output.assetFileNames`; `chromeExtension({ assetFileNames })` overrides both.

`manifest.icons` and `action.default_icon` entries ending in `.svg` produce a build warning: Chrome only loads raster manifest icons and silently replaces SVG entries with a generated letter icon.

The plugin discovers `modules/<page>/index.html` and maps `popup`, `options`, `sidepanel` and `devtools` to their conventional Manifest fields. Use `pages` for explicit entries, `pageRoot` for a different convention directory, or `pages: false` to disable discovery.

## Manifest and content scripts

`defineManifest` accepts an object, Promise or `(env) => manifest` factory. Explicit `manifest` values are the final configuration layer. Existing source paths in background, content scripts and page fields are added to Vite inputs and rewritten to generated output paths.

An action does not require a popup: `action: { default_title: 'Open sidebar' }` is valid. For a toolbar action that opens a side panel, omit `default_popup`, configure `side_panel.default_path`, and call `chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })` in the worker. If the project has a discovered popup entry, remove that entry or disable its discovery. Do not rely on calling `sidePanel.open()` from popup startup without a user gesture.

Content-script source entries are emitted as standalone IIFEs by default. `contentScripts: { standalone: false }` leaves output ownership to the project. Imported CSS, static assets and dynamic chunks are collected into `web_accessible_resources`; use `defineDynamicResource()` for the `<dynamic_resource>` placeholder.

Scripts injected at runtime with `chrome.scripting` are collected automatically: the plugin scans project modules with Babel for `executeScript({ files })`, `insertCSS({ files })` and `registerContentScripts([{ js, css }])` (also `browser.scripting.*`, module variables and property reads), builds those static paths and rewrites the literals to output paths. JS entries become stable `scripts/<id>.js` files without top-level imports, stylesheets go through the Vite CSS pipeline, and everything joins `web_accessible_resources` plus `chrome-extension-dynamic-scripts.json`. Paths resolve relative to the calling file and then the project root; `public/` files are untouched and unresolved TypeScript paths fail the build. Cross-module imports, function parameters, template strings and runtime concatenation are not collected; declare those with `contentScripts.dynamic` (array for file-derived ids, record for explicit ids) and read `js`/`css` from the map with `chrome.runtime.getURL`. Matches, host permissions and registration timing stay in user code, and registrations must be recreated after an extension reload or update. Dynamic entries change through a full extension reload, not in-place HMR.

## Permissions

Permission inference parses `chrome.*` and `browser.*` member expressions with Babel AST and reads the checked-in permission map, which covers every documented namespace; an empty array means the namespace was reviewed and needs no permission, so only genuinely unknown namespaces warn. It does not infer host patterns, `activeTab` or context-dependent permissions. Explicit permissions are deduplicated and merged. Set `autoPermissions: false` for complete manual control. Native messaging methods still require explicit `nativeMessaging`. Regenerate the map with `npm run generate:permissions` and cross-check it against a real Chrome runtime with `npm run verify:permission-map -- --chrome /path/to/chrome-for-testing`.

Build output includes `chrome-extension-diagnostics.json`, with explicit permissions and inference sources from participating build modules. Keep it alongside the artifact when diagnosing permission provenance. Missing provenance is unknown, not evidence that every permission was explicitly configured.

## Doctor

Use the installed plugin's `npx chrome-extension-doctor --dist dist --json` for common Manifest/CSP/resource diagnostics. Use `--root` for a different project root, `--dev-url` for development status and output-directory consistency, or `--cdp <endpoint> --extension-id <id>` for the already loaded Chrome extension and actual worker/page errors. Static/dev checks require Node.js 18+; CDP requires Node.js 22+.

Read `ok`, issue `code`/`hint` and individual check status; skipped runtime checks do not prove Chrome success. Errors return a nonzero exit code. Doctor does not modify the project or Chrome settings and is not a complete Chrome schema validator. See [Doctor behavior](../../../docs/features/case-16-extension-doctor.md) for limits.

## Development reload

`liveReload` defaults to `true` for `vite dev`:

- page-only edits refresh extension pages;
- worker, content-script, Manifest or shared dependency edits reload the extension;
- failed builds preserve the last successful output and send no reload event;
- the development worker sends a 20-second WebSocket heartbeat for Chrome 116+;
- the watcher builds to staging and publishes only after the complete build succeeds.

This is the default full-reload path. An already-injected content script runs its new version after the matching host page is refreshed. Set `liveReload: false` for ordinary web preview, middleware mode or disabled Vite WebSocket.

For opt-in content updates, use `contentScripts: { hmr: true }` with a source entry that calls `defineContentScript` from `@vite-react-chrome-extension/plugin/client`. Give each logical script a stable ID. Setup receives `{ data, signal, onDispose }`; save values explicitly in `data`, release DOM/timers/subscriptions in cleanup, and use `signal` to remove event listeners. The returned Promise resolves to an idempotent stop function. Replacement waits for old cleanup, retains data within the same world, and supports async setup/cleanup.

ISOLATED and MAIN use local extension scripts and Chrome CSS injection. Development HMR temporarily adds `scripting` and matching host permissions. Initial CSS arrives asynchronously. Scripts without lifecycle registration and incompatible matching/output shapes emit diagnostics and retain full reload. Background/Manifest/shared runtime input changes also retain full reload. Same-address dev restarts may refresh extension pages while reconnecting. Production retains the basic lifecycle and explicit user permissions, without the development transport or added permissions. Do not promise automatic framework state serialization.

When the content-script module graph includes React, React Fast Refresh is built in: component implementations update in place with hooks state preserved, a changed hook signature resets that component's state, and each container keeps a single React root. Cleanup should not unmount a root whose state must survive. Other frameworks get no Fast Refresh. See [content HMR behavior](../../../docs/features/case-07-content-reload-boundaries.md).

Enable Developer mode in `chrome://extensions`, load `build.outDir` and run the CDP smoke when runtime evidence is needed:

```bash
npm run test:dev-reload -- --chrome /path/to/chrome-for-testing
npm run test:content-hmr -- --chrome /path/to/chrome-for-testing
npm run test:react-refresh -- --chrome /path/to/chrome-for-testing
npm run test:dynamic-scripts -- --chrome /path/to/chrome-for-testing
npm run test:dynamic-scripts -- --native --chrome /path/to/chrome-for-testing
```

Browser acceptance scripts need Node.js 22+ and Chrome for Testing; the plugin, CLI and static Doctor checks support Node.js 18+.

A successful HTTP preview is not extension runtime validation. Report popup, worker, content-script, permission, CSP and browser-version evidence separately.

For the network rewrite example, saving a rule does not start interception. Attach an HTTP/HTTPS tab, trigger a new matching request, and assert the response received by the page. Inspect side panel match/success/failure indicators; use `npm run test:network-rewrite -- --chrome /path/to/chrome-for-testing` for its browser acceptance.

## Validation

```bash
npm run typecheck
npm run build
npm run verify:extension -- --dist dist
npm run test:coverage
```

Inspect `manifest.json`, page HTML, background output, content-script files, CSS/assets and WAR entries. Production `vite build` must not contain the development client, development host permission or development CSP additions.

For repository release validation, run `npm run test:acceptance -- --chrome /path/to/chrome-for-testing`. It uses packed CLI/plugin artifacts and all 36 tool/style/Vite combinations in external projects. A `--case` selection is focused evidence only. See [pipeline behavior](../../../docs/features/case-17-acceptance-pipeline.md) for reports and cleanup.
