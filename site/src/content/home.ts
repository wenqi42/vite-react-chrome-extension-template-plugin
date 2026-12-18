import type { HomeContent, Lang } from './types'

export const home: Record<Lang, HomeContent> = {
  zh: {
    meta: {
      title: 'Vite React Chrome Extension — 用 Vite 写 Chrome 扩展',
      description:
        '一个 Vite 插件加一个项目生成器：约定式入口、自动权限、运行时注入脚本、开发自动更新和扩展体检。',
    },
    hero: {
      eyebrow: 'VITE × CHROME MANIFEST V3',
      title: ['用 Vite 写', 'Chrome 扩展'],
      subtitle:
        '页面、background、content script 按约定放进项目，Manifest、权限和可访问资源由插件生成。改完代码，扩展自己更新。',
      primary: { label: '快速开始', route: 'guide', hash: 'quick-start' },
      secondary: { label: '看看功能', route: 'features' },
      command: 'pnpm dlx @vite-react-chrome-extension/template create my-extension --eslint --prettier',
      facts: [
        { value: 'MV3', label: 'Manifest 版本' },
        { value: '5 / 6 / 7', label: '支持的 Vite' },
        { value: '4', label: '页面模块开箱可用' },
        { value: '18+', label: 'Node 版本' },
      ],
    },
    pipeline: {
      title: '你写的 → 插件做的 → 浏览器拿到的',
      inputs: [
        { label: 'modules/*/index.html', note: '页面入口' },
        { label: 'modules/background', note: 'service worker' },
        { label: 'contentScripts', note: '注入页面的脚本' },
        { label: 'chrome.scripting 调用', note: '运行时注入的脚本' },
      ],
      engine: 'vite-plugin-chrome-extension',
      engineNote: '发现入口 · 生成 Manifest · 推导权限 · 收集资源',
      outputs: [
        { label: 'dist/manifest.json', note: '真实产物路径' },
        { label: '页面 / worker / content', note: '独立产物' },
        { label: 'scripts/<id>.js', note: '运行时注入脚本' },
        { label: 'web_accessible_resources', note: '样式与资源声明' },
      ],
    },
    highlights: {
      code: '01',
      title: '为什么用它',
      text: '把扩展里最容易写错的部分交给约定和构建。',
      items: [
        {
          title: '建目录就够',
          text: '页面、worker、content script 按目录约定放置，Manifest 自动生成，不用维护入口清单。',
        },
        {
          title: '权限不用翻文档',
          text: '插件分析代码里实际用到的 chrome API，自动补齐权限，并标出每个权限的来源。',
        },
        {
          title: '运行时脚本也在构建里',
          text: '用 chrome.scripting 注入的脚本同样会被打包、替换路径，并声明为可访问资源。',
        },
        {
          title: '改完就看到',
          text: '页面改动刷新页面，worker 改动重载扩展，content script 可以原地更新，React 组件保留状态。',
        },
        {
          title: '产物能体检',
          text: '一条命令检查 Manifest、资源引用和权限来源，也能连到正在运行的 Chrome 上看实际状态。',
        },
        {
          title: '工具自己选',
          text: 'Tailwind、ESLint、Prettier 和 CSS/Less/Sass 都是可选项，不想要的不会塞进项目。',
        },
      ],
    },
    quickStart: {
      code: '02',
      title: '四步跑起来',
      text: '从空目录到一个可以在 Chrome 里加载的扩展。',
      steps: [
        {
          title: '创建项目',
          text: 'CLI 会逐项询问可选工具；脚本里跑就把选择都写成参数。',
          commands: ['pnpm dlx @vite-react-chrome-extension/template create my-extension --eslint --prettier'],
        },
        {
          title: '安装依赖',
          text: 'Tailwind CSS 4 默认开启，不需要就加 --no-tailwind。',
          commands: ['cd my-extension', 'pnpm install'],
        },
        {
          title: '开发',
          text: '等第一次构建完成，在 chrome://extensions 打开开发者模式，加载 dist。',
          commands: ['pnpm run dev'],
        },
        {
          title: '构建',
          text: '生产构建不包含开发用的脚本、权限和 CSP。',
          commands: ['pnpm run build'],
        },
      ],
    },
    featureGrid: {
      code: '03',
      title: '功能',
      text: '每一项都有配置入口和示例，点进去看怎么用。',
      items: [
        {
          id: 'manifest',
          title: 'Manifest 自动生成',
          text: '入口、权限、图标都从项目里推导，最后再用 manifest 覆盖你想改的字段。',
        },
        {
          id: 'pages',
          title: '页面入口发现',
          text: 'popup、options、side panel、devtools 建目录即可，删目录就移除。',
        },
        {
          id: 'background',
          title: 'background 用 TypeScript 写',
          text: 'worker 源码纳入构建，输出文件名固定。',
        },
        {
          id: 'content',
          title: 'content script 独立打包',
          text: '输出没有顶层 import 的独立脚本，样式和资源自动可访问。',
        },
        {
          id: 'dynamic',
          title: '运行时注入脚本',
          text: 'chrome.scripting 里的路径自动纳入构建并替换成产物路径。',
        },
        {
          id: 'permissions',
          title: '权限自动补齐',
          text: '按实际用到的 API 推导权限，和手写权限合并去重。',
        },
        {
          id: 'tailwind',
          title: 'Tailwind CSS 4',
          text: '默认接入，不想要可以关掉，已有 PostCSS 配置也不冲突。',
        },
        {
          id: 'reload',
          title: '开发自动更新',
          text: '按改动范围刷新页面或重载扩展，构建失败时保留上一版。',
        },
        {
          id: 'content-hmr',
          title: 'content script 原地更新',
          text: '开启后不用刷新宿主页面，脚本和样式直接替换。',
        },
        {
          id: 'react-refresh',
          title: 'React 组件保留状态',
          text: 'content script 里用 React 时自动启用 Fast Refresh。',
        },
        {
          id: 'doctor',
          title: '扩展体检',
          text: '检查 Manifest、资源引用和权限来源，也能连 Chrome 看运行状态。',
        },
        {
          id: 'template',
          title: '项目模板',
          text: '四个页面模块、background、中英文文案和可选工具一次生成。',
        },
      ],
    },
    cta: {
      code: '04',
      title: '开始使用',
      text: '一条命令生成项目，或者把插件接进现有的 Vite 项目。',
      command: 'pnpm dlx @vite-react-chrome-extension/template create my-extension --eslint --prettier',
      primary: { label: '快速开始', route: 'guide', hash: 'quick-start' },
      secondary: { label: '看看功能', route: 'features' },
    },
  },
  en: {
    meta: {
      title: 'Vite React Chrome Extension — build Chrome extensions with Vite',
      description:
        'A Vite plugin plus a project generator: convention-based entries, automatic permissions, runtime-injected scripts, development updates and extension diagnostics.',
    },
    hero: {
      eyebrow: 'VITE × CHROME MANIFEST V3',
      title: ['Build Chrome', 'extensions with Vite'],
      subtitle:
        'Put pages, the background worker and content scripts where the convention says, and let the plugin generate the Manifest, permissions and web-accessible resources. Save a file and the extension updates itself.',
      primary: { label: 'Quick start', route: 'guide', hash: 'quick-start' },
      secondary: { label: 'See the features', route: 'features' },
      command: 'pnpm dlx @vite-react-chrome-extension/template create my-extension --eslint --prettier',
      facts: [
        { value: 'MV3', label: 'Manifest version' },
        { value: '5 / 6 / 7', label: 'Vite versions' },
        { value: '4', label: 'Page modules ready' },
        { value: '18+', label: 'Node version' },
      ],
    },
    pipeline: {
      title: 'What you write → what the plugin does → what Chrome gets',
      inputs: [
        { label: 'modules/*/index.html', note: 'page entries' },
        { label: 'modules/background', note: 'service worker' },
        { label: 'contentScripts', note: 'scripts injected into pages' },
        { label: 'chrome.scripting calls', note: 'scripts injected at runtime' },
      ],
      engine: 'vite-plugin-chrome-extension',
      engineNote: 'discover entries · generate Manifest · infer permissions · collect assets',
      outputs: [
        { label: 'dist/manifest.json', note: 'real output paths' },
        { label: 'pages / worker / content', note: 'standalone artifacts' },
        { label: 'scripts/<id>.js', note: 'runtime-injected scripts' },
        { label: 'web_accessible_resources', note: 'styles and assets declared' },
      ],
    },
    highlights: {
      code: '01',
      title: 'Why use it',
      text: 'The parts that are easiest to get wrong are handled by convention and by the build.',
      items: [
        {
          title: 'Directories are enough',
          text: 'Pages, the worker and content scripts live where the convention says; the Manifest is generated, so there is no entry list to maintain.',
        },
        {
          title: 'Permissions without the docs',
          text: 'The plugin reads the chrome APIs your code actually uses, adds the permissions and records where each one came from.',
        },
        {
          title: 'Runtime scripts are built too',
          text: 'Scripts injected with chrome.scripting are bundled, their paths are rewritten and they are declared as accessible resources.',
        },
        {
          title: 'See changes immediately',
          text: 'Page edits refresh pages, worker edits reload the extension, content scripts can update in place and React components keep their state.',
        },
        {
          title: 'Artifacts you can inspect',
          text: 'One command checks the Manifest, resource references and permission provenance, and can attach to a running Chrome.',
        },
        {
          title: 'Tooling is your choice',
          text: 'Tailwind, ESLint, Prettier and CSS/Less/Sass are all optional; nothing you did not ask for ends up in the project.',
        },
      ],
    },
    quickStart: {
      code: '02',
      title: 'Four steps to a running extension',
      text: 'From an empty directory to an extension Chrome can load.',
      steps: [
        {
          title: 'Create the project',
          text: 'The CLI asks for each optional tool; pass every choice as a flag in scripts.',
          commands: ['pnpm dlx @vite-react-chrome-extension/template create my-extension --eslint --prettier'],
        },
        {
          title: 'Install dependencies',
          text: 'Tailwind CSS 4 is on by default; add --no-tailwind when you do not want it.',
          commands: ['cd my-extension', 'pnpm install'],
        },
        {
          title: 'Develop',
          text: 'Wait for the first build, enable Developer mode in chrome://extensions and load dist.',
          commands: ['pnpm run dev'],
        },
        {
          title: 'Build',
          text: 'Production output contains no development scripts, permissions or CSP.',
          commands: ['pnpm run build'],
        },
      ],
    },
    featureGrid: {
      code: '03',
      title: 'Features',
      text: 'Every item has a configuration entry and an example; open one to see how to use it.',
      items: [
        {
          id: 'manifest',
          title: 'Generated Manifest',
          text: 'Entries, permissions and icons are derived from the project, then your manifest values win.',
        },
        {
          id: 'pages',
          title: 'Page entry discovery',
          text: 'Create a directory for popup, options, side panel or devtools; delete it to remove the entry.',
        },
        {
          id: 'background',
          title: 'Background worker in TypeScript',
          text: 'The worker source is part of the build and keeps a stable output name.',
        },
        {
          id: 'content',
          title: 'Standalone content scripts',
          text: 'Scripts without top-level imports, with styles and assets exposed automatically.',
        },
        {
          id: 'dynamic',
          title: 'Runtime-injected scripts',
          text: 'Paths in chrome.scripting calls join the build and are rewritten to output paths.',
        },
        {
          id: 'permissions',
          title: 'Automatic permissions',
          text: 'Permissions are derived from the APIs you use and merged with the ones you write.',
        },
        {
          id: 'tailwind',
          title: 'Tailwind CSS 4',
          text: 'Enabled by default, switchable off, and compatible with an existing PostCSS setup.',
        },
        {
          id: 'reload',
          title: 'Development updates',
          text: 'Pages refresh or the extension reloads depending on what changed; a failed build keeps the last output.',
        },
        {
          id: 'content-hmr',
          title: 'In-place content updates',
          text: 'With the option on, scripts and styles are replaced without refreshing the host page.',
        },
        {
          id: 'react-refresh',
          title: 'React components keep state',
          text: 'Fast Refresh turns on automatically when a content script uses React.',
        },
        {
          id: 'doctor',
          title: 'Extension checkup',
          text: 'Inspects the Manifest, resource references and permission provenance, and can attach to Chrome.',
        },
        {
          id: 'template',
          title: 'Project template',
          text: 'Four page modules, a background worker, bilingual copy and optional tooling in one command.',
        },
      ],
    },
    cta: {
      code: '04',
      title: 'Get started',
      text: 'Generate a project with one command, or add the plugin to an existing Vite project.',
      command: 'pnpm dlx @vite-react-chrome-extension/template create my-extension --eslint --prettier',
      primary: { label: 'Quick start', route: 'guide', hash: 'quick-start' },
      secondary: { label: 'See the features', route: 'features' },
    },
  },
}
