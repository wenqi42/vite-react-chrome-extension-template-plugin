# 内容脚本目录与声明验收标准

路径 A。静态入口使用 `manifest.content_scripts`，`contentScripts` 只包含构建选项。

| # | 操作 | 预期与证据 |
|---|---|---|
| 1 | 检查公开声明，构建使用旧数组的配置 | `manifest.content_scripts` 提示 `js`、`css`、`matches`、`world`、`run_at`、frame 及 glob 选项，错误类型、外层数组和无效 world 有 TS 诊断。旧数组在构建时报错并指向 `manifest.content_scripts`。迁移两处旧测试，保留其他快捷字段与 Manifest 优先级断言。 |
| 2 | 在 `modules/contentScripts/` 放置多层 JS、TS、CSS、图片、音频，空配置构建。根目录 `contentScripts/` 放对照文件 | 只扫描 `modules/contentScripts/`，使用 HTTP/HTTPS 全域，生成经典 JS 和 CSS，所有入口及独立资源都存在并列入 WAR。图片、音频按项目相对路径复制，不能成为 js/css。无脚本时不生成空脚本条目。 |
| 3 | 设置插件顶层 `allResourceMatch: string[]`，另有手写静态脚本、WAR 和动态入口 | 非空范围覆盖手写静态条目的 matches、自动条目以及所有网站 WAR（含手写及动态）。仅有 extension_ids 的授权保持原样。保留其他属性和静态条目顺序，不新增 host 权限。空数组或省略时保留具体 matches，缺省为 HTTP/HTTPS。拒绝非法类型。 |
| 4 | 显式指定非空静态脚本列表及 `contentScripts: { dynamic: true }`，另测自动扫描 | 手写模式只构建声明的入口及依赖，`import()` 独立模块进入 WAR，不注入同目录无关文件。省略或 `content_scripts: []` 自动扫描，忽略声明文件、隐藏文件和符号链接。 |
| 5 | 同目录包含入口静态和动态导入的辅助模块、导入的 CSS、`contentScripts.dynamic` 或 `chrome.scripting` 源码 | 辅助模块与动态入口不单独静态注入，导入样式不重复。原有动态映射、WAR 和 `import()` 行为可用。 |
| 6 | Chromium 加载约定产物 | 匹配页运行入口，样式生效，懒加载与共享状态正常，辅助代码只运行一次，无脚本错误。 |
| 7 | 内容脚本和扩展页面共用静态依赖，内容脚本直接或在共享依赖的懒加载模块中再次 `import()` 已打入的模块 | 复用本次注入的实例，无重复执行，不从 IIFE 导入。动态注入时已合并的懒加载文件不进自动 WAR。 |
| 8 | 运行单测、类型、现有内容脚本及开发回归、站点检查 | 现有 CSS、图片、动态脚本、开发重载及 HMR 行为保持。中英文和技能文档说明目录、默认范围、迁移和限制。 |

使用真实 Vite 构建、类型检查、浏览器回归及产物断言。任一条件未满足即 FAIL。
