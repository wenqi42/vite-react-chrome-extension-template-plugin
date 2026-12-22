# Network Rewrite Sidebar

这是一个基于 `@vite-react-chrome-extension/plugin` 的 Chrome MV3 示例：

- 使用 `sidePanel` 提供规则编辑界面；
- 由用户主动把 debugger 附加到当前标签页；
- 通过 Chrome DevTools Protocol `Fetch` 在响应阶段暂停请求；
- 支持修改响应 header；
- 支持在 sandbox iframe 中运行用户提供的 JavaScript，返回新的 body 或 `{ body, headers }`。

## 运行

```bash
pnpm install
pnpm run build
```

在 Chrome `chrome://extensions` 开启开发者模式，加载 `dist`。打开一个普通 HTTP/HTTPS 网页，点击扩展图标打开 side panel：

1. 点击 `Add rule`，填写 `URL contains` 和脚本。资源类型留空匹配所有类型，或填写 `Fetch, XHR`。
2. 点击 `Save rules` 保存；保存本身不会启动拦截。
3. 点击 `Attach active tab`，确认侧栏显示 `Attached: ...`。
4. 刷新网页或重新触发请求。只有附加后发起的请求会生效。

侧栏显示命中、成功改写和失败次数。`Matched 0` 表示还没有请求命中规则；脚本失败会显示最近错误。关闭再打开侧栏会恢复保存的规则，后台状态刷新不会覆盖编辑器中未保存的输入。点击 `Detach` 停止拦截。

## URL 匹配

`URL contains` 是区分大小写的“包含”匹配：

- 不含 `*` 时按字面量子串匹配；
- 含 `*` 时 `*` 匹配任意长度的字符（包括 `/` 和查询串），其余字符仍按字面量，不做正则解析；
- 留空匹配所有 URL。

例如 `*/api/te*t` 命中 `https://example.test/api/text?a=b`，`*/api/*/users` 命中 `https://example.test/api/v1/users`。`.`、`(`、`?`、`|`、`[` 等字符按字面量匹配。

资源类型按 CDP 上报的 `resourceType` 精确匹配（忽略大小写）。页面的 `fetch()` 和 `XMLHttpRequest` 在 CDP 中都可能上报为 `XHR`，只填 `Fetch` 可能不命中；建议填写 `Fetch, XHR` 或留空。

## 导入导出

- `Export rules` 把编辑器中的规则（包括未保存的输入）导出为 `network-rewrite-rules.json`，内容是 `{ "version": 1, "rules": [...] }`。
- `Import rules` 选择 JSON 文件后**替换**编辑器中的规则，并提示需要点击 `Save rules` 才会生效；导入本身不修改已保存规则，也不启动拦截。
- 导入接受 `{ "rules": [...] }` 或直接的规则数组；缺失字段使用默认值（`enabled: true`、脚本为空、`resourceTypes: []`），`resourceTypes` 也接受逗号分隔字符串。
- 文件不是合法 JSON，或任一规则字段类型错误时，编辑器内容保持不变并显示错误，不会产生半成品规则。

## 脚本 console

脚本中的 `console.log/info/warn/error/debug` 会转发到扩展内的脚本 console 页面：

- 侧栏每个规则的 Header script、Body script 旁都有 `Script console` 按钮，点击在新标签页打开 `modules/console/index.html`；
- 页面按 `header` / `body`、级别和 URL 显示日志，`Clear` 清空；后台最多保留最近 200 条；
- 转发不影响脚本返回值，也不阻塞响应。

脚本通过参数拿到 `console`，因此 `globalThis.console` 不会被转发。`log`、`info`、`warn`、`error`、`debug` 五个级别会转发；其它方法（`table`、`dir`、`trace`、`time` 等）仍走 sandbox 的原生 console，不转发，也不会让脚本失败。`console.*` 的参数会被同步序列化，可能触发 getter 或 `toJSON`，无法序列化时显示 `[unserializable]`；转发失败不会让脚本抛错。脚本因此多出第 4 个形参 `console`。

脚本旁的 `DevTools` 按钮会打开 `chrome://extensions/?id=<扩展 id>`，也就是扩展管理页；在那里点 `检查视图 offscreen.html`，再在 Console 里切换到 sandbox iframe 上下文，就能看到同一份脚本输出。扩展 API 不能直接打开某个视图的 DevTools 窗口，所以无法做到真正的一键进入 DevTools；浏览器拒绝打开 `chrome://` 时侧栏会显示错误。

示例 body script：

```js
return body.replaceAll('old text', 'new text')
```

示例 header script：

```js
return [
  ...headers.filter(header => !['x-remove-me', 'x-debug'].includes(header.name.toLowerCase())),
  { name: 'x-debug', value: 'rewritten' },
]
```

脚本可以读取：

- `body`：响应文本；
- `headers`：`{ name, value }[]`；
- `request`：`url`、`resourceType`、`statusCode`。

body script 可以返回字符串，也可以返回：

```js
return {
  body: body.replace('old', 'new'),
  headers: [...headers, { name: 'x-rewritten', value: '1' }],
}
```

## 图标

`public/icon/icon-{16,32,48,128}.png` 是扩展图标。配置里不写 `icons` 和 `action.default_icon`，插件按图标约定把这些 PNG 写进两个字段。

Chrome 只加载栅格格式的 manifest 图标：实测 Chrome 151 对 SVG 引用会静默回退为首字母图标，并且不产生任何 manifest 或运行时错误。因此插件在构建时对 `.svg` 图标引用输出 warning，`pnpm run verify:extension` 也会把它列为 warning。

## 设计边界

扩展使用 `debugger`、`tabs`、`offscreen`、`storage`、`sidePanel` 权限及 HTTP/HTTPS 站点访问权限。Chrome 会显示调试连接警告，用户必须主动附加。受限制页面无法附加；Chrome DevTools 或其他调试工具可能与此连接冲突。

body 脚本运行在 Manifest sandbox iframe 中，不拥有 `chrome.*` API；支持返回 Promise 或使用 `await`。脚本抛错或异步执行超过 5 秒会继续原始响应并显示错误。请勿运行不可信脚本：同步无限循环不在超时恢复保证内，可能需要重新加载扩展。

body 改写支持 UTF-8 文本、JSON（含 `+json`）、XML、JavaScript 等文本响应。只修改 header 时请将 body script 清空，二进制正文会保留原始字节。重新构造响应时移除旧的长度和传输编码 header，防止已解码的正文再次解压。HEAD、重定向、204/205/304 和网络失败响应直接放行。

附加仅针对选中的标签页；切换标签页不会转移或结束已有连接。关闭 side panel 也不会自动分离。点击 `Detach`、关闭已附加标签页，或 Chrome 主动结束调试连接后停止拦截。跨进程子 frame、流式下载、WebSocket 和缓存/Service Worker 特殊链路不在保证范围内。

回归检查从仓库根目录运行：

```bash
pnpm --filter @example/network-rewrite-extension run test
pnpm --filter @example/network-rewrite-extension... run build
pnpm run verify:extension -- --dist examples/network-rewrite-extension/dist --json
```
