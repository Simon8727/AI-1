# 智算云创 AICloud · 淡蓝星空官网

## 本地启动

Windows 下解压整个网站目录，双击 `启动官网.bat`。也可以直接在现代浏览器打开 `index.html`。保留同级 `assets` 目录。网站无需构建，也无需联网下载字体或脚本。

## 首页交互

- 在首页从导航栏到页脚的任意位置移动鼠标可划出星轨，按住拖动时星轨更亮，单击会在落点闪现星芒。手机可轻触点亮星芒，也可正常滑动浏览。
- 首屏右下角的演示按钮播放一轮星轨和点击效果。点按天空、再次点演示或按 Escape 可停止演示。
- 暂停按钮可停止背景及指针动画。暂停偏好保存在当前浏览器。系统启用减少动态效果时，默认显示静态画面。
- 导航栏可切换日间和夜间模式。手机菜单包含登录、注册及各业务入口。

## 业务与管理

三大核心业务依次为 AI算力、AI大模型、AI智能体开发。AI企业应用位于 AI智能体开发下。保留用户中心、管理后台与接入中心，分别由 `#/console`、`#/admin` 和 `#/hub` 访问。

本项目是静态前端演示站，账户、申请、订单及运营数据仍使用浏览器 localStorage。演示账号、库存、价格、联系方式、合作方与备案信息不代表正式运营数据。页面改版没有接入生产后端，也没有发布至服务器。

## 文件

- `assets/app.js`、`assets/data.js` 提供公共组件、路由和本地状态。
- `assets/portal.js`、`assets/console.js`、`assets/admin.js`、`assets/hub.js` 分别负责门户、用户中心、管理后台和接入中心。
- `assets/starfield.js` 使用 Canvas 绘制星环、流星和指针效果。首屏离开视口后停绘背景，星轨与星芒继续按需绘制，切换到其他页面后释放监听器。
- `assets/star-sky.webp` 和 `assets/star-mark.svg` 分别是星空背景和站点标识。
- `assets/star-compute.webp`、`assets/star-model.webp`、`assets/star-agent.webp` 为首页与业务详情共用的三枚冰蓝标识。`assets/business-mark-applications.webp` 是 AI企业应用的子业务标识。
- `styles.css` 为通用样式，`home.css` 和 `hero-motion.css` 用于首页，`portal-theme.css` 与 `workspace.css` 用于内页和工作台。

运营方为智建云（江西）信息科技有限公司。
