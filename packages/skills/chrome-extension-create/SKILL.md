---
name: chrome-extension-create
description: "Create and validate a React TypeScript Chrome extension with the project generator, including optional ESLint, Prettier, Tailwind CSS and CSS/Less/Sass tooling."
---

# Create a Chrome extension

Use the CLI package for new projects. Confirm the destination, style format and optional tools when the request does not specify them.

## Published package

```bash
pnpm dlx @vite-react-chrome-extension/template create my-extension --eslint --prettier --css
cd my-extension
pnpm install
pnpm run typecheck
pnpm run build
```

The `create` command accepts a directory and these independent flags:

```text
--eslint | --no-eslint
--prettier | --no-prettier
--tailwind | --no-tailwind
--css | --less | --sass
```

Without flags, the CLI asks for the optional tools, Tailwind CSS and the stylesheet format. It rejects non-empty targets, invalid names, unknown options and conflicting choices. Unattended runs must pass every choice as a flag.

## Local unpublished package

From the repository root:

```bash
pnpm install
pnpm run build
pnpm --filter @vite-react-chrome-extension/template pack --out .cache/template.tgz
pnpm --filter @vite-react-chrome-extension/plugin pack --out .cache/plugin.tgz
```

In a separate empty directory:

```bash
pnpm dlx <repo>/.cache/template.tgz create my-extension --eslint --no-prettier --tailwind --css
cd my-extension
pnpm add -D --save-exact <repo>/.cache/plugin.tgz
```

Replace `<repo>` with the repository's absolute path. Use the packed tarballs instead of publishing for local verification, and do not commit machine-specific paths.

## Generated project

The template includes four self-contained page modules (`modules/popup`, `modules/options`, `modules/sidepanel`, `modules/devtools`), a `modules/background/background.ts` worker, `public/_locales/en` and `public/_locales/zh_CN` message catalogs, `@types/chrome`, TypeScript checks and Vite scripts. The Manifest declares `default_locale: 'en'` with `__MSG_extName__` / `__MSG_extDescription__` and the `sidePanel` permission; the CLI writes the project name into both catalogs. Pages read copy with `chrome.i18n.getMessage` and fall back to built-in English text. The generated `pnpm-workspace.yaml` allows esbuild's install script so `pnpm install` works without manual build approval. Tailwind CSS 4 is included by default; `--no-tailwind` removes `tailwindcss` and `@tailwindcss/postcss`, sets `tailwind: false` in the generated Vite config and ships a plain stylesheet, so the utility classes in the template components no longer apply. ESLint, Prettier and the selected stylesheet preprocessor are added only when requested, and the stylesheet choice applies to all four page modules. Page stylesheets are named after their module (`assets/css/popup.css` and so on), and deleting a module directory removes the corresponding Manifest entry.

Run the tools that exist in the generated project:

```bash
pnpm run typecheck
pnpm run build
pnpm run lint              # when ESLint was selected
pnpm run format:check      # when Prettier was selected
pnpm run verify:extension -- --dist dist
```

## Development reload

Run `pnpm run dev`, wait for the first successful extension build, enable Developer mode in `chrome://extensions` and load `dist`. Page-only edits refresh extension pages. Worker, content-script or Manifest edits reload the extension and close existing extension pages; reopen them to inspect the new output. Refresh matching host pages after content-script edits. `liveReload: false` keeps ordinary Vite preview only.

The template ships without content scripts. Add static entries in `modules/contentScripts/` or declare a non-empty `manifest.content_scripts` list. An omitted or empty list enables directory scanning, with all HTTP and HTTPS sites matched by default. Review the files and site scope with the user. Keep `contentScripts` for build settings only.

For in-place updates, enable `contentScripts: { hmr: true }` and use the plugin client lifecycle for cleanup and explicit data retention. React Fast Refresh can preserve hooks state across compatible edits when the content script uses React and keeps one mounted root. Consult the plugin skill for HMR boundaries. Dynamic injections and extension pages still reload.

For browser evidence use the repository browser regression suite with Playwright Chromium (Node.js 22+):

```bash
pnpm exec playwright install chromium
pnpm run test:browser
```

Use `--suite <name>` for a focused suite and `--list` to list suites. No local Chrome installation is required.

Do not describe HTTP rendering as browser runtime validation. Report the generated project path, selected tools, exact checks, browser version and any content-script or MAIN-world limitation.

## Packaged template matrix

For repository template changes, use `pnpm run test:acceptance -- --list --json` to inspect the CSS/Less/Sass × ESLint × Prettier × Vite 5/6/7 matrix. Run without `--case` for all 36 combinations; `--case <id>` gives focused evidence only.

The runner packs CLI/plugin artifacts, installs generated projects outside the repository, runs only selected tools, verifies local references, and loads extensions in Playwright Chromium. Optionally pass `--report <path>` and `--keep`. Inspect final case count, stage exit codes, artifact hashes and browser evidence before claiming full acceptance.

Run `pnpm run doctor` after `pnpm run build`. This script runs `chrome-extension-doctor --dist dist --json` to check Manifest references, CSP and permission provenance. Older projects can run `pnpm exec chrome-extension-doctor --dist dist --json`. Add `--dev-url` for dev diagnostics. Chrome checks require `--cdp` and `--extension-id` on Node.js 22+.
