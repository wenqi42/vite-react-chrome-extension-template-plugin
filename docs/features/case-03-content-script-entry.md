# CASE-03：Content script source entry 编译

状态：现有（静态构建与 MAIN world / 严格 CSP 已有 Playwright Chromium 浏览器回归；图片与 `import()` 的运行时行为见 [CASE-22](case-22-content-script-assets.md)）。

## 用户场景

Manifest 中可以直接把 `src/content.ts`、`src/content.js` 等源码写入
`content_scripts[].js`。插件会把存在的源码入口加入 Vite/Rollup 输入，并在产物阶段
将入口路径改写为真实输出路径。

```ts
chromeExtension({
  manifest: {
    name: 'Content entry',
    version: '1.0.0',
    content_scripts: [{
      matches: ['https://example.com/*'],
      js: ['src/content.ts'],
      run_at: 'document_start',
      world: 'ISOLATED',
    }],
  },
})
```

默认情况下，匹配到的 JS chunk 会被静态依赖内联并包在 IIFE 中。这样生成的脚本没有
顶层 `import`，可以直接由 Chrome content script 加载。ISOLATED world 里 `import.meta.url`
会换成扩展地址。动态 `import()` 加载的模块一般仍是独立输出文件，由 CASE-04 的资源图纳入 WAR。
和内容脚本共用模块的懒加载模块会并进内容脚本文件，调用 `import()` 时才执行。图片、背景图和
懒加载模块的完整契约见 [CASE-22](case-22-content-script-assets.md)。

v0.2.0 移除了 `contentScripts: [...]`，继续使用会导致构建失败。把原数组移入
`manifest.content_scripts` 即可保留原来的 `matches`、`run_at`、`world` 和 frame 设置。
已有 `manifest` 对象时请合并到该对象里。详见[迁移示例](../releases/v0.2.0.zh-CN.md)。传入
`contentScripts: { standalone: false }` 可以关闭源码入口的 IIFE 转换，适用于项目已
自行产出 Chrome 兼容脚本的场景。插件不会把不存在的源码路径伪装成已编译产物。

## 目录与匹配规则

省略 `manifest.content_scripts` 或传 `[]` 时递归扫描 `modules/contentScripts/`。JS、TS 和 CSS 入口按路径排序，自动收集被导入的样式。辅助模块、懒加载模块与运行时注入的文件不单独静态注入。图片、音频等其他文件按项目相对路径复制并加入 WAR。隐藏路径、类型声明、源码映射、符号链接和 `node_modules` 跳过。非空列表只构建声明的静态入口和依赖。

`allResourceMatch: ['https://example.com/*']` 优先于所有静态条目和按网站匹配的 WAR。省略或传 `[]` 沿用各自的 `matches`，未指定时默认 HTTP 和 HTTPS。配置范围不会替代主机权限或运行时注册参数。

`type: "module"` 用于后台 worker。内容脚本源码可以静态导入，构建产物仍按经典脚本注入。详见[目录约定验收](../spec/acceptance/content-script-conventions.md)。

`pageRoot` 和 `pages: false` 只控制 HTML 页面发现。想停用目录里的某个脚本，可将它移出 `modules/contentScripts/`，或显式列出仍需注入的入口。该目录内的独立资源会对匹配网站开放。

## 生成产物和错误边界

- `manifest.content_scripts[].js` 的源路径会重写为真实 bundle 文件名。
- 内容脚本及其静态依赖 `import` 的 CSS 会追加到同一条目的 `content_scripts[].css`，排在手写样式之后，由 Chrome 注入匹配页面。`?inline` 导入的样式不会写入，适合放进 Shadow DOM。`contentScripts: { standalone: false }` 时插件不写入，契约见[内容脚本导入 CSS 验收标准](../spec/acceptance/content-script-css.md)。
- 静态依赖 chunk 会内联到 content script；共享依赖 chunk 不会从其他入口删除。
- HTML 页面入口保持 HTML 输出路径，不会被错误替换为页面脚本 chunk。
- 真实构建中缺失的 manifest 本地引用会产生带字段路径和修复建议的错误。
- 动态 `import()`、导入的图片和注入样式里的背景图由 CASE-22 的浏览器套件验证；项目自定义运行时 API 仍需按 CASE-10 在 unpacked extension 中验证；`world: 'MAIN'` 与严格 host CSP 已由 `content-hmr` / `content-client-package` 浏览器回归覆盖。

## 验证

```bash
pnpm run typecheck
pnpm exec vitest run packages/vite-plugin-chrome-extension/test/plugin.vitest.ts
pnpm exec vitest run packages/vite-plugin-chrome-extension/test/content-script-css.vitest.ts
pnpm --filter @vite-react-chrome-extension/plugin run build
pnpm --filter @example/basic-extension... run build
pnpm run test:browser -- --suite content-script-css
pnpm exec vitest run packages/vite-plugin-chrome-extension/test/content-script-conventions.vitest.ts
node tests/browser/run.mjs --suite content-script-conventions
```

单元测试覆盖入口路径回写、静态依赖内联、IIFE 无顶层 ESM import，以及
`autoPermissions` 继续保留的路径。HTTP 预览不能替代 unpacked extension 的浏览器
runtime 验证。
