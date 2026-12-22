# CASE-20：模板页面入口与 i18n

状态：现有；契约见[验收标准](../spec/acceptance/template-modules.md)。

## 生成的项目

`@vite-react-chrome-extension/template` 生成的 React + TypeScript 项目包含：

- `modules/popup`、`modules/options`、`modules/sidepanel`、`modules/devtools`：每个模块自带 `index.html`、`index.tsx` 和 `<模块名>.css`。
- `modules/background/background.ts`：独立 background 入口。
- `pnpm run build` 后运行 `pnpm run doctor`，等同于 `pnpm exec chrome-extension-doctor --dist dist --json`。静态检查通过后仍需在 Chrome 验证交互，见[模板 Doctor 验收](../spec/acceptance/template-doctor.md)。
- `public/_locales/en/messages.json` 与 `public/_locales/zh_CN/messages.json`。

页面由插件的 `modules/*/index.html` 约定发现，Manifest 自动声明 `action.default_popup`、`options_ui.page`、`side_panel.default_path` 和 `devtools_page`。删除模块目录后，对应入口随之移除。模板显式声明的 `tabs` 和 `sidePanel` 仍会保留，请在 `vite.config.ts` 中移除不需要的权限。

v0.2.0 模板只在 `devDependencies` 中声明一次构建插件，版本与生成器一致。旧项目无需重新生成，按[升级说明](../releases/v0.2.0.zh-CN.md)调整依赖和脚本配置即可。

## CLI 创建

CLI 支持用 `--eslint/--no-eslint`、`--prettier/--no-prettier`、`--tailwind/--no-tailwind` 和 `--css/--less/--sass` 显式指定选项。未提供目录时会询问项目名；未提供可选工具或样式选项时，交互式终端会用确认提示和方向键选择菜单补齐对应选择。取消或输入结束不会写入项目文件；非交互场景应显式传入全部选择。

## 样式

CLI 的 `--css` / `--less` / `--sass` 对四个页面模块统一生效：样式文件后缀、TSX 的 import 路径都会同步调整。`--no-tailwind` 时四个模块的样式表替换为普通样式表（`.sass` 使用缩进语法），并从依赖中移除 `tailwindcss` 与 `@tailwindcss/postcss`。

模板的 `assetFileNames` 按模块命名页面样式表，产物是 `assets/css/popup.css`、`assets/css/options.css`、`assets/css/sidepanel.css`、`assets/css/devtools.css`，不会因为入口都叫 `index.tsx` 而出现 `index2.css`。插件只在项目没有声明 `output.assetFileNames` 时提供默认值 `assets/css/[name][extname]`；`chromeExtension({ assetFileNames })` 优先级最高。

## i18n

Manifest 使用 `default_locale: 'en'`，`name` 与 `description` 写成 `__MSG_extName__`、`__MSG_extDescription__`。CLI 用项目名写入两个语言文件的 `extName`。

页面通过 `chrome.i18n.getMessage` 读取文案，并带内置英文回退，消息缺失时页面不会空白：

```tsx
const text = (key: string, fallback: string) =>
  chrome.i18n?.getMessage(key) || fallback
```

新增语言时在 `public/_locales/<locale>/messages.json` 放一份翻译即可；默认语言的 `messages.json` 必须包含所有键，否则 Chrome 会拒绝加载。

## devtools 页面

`modules/devtools` 是 `devtools_page`。它在 `chrome.devtools` 可用时用 `chrome.devtools.panels.create` 注册面板，作为普通标签页打开时只是普通扩展页面，不会报错。

## 验证

```bash
pnpm --filter @vite-react-chrome-extension/template run test
pnpm run test:acceptance -- --case <id>
```

生成项目的浏览器验收会加载扩展、确认四个页面都渲染出内容、`manifest.default_locale` 与 `_locales/en/messages.json` 存在，以及 `chrome.i18n.getMessage('extName')` 返回项目名。
