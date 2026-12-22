# @vite-react-chrome-extension/skills

Agent Skills for `@vite-react-chrome-extension/plugin` and `@vite-react-chrome-extension/template`. They teach an AI coding assistant how to create a Chrome extension project, integrate the plugin and diagnose build or development problems.

Read the bilingual documentation site for full guides and examples: [wenqi42.github.io/vite-react-chrome-extension-template-plugin](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/).

[English](#english) · [简体中文](#简体中文)

## English

These are Markdown instruction files, not a runtime library. Installing this package adds no code to your extension or bundle.

### Contents

| Path | Use it when |
| --- | --- |
| `chrome-extension-plugin/SKILL.md` | Adding or configuring the plugin in an existing Vite project, wiring Manifest V3 pages/background/content scripts, handling permissions, development reload, content-script HMR, dynamic scripts or Doctor. |
| `chrome-extension-create/SKILL.md` | Creating a project with the CLI, choosing ESLint/Prettier/Tailwind/CSS options, or checking a generated project. |
| `evals.json` | Evaluation cases used to test the skill instructions. Not needed at runtime. |

Each `SKILL.md` uses YAML frontmatter with a skill name and description, followed by the instructions themselves.

### Install

```bash
pnpm add -D @vite-react-chrome-extension/skills
```

### Use

Copy the skill folder your assistant should load into its skills directory, or reference the installed file directly. For an assistant that reads project skills from `.claude/skills/`:

```bash
mkdir -p .claude/skills
cp -R node_modules/@vite-react-chrome-extension/skills/chrome-extension-plugin .claude/skills/
```

For assistants without a skills directory, point the assistant at the file in the prompt:

```text
Read node_modules/@vite-react-chrome-extension/skills/chrome-extension-plugin/SKILL.md
and follow it to add @vite-react-chrome-extension/plugin to this project.
```

Choose one skill for the task instead of loading both: `chrome-extension-plugin` handles existing projects and `chrome-extension-create` handles new project generation.

### Versions

The skill content describes the behavior of the `@vite-react-chrome-extension/plugin` and `@vite-react-chrome-extension/template` releases in the same repository. Keep the skills package version aligned with the packages you actually use.

For [v0.2.0](https://github.com/wenqi42/vite-react-chrome-extension-template-plugin/blob/master/docs/releases/v0.2.0.md), refresh any copied `SKILL.md` files too. Static entries belong in `modules/contentScripts/` or `manifest.content_scripts`. The `contentScripts` object holds build options.

### Links

- [Documentation site](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/)
- [Plugin package](https://www.npmjs.com/package/@vite-react-chrome-extension/plugin)
- [Project generator](https://www.npmjs.com/package/@vite-react-chrome-extension/template)
- [Repository](https://github.com/wenqi42/vite-react-chrome-extension-template-plugin#readme)

## 简体中文

这是给 AI 编程助手使用的 Agent Skills，不是运行时代码库。安装本包不会给扩展或构建产物增加任何代码。

完整指南和示例见在线文档站点：[wenqi42.github.io/vite-react-chrome-extension-template-plugin](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/)。

### 包内容

| 路径 | 适用场景 |
| --- | --- |
| `chrome-extension-plugin/SKILL.md` | 在已有 Vite 项目中接入或配置插件，处理 Manifest V3 页面、background、content script、权限、开发期 reload、content script HMR、动态脚本或 Doctor。 |
| `chrome-extension-create/SKILL.md` | 使用 CLI 创建项目，选择 ESLint/Prettier/Tailwind/样式选项，或检查生成的项目。 |
| `evals.json` | 用于评估 skill 指令的测试用例，运行时不需要。 |

每个 `SKILL.md` 都以 YAML frontmatter 声明 skill 名称和描述，后面是具体指令。

### 安装

```bash
pnpm add -D @vite-react-chrome-extension/skills
```

`pnpm add -D @vite-react-chrome-extension/skills` 和 `yarn add -D @vite-react-chrome-extension/skills` 同样可用。

### 使用

把需要加载的 skill 目录复制到助手的 skills 目录，或直接引用安装后的文件。若助手从 `.claude/skills/` 读取项目级 skills：

```bash
mkdir -p .claude/skills
cp -R node_modules/@vite-react-chrome-extension/skills/chrome-extension-plugin .claude/skills/
```

没有 skills 目录的助手，可以在提示词中指定已安装的文件：

```text
读取 node_modules/@vite-react-chrome-extension/skills/chrome-extension-plugin/SKILL.md，
按其中的步骤把 @vite-react-chrome-extension/plugin 接入当前项目。
```

按任务选择一个 skill 即可，不需要同时加载两个：已有项目接插件用 `chrome-extension-plugin`，新建项目用 `chrome-extension-create`。

### 版本

Skill 内容描述同一仓库中 `@vite-react-chrome-extension/plugin` 和 `@vite-react-chrome-extension/template` 对应版本的行为。使用时应让 skills 包的版本与实际安装的插件、模板版本保持一致。

升级到 [v0.2.0](https://github.com/wenqi42/vite-react-chrome-extension-template-plugin/blob/master/docs/releases/v0.2.0.zh-CN.md) 后，请同步更新之前复制到项目的 `SKILL.md`。静态入口放在 `modules/contentScripts/` 或写入 `manifest.content_scripts`，`contentScripts` 对象只接收构建选项。

### 相关链接

- [在线文档站点](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/)
- [插件包](https://www.npmjs.com/package/@vite-react-chrome-extension/plugin)
- [项目生成器](https://www.npmjs.com/package/@vite-react-chrome-extension/template)
- [仓库](https://github.com/wenqi42/vite-react-chrome-extension-template-plugin#readme)
