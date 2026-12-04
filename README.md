# AI聚合云创 · 四大核心业务门户

静态门户原型。首页由 3D 立方体与四大核心业务卡片构成首屏整体，向下滚动依次是平台核心职责、合作伙伴与 CTA。

## 四大核心业务

- AI算力
- AI大模型
- AI智能体开发
- AI大剧场

## 技术说明

纯静态站点，无构建步骤、无第三方依赖。`index.html` 加载 `assets/` 下的 6 个 JS 与 1 个 CSS；hash 路由与本地状态（`localStorage`）均由前端实现。

## 本地预览

直接打开 `index.html`，或在本目录启动任意静态文件服务器后访问。

## 线上地址

https://aiyunchuang-ai-portal.app.workbuddy.host/?sharecode=YGMNPONGHV

## 目录结构

- `index.html` — 页面入口
- `assets/` — 样式与脚本
- `qa/` — 各视口自检截图与线上复核截图
- `.wbapp_*.genie` — WorkBuddy 应用卡配置

## 运营方

智建云（江西）信息科技有限公司
