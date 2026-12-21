export const createCommand = 'pnpm dlx @vite-react-chrome-extension/template create my-extension'

export const examples = [
  {
    label: 'executeScript',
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
    description: '用 Vite 和 React 创建扩展，直接在 chrome.scripting 里写 .ts 路径，打包时自动改成 .js。',
    create: '新建 React 项目',
    install: '接入已有 Vite 项目',
    compare: '从源码到产物',
    details: '查看完整示例',
    start: '先跑起来，再决定保留哪些页面',
    steps: [
      '选择是否使用 ESLint、Prettier 和 Tailwind，再选一种样式格式。也可以[用参数指定](/guide/#cli)。',
      '首次构建完成后，打开 `chrome://extensions`，开启开发者模式，点「加载已解压的扩展程序」，选中 `my-extension/dist`。',
      '把 `modules/popup/index.tsx` 里的 `Vite + React + Chrome` 改成项目名，保存后重新打开弹窗。',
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
    description: 'Start with Vite and React, write .ts paths directly in chrome.scripting calls, and let the plugin bundle your scripts and rewrite the paths.',
    create: 'Start with React',
    install: 'Add to a Vite project',
    compare: 'Source and build output',
    details: 'See the full example',
    start: 'Run the extension and keep the pages you need',
    steps: [
      'Choose ESLint, Prettier, Tailwind and a stylesheet format at the prompts or [set the CLI flags](/en/guide/#cli).',
      'After the first build, open `chrome://extensions`, turn on Developer mode and choose Load unpacked. Select `my-extension/dist`.',
      'Replace `Vite + React + Chrome` in `modules/popup/index.tsx` with your project name, save and reopen the popup.',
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
