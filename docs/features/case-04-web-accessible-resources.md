# CASE-04：WAR 资源图和 `web_accessible_resources`

状态：现有（静态 bundle 资源图已验证；图片、背景图和懒加载模块的页面加载见 [CASE-22](case-22-content-script-assets.md) 的浏览器套件）。

## 用户场景

插件从 content script 的 JS/CSS 入口和 Rollup/Vite 输出图收集可访问资源：

- content script 输出 JS；
- 内容脚本及其静态依赖的 `viteMetadata.importedCss` 关联的 CSS；
- `viteMetadata.importedAssets` 和 `referencedFiles` 中的图片、字体和其他静态资源，包括 JS 导入的文件和 CSS `url()` 引用的文件；
- `dynamicImports` 关联、需要单独加载的动态 chunk，以及这些 chunk 运行时加载的静态依赖、CSS 和资源。并进内容脚本文件的懒加载 chunk 不单独列出，只收集它的 CSS 和资源；
- 注入样式（`content_scripts[].css` 和 `chrome.scripting` 注入的样式）`url()` 引用的构建产物和 `public/` 文件；
- 用户已经声明的 WAR 分组。

自动分组使用对应 content script 的 `matches`。插件顶层的非空 `allResourceMatch` 会同时覆盖静态脚本、自动和手写的网站 WAR 分组。仅授权给扩展 ID 的分组不受影响。省略或传空数组时保留原规则。用户的
`extension_ids`、`use_dynamic_url` 和其他字段会保留。相同匹配和元数据的分组会合并，
资源路径会使用 `/`、去重并稳定排序。

```json
{
  "web_accessible_resources": [
    {
      "matches": ["https://example.com/*"],
      "resources": [
        "assets/content.css",
        "content/content-ts.js",
        "assets/logo.png"
      ]
    }
  ]
}
```

`defineDynamicResource()` 返回的 `<dynamic_resource>` 占位符仍然是用户声明 helper；
它不会被静态资源图替换或删除。

## 生成产物和错误边界

- 用户 WAR 和自动 WAR 合并后，每个分组的 resources 只保留一份并按字典序排序。
- 同一 `matches` 的自动资源会补入用户分组，同时保留用户字段。
- `public/` 中的资源可作为用户声明的合法引用；其他不存在的资源在真实 bundle 中
  会给出字段定位错误。
- 资源图收集不推断 host permission；host 权限仍须在 manifest 中显式声明。
- 加入 WAR 只让资源可以被网页访问。内容脚本 `import` 的 CSS 由 CASE-03 写入 `content_scripts[].css` 后才会注入页面，WAR 中仍保留这些样式。
- 自动分组沿用最终的 `matches`。若只在文档页运行脚本，可设置 `matches: ['https://example.com/*']` 和 `include_globs: ['https://example.com/docs/*']`。这只缩小脚本注入范围，资源仍对整个网站可见。
- 将 `https://example.com/docs/*` 直接写到网站资源匹配规则会触发 `WAR_MATCH_PATH`。插件保留路径，Doctor 只给出警告，即使 `ok: true`，Chrome 也可能拒绝加载扩展。
- JS 里直接写的 `public/` 路径无法从构建图得知，需要用户自己声明。
- 只有静态 build 通过不代表 host 页面可加载，必须在 unpacked extension 中用
  Playwright Chromium/CDP 检查网络请求和页面控制台。

## 验证

```bash
pnpm run typecheck
pnpm exec vitest run packages/vite-plugin-chrome-extension/test/plugin.vitest.ts
pnpm run test:coverage
```

测试覆盖 CSS、静态资源、动态 chunk、用户 WAR、去重、匹配分组和稳定排序。浏览器
验收应在真实扩展中打开匹配 host 页面并确认资源请求没有 404。
