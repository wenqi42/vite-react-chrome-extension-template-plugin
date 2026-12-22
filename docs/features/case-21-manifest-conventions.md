# CASE-21：图标约定与侧栏权限

状态：现有；契约见[验收标准](../spec/acceptance/manifest-conventions.md)。

## 用户场景

把图标放进 `public/icon/`，按 `icon-<尺寸>.png` 命名，就不需要在 Manifest 里重复列出每个尺寸。项目有侧栏页面时，`sidePanel` 权限也由构建补上。

```text
public/
└─ icon/
   ├─ icon-16.png
   ├─ icon-32.png
   ├─ icon-48.png
   └─ icon-128.png
modules/
├─ popup/index.html
└─ sidepanel/index.html
```

```ts
chromeExtension({ manifest: { name: 'Notes', version: '1.0.0' } })
```

构建结果的相关字段如下。

```json
{
  "icons": { "16": "icon/icon-16.png", "32": "icon/icon-32.png", "48": "icon/icon-48.png", "128": "icon/icon-128.png" },
  "action": {
    "default_popup": "modules/popup/index.html",
    "default_icon": { "16": "icon/icon-16.png", "32": "icon/icon-32.png", "48": "icon/icon-48.png", "128": "icon/icon-128.png" }
  },
  "side_panel": { "default_path": "modules/sidepanel/index.html" },
  "permissions": ["sidePanel"]
}
```

## 契约

- 只读取 Vite `publicDir` 下 `icon/` 目录中名为 `icon-<正整数>.png` 的文件，不读更深的子目录。键按尺寸升序，值是 `icon/icon-<尺寸>.png`，Vite 会把文件原样复制到输出目录的 `icon/`。
- 最终 Manifest 没有 `icons` 时写入全部尺寸。最终 Manifest 有 `action` 且没有 `default_icon` 时写入同一组尺寸。构建不会为图标新建 `action`。
- 手写的 `icons` 或 `action.default_icon` 按原样输出，不再补入其他尺寸。空对象 `icons: {}` 会去掉 `icons` 字段。
- `publicDir: false` 时不读取图标。
- 最终 Manifest 有 `side_panel`（自动发现的 `modules/sidepanel/index.html` 或手写配置）时补上 `sidePanel`。`chrome-extension-diagnostics.json` 把它记为推导权限，来源是 `{ "file": "<侧栏页面路径>", "api": "manifest.side_panel" }`，Doctor 原样报告。
- `autoPermissions: false` 时不补 `sidePanel`。手写的 `permissions` 保持不变，与推导结果合并去重。

## 验证

```bash
pnpm exec vitest run packages/vite-plugin-chrome-extension/test/manifest-conventions.vitest.ts
pnpm --filter @example/network-rewrite-extension... run build
pnpm run verify:extension -- --dist examples/network-rewrite-extension/dist --json
pnpm run test:browser -- --suite network-rewrite
```

## 限制

- 只识别 `public/icon/icon-<尺寸>.png` 这一种位置和命名。放在 `public/` 根目录或其他目录的图标需要手写。
- 主机权限、`activeTab` 和 `nativeMessaging` 仍需手写。
