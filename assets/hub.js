/* 智算云创AICloud平台 · 统一业务接入中心 Integration Hub
   对应方案第 4 章 / 5.2 架构 / 7.1 API 设计 */
(function () {
  'use strict';
  const A = window.AIYC;
  const I = A.icon, esc = A.esc, reg = A.register, act = A.action, S = A.Store;
  const st = function () { return S.state; };
  const appName = function (id) { const a = st().integrationApps.find(function (x) { return x.id === id; }); return a ? a.app_name : '—'; };
  const APP_CATEGORIES = ['AI算力', 'AI大模型', 'AI智能体开发', '基础能力'];
  function healthPill(v) { return '<span class="health-dot ' + (v === 'healthy' ? '' : v === 'degraded' ? 'warn' : 'down') + '"></span> ' + A.pill(v === 'healthy' ? '健康' : v === 'degraded' ? '降级' : v === 'down' ? '不可用' : '未知', v === 'healthy' ? 'green' : v === 'degraded' ? 'orange' : v === 'down' ? 'red' : 'gray'); }

  function hubHead(title, desc, actions) {
    return A.pageHead(title, desc, actions) +
      '<div class="alert info">' + I('plug') + '<span><b>Integration Hub</b> · 门户与外部系统之间的连接层：系统登记、API 路由、OIDC/SSO、用户身份映射、Webhook 回调、请求日志与健康检查。生产环境操作需管理员权限与 MFA，本演示环境可直接体验配置流程。</span></div>';
  }

  /* ==================== 接入概览 ==================== */
  reg('/hub', function () {
    const s = st();
    const enabled = s.integrationApps.filter(function (a) { return a.enabled; }).length;
    const healthy = s.integrationApps.filter(function (a) { return a.enabled && a.health_status === 'healthy'; }).length;
    const modeCards = [
      ['code', 'REST API', '用户、订单、资源、状态和业务数据交互', '首选', 'green'],
      ['key', 'OIDC / SSO', '用户登录门户后访问外部系统', '推荐', 'blue'],
      ['external', '安全网页跳转', '外部系统尚未开放 API 或暂不支持 SSO', '首期可用', 'orange'],
      ['grid', 'iframe 嵌入', '外部页面明确允许安全嵌入时按需使用', '按需', 'gray']
    ];
    const arch = '<div class="panel"><div class="panel-head"><h4 class="h4">总体接入结构</h4><span class="small muted">方案 4.2</span></div><div class="panel-body">' +
      '<div class="grid g4" style="align-items:stretch">' +
      [['globe', '用户浏览器', 'PC / 手机浏览器'], ['layers', '智算云创AICloud门户', 'Next.js 前台 / 用户中心 / 后台'], ['plug', '统一业务接入中心', 'SSO · API 路由 · Webhook · 日志'], ['server', '门户后端', 'PostgreSQL / Redis / 对象存储']].map(function (x) {
        return '<div class="mini-card" style="text-align:center"><span class="icon-box grad" style="margin:0 auto 10px">' + I(x[0], 20) + '</span><div class="h4" style="font-size:13px">' + x[1] + '</div><div class="tiny muted mt6">' + x[2] + '</div></div>';
      }).join('') + '</div>' +
      '<div class="flow-line" style="margin:18px 0"></div>' +
      '<div class="grid g3">' + s.integrationApps.filter(function (a) { return a.category !== '基础能力'; }).map(function (a) {
        return '<div class="mini-card"><div class="row between"><div class="h4" style="font-size:13px">' + esc(a.app_name) + '</div>' + A.pill(a.enabled ? '启用' : '已停用', a.enabled ? 'green' : 'gray') + '</div>' +
          '<div class="small muted mt6">' + esc(a.mode) + '</div><div class="tiny muted mt6">' + esc(a.app_code) + ' · ' + esc(a.api_version) + '</div></div>';
      }).join('') + '</div>' +
      '<div class="note-box mt16">各业务系统独立部署、独立升级、独立管理自身业务数据。某个外部业务系统发生故障时，不能导致整个 智算云创AICloud门户不可访问。</div></div></div>';

    const html = hubHead('接入概览', '外部系统登记、API 网关、SSO、身份映射、Webhook 与健康状态', [
      '<button class="btn btn-outline btn-sm" data-action="health-check">' + I('refresh', 15) + '执行健康检查</button>',
      '<button class="btn btn-primary btn-sm" data-action="create-app">' + I('plus', 15) + '登记外部系统</button>'
    ]) +
      A.kpiGrid([
        { label: '已登记系统', value: String(s.integrationApps.length), foot: '含预留系统', icon: 'server' },
        { label: '已启用', value: String(enabled), foot: '可正常路由', icon: 'checkCircle' },
        { label: '健康系统', value: healthy + ' / ' + enabled, foot: '最近一次检查', icon: 'activity' },
        { label: '接入方式', value: '4', foot: 'API / SSO / 跳转 / iframe', icon: 'route' }
      ]) +
      '<div class="grid g2">' + arch +
      '<div class="panel"><div class="panel-head"><h4 class="h4">四种接入方式</h4></div><div class="panel-body">' +
      modeCards.map(function (x) {
        return '<div class="metric-row"><div class="row" style="gap:10px"><span class="icon-box sm">' + I(x[0], 17) + '</span><div><div class="h4" style="font-size:13px">' + x[1] + '</div><div class="tiny muted">' + x[2] + '</div></div></div>' + A.pill(x[3], x[4]) + '</div>';
      }).join('') +
      '<div class="alert warn mt16">' + I('alert') + '<span>iframe 需确认目标系统的 Content-Security-Policy、X-Frame-Options、Cookie 策略与第三方登录限制，<b>不得绕过外部系统安全设置</b>。</span></div>' +
      '<h4 class="h4 mt16 mb8">新业务接入流程</h4><div class="checklist">' +
      ['在后台创建业务目录', '登记外部业务系统', '配置 API 和认证信息', '配置用户权限及访问入口', '配置订单、申请或咨询流程', '完成接口联调和安全测试', '配置监控、告警和回调', '发布上线'].map(function (x, i) {
        return '<li>' + I('checkCircle', 15) + '<span>' + (i + 1) + '. ' + esc(x) + '</span></li>';
      }).join('') + '</div></div></div>' +
      '<div class="grid g2 mt24"><div class="panel"><div class="panel-head"><h4 class="h4">系统健康状态</h4><a class="small" style="color:var(--blue);font-weight:700" href="#/hub/health">全部日志</a></div><div class="panel-body flush">' +
      A.table([
        { label: '外部系统', render: function (a) { return '<div class="cell-main">' + esc(a.app_name) + '</div><div class="cell-sub">' + esc(a.app_code) + '</div>'; } },
        { label: '接入方式', render: function (a) { return '<span class="small">' + esc(a.mode) + '</span>'; } },
        { label: '启用', render: function (a) { return '<div class="toggle ' + (a.enabled ? 'on' : '') + '" data-action="toggle-app" data-id="' + a.id + '"></div>'; } },
        { label: '健康状态', render: function (a) { return healthPill(a.health_status); } },
        { label: '版本', key: 'version' }
      ], s.integrationApps, { id: 'hub-health-table' }) + '</div></div>' +
      '<div class="panel"><div class="panel-head"><h4 class="h4">最近 Webhook 回调</h4><a class="small" style="color:var(--blue);font-weight:700" href="#/hub/webhook">查看全部</a></div><div class="panel-body flush">' +
      A.table([
        { label: '事件', render: function (e) { return '<div class="cell-main">' + esc(e.event) + '</div><div class="cell-sub">' + esc(e.id) + '</div>'; } },
        { label: '来源', render: function (e) { return '<span class="small">' + esc(appName(e.app_id)) + '</span>'; } },
        { label: '验签', render: function (e) { return A.pill(e.signature); } },
        { label: '状态', render: function (e) { return A.pill(e.status); } },
        { label: '时间', key: 'time' }
      ], s.webhookEvents.slice(0, 5), { id: 'hub-recent-wh' }) + '</div></div></div>';
    return { html: html, title: '接入概览' };
  });

  /* ==================== 外部系统登记 ==================== */
  reg('/hub/apps', function () {
    const s = st();
    const appRows = s.integrationApps.map(function (app) {
      return { ...app, search_label: [app.app_name, app.app_code, app.owner, app.category].join(' ') };
    });
    const html = hubHead('外部系统登记', '系统名称、编码、域名、API 与 SSO 配置、健康检查与运行状态', [
      '<button class="btn btn-primary btn-sm" data-action="create-app">' + I('plus', 15) + '登记新系统</button>'
    ]) +
      '<div class="panel"><div class="panel-body flush">' +
      A.toolbar({ placeholder: '搜索系统名称、编码或负责人…', target: 'hub-app-table', selects: [{ key: 'cat', options: ['全部分类'].concat(APP_CATEGORIES) }],
        actions: [{ label: '导出登记清单', action: 'export-apps', icon: 'download' }] }) +
      A.table([
        { label: '系统名称 / 编码', key: 'search_label', render: function (a) { return '<div class="cell-main">' + esc(a.app_name) + '</div><div class="cell-sub">' + esc(a.app_code) + ' · ' + esc(a.category) + (a.track === 'enterprise' ? ' · AI企业应用' : '') + '</div>'; } },
        { label: '访问域名', render: function (a) { return '<span class="code-line">' + esc(a.domain) + '</span>'; } },
        { label: '接入方式', key: 'mode' },
        { label: '认证方式', key: 'auth_type' },
        { label: '健康', render: function (a) { return healthPill(a.health_status); } },
        { label: '启用', render: function (a) { return '<div class="toggle ' + (a.enabled ? 'on' : '') + '" data-action="toggle-app" data-id="' + a.id + '"></div>'; } },
        { label: '操作', width: '110px', render: function (a) {
          return '<div class="row-actions"><button class="icon-btn" title="查看登记详情" data-action="app-detail" data-id="' + a.id + '">' + I('eye', 15) + '</button></div>';
        } }
      ], appRows, { id: 'hub-app-table', footer: '生产密钥不明文存储或向普通管理员展示，建议使用云密钥管理服务或 Vault' }) + '</div></div>' +
      '<div class="grid g2 mt24"><div class="card card-pad"><h3 class="h3 mb16">登记字段规范（方案 4.5）</h3>' +
      '<div class="grid g2">' + [
        '系统名称、编码与业务分类', '系统负责人及技术联系人', '系统访问域名', 'API 基础地址及版本',
        'SSO 发行方、客户端与回调地址', '认证方式及授权范围', 'Webhook 回调地址', '密钥引用或密钥管理标识',
        '用户身份映射规则', '系统健康检查地址', '系统运行状态', '接入版本与维护期限'
      ].map(function (x) { return '<div class="small muted" style="padding:5px 0">' + I('check', 14) + ' ' + esc(x) + '</div>'; }).join('') + '</div></div>' +
      '<div class="card card-pad"><h3 class="h3 mb16">降级与隔离原则</h3>' +
      '<ul class="checklist">' + ['外部系统故障不能影响门户基本访问', '外部系统未开放 API 时采用人工审核与安全跳转', 'iframe 不绕过 CSP / X-Frame-Options 限制', '外部凭证加密保存、权限隔离、定期轮换', '启用 / 停用与版本变更需记录审计日志'].map(function (x) { return '<li>' + I('shieldCheck', 16) + '<span>' + esc(x) + '</span></li>'; }).join('') + '</ul>' +
      '<div class="note-box mt16">接入中心保存门户运营所需的数据。GPU 运行明细和应用系统的处理记录由对应外部系统保存。</div></div></div>';
    return { html: html, title: '外部系统登记' };
  });

  /* ==================== API 路由与网关 ==================== */
  reg('/hub/api', function () {
    const s = st();
    const apis = [
      ['/api/v1/auth/register', 'POST', '用户注册', '门户'],
      ['/api/v1/auth/login', 'POST', '登录', '门户'],
      ['/api/v1/users/me', 'GET', '查询用户信息', '门户'],
      ['/api/v1/services', 'GET', '查询服务目录', '门户'],
      ['/api/v1/models', 'GET', '查询大模型目录', '门户'],
      ['/api/v1/integrations', 'GET', '查询可访问业务系统', '门户'],
      ['/api/v1/orders', 'GET/POST', '订单查询和创建', '门户'],
      ['/api/v1/leads', 'POST', '提交商务需求', '门户'],
      ['/api/v1/payments', 'POST', '发起支付', '门户'],
      ['/api/v1/user/services', 'GET', '查询用户已授权服务', '门户'],
      ['/api/v1/sso/authorize', 'GET', '发起单点登录', 'SSO'],
      ['/api/v1/webhooks/{app}', 'POST', '接收外部业务回调', 'Webhook']
    ];
    const errs = [['参数错误', 'INVALID_PARAM', '400'], ['未登录', 'UNAUTHENTICATED', '401'], ['无权限', 'FORBIDDEN', '403'],
      ['资源不存在', 'NOT_FOUND', '404'], ['外部系统不可用', 'UPSTREAM_UNAVAILABLE', '502'], ['请求频率超限', 'RATE_LIMITED', '429'],
      ['业务状态不允许', 'INVALID_STATE', '409'], ['内部服务异常', 'INTERNAL_ERROR', '500']];
    const html = hubHead('API 路由与网关', '统一 /api/v1/ 前缀、认证、限流、日志与错误处理', [
      '<button class="btn btn-outline btn-sm" data-action="copy" data-text=\'{"code":"SUCCESS","message":"ok","request_id":"req_xxxxx","data":{}}\'>' + I('copy', 15) + '复制响应结构</button>'
    ]) +
      A.kpiGrid([
        { label: '门户 API', value: '12', foot: '方案 7.1 定义', icon: 'route' },
        { label: 'API 版本', value: 'v1', foot: '/api/v1/', icon: 'tag' },
        { label: '今日请求（示例）', value: '48,216', foot: '成功率 99.6%', icon: 'activity' },
        { label: '限流策略', value: '3 级', foot: '应用 / 用户 / 接口', icon: 'gauge' }
      ]) +
      '<div class="grid g2"><div class="panel"><div class="panel-head"><h4 class="h4">门户自身 API</h4></div><div class="panel-body flush">' +
      A.table([
        { label: '接口', render: function (x) { return '<span class="code-line">' + esc(x[0]) + '</span>'; } },
        { label: '方法', render: function (x) { return A.pill(x[1], x[1] === 'POST' ? 'orange' : 'blue'); } },
        { label: '功能', key: '2' },
        { label: '归属', render: function (x) { return A.pill(x[3], 'gray'); } }
      ], apis, { id: 'hub-api-table' }) + '</div></div>' +
      '<div class="grid" style="gap:20px"><div class="card card-pad"><h3 class="h3 mb16">接口技术规范</h3>' +
      '<div class="kv-grid">' + [
        ['传输协议', 'HTTPS'], ['API 风格', 'REST'], ['数据格式', 'JSON'], ['API 版本', '/api/v1/'],
        ['身份认证', 'OAuth 2.0 / OIDC'], ['单点登录', '授权码 + PKCE'], ['服务间认证', '客户端凭证 / 签名'],
        ['回调', 'HTTPS Webhook'], ['请求追踪', 'X-Request-ID'], ['限流', '应用 / 用户 / 接口']
      ].map(function (x) { return '<div class="kv"><span>' + x[0] + '</span><b>' + esc(x[1]) + '</b></div>'; }).join('') + '</div></div>' +
      '<div class="card card-pad"><h3 class="h3 mb16">统一响应结构</h3>' +
      '<div class="code-line" style="padding:14px;line-height:1.9">{\n  "code": "SUCCESS",\n  "message": "ok",\n  "request_id": "req_xxxxx",\n  "data": {}\n}</div>' +
      '<div class="note-box mt16">订单创建、支付回调和外部资源分配应支持幂等处理，避免重复创建订单或重复扣款。</div></div></div></div>' +
      '<div class="grid g2 mt24"><div class="panel"><div class="panel-head"><h4 class="h4">统一错误码</h4></div><div class="panel-body flush">' +
      A.table([
        { label: '场景', key: '0' }, { label: '错误码', render: function (x) { return '<span class="code-line">' + esc(x[1]) + '</span>'; } },
        { label: 'HTTP', render: function (x) { return A.pill(x[2], 'gray'); } }
      ], errs, { id: 'hub-err-table' }) + '</div></div>' +
      '<div class="panel"><div class="panel-head"><h4 class="h4">最近请求日志</h4><a class="small" style="color:var(--blue);font-weight:700" href="#/hub/health">全部日志</a></div><div class="panel-body flush">' +
      A.table([
        { label: 'Request-ID', render: function (x) { return '<span class="code-line">' + esc(x.id) + '</span>'; } },
        { label: '方法与路径', render: function (x) { return '<div class="cell-main">' + esc(x.method) + ' ' + esc(x.path) + '</div>'; } },
        { label: '状态', render: function (x) { return A.pill(String(x.status), x.status < 400 ? 'green' : 'red'); } },
        { label: '耗时', key: 'latency' }
      ], s.apiLogs.slice(0, 6), { id: 'hub-api-log' }) + '</div></div></div>';
    return { html: html, title: 'API 路由与网关' };
  });

  /* ==================== SSO / OIDC 配置 ==================== */
  reg('/hub/sso', function () {
    const s = st();
    const html = hubHead('SSO / OIDC 配置', 'OIDC 授权码模式优先使用 PKCE，短时有效授权码或令牌', [
      '<button class="btn btn-outline btn-sm" data-action="sso-flow">' + I('route', 15) + '查看授权流程</button>'
    ]) +
      A.kpiGrid([
        { label: 'SSO 客户端', value: String(s.ssoClients.length), foot: '含未启用', icon: 'key' },
        { label: '已启用', value: String(s.ssoClients.filter(function (x) { return x.status === '启用'; }).length), foot: '完成联调', icon: 'checkCircle' },
        { label: '授权模式', value: 'PKCE', foot: '授权码模式', icon: 'shield' },
        { label: '令牌有效期', value: '5 分钟', foot: '短时授权码', icon: 'clock' }
      ]) +
      '<div class="panel"><div class="panel-head"><h4 class="h4">单点登录客户端</h4></div><div class="panel-body flush">' +
      A.table([
        { label: 'Client ID', render: function (x) { return '<div class="cell-main">' + esc(x.client_id) + '</div><div class="cell-sub">' + esc(appName(x.app_id)) + '</div>'; } },
        { label: '发行方', render: function (x) { return '<span class="code-line">' + esc(x.issuer) + '</span>'; } },
        { label: '授权模式', render: function (x) { return A.pill(x.grant, x.grant === '未配置' ? 'gray' : 'blue'); } },
        { label: '回调地址', render: function (x) { return '<span class="small">' + esc(x.redirect) + '</span>'; } },
        { label: 'Scope', key: 'scope' },
        { label: '状态', render: function (x) { return A.pill(x.status); } }
      ], s.ssoClients, { id: 'hub-sso-table' }) + '</div></div>' +
      '<div class="grid g2 mt24"><div class="card card-pad"><h3 class="h3 mb16">身份衔接规则</h3>' +
      '<ul class="checklist">' + ['智算云创AICloud作为主账户系统，外部系统不得覆盖门户主账户身份', '每个业务系统只获得授权范围内的用户信息', '用户停用、注销和权限变化应定义同步策略', 'SSO 使用短时有效授权码或令牌', '不得通过 URL 传递明文密码或长期访问令牌', '外部系统无法支持 SSO 时，先采用独立账户和安全跳转'].map(function (x) { return '<li>' + I('check', 16) + '<span>' + esc(x) + '</span></li>'; }).join('') + '</ul></div>' +
      '<div class="card card-pad"><h3 class="h3 mb16">OIDC 授权码流程（PKCE）</h3>' +
      '<div class="timeline">' + [
        ['user', '用户登录门户', '门户完成身份认证并建立会话'],
        ['key', '门户生成 code_verifier / challenge', '发起 /api/v1/sso/authorize'],
        ['external', '外部系统回调验证', '校验 state、PKCE challenge 与短时授权码'],
        ['link', '建立身份映射', '门户 user.id → external_user_id'],
        ['shieldCheck', '签发访问令牌', '按授权范围访问，记录审计与请求日志']
      ].map(function (x) {
        return '<div class="timeline-item"><div class="timeline-dot">' + I(x[0], 15) + '</div><div class="timeline-body"><div class="h4" style="font-size:13.5px">' + x[1] + '</div><div class="small muted">' + x[2] + '</div></div></div>';
      }).join('') + '</div></div></div>';
    return { html: html, title: 'SSO / OIDC 配置' };
  });

  /* ==================== 外部身份映射 ==================== */
  reg('/hub/identity', function () {
    const s = st();
    const html = hubHead('外部身份映射', '门户统一用户 ID 与各业务系统外部 ID 的关联关系', [
      '<button class="btn btn-outline btn-sm" data-action="idmap-rules">' + I('book', 15) + '映射规则</button>'
    ]) +
      '<div class="alert info">' + I('info') + '<span><b>主账户原则</b> · 智算云创AICloud作为主账户系统。每个外部业务系统维护自己的外部用户 ID，通过映射表关联门户用户；外部系统不得覆盖门户主账户身份。</span></div>' +
      A.kpiGrid([
        { label: '映射记录', value: String(s.externalIdMap.length), foot: '示例数据', icon: 'link' },
        { label: '关联门户用户', value: String(new Set(s.externalIdMap.map(function (x) { return x.user_id; })).size), foot: '唯一 user_id', icon: 'users' },
        { label: '关联外部系统', value: String(new Set(s.externalIdMap.map(function (x) { return x.app_id; })).size), foot: '已建立映射', icon: 'server' },
        { label: '待建立映射', value: '2', foot: '安全跳转系统', icon: 'clock' }
      ]) +
      '<div class="panel"><div class="panel-body flush">' +
      A.toolbar({ placeholder: '搜索门户用户、系统或外部 ID…', target: 'hub-idmap-table' }) +
      A.table([
        { label: '门户用户', render: function (x) { return '<div class="cell-main">' + esc(x.user_name) + '</div><div class="cell-sub">' + esc(x.user_id) + '</div>'; } },
        { label: '外部系统', render: function (x) { return '<div class="cell-main">' + esc(x.app_name) + '</div><div class="cell-sub">' + esc(x.app_id) + '</div>'; } },
        { label: '外部用户 ID', render: function (x) { return '<span class="code-line">' + esc(x.external_id) + '</span>'; } },
        { label: '状态', render: function (x) { return A.pill(x.status); } },
        { label: '创建时间', key: 'created_at' },
        { label: '操作', width: '100px', render: function (x) { return '<div class="row-actions"><button class="icon-btn" data-action="idmap-detail" data-id="' + x.id + '" title="详情">' + I('eye', 15) + '</button></div>'; } }
      ], s.externalIdMap, { id: 'hub-idmap-table', footer: '映射表关键字段建立唯一约束与索引' }) + '</div></div>' +
      '<div class="grid g2 mt24"><div class="card card-pad"><h3 class="h3 mb16">映射示例（方案 4.6）</h3>' +
      '<div class="table-wrap"><table class="data"><thead><tr><th>门户用户</th><th>外部系统</th><th>外部用户 ID</th></tr></thead><tbody>' +
      [['用户A', 'GPU 租赁系统', 'gpu_user_001'], ['用户A', '智能体业务系统', 'agent_user_009'], ['用户A', 'AI企业应用系统', 'applications_user_005']].map(function (x) {
        return '<tr><td>' + esc(x[0]) + '</td><td>' + esc(x[1]) + '</td><td><span class="code-line">' + esc(x[2]) + '</span></td></tr>';
      }).join('') + '</tbody></table></div></div>' +
      '<div class="card card-pad"><h3 class="h3 mb16">同步与安全策略</h3>' +
      '<ul class="checklist">' + ['用户停用、注销与权限变化定义同步策略并触发审计', '外部系统按最小授权范围获取用户信息', 'SSO 使用短时有效授权码或令牌', '不得通过 URL 传递明文密码或长期访问令牌', '企业数据按租户隔离，映射关系按租户校验'].map(function (x) { return '<li>' + I('shieldCheck', 16) + '<span>' + esc(x) + '</span></li>'; }).join('') + '</ul></div></div>';
    return { html: html, title: '外部身份映射' };
  });

  /* ==================== Webhook 回调 ==================== */
  reg('/hub/webhook', function () {
    const s = st();
    const html = hubHead('Webhook 回调', '外部业务状态回传、验签、防重放与幂等处理', [
      '<button class="btn btn-primary btn-sm" data-action="simulate-webhook">' + I('send', 15) + '模拟一次回调</button>'
    ]) +
      A.kpiGrid([
        { label: '回调事件', value: String(s.webhookEvents.length), foot: '示例记录', icon: 'webhook' },
        { label: '已处理', value: String(s.webhookEvents.filter(function (x) { return x.status === '已处理'; }).length), foot: '成功更新业务状态', icon: 'checkCircle' },
        { label: '验签失败', value: String(s.webhookEvents.filter(function (x) { return x.signature !== '已验证'; }).length), foot: '已丢弃并告警', icon: 'alert' },
        { label: '待重试', value: String(s.webhookEvents.filter(function (x) { return x.status === '待重试'; }).length), foot: '指数退避重试', icon: 'refresh' }
      ]) +
      '<div class="panel"><div class="panel-body flush">' +
      A.toolbar({ placeholder: '搜索事件 ID、类型或订单号…', target: 'hub-wh-table', selects: [{ key: 'status', options: ['全部状态', '已处理', '待重试', '已丢弃'] }] }) +
      A.table([
        { label: '事件 ID', render: function (x) { return '<div class="cell-main">' + esc(x.id) + '</div><div class="cell-sub">' + esc(x.time) + '</div>'; } },
        { label: '事件类型', render: function (x) { return '<span class="code-line">' + esc(x.event) + '</span>'; } },
        { label: '来源系统', render: function (x) { return '<span class="small">' + esc(appName(x.app_id)) + '</span>'; } },
        { label: '关联订单', key: 'order_no' },
        { label: '验签', render: function (x) { return A.pill(x.signature); } },
        { label: '重试', key: 'retry' },
        { label: '状态', render: function (x) { return A.pill(x.status); } },
        { label: '操作', width: '120px', render: function (x) {
          return '<div class="row-actions"><button class="icon-btn" data-action="wh-detail" data-id="' + x.id + '" title="查看载荷">' + I('eye', 15) + '</button>' +
            (x.status === '待重试' ? '<button class="icon-btn" data-action="retry-wh" data-id="' + x.id + '" title="重试">' + I('refresh', 15) + '</button>' : '') + '</div>';
        } }
      ], s.webhookEvents, { id: 'hub-wh-table', footer: '回调地址格式 /api/v1/webhooks/{app}' }) + '</div></div>' +
      '<div class="grid g2 mt24"><div class="card card-pad"><h3 class="h3 mb16">回调安全要求</h3>' +
      '<ul class="checklist">' + ['HTTPS Webhook 回调，验证签名与时间戳', '防重放：nonce 与事件 ID 幂等去重', '外部资源分配与订单更新支持幂等处理', '失败事件按退避策略重试并告警', '异常事件记入安全审计日志'].map(function (x) { return '<li>' + I('shieldCheck', 16) + '<span>' + esc(x) + '</span></li>'; }).join('') + '</ul>' +
      '<div class="note-box mt16">Webhook 验签失败或超时的事件应隔离处理，不得阻塞门户主流程；外部系统故障不能影响门户基本访问。</div></div>' +
      '<div class="card card-pad"><h3 class="h3 mb16">GPU 租赁状态同步链路</h3>' +
      '<div class="timeline">' + [
        ['send', '门户创建申请 / 订单', '生成幂等订单编号'],
        ['plug', '接入中心调用 GPU 系统接口', '如已具备 API'],
        ['server', 'GPU 系统审核并分配资源', '外部系统自行管理实例'],
        ['webhook', 'Webhook 回传 gpu.order.allocated', '验签后更新订单状态'],
        ['bell', '门户更新订单并通知用户', '用户通过 SSO 进入算力系统']
      ].map(function (x) {
        return '<div class="timeline-item"><div class="timeline-dot">' + I(x[0], 15) + '</div><div class="timeline-body"><div class="h4" style="font-size:13.5px">' + x[1] + '</div><div class="small muted">' + x[2] + '</div></div></div>';
      }).join('') + '</div></div></div>';
    return { html: html, title: 'Webhook 回调' };
  });

  /* ==================== 凭证与密钥 ==================== */
  reg('/hub/secrets', function () {
    const s = st();
    const html = hubHead('凭证与密钥', '外部 API 凭证仅保存加密密文或密钥引用，权限隔离、定期轮换', [
      '<button class="btn btn-outline btn-sm" data-action="secret-policy">' + I('shield', 15) + '密钥管理策略</button>'
    ]) +
      '<div class="alert warn">' + I('alert') + '<span><b>安全基线</b> · 后台不应保存或展示第三方系统的明文管理员密码。生产密钥建议使用云密钥管理服务或 Vault 类系统；本页面仅展示密钥引用与元数据。</span></div>' +
      A.kpiGrid([
        { label: '凭证引用', value: String(s.integrationCredentials.length), foot: '无明文存储', icon: 'lock' },
        { label: '有效', value: String(s.integrationCredentials.filter(function (x) { return x.status === '有效'; }).length), foot: '正常轮换周期内', icon: 'checkCircle' },
        { label: '即将轮换', value: String(s.integrationCredentials.filter(function (x) { return x.status === '即将轮换'; }).length), foot: '需安排轮换', icon: 'clock' },
        { label: '未启用', value: String(s.integrationCredentials.filter(function (x) { return x.status === '未启用'; }).length), foot: '随系统停用', icon: 'x' }
      ]) +
      '<div class="panel"><div class="panel-body flush">' +
      A.table([
        { label: '关联系统', render: function (x) { return '<div class="cell-main">' + esc(appName(x.app_id)) + '</div><div class="cell-sub">' + esc(x.id) + '</div>'; } },
        { label: '凭证类型', render: function (x) { return A.pill(x.type, 'blue'); } },
        { label: '密钥引用', render: function (x) { return '<span class="code-line">' + esc(x.ref) + '</span>'; } },
        { label: '授权范围', render: function (x) { return '<span class="small">' + esc(x.scope) + '</span>'; } },
        { label: '最近轮换', key: 'rotated_at' },
        { label: '状态', render: function (x) { return A.pill(x.status); } },
        { label: '操作', width: '100px', render: function (x) {
          return '<div class="row-actions"><button class="btn btn-outline btn-sm" data-action="rotate-secret" data-id="' + x.id + '">轮换</button></div>';
        } }
      ], s.integrationCredentials, { id: 'hub-secret-table', footer: '生产环境密钥访问需记录审计日志并按服务账号最小化授权' }) + '</div></div>' +
      '<div class="grid g2 mt24"><div class="card card-pad"><h3 class="h3 mb16">密钥管理要求</h3>' +
      '<ul class="checklist">' + ['外部 API 密钥加密保存，不落明文', '密钥引用与普通管理员权限隔离', '定期轮换并建立轮换台账与告警', '服务间认证使用客户端凭证或签名机制', '数据库访问权限按服务账号最小化授权', '密钥访问、轮换与异常事件纳入安全审计'].map(function (x) { return '<li>' + I('check', 16) + '<span>' + esc(x) + '</span></li>'; }).join('') + '</ul></div>' +
      '<div class="card card-pad"><h3 class="h3 mb16">最小权限示例</h3>' +
      '<div class="kv-grid">' + [['AI大模型', 'model:read model:invoke'], ['AI算力', 'gpu:order gpu:query'], ['AI企业应用', 'applications:use applications:callback'], ['支付网关', 'payment:create payment:refund']].map(function (x) {
        return '<div class="kv"><span>' + x[0] + '</span><b><span class="code-line">' + esc(x[1]) + '</span></b></div>';
      }).join('') + '</div><div class="note-box mt16">每个外部业务系统只获得授权范围内的用户信息与接口权限，超出范围的调用由网关拦截并记录。</div></div></div>';
    return { html: html, title: '凭证与密钥' };
  });

  /* ==================== 健康检查与日志 ==================== */
  reg('/hub/health', function () {
    const s = st();
    const html = hubHead('健康检查与日志', '外部系统健康状态、API 调用日志与异常事件', [
      '<button class="btn btn-primary btn-sm" data-action="health-check">' + I('refresh', 15) + '重新检查全部系统</button>'
    ]) +
      A.kpiGrid([
        { label: '健康', value: String(s.integrationApps.filter(function (a) { return a.enabled && a.health_status === 'healthy'; }).length), foot: '已启用系统', icon: 'checkCircle' },
        { label: '降级', value: String(s.integrationApps.filter(function (a) { return a.health_status === 'degraded'; }).length), foot: '需关注', icon: 'alert' },
        { label: '不可用 / 未知', value: String(s.integrationApps.filter(function (a) { return a.health_status === 'down' || a.health_status === 'unknown'; }).length), foot: '含停用预留系统', icon: 'x' },
        { label: '今日 API 请求', value: '48,216', foot: '成功率 99.6%', icon: 'activity' }
      ]) +
      '<div class="grid g2"><div class="panel"><div class="panel-head"><h4 class="h4">系统健康状态</h4><span class="small muted">最近检查：' + esc(A.nowStr().slice(0, 16)) + '（演示）</span></div><div class="panel-body flush">' +
      A.table([
        { label: '外部系统', render: function (a) { return '<div class="cell-main">' + esc(a.app_name) + '</div><div class="cell-sub">' + esc(a.app_code) + '</div>'; } },
        { label: '健康检查地址', render: function (a) { return '<span class="code-line">' + esc(a.health_url || '未配置') + '</span>'; } },
        { label: '状态', render: function (a) { return healthPill(a.health_status); } },
        { label: '维护期限', key: 'maintain_until' },
        { label: '操作', width: '90px', render: function (a) { return '<div class="row-actions"><button class="btn btn-outline btn-sm" data-action="check-one" data-id="' + a.id + '">检查</button></div>'; } }
      ], s.integrationApps, { id: 'hub-health-full' }) + '</div></div>' +
      '<div class="panel"><div class="panel-head"><h4 class="h4">降级与故障处理</h4></div><div class="panel-body">' +
      '<ul class="checklist">' + ['外部系统故障时门户基本访问不受影响', '健康检查失败触发告警与运营通知', '未开放 API 的系统按人工审核与安全跳转降级', 'iframe 嵌入需尊重目标系统安全策略', '故障恢复后重新同步状态并记录审计'].map(function (x) { return '<li>' + I('check', 16) + '<span>' + esc(x) + '</span></li>'; }).join('') + '</ul>' +
      '<div class="alert warn mt16">' + I('alert') + '<span>支付网关（预留）当前不可用，但不影响门户浏览、注册登录与服务申请流程。</span></div></div></div></div>' +
      '<div class="panel mt24"><div class="panel-head"><h4 class="h4">API 请求日志（X-Request-ID 全链路追踪）</h4><a class="small" style="color:var(--blue);font-weight:700" href="#/admin/audit">安全审计</a></div><div class="panel-body flush">' +
      A.toolbar({ placeholder: '搜索 Request-ID、路径或状态…', target: 'hub-req-table' }) +
      A.table([
        { label: 'Request-ID', render: function (x) { return '<span class="code-line">' + esc(x.id) + '</span>'; } },
        { label: '时间', key: 'time' },
        { label: '方法', render: function (x) { return A.pill(x.method, x.method === 'POST' ? 'orange' : 'blue'); } },
        { label: '请求路径', render: function (x) { return '<span class="code-line">' + esc(x.path) + '</span>'; } },
        { label: '来源应用', render: function (x) { return A.pill(x.app, 'gray'); } },
        { label: '状态', render: function (x) { return A.pill(String(x.status), x.status < 400 ? 'green' : 'red'); } },
        { label: '耗时', key: 'latency' },
        { label: '来源 IP', key: 'ip' }
      ], s.apiLogs, { id: 'hub-req-table', footer: '日志检索与审计由 Loki / ELK 类系统在生产环境承载' }) + '</div></div>';
    return { html: html, title: '健康检查与日志' };
  });

  /* ==================== 交互 ==================== */
  act('toggle-app', function (el, d) {
    const a = st().integrationApps.find(function (x) { return x.id === d.id; }); if (!a) return;
    a.enabled = !a.enabled; S.save();
    S.audit('外部接入管理', a.enabled ? '启用外部系统' : '停用外部系统', a.app_code);
    A.toast(a.app_name + (a.enabled ? ' 已启用' : ' 已停用'));
    A.render();
  });
  act('app-detail', function (el, d) {
    const a = st().integrationApps.find(function (x) { return x.id === d.id; }); if (!a) return;
    const rows = [
      ['系统名称', a.app_name], ['系统编码', a.app_code], ['业务分类', a.category + (a.track === 'enterprise' ? ' · AI企业应用' : '')], ['系统负责人', a.owner],
      ['技术联系人', a.tech_contact], ['访问域名', a.domain], ['API 基础地址', a.base_url || '未开放'],
      ['API 版本', a.api_version], ['认证方式', a.auth_type], ['接入方式', a.mode],
      ['SSO 发行方', a.sso_issuer || '未配置'], ['SSO 客户端', a.sso_client || '未配置'],
      ['SSO 回调地址', a.sso_callback || '未配置'], ['Webhook 回调', a.webhook || '未配置'],
      ['密钥引用', a.secret_ref], ['身份映射规则', a.id_rule], ['健康检查地址', a.health_url || '未配置'],
      ['运行状态', a.enabled ? '启用' : '停用'], ['健康状态', a.health_status], ['接入版本', a.version], ['维护期限', a.maintain_until]
    ];
    A.modal({ title: '外部系统登记详情 · ' + a.app_name, wide: true, okText: null, cancelText: '关闭',
      body: '<div class="kv-grid">' + rows.map(function (x) { return '<div class="kv"><span>' + x[0] + '</span><b>' + esc(x[1]) + '</b></div>'; }).join('') + '</div>' +
        '<div class="alert warn mt16">' + I('alert') + '<span>生产密钥不明文存储或向普通管理员展示；建议使用云密钥管理服务或 Vault 类密钥管理系统。</span></div>' });
  });
  act('create-app', function () {
    const modes = ['REST API + OIDC', 'REST API + SSO', 'REST API + Webhook', '安全网页跳转', 'iframe 嵌入（需确认 CSP）'];
    const body = '<div class="alert info">' + I('info') + '<span>按方案 4.5 登记字段建单；密钥仅登记引用标识，不录入明文。</span></div><div class="form-grid">' +
      A.field('系统名称', 'app_name', '', { required: true, placeholder: '如：AI 大模型服务系统' }) +
      A.field('系统编码', 'app_code', '', { required: true, placeholder: '如：MODEL-SVC' }) +
      A.field('业务分类', 'category', APP_CATEGORIES[0], { type: 'select', options: APP_CATEGORIES }) +
      A.field('系统负责人', 'owner', '', { required: true, placeholder: '团队或负责人' }) +
      A.field('智能体业务方向', 'track', '', { type: 'select', full: true,
        options: [{ value: '', label: '常规智能体开发' }, { value: 'enterprise', label: 'AI企业应用' }] }) +
      A.field('技术联系人', 'tech_contact', '', { placeholder: '姓名 / 邮箱' }) +
      A.field('访问域名', 'domain', '', { placeholder: 'xxx.example.com' }) +
      A.field('API 基础地址', 'base_url', '', { placeholder: 'https://api.xxx.example.com' }) +
      A.field('API 版本', 'api_version', 'v1', { placeholder: 'v1' }) +
      A.field('认证方式', 'auth_type', 'OAuth 2.0 客户端凭证', { type: 'select', options: ['OAuth 2.0 客户端凭证', 'OAuth 2.0 + 请求签名', '独立账户', '待确认'] }) +
      A.field('接入方式', 'mode', modes[0], { type: 'select', options: modes }) +
      A.field('健康检查地址', 'health_url', '/healthz', { placeholder: '/healthz' }) +
      A.field('密钥管理引用', 'secret_ref', 'KMS://aiyc/prod/new-app', { placeholder: '仅填引用，不填明文' }) +
      A.field('Webhook 回调地址', 'webhook', '', { placeholder: 'https://www.example.com/api/v1/webhooks/{app}', full: true }) +
      '</div><div class="note-box">登记后需完成接口联调、安全测试、监控告警与回调配置，方可发布上线。</div>';
    A.modal({ title: '登记外部业务系统', wide: true, body: body, okText: '提交登记', onOk: function () {
      const n = A.formVal('app_name'), c = A.formVal('app_code');
      if (!n || !c) { A.toast('请填写系统名称与系统编码', true); return false; }
      if (st().integrationApps.some(function (x) { return x.app_code === c; })) { A.toast('系统编码已存在', true); return false; }
      const category = A.formVal('category');
      const isEnterprise = category === 'AI智能体开发' && A.formVal('track') === 'enterprise';
      S.add('integrationApps', {
        id: A.uid('app'), app_code: c.toUpperCase(), app_name: n, category: category,
        ...(isEnterprise ? { track: 'enterprise' } : {}),
        owner: A.formVal('owner') || '待指定', tech_contact: A.formVal('tech_contact') || '待指定',
        domain: A.formVal('domain') || '待确认', base_url: A.formVal('base_url'), api_version: A.formVal('api_version') || 'v1',
        auth_type: A.formVal('auth_type'), sso_issuer: '', sso_client: '', sso_callback: '',
        webhook: A.formVal('webhook'), secret_ref: A.formVal('secret_ref') || '不保存', id_rule: '待建立映射',
        health_url: A.formVal('health_url'), health_status: 'unknown', enabled: false, version: '0.1.0',
        maintain_until: '待评估', mode: A.formVal('mode')
      });
      S.audit('外部接入管理', '登记外部系统', c);
      A.toast('外部系统已登记，默认停用，待联调后启用');
      A.go('#/hub/apps');
    } });
    const categoryField = document.querySelector('#modal-root [name="category"]');
    const trackField = document.querySelector('#modal-root [name="track"]');
    function updateTrackField() {
      const isAgent = categoryField.value === 'AI智能体开发';
      trackField.closest('.field').hidden = !isAgent;
      trackField.disabled = !isAgent;
      if (!isAgent) trackField.value = '';
    }
    categoryField.addEventListener('change', updateTrackField);
    updateTrackField();
  });
  act('health-check', function () {
    S.audit('健康检查', '执行全量健康检查', 'Integration Hub');
    A.toast('已发起全量健康检查（演示）'); A.render();
  });
  act('check-one', function (el, d) {
    const a = st().integrationApps.find(function (x) { return x.id === d.id; }); if (!a) return;
    S.audit('健康检查', '检查外部系统', a.app_code);
    A.toast(a.app_name + '：' + (a.health_status === 'healthy' ? '健康' : a.health_status === 'degraded' ? '降级可用' : '不可用 / 未知'));
  });
  act('simulate-webhook', function () {
    const id = 'EVT-' + A.uid('').slice(1, 10).toUpperCase();
    S.add('webhookEvents', { id: id, app_id: 'app_gpu', event: 'gpu.order.allocated', order_no: 'AYC' + A.todayStr().replace(/-/g, '') + '0001',
      payload: '{"instance":"gpu-ins-new","status":"allocated"}', signature: '已验证', retry: 0, status: '已处理', time: A.nowStr() });
    S.audit('Webhook', '模拟接收外部回调', id);
    A.toast('已模拟一次 GPU 订单分配回调'); A.render();
  });
  act('wh-detail', function (el, d) {
    const e = st().webhookEvents.find(function (x) { return x.id === d.id; }); if (!e) return;
    A.modal({ title: 'Webhook 事件详情 · ' + e.id, okText: null, cancelText: '关闭',
      body: '<div class="kv-grid">' + [['事件 ID', e.id], ['事件类型', e.event], ['来源系统', appName(e.app_id)], ['关联订单', e.order_no],
        ['验签结果', e.signature], ['重试次数', String(e.retry)], ['处理状态', e.status], ['接收时间', e.time]].map(function (x) {
        return '<div class="kv"><span>' + x[0] + '</span><b>' + esc(x[1]) + '</b></div>';
      }).join('') + '</div><h4 class="h4 mt24 mb8">Payload（JSON）</h4><div class="code-line" style="padding:14px">' + esc(e.payload) + '</div>' +
        '<div class="note-box mt16">回调需验证签名、时间戳并做防重放；事件 ID 作为幂等键，避免重复更新订单或扣款。</div>' });
  });
  act('retry-wh', function (el, d) {
    const e = st().webhookEvents.find(function (x) { return x.id === d.id; }); if (!e) return;
    e.status = '已处理'; e.retry = e.retry + 1; S.save();
    S.audit('Webhook', '重试回调事件', e.id);
    A.toast('事件已重试并处理成功'); A.render();
  });
  act('rotate-secret', function (el, d) {
    const c = st().integrationCredentials.find(function (x) { return x.id === d.id; }); if (!c) return;
    A.modal({ title: '轮换凭证引用', body: '<div class="alert warn">' + I('alert') + '<span>生产环境应通过云密钥管理服务执行轮换，门户仅更新引用与轮换台账，不接触明文密钥。演示环境仅记录轮换时间。</span></div>' +
      '<div class="kv-grid">' + [['关联系统', appName(c.app_id)], ['凭证类型', c.type], ['密钥引用', c.ref], ['当前状态', c.status]].map(function (x) {
        return '<div class="kv"><span>' + x[0] + '</span><b>' + esc(x[1]) + '</b></div>';
      }).join('') + '</div>', okText: '确认轮换', onOk: function () {
        c.rotated_at = A.todayStr(); c.status = '有效'; S.save();
        S.audit('密钥管理', '轮换凭证引用', c.ref);
        A.toast('凭证引用已轮换并记录审计'); A.render();
      } });
  });
  act('secret-policy', function () {
    A.modal({ title: '密钥管理策略', okText: null, cancelText: '关闭', body: '<ul class="checklist">' +
      ['外部 API 密钥加密保存，不落明文', '后台不展示第三方系统明文管理员密码', '使用云密钥管理服务或 Vault 类系统', '按服务账号最小化授权并权限隔离', '定期轮换，建立台账与到期告警', '密钥访问与轮换纳入安全审计'].map(function (x) { return '<li>' + I('check', 16) + '<span>' + esc(x) + '</span></li>'; }).join('') + '</ul>' });
  });
  act('idmap-rules', function () {
    A.modal({ title: '用户身份映射规则', okText: null, cancelText: '关闭', body: '<ul class="checklist">' +
      ['外部系统不得覆盖门户主账户身份', '每个业务系统只获得授权范围内的用户信息', '用户停用、注销和权限变化应定义同步策略', 'SSO 使用短时有效授权码或令牌', '不得通过 URL 传递明文密码或长期访问令牌', '外部系统无法支持 SSO 时，可先采用独立账户和安全跳转'].map(function (x) { return '<li>' + I('check', 16) + '<span>' + esc(x) + '</span></li>'; }).join('') + '</ul>' });
  });
  act('idmap-detail', function (el, d) {
    const m = st().externalIdMap.find(function (x) { return x.id === d.id; }); if (!m) return;
    A.modal({ title: '身份映射详情', okText: null, cancelText: '关闭', body: '<div class="kv-grid">' +
      [['门户用户', m.user_name], ['门户用户 ID', m.user_id], ['外部系统', m.app_name], ['外部系统 ID', m.app_id], ['外部用户 ID', m.external_id], ['状态', m.status], ['建立时间', m.created_at]].map(function (x) {
        return '<div class="kv"><span>' + x[0] + '</span><b>' + esc(x[1]) + '</b></div>';
      }).join('') + '</div>' });
  });
  act('sso-flow', function () {
    A.modal({ title: 'OIDC 授权码流程（PKCE）', okText: null, cancelText: '关闭', wide: true, body: '<div class="timeline">' +
      [['user', '用户登录门户并建立会话'], ['key', '门户生成 code_verifier 与 code_challenge'], ['external', '跳转 /api/v1/sso/authorize 并携带 state'], ['link', '外部系统校验授权码与 PKCE challenge'], ['shieldCheck', '按 scope 签发令牌并记录审计']].map(function (x) {
        return '<div class="timeline-item"><div class="timeline-dot">' + I(x[0], 15) + '</div><div class="timeline-body"><div class="h4" style="font-size:13.5px">' + x[1] + '</div></div></div>';
      }).join('') + '</div><div class="note-box mt16">不得通过 URL 传递明文密码或长期访问令牌；授权码短时有效，令牌按最小授权范围签发。</div>' });
  });
  act('export-apps', function () { A.toast('登记清单导出在生产环境由后台接口生成（演示环境不产生文件）'); });
  window.AIYC_HUB = { healthPill: healthPill, appName: appName };
})();
