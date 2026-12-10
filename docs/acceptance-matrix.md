# Acceptance matrix

本矩阵定义发布前需要验证的行为。状态使用：`现有`、`部分支持`、`待实现`、`不支持`。

## 质量门槛

| 项目 | 标准 | 命令/证据 |
| --- | --- | --- |
| TypeScript | 源码、脚本、CLI、插件、测试和示例无 error | `npm run typecheck` |
| ESLint | 仓库 JS/TS/TSX 源码无 error，独立验证检出能力 | `npm run lint`；[验收标准](spec/acceptance/repository-lint.md) |
| Unit tests | CLI、Manifest、资源图、reload 核心路径通过 | `npm test` |
| Coverage | 核心逻辑 lines/functions/statements/branches 均 >90% | `npm run test:coverage` |
| Build artifacts | Manifest、页面、worker、content script、CSS/WAR 引用闭合 | `npm run verify:extension -- --dist <dist>` |
| Template | 四个页面模块、`_locales`、ESLint/Prettier 四组合、CSS/Less/Sass 三种样式可生成和构建 | `npm run test:acceptance`；外部空目录验证 |
| Chrome runtime | unpacked extension 可加载，页面/worker/content 无新增异常 | Chrome for Testing + CDP |
| Documentation | `README.md` 与 `README.zh-CN.md`、skills、站点、API 类型和 feature 文档一致 | 文档审阅 |

## 功能状态

| ID | 功能 | 状态 | 验收 |
| --- | --- | --- | --- |
| BASE-01 | MV3 Manifest 生成 | 现有 | plugin tests + verifier |
| BASE-02 | Manifest 合并和优先级 | 现有 | deep merge、显式覆盖、权限去重 |
| BASE-03 | 页面发现 | 现有 | popup/options/sidepanel/devtools |
| BASE-04 | background source entry | 现有 | `defineBackground` + worker 文件 |
| BASE-05 | content script IIFE | 现有 | 无顶层 ESM import |
| BASE-06 | WAR 资源图 | 现有 | CSS、资源、动态 chunk 和用户 WAR |
| BASE-07 | AST 权限推导 | 现有 | 显式权限、unknown namespace、关闭开关；映射覆盖全部已文档化 namespace，`npm run verify:permission-map` 在真实 Chrome 中交叉验证 |
| BASE-08 | Tailwind/PostCSS | 现有 | 默认注入、`tailwind:false`、可选 peer 缺失时报错 |
| BASE-09 | CLI 安全创建 | 现有 | 非空目录、非法参数、取消输入 |
| BASE-10 | 可选工具与样式 | 现有 | ESLint/Prettier × CSS/Less/Sass |
| BASE-11 | 动态 content script 构建 | 现有 | [验收标准](spec/acceptance/dynamic-content-scripts.md)：原生 `chrome.scripting` 调用收集与字面量改写、`contentScripts.dynamic` 声明、稳定文件名、standalone 输出、映射文件与 WAR；真实 Chrome 注册与注入 |
| BASE-12 | 模板页面入口与 i18n | 现有 | [验收标准](spec/acceptance/template-modules.md)：popup/options/sidepanel/devtools 四个模块、`_locales` 与 `default_locale`、样式选择对全部模块生效；生成项目真实 Chrome 验收 |
| DEV-01 | 页面自动 reload | 现有 | page-only source edit |
| DEV-02 | worker/extension reload | 现有 | background/content/Manifest edit |
| DEV-03 | 失败构建保护 | 现有 | syntax error、late write error、public 删除 |
| DEV-04 | worker heartbeat/reconnect | 现有 | 36 秒 idle、同端口重启 |
| DEV-05 | Content script 原地 HMR | 现有 | [验收标准](spec/acceptance/content-hmr.md)：两种 world、清理、状态、CSS、无导航更新；需显式 hmr 与生命周期注册，不兼容条目回退 |
| DEV-08 | Content script React Fast Refresh | 现有 | [验收标准](spec/acceptance/content-hmr.md) 增量章节：content 模块图含 React 时内置启用，组件原地替换并保留 hooks state，单 root，严格 CSP；`npm run test:react-refresh` |
| DEV-06 | 扩展页面状态保留 HMR | 不支持 | 后续方向 |
| DEV-07 | Firefox target | 不支持 | 后续方向 |
| APP-01 | Network rewrite sidebar fixture | 现有 | 示例 39 项回归 + Chrome/CDP 30 项检查；真实 SIDE_PANEL、Fetch/XHR、header/body 改写、失败回退、URL 通配符、规则导入导出和脚本 console，见 [验收标准](spec/acceptance/network-rewrite.md) |
| SITE-01 | Astro 中英文文档站点 | 现有 | `site` workspace 的 Astro/Tailwind/PostCSS 构建、首页/功能/指南三页 × 中英双路由、语言切换、命令复制、自托管字体与 `motion` 动效；面向使用者，不含仓库验收命令；见 [技术库文档站点](features/case-18-library-site.md) |
| QA-01 | 打包与生成项目自动验收 | 现有 | [验收标准](spec/acceptance/acceptance-pipeline.md)：36 工具/样式组合 × Vite 5/6/7、真实 Chrome、CI |
| DX-01 | Extension doctor | 现有 | [验收标准](spec/acceptance/extension-doctor.md)：静态、权限来源、开发服务、Chrome、外部 bin |

## 必跑命令

```bash
npm run lint
npm run test:lint
npm run typecheck
npm test
npm run test:coverage
npm run build:example
npm run build:vanilla-example
npm run verify:extension -- --dist examples/basic-extension/dist --json
npm run verify:extension -- --dist examples/vanilla-extension/dist --json
npm run test:dev-reload -- --chrome /path/to/chrome-for-testing
npm run build:network-example
npm run verify:extension -- --dist examples/network-rewrite-extension/dist --json
npm test --workspace @example/network-rewrite-extension
npm run test:network-rewrite -- --chrome /path/to/chrome-for-testing --headed
npm run test:doctor -- --chrome /path/to/chrome-for-testing
npm run verify:permission-map -- --chrome /path/to/chrome-for-testing
npm run test:content-hmr -- --chrome /path/to/chrome-for-testing
npm run test:react-refresh -- --chrome /path/to/chrome-for-testing
npm run test:dynamic-scripts -- --chrome /path/to/chrome-for-testing
npm run test:dynamic-scripts -- --native --chrome /path/to/chrome-for-testing
npm run test:acceptance -- --chrome /path/to/chrome-for-testing
npm run site:check
npm run site:build
```

## 运行时边界

- Chrome 开发者模式必须开启；命令行首次加载不等于 reload 权限已验证。
- HTTP 页面预览不等于扩展 runtime 验收。
- 整扩展 reload 会关闭已有扩展页面，页面状态不会保留。
- 默认路径的 content script 更新后需刷新匹配宿主网页。原地 HMR 需显式启用、注册生命周期，并单独通过两个 world 的无导航验收。
- React Fast Refresh 只覆盖 content script 组件实现；hook 签名变化会重置该组件 state，模块级副作用仍需显式清理。
- 动态 content script 变化触发完整扩展 reload，运行时注册需要 background 重新建立；扩展更新或 reload 会清空 `registerContentScripts` 注册。
- 有筛选条件的模板验收只代表对应组合。完整矩阵需要 36 项完成记录、最终打包标识及各自真实 Chrome 证据。
- Doctor 的 skipped 检查不能代表对应 dev/Chrome 场景通过；诊断范围为常见配置、资源和当前运行状态。
- 浏览器验收脚本需要 Node 22+ 与 Chrome for Testing；库本身支持 Node 18+。
