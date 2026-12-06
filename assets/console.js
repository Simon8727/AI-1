/* 智算云创AICloud平台 · 用户中心
   对应方案 3.3 用户中心 8 个页面 */
(function () {
  'use strict';
  const A = window.AIYC;
  const I = A.icon, esc = A.esc, reg = A.register, act = A.action, S = A.Store;
  const st = function () { return S.state; };
  const me = function () { return S.me(); };

  function guard() {
    if (me()) return null;
    return '<div class="card card-pad" style="max-width:560px;margin:40px auto;text-align:center">' +
      '<div class="icon-box grad" style="margin:0 auto 16px;width:52px;height:52px">' + I('lock', 25) + '</div>' +
      '<h2 class="h3">请先登录用户中心</h2><p class="muted mt10 mb24">查看已授权服务、订单、项目与账户信息需要登录。演示账号 demo / demo123456。</p>' +
      '<a class="btn btn-primary" href="#/login">前往登录</a> <a class="btn btn-outline" href="#/">返回首页</a></div>';
  }
  function mine(collection) {
    const u = me(); if (!u) return [];
    return st()[collection].filter(function (x) { return x.user_id === u.id; });
  }
  function head(title, desc, actions) { return A.pageHead(title, desc, actions); }

  /* ---------------- 控制台总览（BuddyGPU 风格自助云算力首页） ---------------- */
  reg('/console', function () {
    const g = guard(); if (g) return { html: g, title: '控制台总览' };
    const u = me();
    const w = S.wallet(u.id);
    const insts = mine('gpuInstances');
    const running = insts.filter(function (x) { return x.status === '运行中' || x.status === '无卡模式' || x.status === '启动中'; });
    const activeCards = insts.filter(function (x) { return x.status === '运行中'; }).reduce(function (a, b) { return a + (b.gpu_count || 1); }, 0);
    const myImgs = (st().gpuImages || []).filter(function (x) { return x.imgType === '03' && (!x.owner_id || x.owner_id === u.id); });
    const txs = (st().walletTransactions || []).filter(function (x) { return x.user_id === u.id; });
    const hotApps = (st().gpuImages || []).filter(function (x) { return x.imgType === '02'; }).slice(0, 4);

    const kpis = [
      { label: '账户可用余额', value: A.money(w.balance), foot: '累计充值 ' + A.money(w.total_recharged), icon: 'wallet', delta: '实时可用', up: true },
      { label: '运行中 GPU 实例', value: running.length + ' / ' + insts.length, foot: '占用 ' + activeCards + ' 张 GPU 卡', icon: 'server' },
      { label: '我的私有镜像', value: String(myImgs.length), foot: '支持一键复现部署', icon: 'layers' },
      { label: '累计算力消费', value: A.money(w.total_spent), foot: '含按量与包期账单', icon: 'receipt' }
    ];

    const html = head('控制台总览', '自助式 GPU 云算力管理、钱包余额、活跃实例与一键部署镜像', [
      '<button type="button" class="btn btn-outline btn-sm" data-action="open-recharge">' + I('wallet', 15) + '在线充值</button>',
      '<a class="btn btn-primary btn-sm" href="#/console/create">' + I('zap', 15) + '创建 GPU 实例</a>'
    ]) +
      '<div class="card card-pad mb24" style="background:var(--grad-soft)">' +
      '<div class="row between wrap"><div class="row" style="gap:14px"><span class="avatar lg">' + esc(u.realname.slice(0, 1)) + '</span>' +
      '<div><div class="h3">' + esc(u.realname) + ' · 自助算力工作台</div><div class="small muted mt6">' + esc(u.role) + ' · ' + esc(u.username) + ' · 支持按量计费 / 包日 / 包周 / 包月 · 秒级开机</div></div></div>' +
      '<div class="row wrap" style="gap:8px">' +
        '<a class="btn btn-soft btn-sm" href="#/console/instances">' + I('server', 14) + '管理实例 (' + insts.length + ')</a>' +
        '<a class="btn btn-soft btn-sm" href="#/console/images">' + I('layers', 14) + '镜像中心</a>' +
        '<a class="btn btn-outline btn-sm" href="#/console/billing">' + I('wallet', 14) + '费用账单</a>' +
      '</div></div></div>' +
      A.kpiGrid(kpis) +

      '<div class="grid g2">' +
        '<div class="panel"><div class="panel-head"><h4 class="h4">我的 GPU 容器实例</h4><a class="small" style="color:var(--blue);font-weight:700" href="#/console/instances">全部实例</a></div>' +
        '<div class="panel-body">' + (insts.length ? insts.slice(0, 4).map(function (ins) {
          const online = ins.status === '运行中' || ins.status === '无卡模式';
          return '<div class="metric-row"><div><div class="row" style="gap:8px"><span class="status-dot ' + (ins.status === '运行中' ? 'running' : ins.status === '无卡模式' ? 'nogpu' : 'stopped') + '"></span>' +
            '<b style="font-size:13.5px">' + esc(ins.name) + '</b> ' + A.pill(ins.billing_label) + '</div>' +
            '<div class="tiny muted mt6">' + esc(ins.gpu_name) + ' × ' + ins.gpu_count + ' · ' + esc(ins.image_name) + '</div></div>' +
            '<div class="row" style="gap:6px">' +
              (online
                ? '<button type="button" class="btn btn-soft btn-sm" data-action="inst-terminal" data-id="' + ins.id + '">终端</button>' +
                  '<button type="button" class="btn btn-outline btn-sm" data-action="inst-stop" data-id="' + ins.id + '">关机</button>'
                : '<button type="button" class="btn btn-primary btn-sm" data-action="inst-start" data-id="' + ins.id + '">开机</button>') +
            '</div></div>';
        }).join('') : A.empty('暂无容器实例')) + '</div></div>' +

        '<div class="panel"><div class="panel-head"><h4 class="h4">最近钱包收支</h4><a class="small" style="color:var(--blue);font-weight:700" href="#/console/billing">账单明细</a></div>' +
        '<div class="panel-body">' + (txs.length ? txs.slice(0, 4).map(function (x) {
          return '<div class="metric-row"><div><div class="h4" style="font-size:13px">' + esc(x.title) + '</div><div class="tiny muted">' + esc(x.created_at) + ' · ' + esc(x.channel) + '</div></div>' +
            '<div style="text-align:right"><div class="h4 num" style="font-size:13.5px;color:' + (x.amount >= 0 ? 'var(--green)' : 'var(--ink)') + '">' + (x.amount >= 0 ? '+' : '') + A.money(x.amount) + '</div>' +
            '<div class="tiny muted num">余额 ' + A.money(x.balance_after) + '</div></div></div>';
        }).join('') : A.empty('暂无流水')) + '</div></div>' +
      '</div>' +

      '<div class="panel mt24"><div class="panel-head"><h4 class="h4">一键部署热门应用镜像</h4><a class="small" style="color:var(--blue);font-weight:700" href="#/console/images">浏览全部镜像</a></div>' +
      '<div class="panel-body"><div class="grid g4">' + hotApps.map(function (im) {
        return '<a class="mini-card" href="#/console/create?img=' + encodeURIComponent(im.id) + '&imgType=' + encodeURIComponent(im.imgType) + '" style="display:flex;flex-direction:column;justify-content:space-between;gap:10px">' +
          '<div><div class="row between">' + A.pill('CUDA ' + im.cuda, 'blue') + '<span class="tiny muted">' + im.size_gb + 'GB</span></div>' +
          '<div class="h4 mt10" style="font-size:13.5px">' + esc(im.name) + '</div>' +
          '<div class="tiny muted mt6">' + esc((im.ports || []).slice(0, 2).join(' · ')) + '</div></div>' +
          '<span class="small" style="color:var(--blue);font-weight:750">预选此镜像创建实例 →</span></a>';
      }).join('') + '</div></div></div>';
    return { html: html, title: '控制台总览' };
  });

  /* ---------------- 我的大模型服务 ---------------- */
  reg('/console/models', function () {
    const g = guard(); if (g) return { html: g, title: '我的大模型服务' };
    const list = mine('userServices').filter(function (x) { return x.category === 'AI大模型'; });
    const html = head('我的大模型服务', '模型访问权限、服务说明与访问入口') +
      '<div class="alert info">' + I('info') + '<span>门户作为主账户系统，通过外部身份映射表关联各业务系统；每个业务系统只获得授权范围内的用户信息。密钥仅展示掩码引用，不展示明文。</span></div>' +
      A.kpiGrid([
        { label: '已授权大模型服务', value: String(list.length), foot: '当前生效', icon: 'cube' },
        { label: '接入方式', value: 'REST API', foot: 'OAuth 2.0 / OIDC', icon: 'plug' },
        { label: '本月调用（示例）', value: '18,240', foot: '由模型系统统计', icon: 'activity' },
        { label: '配额告警', value: '1', foot: '达到 82% 触发', icon: 'bell' }
      ]) +
      '<div class="panel"><div class="panel-head"><h4 class="h4">授权服务列表</h4><a class="btn btn-soft btn-sm" href="#/models">申请更多大模型服务</a></div><div class="panel-body flush">' +
      A.table([
        { label: '服务名称', render: function (x) { return '<div class="cell-main">' + esc(x.name) + '</div><div class="cell-sub">' + esc(x.category) + '</div>'; } },
        { label: '接入方式', render: function (x) { return A.pill(x.access_mode); } },
        { label: '密钥引用', render: function (x) { return '<span class="code-line">' + esc(x.key_ref) + '</span>'; } },
        { label: '生效日期', key: 'since' },
        { label: '到期日期', key: 'expire' },
        { label: '状态', render: function (x) { return A.pill(x.status); } },
        { label: '操作', width: '150px', render: function (x) {
          return '<div class="row-actions"><button class="btn btn-soft btn-sm" data-action="access" data-id="' + x.app_id + '" data-name="' + esc(x.name) + '">访问入口</button></div>';
        } }
      ], list, { id: 'my-model-table', footer: '服务授权由后台「产品/服务管理」与接入中心共同维护' }) + '</div></div>' +
      '<div class="grid g2 mt24"><div class="card card-pad"><h3 class="h3 mb16">接入规范摘要</h3><ul class="checklist">' +
      ['HTTPS 全站加密，REST / JSON，统一 /api/v1/ 前缀', 'OAuth 2.0 / OpenID Connect 身份认证', 'X-Request-ID 请求追踪，统一错误码结构', '按应用、用户、接口三级限流与日志审计'].map(function (x) { return '<li>' + I('check', 16) + '<span>' + esc(x) + '</span></li>'; }).join('') + '</ul></div>' +
      '<div class="card card-pad"><h3 class="h3 mb16">配额与用量说明</h3>' +
      '<div class="metric-row"><span>本月调用量（示例）</span><b>18,240 次</b></div><div class="metric-row"><span>资源包剩余</span><b>18%</b></div>' +
      '<div class="mt10"><div class="row between small muted mb8"><span>配额使用进度</span><span>82%</span></div><div class="progress"><i style="width:82%"></i></div></div>' +
      '<div class="note-box mt16">实际用量、配额与账单由大模型服务系统管理；门户仅展示授权状态与接入入口，不复制外部系统全部运行数据。</div></div></div>';
    return { html: html, title: '我的大模型服务' };
  });

  /* /console/gpu 已由 gpu-console.js 升级为完整「容器实例」页面 */

  /* ---------------- 我的业务项目 ---------------- */
  reg('/console/projects', function () {
    const g = guard(); if (g) return { html: g, title: '我的业务项目' };
    const list = mine('projects');
    const html = head('我的业务项目', '智能体开发与短剧项目的申请、进度或外部项目入口', [
      '<button class="btn btn-primary btn-sm" data-action="consult" data-type="AI智能体开发">' + I('plus', 15) + '提交新需求</button>'
    ]) +
      '<div class="alert info">' + I('info') + '<span>项目实际执行由独立开发团队或外部项目系统完成；门户记录需求、跟进与入口，项目进度以外部系统同步或商务反馈为准。</span></div>' +
      '<div class="grid g3">' + list.map(function (p) {
        return '<div class="card card-pad"><div class="row between">' + A.pill(p.type, 'blue') + A.pill(p.status) + '</div>' +
          '<h3 class="h3 mt16">' + esc(p.name) + '</h3><div class="small muted mt6">创建于 ' + esc(p.created_at) + ' · 对接人 ' + esc(p.owner) + '</div>' +
          '<div class="mt24"><div class="row between small mb8"><span class="muted">当前阶段：' + esc(p.stage) + '</span><b>' + p.progress + '%</b></div>' +
          '<div class="progress"><i style="width:' + p.progress + '%"></i></div></div>' +
          '<div class="row between mt24"><button class="btn btn-outline btn-sm" data-action="project-detail" data-id="' + p.id + '">查看详情</button>' +
          '<button class="btn btn-soft btn-sm" data-action="access" data-id="' + p.app_id + '" data-name="' + esc(p.name) + '">项目入口</button></div></div>';
      }).join('') + '</div>' +
      '<div class="panel mt24"><div class="panel-head"><h4 class="h4">项目服务流程</h4></div><div class="panel-body"><div class="step-grid">' +
      [['需求提交', '门户收集场景、数据与集成要求'], ['需求评估', '商务与技术团队评估范围'], ['方案与报价', '明确交付物、周期与合同'], ['开发与验收', '外部项目系统执行并反馈进度']].map(function (x, i) {
        return '<div class="step"><div class="step-no">' + (i + 1) + '</div><h4 class="h4">' + x[0] + '</h4><p>' + x[1] + '</p></div>';
      }).join('') + '</div></div></div>';
    return { html: html, title: '我的业务项目' };
  });

  /* ---------------- 我的订单 ---------------- */
  reg('/console/orders', function () {
    const g = guard(); if (g) return { html: g, title: '我的订单' };
    const list = mine('orders');
    const html = head('我的订单', '订单、支付状态、合同与发票入口（按业务需要）') +
      A.kpiGrid([
        { label: '全部订单', value: String(list.length), foot: '门户侧记录', icon: 'receipt' },
        { label: '待支付', value: String(list.filter(function (x) { return x.payment_status === '待支付'; }).length), foot: '需完成支付', icon: 'wallet' },
        { label: '进行中', value: String(list.filter(function (x) { return x.status === '进行中'; }).length), foot: '交付或租赁中', icon: 'clock' },
        { label: '累计金额', value: A.money(list.reduce(function (a, b) { return a + (Number(b.total_amount) || 0); }, 0)), foot: '含已取消订单', icon: 'card' }
      ]) +
      '<div class="panel"><div class="panel-body flush">' +
      A.toolbar({ placeholder: '搜索订单号、服务或状态…', target: 'my-order-table', selects: [{ key: 'status', options: ['全部状态', '已确认', '进行中', '待审核', '已完成', '已取消'] }] }) +
      A.table([
        { label: '订单编号', render: function (x) { return '<div class="cell-main">' + esc(x.order_no) + '</div><div class="cell-sub">' + esc(x.created_at) + '</div>'; } },
        { label: '商品 / 服务', render: function (x) { return '<div class="cell-main">' + esc(x.item) + '</div><div class="cell-sub">' + esc(x.category) + ' · ' + esc(x.source) + '</div>'; } },
        { label: '金额', render: function (x) { return '<b>' + A.money(x.total_amount) + '</b>'; } },
        { label: '订单状态', render: function (x) { return A.pill(x.status); } },
        { label: '支付状态', render: function (x) { return A.pill(x.payment_status); } },
        { label: '操作', width: '190px', render: function (x) {
          return '<div class="row-actions"><button class="btn btn-outline btn-sm" data-action="order-detail" data-id="' + x.id + '">详情</button>' +
            (x.payment_status === '待支付' ? '<button class="btn btn-soft btn-sm" data-action="pay-order" data-id="' + x.id + '">发起支付</button>' : '') + '</div>';
        } }
      ], list, { id: 'my-order-table', footer: '订单、支付流水采用不可随意修改的账务记录策略' }) + '</div></div>' +
      '<div class="alert info mt24">' + I('info') + '<span>订单创建、支付回调与外部资源分配需支持幂等处理，避免重复创建订单或重复扣款；支付、退款、账务和合同由对应业务规则管理。</span></div>';
    return { html: html, title: '我的订单' };
  });

  /* ---------------- 我的账户 ---------------- */
  reg('/console/profile', function () {
    const g = guard(); if (g) return { html: g, title: '我的账户' };
    const u = me();
    const tenant = u.tenant_id ? st().tenants.find(function (t) { return t.id === u.tenant_id; }) : null;
    const html = head('我的账户', '个人资料、企业资料与联系方式') +
      '<div class="grid g2"><div class="panel"><div class="panel-head"><h4 class="h4">基本资料</h4>' + A.pill(u.status === 1 ? '正常' : '已停用') + '</div>' +
      '<div class="panel-body"><div class="row mb24" style="gap:14px"><span class="avatar lg">' + esc(u.realname.slice(0, 1)) + '</span><div><div class="h3">' + esc(u.realname) + '</div><div class="small muted">' + esc(u.role) + ' · 账户 ID ' + esc(u.id) + '</div></div></div>' +
      '<div class="form-grid">' +
      A.field('用户名', 'username', u.username, { readonly: true }) +
      A.field('姓名 / 联系人', 'realname', u.realname, { required: true }) +
      A.field('手机号', 'phone', u.phone, { required: true }) +
      A.field('邮箱', 'email', u.email, { type: 'email' }) +
      A.field('账户类型', 'role', u.role, { readonly: true }) +
      A.field('注册时间', 'created_at', u.created_at, { readonly: true }) +
      '</div><button class="btn btn-primary" data-action="save-profile">' + I('save', 16) + '保存资料</button></div></div>' +
      '<div class="grid" style="gap:20px"><div class="card card-pad"><h3 class="h3 mb16">企业资料</h3>' +
      (tenant ? '<div class="kv-grid">' + [['企业名称', tenant.name], ['客户类型', tenant.type], ['所属行业', tenant.industry], ['联系人', tenant.contact], ['联系电话', tenant.phone], ['创建日期', tenant.created_at]].map(function (x) {
        return '<div class="kv"><span>' + x[0] + '</span><b>' + esc(x[1]) + '</b></div>';
      }).join('') + '</div>' : '<div class="empty" style="padding:24px 10px">' + I('building2', 34) + '<div>当前为个人账户</div><div class="small muted mt6">如需开通企业账户与成员管理，请提交商务咨询</div>' +
        '<button class="btn btn-outline btn-sm mt16" data-action="consult" data-type="综合咨询">申请企业账户</button></div>') +
      '</div><div class="card card-pad"><h3 class="h3 mb16">数据与账户权益</h3>' +
      '<ul class="checklist">' + ['用户注销、数据导出和删除流程应有明确策略', '企业数据按租户隔离规则访问', '用户停用、注销与权限变化同步至外部系统', '个人信息处理遵循隐私政策与最小必要原则'].map(function (x) { return '<li>' + I('shieldCheck', 16) + '<span>' + esc(x) + '</span></li>'; }).join('') + '</ul></div></div></div>';
    return { html: html, title: '我的账户' };
  });

  /* ---------------- 我的消息 ---------------- */
  reg('/console/messages', function () {
    const g = guard(); if (g) return { html: g, title: '我的消息' };
    const list = mine('messages');
    const unread = list.filter(function (m) { return !m.read; }).length;
    const html = head('我的消息', '订单、服务到期、审核与系统通知', [
      '<button class="btn btn-outline btn-sm" data-action="mark-all-read">' + I('checkCircle', 15) + '全部标为已读</button>'
    ]) +
      '<div class="panel"><div class="panel-head"><h4 class="h4">消息列表</h4>' + A.pill('未读 ' + unread, unread ? 'orange' : 'green') + '</div><div class="panel-body">' +
      (list.length ? '<div class="timeline">' + list.map(function (m) {
        return '<div class="timeline-item"><div class="timeline-dot' + (m.read ? ' is-read' : '') + '">' + I(m.type === '订单' ? 'receipt' : m.type === '到期' ? 'clock' : m.type === '服务' ? 'package' : 'bell', 15) + '</div>' +
          '<div class="timeline-body"><div class="row between wrap"><div><span class="h4" style="font-size:13.5px">' + esc(m.title) + '</span> ' + (m.read ? '' : A.pill('未读', 'orange')) + '</div>' +
          '<span class="tiny muted">' + esc(m.time) + '</span></div><p class="small muted mt6">' + esc(m.body) + '</p>' +
          (m.read ? '' : '<button class="btn btn-ghost btn-sm mt6" style="padding-left:0" data-action="mark-read" data-id="' + m.id + '">标为已读</button>') + '</div></div>';
      }).join('') + '</div>' : A.empty('暂无消息')) + '</div></div>';
    return { html: html, title: '我的消息' };
  });

  /* ---------------- 安全中心 ---------------- */
  reg('/console/security', function () {
    const g = guard(); if (g) return { html: g, title: '安全中心' };
    const u = me();
    const html = head('安全中心', '密码、登录设备、MFA 与账户安全设置') +
      '<div class="grid g2"><div class="panel"><div class="panel-head"><h4 class="h4">修改密码</h4></div><div class="panel-body">' +
      '<div class="form-grid">' +
      A.field('当前密码', 'oldPwd', '', { type: 'password', placeholder: '演示环境可留空', full: true }) +
      A.field('新密码', 'newPwd', '', { type: 'password', placeholder: '至少 8 位，含字母与数字', full: true }) +
      A.field('确认新密码', 'newPwd2', '', { type: 'password', full: true }) +
      '</div><button class="btn btn-primary" data-action="change-password">' + I('lock', 16) + '更新密码</button>' +
      '<div class="note-box mt16">生产环境用户密码采用安全哈希算法保存，后台不保存明文密码；本原型为演示环境，不执行真实密码校验。</div></div></div>' +
      '<div class="grid" style="gap:20px"><div class="card card-pad"><h3 class="h3 mb16">多因素认证（MFA）</h3>' +
      '<div class="metric-row"><div><div class="h4" style="font-size:13px">短信验证码登录</div><div class="small muted">建议管理员账户强制启用</div></div>' +
      '<div class="toggle on" data-action="toggle-mfa" data-key="sms"></div></div>' +
      '<div class="metric-row"><div><div class="h4" style="font-size:13px">设备绑定与异地提醒</div><div class="small muted">异常登录时发送通知</div></div>' +
      '<div class="toggle on" data-action="toggle-mfa" data-key="device"></div></div>' +
      '<div class="metric-row"><div><div class="h4" style="font-size:13px">管理后台 MFA 强制策略</div><div class="small muted">仅对管理员账户生效</div></div>' +
      '<div class="toggle" data-action="toggle-mfa" data-key="admin"></div></div></div>' +
      '<div class="card card-pad"><h3 class="h3 mb16">最近登录与设备</h3>' +
      '<div class="kv-grid">' + [['当前会话', 'Chrome / Windows'], ['登录时间', u.last_login], ['IP 地址', '116.22.**.**'], ['会话状态', '有效']].map(function (x) {
        return '<div class="kv"><span>' + x[0] + '</span><b>' + esc(x[1]) + '</b></div>';
      }).join('') + '</div><div class="note-box mt16">生产环境应记录登录设备、会话与审计事件；管理后台增加 MFA 与 IP / 访问策略。</div></div></div></div>' +
      '<div class="panel mt24"><div class="panel-head"><h4 class="h4">账户安全建议</h4></div><div class="panel-body"><div class="grid g3">' +
      [['key', '定期更换密码', '建议每 90 天更新一次登录密码'], ['fingerprint', '启用 MFA', '为账户增加第二重身份验证'], ['shield', '检查授权范围', '定期核对已授权的外部业务系统']].map(function (x) {
        return '<div class="mini-card"><span class="icon-box sm">' + I(x[0], 17) + '</span><div class="h4 mt10" style="font-size:13px">' + x[1] + '</div><div class="small muted">' + x[2] + '</div></div>';
      }).join('') + '</div></div></div>';
    return { html: html, title: '安全中心' };
  });

  /* ---------------- 交互 ---------------- */
  act('mark-read', function (el, d) {
    const m = st().messages.find(function (x) { return x.id === d.id; });
    if (m) { m.read = true; S.save(); A.render(); A.toast('已标为已读'); }
  });
  act('mark-all-read', function () {
    mine('messages').forEach(function (m) { m.read = true; }); S.save(); A.render(); A.toast('全部消息已标为已读');
  });
  act('save-profile', function () {
    const u = me();
    const q = function (n) { const e = document.querySelector('[name="' + n + '"]'); return e ? e.value.trim() : ''; };
    if (!q('realname') || !q('phone')) { A.toast('姓名与手机号不能为空', true); return; }
    u.realname = q('realname'); u.phone = q('phone'); u.email = q('email'); S.save();
    S.audit('用户中心', '更新个人资料', u.id);
    A.toast('资料已保存'); A.render();
  });
  act('change-password', function () {
    const q = function (n) { const e = document.querySelector('[name="' + n + '"]'); return e ? e.value.trim() : ''; };
    if (q('newPwd').length < 8) { A.toast('新密码至少需要 8 位', true); return; }
    if (q('newPwd') !== q('newPwd2')) { A.toast('两次输入的新密码不一致', true); return; }
    me().password_hash = q('newPwd'); S.save();
    S.audit('安全中心', '修改密码', me().id);
    A.toast('密码已更新（演示环境）'); A.render();
  });
  act('toggle-mfa', function (el) { el.classList.toggle('on'); A.toast(el.classList.contains('on') ? '已启用该安全策略' : '已关闭该安全策略（演示）'); });
  act('order-detail', function (el, d) {
    const o = st().orders.find(function (x) { return x.id === d.id; }); if (!o) return;
    const pay = st().paymentTransactions.filter(function (p) { return p.order_no === o.order_no; });
    const body = '<div class="kv-grid">' + [
      ['订单编号', o.order_no], ['商品 / 服务', o.item], ['业务分类', o.category], ['订单金额', A.money(o.total_amount)],
      ['订单状态', o.status], ['支付状态', o.payment_status], ['创建时间', o.created_at], ['来源', o.source]
    ].map(function (x) { return '<div class="kv"><span>' + x[0] + '</span><b>' + esc(x[1]) + '</b></div>'; }).join('') + '</div>' +
      '<h4 class="h4 mt24 mb8">支付流水</h4>' + (pay.length ? A.table([
        { label: '流水号', key: 'id' }, { label: '渠道', key: 'channel' }, { label: '金额', render: function (p) { return A.money(p.amount); } },
        { label: '状态', render: function (p) { return A.pill(p.status); } }, { label: '幂等键', render: function (p) { return '<span class="code-line">' + esc(p.idempotency_key) + '</span>'; } }
      ], pay) : '<div class="note-box">暂无支付流水。订单创建与支付回调支持幂等处理，避免重复扣款。</div>') +
      '<div class="note-box mt16">合同 / 发票入口按业务需要开放；订单、支付流水采用不可随意修改的账务记录策略。</div>';
    A.modal({ title: '订单详情 · ' + o.order_no, wide: true, body: body, okText: null, cancelText: '关闭' });
  });
  act('pay-order', function (el, d) {
    const o = st().orders.find(function (x) { return x.id === d.id; }); if (!o) return;
    A.modal({ title: '发起支付', body: '<div class="alert warn">' + I('alert') + '<span>演示环境不接入真实支付通道。生产环境应通过支付网关发起支付，验证回调签名并做幂等处理，避免重复扣款。</span></div>' +
      '<div class="kv-grid">' + [['订单编号', o.order_no], ['应付金额', A.money(o.total_amount)], ['支付渠道', '在线支付（示例）'], ['幂等键', 'idem_' + o.order_no.slice(-8)]].map(function (x) {
        return '<div class="kv"><span>' + x[0] + '</span><b>' + esc(x[1]) + '</b></div>';
      }).join('') + '</div>', okText: '模拟支付成功', onOk: function () {
        o.payment_status = '已支付'; if (o.status === '待审核') o.status = '已确认';
        S.add('paymentTransactions', { id: A.uid('p'), order_no: o.order_no, channel: '在线支付（示例）', amount: o.total_amount, status: '成功', idempotency_key: 'idem_' + o.order_no.slice(-8), created_at: A.nowStr() });
        S.notify('支付成功', '订单 ' + o.order_no + ' 已支付，可在「我的订单」查看详情。', '订单');
        S.audit('订单', '模拟支付成功', o.order_no);
        S.save(); A.toast('支付成功（演示）'); A.render();
      } });
  });
  act('project-detail', function (el, d) {
    const p = st().projects.find(function (x) { return x.id === d.id; }); if (!p) return;
    const a = st().integrationApps.find(function (x) { return x.id === p.app_id; });
    A.modal({ title: '项目详情 · ' + p.name, body: '<div class="kv-grid">' + [
      ['项目类型', p.type], ['当前阶段', p.stage], ['进度', p.progress + '%'], ['项目状态', p.status],
      ['创建日期', p.created_at], ['对接人', p.owner], ['外部系统', a ? a.app_name : '—'], ['接入方式', a ? a.mode : '—']
    ].map(function (x) { return '<div class="kv"><span>' + x[0] + '</span><b>' + esc(x[1]) + '</b></div>'; }).join('') + '</div>' +
      '<div class="note-box mt16">项目进度以外部项目系统同步或商务反馈为准；门户不复制外部项目系统的全部运行数据。</div>',
      okText: null, cancelText: '关闭' });
  });
})();
