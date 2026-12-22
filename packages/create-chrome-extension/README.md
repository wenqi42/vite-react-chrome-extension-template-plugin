# @vite-react-chrome-extension/template

**Write less manifest.**

Start a Chrome MV3 extension with Vite, React and TypeScript. The template includes extension pages, a background worker and Chrome API types. Keep the modules you need and let the included plugin generate Manifest entries and infer common API permissions.

[Create a project](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/en/guide/#quick-start) · [See what the build writes](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/en/features/#manifest)

[English](#english) · [简体中文](#简体中文)

## English

### Quick start

```bash
pnpm dlx @vite-react-chrome-extension/template create my-extension --eslint --prettier
cd my-extension
pnpm install
pnpm run dev
```

Wait for the first successful build, enable Developer mode in `chrome://extensions` and load the generated `dist` directory. For production output:

```bash
pnpm run build
pnpm run doctor
```

`pnpm run doctor` runs `pnpm exec chrome-extension-doctor --dist dist --json`. It checks the built files and returns a nonzero exit code on errors. Load `dist` in Chrome to verify runtime behavior.

Node.js 18 or newer is required. If pnpm reports implicit `any` for `chunk` or `asset` in `vite.config.ts`, see [the TypeScript check before release](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/en/guide/#verify).

### CLI usage

```text
pnpm dlx @vite-react-chrome-extension/template create [directory]

--eslint | --no-eslint
--prettier | --no-prettier
--tailwind | --no-tailwind
--css | --less | --sass
```

Every option is independent. Without flags the CLI asks for the optional tools, Tailwind CSS and the stylesheet format; unattended runs should pass every choice explicitly. On an interactive terminal, tool choices use yes/no confirmations and the stylesheet format uses an arrow-key select menu. `pnpm dlx @vite-react-chrome-extension/template --help` prints the usage line.

The CLI accepts one optional project directory; when it is omitted, the CLI prompts for a project name. The target must be new or empty, and the directory name must be a lowercase npm package name (letters, numbers, dots, hyphens or underscores). It rejects non-empty targets, invalid names, unknown options and conflicting choices before writing the project. Non-empty directories are never overwritten.

### Generated project

```text
my-extension/
├── modules/
│   ├── popup/              # index.html, index.tsx and stylesheet
│   ├── options/
│   ├── sidepanel/
│   ├── devtools/
│   └── background/         # background.ts service worker
├── public/_locales/
│   ├── en/messages.json
│   └── zh_CN/messages.json
├── vite.config.ts
├── tsconfig.json
├── pnpm-workspace.yaml
└── package.json
```

The project includes:

- Four self-contained page modules, each with its own `index.html`, `index.tsx` and stylesheet.
- A background service worker at `modules/background/background.ts`.
- English and Chinese `_locales` catalogs. The Manifest uses `default_locale: 'en'` with `__MSG_extName__` / `__MSG_extDescription__`, and the CLI writes the chosen project name into both catalogs.
- `@types/chrome` and TypeScript checks.
- A `pnpm-workspace.yaml` that allows esbuild's install script, so `pnpm install` works without manual build approval.
- The plugin with automatic page discovery, Manifest generation and development reload.
- Tailwind CSS 4 by default. `--no-tailwind` removes `tailwindcss` and `@tailwindcss/postcss`, sets `tailwind: false` in `vite.config.ts` and ships a plain stylesheet.
- ESLint and Prettier only when requested. The stylesheet flag (`--css`, `--less` or `--sass`) applies to all four page modules.

### Scripts

```bash
pnpm run dev          # build-backed development server with extension reload
pnpm run build        # tsc --noEmit && vite build
pnpm run doctor       # inspect dist and print JSON
pnpm run typecheck    # tsc --noEmit
pnpm run preview      # ordinary Vite preview
pnpm run lint         # when ESLint was selected
pnpm run lint:fix     # when ESLint was selected
pnpm run format       # when Prettier was selected
pnpm run format:check # when Prettier was selected
```

`pnpm run dev` builds the extension into `dist`, publishes only successful builds and reloads the extension after changes. Page-only edits refresh extension pages; background, content-script, Manifest or shared dependency edits reload the extension and close existing extension pages. Failed builds keep the last successful output. See the [plugin documentation](https://github.com/wenqi42/vite-react-chrome-extension-template-plugin/tree/master/packages/vite-plugin-chrome-extension#readme) for content-script HMR and other development details.

### Next steps

- Edit `modules/<page>/index.tsx` for extension pages and `modules/background/background.ts` for the worker.
- Add a static script at `modules/contentScripts/reader.ts`. By default it runs on HTTP and HTTPS sites. Set `allResourceMatch` to narrow the scope or list entries in `manifest.content_scripts` for separate rules.
- Delete a page module directory to remove its entry. Check explicit permissions in `vite.config.ts` too. The starter declares `tabs` and `sidePanel`.
- Change page copy in `public/_locales/<locale>/messages.json`.

Upgrading an older template? Keep one copy of the plugin in `devDependencies`. Run `pnpm exec chrome-extension-doctor --dist dist --json` after building if your project has no `doctor` script. See the [v0.2.0 upgrade guide](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/en/guide/#upgrade-0-2).

### Links

- [Documentation site](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/)
- [Plugin package](https://www.npmjs.com/package/@vite-react-chrome-extension/plugin)
- [Repository and examples](https://github.com/wenqi42/vite-react-chrome-extension-template-plugin#readme)
- [AI assistant skills](https://www.npmjs.com/package/@vite-react-chrome-extension/skills)

## 简体中文

用 Vite、React 和 TypeScript 创建 Chrome MV3 扩展。模板已经配好扩展页面、后台 worker 和 Chrome API 类型，保留需要的模块，由内置插件生成 Manifest 入口并推导常用 API 权限。

完整指南和示例见在线文档站点：[wenqi42.github.io/vite-react-chrome-extension-template-plugin](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/)。

### 快速开始

```bash
pnpm dlx @vite-react-chrome-extension/template create my-extension --eslint --prettier
cd my-extension
pnpm install
pnpm run dev
```

等待首次构建成功后，在 `chrome://extensions` 开启开发者模式，加载项目生成的 `dist` 目录。生产构建使用：

```bash
pnpm run build
pnpm run doctor
```

`pnpm run doctor` 等价于 `pnpm exec chrome-extension-doctor --dist dist --json`，检查构建产物并输出 JSON，发现错误时退出码非零。运行效果还要在 Chrome 中加载 `dist` 验证。

需要 Node.js 18 或更高版本。如果 pnpm 项目在 `vite.config.ts` 报 `chunk` 或 `asset` 隐式 `any`，请看[发布前的类型检查](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/guide/#verify)。

### CLI 用法

```text
pnpm dlx @vite-react-chrome-extension/template create [directory]

--eslint | --no-eslint
--prettier | --no-prettier
--tailwind | --no-tailwind
--css | --less | --sass
```

各选项相互独立。不传选项时，CLI 会依次询问是否启用可选工具、Tailwind CSS 和样式格式；非交互场景应显式传入所有选择。在交互式终端里，工具选项使用 y/n 确认，样式格式使用方向键选择菜单；传入对应 flag 会跳过该问题。`pnpm dlx @vite-react-chrome-extension/template --help` 会打印用法。

CLI 接受一个可选的项目目录；不传目录时会提示输入项目名。目标目录必须是新目录或空目录，目录名必须是小写 npm 包名（字母、数字、点、连字符或下划线）。非空目录、非法名称、未知选项和冲突选项都会在写入前直接失败；非空目录不会被覆盖。

### 生成的项目

```text
my-extension/
├── modules/
│   ├── popup/              # index.html、index.tsx 和样式文件
│   ├── options/
│   ├── sidepanel/
│   ├── devtools/
│   └── background/         # background.ts service worker
├── public/_locales/
│   ├── en/messages.json
│   └── zh_CN/messages.json
├── vite.config.ts
├── tsconfig.json
├── pnpm-workspace.yaml
└── package.json
```

项目包含：

- 四个独立页面模块，每个都有 `index.html`、`index.tsx` 和样式文件。
- `modules/background/background.ts` 中的 background service worker。
- 中英文 `_locales` 文案。Manifest 使用 `default_locale: 'en'` 和 `__MSG_extName__` / `__MSG_extDescription__`，CLI 会把项目名写入两个语言目录。
- `@types/chrome` 和 TypeScript 检查。
- `pnpm-workspace.yaml`，允许 esbuild 的安装脚本，让 `pnpm install` 不需要手动批准构建脚本。
- 插件、自动页面发现、Manifest 生成和开发期 reload。
- 默认启用 Tailwind CSS 4。`--no-tailwind` 会移除 `tailwindcss` 和 `@tailwindcss/postcss`，在 `vite.config.ts` 中设置 `tailwind: false`，并换成普通样式文件。
- 仅在选中时加入 ESLint 和 Prettier。样式选项（`--css`、`--less` 或 `--sass`）作用于四个页面模块。

### 脚本

```bash
pnpm run dev          # 构建驱动的开发服务器，支持扩展 reload
pnpm run build        # tsc --noEmit && vite build
pnpm run doctor       # 检查 dist 并输出 JSON
pnpm run typecheck    # tsc --noEmit
pnpm run preview      # 普通 Vite 预览
pnpm run lint         # 选中 ESLint 时存在
pnpm run lint:fix     # 选中 ESLint 时存在
pnpm run format       # 选中 Prettier 时存在
pnpm run format:check # 选中 Prettier 时存在
```

`pnpm run dev` 会把扩展构建到 `dist`，只发布构建成功的产物，并在变化后 reload 扩展。只改页面时刷新扩展页面；改 background、content script、Manifest 或共享依赖时 reload 扩展并关闭已有扩展页面。构建失败会保留上一次成功产物。content script HMR 和其他开发细节见[插件文档](https://github.com/wenqi42/vite-react-chrome-extension-template-plugin/tree/master/packages/vite-plugin-chrome-extension#readme)。

### 下一步

- 扩展页面代码在 `modules/<page>/index.tsx`，worker 代码在 `modules/background/background.ts`。
- 把静态脚本放在 `modules/contentScripts/reader.ts`，默认匹配 HTTP 和 HTTPS 网站。用 `allResourceMatch` 统一收窄范围，或在 `manifest.content_scripts` 中逐条指定。
- 删除页面目录后，对应入口会从 Manifest 移除。模板在 `vite.config.ts` 里显式声明了 `tabs` 和 `sidePanel`，也请检查是否还需要这些权限。
- 页面文案在 `public/_locales/<locale>/messages.json` 中修改。

从旧模板升级时，插件只在 `devDependencies` 里留一份。项目中没有 `doctor` 脚本时，构建后运行 `pnpm exec chrome-extension-doctor --dist dist --json`。详见 [v0.2.0 升级指南](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/guide/#upgrade-0-2)。

### 相关链接

- [在线文档站点](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/)
- [插件包](https://www.npmjs.com/package/@vite-react-chrome-extension/plugin)
- [仓库和示例](https://github.com/wenqi42/vite-react-chrome-extension-template-plugin#readme)
- [AI 助手 Skills](https://www.npmjs.com/package/@vite-react-chrome-extension/skills)
