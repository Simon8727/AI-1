/* 智算云创AICloud · BuddyGPU 风格自助云算力控制台
   完整实现 4 大闭环：
   1. 算力选配与租赁（按量计费 / 包日 / 包周 / 包月 + 区域/卡数/磁盘/代金券/底部结算栏）
   2. 钱包充值与费用账单（全局充值弹窗、微信/支付宝/对公、代金券、流水与电子发票）
   3. 镜像中心（基础镜像 01 / 应用镜像 02 / 我的镜像 03 + URL img/imgType 深度预选 + 导入/快照/换镜像）
   4. 容器实例生命周期（创建启动、开机/关机/无卡开机/重启、JupyterLab、SSH、交互式 Web Terminal、端口转发、扩容、续费转包期、监控与释放） */
(function () {
  'use strict';
  const A = window.AIYC;
  const I = A.icon, esc = A.esc, reg = A.register, act = A.action, S = A.Store;
  const st = function () { return S.state; };
  const me = function () { return S.me(); };

  /* ==================== 计费模式定义（按量 / 包日 / 包周 / 包月） ==================== */
  const BILLING_MODES = [
    { key: 'hourly', name: '按量计费', short: '按小时', tag: '随开随停', tagClass: 'hot', desc: '按实际使用时长结算，关机即停收 GPU 费用，适合调试与短时任务', unit: '时', maxQty: 1, discountText: '灵活弹性' },
    { key: 'daily', name: '包日', short: '按天', tag: '约 8.4 折', tagClass: '', desc: '连续 24 小时独占算力，适合 1~15 天短期训练与批量推理', unit: '天', maxQty: 15, discountText: '相比按量省 ~16%' },
    { key: 'weekly', name: '包周', short: '按周', tag: '约 7.5 折', tagClass: '', desc: '周租高性价比方案，适合 1~8 周模型微调、实验与短剧批量出图', unit: '周', maxQty: 8, discountText: '相比按量省 ~25%' },
    { key: 'monthly', name: '包月', short: '按月', tag: '约 6.5 折 · 推荐', tagClass: 'hot', desc: '长期稳定运行首选，成本最低，适合在线推理与生产部署', unit: '个月', maxQty: 12, discountText: '相比按量省 ~35%' }
  ];

  const DISK_PRICE_PER_GB_HOUR = 0.0008; /* ¥0.0008 / GB / 小时（约 ¥0.58 / GB / 月） */
  const DISK_PRICE_PER_GB_DAY = 0.018;
  const DISK_PRICE_PER_GB_WEEK = 0.11;
  const DISK_PRICE_PER_GB_MONTH = 0.45;

  /* 选配页本地交互状态（跨 rerender 保持） */
  const cfg = {
    billing: 'hourly',      /* hourly | daily | weekly | monthly */
    duration: 1,
    autoRenew: true,
    region: '全部区域',
    series: '全部机型',
    gpuCount: 1,
    onlyAvailable: false,
    sortBy: 'price_asc',
    productId: 'g_4090_hz',
    imgType: '01',          /* 01 基础镜像 | 02 应用镜像 | 03 我的镜像 */
    imageId: 'IMGODFT2026112600000000000000019',
    imgSearch: '',
    diskData: 100,
    sharedMount: true,
    instanceName: '',
    autoShutdown: '6 小时后自动关机',
    voucherId: '',
    lastQueryHash: ''
  };

  /* 镜像中心与实例页筛选状态 */
  const viewState = {
    imgTab: '01',
    imgSearch: '',
    instFilter: '全部',
    instSearch: '',
    billingTab: 'ledger'
  };

  function guard() {
    if (me()) return null;
    return '<div class="card card-pad" style="max-width:560px;margin:40px auto;text-align:center">' +
      '<div class="icon-box grad" style="margin:0 auto 16px;width:52px;height:52px">' + I('lock', 25) + '</div>' +
      '<h2 class="h3">请先登录云算力控制台</h2><p class="muted mt10 mb24">登录后可直接租用 GPU 实例、在线充值余额、管理镜像与启停实例。演示账号 demo / demo123456（内置 ¥2,500 体验余额）。</p>' +
      '<button class="btn btn-primary" data-action="quick-demo-login">一键登录演示账号 (demo)</button> <a class="btn btn-outline" href="#/login">前往登录页</a></div>';
  }

  function billingMeta(key) {
    return BILLING_MODES.find(function (b) { return b.key === key; }) || BILLING_MODES[0];
  }

  function getProduct(id) {
    return (st().gpuProducts || []).find(function (x) { return x.id === id; }) || st().gpuProducts[0];
  }

  function getImage(id) {
    return (st().gpuImages || []).find(function (x) { return x.id === id; }) || st().gpuImages[0];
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

  function calcPricing(product, billing, gpuCount, duration, diskData, voucherId) {
    const qty = billing === 'hourly' ? 1 : Math.max(1, Number(duration) || 1);
    const gpuUnit = unitGpuPrice(product, billing);
    const gpuSub = +(gpuUnit * gpuCount * qty).toFixed(2);
    const originSub = billing === 'hourly' ? gpuSub : +(originGpuPrice(product, billing) * gpuCount * qty).toFixed(2);

    const extraDisk = Math.max(0, (Number(diskData) || 50) - 50); /* 赠送 50GB 基础数据盘 */
    let diskRate = DISK_PRICE_PER_GB_HOUR;
    if (billing === 'daily') diskRate = DISK_PRICE_PER_GB_DAY;
    else if (billing === 'weekly') diskRate = DISK_PRICE_PER_GB_WEEK;
    else if (billing === 'monthly') diskRate = DISK_PRICE_PER_GB_MONTH;
    const diskSub = +(extraDisk * diskRate * qty).toFixed(2);

    const subtotal = +(gpuSub + diskSub).toFixed(2);
    const savedByPackage = Math.max(0, +(originSub - gpuSub).toFixed(2));

    let voucherDiscount = 0;
    let appliedVoucher = null;
    if (voucherId && me()) {
      const v = (st().vouchers || []).find(function (x) { return x.id === voucherId && x.user_id === me().id && x.status === '可用'; });
      if (v) {
        const scopeOk = v.scope.indexOf('包周/包月') >= 0 ? (billing === 'weekly' || billing === 'monthly') : true;
        if (scopeOk && subtotal >= v.min_spend) {
          voucherDiscount = Math.min(v.amount, subtotal);
          appliedVoucher = v;
        }
      }
    }

    const payable = Math.max(0, +(subtotal - voucherDiscount).toFixed(2));
    /* 按量计费：创建时预扣首小时费用（或最低 ¥5 可用余额校验） */
    const upfront = billing === 'hourly' ? payable : payable;
    const minBalanceRequired = billing === 'hourly' ? Math.max(5, +(payable * 2).toFixed(2)) : payable;

    return {
      qty: qty, gpuUnit: gpuUnit, gpuSub: gpuSub, diskSub: diskSub, extraDisk: extraDisk,
      subtotal: subtotal, savedByPackage: savedByPackage, voucherDiscount: voucherDiscount,
      appliedVoucher: appliedVoucher, payable: payable, upfront: upfront, minBalanceRequired: minBalanceRequired
    };
  }

  function addExpireTime(billing, qty) {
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

  function syncQueryParams() {
    const h = window.location.hash || '';
    if (h === cfg.lastQueryHash) return;
    cfg.lastQueryHash = h;
    const q = A.currentQuery();
    if (q.img) {
      const found = (st().gpuImages || []).find(function (x) { return x.id === q.img; });
      if (found) {
        cfg.imageId = found.id;
        cfg.imgType = found.imgType;
      }
    }
    if (q.imgType && ['01', '02', '03'].indexOf(q.imgType) >= 0) {
      cfg.imgType = q.imgType;
    }
    if (q.gpu) {
      const g = (st().gpuProducts || []).find(function (x) { return x.id === q.gpu; });
      if (g) {
        cfg.productId = g.id;
        cfg.region = '全部区域';
        cfg.series = '全部机型';
        if (g.stock > 0 && cfg.gpuCount > g.stock) cfg.gpuCount = 1;
      }
    }
    if (q.billing && ['hourly', 'daily', 'weekly', 'monthly'].indexOf(q.billing) >= 0) {
      cfg.billing = q.billing;
      cfg.duration = 1;
    }
  }

  /* ==================== 1. 算力选配与创建实例（BuddyGPU /instances/select 风格） ==================== */
  function renderCreatePage() {
    const g = guard(); if (g) return { html: g, title: '创建 GPU 实例' };
    syncQueryParams();
    const s = st();
    const u = me();
    const wallet = S.wallet(u.id);
    const regions = ['全部区域', '华东一区 · 杭州', '华北二区 · 北京', '华南一区 · 深圳', '西北枢纽 · 庆阳'];
    const seriesList = ['全部机型', 'RTX 4090', 'L40S', 'RTX PRO 6000', 'A100', 'H100', 'H200'];

    /* 过滤与排序 GPU 节点 */
    let nodes = (s.gpuProducts || []).filter(function (p) {
      if (cfg.region !== '全部区域' && p.region !== cfg.region) return false;
      if (cfg.series !== '全部机型' && p.series !== cfg.series) return false;
      if (cfg.onlyAvailable && p.stock < cfg.gpuCount) return false;
      return true;
    });
    nodes.sort(function (a, b) {
      if (cfg.sortBy === 'vram_desc') return (b.vram_gb || 0) - (a.vram_gb || 0);
      if (cfg.sortBy === 'stock_desc') return (b.stock || 0) - (a.stock || 0);
      return unitGpuPrice(a, cfg.billing) - unitGpuPrice(b, cfg.billing);
    });

    let selectedProduct = getProduct(cfg.productId);
    if (!nodes.some(function (x) { return x.id === selectedProduct.id; }) && nodes.length) {
      const avail = nodes.find(function (x) { return x.stock >= cfg.gpuCount; }) || nodes[0];
      selectedProduct = avail;
      cfg.productId = avail.id;
    }
    if (selectedProduct && selectedProduct.stock > 0 && cfg.gpuCount > selectedProduct.stock) {
      cfg.gpuCount = Math.min(cfg.gpuCount, selectedProduct.stock);
    }

    const selectedImg = getImage(cfg.imageId);
    const bMeta = billingMeta(cfg.billing);
    const price = calcPricing(selectedProduct, cfg.billing, cfg.gpuCount, cfg.duration, cfg.diskData, cfg.voucherId);
    const myVouchers = (s.vouchers || []).filter(function (v) { return v.user_id === u.id && v.status === '可用'; });
    const balanceEnough = wallet.balance >= price.minBalanceRequired;

    /* 镜像列表过滤 */
    const allImages = s.gpuImages || [];
    const cnt01 = allImages.filter(function (x) { return x.imgType === '01'; }).length;
    const cnt02 = allImages.filter(function (x) { return x.imgType === '02'; }).length;
    const cnt03 = allImages.filter(function (x) { return x.imgType === '03' && (!x.owner_id || x.owner_id === u.id); }).length;
    const qImg = (cfg.imgSearch || '').toLowerCase().trim();
    const visibleImages = allImages.filter(function (x) {
      if (x.imgType !== cfg.imgType) return false;
      if (x.imgType === '03' && x.owner_id && x.owner_id !== u.id) return false;
      if (!qImg) return true;
      return (x.name + ' ' + x.id + ' ' + x.framework + ' ' + x.cuda + ' ' + (x.tags || []).join(' ')).toLowerCase().indexOf(qImg) >= 0;
    });

    const durationOptions = cfg.billing === 'daily' ? [1, 2, 3, 5, 7, 15]
      : cfg.billing === 'weekly' ? [1, 2, 4, 8]
      : cfg.billing === 'monthly' ? [1, 2, 3, 6, 12] : [];

    const html = '<div class="gpu-create-wrap">' +
      A.pageHead('算力市场 · 创建 GPU 容器实例', '选择计费方式、区域机型、预装镜像与存储空间，秒级创建并直接开机运行', [
        '<a class="btn btn-outline btn-sm" href="#/console/images">' + I('layers', 15) + '镜像中心</a>',
        '<a class="btn btn-outline btn-sm" href="#/console/instances">' + I('server', 15) + '查看我的实例</a>',
        '<button type="button" class="btn btn-soft btn-sm" data-action="open-recharge">' + I('wallet', 15) + '余额 ' + A.money(wallet.balance) + ' · 充值</button>'
      ]) +

      /* STEP 01: 计费方式（按量计费 / 包日 / 包周 / 包月） */
      '<section class="cfg-section">' +
        '<div class="cfg-head"><div class="cfg-head-left"><span class="cfg-step-badge">01</span><h3 class="h4">计费方式与租期</h3></div>' +
        '<span class="small muted">支持按量随开随停、包日、包周、包月，创建后亦可随时按量转包期或续费</span></div>' +
        '<div class="cfg-body">' +
          '<div class="billing-grid">' + BILLING_MODES.map(function (b) {
            return '<button type="button" class="billing-card' + (cfg.billing === b.key ? ' active' : '') + '" data-action="cfg-billing" data-val="' + b.key + '">' +
              '<div class="billing-card-top"><span class="billing-name">' + esc(b.name) + '</span><span class="billing-tag ' + b.tagClass + '">' + esc(b.tag) + '</span></div>' +
              '<div class="billing-desc">' + esc(b.desc) + '</div></button>';
          }).join('') + '</div>' +
          (cfg.billing !== 'hourly'
            ? '<div class="billing-duration-bar"><div class="row wrap" style="gap:10px"><span class="filter-label">购买时长</span><div class="chip-row">' +
                durationOptions.map(function (n) {
                  return '<button type="button" class="chip-btn' + (cfg.duration === n ? ' active' : '') + '" data-action="cfg-duration" data-val="' + n + '">' + n + ' ' + bMeta.unit + '</button>';
                }).join('') +
              '</div></div>' +
              '<div class="row" style="gap:12px"><span class="small muted">预计到期：<b>' + esc(addExpireTime(cfg.billing, cfg.duration)) + '</b></span>' +
              '<label class="row small" style="gap:6px;cursor:pointer"><input type="checkbox" data-action="cfg-autorenew" ' + (cfg.autoRenew ? 'checked' : '') + '> 到期自动续费</label></div></div>'
            : '<div class="billing-duration-bar"><div class="small muted">' + I('zap', 15) + ' <b>按量计费规则</b>：按分钟精确计费、每小时出账；关机后立即停止收取 GPU 算力费，仅保留数据盘存储费（¥0.0008/GB/时），并支持「无卡模式」低费率开机传输数据。</div>' +
              '<span class="pill p-green">最低余额要求 ≥ ' + A.money(price.minBalanceRequired) + '</span></div>') +
        '</div></section>' +

      /* STEP 02: 区域与 GPU 机型选择 */
      '<section class="cfg-section">' +
        '<div class="cfg-head"><div class="cfg-head-left"><span class="cfg-step-badge">02</span><h3 class="h4">选择区域与 GPU 算力节点</h3></div>' +
        '<div class="row wrap" style="gap:8px"><label class="row small muted" style="gap:6px;cursor:pointer"><input type="checkbox" data-action="cfg-only-avail" ' + (cfg.onlyAvailable ? 'checked' : '') + '> 仅看可租节点</label>' +
        '<select class="select" style="height:32px;min-width:130px;font-size:12px" data-action-change="cfg-sort">' +
          '<option value="price_asc"' + (cfg.sortBy === 'price_asc' ? ' selected' : '') + '>价格从低到高</option>' +
          '<option value="vram_desc"' + (cfg.sortBy === 'vram_desc' ? ' selected' : '') + '>显存从高到低</option>' +
          '<option value="stock_desc"' + (cfg.sortBy === 'stock_desc' ? ' selected' : '') + '>空闲卡数最多</option>' +
        '</select></div></div>' +
        '<div class="cfg-body">' +
          '<div class="filter-row"><span class="filter-label">可用区域</span><div class="chip-row">' + regions.map(function (r) {
            return '<button type="button" class="chip-btn' + (cfg.region === r ? ' active' : '') + '" data-action="cfg-region" data-val="' + esc(r) + '">' + esc(r) + '</button>';
          }).join('') + '</div></div>' +
          '<div class="filter-row"><span class="filter-label">GPU 型号</span><div class="chip-row">' + seriesList.map(function (sr) {
            return '<button type="button" class="chip-btn' + (cfg.series === sr ? ' active' : '') + '" data-action="cfg-series" data-val="' + esc(sr) + '">' + esc(sr) + '</button>';
          }).join('') + '</div></div>' +
          '<div class="filter-row" style="margin-bottom:4px"><span class="filter-label">GPU 卡数</span><div class="chip-row">' + [1, 2, 4, 8].map(function (n) {
            return '<button type="button" class="chip-btn' + (cfg.gpuCount === n ? ' active' : '') + '" data-action="cfg-gpucount" data-val="' + n + '">' + n + ' 卡</button>';
          }).join('') + '<span class="tiny muted" style="margin-left:6px">CPU、内存与网络随卡数等比线性扩容</span></div></div>' +

          '<div class="gpu-node-list">' + (nodes.length ? nodes.map(function (p) {
            const canRent = p.stock >= cfg.gpuCount;
            const isSel = selectedProduct && selectedProduct.id === p.id;
            const pct = Math.round((p.stock / (p.total_cards || 8)) * 100);
            const uPrice = +(unitGpuPrice(p, cfg.billing) * cfg.gpuCount).toFixed(2);
            const oPrice = +(originGpuPrice(p, cfg.billing) * cfg.gpuCount).toFixed(2);
            const totalCpu = (p.cpu_cores || 16) * cfg.gpuCount;
            const totalRam = (p.ram_gb || 64) * cfg.gpuCount;
            const totalVram = (p.vram_gb || 24) * cfg.gpuCount;
            return '<div class="gpu-node-row' + (isSel ? ' selected' : '') + (!canRent ? ' soldout' : '') + '" data-action="cfg-product" data-id="' + p.id + '">' +
              '<div class="gpu-radio"></div>' +
              '<div><div class="gpu-model-title"><span>' + esc(p.name) + '</span>' + A.pill(totalVram + 'GB 显存', 'blue') + (p.hot ? A.pill('热门', 'orange') : '') + '</div>' +
                '<div class="gpu-meta-sub">' + esc(p.region) + ' · 节点 <code>' + esc(p.node_id) + '</code> · ' + esc(p.interconnect || 'PCIe 4.0') + '</div></div>' +
              '<div class="gpu-spec-col"><b>' + totalCpu + ' vCPU · ' + totalRam + 'GB 内存</b><small>CUDA 最高支持 ' + esc(p.cuda_max || '12.4') + ' · 带宽 ' + esc(p.bandwidth) + '</small></div>' +
              '<div class="gpu-spec-col"><div>' + (canRent ? '<b style="color:var(--green)">空闲 ' + p.stock + ' / ' + (p.total_cards || 8) + ' 卡</b>' : '<b style="color:var(--red)">' + (p.stock === 0 ? '已售罄（可预约）' : '余卡不足 ' + cfg.gpuCount + ' 卡') + '</b>') + '</div>' +
                '<div class="stock-bar-wrap"><div class="stock-bar ' + (p.stock === 0 ? 'zero' : p.stock <= 2 ? 'low' : '') + '"><i style="width:' + pct + '%"></i></div><span class="tiny muted">' + esc(p.tag) + '</span></div></div>' +
              '<div class="gpu-price-col"><div class="gpu-price-main">¥' + uPrice.toLocaleString('zh-CN', { minimumFractionDigits: uPrice % 1 ? 2 : 0, maximumFractionDigits: 2 }) + '<small> / ' + bMeta.unit + '</small></div>' +
                (oPrice > uPrice ? '<div class="gpu-price-origin">原价 ¥' + oPrice.toLocaleString('zh-CN') + '</div>' : '<div class="tiny muted">' + cfg.gpuCount + ' 卡合计单价</div>') + '</div>' +
            '</div>';
          }).join('') : A.empty('当前筛选条件下暂无匹配算力节点，请切换区域或卡数', 'cpu')) + '</div>' +
        '</div></section>' +

      /* STEP 03: 选择镜像（支持 img & imgType=01/02/03 深度链接预选） */
      '<section class="cfg-section">' +
        '<div class="cfg-head"><div class="cfg-head-left"><span class="cfg-step-badge">03</span><h3 class="h4">选择运行镜像</h3></div>' +
        '<div class="row wrap" style="gap:8px"><button type="button" class="btn btn-outline btn-sm" data-action="open-import-image">' + I('plus', 14) + '导入 Docker 镜像</button>' +
        '<a class="btn btn-ghost btn-sm" href="#/console/images">前往镜像中心 ' + I('arrowRight', 14) + '</a></div></div>' +
        '<div class="cfg-body">' +
          (selectedImg ? '<div class="selected-img-banner"><div><div class="row wrap" style="gap:8px">' + A.pill('当前已选镜像', 'blue') + A.pill(selectedImg.category, 'cyan') +
            '<b>' + esc(selectedImg.name) + '</b></div>' +
            '<div class="img-id-code">镜像 ID：' + esc(selectedImg.id) + ' · imgType=' + esc(selectedImg.imgType) + ' · CUDA ' + esc(selectedImg.cuda) + ' · ' + selectedImg.size_gb + 'GB · 预开端口：' + esc((selectedImg.ports || []).join(' / ')) + '</div></div>' +
            '<button type="button" class="btn btn-outline btn-sm" data-action="copy" data-text="' + esc(window.location.origin + window.location.pathname + '#/pgpu-console/instances/select?img=' + selectedImg.id + '&imgType=' + selectedImg.imgType) + '">' + I('link', 14) + '复制直达链接</button></div>' : '') +

          '<div class="row between wrap mb16" style="gap:10px">' +
            '<div class="img-tabs" style="margin-bottom:0">' +
              '<button type="button" class="img-tab' + (cfg.imgType === '01' ? ' active' : '') + '" data-action="cfg-imgtype" data-val="01">基础镜像 <span class="cnt">' + cnt01 + '</span></button>' +
              '<button type="button" class="img-tab' + (cfg.imgType === '02' ? ' active' : '') + '" data-action="cfg-imgtype" data-val="02">应用镜像 <span class="cnt">' + cnt02 + '</span></button>' +
              '<button type="button" class="img-tab' + (cfg.imgType === '03' ? ' active' : '') + '" data-action="cfg-imgtype" data-val="03">我的镜像 <span class="cnt">' + cnt03 + '</span></button>' +
            '</div>' +
            '<div class="search" style="max-width:260px">' + I('search', 15) + '<input class="input" style="height:36px" placeholder="搜索 PyTorch / ComfyUI / CUDA…" value="' + esc(cfg.imgSearch) + '" data-action-input="cfg-img-search"></div>' +
          '</div>' +

          '<div class="img-grid">' + (visibleImages.length ? visibleImages.map(function (im) {
            const active = selectedImg && selectedImg.id === im.id;
            const vramWarn = selectedProduct && ((selectedProduct.vram_gb || 24) * cfg.gpuCount < (im.min_vram || 0));
            return '<div class="img-card' + (active ? ' selected' : '') + '" data-action="cfg-image" data-id="' + esc(im.id) + '">' +
              '<div><div class="row between" style="gap:8px"><div class="h4" style="font-size:13.5px">' + esc(im.name) + '</div>' + (active ? A.pill('已选', 'green') : '') + '</div>' +
              '<div class="img-id-code">' + esc(im.id) + '</div>' +
              '<p class="small muted mt6" style="line-height:1.6">' + esc(im.desc) + '</p></div>' +
              '<div class="mt10"><div class="row wrap" style="gap:5px">' +
                A.pill('CUDA ' + im.cuda, 'blue') + A.pill(im.size_gb + 'GB', 'gray') +
                (vramWarn ? A.pill('建议 ≥' + im.min_vram + 'G 显存', 'orange') : '') +
              '</div></div></div>';
          }).join('') : A.empty('该分类下暂无匹配镜像，可切换标签或导入自定义 Docker 镜像', 'layers')) + '</div>' +
        '</div></section>' +

      /* STEP 04: 存储、网络与实例高级配置 */
      '<section class="cfg-section">' +
        '<div class="cfg-head"><div class="cfg-head-left"><span class="cfg-step-badge">04</span><h3 class="h4">存储空间与实例设置</h3></div>' +
        '<span class="small muted">系统盘 30GB + 数据盘前 50GB 免费赠送，关机自动保留数据盘</span></div>' +
        '<div class="cfg-body">' +
          '<div class="grid g2">' +
            '<div>' +
              '<div class="field"><label>实例名称（选填，留空自动生成）</label><input class="input" placeholder="如：qwen25-finetune-01" value="' + esc(cfg.instanceName) + '" data-action-input="cfg-inst-name"></div>' +
              '<div class="field"><label>数据盘容量（NVMe 高速盘 · 挂在 /root/data）</label>' +
                '<div class="disk-slider-row">' +
                  '<input type="range" class="disk-range" min="50" max="2000" step="50" value="' + cfg.diskData + '" data-action-input="cfg-disk">' +
                  '<b class="num" style="min-width:74px;text-align:right;font-size:15px;color:var(--blue)">' + cfg.diskData + ' GB</b>' +
                '</div>' +
                '<div class="chip-row mt10">' + [50, 100, 200, 500, 1000].map(function (sz) {
                  return '<button type="button" class="chip-btn' + (cfg.diskData === sz ? ' active' : '') + '" style="height:28px;font-size:12px" data-action="cfg-disk-preset" data-val="' + sz + '">' + (sz >= 1000 ? '1 TB' : sz + ' GB') + '</button>';
                }).join('') + '</div>' +
                '<div class="field-hint">免费额度 50GB，超出部分 ' + price.extraDisk + 'GB 费用：<b>' + A.money(price.diskSub) + ' / ' + (cfg.billing === 'hourly' ? '时' : cfg.duration + bMeta.unit) + '</b></div>' +
              '</div>' +
            '</div>' +
            '<div>' +
              '<div class="metric-row"><div><div class="h4" style="font-size:13px">挂载共享云盘（/mnt/shared）</div><div class="tiny muted">跨实例持久化共享数据集与模型权重，100GB 免费</div></div>' +
                '<div class="toggle' + (cfg.sharedMount ? ' on' : '') + '" data-action="cfg-shared-mount"></div></div>' +
              '<div class="metric-row"><div><div class="h4" style="font-size:13px">登录鉴权方式</div><div class="tiny muted">自动生成高强度 root 密码，同时开放 JupyterLab 与 Web Terminal</div></div>' +
                A.pill('SSH + WebTerminal', 'green') + '</div>' +
              (cfg.billing === 'hourly'
                ? '<div class="field mt16"><label>自动关机保护（防止忘记关机持续扣费）</label><select class="select" data-action-change="cfg-autoshutdown">' +
                    ['不自动关机', '2 小时后自动关机', '6 小时后自动关机', '12 小时后自动关机', 'GPU 空闲 30 分钟自动关机'].map(function (o) {
                      return '<option value="' + esc(o) + '"' + (cfg.autoShutdown === o ? ' selected' : '') + '>' + esc(o) + '</option>';
                    }).join('') + '</select></div>'
                : '<div class="note-box mt16">包期实例默认持续运行不触发自动关机；可在实例管理页随时手动关机或到期续费。</div>') +
            '</div>' +
          '</div>' +
        '</div></section>' +

      /* 底部悬浮结算栏 */
      '<div class="checkout-bar"><div class="checkout-inner">' +
        '<div class="checkout-summary">' +
          '<div class="checkout-summary-title">' + esc(selectedProduct ? selectedProduct.name : '未选机型') + ' × ' + cfg.gpuCount + ' 卡 · ' + esc(bMeta.name) + (cfg.billing !== 'hourly' ? ' (' + cfg.duration + bMeta.unit + ')' : '') + '</div>' +
          '<div class="checkout-summary-sub">' + esc(selectedProduct ? selectedProduct.region : '') + ' · 镜像：' + esc(selectedImg ? selectedImg.name : '') + ' · 数据盘 ' + cfg.diskData + 'GB</div>' +
        '</div>' +
        '<div class="checkout-pay-group">' +
          '<div><select class="select" style="height:36px;min-width:170px;font-size:12px" data-action-change="cfg-voucher">' +
            '<option value="">不使用代金券（' + myVouchers.length + ' 张可用）</option>' +
            myVouchers.map(function (v) {
              return '<option value="' + v.id + '"' + (cfg.voucherId === v.id ? ' selected' : '') + '>' + esc(v.name) + ' (-¥' + v.amount + ', 满¥' + v.min_spend + ')</option>';
            }).join('') +
          '</select></div>' +
          '<div class="checkout-price-box">' +
            '<div class="checkout-total">' + A.money(price.payable) + '<small>' + (cfg.billing === 'hourly' ? ' / 小时（首小时预扣）' : ' 实付总计') + '</small></div>' +
            '<div class="checkout-balance-line' + (!balanceEnough ? ' shortage' : '') + '">' +
              (price.savedByPackage > 0 ? '<span class="pill p-green" style="padding:1px 6px;font-size:10.5px">套餐已省 ' + A.money(price.savedByPackage) + '</span>' : '') +
              (price.voucherDiscount > 0 ? '<span class="pill p-orange" style="padding:1px 6px;font-size:10.5px">券减 ' + A.money(price.voucherDiscount) + '</span>' : '') +
              '<span>可用余额 ' + A.money(wallet.balance) + '</span>' +
              (!balanceEnough ? '<button type="button" class="btn btn-soft btn-sm" style="height:22px;padding:0 8px;font-size:11px" data-action="open-recharge">余额不足 · 立即充值</button>' : '') +
            '</div>' +
          '</div>' +
          '<button type="button" class="btn btn-primary btn-lg" data-action="create-instance" ' + (!selectedProduct || selectedProduct.stock < cfg.gpuCount ? 'disabled' : '') + '>' +
            I('zap', 17) + (selectedProduct && selectedProduct.stock < cfg.gpuCount ? '当前节点余卡不足' : '立即创建并开机') +
          '</button>' +
        '</div>' +
      '</div></div>' +
    '</div>';

    return { html: html, title: '算力市场 · 创建实例' };
  }

  /* 注册 4 个直达路由（兼容原有 #/gpu 与 BuddyGPU 风格路径） */
  reg('/console/create', renderCreatePage);
  reg('/gpu', renderCreatePage);
  reg('/gpu/select', renderCreatePage);
  reg('/pgpu-console/instances/select', renderCreatePage);

  /* ==================== 2. 容器实例管理（完整启停、无卡模式、终端、镜像、续费、释放） ==================== */
  function renderInstancesPage() {
    const g = guard(); if (g) return { html: g, title: '容器实例' };
    const u = me();
    const wallet = S.wallet(u.id);
    const allInst = (st().gpuInstances || []).filter(function (x) { return x.user_id === u.id; });
    const runningList = allInst.filter(function (x) { return x.status === '运行中' || x.status === '启动中' || x.status === '重启中'; });
    const noGpuList = allInst.filter(function (x) { return x.status === '无卡模式'; });
    const stoppedList = allInst.filter(function (x) { return x.status === '已关机'; });
    const activeCards = runningList.reduce(function (a, b) { return a + (b.gpu_count || 1); }, 0);
    const hourlyBurn = runningList.reduce(function (a, b) {
      return a + (b.billing_mode === 'hourly' ? (b.unit_price * b.gpu_count + (b.disk_hour_price || 0)) : 0);
    }, 0) + noGpuList.length * 0.1;

    const q = (viewState.instSearch || '').toLowerCase().trim();
    const list = allInst.filter(function (x) {
      if (viewState.instFilter === '运行中' && x.status !== '运行中' && x.status !== '启动中' && x.status !== '重启中') return false;
      if (viewState.instFilter === '无卡模式' && x.status !== '无卡模式') return false;
      if (viewState.instFilter === '已关机' && x.status !== '已关机') return false;
      if (!q) return true;
      return (x.name + ' ' + x.id + ' ' + x.gpu_name + ' ' + x.image_name + ' ' + x.region).toLowerCase().indexOf(q) >= 0;
    });

    const html = A.pageHead('容器实例', '管理您的 GPU 算力实例：一键启停、无卡模式开机、JupyterLab / Web Terminal 连接、更换/保存镜像与续费扩容', [
      '<button type="button" class="btn btn-outline btn-sm" data-action="open-recharge">' + I('wallet', 15) + '余额 ' + A.money(wallet.balance) + ' · 充值</button>',
      '<a class="btn btn-primary btn-sm" href="#/console/create">' + I('plus', 15) + '创建 GPU 实例</a>'
    ]) +
      A.kpiGrid([
        { label: '运行中实例', value: String(runningList.length + noGpuList.length) + ' / ' + allInst.length, foot: '含 ' + noGpuList.length + ' 台无卡模式', icon: 'server' },
        { label: '占用 GPU 卡数', value: activeCards + ' 卡', foot: '实时调度中', icon: 'cpu' },
        { label: '当前按量消耗速率', value: '¥' + hourlyBurn.toFixed(2) + '/时', foot: '包期实例不重复扣费', icon: 'activity' },
        { label: '账户可用余额', value: A.money(wallet.balance), foot: '支持随时在线充值', icon: 'wallet' }
      ]) +

      '<div class="panel"><div class="panel-body" style="padding:14px 18px"><div class="row between wrap" style="gap:10px">' +
        '<div class="chip-row">' + ['全部', '运行中', '无卡模式', '已关机'].map(function (stLabel) {
          const cnt = stLabel === '全部' ? allInst.length : stLabel === '运行中' ? runningList.length : stLabel === '无卡模式' ? noGpuList.length : stoppedList.length;
          return '<button type="button" class="chip-btn' + (viewState.instFilter === stLabel ? ' active' : '') + '" data-action="inst-filter" data-val="' + stLabel + '">' + stLabel + ' (' + cnt + ')</button>';
        }).join('') + '</div>' +
        '<div class="search" style="max-width:260px">' + I('search', 15) + '<input class="input" style="height:34px" placeholder="搜索实例名 / ID / 显卡 / 镜像…" value="' + esc(viewState.instSearch) + '" data-action-input="inst-search"></div>' +
      '</div></div></div>' +

      '<div class="inst-list">' + (list.length ? list.map(function (ins) {
        const isRunning = ins.status === '运行中';
        const isNoGpu = ins.status === '无卡模式';
        const isBooting = ins.status === '启动中' || ins.status === '重启中';
        const isOnline = isRunning || isNoGpu;
        const dotCls = isRunning ? 'running' : isNoGpu ? 'nogpu' : isBooting ? 'booting' : 'stopped';
        const billingUnit = ins.billing_mode === 'hourly' ? '¥' + (ins.unit_price * ins.gpu_count).toFixed(2) + '/时' : (ins.billing_label + ' · 到期 ' + ins.expire_at);

        return '<article class="inst-card">' +
          '<div class="inst-head">' +
            '<div class="inst-title-row">' +
              '<span class="status-dot ' + dotCls + '"></span>' +
              '<span class="inst-name">' + esc(ins.name) + '</span>' +
              '<span class="inst-id">' + esc(ins.id) + '</span>' +
              A.pill(ins.status) +
              A.pill(ins.billing_label) +
            '</div>' +
            '<div class="row wrap small muted" style="gap:12px">' +
              '<span>' + esc(ins.region) + ' · <code>' + esc(ins.node_id) + '</code></span>' +
              '<span>累计费用 <b class="num" style="color:var(--ink)">' + A.money(ins.spent_amount) + '</b></span>' +
            '</div>' +
          '</div>' +

          '<div class="inst-body">' +
            '<div><div class="inst-kv-label">算力规格</div>' +
              '<div class="inst-kv-val">' + esc(ins.gpu_name) + ' × ' + (isNoGpu ? '0（无卡模式）' : ins.gpu_count + ' 卡') + '</div>' +
              '<div class="inst-kv-sub">显存 ' + (ins.vram_gb * ins.gpu_count) + 'GB · ' + ins.cpu_cores + ' vCPU · ' + ins.ram_gb + 'GB 内存</div></div>' +
            '<div><div class="inst-kv-label">当前镜像</div>' +
              '<div class="inst-kv-val">' + esc(ins.image_name) + '</div>' +
              '<div class="inst-kv-sub">CUDA ' + esc(ins.cuda) + ' · 系统盘 ' + ins.disk_sys + 'GB + 数据盘 ' + ins.disk_data + 'GB' + (ins.shared_mount ? ' + 共享云盘' : '') + '</div></div>' +
            '<div><div class="inst-kv-label">计费与生命周期</div>' +
              '<div class="inst-kv-val">' + esc(billingUnit) + '</div>' +
              '<div class="inst-kv-sub">' + (ins.billing_mode === 'hourly' ? esc(ins.auto_shutdown || '不自动关机') : (ins.auto_renew ? '已开启自动续费' : '到期不自动续费')) + '</div></div>' +
            '<div><div class="inst-kv-label">' + (isRunning ? '实时 GPU / 显存占用' : '资源监控') + '</div>' +
              (isRunning
                ? '<div class="row between tiny mb8"><span>GPU ' + ins.metrics.gpu_util + '%</span><span>显存 ' + ins.metrics.vram_used + '/' + (ins.vram_gb * ins.gpu_count) + 'G</span></div>' +
                  '<div class="progress"><i style="width:' + ins.metrics.gpu_util + '%"></i></div>'
                : '<div class="small muted">' + (isNoGpu ? 'CPU 调试中（¥0.10/时）' : isBooting ? '正在拉取镜像并初始化容器…' : '已关机 · 仅收数据盘存储费') + '</div>') +
            '</div>' +
          '</div>' +

          '<div class="inst-foot">' +
            '<div class="inst-connect-btns">' +
              '<button type="button" class="btn btn-soft btn-sm" data-action="inst-jupyter" data-id="' + ins.id + '" ' + (!isOnline ? 'disabled' : '') + '>' + I('external', 14) + 'JupyterLab</button>' +
              '<button type="button" class="btn btn-soft btn-sm" data-action="inst-terminal" data-id="' + ins.id + '" ' + (!isOnline ? 'disabled' : '') + '>' + I('terminal', 14) + 'Web Terminal</button>' +
              '<button type="button" class="btn btn-outline btn-sm" data-action="inst-ssh" data-id="' + ins.id + '" ' + (!isOnline ? 'disabled' : '') + '>' + I('key', 14) + 'SSH 登录</button>' +
              '<button type="button" class="btn btn-outline btn-sm" data-action="inst-ports" data-id="' + ins.id + '" ' + (!isOnline ? 'disabled' : '') + '>' + I('globe', 14) + '端口服务 (' + (ins.ports ? ins.ports.length : 0) + ')</button>' +
              '<button type="button" class="btn btn-outline btn-sm" data-action="inst-monitor" data-id="' + ins.id + '">' + I('activity', 14) + '监控</button>' +
            '</div>' +
            '<div class="inst-op-btns">' +
              (isOnline
                ? '<button type="button" class="btn btn-outline btn-sm" data-action="inst-stop" data-id="' + ins.id + '">' + I('pause', 14) + '关机</button>' +
                  '<button type="button" class="btn btn-outline btn-sm" data-action="inst-restart" data-id="' + ins.id + '">' + I('refresh', 14) + '重启</button>'
                : '<button type="button" class="btn btn-primary btn-sm" data-action="inst-start" data-id="' + ins.id + '" ' + (isBooting ? 'disabled' : '') + '>' + I('play', 14) + '开机</button>' +
                  '<button type="button" class="btn btn-outline btn-sm" data-action="inst-start-nogpu" data-id="' + ins.id + '" ' + (isBooting ? 'disabled' : '') + '>无卡模式开机</button>') +
              '<button type="button" class="btn btn-outline btn-sm" data-action="inst-change-image" data-id="' + ins.id + '">换镜像</button>' +
              '<button type="button" class="btn btn-outline btn-sm" data-action="inst-save-image" data-id="' + ins.id + '">保存镜像</button>' +
              '<button type="button" class="btn btn-outline btn-sm" data-action="inst-expand-disk" data-id="' + ins.id + '">扩容</button>' +
              '<button type="button" class="btn btn-outline btn-sm" data-action="inst-renew" data-id="' + ins.id + '">' + (ins.billing_mode === 'hourly' ? '转包期' : '续费') + '</button>' +
              '<button type="button" class="btn btn-danger-outline btn-sm" data-action="inst-release" data-id="' + ins.id + '">' + I('trash', 14) + '释放</button>' +
            '</div>' +
          '</div>' +
        '</article>';
      }).join('') : '<div class="card card-pad">' + A.empty('暂无容器实例，点击下方按钮立即创建一个 GPU 实例吧', 'server') +
        '<div style="text-align:center;margin-top:6px"><a class="btn btn-primary" href="#/console/create">' + I('zap', 16) + '立即创建 GPU 实例</a></div></div>') +
      '</div>';

    return { html: html, title: '容器实例' };
  }

  reg('/console/instances', renderInstancesPage);
  reg('/console/gpu', renderInstancesPage);

  /* ==================== 3. 镜像中心（基础 01 / 应用 02 / 我的 03） ==================== */
  reg('/console/images', function () {
    const g = guard(); if (g) return { html: g, title: '镜像中心' };
    const u = me();
    const all = st().gpuImages || [];
    const c01 = all.filter(function (x) { return x.imgType === '01'; }).length;
    const c02 = all.filter(function (x) { return x.imgType === '02'; }).length;
    const c03 = all.filter(function (x) { return x.imgType === '03' && (!x.owner_id || x.owner_id === u.id); }).length;
    const q = (viewState.imgSearch || '').toLowerCase().trim();
    const list = all.filter(function (x) {
      if (x.imgType !== viewState.imgTab) return false;
      if (x.imgType === '03' && x.owner_id && x.owner_id !== u.id) return false;
      if (!q) return true;
      return (x.name + ' ' + x.id + ' ' + x.framework + ' ' + x.cuda + ' ' + x.desc + ' ' + (x.tags || []).join(' ')).toLowerCase().indexOf(q) >= 0;
    });

    const html = A.pageHead('镜像中心', '官方基础镜像、社区一键应用镜像与您的私有快照镜像，点击即可预选该镜像创建 GPU 实例', [
      '<button type="button" class="btn btn-primary btn-sm" data-action="open-import-image">' + I('plus', 15) + '导入自定义 Docker 镜像</button>',
      '<a class="btn btn-outline btn-sm" href="#/console/instances">' + I('server', 15) + '从运行实例保存镜像</a>'
    ]) +
      '<div class="panel"><div class="panel-body" style="padding:14px 18px"><div class="row between wrap" style="gap:10px">' +
        '<div class="img-tabs" style="margin-bottom:0">' +
          '<button type="button" class="img-tab' + (viewState.imgTab === '01' ? ' active' : '') + '" data-action="img-tab" data-val="01">基础镜像 (01) <span class="cnt">' + c01 + '</span></button>' +
          '<button type="button" class="img-tab' + (viewState.imgTab === '02' ? ' active' : '') + '" data-action="img-tab" data-val="02">应用镜像 (02) <span class="cnt">' + c02 + '</span></button>' +
          '<button type="button" class="img-tab' + (viewState.imgTab === '03' ? ' active' : '') + '" data-action="img-tab" data-val="03">我的镜像 (03) <span class="cnt">' + c03 + '</span></button>' +
        '</div>' +
        '<div class="search" style="max-width:280px">' + I('search', 15) + '<input class="input" style="height:36px" placeholder="搜索镜像名称、ID、CUDA 或框架…" value="' + esc(viewState.imgSearch) + '" data-action-input="img-hub-search"></div>' +
      '</div></div></div>' +

      '<div class="img-grid">' + (list.length ? list.map(function (im) {
        return '<div class="card card-pad" style="display:flex;flex-direction:column;justify-content:space-between;gap:14px">' +
          '<div>' +
            '<div class="row between" style="gap:8px">' + A.pill(im.category, im.imgType === '01' ? 'blue' : im.imgType === '02' ? 'violet' : 'cyan') +
              '<span class="tiny muted">' + im.size_gb + ' GB · 建议显存 ≥' + (im.min_vram || 12) + 'G</span></div>' +
            '<h3 class="h4 mt10" style="font-size:15px">' + esc(im.name) + '</h3>' +
            '<div class="img-id-code">' + esc(im.id) + '</div>' +
            '<p class="small muted mt10" style="line-height:1.7">' + esc(im.desc) + '</p>' +
            '<div class="row wrap mt10" style="gap:6px">' +
              A.pill(im.os || 'Ubuntu 22.04', 'gray') + A.pill('CUDA ' + im.cuda, 'blue') + A.pill('Python ' + im.python, 'gray') +
              (im.tags || []).slice(0, 2).map(function (t) { return A.pill(t, 'green'); }).join('') +
            '</div>' +
            (im.ports && im.ports.length ? '<div class="tiny muted mt10">预置端口：' + esc(im.ports.join(' · ')) + '</div>' : '') +
            (im.source_instance ? '<div class="tiny muted mt6">来源实例：<code>' + esc(im.source_instance) + '</code> · 创建于 ' + esc(im.created_at) + '</div>' : '') +
            (im.docker_uri ? '<div class="tiny muted mt6" style="word-break:break-all">地址：<code>' + esc(im.docker_uri) + '</code></div>' : '') +
          '</div>' +
          '<div class="row between wrap" style="gap:8px;padding-top:12px;border-top:1px solid var(--line-2)">' +
            '<a class="btn btn-primary btn-sm grow" href="#/console/create?img=' + encodeURIComponent(im.id) + '&imgType=' + encodeURIComponent(im.imgType) + '">' + I('zap', 14) + '使用此镜像创建实例</a>' +
            (im.imgType === '03'
              ? '<button type="button" class="icon-btn" title="编辑名称" data-action="edit-custom-image" data-id="' + esc(im.id) + '">' + I('edit', 14) + '</button>' +
                '<button type="button" class="icon-btn danger" title="删除镜像" data-action="delete-custom-image" data-id="' + esc(im.id) + '">' + I('trash', 14) + '</button>'
              : '<button type="button" class="icon-btn" title="复制直达链接" data-action="copy" data-text="' + esc(window.location.origin + window.location.pathname + '#/pgpu-console/instances/select?img=' + im.id + '&imgType=' + im.imgType) + '">' + I('link', 14) + '</button>') +
          '</div>' +
        '</div>';
      }).join('') : '<div class="card card-pad" style="grid-column:1/-1">' + A.empty('暂无匹配的镜像记录', 'layers') + '</div>') + '</div>';

    return { html: html, title: '镜像中心' };
  });

  /* ==================== 4. 费用与钱包中心（在线充值、代金券、收支流水、发票） ==================== */
  reg('/console/billing', function () {
    const g = guard(); if (g) return { html: g, title: '费用与钱包' };
    const u = me();
    const wallet = S.wallet(u.id);
    const txs = (st().walletTransactions || []).filter(function (x) { return x.user_id === u.id; });
    const vouchers = (st().vouchers || []).filter(function (x) { return x.user_id === u.id; });
    const availVoucherSum = vouchers.filter(function (x) { return x.status === '可用'; }).reduce(function (a, b) { return a + b.amount; }, 0);
    const orders = (st().orders || []).filter(function (x) { return x.user_id === u.id; });
    const invoices = (st().invoices || []).filter(function (x) { return x.user_id === u.id; });

    let tabBody = '';
    if (viewState.billingTab === 'ledger') {
      tabBody = '<div class="panel"><div class="panel-head"><h4 class="h4">账户收支流水</h4><span class="small muted">含在线充值、实例创建、续费、扩容与释放退款</span></div><div class="panel-body flush">' +
        A.table([
          { label: '时间', render: function (x) { return '<span class="small">' + esc(x.created_at) + '</span>'; } },
          { label: '类型', render: function (x) { return A.pill(x.type); } },
          { label: '交易说明', render: function (x) { return '<div class="cell-main">' + esc(x.title) + '</div><div class="cell-sub">单号：' + esc(x.ref_no) + '</div>'; } },
          { label: '支付渠道', key: 'channel' },
          { label: '金额', render: function (x) { return '<b class="num" style="color:' + (x.amount >= 0 ? 'var(--green)' : 'var(--ink)') + '">' + (x.amount >= 0 ? '+' : '') + A.money(x.amount) + '</b>'; } },
          { label: '交易后余额', render: function (x) { return '<span class="num">' + A.money(x.balance_after) + '</span>'; } }
        ], txs, { id: 'wallet-tx-table', footer: '所有账务流水采用不可篡改记账策略' }) + '</div></div>';
    } else if (viewState.billingTab === 'vouchers') {
      tabBody = '<div class="row between wrap mb16"><h4 class="h4">我的代金券 / 优惠券</h4>' +
        '<button type="button" class="btn btn-soft btn-sm" data-action="claim-voucher">' + I('plus', 14) + '领取开发者算力补贴券（¥100）</button></div>' +
        '<div class="voucher-grid">' + (vouchers.length ? vouchers.map(function (v) {
          return '<div class="voucher-card' + (v.status !== '可用' ? ' used' : '') + '">' +
            '<div class="row between"><span class="h2 num" style="color:var(--blue)">¥' + v.amount + '</span>' + A.pill(v.status) + '</div>' +
            '<div><div class="h4">' + esc(v.name) + '</div><div class="small muted mt6">满 ¥' + v.min_spend + ' 可用 · ' + esc(v.scope) + '</div><div class="tiny muted mt6">有效期至 ' + esc(v.expire_at) + '</div></div>' +
            (v.status === '可用' ? '<a class="btn btn-soft btn-sm" href="#/console/create">立即去使用</a>' : '') +
          '</div>';
        }).join('') : A.empty('暂无代金券')) + '</div>';
    } else if (viewState.billingTab === 'orders') {
      tabBody = '<div class="panel"><div class="panel-head"><h4 class="h4">算力与平台订单</h4></div><div class="panel-body flush">' +
        A.table([
          { label: '订单号', render: function (x) { return '<div class="cell-main">' + esc(x.order_no) + '</div><div class="cell-sub">' + esc(x.created_at) + '</div>'; } },
          { label: '商品 / 规格', render: function (x) { return '<div class="cell-main">' + esc(x.item) + '</div><div class="cell-sub">' + esc(x.category) + ' · ' + esc(x.billing_mode || x.source) + '</div>'; } },
          { label: '金额', render: function (x) { return '<b class="num">' + A.money(x.total_amount) + '</b>'; } },
          { label: '状态', render: function (x) { return A.pill(x.status) + ' ' + A.pill(x.payment_status); } },
          { label: '操作', width: '110px', render: function (x) { return '<div class="row-actions"><button class="btn btn-outline btn-sm" data-action="order-detail" data-id="' + x.id + '">详情</button></div>'; } }
        ], orders, { id: 'billing-orders-table' }) + '</div></div>';
    } else {
      tabBody = '<div class="panel"><div class="panel-head"><h4 class="h4">电子发票管理</h4>' +
        '<button type="button" class="btn btn-primary btn-sm" data-action="apply-invoice">' + I('plus', 14) + '申请开票</button></div><div class="panel-body flush">' +
        A.table([
          { label: '发票抬头', key: 'title' },
          { label: '发票类型', key: 'type' },
          { label: '开票金额', render: function (x) { return '<b class="num">' + A.money(x.amount) + '</b>'; } },
          { label: '状态', render: function (x) { return A.pill(x.status); } },
          { label: '申请时间', key: 'created_at' }
        ], invoices, { id: 'invoice-table', footer: '支持按充值实付金额开具增值税电子普通/专用发票' }) + '</div></div>';
    }

    const html = A.pageHead('费用与钱包', '账户余额充值、代金券管理、消费流水与电子发票') +
      '<div class="wallet-hero">' +
        '<div><div class="small" style="opacity:.86">账户可用余额（CNY）</div>' +
          '<div class="wallet-balance-val">' + A.money(wallet.balance) + '</div>' +
          '<div class="wallet-hero-meta">' +
            '<span>可用代金券：<b>' + A.money(availVoucherSum) + '</b></span>' +
            '<span>累计充值：<b>' + A.money(wallet.total_recharged) + '</b></span>' +
            '<span>累计消费：<b>' + A.money(wallet.total_spent) + '</b></span>' +
          '</div></div>' +
        '<div class="row wrap" style="gap:10px">' +
          '<button type="button" class="btn btn-lg" style="background:#fff;color:#17324e" data-action="open-recharge">' + I('wallet', 17) + '立即充值</button>' +
          '<a class="btn btn-lg" style="background:rgba(255,255,255,.16);color:#fff;border:1px solid rgba(255,255,255,.32)" href="#/console/create">' + I('zap', 17) + '租用 GPU 实例</a>' +
        '</div>' +
      '</div>' +
      '<div class="tabs">' + [
        ['ledger', '收支流水 (' + txs.length + ')'],
        ['vouchers', '代金券 (' + vouchers.filter(function (x) { return x.status === '可用'; }).length + ')'],
        ['orders', '算力订单 (' + orders.length + ')'],
        ['invoices', '发票管理 (' + invoices.length + ')']
      ].map(function (t) {
        return '<button type="button" class="tab' + (viewState.billingTab === t[0] ? ' active' : '') + '" data-action="billing-tab" data-val="' + t[0] + '">' + t[1] + '</button>';
      }).join('') + '</div>' + tabBody;

    return { html: html, title: '费用与钱包' };
  });

  /* ==================== 全局交互：选配器状态变更 ==================== */
  act('quick-demo-login', function () {
    S.login('demo', 'demo123456');
    A.toast('已一键登录演示账号 demo（余额 ¥2,500）');
    A.render();
  });

  act('cfg-billing', function (el, d) { cfg.billing = d.val; cfg.duration = 1; A.render(true); });
  act('cfg-duration', function (el, d) { cfg.duration = Number(d.val) || 1; A.render(true); });
  act('cfg-autorenew', function (el) { cfg.autoRenew = !!el.checked; });
  act('cfg-only-avail', function (el) { cfg.onlyAvailable = !!el.checked; A.render(true); });
  act('cfg-region', function (el, d) { cfg.region = d.val; A.render(true); });
  act('cfg-series', function (el, d) { cfg.series = d.val; A.render(true); });
  act('cfg-gpucount', function (el, d) { cfg.gpuCount = Number(d.val) || 1; A.render(true); });
  act('cfg-product', function (el, d) {
    const p = getProduct(d.id);
    if (!p || p.stock < cfg.gpuCount) {
      A.toast(p && p.stock > 0 ? '该节点仅剩 ' + p.stock + ' 卡，请调整卡数后选择' : '该节点暂已售罄，可选择其他可用节点', true);
      return;
    }
    cfg.productId = p.id;
    A.render(true);
  });
  act('cfg-imgtype', function (el, d) { cfg.imgType = d.val; cfg.imgSearch = ''; A.render(true); });
  act('cfg-image', function (el, d) { cfg.imageId = d.id; A.render(true); });
  act('cfg-disk-preset', function (el, d) { cfg.diskData = Number(d.val) || 100; A.render(true); });
  act('cfg-shared-mount', function () { cfg.sharedMount = !cfg.sharedMount; A.render(true); });

  act('img-tab', function (el, d) { viewState.imgTab = d.val; A.render(true); });
  act('inst-filter', function (el, d) { viewState.instFilter = d.val; A.render(true); });
  act('billing-tab', function (el, d) { viewState.billingTab = d.val; A.render(true); });

  /* 委托 input / change 事件处理选配滑块、下拉框与搜索 */
  document.addEventListener('input', function (e) {
    const t = e.target;
    if (!t || !t.getAttribute) return;
    const actIn = t.getAttribute('data-action-input');
    if (!actIn) return;
    if (actIn === 'cfg-disk') { cfg.diskData = Number(t.value) || 50; A.render(true); }
    else if (actIn === 'cfg-inst-name') { cfg.instanceName = t.value; }
    else if (actIn === 'cfg-img-search') {
      cfg.imgSearch = t.value;
      A.render(true);
      const inp = document.querySelector('[data-action-input="cfg-img-search"]');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    } else if (actIn === 'img-hub-search') {
      viewState.imgSearch = t.value;
      A.render(true);
      const inp = document.querySelector('[data-action-input="img-hub-search"]');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    } else if (actIn === 'inst-search') {
      viewState.instSearch = t.value;
      A.render(true);
      const inp = document.querySelector('[data-action-input="inst-search"]');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    }
  });

  document.addEventListener('change', function (e) {
    const t = e.target;
    if (!t || !t.getAttribute) return;
    const actCh = t.getAttribute('data-action-change');
    if (!actCh) return;
    if (actCh === 'cfg-sort') { cfg.sortBy = t.value; A.render(true); }
    else if (actCh === 'cfg-autoshutdown') { cfg.autoShutdown = t.value; }
    else if (actCh === 'cfg-voucher') { cfg.voucherId = t.value; A.render(true); }
  });

  /* ==================== 全局充值弹窗（微信 / 支付宝 / 对公） ==================== */
  let rechargeState = { amount: 500, channel: '微信支付' };
  function renderRechargeBody() {
    const wallet = S.wallet(me().id);
    const presets = [
      { v: 50, tip: '新手体验' }, { v: 100, tip: '按量调试' }, { v: 200, tip: '常用档位' },
      { v: 500, tip: '送 ¥20 券' }, { v: 1000, tip: '送 ¥50 券' }, { v: 5000, tip: '企业推荐' }
    ];
    return '<div class="row between mb16" style="padding:11px 14px;border-radius:10px;background:var(--surface-muted)">' +
      '<span class="small muted">当前账户可用余额</span><b class="num" style="font-size:18px;color:var(--blue)">' + A.money(wallet.balance) + '</b></div>' +
      '<div class="field"><label>选择充值金额</label><div class="recharge-grid">' + presets.map(function (p) {
        return '<button type="button" class="recharge-amt-btn' + (rechargeState.amount === p.v ? ' active' : '') + '" data-action="pick-recharge-amt" data-val="' + p.v + '">¥' + p.v + '<small>' + p.tip + '</small></button>';
      }).join('') + '</div>' +
      '<input class="input" name="customAmt" type="number" min="10" step="10" value="' + rechargeState.amount + '" placeholder="或输入自定义充值金额（最低 ¥10）"></div>' +
      '<div class="field"><label>选择支付方式</label><div class="pay-method-grid">' + ['微信支付', '支付宝', '对公转账'].map(function (ch) {
        return '<button type="button" class="pay-method-btn' + (rechargeState.channel === ch ? ' active' : '') + '" data-action="pick-recharge-ch" data-val="' + ch + '">' + I(ch === '对公转账' ? 'building2' : 'card', 15) + ch + '</button>';
      }).join('') + '</div></div>' +
      '<div class="qr-mock-box"><div class="qr-visual" aria-hidden="true"></div>' +
        '<div><div class="h4">' + esc(rechargeState.channel) + ' · 应付 <span class="num" style="color:var(--orange)">' + A.money(rechargeState.amount) + '</span></div>' +
        '<div class="small muted mt6">演示环境已模拟收银台通道，点击下方「确认支付并到账」即可实时入账并写入收支流水。</div></div></div>';
  }

  function openRechargeModal() {
    if (!me()) { A.toast('请先登录后再充值', true); A.go('#/login'); return; }
    A.modal({
      title: '账户在线充值',
      wide: true,
      body: renderRechargeBody(),
      okText: '确认支付并立即到账',
      onOk: function () {
        const inp = document.querySelector('#modal-root [name="customAmt"]');
        const amt = Number(inp ? inp.value : rechargeState.amount) || 0;
        if (amt < 10) { A.toast('单次充值金额不能低于 ¥10', true); return false; }
        const u = me();
        const w = S.wallet(u.id);
        w.balance = +(w.balance + amt).toFixed(2);
        w.total_recharged = +(w.total_recharged + amt).toFixed(2);
        w.updated_at = A.nowStr();
        const ref = 'RCH' + A.orderNo().slice(3);
        S.add('walletTransactions', {
          id: A.uid('wt'), user_id: u.id, type: '充值', title: rechargeState.channel + '在线充值',
          amount: amt, balance_after: w.balance, ref_no: ref, channel: rechargeState.channel, created_at: A.nowStr()
        });
        S.add('paymentTransactions', {
          id: A.uid('p'), order_no: ref, channel: rechargeState.channel, amount: amt, status: '成功',
          idempotency_key: 'idem_' + ref.slice(-10), created_at: A.nowStr()
        });
        if (amt >= 500) {
          const bonus = amt >= 1000 ? 50 : 20;
          S.add('vouchers', {
            id: A.uid('vc'), user_id: u.id, name: '满充赠送算力代金券', amount: bonus,
            min_spend: bonus * 2, scope: '全计费方式通用', expire_at: '2027-03-31', status: '可用'
          });
        }
        S.notify('充值成功到账', '通过' + rechargeState.channel + '成功充值 ' + A.money(amt) + '，当前可用余额 ' + A.money(w.balance) + '。', '订单');
        S.audit('费用钱包', '在线充值 ' + A.money(amt), ref);
        S.save();
        A.toast('充值成功！+' + A.money(amt) + (amt >= 500 ? '（已额外赠送代金券）' : ''));
        A.render(true);
      }
    });
  }

  act('open-recharge', openRechargeModal);
  act('pick-recharge-amt', function (el, d) {
    rechargeState.amount = Number(d.val) || 100;
    const mb = document.querySelector('#modal-root .modal-body');
    if (mb) mb.innerHTML = renderRechargeBody();
  });
  act('pick-recharge-ch', function (el, d) {
    rechargeState.channel = d.val;
    const mb = document.querySelector('#modal-root .modal-body');
    if (mb) mb.innerHTML = renderRechargeBody();
  });

  act('claim-voucher', function () {
    const u = me();
    const exists = (st().vouchers || []).some(function (v) { return v.user_id === u.id && v.name === '开发者算力补贴券'; });
    if (exists) { A.toast('您已领取过该开发者补贴券', true); return; }
    S.add('vouchers', {
      id: A.uid('vc'), user_id: u.id, name: '开发者算力补贴券', amount: 100,
      min_spend: 200, scope: '全计费方式通用', expire_at: '2027-03-31', status: '可用'
    });
    S.notify('代金券到账', '开发者算力补贴券（¥100，满 ¥200 可用）已发放至您的账户。', '系统');
    A.toast('领取成功！¥100 代金券已入账');
    A.render(true);
  });

  act('apply-invoice', function () {
    const u = me();
    const w = S.wallet(u.id);
    A.modal({
      title: '申请开具电子发票',
      body: '<div class="form-grid">' +
        A.field('发票抬头', 'invTitle', u.realname, { required: true, full: true }) +
        A.field('发票类型', 'invType', '增值税电子普通发票', { type: 'select', options: ['增值税电子普通发票', '增值税电子专用发票'] }) +
        A.field('开票金额（元）', 'invAmt', Math.min(500, Math.max(50, Math.floor(w.total_recharged / 2))), { type: 'number', required: true }) +
        '</div>',
      okText: '提交开票申请',
      onOk: function () {
        const title = A.formVal('invTitle');
        const amt = Number(A.formVal('invAmt')) || 0;
        if (!title || amt <= 0) { A.toast('请填写有效发票抬头与金额', true); return false; }
        S.add('invoices', { id: A.uid('inv'), user_id: u.id, title: title, type: A.formVal('invType'), amount: amt, status: '已开具', created_at: A.nowStr() });
        S.audit('费用钱包', '申请开具电子发票', title + ' ' + A.money(amt));
        A.toast('电子发票已开具，已同步至发票列表');
        A.render(true);
      }
    });
  });

  /* ==================== 核心动作：创建并开机 GPU 实例 ==================== */
  act('create-instance', function () {
    const u = me(); if (!u) return;
    const p = getProduct(cfg.productId);
    const im = getImage(cfg.imageId);
    if (!p || p.stock < cfg.gpuCount) { A.toast('当前节点可用卡数不足，请更换节点或卡数', true); return; }

    const bMeta = billingMeta(cfg.billing);
    const price = calcPricing(p, cfg.billing, cfg.gpuCount, cfg.duration, cfg.diskData, cfg.voucherId);
    const w = S.wallet(u.id);
    if (w.balance < price.minBalanceRequired) {
      A.toast('账户可用余额不足（需 ≥ ' + A.money(price.minBalanceRequired) + '），请先充值', true);
      openRechargeModal();
      return;
    }

    /* 1. 扣减余额 & 核销代金券 */
    w.balance = +(w.balance - price.upfront).toFixed(2);
    w.total_spent = +(w.total_spent + price.upfront).toFixed(2);
    w.updated_at = A.nowStr();
    if (price.appliedVoucher) price.appliedVoucher.status = '已使用';

    /* 2. 扣减节点库存 */
    p.stock = Math.max(0, p.stock - cfg.gpuCount);
    if (p.stock === 0) p.rent_status = '需预约';

    /* 3. 生成实例记录 */
    const instId = 'ins-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + Math.random().toString(36).slice(2, 6);
    const autoName = (p.series || 'gpu').toLowerCase().replace(/\s+/g, '') + '-' + (im.framework || 'ai').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) + '-' + instId.slice(-3);
    const finalName = (cfg.instanceName || '').trim() || autoName;
    const sshPort = 30000 + Math.floor(Math.random() * 25000);
    const ports = (im.ports || ['8888 (JupyterLab)']).map(function (pt) {
      const num = parseInt(pt, 10) || 8888;
      const label = pt.replace(/^\d+\s*\(?|\)?$/g, '').trim() || ('端口 ' + num);
      return { port: num, name: label, url: 'https://' + instId.slice(-6) + '-' + num + '.app.aiyunchuang.gpu' };
    });

    const newInst = {
      id: instId, user_id: u.id, name: finalName,
      product_id: p.id, gpu_name: p.name, vram_gb: p.vram_gb || 24, gpu_count: cfg.gpuCount,
      cpu_cores: (p.cpu_cores || 16) * cfg.gpuCount, ram_gb: (p.ram_gb || 64) * cfg.gpuCount,
      disk_sys: 30, disk_data: cfg.diskData, shared_mount: cfg.sharedMount,
      region: p.region, node_id: p.node_id,
      image_id: im.id, image_name: im.name, image_type: im.imgType, cuda: im.cuda || '12.4',
      billing_mode: cfg.billing, billing_label: bMeta.name, duration_qty: price.qty,
      unit_price: price.gpuUnit, disk_hour_price: +(price.extraDisk * DISK_PRICE_PER_GB_HOUR).toFixed(3),
      spent_amount: price.upfront, auto_shutdown: cfg.billing === 'hourly' ? cfg.autoShutdown : '包期不自动关机',
      auto_renew: cfg.billing !== 'hourly' ? cfg.autoRenew : false,
      status: '启动中', no_gpu_mode: false,
      ssh_host: 'connect.' + (p.region_code || 'hz') + '1.aiyunchuang.gpu', ssh_port: sshPort, ssh_user: 'root', ssh_pwd: randomPwd(),
      jupyter_url: 'https://' + instId.slice(-6) + '.jupyter.aiyunchuang.gpu/?token=' + Math.random().toString(16).slice(2, 14),
      ports: ports,
      metrics: { gpu_util: 12, vram_used: 2.1, temp: 44, power: 118, cpu_util: 18, ram_used: 8.4, disk_used: +(im.size_gb * 0.6).toFixed(1) },
      created_at: A.nowStr(), expire_at: addExpireTime(cfg.billing, price.qty)
    };
    S.add('gpuInstances', newInst);

    /* 4. 写入订单、钱包流水、支付流水、通知与审计 */
    const ordNo = A.orderNo();
    S.add('orders', {
      id: A.uid('o'), order_no: ordNo, user_id: u.id, user_name: u.realname, tenant_id: u.tenant_id || null,
      item: p.name + ' × ' + cfg.gpuCount + ' · ' + bMeta.name + (cfg.billing !== 'hourly' ? '（' + price.qty + bMeta.unit + '）' : '') + ' · ' + im.name,
      category: 'AI算力', billing_mode: bMeta.name, total_amount: price.upfront,
      status: '进行中', payment_status: '已支付', created_at: A.nowStr(), source: '自助控制台'
    });
    S.add('walletTransactions', {
      id: A.uid('wt'), user_id: u.id, type: '消费',
      title: '创建实例 · ' + finalName + '（' + bMeta.name + (price.voucherDiscount ? '，券减¥' + price.voucherDiscount : '') + '）',
      amount: -price.upfront, balance_after: w.balance, ref_no: ordNo, channel: '余额扣款', created_at: A.nowStr()
    });
    S.add('paymentTransactions', {
      id: A.uid('p'), order_no: ordNo, channel: '账户余额', amount: price.upfront, status: '成功',
      idempotency_key: 'idem_' + ordNo.slice(-10), created_at: A.nowStr()
    });
    S.notify('GPU 实例创建成功', '实例 ' + finalName + '（' + p.name + ' × ' + cfg.gpuCount + '，' + bMeta.name + '）已扣款 ' + A.money(price.upfront) + '，正在拉取镜像启动。', '服务');
    S.audit('容器实例', '创建并开机 ' + finalName, instId);
    cfg.instanceName = '';
    cfg.voucherId = '';
    S.save();

    A.toast('实例 ' + finalName + ' 创建成功！正在拉取镜像并启动…');
    A.go('#/console/instances');

    /* 模拟 1.4 秒拉取镜像并进入运行中状态 */
    setTimeout(function () {
      const target = (st().gpuInstances || []).find(function (x) { return x.id === instId; });
      if (target && target.status === '启动中') {
        target.status = '运行中';
        target.metrics.gpu_util = 28;
        target.metrics.vram_used = 4.6;
        S.save();
        A.toast('实例 ' + target.name + ' 已启动就绪，可点击 JupyterLab 或 Web Terminal 连接');
        if (A.currentPath().indexOf('/console') === 0) A.render(true);
      }
    }, 1400);
  });

  /* ==================== 实例生命周期交互（开机/关机/无卡/重启/换镜像/保存镜像/扩容/续费/释放） ==================== */
  function findInst(id) { return (st().gpuInstances || []).find(function (x) { return x.id === id; }); }

  act('inst-stop', function (el, d) {
    const ins = findInst(d.id); if (!ins) return;
    if (ins.status === '运行中') {
      const p = getProduct(ins.product_id);
      if (p) { p.stock = Math.min(p.total_cards || 8, p.stock + ins.gpu_count); p.rent_status = '可租'; }
    }
    ins.status = '已关机';
    ins.no_gpu_mode = false;
    ins.metrics.gpu_util = 0; ins.metrics.vram_used = 0; ins.metrics.cpu_util = 0; ins.metrics.ram_used = 0;
    S.audit('容器实例', '关机实例', ins.id);
    S.save();
    A.toast('实例 ' + ins.name + ' 已关机，已停止 GPU 算力计费并保留数据盘');
    A.render(true);
  });

  act('inst-start', function (el, d) {
    const ins = findInst(d.id); if (!ins) return;
    const w = S.wallet(me().id);
    if (ins.billing_mode === 'hourly' && w.balance < 5) {
      A.toast('账户余额不足 ¥5，请先充值后再开机', true);
      openRechargeModal();
      return;
    }
    const p = getProduct(ins.product_id);
    if (p && p.stock < ins.gpu_count) {
      A.toast('当前宿主机余卡不足，可使用「无卡模式开机」导出数据或稍后重试', true);
      return;
    }
    if (p) { p.stock = Math.max(0, p.stock - ins.gpu_count); if (p.stock === 0) p.rent_status = '需预约'; }
    ins.status = '启动中';
    ins.no_gpu_mode = false;
    S.audit('容器实例', '开机实例', ins.id);
    S.save();
    A.toast('正在启动实例 ' + ins.name + '…');
    A.render(true);
    setTimeout(function () {
      const t = findInst(ins.id);
      if (t && t.status === '启动中') {
        t.status = '运行中';
        t.metrics.gpu_util = 35; t.metrics.vram_used = 6.2; t.metrics.cpu_util = 22; t.metrics.ram_used = 14.5;
        S.save();
        A.toast('实例 ' + t.name + ' 已开机运行');
        A.render(true);
      }
    }, 1000);
  });

  act('inst-start-nogpu', function (el, d) {
    const ins = findInst(d.id); if (!ins) return;
    ins.status = '无卡模式';
    ins.no_gpu_mode = true;
    ins.metrics.gpu_util = 0; ins.metrics.vram_used = 0; ins.metrics.cpu_util = 12; ins.metrics.ram_used = 4.2;
    S.audit('容器实例', '无卡模式开机', ins.id);
    S.save();
    A.toast('实例 ' + ins.name + ' 已进入无卡模式（¥0.10/时），可连接 SSH / 终端管理数据');
    A.render(true);
  });

  act('inst-restart', function (el, d) {
    const ins = findInst(d.id); if (!ins) return;
    const prev = ins.status;
    ins.status = '重启中';
    S.save();
    A.toast('正在重启实例 ' + ins.name + '…');
    A.render(true);
    setTimeout(function () {
      const t = findInst(ins.id);
      if (t && t.status === '重启中') {
        t.status = prev === '无卡模式' ? '无卡模式' : '运行中';
        S.audit('容器实例', '重启实例', t.id);
        S.save();
        A.toast('实例 ' + t.name + ' 重启完成');
        A.render(true);
      }
    }, 900);
  });

  /* 更换镜像（重装系统） */
  act('inst-change-image', function (el, d) {
    const ins = findInst(d.id); if (!ins) return;
    const imgs = st().gpuImages || [];
    A.modal({
      title: '更换镜像 / 重装系统 · ' + ins.name,
      wide: true,
      body: '<div class="alert info">' + I('info') + '<span>更换镜像将重置系统盘（/），<b>数据盘（/root/data）与共享云盘（/mnt/shared）数据完整保留</b>。</span></div>' +
        '<div class="field"><label>选择目标镜像</label><select class="select" name="newImgId" style="width:100%">' +
        imgs.map(function (im) {
          return '<option value="' + esc(im.id) + '"' + (im.id === ins.image_id ? ' selected' : '') + '>[' + esc(im.category) + '] ' + esc(im.name) + ' (CUDA ' + esc(im.cuda) + ')</option>';
        }).join('') + '</select></div>' +
        '<div class="note-box">当前镜像：<b>' + esc(ins.image_name) + '</b>（' + esc(ins.image_id) + '）</div>',
      okText: '确认更换并重建容器',
      onOk: function () {
        const nid = A.formVal('newImgId');
        const targetImg = getImage(nid);
        if (!targetImg) return false;
        ins.image_id = targetImg.id;
        ins.image_name = targetImg.name;
        ins.image_type = targetImg.imgType;
        ins.cuda = targetImg.cuda || '12.4';
        S.audit('容器实例', '更换镜像为 ' + targetImg.name, ins.id);
        S.notify('镜像更换完成', '实例 ' + ins.name + ' 已切换至镜像「' + targetImg.name + '」，数据盘文件已保留。', '服务');
        S.save();
        A.toast('已更换镜像：' + targetImg.name);
        A.render(true);
      }
    });
  });

  /* 保存为私有镜像 */
  act('inst-save-image', function (el, d) {
    const ins = findInst(d.id); if (!ins) return;
    A.modal({
      title: '保存实例为自定义镜像 · ' + ins.name,
      body: '<div class="alert info">' + I('info') + '<span>将当前容器系统盘环境（Python 包、CUDA 依赖、系统配置）打包为私有镜像，可在「镜像中心 → 我的镜像」中一键复用或批量部署。</span></div>' +
        '<div class="form-grid">' +
        A.field('自定义镜像名称', 'imgName', ins.name + '-snapshot-v1', { required: true, full: true }) +
        A.field('标签（逗号分隔）', 'imgTags', '私有镜像, ' + ins.gpu_name.split(' ').pop(), { full: true }) +
        A.field('备注说明', 'imgDesc', '基于 ' + ins.image_name + ' 打包的私有环境快照。', { type: 'textarea', full: true }) +
        '</div>',
      okText: '立即打包保存',
      onOk: function () {
        const name = A.formVal('imgName');
        if (!name) { A.toast('请填写镜像名称', true); return false; }
        const u = me();
        const newId = 'IMGCUST' + A.orderNo().slice(3) + Math.floor(100 + Math.random() * 899);
        const tags = (A.formVal('imgTags') || '私有镜像').split(/[,，]/).map(function (x) { return x.trim(); }).filter(Boolean);
        S.add('gpuImages', {
          id: newId, imgType: '03', category: '我的镜像', name: name,
          os: 'Ubuntu 22.04 LTS', framework: 'Custom Snapshot', cuda: ins.cuda || '12.4', python: '3.11',
          size_gb: +(15 + Math.random() * 12).toFixed(1), min_vram: ins.vram_gb || 24,
          ports: (ins.ports || []).map(function (pt) { return pt.port + ' (' + pt.name + ')'; }),
          desc: A.formVal('imgDesc') || '从实例保存的私有镜像',
          tags: tags, official: false, owner_id: u.id, source_instance: ins.id,
          docker_uri: 'registry.aiyunchuang.internal/' + u.username + '/' + name.toLowerCase().replace(/[^a-z0-9-_]/g, '') + ':latest',
          created_at: A.nowStr()
        });
        S.notify('私有镜像保存成功', '已将实例 ' + ins.name + ' 打包为「' + name + '」，可前往镜像中心一键创建新实例。', '服务');
        S.audit('镜像中心', '从实例保存镜像 ' + name, newId);
        A.toast('已保存至「我的镜像」：' + name);
        A.render(true);
      }
    });
  });

  /* 导入自定义 Docker 镜像 */
  act('open-import-image', function () {
    const u = me(); if (!u) return;
    A.modal({
      title: '导入自定义 Docker 镜像',
      wide: true,
      body: '<div class="form-grid">' +
        A.field('镜像名称', 'dName', '', { required: true, placeholder: '如：Qwen2.5-vLLM-定制推理镜像', full: true }) +
        A.field('Docker 镜像地址（URI）', 'dUri', 'registry.cn-hangzhou.aliyuncs.com/my-org/ai-env:cuda124', { required: true, full: true }) +
        A.field('CUDA 版本', 'dCuda', '12.4', { type: 'select', options: ['12.8', '12.6', '12.4', '12.1', '11.8'] }) +
        A.field('建议最小显存 (GB)', 'dVram', '24', { type: 'select', options: ['12', '16', '24', '48', '80'] }) +
        A.field('默认暴露端口', 'dPorts', '8888 (JupyterLab), 8000 (API)', { full: true }) +
        A.field('镜像说明', 'dDesc', '', { type: 'textarea', placeholder: '描述预装框架、模型或启动脚本…', full: true }) +
        '</div>',
      okText: '导入并加入我的镜像',
      onOk: function () {
        const name = A.formVal('dName');
        const uri = A.formVal('dUri');
        if (!name || !uri) { A.toast('请填写镜像名称与 Docker 镜像地址', true); return false; }
        const newId = 'IMGCUST' + A.orderNo().slice(3) + Math.floor(100 + Math.random() * 899);
        const ports = (A.formVal('dPorts') || '8888 (JupyterLab)').split(/[,，]/).map(function (x) { return x.trim(); }).filter(Boolean);
        S.add('gpuImages', {
          id: newId, imgType: '03', category: '我的镜像', name: name,
          os: 'Ubuntu 22.04 LTS', framework: 'Docker Custom', cuda: A.formVal('dCuda') || '12.4', python: '3.11',
          size_gb: 18.6, min_vram: Number(A.formVal('dVram')) || 24, ports: ports,
          desc: A.formVal('dDesc') || '通过 Docker 仓库导入的自定义算力镜像。',
          tags: ['Docker 导入', '私有镜像'], official: false, owner_id: u.id,
          docker_uri: uri, created_at: A.nowStr()
        });
        cfg.imgType = '03';
        cfg.imageId = newId;
        viewState.imgTab = '03';
        S.audit('镜像中心', '导入 Docker 镜像 ' + name, newId);
        A.toast('Docker 镜像已导入并加入「我的镜像」');
        A.render(true);
      }
    });
  });

  act('edit-custom-image', function (el, d) {
    const im = getImage(d.id); if (!im) return;
    A.modal({
      title: '编辑私有镜像',
      body: '<div class="form-grid">' +
        A.field('镜像名称', 'eName', im.name, { required: true, full: true }) +
        A.field('镜像说明', 'eDesc', im.desc, { type: 'textarea', full: true }) +
        '</div>',
      okText: '保存修改',
      onOk: function () {
        const n = A.formVal('eName'); if (!n) { A.toast('名称不能为空', true); return false; }
        im.name = n; im.desc = A.formVal('eDesc'); S.save();
        A.toast('镜像信息已更新'); A.render(true);
      }
    });
  });

  act('delete-custom-image', function (el, d) {
    const im = getImage(d.id); if (!im) return;
    A.modal({
      title: '删除私有镜像',
      body: '<div class="alert warn">' + I('alert') + '<span>确定要删除私有镜像 <b>' + esc(im.name) + '</b> 吗？删除后无法恢复（不影响已使用该镜像创建的运行实例）。</span></div>',
      okText: '确认删除',
      onOk: function () {
        st().gpuImages = st().gpuImages.filter(function (x) { return x.id !== d.id; });
        S.audit('镜像中心', '删除私有镜像', d.id);
        S.save();
        A.toast('已删除私有镜像');
        A.render(true);
      }
    });
  });

  /* 扩容数据盘 */
  act('inst-expand-disk', function (el, d) {
    const ins = findInst(d.id); if (!ins) return;
    A.modal({
      title: '数据盘在线扩容 · ' + ins.name,
      body: '<div class="kv-grid mb16"><div class="kv"><span>当前数据盘</span><b>' + ins.disk_data + ' GB</b></div><div class="kv"><span>扩容单价</span><b>¥0.45 / GB / 月（按月折算）</b></div></div>' +
        A.field('增加容量（GB）', 'addGb', '100', { type: 'select', options: ['50', '100', '200', '500', '1000'] }),
      okText: '支付并立即扩容',
      onOk: function () {
        const addGb = Number(A.formVal('addGb')) || 100;
        const fee = +(addGb * 0.45).toFixed(2);
        const w = S.wallet(me().id);
        if (w.balance < fee) { A.toast('余额不足，需要 ' + A.money(fee), true); return false; }
        w.balance = +(w.balance - fee).toFixed(2);
        w.total_spent = +(w.total_spent + fee).toFixed(2);
        ins.disk_data += addGb;
        ins.spent_amount = +(ins.spent_amount + fee).toFixed(2);
        const ref = A.orderNo();
        S.add('walletTransactions', { id: A.uid('wt'), user_id: me().id, type: '消费', title: '数据盘扩容 +' + addGb + 'GB · ' + ins.name, amount: -fee, balance_after: w.balance, ref_no: ref, channel: '余额扣款', created_at: A.nowStr() });
        S.audit('容器实例', '扩容数据盘 +' + addGb + 'GB', ins.id);
        S.save();
        A.toast('扩容成功！数据盘已增至 ' + ins.disk_data + 'GB（扣费 ' + A.money(fee) + '）');
        A.render(true);
      }
    });
  });

  /* 续费 / 按量转包日包周包月 */
  act('inst-renew', function (el, d) {
    const ins = findInst(d.id); if (!ins) return;
    const p = getProduct(ins.product_id);
    const dPrice = +(unitGpuPrice(p, 'daily') * ins.gpu_count).toFixed(2);
    const wPrice = +(unitGpuPrice(p, 'weekly') * ins.gpu_count).toFixed(2);
    const mPrice = +(unitGpuPrice(p, 'monthly') * ins.gpu_count).toFixed(2);
    A.modal({
      title: (ins.billing_mode === 'hourly' ? '按量转包期 · ' : '包期续费 · ') + ins.name,
      wide: true,
      body: '<div class="alert info">' + I('info') + '<span>转包期或续费享受大幅折扣，费用直接从账户余额扣除（当前余额 <b>' + A.money(S.wallet(me().id).balance) + '</b>）。</span></div>' +
        '<div class="form-grid">' +
        A.field('选择套餐类型', 'planType', ins.billing_mode === 'hourly' ? 'monthly' : ins.billing_mode, {
          type: 'select',
          options: [
            { value: 'daily', label: '包日（' + A.money(dPrice) + ' / 天 · 约8.4折）' },
            { value: 'weekly', label: '包周（' + A.money(wPrice) + ' / 周 · 约7.5折）' },
            { value: 'monthly', label: '包月（' + A.money(mPrice) + ' / 月 · 约6.5折）' }
          ], full: true
        }) +
        A.field('购买周期数', 'planQty', '1', { type: 'select', options: ['1', '2', '3', '6'], full: true }) +
        '</div>',
      okText: '确认支付并生效',
      onOk: function () {
        const mode = A.formVal('planType') || 'monthly';
        const qty = Number(A.formVal('planQty')) || 1;
        const unit = unitGpuPrice(p, mode);
        const total = +(unit * ins.gpu_count * qty).toFixed(2);
        const w = S.wallet(me().id);
        if (w.balance < total) {
          A.toast('余额不足（需 ' + A.money(total) + '），请先充值', true);
          return false;
        }
        const bMeta = billingMeta(mode);
        w.balance = +(w.balance - total).toFixed(2);
        w.total_spent = +(w.total_spent + total).toFixed(2);
        ins.billing_mode = mode;
        ins.billing_label = bMeta.name;
        ins.unit_price = unit;
        ins.expire_at = addExpireTime(mode, qty);
        ins.spent_amount = +(ins.spent_amount + total).toFixed(2);
        const ref = A.orderNo();
        S.add('orders', { id: A.uid('o'), order_no: ref, user_id: me().id, user_name: me().realname, tenant_id: null, item: ins.name + ' · ' + bMeta.name + '续费 (' + qty + bMeta.unit + ')', category: 'AI算力', billing_mode: bMeta.name, total_amount: total, status: '已完成', payment_status: '已支付', created_at: A.nowStr(), source: '自助控制台' });
        S.add('walletTransactions', { id: A.uid('wt'), user_id: me().id, type: '消费', title: '实例' + bMeta.name + '续费 · ' + ins.name, amount: -total, balance_after: w.balance, ref_no: ref, channel: '余额扣款', created_at: A.nowStr() });
        S.audit('容器实例', bMeta.name + '续费 ' + A.money(total), ins.id);
        S.save();
        A.toast('操作成功！实例已切换为' + bMeta.name + '，到期时间 ' + ins.expire_at);
        A.render(true);
      }
    });
  });

  /* 释放销毁实例 */
  act('inst-release', function (el, d) {
    const ins = findInst(d.id); if (!ins) return;
    const refund = ins.billing_mode !== 'hourly' ? +(ins.unit_price * ins.gpu_count * 0.25).toFixed(2) : 0;
    A.modal({
      title: '释放（销毁）实例 · ' + ins.name,
      body: '<div class="alert warn">' + I('alert') + '<span>释放实例将永久删除容器系统盘与本地数据盘（/root/data），共享云盘（/mnt/shared）不受影响。如需保留环境，请先点击「保存镜像」。</span></div>' +
        '<div class="kv-grid"><div class="kv"><span>实例 ID</span><b>' + esc(ins.id) + '</b></div><div class="kv"><span>GPU 规格</span><b>' + esc(ins.gpu_name) + ' × ' + ins.gpu_count + '</b></div>' +
        '<div class="kv"><span>当前计费</span><b>' + esc(ins.billing_label) + '</b></div><div class="kv"><span>预计退还余额</span><b style="color:var(--green)">' + (refund > 0 ? A.money(refund) + '（包期剩余折算）' : '按量停止计费') + '</b></div></div>',
      okText: '确认彻底释放',
      onOk: function () {
        if (ins.status === '运行中' || ins.status === '启动中') {
          const p = getProduct(ins.product_id);
          if (p) { p.stock = Math.min(p.total_cards || 8, p.stock + ins.gpu_count); p.rent_status = '可租'; }
        }
        st().gpuInstances = st().gpuInstances.filter(function (x) { return x.id !== ins.id; });
        if (refund > 0) {
          const w = S.wallet(me().id);
          w.balance = +(w.balance + refund).toFixed(2);
          S.add('walletTransactions', { id: A.uid('wt'), user_id: me().id, type: '退款', title: '释放包期实例按比例退费 · ' + ins.name, amount: refund, balance_after: w.balance, ref_no: 'REF' + A.orderNo().slice(3), channel: '原路退回余额', created_at: A.nowStr() });
        }
        S.notify('实例已释放', '实例 ' + ins.name + ' 已释放销毁' + (refund > 0 ? '，包期剩余费用 ' + A.money(refund) + ' 已退回余额。' : '，GPU 计费已停止。'), '服务');
        S.audit('容器实例', '释放实例', ins.id);
        S.save();
        A.toast('实例 ' + ins.name + ' 已释放' + (refund > 0 ? '，退回 ' + A.money(refund) : ''));
        A.render(true);
      }
    });
  });

  /* ==================== 连接工具：JupyterLab / SSH / 交互式 Web Terminal / 端口 / 监控 ==================== */
  act('inst-jupyter', function (el, d) {
    const ins = findInst(d.id); if (!ins) return;
    A.modal({
      title: 'JupyterLab 工作台 · ' + ins.name,
      wide: true,
      body: '<div class="alert ok">' + I('checkCircle') + '<span>JupyterLab 服务已就绪（端口 8888），环境已自动激活 Conda 与 GPU 驱动。</span></div>' +
        '<div class="field"><label>直连访问地址（含自动认证 Token）</label><div class="row" style="gap:8px"><div class="code-line grow">' + esc(ins.jupyter_url) + '</div>' +
        '<button type="button" class="btn btn-soft btn-sm" data-action="copy" data-text="' + esc(ins.jupyter_url) + '">' + I('copy', 14) + '复制链接</button></div></div>' +
        '<div class="panel mt16" style="margin-bottom:0"><div class="panel-head"><h4 class="h4">容器工作目录预览（/root）</h4><span class="pill p-blue">' + esc(ins.image_name) + '</span></div>' +
        '<div class="panel-body flush">' + A.table([
          { label: '文件名 / 目录', render: function (f) { return '<span class="cell-main">' + esc(f.n) + '</span>'; } },
          { label: '类型', key: 't' }, { label: '大小', key: 's' }, { label: '说明', key: 'd' }
        ], [
          { n: 'data/', t: '目录（数据盘）', s: ins.disk_data + ' GB', d: '持久化 NVMe 数据盘，关机/换镜像保留' },
          { n: 'shared/', t: '挂载云盘', s: '100 GB', d: '跨实例共享数据集与权重目录' },
          { n: 'quickstart_gpu_check.ipynb', t: 'Notebook', s: '18 KB', d: '预置 CUDA 与 PyTorch GPU 连通性检测脚本' },
          { n: 'train_lora_demo.py', t: 'Python', s: '12 KB', d: '示例微调/推理启动脚本' }
        ]) + '</div></div>',
      okText: null, cancelText: '关闭'
    });
  });

  act('inst-ssh', function (el, d) {
    const ins = findInst(d.id); if (!ins) return;
    const cmd = 'ssh -p ' + ins.ssh_port + ' ' + ins.ssh_user + '@' + ins.ssh_host;
    A.modal({
      title: 'SSH 远程登录信息 · ' + ins.name,
      wide: true,
      body: '<div class="field"><label>SSH 登录命令（支持 VS Code Remote-SSH / Cursor / 终端）</label>' +
        '<div class="row" style="gap:8px"><div class="code-line grow">' + esc(cmd) + '</div>' +
        '<button type="button" class="btn btn-primary btn-sm" data-action="copy" data-text="' + esc(cmd) + '">' + I('copy', 14) + '复制命令</button></div></div>' +
        '<div class="field"><label>Root 登录密码</label>' +
        '<div class="row" style="gap:8px"><div class="code-line grow">' + esc(ins.ssh_pwd) + '</div>' +
        '<button type="button" class="btn btn-soft btn-sm" data-action="copy" data-text="' + esc(ins.ssh_pwd) + '">' + I('copy', 14) + '复制密码</button></div></div>' +
        '<div class="kv-grid"><div class="kv"><span>连接主机</span><b>' + esc(ins.ssh_host) + '</b></div><div class="kv"><span>端口</span><b>' + ins.ssh_port + '</b></div>' +
        '<div class="kv"><span>用户名</span><b>' + esc(ins.ssh_user) + '</b></div><div class="kv"><span>SFTP 文件传输</span><b>支持（端口 ' + ins.ssh_port + '）</b></div></div>',
      okText: null, cancelText: '关闭'
    });
  });

  /* 交互式 Web Terminal */
  let activeTermInstId = null;
  function runTermCommand(ins, rawCmd) {
    const cmd = (rawCmd || '').trim();
    if (!cmd) return '';
    if (cmd === 'help') {
      return '支持演示命令：\n  nvidia-smi       查看 GPU 显卡、显存、温度与 CUDA 版本\n  ls / ls -la      查看工作目录\n  df -h            查看系统盘、数据盘与共享云盘容量\n  free -h          查看 CPU 内存占用\n  python --version 查看 Python 版本\n  pip list         查看预装 AI 框架包\n  uptime           查看实例运行时长与负载\n  clear            清屏';
    }
    if (cmd === 'nvidia-smi') {
      if (ins.status === '无卡模式') return 'NVIDIA-SMI has failed: 当前实例运行在「无卡模式（0 GPU）」，如需使用 GPU 请关机后点击普通开机。';
      let rows = '';
      for (let i = 0; i < ins.gpu_count; i++) {
        rows += '|   ' + i + '  ' + ins.gpu_name.slice(0, 22).padEnd(22, ' ') + ' On | 00000000:0' + (i + 1) + ':00.0 Off |                  Off |\n' +
          '| 36%   ' + ins.metrics.temp + 'C    P2   ' + ins.metrics.power + 'W / 450W |  ' + Math.round(ins.metrics.vram_used * 1024 / ins.gpu_count) + 'MiB / ' + (ins.vram_gb * 1024) + 'MiB |     ' + ins.metrics.gpu_util + '%      Default |\n';
      }
      return '+---------------------------------------------------------------------------------------+\n' +
        '| NVIDIA-SMI 560.35.03    Driver Version: 560.35.03    CUDA Version: ' + esc(ins.cuda) + '               |\n' +
        '|-----------------------------------------+----------------------+----------------------+\n' +
        rows +
        '+---------------------------------------------------------------------------------------+';
    }
    if (cmd === 'ls' || cmd === 'ls -la') {
      return 'total 36\ndrwxr-xr-x 1 root root 4096 Dec 06 16:40 .\ndrwxr-xr-x 1 root root 4096 Dec 06 10:15 data\ndrwxr-xr-x 1 root root 4096 Dec 06 10:15 shared\n-rw-r--r-- 1 root root 18420 Dec 06 10:16 quickstart_gpu_check.ipynb\n-rw-r--r-- 1 root root 12104 Dec 06 11:02 train_lora_demo.py';
    }
    if (cmd === 'pwd') return '/root';
    if (cmd === 'df -h') {
      return 'Filesystem      Size  Used Avail Use% Mounted on\noverlay          30G   11G   19G  37% /\n/dev/nvme0n1   ' + String(ins.disk_data).padStart(4, ' ') + 'G   ' + Math.round(ins.metrics.disk_used || 28) + 'G  ' + Math.max(1, ins.disk_data - Math.round(ins.metrics.disk_used || 28)) + 'G  ' + Math.round((ins.metrics.disk_used || 28) / ins.disk_data * 100) + '% /root/data\nshared-nas      100G   14G   86G  14% /mnt/shared';
    }
    if (cmd === 'free -h') {
      return '               total        used        free      shared  buff/cache   available\nMem:            ' + ins.ram_gb + 'Gi        ' + Math.round(ins.metrics.ram_used || 12) + 'Gi        ' + Math.max(2, ins.ram_gb - Math.round(ins.metrics.ram_used || 12)) + 'Gi       120Mi       4.2Gi        ' + Math.max(4, ins.ram_gb - Math.round(ins.metrics.ram_used || 12)) + 'Gi';
    }
    if (cmd === 'python --version' || cmd === 'python3 --version') return 'Python 3.11.10 (main, Conda AI-Env)';
    if (cmd === 'pip list') return 'Package            Version\n------------------ ---------\ntorch              2.4.1+cu124\ntransformers       4.46.3\naccelerate         1.1.1\nvllm               0.6.4\njupyterlab         4.2.5\nflash-attn         2.6.3';
    if (cmd === 'uptime') return ' 17:15:08 up 6:59,  1 user,  load average: 1.42, 1.28, 1.15';
    return 'bash: 已执行 `' + cmd + '`（演示终端，输入 help 查看支持的内置诊断命令）';
  }

  function appendTerm(cmd) {
    const ins = findInst(activeTermInstId); if (!ins) return;
    const outEl = document.getElementById('term-out');
    if (!outEl) return;
    if (cmd.trim() === 'clear') { outEl.textContent = ''; return; }
    const res = runTermCommand(ins, cmd);
    outEl.textContent += '\nroot@' + ins.name + ':~# ' + cmd + '\n' + res + '\n';
    outEl.scrollTop = outEl.scrollHeight;
  }

  act('inst-terminal', function (el, d) {
    const ins = findInst(d.id); if (!ins) return;
    activeTermInstId = ins.id;
    const initLog = 'Welcome to 智算云创AICloud GPU Container (' + ins.image_name + ')\n' +
      'Instance: ' + ins.id + ' | Region: ' + ins.region + ' | Mode: ' + ins.status + '\n' +
      'Type "help" or click a quick command chip above.\n\n' +
      'root@' + ins.name + ':~# nvidia-smi\n' + runTermCommand(ins, 'nvidia-smi') + '\n';

    A.modal({
      title: 'Web Terminal · ' + ins.name,
      wide: true,
      body: '<div class="term-quick-cmds">' + ['nvidia-smi', 'df -h', 'free -h', 'ls -la', 'pip list', 'uptime', 'help', 'clear'].map(function (c) {
        return '<button type="button" class="term-cmd-chip" data-action="term-quick" data-cmd="' + c + '">' + c + '</button>';
      }).join('') + '</div>' +
        '<div class="term-win"><div class="term-bar"><div class="term-dots"><i style="background:#ef4444"></i><i style="background:#f59e0b"></i><i style="background:#22c55e"></i></div>' +
        '<span>root@' + esc(ins.name) + ' (' + esc(ins.ssh_host) + ':' + ins.ssh_port + ')</span></div>' +
        '<div class="term-output" id="term-out">' + esc(initLog) + '</div>' +
        '<div class="term-input-row"><span class="term-prompt">root@' + esc(ins.name) + ':~#</span>' +
        '<input class="term-input" id="term-in" placeholder="输入 Linux / nvidia-smi 命令并回车…" autocomplete="off"></div></div>',
      okText: null, cancelText: '断开终端'
    });
    setTimeout(function () {
      const inp = document.getElementById('term-in');
      if (inp) {
        inp.focus();
        inp.addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter') {
            ev.preventDefault(); ev.stopPropagation();
            const v = inp.value; inp.value = '';
            appendTerm(v);
          }
        });
      }
    }, 30);
  });

  act('term-quick', function (el, d) { appendTerm(d.cmd); });

  /* 端口转发管理 */
  act('inst-ports', function (el, d) {
    const ins = findInst(d.id); if (!ins) return;
    const renderBody = function () {
      return '<div class="alert info">' + I('info') + '<span>实例支持自动映射容器内 HTTP/WebSocket 端口为 HTTPS 公网预览域名，适合 ComfyUI / Gradio / vLLM API / TensorBoard。</span></div>' +
        A.table([
          { label: '容器端口', render: function (p) { return '<b class="num">' + p.port + '</b>'; } },
          { label: '服务名称', key: 'name' },
          { label: '公网预览地址', render: function (p) { return '<span class="code-line">' + esc(p.url) + '</span>'; } },
          { label: '操作', width: '110px', render: function (p) {
            return '<div class="row-actions"><button type="button" class="btn btn-soft btn-sm" data-action="copy" data-text="' + esc(p.url) + '">复制</button></div>';
          } }
        ], ins.ports || []) +
        '<div class="divider"></div><div class="form-grid">' +
        A.field('新增暴露端口', 'newPort', '7860', { type: 'number', placeholder: '如 7860 / 8000' }) +
        A.field('服务备注名', 'newPortName', 'Gradio WebUI', { placeholder: '如 OpenAI API' }) +
        '</div>';
    };
    A.modal({
      title: '自定义端口与公网服务 · ' + ins.name,
      wide: true,
      body: renderBody(),
      okText: '添加端口映射',
      onOk: function () {
        const pt = parseInt(A.formVal('newPort'), 10);
        const nm = A.formVal('newPortName') || ('服务 ' + pt);
        if (!pt || pt < 1 || pt > 65535) { A.toast('请输入 1~65535 之间的有效端口号', true); return false; }
        if (!ins.ports) ins.ports = [];
        if (ins.ports.some(function (x) { return x.port === pt; })) { A.toast('该端口已配置映射', true); return false; }
        ins.ports.push({ port: pt, name: nm, url: 'https://' + ins.id.slice(-6) + '-' + pt + '.app.aiyunchuang.gpu' });
        S.save();
        A.toast('已暴露端口 ' + pt + '（' + nm + '）');
        A.render(true);
      }
    });
  });

  /* 资源监控弹窗 */
  act('inst-monitor', function (el, d) {
    const ins = findInst(d.id); if (!ins) return;
    const m = ins.metrics || { gpu_util: 0, vram_used: 0, temp: 30, power: 20, cpu_util: 0, ram_used: 0, disk_used: 20 };
    const totalVram = ins.vram_gb * ins.gpu_count;
    const vramPct = Math.min(100, Math.round((m.vram_used / totalVram) * 100));
    const ramPct = Math.min(100, Math.round((m.ram_used / ins.ram_gb) * 100));
    const diskPct = Math.min(100, Math.round((m.disk_used / ins.disk_data) * 100));
    A.modal({
      title: '实例实时资源监控 · ' + ins.name,
      wide: true,
      body: '<div class="grid g2">' + [
        ['GPU 计算利用率', m.gpu_util + '%', m.gpu_util, '当前温度 ' + m.temp + '°C · 功耗 ' + m.power + 'W'],
        ['GPU 显存占用', m.vram_used + ' / ' + totalVram + ' GB', vramPct, ins.gpu_name + ' × ' + ins.gpu_count],
        ['CPU / 内存使用', m.cpu_util + '% · ' + m.ram_used + '/' + ins.ram_gb + 'GB', ramPct, ins.cpu_cores + ' vCPU 分配'],
        ['数据盘占用 (/root/data)', m.disk_used + ' / ' + ins.disk_data + ' GB', diskPct, 'NVMe 高速本地存储']
      ].map(function (k) {
        return '<div class="card card-pad" style="box-shadow:none"><div class="row between mb8"><span class="small muted">' + k[0] + '</span><b class="num">' + k[1] + '</b></div>' +
          '<div class="progress"><i style="width:' + k[2] + '%"></i></div><div class="tiny muted mt10">' + k[3] + '</div></div>';
      }).join('') + '</div>',
      okText: null, cancelText: '关闭'
    });
  });

  window.AIYC_GPU_CONSOLE = {
    BILLING_MODES: BILLING_MODES,
    unitGpuPrice: unitGpuPrice,
    openRechargeModal: openRechargeModal
  };
})();
