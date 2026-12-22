# Manifest 约定补全验收标准

路径：A    范围：`packages/vite-plugin-chrome-extension/` 的 Manifest 生成与权限来源记录，以及 Network Rewrite 示例配置和公开文档

构建根据 Vite `publicDir` 下 `icon/` 目录中的图标文件补全 `icons` 和 `action.default_icon`，并在 Manifest 声明侧栏时补上 `sidePanel` 权限。手写的字段优先，构建不会修改它们。

## 条件

| # | 前置 | 操作 | 期望结果（可观察/可断言） | 验证方式 | 证据 |
|---|---|---|---|---|---|
| 1 | `public/icon/` 有 `icon-16.png`、`icon-32.png`、`icon-48.png`、`icon-128.png`，`manifest` 没有 `icons` | 生产构建 | `dist/manifest.json` 的 `icons` 为 `{"16":"icon/icon-16.png","32":"icon/icon-32.png","48":"icon/icon-48.png","128":"icon/icon-128.png"}`，键按数值升序，四个文件都在输出目录的 `icon/` 中 | 单测（真实 Vite 构建） | 断言 |
| 2 | 同 1，项目有 popup 页面，或手写了 `action.default_title` | 生产构建 | `action.default_icon` 与 `icons` 相同，`action` 的其他字段保持不变 | 单测 | 断言 |
| 3 | 同 1，最终 Manifest 没有 `action` | 生产构建 | 构建不为图标新建 `action` | 单测 | 断言 |
| 4 | 同 1，手写 `icons: { 128: 'brand.png' }`，`action.default_icon` 手写为字符串或只含部分尺寸的对象 | 生产构建 | 两个字段与手写值完全一致，不补其他尺寸 | 单测 | 断言 |
| 5 | 只有不符合 `public/icon/icon-<正整数>.png` 的文件，例如 `public/icon-16.png`、`public/icon/icon.png`、`public/icon/icon-16.svg`、`public/icon/icon-small.png`、`public/icon/sub/icon-16.png` | 生产构建 | 不生成 `icons` 和 `action.default_icon` | 单测 | 断言 |
| 6 | Vite 配置 `publicDir: false`，同时存在约定文件 | 生产构建 | 不生成 `icons` 和 `action.default_icon` | 单测 | 断言 |
| 7 | 存在 `modules/sidepanel/index.html`，没有手写 `permissions` | 生产构建 | `permissions` 含 `sidePanel` | 单测 | 断言 |
| 8 | `pages: false`，手写 `side_panel.default_path` | 生产构建 | `permissions` 含 `sidePanel` | 单测 | 断言 |
| 9 | 同 7，`autoPermissions: false` | 生产构建 | 不添加 `sidePanel` | 单测 | 断言 |
| 10 | 同 7，`permissions` 已手写 `sidePanel` | 生产构建 | `sidePanel` 只出现一次，`chrome-extension-diagnostics.json` 的 `explicit` 等于手写列表 | 单测 | 断言 |
| 11 | 同 7 | 构建后运行 Doctor `--json` | `permissions.inferred` 含 `sidePanel`，来源的 `file` 是 Manifest 中的侧栏页面路径，`api` 为 `manifest.side_panel`，报告没有 `PERMISSION_PROVENANCE_UNAVAILABLE` | 单测或 CLI | 断言 |
| 12 | 没有侧栏，代码也没有调用 `chrome.sidePanel` | 生产构建 | 不添加 `sidePanel` | 单测 | 断言 |
| 13 | Network Rewrite 示例把图标移到 `public/icon/`，删除手写的 `icons` 和 `action.default_icon` | 构建并运行示例回归和 `network-rewrite` 浏览器套件 | 产物 Manifest 的两个字段引用 `icon/icon-*.png`，`verify:extension` 通过，浏览器套件通过 | 示例构建 + 浏览器套件 | 日志 |

## 失败标准

- 任一条件未满足即 FAIL
- 修改或删除手写的 `icons`、`action.default_icon`、`permissions` 即 FAIL
- 为没有 `action` 的扩展新建 `action` 即 FAIL
