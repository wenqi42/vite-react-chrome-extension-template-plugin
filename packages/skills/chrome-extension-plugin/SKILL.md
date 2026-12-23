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

PNG files named `icon-<size>.png` in the `icon/` folder of Vite's `publicDir` (for example `public/icon/icon-16.png` and `public/icon/icon-128.png`) fill `icons` with paths such as `icon/icon-16.png`, and fill `action.default_icon` when the Manifest has an `action`. The build never creates an `action` only for icons, and an explicit `icons` or `action.default_icon` is emitted exactly as written. `publicDir: false` disables the convention. `manifest.icons` and `action.default_icon` entries ending in `.svg` produce a build warning: Chrome only loads raster manifest icons and silently replaces SVG entries with a generated letter icon.

The plugin discovers `modules/<page>/index.html` and maps `popup`, `options`, `sidepanel` and `devtools` to their conventional Manifest fields. Use `pages` for explicit entries, `pageRoot` for a different convention directory, or `pages: false` to disable discovery.

## Manifest and content scripts

`defineManifest` accepts an object, Promise or `(env) => manifest` factory. Explicit `manifest` values are the final configuration layer. Existing source paths in background, content scripts and page fields are added to Vite inputs and rewritten to generated output paths.

An action does not require a popup: `action: { default_title: 'Open sidebar' }` is valid. For a toolbar action that opens a side panel, omit `default_popup`, configure `side_panel.default_path`, and call `chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })` in the worker. If the project has a discovered popup entry, remove that entry or disable its discovery. Do not rely on calling `sidePanel.open()` from popup startup without a user gesture.

Scan `modules/contentScripts/**` for static JS/TS and CSS when `manifest.content_scripts` is absent or empty. Other files are copied with project-relative paths and exposed to matching sites. Keep private files elsewhere. A non-empty `manifest.content_scripts` list selects only those entries and their dependencies. Move legacy top-level `contentScripts` arrays there. The top-level object only accepts `standalone`, `hmr` and `dynamic`. `dynamic: true` keeps automatic collection enabled.

Non-empty `allResourceMatch` overrides static script matches and every site-based WAR group, including handwritten rules. Keep extension-only groups unchanged. When omitted or empty, existing matches stay in effect and missing script matches default to HTTP and HTTPS. Host permissions and runtime registration remain manual.

For upgrades from 0.1.x, preserve `run_at`, `world` and any frame or glob filters when moving static entries. Review Doctor warnings even on exit code 0. If `WAR_MATCH_PATH` appears, use a site match ending in `/*` and narrow the static injection with `include_globs` or `exclude_matches`. Confirm the resource exposure is appropriate for the whole site.

Static CSS injection and runtime injection differ. For `executeScript`, apply CSS with `insertCSS`. For `registerContentScripts`, pass the `css` array alongside `js`. The generated mapping lists imported stylesheets for dynamic entries.

Use ESM in source. `defineBackground` sets `background.type` to `module`. Doctor reports `SERVICE_WORKER_DYNAMIC_IMPORT` for `import()` in the worker's static dependency graph. Chrome injects content scripts as classic scripts. The plugin builds standalone IIFEs by default. Imported CSS follows declared stylesheets in `content_scripts[].css`. Use `?inline` for styles in a shadow root. `contentScripts: { standalone: false }` leaves output ownership to the project. Use `defineDynamicResource()` for the `<dynamic_resource>` placeholder.

Content scripts may import images, use `url()` backgrounds in CSS and call `import()`. In the ISOLATED world the build replaces `import.meta.url` with `chrome.runtime.getURL()` of the original chunk, rewrites local `url()` values in injected stylesheets to `chrome-extension://__MSG_@@extension_id__/<path>`, makes external `import()` paths root-relative and fills Vite's preload list with the lazy chunk's CSS only. Emitted images, CSS-referenced files (including `public/` files), lazily loaded chunks with their static imports and CSS join `web_accessible_resources` under the script's matches. Assets below `build.assetsInlineLimit` (4 KB by default) stay inlined as `data:` URLs and are not listed. Asset URLs in JavaScript and the CSS of lazily loaded chunks require `base: './'`, and an absolute base triggers a build warning. Background images in injected stylesheets do not depend on `base`. In the MAIN world `import()` works and so do assets of lazily loaded chunks that stay separate files, while emitted assets inside the script file, including those of folded lazy chunks, leave `import.meta` in the script (build warning, Doctor `CONTENT_SCRIPT_MODULE_SYNTAX`) and lazy CSS is skipped (build warning). `chrome.scripting` scripts are built for the ISOLATED world.

Standalone entries run synchronously. The plugin uses esbuild to include a lazy chunk in the entry when their static dependencies overlap. The chunk initializes on the first `import()` and sees the same live bindings as the entry within that injection. Independent chunks keep native `import()` and load from the extension. Verify both the time of execution and the requested files when testing lazy loading.

The plugin scans project modules with Babel for `executeScript({ files })`, `insertCSS({ files })` and `registerContentScripts([{ js, css }])`, including `browser.scripting.*`, module variables and property reads. It builds static paths and rewrites literals to output paths. JS entries become stable `scripts/<id>.js` files without top-level imports. Stylesheets use the Vite CSS pipeline. Both join `web_accessible_resources` and `chrome-extension-dynamic-scripts.json`.

Paths resolve relative to the calling file and then the project root. Public files are untouched and unresolved TypeScript paths fail the build. For cross-module imports, function parameters, template strings and runtime concatenation, declare entries with `contentScripts.dynamic` (array for file-derived IDs, record for explicit IDs). Read `js` and `css` from the map with `chrome.runtime.getURL`. Matches, host permissions and registration timing stay in user code. Dynamic entry edits trigger a full extension reload. After reloads and updates, check `chrome.scripting.getRegisteredContentScripts()` and register missing IDs.

## Permissions

Permission inference parses `chrome.*` and `browser.*` member expressions with Babel AST and reads the checked-in permission map, which covers every documented namespace; an empty array means the namespace was reviewed and needs no permission, so only genuinely unknown namespaces warn. A Manifest with `side_panel`, including a discovered `modules/sidepanel/index.html`, also gets `sidePanel`; its diagnostics source is `{ file: <side panel path>, api: 'manifest.side_panel' }`. It does not infer host patterns, `activeTab` or context-dependent permissions. Explicit permissions are deduplicated and merged. Set `autoPermissions: false` for complete manual control. Native messaging methods still require explicit `nativeMessaging`. Regenerate the map with `pnpm run generate:permissions` and cross-check it against the Playwright Chromium runtime with `pnpm run test:browser -- --suite permission-map`.

Build output includes `chrome-extension-diagnostics.json`, with explicit permissions and inference sources from participating build modules. Keep it alongside the artifact when diagnosing permission provenance. Missing provenance is unknown, not evidence that every permission was explicitly configured.

## Doctor

Use the installed plugin's `pnpm exec chrome-extension-doctor --dist dist --json` for common Manifest/CSP/resource diagnostics. Use `--root` for a different project root, `--dev-url` for development status and output-directory consistency, or `--cdp <endpoint> --extension-id <id>` for the already loaded Chrome extension and actual worker/page errors. Static/dev checks require Node.js 18+; CDP requires Node.js 22+.

`IMPORT_SPECIFIER_UNRESOLVED` warns about a bare dynamic import still present in the output. Check that the browser can resolve it or that it only runs in another environment. Node builtins in `import()` are excluded from local file checks. Dynamic imports in the extension service worker or its static dependencies still produce `SERVICE_WORKER_DYNAMIC_IMPORT`. Vite rewrites statically analyzable asset paths. Use `import.meta.glob` to enumerate a known file set when selecting assets at runtime. Arbitrary runtime URLs still need to match emitted files. See [resource path limits](../../../docs/features/case-16-extension-doctor.md#静态资源与运行时路径).

Read `ok`, issue `code`/`hint` and individual check status; skipped runtime checks do not prove Chrome success. `CONTENT_SCRIPT_MODULE_SYNTAX` (error) means a content script or `chrome.scripting` file cannot run as a classic script. `WAR_MATCH_PATH` (warning) means a `web_accessible_resources` match pattern has a path other than `/*`, which Chrome currently rejects at load time. Generated groups copy content-script matches, so fix those matches and narrow pages with `include_globs` or `exclude_matches`. Errors return a nonzero exit code. Doctor does not modify the project or Chrome settings and is not a complete Chrome schema validator. See [Doctor behavior](../../../docs/features/case-16-extension-doctor.md) for limits.

## Development reload

`liveReload` defaults to `true` for `vite dev`:

- page-only edits refresh extension pages;
- worker, content-script, Manifest or shared dependency edits reload the extension;
- failed builds preserve the last successful output and send no reload event;
- the development worker sends a 20-second WebSocket heartbeat for Chrome 116+;
- the watcher builds to staging and publishes only after the complete build succeeds.

This is the default full-reload path. An already-injected content script runs its new version after the matching host page is refreshed. Set `liveReload: false` for ordinary web preview, middleware mode or disabled Vite WebSocket.

For opt-in content updates, use `contentScripts: { hmr: true }` with a source entry that calls `defineContentScript` from `@vite-react-chrome-extension/plugin/client`. Give each logical script a stable ID. Setup receives `{ data, signal, onDispose }`; save values explicitly in `data`, release DOM/timers/subscriptions in cleanup, and use `signal` to remove event listeners. The returned Promise resolves to an idempotent stop function. Replacement waits for old cleanup, retains data within the same world, and supports async setup/cleanup.

ISOLATED and MAIN use local extension scripts and Chrome CSS injection. Development HMR temporarily adds `scripting` and matching host permissions. Reserve `chrome-extension-hmr/<index>/` for each entry's dev assets. Its WAR group follows the entry’s matches. Initial CSS arrives asynchronously. Scripts without lifecycle registration and incompatible matching/output shapes emit diagnostics and retain full reload. Background/Manifest/shared runtime input changes also retain full reload. Same-address dev restarts may refresh extension pages while reconnecting. Production retains the basic lifecycle and explicit user permissions, without the development transport or added permissions. Do not promise automatic framework state serialization.

When the content-script module graph includes React, React Fast Refresh is built in: component implementations update in place with hooks state preserved, a changed hook signature resets that component's state, and each container keeps a single React root. Cleanup should not unmount a root whose state must survive. Other frameworks get no Fast Refresh. See [content HMR behavior](../../../docs/features/case-07-content-reload-boundaries.md).

To inspect a build manually, enable Developer mode in `chrome://extensions` and load `build.outDir`. For automated runtime evidence, run the browser regression suite with Playwright Chromium:

```bash
pnpm exec playwright install chromium
pnpm run test:browser
```

Use `--suite <name>` for a focused suite and `--list` to list suites. Browser test suites need Node.js 22+ and Playwright Chromium; the plugin, CLI and static Doctor checks support Node.js 18+. No local Chrome installation is required.

A successful HTTP preview is not extension runtime validation. Report popup, worker, content-script, permission, CSP and browser-version evidence separately.

For the network rewrite example, saving a rule does not start interception. Attach an HTTP/HTTPS tab, trigger a new matching request, and assert the response received by the page. Inspect side panel match/success/failure indicators; use `pnpm run test:browser -- --suite network-rewrite` for its browser acceptance.

## Validation

```bash
pnpm run typecheck
pnpm run build
pnpm run verify:extension -- --dist dist
pnpm run test:coverage
```

Inspect `manifest.json`, page HTML, background output, content-script files, CSS/assets and WAR entries. Production `vite build` must not contain the development client, development host permission or development CSP additions.

For repository release validation, run `pnpm run test:acceptance`. It uses packed CLI/plugin artifacts and all 36 tool/style/Vite combinations in external projects. A `--case` selection is focused evidence only. See [pipeline behavior](../../../docs/features/case-17-acceptance-pipeline.md) for reports and cleanup.
