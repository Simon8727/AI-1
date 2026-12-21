(() => {
  'use strict';
  const routes = [
    ['/console', '控制台总览', 'gauge'],
    ['/console/create', '算力市场', 'cpu'],
    ['/console/instances', '我的实例', 'server'],
    ['/console/profile', '个人资料', 'user'],
    ['/console/security', '账号安全', 'shield']
  ];
  const nodes = [
    ['RTX 4090', 24, 16, 64, '杭州', 2.18, 6],
    ['RTX 4090D', 24, 14, 48, '北京', 1.98, 4],
    ['L40S', 48, 16, 64, '深圳', 4.8, 8],
    ['RTX PRO 6000', 96, 20, 96, '杭州', 8.6, 4],
    ['A100 SXM', 80, 24, 112, '北京', 10.8, 5],
    ['H100 SXM', 80, 32, 128, '深圳', 18, 2]
  ];
  const images = ['PyTorch 2.4.1 · CUDA 12.4', 'ComfyUI · FLUX.1', 'LLaMA-Factory · Python 3.11', 'Ubuntu 22.04 · CUDA 12.4'];
  const esc = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const icon = name => window.AIYC.icon(name, 18);
  const link = (to, label, primary=false) => `<a href="#${to}" class="ua-btn${primary?' ua-primary':''}">${label}</a>`;
  const alertBox = '<div class="ua-notice" role="alert"></div>';
  const report = (root, message) => {
    const box = root.querySelector('.ua-notice');
    box.textContent = message;
    box.scrollIntoView({block:'nearest'});
  };

  async function request(endpoint, data, full=false) {
    const response = await fetch('/account-api/' + endpoint, {
      method: data ? 'POST' : 'GET', credentials:'same-origin', cache:'no-store',
      headers: data ? {'Content-Type':'application/json'} : {},
      body: data ? JSON.stringify(data) : undefined, signal: AbortSignal.timeout(15000)
    }).catch(() => { throw Error('无法连接账号服务，请稍后重试。'); });
    if (endpoint === 'me' && response.status === 401) return null;
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !('user' in result)) {
      const error = Error(result.error || '账号服务暂时不可用，请稍后重试。');
      error.status = response.status;
      throw error;
    }
    return full ? result : result.user;
  }
  const session = () => request('me');

  function codeFields() {
    return `<div class="ua-code">
      <label>邮箱验证码<input name="code" placeholder="6 位数字" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required></label>
      <button class="ua-btn" type="button">获取验证码</button>
    </div>
    <div class="ua-code-status" role="status"></div>`;
  }

  function authForm(mode, next) {
    const signup = mode === 'register', reset = mode === 'reset', change = mode === 'password';
    const verify = signup || reset, login = mode === 'login';
    const title = signup ? '邮箱注册' : reset ? '找回密码' : change ? '修改密码' : '登录智算云创';
    const query = '?next=' + encodeURIComponent(next || '/console');
    return `<form class="ua-form" method="post">
      <h2>${title}</h2>
      <p>${change?'保存后，其他设备需要重新登录。':reset?'仅支持已验证的邮箱。老用户请先登录，在「账号安全」中验证邮箱。':signup?'邮箱将作为登录账号，请确认填写无误。':'使用智算云创账号管理你的算力工作台。'}</p>
      ${change ? '<label>当前密码<input type="password" name="oldPassword" autocomplete="current-password" required></label>' :
        verify ? `<label>邮箱地址<input type="email" name="email" placeholder="${reset?'请输入注册邮箱':'请输入常用邮箱'}" maxlength="254" autocomplete="username" autocapitalize="none" required></label>
          ${codeFields()}` :
        '<label>邮箱或用户名<input name="username" placeholder="请输入邮箱或原用户名" maxlength="254" autocomplete="username" autocapitalize="none" required></label>'}
      ${login?`<a class="ua-forgot" href="#/reset${query}">忘记密码？</a>`:''}
      <label>${change||reset?'新密码':'密码'}<input type="password" name="password" autocomplete="${login?'current-password':'new-password'}" placeholder="${login?'请输入密码':'10–128 位，请勿复用其他网站密码'}" minlength="10" maxlength="128" required></label>
      ${login?'':'<label>确认密码<input name="repeat" type="password" autocomplete="new-password" required></label>'}
      ${alertBox}
      <button class="ua-btn ua-primary" type="submit">${change?'保存新密码':reset?'重置密码':signup?'注册并登录':'登录'}</button>
      ${change?'':`<div class="ua-switch">${reset?'':signup?'已有账号？':'还没有账号？'}<a href="#/${login?'register':'login'}${query}">${reset?'返回登录':signup?'直接登录':'立即注册'}</a></div>`}
    </form>`;
  }

  function bindCode(form, purpose, accountEmail) {
    const button = form.querySelector('.ua-code button');
    const status = form.querySelector('.ua-code-status');
    const {email, code} = form.elements;
    if (email) email.oninput = () => { code.value = ''; status.textContent = ''; };
    button.onclick = async () => {
      if (email && !email.reportValidity()) return;
      button.disabled = true;
      if (email) email.readOnly = true;
      button.textContent = '发送中…';
      form.querySelector('.ua-notice').textContent = '';
      status.textContent = '';
      try {
        await request('code', {email:accountEmail || email.value, purpose});
        status.textContent = purpose === 'reset'
          ? '若该邮箱已注册并验证，将收到验证码，5 分钟内有效。'
          : '请查收邮箱验证码，5 分钟内有效。';
        code.value = '';
        code.focus();
        const until = Date.now() + 60000;
        function tick() {
          if (!button.isConnected) return;
          const seconds = Math.ceil((until - Date.now()) / 1000);
          button.disabled = seconds > 0;
          button.textContent = seconds > 0 ? seconds + ' 秒后重发' : '重新发送';
          if (seconds > 0) setTimeout(tick, 1000);
        }
        tick();
      } catch (err) {
        report(form, err.message);
        button.disabled = false;
        button.textContent = '重新发送';
      } finally { if (email) email.readOnly = false; }
    };
  }

  let resetComplete = false;
  function bindAuth(root, mode, next) {
    const form = root.querySelector('form');
    if (form.elements.code) bindCode(form, mode);
    if (mode === 'login' && resetComplete) {
      resetComplete = false;
      report(form,'密码已重置，请使用新密码登录。');
    }
    form.onsubmit = async e => {
      e.preventDefault();
      const values = Object.fromEntries(new FormData(form));
      if ('repeat' in values && values.repeat !== values.password) return report(form,'两次输入的密码不一致。');
      delete values.repeat;
      const button = form.querySelector('button[type=submit]');
      if (button.disabled) return;
      button.disabled = true;
      try {
        await request(mode, mode === 'password'
          ? {oldPassword:values.oldPassword, newPassword:values.password}
          : values);
        form.reset();
        if (mode === 'password') report(form,'密码已更新，其他设备已退出登录。');
        else if (mode === 'reset') {
          resetComplete = true;
          location.replace('#/login?next=' + encodeURIComponent(next));
        } else location.hash = next;
      } catch (err) { report(form,err.message); }
      finally { button.disabled = false; }
    };
  }


  async function loadWorkspace(user) {
    const state = await request('workspace', undefined, true);
    if (state.user?.id !== user.id) throw Error('登录账号已变更，请刷新。');
    return state;
  }

  async function migrate(user, state, notice) {
    if (state.imported) return state;
    let old;
    try {
      old = JSON.parse(localStorage.getItem('zjyc:simulation:v1:' + user.id) || '[]');
      if (!Array.isArray(old) || old.length > 100) throw Error();
    } catch {
      notice.textContent = '本机模拟实例无法自动导入，请检查浏览器存储和实例数量（最多 100 条）。';
      return state;
    }
    if (!old.length) {
      if (state.importOffset) notice.textContent='旧实例尚未同步完成，请回到原浏览器刷新控制台。';
      return state;
    }
    try {
      for (let offset = 0; offset < old.length && !state.imported; offset += 10) {
        const instances = old.slice(offset,offset+10).map(({name,node,count,image,disk,on}) =>
          ({name,node,count,image,disk,on}));
        state = await request('import', {userId:user.id, instances, offset, final:offset+10>=old.length}, true);
      }
      if (!state.imported) throw Error();
      notice.textContent = '本机模拟实例已同步，原始备份已保留。库存不足的实例将以关机状态导入。';
    } catch {
      notice.textContent = '本机实例尚未全部同步，原始数据已保留。请点击刷新重试。';
    }
    return state;
  }

  const dateLabel = iso => new Date(iso).toLocaleString('zh-CN', {
    year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hour12:false
  });

  function simulate(page, user, path, state) {
    const summary = path === '/console';
    const free = id => state.available[id];
    const renderList = () => {
      const list = state.instances;
      const running = list.filter(x=>x.on);
      const stats = [['全部实例',list.length,'server'],['运行中',running.length,'activity'],
        ['已关机',list.length-running.length,'stop'],['使用中 GPU',running.reduce((n,x)=>n+x.count,0),'cpu']];
      page.innerHTML = `${summary?`<div class="ua-stats">${stats.map(([title,value,mark])=>`<a href="#/console/instances">${icon(mark)}<span>${title}<strong>${value}</strong></span></a>`).join('')}</div>`:''}
        <section><div class="ua-bar"><h2>${summary?'最近创建':'全部实例'} <small>${summary? '最多显示 4 台':list.length+' 台'}</small></h2>${summary?'<a href="#/console/instances">查看全部 →</a>':''}</div>
        ${list.length ? `<div class="ua-row ua-labels"><div>实例名称 / 运行镜像</div><div>GPU / 存储</div><div>状态 / 创建时间</div><div>操作</div></div>`+
          list.slice(0,summary?4:list.length).map((x,i)=>`<div class="ua-row">
          <div><strong>${esc(x.name)}</strong><small>${images[x.image]}</small></div>
          <div>${nodes[x.node][0]} × ${x.count}<small>${nodes[x.node][4]} · 数据盘 ${Number(x.disk)} GB</small></div>
          <div><span class="ua-status ${x.on?'ua-on':''}">● ${x.on?'运行中':'已关机'}</span><small>${dateLabel(x.createdAt)}</small></div>
          <div class="ua-ops"><button data-power="${i}">${x.on?'关机':'开机'}</button><button class="ua-release" data-remove="${i}">释放</button></div>
        </div>`).join('') : `<div class="ua-empty"><img src="assets/orbit-compute.svg" width="86" height="86" alt=""><h3>还没有模拟实例</h3><p>在算力市场选择 GPU 和镜像，创建你的第一台实例。</p>${link('/console/create','前往算力市场',true)}</div>`}</section>${alertBox}
        ${summary?`<section class="ua-supply"><div class="ua-bar"><h2>算力市场 <small>共享模拟库存</small></h2><a href="#/console/create">全部规格 →</a></div>
          <div class="ua-stock">${nodes.map(([name,ram,,,region,price,total],i)=>`<a href="#/console/create?node=${i}">
            <div><strong>${name}</strong><small>${region} · ${ram} GB 显存</small></div>
            <div>${free(i)}/${total} 张空闲<small>¥${price.toFixed(2)} / 时</small></div>
          </a>`).join('')}</div></section>`:''}`;
    };
    let busy = false;
    async function save(action, data) {
      if (busy) return;
      busy = true;
      page.inert = true;
      try {
        state = await request(action, {...data,userId:user.id}, true);
        if (!page.isConnected) return;
        if (action==='create') location.hash='/console/instances';
        else renderList();
      } catch (err) {
        if ((err.status===409 || err.status===404) && action!=='create') {
          try { state = await loadWorkspace(user); renderList(); } catch {}
        }
        report(page,err.message);
      } finally { busy=false; page.inert=false; }
    }
    function market(count=1, model='全部') {
      page.innerHTML = `<section><div class="ua-bar"><h2>选择 GPU</h2><div class="ua-ops">
        <select aria-label="GPU 型号" id="ua-model">${['全部',...nodes.map(n=>n[0])].map(v=>`<option value="${v}" ${model===v?'selected':''}>${v==='全部'?'全部型号':v}</option>`).join('')}</select>
        <select aria-label="GPU 数量" id="ua-count">${[1,2,4,8].map(v=>`<option value="${v}" ${count===v?'selected':''}>${v} 卡</option>`).join('')}</select></div></div>
        ${nodes.map(([gpu,ram,cpu,mem,region,price],i)=>model!=='全部' && model!==gpu?'':`<div class="ua-row">
          <div><strong>${gpu} · ${ram} GB</strong><small>${region} · 空闲 ${free(i)} 张</small></div>
          <div>${cpu*count} 核 · ${mem*count} GB<small>CPU / 内存</small></div>
          <b>¥${(price*count).toFixed(2)} / 时</b>
          <button class="ua-btn" data-gpu="${i}" ${count>free(i)?'disabled':''}>${count>free(i)?'卡数不足':'选择镜像'}</button>
        </div>`).join('')}</section>`;
      const quantity = page.querySelector('#ua-count'), type = page.querySelector('#ua-model');
      quantity.onchange = type.onchange = () => market(+quantity.value,type.value);
      page.querySelectorAll('[data-gpu]').forEach(button => button.onclick = () => {
        const id = +button.dataset.gpu;
        const [gpu,ram,,,region,price] = nodes[id];
        page.innerHTML = `<section><div class="ua-bar"><h2>配置模拟实例</h2><button id="ua-back">重新选卡</button></div>
          <form class="ua-form"><h3>${gpu} × ${count} · ${region}</h3><p>单卡显存 ${ram} GB · 模拟单价 ¥${(price*count).toFixed(2)} / 小时</p>
          <label>运行镜像<select name="image">${images.map((v,i)=>`<option value="${i}">${v}</option>`).join('')}</select></label>
          <label>数据盘<select name="disk">${[50,100,200,500].map(v=>`<option value="${v}">${v} GB</option>`).join('')}</select></label>
          <label>实例名称<input name="instance" maxlength="48" placeholder="留空自动生成，请勿填写个人信息"></label>${alertBox}
          <button class="ua-btn ua-primary">创建模拟实例并开机</button></form></section>`;
        page.querySelector('#ua-back').onclick = () => market(count,model);
        let requestId = crypto.randomUUID();
        page.querySelector('form').oninput = () => { requestId = crypto.randomUUID(); };
        page.querySelector('form').onsubmit = e => {
          e.preventDefault();
          const data = new FormData(e.target);
          save('create',{node:id,count,image:+data.get('image'),disk:+data.get('disk'),name:data.get('instance').trim() || 'gpu-'+requestId.slice(0,6),requestId});
        };
        window.scrollTo(0,0);
      });
    }
    if (path === '/console/create') {
      const selected = new URLSearchParams(location.hash.split('?')[1]).get('node');
      return market(1, /^[0-5]$/.test(selected) ? nodes[selected][0] : '全部');
    }
    renderList();
    page.onclick = e => {
      const button = e.target.closest('button');
      if (!button) return;
      const {power,remove} = button.dataset;
      const row = state.instances[power ?? remove];
      if (!row) return;
      if (power !== undefined) save('power',{id:row.id,on:!row.on});
      else if (confirm(`确定释放「${row.name}」？该模拟实例将从所有设备移除，无法恢复。`)) {
        save('release',{id:row.id});
      }
    };
  }

  async function mount(root,path) {
    root.innerHTML = '<div class="ua"><p class="ua-wait">正在检查登录状态…</p></div>';
    const box = root.firstElementChild;
    let user;
    try { user = await session(); }
    catch (err) {
      box.innerHTML = '<p class="ua-wait">账号服务暂时不可用。<button>重新连接</button></p>';
      box.querySelector('button').onclick = () => mount(root,path);
      return;
    }
    if (!box.isConnected) return;
    const auth = ['/register','/login','/reset'].includes(path);
    const requested = auth ? new URLSearchParams(location.hash.split('?')[1]).get('next') : path;
    const next = routes.some(([route])=>route===requested) ? requested : '/console';
    if (!user && !auth) { location.replace('#/login?next='+encodeURIComponent(next)); return; }
    if (auth && user) { location.replace('#'+next); return; }
    if (auth) {
      box.innerHTML = `<div class="ua-auth"><div class="ua-art"><img src="assets/orbit-compute.svg" width="180" alt=""><h1>算力工作台</h1><p>账号正式开放，算力租赁目前仅供模拟体验。</p></div>${authForm(path.slice(1),next)}</div>`;
      bindAuth(box,path.slice(1),next);
      return;
    }

    const security = path === '/console/security', profile = path === '/console/profile';
    let state;
    try { state = await loadWorkspace(user); }
    catch (err) {
      box.innerHTML = '<p class="ua-wait">加载控制台失败。<button>重新连接</button></p>';
      box.querySelector('button').onclick = () => mount(root,path);
      return;
    }
    if (!box.isConnected) return;
    user = state.user;
    box.classList.add('ua-desk');
    const nickname = state.profile.nickname || user.username.split('@')[0];
    const avatar = `<span class="ua-avatar">${esc(Array.from(nickname)[0].toUpperCase())}</span>`;
    box.innerHTML = `<div class="ua-top">
      <button id="ua-fold" aria-controls="ua-nav" aria-label="展开或收起侧栏">${icon('menu')}</button>
      <a href="#/" class="ua-logo"><img width="27" height="27" src="assets/star-mark.svg" alt="">智算云创<b>AICloud</b></a>
      <strong>算力控制台</strong><a class="ua-home" href="#/">返回官网</a>
      <a class="ua-identity" href="#/console/profile" aria-label="个人资料">${avatar}<span>${esc(nickname)}</span></a>
      <button id="ua-exit" aria-label="退出登录" title="退出登录">${icon('logout')}</button>
    </div>
    <div class="ua-shell"><aside id="ua-nav" aria-label="控制台导航">
      ${routes.map(([to,label,mark],i)=>`${i===1?'<small>算力服务</small>':i===3?'<small>个人中心</small>':''}<a href="#${to}" aria-label="${label}" title="${label}" ${to===path?'aria-current="page"':''}>${icon(mark)}<span>${label}</span></a>`).join('')}
    </aside>
    <div class="ua-content"><div class="ua-heading"><h1>${routes.find(x=>x[0]===path)[1]}</h1>
      <div class="ua-ops"><button class="ua-btn" id="ua-refresh" title="刷新" aria-label="刷新">${icon('refresh')}</button>
      ${!security && !profile && path!=='/console/create'?link('/console/create','＋ 创建实例',true):''}</div></div>
      ${alertBox}${security||profile?'':'<div class="ua-tip">模拟租赁 · 使用共享模拟库存，不占用真实 GPU，不产生费用。实例随账号同步。</div>'}
      <div class="ua-page"></div></div></div>`;
    const fold = box.querySelector('#ua-fold');
    const collapse = value => {
      box.classList.toggle('ua-folded',value);
      fold.setAttribute('aria-expanded',String(!value));
    };
    let folded = matchMedia('(max-width:740px)').matches;
    try { folded ||= localStorage.getItem('zjyc:fold') === 'yes'; } catch {}
    collapse(folded);
    fold.onclick = () => {
      collapse(!box.classList.contains('ua-folded'));
      if (!matchMedia('(max-width:740px)').matches) {
        try { localStorage.setItem('zjyc:fold',box.classList.contains('ua-folded')?'yes':'no'); } catch {}
      }
    };
    box.querySelector('#ua-refresh').onclick = () => mount(root,path);
    const page = box.querySelector('.ua-page');
    if (profile) {
      page.innerHTML = `<section><div class="ua-bar"><h2>账号信息</h2></div>
        <form class="ua-form"><div class="ua-person">${avatar}<div><strong>${esc(user.username)}</strong>
        <small>注册于 ${dateLabel(user.createdAt)}</small></div></div>
        <label>昵称<input name="nickname" maxlength="24" required value="${esc(state.profile.nickname || '')}" placeholder="输入 1–24 个字符"></label>
        ${alertBox}<button class="ua-btn ua-primary">保存昵称</button>
        <div class="ua-switch"><a href="#/console/security">前往账号安全 →</a></div></form></section>`;
      const form=page.querySelector('form');
      form.onsubmit=async e=>{
        e.preventDefault();
        form.inert=true;
        try {
          await request('profile',{nickname:form.elements.nickname.value.trim(),userId:user.id});
          if (!form.isConnected) return;
          await mount(root,path);
          const title=root.querySelector('.ua-person small');
          if (title) title.textContent+=' · 已保存';
        } catch (err) {report(form,err.message);}
        finally {form.inert=false;}
      };
    } else if (security) {
      const emailAccount = user.username.includes('@');
      const verify = emailAccount && user.emailVerified === false;
      page.innerHTML = `<section><div class="ua-bar"><h2>${esc(user.username)}</h2><span>${emailAccount && user.emailVerified?'邮箱已验证 · ':''}注册渠道 · ${esc(user.channel)}</span></div>
        ${verify?`<form class="ua-form ua-verify" method="post">
          <h2>验证邮箱</h2><p>验证后，可用此邮箱找回密码。</p>
          ${codeFields()}${alertBox}
          <button class="ua-btn ua-primary" type="submit">确认验证</button>
        </form>`:''}
        <div class="ua-password">${authForm('password')}</div></section>`;
      bindAuth(page.querySelector('.ua-password'),'password');
      if (verify) {
        const form = page.querySelector('.ua-verify');
        bindCode(form, 'verify', user.username);
        form.onsubmit = async e => {
          e.preventDefault();
          const button = form.querySelector('button[type=submit]');
          if (button.disabled) return;
          button.disabled = true;
          try {
            await request('verify', {code:form.elements.code.value});
            if (form.isConnected) await mount(root,path);
          } catch (err) { report(form,err.message); }
          finally { button.disabled = false; }
        };
      }
    } else {
      page.innerHTML='<p class="ua-wait">正在同步实例…</p>';
      state = await migrate(user,state,box.querySelector('.ua-notice'));
      if (box.isConnected) simulate(page,user,path,state);
    }
    box.querySelector('#ua-exit').onclick = async () => {
      try { await request('logout',{}); location.hash = '/login'; }
      catch (err) { report(box,err.message); }
    };
  }
  window.AccountUI = {mount,session};
})();
