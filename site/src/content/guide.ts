import { createCommand } from './home'
import { repoBranch, repoUrl } from '../i18n'
import type { DocsContent, Lang } from './types'

const projectTree = `my-extension/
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

const popupConfig = `import { defineConfig } from 'vite'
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
})`

const readerConfig = `import { defineConfig } from 'vite'
import chromeExtension, { defineBackground } from '@vite-react-chrome-extension/plugin'

export default defineConfig({
  base: './',
  plugins: [
    chromeExtension({
      manifest: {
        name: 'Reader',
        version: '1.0.0',
        action: { default_title: 'Reader' },
        permissions: ['activeTab'],
      },
      pages: false,
      background: defineBackground('src/background.ts'),
      tailwind: false,
    }),
  ],
})`

const worker = `chrome.action.onClicked.addListener(async ({ id: tabId }) => {
  if (tabId == null) return
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ['./reader.ts'],
  })
})`

const reader = `const width: string = '70ch'
document.body.style.maxWidth = width
document.body.style.marginInline = 'auto'`

const register = `chrome.runtime.onInstalled.addListener(async () => {
  const rules = await chrome.scripting.getRegisteredContentScripts()
  if (rules.some(rule => rule.id === 'reader')) return
  await chrome.scripting.registerContentScripts([{
    id: 'reader',
    matches: ['https://example.com/*'],
    js: ['./reader.ts'],
  }])
})`

const explicit = `chromeExtension({
  contentScripts: { dynamic: { reader: 'src/reader.ts' } },
  tailwind: false,
})`

const fromMap = `async function inject(tabId: number, id: string) {
  const url = chrome.runtime.getURL('chrome-extension-dynamic-scripts.json')
  const { scripts } = await (await fetch(url)).json()
  const files = scripts[id]?.js
  if (files) await chrome.scripting.executeScript({ target: { tabId }, files })
}`

const hmrConfig = `chromeExtension({
  manifest: {
    name: 'Page notes',
    version: '1.0.0',
    content_scripts: [{
      matches: ['https://example.com/*'],
      js: ['src/notes.ts'],
    }],
  },
  contentScripts: { hmr: true },
  tailwind: false,
})`

const notes = `import { defineContentScript } from '@vite-react-chrome-extension/plugin/client'

void defineContentScript('notes', ({ data, onDispose }) => {
  const input = document.createElement('input')
  input.placeholder = 'Add a note'
  input.value = typeof data.draft === 'string' ? data.draft : ''
  document.body.prepend(input)
  onDispose(previous => {
    previous.draft = input.value
    input.remove()
  })
})`

const doctor = 'pnpm exec chrome-extension-doctor --dist dist --json'

const migratedConfig = `import { defineConfig } from 'vite'
import chromeExtension from '@vite-react-chrome-extension/plugin'

export default defineConfig({
  base: './',
  plugins: [
    chromeExtension({
      tailwind: false,
      manifest: {
        content_scripts: [{
          matches: ['https://example.com/*'],
          js: ['src/reader.ts'],
          run_at: 'document_idle',
        }],
      },
    }),
  ],
})`

function buildGuide(lang: Lang): DocsContent {
  const t = (zh: string, en: string) => lang === 'zh' ? zh : en
  return {
    meta: {
      title: t('创建 Chrome 扩展或接入 Vite | Vite React Chrome Extension', 'Chrome Extension Guide: Vite + React MV3 | Vite React Chrome Extension'),
      description: t('Chrome MV3 使用指南：从 React + TypeScript 模板创建 Vite 扩展，把已有 Vite 页面用作弹窗，或点击扩展图标注入阅读模式脚本。', 'Chrome MV3 guide: create a Vite + React extension, reuse an existing Vite page as the popup, or inject a reader script on a toolbar click.'),
    },
    eyebrow: 'Chrome MV3',
    title: t('使用指南', 'Getting started'),
    intro: t('新项目从 React 模板开始。已有 Vite 项目可以直接用原来的页面做弹窗，也可以让后台在点击图标时注入阅读模式脚本。', 'Start with the React template or add the plugin to an existing Vite project. Choose whether a toolbar click opens your page or runs a reader script.'),
    sections: [
      {
        id: 'quick-start', code: '01', title: t('新建 React 扩展', 'Start with React'),
        summary: t('选择一个新的目录名。跟着提示选择工具和样式，脚手架会创建 React + TypeScript 项目。', 'Choose a new directory name. The CLI asks about tools and styles, then creates a React and TypeScript project.'),
        blocks: [
          { kind: 'commands', lines: [createCommand, 'cd my-extension', 'pnpm install', 'pnpm run dev'] },
          { kind: 'list', items: [
            t('等终端显示首次构建完成，打开 `chrome://extensions`，开启开发者模式。', 'Wait for the first build, open `chrome://extensions` and switch on Developer mode.'),
            t('点「加载已解压的扩展程序」，选择 `my-extension/dist`。从扩展菜单打开刚创建的弹窗。', 'Click Load unpacked and select `my-extension/dist`. Open the popup from the extensions menu.'),
            t('把 `modules/popup/index.tsx` 里的 `Vite + React + Chrome` 改成项目名并保存。重新打开弹窗，确认新文字已经出现。', 'Replace `Vite + React + Chrome` in `modules/popup/index.tsx` with your project name and save. Reopen the popup to see the change.'),
          ] },
          { kind: 'image', src: `/popup-${lang}.png`, alt: t('把顶部文字改成 my-extension 后的 Chrome 扩展弹窗', 'The Chrome extension popup after changing the label to my-extension') },
          { kind: 'note', text: t('脚手架需要 Node.js 18+。同时满足所选 Vite 和包管理器的版本要求。插件支持 Vite 5、6、7。', 'The CLI requires Node.js 18+. Also meet the Node requirements of your Vite version and package manager. The plugin supports Vite 5, 6 and 7.') },
        ],
      },
      {
        id: 'existing-popup', code: '02', title: t('把已有 Vite 页面用作弹窗', 'Reuse a Vite page as the popup'),
        summary: t('假设你用 Vite 和 React 写了一个计数器，根目录的 `index.html` 加载 `src/main.tsx`。保留这两个文件和原来的组件，在项目里安装插件。', 'Suppose your Vite counter loads `src/main.tsx` from the root `index.html`. Keep both files and your React components in place. Install the plugin in that project.'),
        blocks: [
          { kind: 'commands', lines: ['pnpm add -D @vite-react-chrome-extension/plugin @types/chrome'] },
          { kind: 'text', text: t('在现有 `vite.config.ts` 的插件列表里加上 `chromeExtension()`。保留 `react()` 和其他插件，用 `tailwind: false` 沿用项目自己的样式处理方式。', 'Add `chromeExtension()` alongside `react()` and your other plugins in `vite.config.ts`. Set `tailwind: false` to keep your existing CSS setup.') },
          { kind: 'code', filename: 'vite.config.ts', code: popupConfig },
          { kind: 'commands', lines: ['pnpm exec vite build', doctor] },
          { kind: 'list', items: [
            t('打开 `dist/manifest.json`，确认 `action.default_popup` 为 `index.html`。', 'Check that `action.default_popup` in `dist/manifest.json` points to `index.html`.'),
            t('在 `chrome://extensions` 开启开发者模式，点击「加载已解压的扩展程序」，选择 `dist`。点击扩展图标，试试原来的计数按钮。', 'Enable Developer mode at `chrome://extensions`, click Load unpacked and select `dist`. Open the extension from the toolbar and try the counter button.'),
          ] },
          { kind: 'note', text: t('指定 `pages` 会替代页面自动发现。需要设置页时，也把它列在 `pages` 里。要让工具栏图标直接执行脚本，请看[阅读模式](#install)。', 'An explicit `pages` map replaces page discovery. Include your options page in the map if needed. To run a script directly on a toolbar click, see [reader mode](#install).') },
        ],
      },
      {
        id: 'install', code: '03', title: t('点击图标开启阅读模式', 'Run reader mode on click'),
        summary: t('做一个阅读模式扩展。用户点击工具栏图标后，扩展把当前网页的正文宽度限制为 `70ch`。这个例子只用原生 DOM。', 'Build a reader mode that limits the body of the current page to `70ch` when you click the toolbar icon. The example uses plain DOM APIs.'),
        blocks: [
          { kind: 'text', text: t('已安装 0.1.x 的项目请看[升级到 v0.2.0](#upgrade-0-2)，可以保留已有的脚本路径。', 'Already on 0.1.x? Follow [Upgrading to v0.2.0](#upgrade-0-2) to keep your existing script paths.') },
          { kind: 'commands', lines: ['pnpm add -D @vite-react-chrome-extension/plugin @types/chrome'] },
          { kind: 'text', text: t('把 `chromeExtension()` 加到现有插件列表，保留项目已有的框架插件。下面是最小配置。若 `tsconfig.json` 已限制 `compilerOptions.types`，把 `chrome` 加进去。', 'Add `chromeExtension()` alongside your existing framework plugins. Here is the minimal config. If you restrict `compilerOptions.types` in `tsconfig.json`, include `chrome`.') },
          { kind: 'code', filename: 'vite.config.ts', code: readerConfig },
          { kind: 'text', text: t('这里用 `pages: false` 关闭页面自动发现。工具栏图标如果绑定了 popup，Chrome 会打开弹窗，worker 就收不到这次 `onClicked`。', 'Use `pages: false` to disable page discovery for this example. A toolbar action with a popup would open it and skip `onClicked`.') },
          { kind: 'code', filename: 'src/background.ts', code: worker },
          { kind: 'code', filename: 'src/reader.ts', code: reader },
          { kind: 'commands', lines: ['pnpm exec vite build', doctor] },
          { kind: 'list', items: [
            t('查看 `dist/background.js`。调用里的 `./reader.ts` 已改成 `scripts/reader.js`，同名产物位于 `dist/scripts/`。', 'Inspect `dist/background.js`. The call now points to `scripts/reader.js`, which you can find in `dist/scripts/`.'),
            t('在 `chrome://extensions` 加载 `dist`，打开普通 HTTPS 文章页，点击 Reader 图标。在开发者工具里检查 `document.body.style.maxWidth`，预期为 `70ch`。刷新网页可恢复原样。', 'Load `dist` at `chrome://extensions`. On an ordinary HTTPS article, click Reader. Check `document.body.style.maxWidth` in DevTools for `70ch`. Reload the page to undo the change.'),
            t('继续开发时运行 `pnpm exec vite`，首次切换到开发产物后在扩展管理页重新加载一次。', 'For development, run `pnpm exec vite` and reload the extension once when switching to the development build.'),
          ] },
        ],
      },
      {
        id: 'dynamic-scripts', code: '04', title: t('点击注入与按站注册', 'Inject or register'),
        summary: t('上一节只改当前标签页。如果用户想在某个网站始终使用阅读模式，可以复用 `reader.ts`，把 worker 改为注册脚本。', 'The click handler affects the current tab once. To run reader mode on future visits to one site, reuse `reader.ts` and register it from the worker.'),
        blocks: [
          { kind: 'text', text: t('在 `manifest` 中声明 `host_permissions: ["https://example.com/*"]`。下面的版本不依赖点击授权，可移除只为点击示例添加的 `activeTab`。', 'Declare `host_permissions: ["https://example.com/*"]` in `manifest`. You can remove `activeTab` if you only needed it for the click handler.') },
          { kind: 'code', filename: 'src/background.ts', code: register },
          { kind: 'text', text: t('重新构建并加载扩展，再访问匹配的网站。`matches` 决定在哪些页面运行，`host_permissions` 决定允许访问哪些网站。重载或更新扩展后检查注册状态，按需重新注册。', 'Rebuild and load the extension, then visit a matching page. `matches` selects the pages to run on. `host_permissions` grants site access. Check registrations after extension reloads and updates and restore any missing ones.') },
          { kind: 'text', text: t('这两种写法都能直接引用源码，无需 `?script` 导入。运行时才选定脚本时，把候选文件列在 `contentScripts.dynamic`，再按 ID 从产物映射中取路径。', 'Both calls accept source paths without a `?script` import. If the script is chosen at runtime, list candidates in `contentScripts.dynamic` and look up the emitted paths by ID.') },
          { kind: 'code', filename: 'vite.config.ts', code: explicit },
          { kind: 'code', filename: 'src/background.ts', code: fromMap },
        ],
        limits: [
          t('动态入口改动会重载扩展。需要在页面里边改边看时，先看[静态内容脚本热更新](#content-hmr)。', 'Changing a dynamic entry reloads the extension. For in-place edits see [static content script HMR](#content-hmr).'),
          t('默认的 `web_accessible_resources` 分组允许 HTTP 和 HTTPS 页面访问动态脚本资源。发布前请检查实际暴露的文件和匹配范围。', 'The default `web_accessible_resources` group exposes dynamic script resources to HTTP and HTTPS pages. Review the files and match patterns before release.'),
        ],
      },
      {
        id: 'permissions', code: '05', title: t('权限从哪里来', 'Trace permissions'),
        summary: t('回到点击版 Reader。配置里只写了 `activeTab`，为什么打包后还有 `scripting`？', 'The click version of Reader only declares `activeTab`. Where did `scripting` come from?'),
        blocks: [
          { kind: 'commands', lines: [doctor] },
          { kind: 'code', filename: 'Doctor · permissions.inferred', code: `[
  {
    "permission": "scripting",
    "sources": [
      { "file": "src/background.ts", "api": "chrome.scripting.executeScript" }
    ]
  }
]` },
          { kind: 'text', text: t('上面摘自报告的 `permissions.inferred`。插件从参与构建的模块里识别 API 调用。`permissions.explicit` 列出手写权限，`permissions.actual` 显示最终结果。', 'This is the `permissions.inferred` section of the report. The plugin reads API references in modules included in the build. Compare `permissions.explicit` with the final `permissions.actual`.') },
          { kind: 'note', text: t('`activeTab`、主机权限和 `nativeMessaging` 需要手动声明。要逐项审核后自己维护，请设 `autoPermissions: false` 并把 `scripting` 加回权限列表。', 'Declare `activeTab`, host permissions and `nativeMessaging` yourself. For manual review, set `autoPermissions: false` and add `scripting` to the permission list yourself.') },
        ],
      },
      {
        id: 'cli', code: '06', title: t('脚手架参数', 'CLI flags'),
        summary: t('需要在脚本中创建项目时，把四项选择全部写明就能跳过提问。', 'Specify all four choices to create a project without interactive prompts.'),
        blocks: [
          { kind: 'commands', lines: [`${createCommand} --eslint --prettier --no-tailwind --css`] },
          { kind: 'table', head: [t('参数', 'Flags'), t('作用', 'Effect')], monoCols: [0], rows: [
            ['--eslint | --no-eslint', t('ESLint 配置与脚本', 'ESLint configuration and scripts')],
            ['--prettier | --no-prettier', t('Prettier 配置与脚本', 'Prettier configuration and scripts')],
            ['--tailwind | --no-tailwind', t('启用或移除 Tailwind CSS 4', 'Include or omit Tailwind CSS 4')],
            ['--css | --less | --sass', t('四个页面使用同一种样式格式', 'One stylesheet format for all four pages')],
          ] },
        ],
        limits: [t('目录名使用小写 npm 包名。目标必须为空或尚不存在，参数冲突或创建取消时不会写入半成品。', 'Use a lowercase npm package name and a new or empty directory. Conflicting options and cancelled prompts leave no partial project.')],
      },
      {
        id: 'project-structure', code: '07', title: t('模板目录', 'Template layout'),
        summary: t('以下是选择 CSS 后生成的项目。每个页面有自己的 HTML、React 入口和样式表。', 'With CSS selected, each extension page gets its own HTML, React entry and stylesheet.'),
        blocks: [
          { kind: 'code', filename: 'my-extension', code: projectTree },
          { kind: 'list', items: [
            t('只做弹窗时，可以删除 `options`、`sidepanel` 和 `devtools` 目录。检查 `vite.config.ts`，一并移除不用的显式权限。', 'For a popup-only extension, delete `options`, `sidepanel` and `devtools`. Review explicit permissions in `vite.config.ts` and remove unused ones.'),
            t('扩展名称和描述在 `public/_locales` 中修改。页面代码可用 `chrome.i18n.getMessage` 读取文案。', 'Edit the extension name and description under `public/_locales`. Use `chrome.i18n.getMessage` for page text.'),
            t('模板已在 Rollup 输入中注册 worker，`background.js` 是输出名。自行创建项目时可用 `defineBackground()` 代替这段输入配置。', 'The template already includes the worker in Rollup inputs. `background.js` is its output name. In a custom setup, `defineBackground()` can handle the source entry for you.'),
          ] },
        ],
      },
      {
        id: 'plugin-api', code: '08', title: t('插件选项', 'Plugin options'),
        summary: t('把这些选项传给 `chromeExtension()`。输出目录由 Vite 的 `build.outDir` 控制，默认是 `dist`。', 'Pass these options to `chromeExtension()`. Set the output folder with Vite’s `build.outDir`, which defaults to `dist`.'),
        blocks: [
          { kind: 'table', head: [t('选项', 'Option'), t('用法', 'Usage')], monoCols: [0], rows: [
            ['manifest', t('最终覆盖层，接受对象、Promise 或 `({ mode }) => manifest`', 'Final overrides via object, Promise or `({ mode }) => manifest`')],
            ['background', t('用 `defineBackground()` 编译源码，字符串指向输出文件', 'Use `defineBackground()` for source or a string for a built file')],
            ['manifest.content_scripts', t('默认扫描 `modules/contentScripts/`。传入非空数组时只构建列出的入口及其依赖', 'By default the plugin scans `modules/contentScripts/`. A non-empty list selects just those entries and their dependencies')],
            ['allResourceMatch', t('非空数组统一覆盖静态脚本和网站资源的 `matches`。省略或 `[]` 保留各自规则', 'A non-empty list overrides `matches` for static scripts and site-based resources. Omit it or use `[]` to keep individual rules')],
            ['contentScripts', t('只接受 `standalone`、`hmr` 和 `dynamic` 构建选项。旧数组移到 `manifest.content_scripts`', 'Build settings only. Use `standalone`, `hmr` and `dynamic`. Move legacy arrays to `manifest.content_scripts`')],
            ['pages / pageRoot', t('指定入口表或扫描根目录，`pages: false` 关闭发现', 'Provide an entry map or scan root. `pages: false` disables discovery')],
            ['popup', t('指定弹窗页面入口', 'Specify the popup page')],
            ['autoPermissions', t('默认开启 API 权限推导', 'Infer API permissions by default')],
            ['tailwind', t('默认开启。已有 PostCSS 配置或不使用 Tailwind 时设为 `false`', 'Enabled by default. Use `false` for your own PostCSS setup or to skip Tailwind')],
            ['assetFileNames', t('自定义 Rollup 资源文件名', 'Override Rollup asset naming')],
            ['liveReload', t('默认开启开发构建和重载，设为 `false` 仅预览网页', 'Build and reload during development. Set to `false` for ordinary web preview')],
          ] },
        ],
      },
      {
        id: 'workflow', code: '09', title: t('保存代码后', 'After a save'),
        summary: t('开发时让 `vite` 保持运行。只有构建成功，插件才会替换输出并通知 Chrome。', 'Keep `vite` running. Only a successful build replaces the output and notifies Chrome.'),
        blocks: [
          { kind: 'table', head: [t('改动', 'Change'), t('结果', 'Result')], rows: [
            [t('弹窗等页面及其独占依赖', 'An extension page or its private dependencies'), t('扩展页面刷新，worker 继续运行，页面状态会重置', 'Extension pages refresh and lose page state. The worker keeps running')],
            [t('worker、Manifest、共享依赖或动态脚本', 'Worker, manifest, shared dependency or dynamic script'), t('重载整个扩展，重新打开已关闭的扩展页面', 'The extension reloads. Reopen any closed extension pages')],
            [t('静态内容脚本', 'Static content script'), t('默认重载扩展，再刷新宿主网页。符合下节条件时可以原地更新', 'By default the extension reloads. Refresh the host page too, or opt into HMR below')],
            [t('构建失败', 'Build failure'), t('保留上次成功的产物，不触发刷新', 'The last successful build stays loaded')],
          ] },
        ],
        limits: [t('开发服务器在相同地址重启时会重连。端口或协议改变后，重新加载开发扩展。', 'The client reconnects after a restart at the same address. Reload the development extension if the port or protocol changes.')],
      },
      {
        id: 'content-hmr', code: '10', title: t('保留网页里的草稿', 'Keep a draft with HMR'),
        summary: t('这是一个独立的静态脚本示例。让 Chrome 在 example.com 注入输入框，再试着修改占位文字。', 'This separate example injects a text field on example.com with a static content script. Try changing the placeholder.'),
        blocks: [
          { kind: 'code', filename: 'vite.config.ts', code: hmrConfig },
          { kind: 'code', filename: 'src/notes.ts', code: notes },
          { kind: 'text', text: t('加载开发版扩展，访问 `https://example.com/`，输入一行字。修改 `placeholder` 并保存，再清空输入框查看新提示。旧输入框被移除，草稿通过 `data` 交给了下一次挂载。', 'Load the development build, visit `https://example.com/` and type a draft. Edit `placeholder` and save. Your draft survives. Clear it to see the new prompt. Disposal removes the old input and hands the draft to the next mount via `data`.') },
          { kind: 'text', text: t('开发构建为每个热更新条目保留 `chrome-extension-hmr/<序号>/`，只向匹配网站开放该条目的更新文件。生产构建不生成这些目录。', 'During development, HMR reserves `chrome-extension-hmr/<index>/` for each entry and exposes its updates to matching sites. Production builds omit these directories.') },
        ],
        limits: [t('稳定的 ID 和清理逻辑都需要自己提供。React 项目请看 [Fast Refresh 的条件](/features/#react-refresh)。', 'Provide a stable ID and clean up your side effects. For React, check the [Fast Refresh requirements](/en/features/#react-refresh).')],
      },
      {
        id: 'verify', code: '11', title: t('发布前检查', 'Before release'),
        summary: t('停止开发服务器，再构建生产版本。下列命令适用于脚手架生成的项目。', 'Stop the dev server and create a production build. Run these commands in a generated project.'),
        blocks: [
          { kind: 'commands', lines: ['pnpm run build', 'pnpm run doctor'] },
          { kind: 'text', text: t('`doctor` 检查刚生成的 `dist` 并输出 JSON。老项目没有这条脚本时，直接运行 `pnpm exec chrome-extension-doctor --dist dist --json`。', 'The `doctor` script checks the new `dist` and prints JSON. For older projects, run `pnpm exec chrome-extension-doctor --dist dist --json` directly.') },
          { kind: 'note', text: t('如果 pnpm 项目在 `vite.config.ts` 报 `chunk` 或 `asset` 隐式 `any`，运行 `pnpm exec tsc --noEmit --preserveSymlinks false`。若通过，在 `tsconfig.json` 中把 `compilerOptions.preserveSymlinks` 改为 `false`，再构建。', 'If a pnpm project reports implicit `any` for `chunk` or `asset` in `vite.config.ts`, try `pnpm exec tsc --noEmit --preserveSymlinks false`. If that passes, set `compilerOptions.preserveSymlinks` to `false` in `tsconfig.json` and rebuild.') },
          { kind: 'text', text: t('Doctor 会检查常见 MV3 字段和可解析的本地引用。发现错误会返回非零退出码。`skipped` 表示该项未检查。', 'Doctor checks common MV3 fields and local file references. Errors produce a nonzero exit code. A check marked `skipped` did not run.') },
          { kind: 'text', text: t('在 Chrome 中重新加载生产版 `dist`，打开弹窗、查看 worker 控制台、在目标网站触发注入。最后复核 `permissions`、`host_permissions` 和 `web_accessible_resources`。', 'Reload the production `dist` in Chrome. Open the popup, inspect the worker console and trigger injection on the target site. Review `permissions`, `host_permissions` and `web_accessible_resources`.') },
        ],
      },
      {
        id: 'upgrade-0-2', code: '12', title: t('升级到 v0.2.0', 'Upgrading to v0.2.0'),
        summary: t('旧版顶层 `contentScripts` 数组会导致构建失败。把数组移到现有的 `manifest.content_scripts`，保留原来的路径、匹配范围和注入时机。', 'A top-level `contentScripts` array now fails the build. Move it into your existing `manifest.content_scripts` and keep the paths, matches and injection timing.'),
        blocks: [
          { kind: 'commands', lines: ['pnpm add -D @vite-react-chrome-extension/plugin@0.2.0'] },
          { kind: 'text', text: t('旧模板若声明了两次插件，在 `devDependencies` 留一份即可。下面的最小示例沿用 `src/reader.ts`，无需移动文件。', 'If your template listed the plugin twice, keep one copy in `devDependencies`. This minimal example keeps the script at `src/reader.ts`.') },
          { kind: 'code', filename: 'vite.config.ts', code: migratedConfig },
          { kind: 'list', items: [
            t('需要为不同网站指定不同脚本时，沿用上面的写法。`standalone`、`hmr`、`dynamic` 仍是顶层 `contentScripts` 对象的选项。', 'Use the explicit list for different scripts on different sites. Keep `standalone`, `hmr` and `dynamic` on the top-level `contentScripts` object.'),
            t('省略列表或传 `[]` 都会扫描 `modules/contentScripts/`。默认匹配 HTTP 和 HTTPS 网站，匹配网站能访问目录里的独立资源。', 'Omitting the list or passing `[]` scans `modules/contentScripts/`. HTTP and HTTPS sites match by default and can access loose files in the directory.'),
            t('非空 `allResourceMatch` 会覆盖全部静态脚本和按网站授权的资源分组，包括手写规则。仅按扩展 ID 授权的分组、主机权限和运行时注册规则不变。', 'A non-empty `allResourceMatch` overrides every static script and site-based resource group, including handwritten rules. Extension-ID-only groups, host permissions and runtime registrations stay unchanged.'),
          ] },
          { kind: 'commands', lines: ['pnpm exec vite build', doctor] },
          { kind: 'text', text: t('确认 `dist/manifest.json` 里的 `content_scripts` 和 `web_accessible_resources` 只匹配预期网站。重新加载扩展，在目标网站和其他网站各试一次。', 'Check `content_scripts` and `web_accessible_resources` in `dist/manifest.json`. Reload the extension and test both a matching and an unrelated site.') },
          { kind: 'text', text: t(`[v0.2.0 发布说明与阅读按钮示例](${repoUrl}/blob/${repoBranch}/docs/releases/v0.2.0.zh-CN.md)`, `[v0.2.0 release notes and reader button example](${repoUrl}/blob/${repoBranch}/docs/releases/v0.2.0.md)`) },
        ],
      },
      {
        id: 'faq', code: '13', title: t('排查问题', 'Troubleshooting'),
        summary: t('先看构建产物，再检查 Chrome 加载的是哪个目录。', 'Start with the files on disk and confirm which directory Chrome loaded.'),
        blocks: [
          { kind: 'table', head: [t('现象', 'Symptom'), t('检查项', 'What to check')], rows: [
            [t('点击图标没有注入脚本', 'Clicking does not inject'), t('检查是否仍有 `action.default_popup`。确认使用普通网页并已授权', 'Check for `action.default_popup`. Use an ordinary web page with the required access')],
            [t('产物里仍然有 .ts 路径', 'A .ts path remains'), t('检查路径是否由参数或字符串拼接产生，参考[动态入口](#dynamic-scripts)', 'Look for computed paths or function arguments. See [dynamic entries](#dynamic-scripts)')],
            [t('页面保留旧脚本', 'Old code is still running'), t('刷新宿主网页，让 Chrome 重新注入。动态脚本需检查注册状态', 'Refresh the host page to inject the new script. Check dynamic registrations')],
            [t('侧栏打不开', 'Side panel stays closed'), t('确认 Manifest 里有 `side_panel` 和 `sidePanel` 权限，并在用户手势内调用 `sidePanel.open()`', 'Check that the manifest has `side_panel` and the `sidePanel` permission, then call `sidePanel.open()` during a user gesture')],
            [t('缺少 Tailwind 依赖', 'Missing Tailwind dependency'), t('安装 `@tailwindcss/postcss` 或设置 `tailwind: false`', 'Install `@tailwindcss/postcss` or set `tailwind: false`')],
            [t('图标或名称显示异常', 'Wrong icon or name'), t('确认 PNG 放在 `public/icon/` 并按 `icon-16.png` 命名，检查 `_locales` 和 `default_locale`，在 Chrome 中查看名称', 'Check that PNG files are in `public/icon/` and named like `icon-16.png`, check `_locales` and `default_locale`, then inspect the name in Chrome')],
          ] },
        ],
      },
    ],
  }
}

export const guide = { zh: buildGuide('zh'), en: buildGuide('en') }
