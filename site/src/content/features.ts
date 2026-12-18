import type { DocsContent, Lang } from './types'

const manifestConfig = `import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import chromeExtension, {
  defineBackground,
  defineManifest,
} from '@vite-react-chrome-extension/plugin'

const manifest = defineManifest(({ mode }) => ({
  name: \`My Extension (\${mode})\`,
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
})`

const backgroundConfig = `chromeExtension({
  background: defineBackground('src/background.ts', { fileName: 'background.js' }),
})`

const contentConfig = `chromeExtension({
  contentScripts: [
    {
      matches: ['https://example.com/*'],
      js: ['src/content.ts'],
      css: ['src/content.css'],
    },
  ],
})`

const dynamicNative = `// background.ts
const script = { js: ['../scripts/highlight.ts'], css: ['../scripts/highlight.css'] }

await chrome.scripting.registerContentScripts([
  { id: 'highlight', matches: ['https://example.com/*'], js: script.js, css: script.css },
])

chrome.scripting.executeScript({ target: { tabId }, files: ['../scripts/reader.ts'] })`

const dynamicConfig = `chromeExtension({
  // 数组：用文件名生成 id · 对象：自己指定 id
  contentScripts: { dynamic: ['modules/scripts/highlight.ts'] },
})`

const contentLifecycle = `import { defineContentScript } from '@vite-react-chrome-extension/plugin/client'

void defineContentScript('my-content', ({ data, signal, onDispose }) => {
  const input = document.createElement('input')
  input.value = typeof data.draft === 'string' ? data.draft : ''
  document.body.append(input)
  input.addEventListener('change', () => console.log(input.value), { signal })
  onDispose(previous => {
    previous.draft = input.value
    input.remove()
  })
})`

const hmrConfig = `chromeExtension({
  contentScripts: { hmr: true },
})`

export const features: Record<Lang, DocsContent> = {
  zh: {
    meta: {
      title: '功能 — Vite React Chrome Extension',
      description: '插件和 CLI 的能力说明：每项能力是什么、怎么用、需要注意什么。',
    },
    eyebrow: 'FEATURES',
    title: '功能',
    intro: '每一项只讲三件事：它解决什么问题、怎么写、有什么要注意的。',
    sections: [
      {
        id: 'manifest',
        code: '01',
        title: 'Manifest 自动生成',
        summary:
          '入口、权限、图标都从项目里推导出来；你写的 manifest 是最后一层覆盖。构建结束时，插件会把真实的产物文件名写回 Manifest。',
        blocks: [
          { kind: 'code', filename: 'vite.config.ts', code: manifestConfig },
          {
            kind: 'list',
            items: [
              '对象递归合并，数组整体替换——想整段改写 `content_scripts` 就直接给数组。',
              '支持对象、Promise 和 `(mode) => manifest` 工厂，可以按开发/生产给不同配置。',
              '页面、background、content script 里写的源码路径会被纳入构建，并自动换成产物文件名。',
              '图标请用 PNG：Chrome 只加载栅格格式的 manifest 图标，SVG 会被静默替换成首字母图标。',
            ],
          },
        ],
        limits: [
          '会校验常用字段和本地引用，但不是完整的 Chrome schema 校验。',
          'host permissions 需要自己声明。',
        ],
      },
      {
        id: 'pages',
        code: '02',
        title: '页面入口发现',
        summary: '在 modules/ 下建一个页面目录，插件自动发现并写进 Manifest。',
        blocks: [
          {
            kind: 'table',
            head: ['目录', '写进 Manifest 的字段'],
            monoCols: [0, 1],
            rows: [
              ['modules/popup/index.html', 'action.default_popup'],
              ['modules/options/index.html', 'options_ui.page'],
              ['modules/sidepanel/index.html', 'side_panel.default_path'],
              ['modules/devtools/index.html', 'devtools_page'],
            ],
          },
          {
            kind: 'list',
            items: [
              '不需要的页面删掉目录即可，Manifest 会跟着变。',
              '想换约定：用 `pages` 显式指定入口，或用 `pageRoot` 换目录名；`pages: false` 关闭自动发现。',
              '侧栏项目可以不要 popup：让 `action` 只声明标题，在 worker 里调用 `chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })`，点图标直接开侧栏。',
            ],
          },
        ],
        limits: ['side panel 需要 `sidePanel` 权限。', '`sidePanel.open()` 必须在用户手势里调用。'],
      },
      {
        id: 'background',
        code: '03',
        title: 'background 用 TypeScript 写',
        summary: '`defineBackground()` 把 worker 源码纳入构建，并固定输出文件名。',
        blocks: [
          { kind: 'code', filename: 'vite.config.ts', code: backgroundConfig },
          {
            kind: 'list',
            items: [
              '默认输出 `background.js`，可以用 `fileName` 改。',
              '已经有现成产物？直接写字符串 `background: \'background.js\'`。',
            ],
          },
        ],
        limits: ['开发时改动 worker 会重载整个扩展，已经打开的扩展页面会被关闭。'],
      },
      {
        id: 'content',
        code: '04',
        title: 'content script 独立打包',
        summary: 'content script 默认输出成一个没有顶层 import 的独立文件，样式和资源自动声明为可访问。',
        blocks: [
          { kind: 'code', filename: 'vite.config.ts', code: contentConfig },
          {
            kind: 'list',
            items: [
              '导入的 CSS、静态资源和动态 chunk 会自动进入 `web_accessible_resources`。',
              '想自己控制输出？设置 `contentScripts: { standalone: false }`。',
              '需要按匹配规则动态暴露资源时，用 `defineDynamicResource()`。',
            ],
          },
        ],
        limits: ['默认开发模式下，改完 content script 需要刷新宿主页面才会生效。'],
      },
      {
        id: 'dynamic',
        code: '05',
        title: '运行时注入的脚本',
        summary:
          '用 `chrome.scripting` 在运行时注入的脚本不属于 `manifest.content_scripts`。插件会自动找到这些调用，把里面的路径纳入构建并替换成产物路径——不需要导入任何插件 API。',
        blocks: [
          { kind: 'code', filename: 'modules/background/background.ts', code: dynamicNative },
          {
            kind: 'list',
            items: [
              '支持 `executeScript`、`insertCSS`、`registerContentScripts`，以及同一个文件里的变量和属性读取。',
              'JS 产物是稳定的 `scripts/<id>.js`，没有顶层 import；CSS 走正常的样式管线。',
              '路径先按调用方文件解析，再按项目根；`public/` 下的文件保持原样。',
              '路径来自函数参数、模板字符串或跨模块导入时无法静态识别，用 `contentScripts.dynamic` 显式声明。',
            ],
          },
          { kind: 'code', filename: 'vite.config.ts', code: dynamicConfig },
        ],
        limits: [
          '匹配规则、host 权限和注册时机由你的代码决定。',
          '扩展重载或更新后，`registerContentScripts` 的注册需要重新建立。',
          '动态脚本改动在开发模式下会触发整扩展重载。',
        ],
      },
      {
        id: 'permissions',
        code: '06',
        title: '权限自动补齐',
        summary: '插件分析代码里实际用到的 `chrome.*` API，自动把需要的权限写进 Manifest，并与手写的权限合并去重。',
        blocks: [
          {
            kind: 'list',
            items: [
              '基于 AST 的成员访问分析，不是字符串搜索，改名或注释不会误判。',
              '映射覆盖 Chrome 官方文档里的所有 namespace。',
              '遇到没见过的 namespace 只会给 warning，不会偷偷加权限。',
              '产物里的 `chrome-extension-diagnostics.json` 会写明每个权限是手写的还是推导出来的。',
            ],
          },
        ],
        limits: [
          'host permissions、`activeTab` 这类依赖上下文的权限需要自己声明。',
          '原生消息（`chrome.runtime.connectNative` 等）仍然需要显式的 `nativeMessaging`。',
          '不想要自动补齐？`autoPermissions: false`。',
        ],
      },
      {
        id: 'tailwind',
        code: '07',
        title: 'Tailwind CSS 4',
        summary: '默认接入 Tailwind CSS 4；不想要就关掉。',
        blocks: [
          {
            kind: 'list',
            items: [
              '项目里装上 `@tailwindcss/postcss` 即可；没装又没关，构建会直接报错并提示安装。',
              '已有自己的 PostCSS 配置？`tailwind: false`。',
              '生成的样式表可以按模块命名（`assets/css/popup.css`），多个页面不会互相覆盖。',
            ],
          },
        ],
        limits: ['`--no-tailwind` 生成的项目使用普通样式表，模板里的 utility class 不再生效。'],
      },
      {
        id: 'reload',
        code: '08',
        title: '开发自动更新',
        summary: '`pnpm run dev` 会持续构建扩展，并根据改动范围决定刷新页面还是重载扩展。',
        blocks: [
          {
            kind: 'list',
            items: [
              '只改了页面：扩展页面刷新，worker 继续运行。',
              '改了 background、content script、Manifest 或共享依赖：整个扩展重载。',
              '构建失败时不会推送更新，保留上一次成功的产物。',
              '开发服务器重启后会自动重连。',
            ],
          },
        ],
        limits: [
          '整扩展重载不会保留页面状态，重新打开扩展页面即可。',
          '正式构建不包含开发用的脚本、权限和 CSP，不要直接发布开发目录。',
          '只想要普通网页预览？`liveReload: false`。',
        ],
      },
      {
        id: 'content-hmr',
        code: '09',
        title: 'content script 原地更新',
        summary: '开启后，改完 content script 不用刷新宿主页面。',
        blocks: [
          { kind: 'code', filename: 'vite.config.ts', code: hmrConfig },
          { kind: 'code', filename: 'src/content.ts', code: contentLifecycle },
          {
            kind: 'list',
            items: [
              '相同 ID 的更新会先清理旧实例，再挂载新实例。',
              '你显式存进 `data` 的值会带到下一次挂载；`signal` 用来移除监听器，`onDispose` 用来释放 DOM 和定时器。',
              'ISOLATED 和 MAIN 两种 world 都支持，样式也会一起更新。',
            ],
          },
        ],
        limits: [
          '没有注册生命周期的脚本会回退到整扩展重载。',
          '开发期会临时加入 `scripting` 和匹配的 host 权限，生产构建不会。',
        ],
      },
      {
        id: 'react-refresh',
        code: '10',
        title: 'React 组件保留状态',
        summary: 'content script 里用了 React 时，Fast Refresh 自动生效，不需要额外配置。',
        blocks: [
          {
            kind: 'list',
            items: [
              '组件实现原地替换，hooks state 保留。',
              'hook 签名变了，该组件的 state 会按 React Refresh 的规则重置。',
              '同一个容器复用同一个 React root。',
            ],
          },
        ],
        limits: [
          '清理函数里不要卸载需要保留状态的 root。',
          '模块级副作用仍然需要自己清理。',
          '其它框架目前没有 Fast Refresh。',
        ],
      },
      {
        id: 'doctor',
        code: '11',
        title: '扩展体检',
        summary: '对构建产物做静态检查，也可以连到正在运行的 Chrome 上看实际状态。',
        blocks: [
          {
            kind: 'commands',
            label: '三种用法',
            lines: [
              'pnpm exec chrome-extension-doctor --dist dist --json',
              'pnpm exec chrome-extension-doctor --dist dist --dev-url http://localhost:5173',
              'pnpm exec chrome-extension-doctor --cdp http://localhost:9222 --extension-id <id>',
            ],
          },
          {
            kind: 'list',
            items: [
              '报告区分手写权限、推导权限和未知来源，每个问题都带 code 和修复提示。',
              '有 error 时返回非零退出码，方便接进 CI。',
            ],
          },
        ],
        limits: [
          '不是完整的 Chrome schema 校验，也不会修改项目或浏览器设置。',
          '连 Chrome 检查需要 Node.js 22+。',
        ],
      },
      {
        id: 'template',
        code: '12',
        title: '项目模板',
        summary: 'CLI 生成 React + TypeScript 项目：四个页面模块、background、中英文文案和可选工具。',
        blocks: [
          {
            kind: 'commands',
            label: '创建项目',
            lines: ['pnpm dlx @vite-react-chrome-extension/template create my-extension --eslint --prettier --tailwind --css'],
          },
          {
            kind: 'list',
            items: [
              '`modules/popup`、`options`、`sidepanel`、`devtools` 各自带 HTML、TSX 和样式表。',
              '`public/_locales` 自带 en 与 zh_CN 文案，Manifest 用 `__MSG_*__` 占位，页面用 `chrome.i18n.getMessage` 读取。',
              '样式表按模块命名，不会互相覆盖；不需要的入口删掉目录即可。',
            ],
          },
        ],
        limits: ['不带参数时 CLI 会逐项询问；脚本里跑请把选择都写成参数。'],
      },
      {
        id: 'not-supported',
        code: '13',
        title: '还没有的能力',
        summary: '明确列出当前边界，避免把计划当成现有能力。',
        blocks: [
          {
            kind: 'list',
            items: [
              '扩展页面保留状态的 HMR。',
              '运行时注入脚本的原地更新（当前会重载扩展）。',
              '非 React 框架的 Fast Refresh。',
              'Firefox 目标。',
              '完整的 Chrome Manifest schema 校验。',
            ],
          },
        ],
      },
    ],
  },
  en: {
    meta: {
      title: 'Features — Vite React Chrome Extension',
      description: 'What the plugin and CLI do: the problem each capability solves, how to write it, and what to know.',
    },
    eyebrow: 'FEATURES',
    title: 'Features',
    intro: 'Each item answers three questions: what problem it solves, how to write it, and what to watch out for.',
    sections: [
      {
        id: 'manifest',
        code: '01',
        title: 'Generated Manifest',
        summary:
          'Entries, permissions and icons are derived from the project, and the manifest you write is the final layer on top. At emit time the plugin writes the real output file names back into the Manifest.',
        blocks: [
          { kind: 'code', filename: 'vite.config.ts', code: manifestConfig },
          {
            kind: 'list',
            items: [
              'Objects merge recursively and arrays replace whole values — pass an array when you want to rewrite `content_scripts` entirely.',
              'It accepts an object, a Promise or a `(mode) => manifest` factory, so development and production can differ.',
              'Source paths written in pages, the background worker and content scripts join the build and are replaced with output file names.',
              'Use PNG icons: Chrome only loads raster manifest icons and silently replaces SVG entries with a letter icon.',
            ],
          },
        ],
        limits: [
          'Common fields and local references are validated; it is not a complete Chrome schema validator.',
          'Host permissions stay manual.',
        ],
      },
      {
        id: 'pages',
        code: '02',
        title: 'Page entry discovery',
        summary: 'Create a page directory under modules/ and the plugin discovers it and writes it into the Manifest.',
        blocks: [
          {
            kind: 'table',
            head: ['Directory', 'Manifest field'],
            monoCols: [0, 1],
            rows: [
              ['modules/popup/index.html', 'action.default_popup'],
              ['modules/options/index.html', 'options_ui.page'],
              ['modules/sidepanel/index.html', 'side_panel.default_path'],
              ['modules/devtools/index.html', 'devtools_page'],
            ],
          },
          {
            kind: 'list',
            items: [
              'Delete a directory you do not need and the Manifest follows.',
              'To change the convention, pass explicit entries with `pages` or rename the directory with `pageRoot`; `pages: false` turns discovery off.',
              'A side-panel project does not need a popup: let `action` declare only a title and call `chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })` in the worker, so the toolbar icon opens the panel.',
            ],
          },
        ],
        limits: ['A side panel needs the `sidePanel` permission.', '`sidePanel.open()` must be called from a user gesture.'],
      },
      {
        id: 'background',
        code: '03',
        title: 'Background worker in TypeScript',
        summary: '`defineBackground()` adds the worker source to the build and keeps a stable output name.',
        blocks: [
          { kind: 'code', filename: 'vite.config.ts', code: backgroundConfig },
          {
            kind: 'list',
            items: [
              'The output is `background.js` by default and can be changed with `fileName`.',
              'Already have a built worker? Use the string form `background: \'background.js\'`.',
            ],
          },
        ],
        limits: ['Editing the worker in development reloads the whole extension and closes open extension pages.'],
      },
      {
        id: 'content',
        code: '04',
        title: 'Standalone content scripts',
        summary: 'Content scripts are emitted as a standalone file without top-level imports, and styles and assets are declared accessible automatically.',
        blocks: [
          { kind: 'code', filename: 'vite.config.ts', code: contentConfig },
          {
            kind: 'list',
            items: [
              'Imported CSS, static assets and dynamic chunks join `web_accessible_resources` automatically.',
              'Want to own the output? Set `contentScripts: { standalone: false }`.',
              'Use `defineDynamicResource()` when resources must be exposed by match pattern.',
            ],
          },
        ],
        limits: ['On the default development path a content-script change needs a refresh of the host page.'],
      },
      {
        id: 'dynamic',
        code: '05',
        title: 'Runtime-injected scripts',
        summary:
          'Scripts injected with `chrome.scripting` are not part of `manifest.content_scripts`. The plugin finds those calls, adds their paths to the build and rewrites them to output paths — no plugin API to import.',
        blocks: [
          { kind: 'code', filename: 'modules/background/background.ts', code: dynamicNative },
          {
            kind: 'list',
            items: [
              'Covers `executeScript`, `insertCSS` and `registerContentScripts`, including variables and property reads in the same file.',
              'JS output is a stable `scripts/<id>.js` without top-level imports; CSS goes through the normal stylesheet pipeline.',
              'Paths resolve relative to the calling file and then the project root; files under `public/` are left alone.',
              'Paths that come from function parameters, template strings or cross-module imports cannot be detected statically; declare them with `contentScripts.dynamic`.',
            ],
          },
          { kind: 'code', filename: 'vite.config.ts', code: dynamicConfig },
        ],
        limits: [
          'Matches, host permissions and registration timing stay in your code.',
          '`registerContentScripts` registrations must be recreated after an extension reload or update.',
          'Changing a runtime script in development reloads the extension.',
        ],
      },
      {
        id: 'permissions',
        code: '06',
        title: 'Automatic permissions',
        summary: 'The plugin reads the `chrome.*` APIs your code actually uses, writes the required permissions into the Manifest and merges them with the ones you declared.',
        blocks: [
          {
            kind: 'list',
            items: [
              'Inference is AST-based member access, not substring search, so renames and comments do not mislead it.',
              'The map covers every namespace in the official Chrome documentation.',
              'An unknown namespace only produces a warning and never adds a permission.',
              '`chrome-extension-diagnostics.json` in the output records whether each permission was declared or inferred.',
            ],
          },
        ],
        limits: [
          'Host permissions, `activeTab` and other context-dependent permissions stay manual.',
          'Native messaging (`chrome.runtime.connectNative` and friends) still needs explicit `nativeMessaging`.',
          'Prefer full manual control? `autoPermissions: false`.',
        ],
      },
      {
        id: 'tailwind',
        code: '07',
        title: 'Tailwind CSS 4',
        summary: 'Tailwind CSS 4 is enabled by default, and you can switch it off.',
        blocks: [
          {
            kind: 'list',
            items: [
              'Install `@tailwindcss/postcss` in the project; if it is missing and Tailwind is enabled, the build fails with an actionable message.',
              'Already have your own PostCSS setup? `tailwind: false`.',
              'Generated stylesheets can be named after their module (`assets/css/popup.css`) so pages never overwrite each other.',
            ],
          },
        ],
        limits: ['A project created with `--no-tailwind` uses a plain stylesheet, so the utility classes in the template no longer apply.'],
      },
      {
        id: 'reload',
        code: '08',
        title: 'Development updates',
        summary: '`pnpm run dev` keeps building the extension and decides whether to refresh pages or reload the extension based on what changed.',
        blocks: [
          {
            kind: 'list',
            items: [
              'Page-only edits: extension pages refresh and the worker keeps running.',
              'Background, content-script, Manifest or shared dependency edits: the whole extension reloads.',
              'A failed build pushes nothing and keeps the last successful output.',
              'The client reconnects after the dev server restarts.',
            ],
          },
        ],
        limits: [
          'A full reload does not preserve page state; reopen the extension pages.',
          'Production builds contain no development scripts, permissions or CSP, so never publish a development directory.',
          'Want an ordinary web preview only? `liveReload: false`.',
        ],
      },
      {
        id: 'content-hmr',
        code: '09',
        title: 'In-place content updates',
        summary: 'With the option on, a content-script change does not need a host page refresh.',
        blocks: [
          { kind: 'code', filename: 'vite.config.ts', code: hmrConfig },
          { kind: 'code', filename: 'src/content.ts', code: contentLifecycle },
          {
            kind: 'list',
            items: [
              'An update with the same ID cleans up the old instance before mounting the new one.',
              'Values you store in `data` reach the next mount; `signal` removes listeners and `onDispose` releases DOM and timers.',
              'Both ISOLATED and MAIN worlds are supported, and styles update together with the script.',
            ],
          },
        ],
        limits: [
          'Scripts without lifecycle registration fall back to a full extension reload.',
          'Development temporarily adds `scripting` and matching host permissions; production does not.',
        ],
      },
      {
        id: 'react-refresh',
        code: '10',
        title: 'React components keep state',
        summary: 'When a content script uses React, Fast Refresh is on automatically with no extra configuration.',
        blocks: [
          {
            kind: 'list',
            items: [
              'Component implementations are replaced in place and hooks state is preserved.',
              'A changed hook signature resets that component state following React Refresh rules.',
              'A container keeps a single React root.',
            ],
          },
        ],
        limits: [
          'Cleanup should not unmount a root whose state must survive.',
          'Module-level side effects still need explicit cleanup.',
          'Other frameworks get no Fast Refresh today.',
        ],
      },
      {
        id: 'doctor',
        code: '11',
        title: 'Extension checkup',
        summary: 'Inspects the built output, and can attach to a running Chrome to see the actual state.',
        blocks: [
          {
            kind: 'commands',
            label: 'Three ways to run it',
            lines: [
              'pnpm exec chrome-extension-doctor --dist dist --json',
              'pnpm exec chrome-extension-doctor --dist dist --dev-url http://localhost:5173',
              'pnpm exec chrome-extension-doctor --cdp http://localhost:9222 --extension-id <id>',
            ],
          },
          {
            kind: 'list',
            items: [
              'Reports distinguish declared, inferred and unknown permission provenance, and every issue carries a code and a hint.',
              'Errors produce a nonzero exit code, which makes it easy to use in CI.',
            ],
          },
        ],
        limits: [
          'It is not a complete Chrome schema validator and never changes the project or the browser.',
          'Attaching to Chrome needs Node.js 22+.',
        ],
      },
      {
        id: 'template',
        code: '12',
        title: 'Project template',
        summary: 'The CLI generates a React + TypeScript project with four page modules, a background worker, bilingual copy and optional tooling.',
        blocks: [
          {
            kind: 'commands',
            label: 'Create a project',
            lines: ['pnpm dlx @vite-react-chrome-extension/template create my-extension --eslint --prettier --tailwind --css'],
          },
          {
            kind: 'list',
            items: [
              '`modules/popup`, `options`, `sidepanel` and `devtools` each ship HTML, TSX and a stylesheet.',
              '`public/_locales` provides en and zh_CN copy; the Manifest uses `__MSG_*__` placeholders and pages read them with `chrome.i18n.getMessage`.',
              'Stylesheets are named after their module so pages never overwrite each other; delete a directory to drop an entry.',
            ],
          },
        ],
        limits: ['Without flags the CLI asks for each choice; pass every choice as a flag in scripts.'],
      },
      {
        id: 'not-supported',
        code: '13',
        title: 'Not available yet',
        summary: 'Stated plainly, so plans do not assume these exist.',
        blocks: [
          {
            kind: 'list',
            items: [
              'State-preserving HMR for extension pages.',
              'In-place updates for runtime-injected scripts (the extension reloads today).',
              'Fast Refresh for non-React frameworks.',
              'Firefox targets.',
              'Complete Chrome Manifest schema validation.',
            ],
          },
        ],
      },
    ],
  },
}
