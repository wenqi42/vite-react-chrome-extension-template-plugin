# 内容脚本导入 CSS 验收标准

路径：A    范围：`packages/vite-plugin-chrome-extension/` 的 content script 产物与 Manifest 改写，以及公开文档

在 Manifest 声明的内容脚本里 `import './panel.css'`，构建后的样式要作用到匹配的网页。

## 条件

| # | 前置 | 操作 | 期望结果（可观察/可断言） | 验证方式 | 证据 |
|---|---|---|---|---|---|
| 1 | `content_scripts[0].js` 为 `src/content.ts`，它 `import './panel.css'`，条目没有 `css` | 生产构建 | `content_scripts[0].css` 含构建出的样式文件，文件存在于输出目录，内容包含 `panel.css` 的规则 | 单测（真实 Vite 构建） | 断言 |
| 2 | 同 1，条目另外手写 `css: ['src/base.css']` | 生产构建 | 手写样式的产物排在前面，导入样式排在后面，`css` 没有重复项 | 单测 | 断言 |
| 3 | `src/content.ts` 导入 `./widget.ts`，后者 `import './widget.css'` | 生产构建 | `widget.css` 的规则出现在该条目 `css` 引用的文件中 | 单测 | 断言 |
| 4 | 两个内容脚本条目各自导入不同的 CSS | 生产构建 | 每个条目的 `css` 只引用自己依赖图中的样式 | 单测 | 断言 |
| 5 | 同 1，配置 `contentScripts: { standalone: false }` | 生产构建 | 插件不向该条目写入 `css` | 单测 | 断言 |
| 6 | 同 1 | 生产构建 | `web_accessible_resources` 仍包含导入的样式文件 | 单测 | 断言 |
| 7 | 同 1，匹配本地 HTTP 页面，分别使用 ISOLATED 和 MAIN world | 构建后在 Playwright Chromium 加载扩展并打开页面 | 导入样式的规则生效，计算样式可断言，页面没有脚本错误 | 浏览器套件 | 断言 + 日志 |
| 8 | 现有 `content-hmr`、`react-refresh`、`dynamic-scripts` 浏览器套件 | 运行 | 全部通过 | 浏览器套件 | 日志 |

## 失败标准

- 任一条件未满足即 FAIL
- 删除、改写或重排手写的 `css` 即 FAIL
