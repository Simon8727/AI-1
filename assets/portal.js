/* 智算云创AICloud平台 · 前台门户
   对应方案 3.1 一级导航 / 3.2 首页布局 / 2.1 四大核心业务方向 */
(function () {
  'use strict';
  const A = window.AIYC;
  const I = A.icon, esc = A.esc, reg = A.register, act = A.action, S = A.Store;
  const st = function () { return S.state; };

  const THEME = {
    'grad-blue': 'linear-gradient(135deg,#2a5987,#4b80ae)',
    'grad-violet': 'linear-gradient(135deg,#46578b,#697eaf)',
    'grad-cyan': 'linear-gradient(135deg,#286582,#42879d)',
    'grad-orange': 'linear-gradient(135deg,#784f51,#9d6e6c)',
    'grad-green': 'linear-gradient(135deg,#2d647e,#5487a1)'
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
    const ic = { '智能体开发': 'bot', 'AI短剧': 'film' }[c.category] || 'layers';
    return '<div class="card case-card card-hover"><div class="case-cover" style="background:' + (THEME[c.theme] || THEME['grad-blue']) + ';color:#fff">' + I(ic, 56) + '</div>' +
      '<div class="case-body"><div class="row between"><span class="tiny muted">' + esc(c.category) + '</span>' + A.pill(c.tag, 'blue') + '</div>' +
      '<div class="h4 mt10">' + esc(c.title) + '</div><p class="small muted mt6">' + esc(c.desc) + '</p></div></div>';
  }

  const CORE = [
    { category: 'c_02', name: 'AI算力', href: '#/gpu', mark: 'business-mark-compute.webp', tone: 'blue',
      desc: '自助 GPU 云算力控制台：按量计费 / 包日 / 包周 / 包月，预装主流 AI 镜像，秒级开机启停。', tags: ['按量 / 包日 / 包周 / 包月', '镜像一键部署', '自助启停与终端'] },
    { category: 'c_01', name: 'AI大模型', href: '#/models', mark: 'business-mark-model.webp', tone: 'purple',
      desc: '浏览模型目录、能力、计费和 API 接入方式。', tags: ['模型目录', '能力对比', 'API 接入'] },
    { category: 'c_03', name: 'AI智能体开发', href: '#/agents', mark: 'business-mark-agent.webp', tone: 'rose',
      desc: '了解智能体的定制开发、项目交付与持续维护。', tags: ['需求提交', '项目制交付', '案例展示'] },
    { category: 'c_04', name: 'AI短剧', href: '#/drama', mark: 'business-mark-drama.webp', tone: 'orange',
      desc: '了解 AI 短剧从剧本到成片的制作流程和合作方案。', tags: ['剧本到成片', '合作套餐', '案例展示'] }
  ];

  function businessMark(business) {
    return '<span class="home-service-icon"><img src="assets/' + business.mark + '" width="256" height="256" alt="" decoding="async"></span>';
  }

  function businessDetailStart(category, fallbackIcon) {
    const business = CORE.find(function (item) { return item.category === category; });
    if (business) return '<div class="detail-hero home-tone-' + business.tone + '">' + businessMark(business);
    return '<div class="detail-hero"><span class="icon-box grad" style="width:58px;height:58px;border-radius:16px">' + I(fallbackIcon, 28) + '</span>';
  }

  /* 首页主按钮：平滑滚动到四大核心入口区（不引入非页面 hash） */
  act('scroll-cores', function () {
    const el = document.getElementById('cores');
    if (!el) return;
    el.querySelector('h2').focus({ preventScroll: true });
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduced ? 'instant' : 'smooth', block: 'start' });
  });

  act('hero-motion', function (button) {
    const paused = button.closest('.home-hero').classList.toggle('is-motion-paused');
    st().ui.heroMotionPaused = paused;
    S.save();
    button.setAttribute('aria-pressed', String(paused));
    button.title = paused ? '播放云朵动效' : '暂停云朵动效';
    button.innerHTML = I(paused ? 'play' : 'pause', 18);
  });

  /* ==================== 首页（保持清晰的四大核心业务顶层层级） ==================== */
  reg('/', function () {
    const s = st();
    const motionPaused = s.ui.heroMotionPaused === true;

    const coreNav = '<section class="home-section home-services" id="cores" aria-labelledby="home-services-title"><div class="container">' +
      '<div class="section-head"><h2 class="h2" id="home-services-title" tabindex="-1">四大核心业务</h2>' +
      '<p class="muted">查看各业务服务能力；点击「AI算力」直接进入自助云算力控制台</p></div>' +
      '<div class="home-service-grid">' + CORE.map(function (c) {
        return '<a class="home-service-card home-tone-' + c.tone + '" href="' + c.href + '">' +
          businessMark(c) +
          '<h3>' + esc(c.name) + '</h3>' +
          '<p>' + esc(c.desc) + '</p>' +
          '<ul class="home-service-tags">' + c.tags.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' +
          '<span class="home-service-link">' + (c.category === 'c_02' ? '进入算力控制台' : '查看业务') + I('arrowUpRight', 16) + '</span></a>';
      }).join('') + '</div>' +
      '</div></section>';

    const html =
      '<section class="home-hero' + (motionPaused ? ' is-motion-paused' : '') + '">' +
      '<div class="home-hero-art" aria-hidden="true"><div class="hero-scene"><picture>' +
      '<source media="(max-width: 720px)" srcset="assets/ai-cloud-hero-mobile.webp" width="880" height="660">' +
      '<img src="assets/ai-cloud-hero.webp" width="2048" height="768" alt="" fetchpriority="high">' +
      '</picture><span class="hero-cloud hero-cloud--far"></span>' +
      '<span class="hero-cloud hero-cloud--near"></span></div></div>' +
      '<div class="container home-hero-inner"><div class="home-hero-copy">' +
      '<h1 aria-label="智算云创AICloud"><span>智算云创</span><span>AICloud</span></h1><p class="home-hero-tagline">一个入口，连接 AI 能力</p>' +
      '<p class="home-hero-description">从自助 GPU 云算力与大模型接入，到智能体开发与 AI 短剧制作，为个人与企业项目提供一站式 AI 服务。</p>' +
      '<div class="home-hero-actions"><button class="btn btn-primary btn-lg" data-action="scroll-cores">探索四大核心业务' + I('arrowRight', 17) + '</button>' +
      '<a class="btn btn-outline btn-lg" href="#/gpu">' + I('cpu', 17) + '进入 AI算力控制台</a></div>' +
      '</div></div><button type="button" class="hero-motion-toggle" data-action="hero-motion" aria-label="暂停云朵动效" aria-pressed="' + motionPaused + '" title="' +
      (motionPaused ? '播放云朵动效' : '暂停云朵动效') + '">' + I(motionPaused ? 'play' : 'pause', 18) + '</button></section>' +
      coreNav +
      '<section class="home-section home-partners"><div class="container">' + A.sectionHead('', '合作伙伴与技术生态',
        '算力集群、模型供应商与技术服务伙伴按统一接入规范纳入平台，各业务系统独立演进、统一入口服务。') +
        '<div class="partners">' + s.partners.map(function (p) {
          return '<div class="partner-item">' + I(p.type === '算力' ? 'cpu' : p.type === '模型' ? 'cube' : 'layers', 20) + esc(p.name) + '</div>';
        }).join('') + '</div>' +
        '<div class="cta-band mt32"><div><h2 class="h2">准备好接入 AI 能力了吗？</h2><p>自助租用 GPU 算力可秒级开机，企业定制或大集群需求可提交商务咨询。</p></div>' +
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
      businessDetailStart('c_01', 'cube') +
      '<div class="grow"><span class="eyebrow">AI LLM SERVICE</span><h1 class="h2 mt6">AI大模型</h1>' +
      '<p class="muted mt6">统一大模型目录、能力说明、价格 / 计费说明与访问入口 · 模型服务由已有模型系统或第三方大模型 API 平台执行</p></div>' +
      '<button class="btn btn-primary" data-action="consult" data-type="AI大模型">咨询接入' + I('headset', 16) + '</button></div>' +

      '<div class="mt32">' + A.sectionHead('大模型目录', '已接入大模型能力', '下表为平台当前提供的大模型能力目录；如需企业私有化接入或大额资源包，可随时提交咨询。') +
      '<div class="panel"><div class="panel-body flush">' +
      A.toolbar({ placeholder: '搜索模型名称或能力…', target: 'model-table', actions: S.isAdmin() ? [{ label: '接入规范 (ADMIN)', action: 'go', icon: 'plug', data: 'data-href="#/hub"' }] : [{ label: '咨询 API 接入', action: 'consult', icon: 'headset', data: 'data-type="AI大模型"' }] }) +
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
      (S.isAdmin() ? '<a class="tile-link mt16" href="#/hub/api">查看 API 路由与网关配置 (ADMIN)' + I('chevron', 14) + '</a>' : '<a class="tile-link mt16" href="#/console/models">查看我的大模型服务' + I('chevron', 14) + '</a>') + '</div>' +
      '<div class="card card-pad"><h3 class="h3 mb16">合规边界</h3>' +
      '<div class="alert warn">' + I('alert') + '<span>大模型服务应明确供应商成本、调用成本与合规边界。涉及国际模型接入时，需单独评估数据跨境要求；生成式 AI 服务相关备案与安全评估由专业合规人员确认。</span></div>' +
      '<ul class="checklist">' + ['算法备案与安全评估（按适用情形）', 'AI 生成合成内容标识', '个人信息保护与隐私政策', '数据与调用日志分类分级'].map(function (x) { return '<li>' + I('check', 16) + '<span>' + esc(x) + '</span></li>'; }).join('') + '</ul></div></div>' +
      '</div></section>';
    return { html: html, title: 'AI大模型' };
  });

  /* ==================== AI算力（统一门户介绍页 · 方案 A：平滑衔接自助控制台） ==================== */
  let gpuPortalBilling = 'hourly';
  act('portal-gpu-billing', function (el, d) { gpuPortalBilling = d.val || 'hourly'; A.render(true); });

  reg('/gpu', function () {
    const s = st();
    const unitMap = { hourly: '时', daily: '天', weekly: '周', monthly: '月' };
    const priceOf = function (p) {
      if (gpuPortalBilling === 'daily') return p.price_day;
      if (gpuPortalBilling === 'weekly') return p.price_week;
      if (gpuPortalBilling === 'monthly') return p.price_month;
      return p.price_hour;
    };
    const hotApps = (s.gpuImages || []).filter(function (im) { return im.imgType === '02' || im.id === 'IMGODFT2026112600000000000000019'; }).slice(0, 4);

    const html = '<section class="section"><div class="container">' +
      businessDetailStart('c_02', 'cpu') +
      '<div class="grow"><span class="eyebrow">SELF-SERVICE GPU CLOUD</span><h1 class="h2 mt6">AI算力</h1>' +
      '<p class="muted mt6">自建 K8s 容器化 GPU 算力集群 · 按量计费 / 包日 / 包周 / 包月自由选配，秒级创建实例并直连终端</p></div>' +
      '<div class="row wrap" style="gap:8px"><a class="btn btn-primary" href="#/console/create">' + I('zap', 16) + '立即选配租用</a>' +
      '<a class="btn btn-outline" href="#/console/instances">' + I('server', 16) + '管理我的实例</a></div></div>' +

      '<div class="mt32">' +
        '<div class="row between wrap mb16" style="gap:12px"><div><span class="eyebrow">四档灵活计费</span><h2 class="h2">GPU 算力规格与实时余卡</h2></div>' +
        '<div class="chip-row">' + [
          ['hourly', '按量计费'], ['daily', '包日 · 8.4折'], ['weekly', '包周 · 7.5折'], ['monthly', '包月 · 6.5折']
        ].map(function (b) {
          return '<button type="button" class="chip-btn' + (gpuPortalBilling === b[0] ? ' active' : '') + '" data-action="portal-gpu-billing" data-val="' + b[0] + '">' + b[1] + '</button>';
        }).join('') + '</div></div>' +
        '<div class="grid g3">' + (s.gpuProducts || []).slice(0, 6).map(function (p) {
          const pv = priceOf(p);
          return '<div class="home-gpu-card">' +
            '<div><div class="row between"><b style="font-size:15.5px">' + esc(p.name) + '</b>' + A.pill(p.stock > 0 ? '空闲 ' + p.stock + ' 卡' : '暂售罄', p.stock > 0 ? 'green' : 'orange') + '</div>' +
            '<div class="tiny muted mt6">' + esc(p.region) + ' · ' + esc(p.interconnect || 'PCIe 4.0') + '</div>' +
            '<div class="spec-list mt16">' +
              '<div><span>显存 / 多卡扩展</span><b>' + esc(p.vram) + ' · 最高 ' + (p.max_gpus || 8) + ' 卡</b></div>' +
              '<div><span>单卡 CPU / 内存</span><b>' + esc(p.cpu) + ' / ' + esc(p.memory) + '</b></div>' +
              '<div><span>网络 / 适用场景</span><b>' + esc(p.bandwidth) + ' · ' + esc(p.tag) + '</b></div>' +
            '</div></div>' +
            '<div class="price-line"><div><div class="price num">¥' + Number(pv).toLocaleString('zh-CN', { minimumFractionDigits: pv % 1 ? 2 : 0, maximumFractionDigits: 2 }) + '<small> / 卡' + unitMap[gpuPortalBilling] + '</small></div></div>' +
            '<a class="btn btn-soft btn-sm" href="#/console/create?gpu=' + encodeURIComponent(p.id) + '&billing=' + encodeURIComponent(gpuPortalBilling) + '">前往控制台选配 →</a></div>' +
          '</div>';
        }).join('') + '</div>' +
      '</div>' +

      '<div class="mt32">' + A.sectionHead('镜像生态', '热门 AI 镜像一键部署', '支持官方基础镜像、社区应用镜像与私有 Docker 快照，点击即可携带镜像进入算力控制台。') +
        '<div class="grid g4">' + hotApps.map(function (im) {
          return '<a class="tile" href="#/console/create?img=' + encodeURIComponent(im.id) + '&imgType=' + encodeURIComponent(im.imgType) + '">' +
            '<div class="row between">' + A.pill('CUDA ' + im.cuda, 'blue') + '<span class="tiny muted">' + im.size_gb + 'GB</span></div>' +
            '<h4 class="h4">' + esc(im.name) + '</h4><p>' + esc(im.desc) + '</p>' +
            '<span class="tile-link">预选镜像创建实例' + I('chevron', 14) + '</span></a>';
        }).join('') + '</div>' +
      '</div>' +

      '<div class="mt32">' + A.sectionHead('平台底座', '开箱即用的云算力体验') +
        '<div class="grid g4">' + [
          ['zap', '四档计费随时切换', '按量随开随停、包日/包周/包月最高 6.5 折，关机免收 GPU 费'],
          ['terminal', 'Web Terminal + CLI', '内置网页终端、JupyterLab、SSH，并支持未来 aiyc CLI 自动化调度'],
          ['layers', 'Harbor 私有镜像仓', '支持一键将实例打包为私有镜像或导入自定义 Docker 仓库镜像'],
          ['database', 'NVMe + 共享云盘', '本地高速盘数据关机保留，支持挂载跨实例 /mnt/shared 共享存储']
        ].map(function (x) {
          return '<div class="tile"><span class="icon-box">' + I(x[0], 20) + '</span><h4 class="h4">' + x[1] + '</h4><p>' + x[2] + '</p></div>';
        }).join('') + '</div>' +
      '</div>' +
    '</div></section>';
    return { html: html, title: 'AI算力' };
  });

  /* ==================== AI智能体开发 ==================== */
  reg('/agents', function () {
    const s = st();
    const html = '<section class="section"><div class="container">' +
      businessDetailStart('c_03', 'bot') +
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

  /* ==================== AI短剧 ==================== */
  reg('/drama', function () {
    const s = st();
    const plans = s.serviceCatalog.filter(function (x) { return x.category_id === 'c_04' && x.status === 1; });
    const html = '<section class="section"><div class="container">' +
      businessDetailStart('c_04', 'film') +
      '<div class="grow"><span class="eyebrow">AI SHORT DRAMA</span><h1 class="h2 mt6">AI短剧</h1>' +
      '<p class="muted mt6">AI 辅助短剧制作服务 · 首期不自研视频生成引擎，通过外部短剧系统或第三方服务接入</p></div>' +
      '<button class="btn btn-primary" data-action="consult" data-type="AI短剧">咨询合作' + I('headset', 16) + '</button></div>' +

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
      '<div class="grid g2">' + s.cases.filter(function (c) { return c.category === 'AI短剧'; }).map(caseCard).join('') + '</div></div>' +

      '<div class="alert warn mt32">' + I('alert') + '<span><b>版权与标识</b> · AI短剧涉及人物肖像、剧本、图片、音乐与视频素材版权，以及 AI 生成合成内容标识要求。具体适用范围由专业法律和合规人员结合运营模式确认。</span></div>' +
      '</div></section>';
    return { html: html, title: 'AI短剧' };
  });

  /* ==================== 旧版「企业服务」入口：已并入四大核心业务 ==================== */
  reg('/enterprise', function () {
    const html = '<section class="section"><div class="container">' +
      '<div class="card card-pad" style="max-width:760px;margin:0 auto;text-align:center">' +
      '<span class="icon-box grad" style="margin:0 auto 16px;width:52px;height:52px">' + I('grid', 25) + '</span>' +
      '<h1 class="h2">平台已聚焦四大核心业务</h1>' +
      '<p class="muted mt10">原「企业服务」栏目不再单独设置，相关服务已分别归入 AI算力、AI大模型、AI智能体开发与 AI短剧。</p>' +
      '<div class="grid g4 mt24">' + [
        ['cpu', 'AI算力', '#/gpu'], ['cube', 'AI大模型', '#/models'],
        ['bot', 'AI智能体开发', '#/agents'], ['film', 'AI短剧', '#/drama']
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
      A.sectionHead('ABOUT US', '关于 智算云创AICloud', 'AI资源与服务综合门户平台 · 一个自主品牌门户，多个独立业务系统，一个统一接入中心。') +
      '<div class="grid g2"><div class="card card-pad"><h3 class="h3 mb16">平台定位</h3>' +
      '<p class="muted" style="line-height:1.95;font-size:13.5px">智算云创AICloud是自主品牌的 AI 综合门户网站，集中展示和连接现有及未来的 AI 资源与服务。平台面向个人、企业、政府及机构客户，提供统一的网站入口、用户账户、产品服务目录、业务跳转、外部系统接入、订单及客户管理能力。</p>' +
      '<p class="muted mt16" style="line-height:1.95;font-size:13.5px">平台本身不重复开发各类专业 AI 应用，而是通过标准接口连接独立业务系统。各业务系统可以由不同团队或供应商建设、部署和运营，智算云创AICloud负责统一展示、用户入口、身份衔接、业务导航和必要的运营管理。</p>' +
      '<div class="divider"></div><div class="grid g2">' + [
        ['正式定位', 'AI资源与服务综合门户'], ['建设模式', 'A：综合门户网站'],
        ['主要客户', '个人 / 企业 / 政府及机构'], ['首期访问', '公有云网页'],
        ['核心业务', 'AI算力 / AI大模型 / AI智能体开发 / AI短剧'], ['业务接入', 'API / SSO / 安全网页跳转']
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
        return '<div class="mini-card"><div class="row" style="gap:10px"><span class="icon-box sm">' + I('clipboard', 16) + '</span><div><div class="tiny muted">待办 ' + (i + 1) + '</div><div class="h4" style="font-size:13px">' + esc(x) + '</div></div></div></div>';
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
      businessDetailStart(s.category_id, c.icon) +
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
      (S.isAdmin() ? '<a class="btn btn-outline btn-sm" href="#/hub/apps">外部系统登记 (ADMIN)</a>' : '') + '</div></div></div>' +

      (related.length ? '<div class="mt32">' + A.sectionHead('相关服务', '同分类的其他服务') + '<div class="grid g3">' + related.map(serviceCard).join('') + '</div></div>' : '') +
      '</div></section>';
    return { html: html, title: s.name };
  });

  /* ==================== 登录 / 注册 ==================== */
  function authSide() {
    return '<div class="auth-side"><div><div class="brand" style="margin-bottom:44px"><span class="brand-mark">' + A.logoMark(20) + '</span><span><span class="brand-name">智算云创AICloud</span><span class="brand-sub" style="display:block">AI资源与服务综合门户</span></span></div>' +
      '<h2 class="h2">一个入口，<br>连接全部 AI 能力</h2>' +
      '<p>统一账户、统一服务目录、统一业务接入。AI算力、AI大模型、AI智能体开发、AI短剧四大核心业务，在一处被找到、被申请、被管理。</p>' +
      '<div class="auth-points">' + ['统一用户账户与企业组织', '四大核心业务服务目录', '统一业务接入中心 Integration Hub', '订单、客户线索与运营统计'].map(function (x) {
        return '<div>' + I('checkCircle', 18) + '<span>' + esc(x) + '</span></div>';
      }).join('') + '</div></div><div class="small">方案原型 V1.0 · 演示数据环境</div></div>';
  }

  reg('/login', function () {
    const q = A.currentQuery();
    const isAdminPreset = q.role === 'admin';
    const html = '<div class="auth-wrap">' + authSide() +
      '<div class="auth-form"><div class="auth-form-inner"><h2 class="h2">' + (isAdminPreset ? '平台管理员登录' : '欢迎回来') + '</h2><p class="muted mb24">' + (isAdminPreset ? '登录后进入独立运营管理后台与 K8s 集群接入中心' : '普通用户登录进入自助算力控制台；管理员账号将自动进入平台管理后台') + '</p>' +
      '<div class="alert info">' + I('info') + '<span><b>演示账号（权限已严格隔离）</b><br>普通用户：<code>demo / demo123456</code>（仅见用户算力控制台）<br>平台管理员：<code>admin / admin123456</code>（可见运营后台与接入中心）</span></div>' +
      '<div class="field"><label>用户名 / 邮箱 <em>*</em></label><input class="input" name="username" placeholder="请输入用户名或邮箱" value="' + (isAdminPreset ? 'admin' : 'demo') + '"></div>' +
      '<div class="field"><label>密码 <em>*</em></label><input class="input" name="password" type="password" placeholder="请输入密码" value="' + (isAdminPreset ? 'admin123456' : 'demo123456') + '"></div>' +
      '<div class="row between mb16"><label class="row small muted" style="gap:6px;cursor:pointer"><input type="checkbox" checked> 记住登录状态</label><a class="small" style="color:var(--blue)" href="#/register">还没有账户？立即注册</a></div>' +
      '<button class="btn btn-primary btn-block btn-lg" data-action="do-login">登录</button>' +
      '<div class="divider"></div><div class="row" style="gap:8px"><button class="btn btn-outline btn-sm grow" data-action="fill-demo" data-user="demo">填入普通用户 (demo)</button>' +
      '<button class="btn btn-outline btn-sm grow" data-action="fill-demo" data-user="admin">填入管理员 (admin)</button></div>' +
      '<div class="row mt24" style="gap:8px;justify-content:center"><a class="small muted" href="#/">返回首页</a><span class="muted">·</span><a class="small muted" href="#/console">用户算力控制台</a></div>' +
      '</div></div></div>';
    return { html: html, title: isAdminPreset ? '管理员登录' : '登录' };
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
    S.notify('欢迎使用 智算云创AICloud', '您的账户已注册成功，可浏览服务目录并提交业务申请。', '系统');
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
      A.field('咨询方向', 'type', type, { type: 'select', options: ['综合咨询', 'AI算力', 'AI大模型', 'AI智能体开发', 'AI短剧'], full: true }) +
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
