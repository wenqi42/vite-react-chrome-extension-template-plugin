import type { DocsContent, Lang } from './types'

const existingProject = `import { defineConfig } from 'vite'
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
})`

const projectTree = `my-extension
├─ modules/
│  ├─ popup/        index.html · index.tsx · popup.css
│  ├─ options/      index.html · index.tsx · options.css
│  ├─ sidepanel/    index.html · index.tsx · sidepanel.css
│  ├─ devtools/     index.html · index.tsx · devtools.css
│  └─ background/   background.ts
├─ public/_locales/{en,zh_CN}/messages.json
├─ vite.config.ts
├─ pnpm-workspace.yaml
└─ package.json`

const templateConfig = `export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      input: { background: 'modules/background/background.ts' },
      output: {
        entryFileNames: chunk =>
          chunk.name === 'background' ? 'background.js' : 'assets/[name]-[hash].js',
        assetFileNames: asset => {
          if (!asset.name?.endsWith('.css')) return 'assets/[name]-[hash][extname]'
          // 页面样式表按模块命名，避免互相覆盖
          const moduleName = asset.originalFileName?.match(/(?:^|\\/)modules\\/([^/]+)\\//)?.[1]
          return moduleName ? \`assets/css/\${moduleName}[extname]\` : 'assets/css/[name][extname]'
        },
      },
    },
  },
  plugins: [
    react(),
    chromeExtension({
      manifest: {
        name: '__MSG_extName__',
        description: '__MSG_extDescription__',
        default_locale: 'en',
        permissions: ['tabs', 'sidePanel'],
      },
      background: 'background.js',
    }),
  ],
})`

const hmrConfig = `chromeExtension({
  contentScripts: { hmr: true },
})`

const lifecycleShort = `import { defineContentScript } from '@vite-react-chrome-extension/plugin/client'

void defineContentScript('my-content', ({ data, signal, onDispose }) => {
  const root = document.createElement('div')
  document.body.append(root)

  const timer = setInterval(() => console.log('tick'), 1000)
  window.addEventListener('resize', () => console.log('resize'), { signal })

  onDispose(previous => {
    previous.draft = 'saved'
    clearInterval(timer)
    root.remove()
  })
})`

const dynamicShort = `// 自动识别：chrome.scripting 调用里的静态路径
chrome.scripting.executeScript({ target: { tabId }, files: ['../scripts/reader.ts'] })

// 无法识别：运行时才知道的值
const name = ` + '`scripts/${Date.now()}.js`' + `
chrome.scripting.executeScript({ target: { tabId }, files: [name] })`

const dynamicFallback = `chromeExtension({
  // 显式声明无法静态识别的入口
  contentScripts: { dynamic: { reader: 'modules/scripts/reader.ts' } },
})`

export const guide: Record<Lang, DocsContent> = {
  zh: {
    meta: {
      title: '使用指南 — Vite React Chrome Extension',
      description: '安装、CLI 参数、项目结构、插件配置项、开发工作流和常见问题。',
    },
    eyebrow: 'GUIDE',
    title: '使用指南',
    intro: '从创建项目到在 Chrome 里跑起来：安装方式、目录约定、配置项和开发时会发生什么。',
    sections: [
      {
        id: 'quick-start',
        code: '01',
        title: '快速开始',
        summary: '从空目录到可以在 Chrome 中加载的扩展。',
        blocks: [
          {
            kind: 'commands',
            label: '创建并运行',
            lines: [
              'pnpm dlx @vite-react-chrome-extension/template create my-extension --eslint --prettier',
              'cd my-extension',
              'pnpm install',
              'pnpm run dev',
            ],
          },
          {
            kind: 'list',
            items: [
              '等第一次构建完成，在 `chrome://extensions` 打开开发者模式，加载 `dist`。',
              '改页面、background 或 content script，扩展会按改动范围刷新页面或重载。',
              '生产构建用 `pnpm run build`。',
            ],
          },
        ],
        limits: ['在浏览器里直接打开 HTML 只能看渲染效果，验证不了扩展上下文、权限、Service Worker 或 CSP。'],
      },
      {
        id: 'install',
        code: '02',
        title: '安装与接入',
        summary: '生成新项目，或者把插件接进已有的 Vite 项目。',
        blocks: [
          { kind: 'text', text: '生成新项目：' },
          { kind: 'commands', lines: ['pnpm dlx @vite-react-chrome-extension/template create my-extension --eslint --prettier'] },
          { kind: 'text', text: '接进已有的 Vite 项目：' },
          { kind: 'code', filename: 'vite.config.ts', code: existingProject },
          { kind: 'text', text: '插件尚未发布时，可以本地打包验证：' },
          {
            kind: 'commands',
            label: '仓库根目录',
            lines: [
              'pnpm install',
              'pnpm run build',
              'pnpm --filter @vite-react-chrome-extension/template pack --out .cache/template.tgz',
              'pnpm --filter @vite-react-chrome-extension/plugin pack --out .cache/plugin.tgz',
            ],
          },
          {
            kind: 'commands',
            label: '仓库外的空目录',
            lines: [
              'pnpm dlx <repo>/.cache/template.tgz create my-extension --eslint --prettier',
              'cd my-extension',
              'pnpm add -D --save-exact <repo>/.cache/plugin.tgz',
              'pnpm run build',
            ],
          },
          {
            kind: 'text',
            text: '`<repo>` 是仓库的绝对路径。打包产物只用于本地验证，不要把机器相关路径提交到项目里。',
          },
        ],
      },
      {
        id: 'cli',
        code: '03',
        title: 'CLI 参数',
        summary: '可选工具和样式可以独立选择。',
        blocks: [
          {
            kind: 'table',
            head: ['参数', '作用'],
            monoCols: [0],
            rows: [
              ['--eslint | --no-eslint', 'ESLint 配置与脚本'],
              ['--prettier | --no-prettier', 'Prettier 配置与脚本'],
              ['--tailwind | --no-tailwind', 'Tailwind CSS 4 或普通样式表'],
              ['--css | --less | --sass', '样式预处理器'],
            ],
          },
          {
            kind: 'list',
            items: [
              '不带参数时 CLI 会逐项询问。',
              '目标目录非空、名称非法、参数未知或互相冲突时会直接失败，不会留下半成品。',
            ],
          },
        ],
        limits: ['在脚本里跑请把每个选择都写成参数。'],
      },
      {
        id: 'project-structure',
        code: '04',
        title: '项目结构',
        summary: '生成项目的目录约定；不需要的入口删掉对应模块目录即可。',
        blocks: [
          { kind: 'code', filename: 'tree', code: projectTree },
          { kind: 'code', filename: 'vite.config.ts', code: templateConfig },
          {
            kind: 'list',
            items: [
              '`modules/*/index.html` 由插件自动发现并写进 Manifest。',
              '`public/_locales` 提供中英文文案，Chrome 在运行时解析 `__MSG_*__` 占位符。',
              '`pnpm-workspace.yaml` 预先允许 esbuild 的安装脚本，`pnpm install` 不需要手动批准。',
              '样式表按模块命名，多个页面不会互相覆盖。',
            ],
          },
        ],
        limits: ['样式选择对四个页面模块统一生效，不能逐模块分别指定。'],
      },
      {
        id: 'plugin-api',
        code: '05',
        title: '插件配置项',
        summary: '`chromeExtension()` 的公开配置。',
        blocks: [
          {
            kind: 'table',
            head: ['选项', '说明'],
            monoCols: [0],
            rows: [
              ['manifest', '最后一层 Manifest 覆盖，支持对象、Promise 和 `(mode) => manifest`'],
              ['background', '字符串表示固定输出路径；`defineBackground()` 纳入源码'],
              ['contentScripts', '数组替换 `content_scripts`；`{ standalone, hmr, dynamic }` 控制构建行为'],
              ['pages / pageRoot', '页面入口发现与约定目录；`pages: false` 关闭'],
              ['popup', '显式指定 popup 入口'],
              ['autoPermissions', '默认开启权限推导；`false` 完全关闭'],
              ['tailwind', '默认开启 Tailwind CSS 4；`false` 关闭'],
              ['assetFileNames', '覆盖资源命名规则'],
              ['outDir', '扩展产物目录'],
              ['liveReload', '默认开启，仅 `vite dev` 生效'],
            ],
          },
          {
            kind: 'list',
            items: ['`defineDynamicResource()` 声明包含 `<dynamic_resource>` 的资源分组。'],
          },
        ],
        limits: ['host permissions 始终需要手动声明。'],
      },
      {
        id: 'workflow',
        code: '06',
        title: '开发时会发生什么',
        summary: '改了什么，扩展就怎么更新。',
        blocks: [
          {
            kind: 'table',
            head: ['改动', '更新方式'],
            rows: [
              ['页面及其独占依赖', '扩展页面刷新，worker 继续运行'],
              ['background / content script / Manifest / 共享依赖', '重载扩展，关闭已有扩展页面'],
              ['构建失败', '不推送更新，保留上一份成功产物'],
              ['运行时注入脚本的入口', '重载扩展，需要重新注册'],
              ['content script（开启原地更新）', '匹配页面里的脚本和样式直接替换'],
              ['React 组件（开启原地更新）', 'Fast Refresh，保留 hooks state'],
            ],
          },
          {
            kind: 'list',
            items: ['开发服务器在相同地址重启后会自动重连；端口或协议变了需要重新加载开发扩展。'],
          },
        ],
        limits: ['整扩展重载不会保留页面状态，重新打开扩展页面即可。'],
      },
      {
        id: 'content-hmr',
        code: '07',
        title: '启用 content script 原地更新',
        summary: '需要两个条件：配置开关和生命周期注册。',
        blocks: [
          { kind: 'code', filename: 'vite.config.ts', code: hmrConfig },
          { kind: 'code', filename: 'src/content.ts', code: lifecycleShort },
          {
            kind: 'list',
            items: [
              '给每个逻辑脚本一个稳定的 ID。',
              '`data` 用来显式保留输入，`signal` 用来移除监听器，`onDispose` 用来释放 DOM 和定时器。',
              '脚本里用了 React 时自动启用 Fast Refresh；完整语义见能力页的 [content script 原地更新](/features/#content-hmr)。',
            ],
          },
        ],
        limits: ['没有注册生命周期的脚本会回退到整扩展重载。'],
      },
      {
        id: 'dynamic-scripts',
        code: '08',
        title: '运行时注入脚本',
        summary: '两种声明方式：自动识别原生调用，或者显式声明入口。',
        blocks: [
          { kind: 'code', filename: 'modules/background/background.ts', code: dynamicShort },
          { kind: 'code', filename: 'vite.config.ts', code: dynamicFallback },
          {
            kind: 'list',
            items: [
              '自动识别覆盖 `executeScript`、`insertCSS` 和 `registerContentScripts` 里的静态路径。',
              '显式声明的入口会记录在 `chrome-extension-dynamic-scripts.json`，用 `chrome.runtime.getURL` 组装路径。',
            ],
          },
        ],
        limits: ['扩展重载或更新后需要重新注册；改动这类入口会触发整扩展重载。'],
      },
      {
        id: 'permissions',
        code: '09',
        title: '权限：自动与手动',
        summary: '哪些权限插件会补，哪些必须自己写。',
        blocks: [
          {
            kind: 'list',
            items: [
              '自动：`chrome.*` / `browser.*` 成员访问对应的权限，与手写权限合并去重。',
              '手动：host permissions、`activeTab`、原生消息和依赖上下文的权限。',
              '来源：产物里的 `chrome-extension-diagnostics.json` 记录每个权限是手写还是推导。',
            ],
          },
        ],
        limits: ['`autoPermissions: false` 完全关闭自动补齐。'],
      },
      {
        id: 'verify',
        code: '10',
        title: '检查产物',
        summary: '交付前值得跑一遍的两条命令。',
        blocks: [
          {
            kind: 'commands',
            label: '静态检查与体检',
            lines: [
              'pnpm run verify:extension -- --dist dist',
              'pnpm exec chrome-extension-doctor --dist dist --json',
            ],
          },
          {
            kind: 'list',
            items: [
              '`verify:extension` 检查 Manifest、本地引用和图标格式。',
              'Doctor 除了静态检查，还能用 `--dev-url` 看开发服务，用 `--cdp` 连到正在运行的 Chrome。',
              '最后在 `chrome://extensions` 里加载 `dist`，打开 popup 和 Service Worker 面板确认没有报错。',
            ],
          },
        ],
        limits: ['浏览器里直接打开 HTML 不等于扩展运行时验证。'],
      },
      {
        id: 'faq',
        code: '11',
        title: '常见现象',
        summary: '遇到这些问题时的排查方向。',
        blocks: [
          {
            kind: 'table',
            head: ['现象', '原因与处理'],
            rows: [
              ['SVG 图标不显示', 'Chrome 只加载栅格 manifest 图标；改用 public/ 下的 PNG'],
              ['改了 content script 页面没变化', '默认需要刷新宿主页面；开启原地更新后可以直接替换'],
              ['扩展页面被关掉', 'worker、Manifest 或共享依赖改动会重载整个扩展，重新打开即可'],
              ['侧栏打不开', '需要 sidePanel 权限；sidePanel.open() 必须在用户手势里调用'],
              ['构建报错缺少 Tailwind 依赖', '安装 @tailwindcss/postcss，或者设置 tailwind: false'],
              ['文案显示成 __MSG_extName__', '占位符由 Chrome 在运行时解析，用 chrome.i18n.getMessage 读取，或看 chrome://extensions 里的名称'],
            ],
          },
        ],
      },
    ],
  },
  en: {
    meta: {
      title: 'Guide — Vite React Chrome Extension',
      description: 'Installation, CLI flags, project structure, plugin options, the development workflow and common questions.',
    },
    eyebrow: 'GUIDE',
    title: 'Guide',
    intro: 'From creating a project to running it in Chrome: installation, directory conventions, options and what happens while you develop.',
    sections: [
      {
        id: 'quick-start',
        code: '01',
        title: 'Quick start',
        summary: 'From an empty directory to an extension Chrome can load.',
        blocks: [
          {
            kind: 'commands',
            label: 'Create and run',
            lines: [
              'pnpm dlx @vite-react-chrome-extension/template create my-extension --eslint --prettier',
              'cd my-extension',
              'pnpm install',
              'pnpm run dev',
            ],
          },
          {
            kind: 'list',
            items: [
              'Wait for the first build, enable Developer mode in `chrome://extensions` and load `dist`.',
              'Edit a page, the background worker or a content script and the extension refreshes pages or reloads according to the change.',
              'Use `pnpm run build` for production output.',
            ],
          },
        ],
        limits: ['Opening the HTML in a browser only shows rendering; it cannot validate extension contexts, permissions, the service worker or CSP.'],
      },
      {
        id: 'install',
        code: '02',
        title: 'Install and integrate',
        summary: 'Generate a new project, or add the plugin to an existing Vite project.',
        blocks: [
          { kind: 'text', text: 'Generate a new project:' },
          { kind: 'commands', lines: ['pnpm dlx @vite-react-chrome-extension/template create my-extension --eslint --prettier'] },
          { kind: 'text', text: 'Add it to an existing Vite project:' },
          { kind: 'code', filename: 'vite.config.ts', code: existingProject },
          { kind: 'text', text: 'Before the plugin is published, verify it locally from packed tarballs:' },
          {
            kind: 'commands',
            label: 'In the repository root',
            lines: [
              'pnpm install',
              'pnpm run build',
              'pnpm --filter @vite-react-chrome-extension/template pack --out .cache/template.tgz',
              'pnpm --filter @vite-react-chrome-extension/plugin pack --out .cache/plugin.tgz',
            ],
          },
          {
            kind: 'commands',
            label: 'In another empty directory',
            lines: [
              'pnpm dlx <repo>/.cache/template.tgz create my-extension --eslint --prettier',
              'cd my-extension',
              'pnpm add -D --save-exact <repo>/.cache/plugin.tgz',
              'pnpm run build',
            ],
          },
          {
            kind: 'text',
            text: '`<repo>` is the absolute path to this repository. Packed tarballs are for local verification only; never commit machine-specific paths into a project.',
          },
        ],
        limits: [
          'Keep your existing Vite plugins and inputs when integrating, and add `@types/chrome` to `compilerOptions.types`.',
        ],
      },
      {
        id: 'cli',
        code: '03',
        title: 'CLI flags',
        summary: 'Optional tooling and styles are independent choices.',
        blocks: [
          {
            kind: 'table',
            head: ['Flag', 'Effect'],
            monoCols: [0],
            rows: [
              ['--eslint | --no-eslint', 'ESLint config and scripts'],
              ['--prettier | --no-prettier', 'Prettier config and scripts'],
              ['--tailwind | --no-tailwind', 'Tailwind CSS 4 or a plain stylesheet'],
              ['--css | --less | --sass', 'Stylesheet preprocessor'],
            ],
          },
          {
            kind: 'list',
            items: [
              'Without flags the CLI asks for each choice.',
              'A non-empty target, an invalid name, an unknown option or conflicting choices fail immediately and leave no partial output.',
            ],
          },
        ],
        limits: ['Pass every choice as a flag when you run the CLI from a script.'],
      },
      {
        id: 'project-structure',
        code: '04',
        title: 'Project structure',
        summary: 'Directory conventions of a generated project; delete a module directory when you do not need that entry.',
        blocks: [
          { kind: 'code', filename: 'tree', code: projectTree },
          { kind: 'code', filename: 'vite.config.ts', code: templateConfig },
          {
            kind: 'list',
            items: [
              '`modules/*/index.html` is discovered automatically and written into the Manifest.',
              '`public/_locales` provides Chinese and English copy, and Chrome resolves `__MSG_*__` placeholders at runtime.',
              '`pnpm-workspace.yaml` allows esbuild\'s install script, so `pnpm install` works without manual build approval.',
              'Stylesheets are named after their module, so pages never overwrite each other.',
            ],
          },
        ],
        limits: ['The stylesheet choice applies to all four page modules and cannot differ per module.'],
      },
      {
        id: 'plugin-api',
        code: '05',
        title: 'Plugin options',
        summary: 'The public configuration of `chromeExtension()`.',
        blocks: [
          {
            kind: 'table',
            head: ['Option', 'Description'],
            monoCols: [0],
            rows: [
              ['manifest', 'Final Manifest layer: object, Promise or `(mode) => manifest`'],
              ['background', 'A string keeps a stable output path; `defineBackground()` adds the source'],
              ['contentScripts', 'An array replaces `content_scripts`; `{ standalone, hmr, dynamic }` controls build behavior'],
              ['pages / pageRoot', 'Page discovery and convention directory; `pages: false` turns it off'],
              ['popup', 'Explicit popup entry'],
              ['autoPermissions', 'Permission inference, on by default; `false` turns it off'],
              ['tailwind', 'Tailwind CSS 4, on by default; `false` turns it off'],
              ['assetFileNames', 'Overrides asset naming'],
              ['outDir', 'Extension output directory'],
              ['liveReload', 'On by default and only active for `vite dev`'],
            ],
          },
          {
            kind: 'list',
            items: ['`defineDynamicResource()` declares a resource group containing `<dynamic_resource>`.'],
          },
        ],
        limits: ['Host permissions are always declared manually.'],
      },
      {
        id: 'workflow',
        code: '06',
        title: 'What happens while you develop',
        summary: 'What you change decides how the extension updates.',
        blocks: [
          {
            kind: 'table',
            head: ['Change', 'Update'],
            rows: [
              ['A page and its exclusive dependencies', 'Extension pages refresh; the worker keeps running'],
              ['Background / content script / Manifest / shared dependencies', 'The extension reloads and closes open extension pages'],
              ['A failed build', 'Nothing is pushed; the last successful output is kept'],
              ['A runtime-injected script entry', 'The extension reloads and registrations must be recreated'],
              ['A content script (in-place updates on)', 'Scripts and styles in matching pages are replaced'],
              ['A React component (in-place updates on)', 'Fast Refresh with hooks state preserved'],
            ],
          },
          {
            kind: 'list',
            items: ['The client reconnects after the dev server restarts on the same address; a changed port or protocol needs a reload of the development extension.'],
          },
        ],
        limits: ['A full reload does not preserve page state; reopen the extension pages.'],
      },
      {
        id: 'content-hmr',
        code: '07',
        title: 'Enable in-place content updates',
        summary: 'Two conditions: the configuration switch and lifecycle registration.',
        blocks: [
          { kind: 'code', filename: 'vite.config.ts', code: hmrConfig },
          { kind: 'code', filename: 'src/content.ts', code: lifecycleShort },
          {
            kind: 'list',
            items: [
              'Give each logical script a stable ID.',
              '`data` preserves input explicitly, `signal` removes listeners and `onDispose` releases DOM and timers.',
              'Fast Refresh turns on automatically when the script uses React; full semantics are on the features page: [in-place content updates](/en/features/#content-hmr).',
            ],
          },
        ],
        limits: ['Scripts without lifecycle registration fall back to a full extension reload.'],
      },
      {
        id: 'dynamic-scripts',
        code: '08',
        title: 'Runtime-injected scripts',
        summary: 'Two ways to declare them: automatic detection of native calls, or explicit entries.',
        blocks: [
          { kind: 'code', filename: 'modules/background/background.ts', code: dynamicShort },
          { kind: 'code', filename: 'vite.config.ts', code: dynamicFallback },
          {
            kind: 'list',
            items: [
              'Automatic detection covers static paths in `executeScript`, `insertCSS` and `registerContentScripts`.',
              'Explicit entries are recorded in `chrome-extension-dynamic-scripts.json`; assemble paths with `chrome.runtime.getURL`.',
            ],
          },
        ],
        limits: ['Registrations must be recreated after an extension reload or update, and changing such an entry reloads the extension.'],
      },
      {
        id: 'permissions',
        code: '09',
        title: 'Permissions: automatic and manual',
        summary: 'Which permissions the plugin adds, and which you must write yourself.',
        blocks: [
          {
            kind: 'list',
            items: [
              'Automatic: permissions behind `chrome.*` / `browser.*` member access, merged and deduplicated with the ones you declare.',
              'Manual: host permissions, `activeTab`, native messaging and context-dependent permissions.',
              'Provenance: `chrome-extension-diagnostics.json` in the output records whether each permission was declared or inferred.',
            ],
          },
        ],
        limits: ['`autoPermissions: false` turns inference off completely.'],
      },
      {
        id: 'verify',
        code: '10',
        title: 'Check the output',
        summary: 'Two commands worth running before you ship.',
        blocks: [
          {
            kind: 'commands',
            label: 'Static check and checkup',
            lines: [
              'pnpm run verify:extension -- --dist dist',
              'pnpm exec chrome-extension-doctor --dist dist --json',
            ],
          },
          {
            kind: 'list',
            items: [
              '`verify:extension` checks the Manifest, local references and icon formats.',
              'Doctor goes further: `--dev-url` inspects the dev server and `--cdp` attaches to a running Chrome.',
              'Finally load `dist` in `chrome://extensions` and open the popup and the service worker panel to confirm there are no errors.',
            ],
          },
        ],
        limits: ['Opening the HTML in a browser is not extension runtime validation.'],
      },
      {
        id: 'faq',
        code: '11',
        title: 'Common symptoms',
        summary: 'Where to look when something looks wrong.',
        blocks: [
          {
            kind: 'table',
            head: ['Symptom', 'Cause and fix'],
            rows: [
              ['SVG icons do not show', 'Chrome only loads raster manifest icons; use PNG files in public/'],
              ['Nothing changes after a content-script edit', 'The default path needs a host page refresh; enable in-place updates to replace directly'],
              ['Extension pages close', 'Worker, Manifest or shared dependency edits reload the whole extension; reopen them'],
              ['The side panel will not open', 'It needs the sidePanel permission, and sidePanel.open() must run inside a user gesture'],
              ['The build fails on a missing Tailwind dependency', 'Install @tailwindcss/postcss, or set tailwind: false'],
              ['Copy shows __MSG_extName__', 'Chrome resolves the placeholder at runtime; read it with chrome.i18n.getMessage, or check the name in chrome://extensions'],
            ],
          },
        ],
      },
    ],
  },
}
