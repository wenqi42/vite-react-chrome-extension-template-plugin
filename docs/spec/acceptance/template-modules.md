# 模板页面入口与 i18n

范围：CLI 模板（`packages/create-chrome-extension/template`）、`bin/create.ts` 的样式与语言文件处理、`tests/acceptance/acceptance-browser.mjs` 的生成项目探针。插件页面发现与 Manifest 映射保持不变。

## 公开契约

1. 模板包含四个页面模块：`modules/popup`、`modules/options`、`modules/sidepanel`、`modules/devtools`，每个模块自带 `index.html`、`index.tsx` 和 `<模块名>.css`；`modules/background/background.ts` 保持独立入口。
2. 生成项目的 Manifest 通过页面发现声明 `action.default_popup`、`options_ui.page`、`side_panel.default_path`、`devtools_page`，并声明 `sidePanel` 权限。
3. CLI 的样式选择（`--css` / `--less` / `--sass`）与 `--no-tailwind` 对四个页面模块一致生效：样式文件后缀、TSX 的 import 路径、无 Tailwind 时的纯样式表内容。
4. 模板带 `_locales`：`public/_locales/en/messages.json`（默认语言）和 `public/_locales/zh_CN/messages.json`；Manifest 使用 `default_locale: "en"`，`name` 与 `description` 使用 `__MSG_extName__`、`__MSG_extDescription__`。
5. CLI 用项目名写入两个语言文件的 `extName`；页面通过 `chrome.i18n.getMessage` 读取文案，消息缺失时回退到内置英文文案，页面不会空白。
6. devtools 页面只在 `chrome.devtools` 可用时创建面板；作为普通标签页打开时不报错。

## 运行时验收

1. 生成项目在 Playwright Chromium 中加载，没有 Manifest 或本地化错误；popup、options、sidepanel、devtools 四个页面都渲染出非空内容。
2. dist 中存在 `_locales/en/messages.json` 与 `_locales/zh_CN/messages.json`；`manifest.default_locale` 为 `en`；页面内 `chrome.i18n.getMessage('extName')` 返回项目名。
3. 样式后缀与 `--no-tailwind` 的组合能完成构建，产物校验 `issues` 为空。
4. 现有 36 组合验收流水线不新增失败；全仓 lint/typecheck/tests 通过。

## 失败标准

- 任一页面模块缺失，或 Manifest 未声明对应入口。
- `_locales` 缺失、`default_locale` 缺失或占位符消息缺失，导致 Chrome 拒绝加载或页面空白。
- 样式选择或 `--no-tailwind` 只作用于部分模块。
- devtools 页面在普通标签页中报错。
