# 技术库介绍站点

## 能力

仓库提供一个独立的 `site/` workspace，使用 Astro 生成插件技术库的静态介绍页。页面包含：

- 首屏 CTA 与三张架构卡片，说明构建链、开发更新和诊断边界。
- 模块列表：Manifest、页面入口、background、content script、动态注入脚本、content HMR 与 React Fast Refresh、权限推导、Doctor。
- 能力矩阵：逐项列出状态（现有 / 不支持）和对应的配置或验收命令，与 `docs/acceptance-matrix.md` 保持一致。
- 示例区：三个 workspace 示例的覆盖范围、构建命令和验证命令。
- 启动区：CLI 命令、可选参数、生成项目结构和项目级验证命令。
- Tailwind CSS 4 通过 PostCSS 处理，并与现有仓库保持独立。
- Motion 入场动画和 CRT-FX canvas 滤镜，形成赛博朋克风格的可视化首屏。
- 桌面和窄屏布局，导航通过页面锚点跳转。

## 使用

```bash
npm run site:dev
npm run site:build
npm run site:check
```

`site:build` 输出静态站点，适合部署到任意静态托管服务。CRT-FX 只在浏览器端创建 WebGL 画布；不支持 WebGL 的环境仍会显示页面文本和布局。

## 验收

```bash
npm run site:check
npm run site:build
```

浏览器验收需要确认首屏 CTA、三段架构卡片、模块列表、能力矩阵、示例卡片、启动命令区域、移动宽度下无横向溢出，并检查控制台没有脚本错误。

## 边界

- 站点只描述仓库当前支持的能力和真实命令，不承诺未实现项；状态变化时需要同步更新 `site/src/pages/index.astro`、`docs/acceptance-matrix.md` 和 README。
- 站点是静态介绍页，不加载扩展产物，也不代表扩展运行时验收。
