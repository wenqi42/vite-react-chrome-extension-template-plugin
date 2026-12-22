# CASE-19：动态 content script 构建

状态：现有；契约见[验收标准](../spec/acceptance/dynamic-content-scripts.md)。

## 用户场景

由 background 在运行时通过 `chrome.scripting.registerContentScripts` 或 `executeScript` 注入的脚本，不在 `manifest.content_scripts` 里。典型用途是按站点授权后启用、功能开关和按需注入。

## 配置

```ts
chromeExtension({
  contentScripts: {
    dynamic: ['modules/scripts/highlight.ts', 'modules/scripts/reader.ts'],
    // 或显式 id：{ marker: 'modules/scripts/highlight.ts' }
  },
  manifest: { name: 'Dynamic scripts', version: '1.0.0' },
})
```

数组形式的 id 取文件名（去扩展名）；id 必须以字母或数字开头，只包含字母、数字、下划线或连字符，且不能重复。入口文件不存在时构建报错。

## 产物

- 入口加入 Vite/Rollup 输入，输出为稳定文件名 `scripts/<id>.js`，没有顶层 `import`，可由 Chrome 直接加载。`contentScripts.standalone: false` 时由项目自行管理输出。
- 用户自定义 `entryFileNames` 时，动态入口仍使用稳定文件名，其余 chunk 继续遵循用户配置。
- `chrome-extension-dynamic-scripts.json` 记录 `{ version: 1, scripts: { [id]: { js, css } } }`；`css` 是入口导入的样式表。
- 入口输出与其依赖文件（动态 chunk、静态资源、导入的 CSS）加入 `web_accessible_resources`，默认分组匹配 `http://*/*` 与 `https://*/*`。
- 动态脚本不写入 `manifest.content_scripts`。
- `executeScript({ files })` 只注入脚本。若入口导入了样式，使用映射中的 `css` 调用 `insertCSS`，或在注册时同时传 `js` 和 `css`。静态脚本才会把导入的样式自动追加到 `content_scripts[].css`。

## 原生调用收集（无需声明）

插件会用 Babel 扫描项目模块，把下面这些调用里的静态字符串路径当作动态入口构建，并把字面量改写成产物路径：

```ts
// background.ts —— 不需要导入任何插件 API，也不需要读取映射文件
const script = { js: ['../scripts/highlight.ts'], css: ['../scripts/highlight.css'] }
await chrome.scripting.registerContentScripts([{ id: 'highlight', matches: ['https://example.com/*'], js: script.js, css: script.css }])
chrome.scripting.executeScript({ target: { tabId }, files: ['../scripts/reader.ts'] })
chrome.scripting.insertCSS({ target: { tabId }, files: ['../scripts/reader.css'] })
```

- 收集范围：`chrome.scripting.executeScript({ files })`、`chrome.scripting.insertCSS({ files })`、`chrome.scripting.registerContentScripts([{ js, css }])` 以及对应的 `browser.scripting.*`。
- JS 字面量改写为 `scripts/<id>.js`；CSS 字面量改写为经过 Vite CSS 管线处理后的样式表路径。
- 路径先相对调用方文件解析，再相对项目根解析；解析到 `public/` 下的文件保持原样。
- 同一模块内的 `const`/`let`/`var` 变量以及 `script.js` 这类成员访问会被解析后再收集。
- 解析不到源文件时，`.ts`、`.tsx`、`.mts`、`.cts` 等 TypeScript 源扩展名会让构建报错；`.js`/`.jsx` 等其它扩展名保持原样。
- 同名脚本与样式表（`highlight.ts` + `highlight.css`）合并为同一个 id 的 `js` 与 `css`；不同文件产生相同 id 时构建报错。
- 跨模块导入、函数参数、模板字符串和运行时拼接的路径无法静态收集，这类入口继续用 `contentScripts.dynamic` 声明。

## 运行时用法（配置声明路径）

```ts
const map = await (await fetch(chrome.runtime.getURL('chrome-extension-dynamic-scripts.json'))).json()
const script = map.scripts.highlight
await chrome.scripting.registerContentScripts([{
  id: 'highlight',
  matches: ['https://example.com/*'],
  js: script.js,
  css: script.css,
  runAt: 'document_end',
}])
```

匹配规则、主机权限、`persistAcrossSessions` 和注册时机由用户代码决定。扩展重载或更新后检查注册状态，按需重新注册。默认开启的权限推导会从 `chrome.scripting.*` 调用补上 `scripting`。单独列出 `contentScripts.dynamic` 不会触发这项推导。

## 限制

- 动态脚本的更新走完整扩展 reload，不参与 content script 原地 HMR，也不启用 React Fast Refresh。
- `contentScripts.dynamic: true` 沿用默认自动收集，数组或对象用于补充入口。独立的 `import()` 模块通过 WAR 加载，和入口共享依赖的模块可能合并至入口，详见 [CASE-22](case-22-content-script-assets.md)。
- 动态入口的默认 WAR 分组对所有 HTTP 和 HTTPS 网站可见。另加一组更窄的手写规则仍会保留默认分组。要统一收紧范围，设置 `allResourceMatch: ['https://example.com/*']`。该选项也会覆盖静态入口和手写网站分组的 `matches`，不会改动运行时注册参数。
- 原生 CSS 字面量会额外产生一个空的 facade chunk，构建结束时会尝试删除；不支持可变 bundle 的打包器会保留它。

## 验证

```bash
pnpm exec vitest run packages/vite-plugin-chrome-extension/test/dynamic-scripts.vitest.ts
pnpm run test:browser -- --suite dynamic-scripts
```

Playwright Chromium 验收在独立 profile 中加载构建产物，确认 background 读取映射并注册后匹配页面获得脚本与样式、`executeScript` 注入成功，以及动态入口变化触发扩展 reload。
