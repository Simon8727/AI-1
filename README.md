# 智算云创AICloud · 四大核心业务门户

首页从上到下展示四大业务，并链接到对应的业务介绍、产品和案例页面。全站共用导航、配色和日间 / 夜间主题。首页使用原版静止水晶插画，云朵可暂停漂移。系统启用减少动态效果时会显示静态插画。

## 四大核心业务

- AI算力
- AI大模型
- AI智能体开发
- AI短剧

## 技术说明

纯静态站点，无构建步骤、无第三方依赖。`index.html` 加载 `assets/` 下的 6 个 JS 和 3 个 CSS。管理后台、用户中心和接入中心通过 hash 路由访问，登录、订单及运营数据由前端演示流程写入浏览器的 `localStorage`。

## 本地预览

Windows 下双击 `启动官网.bat`，即可在默认浏览器中打开首页。如使用压缩包，请先解压整个目录。也可以直接打开 `index.html`，或通过静态文件服务器预览。

## 线上地址

https://aiyunchuang-ai-portal.app.workbuddy.host/?sharecode=YGMNPONGHV

## 目录结构

- `index.html` — 页面入口
- `assets/` — 样式与脚本
- `qa/` — 各视口自检截图与线上复核截图
- `.wbapp_*.genie` — WorkBuddy 应用卡配置

## 运营方

智建云（江西）信息科技有限公司
