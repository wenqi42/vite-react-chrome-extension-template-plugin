# 动态 content script 构建

验证路径：A。入口注入、输出命名、单文件化、资源图和产物映射先由独立 Verifier 建立失败用例，再实现。

## 范围与所有权

Implementer 负责插件 `index.ts` 的入口注入、产物处理与映射输出，`dev.ts` 的运行输入指纹，以及必要的类型与文档。原有静态 `content_scripts`、WAR、权限推导、生产产物规则保持不变。

允许实现范围：`packages/vite-plugin-chrome-extension/`、`tests/browser/`、根 `package.json` scripts、公开文档与能力矩阵。

## 公开契约

1. `contentScripts.dynamic` 声明由 background 在运行时注入的脚本入口，支持 `string[]`（id 取文件名）或 `Record<id, 源码路径>`。这些入口不会写入 `manifest.content_scripts`。
2. 声明的入口加入 Vite/Rollup 输入，输出为稳定文件名 `scripts/<id>.js`；用户自定义 `entryFileNames` 时动态入口仍使用稳定文件名，其余 chunk 继续遵循用户配置。
3. 动态入口默认与静态 content script 一样编译为 standalone IIFE（无顶层 `import`）；`contentScripts.standalone: false` 时由项目自行管理输出。
4. 构建产物写出 `chrome-extension-dynamic-scripts.json`：`{ version: 1, scripts: { [id]: { js: string[], css: string[] } } }`，`css` 为入口导入的样式表，供 `chrome.scripting.registerContentScripts` / `executeScript` 使用。
5. 动态入口的输出与其依赖文件（动态 chunk、静态资源、导入的 CSS）加入 `web_accessible_resources`；动态脚本没有静态匹配规则，默认分组使用 `http://*/*` 与 `https://*/*`。
6. 入口文件不存在、id 重复或 id 含非法字符时构建直接报错并指出具体条目。
7. 运行时注册、匹配规则、host 权限与 `persistAcrossSessions` 仍由用户代码决定；插件不写 `scripting` 权限，也不写 host 权限。

## 运行时验收

1. Playwright Chromium 中，background 读取映射文件并 `chrome.scripting.registerContentScripts` 后，匹配的宿主页面获得脚本效果与 `css` 样式；不匹配的页面不受影响。
2. `chrome.scripting.executeScript({ files })` 使用映射中的 `js` 可以一次性注入成功，脚本无顶层 `import` 报错。
3. 动态入口引用本地依赖与 CSS 时，依赖被打进单文件或进入 WAR，页面中不出现缺失资源错误。
4. `vite dev` 下修改动态入口触发完整扩展 reload（注册在 reload 后由 background 重新建立），不被当作原地 HMR；修改静态 content script 仍按现有契约更新。
5. 生产产物不含开发传输客户端、开发 endpoint、开发 host permission 或开发 CSP。
6. 全仓 lint/typecheck/tests 通过；原有 content HMR、reload、Network Rewrite 与权限推导回归不新增失败。

## 增量：原生调用收集（无需声明）

范围：插件 `index.ts` 的模块扫描与产物处理；不新增需要用户导入的 API，不改变 `contentScripts.dynamic` 配置行为。

### 公开契约

1. 插件用 Babel 扫描项目模块，收集以下调用中的静态字符串字面量路径作为动态入口：`chrome.scripting.executeScript({ files })`、`chrome.scripting.registerContentScripts([{ js, css }])`、`chrome.scripting.insertCSS({ files })`，以及对应的 `browser.scripting.*`。
2. 字面量被改写为构建后的产物路径：JS 为 `scripts/<id>.js`，CSS 为 Vite 处理后的样式表路径；用户代码不需要导入任何插件 API，也不需要读取映射文件。
3. 路径先相对调用方文件解析，再相对项目根解析；解析到 `public/` 下的文件保持原样。
4. 以 `.ts`、`.tsx`、`.jsx`、`.mts`、`.cts` 结尾但解析不到源文件的字面量使构建报错并指出调用位置；其它扩展名解析不到时保持原样。
5. 同一文件被配置与原生调用同时引用时只构建一次；不同文件产生相同 id 时构建报错。
6. 同一模块内 `const`/`let`/`var` 声明的对象与数组会被解析后再收集；跨模块导入、函数参数、模板字符串、运行时拼接的路径无法静态收集，保持原样，这类入口继续用 `contentScripts.dynamic` 声明。
7. `chrome-extension-dynamic-scripts.json` 与 `web_accessible_resources` 继续包含所有动态入口（配置声明与原生收集）。

### 运行时验收

1. Playwright Chromium 中，仅使用原生 `chrome.scripting.registerContentScripts` 的项目在匹配页面获得脚本效果与样式；`executeScript({ files })` 注入成功。
2. 原生 `css` 字面量指向的样式经过 Vite CSS 管线处理后注入，产物中可读到处理后的样式表。
3. 未被收集的字面量（变量、public 文件）不产生构建错误，也不改变运行时行为。
4. 全仓 lint/typecheck/tests 通过；已有动态入口配置路径与静态 content script 回归不新增失败。

失败标准：需要用户导入新 API 或维护入口清单；改写后的路径与实际产物不一致；未解析到的 TypeScript 入口被静默忽略；同一入口重复产出或互相覆盖。

## 失败标准（配置声明路径）

- 动态入口未进入构建，或产物含顶层 `import` 导致 Chrome 加载失败。
- 映射文件缺失、id 错误，或 `css` 列表与实际导入不一致。
- 动态入口变化在 dev 下被当作原地 HMR，或没有触发任何更新。
- 动态脚本被写入 `manifest.content_scripts`。
- 缺失入口、重复 id 被静默忽略。
