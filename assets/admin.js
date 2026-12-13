/* 智算云创AICloud平台 · 平台管理后台
   对应方案 3.4 管理后台 12 个模块 / 12 章验收标准 */
(function () {
  'use strict';
  const A = window.AIYC;
  const I = A.icon, esc = A.esc, reg = A.register, act = A.action, S = A.Store;
  const st = function () { return S.state; };
  const appName = function (id) { const a = st().integrationApps.find(function (x) { return x.id === id; }); return a ? a.app_name : '—'; };
  const catName = function (id) { const c = st().serviceCategories.find(function (x) { return x.id === id; }); return c ? c.name : '—'; };

  function head(title, desc, actions) { return A.pageHead(title, desc, actions); }
  function businessLabel(name, track) { return name + (track === 'enterprise' ? ' · AI企业应用' : ''); }

  /* ==================== 运营看板 ==================== */
  reg('/admin', function () {
    const s = st();
    const html = head('运营看板', '用户、访问、订单、客户线索与服务统计', [
      '<button class="btn btn-outline btn-sm" data-action="reset-demo">' + I('refresh', 15) + '重置演示数据</button>',
      '<a class="btn btn-primary btn-sm" href="#/hub">' + I('plug', 15) + '进入接入中心</a>'
    ]) +
      '<div class="alert info">' + I('info') + '<span>本看板数据为方案原型示例。正式运营时由运营统计模块按日聚合，门户只保存自身运营需要的数据，外部业务系统运行数据不复制到门户。</span></div>' +
      A.kpiGrid(s.stats.kpis) +
      '<div class="chart-wrap mb24"><div class="panel"><div class="panel-head"><h4 class="h4">订单量与成交额趋势</h4><span class="small muted">近 6 个月</span></div>' +
      '<div class="panel-body">' + A.barChart(s.stats.trend) + '</div></div>' +
      '<div class="panel"><div class="panel-head"><h4 class="h4">业务收入结构</h4></div><div class="panel-body">' +
      A.donut(s.stats.distribution, '100%', '业务占比') +
      '<div class="divider"></div><div class="kv-grid">' + [
        ['页面浏览量 PV', s.stats.visits.pv], ['独立访客 UV', s.stats.visits.uv], ['申请转化率', s.stats.visits.conv], ['平均停留', s.stats.visits.avg]
      ].map(function (x) { return '<div class="kv"><span>' + x[0] + '</span><b>' + esc(x[1]) + '</b></div>'; }).join('') + '</div></div></div></div>' +
      '<div class="grid g2"><div class="panel"><div class="panel-head"><h4 class="h4">最新订单</h4><a class="small" style="color:var(--blue);font-weight:700" href="#/admin/orders">订单管理</a></div><div class="panel-body flush">' +
      A.table([
        { label: '订单编号', render: function (x) { return '<div class="cell-main">' + esc(x.order_no) + '</div><div class="cell-sub">' + esc(x.user_name) + '</div>'; } },
        { label: '服务', render: function (x) { return '<span class="small">' + esc(x.item) + '</span>'; } },
        { label: '金额', render: function (x) { return '<b>' + A.money(x.total_amount) + '</b>'; } },
        { label: '状态', render: function (x) { return A.pill(x.status); } }
      ], s.orders.slice(0, 5), { id: 'dash-orders' }) + '</div></div>' +
      '<div class="panel"><div class="panel-head"><h4 class="h4">待跟进商机</h4><a class="small" style="color:var(--blue);font-weight:700" href="#/admin/leads">客户管理</a></div><div class="panel-body flush">' +
      A.table([
        { label: '客户 / 联系人', render: function (x) { return '<div class="cell-main">' + esc(x.company) + '</div><div class="cell-sub">' + esc(x.contact) + '</div>'; } },
        { label: '业务方向', render: function (x) { return '<span class="small">' + esc(businessLabel(x.type, x.track)) + '</span>'; } },
        { label: '预算', key: 'budget' },
        { label: '状态', render: function (x) { return A.pill(x.status); } }
      ], s.leads.filter(function (x) { return x.status === '待联系' || x.status === '跟进中'; }).slice(0, 5), { id: 'dash-leads' }) + '</div></div></div>' +
      '<div class="grid g2 mt24"><div class="panel"><div class="panel-head"><h4 class="h4">外部系统运行状态</h4><a class="small" style="color:var(--blue);font-weight:700" href="#/hub/health">健康检查</a></div><div class="panel-body">' +
      s.integrationApps.filter(function (a) { return a.enabled; }).map(function (a) {
        return '<div class="metric-row"><div class="row" style="gap:9px"><span class="health-dot ' + (a.health_status === 'healthy' ? '' : a.health_status === 'degraded' ? 'warn' : 'down') + '"></span><span>' + esc(a.app_name) + '</span></div>' +
          A.pill(a.health_status === 'healthy' ? '健康' : a.health_status === 'degraded' ? '降级' : '未知', a.health_status === 'healthy' ? 'green' : a.health_status === 'degraded' ? 'orange' : 'gray') + '</div>';
      }).join('') + '</div></div>' +
      '<div class="panel"><div class="panel-head"><h4 class="h4">验收节点（方案 12 章）</h4></div><div class="panel-body"><div class="timeline">' +
      [['clipboard', '产品原型验收', '页面原型、UI 规范与设计基线', '已完成'], ['grid', '门户基础功能验收', '栏目、注册登录、用户中心与后台', '进行中'],
       ['plug', '外部系统接入验收', '接入中心、SSO、身份映射与回调', '待开始'], ['trend', '商业化试运营验收', '订单、支付、客户线索与运营统计', '待开始']].map(function (x) {
        return '<div class="timeline-item"><div class="timeline-dot">' + I(x[0], 15) + '</div><div class="timeline-body"><div class="row between"><div class="h4" style="font-size:13.5px">' + x[1] + '</div>' + A.pill(x[3], x[3] === '已完成' ? 'green' : x[3] === '进行中' ? 'orange' : 'gray') + '</div><div class="small muted">' + x[2] + '</div></div></div>';
      }).join('') + '</div></div></div></div>';
    return { html: html, title: '运营看板' };
  });

  /* ==================== 用户管理 ==================== */
  reg('/admin/users', function () {
    const s = st();
    const html = head('用户管理', '用户查询、状态管理、企业账户与登录审计') +
      A.kpiGrid([
        { label: '注册用户（示例）', value: '1,248', foot: '累计', icon: 'users' },
        { label: '本页记录', value: String(s.users.length), foot: '演示数据', icon: 'list' },
        { label: '企业账户', value: String(s.users.filter(function (u) { return u.tenant_id; }).length), foot: '关联租户', icon: 'building2' },
        { label: '停用账户', value: String(s.users.filter(function (u) { return u.status !== 1; }).length), foot: '需同步外部系统', icon: 'lock' }
      ]) +
      '<div class="panel"><div class="panel-body flush">' +
      A.toolbar({ placeholder: '搜索用户名、姓名、手机或邮箱…', target: 'admin-user-table', selects: [{ key: 'role', options: ['全部角色', '个人用户', '企业管理员', '企业成员', '超级管理员'] }] }) +
      A.table([
        { label: '用户', render: function (u) { return '<div class="row" style="gap:9px"><span class="avatar" style="width:26px;height:26px;font-size:11px">' + esc(u.realname.slice(0, 1)) + '</span><div><div class="cell-main">' + esc(u.realname) + '</div><div class="cell-sub">' + esc(u.username) + ' · ' + esc(u.id) + '</div></div></div>'; } },
        { label: '角色', render: function (u) { return A.pill(u.role, u.role === '超级管理员' ? 'violet' : 'blue'); } },
        { label: '联系方式', render: function (u) { return '<div class="cell-main">' + esc(u.phone) + '</div><div class="cell-sub">' + esc(u.email) + '</div>'; } },
        { label: '注册时间', key: 'created_at' },
        { label: '最近登录', key: 'last_login' },
        { label: '状态', render: function (u) { return A.pill(u.status === 1 ? '正常' : '已停用', u.status === 1 ? 'green' : 'red'); } },
        { label: '操作', width: '130px', render: function (u) {
          return '<div class="row-actions"><button class="icon-btn" data-action="user-detail" data-id="' + u.id + '" title="详情">' + I('eye', 15) + '</button>' +
            '<button class="btn ' + (u.status === 1 ? 'btn-outline' : 'btn-soft') + ' btn-sm" data-action="toggle-user" data-id="' + u.id + '">' + (u.status === 1 ? '停用' : '启用') + '</button></div>';
        } }
      ], s.users, { id: 'admin-user-table', footer: '用户停用、注销和权限变化需按同步策略通知外部业务系统' }) + '</div></div>';
    return { html: html, title: '用户管理' };
  });

  /* ==================== 企业管理 ==================== */
  reg('/admin/tenants', function () {
    const s = st();
    const html = head('企业管理', '企业资料、成员与组织关系，企业数据按租户隔离') +
      '<div class="panel"><div class="panel-body flush">' +
      A.toolbar({ placeholder: '搜索企业、行业或联系人…', target: 'admin-tenant-table' }) +
      A.table([
        { label: '企业名称', render: function (t) { return '<div class="cell-main">' + esc(t.name) + '</div><div class="cell-sub">' + esc(t.id) + '</div>'; } },
        { label: '客户类型', render: function (t) { return A.pill(t.type, 'blue'); } },
        { label: '所属行业', key: 'industry' },
        { label: '联系人', render: function (t) { return '<div class="cell-main">' + esc(t.contact) + '</div><div class="cell-sub">' + esc(t.phone) + '</div>'; } },
        { label: '成员数', render: function (t) { return String(s.memberships.filter(function (m) { return m.tenant_id === t.id; }).length) + ' 人'; } },
        { label: '创建日期', key: 'created_at' },
        { label: '操作', width: '100px', render: function (t) { return '<div class="row-actions"><button class="btn btn-outline btn-sm" data-action="tenant-detail" data-id="' + t.id + '">详情</button></div>'; } }
      ], s.tenants, { id: 'admin-tenant-table', footer: '企业数据按租户隔离规则访问，关键表建立索引与唯一约束' }) + '</div></div>' +
      '<div class="grid g2 mt24"><div class="card card-pad"><h3 class="h3 mb16">企业成员关系（memberships）</h3>' +
      A.table([
        { label: '成员', render: function (m) { const u = s.users.find(function (x) { return x.id === m.user_id; }); return esc(u ? u.realname : m.user_id); } },
        { label: '企业', render: function (m) { const t = s.tenants.find(function (x) { return x.id === m.tenant_id; }); return esc(t ? t.name : m.tenant_id); } },
        { label: '角色', render: function (m) { return A.pill(m.role, 'violet'); } }
      ], s.memberships) + '</div>' +
      '<div class="card card-pad"><h3 class="h3 mb16">租户隔离策略</h3>' +
      '<ul class="checklist">' + ['用户和企业数据建立租户隔离规则', '企业管理员仅可查看本租户订单与服务', '外部系统按最小授权范围获取用户信息', '关键业务表使用 UUID 主键与唯一约束', '数据库访问权限按服务账号最小化授权'].map(function (x) { return '<li>' + I('shieldCheck', 16) + '<span>' + esc(x) + '</span></li>'; }).join('') + '</ul></div></div>';
    return { html: html, title: '企业管理' };
  });

  /* ==================== 产品 / 服务管理 ==================== */
  reg('/admin/services', function () {
    const s = st();
    const serviceRows = s.serviceCatalog.map(function (service) {
      return { ...service, category_label: businessLabel(catName(service.category_id), service.track) };
    });
    const html = head('产品 / 服务管理', '服务分类、服务详情、价格说明与上下架', [
      '<button class="btn btn-primary btn-sm" data-action="create-service">' + I('plus', 15) + '新增服务</button>'
    ]) +
      A.kpiGrid([
        { label: '服务总数', value: String(s.serviceCatalog.length), foot: '全部业务分类', icon: 'package' },
        { label: '已上架', value: String(s.serviceCatalog.filter(function (x) { return x.status === 1; }).length), foot: '前台可见', icon: 'checkCircle' },
        { label: '已下架', value: String(s.serviceCatalog.filter(function (x) { return x.status === 0; }).length), foot: '待重新上架', icon: 'x' },
        { label: '服务分类', value: String(s.serviceCategories.length), foot: '三大核心业务', icon: 'grid' }
      ]) +
      '<div class="panel"><div class="panel-body flush">' +
      A.toolbar({ placeholder: '搜索服务名称、类型或标签…', target: 'admin-svc-table', selects: [{ key: 'cat', options: ['全部分类'].concat(s.serviceCategories.map(function (c) { return c.name; })) }] }) +
      A.table([
        { label: '服务名称', key: 'name', render: function (x) { return '<div class="cell-main">' + esc(x.name) + '</div><div class="cell-sub">' + esc(x.id) + ' · ' + esc(x.service_type) + '</div>'; } },
        { label: '业务分类', key: 'category_label', render: function (x) { return A.pill(x.category_label, 'blue'); } },
        { label: '计费 / 价格', render: function (x) { return '<div class="cell-main">' + esc(x.price) + '</div><div class="cell-sub">' + esc(x.price_mode) + '</div>'; } },
        { label: '接入方式', render: function (x) { return A.pill(x.access_mode); } },
        { label: '对接系统', render: function (x) { return '<span class="small">' + esc(appName(x.integration_app_id)) + '</span>'; } },
        { label: '状态', render: function (x) { return A.pill(x.status === 1 ? '已上架' : '已下架'); } },
        { label: '操作', width: '160px', render: function (x) {
          return '<div class="row-actions"><button class="btn btn-outline btn-sm" data-action="edit-service" data-id="' + x.id + '">编辑</button>' +
            '<button class="btn ' + (x.status === 1 ? 'btn-outline' : 'btn-soft') + ' btn-sm" data-action="toggle-service" data-id="' + x.id + '">' + (x.status === 1 ? '下架' : '上架') + '</button></div>';
        } }
      ], serviceRows, { id: 'admin-svc-table', footer: '上下架变更即时影响前台服务目录，并写入操作审计日志' }) + '</div></div>' +
      '<div class="panel mt24"><div class="panel-head"><h4 class="h4">服务分类（service_categories）</h4></div><div class="panel-body"><div class="grid g3">' +
      s.serviceCategories.map(function (c) {
        const n = s.serviceCatalog.filter(function (x) { return x.category_id === c.id; }).length;
        return '<div class="mini-card"><div class="row" style="gap:10px"><span class="icon-box sm">' + I(c.icon, 17) + '</span><div><div class="h4" style="font-size:13px">' + esc(c.name) + '</div><div class="tiny muted">' + esc(c.code) + ' · ' + n + ' 个服务</div></div></div><p class="small muted mt10">' + esc(c.desc) + '</p></div>';
      }).join('') + '</div></div></div>';
    return { html: html, title: '产品/服务管理' };
  });

  /* ==================== 大模型目录管理 ==================== */
  reg('/admin/models', function () {
    const s = st();
    const html = head('大模型目录管理', '大模型信息、供应商、访问方式与价格说明') +
      '<div class="panel"><div class="panel-body flush">' +
      A.toolbar({ placeholder: '搜索模型、供应商或类型…', target: 'admin-model-table', selects: [{ key: 'status', options: ['全部状态', '已上架', '已下架'] }] }) +
      A.table([
        { label: '模型名称', render: function (m) { return '<div class="cell-main">' + esc(m.name) + '</div><div class="cell-sub">' + esc(m.id) + '</div>'; } },
        { label: '供应商', key: 'vendor' },
        { label: '类型', render: function (m) { return A.pill(m.type, 'blue'); } },
        { label: '核心能力', key: 'capability' },
        { label: '计费', render: function (m) { return '<div class="cell-main">' + esc(m.price) + '</div><div class="cell-sub">' + esc(m.price_mode) + '</div>'; } },
        { label: '状态', render: function (m) { return A.pill(m.status === 1 ? '已上架' : '已下架'); } },
        { label: '操作', width: '100px', render: function (m) {
          return '<div class="row-actions"><button class="btn ' + (m.status === 1 ? 'btn-outline' : 'btn-soft') + ' btn-sm" data-action="toggle-model" data-id="' + m.id + '">' + (m.status === 1 ? '下架' : '上架') + '</button></div>';
        } }
      ], s.modelCatalog, { id: 'admin-model-table', footer: '模型本体由供应商或已有模型服务系统提供，门户不建设大模型训练平台' }) + '</div></div>' +
      '<div class="alert warn mt24">' + I('alert') + '<span>模型服务应明确供应商成本、调用成本与合规边界；涉及国际模型接入时须单独评估数据跨境要求，不以低价转售 API 作为唯一利润来源。</span></div>';
    return { html: html, title: '大模型目录管理' };
  });

  /* ==================== K8s 算力节点与定价（路线 2 自建算力集群） ==================== */
  reg('/admin/gpu', function () {
    const s = st();
    const totalCards = s.gpuProducts.reduce(function (a, b) { return a + (b.total_cards || 8); }, 0);
    const freeCards = s.gpuProducts.reduce(function (a, b) { return a + (b.stock || 0); }, 0);
    const runningInsts = (s.gpuInstances || []).filter(function (x) { return x.status === '运行中'; }).length;
    const html = head('K8s 算力节点与定价管理', '路线 2 自建 GPU 容器集群：宿主机余卡调度、Harbor 镜像仓与四档计费定价', [
      '<a class="btn btn-outline btn-sm" href="#/hub">' + I('plug', 15) + '集群与网关配置</a>'
    ]) +
      '<div class="alert info">' + I('server') + '<span><b>自建集群运行底座（路线 2）</b> · Kubernetes + NVIDIA GPU Operator 调度 · Harbor 私有镜像仓（' + (s.gpuImages || []).length + ' 个镜像）· JuiceFS / NVMe 存储 · Prometheus DCGM 监控在线。</span></div>' +
      A.kpiGrid([
        { label: '纳管 GPU 物理节点', value: String(s.gpuProducts.length) + ' 台', foot: '华东 / 华北 / 华南 / 西北', icon: 'server' },
        { label: 'GPU 总卡数 / 空闲', value: freeCards + ' / ' + totalCards + ' 卡', foot: '实时可调度库存', icon: 'cpu' },
        { label: '全平台运行中容器', value: String(runningInsts), foot: 'Pod 状态健康', icon: 'activity' },
        { label: 'Harbor 托管镜像', value: String((s.gpuImages || []).length), foot: '含官方 / 应用 / 私有快照', icon: 'layers' }
      ]) +
      '<div class="panel"><div class="panel-body flush">' +
      A.toolbar({ placeholder: '搜索 GPU 型号、区域或 K8s 节点…', target: 'admin-gpu-table', selects: [{ key: 'status', options: ['全部状态', '可租', '需预约'] }] }) +
      A.table([
        { label: 'GPU 型号 / K8s 节点', render: function (g) { return '<div class="cell-main">' + esc(g.name) + '</div><div class="cell-sub">' + esc(g.region || '') + ' · <code>' + esc(g.node_id || g.tag) + '</code></div>'; } },
        { label: '单卡显存 / CPU', render: function (g) { return esc(g.vram) + ' · ' + esc(g.cpu) + ' / ' + esc(g.memory); } },
        { label: '按量 / 包日', render: function (g) { return '<b class="num">¥' + g.price_hour.toFixed(2) + '/时</b><div class="cell-sub num">¥' + (g.price_day || 0) + '/天</div>'; } },
        { label: '包周 / 包月', render: function (g) { return '<b class="num">¥' + (g.price_week || 0) + '/周</b><div class="cell-sub num">' + A.money(g.price_month) + '/月</div>'; } },
        { label: '空闲卡数 / 状态', render: function (g) { return g.stock + ' / ' + (g.total_cards || 8) + ' 卡 · ' + A.pill(g.rent_status); } },
        { label: '操作', width: '150px', render: function (g) {
          return '<div class="row-actions"><button class="btn btn-outline btn-sm" data-action="edit-gpu" data-id="' + g.id + '">调价/库存</button>' +
            '<button class="btn btn-soft btn-sm" data-action="toggle-gpu" data-id="' + g.id + '">切换状态</button></div>';
        } }
      ], s.gpuProducts, { id: 'admin-gpu-table', footer: '管理员修改四档价格或维护状态后，用户端「算力市场」实时生效' }) + '</div></div>';
    return { html: html, title: 'K8s 算力节点与定价' };
  });

  /* ==================== 外部接入管理（后台入口） ==================== */
  reg('/admin/integrations', function () {
    const s = st();
    const html = head('外部接入管理', '外部系统、API、SSO、回调与健康状态总览', [
      '<a class="btn btn-primary btn-sm" href="#/hub">' + I('plug', 15) + '打开统一接入中心</a>'
    ]) +
      A.kpiGrid([
        { label: '已登记系统', value: String(s.integrationApps.length), foot: '含预留系统', icon: 'server' },
        { label: '已启用', value: String(s.integrationApps.filter(function (a) { return a.enabled; }).length), foot: '可正常路由', icon: 'checkCircle' },
        { label: '健康系统', value: String(s.integrationApps.filter(function (a) { return a.health_status === 'healthy'; }).length), foot: '最近检查', icon: 'activity' },
        { label: '安全跳转', value: String(s.integrationApps.filter(function (a) { return a.mode === '安全网页跳转'; }).length), foot: '未开放 API', icon: 'external' }
      ]) +
      '<div class="panel"><div class="panel-body flush">' +
      A.table([
        { label: '系统名称', render: function (a) { return '<div class="cell-main">' + esc(a.app_name) + '</div><div class="cell-sub">' + esc(a.app_code) + '</div>'; } },
        { label: '业务分类', render: function (a) { return A.pill(businessLabel(a.category, a.track), 'blue'); } },
        { label: '接入方式', key: 'mode' },
        { label: 'API / SSO', render: function (a) { return '<span class="small">' + esc(a.api_version) + ' / ' + esc(a.sso_client || '未配置') + '</span>'; } },
        { label: '健康状态', render: function (a) { return A.pill(a.health_status === 'healthy' ? '健康' : a.health_status === 'degraded' ? '降级' : '未知', a.health_status === 'healthy' ? 'green' : a.health_status === 'degraded' ? 'orange' : 'gray'); } },
        { label: '启用', render: function (a) { return '<div class="toggle ' + (a.enabled ? 'on' : '') + '" data-action="toggle-app" data-id="' + a.id + '"></div>'; } },
        { label: '操作', width: '100px', render: function (a) { return '<div class="row-actions"><button class="btn btn-outline btn-sm" data-action="app-detail" data-id="' + a.id + '">详情</button></div>'; } }
      ], s.integrationApps, { id: 'admin-int-table' }) + '</div></div>' +
      '<div class="grid g4 mt24">' + [
        ['apps', '外部系统登记', '#/hub/apps', 'server'], ['api', 'API 路由与网关', '#/hub/api', 'route'],
        ['sso', 'SSO / OIDC 配置', '#/hub/sso', 'key'], ['webhook', 'Webhook 回调', '#/hub/webhook', 'webhook']
      ].map(function (x) {
        return '<a class="tile" href="' + x[2] + '"><span class="icon-box">' + I(x[3], 20) + '</span><h4 class="h4">' + x[1] + '</h4><p>进入 Integration Hub 对应模块</p><span class="tile-link">前往配置' + I('chevron', 14) + '</span></a>';
      }).join('') + '</div>';
    return { html: html, title: '外部接入管理' };
  });

  /* ==================== 订单管理 ==================== */
  reg('/admin/orders', function () {
    const s = st();
    const total = s.orders.reduce(function (a, b) { return a + (Number(b.total_amount) || 0); }, 0);
    const html = head('订单管理', '订单、申请、支付状态与退款记录') +
      A.kpiGrid([
        { label: '订单总数', value: String(s.orders.length), foot: '含申请与咨询记录', icon: 'receipt' },
        { label: '订单总额', value: A.money(total), foot: '示例数据', icon: 'wallet' },
        { label: '待审核', value: String(s.orders.filter(function (x) { return x.status === '待审核'; }).length), foot: '需运营处理', icon: 'clock' },
        { label: '待支付', value: String(s.orders.filter(function (x) { return x.payment_status === '待支付'; }).length), foot: '跟进付款', icon: 'card' }
      ]) +
      '<div class="panel"><div class="panel-body flush">' +
      A.toolbar({ placeholder: '搜索订单号、客户或服务…', target: 'admin-order-table', selects: [{ key: 'status', options: ['全部状态', '待审核', '已确认', '进行中', '已完成', '已取消', '待报价'] }] }) +
      A.table([
        { label: '订单编号', render: function (x) { return '<div class="cell-main">' + esc(x.order_no) + '</div><div class="cell-sub">' + esc(x.created_at) + '</div>'; } },
        { label: '客户', render: function (x) { return '<div class="cell-main">' + esc(x.user_name) + '</div><div class="cell-sub">' + esc(x.source) + '</div>'; } },
        { label: '商品 / 服务', render: function (x) { return '<div class="cell-main">' + esc(x.item) + '</div><div class="cell-sub">' + esc(businessLabel(x.category, x.track)) + '</div>'; } },
        { label: '金额', render: function (x) { return '<b>' + A.money(x.total_amount) + '</b>'; } },
        { label: '订单 / 支付', render: function (x) { return A.pill(x.status) + ' ' + A.pill(x.payment_status); } },
        { label: '操作', width: '190px', render: function (x) {
          return '<div class="row-actions"><button class="btn btn-outline btn-sm" data-action="order-detail" data-id="' + x.id + '">详情</button>' +
            (x.status === '待审核' ? '<button class="btn btn-soft btn-sm" data-action="order-review" data-id="' + x.id + '">审核通过</button>' : '') + '</div>';
        } }
      ], s.orders, { id: 'admin-order-table', footer: '订单与支付流水采用不可随意修改的账务记录策略' }) + '</div></div>' +
      '<div class="panel mt24"><div class="panel-head"><h4 class="h4">支付流水（payment_transactions）</h4></div><div class="panel-body flush">' +
      A.table([
        { label: '流水号', key: 'id' }, { label: '订单编号', key: 'order_no' }, { label: '渠道', key: 'channel' },
        { label: '金额', render: function (p) { return A.money(p.amount); } }, { label: '状态', render: function (p) { return A.pill(p.status); } },
        { label: '幂等键', render: function (p) { return '<span class="code-line">' + esc(p.idempotency_key) + '</span>'; } },
        { label: '时间', key: 'created_at' }
      ], s.paymentTransactions, { id: 'admin-pay-table' }) + '</div></div>';
    return { html: html, title: '订单管理' };
  });

  /* ==================== 客户管理 ==================== */
  reg('/admin/leads', function () {
    const s = st();
    const html = head('客户管理', '商机、咨询与跟进记录') +
      A.kpiGrid([
        { label: '全部商机', value: String(s.leads.length), foot: '含已关闭', icon: 'headset' },
        { label: '待联系', value: String(s.leads.filter(function (x) { return x.status === '待联系'; }).length), foot: '需分配跟进人', icon: 'clock' },
        { label: '跟进中', value: String(s.leads.filter(function (x) { return x.status === '跟进中'; }).length), foot: '商务对接中', icon: 'message' },
        { label: '已转化', value: String(s.leads.filter(function (x) { return x.status === '已转化'; }).length), foot: '形成订单', icon: 'trend' }
      ]) +
      '<div class="panel"><div class="panel-body flush">' +
      A.toolbar({ placeholder: '搜索客户、联系人或需求…', target: 'admin-lead-table', selects: [{ key: 'status', options: ['全部状态', '待联系', '跟进中', '已转化', '已关闭'] }] }) +
      A.table([
        { label: '客户 / 联系人', render: function (x) { return '<div class="cell-main">' + esc(x.company) + '</div><div class="cell-sub">' + esc(x.contact) + ' · ' + esc(x.phone) + '</div>'; } },
        { label: '业务方向', render: function (x) { return A.pill(businessLabel(x.type, x.track), 'blue'); } },
        { label: '需求摘要', render: function (x) { return '<span class="small">' + esc(x.demand.length > 34 ? x.demand.slice(0, 34) + '…' : x.demand) + '</span>'; } },
        { label: '预算', key: 'budget' },
        { label: '跟进人', render: function (x) { return A.pill(x.owner, x.owner === '未分配' ? 'orange' : 'gray'); } },
        { label: '状态', render: function (x) { return A.pill(x.status); } },
        { label: '操作', width: '200px', render: function (x) {
          return '<div class="row-actions"><button class="btn btn-outline btn-sm" data-action="lead-detail" data-id="' + x.id + '">详情</button>' +
            '<button class="btn btn-soft btn-sm" data-action="lead-assign" data-id="' + x.id + '">跟进</button></div>';
        } }
      ], s.leads, { id: 'admin-lead-table', footer: '客户线索入口统一由门户收集，跟进过程在后台记录' }) + '</div></div>';
    return { html: html, title: '客户管理' };
  });

  /* ==================== 内容管理 ==================== */
  reg('/admin/content', function () {
    const s = st();
    const html = head('内容管理', 'Banner、新闻、案例与页面内容维护', [
      '<button class="btn btn-primary btn-sm" data-action="create-content">' + I('plus', 15) + '新增内容</button>'
    ]) +
      '<div class="panel"><div class="panel-body flush">' +
      A.toolbar({ placeholder: '搜索标题、类型或位置…', target: 'admin-content-table', selects: [{ key: 'status', options: ['全部状态', '已发布', '草稿', '待审核'] }] }) +
      A.table([
        { label: '标题', render: function (c) { return '<div class="cell-main">' + esc(c.title) + '</div><div class="cell-sub">' + esc(c.id) + '</div>'; } },
        { label: '类型', render: function (c) { return A.pill(c.type, 'violet'); } },
        { label: '展示位置', key: 'position' },
        { label: '状态', render: function (c) { return A.pill(c.status); } },
        { label: '更新时间', key: 'updated_at' },
        { label: '操作人', key: 'operator' },
        { label: '操作', width: '100px', render: function (c) {
          return '<div class="row-actions"><button class="btn ' + (c.status === '已发布' ? 'btn-outline' : 'btn-soft') + ' btn-sm" data-action="toggle-content" data-id="' + c.id + '">' + (c.status === '已发布' ? '下架' : '发布') + '</button></div>';
        } }
      ], s.contents, { id: 'admin-content-table', footer: '首页与服务页面内容均可由后台维护，无需重新发布门户' }) + '</div></div>' +
      '<div class="grid g2 mt24"><div class="card card-pad"><h3 class="h3 mb16">内容合规提示</h3>' +
      '<ul class="checklist">' + ['案例与合作伙伴信息上线前需确认授权', '用户协议与隐私政策需由合规人员审核', 'AI 生成合成内容按适用要求添加标识', '新闻与 Banner 变更纳入操作审计'].map(function (x) { return '<li>' + I('check', 16) + '<span>' + esc(x) + '</span></li>'; }).join('') + '</ul></div>' +
      '<div class="card card-pad"><h3 class="h3 mb16">案例展示（cases）</h3>' +
      '<div class="grid g2">' + s.cases.map(function (c) { return '<div class="mini-card"><div class="h4" style="font-size:12.5px">' + esc(c.title) + '</div><div class="tiny muted mt6">' + esc(c.category) + ' · ' + esc(c.tag) + '</div></div>'; }).join('') + '</div></div></div>';
    return { html: html, title: '内容管理' };
  });

  /* ==================== 权限管理 ==================== */
  reg('/admin/roles', function () {
    const s = st();
    const html = head('权限管理', '管理员、角色、菜单与操作权限') +
      '<div class="grid g2"><div class="panel"><div class="panel-head"><h4 class="h4">角色列表</h4></div><div class="panel-body flush">' +
      A.table([
        { label: '角色', render: function (r) { return '<div class="cell-main">' + esc(r.name) + '</div><div class="cell-sub">' + esc(r.code) + '</div>'; } },
        { label: '作用域', render: function (r) { return A.pill(r.scope, r.scope === '后台' ? 'violet' : 'blue'); } },
        { label: '用户数', key: 'users' },
        { label: '操作', width: '90px', render: function (r) { return '<div class="row-actions"><button class="btn btn-outline btn-sm" data-action="role-detail" data-id="' + r.id + '">查看</button></div>'; } }
      ], s.roles, { id: 'admin-role-table' }) + '</div></div>' +
      '<div class="panel"><div class="panel-head"><h4 class="h4">菜单与操作权限矩阵</h4></div><div class="panel-body flush">' +
      A.table([
        { label: '模块', key: 'module' },
        { label: '查看', render: function (p) { return A.pill(p.view ? '允许' : '禁止', p.view ? 'green' : 'gray'); } },
        { label: '编辑', render: function (p) { return A.pill(p.edit ? '允许' : '禁止', p.edit ? 'green' : 'gray'); } }
      ], s.permissions, { id: 'admin-perm-table' }) + '</div></div></div>' +
      '<div class="alert warn mt24">' + I('alert') + '<span><b>后台安全基线</b> · 管理后台采用独立入口（如 admin.example.com），启用 MFA 与 IP / 访问策略；密钥引用仅对超级管理员可见，普通管理员不可查看第三方系统明文凭证。</span></div>' +
      '<div class="grid g3 mt24">' + [
        ['fingerprint', '管理员 MFA', '后台登录强制多因素认证'],
        ['globe', 'IP 访问策略', '限制管理入口的来源地址'],
        ['database', '最小权限', '数据库按服务账号最小化授权']
      ].map(function (x) { return '<div class="tile"><span class="icon-box">' + I(x[0], 20) + '</span><h4 class="h4">' + x[1] + '</h4><p>' + x[2] + '</p></div>'; }).join('') + '</div>';
    return { html: html, title: '权限管理' };
  });

  /* ==================== 安全审计 ==================== */
  reg('/admin/audit', function () {
    const s = st();
    const html = head('安全审计', '登录、管理操作、接口调用与异常事件') +
      A.kpiGrid([
        { label: '审计记录', value: String(s.auditLogs.length), foot: '示例记录', icon: 'list' },
        { label: '成功事件', value: String(s.auditLogs.filter(function (x) { return x.result === '成功'; }).length), foot: '正常操作', icon: 'checkCircle' },
        { label: '已拦截', value: String(s.auditLogs.filter(function (x) { return x.result !== '成功'; }).length), foot: '异常事件', icon: 'shield' },
        { label: 'Webhook 事件', value: String(s.webhookEvents.length), foot: '含验签失败', icon: 'webhook' }
      ]) +
      '<div class="panel"><div class="panel-body flush">' +
      A.toolbar({ placeholder: '搜索操作人、模块、动作或目标…', target: 'admin-audit-table', selects: [{ key: 'result', options: ['全部结果', '成功', '已拦截'] }] }) +
      A.table([
        { label: '时间', render: function (x) { return '<span class="small">' + esc(x.time) + '</span>'; } },
        { label: '操作人', key: 'actor' },
        { label: '模块', render: function (x) { return A.pill(x.module, 'blue'); } },
        { label: '操作', key: 'action' },
        { label: '目标对象', render: function (x) { return '<span class="code-line">' + esc(x.target) + '</span>'; } },
        { label: '来源 IP', key: 'ip' },
        { label: '结果', render: function (x) { return A.pill(x.result, x.result === '成功' ? 'green' : 'red'); } }
      ], s.auditLogs, { id: 'admin-audit-table', footer: '审计记录保留完整历史，支持按模块、操作人与结果检索' }) + '</div></div>' +
      '<div class="alert info mt24">' + I('info') + '<span>生产环境应记录登录、管理操作、接口调用与异常事件，接入 Loki / ELK 日志检索并设置告警；数据库定期备份并演练恢复。</span></div>';
    return { html: html, title: '安全审计' };
  });

  /* ==================== 交互 ==================== */
  act('toggle-user', function (el, d) {
    const u = st().users.find(function (x) { return x.id === d.id; }); if (!u) return;
    u.status = u.status === 1 ? 0 : 1; S.save();
    S.audit('用户管理', u.status === 1 ? '启用用户账户' : '停用用户账户', u.username);
    A.toast(u.realname + (u.status === 1 ? ' 已启用' : ' 已停用')); A.render();
  });
  act('user-detail', function (el, d) {
    const u = st().users.find(function (x) { return x.id === d.id; }); if (!u) return;
    const t = u.tenant_id ? st().tenants.find(function (x) { return x.id === u.tenant_id; }) : null;
    A.modal({ title: '用户详情 · ' + u.realname, okText: null, cancelText: '关闭', body: '<div class="kv-grid">' +
      [['用户 ID', u.id], ['用户名', u.username], ['姓名', u.realname], ['角色', u.role], ['手机号', u.phone], ['邮箱', u.email],
       ['关联企业', t ? t.name : '无'], ['账户状态', u.status === 1 ? '正常' : '已停用'], ['注册时间', u.created_at], ['最近登录', u.last_login]].map(function (x) {
        return '<div class="kv"><span>' + x[0] + '</span><b>' + esc(x[1]) + '</b></div>';
      }).join('') + '</div><div class="note-box mt16">账户停用、注销与权限变化需按同步策略通知已映射的外部业务系统。</div>' });
  });
  act('tenant-detail', function (el, d) {
    const t = st().tenants.find(function (x) { return x.id === d.id; }); if (!t) return;
    const members = st().memberships.filter(function (m) { return m.tenant_id === t.id; });
    const orders = st().orders.filter(function (o) { return o.tenant_id === t.id; });
    A.modal({ title: '企业详情 · ' + t.name, okText: null, cancelText: '关闭', wide: true, body: '<div class="kv-grid">' +
      [['企业 ID', t.id], ['客户类型', t.type], ['所属行业', t.industry], ['联系人', t.contact], ['联系电话', t.phone], ['创建日期', t.created_at]].map(function (x) {
        return '<div class="kv"><span>' + x[0] + '</span><b>' + esc(x[1]) + '</b></div>';
      }).join('') + '</div><h4 class="h4 mt24 mb8">企业成员</h4>' +
      A.table([{ label: '成员 ID', key: 'user_id' }, { label: '角色', render: function (m) { return A.pill(m.role, 'violet'); } }], members) +
      '<h4 class="h4 mt24 mb8">企业订单</h4>' + (orders.length ? A.table([
        { label: '订单编号', key: 'order_no' }, { label: '服务', key: 'item' }, { label: '金额', render: function (o) { return A.money(o.total_amount); } },
        { label: '状态', render: function (o) { return A.pill(o.status); } }
      ], orders) : '<div class="note-box">暂无企业订单记录</div>') });
  });
  function serviceForm(svc) {
    const cats = st().serviceCategories;
    const apps = st().integrationApps;
    return '<div class="form-grid">' +
      A.field('服务名称', 'name', svc ? svc.name : '', { required: true, full: true }) +
      A.field('业务分类', 'category_id', svc ? svc.category_id : cats[0].id, { type: 'select', options: cats.map(function (c) { return { value: c.id, label: c.name }; }) }) +
      A.field('接入方式', 'access_mode', svc ? svc.access_mode : 'API', { type: 'select', options: ['API', 'SSO', 'URL'] }) +
      A.field('智能体业务方向', 'track', svc ? svc.track : '', { type: 'select', full: true,
        options: [{ value: '', label: '常规智能体开发' }, { value: 'enterprise', label: 'AI企业应用' }] }) +
      A.field('计费方式', 'price_mode', svc ? svc.price_mode : '询价', { type: 'select', options: ['免费', '固定', '按量', '询价'] }) +
      A.field('价格说明', 'price', svc ? svc.price : '按项目报价', { placeholder: '如：¥6.8 / 卡时 起' }) +
      A.field('对接外部系统', 'integration_app_id', svc ? svc.integration_app_id : apps[0].id, { type: 'select', options: apps.map(function (a) { return { value: a.id, label: a.app_name }; }), full: true }) +
      A.field('服务说明', 'description', svc ? svc.description : '', { type: 'textarea', required: true, full: true }) +
      '</div><div class="note-box">新增或修改服务后需确认访问入口、订单 / 咨询流程与接入配置，再执行上架。</div>';
  }
  function bindServiceTrack() {
    const category = document.querySelector('#modal-root [name="category_id"]');
    const track = document.querySelector('#modal-root [name="track"]');
    function update() {
      const isAgent = category.value === 'c_03';
      track.closest('.field').hidden = !isAgent;
      track.disabled = !isAgent;
      if (!isAgent) track.value = '';
    }
    category.addEventListener('change', update);
    update();
  }
  function normalizeSvcForm() {
    const cats = st().serviceCategories, apps = st().integrationApps;
    const cid = A.formVal('category_id'), aid = A.formVal('integration_app_id');
    const categoryId = cats.some(function (c) { return c.id === cid; }) ? cid : cats[0].id;
    const track = categoryId === 'c_03' && A.formVal('track') === 'enterprise' ? 'enterprise' : '';
    return { category_id: categoryId, track: track,
      integration_app_id: apps.some(function (a) { return a.id === aid; }) ? aid : apps[0].id };
  }
  act('create-service', function () {
    A.modal({ title: '新增服务', wide: true, body: '<div class="alert info">' + I('info') + '<span>新业务通过服务目录与连接器接入，无需推翻门户架构。</span></div>' + serviceForm(null),
      okText: '创建服务', onOk: function () {
        if (!A.formVal('name') || !A.formVal('description')) { A.toast('请填写服务名称与说明', true); return false; }
        const ids = normalizeSvcForm();
        S.add('serviceCatalog', { id: A.uid('s'), category_id: ids.category_id, name: A.formVal('name'), description: A.formVal('description'),
          service_type: 'CUSTOM', integration_app_id: ids.integration_app_id, access_mode: A.formVal('access_mode'),
          price_mode: A.formVal('price_mode'), price: A.formVal('price') || '按项目报价', status: 0, tags: ['新增'], created_at: A.todayStr(),
          ...(ids.track ? { track: ids.track } : {}) });
        S.audit('产品/服务管理', '新增服务', A.formVal('name'));
        A.toast('服务已创建，默认为下架状态'); A.render();
      } });
    bindServiceTrack();
  });
  act('edit-service', function (el, d) {
    const s = st().serviceCatalog.find(function (x) { return x.id === d.id; }); if (!s) return;
    A.modal({ title: '编辑服务 · ' + s.name, wide: true, body: serviceForm(s), okText: '保存修改', onOk: function () {
      if (!A.formVal('name')) { A.toast('服务名称不能为空', true); return false; }
      const ids = normalizeSvcForm();
      s.name = A.formVal('name'); s.description = A.formVal('description'); s.category_id = ids.category_id;
      if (ids.track) s.track = ids.track;
      else delete s.track;
      s.integration_app_id = ids.integration_app_id; s.access_mode = A.formVal('access_mode');
      s.price_mode = A.formVal('price_mode'); s.price = A.formVal('price'); S.save();
      S.audit('产品/服务管理', '编辑服务', s.id);
      A.toast('服务信息已保存'); A.render();
    } });
    bindServiceTrack();
  });
  act('toggle-service', function (el, d) {
    const s = st().serviceCatalog.find(function (x) { return x.id === d.id; }); if (!s) return;
    s.status = s.status === 1 ? 0 : 1; S.save();
    S.audit('产品/服务管理', s.status === 1 ? '服务上架' : '服务下架', s.id + ' ' + s.name);
    A.toast(s.name + (s.status === 1 ? ' 已上架，前台可见' : ' 已下架')); A.render();
  });
  act('toggle-model', function (el, d) {
    const m = st().modelCatalog.find(function (x) { return x.id === d.id; }); if (!m) return;
    m.status = m.status === 1 ? 0 : 1; S.save();
    S.audit('大模型目录管理', m.status === 1 ? '模型上架' : '模型下架', m.name);
    A.toast(m.name + (m.status === 1 ? ' 已上架' : ' 已下架')); A.render();
  });
  act('edit-gpu', function (el, d) {
    const g = st().gpuProducts.find(function (x) { return x.id === d.id; }); if (!g) return;
    A.modal({ title: '编辑算力产品 · ' + g.name, body: '<div class="form-grid">' +
      A.field('按量小时价（元）', 'price_hour', g.price_hour, { type: 'number' }) +
      A.field('包日价（元/天）', 'price_day', g.price_day || 0, { type: 'number' }) +
      A.field('包周价（元/周）', 'price_week', g.price_week || 0, { type: 'number' }) +
      A.field('包月价（元/月）', 'price_month', g.price_month, { type: 'number' }) +
      A.field('可用卡数', 'stock', g.stock, { type: 'number' }) +
      A.field('可租状态', 'rent_status', g.rent_status, { type: 'select', options: ['可租', '需预约', '暂不可租'] }) +
      '</div>',
      okText: '保存', onOk: function () {
        return Promise.resolve(window.AIYC_API.nodes.updateAdminPricing(g.id, {
          price_hour: Number(A.formVal('price_hour')) || g.price_hour,
          price_day: Number(A.formVal('price_day')) || g.price_day,
          price_week: Number(A.formVal('price_week')) || g.price_week,
          price_month: Number(A.formVal('price_month')) || g.price_month,
          stock: Math.max(0, Number(A.formVal('stock')) || 0),
          rent_status: A.formVal('rent_status')
        })).then(function (res) {
          if (!res || !res.ok) { A.toast((res && res.error) || '更新失败', true); return false; }
          A.toast('算力产品定价与库存已同步更新'); A.render();
        });
      } });
  });
  act('toggle-gpu', function (el, d) {
    const g = st().gpuProducts.find(function (x) { return x.id === d.id; }); if (!g) return;
    const nextStatus = g.rent_status === '可租' ? '需预约' : '可租';
    Promise.resolve(window.AIYC_API.nodes.updateAdminPricing(g.id, { rent_status: nextStatus })).then(function (res) {
      if (!res || !res.ok) { A.toast((res && res.error) || '切换失败', true); return; }
      A.toast(g.name + ' 已切换为「' + nextStatus + '」'); A.render();
    });
  });
  act('order-review', function (el, d) {
    const o = st().orders.find(function (x) { return x.id === d.id; }); if (!o) return;
    A.modal({ title: '审核订单 · ' + o.order_no, body: '<div class="alert info">' + I('info') + '<span>审核通过后订单状态更新为「已确认」，并向用户发送通知。外部资源分配结果以 Webhook 回传为准。</span></div>' +
      '<div class="kv-grid">' + [['客户', o.user_name], ['服务', o.item], ['金额', A.money(o.total_amount)], ['当前状态', o.status]].map(function (x) {
        return '<div class="kv"><span>' + x[0] + '</span><b>' + esc(x[1]) + '</b></div>';
      }).join('') + '</div>', okText: '审核通过', onOk: function () {
        o.status = '已确认'; S.save();
        S.notify('订单已审核通过', '订单 ' + o.order_no + ' 已确认，可查看服务入口与后续状态。', '订单');
        S.audit('订单管理', '审核通过租赁申请', o.order_no);
        A.toast('订单 ' + o.order_no + ' 已审核通过'); A.render();
      } });
  });
  act('lead-detail', function (el, d) {
    const l = st().leads.find(function (x) { return x.id === d.id; }); if (!l) return;
    A.modal({ title: '商机详情 · ' + l.company, okText: null, cancelText: '关闭', body: '<div class="kv-grid">' +
      [['公司 / 机构', l.company], ['联系人', l.contact], ['联系电话', l.phone], ['业务方向', businessLabel(l.type, l.track)], ['预算范围', l.budget],
       ['跟进人', l.owner], ['当前状态', l.status], ['创建日期', l.created_at]].map(function (x) {
        return '<div class="kv"><span>' + x[0] + '</span><b>' + esc(x[1]) + '</b></div>';
      }).join('') + '</div><h4 class="h4 mt24 mb8">需求描述</h4><div class="note-box">' + esc(l.demand) + '</div>' });
  });
  act('lead-assign', function (el, d) {
    const l = st().leads.find(function (x) { return x.id === d.id; }); if (!l) return;
    A.modal({ title: '跟进商机 · ' + l.company, body: '<div class="form-grid">' +
      A.field('客户', 'company', l.company, { readonly: true, full: true }) +
      A.field('跟进人', 'owner', l.owner === '未分配' ? '商务 A' : l.owner, { type: 'select', options: ['商务 A', '商务 B', '商务 C', '未分配'] }) +
      A.field('跟进状态', 'status', l.status, { type: 'select', options: ['待联系', '跟进中', '已转化', '已关闭'] }) +
      A.field('跟进记录', 'note', '', { type: 'textarea', placeholder: '记录沟通要点与下一步计划…', full: true }) +
      '</div>', okText: '保存跟进', onOk: function () {
        l.owner = A.formVal('owner'); l.status = A.formVal('status'); S.save();
        S.audit('客户管理', '更新商机跟进', l.id + ' → ' + l.status);
        A.toast('跟进记录已保存'); A.render();
      } });
  });
  act('create-content', function () {
    A.modal({ title: '新增内容', body: '<div class="form-grid">' +
      A.field('标题', 'title', '', { required: true, full: true }) +
      A.field('类型', 'type', '新闻', { type: 'select', options: ['Banner', '新闻', '案例', '页面'] }) +
      A.field('展示位置', 'position', '首页', { type: 'select', options: ['首页首屏', '首页算力区', '关于我们', '页脚', '服务栏目'] }) +
      '</div>', okText: '创建草稿', onOk: function () {
        if (!A.formVal('title')) { A.toast('请填写内容标题', true); return false; }
        S.add('contents', { id: A.uid('ct'), type: A.formVal('type'), title: A.formVal('title'), position: A.formVal('position'),
          status: '草稿', updated_at: A.nowStr(), operator: '当前管理员（演示）' });
        S.audit('内容管理', '新增内容草稿', A.formVal('title'));
        A.toast('内容草稿已创建'); A.render();
      } });
  });
  act('toggle-content', function (el, d) {
    const c = st().contents.find(function (x) { return x.id === d.id; }); if (!c) return;
    c.status = c.status === '已发布' ? '草稿' : '已发布'; c.updated_at = A.nowStr(); S.save();
    S.audit('内容管理', c.status === '已发布' ? '发布内容' : '下架内容', c.title);
    A.toast(c.title + (c.status === '已发布' ? ' 已发布' : ' 已转为草稿')); A.render();
  });
  act('role-detail', function (el, d) {
    const r = st().roles.find(function (x) { return x.id === d.id; }); if (!r) return;
    A.modal({ title: '角色详情 · ' + r.name, okText: null, cancelText: '关闭', body: '<div class="kv-grid">' +
      [['角色编码', r.code], ['作用域', r.scope], ['用户数', String(r.users)], ['职责说明', r.desc]].map(function (x) {
        return '<div class="kv"><span>' + x[0] + '</span><b>' + esc(x[1]) + '</b></div>';
      }).join('') + '</div><div class="note-box mt16">生产环境按角色分配菜单与操作权限，管理后台启用 MFA 与 IP / 访问策略；密钥引用仅对超级管理员可见。</div>' });
  });
})();
