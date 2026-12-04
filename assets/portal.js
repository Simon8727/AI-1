/* AI聚合云创平台 · 前台门户
   对应方案 3.1 一级导航 / 3.2 首页布局 / 2.1 四大核心业务方向 */
(function () {
  'use strict';
  const A = window.AIYC;
  const I = A.icon, esc = A.esc, reg = A.register, act = A.action, S = A.Store;
  const st = function () { return S.state; };

  const THEME = {
    'grad-blue': 'linear-gradient(135deg,#1b5cff,#5b82ff)',
    'grad-violet': 'linear-gradient(135deg,#6c46e5,#a474ff)',
    'grad-cyan': 'linear-gradient(135deg,#0e8fbb,#4bc6dd)',
    'grad-orange': 'linear-gradient(135deg,#e07a1f,#f5ac55)',
    'grad-green': 'linear-gradient(135deg,#0b8f70,#45c2a0)'
  };

  function cat(id) { return st().serviceCategories.find(function (x) { return x.id === id; }); }
  function app(id) { return st().integrationApps.find(function (x) { return x.id === id; }); }
  function svc(id) { return st().serviceCatalog.find(function (x) { return x.id === id; }); }

  function serviceCard(s) {
    const c = cat(s.category_id);
    return '<div class="tile">' +
      '<div class="row between"><span class="icon-box sm">' + I(c ? c.icon : 'package', 17) + '</span>' + (s.hot ? A.pill('推荐', 'blue') : '') + '</div>' +
      '<h4 class="h4">' + esc(s.name) + '</h4><p>' + esc(s.description) + '</p>' +
      '<div class="row wrap mt16" style="gap:6px">' + (s.tags || []).map(function (t) { return '<span class="pill p-gray">' + esc(t) + '</span>'; }).join('') + '</div>' +
      '<div class="price-line"><div><div class="price">' + esc(s.price) + '</div><div class="tiny muted">' + esc(s.price_mode) + ' · ' + esc(s.access_mode) + '</div></div>' +
      '<a class="tile-link" href="#/service/' + s.id + '">查看详情' + I('chevron', 14) + '</a></div></div>';
  }

  function gpuCard(g) {
    return '<div class="mini-card"><div class="mini-top"><span class="h4" style="font-size:13.5px">' + esc(g.name) + '</span>' + A.pill(g.rent_status, g.stock > 0 ? 'green' : 'orange') + '</div>' +
      '<div class="spec-list">' +
      '<div><span>显存 / 卡数</span><b>' + esc(g.vram) + ' × ' + g.gpu_count + '</b></div>' +
      '<div><span>CPU / 内存</span><b>' + esc(g.cpu) + ' / ' + esc(g.memory) + '</b></div>' +
      '<div><span>存储 / 网络</span><b>' + esc(g.storage) + ' / ' + esc(g.bandwidth) + '</b></div>' +
      '<div><span>可用数量</span><b>' + g.stock + ' 台</b></div></div>' +
      '<div class="price-line"><div><span class="price">¥' + g.price_hour.toFixed(1) + '<small> / 卡时起</small></span>' +
      '<div class="tiny muted">月租 ' + A.money(g.price_month) + '</div></div>' +
      '<button class="btn btn-soft btn-sm" data-action="apply-gpu" data-id="' + g.id + '">申请租赁</button></div></div>';
  }

  function caseCard(c) {
    const ic = { '智能体开发': 'bot', 'AI大剧场': 'film' }[c.category] || 'layers';
    return '<div class="card case-card card-hover"><div class="case-cover" style="background:' + (THEME[c.theme] || THEME['grad-blue']) + ';color:#fff">' + I(ic, 56) + '</div>' +
      '<div class="case-body"><div class="row between"><span class="tiny muted">' + esc(c.category) + '</span>' + A.pill(c.tag, 'blue') + '</div>' +
      '<div class="h4 mt10">' + esc(c.title) + '</div><p class="small muted mt6">' + esc(c.desc) + '</p></div></div>';
  }

  /* 四大核心业务：统一定义，首页只用它生成 3D 动画面与跳转入口 */
  const CORE = [
    { no: '01', name: 'AI算力', en: 'GPU COMPUTE', href: '#/gpu', icon: 'cpu', face: 'f-gpu', dot: '#2357e8',
      desc: 'GPU 产品、配置与可租状态，支持在线提交租赁申请。', tags: ['按小时 / 月 / 年', '在线申请', '订单跟踪'],
      grad: 'linear-gradient(135deg,#1b5cff,#5b82ff)', soft: '#eaf0ff', shadow: 'rgba(27,92,255,.24)' },
    { no: '02', name: 'AI大模型', en: 'AI LLM SERVICE', href: '#/models', icon: 'cube', face: 'f-model', dot: '#5b46dd',
      desc: '统一大模型目录、能力说明、计费方式与访问入口。', tags: ['模型目录', '能力对比', 'API 接入'],
      grad: 'linear-gradient(135deg,#6c46e5,#a474ff)', soft: '#f0eaff', shadow: 'rgba(108,70,229,.24)' },
    { no: '03', name: 'AI智能体开发', en: 'AGENT SERVICE', href: '#/agents', icon: 'bot', face: 'f-agent', dot: '#0e8fbb',
      desc: '以项目方式提供智能体定制开发、交付与持续维护。', tags: ['需求提交', '项目制交付', '案例展示'],
      grad: 'linear-gradient(135deg,#0e8fbb,#4bc6dd)', soft: '#e5f7fb', shadow: 'rgba(14,143,187,.24)' },
    { no: '04', name: 'AI大剧场', en: 'AI THEATER', href: '#/drama', icon: 'film', face: 'f-drama', dot: '#e07a1f',
      desc: 'AI 辅助短剧制作能力、套餐报价与合作咨询入口。', tags: ['剧本到成片', '合作套餐', '案例展示'],
      grad: 'linear-gradient(135deg,#e07a1f,#f5ac55)', soft: '#fff2e6', shadow: 'rgba(224,122,31,.24)' }
  ];

  /* 首页主按钮：平滑滚动到四大核心入口区（不引入非页面 hash） */
  act('scroll-cores', function () {
    const el = document.getElementById('cores');
    if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  /* ==================== 首页 ==================== */
  reg('/', function () {
    const s = st();

    /* 四大核心 3D 动画图：旋转立方体 + 双轨道 + 光点 + 悬浮，四面与图例均可跳转 */
    const heroPanel =
      '<div class="hero-visual">' +
      '<div class="cube-card">' +
      '<div class="cube-card-top"><div class="row"><div class="window-dots"><i></i><i></i><i></i></div>' +
      '<span class="tiny muted">四大核心业务 · 3D 视图</span></div>' + A.pill('3D 实时演示', 'green') + '</div>' +
      '<div class="cube-stage">' +
      '<div class="orbit o1"><i></i></div><div class="orbit o2"><i></i></div>' +
      '<div class="cube-float"><div class="cube">' +
      '<div class="cube-face f-top"><span class="face-ic">' + I('spark', 20) + '</span><b>AI聚合云创</b></div>' +
      '<div class="cube-face f-bottom"></div>' +
      CORE.map(function (c) {
        return '<a class="cube-face ' + c.face + '" href="' + c.href + '" title="进入' + c.name + '页面">' +
          '<span class="face-no">' + c.no + '</span>' +
          '<span class="face-ic">' + I(c.icon, 26) + '</span>' +
          '<b>' + esc(c.name) + '</b><small>' + esc(c.en) + '</small>' +
          '<span class="face-go">进入页面' + I('chevron', 11) + '</span></a>';
      }).join('') +
      '</div></div>' +
      '<div class="cube-stage-label">悬停暂停旋转 · 点击面进入业务页</div>' +
      '</div>' +
      '<div class="cube-legend">' + CORE.map(function (c) {
        return '<a href="' + c.href + '"><span class="dot" style="background:' + c.dot + '"></span>' + esc(c.name) + I('arrowRight', 12) + '</a>';
      }).join('') + '</div>' +
      '</div></div>';

    /* 四大核心入口区：首页只放跳转卡，业务内容全部在独立页面 */
    const coreNav = '<section class="section alt" id="cores"><div class="container">' +
      A.sectionHead('CORE BUSINESS', '四大核心业务 · 点击进入独立页面',
        '首页只保留统一入口。产品目录、价格、案例、能力与申请流程全部在各业务专属页面展开，不在首页堆叠展示。', true) +
      '<div class="core-grid">' + CORE.map(function (c) {
        return '<a class="core-card" href="' + c.href + '" style="--core-grad:' + c.grad + ';--core-soft:' + c.soft + ';--core-shadow:' + c.shadow + '">' +
          '<span class="core-no">' + c.no + ' / CORE</span>' +
          '<span class="core-ic">' + I(c.icon, 25) + '</span>' +
          '<h3>' + esc(c.name) + '</h3><div class="core-en">' + esc(c.en) + '</div>' +
          '<p>' + esc(c.desc) + '</p>' +
          '<div class="core-tags">' + c.tags.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div>' +
          '<div class="core-go">进入' + esc(c.name) + '页面' + I('arrowRight', 14) + '</div></a>';
      }).join('') + '</div>' +
      '<div class="core-note">' + I('info', 16) +
      '<span>四大核心业务均为独立跳转页，点击上方卡片或顶部导航即可进入。产品目录、价格、案例与申请流程都在各业务页面内，首页不再重复展示。</span></div>' +
      '</div></section>';

    const capability = '<section class="section tint"><div class="container">' + A.sectionHead('平台核心职责', '一个门户，统一连接各业务系统',
      '门户不重复开发专业 AI 应用，而是通过标准接口连接独立业务系统，统一品牌入口、用户账户、服务目录、订单与运营管理。', true) +
      '<div class="grid g4">' + [
        ['globe', '统一品牌入口', '官网、栏目、服务展示与转化入口统一管理'],
        ['user', '统一用户账户', '注册登录、企业成员、授权范围与身份映射'],
        ['package', '统一服务目录', '分类、详情、价格、上下架与访问权限'],
        ['plug', '统一业务接入', 'REST API、OIDC/SSO、Webhook 与安全跳转'],
        ['receipt', '统一订单线索', '订单、申请、支付状态与商务咨询记录'],
        ['chart', '统一运营统计', '用户、访问、订单、客户与服务数据看板'],
        ['shieldCheck', '统一权限审计', '角色权限、操作审计与接口调用日志'],
        ['layers', '模块化可扩展', '新增业务通过服务目录与连接器接入']
      ].map(function (x) {
        return '<div class="tile"><span class="icon-box grad">' + I(x[0], 21) + '</span><h4 class="h4">' + x[1] + '</h4><p>' + x[2] + '</p></div>';
      }).join('') + '</div></div></section>';

    const html =
      '<div class="home-fold">' +
      '<section class="hero"><div class="container"><div class="hero-inner">' +
      '<div><span class="hero-badge">' + I('spark', 15) + 'AI聚合云创 · 四大核心 AI 业务门户平台</span>' +
      '<h1 class="hero-title">一个入口，<br><span class="text-grad">连接全部 AI 能力</span></h1>' +
      '<p class="hero-desc">AI算力、AI大模型、AI智能体开发、AI大剧场 —— 四大核心业务各自拥有独立页面。首页只做统一入口，点击进入即可查看完整目录、价格、案例与申请流程。</p>' +
      '<div class="hero-actions"><button class="btn btn-primary btn-lg" data-action="scroll-cores">探索四大核心业务' + I('arrowRight', 17) + '</button>' +
      '<button class="btn btn-outline btn-lg" data-action="consult" data-type="综合咨询">商务咨询' + I('headset', 17) + '</button></div>' +
      '</div>' + heroPanel + '</div></div></section>' +

      /* 3 四大核心业务入口区（首页只做跳转，不铺内容） */
      coreNav +
      '</div>' + /* /home-fold：Hero + 四大核心业务共同占满首屏 */

      /* 4 平台核心职责 */
      capability +

      /* 7 合作伙伴区 */
      '<section class="section"><div class="container">' + A.sectionHead('PARTNERS', '合作伙伴与技术生态',
        '模型供应商、算力合作方与技术服务伙伴按统一接入规范纳入平台，各业务系统独立部署、独立升级、独立管理自身业务数据。', true) +
        '<div class="partners">' + s.partners.map(function (p) {
          return '<div class="partner-item">' + I(p.type === '算力' ? 'cpu' : p.type === '模型' ? 'cube' : 'layers', 20) + esc(p.name) + '</div>';
        }).join('') + '</div>' +
        '<div class="cta-band mt32"><div><h2 class="h2">准备好接入 AI 能力了吗？</h2><p>提交需求，由商务团队在一个工作日内与您对接方案与报价。</p></div>' +
        '<button class="btn btn-lg" data-action="consult" data-type="综合咨询">提交合作需求' + I('arrowRight', 17) + '</button></div>' +
        '</div></section>';
    return { html: html, title: '首页' };
  });

  /* ==================== AI大模型 ==================== */
  reg('/models', function () {
    const s = st();
    const list = s.modelCatalog.filter(function (m) { return m.status === 1; });
    const cards = s.serviceCatalog.filter(function (x) { return x.category_id === 'c_01' && x.status === 1; });
    const html = '<section class="section"><div class="container">' +
      '<div class="detail-hero"><span class="icon-box grad" style="width:58px;height:58px;border-radius:16px">' + I('cube', 28) + '</span>' +
      '<div class="grow"><span class="eyebrow">AI LLM SERVICE</span><h1 class="h2 mt6">AI大模型</h1>' +
      '<p class="muted mt6">统一大模型目录、能力说明、价格 / 计费说明与访问入口 · 模型服务由已有模型系统或第三方大模型 API 平台执行</p></div>' +
      '<button class="btn btn-primary" data-action="consult" data-type="AI大模型">咨询接入' + I('headset', 16) + '</button></div>' +

      '<div class="mt32">' + A.sectionHead('大模型目录', '已接入大模型能力', '下表为门户侧维护的大模型目录信息；实际调用、配额与账单由对应大模型服务系统管理。') +
      '<div class="panel"><div class="panel-body flush">' +
      A.toolbar({ placeholder: '搜索模型名称或能力…', target: 'model-table', actions: [{ label: '接入规范', action: 'go', icon: 'plug', data: 'data-href="#/hub"' }] }) +
      A.table([
        { label: '模型名称', render: function (m) { return '<div class="cell-main">' + esc(m.name) + '</div><div class="cell-sub">' + esc(m.vendor) + '</div>'; } },
        { label: '类型', render: function (m) { return A.pill(m.type, 'blue'); } },
        { label: '核心能力', key: 'capability' },
        { label: '计费', render: function (m) { return '<div class="cell-main">' + esc(m.price) + '</div><div class="cell-sub">' + esc(m.price_mode) + '</div>'; } },
        { label: '访问方式', render: function (m) { return A.pill(m.access, 'cyan'); } },
        { label: '状态', render: function (m) { return A.pill(m.status === 1 ? '已上架' : '已下架'); } },
        { label: '操作', width: '110px', render: function (m) { return '<div class="row-actions"><button class="btn btn-soft btn-sm" data-action="access" data-id="' + m.app + '" data-name="' + esc(m.name) + '">访问</button></div>'; } }
      ], list, { id: 'model-table', footer: '大模型目录由后台「大模型目录管理」维护' }) + '</div></div></div>' +

      '<div class="mt32">' + A.sectionHead('服务套餐', '按场景选择大模型服务', '价格与计费方式以服务详情和商务确认为准，不以低价转售 API 作为唯一利润来源。') +
      '<div class="grid g3">' + cards.map(serviceCard).join('') + '</div></div>' +

      '<div class="grid g2 mt32"><div class="card card-pad"><h3 class="h3 mb16">接入方式</h3>' +
      '<ul class="checklist">' + ['REST API（JSON / HTTPS / /api/v1/）', 'OAuth 2.0 客户端凭证或签名机制', 'OIDC 单点登录，授权码模式优先 PKCE', 'X-Request-ID 全链路请求追踪', '按应用、用户和接口三级限流'].map(function (x) { return '<li>' + I('check', 16) + '<span>' + esc(x) + '</span></li>'; }).join('') + '</ul>' +
      '<a class="tile-link mt16" href="#/hub/api">查看 API 路由与网关配置' + I('chevron', 14) + '</a></div>' +
      '<div class="card card-pad"><h3 class="h3 mb16">合规边界</h3>' +
      '<div class="alert warn">' + I('alert') + '<span>大模型服务应明确供应商成本、调用成本与合规边界。涉及国际模型接入时，需单独评估数据跨境要求；生成式 AI 服务相关备案与安全评估由专业合规人员确认。</span></div>' +
      '<ul class="checklist">' + ['算法备案与安全评估（按适用情形）', 'AI 生成合成内容标识', '个人信息保护与隐私政策', '数据与调用日志分类分级'].map(function (x) { return '<li>' + I('check', 16) + '<span>' + esc(x) + '</span></li>'; }).join('') + '</ul></div></div>' +
      '</div></section>';
    return { html: html, title: 'AI大模型' };
  });

  /* ==================== AI算力 ==================== */
  reg('/gpu', function () {
    const s = st();
    const html = '<section class="section"><div class="container">' +
      '<div class="detail-hero"><span class="icon-box grad" style="width:58px;height:58px;border-radius:16px">' + I('cpu', 28) + '</span>' +
      '<div class="grow"><span class="eyebrow">GPU COMPUTE SERVICE</span><h1 class="h2 mt6">AI算力</h1>' +
      '<p class="muted mt6">GPU 型号、显存、配置、可租状态、租期及价格 · 资源分配由独立算力租赁系统执行</p></div>' +
      '<a class="btn btn-primary" href="#/console/gpu">我的算力订单' + I('arrowRight', 16) + '</a></div>' +

      '<div class="alert warn mt24">' + I('alert') + '<span><b>数据口径说明</b> · 方案 3.3 约定：外部 GPU 系统未开放数据接口时，门户仅展示产品信息、可租状态与申请记录，不虚构实时资源状态。本页数量为示例数据。</span></div>' +

      '<div class="mt24">' + A.sectionHead('GPU 产品', '选择适合任务的算力配置', '按小时、按月、按年租用；支持推理、微调、训练、渲染等场景。') +
      '<div class="grid g3">' + s.gpuProducts.map(gpuCard).join('') + '</div></div>' +

      '<div class="mt32">' + A.sectionHead('租赁流程', '从申请到进入算力系统', '对应方案 4.7 GPU 租赁接入示例，共 8 步。') +
      '<div class="step-grid">' + [
        ['查看 GPU 产品', '门户展示型号、显存、配置、租期与价格'],
        ['提交租赁申请', '登录门户，填写配置、租期与用途说明'],
        ['门户创建申请 / 订单', '生成门户侧订单记录与幂等编号'],
        ['调用 GPU 系统接口', '已具备 API 时由接入中心路由调用'],
        ['GPU 系统审核分配', '外部系统校验库存并分配实例'],
        ['Webhook 回传结果', '验签、时间戳与防重放后更新状态'],
        ['门户更新订单状态', '同步服务状态并发送用户消息'],
        ['SSO / 安全链接进入', '通过短时授权码进入算力管理系统']
      ].map(function (x, i) {
        return '<div class="step"><div class="step-no">' + (i + 1) + '</div><h4 class="h4">' + x[0] + '</h4><p>' + x[1] + '</p></div>';
      }).join('') + '</div>' +
      '<div class="note-box mt16">若现有 GPU 系统暂未开放 API，首期采用<b>人工审核 + 门户申请记录 + 外部系统安全跳转</b>，不为门户上线而重建完整 GPU 调度系统。</div></div>' +

      '<div class="grid g2 mt32"><div class="card card-pad"><h3 class="h3 mb16">租期与计费</h3>' +
      '<div class="kv-grid">' + [['按小时', '弹性按量，适合短时推理与测试'], ['按月', '固定租期，价格更优'], ['按年 / 专属池', '独占资源与专属网络'], ['询价', '企业专属配置与运维保障']].map(function (x) {
        return '<div style="border:1px solid var(--line);border-radius:10px;padding:14px"><div class="h4">' + x[0] + '</div><div class="small muted mt6">' + x[1] + '</div></div>';
      }).join('') + '</div></div>' +
      '<div class="card card-pad"><h3 class="h3 mb16">客户身份与用途管理</h3>' +
      '<ul class="checklist">' + ['企业客户需完成主体资料登记', 'GPU 用途需符合网络安全管理要求', '实例访问通过 SSO 或安全网页跳转', '租期到期与服务状态变更主动提醒', '订单、支付流水保留完整历史'].map(function (x) { return '<li>' + I('shieldCheck', 16) + '<span>' + esc(x) + '</span></li>'; }).join('') + '</ul></div></div>' +
      '</div></section>';
    return { html: html, title: 'AI算力' };
  });

  /* ==================== AI智能体开发 ==================== */
  reg('/agents', function () {
    const s = st();
    const html = '<section class="section"><div class="container">' +
      '<div class="detail-hero"><span class="icon-box grad" style="width:58px;height:58px;border-radius:16px">' + I('bot', 28) + '</span>' +
      '<div class="grow"><span class="eyebrow">AGENT DEVELOPMENT</span><h1 class="h2 mt6">AI智能体开发</h1>' +
      '<p class="muted mt6">以项目方式交付的定制开发服务 · 门户只负责介绍、案例、需求收集与商务对接</p></div>' +
      '<button class="btn btn-primary" data-action="consult" data-type="AI智能体开发">提交开发需求' + I('send', 16) + '</button></div>' +

      '<div class="mt32">' + A.sectionHead('能力范围', '我们能交付什么', '智能体开发是一项对外业务服务，但门户不建设可视化工作流编辑器或 Agent 自主编排平台。') +
      '<div class="grid g4">' + [
        ['book', '企业知识助手', '文档、制度、项目资料的检索与问答'],
        ['route', '流程智能体', '工单、审核、报表与客服流程自动化'],
        ['database', '系统集成', '对接业务系统 API 与数据库视图'],
        ['shield', '私有化交付', '内网部署、权限分级与运维托管']
      ].map(function (x) { return '<div class="tile"><span class="icon-box">' + I(x[0], 21) + '</span><h4 class="h4">' + x[1] + '</h4><p>' + x[2] + '</p></div>'; }).join('') + '</div></div>' +

      '<div class="mt32">' + A.sectionHead('服务流程', '从需求到持续维护') +
      '<div class="step-grid">' + [['需求提交', '填写场景、数据、系统集成与交付要求'], ['需求评估', '商务与技术团队评估可行性与范围'], ['方案与报价', '明确阶段、交付物、周期与合同'], ['开发与交付', '独立项目团队实施，含验收与维护']].map(function (x, i) {
        return '<div class="step"><div class="step-no">' + (i + 1) + '</div><h4 class="h4">' + x[0] + '</h4><p>' + x[1] + '</p></div>';
      }).join('') + '</div></div>' +

      '<div class="mt32">' + A.sectionHead('服务案例', '典型交付场景', '案例为方案原型示例内容，正式上线前由内容管理后台维护。') +
      '<div class="grid g3">' + s.cases.filter(function (c) { return c.category === '智能体开发'; }).map(caseCard).join('') + '</div></div>' +

      '<div class="cta-band mt32"><div><h2 class="h2">有具体的智能体需求？</h2><p>提交需求后由商务团队对接，项目进度以外部项目系统为准。</p></div>' +
      '<button class="btn btn-lg" data-action="consult" data-type="AI智能体开发">提交开发需求' + I('arrowRight', 17) + '</button></div>' +
      '</div></section>';
    return { html: html, title: 'AI智能体开发' };
  });

  /* ==================== AI大剧场 ==================== */
  reg('/drama', function () {
    const s = st();
    const plans = s.serviceCatalog.filter(function (x) { return x.category_id === 'c_04' && x.status === 1; });
    const html = '<section class="section"><div class="container">' +
      '<div class="detail-hero"><span class="icon-box grad" style="width:58px;height:58px;border-radius:16px">' + I('film', 28) + '</span>' +
      '<div class="grow"><span class="eyebrow">AI THEATER SERVICE</span><h1 class="h2 mt6">AI大剧场</h1>' +
      '<p class="muted mt6">AI 辅助短剧制作服务 · 首期不自研视频生成引擎，通过外部短剧系统或第三方服务接入</p></div>' +
      '<button class="btn btn-primary" data-action="consult" data-type="AI大剧场">咨询合作' + I('headset', 16) + '</button></div>' +

      '<div class="mt32">' + A.sectionHead('制作能力', '从剧本到成片的一体化服务') +
      '<div class="grid g4">' + [
        ['file', '剧本与分镜', '脚本创作、分镜拆解与风格设定'],
        ['image', '视觉生成', '角色一致性、场景与镜头生成'],
        ['video', '成片制作', '剪辑、配乐、字幕与多版本输出'],
        ['shieldCheck', '合规审查', '肖像、剧本、音乐与素材版权核查']
      ].map(function (x) { return '<div class="tile"><span class="icon-box violet">' + I(x[0], 21) + '</span><h4 class="h4">' + x[1] + '</h4><p>' + x[2] + '</p></div>'; }).join('') + '</div></div>' +

      '<div class="mt32">' + A.sectionHead('服务套餐', '按项目规模选择合作方式') +
      '<div class="grid g2">' + plans.map(serviceCard).join('') + '</div></div>' +

      '<div class="mt32">' + A.sectionHead('案例展示', '近期交付示例') +
      '<div class="grid g2">' + s.cases.filter(function (c) { return c.category === 'AI大剧场'; }).map(caseCard).join('') + '</div></div>' +

      '<div class="alert warn mt32">' + I('alert') + '<span><b>版权与标识</b> · AI大剧场涉及人物肖像、剧本、图片、音乐与视频素材版权，以及 AI 生成合成内容标识要求。具体适用范围由专业法律和合规人员结合运营模式确认。</span></div>' +
      '</div></section>';
    return { html: html, title: 'AI大剧场' };
  });

  /* ==================== 旧版「企业服务」入口：已并入四大核心业务 ==================== */
  reg('/enterprise', function () {
    const html = '<section class="section"><div class="container">' +
      '<div class="card card-pad" style="max-width:760px;margin:0 auto;text-align:center">' +
      '<span class="icon-box grad" style="margin:0 auto 16px;width:52px;height:52px">' + I('grid', 25) + '</span>' +
      '<h1 class="h2">平台已聚焦四大核心业务</h1>' +
      '<p class="muted mt10">原「企业服务」栏目不再单独设置，相关服务已分别归入 AI算力、AI大模型、AI智能体开发与 AI大剧场。</p>' +
      '<div class="grid g4 mt24">' + [
        ['cpu', 'AI算力', '#/gpu'], ['cube', 'AI大模型', '#/models'],
        ['bot', 'AI智能体开发', '#/agents'], ['film', 'AI大剧场', '#/drama']
      ].map(function (x) {
        return '<a class="mini-card" href="' + x[2] + '" style="text-align:center"><span class="icon-box sm" style="margin:0 auto 8px">' + I(x[0], 17) + '</span><span class="h4" style="font-size:13px">' + x[1] + '</span></a>';
      }).join('') + '</div>' +
      '<div class="row mt24" style="gap:8px;justify-content:center"><a class="btn btn-outline" href="#/">返回首页</a>' +
      '<button class="btn btn-primary" data-action="consult" data-type="综合咨询">商务咨询</button></div></div></div></section>';
    return { html: html, title: '四大核心业务' };
  });

  /* ==================== 关于我们 ==================== */
  reg('/about', function () {
    const s = st();
    const html = '<section class="section"><div class="container">' +
      A.sectionHead('ABOUT US', '关于 AI聚合云创', 'AI资源与服务综合门户平台 · 一个自主品牌门户，多个独立业务系统，一个统一接入中心。') +
      '<div class="grid g2"><div class="card card-pad"><h3 class="h3 mb16">平台定位</h3>' +
      '<p class="muted" style="line-height:1.95;font-size:13.5px">AI聚合云创是自主品牌的 AI 综合门户网站，集中展示和连接现有及未来的 AI 资源与服务。平台面向个人、企业、政府及机构客户，提供统一的网站入口、用户账户、产品服务目录、业务跳转、外部系统接入、订单及客户管理能力。</p>' +
      '<p class="muted mt16" style="line-height:1.95;font-size:13.5px">平台本身不重复开发各类专业 AI 应用，而是通过标准接口连接独立业务系统。各业务系统可以由不同团队或供应商建设、部署和运营，AI聚合云创负责统一展示、用户入口、身份衔接、业务导航和必要的运营管理。</p>' +
      '<div class="divider"></div><div class="grid g2">' + [
        ['正式定位', 'AI资源与服务综合门户'], ['建设模式', 'A：综合门户网站'],
        ['主要客户', '个人 / 企业 / 政府及机构'], ['首期访问', '公有云网页'],
        ['核心业务', 'AI算力 / AI大模型 / AI智能体开发 / AI大剧场'], ['业务接入', 'API / SSO / 安全网页跳转']
      ].map(function (x) { return '<div><div class="tiny muted">' + x[0] + '</div><div class="h4 mt6">' + x[1] + '</div></div>'; }).join('') + '</div></div>' +
      '<div class="grid" style="gap:16px"><div class="card card-pad"><h3 class="h3 mb16">联系方式</h3>' +
      '<ul class="checklist">' + [
        ['phone', '商务咨询：400-000-0000（示例）'], ['mail', '邮箱：service@example.com'],
        ['clock', '工作时间：周一至周五 9:00—18:00'], ['pin', '运营主体：智建云（江西）信息科技有限公司']
      ].map(function (x) { return '<li>' + I(x[0], 16) + '<span>' + esc(x[1]) + '</span></li>'; }).join('') + '</ul>' +
      '<button class="btn btn-outline mt16" data-action="consult" data-type="综合咨询">在线提交咨询</button></div>' +
      '<div class="card card-pad"><h3 class="h3 mb16">资质与合规</h3>' +
      '<div class="alert info">' + I('info') + '<span>正式运营前需完成域名与 ICP 备案、运营主体确认、隐私政策、数据安全分级、生成式 AI 服务相关适用要求等合规评估。本页信息为方案原型示例。</span></div>' +
      '<ul class="checklist">' + ['用户协议与隐私政策（待审核）', 'ICP 备案与经营性许可（待确认）', '算法备案与安全评估（按适用情形）', 'AI 生成合成内容标识（按适用要求）'].map(function (x) { return '<li>' + I('clock', 16) + '<span>' + esc(x) + '</span></li>'; }).join('') + '</ul></div></div></div>' +

      '<div class="mt32">' + A.sectionHead('项目启动准备', '正式研发前需确认的事项', '对应方案第 13 章项目启动准备清单；以下为立项待办，本原型不替代正式 PRD 与供应商询价。') +
      '<div class="grid g3">' + [
        '确定品牌名称、Logo 及域名', '盘点现有 GPU、服务器及算力管理系统', '盘点现有模型与第三方业务系统接口',
        '确认首期接入的业务系统及供应商', '完成正式 PRD、页面原型和研发报价', '确认网站运营主体及合规责任',
        '确定研发、技术与项目验收负责人', '确认外部系统接口联系人和测试环境', '明确首期上线业务与订单客服流程'
      ].map(function (x, i) {
        return '<div class="mini-card"><div class="row" style="gap:10px"><span class="icon-box sm gray" style="background:#f1f4fa;color:#8592ad">' + I('clipboard', 16) + '</span><div><div class="tiny muted">待办 ' + (i + 1) + '</div><div class="h4" style="font-size:13px">' + esc(x) + '</div></div></div></div>';
      }).join('') + '</div></div>' +
      '</div></section>';
    return { html: html, title: '关于我们' };
  });

  /* ==================== 服务详情 ==================== */
  reg('/service/:id', function (p) {
    const s = svc(p.id);
    if (!s) return { html: '<div class="container section">' + A.empty('服务不存在或已下架') + '</div>', title: '服务详情' };
    const a = app(s.integration_app_id);
    const c = cat(s.category_id);
    const related = st().serviceCatalog.filter(function (x) { return x.category_id === s.category_id && x.id !== s.id && x.status === 1; }).slice(0, 3);
    const html = '<section class="section"><div class="container">' +
      '<div class="crumb"><a href="#/">首页</a> / <a href="#/' + ({ c_01: 'models', c_02: 'gpu', c_03: 'agents', c_04: 'drama' }[s.category_id]) + '">' + esc(c.name) + '</a> / 服务详情</div>' +
      '<div class="detail-hero"><span class="icon-box grad" style="width:58px;height:58px;border-radius:16px">' + I(c.icon, 28) + '</span>' +
      '<div class="grow"><div class="row wrap" style="gap:8px">' + A.pill(c.name, 'blue') + A.pill(s.access_mode, s.access_mode === 'API' ? 'blue' : s.access_mode === 'SSO' ? 'violet' : 'cyan') + (s.hot ? A.pill('推荐', 'orange') : '') + '</div>' +
      '<h1 class="h2 mt10">' + esc(s.name) + '</h1><p class="muted mt6">' + esc(s.description) + '</p></div>' +
      '<div style="text-align:right"><div class="price">' + esc(s.price) + '</div><div class="tiny muted">' + esc(s.price_mode) + '</div>' +
      '<button class="btn btn-primary mt10" data-action="apply-service" data-id="' + s.id + '">申请 / 咨询此服务</button></div></div>' +

      '<div class="grid g2 mt24"><div class="card card-pad"><h3 class="h3 mb16">服务信息</h3>' +
      '<div class="kv-grid">' + [
        ['服务分类', c.name], ['服务类型', s.service_type], ['计费方式', s.price_mode],
        ['接入方式', s.access_mode === 'API' ? 'REST API' : s.access_mode === 'SSO' ? 'OIDC 单点登录' : '安全网页跳转'],
        ['对接系统', a ? a.app_name : '—'], ['上架状态', s.status === 1 ? '已上架' : '已下架'],
        ['创建日期', s.created_at], ['标签', (s.tags || []).join(' / ')]
      ].map(function (x) { return '<div class="kv"><span>' + x[0] + '</span><b>' + esc(x[1]) + '</b></div>'; }).join('') + '</div></div>' +
      '<div class="card card-pad"><h3 class="h3 mb16">接入与执行说明</h3>' +
      '<ul class="checklist">' + [
        '门户负责服务展示、访问授权与申请 / 订单记录',
        '业务实际执行位置：' + (a ? a.app_name : '对应外部业务系统'),
        '接入方式：' + (a ? a.mode : '按接入规范约定'),
        '外部系统凭证仅保存加密引用，不向普通管理员展示明文',
        '外部系统故障不影响门户基本访问'
      ].map(function (x) { return '<li>' + I('check', 16) + '<span>' + esc(x) + '</span></li>'; }).join('') + '</ul>' +
      '<div class="note-box mt16">' + esc(st().meta.notice) + '</div>' +
      '<div class="row wrap mt16"><button class="btn btn-outline btn-sm" data-action="access" data-id="' + s.integration_app_id + '" data-name="' + esc(s.name) + '">查看访问入口</button>' +
      '<a class="btn btn-outline btn-sm" href="#/hub/apps">外部系统登记</a></div></div></div>' +

      (related.length ? '<div class="mt32">' + A.sectionHead('相关服务', '同分类的其他服务') + '<div class="grid g3">' + related.map(serviceCard).join('') + '</div></div>' : '') +
      '</div></section>';
    return { html: html, title: s.name };
  });

  /* ==================== 登录 / 注册 ==================== */
  function authSide() {
    return '<div class="auth-side"><div><div class="brand" style="margin-bottom:44px"><span class="brand-mark">' + A.logoMark(20) + '</span><span><span class="brand-name">AI聚合云创</span><span class="brand-sub" style="display:block;color:#aebde3">AI资源与服务综合门户</span></span></div>' +
      '<h2 class="h2">一个入口，<br>连接全部 AI 能力</h2>' +
      '<p>统一账户、统一服务目录、统一业务接入。AI算力、AI大模型、AI智能体开发、AI大剧场四大核心业务，在一处被找到、被申请、被管理。</p>' +
      '<div class="auth-points">' + ['统一用户账户与企业组织', '四大核心业务服务目录', '统一业务接入中心 Integration Hub', '订单、客户线索与运营统计'].map(function (x) {
        return '<div>' + I('checkCircle', 18) + '<span>' + esc(x) + '</span></div>';
      }).join('') + '</div></div><div class="small" style="color:#8fa2d0">方案原型 V1.0 · 演示数据环境</div></div>';
  }

  reg('/login', function () {
    const html = '<div class="auth-wrap">' + authSide() +
      '<div class="auth-form"><div class="auth-form-inner"><h2 class="h2">欢迎回来</h2><p class="muted mb24">登录后查看已授权服务、订单与账户信息</p>' +
      '<div class="alert info">' + I('info') + '<span><b>演示账号</b><br>普通用户：demo / demo123456<br>管理员：admin / admin123456</span></div>' +
      '<div class="field"><label>用户名 / 邮箱 <em>*</em></label><input class="input" name="username" placeholder="请输入用户名或邮箱" value="demo"></div>' +
      '<div class="field"><label>密码 <em>*</em></label><input class="input" name="password" type="password" placeholder="请输入密码" value="demo123456"></div>' +
      '<div class="row between mb16"><label class="row small muted" style="gap:6px;cursor:pointer"><input type="checkbox" checked> 记住登录状态</label><a class="small" style="color:var(--blue)" href="#/register">还没有账户？立即注册</a></div>' +
      '<button class="btn btn-primary btn-block btn-lg" data-action="do-login">登录</button>' +
      '<div class="divider"></div><div class="row" style="gap:8px"><button class="btn btn-outline btn-sm grow" data-action="fill-demo" data-user="demo">填入普通用户</button>' +
      '<button class="btn btn-outline btn-sm grow" data-action="fill-demo" data-user="admin">填入管理员</button></div>' +
      '<div class="row mt24" style="gap:8px;justify-content:center"><a class="small muted" href="#/">返回首页</a><span class="muted">·</span><a class="small muted" href="#/console">用户中心</a><span class="muted">·</span><a class="small muted" href="#/admin">管理后台</a></div>' +
      '</div></div></div>';
    return { html: html, title: '登录' };
  });

  reg('/register', function () {
    const html = '<div class="auth-wrap">' + authSide() +
      '<div class="auth-form"><div class="auth-form-inner"><h2 class="h2">创建账户</h2><p class="muted mb24">注册后即可提交业务申请、查看订单与服务状态</p>' +
      '<div class="form-grid">' +
      A.field('用户名', 'username', '', { required: true, placeholder: '用于登录，字母或数字' }) +
      A.field('姓名 / 联系人', 'realname', '', { required: true, placeholder: '真实姓名或联系人' }) +
      A.field('手机号', 'phone', '', { required: true, placeholder: '11 位手机号' }) +
      A.field('邮箱', 'email', '', { required: true, type: 'email', placeholder: 'name@example.com' }) +
      A.field('密码', 'password', '', { required: true, type: 'password', placeholder: '至少 8 位', full: true }) +
      A.field('账户类型', 'accountType', '个人用户', { type: 'select', options: ['个人用户', '企业用户'], full: true }) +
      '</div>' +
      '<label class="row small muted mb16" style="gap:7px;cursor:pointer;align-items:flex-start"><input type="checkbox" name="agree" checked style="margin-top:4px"><span>我已阅读并同意用户协议与隐私政策（正式运营前由合规人员确认文本）</span></label>' +
      '<button class="btn btn-primary btn-block btn-lg" data-action="do-register">注册并登录</button>' +
      '<div class="row mt16" style="justify-content:center"><span class="small muted">已有账户？</span><a class="small" style="color:var(--blue);font-weight:700" href="#/login">直接登录</a></div>' +
      '</div></div></div>';
    return { html: html, title: '注册' };
  });

  reg('/__404', function () {
    return { html: '<div class="container section" style="text-align:center"><div class="card card-pad" style="max-width:520px;margin:0 auto">' + A.empty('页面不存在，请返回首页', 'search') +
      '<a class="btn btn-primary mt16" href="#/">返回首页</a></div></div>', title: '页面不存在' };
  });

  /* ==================== 交互 ==================== */
  function requireLogin(next) {
    if (S.me()) return true;
    A.modal({ title: '需要登录后继续', body: '<div class="alert info">' + I('info') + '<span>提交业务申请、咨询与查看订单需要登录。演示环境可使用账号 <b>demo / demo123456</b> 一键登录。</span></div>',
      okText: '前往登录', cancelText: '稍后再说', onOk: function () { A.go(next || '#/login'); } });
    return false;
  }

  act('fill-demo', function (el, d) {
    const u = document.querySelector('.auth-form [name="username"]');
    const p = document.querySelector('.auth-form [name="password"]');
    if (u) u.value = d.user;
    if (p) p.value = d.user === 'admin' ? 'admin123456' : 'demo123456';
    A.toast('已填入' + (d.user === 'admin' ? '管理员' : '普通用户') + '演示账号');
  });

  act('do-login', function () {
    const u = (document.querySelector('.auth-form [name="username"]') || {}).value || '';
    const p = (document.querySelector('.auth-form [name="password"]') || {}).value || '';
    const r = S.login(u.trim(), p.trim());
    if (!r.ok) { A.toast(r.msg, true); return; }
    S.audit('用户认证', '登录成功', 'username=' + u.trim());
    A.toast('登录成功，欢迎回来');
    A.go(u.trim() === 'admin' ? '#/admin' : '#/console');
  });

  act('do-register', function () {
    const v = function (n) { const e = document.querySelector('.auth-form [name="' + n + '"]'); return e ? e.value.trim() : ''; };
    if (!v('username') || !v('realname') || !v('phone') || !v('password')) { A.toast('请填写完整必填信息', true); return; }
    if (st().users.some(function (x) { return x.username === v('username'); })) { A.toast('该用户名已被使用', true); return; }
    if (v('password').length < 8) { A.toast('密码至少需要 8 位', true); return; }
    const id = A.uid('u');
    S.add('users', { id: id, username: v('username'), realname: v('realname'), phone: v('phone'), email: v('email'), password_hash: v('password'), status: 1, role: v('accountType'), tenant_id: null, created_at: A.nowStr(), last_login: A.nowStr() });
    S.state.session = { user_id: id, role: 'user', at: new Date().toISOString() }; S.save();
    S.notify('欢迎使用 AI聚合云创', '您的账户已注册成功，可浏览服务目录并提交业务申请。', '系统');
    S.audit('用户认证', '注册新账户', v('username'));
    A.toast('注册成功，已自动登录');
    A.go('#/console');
  });

  /* 业务申请（服务 / GPU） */
  function openApply(cfg) {
    if (!requireLogin('#/login')) return;
    const me = S.me();
    const body = '<div class="alert info">' + I('info') + '<span>申请将生成门户侧的订单 / 申请记录，并同步至「用户中心 → 我的订单」与「管理后台 → 订单管理」。外部系统状态以接口或 Webhook 回传为准。</span></div>' +
      '<div class="form-grid">' +
      A.field('申请服务', 'svcName', cfg.name, { readonly: true, full: true }) +
      A.field('联系人', 'contact', me ? me.realname : '', { required: true, full: false }) +
      A.field('联系电话', 'phone', me ? me.phone : '', { full: false }) +
      A.field('租期 / 规格', 'spec', cfg.spec || '按需', { type: 'select', options: cfg.specs || ['按需 / 按小时', '1 个月', '3 个月', '12 个月', '项目制 / 询价'], full: false }) +
      A.field('预算范围', 'budget', '待评估', { type: 'select', options: ['待评估', '1 万以下', '1—5 万', '5—15 万', '10—30 万', '30 万以上'], full: false }) +
      A.field('用途 / 需求说明', 'remark', '', { type: 'textarea', placeholder: '请简要描述使用场景、配置要求或项目背景…', full: true }) +
      '</div><div class="note-box">提交后由运营团队审核；若对接的外部系统尚未开放 API，将采用人工审核与安全网页跳转，不会虚构实时资源状态。</div>';
    A.modal({ title: cfg.title || '提交业务申请', wide: true, body: body, okText: '提交申请', onOk: function () {
      const contact = A.formVal('contact');
      if (!contact) { A.toast('请填写联系人', true); return false; }
      const spec = A.formVal('spec');
      const no = A.orderNo();
      const amount = cfg.amount || 0;
      const item = { id: A.uid('o'), order_no: no, user_id: S.me().id, user_name: contact, tenant_id: S.me().tenant_id || null,
        item: cfg.name + ' · ' + spec, category: cfg.category, total_amount: amount, status: '待审核', payment_status: '待支付', created_at: A.nowStr(), source: '门户申请' };
      S.add('orders', item);
      S.add('leads', { id: A.uid('l'), company: contact, contact: contact, phone: A.formVal('phone'), type: cfg.category,
        demand: (cfg.name + ' · ' + spec + ' · ' + (A.formVal('remark') || '无补充说明')).slice(0, 180), budget: A.formVal('budget'),
        status: '待联系', owner: '未分配', created_at: A.todayStr() });
      S.notify('申请已提交：' + cfg.name, '订单号 ' + no + '，当前状态「待审核」，商务团队将尽快与您联系。', '订单');
      S.audit('订单', '创建业务申请', no);
      A.toast('申请已提交，订单号 ' + no);
      A.go('#/console/orders');
    } });
  }

  act('apply-service', function (el, d) {
    const s = svc(d.id); if (!s) return;
    const c = cat(s.category_id);
    openApply({ name: s.name, category: c.name, title: '申请服务 · ' + s.name, spec: s.price_mode === '询价' ? '项目制 / 询价' : '按需 / 按小时',
      specs: ['按需 / 按小时', '1 个月', '3 个月', '12 个月', '项目制 / 询价'] });
  });

  act('apply-gpu', function (el, d) {
    const g = st().gpuProducts.find(function (x) { return x.id === d.id; }); if (!g) return;
    openApply({ name: 'GPU 算力租赁 · ' + g.name, category: 'AI算力', title: '申请 GPU 算力租赁 · ' + g.name,
      spec: '1 个月', specs: ['按需 / 按小时', '1 个月', '3 个月', '12 个月'], amount: g.price_month });
  });

  act('consult', function (el, d) {
    const me = S.me();
    if (!requireLogin('#/login')) return;
    const type = d.type || '综合咨询';
    const body = '<div class="alert info">' + I('info') + '<span>商务需求将记录到「管理后台 → 客户管理」，由运营团队分配跟进人并记录跟进过程。</span></div>' +
      '<div class="form-grid">' +
      A.field('咨询方向', 'type', type, { type: 'select', options: ['综合咨询', 'AI算力', 'AI大模型', 'AI智能体开发', 'AI大剧场'], full: true }) +
      A.field('公司 / 机构', 'company', '', { placeholder: '可填写企业全称，个人可填「个人开发者」' }) +
      A.field('联系人', 'contact', me ? me.realname : '', { required: true }) +
      A.field('联系电话', 'phone', me ? me.phone : '', { required: true }) +
      A.field('邮箱', 'email', me ? me.email : '', { placeholder: '选填' }) +
      A.field('预算范围', 'budget', '待评估', { type: 'select', options: ['待评估', '1 万以下', '1—5 万', '5—15 万', '10—30 万', '30 万以上'] }) +
      A.field('需求描述', 'demand', '', { type: 'textarea', required: true, placeholder: '请描述业务场景、期望交付内容、周期与集成要求…', full: true }) +
      '</div>';
    A.modal({ title: '提交商务需求', wide: true, body: body, okText: '提交需求', onOk: function () {
      if (!A.formVal('contact') || !A.formVal('phone') || !A.formVal('demand')) { A.toast('请填写联系人、电话与需求描述', true); return false; }
      const id = A.uid('l');
      S.add('leads', { id: id, company: A.formVal('company') || '个人开发者', contact: A.formVal('contact'), phone: A.formVal('phone'),
        type: A.formVal('type'), demand: A.formVal('demand'), budget: A.formVal('budget'), status: '待联系', owner: '未分配', created_at: A.todayStr() });
      S.notify('商务需求已受理', '您的「' + A.formVal('type') + '」需求已记录，商务团队将在一个工作日内联系您。', '系统');
      S.audit('客户管理', '提交商务需求', id);
      A.toast('需求已提交，我们尽快与您联系');
      A.go('#/console');
    } });
  });

  act('access', function (el, d) {
    const a = app(d.id);
    const name = d.name || '该服务';
    const noApi = !a || !a.base_url;
    const body = '<div class="detail-hero" style="padding:18px;box-shadow:none"><span class="icon-box grad">' + I(noApi ? 'external' : 'key', 22) + '</span>' +
      '<div class="grow"><div class="h4">' + esc(a ? a.app_name : '外部业务系统') + '</div><div class="small muted">' + esc(a ? a.mode : '安全网页跳转') + ' · ' + esc(a ? a.app_code : '—') + '</div></div>' + A.pill(noApi ? '人工处理' : '已接入', noApi ? 'orange' : 'green') + '</div>' +
      '<div class="mt16 grid g2">' + [
        ['目标系统域名', a ? a.domain : '待确认'], ['API 基础地址', a && a.base_url ? a.base_url : '未开放 API'],
        ['认证方式', a ? a.auth_type : '独立账户'], ['SSO 客户端', a && a.sso_client ? a.sso_client : '未配置'],
        ['健康检查', a ? a.health_status : 'unknown'], ['接口版本', a ? a.api_version : '—']
      ].map(function (x) { return '<div class="kv"><span>' + x[0] + '</span><b>' + esc(x[1]) + '</b></div>'; }).join('') + '</div>' +
      '<div class="alert ' + (noApi ? 'warn' : 'info') + ' mt16">' + I(noApi ? 'alert' : 'info') +
      '<span>' + (noApi ? '该外部系统尚未开放 API 或不支持 SSO，按方案采用安全网页跳转或人工处理；门户不虚构实时资源状态，也不绕过外部系统安全设置。' :
        '生产环境将通过 OIDC 授权码模式（优先 PKCE）签发短时授权码，携带 X-Request-ID 完成单点登录；本演示环境不跳转真实外部域名。') + '</span></div>' +
      '<div class="note-box">请求追踪：<span class="code-line">X-Request-ID: ' + A.uid('req_') + '</span></div>';
    A.modal({ title: '访问入口 · ' + name, wide: true, body: body, okText: null, cancelText: '关闭' });
  });

  window.AIYC_PORTAL = { serviceCard: serviceCard, gpuCard: gpuCard, caseCard: caseCard, THEME: THEME, requireLogin: requireLogin };
})();
