/* 智算云创AICloud平台 · 核心框架
   hash 路由 / 演示状态持久化 / 通用组件 / 事件委托 */
(function () {
  'use strict';

  /* ---------------- 图标库（内联 SVG，无外部依赖） ---------------- */
  const P = {
    mouse: '<rect x="5" y="1.6" width="14" height="20.8" rx="7"/><path d="M12 6v4"/>',
    stop: '<rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor" stroke="none"/>',
    spark: '<path d="M12 2l1.9 5.6L19.5 9.5l-5.6 1.9L12 17l-1.9-5.6L4.5 9.5l5.6-1.9L12 2z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z"/>',
    home: '<path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9 21v-7h6v7"/>',
    cube: '<path d="M12 2l9 5v10l-9 5-9-5V7l9-5z"/><path d="M3 7l9 5 9-5"/><path d="M12 12v10"/>',
    cpu: '<rect x="5" y="5" width="14" height="14" rx="2"/><rect x="9" y="9" width="6" height="6" rx="1"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>',
    bot: '<rect x="4" y="7" width="16" height="13" rx="3"/><path d="M12 3v4M9 12h.01M15 12h.01M9 16h6"/><circle cx="12" cy="3" r="1"/>',
    film: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>',
    building: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M9 21v-5h6v5M8 7h.01M12 7h.01M16 7h.01M8 11h.01M12 11h.01M16 11h.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.5-6.5 8-6.5s8 2.5 8 6.5"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.4 2.9-5.5 6.5-5.5s6.5 2.1 6.5 5.5"/><path d="M16 5.2a3.5 3.5 0 010 6.6M17.5 14.8c2.3.7 4 2.3 4 5.2"/>',
    lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 018 0v3M12 15v2"/>',
    bell: '<path d="M18 8a6 6 0 00-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 00.3 1.8l.1.1-2.8 2.8-.1-.1a1.6 1.6 0 00-1.8-.3 1.6 1.6 0 00-1 1.5V21h-4v-.2a1.6 1.6 0 00-1-1.5 1.6 1.6 0 00-1.8.3l-.1.1-2.8-2.8.1-.1a1.6 1.6 0 00.3-1.8 1.6 1.6 0 00-1.5-1H3v-4h.2a1.6 1.6 0 001.5-1 1.6 1.6 0 00-.3-1.8l-.1-.1 2.8-2.8.1.1a1.6 1.6 0 001.8.3H9a1.6 1.6 0 001-1.5V3h4v.2a1.6 1.6 0 001 1.5 1.6 1.6 0 001.8-.3l.1-.1 2.8 2.8-.1.1a1.6 1.6 0 00-.3 1.8V9a1.6 1.6 0 001.5 1H21v4h-.2a1.6 1.6 0 00-1.4 1z"/>',
    chart: '<path d="M3 3v18h18"/><path d="M7 15l4-5 3 3 5-7"/>',
    package: '<path d="M12 2l9 5v10l-9 5-9-5V7l9-5z"/><path d="M3 7l9 5 9-5M7.5 4.5l9 5"/>',
    database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    plug: '<path d="M9 2v6M15 2v6M6 8h12v3a6 6 0 01-12 0V8z"/><path d="M12 17v5"/>',
    cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h2l2.4 12h12L21 6H6"/>',
    receipt: '<path d="M5 3h14v18l-3-2-4 2-4-2-3 2V3z"/><path d="M9 8h6M9 12h6"/>',
    headset: '<path d="M4 13v-1a8 8 0 0116 0v1"/><rect x="2" y="13" width="4" height="6" rx="1.5"/><rect x="18" y="13" width="4" height="6" rx="1.5"/><path d="M20 19c0 2-2 3-4 3h-2"/>',
    file: '<path d="M6 2h8l4 4v16H6V2z"/><path d="M14 2v5h4M9 12h6M9 16h6"/>',
    shield: '<path d="M12 2l8 3v6c0 5-3.4 9.2-8 11-4.6-1.8-8-6-8-11V5l8-3z"/><path d="M9 12l2 2 4-4"/>',
    activity: '<path d="M2 12h4l3-8 5 16 3-8h5"/>',
    key: '<circle cx="8" cy="12" r="4"/><path d="M12 12h10M19 12v3M16 12v3"/>',
    link: '<path d="M10 13a5 5 0 007.5.5l2-2a5 5 0 00-7-7l-1.2 1.2"/><path d="M14 11a5 5 0 00-7.5-.5l-2 2a5 5 0 007 7l1.2-1.2"/>',
    webhook: '<circle cx="12" cy="7" r="3"/><circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="M10.2 9.5L7.5 14.3M13.8 9.5l2.7 4.8M9 17h6"/>',
    pulse: '<path d="M3 12h4l2-4 3 8 2.5-5 1.5 2h5"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    arrowRight: '<path d="M4 12h16M14 6l6 6-6 6"/>',
    arrowUpRight: '<path d="M7 17L17 7M8 7h9v9"/>',
    arrowLeft: '<path d="M20 12H4M10 6l-6 6 6 6"/>',
    check: '<path d="M4 12l5 5L20 6"/>',
    checkCircle: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
    moon: '<path d="M20.9 13.2A9 9 0 0 1 10.8 3.1a9 9 0 1 0 10.1 10.1Z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    logout: '<path d="M10 4H5a2 2 0 00-2 2v12a2 2 0 002 2h5"/><path d="M15 8l4 4-4 4M9 12h10"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5"/>',
    chevron: '<path d="M9 6l6 6-6 6"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    phone: '<path d="M5 3h4l2 5-2.5 1.5a12 12 0 006 6L16 13l5 2v4a2 2 0 01-2 2C10 21 3 14 3 5a2 2 0 012-2z"/>',
    pin: '<path d="M12 21s7-6 7-11a7 7 0 10-14 0c0 5 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    wallet: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18M16 15h2"/>',
    refresh: '<path d="M20 11a8 8 0 10-2.3 6.3M20 5v6h-6"/>',
    play: '<path d="M7 4l12 8-12 8V4z"/>',
    pause: '<path d="M9 5v14m6-14v14"/>',
    zap: '<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/>',
    layers: '<path d="M12 2l9 5-9 5-9-5 9-5z"/><path d="M3 12l9 5 9-5M3 17l9 5 9-5"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
    server: '<rect x="3" y="3" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="7" rx="2"/><path d="M7 6.5h.01M7 17.5h.01M11 6.5h6M11 17.5h6"/>',
    cloud: '<path d="M6 18a4 4 0 010-8 6 6 0 0111.4-1.5A4.5 4.5 0 0118 18H6z"/>',
    code: '<path d="M8 8l-4 4 4 4M16 8l4 4-4 4M13 5l-2 14"/>',
    filter: '<path d="M3 5h18l-7 8v6l-4 2v-8L3 5z"/>',
    download: '<path d="M12 3v12M7 11l5 5 5-5M4 20h16"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2 2 0 013 3L8 18l-4 1 1-4 11.5-11.5z"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6"/>',
    eye: '<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.5"/>',
    alert: '<path d="M12 3l10 18H2L12 3z"/><path d="M12 9v5M12 17h.01"/>',
    trend: '<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>',
    card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>',
    briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V4h8v3M3 12h18M10 12v2h4v-2"/>',
    message: '<path d="M4 4h16v12H8l-4 4V4z"/><path d="M8 9h8M8 12h5"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    circle: '<circle cx="12" cy="12" r="9"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    book: '<path d="M4 4h7a3 3 0 013 3v13a3 3 0 00-3-3H4V4z"/><path d="M20 4h-3a3 3 0 00-3 3v13a3 3 0 013-3h3V4z"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    route: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.5 6H15a3 3 0 010 6H9a3 3 0 000 6h6.5"/>',
    gauge: '<path d="M4 18a8 8 0 1116 0"/><path d="M12 14l4-4"/><circle cx="12" cy="18" r="1"/>',
    terminal: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l3 3-3 3M13 15h4"/>',
    send: '<path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/>',
    save: '<path d="M5 3h12l4 4v14H3V3h2z"/><path d="M7 3v6h9V3M7 21v-7h10v7"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V5a1 1 0 011-1h11"/>',
    star: '<path d="M12 2l3 6.5 7 .9-5.1 4.9 1.3 7L12 18l-6.2 3.3 1.3-7L2 9.4l7-.9L12 2z"/>',
    fingerprint: '<path d="M5 11a7 7 0 0114 0v2M8 11a4 4 0 018 0v4M12 11v8M5 16c0 2 0 4 1 5M19 16c0 2 0 4-1 5M9 20c0-2 0-4-1-5M15 20c0-2 0-4 1-5"/>',
    hd: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M7 16h.01M17 16h.01"/>',
    video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.5"/><path d="M3 17l5-5 4 4 3-3 6 6"/>',
    clipboard: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2M9 10h6M9 14h6"/>',
    pie: '<path d="M12 3a9 9 0 109 9h-9V3z"/><path d="M15 3.5A9 9 0 0120.5 9H15V3.5z"/>',
    sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h.01"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    tag: '<path d="M3 12V4h8l10 10-8 8L3 12z"/><circle cx="7.5" cy="7.5" r="1.2"/>',
    git: '<circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="12" r="2"/><path d="M6 7v10M6 12h6a4 4 0 004-4V10"/>',
    building2: '<path d="M3 21h18M5 21V8l7-4 7 4v13M9 21v-5h6v5"/><path d="M9 10h.01M15 10h.01"/>',
    shieldCheck: '<path d="M12 2l8 3v6c0 5-3.4 9.2-8 11-4.6-1.8-8-6-8-11V5l8-3z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
    circleDot: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/>'
  };
  function icon(name, size) {
    const s = size || 18;
    return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (P[name] || P.circle) + '</svg>';
  }
  function logoMark(size) {
    const s = size || 20;
    return '<img src="assets/star-mark.svg" alt="" width="' + s + '" height="' + s + '">';
  }

  /* ---------------- 演示状态 ---------------- */
  const KEY = 'aiyc_portal_state_v3';
  let memory = null;

  function updateSavedBrand(state) {
    if (!state.meta || state.meta.brand !== 'AI聚合云创') return false;
    const brand = window.SEED.meta.brand;
    const fields = {
      serviceCategories: ['name'], serviceCatalog: ['name'],
      integrationApps: ['category', 'app_name'], externalIdMap: ['app_name'],
      orders: ['category', 'item'], leads: ['type'], messages: ['title'],
      projects: ['type'], contents: ['title', 'position'], cases: ['category']
    };
    Object.keys(fields).forEach(function (collection) {
      (state[collection] || []).forEach(function (record) {
        fields[collection].forEach(function (field) {
          if (typeof record[field] === 'string') {
            record[field] = record[field].replace(/AI聚合云创/g, brand).replace(/AI大剧场/g, 'AI短剧');
          }
        });
      });
    });
    if (state.stats && state.stats.distribution) {
      state.stats.distribution.forEach(function (entry) {
        if (entry.name === 'AI大剧场') entry.name = 'AI短剧';
      });
    }
    state.meta.brand = brand;
    return true;
  }

  // 更新旧版内置的示例字段，保留浏览器里编辑过的值。
  const previousApplicationExamples = {
    serviceCatalog: {
      "s_09": { name: "AI短剧标准制作套餐", description: "从剧本、分镜到成片的 AI 辅助短剧制作，按集数与时长分档报价。", price_mode: "固定", price: "¥12,800 / 集 起", tags: ["成片","套餐"] },
      "s_10": { name: "品牌定制短剧共创", description: "面向品牌营销的定制短剧策划、制作与投放素材适配。", price: "按项目报价", tags: ["品牌","共创"] },
      "s_14": { name: "AI短剧素材合规审查", description: "对剧本、肖像、音乐与视频素材提供版权与合规审查支持。", price: "按项目报价", tags: ["合规"] },
    },
    integrationApps: {
      "app_drama": {
        app_code: "DRAMA-SVC",
        app_name: "AI短剧业务系统",
        owner: "内容制作团队",
        domain: "drama.example.com",
        base_url: "https://api.drama.example.com",
        sso_client: "aiyc-drama",
        sso_callback: "https://www.example.com/api/v1/sso/callback/drama",
        webhook: "https://www.example.com/api/v1/webhooks/drama",
        secret_ref: "KMS://aiyc/prod/drama-svc",
        id_rule: "门户 user.id → drama_user_id",
      },
    },
    integrationCredentials: {
      "cr_03": { ref: "KMS://aiyc/prod/drama-svc#client_secret", scope: "drama:project drama:callback" },
    },
    externalIdMap: {
      "map_03": { app_name: "AI短剧业务系统", external_id: "drama_user_005" },
    },
    ssoClients: {
      "sso_03": { client_id: "aiyc-drama", redirect: "https://drama.example.com/oidc/callback" },
    },
    orders: {
      "o_04": { item: "AI短剧标准制作套餐 · 6 集" },
    },
    leads: {
      "l_02": { demand: "计划制作 12 集品牌短剧，需要报价与交付周期。" },
    },
    webhookEvents: {
      "EVT-20261119002": { event: "drama.project.updated", payload: "{\"stage\":\"分镜确认\",\"progress\":45}" },
      "EVT-20261117005": { event: "drama.project.delivered", payload: "{\"episodes\":6}" },
    },
    projects: {
      "pr_02": { name: "品牌短剧制作咨询" },
    },
    contents: {
      "ct_05": { title: "品牌短剧 6 集交付案例", position: "AI短剧栏目" },
    },
    cases: {
      "case_04": { title: "品牌定制短剧 · 6 集", desc: "从剧本到成片的 AI 辅助制作，含统一视觉风格控制。", tag: "品牌营销" },
      "case_05": { title: "科普系列短剧 · 12 集", desc: "面向科普传播场景的低成本、短周期内容生产。", tag: "科普内容" },
    },
  };

  function updateSavedEnterpriseApplications(state) {
    const oldId = 'app_drama';
    const appId = 'app_applications';
    const agentName = 'AI智能体开发';
    const enterpriseName = 'AI企业应用';
    const legacyNames = ['AI应用服务', 'AI短剧', 'AI大剧场'];
    const categoryFields = {
      integrationApps: 'category', orders: 'category', leads: 'type',
      projects: 'type', cases: 'category', userServices: 'category'
    };
    let changed = false;

    Object.keys(previousApplicationExamples).forEach(function (collection) {
      const examples = previousApplicationExamples[collection];
      (state[collection] || []).forEach(function (record) {
        if (!Object.hasOwn(examples, record.id)) return;
        const defaults = window.SEED[collection].find(function (entry) {
          return entry.id === (record.id === oldId ? appId : record.id);
        });
        if (!defaults) return;
        Object.entries(examples[record.id]).forEach(function (pair) {
          const field = pair[0], previous = pair[1];
          const value = typeof record[field] === 'string' ? record[field].replace(/AI大剧场/g, 'AI短剧') : record[field];
          const matches = Array.isArray(previous) ? JSON.stringify(value) === JSON.stringify(previous) : value === previous;
          if (matches) {
            record[field] = Array.isArray(defaults[field]) ? defaults[field].slice() : defaults[field];
            changed = true;
          }
        });
      });
    });

    Object.keys(state).forEach(function (collection) {
      if (!Array.isArray(state[collection])) return;
      state[collection].forEach(function (record) {
        const fields = collection === 'integrationApps' ? ['id'] : ['app_id', 'integration_app_id'];
        fields.forEach(function (field) {
          if (record[field] === oldId) {
            record[field] = appId;
            changed = true;
          }
        });
      });
    });

    (state.serviceCatalog || []).forEach(function (service) {
      if (service.category_id === 'c_04') {
        service.category_id = 'c_03';
        service.track = 'enterprise';
        changed = true;
      }
    });
    if ((state.serviceCategories || []).some(function (category) { return category.id === 'c_04'; })) {
      const order = new Map(window.SEED.serviceCategories.map(function (category, index) { return [category.id, index]; }));
      state.serviceCategories = state.serviceCategories.filter(function (category) { return category.id !== 'c_04'; })
        .sort(function (a, b) { return (order.get(a.id) ?? order.size) - (order.get(b.id) ?? order.size); });
      const agent = state.serviceCategories.find(function (category) { return category.id === 'c_03'; });
      if (agent && agent.desc === '定制开发、案例、需求提交与商务对接') {
        agent.desc = window.SEED.serviceCategories.find(function (category) { return category.id === 'c_03'; }).desc;
      }
      changed = true;
    }
    Object.entries(categoryFields).forEach(function (pair) {
      const collection = pair[0], field = pair[1];
      (state[collection] || []).forEach(function (record) {
        if (legacyNames.includes(record[field])) {
          record[field] = agentName;
          record.track = 'enterprise';
          changed = true;
        }
      });
    });

    ['integrationApps', 'externalIdMap'].forEach(function (collection) {
      (state[collection] || []).forEach(function (record) {
        if (record.app_name === 'AI应用服务系统') {
          record.app_name = enterpriseName + '系统';
          changed = true;
        }
      });
    });
    (state.contents || []).forEach(function (record) {
      if (record.position === 'AI应用服务栏目') {
        record.position = enterpriseName + '栏目';
        changed = true;
      }
    });
    (state.messages || []).forEach(function (message) {
      if (message.title !== '商务需求已受理' || typeof message.body !== 'string') return;
      const body = message.body.replace(/^您的「(?:AI应用服务|AI短剧|AI大剧场)」需求已记录/, '您的「' + enterpriseName + '」需求已记录');
      if (body !== message.body) {
        message.body = body;
        changed = true;
      }
    });
    const distribution = state.stats && state.stats.distribution;
    if (distribution) {
      const applications = distribution.filter(function (entry) { return legacyNames.includes(entry.name); });
      if (applications.length) {
        const agent = distribution.find(function (entry) { return entry.name === agentName; });
        const share = applications.reduce(function (total, entry) { return total + Number(entry.pct); }, 0);
        if (agent) {
          agent.pct = Number(agent.pct) + share;
        } else {
          applications[0].name = agentName;
          applications[0].pct = share;
        }
        state.stats.distribution = distribution.filter(function (entry) { return !legacyNames.includes(entry.name); });
        changed = true;
      }
    }
    const partner = (state.partners || []).find(function (entry) {
      return entry.name === '内容制作伙伴' && entry.type === '技术';
    });
    if (partner) {
      partner.name = 'AI应用生态伙伴';
      changed = true;
    }
    return changed;
  }

  const Store = {
    state: null,
    load: function () {
      let raw = null;
      try { raw = localStorage.getItem(KEY); } catch (e) { raw = null; }
      let parsed = null;
      try { parsed = raw ? JSON.parse(raw) : null; } catch (e) { parsed = null; }
      if (!parsed || !parsed.users || !parsed.gpuInstances || !parsed.gpuImages || !parsed.wallets) {
        parsed = JSON.parse(JSON.stringify(window.SEED));
        /* 默认登录演示开发账号，直接进入 BuddyGPU 风格自助算力控制台（可随时退出或切换管理员） */
        parsed.session = { user_id: 'u_1001', role: 'user', at: new Date().toISOString() };
        parsed.ui = { mobileNav: false, activeTab: {} };
      }
      if (!parsed.ui) parsed.ui = { mobileNav: false, activeTab: {} };
      if (!parsed.vouchers) parsed.vouchers = JSON.parse(JSON.stringify(window.SEED.vouchers || []));
      if (!parsed.walletTransactions) parsed.walletTransactions = JSON.parse(JSON.stringify(window.SEED.walletTransactions || []));
      if (!parsed.invoices) parsed.invoices = JSON.parse(JSON.stringify(window.SEED.invoices || []));
      if (!parsed.apiKeys) parsed.apiKeys = JSON.parse(JSON.stringify(window.SEED.apiKeys || []));
      parsed.ui.mobileNav = false;
      this.state = parsed;
      memory = parsed;
      const changedBrand = updateSavedBrand(parsed);
      if (updateSavedEnterpriseApplications(parsed) || changedBrand) this.save();
      return parsed;
    },
    wallet: function (userId) {
      const uidTarget = userId || (this.me() ? this.me().id : 'u_1001');
      if (!this.state.wallets) this.state.wallets = [];
      let w = this.state.wallets.find(function (x) { return x.user_id === uidTarget; });
      if (!w) {
        w = { user_id: uidTarget, balance: 0, frozen: 0, total_recharged: 0, total_spent: 0, updated_at: nowStr() };
        this.state.wallets.push(w);
      }
      return w;
    },
    save: function () {
      try { localStorage.setItem(KEY, JSON.stringify(this.state)); }
      catch (e) { memory = this.state; }
    },
    reset: function () {
      try { localStorage.removeItem(KEY); } catch (e) { }
      return this.load();
    },
    me: function () {
      const s = this.state.session;
      if (!s) return null;
      return this.state.users.find(function (u) { return u.id === s.user_id; }) || null;
    },
    isAdmin: function () { return !!(this.state.session && this.state.session.role === 'admin'); },
    login: function (username, password) {
      const u = this.state.users.find(function (x) { return x.username === username || x.email === username; });
      if (!u) return { ok: false, msg: '账户不存在，请使用演示账号' };
      if (u.status !== 1) return { ok: false, msg: '该账户已停用，请联系平台管理员' };
      if (password !== u.password_hash && !(username === 'demo' && password === 'demo123456')) {
        return { ok: false, msg: '密码不正确（演示账号密码见登录页）' };
      }
      this.state.session = { user_id: u.id, role: u.username === 'admin' ? 'admin' : 'user', at: new Date().toISOString() };
      this.save();
      return { ok: true, user: u };
    },
    logout: function () { this.state.session = null; this.save(); },
    add: function (collection, item) {
      if (!this.state[collection]) this.state[collection] = [];
      this.state[collection].unshift(item);
      this.save();
    },
    notify: function (title, body, type) {
      const me = this.me();
      this.add('messages', {
        id: uid('msg'), user_id: me ? me.id : 'u_1001', title: title, body: body,
        type: type || '系统', time: nowStr(), read: false
      });
    },
    audit: function (module, action, target, result) {
      const me = this.me();
      this.add('auditLogs', {
        id: uid('a'), time: nowStr(), actor: me ? me.realname : '访客', module: module,
        action: action, target: target, ip: '演示环境', result: result || '成功'
      });
    },
    unread: function () {
      const me = this.me(); if (!me) return 0;
      return this.state.messages.filter(function (m) { return m.user_id === me.id && !m.read; }).length;
    }
  };

  /* ---------------- 工具 ---------------- */
  function esc(v) {
    if (v === null || v === undefined) return '';
    return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function uid(prefix) { return (prefix || 'id') + '_' + Math.random().toString(36).slice(2, 9); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function nowStr() {
    const d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }
  function todayStr() {
    const d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function money(n) {
    const v = Number(n) || 0;
    return '¥' + v.toLocaleString('zh-CN', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
  }
  function orderNo() {
    const d = new Date();
    return 'AYC' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds());
  }
  function pill(text, kind) {
    const map = {
      '生效中': 'green', '已上架': 'green', '正常': 'green', '健康': 'green', '已发布': 'green', '已确认': 'green',
      '已完成': 'green', '已支付': 'green', '成功': 'green', '已处理': 'green', '启用': 'green', '有效': 'green',
      '已映射': 'green', 'healthy': 'green', '可租': 'green', '已验证': 'green', '已转化': 'green',
      '运行中': 'green', '充值': 'green', '可用': 'green', '已开具': 'green', '官方推荐': 'green',
      '待审核': 'orange', '待支付': 'orange', '部分支付': 'orange', '跟进中': 'orange', '待联系': 'orange',
      '进行中': 'orange', '待报价': 'orange', '需预约': 'orange', '草稿': 'orange', '待审核中': 'orange',
      '即将轮换': 'orange', 'degraded': 'orange', '待重试': 'orange', '降级': 'orange', '待对接': 'orange',
      '启动中': 'orange', '重启中': 'orange', '消费': 'orange', '包日': 'orange', '包周': 'violet', '包月': 'blue',
      '按量计费': 'cyan', '无卡模式': 'cyan', '退款': 'green',
      '已停用': 'gray', '已下架': 'gray', '已关闭': 'gray', '已取消': 'gray', '已退款': 'gray', '已关机': 'gray',
      '已归档': 'gray', '未启用': 'gray', '未配置': 'gray', 'unknown': 'gray', '独立账户': 'gray', '已使用': 'gray',
      '无需支付': 'gray', '未分配': 'gray', '已丢弃': 'red', 'down': 'red', '已拦截': 'red', '签名不匹配': 'red',
      '已失效': 'red', '售罄': 'red', 'API': 'blue', 'SSO': 'violet', 'URL': 'cyan', '管理员': 'violet'
    };
    return '<span class="pill p-' + (kind || map[text] || 'blue') + '">' + esc(text) + '</span>';
  }
  function empty(text, iconName) {
    return '<div class="empty">' + icon(iconName || 'package', 38) + '<div>' + esc(text || '暂无数据') + '</div></div>';
  }
  function sectionHead(eyebrow, title, desc, center) {
    return '<div class="section-head' + (center ? ' center' : '') + '">' +
      (eyebrow ? '<span class="eyebrow">' + esc(eyebrow) + '</span>' : '') +
      '<h2 class="h2">' + esc(title) + '</h2>' +
      (desc ? '<p class="muted mt10" style="font-size:14.5px;line-height:1.85">' + esc(desc) + '</p>' : '') + '</div>';
  }
  function table(cols, rows, opts) {
    opts = opts || {};
    const tid = opts.id || uid('tbl');
    const head = cols.map(function (c) { return '<th' + (c.width ? ' style="width:' + c.width + '"' : '') + '>' + esc(c.label) + '</th>'; }).join('');
    const body = rows.length ? rows.map(function (r, i) {
      const tds = cols.map(function (c) {
        const val = c.render ? c.render(r, i) : esc(r[c.key] === undefined || r[c.key] === '' ? '—' : r[c.key]);
        return '<td' + (opts.responsive ? ' data-label="' + esc(c.label) + '"' : '') + '>' + val + '</td>';
      }).join('');
      const text = cols.map(function (c) { return c.key && r[c.key] !== undefined ? String(r[c.key]) : ''; }).join(' ').toLowerCase();
      return '<tr data-row="' + tid + '" data-text="' + esc(text) + '">' + tds + '</tr>';
    }).join('') : '<tr><td colspan="' + cols.length + '">' + empty(opts.emptyText || '暂无数据') + '</td></tr>';
    return '<div class="table-wrap"><table class="data" id="' + tid + '"><thead><tr>' + head + '</tr></thead><tbody>' + body + '</tbody></table></div>' +
      (opts.footer ? '<div class="pager"><span>' + esc(opts.footer) + '</span><span role="status">共 ' + rows.length + ' 条记录</span></div>' : '');
  }
  function toolbar(opts) {
    opts = opts || {};
    return '<div class="toolbar">' +
      (opts.search !== false ? '<div class="search">' + icon('search') + '<input class="input" type="search" aria-label="搜索" placeholder="' + esc(opts.placeholder || '搜索…') + '" data-filter="' + esc(opts.target || '') + '"></div>' : '') +
      (opts.selects || []).map(function (s) {
        return '<select class="select" data-select="' + esc(s.key || '') + '">' + s.options.map(function (o) { return '<option value="' + esc(o) + '">' + esc(o) + '</option>'; }).join('') + '</select>';
      }).join('') +
      '<div class="grow"></div>' +
      (opts.actions || []).map(function (a) {
        return '<button class="btn ' + (a.primary ? 'btn-primary' : 'btn-outline') + ' btn-sm" data-action="' + esc(a.action) + '" ' + (a.data || '') + '>' + (a.icon ? icon(a.icon, 15) : '') + esc(a.label) + '</button>';
      }).join('') + '</div>';
  }
  function kpiGrid(items) {
    return '<div class="kpi-grid">' + items.map(function (k) {
      return '<div class="kpi"><div class="kpi-top"><span class="kpi-label">' + esc(k.label) + '</span>' + icon(k.icon || 'chart', 18) + '</div>' +
        '<div class="kpi-value">' + esc(k.value) + '</div>' +
        '<div class="kpi-foot">' + (k.delta ? '<span class="' + (k.up ? 'up' : 'down') + '">' + esc(k.delta) + '</span> ' : '') + esc(k.foot || '') + '</div></div>';
    }).join('') + '</div>';
  }
  function barChart(data) {
    const max = Math.max.apply(null, data.map(function (d) { return Math.max(d.a, d.b); })) || 1;
    return '<div class="bar-chart">' + data.map(function (d) {
      return '<div class="bar-col" title="' + esc(d.m) + '：' + d.a + ' / ' + d.b + '">' +
        '<div class="bar-pair"><div class="bar" style="height:' + Math.round(d.a / max * 100) + '%"></div>' +
        '<div class="bar b2" style="height:' + Math.round(d.b / max * 100) + '%"></div></div>' +
        '<span>' + esc(d.m) + '</span></div>';
    }).join('') + '</div><div class="legend"><span><i class="legend-orders"></i>订单量</span><span><i class="legend-revenue"></i>成交额（万元 / 10）</span></div>';
  }
  function donut(items, total, label) {
    let start = 0;
    const slices = items.map(function (item, i) {
      const from = start;
      start += Number(item.pct) || 0;
      return 'var(--chart-series-' + (i + 1) + ', var(--blue)) ' + from + '% ' + start + '%';
    });
    return '<div class="donut-row"><div class="donut" style="background:conic-gradient(' + slices.join(',') + ')"><div class="donut-label">' + esc(total) + '<small>' + esc(label || '总计') + '</small></div></div>' +
      '<div class="legend-list">' + items.map(function (i, index) {
        return '<div><i style="background:var(--chart-series-' + (index + 1) + ', ' + esc(i.color) + ')"></i>' + esc(i.name) + '<b>' + i.pct + '%</b></div>';
      }).join('') + '</div></div>';
  }
  function field(label, name, value, opts) {
    opts = opts || {};
    const v = value === undefined || value === null ? '' : value;
    let ctrl;
    if (opts.type === 'textarea') {
      ctrl = '<textarea class="textarea" name="' + esc(name) + '" placeholder="' + esc(opts.placeholder || '') + '">' + esc(v) + '</textarea>';
    } else if (opts.type === 'select') {
      ctrl = '<select class="select" name="' + esc(name) + '" style="width:100%">' + opts.options.map(function (o) {
        const val = (o && typeof o === 'object') ? o.value : o;
        const lab = (o && typeof o === 'object') ? o.label : o;
        return '<option value="' + esc(val) + '"' + (String(val) === String(v) ? ' selected' : '') + '>' + esc(lab) + '</option>';
      }).join('') + '</select>';
    } else {
      ctrl = '<input class="input" name="' + esc(name) + '" type="' + (opts.type || 'text') + '" value="' + esc(v) + '" placeholder="' + esc(opts.placeholder || '') + '"' + (opts.readonly ? ' readonly' : '') + '>';
    }
    return '<div class="field' + (opts.full ? ' full' : '') + '"><label>' + esc(label) + (opts.required ? ' <em>*</em>' : '') + '</label>' + ctrl +
      (opts.hint ? '<div class="field-hint">' + esc(opts.hint) + '</div>' : '') + '</div>';
  }
  function formVal(name) {
    const el = document.querySelector('#modal-root [name="' + name + '"]');
    return el ? el.value.trim() : '';
  }
  function pageHead(title, desc, actions) {
    const p = currentPath();
    const lay = layoutOf(p);
    let rootLink = '<a href="#/">首页</a>';
    if (lay === 'console') rootLink = p === '/console' ? '<span>控制台</span>' : '<a href="#/console">控制台总览</a>';
    else if (lay === 'admin') rootLink = p === '/admin' ? '<span>管理后台</span>' : '<a href="#/admin">运营看板</a>';
    else if (lay === 'hub') rootLink = '<a href="#/admin">运营看板</a> / <a href="#/hub">接入中心</a>';
    return '<div class="page-head"><div><div class="crumb">' + rootLink + ' / ' + esc(title) + '</div>' +
      '<h1>' + esc(title) + '</h1>' + (desc ? '<p>' + esc(desc) + '</p>' : '') + '</div>' +
      '<div class="row wrap">' + (actions || []).join('') + '</div></div>';
  }

  /* ---------------- 弹窗 / 提示 ---------------- */
  let modalOk = null;
  let returnFocus = null;

  function labelFields(area) {
    area.querySelectorAll('.field > label:not([for])').forEach(function (label) {
      const control = label.parentElement.querySelector('input,select,textarea');
      if (!control) return;
      if (!control.id) control.id = uid('field');
      label.htmlFor = control.id;
      if (label.querySelector('em')) control.setAttribute('aria-required', 'true');
    });
  }
  function modal(cfg) {
    if (!document.querySelector('.modal-card')) returnFocus = document.activeElement;
    modalOk = cfg.onOk || null;
    document.getElementById('modal-root').innerHTML =
      '<div class="modal-backdrop" data-action="modal-backdrop"><div class="modal-card' + (cfg.wide ? ' wide' : '') + '" role="dialog" aria-modal="true" aria-labelledby="modal-title" data-stop="1">' +
      '<div class="modal-head"><h3 id="modal-title" class="h4">' + esc(cfg.title || '') + '</h3><button class="icon-btn" data-action="close-modal" aria-label="关闭弹窗">' + icon('x', 16) + '</button></div>' +
      '<div class="modal-body">' + (cfg.body || '') + '</div>' +
      '<div class="modal-foot"><button class="btn btn-outline" data-action="close-modal">' + esc(cfg.cancelText || '取消') + '</button>' +
      (cfg.okText !== null ? '<button class="btn btn-primary" data-action="modal-ok">' + esc(cfg.okText || '确定') + '</button>' : '') + '</div></div></div>';
    const dialog = document.querySelector('.modal-card');
    labelFields(dialog);
    document.getElementById('app').inert = true;
    document.body.classList.add('modal-open');
    dialog.querySelector('[data-action="close-modal"]').focus({preventScroll:true});
  }
  function closeModal() {
    if (!document.querySelector('.modal-card')) return;
    document.getElementById('modal-root').innerHTML = '';
    document.getElementById('app').inert = false;
    document.body.classList.remove('modal-open');
    modalOk = null;
    if (returnFocus && returnFocus.isConnected) returnFocus.focus({preventScroll:true});
    returnFocus = null;
  }
  function toast(msg, isErr) {
    const root = document.getElementById('toast-root');
    const el = document.createElement('div');
    el.className = 'toast' + (isErr ? ' err' : '');
    el.innerHTML = icon(isErr ? 'alert' : 'checkCircle', 17) + '<span>' + esc(msg) + '</span>';
    root.appendChild(el);
    setTimeout(function () { el.style.opacity = '0'; el.style.transform = 'translateY(-8px)'; el.style.transition = '.3s'; setTimeout(function () { el.remove(); }, 320); }, 2600);
  }

  /* ---------------- 导航配置 ---------------- */
  const NAV = {
    portal: [
      { label: '首页', href: '#/' },
      { label: 'AI算力', href: '#/gpu' },
      { label: 'AI大模型', href: '#/models' },
      { label: 'AI智能体开发', href: '#/agents' },
      { label: '关于我们', href: '#/about' }
    ],
    console: [
      { group: '云算力控制台', items: [
        { label: '控制台总览', href: '#/console', icon: 'gauge' },
        { label: '算力市场', href: '#/console/create', icon: 'cpu' },
        { label: '容器实例', href: '#/console/instances', icon: 'server', instBadge: true },
        { label: '镜像中心', href: '#/console/images', icon: 'layers' },
        { label: '费用与账单', href: '#/console/billing', icon: 'wallet' }
      ]},
      { group: '其他业务', items: [
        { label: '我的大模型服务', href: '#/console/models', icon: 'cube' },
        { label: '我的业务项目', href: '#/console/projects', icon: 'briefcase' }
      ]},
      { group: '开发者与账户', items: [
        { label: 'API Key 与 CLI', href: '#/console/api-keys', icon: 'terminal' },
        { label: '我的账户', href: '#/console/profile', icon: 'user' },
        { label: '我的消息', href: '#/console/messages', icon: 'bell', badge: true },
        { label: '安全中心', href: '#/console/security', icon: 'shield' }
      ]}
    ],
    admin: [
      { group: '运营总览', items: [
        { label: '运营看板', href: '#/admin', icon: 'chart' },
        { label: '用户管理', href: '#/admin/users', icon: 'users' },
        { label: '企业管理', href: '#/admin/tenants', icon: 'building2' }
      ]},
      { group: '自建算力与业务', items: [
        { label: 'K8s 算力节点与定价', href: '#/admin/gpu', icon: 'cpu' },
        { label: '产品/服务管理', href: '#/admin/services', icon: 'package' },
        { label: '大模型目录管理', href: '#/admin/models', icon: 'cube' },
        { label: '订单与资金流水', href: '#/admin/orders', icon: 'receipt' },
        { label: '客户商机管理', href: '#/admin/leads', icon: 'headset' }
      ]},
      { group: '平台运维与安全', items: [
        { label: '集群与系统接入中心', href: '#/hub', icon: 'plug', external: true },
        { label: '内容管理', href: '#/admin/content', icon: 'file' },
        { label: '权限管理', href: '#/admin/roles', icon: 'lock' },
        { label: '安全审计', href: '#/admin/audit', icon: 'shieldCheck' }
      ]}
    ],
    hub: [
      { group: 'Integration Hub', items: [
        { label: '接入概览', href: '#/hub', icon: 'gauge' },
        { label: '外部系统登记', href: '#/hub/apps', icon: 'server' },
        { label: 'API 路由与网关', href: '#/hub/api', icon: 'route' },
        { label: 'SSO / OIDC 配置', href: '#/hub/sso', icon: 'key' },
        { label: '外部身份映射', href: '#/hub/identity', icon: 'link' },
        { label: 'Webhook 回调', href: '#/hub/webhook', icon: 'webhook' },
        { label: '凭证与密钥', href: '#/hub/secrets', icon: 'lock' },
        { label: '健康检查与日志', href: '#/hub/health', icon: 'activity' }
      ]},
      { group: '返回', items: [
        { label: '管理后台', href: '#/admin', icon: 'arrowLeft' },
        { label: '返回门户', href: '#/', icon: 'home' }
      ]}
    ]
  };

  function themeButtonContent(dark) {
    return icon(dark ? 'sun' : 'moon', 17) + '<span>' + (dark ? '日间' : '夜间') + '</span>';
  }

  function topbar(activeHref, layout, pageTitle) {
    const me = Store.me();
    const isAdminUser = Store.isAdmin();
    const isPortal = layout === 'portal' || layout === 'auth';
    const isAdminLayout = (layout === 'admin' || layout === 'hub') && isAdminUser;
    const dark = Store.state.ui.homeTheme === 'dark';
    const mobileNavOpen = Store.state.ui.mobileNav;
    /* 单一职责导航：仅官网门户在顶栏展示一级业务入口；控制台与管理后台由左侧栏专职导航，顶栏仅展示上下文与全局工具 */
    let centerNav = '';
    let mobileLinks = '';
    if (isPortal) {
      const links = NAV.portal.map(function (n) {
        const current = activeHref === n.href;
        const active = current || (n.href !== '#/' && activeHref.startsWith(n.href + '/'));
        return '<a class="nav-link' + (active ? ' active' : '') + '" href="' + n.href + '"' +
          (current ? ' aria-current="page"' : (active ? ' aria-current="location"' : '')) + '>' + esc(n.label) + '</a>';
      }).join('');
      centerNav = '<nav class="nav" aria-label="主导航">' + links + '</nav>';
      mobileLinks = links;
    } else if (isAdminLayout) {
      centerNav = '<div class="topbar-context">' +
        '<span class="admin-mode-pill">' + icon('shield', 13) + 'ADMIN 管理端</span>' +
        '<span class="topbar-sep">/</span>' +
        '<span class="topbar-loc">' + esc(pageTitle || (layout === 'hub' ? '集群与系统接入中心' : '运营看板')) + '</span>' +
      '</div>';
      mobileLinks = '<a class="nav-link" href="#/admin">运营看板</a><a class="nav-link" href="#/admin/gpu">K8s 算力节点</a><a class="nav-link" href="#/hub">集群接入中心</a>';
    } else {
      centerNav = '<div class="topbar-context">' +
        '<a class="topbar-back" href="#/">' + icon('arrowLeft', 14) + '返回官网</a>' +
        '<span class="topbar-sep">/</span>' +
        '<span class="topbar-loc">' + esc(pageTitle || '云算力控制台') + '</span>' +
      '</div>';
      mobileLinks = '<a class="nav-link" href="#/">返回官网</a><a class="nav-link" href="#/console">控制台总览</a><a class="nav-link" href="#/console/create">算力市场</a><a class="nav-link" href="#/console/instances">容器实例</a><a class="nav-link" href="#/console/images">镜像中心</a><a class="nav-link" href="#/console/billing">费用与账单</a><a class="nav-link" href="#/console/api-keys">API Key 与 CLI</a>';
    }
    let actions;
    if (me) {
      if (isAdminLayout) {
        actions =
          '<a class="btn btn-outline btn-sm top-create-btn" style="background:rgba(255,255,255,.1);border-color:rgba(255,255,255,.24);color:#fff" href="#/console/instances">' + icon('external', 14) + '预览用户端</a>' +
          '<a class="user-chip" href="#/admin"><span class="avatar" style="background:linear-gradient(135deg,#6366f1,#8b5cf6)">管</span><span>' + esc(me.realname) + '</span></a>' +
          '<button class="icon-btn account-logout" data-action="logout" aria-label="退出登录">' + icon('logout', 16) + '</button>';
      } else if (isPortal) {
        actions =
          (isAdminUser ? '<a class="admin-switch-btn" href="#/admin">' + icon('shield', 14) + '管理后台</a>' : '') +
          '<a class="btn btn-primary btn-sm top-create-btn" href="#/console/instances">' + icon('cpu', 14) + '算力控制台</a>' +
          '<a class="user-chip" href="#/console"><span class="avatar">' + esc(me.realname.slice(0, 1)) + '</span><span>' + esc(me.realname) + '</span></a>' +
          '<button class="icon-btn account-logout" data-action="logout" aria-label="退出登录">' + icon('logout', 16) + '</button>';
      } else {
        /* 控制台顶栏：余额与充值胶囊为全站唯一常驻充值入口；不再重复放置创建实例按钮 */
        const w = Store.wallet(me.id);
        actions =
          (isAdminUser ? '<a class="admin-switch-btn" href="#/admin">' + icon('shield', 14) + '返回管理后台</a>' : '') +
          '<div class="wallet-chip">' +
            '<a href="#/console/billing" title="查看钱包与账单">' + icon('wallet', 14) + '</a>' +
            '<a class="wallet-chip-amt" href="#/console/billing">' + money(w.balance) + '</a>' +
            '<button type="button" class="wallet-chip-btn" data-action="open-recharge">充值</button>' +
          '</div>' +
          '<a class="user-chip" href="#/console/profile"><span class="avatar">' + esc(me.realname.slice(0, 1)) + '</span><span>' + esc(me.realname) + '</span></a>' +
          '<button class="icon-btn account-logout" data-action="logout" aria-label="退出登录">' + icon('logout', 16) + '</button>';
      }
    } else {
      actions = '<a class="btn btn-ghost btn-sm" href="#/login">登录</a><a class="btn btn-primary btn-sm" href="#/register">注册</a>';
    }
    const theme = '<button type="button" class="theme-toggle" data-action="site-theme" aria-label="夜间模式" title="' + (dark ? '切换日间模式' : '切换夜间模式') + '" aria-pressed="' + dark + '">' + themeButtonContent(dark) + '</button>';
    const mobileAccount = me
      ? (isAdminUser ? '<a class="nav-link" href="#/admin">进入平台管理后台 (ADMIN)</a>' : '') +
        '<button type="button" class="nav-link" data-action="logout">退出登录</button>'
      : '<a class="nav-link" href="#/login">登录</a><a class="nav-link" href="#/register">注册</a>';
    const subTitle = isAdminLayout ? '平台运营与 K8s 算力管理后台' : (isPortal ? 'AI资源与服务综合门户' : '自助 GPU 云算力控制台');

    return '<header class="topbar' + (isAdminLayout ? ' is-admin' : '') + '"><div class="topbar-inner">' +
      '<a class="brand" href="' + (isAdminLayout ? '#/admin' : (isPortal ? '#/' : '#/console')) + '"><span class="brand-mark">' + (isAdminLayout ? icon('shield', 20) : logoMark(20)) + '</span><span><span class="brand-name">智算云创<b>AICloud</b></span><span class="brand-sub" style="display:block">' + subTitle + '</span></span></a>' +
      centerNav +
      '<div class="top-actions">' + theme + actions + '</div>' +
      '<button type="button" class="menu-toggle" data-action="nav-toggle" aria-label="导航菜单" aria-controls="mobile-nav" aria-expanded="' + mobileNavOpen + '">' + icon('menu', 19) + '</button></div>' +
      '<nav class="mobile-nav' + (mobileNavOpen ? ' open' : '') + '" id="mobile-nav" aria-label="移动导航">' + mobileLinks + mobileAccount + '</nav></header>';
  }

  function sidebar(layout, activeHref) {
    const groups = NAV[layout] || [];
    const me = Store.me();
    const isAdminLayout = layout === 'admin' || layout === 'hub';
    let topExtras = '';
    if (layout === 'console') {
      /* 侧边栏顶部为全站唯一的「创建 GPU 实例」主按钮，移除重复余额卡片 */
      topExtras = '<a class="side-cta" href="#/console/create">' + icon('zap', 16) + '创建 GPU 实例</a>';
    } else if (isAdminLayout) {
      topExtras = '<div class="side-admin-banner"><div class="row between"><span class="admin-mode-pill" style="height:22px;padding:0 8px">ADMIN</span><span class="tiny">路线 2 · 自建集群</span></div>' +
        '<div class="h4 mt10" style="font-size:13.5px;color:#fff">' + (layout === 'hub' ? '集群与系统接入中心' : '平台运营管理后台') + '</div>' +
        '<div class="tiny mt6"><span class="health-dot"></span> K8s GPU / Harbor 在线</div></div>';
    }
    const runningCount = me
      ? (Store.state.gpuInstances || []).filter(function (x) { return x.user_id === me.id && (x.status === '运行中' || x.status === '无卡模式' || x.status === '启动中'); }).length
      : 0;
    return '<aside class="sidebar' + (isAdminLayout ? ' is-admin' : '') + '">' + topExtras +
      groups.map(function (g) {
        return '<div class="sidebar-title">' + esc(g.group) + '</div>' + g.items.map(function (it) {
          const active = activeHref === it.href ||
            (it.href === '#/console/create' && (activeHref === '#/gpu/select' || activeHref === '#/pgpu-console/instances/select')) ||
            (it.href === '#/console/instances' && activeHref === '#/console/gpu') ||
            (it.href === '#/console/billing' && activeHref === '#/console/orders');
          let badge = '';
          if (it.badge) { const n = Store.unread(); if (n) badge = '<span class="count">' + n + '</span>'; }
          if (it.instBadge && runningCount) { badge = '<span class="count">' + runningCount + '</span>'; }
          return '<a class="side-link' + (active ? ' active' : '') + '" href="' + it.href + '"' + (active ? ' aria-current="page"' : '') + '>' + icon(it.icon, 17) + '<span>' + esc(it.label) + '</span>' + badge + '</a>';
        }).join('');
      }).join('') +
      '<div class="side-foot">' + (isAdminLayout ? '管理员专享工作台 · 仅 admin 可见' : '智算云创AICloud · 自助算力控制台 V2.1') + '<br><button type="button" class="small" style="color:var(--blue);font-weight:700;margin-top:4px" data-action="reset-demo">重置演示数据</button></div></aside>';
  }

  function footer() {
    const isAdminUser = Store.isAdmin();
    return '<footer class="footer"><div class="container"><div class="footer-grid">' +
      '<div><div class="brand" style="margin-bottom:14px"><span class="brand-mark">' + logoMark(20) + '</span><span><span class="brand-name">智算云创AICloud</span><span class="brand-sub" style="display:block">AI资源与服务综合门户</span></span></div>' +
      '<p>聚焦 AI算力、AI大模型与 AI智能体开发三大核心业务，提供自助式 GPU 云算力控制台与企业级 AI 应用落地服务。</p></div>' +
      '<div><h5>三大核心业务</h5><a href="#/gpu">AI算力</a><a href="#/models">AI大模型</a><a href="#/agents">AI智能体开发</a></div>' +
      '<div><h5>自助服务</h5><a href="#/console/create">算力市场 / 创建实例</a><a href="#/console/instances">容器实例管理</a><a href="#/console/images">镜像中心</a><a href="#/console/billing">费用与钱包</a><a href="#/about">关于我们</a>' +
      (isAdminUser ? '<a href="#/admin" style="color:var(--blue);font-weight:700">平台管理后台 (ADMIN)</a>' : '') + '</div>' +
      '<div><h5>联系与支持</h5><a>商务咨询：400-000-0000（示例）</a><a>邮箱：service@example.com</a><a>工作时间：周一至周五 9:00—18:00</a><a href="#/login">账号切换 / 登录</a></div>' +
      '</div><div class="footer-bottom"><span>© 2026 智算云创AICloud平台 · 智建云（江西）信息科技有限公司 运营</span>' +
      '<span>用户协议 · 隐私政策 · ICP备案号待补充</span></div></div></footer>';
  }

  /* ---------------- 路由 ---------------- */
  const PAGES = {};
  const ACTIONS = {};
  function register(path, fn) { PAGES[path] = fn; }
  function action(name, fn) { ACTIONS[name] = fn; }
  function currentPath() {
    const h = window.location.hash || '#/';
    return h.replace(/^#/, '').split('?')[0] || '/';
  }
  function currentQuery() {
    const h = window.location.hash || '';
    const idx = h.indexOf('?');
    const out = {};
    if (idx < 0) return out;
    const qs = h.slice(idx + 1).split('&');
    qs.forEach(function (pair) {
      if (!pair) return;
      const kv = pair.split('=');
      out[decodeURIComponent(kv[0])] = decodeURIComponent(kv.slice(1).join('=') || '');
    });
    return out;
  }
  function match(path) {
    if (PAGES[path]) return { fn: PAGES[path], params: {} };
    const keys = Object.keys(PAGES).filter(function (k) { return k.indexOf(':') >= 0; });
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const re = new RegExp('^' + k.replace(/:[A-Za-z0-9_]+/g, '([^/]+)') + '$');
      const m = path.match(re);
      if (m) {
        const names = (k.match(/:[A-Za-z0-9_]+/g) || []).map(function (x) { return x.slice(1); });
        const params = {};
        names.forEach(function (n, j) { params[n] = decodeURIComponent(m[j + 1]); });
        return { fn: PAGES[k], params: params };
      }
    }
    return { fn: PAGES['/__404'], params: {} };
  }
  function layoutOf(path) {
    if (path.indexOf('/console') === 0 || path.indexOf('/gpu/') === 0 || path.indexOf('/pgpu-console') === 0) return 'console';
    if (path.indexOf('/admin') === 0) return 'admin';
    if (path.indexOf('/hub') === 0) return 'hub';
    if (path === '/login' || path === '/register') return 'auth';
    return 'portal';
  }
  let renderCount = 0;
  let unmountPage;
  function render(preserveScroll) {
    const prevY = preserveScroll ? window.scrollY : 0;
    let path = currentPath();
    if (path === '/drama' || path === '/applications') {
      const hash = window.location.hash;
      const suffix = hash.slice(path.length + 1);
      path = '/agents/enterprise-applications';
      window.history.replaceState(null, '', '#' + path + suffix);
    }
    const layout = layoutOf(path);
    const href = '#/' + path.replace(/^\//, '');

    /* 强权限拦截：普通用户与未登录访客严禁进入 #/admin 与 #/hub */
    if ((layout === 'admin' || layout === 'hub') && !Store.isAdmin()) {
      const me = Store.me();
      const forbiddenHtml = '<section class="section"><div class="container"><div class="card forbidden-card">' +
        '<div class="icon-box" style="margin:0 auto 16px;width:54px;height:54px;background:var(--red-bg);color:var(--red)">' + icon('shield', 26) + '</div>' +
        '<span class="pill p-red">403 · 仅限平台管理员访问</span>' +
        '<h1 class="h2 mt16">当前账号无管理后台访问权限</h1>' +
        '<p class="muted mt10" style="line-height:1.8">' + (me ? '您当前登录的是普通用户账号（<b>' + esc(me.username) + ' · ' + esc(me.realname) + '</b>），无法访问运营管理后台或 K8s 集群接入中心。' : '管理后台与集群接入中心为独立管理员入口，需使用管理员账号登录后访问。') + '<br>生产环境中该模块部署于独立域名（如 <code>admin.aiyunchuang.com</code>）并强制启用 MFA 与 IP 白名单。</p>' +
        '<div class="row wrap mt24" style="justify-content:center;gap:10px">' +
          '<a class="btn btn-primary" href="#/console/instances">' + icon('cpu', 16) + '返回用户算力控制台</a>' +
          '<a class="btn btn-outline" href="#/login?role=admin">' + icon('key', 16) + '切换管理员账号登录</a>' +
          '<a class="btn btn-ghost" href="#/">返回首页</a>' +
        '</div></div></div></section>';
      document.documentElement.dataset.theme = Store.state.ui.homeTheme === 'dark' ? 'dark' : 'light';
      document.getElementById('app').innerHTML = topbar('#/', 'portal') + '<main>' + forbiddenHtml + '</main>' + footer();
      renderCount++;
      window.scrollTo({ top: 0, behavior: 'instant' });
      document.title = '无访问权限 · 智算云创AICloud';
      return;
    }

    const m = match(path);
    let out;
    try { out = m.fn(m.params) || {}; }
    catch (e) {
      console.error('[render error]', path, e);
      out = { html: '<div class="container section"><div class="alert warn">' + icon('alert') + '<span>页面渲染异常：' + esc(e.message) + '</span></div></div>' };
    }
    const html = out.html || '';
    let body;
    if (layout === 'auth') {
      body = topbar(href, layout, out.title) + '<main>' + html + '</main>';
    } else if (layout === 'portal') {
      body = topbar(out.parent ? out.parent + path : href, layout, out.title) + '<main>' + html + '</main>' + footer();
    } else {
      body = topbar(href, layout, out.title) + '<div class="app-shell">' + sidebar(layout, href) +
        '<main class="main-pane">' + html + '</main></div>';
    }
    const app = document.getElementById('app');
    if (unmountPage) unmountPage();
    document.documentElement.dataset.theme = Store.state.ui.homeTheme === 'dark' ? 'dark' : 'light';
    app.dataset.layout = layout;
    app.classList.toggle('is-home', path === '/' || path === '/voyage');
    app.innerHTML = body;
    labelFields(app);
    unmountPage = out.mount ? out.mount(app) : null;
    renderCount++;
    if (preserveScroll) window.scrollTo({ top: prevY, behavior: 'instant' });
    else window.scrollTo({ top: 0, behavior: 'instant' });
    const selected = app.querySelector('.sidebar .side-link.active');
    if (selected) selected.scrollIntoView({ behavior: 'instant', block: 'nearest', inline: 'center' });
    document.title = app.classList.contains('is-home')
      ? '智算云创AICloud · AI聚合云创平台'
      : (out.title ? out.title + ' · ' : '') + (layout === 'admin' || layout === 'hub' ? '智算云创AICloud · 平台管理后台 (ADMIN)' : '智算云创AICloud · 自助 GPU 云算力控制台');
  }
  function go(hash) {
    Store.state.ui.mobileNav = false;
    Store.save();
    if (window.location.hash === hash) render();
    else window.location.hash = hash;
  }

  /* ---------------- 事件委托 ---------------- */
  document.addEventListener('click', function (e) {
    if (Store.state.ui.mobileNav && !e.target.closest('.mobile-nav,.menu-toggle')) setNav(false);
    const mobileNavLink = e.target.closest('.mobile-nav a');
    if (mobileNavLink && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      go(mobileNavLink.getAttribute('href'));
      return;
    }
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const name = el.getAttribute('data-action');
    if (name === 'modal-backdrop') { if (e.target === el) closeModal(); return; }
    e.preventDefault();
    if (name === 'close-modal') { closeModal(); return; }
    if (name === 'modal-ok') {
      if (modalOk) {
        const keep = modalOk();
        if (keep === false) return;
        if (keep && typeof keep.then === 'function') {
          el.disabled = true;
          keep.then(function (val) {
            el.disabled = false;
            if (val !== false) closeModal();
          }, function (err) {
            el.disabled = false;
            console.error(err);
            toast('操作失败：' + (err && err.message ? err.message : '网络异常'), true);
          });
          return;
        }
      }
      closeModal(); return;
    }
    const fn = ACTIONS[name];
    if (fn) { try { fn(el, el.dataset, e); } catch (err) { console.error(err); toast('操作失败：' + err.message, true); } }
  });
  document.addEventListener('input', function (e) {
    const t = e.target;
    if (!t || !t.hasAttribute || !t.hasAttribute('data-filter')) return;
    const q = (t.value || '').toLowerCase().trim();
    const target = t.getAttribute('data-filter');
    const rows = document.querySelectorAll(target ? '#' + target + ' [data-row]' : 'tr[data-row]');
    let visibleCount = 0;
    rows.forEach(function (r) {
      const hit = !q || (r.getAttribute('data-text') || '').includes(q) || r.textContent.toLowerCase().includes(q);
      r.style.display = hit ? '' : 'none';
      if (hit) visibleCount++;
    });
    const table = document.getElementById(target);
    if (table && table.classList.contains('data')) {
      const counter = table.parentElement.nextElementSibling?.querySelector('[role="status"]');
      if (counter) counter.textContent = visibleCount ? '共 ' + visibleCount + ' 条记录' : '没有匹配结果，请更换关键词';
    }
  });
  document.addEventListener('change', function (e) {
    const t = e.target;
    if (!t || !t.hasAttribute || !t.hasAttribute('data-select')) return;
    const v = (t.value || '').toLowerCase().trim();
    const area = t.closest('.panel') || document;
    const rows = area.querySelectorAll('tr[data-row]');
    rows.forEach(function (r) {
      const text = (r.getAttribute('data-text') || '').toLowerCase();
      const hit = !v || v === '全部' || v === '全部状态' || v === '全部分类' || text.indexOf(v) >= 0;
      r.style.display = hit ? '' : 'none';
    });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      closeModal();
      if (Store.state.ui.mobileNav) {
        setNav(false);
        document.querySelector('.menu-toggle').focus();
      }
    }
    if (e.key === 'Enter' && e.target.matches('.auth-form input:not([type=checkbox])') && !e.isComposing) {
      const submit = e.target.closest('.auth-form').querySelector('[data-action="do-login"],[data-action="do-register"]');
      if (submit) { e.preventDefault(); submit.click(); }
      return;
    }
    if (e.key === 'Enter' && !e.isComposing && document.querySelector('.modal-backdrop')) {
      const t = e.target;
      if (t && t.tagName === 'INPUT') { e.preventDefault(); const btn = document.querySelector('[data-action="modal-ok"]'); if (btn) btn.click(); }
    }
  });
  window.addEventListener('hashchange', function () { closeModal(); Store.state.ui.mobileNav = false; render(); });

  /* 框架级 actions */
  function setNav(expanded) {
    const button = document.querySelector('.menu-toggle');
    Store.state.ui.mobileNav = expanded;
    button.innerHTML = icon(expanded ? 'x' : 'menu', 19);
    document.getElementById('mobile-nav').classList.toggle('open', expanded);
    button.setAttribute('aria-expanded', String(expanded));
  }
  action('nav-toggle', function () { setNav(!Store.state.ui.mobileNav); });
  action('site-theme', function (button) {
    const dark = Store.state.ui.homeTheme !== 'dark';
    const theme = dark ? 'dark' : 'light';
    Store.state.ui.homeTheme = theme;
    Store.save();
    document.documentElement.dataset.theme = theme;
    button.setAttribute('aria-pressed', String(dark));
    button.innerHTML = themeButtonContent(dark);
    button.title = dark ? '切换日间模式' : '切换夜间模式';
  });
  action('logout', function () {
    Store.state.ui.mobileNav = false;
    if (window.AIYC_API && window.AIYC_API.auth) window.AIYC_API.auth.clearToken();
    Store.logout();
    render();
    toast('已退出登录');
  });
  action('go', function (el, d) { go(d.href); });
  action('reset-demo', function () {
    modal({ title: '重置演示数据', body: '<div class="alert warn">' + icon('alert') + '<span>将清空本地新增的申请、订单、消息与配置修改，恢复到初始示例数据。此操作只影响本浏览器演示环境。</span></div>', okText: '确认重置', onOk: function () { Store.reset(); render(); toast('演示数据已重置'); } });
  });
  action('copy', function (el, d) {
    const txt = d.text || '';
    try { navigator.clipboard.writeText(txt); toast('已复制到剪贴板'); }
    catch (e) { toast('复制失败，请手动选择文本', true); }
  });
  action('no-service', function () {
    toast('该外部业务系统尚未开放接口，首期采用安全跳转或人工处理', true);
  });

  /* ---------------- 启动 ---------------- */
  function boot() {
    Store.load();
    render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.AIYC = {
    icon: icon, logoMark: logoMark, esc: esc, uid: uid, nowStr: nowStr, todayStr: todayStr,
    money: money, orderNo: orderNo, pill: pill, empty: empty, sectionHead: sectionHead,
    table: table, toolbar: toolbar, kpiGrid: kpiGrid, barChart: barChart, donut: donut,
    field: field, formVal: formVal, pageHead: pageHead, modal: modal, closeModal: closeModal,
    toast: toast, register: register, action: action, render: render, go: go,
    Store: Store, NAV: NAV, currentPath: currentPath, currentQuery: currentQuery, PAGES: PAGES, ACTIONS: ACTIONS
  };
})();
