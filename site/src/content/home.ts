export const createCommand = 'pnpm dlx @vite-react-chrome-extension/template create my-extension'

export const examples = [
  {
    label: 'popup',
    sourceFile: 'vite.config.ts',
    highlight: [2, 2],
    source: `chromeExtension({
  pages: { popup: 'index.html' },
  tailwind: false,
})`,
    file: 'dist/manifest.json',
    output: `"action": {
  "default_popup": "index.html"
}`,
    note: {
      zh: '把现有的 Vite 页面用作扩展弹窗。根目录的 index.html 继续加载原来的 React 入口和组件。',
      en: 'Use your existing Vite page as the popup. The root index.html still loads your React entry and components.',
    },
    section: 'existing-popup',
  },
  {
    label: 'executeScript',
    sourceFile: 'src/background.ts',
    highlight: [3, 3],
    source: `chrome.scripting.executeScript({
  target: { tabId },
  files: ['./reader.ts'],
})`,
    file: 'dist/background.js',
    output: `chrome.scripting.executeScript({
  target: { tabId },
  files: ["scripts/reader.js"]
})`,
    note: {
      zh: '点击扩展图标时才注入阅读模式。只在调用处写一次路径，Vite 就会编译 reader.ts 并改好引用。',
      en: 'Inject reader mode on a toolbar click. The path in files is enough for Vite to build reader.ts and rewrite the call.',
    },
    section: 'install',
  },
  {
    label: 'registerContentScripts',
    sourceFile: 'src/background.ts',
    highlight: [4, 4],
    source: `chrome.scripting.registerContentScripts([{
  id: 'reader',
  matches: ['https://example.com/*'],
  js: ['./reader.ts'],
}])`,
    file: 'dist/background.js',
    output: `chrome.scripting.registerContentScripts([{
  id: "reader",
  matches: ["https://example.com/*"],
  js: ["scripts/reader.js"]
}])`,
    note: {
      zh: '用户为某个网站开启阅读模式后，再注册脚本。匹配规则和注册时机由你决定，构建时无需再列一次入口。',
      en: 'Register the script when someone enables reader mode for a site. Keep the match rules and timing in the worker, without a second entry list.',
    },
    section: 'dynamic-scripts',
  },
  {
    label: 'permissions',
    sourceFile: 'vite.config.ts + src/background.ts',
    highlight: [2, 3],
    source: `// vite.config.ts
manifest: { permissions: ['activeTab'] }

// src/background.ts
chrome.scripting.executeScript({
  target: { tabId },
  files: ['./reader.ts'],
})`,
    file: 'dist/manifest.json',
    output: `"permissions": [
  "activeTab",
  "scripting"
]`,
    note: {
      zh: '你为点击操作声明 activeTab。插件从 executeScript 推导出 scripting，Doctor 能追溯到调用它的文件。',
      en: 'You declare activeTab for the click. The plugin infers scripting from executeScript. Doctor shows which file made the call.',
    },
    section: 'permissions',
  },
]

export const home = {
  zh: {
    title: 'Chrome 扩展开发脚手架',
    slogan: 'Write less manifest.',
    description: '用 Vite、React 和 TypeScript 开发 Chrome 扩展，写更少的 Manifest 配置。',
    summary: '用 React 模板新建扩展，或把已有 Vite 项目的首页用作弹窗。插件自动发现页面入口、推导常用权限并改写脚本路径。',
    meta: '用 Vite、React 和 TypeScript 开发 Chrome MV3 扩展：自动生成 Manifest、推导常用 API 权限、改写脚本路径，支持内容脚本 HMR、Doctor 诊断和 Agent Skills。',
    create: '新建 React 项目',
    install: '接入已有 Vite 项目',
    compare: '对照源码和构建产物',
    details: '查看完整示例',
    start: '创建第一个扩展',
    steps: [
      '按提示选择样式和工具，也可以[用参数指定](/guide/#cli)。模板已配好 `@types/chrome`，编辑器能提示 Chrome API 的参数和返回值。',
      '首次构建完成后，打开 `chrome://extensions`，开启开发者模式，点「加载已解压的扩展程序」，选中 `my-extension/dist`。',
      '把 `modules/popup/index.tsx` 里的 `Vite + React + Chrome` 改成项目名，保存后重新打开弹窗。',
    ],
    build: '哪些配置可以省下来？',
    defaults: [
      ['pages', '页面和图标跟着文件走', '保留 `modules/options/`，构建时就会生成 `options_ui`，移除目录后它也会消失。`public/icon/icon-16.png` 这类文件会写进 `icons`。'],
      ['manifest', '常用 API 权限从代码推导', '弹窗用 `chrome.storage.local` 保存设置时，可以省略 `manifest.permissions`，构建会补上 `storage`。有侧栏页面时还会补上 `sidePanel`。主机权限、`activeTab` 等仍需显式声明。'],
      ['content', '按目录注入内容脚本', '把 `reader.ts` 放进 `modules/contentScripts/`，在脚本里导入 CSS。用 `allResourceMatch` 一次指定脚本和资源适用的网站。'],
    ],
    next: '接下来想做什么？',
    topics: [
      ['pages', '点击图标打开侧栏', '移除默认弹窗，保留 side panel。看看页面目录如何对应到 manifest.json。'],
      ['content-hmr', '调试网页里的浮窗', '改动静态内容脚本时保留输入框里的草稿，拆掉旧的监听器。'],
      ['react-refresh', '调整 React 组件', '复用挂载节点，让支持热更新的内容脚本保留组件状态。'],
      ['permissions', '核对新增的权限', '查出哪个文件引入了 storage，决定哪些权限要自己维护。'],
      ['reload', '排查刷新问题', '分清弹窗刷新、扩展重载和宿主页刷新，了解构建失败后会发生什么。'],
      ['doctor', '检查发版目录', '发布前找出缺失的脚本和样式，按需连接 Chrome 检查 worker。'],
    ],
    all: '查看全部功能',
  },
  en: {
    title: 'Chrome extension starter',
    slogan: 'Write less manifest.',
    description: 'Build Chrome extensions with Vite, React and TypeScript.',
    summary: 'Start with the React template or use an existing Vite page as your popup. The plugin discovers pages, infers common API permissions and rewrites script paths.',
    meta: 'Vite plugin and React + TypeScript starter for Chrome MV3. Auto-discover pages, infer API permissions, rewrite script paths, with HMR, Doctor and Agent Skills.',
    create: 'Start with React',
    install: 'Add to a Vite project',
    compare: 'Compare source and build output',
    details: 'See the full example',
    start: 'Create your first extension',
    steps: [
      'Choose tools and styles at the prompts or [pass CLI flags](/en/guide/#cli). The template includes `@types/chrome` for Chrome API signatures in your editor.',
      'After the first build, open `chrome://extensions`, turn on Developer mode and choose Load unpacked. Select `my-extension/dist`.',
      'Replace `Vite + React + Chrome` in `modules/popup/index.tsx` with your project name, save and reopen the popup.',
    ],
    build: 'What does the build fill in?',
    defaults: [
      ['pages', 'Pages and icons follow your files', 'Keep `modules/options/` and the build adds `options_ui`. Remove the folder and it disappears. Files such as `public/icon/icon-16.png` go into `icons`.'],
      ['manifest', 'API permissions come from your code', 'If your popup saves settings with `chrome.storage.local`, you can omit `manifest.permissions`. The build adds `storage`, and a side panel page adds `sidePanel`. Declare host permissions and grants such as `activeTab` yourself.'],
      ['content', 'Add a content script by folder', 'Put `reader.ts` in `modules/contentScripts/` and import its CSS. Set `allResourceMatch` once for the script and the files it loads.'],
    ],
    next: 'What are you building?',
    topics: [
      ['pages', 'Open the side panel on click', 'Remove the default popup and see how page folders map to manifest.json.'],
      ['content-hmr', 'Edit an overlay in place', 'Keep a draft across updates to a static content script and clean up old listeners.'],
      ['react-refresh', 'Tweak a React component', 'Reuse the same root to keep component state during compatible content script edits.'],
      ['permissions', 'Review a new permission', 'Find the file that introduced storage and decide which permissions to declare yourself.'],
      ['reload', 'Understand reloads', 'See when a save refreshes a page, reloads the extension or keeps the last good build.'],
      ['doctor', 'Check a release build', 'Find missing scripts and styles, then connect to Chrome to inspect the worker.'],
    ],
    all: 'Browse all features',
  },
}
