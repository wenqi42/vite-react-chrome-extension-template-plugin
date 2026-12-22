# CASE-22：内容脚本里的图片与 `import()`

状态为现有，详见[验收标准](../spec/acceptance/content-script-assets.md)。

## 用户场景

内容脚本可以像页面代码一样引入图片、在样式里写背景图，也可以用 `import()` 按需加载模块。

```ts
// src/content.ts
import logo from './logo.png'
import './panel.css' // .panel { background-image: url(./bg.png) }

const image = document.createElement('img')
image.src = logo // chrome-extension://<扩展 id>/assets/...

button.addEventListener('click', async () => {
  const { openReader } = await import('./reader')
  openReader()
})
```

构建后的内容脚本仍是一个经典脚本，图片、单独成文件的懒加载模块和样式里的背景图都指向扩展里的文件。这些文件会加入 `web_accessible_resources`，分组的 `matches` 与该内容脚本条目相同。非空 `allResourceMatch` 会统一覆盖静态脚本和网站资源分组的匹配规则，详见 [CASE-04](case-04-web-accessible-resources.md)。小于 `build.assetsInlineLimit`（默认 4 KB）的图片照旧内联为 `data:` 地址，不加入 WAR。

## 点击时会加载哪些代码

Vite 先构建整个扩展。插件再按每个内容脚本的依赖关系选择要合并的文件，交给 esbuild 生成同步执行的 IIFE。浏览器注入脚本时，上面的点击事件就会注册。

- 如果 `reader` 和入口都静态导入了 `store.ts`，`reader` 会随入口一起打包。它的顶层代码在第一次点击时执行，能读到入口已经更新的值。入口文件包含这部分字节，浏览器无需再请求一份 `reader`。
- 如果 `reader` 不依赖已经打进入口的代码，浏览器在点击时才通过原生 `import()` 请求它。即使有两个按钮都导入 `reader`，它也可以单独成文件。

共享实例的范围是同一个内容脚本的这一次注入。原地热更新会重新执行业务代码。需要跨更新保留的值请通过 `defineContentScript` 的 `data` 传递，React Fast Refresh 另行复用 React 运行时。详见[热更新边界](case-07-content-reload-boundaries.md)。

## 契约

- 默认的 ISOLATED world 里，内容脚本和它静态依赖中的 `import.meta.url` 换成 `chrome.runtime.getURL(<原 chunk 路径>)`。Vite 用它计算的地址因此仍按原文件位置解析，包括导入的图片、`new URL('./x.png', import.meta.url)` 和 `?inline` 样式里的图片。
- `content_scripts[].css` 和交给 `chrome.scripting` 注入的样式里，指向构建产物或 `public/` 文件的 `url()` 改写为 `chrome-extension://__MSG_@@extension_id__/<路径>`。Chrome 把注入样式里的相对地址按网页解析，而这个前缀里的扩展 id 会由 Chrome 填入。扩展页面引用同一份样式时同样有效。`data:` 地址、外部地址和找不到的文件保持原样。
- 单独成文件的懒加载模块，`import()` 路径改写为以 `/` 开头的扩展路径，以 ES 模块方式从扩展加载。它的静态依赖、样式和图片都加入 WAR。
- ISOLATED world 里，懒加载模块导入的 CSS 由 Vite 的预加载逻辑以 `<link rel="stylesheet">` 加到页面。构建不会让页面预加载 JS 模块。
- 生成的脚本顶层只有一个 IIFE，多个内容脚本或重复注入不会重复声明全局变量。
- MAIN world 没有 `chrome.runtime`。那里的 `import()` 照常工作，单独成文件的懒加载模块里引入的图片也能显示。内容脚本文件里的大图片仍需要 `import.meta`，包括并进内容脚本的懒加载模块引入的图片，Chrome 无法运行这样的脚本，构建会输出警告，Doctor 报告 `CONTENT_SCRIPT_MODULE_SYNTAX`。懒加载模块导入的 CSS 也不会加载，构建同样会警告。
- 这些地址需要相对的 `base`，模板默认是 `base: './'`。`base: '/'` 或不设置时，JS 里的图片地址会按网页解析，懒加载模块的 CSS 也不会加载，构建会警告并建议改成 `base: './'`。样式里的背景图不受 `base` 影响。
- `chrome.scripting.executeScript` 和 `registerContentScripts` 注入的脚本按 ISOLATED world 构建。注入 MAIN world 时，用到扩展地址的代码会抛错。
- `public/` 里的文件只有被注入样式的 `url()` 引用时才会自动加入 WAR。JS 里直接写的 `public/` 路径需要自己声明 `web_accessible_resources`。
- `contentScripts: { standalone: false }` 时不做以上改写。

## Doctor

- `CONTENT_SCRIPT_MODULE_SYNTAX` 是 error。`content_scripts[].js` 或 `chrome-extension-dynamic-scripts.json` 列出的脚本无法按经典脚本解析时报告，例如含有 `import`、`export` 声明或 `import.meta`。
- `WAR_MATCH_PATH` 是 warning。`web_accessible_resources[].matches` 里路径不是 `/*` 的规则会被报告，Chrome 目前会因此拒绝加载整个扩展。自动生成的分组照抄内容脚本的 `matches`，插件不改写它。需要限定页面时，把内容脚本的 `matches` 写成以 `/*` 结尾，再用 `include_globs` 或 `exclude_matches` 缩小范围。

## 验证

```bash
pnpm --filter @vite-react-chrome-extension/plugin run build
pnpm exec vitest run packages/vite-plugin-chrome-extension/test/content-script-bundling.vitest.ts
pnpm exec vitest run packages/vite-plugin-chrome-extension/test/content-script-assets.vitest.ts
pnpm exec vitest run packages/vite-plugin-chrome-extension/test/doctor-content-scripts.vitest.ts
pnpm run test:browser -- --suite content-script-assets
node tests/browser/run.mjs --suite content-script-assets-hmr --suite content-hmr --suite react-refresh
```

浏览器套件在 Playwright Chromium 中加载构建产物，检查图片、背景图、懒加载模块和样式的实际请求。HTTP 预览不能代替扩展运行时验证。
