# Content Script 原地 HMR

验证路径：A。生命周期、状态转移、更新判定先由独立 Verifier 建立失败用例；浏览器先按以下步骤定义可观察断言。

## 范围与所有权

Implementer 负责插件 `dev.ts`、content runtime/lifecycle 模块、必要的 index.ts 接入和 client 子路径打包。原有源码编译、生产 IIFE、资源图、AST 权限推导保持。

Verifier 负责生命周期用例、Playwright Chromium fixture、浏览器探针与覆盖率配置。公开文档与能力矩阵由 Orchestrator 维护。

## 公开契约

1. `contentScripts: { hmr: true }` 为显式启用入口；`liveReload: false` 关闭开发层。未启用或不兼容的旧项目保留现有 reload 行为。
2. 提供浏览器可导入的 `@vite-react-chrome-extension/plugin/client`，通过 `defineContentScript` 注册挂载与清理生命周期。上下文提供可保留的 `data`、`onDispose` 与 `signal`；支持返回清理函数。接口有类型声明，生产构建正常挂载。
3. 生命周期接口使使用者能在清理时保存输入等数据，在下一次挂载时恢复；不承诺对任意页面状态自动序列化。
4. content script 模块图包含 React 时，`contentScripts: { hmr: true }` 内置启用 React Fast Refresh，没有独立开关；不含 React 的 content script 行为不变。

## 运行时验收

1. ISOLATED 与 MAIN 两个 world 分别验证：修改 content JS/TS 或其独占依赖后，已打开宿主网页无需导航或刷新就呈现新版本，背景 worker 和无关扩展页面不重启。
2. 连续至少三次更新，DOM 只有一份 UI；监听器、计时器与旧挂载已清理，单次操作只触发一次响应。输入值通过生命周期 data 保留，宿主自己的页面状态保持。
3. CSS 独立变更原地生效，不重载宿主或 background，不重复堆叠样式；JS 与 CSS 联合变化也正常。
4. 验证新开匹配标签页、多个已开标签页、明确不匹配标签页，以及重复/延迟更新的去重。只有匹配且适用的文档更新。
5. 语法错误保持最后成功版本且无更新通知；修复后恢复。开发服务同地址重启可重新连接，关闭服务清理 watcher/临时资源。
6. 严格 host CSP 下分别验证两个 world，不从开发服务器加载扩展远程 JavaScript，不使用 eval 绕过 MV3 CSP。
7. background/Manifest/共享运行输入变更按既有契约 full reload；不支持的条目有明确诊断与回退边界，不能以宿主刷新冒充原地 HMR。
8. 生产产物不含 HMR 传输客户端、开发 endpoint、开发 host permission、开发 scripting 权限或开发 CSP。用户显式权限仍保留。生命周期的基本挂载/清理接口可正常打包使用。
9. 打包 tarball 后的 client 导出可被外部项目实际构建与类型检查，包不将 Node 专用模块带入浏览器。
10. 全仓 lint/typecheck/tests 和核心覆盖率门槛（lines/functions ≥90%，statements/branches ≥85%）通过，原有 reload 与 Network Rewrite 回归不新增失败；Playwright Chromium 证据绑定最终产物并包含版本、上下文、导航次数和异常记录。

失败标准：只更新 dist 而原页面不变；刷新网页或整扩展来完成纯 content 更新；重复 DOM/事件；丢失显式保留的数据；MAIN 仅构建而不运行验证；生产残留开发权限或传输代码。

## 增量：React Fast Refresh（仅 React）

范围：插件 `dev.ts`、content wrapper/runtime、`client` 子路径与必要的 index.ts 接入；插件内置 `@babel/core` 与 `react-refresh` 依赖。原有 content HMR 契约、生命周期接口和生产产物规则保持不变。

### 公开契约

1. 内置启用：`contentScripts: { hmr: true }` 且 content script 模块图解析到 react/react-dom 时自动启用；未启用 HMR 或不含 React 的项目行为与现有契约一致。
2. 启用后，content script 更新时 React 组件实现原地替换并保留 hooks state：不刷新宿主页面、不 reload 扩展、不重启 background。
3. 插件内置 `@babel/core` 与 `react-refresh`；优先解析项目自身的 `react-refresh`，避免与项目 React 版本不匹配。
4. 不承诺自动清理模块级副作用：非组件代码仍需通过 `defineContentScript` 的 `onDispose`/cleanup 显式清理；使用 Fast Refresh 时 cleanup 不应卸载仍需保留 state 的 root。

### 实现约束（真实浏览器验证得出）

1. refresh preamble 必须在 react、react-dom 求值之前执行。Rollup 会先求值 chunk 内所有静态 import，因此 preamble 必须拆成独立 chunk，并由 wrapper 显式先加载。
2. content script world 没有 DevTools hook，preamble 需要先创建最小的 `__REACT_DEVTOOLS_GLOBAL_HOOK__`，React 才会注入 renderer，refresh runtime 才能接线。
3. `react`、`react-dom`、`scheduler`、`react-refresh` 的模块实例跨重新注入持久化复用，持久化 key 使用包名而不是带 hash 的 chunk 文件名。
4. `react-dom/client` 的导入被重写到 root 缓存 shim：同一 container 复用同一个 root，`unmount` 时移出缓存。打包后的导出名被压缩，不能按属性名包装模块导出。
5. 重新注入的 content bundle 必须是单一 IIFE 作用域，不得在 world 顶层重复声明 `const`/`let`。
6. 组件模块经 `react-refresh/babel` 注册组件族与 hook 签名；更新后调用 `performReactRefresh()`，由 client 在 setup 完成后触发，wrapper 另有兜底调用。

### 运行时验收

1. 修改组件实现后，已挂载组件原地更新：DOM 呈现新版本，hooks state 保留，宿主页面无导航/刷新，background 与无关扩展页面不重启。
2. 连续至少三次更新，同一 container 只有一个 React root、一份 UI，不重复堆叠 DOM 或事件。
3. hooks 签名变化时按 React Refresh 语义重置该组件 state，其余组件保留；不得静默保留与新实现不兼容的旧 state。
4. 用户 cleanup 调用 `root.unmount()` 后再次更新，仍只有一个 root，且不引用已卸载的 root。
5. 未启用 HMR 的项目、非 React content script、ISOLATED 与 MAIN 两个 world 行为分别验证；严格 host CSP 下可用，不使用 eval，不从开发服务器加载扩展远程 JavaScript。
6. 生产产物不含 refresh runtime、preamble、组件注册代码或开发传输客户端；显式用户权限保留。
7. 语法错误或失败构建保持最后成功版本且不产生半更新；修复后恢复。
8. 全仓 lint/typecheck/tests 通过，现有 content HMR、reload 与 Network Rewrite 回归不新增失败；Playwright Chromium 证据包含版本、world、导航次数与异常记录。

失败标准：通过整扩展 reload 或宿主刷新实现组件更新；state 丢失却报告成功；出现两个 root 或重复 DOM；生产产物残留 refresh runtime；因重新注入产生顶层重复声明错误。
