import type { DocsContent, Lang } from './types'

const manifestConfig = `import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import chromeExtension from '@vite-react-chrome-extension/plugin'

export default defineConfig({
  base: './',
  plugins: [react(), chromeExtension()],
})`

const saveSettings = `function saveTheme() {
  return chrome.storage.local.set({ theme: 'dark' })
}`

const manifestOutput = `{
  "manifest_version": 3,
  "name": "Vite React Chrome Extension",
  "version": "0.1.0",
  "description": "A Chrome extension built with Vite and React.",
  "action": {
    "default_popup": "modules/popup/index.html"
  },
  "permissions": ["storage"]
}`

const backgroundConfig = `chromeExtension({
  background: defineBackground('src/background.ts', { fileName: 'background.js' }),
})`

const contentConfig = `chromeExtension({
  manifest: {
    content_scripts: [{
      matches: ['https://example.com/*'],
      js: ['src/content.ts'],
      css: ['src/content.css'],
    }],
  },
})`

const dynamicNative = `// background.ts
const script = { js: ['../scripts/highlight.ts'], css: ['../scripts/highlight.css'] }

await chrome.scripting.registerContentScripts([
  { id: 'highlight', matches: ['https://example.com/*'], js: script.js, css: script.css },
])

chrome.scripting.executeScript({ target: { tabId }, files: ['../scripts/reader.ts'] })`

const dynamicConfig = `chromeExtension({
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
      title: 'Manifest、权限与脚本构建 | Vite React Chrome Extension',
      description: '了解 Chrome MV3 扩展的构建细节：从页面目录和 chrome.* API 调用生成 manifest.json，涵盖内容脚本、HMR、权限来源与 Doctor 诊断。',
    },
    eyebrow: 'Chrome MV3',
    title: '扩展是怎么打包的',
    intro: '先看一个只保存设置的弹窗。有了页面目录和 Chrome API 调用，构建就能填好页面入口和常用权限。',
    sections: [
      {
        id: 'manifest',
        code: '01',
        title: '生成 Manifest',
        summary: '用默认配置构建一个弹窗。`modules/popup/index.html` 加载 React 入口，保存按钮调用下面的 `saveTheme`。这里可以省略整个 `manifest` 选项。示例使用默认的 [Tailwind 集成](#tailwind)。',
        blocks: [
          { kind: 'code', filename: 'vite.config.ts', code: manifestConfig },
          { kind: 'code', filename: 'modules/popup/index.tsx', code: saveSettings },
          { kind: 'code', filename: 'dist/manifest.json', code: manifestOutput },
          { kind: 'text', text: '`default_popup` 来自页面目录，`storage` 来自 `chrome.storage.local`。扩展名称、版本和描述有默认值，发布前可以用 `manifest` 改成自己的。' },
          {
            kind: 'list',
            items: [
              '对象递归合并，数组整体替换。显式 `permissions` 还会与推导权限合并去重。',
              '`manifest` 支持对象、Promise 和接收 Vite 环境的函数，可以根据 `mode` 区分开发版和生产版。',
              '页面、background、content script 里写的源码路径会被纳入构建，并自动换成产物文件名。',
              '图标放在 `public/icon/`，按 `icon-16.png`、`icon-128.png` 这样命名，构建会写进 `icons`，有 `action` 时也写进 `action.default_icon`。手写这两个字段时以手写为准。Chrome 只加载栅格图标，SVG 会被换成首字母图标。',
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
        summary: '插件会查找 `modules` 下各页面的 `index.html`。例如添加 `modules/options/index.html` 后，Chrome 就能从扩展管理页打开选项页。',
        blocks: [
          { kind: 'text', text: '已有 Vite 项目可以用 `pages: { popup: "index.html" }` 把根目录的首页设为弹窗。保留原来的组件和入口文件，见[复用现有页面的完整示例](/guide/#existing-popup)。' },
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
        limits: ['有侧栏页面时，构建会补上 `sidePanel` 权限。设置 `autoPermissions: false` 后需要自己声明。', '`sidePanel.open()` 必须在用户手势里调用。'],
      },
      {
        id: 'background',
        code: '03',
        title: '后台 Service Worker',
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
        limits: ['`defineBackground()` 默认写入 `type: "module"`。worker 可以静态导入模块，使用 `import()` 时 Doctor 会报 `SERVICE_WORKER_DYNAMIC_IMPORT`。', '开发时改动 worker 会重载整个扩展，已经打开的扩展页面会被关闭。'],
      },
      {
        id: 'injection', code: '04', title: '选择注入方式',
        summary: '同一个 `reader.ts`，可以随网页加载，也可以等用户点击图标后再执行。',
        blocks: [
          { kind: 'table', head: ['使用场景', '入口写在哪', '谁负责执行'], rows: [
            ['每次打开匹配网页都运行', '[manifest.content_scripts](#content)', 'Chrome 按静态规则注入'],
            ['用户为某个站点开启阅读模式', '[registerContentScripts](#dynamic) 的 `js` 和 `css`', 'worker 注册，Chrome 在后续匹配页面注入'],
            ['只处理当前标签页', '[executeScript](#dynamic) 或 `insertCSS` 的 `files`', '扩展在用户操作后发起调用'],
          ] },
          { kind: 'text', text: '后两种写法可以直接填 `./reader.ts`。插件把能静态解析的路径作为入口，只改写产物路径，保留你写的匹配规则和调用时机。看[完整的阅读模式示例](/guide/#install)。' },
        ],
      },
      {
        id: 'content',
        code: '05',
        title: '静态内容脚本',
        summary: '把 `reader.ts` 和 `reader.css` 放到 `modules/contentScripts/`，Chrome 就会在 HTTP 和 HTTPS 页面上注入脚本和样式。只想让它们在文档站生效？给插件设置 `allResourceMatch: ["https://docs.example.com/*"]`。',
        blocks: [
          { kind: 'text', text: '目录会递归扫描，图片、音频等文件按原路径复制并开放给匹配网站。要逐个指定入口和网站，把旧的顶层 `contentScripts` 数组移到 `manifest.content_scripts`。非空列表关闭扫描，省略或传 `[]` 使用目录约定。' },
          { kind: 'code', filename: 'vite.config.ts', code: contentConfig },
          { kind: 'text', text: '非空 `allResourceMatch` 会覆盖上例的 `matches` 以及所有按网站授权的 `web_accessible_resources`，只按 `extension_ids` 授权的分组不变。省略或传 `[]` 则沿用各自规则。' },
          {
            kind: 'list',
            items: [
              '导入的样式排在手写的 `css` 之后，作用于整个网页。需要隔离时用 `?inline` 导入，再挂到 Shadow DOM 里。',
              '输出为单独文件的图片和背景图，以及 `import()` 单独加载的模块和它的依赖，会自动进入 `web_accessible_resources`。按 Vite 的默认设置，小于 4 KB 的图片仍内联成 `data:` 地址，不会加入这个列表。',
              'ISOLATED world 里，懒加载模块导入的 CSS 会以 `<link>` 加到页面，前提是 `base: \'./\'`。',
              '源码可以写 ESM 导入，构建后 Chrome 注入经典脚本。`contentScripts: { standalone: false }` 由项目自行处理输出。',
              '需要按匹配规则动态暴露资源时，用 `defineDynamicResource()`。',
            ],
          },
          { kind: 'text', text: '假设 `reader.ts` 在点击时调用 `import("./panel")`。Chrome 注入脚本时就能注册点击事件。第一次点击时，`panel` 才初始化。' },
          { kind: 'table', head: ['面板和入口的依赖关系', '构建结果'], rows: [
            ['没有共享的静态依赖', '按钮按下时才加载独立的 ES 模块，插件自动声明资源路径。'],
            ['都导入 `store.ts`', '`panel` 随入口打包，点击时读取入口已更新的同一份状态。'],
          ] },
        ],
        limits: [
          '默认开发模式下，改完 content script 需要刷新宿主页面才会生效。',
          'JS 里引入的图片和懒加载模块的 CSS 需要 `base: \'./\'`，模板默认就是这样配置的。注入样式里的背景图不受 `base` 影响。',
          'MAIN world 拿不到 `chrome.runtime`。内容脚本文件引入超过内联上限（默认 4 KB）的图片时，Chrome 无法运行这个脚本，懒加载模块导入的 CSS 也不会生效。构建会对这两种情况给出警告。',
        ],
      },
      {
        id: 'dynamic',
        code: '06',
        title: '动态注册与按需注入',
        summary:
          '用 `chrome.scripting` 在运行时注入的脚本不属于 `manifest.content_scripts`。插件会自动找到这些调用，把里面的路径纳入构建并替换成产物路径——不需要导入任何插件 API。',
        blocks: [
          { kind: 'code', filename: 'modules/background/background.ts', code: dynamicNative },
          { kind: 'table', head: ['源码中的引用', '构建后的引用'], monoCols: [0], rows: [
            ['../scripts/highlight.ts', '`scripts/highlight.js`'],
            ['../scripts/highlight.css', 'Vite 输出的样式文件路径'],
            ['../scripts/reader.ts', '`scripts/reader.js`'],
          ] },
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
          { kind: 'text', text: '显式声明时，按 ID 从 `chrome-extension-dynamic-scripts.json` 取实际路径。两个目录都有 `index.ts` 时，可以[给入口设置不同的 ID](/guide/#dynamic-scripts)。' },
        ],
        limits: [
          '匹配规则、主机权限和注册时机由你的代码决定。默认资源分组对 HTTP 和 HTTPS 页面可见，发布前检查 `web_accessible_resources`。',
          '扩展重载或更新后，先用 `chrome.scripting.getRegisteredContentScripts()` 查询已有 ID，再补齐缺失的注册。',
          '动态脚本改动在开发模式下会触发整扩展重载。',
        ],
      },
      {
        id: 'permissions',
        code: '07',
        title: '权限推导与来源',
        summary: '调用 `chrome.storage.local.get()` 时，插件会把 `storage` 写入 Manifest。要找出是哪份代码引入了权限，可以查看 [Doctor 报告](/guide/#permissions)。',
        blocks: [
          {
            kind: 'list',
            items: [
              '插件使用 Babel 解析参与构建的模块，查找 `chrome.*` 和 `browser.*` 成员访问。注释和字符串里的 API 名称不会触发推导。',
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
        code: '08',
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
        code: '09',
        title: '开发自动更新',
        summary: '`pnpm run dev` 会持续构建扩展，并根据改动范围决定刷新页面还是重载扩展。',
        blocks: [
          {
            kind: 'list',
            items: [
              '只改了页面：扩展页面刷新，worker 继续运行。',
              '改了 background、content script、Manifest 或共享依赖：整个扩展重载。',
              '构建失败时不会推送更新，保留上一次成功的产物。',
              '开发服务器在相同地址重启后会自动重连。端口或协议变化后重新加载扩展。',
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
        code: '10',
        title: '静态脚本原地更新',
        summary: '先在 `manifest.content_scripts` 声明静态入口，开启 HMR，再用 `defineContentScript()` 管理挂载。修改输入框时，可以在宿主页保留刚才输入的草稿。见[完整配置](/guide/#content-hmr)。',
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
        code: '11',
        title: 'React Fast Refresh',
        summary: '开启[静态脚本原地更新](#content-hmr)后，插件在脚本依赖中发现 React 就会启用 Fast Refresh。比如修改浮窗里的按钮文字，组件内的计数仍能保留。',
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
          '其他框架没有 React Fast Refresh。弹窗、选项页等扩展页面刷新时会丢失页面状态。',
        ],
      },
      {
        id: 'doctor',
        code: '12',
        title: 'Extension Doctor',
        summary: '构建成功后仍可能遇到缺少资源、worker 未启动等问题。先检查磁盘上的 `dist`，再按需检查开发服务器和 Chrome。',
        blocks: [
          { kind: 'text', text: 'v0.2.0 模板自带 `pnpm run doctor`。旧项目在构建后运行下面的等价命令即可。' },
          {
            kind: 'commands',
            label: '静态检查',
            lines: [
              'pnpm exec chrome-extension-doctor --dist dist --json',
            ],
          },
          {
            kind: 'list',
            items: [
              '用 `--dev-url http://localhost:5173` 核对开发服务的输出目录和构建状态。',
              '已加载扩展并开启远程调试时，追加 `--cdp http://localhost:9222 --extension-id <id>` 检查 Chrome 中的 worker 与页面。把 `<id>` 换成实际扩展 ID。',
              '报告区分手写权限、推导权限和未知来源。`skipped` 意味着检查未执行。',
              '有 error 时返回非零退出码，方便接进 CI。',
              '即使 `ok: true` 也要查看 `WAR_MATCH_PATH` 警告。网站资源的匹配路径用 `/*`，只在文档页注入时，可给静态脚本加 `include_globs: ["https://example.com/docs/*"]`。',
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
        code: '13',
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
        id: 'not-supported', code: '14', title: '适用范围',
        summary: '当前目标是 Chrome Manifest V3，支持 Vite 5、6 和 7。React 是脚手架的默认选择，插件也能用于原生 DOM 项目。',
        blocks: [
          { kind: 'text', text: '目前没有 Firefox 构建目标。开发时，扩展页面刷新会重置状态，动态注入的脚本改动会重载扩展。Doctor 检查常见的 Manifest 错误，仍需在 Chrome 中验证实际行为。' },
        ],
      },
    ],
  },
  en: {
    meta: {
      title: 'Manifest, permissions and script builds | Vite React Chrome Extension',
      description: 'See how a Chrome MV3 build fills in manifest.json from page folders and chrome.* API calls, with content scripts, HMR, permission sources and Doctor.',
    },
    eyebrow: 'Chrome MV3',
    title: 'How the build works',
    intro: 'Start with a popup that saves a setting. The build can fill in page entries and common permissions from the folder layout and Chrome API usage.',
    sections: [
      {
        id: 'manifest',
        code: '01',
        title: 'Generated Manifest',
        summary: 'Build a popup with the default [Tailwind integration](#tailwind). `modules/popup/index.html` loads the React entry and the save button calls `saveTheme`. You can omit the entire `manifest` option here.',
        blocks: [
          { kind: 'code', filename: 'vite.config.ts', code: manifestConfig },
          { kind: 'code', filename: 'modules/popup/index.tsx', code: saveSettings },
          { kind: 'code', filename: 'dist/manifest.json', code: manifestOutput },
          { kind: 'text', text: '`default_popup` comes from the page folder and `storage` comes from `chrome.storage.local`. Name, version and description have defaults. Set your own values in `manifest` before release.' },
          {
            kind: 'list',
            items: [
              'Objects merge recursively and arrays replace whole values. Explicit `permissions` also merge with inferred permissions, removing duplicates.',
              'Pass an object, a Promise or a function that receives the Vite environment. Use `mode` to distinguish development and production builds.',
              'Source paths written in pages, the background worker and content scripts join the build and are replaced with output file names.',
              'Put icons in `public/icon/` and name them like `icon-16.png` and `icon-128.png`. The build writes them to `icons`, and to `action.default_icon` when an `action` exists. Fields you write yourself win. Chrome only loads raster icons and replaces SVG entries with a letter icon.',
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
        summary: 'The plugin looks for `index.html` files under `modules`. For example, add `modules/options/index.html` to make your settings page available from Chrome’s extension manager.',
        blocks: [
          { kind: 'text', text: 'Already using Vite? Set `pages: { popup: "index.html" }` to open the root page as your popup. Keep your components and entry file in place. See the [full popup example](/en/guide/#existing-popup).' },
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
        limits: ['A side panel page adds the `sidePanel` permission. With `autoPermissions: false`, declare it yourself.', '`sidePanel.open()` must be called from a user gesture.'],
      },
      {
        id: 'background',
        code: '03',
        title: 'Background worker',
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
        limits: ['`defineBackground()` sets `type: "module"` by default. Use static imports in the worker. Doctor reports `SERVICE_WORKER_DYNAMIC_IMPORT` for `import()`.', 'Editing the worker in development reloads the whole extension and closes open extension pages.'],
      },
      {
        id: 'injection', code: '04', title: 'Choose when to inject',
        summary: 'The same `reader.ts` can run on every visit or wait for a toolbar click.',
        blocks: [
          { kind: 'table', head: ['When to run', 'Where to declare it', 'How it runs'], rows: [
            ['Every matching visit', '[manifest.content_scripts](#content)', 'Chrome applies the static rules'],
            ['After reader mode is enabled for a site', '`js` and `css` in [registerContentScripts](#dynamic)', 'Chrome injects on matching visits after registration'],
            ['Once in the current tab', '`files` in [executeScript](#dynamic) or `insertCSS`', 'Your extension calls the API in response to an action'],
          ] },
          { kind: 'text', text: 'Both dynamic approaches accept `./reader.ts` directly. The plugin builds statically resolvable files and rewrites their paths. Your code controls the timing and matches. See the [reader mode example](/en/guide/#install).' },
        ],
      },
      {
        id: 'content',
        code: '05',
        title: 'Static content scripts',
        summary: 'Put `reader.ts` and `reader.css` in `modules/contentScripts/` to run them on HTTP and HTTPS pages. To target just a documentation site, set `allResourceMatch: ["https://docs.example.com/*"]` on the plugin.',
        blocks: [
          { kind: 'text', text: 'The scan includes subdirectories. Images, audio and other files keep their paths and become accessible to matching sites. To pick entries and sites yourself, move the old top-level `contentScripts` array to `manifest.content_scripts`. A non-empty list disables scanning. Omit it or pass `[]` to scan.' },
          { kind: 'code', filename: 'vite.config.ts', code: contentConfig },
          { kind: 'text', text: 'A non-empty `allResourceMatch` overrides the `matches` above and all site-based `web_accessible_resources`. Groups restricted to `extension_ids` alone stay unchanged. Omit the option or pass `[]` to keep individual rules.' },
          {
            kind: 'list',
            items: [
              'Imported stylesheets come after the `css` you declare and apply to the whole page. To isolate them, import with `?inline` and attach the text to a shadow root.',
              'Images and background images emitted as files join `web_accessible_resources` automatically, together with modules that `import()` loads as separate files and their dependencies. With Vite’s default settings, images under 4 KB are still inlined as `data:` URLs and are not listed.',
              'In the ISOLATED world, CSS imported by a lazily loaded module is added to the page with a `<link>` when `base` is `\'./\'`.',
              'Use ESM imports in your source. Chrome injects a classic script after the build. Set `contentScripts: { standalone: false }` to handle the output yourself.',
              'Use `defineDynamicResource()` when resources must be exposed by match pattern.',
            ],
          },
          { kind: 'text', text: 'Say `reader.ts` calls `import("./panel")` on click. The handler is ready when Chrome injects the script. `panel` initializes on the first click.' },
          { kind: 'table', head: ['What the panel shares with the entry', 'Build output'], rows: [
            ['No static dependencies', 'The browser loads a separate ES module on click. The plugin declares the resources automatically.'],
            ['Both import `store.ts`', 'The entry file includes `panel`. On click it reads the same store the entry updated.'],
          ] },
        ],
        limits: [
          'On the default development path a content-script change needs a refresh of the host page.',
          'Images imported in JavaScript and the CSS of lazily loaded modules need `base: \'./\'`, which the template already sets. Background images in injected stylesheets do not depend on `base`.',
          'The MAIN world has no `chrome.runtime`. Chrome cannot run a content script file there when it imports an image over the inline limit (4 KB by default), and CSS imported by lazily loaded modules is not applied. The build warns about both.',
        ],
      },
      {
        id: 'dynamic',
        code: '06',
        title: 'Dynamic scripts',
        summary:
          'Use native `chrome.scripting` calls for scripts that run on demand. The build collects the source paths directly, without a special import or a second entry in `manifest.content_scripts`.',
        blocks: [
          { kind: 'code', filename: 'modules/background/background.ts', code: dynamicNative },
          { kind: 'table', head: ['Source path', 'Built reference'], monoCols: [0], rows: [
            ['../scripts/highlight.ts', '`scripts/highlight.js`'],
            ['../scripts/highlight.css', 'The stylesheet path emitted by Vite'],
            ['../scripts/reader.ts', '`scripts/reader.js`'],
          ] },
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
          { kind: 'text', text: 'Read explicit entries by ID from `chrome-extension-dynamic-scripts.json`. If two folders both contain `index.ts`, [assign distinct IDs](/en/guide/#dynamic-scripts).' },
        ],
        limits: [
          'Your code controls matching, host permissions and registration timing. Review `web_accessible_resources` before release. Dynamic resources default to HTTP and HTTPS pages.',
          'After a reload or update, check `chrome.scripting.getRegisteredContentScripts()` and register missing IDs.',
          'Changing a runtime script in development reloads the extension.',
        ],
      },
      {
        id: 'permissions',
        code: '07',
        title: 'Permission sources',
        summary: 'Calling `chrome.storage.local.get()` adds `storage` to the manifest. The [Doctor report](/en/guide/#permissions) shows which file introduced it.',
        blocks: [
          {
            kind: 'list',
            items: [
              'Babel parses `chrome.*` and `browser.*` member access in modules included in the build. Comments and strings containing API names have no effect.',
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
        code: '08',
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
        code: '09',
        title: 'Development updates',
        summary: '`pnpm run dev` keeps building the extension and decides whether to refresh pages or reload the extension based on what changed.',
        blocks: [
          {
            kind: 'list',
            items: [
              'Page-only edits: extension pages refresh and the worker keeps running.',
              'Background, content-script, Manifest or shared dependency edits: the whole extension reloads.',
              'A failed build pushes nothing and keeps the last successful output.',
              'The client reconnects after a restart at the same address. Reload the extension after a port or protocol change.',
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
        code: '10',
        title: 'Content script HMR',
        summary: 'Declare a static entry in `manifest.content_scripts`, opt into HMR and register a lifecycle with `defineContentScript()`. You can then keep a draft while editing the overlay. See the [complete setup](/en/guide/#content-hmr).',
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
        code: '11',
        title: 'React Fast Refresh',
        summary: 'With [content script HMR](#content-hmr) enabled, the plugin turns on Fast Refresh when the content script imports React. Editing a button label can keep a counter in the same component.',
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
          'Other frameworks do not get React Fast Refresh. Popup and options page reloads reset their state.',
        ],
      },
      {
        id: 'doctor',
        code: '12',
        title: 'Extension Doctor',
        summary: 'A successful build can still have a missing file or a worker that fails to start. Check `dist` first, then inspect the development server or Chrome as needed.',
        blocks: [
          { kind: 'text', text: 'The v0.2.0 template includes `pnpm run doctor`. In older projects, run the equivalent command below after building.' },
          {
            kind: 'commands',
            label: 'Static checks',
            lines: [
              'pnpm exec chrome-extension-doctor --dist dist --json',
            ],
          },
          {
            kind: 'list',
            items: [
              'Add `--dev-url http://localhost:5173` to check the development server’s output directory and build status.',
              'With remote debugging enabled and the extension loaded, add `--cdp http://localhost:9222 --extension-id <id>` to inspect workers and pages. Replace `<id>` with the extension ID.',
              'The report separates explicit, inferred and unknown permission sources. A check marked `skipped` did not run.',
              'Errors produce a nonzero exit code, which makes it easy to use in CI.',
              'Review `WAR_MATCH_PATH` even when `ok: true`. Use `/*` as the resource match path. To inject only on documentation pages, add `include_globs: ["https://example.com/docs/*"]` to the static script.',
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
        code: '13',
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
        code: '14',
        title: 'Compatibility',
        summary: 'The plugin targets Chrome Manifest V3 with Vite 5, 6 or 7. The starter uses React, but you can use the plugin with plain DOM APIs too.',
        blocks: [
          { kind: 'text', text: 'There is no Firefox build target. Extension page reloads reset page state, and edits to dynamic scripts reload the extension. Doctor checks common manifest errors. Test the extension in Chrome to verify runtime behavior.' },
        ],
      },
    ],
  },
}
