# 双语站点内容验收

路径 B。范围为 `site/` 文档及中英文 README，不改变插件、CLI 或模板行为。原有站点验收见[文档站点](../../features/case-18-library-site.md)。

| 场景 | 操作 | 应看到的结果 |
| --- | --- | --- |
| 项目定位 | 查看中英文首页、页面描述、根目录和两个包的 README | 中英文首页标题与根目录和两个包的 README 以 `Write less manifest.` 为标语。首页和各 README 说明 Vite、React、TypeScript 与减少手写 Manifest 配置的关系，列出模板、页面发现、权限推导和脚本路径处理。模板和插件各自说明用途 |
| README 结构 | 阅读中英文根目录 README 的开头和动态 content script 章节 | 标语和简介之后的第一个章节用不传 `manifest` 选项的弹窗展示生成的 `manifest.json`，列出构建填写的字段和仍需手写的配置。点击图标注入阅读模式的示例位于动态 content script 章节，并说明推导出的 `scripting` 和加入 `web_accessible_resources` 的脚本 |
| 首页 | 从创建项目读到页面示例，再切换构建示例 | 创建命令和页面目录如何影响 Manifest 出现在脚本示例之前。`executeScript`、`registerContentScripts` 和权限示例分别展示输入和对应产物，键盘可切换 |
| 页面示例 | 在新生成的项目中分别保留和移除 `modules/options` 后构建 | 默认配置下，前者的 `options_ui.page` 指向 `modules/options/index.html`，后者没有 `options_ui`。显式权限仍由开发者维护 |
| 权限示例 | 构建一个调用 `chrome.storage.local` 的最小弹窗，不配置 `manifest.permissions` | 输出 Manifest 包含 `storage`，Doctor 将其标为推导权限。文档说明 `activeTab`、主机权限等仍需显式声明 |
| 上手 | 分别选择新项目和现有项目 | 两条路径到达对应语言的指南。现有项目包含安装命令、完整 worker 和注入脚本示例、手动权限、构建和检查方法 |
| 功能边界 | 对照功能页、指南和 README | 区分 Manifest 静态声明、可静态解析的动态调用、显式动态入口。说明主机权限、原地更新的前提、动态脚本重载和 Doctor 静态检查范围 |
| 导航 | 访问六个生产路由，使用页内目录、站内链接和语言切换 | 资源和链接保留 Pages 子路径，锚点存在，语言切换保留页面，复制按钮复制完整命令 |
| 阅读 | 在桌面与窄屏打开首页、功能页和指南，禁用动效复查 | 标题、代码和表格可读，页面无横向溢出，字体正常，控制台无脚本错误 |

运行 `pnpm run check:site` 与 `pnpm run build:site`。对生成的静态页做内容断言并用 Chromium 检查交互。构建指南中的示例，核对输出路径和权限来源。网页预览不验证扩展运行时。
