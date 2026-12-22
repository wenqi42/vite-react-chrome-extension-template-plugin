# 内容脚本的图片与 `import()` 验收标准

路径：A    范围：`packages/vite-plugin-chrome-extension/` 的 content script 产物、注入样式、`web_accessible_resources` 生成、构建警告、开发模式样式更新和 Doctor，以及公开文档

内容脚本引入的图片和 `import()` 加载的模块要能在 Chrome 里直接用。图片地址指向扩展里的文件，懒加载模块能执行，运行时要读取的文件都在 `web_accessible_resources`（下称 WAR）里。做不到的情况由构建警告和 Doctor 指出。

约定：

- 除非另有说明，项目配置 `base: './'`。
- “大图片”指大于 4 KB 的 PNG。它超过 Vite 默认的 `build.assetsInlineLimit`，会输出为单独文件。
- “能按经典脚本解析”指用 `sourceType: 'script'` 解析产物文件不报错。Chrome 按经典脚本执行内容脚本。
- 浏览器条件使用 Playwright Chromium，加载构建产物，打开与条目 `matches` 匹配的本地 HTTP 页面。“加载成功”指图片请求指向 `chrome-extension://<扩展 id>/`，请求成功，控制台没有因 WAR 拒绝加载的错误。

## 条件

| # | 前置 | 操作 | 期望结果（可观察/可断言） | 验证方式 | 证据 |
|---|---|---|---|---|---|
| 1 | `content_scripts[0]` 不写 `world`，`js: ['src/content.ts']`，`content.ts` 执行 `import logo from './logo.png'`，`logo.png` 是大图片 | 生产构建 | 内容脚本产物能按经典脚本解析，不含 `import.meta`；输出目录有这张图片；`matches` 与 `content_scripts[0].matches` 相同的 WAR 分组列出它 | 单测（真实 Vite 构建） | 断言 |
| 2 | 同 1 | 在 Chromium 加载扩展并打开页面 | 脚本拿到的图片地址以 `chrome-extension://<扩展 id>/` 开头；图片加载成功，`naturalWidth` 等于图片宽度；页面和扩展没有报错 | 浏览器套件 | 断言 + 日志 |
| 3 | `content.ts` 静态导入 `./widget.ts`，扩展页面的脚本也导入它；`widget.ts` 导入大图片 `./badge.png` | 生产构建，再在 Chromium 运行 | WAR 分组列出这张图片；运行时图片加载成功 | 单测 + 浏览器套件 | 断言 |
| 4 | `content.ts` 导入 `./panel.css`，其中有 `background-image: url(./bg.png)` 和指向 `public/stamp.png` 的 `url(/stamp.png)`；条目另外手写 `css: ['src/base.css']`，其中有 `background-image: url(./base-bg.png)`；三张都是大图片 | 生产构建，再在 Chromium 运行 | WAR 分组列出三张图片；运行时三张背景图都加载成功，计算出的 `background-image` 指向扩展 | 单测 + 浏览器套件 | 断言 + 日志 |
| 5 | 同 4，样式里另有 `data:` 地址、`https:` 地址，以及构建产物和 `public/` 里都没有的 `url(/page-logo.png)` | 生产构建 | 这三个地址在产物样式里保持原样 | 单测 | 断言 |
| 6 | 同 1，图片小于 4 KB | 生产构建 | 图片照旧内联为 `data:` 地址，不加入 WAR | 单测 | 断言 |
| 7 | `content.ts` 执行 `import('./lazy')`；`lazy.ts` 静态导入 `./helper.ts`（扩展页面的脚本也导入它，所以它单独成为一个文件）、`./lazy.css` 和大图片 `./lazy.png` | 生产构建 | 内容脚本产物能按经典脚本解析，顶层只有一条 IIFE 语句；同一 WAR 分组列出懒加载模块、`helper.ts` 所在的文件、`lazy.css` 的产物和 `lazy.png` 的产物 | 单测 | 断言 |
| 8 | 同 7，条目不写 `world` | 在 Chromium 运行 | 懒加载模块导出的值传回内容脚本；`lazy.png` 加载成功；`lazy.css` 的规则作用到页面元素，计算样式可断言；页面里没有扩展添加的 `link[rel="modulepreload"]`；没有报错 | 浏览器套件 | 断言 + 日志 |
| 9 | `import()` 写在 `content.ts` 静态导入的模块里，扩展页面的脚本也导入这个模块 | 在 Chromium 运行 | 懒加载模块导出的值传回，没有报错 | 浏览器套件 | 断言 |
| 10 | 两个 `content_scripts` 条目匹配同一页面，各自 `import()` 一个导入了 CSS 的模块 | 在 Chromium 运行 | 两个脚本都执行完成，两个值都传回，没有重复声明或语法错误 | 浏览器套件 | 断言 + 日志 |
| 11 | 条目写 `world: 'MAIN'`；`content.ts` 执行 `import('./lazy')`，`lazy.ts` 导入大图片 `./lazy.png` | 生产构建，再在 Chromium 运行 | 产物能按经典脚本解析；值传回，图片加载成功，没有报错 | 单测 + 浏览器套件 | 断言 |
| 12 | MAIN world 条目静态导入大图片 | 生产构建，再运行 Doctor `--json` | 构建日志有一条警告，含该入口的源码路径并提到 MAIN world；Doctor 对该脚本报告 `CONTENT_SCRIPT_MODULE_SYNTAX` | 单测 | 断言 |
| 13 | MAIN world 条目 `import()` 的模块导入了 CSS | 生产构建 | 构建日志有一条警告，含该入口的源码路径和这份 CSS 的产物路径 | 单测 | 断言 |
| 14 | 条目静态导入大图片，分别配置 `base: '/'` 和不写 `base` | 生产构建 | 构建日志有一条警告，含该入口的源码路径并建议 `base: './'`；同一项目配置 `base: './'` 时没有这条警告；`base: '/'` 时，如果图片只在 CSS 里引用、懒加载模块也不导入 CSS，则没有这条警告，且条件 4 的背景图仍加载成功 | 单测 + 浏览器套件 | 断言 |
| 15 | background 调用 `chrome.scripting.executeScript({ files: ['src/reader.ts'] })` 和 `chrome.scripting.insertCSS({ files: ['src/reader.css'] })`；`reader.ts` 导入大图片并执行 `import('./lazy')`；`reader.css` 有大图片背景 | 生产构建，再在 Chromium 注入 ISOLATED world | `scripts/reader.js` 能按经典脚本解析；默认动态分组（`http://*/*`、`https://*/*`）列出两张图片和懒加载模块；运行时两张图片加载成功，值传回 | 单测 + 浏览器套件 | 断言 |
| 16 | `vite dev` 开启 `contentScripts: { hmr: true }`，支持原地更新的内容脚本导入一份有大图片背景的样式，并执行 `import('./lazy')` | 首次注入后修改这份样式，再修改内容脚本源码 | 首次注入和每次原地更新后，背景图都加载成功，懒加载模块导出的值都传回 | 浏览器套件 | 断言 + 日志 |
| 17 | 产物目录中 `content_scripts[0].js` 指向的文件含 `import.meta.url` 或顶层 `import` 声明；另测 `chrome-extension-dynamic-scripts.json` 列出的脚本含同样内容 | 运行 `chrome-extension-doctor --json` | 报告 `code` 为 `CONTENT_SCRIPT_MODULE_SYNTAX`、`level` 为 `error` 的问题，`file` 为该脚本路径，退出码 1；能按经典脚本解析的脚本（包括含 `import()` 的）不报这一项 | 单测 | 断言 |
| 18 | `web_accessible_resources[0].matches` 含 `https://example.com/docs/*` | 运行 Doctor `--json` | 报告 `code` 为 `WAR_MATCH_PATH`、`level` 为 `warning` 的问题，`field` 为 `manifest.web_accessible_resources[0].matches`；没有其他 error 时 `ok: true`，退出码 0；`https://example.com/*`、`*://*/*`、`<all_urls>`、`file:///*` 不报这一项 | 单测 | 断言 |
| 19 | 内容脚本 `matches: ['https://example.com/docs/*']` | 生产构建，再运行 Doctor `--json` | 生成的 WAR 分组照抄这条 `matches`；Doctor 报告 `WAR_MATCH_PATH` 警告 | 单测 | 断言 |
| 20 | 现有 `content-script-css`、`dynamic-scripts`、`content-hmr`、`react-refresh`、`doctor` 浏览器套件和 `pnpm test` | 运行 | 全部通过 | 浏览器套件 + 单测 | 日志 |
| 21 | `content.ts` 和 `lazy.ts` 都静态导入 `./shared.ts`，`shared.ts` 导出一个可修改的计数；`content.ts` 先修改计数，再执行 `import('./lazy')`，`lazy.ts` 导出它读到的计数。用户确认后新增 | 生产构建，再在 Chromium 分别以 ISOLATED 和 MAIN world 运行 | 懒加载模块导出的值传回，读到的是内容脚本修改后的计数，即两边用的是同一个 `shared.ts` 实例；页面和扩展没有报错 | 单测 + 浏览器套件 | 断言 + 日志 |

## 失败标准

- 任一条件未满足即 FAIL
- 修改用户手写的 `web_accessible_resources` 或内容脚本 `matches` 即 FAIL
- 与 features 文档描述的行为不一致即 FAIL
