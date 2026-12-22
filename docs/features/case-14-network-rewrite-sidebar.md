# CASE-14：Network rewrite sidebar

状态：构建、产物检查、39 项示例回归和独立 Playwright Chromium/CDP 30 项运行时检查通过；契约见[验收标准](../spec/acceptance/network-rewrite.md)。

## 示例位置

`examples/network-rewrite-extension` 使用本仓库插件构建一个 Chrome MV3 side panel：

- side panel 管理规则；
- 用户主动附加当前标签页；
- background 使用 `chrome.debugger` 的 Fetch 域在响应阶段暂停请求；
- header 规则返回新的 `{ name, value }[]`；
- body 规则在 offscreen document 的 sandbox iframe 中执行；
- 脚本返回字符串，或返回 `{ body, headers }`；
- 规则保存到 `chrome.storage.local`。

图标是 `public/icon/icon-{16,32,48,128}.png`。示例配置不写 `icons` 和 `action.default_icon`，构建按[图标约定](case-21-manifest-conventions.md)把这些 PNG 写进两个字段。Chrome 只加载栅格格式的 manifest 图标，插件构建和 `verify:extension` 都会对 `.svg` 图标引用给出 warning。

## 构建

```bash
pnpm --filter @example/network-rewrite-extension... run build
pnpm run verify:extension -- --dist examples/network-rewrite-extension/dist --json
pnpm --filter @example/network-rewrite-extension run test
pnpm run test:browser -- --headed --keep --suite network-rewrite
```

在 Chrome `chrome://extensions` 开启开发者模式并加载 `examples/network-rewrite-extension/dist`。打开需要调试的 HTTP/HTTPS 网页，点击扩展图标打开侧栏。

1. 点击 `Attach active tab`，确认显示 `Attached: ...`。
2. 添加规则，填写 URL contains、资源类型和改写脚本，点击 `Save rules`。
3. 重新发起请求或刷新目标网页，检查页面实际收到的响应。

`No tab attached` 表示尚未拦截。保存规则不会自动附加；已经完成的请求不会被追溯修改。URL contains 是区分大小写的“包含”匹配：`*` 匹配任意长度字符（含 `/` 和查询串），其余字符按字面量，不做正则解析；留空匹配所有 URL。资源类型使用 `Fetch`、`XHR`、`Document` 等名称，按 CDP 上报的 `resourceType` 精确匹配（忽略大小写）；页面 `fetch()` 与 `XMLHttpRequest` 都可能上报为 `XHR`，建议填写 `Fetch, XHR` 或留空。

侧栏显示命中、成功改写和失败次数，以及最近一次脚本错误。状态刷新不会覆盖未保存的编辑内容。Chrome 主动断开 debugger 后，侧栏会显示未附加。

## 导入导出

- `Export rules` 把编辑器当前规则（含未保存输入）写成 `network-rewrite-rules.json`，格式为 `{ "version": 1, "rules": [...] }`。
- `Import rules` 读取 JSON 文件并替换编辑器规则，提示需要 `Save rules` 才生效；导入不修改已保存规则，也不启动拦截。
- 接受 `{ "rules": [...] }` 或规则数组；缺失字段使用默认值，`resourceTypes` 也接受逗号分隔字符串，未知字段被丢弃。
- 非法 JSON 或字段类型错误时整体拒绝：编辑器内容不变并显示错误。

## 脚本 console

- 脚本中的 `console.log/info/warn/error/debug` 通过 offscreen document 转发到后台缓冲（最多 200 条），并由扩展页面 `modules/console/index.html` 展示。
- 侧栏每个规则的 Header script、Body script 旁提供 `Script console` 按钮，一键在新标签页打开该页面；页面支持 `Clear`。
- `console` 以脚本参数注入，`globalThis.console` 不转发；`log`/`info`/`warn`/`error`/`debug` 转发，其它 console 方法仍走 sandbox 原生 console。参数同步序列化可能触发 getter 或 `toJSON`，无法序列化时显示 `[unserializable]`；转发失败不会让脚本抛错，也不改变脚本返回值、不阻塞响应。
- 脚本因此多出第 4 个形参 `console`，`arguments.length` 由 3 变为 4。
- 脚本旁的 `DevTools` 按钮打开 `chrome://extensions/?id=<扩展 id>`，再点 `检查视图 offscreen.html` 并切换到 sandbox iframe 上下文即可看到同一份输出。扩展 API 不能直接打开某个视图的 DevTools 窗口，浏览器拒绝打开 `chrome://` 时侧栏显示错误。

## 脚本输入

脚本可以读取：

- `body`：响应文本；
- `headers`：`{ name, value }[]`；
- `request`：`url`、`resourceType`、`statusCode`。

例如：

```js
return body.replaceAll('old text', 'new text')
```

```js
return headers.filter(header => header.name.toLowerCase() !== 'x-remove-me')
```

## 安全和平台边界

- 只处理用户主动附加的单个标签页；`debugger`、`tabs` 和 HTTP/HTTPS host permissions 会显示高权限警告。
- 用户脚本运行在 Manifest sandbox iframe 中，不拥有 `chrome.*` API，可返回 Promise 或使用 `await`。脚本抛错或异步等待超过 5 秒会继续原始响应；同步无限循环不在超时恢复保证内。
- Body 脚本支持 UTF-8 文本、JSON（含 `+json`）、XML 和 JavaScript 等文本响应。只改 header 时需清空 Body script，二进制正文保留原始字节。重新构造响应会移除旧的长度和传输编码 header，避免已解码正文再次解压。
- HEAD、重定向、204/205/304 和网络失败响应直接放行。跨进程子 frame、流式下载、WebSocket 和缓存/Service Worker 特殊链路不在保证范围内。
- Chrome 内置页面、扩展页面和受限制的浏览器页面不能作为普通网页拦截。
- 这是开发和调试示例，不是隐形代理、隐私过滤器或 Chrome Web Store 审核保证。
- side panel 关闭或切换标签页不会自动分离 debugger，使用 Detach 按钮结束当前标签页会话。Chrome DevTools 或其他调试工具可能与调试连接冲突。

## 运行时验证范围

CDP 验收在独立 Playwright Chromium 配置中加载构建产物，确认真实 `SIDE_PANEL`、worker、offscreen document 和 sandbox iframe 上下文，并断言页面实际收到的 Fetch/XHR 响应，包括：

- Header 新增、修改、删除，UTF-8 文本、JSON、异步脚本和 gzip 响应改写；
- 不匹配及禁用规则放行，Header-only 二进制字节保真；
- 脚本异常和异步超时回退、204/重定向请求不阻塞；
- Detach 恢复原始响应，关闭标签页更新状态且保留未保存输入，规则持久化；
- 通配符 URL 命中与正则元字符按字面量匹配；
- 导出文档内容、导入替换编辑器且未保存不生效、非法导入不覆盖编辑器；
- 脚本 console 页面显示转发日志、`Clear` 清空，以及 `DevTools` 按钮打开扩展管理页。

脚本以真实鼠标手势打开侧栏，确认 `openPanelOnActionClick: true`；未自动点击 Chrome 原生工具栏图标。规则持久化检查通过重新加载侧栏页面完成。导出通过捕获 `URL.createObjectURL` 的 Blob 断言内容，没有验证文件落盘到下载目录；导入通过 CDP `DOM.setFileInputFiles` 走真实文件输入。`--keep` 保留运行报告与截图。无 popup 的 action 构建另有插件回归检查。
