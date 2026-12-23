# Worker 导入验收标准

路径 A。基线为现有 Doctor、模块 worker、内容脚本图片与懒加载契约。

| # | 操作 | 预期与证据 |
|---|---|---|
| 1 | 用 `background` 或 `defineBackground` 配置 worker，构建包含静态导入的项目 | 默认输出 `background.type` 为 `module`。显式 classic 选择仍有效。真实构建断言。 |
| 2 | 对含字面量或变量 `import()` 的 worker 产物运行 Doctor | Babel 解析产物，报告 `SERVICE_WORKER_DYNAMIC_IMPORT` 错误，包含文件和静态导入建议，退出码 1。 |
| 3 | worker 静态导入或转导出的本地模块中使用 `import()` | 报告实际文件，递归处理循环依赖。同一文件不重复报告。 |
| 4 | worker 中的注释、字符串、普通静态导入，或仅在页面和内容脚本中使用 `import()` | 不误报。缺少 worker 的合法扩展仍通过。 |
| 5 | 任意产物中含 `import("module")`、`import("worker_threads")` 或其 `node:` 前缀 | Node 内置模块不报告为 `RESOURCE_MISSING`；worker 内仍按 #2 报告 `SERVICE_WORKER_DYNAMIC_IMPORT`。 |
| 6 | 扩展页面或内容脚本中含 `import("package/subpath")` 裸动态导入 | 不报告 `RESOURCE_MISSING` error；报告带文件位置与运行时解析限制说明的 warning，避免声称该包已确认可被 Chrome 加载。相对路径仍按本地文件检查。 |

任一条件未满足即 FAIL。用单测、真实 CLI、现有 Doctor 浏览器回归验证。
