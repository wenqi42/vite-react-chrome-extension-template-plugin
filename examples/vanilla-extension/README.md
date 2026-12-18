# Vanilla Extension

不依赖 React 的原生 DOM 示例，验证插件的框架无关能力：content script standalone IIFE、CSS 注入和 WAR 收集。

## 结构

```text
modules/popup/index.html      页面入口，插件自动映射到 action.default_popup
modules/popup/index.ts        原生 DOM popup，向 worker 发送一条消息
modules/popup/popup.css       普通样式表（tailwind: false）
modules/background/background.ts   service worker 源码
modules/content/content.ts    content script，在页面右下角插入徽标
modules/content/content.css   content script 样式
```

`vite.config.ts` 设置 `tailwind: false`，并在 `manifest.content_scripts` 中声明 `modules/content/content.ts` 与 `modules/content/content.css`，匹配 `http://localhost/*` 和 `http://127.0.0.1/*`，`run_at: 'document_idle'`。插件把源码编译为无顶层 `import` 的 IIFE，并把 JS、CSS 收集进 `web_accessible_resources`。

## 构建与验证

在仓库根目录执行：

```bash
pnpm --filter @example/vanilla-extension... run build
pnpm run verify:extension -- --dist examples/vanilla-extension/dist --json
```

单独开发：`pnpm --filter @example/vanilla-extension run dev`，首次构建完成后在 `chrome://extensions` 开启开发者模式并加载 `examples/vanilla-extension/dist`。

手动验收：打开扩展 popup 确认渲染并检查 worker 日志；启动任意本地 HTTP 服务（如 `pnpm dlx serve`）访问 `http://localhost:<port>/`，页面右下角应出现 `Vanilla content script loaded` 徽标。

## 覆盖与边界

- 覆盖：框架无关构建、content script IIFE + CSS、WAR 资源图、`tailwind: false`、background 稳定输出。
- 默认开发路径下修改 content script 后需要刷新匹配的宿主网页；示例没有启用 `contentScripts: { hmr: true }`，也不包含动态 content script。
- content script 只匹配 localhost，因此需要本地 HTTP 服务才能看到效果。
