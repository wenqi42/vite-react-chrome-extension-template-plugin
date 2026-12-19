# 技术库文档站点

## 能力

仓库提供一个独立的 `site/` workspace，使用 Astro 输出静态文档站点。线上地址：[https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/](https://wenqi42.github.io/vite-react-chrome-extension-template-plugin/)，通过 [GitHub Pages 工作流](../../.github/workflows/deploy.yml) 发布在项目子路径下。它是给使用者看的介绍文档：讲每项功能是什么、怎么用、需要注意什么，不搬运仓库里的验收命令和状态矩阵。

页面结构：

- 首页 `/`：首屏标题与创建命令、构建管线示意（你写的 → 插件做的 → 浏览器拿到的）、「为什么用它」六条亮点、四步快速开始、12 项功能卡片，以及结尾的开始使用区。
- 功能页 `/features/`：中英文各 13 个小节，每节讲一项功能（解决什么问题、怎么写、注意事项），结尾列出目前还没有的能力。
- 使用指南 `/guide/`：快速开始、安装与接入、CLI 参数、项目结构、插件配置项、开发时会发生什么、content script 原地更新、运行时注入脚本、权限、检查产物与常见现象。

每个页面都有中英文两个静态路由（`/`、`/en/`，`/features/`、`/en/features/`，`/guide/`、`/en/guide/`），头部语言切换保持当前页面，`head` 中输出 `canonical` 与 `hreflang`。线上站点以 `/vite-react-chrome-extension-template-plugin/` 为 base，导航、favicon、脚本、样式和字体都带同一前缀。文案集中在 `site/src/content/`，组件只负责渲染。

实现要点：

- 视觉是高饱和的「电气蓝图」主题：钴蓝渐变 + 三团缓慢漂移的极光色块 + 网格底纹 + 跟随指针的聚光，玻璃面板带渐变描边。
- Tailwind CSS 4 通过 PostCSS 处理，站点样式与扩展产物构建互相独立。
- 字体通过 `@fontsource/*` 自托管（Chakra Petch、IBM Plex Sans、IBM Plex Mono），不依赖运行时网络请求。
- 动效使用 `motion` + IntersectionObserver：滚动入场、命令打字、数字滚动、侧栏当前章节高亮、卡片与步骤的指针聚光；`prefers-reduced-motion` 下全部关闭。
- 内容隐藏只发生在脚本运行之后；head 内联脚本带兜底，即使打包失败也不会让内容保持不可见。

## 使用

```bash
pnpm run dev:site
pnpm run check:site
pnpm run build:site
```

`build:site` 输出静态站点，可部署到任意静态托管服务；路由使用目录式 URL（`/features/`、`/en/`）。仓库的 GitHub Pages 工作流构建 `site/` 并发布 `site/dist`；Astro 的 `site` 与 `base` 配置必须和部署路径一致，仓库 Settings → Pages 的 Build and deployment source 需选择 GitHub Actions。

## 验收

```bash
pnpm run check:site
pnpm run build:site
```

浏览器验收需要确认：三个页面在中英文下都能渲染，语言切换保持当前页面，命令块可以复制并显示已复制状态，入场动效结束后没有残留隐藏元素，窄屏无横向溢出，控制台没有脚本错误，字体实际加载（`document.fonts`）。部署到 GitHub Pages 子路径后，还要确认 favicon、CSS、脚本、字体和站内链接都能在 `/vite-react-chrome-extension-template-plugin/` 下正常加载。

## 边界

- 站点只描述使用者需要的能力和真实用法，不列仓库内部的验收命令；仓库状态仍以 `docs/acceptance-matrix.md` 为准。
- 站点是静态文档页，不加载扩展产物，也不代表扩展运行时验收。
- 动效是渐进增强：脚本未运行或用户关闭动效时，页面仍然完整可读。
