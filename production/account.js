(() => {
  'use strict';
  const routes = [
    ['/console', '控制台总览', 'gauge'],
    ['/console/create', '算力市场', 'cpu'],
    ['/console/instances', '我的实例', 'server'],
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

  async function request(endpoint, data) {
    const response = await fetch('/account-api/' + endpoint, {
      method: data ? 'POST' : 'GET', credentials:'same-origin', cache:'no-store',
      headers: data ? {'Content-Type':'application/json'} : {},
      body: data ? JSON.stringify(data) : undefined, signal: AbortSignal.timeout(15000)
    }).catch(() => { throw Error('无法连接账号服务，请稍后重试。'); });
    if (endpoint === 'me' && response.status === 401) return null;
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !('user' in result)) throw Error(result.error || '账号服务暂时不可用，请稍后重试。');
    return result.user;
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

  function simulate(page, user, path) {
    const key = 'zjyc:simulation:v1:' + user.id;
    let list;
    try {
      list = JSON.parse(localStorage.getItem(key) || '[]');
      if (!Array.isArray(list) || list.some(x => !x || !Number.isInteger(x.node) || !nodes[x.node] ||
        !Number.isInteger(x.image) || !images[x.image] || ![1,2,4,8].includes(x.count) ||
        typeof x.name !== 'string' || typeof x.on !== 'boolean')) throw Error();
    } catch {
      page.innerHTML = '<p>无法读取模拟实例，请检查浏览器的本地存储设置。</p>';
      return;
    }
    const free = id => nodes[id][6] - list.reduce((sum,x)=>sum+(x.node===id && x.on?x.count:0),0);
    const summary = path === '/console';
    const renderList = () => {
      const running = list.filter(x=>x.on);
      const stats = [['全部实例',list.length,'server'],['运行中',running.length,'activity'],['使用中 GPU',running.reduce((n,x)=>n+x.count,0),'cpu']];
      page.innerHTML = `${summary?`<div class="ua-stats">${stats.map(([title,value,mark])=>`<a href="#/console/instances">${icon(mark)}<span>${title}<strong>${value}</strong></span></a>`).join('')}</div>`:''}
        <section><div class="ua-bar"><h2>${summary?'最近实例':'全部实例'}</h2>${summary?'<a href="#/console/instances">查看全部 →</a>':''}</div>
        ${list.length ? list.slice(0,summary?4:list.length).map((x,i)=>`<div class="ua-row">
          <div><strong>${esc(x.name)}</strong><small>${images[x.image]}</small></div>
          <div>${nodes[x.node][0]} × ${x.count}<small>${nodes[x.node][4]} · 数据盘 ${Number(x.disk)} GB</small></div>
          <span class="${x.on?'ua-on':''}">● ${x.on?'运行中':'已关机'}</span>
          <div class="ua-ops"><button data-power="${i}">${x.on?'关机':'开机'}</button><button data-remove="${i}">释放</button></div>
        </div>`).join('') : `<div class="ua-empty"><img src="assets/orbit-compute.svg" width="86" height="86" alt=""><h3>还没有模拟实例</h3><p>选择 GPU 和运行镜像，体验创建与管理实例。</p>${link('/console/create','前往算力市场',true)}</div>`}</section>${alertBox}`;
    };
    function save(next) {
      try { localStorage.setItem(key,JSON.stringify(next)); }
      catch { report(page,'保存失败，请检查浏览器本地存储。'); return; }
      list = next;
      if (path === '/console/create') location.hash = '/console/instances';
      else renderList();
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
        page.querySelector('form').onsubmit = e => {
          e.preventDefault();
          const data = new FormData(e.target);
          save([{node:id,count,image:+data.get('image'),disk:+data.get('disk'),name:data.get('instance').trim() || 'gpu-'+Date.now().toString().slice(-6),on:true},...list]);
        };
        window.scrollTo(0,0);
      });
    }
    if (path === '/console/create') return market();
    renderList();
    page.onclick = e => {
      const button = e.target.closest('button');
      if (!button) return;
      const {power,remove} = button.dataset;
      if (power !== undefined) {
        const row = list[+power];
        if (!row.on && free(row.node)<row.count) return report(page,'该节点空闲卡数不足。');
        save(list.map((x,i)=>i===+power?{...x,on:!x.on}:x));
      } else if (remove !== undefined && confirm('确定释放这个模拟实例？本机的这条记录将被删除。')) {
        save(list.filter((x,i)=>i!==+remove));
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
    const security = path === '/console/security';
    box.innerHTML = `<div class="ua-shell"><aside><strong>${icon('user')} ${esc(user.username)}</strong>
      ${routes.map(([to,label,mark])=>`<a href="#${to}" ${to===path?'aria-current="page"':''}>${icon(mark)}${label}</a>`).join('')}
      <button id="ua-exit">${icon('logout')}退出登录</button></aside>
      <div class="ua-content"><div class="ua-heading"><h1>${routes.find(x=>x[0]===path)?.[1]||'控制台'}</h1>
      ${!security && path!=='/console/create'?link('/console/create','＋ 创建实例',true):''}</div>
      ${alertBox}${security?'':'<div class="ua-tip">模拟租赁 · 不占用真实 GPU，不产生费用。模拟实例只保存在当前浏览器。</div>'}
      <div class="ua-page"></div></div></div>`;
    const page = box.querySelector('.ua-page');
    if (security) {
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
    } else simulate(page,user,path);
    box.querySelector('#ua-exit').onclick = async () => {
      try { await request('logout',{}); location.hash = '/login'; }
      catch (err) { report(box,err.message); }
    };
  }
  window.AccountUI = {mount,session};
})();
