/* 智算云创AICloud · 统一 API 客户端层 (ApiClient)
   双模式自适应架构：
   - driver = 'http'：自动探测到阶段 2 FastAPI 后端 (/api/v1/health) 时启用，所有读写走真实 /api/v1/* REST + WebSocket，数据持久化至 SQLite / PostgreSQL
   - driver = 'mock'：无后端离线打开 index.html 时自动降级至本地 Store / localStorage 演示，零报错兼容 */
(function () {
  'use strict';

  const A = window.AIYC;
  const S = A.Store;
  const st = function () { return S.state; };
  const me = function () { return S.me(); };

  const JWT_KEY = 'aiyc_jwt_token';

  const DISK_RATES = {
    hourly: 0.0008,
    daily: 0.018,
    weekly: 0.11,
    monthly: 0.45
  };

  function billingLabel(mode) {
    return ({ hourly: '按量计费', daily: '包日', weekly: '包周', monthly: '包月' })[mode] || '按量计费';
  }
  function billingUnit(mode) {
    return ({ hourly: '时', daily: '天', weekly: '周', monthly: '个月' })[mode] || '时';
  }
  function unitGpuPrice(product, billing) {
    if (!product) return 0;
    if (billing === 'daily') return product.price_day || +(product.price_hour * 24 * 0.84).toFixed(1);
    if (billing === 'weekly') return product.price_week || +(product.price_hour * 24 * 7 * 0.75).toFixed(1);
    if (billing === 'monthly') return product.price_month || +(product.price_hour * 24 * 30 * 0.65).toFixed(0);
    return product.price_hour;
  }
  function originGpuPrice(product, billing) {
    if (!product || billing === 'hourly') return 0;
    if (billing === 'daily') return +(product.price_hour * 24).toFixed(1);
    if (billing === 'weekly') return +(product.price_hour * 24 * 7).toFixed(1);
    if (billing === 'monthly') return +(product.price_hour * 24 * 30).toFixed(0);
    return 0;
  }
  function calcExpireAt(billing, qty) {
    if (billing === 'hourly') return '按量随用随停';
    const d = new Date();
    if (billing === 'daily') d.setDate(d.getDate() + qty);
    else if (billing === 'weekly') d.setDate(d.getDate() + qty * 7);
    else if (billing === 'monthly') d.setMonth(d.getMonth() + qty);
    const pad = function (n) { return n < 10 ? '0' + n : '' + n; };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function randomPwd() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$';
    let out = 'Ayc';
    for (let i = 0; i < 9; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  }
  function randomToken() {
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    let out = 'aiyc_pat_live_';
    for (let i = 0; i < 28; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  }

  function getToken() {
    try { return localStorage.getItem(JWT_KEY) || ''; } catch (e) { return ''; }
  }
  function setToken(tok) {
    try {
      if (tok) localStorage.setItem(JWT_KEY, tok);
      else localStorage.removeItem(JWT_KEY);
    } catch (e) { }
  }

  function quoteInstance(spec) {
    const p = (st().gpuProducts || []).find(function (x) { return x.id === spec.product_id; }) || st().gpuProducts[0];
    const billing = spec.billing_mode || 'hourly';
    const gpuCount = Math.max(1, Number(spec.gpu_count) || 1);
    const qty = billing === 'hourly' ? 1 : Math.max(1, Number(spec.duration) || 1);
    const diskData = Math.max(50, Number(spec.disk_data_gb) || 100);
    const gpuUnit = unitGpuPrice(p, billing);
    const gpuSub = +(gpuUnit * gpuCount * qty).toFixed(2);
    const originSub = billing === 'hourly' ? gpuSub : +(originGpuPrice(p, billing) * gpuCount * qty).toFixed(2);
    const extraDisk = Math.max(0, diskData - 50);
    const diskSub = +(extraDisk * (DISK_RATES[billing] || DISK_RATES.hourly) * qty).toFixed(2);
    const subtotal = +(gpuSub + diskSub).toFixed(2);
    const savedByPackage = Math.max(0, +(originSub - gpuSub).toFixed(2));

    let voucherDiscount = 0;
    let appliedVoucher = null;
    if (spec.voucher_id && me()) {
      const v = (st().vouchers || []).find(function (x) {
        return x.id === spec.voucher_id && x.user_id === me().id && x.status === '可用';
      });
      if (v) {
        const scopeOk = v.scope.indexOf('包周/包月') >= 0 ? (billing === 'weekly' || billing === 'monthly') : true;
        if (scopeOk && subtotal >= v.min_spend) {
          voucherDiscount = Math.min(v.amount, subtotal);
          appliedVoucher = v;
        }
      }
    }
    const payable = Math.max(0, +(subtotal - voucherDiscount).toFixed(2));
    const minBalanceRequired = billing === 'hourly' ? Math.max(5, +(payable * 2).toFixed(2)) : payable;
    return {
      product: p, qty: qty, gpuUnit: gpuUnit, gpuSub: gpuSub, diskSub: diskSub, extraDisk: extraDisk,
      subtotal: subtotal, savedByPackage: savedByPackage, voucherDiscount: voucherDiscount,
      appliedVoucher: appliedVoucher, payable: payable, upfront: payable, minBalanceRequired: minBalanceRequired
    };
  }

  /* ==================== HTTP 传输层（阶段 2 FastAPI 对接） ==================== */
  async function httpJson(method, path, body, extraHeaders) {
    const headers = Object.assign({ 'Content-Type': 'application/json' }, extraHeaders || {});
    const tok = getToken();
    if (tok && !headers.Authorization) headers.Authorization = 'Bearer ' + tok;
    const opts = { method: method, headers: headers };
    if (body !== undefined && body !== null && method !== 'GET' && method !== 'HEAD') {
      opts.body = JSON.stringify(body);
    }
    const resp = await fetch(API.config.baseUrl + path, opts);
    let payload = null;
    try { payload = await resp.json(); } catch (e) { payload = null; }
    if (!resp.ok || !payload || payload.code !== 'SUCCESS') {
      return {
        ok: false,
        status: resp.status,
        code: (payload && payload.code) || 'HTTP_ERROR',
        error: (payload && payload.message) || ('请求失败 (' + resp.status + ')'),
        data: payload && payload.data
      };
    }
    return { ok: true, data: payload.data, request_id: payload.request_id };
  }

  function applyBootstrap(d) {
    if (!d || !st()) return;
    if (Array.isArray(d.gpuProducts)) st().gpuProducts = d.gpuProducts;
    if (Array.isArray(d.gpuImages)) st().gpuImages = d.gpuImages;
    if (d.user) {
      const u = d.user;
      const idx = (st().users || []).findIndex(function (x) { return x.id === u.id; });
      if (idx >= 0) st().users[idx] = Object.assign({}, st().users[idx], u);
      else st().users.unshift(u);
      st().session = { user_id: u.id, role: u.is_admin ? 'admin' : 'user', at: new Date().toISOString() };
      if (d.wallet) {
        if (!st().wallets) st().wallets = [];
        const wi = st().wallets.findIndex(function (x) { return x.user_id === u.id; });
        if (wi >= 0) st().wallets[wi] = d.wallet;
        else st().wallets.push(d.wallet);
      }
      if (Array.isArray(d.gpuInstances)) {
        st().gpuInstances = (st().gpuInstances || []).filter(function (x) { return x.user_id !== u.id; }).concat(d.gpuInstances);
      }
      if (Array.isArray(d.vouchers)) {
        st().vouchers = (st().vouchers || []).filter(function (x) { return x.user_id !== u.id; }).concat(d.vouchers);
      }
      if (Array.isArray(d.walletTransactions)) {
        st().walletTransactions = (st().walletTransactions || []).filter(function (x) { return x.user_id !== u.id; }).concat(d.walletTransactions);
      }
      if (Array.isArray(d.orders)) {
        st().orders = (st().orders || []).filter(function (x) { return x.user_id !== u.id; }).concat(d.orders);
      }
      if (Array.isArray(d.invoices)) {
        st().invoices = (st().invoices || []).filter(function (x) { return x.user_id !== u.id; }).concat(d.invoices);
      }
      if (Array.isArray(d.apiKeys)) {
        st().apiKeys = (st().apiKeys || []).filter(function (x) { return x.user_id !== u.id; }).concat(d.apiKeys);
      }
      if (Array.isArray(d.messages)) {
        st().messages = (st().messages || []).filter(function (x) { return x.user_id !== u.id; }).concat(d.messages);
      }
      if (Array.isArray(d.paymentTransactions)) {
        st().paymentTransactions = d.paymentTransactions;
      }
      if (d.admin) {
        if (Array.isArray(d.admin.auditLogs)) st().auditLogs = d.admin.auditLogs;
        if (Array.isArray(d.admin.allOrders)) st().orders = d.admin.allOrders;
      }
    }
    S.save();
  }

  async function syncBootstrap() {
    if (API.config.driver !== 'http') return false;
    const res = await httpJson('GET', '/bootstrap');
    if (res.ok && res.data) {
      applyBootstrap(res.data);
      return true;
    }
    return false;
  }

  async function initBackend() {
    if (typeof fetch !== 'function' || window.location.protocol.indexOf('http') !== 0) return;
    try {
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = controller ? setTimeout(function () { controller.abort(); }, 1800) : null;
      const resp = await fetch('/api/v1/health', controller ? { signal: controller.signal } : undefined);
      if (timer) clearTimeout(timer);
      if (!resp.ok) return;
      const json = await resp.json();
      if (!json || json.code !== 'SUCCESS') return;

      API.config.driver = 'http';
      API.config.backendInfo = json.data || {};

      /* 若尚无 JWT 且本地处于默认 demo 自动登录态，自动签发真实 JWT 会话 */
      if (!getToken() && st() && st().session && st().session.user_id === 'u_1001') {
        const loginRes = await httpJson('POST', '/auth/login', { username: 'demo', password: 'demo123456' });
        if (loginRes.ok && loginRes.data && loginRes.data.access_token) {
          setToken(loginRes.data.access_token);
        }
      }
      /* 若已有 JWT，校验并从真实数据库同步全部业务数据；若无 JWT 且已退出则保持未登录 */
      if (getToken()) {
        const synced = await syncBootstrap();
        if (!synced) {
          setToken('');
          st().session = null;
          S.save();
        }
      } else {
        await syncBootstrap();
      }
      A.render(true);
    } catch (e) {
      /* 离线静态模式保持 driver = 'mock' */
    }
  }

  /* ==================== 统一 API 客户端（Mock / Http 双驱动） ==================== */
  const API = {
    config: {
      driver: 'mock', /* 自动探测 /api/v1/health 后升级为 'http' */
      baseUrl: '/api/v1',
      backendInfo: null
    },

    syncBootstrap: syncBootstrap,
    initBackend: initBackend,
    getToken: getToken,

    pricing: {
      unitGpuPrice: unitGpuPrice,
      originGpuPrice: originGpuPrice,
      calcExpireAt: calcExpireAt,
      quote: quoteInstance,
      billingLabel: billingLabel,
      billingUnit: billingUnit,
      DISK_RATES: DISK_RATES
    },

    /* GET /api/v1/gpu/nodes */
    nodes: {
      list: function (filters) {
        filters = filters || {};
        let list = (st().gpuProducts || []).filter(function (p) {
          if (filters.region && filters.region !== '全部区域' && p.region !== filters.region) return false;
          if (filters.series && filters.series !== '全部机型' && p.series !== filters.series) return false;
          if (filters.onlyAvailable && p.stock < (filters.gpuCount || 1)) return false;
          return true;
        });
        const billing = filters.billing || 'hourly';
        const sortBy = filters.sortBy || 'price_asc';
        list.sort(function (a, b) {
          if (sortBy === 'vram_desc') return (b.vram_gb || 0) - (a.vram_gb || 0);
          if (sortBy === 'stock_desc') return (b.stock || 0) - (a.stock || 0);
          return unitGpuPrice(a, billing) - unitGpuPrice(b, billing);
        });
        return list;
      },
      get: function (id) {
        return (st().gpuProducts || []).find(function (x) { return x.id === id; }) || st().gpuProducts[0];
      },
      /* PATCH /api/v1/admin/gpu/nodes/:id */
      updateAdminPricing: function (id, patch) {
        if (API.config.driver === 'http') {
          return httpJson('PATCH', '/admin/gpu/nodes/' + encodeURIComponent(id), patch).then(async function (res) {
            if (res.ok) await syncBootstrap();
            return res;
          });
        }
        const g = (st().gpuProducts || []).find(function (x) { return x.id === id; });
        if (!g) return { ok: false, error: '算力节点不存在' };
        if (patch.price_hour !== undefined && Number(patch.price_hour) > 0) g.price_hour = Number(patch.price_hour);
        if (patch.price_day !== undefined && Number(patch.price_day) > 0) g.price_day = Number(patch.price_day);
        if (patch.price_week !== undefined && Number(patch.price_week) > 0) g.price_week = Number(patch.price_week);
        if (patch.price_month !== undefined && Number(patch.price_month) > 0) g.price_month = Number(patch.price_month);
        if (patch.stock !== undefined) g.stock = Math.max(0, Number(patch.stock) || 0);
        if (patch.rent_status) g.rent_status = patch.rent_status;
        S.save();
        S.audit('算力产品管理', '编辑算力产品', g.name);
        return { ok: true, data: g };
      }
    },

    /* /api/v1/images */
    images: {
      list: function (imgType, query) {
        const u = me();
        const q = (query || '').toLowerCase().trim();
        return (st().gpuImages || []).filter(function (x) {
          if (imgType && x.imgType !== imgType) return false;
          if (x.imgType === '03' && x.owner_id && u && x.owner_id !== u.id) return false;
          if (!q) return true;
          return (x.name + ' ' + x.id + ' ' + x.framework + ' ' + x.cuda + ' ' + (x.desc || '') + ' ' + (x.tags || []).join(' ')).toLowerCase().indexOf(q) >= 0;
        });
      },
      get: function (id) {
        return (st().gpuImages || []).find(function (x) { return x.id === id; }) || st().gpuImages[0];
      },
      importDocker: function (payload) {
        if (API.config.driver === 'http') {
          return httpJson('POST', '/images/import', payload).then(async function (res) {
            if (res.ok) await syncBootstrap();
            return res;
          });
        }
        const u = me(); if (!u) return { ok: false, error: '未登录' };
        const newId = 'IMGCUST' + A.orderNo().slice(3) + Math.floor(100 + Math.random() * 899);
        const ports = (payload.ports || '8888 (JupyterLab)').split(/[,，]/).map(function (x) { return x.trim(); }).filter(Boolean);
        const item = {
          id: newId, imgType: '03', category: '我的镜像', name: payload.name,
          os: 'Ubuntu 22.04 LTS', framework: 'Docker Custom', cuda: payload.cuda || '12.4', python: '3.11',
          size_gb: 18.6, min_vram: Number(payload.min_vram) || 24, ports: ports,
          desc: payload.desc || '通过 Harbor / Docker 仓库导入的自定义算力镜像。',
          tags: ['Docker 导入', '私有镜像'], official: false, owner_id: u.id,
          docker_uri: payload.docker_uri, created_at: A.nowStr()
        };
        S.add('gpuImages', item);
        S.audit('镜像中心', '导入 Docker 镜像 ' + item.name, newId);
        return { ok: true, data: item };
      },
      updateCustom: function (id, patch) {
        if (API.config.driver === 'http') {
          return httpJson('PATCH', '/images/' + encodeURIComponent(id), patch).then(async function (res) {
            if (res.ok) await syncBootstrap();
            return res;
          });
        }
        const im = API.images.get(id); if (!im) return { ok: false, error: '镜像不存在' };
        if (patch.name) im.name = patch.name;
        if (patch.desc !== undefined) im.desc = patch.desc;
        S.save();
        return { ok: true, data: im };
      },
      removeCustom: function (id) {
        if (API.config.driver === 'http') {
          return httpJson('DELETE', '/images/' + encodeURIComponent(id)).then(async function (res) {
            if (res.ok) await syncBootstrap();
            return res;
          });
        }
        st().gpuImages = (st().gpuImages || []).filter(function (x) { return x.id !== id; });
        S.audit('镜像中心', '删除私有镜像', id);
        S.save();
        return { ok: true };
      }
    },

    /* /api/v1/wallet */
    wallet: {
      get: function () {
        const u = me();
        return u ? S.wallet(u.id) : { balance: 0, frozen: 0, total_recharged: 0, total_spent: 0 };
      },
      listTransactions: function () {
        const u = me(); if (!u) return [];
        return (st().walletTransactions || []).filter(function (x) { return x.user_id === u.id; });
      },
      recharge: function (amount, channel) {
        if (API.config.driver === 'http') {
          const idem = 'web_rch_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
          return httpJson('POST', '/wallet/recharge', { amount: Number(amount), channel: channel, auto_settle_sandbox: true }, { 'Idempotency-Key': idem }).then(async function (res) {
            if (res.ok) await syncBootstrap();
            return res;
          });
        }
        const u = me(); if (!u) return { ok: false, error: '未登录' };
        const amt = Number(amount) || 0;
        if (amt < 10) return { ok: false, error: '单次充值金额不能低于 ¥10' };
        const w = S.wallet(u.id);
        w.balance = +(w.balance + amt).toFixed(2);
        w.total_recharged = +(w.total_recharged + amt).toFixed(2);
        w.updated_at = A.nowStr();
        const ref = 'RCH' + A.orderNo().slice(3);
        S.add('walletTransactions', {
          id: A.uid('wt'), user_id: u.id, type: '充值', title: channel + '在线充值',
          amount: amt, balance_after: w.balance, ref_no: ref, channel: channel, created_at: A.nowStr()
        });
        S.add('paymentTransactions', {
          id: A.uid('p'), order_no: ref, channel: channel, amount: amt, status: '成功',
          idempotency_key: 'idem_' + ref.slice(-10), created_at: A.nowStr()
        });
        let bonus = 0;
        if (amt >= 500) {
          bonus = amt >= 1000 ? 50 : 20;
          S.add('vouchers', {
            id: A.uid('vc'), user_id: u.id, name: '满充赠送算力代金券', amount: bonus,
            min_spend: bonus * 2, scope: '全计费方式通用', expire_at: '2027-03-31', status: '可用'
          });
        }
        S.notify('充值成功到账', '通过' + channel + '成功充值 ' + A.money(amt) + '，当前可用余额 ' + A.money(w.balance) + '。', '订单');
        S.audit('费用钱包', '在线充值 ' + A.money(amt), ref);
        S.save();
        return { ok: true, data: { balance: w.balance, ref_no: ref, bonus: bonus } };
      },
      claimDevVoucher: function () {
        if (API.config.driver === 'http') {
          return httpJson('POST', '/wallet/vouchers/claim').then(async function (res) {
            if (res.ok) await syncBootstrap();
            return res;
          });
        }
        const u = me(); if (!u) return { ok: false, error: '未登录' };
        const exists = (st().vouchers || []).some(function (v) { return v.user_id === u.id && v.name === '开发者算力补贴券'; });
        if (exists) return { ok: false, error: '您已领取过该开发者补贴券' };
        const v = {
          id: A.uid('vc'), user_id: u.id, name: '开发者算力补贴券', amount: 100,
          min_spend: 200, scope: '全计费方式通用', expire_at: '2027-03-31', status: '可用'
        };
        S.add('vouchers', v);
        S.notify('代金券到账', '开发者算力补贴券（¥100，满 ¥200 可用）已发放至您的账户。', '系统');
        return { ok: true, data: v };
      },
      applyInvoice: function (title, type, amount) {
        if (API.config.driver === 'http') {
          return httpJson('POST', '/wallet/invoices', { title: title, type: type, amount: Number(amount) }).then(async function (res) {
            if (res.ok) await syncBootstrap();
            return res;
          });
        }
        const u = me(); if (!u) return { ok: false, error: '未登录' };
        const amt = Number(amount) || 0;
        if (!title || amt <= 0) return { ok: false, error: '请填写有效发票抬头与金额' };
        const inv = { id: A.uid('inv'), user_id: u.id, title: title, type: type, amount: amt, status: '已开具', created_at: A.nowStr() };
        S.add('invoices', inv);
        S.audit('费用钱包', '申请开具电子发票', title + ' ' + A.money(amt));
        return { ok: true, data: inv };
      }
    },

    /* /api/v1/instances */
    instances: {
      list: function (statusFilter, query) {
        const u = me(); if (!u) return [];
        const q = (query || '').toLowerCase().trim();
        return (st().gpuInstances || []).filter(function (x) {
          if (x.user_id !== u.id) return false;
          if (statusFilter === '运行中' && x.status !== '运行中' && x.status !== '启动中' && x.status !== '重启中') return false;
          if (statusFilter === '无卡模式' && x.status !== '无卡模式') return false;
          if (statusFilter === '已关机' && x.status !== '已关机') return false;
          if (!q) return true;
          return (x.name + ' ' + x.id + ' ' + x.gpu_name + ' ' + x.image_name + ' ' + x.region).toLowerCase().indexOf(q) >= 0;
        });
      },
      get: function (id) {
        return (st().gpuInstances || []).find(function (x) { return x.id === id; });
      },
      terminalWsUrl: function (id) {
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        return proto + '//' + window.location.host + API.config.baseUrl + '/instances/' + encodeURIComponent(id) + '/terminal?token=' + encodeURIComponent(getToken());
      },
      create: function (spec) {
        if (API.config.driver === 'http') {
          const idem = 'web_ins_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
          return httpJson('POST', '/instances', spec, { 'Idempotency-Key': idem }).then(async function (res) {
            if (res.ok) await syncBootstrap();
            return res;
          });
        }
        const u = me(); if (!u) return { ok: false, error: '请先登录' };
        const p = API.nodes.get(spec.product_id);
        const im = API.images.get(spec.image_id);
        const gpuCount = Math.max(1, Number(spec.gpu_count) || 1);
        if (!p || p.stock < gpuCount) return { ok: false, error: '当前节点可用卡数不足，请更换节点或卡数' };

        const q = quoteInstance(spec);
        const w = S.wallet(u.id);
        if (w.balance < q.minBalanceRequired) {
          return { ok: false, code: 'INSUFFICIENT_BALANCE', required: q.minBalanceRequired, error: '账户可用余额不足（需 ≥ ' + A.money(q.minBalanceRequired) + '）' };
        }

        w.balance = +(w.balance - q.upfront).toFixed(2);
        w.total_spent = +(w.total_spent + q.upfront).toFixed(2);
        w.updated_at = A.nowStr();
        if (q.appliedVoucher) q.appliedVoucher.status = '已使用';

        p.stock = Math.max(0, p.stock - gpuCount);
        if (p.stock === 0) p.rent_status = '需预约';

        const instId = 'ins-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + Math.random().toString(36).slice(2, 6);
        const autoName = (p.series || 'gpu').toLowerCase().replace(/\s+/g, '') + '-' + (im.framework || 'ai').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) + '-' + instId.slice(-3);
        const finalName = (spec.name || '').trim() || autoName;
        const sshPort = 30000 + Math.floor(Math.random() * 25000);
        const ports = (im.ports || ['8888 (JupyterLab)']).map(function (pt) {
          const num = parseInt(pt, 10) || 8888;
          const label = pt.replace(/^\d+\s*\(?|\)?$/g, '').trim() || ('端口 ' + num);
          return { port: num, name: label, url: 'https://' + instId.slice(-6) + '-' + num + '.app.aiyunchuang.gpu' };
        });

        const billing = spec.billing_mode || 'hourly';
        const bLabel = billingLabel(billing);
        const bUnit = billingUnit(billing);
        const newInst = {
          id: instId, user_id: u.id, name: finalName,
          product_id: p.id, gpu_name: p.name, vram_gb: p.vram_gb || 24, gpu_count: gpuCount,
          cpu_cores: (p.cpu_cores || 16) * gpuCount, ram_gb: (p.ram_gb || 64) * gpuCount,
          disk_sys: 30, disk_data: Math.max(50, Number(spec.disk_data_gb) || 100), shared_mount: !!spec.shared_mount,
          region: p.region, node_id: p.node_id,
          image_id: im.id, image_name: im.name, image_type: im.imgType, cuda: im.cuda || '12.4',
          billing_mode: billing, billing_label: bLabel, duration_qty: q.qty,
          unit_price: q.gpuUnit, disk_hour_price: +(q.extraDisk * DISK_RATES.hourly).toFixed(3),
          spent_amount: q.upfront, auto_shutdown: billing === 'hourly' ? (spec.auto_shutdown || '6 小时后自动关机') : '包期不自动关机',
          auto_renew: billing !== 'hourly' ? !!spec.auto_renew : false,
          status: '启动中', no_gpu_mode: false,
          ssh_host: 'connect.' + (p.region_code || 'hz') + '1.aiyunchuang.gpu', ssh_port: sshPort, ssh_user: 'root', ssh_pwd: randomPwd(),
          jupyter_url: 'https://' + instId.slice(-6) + '.jupyter.aiyunchuang.gpu/?token=' + Math.random().toString(16).slice(2, 14),
          ports: ports,
          metrics: { gpu_util: 12, vram_used: 2.1, temp: 44, power: 118, cpu_util: 18, ram_used: 8.4, disk_used: +(im.size_gb * 0.6).toFixed(1) },
          created_at: A.nowStr(), expire_at: calcExpireAt(billing, q.qty)
        };
        S.add('gpuInstances', newInst);

        const ordNo = A.orderNo();
        S.add('orders', {
          id: A.uid('o'), order_no: ordNo, user_id: u.id, user_name: u.realname, tenant_id: u.tenant_id || null,
          item: p.name + ' × ' + gpuCount + ' · ' + bLabel + (billing !== 'hourly' ? '（' + q.qty + bUnit + '）' : '') + ' · ' + im.name,
          category: 'AI算力', billing_mode: bLabel, total_amount: q.upfront,
          status: '进行中', payment_status: '已支付', created_at: A.nowStr(), source: '自助控制台'
        });
        S.add('walletTransactions', {
          id: A.uid('wt'), user_id: u.id, type: '消费',
          title: '创建实例 · ' + finalName + '（' + bLabel + (q.voucherDiscount ? '，券减¥' + q.voucherDiscount : '') + '）',
          amount: -q.upfront, balance_after: w.balance, ref_no: ordNo, channel: '余额扣款', created_at: A.nowStr()
        });
        S.add('paymentTransactions', {
          id: A.uid('p'), order_no: ordNo, channel: '账户余额', amount: q.upfront, status: '成功',
          idempotency_key: 'idem_' + ordNo.slice(-10), created_at: A.nowStr()
        });
        S.notify('GPU 实例创建成功', '实例 ' + finalName + '（' + p.name + ' × ' + gpuCount + '，' + bLabel + '）已扣款 ' + A.money(q.upfront) + '，正在拉取镜像启动。', '服务');
        S.audit('容器实例', '创建并开机 ' + finalName, instId);
        S.save();
        return { ok: true, data: newInst };
      },
      stop: function (id) {
        if (API.config.driver === 'http') {
          return httpJson('POST', '/instances/' + encodeURIComponent(id) + '/stop').then(async function (res) {
            if (res.ok) await syncBootstrap();
            return res;
          });
        }
        const ins = API.instances.get(id); if (!ins) return { ok: false, error: '实例不存在' };
        if (ins.status === '运行中') {
          const p = API.nodes.get(ins.product_id);
          if (p) { p.stock = Math.min(p.total_cards || 8, p.stock + ins.gpu_count); p.rent_status = '可租'; }
        }
        ins.status = '已关机'; ins.no_gpu_mode = false;
        ins.metrics.gpu_util = 0; ins.metrics.vram_used = 0; ins.metrics.cpu_util = 0; ins.metrics.ram_used = 0;
        S.audit('容器实例', '关机实例', ins.id);
        S.save();
        return { ok: true, data: ins };
      },
      start: function (id) {
        if (API.config.driver === 'http') {
          return httpJson('POST', '/instances/' + encodeURIComponent(id) + '/start').then(async function (res) {
            if (res.ok) await syncBootstrap();
            return res;
          });
        }
        const ins = API.instances.get(id); if (!ins) return { ok: false, error: '实例不存在' };
        const w = S.wallet(me().id);
        if (ins.billing_mode === 'hourly' && w.balance < 5) {
          return { ok: false, code: 'INSUFFICIENT_BALANCE', error: '账户余额不足 ¥5，请先充值后再开机' };
        }
        const p = API.nodes.get(ins.product_id);
        if (p && p.stock < ins.gpu_count) {
          return { ok: false, error: '当前宿主机余卡不足，可使用「无卡模式开机」导出数据或稍后重试' };
        }
        if (p) { p.stock = Math.max(0, p.stock - ins.gpu_count); if (p.stock === 0) p.rent_status = '需预约'; }
        ins.status = '启动中'; ins.no_gpu_mode = false;
        S.audit('容器实例', '开机实例', ins.id);
        S.save();
        return { ok: true, data: ins };
      },
      startNoGpu: function (id) {
        if (API.config.driver === 'http') {
          return httpJson('POST', '/instances/' + encodeURIComponent(id) + '/start-nogpu').then(async function (res) {
            if (res.ok) await syncBootstrap();
            return res;
          });
        }
        const ins = API.instances.get(id); if (!ins) return { ok: false, error: '实例不存在' };
        ins.status = '无卡模式'; ins.no_gpu_mode = true;
        ins.metrics.gpu_util = 0; ins.metrics.vram_used = 0; ins.metrics.cpu_util = 12; ins.metrics.ram_used = 4.2;
        S.audit('容器实例', '无卡模式开机', ins.id);
        S.save();
        return { ok: true, data: ins };
      },
      restart: function (id) {
        if (API.config.driver === 'http') {
          return httpJson('POST', '/instances/' + encodeURIComponent(id) + '/restart').then(async function (res) {
            if (res.ok) await syncBootstrap();
            return res;
          });
        }
        const ins = API.instances.get(id); if (!ins) return { ok: false, error: '实例不存在' };
        const prev = ins.status;
        ins.status = '重启中';
        S.save();
        return { ok: true, data: ins, prevStatus: prev };
      },
      markReady: function (id, status, metricsPatch, auditAction) {
        if (API.config.driver === 'http') return { ok: true };
        const ins = API.instances.get(id);
        if (!ins) return { ok: false, error: '实例不存在' };
        ins.status = status || '运行中';
        if (metricsPatch && ins.metrics) {
          Object.keys(metricsPatch).forEach(function (k) { ins.metrics[k] = metricsPatch[k]; });
        }
        if (auditAction) S.audit('容器实例', auditAction, ins.id);
        S.save();
        return { ok: true, data: ins };
      },
      changeImage: function (id, newImgId) {
        if (API.config.driver === 'http') {
          return httpJson('POST', '/instances/' + encodeURIComponent(id) + '/change-image', { image_id: newImgId }).then(async function (res) {
            if (res.ok) await syncBootstrap();
            return res.ok ? { ok: true, data: res.data.image } : res;
          });
        }
        const ins = API.instances.get(id);
        const targetImg = API.images.get(newImgId);
        if (!ins || !targetImg) return { ok: false, error: '参数无效' };
        ins.image_id = targetImg.id; ins.image_name = targetImg.name;
        ins.image_type = targetImg.imgType; ins.cuda = targetImg.cuda || '12.4';
        S.audit('容器实例', '更换镜像为 ' + targetImg.name, ins.id);
        S.notify('镜像更换完成', '实例 ' + ins.name + ' 已切换至镜像「' + targetImg.name + '」，数据盘文件已保留。', '服务');
        S.save();
        return { ok: true, data: targetImg };
      },
      saveImage: function (id, name, tagsStr, desc) {
        if (API.config.driver === 'http') {
          return httpJson('POST', '/instances/' + encodeURIComponent(id) + '/save-image', { name: name, tags: tagsStr || '私有镜像', desc: desc || '' }).then(async function (res) {
            if (res.ok) await syncBootstrap();
            return res;
          });
        }
        const ins = API.instances.get(id); const u = me();
        if (!ins || !u || !name) return { ok: false, error: '请填写镜像名称' };
        const newId = 'IMGCUST' + A.orderNo().slice(3) + Math.floor(100 + Math.random() * 899);
        const tags = (tagsStr || '私有镜像').split(/[,，]/).map(function (x) { return x.trim(); }).filter(Boolean);
        const item = {
          id: newId, imgType: '03', category: '我的镜像', name: name,
          os: 'Ubuntu 22.04 LTS', framework: 'Custom Snapshot', cuda: ins.cuda || '12.4', python: '3.11',
          size_gb: +(15 + Math.random() * 12).toFixed(1), min_vram: ins.vram_gb || 24,
          ports: (ins.ports || []).map(function (pt) { return pt.port + ' (' + pt.name + ')'; }),
          desc: desc || '从实例保存的私有镜像',
          tags: tags, official: false, owner_id: u.id, source_instance: ins.id,
          docker_uri: 'harbor.aiyunchuang.internal/' + u.username + '/' + name.toLowerCase().replace(/[^a-z0-9-_]/g, '') + ':latest',
          created_at: A.nowStr()
        };
        S.add('gpuImages', item);
        S.notify('私有镜像保存成功', '已将实例 ' + ins.name + ' 打包为「' + name + '」，可前往镜像中心一键创建新实例。', '服务');
        S.audit('镜像中心', '从实例保存镜像 ' + name, newId);
        return { ok: true, data: item };
      },
      expandDisk: function (id, addGb) {
        if (API.config.driver === 'http') {
          return httpJson('POST', '/instances/' + encodeURIComponent(id) + '/expand-disk', { add_gb: Number(addGb) || 100 }).then(async function (res) {
            if (res.ok) await syncBootstrap();
            return res;
          });
        }
        const ins = API.instances.get(id); if (!ins) return { ok: false, error: '实例不存在' };
        const gb = Number(addGb) || 100;
        const fee = +(gb * 0.45).toFixed(2);
        const w = S.wallet(me().id);
        if (w.balance < fee) return { ok: false, error: '余额不足，需要 ' + A.money(fee) };
        w.balance = +(w.balance - fee).toFixed(2);
        w.total_spent = +(w.total_spent + fee).toFixed(2);
        ins.disk_data += gb;
        ins.spent_amount = +(ins.spent_amount + fee).toFixed(2);
        S.add('walletTransactions', { id: A.uid('wt'), user_id: me().id, type: '消费', title: '数据盘扩容 +' + gb + 'GB · ' + ins.name, amount: -fee, balance_after: w.balance, ref_no: A.orderNo(), channel: '余额扣款', created_at: A.nowStr() });
        S.audit('容器实例', '扩容数据盘 +' + gb + 'GB', ins.id);
        S.save();
        return { ok: true, data: { disk_data: ins.disk_data, fee: fee } };
      },
      renew: function (id, mode, qty) {
        if (API.config.driver === 'http') {
          return httpJson('POST', '/instances/' + encodeURIComponent(id) + '/renew', { billing_mode: mode, duration: Number(qty) || 1 }).then(async function (res) {
            if (res.ok) await syncBootstrap();
            return res;
          });
        }
        const ins = API.instances.get(id); if (!ins) return { ok: false, error: '实例不存在' };
        const p = API.nodes.get(ins.product_id);
        const n = Math.max(1, Number(qty) || 1);
        const unit = unitGpuPrice(p, mode);
        const total = +(unit * ins.gpu_count * n).toFixed(2);
        const w = S.wallet(me().id);
        if (w.balance < total) return { ok: false, error: '余额不足（需 ' + A.money(total) + '），请先充值' };
        const bLabel = billingLabel(mode);
        const bUnit = billingUnit(mode);
        w.balance = +(w.balance - total).toFixed(2);
        w.total_spent = +(w.total_spent + total).toFixed(2);
        ins.billing_mode = mode; ins.billing_label = bLabel; ins.unit_price = unit;
        ins.expire_at = calcExpireAt(mode, n);
        ins.spent_amount = +(ins.spent_amount + total).toFixed(2);
        const ref = A.orderNo();
        S.add('orders', { id: A.uid('o'), order_no: ref, user_id: me().id, user_name: me().realname, tenant_id: null, item: ins.name + ' · ' + bLabel + '续费 (' + n + bUnit + ')', category: 'AI算力', billing_mode: bLabel, total_amount: total, status: '已完成', payment_status: '已支付', created_at: A.nowStr(), source: '自助控制台' });
        S.add('walletTransactions', { id: A.uid('wt'), user_id: me().id, type: '消费', title: '实例' + bLabel + '续费 · ' + ins.name, amount: -total, balance_after: w.balance, ref_no: ref, channel: '余额扣款', created_at: A.nowStr() });
        S.audit('容器实例', bLabel + '续费 ' + A.money(total), ins.id);
        S.save();
        return { ok: true, data: { billing_label: bLabel, expire_at: ins.expire_at, total: total } };
      },
      release: function (id) {
        if (API.config.driver === 'http') {
          return httpJson('DELETE', '/instances/' + encodeURIComponent(id)).then(async function (res) {
            if (res.ok) await syncBootstrap();
            return res;
          });
        }
        const ins = API.instances.get(id); if (!ins) return { ok: false, error: '实例不存在' };
        const refund = ins.billing_mode !== 'hourly' ? +(ins.unit_price * ins.gpu_count * 0.25).toFixed(2) : 0;
        if (ins.status === '运行中' || ins.status === '启动中') {
          const p = API.nodes.get(ins.product_id);
          if (p) { p.stock = Math.min(p.total_cards || 8, p.stock + ins.gpu_count); p.rent_status = '可租'; }
        }
        st().gpuInstances = (st().gpuInstances || []).filter(function (x) { return x.id !== ins.id; });
        if (refund > 0) {
          const w = S.wallet(me().id);
          w.balance = +(w.balance + refund).toFixed(2);
          S.add('walletTransactions', { id: A.uid('wt'), user_id: me().id, type: '退款', title: '释放包期实例按比例退费 · ' + ins.name, amount: refund, balance_after: w.balance, ref_no: 'REF' + A.orderNo().slice(3), channel: '原路退回余额', created_at: A.nowStr() });
        }
        S.notify('实例已释放', '实例 ' + ins.name + ' 已释放销毁' + (refund > 0 ? '，包期剩余费用 ' + A.money(refund) + ' 已退回余额。' : '，GPU 计费已停止。'), '服务');
        S.audit('容器实例', '释放实例', ins.id);
        S.save();
        return { ok: true, data: { name: ins.name, refund: refund } };
      },
      addPort: function (id, port, name) {
        if (API.config.driver === 'http') {
          return httpJson('POST', '/instances/' + encodeURIComponent(id) + '/ports', { port: parseInt(port, 10), name: name || '' }).then(async function (res) {
            if (res.ok) await syncBootstrap();
            return res;
          });
        }
        const ins = API.instances.get(id); if (!ins) return { ok: false, error: '实例不存在' };
        const pt = parseInt(port, 10);
        if (!pt || pt < 1 || pt > 65535) return { ok: false, error: '请输入 1~65535 之间的有效端口号' };
        if (!ins.ports) ins.ports = [];
        if (ins.ports.some(function (x) { return x.port === pt; })) return { ok: false, error: '该端口已配置映射' };
        const entry = { port: pt, name: name || ('服务 ' + pt), url: 'https://' + ins.id.slice(-6) + '-' + pt + '.app.aiyunchuang.gpu' };
        ins.ports.push(entry);
        S.save();
        return { ok: true, data: entry };
      }
    },

    /* /api/v1/auth/tokens（个人访问令牌 PAT，供 aiyc CLI 使用） */
    apiKeys: {
      list: function () {
        const u = me(); if (!u) return [];
        return (st().apiKeys || []).filter(function (k) { return k.user_id === u.id; });
      },
      create: function (name, scopes) {
        if (API.config.driver === 'http') {
          return httpJson('POST', '/auth/tokens', { name: name, scopes: scopes }).then(async function (res) {
            if (!res.ok) return res;
            await syncBootstrap();
            return { ok: true, data: res.data.token, plainToken: res.data.plain_token };
          });
        }
        const u = me(); if (!u) return { ok: false, error: '未登录' };
        if (!name) return { ok: false, error: '请填写 Token 备注名' };
        const fullToken = randomToken();
        const masked = fullToken.slice(0, 14) + '••••••••' + fullToken.slice(-4);
        const rec = {
          id: A.uid('pat'), user_id: u.id, name: name, prefix: masked,
          scopes: scopes || 'gpu:read gpu:write image:write wallet:read',
          created_at: A.nowStr(), last_used: '尚未使用', status: '有效'
        };
        S.add('apiKeys', rec);
        S.audit('开发者令牌', '创建 CLI API Key ' + name, rec.id);
        return { ok: true, data: rec, plainToken: fullToken };
      },
      revoke: function (id) {
        if (API.config.driver === 'http') {
          return httpJson('DELETE', '/auth/tokens/' + encodeURIComponent(id)).then(async function (res) {
            if (res.ok) await syncBootstrap();
            return res;
          });
        }
        const k = (st().apiKeys || []).find(function (x) { return x.id === id; });
        if (!k) return { ok: false, error: '令牌不存在' };
        k.status = '已吊销';
        S.audit('开发者令牌', '吊销 CLI API Key ' + k.name, id);
        S.save();
        return { ok: true };
      }
    },

    /* /api/v1/auth（统一认证命名空间） */
    auth: {
      me: me,
      clearToken: function () { setToken(''); },
      login: function (username, password) {
        if (API.config.driver === 'http') {
          return httpJson('POST', '/auth/login', { username: username, password: password }).then(async function (res) {
            if (!res.ok) return { ok: false, msg: res.error };
            setToken(res.data.access_token);
            await syncBootstrap();
            return { ok: true, user: res.data.user };
          });
        }
        return S.login(username, password);
      },
      register: function (payload) {
        if (API.config.driver === 'http') {
          return httpJson('POST', '/auth/register', payload).then(async function (res) {
            if (!res.ok) return { ok: false, msg: res.error };
            setToken(res.data.access_token);
            await syncBootstrap();
            return { ok: true, user: res.data.user };
          });
        }
        const id = A.uid('u');
        S.add('users', { id: id, username: payload.username, realname: payload.realname, phone: payload.phone, email: payload.email, password_hash: payload.password, status: 1, role: payload.accountType || '个人开发者', tenant_id: null, created_at: A.nowStr(), last_login: A.nowStr() });
        S.state.session = { user_id: id, role: 'user', at: new Date().toISOString() }; S.save();
        return { ok: true, user: S.me() };
      },
      listApiKeys: function () { return API.apiKeys.list(); },
      createApiKey: function (name, scopes) { return API.apiKeys.create(name, scopes); },
      revokeApiKey: function (id) { return API.apiKeys.revoke(id); }
    },

    /* CLI 命令生成器（确保 Web 选配参数与未来 aiyc CLI 1:1 严格对齐） */
    cli: {
      buildCreateCommand: function (cfg, product, image) {
        const parts = ['aiyc instance create'];
        if (product) parts.push('--node ' + product.node_id);
        parts.push('--gpu-count ' + (cfg.gpuCount || 1));
        parts.push('--billing ' + (cfg.billing || 'hourly'));
        if (cfg.billing && cfg.billing !== 'hourly' && cfg.duration > 1) parts.push('--duration ' + cfg.duration);
        if (image) parts.push('--image ' + image.id);
        if (cfg.diskData && cfg.diskData !== 100) parts.push('--disk ' + cfg.diskData);
        if (cfg.sharedMount) parts.push('--mount-shared');
        if (cfg.instanceName && cfg.instanceName.trim()) parts.push('--name ' + cfg.instanceName.trim());
        return parts.join(' ');
      }
    }
  };

  window.AIYC_API = API;

  /* 页面就绪后静默探测阶段 2 FastAPI 后端 */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { initBackend(); });
  } else {
    setTimeout(initBackend, 0);
  }
})();
