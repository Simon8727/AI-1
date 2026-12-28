(() => {
  'use strict';
  const routes = [
    ['/console', '控制台总览', 'gauge'],
    ['/console/create', '算力市场', 'cpu'],
    ['/console/agent', 'Agent 算力接入', 'terminal'],
    ['/console/keys', 'API Key 管理', 'lock'],
    ['/console/instances', '我的实例', 'server'],
    ['/console/images', '镜像中心', 'layers'],
    ['/console/storage', '存储管理', 'database'],
    ['/console/billing', '费用中心', 'wallet'],
    ['/console/messages', '消息中心', 'bell'],
    ['/console/profile', '个人资料', 'user'],
    ['/console/security', '账号安全', 'shield'],
    ['/console/preferences', '通知设置', 'bell']
  ];
  const nodes = [
    ['RTX 4090', 24, 16, 64, '杭州', 2.18, 6],
    ['RTX 4090D', 24, 14, 48, '北京', 1.98, 4],
    ['L40S', 48, 16, 64, '深圳', 4.8, 8],
    ['RTX PRO 6000', 96, 20, 96, '杭州', 8.6, 4],
    ['A100 SXM', 80, 24, 112, '北京', 10.8, 5],
    ['H100 SXM', 80, 32, 128, '深圳', 18, 2]
  ];
  const hosts = [
    ['HZ-01','AMD EPYC 7K62','1 Gbps'], ['BJ-01','Intel Xeon 8352V','1 Gbps'],
    ['SZ-01','AMD EPYC 7543','2 Gbps'], ['HZ-02','AMD EPYC 9654','2 Gbps'],
    ['BJ-02','Intel Xeon 8468','5 Gbps'], ['SZ-02','AMD EPYC 9654','10 Gbps']
  ].map(([code,cpu,network])=>({code,cpu,network,disk:500}));
  // Stable catalogue order preserves existing instance image references.
  const environments = [
    ['PyTorch','2.4.1 · Python 3.11 · CUDA 12.4'],
    ['ComfyUI','FLUX.1 · Python 3.11 · CUDA 12.4'],
    ['LLaMA-Factory','0.9.1 · Python 3.11 · CUDA 12.4'],
    ['Ubuntu','22.04 · Python 3.10 · CUDA 12.4'],
    ['PyTorch','2.6.0 · Python 3.12 · CUDA 12.6'],
    ['Ubuntu','24.04 · Python 3.12 · CUDA 12.8'],
    ['ComfyUI','SDXL · Python 3.10 · CUDA 12.1'],
    ['LLaMA-Factory','0.9.3 · Python 3.12 · CUDA 12.6']
  ];
  const descriptions = {PyTorch:'模型训练与推理',Ubuntu:'自定义开发环境',ComfyUI:'图像生成工作流','LLaMA-Factory':'大语言模型微调'};
  const images = environments.map(([family,version])=>family+' '+version);
  const esc = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const icon = name => window.AIYC.icon(name, 18);
  const link = (to, label, primary=false) => `<a href="#${to}" class="ua-btn${primary?' ua-primary':''}">${label}</a>`;
  const alertBox = '<div class="ua-notice" role="alert"></div>';
  const report = (root, message, tone = 'error') => {
    const box = root.querySelector('.ua-notice');
    box.dataset.tone = message ? tone : '';
    box.textContent = message;
    if (message) box.scrollIntoView({block:'nearest'});
  };

  async function request(endpoint, data, full=false) {
    const response = await fetch('/account-api/' + endpoint, {
      method: data ? 'POST' : 'GET', credentials:'same-origin', cache:'no-store',
      headers: data ? {'Content-Type':'application/json'} : {},
      body: data ? JSON.stringify(data) : undefined, signal: AbortSignal.timeout(15000)
    }).catch(() => { throw Error('无法连接账号服务，请稍后重试。'); });
    if (endpoint === 'me' && response.status === 401) return null;
    const result = await response.json().catch(() => ({}));
    if (!response.ok || (!['providers','wechat-start','sms-code'].includes(endpoint) && !('user' in result))) {
      const error = Error(result.error || '账号服务暂时不可用，请稍后重试。');
      error.status = response.status;
      throw error;
    }
    return full ? result : result.user;
  }
  const session = () => request('me');

  function codeFields(id = 'ua-code', label = '邮箱验证码') {
    return `<div class="ua-field">
      <label for="${id}">${label}</label>
      <div class="ua-code">
        <div class="ua-input-wrap">${icon('shieldCheck')}<input id="${id}" name="code" placeholder="6 位数字验证码" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required></div>
        <button class="ua-btn ua-code-btn" type="button">获取验证码</button>
      </div>
      <div class="ua-code-status" role="status"></div>
    </div>`;
  }

  function passwordField(id, label, placeholder, name, autocomplete, extra = {}, labelRight = '') {
    const min = extra.minlength ? ` minlength="${extra.minlength}"` : '';
    return `<div class="ua-field">
      <div class="ua-label-row"><label for="${id}">${label}</label>${labelRight}</div>
      <div class="ua-input-wrap">${icon('lock')}<input id="${id}" type="password" name="${name}" autocomplete="${autocomplete}" placeholder="${placeholder}"${min} maxlength="128" required><button type="button" class="ua-eye" data-eye aria-label="显示密码" aria-pressed="false">${icon('eye')}</button></div>
    </div>`;
  }

  function authForm(mode, next, method='email', providers={}, binding=false) {
    const signup = mode === 'register', reset = mode === 'reset', change = mode === 'password';
    const verify = signup || reset, login = mode === 'login';
    const idPrefix = change ? 'ua-pw-' : 'ua-';
    const title = signup ? '创建账号' : reset ? '找回密码' : change ? '修改密码' : '欢迎回来';
    const params = new URLSearchParams(location.hash.split('?')[1]);
    const referral = params.get('ref') || '';
    const code = /^ZJ[A-F0-9]{12}$/i.test(referral) ? referral.toUpperCase() : '';
    const query = '?next=' + encodeURIComponent(next || '/gpu') + (code ? '&ref='+code : '');
    const methods=[['sms','手机验证码'],['wechat','微信扫码'],['email','邮箱登录']]
      .filter(([id])=>id==='email'||providers[id]);
    const tabs = login && methods.length>1
      ? `<nav class="ua-tabs ua-methods" aria-label="登录方式">${methods.map(([key,label])=>`<button type="button" data-method="${key}" aria-pressed="${key===method}">${label}</button>`).join('')}</nav>`
      : reset ? `<a class="ua-back-inline" href="#/login${query}">${icon('arrowLeft')}返回登录</a>` : '';
    if (login && method !== 'email') {
      const sms = method==='sms';
      const enabled = providers[method]===true;
      return `<form class="ua-form" method="post">${binding?'<a class="ua-back-inline" href="#/console/security">返回账号安全</a>':tabs}
        <h2>${binding?'绑定'+(sms?'手机号':'微信'):title}</h2>
        <p>${binding?'绑定后可使用此方式登录当前账号。请仅绑定本人持有的账号。':(sms?'首次验证手机号将创建新账号。':'请在微信官方页面扫码，并在手机上确认登录。')+'已有邮箱账号请先用邮箱登录，在账号安全中绑定。'}</p>
        ${!enabled ? `<div class="ua-provider-note">${icon('shield')}<div><strong>${sms?'短信验证码':'微信扫码'}暂未开放</strong><br>请先使用邮箱登录或注册。</div></div>`
        : sms ? `<div class="ua-field"><label for="ua-phone">手机号</label>
          <div class="ua-input-wrap">${icon('phone')}<span class="ua-country">+86</span><input id="ua-phone" name="phone" type="tel" inputmode="numeric" pattern="1[3-9][0-9]{9}" maxlength="11" autocomplete="tel-national" placeholder="请输入 11 位手机号" required></div>
          </div>${codeFields('ua-sms-code','短信验证码')}`
        : `<div class="ua-provider-note ua-wechat">${icon('shieldCheck')}<div><strong>微信安全授权</strong><br>授权后自动返回智算云创。</div></div>`}
        ${alertBox}
        ${enabled?`<button class="ua-btn ua-primary" type="submit">${binding?(sms?'确认绑定手机号':'前往微信扫码绑定'):(sms?'验证并登录':'前往微信扫码登录')}</button>`:binding?'':'<button class="ua-btn ua-primary" data-method="email" type="button">使用邮箱登录</button>'}
        ${binding?'':`<div class="ua-switch">还没有邮箱账号？<a href="#/register${query}">邮箱注册</a></div>`}
      </form>`;
    }
    const desc = change
      ? '保存后，其他设备需要重新登录。'
      : reset
        ? '仅支持已验证的邮箱。老用户请先登录，在「账号安全」中验证邮箱。'
        : signup
          ? '验证邮箱，注册智算云创账号'
          : '登录你的智算云创账号';
    const identity = change
      ? passwordField(idPrefix + 'old', '当前密码', '请输入当前密码', 'oldPassword', 'current-password')
      : verify
        ? `<div class="ua-field">
            <label for="${idPrefix}email">邮箱地址</label>
            <div class="ua-input-wrap">${icon('mail')}<input id="${idPrefix}email" type="email" name="email" placeholder="${reset?'请输入注册邮箱':'请输入常用邮箱'}" maxlength="254" autocomplete="username" autocapitalize="none" required></div>
          </div>
          ${codeFields(idPrefix + 'code')}`
        : `<div class="ua-field">
            <label for="${idPrefix}username">邮箱或用户名</label>
            <div class="ua-input-wrap">${icon('user')}<input id="${idPrefix}username" name="username" placeholder="请输入邮箱或原用户名" maxlength="254" autocomplete="username" autocapitalize="none" required></div>
          </div>`;
    const forgot = login ? `<a class="ua-forgot" href="#/reset${query}">忘记密码？</a>` : '';
    return `<form class="ua-form" method="post">
      ${tabs}
      <h2>${title}</h2>
      <p>${desc}</p>
      ${identity}
      ${passwordField(idPrefix + 'pwd', change||reset?'新密码':'密码', login?'请输入密码':'请输入 10–128 位密码', 'password', login?'current-password':'new-password', login ? {} : { minlength: 10 }, forgot)}
      ${login?'':passwordField(idPrefix + 'repeat', '确认密码', '请再次输入密码', 'repeat', 'new-password')}
      ${signup?`<details class="ua-invite" ${code?'open':''}>
        <summary>邀请码（选填）</summary>
        <div class="ua-input-wrap">${icon('users')}<input aria-label="邀请人邀请码" name="inviteCode" value="${code}" maxlength="32" placeholder="请输入邀请码" autocomplete="off"></div>
        <small>填写后会绑定邀请人，对方只能看到邀请人数。清空可取消绑定。</small>
      </details>`:''}
      ${alertBox}
      <button class="ua-btn ua-primary" type="submit">${change?'保存新密码':reset?'重置密码':signup?'注册并登录':'登录'}</button>
      ${change?'':`<div class="ua-switch">${reset?'记起密码了？':signup?'已有账号？':'还没有账号？'}<a href="#/${login?'register':'login'}${query}">${reset?'返回登录':signup?'直接登录':'立即注册'}</a></div>`}
    </form>`;
  }

  function bindCode(form, purpose, accountEmail) {
    const button = form.querySelector('.ua-code button');
    const status = form.querySelector('.ua-code-status');
    const {email, phone, code} = form.elements;
    const field = phone || email;
    if (field) field.oninput = () => { code.value = ''; status.textContent = ''; };
    button.onclick = async () => {
      if (field && !field.reportValidity()) return;
      const admin = purpose === 'admin-access';
      if (admin && !form.elements.password.reportValidity()) return;
      button.disabled = true;
      if (field) field.readOnly = true;
      button.textContent = '发送中…';
      form.querySelector('.ua-notice').textContent = '';
      status.textContent = '';
      try {
        const result = phone
          ? await request('sms-code', {phone:phone.value,bind:purpose==='sms-bind'}, true)
          : await request('code', admin ? {purpose, password:form.elements.password.value} : {email:accountEmail || email.value, purpose}, true);
        if (phone && !result.ok) throw Error('短信发送失败，请稍后重试。');
        status.textContent = phone ? '短信已发送，请查收验证码。' : purpose === 'reset'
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
      } finally { if (field) field.readOnly = false; }
    };
  }

  let resetComplete = false;
  const wxKey='zjyc.wechat.redirect';
  function showLogin(card,next,providers,method,binding=false) {
    card.innerHTML=authForm('login',next,method,providers,binding);
    const form=card.querySelector('form');
    form.querySelectorAll('[data-method]').forEach(button=>{
      button.onclick=()=>{
        if (button.dataset.method===method || form.inert) return;
        showLogin(card,next,providers,button.dataset.method);
        card.querySelector('[data-method][aria-pressed="true"]')?.focus();
      };
    });
    if (method==='email') return bindAuth(card,'login',next);
    if (!providers[method]) { form.onsubmit=e=>e.preventDefault(); return; }
    if (method==='sms') return bindAuth(card,binding?'sms-bind':'sms-login',next);
    form.onsubmit=async e=>{
      e.preventDefault();
      if (form.inert) return;
      form.inert=true;
      try {
        const result=await request('wechat-start',{bind:binding},true);
        const url=new URL(result.url);
        const state=url.searchParams.get('state');
        if (url.origin!=='https://open.weixin.qq.com'||!state) throw Error('微信授权地址无效，请稍后重试。');
        if (!form.isConnected) return;
        sessionStorage.setItem(wxKey,JSON.stringify({state,next}));
        window.addEventListener('pageshow',()=>{form.inert=false;},{once:true});
        location.assign(url.href);
      } catch(err) {form.inert=false;report(form,err.message);}
    };
  }
  function bindAuth(root, mode, next) {
    const form = root.querySelector('form');
    if (form.elements.code) bindCode(form, mode==='admin-verify'?'admin-access':mode);
    form.querySelectorAll('[data-eye]').forEach(eye => {
      eye.onclick = () => {
        const input = eye.closest('.ua-input-wrap').querySelector('input');
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        eye.innerHTML = icon(show ? 'eyeOff' : 'eye');
        eye.setAttribute('aria-label', show ? '隐藏密码' : '显示密码');
        eye.setAttribute('aria-pressed', String(show));
      };
    });
    form.addEventListener('input', () => {
      const box = form.querySelector('.ua-notice');
      if (box && box.textContent) report(form, '');
    });
    if (mode === 'login' && resetComplete) {
      resetComplete = false;
      report(form,'密码已重置，请使用新密码登录。','success');
    }
    form.onsubmit = async e => {
      e.preventDefault();
      const values = Object.fromEntries(new FormData(form));
      if ('repeat' in values && values.repeat !== values.password) return report(form,'两次输入的密码不一致。');
      delete values.repeat;
      const button = form.querySelector('button[type=submit]');
      if (button.disabled) return;
      button.disabled = true;
      form.inert=true;
      try {
        if (mode==='admin-verify') {
          await request(mode, {code:values.code});
          form.reset();
          if (form.isConnected) location.reload();
          return;
        }
        await request(mode, mode === 'password'
          ? {oldPassword:values.oldPassword, newPassword:values.password}
          : values);
        form.reset();
        if (mode === 'password') report(form,'密码已更新，其他设备已退出登录。','success');
        else if (mode === 'reset') {
          resetComplete = true;
          location.replace('#/login?next=' + encodeURIComponent(next));
        } else location.hash = next;
      } catch (err) { report(form,err.message); }
      finally { button.disabled = false;form.inert=false; }
    };
  }


  async function loadWorkspace(user) {
    const state = await request('workspace', undefined, true);
    if (state.user?.id !== user.id) throw Object.assign(Error('登录账号已变更，请刷新。'),{status:401});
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

  function monitorPanel(root, x) {
    if (!x.on) {
      root.innerHTML = '<div class="im-idle">实例已关机，暂无监控数据。开机后可查看模拟资源趋势。</div>';
      return;
    }
    const [,vram,,ram] = nodes[x.node];
    const cards = Array.from({length:x.count}, (_,i)=>i);
    root.innerHTML = `<div class="im-tools">
      <div><b>模拟监控</b><small>每 5 秒更新 · <span></span></small></div>
      <div><select aria-label="监控显卡">
        ${x.count>1?'<option value="-1">全部 GPU</option>':''}
        ${cards.map(i=>`<option value="${i}">GPU ${i}</option>`).join('')}
      </select>
      <select aria-label="监控时间范围"><option value="60">近 5 分钟</option><option value="180">近 15 分钟</option></select></div>
    </div><div class="im-grid"></div>`;
    const [gpu,range] = root.querySelectorAll('select');
    const grid = root.querySelector('.im-grid');
    const stamp = root.querySelector('.im-tools span');
    const clock = t => new Date(t*5000).toTimeString().slice(0,8);
    const seed = Array.from(x.id).reduce((v,c)=>(v*31+c.charCodeAt(0))>>>0,0);
    const start = Math.ceil(Date.parse(x.startedAt || x.createdAt)/5000);
    // Each timestamp maps to the same simulated sample across refreshes and range changes.
    function sample(t,metric,card) {
      const phase = t + seed%997 + card*17 + metric*29;
      const wave = Math.sin(phase/7)*.58 + Math.cos(phase/2)*.24 + Math.sin(phase*2)*.18;
      return [68,60,35,46][metric] + wave*[28,12,24,9][metric];
    }
    function draw() {
      const end = Math.floor(Date.now()/5000);
      const first = Math.min(end, Math.max(start, end-Number(range.value)));
      const selected = gpu.value==='-1' ? cards : [Number(gpu.value)];
      const labels = [selected.length>1?'GPU 平均利用率':'GPU 利用率','显存占用','CPU 利用率','内存占用'];
      stamp.textContent = clock(end);
      grid.innerHTML = labels.map((label,m)=>{
        const ids = m<2 ? selected : [0];
        const max = [100, vram*ids.length, 100, ram*x.count][m];
        const unit = m%2?' GB':'%';
        const color = ['#2966df','#0b918b','#7557ce','#307fc0'][m];
        const values = Array.from({length:end-first+1},(_,i)=>
          ids.reduce((sum,k)=>sum+sample(first+i,m,k),0)/ids.length);
        const current = values[values.length-1];
        const points = values.map((v,i)=>`${values.length===1?300:(300*i/(values.length-1)).toFixed(1)},${(100-v).toFixed(1)}`).join(' ');
        const reading = m%2 ? `${(max*current/100).toFixed(1)} <em>/ ${max} GB</em>` : Math.round(current)+'%';
        return `<div class="im-chart" style="--im-color:${color}">
          <div class="im-title">${label}<strong>${reading}</strong></div>
          <div class="im-plot"><div><span>${max}${unit}</span><span>${max/2}${unit}</span><span>0</span></div>
            <svg viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden="true">
              <path d="M0 0 H300 M0 50 H300 M0 100 H300" stroke="#dce4f0" stroke-dasharray="4 3" fill="none"/>
              ${values.length>1?`<polygon points="0,100 ${points} 300,100" fill="currentColor" fill-opacity=".08"/>
              <polyline points="${points}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`:''}
              <circle cx="300" cy="${100-current}" r="3" fill="currentColor"/>
            </svg>
          </div>
          <div class="im-time"><span>${first===end?'开始采样':clock(first)}</span><span>${clock(end)}</span></div>
        </div>`;
      }).join('');
    }
    gpu.onchange = range.onchange = draw;
    draw();
    const timer = setInterval(()=>{
      if (!grid.isConnected) clearInterval(timer);
      else if (!document.hidden) draw();
    },5000);
    return () => clearInterval(timer);
  }

  function imageLabel(x) {
    return x.personalImageName ? x.personalImageName+' · '+images[x.image] : images[x.image];
  }

  function imageCenter(page,user,state) {
    const groups = {base:'基础镜像',community:'社区镜像',personal:'个人镜像'};
    const requested = new URLSearchParams(location.hash.split('?')[1]).get('tab');
    const tab = Object.hasOwn(groups,requested) ? requested : 'base';
    const personal = tab==='personal';
    const presets = environments.map(([family],image)=>({
      image, name:family, description:descriptions[family],
      group:['PyTorch','Ubuntu'].includes(family)?'base':'community'
    }));
    page.innerHTML = `<section class="mc-center">
      <div class="mc-bar">
        <nav aria-label="镜像分类">${Object.entries(groups).map(([key,label])=>
          `<a href="#/console/images?tab=${key}" ${key===tab?'aria-current="page"':''}>${label} <span></span></a>`).join('')}</nav>
        <button class="ua-btn ua-primary" data-save>${icon('save')}保存镜像</button>
      </div>
      <div class="mc-search">
        <label>${icon('search')}<input type="search" aria-label="搜索镜像" placeholder="名称、框架、Python 或 CUDA 版本"></label>
        <p>${personal?'仅本人可见。保存系统环境时不包含数据盘。':'使用镜像创建实例时，将自动选中对应的运行环境。'}</p>
      </div>
      ${alertBox}<div class="mc-result" role="status"></div>
      <div class="mc-grid"></div>
    </section>`;
    const root = page.querySelector('.mc-center');
    const search = root.querySelector('input');
    const grid = root.querySelector('.mc-grid');
    const result = root.querySelector('.mc-result');
    const items = key => key==='personal' ? state.personalImages : presets.filter(p=>p.group===key);
    function card(item) {
      const [family,version] = environments[item.image];
      const [release,python,cuda] = version.split(' · ');
      const mark = {PyTorch:'cpu', Ubuntu:'terminal', ComfyUI:'image', 'LLaMA-Factory':'bot'}[family];
      const query = personal?'personal='+encodeURIComponent(item.id):'image='+item.image;
      return `<article class="mc-card">
        <div class="mc-heading"><span data-family="${family}">${icon(personal?'layers':mark)}</span>
          <div><h3>${personal?esc(item.name):family+' '+release}</h3>
          <small>${personal?family+' '+release:descriptions[family]}</small></div></div>
        <div class="mc-versions"><span>${python}</span><span>${cuda}</span></div>
        ${personal?`<p>${esc(item.description || '暂无描述')}</p>
          <small>来源实例 · ${esc(item.sourceName)}</small>
          <small>保存于 ${dateLabel(item.createdAt)}</small>`:''}
        <div class="mc-actions">
          ${personal?`<button data-delete="${esc(item.id)}">删除</button>`:''}
          ${link('/console/create?'+query,'使用镜像 '+icon('arrowRight'))}
        </div>
      </article>`;
    }
    function draw() {
      root.querySelectorAll('nav span').forEach((el,i)=>{el.textContent=items(Object.keys(groups)[i]).length;});
      const terms = search.value.toLowerCase().trim().split(/\s+/);
      const all = items(tab);
      const filtered = all.filter(item=>{
        const text = [item.name,item.description,item.sourceName,...environments[item.image]].join(' ').toLowerCase();
        return terms.every(term=>text.includes(term));
      });
      if (filtered.length) grid.innerHTML = filtered.map(card).join('');
      else grid.innerHTML = `<div class="mc-empty">${icon('layers')}
        ${all.length?'<h3>没有匹配的镜像</h3><button data-reset>清空搜索</button>':
        '<h3>还没有个人镜像</h3><p>将实例关机后，点击「保存镜像」即可复用它的系统环境。</p>'+link('/console/instances','查看我的实例')}</div>`;
    }
    search.oninput = draw;
    root.onclick = async e=>{
      const button = e.target.closest('button');
      if (!button) return;
      if (button.hasAttribute('data-save')) return storageDialog(page,user,state,'save');
      if (button.hasAttribute('data-reset')) {
        search.value='';
        draw();
        search.focus();
        return;
      }
      const item = state.personalImages.find(x=>x.id===button.dataset.delete);
      if (!item || !confirm(`删除个人镜像「${item.name}」？已有实例不受影响，删除后无法再使用该镜像创建实例。`)) return;
      root.inert=true;
      root.querySelector('.ua-notice').textContent='';
      result.textContent='';
      try {
        state=await request('delete-image',{userId:user.id,id:item.id},true);
        if (!root.isConnected) return;
        draw();
        result.textContent='已删除个人镜像「'+item.name+'」';
      } catch (err) { report(root,err.message); }
      finally { root.inert=false; }
    };
    draw();
  }

  function storageDialog(page,user,state,action,target) {
    const save = action==='save';
    const dialog = document.createElement('dialog');
    dialog.className = 'ix-dialog ds-dialog';
    dialog.setAttribute('aria-labelledby','ds-title');
    const candidates = target ? [target] : state.instances.filter(x=>!x.on);
    const heading = save?'保存镜像':'扩容数据盘';
    page.append(dialog);
    dialog.onclose = ()=>dialog.remove();
    dialog.onclick = e=>{
      e.stopPropagation();
      if (e.target.closest('[data-dismiss]')) dialog.close();
    };
    dialog.innerHTML = `<div class="ix-head"><h2 id="ds-title">${heading}</h2>
      <button data-dismiss aria-label="关闭">${icon('x')}</button></div>`;
    if (!candidates.length || (save && target?.on)) {
      dialog.insertAdjacentHTML('beforeend',`<div class="ix-pane"><p>请先将要保存的模拟实例关机，再保存镜像。</p>${link('/console/instances','前往我的实例',true)}</div>`);
      dialog.showModal();
      return;
    }
    const source = target ? `<div class="ds-source">${icon('server')}<strong>${esc(target.name)}</strong> · ${nodes[target.node][0]} × ${target.count}</div>` :
      `<label>来源实例<select name="source">${candidates.map(x=>`<option value="${x.id}">${esc(x.name)} · ${x.id.slice(0,8)}</option>`).join('')}</select></label>`;
    const min = save?0:target.disk+10;
    const max = save?0:hosts[target.node].disk;
    dialog.insertAdjacentHTML('beforeend',`<form class="ix-pane">
      ${source}
      ${save ? `<small class="ds-env"></small>
        <label>镜像名称<input name="title" required maxlength="32" placeholder="例如：图像训练环境 v1"></label>
        <label>镜像说明（选填）<textarea name="description" maxlength="120" rows="3" placeholder="记录用途或版本，最多 120 字"></textarea></label>
        <p>仅保存模拟系统环境配置，不包含数据盘文件、密码或实际系统文件。释放来源实例后，个人镜像仍可复用。</p>` :
        `<label>扩容后总容量（GB）<input type="number" name="capacity" required min="${min}" max="${max}" step="10" value="${min}"></label>
        <input aria-label="调整容量" type="range" min="${min}" max="${max}" step="10" value="${min}">
        <div class="ds-range"><span>${min} GB</span><span>${max} GB</span></div>
        <output aria-live="polite"></output>
        <p>每次至少增加 10 GB，最高 ${max} GB，暂不支持缩容。只改模拟数据盘容量，系统盘和运行状态保持不变，不扣费。</p>`}
      ${alertBox}
      <div class="ix-confirm-actions"><button type="button" data-dismiss>取消</button>
      <button type="submit" class="ua-btn ua-primary">${save?'保存至个人镜像':'确认扩容'}</button></div>
    </form>`);
    const form=dialog.querySelector('form'), fields=form.elements;
    const chosen=()=>target || candidates.find(x=>x.id===fields.source.value);
    if (save) {
      const describe=()=>{form.querySelector('.ds-env').textContent=images[chosen().image];};
      if (!target) fields.source.onchange=describe;
      describe();
    } else {
      const slider=form.querySelector('[type=range]');
      const update=()=>{
        const valid=fields.capacity.validity.valid;
        if (valid) slider.value=fields.capacity.value;
        form.querySelector('output').textContent=valid
          ? `${target.disk} GB → ${slider.value} GB（增加 ${+slider.value-target.disk} GB）`
          : `请输入 ${min} 至 ${max} 之间的 10 的倍数`;
      };
      fields.capacity.oninput=update;
      slider.oninput=()=>{fields.capacity.value=slider.value;update();};
      update();
    }
    form.onsubmit=async e=>{
      e.preventDefault();
      if (form.inert) return;
      const id=chosen().id;
      const payload=save ? {name:fields.title.value.trim(),description:fields.description.value.trim()}
        : {disk:fields.capacity.valueAsNumber};
      if (save && !payload.name) return report(form,'请填写镜像名称。');
      form.inert=true;
      dialog.oncancel=event=>event.preventDefault();
      try {
        await request(save?'save-image':'expand',{id,userId:user.id,...payload},true);
        if (!dialog.isConnected) return;
        dialog.close();
        const hash='#/console/images?tab=personal';
        if (save && location.hash!==hash) location.hash=hash;
        else {
          const root=page.closest('main');
          await mount(root,location.hash.slice(1).split('?')[0]);
          const result=root.querySelector('.ua-content > .ua-notice');
          if (result) result.textContent=save?'已保存至个人镜像。':`数据盘已扩容至 ${payload.disk} GB。`;
        }
      } catch(err) {report(form,err.message);}
      finally {form.inert=false;dialog.oncancel=null;}
    };
    dialog.showModal();
  }

  function storageCenter(page,user,state) {
    const list=state.instances;
    const sum=list.reduce((s,x)=>s+x.disk,0);
    const available=list.filter(x=>x.disk<hosts[x.node].disk);
    const stats=[['database','数据盘总容量',sum+' GB'],['server','挂载实例',list.length+' 台'],['layers','可扩容数据盘',available.length+' 块']];
    page.innerHTML=`<div class="ds-stats">${stats.map(([mark,label,val])=>`<div>${icon(mark)}<div>${label}<strong>${val}</strong></div></div>`).join('')}</div>
      <section class="ds-disks">
        <div class="ua-bar"><h2>实例数据盘</h2><input type="search" aria-label="搜索挂载实例" placeholder="搜索实例名称或 ID"></div>
        <p>每台模拟实例独立挂载一块数据盘。关机后保留，释放实例时同步移除。下方进度表示已分配容量占扩容上限的比例。</p>
        <div class="ds-rows"></div>
      </section>`;
    const rows=page.querySelector('.ds-rows'), input=page.querySelector('input');
    function render() {
      const q=input.value.trim().toLowerCase();
      const shown=list.filter(x=>[x.name,x.id].some(v=>v.toLowerCase().includes(q)));
      rows.innerHTML=shown.map(x=>{
        const max=hosts[x.node].disk;
        return `<div class="ds-row">
          <div><strong>${esc(x.name)}</strong><small>${nodes[x.node][4]} · ${nodes[x.node][0]} × ${x.count} · ${x.id.slice(0,8)}</small></div>
          <div><span class="ix-status ${x.on?'ix-on':''}">${x.on?'运行中':'已关机'}</span><small>系统盘 30 GB</small></div>
          <div><b>${x.disk} GB</b> / ${max} GB<progress aria-label="数据盘容量" value="${x.disk}" max="${max}"></progress></div>
          <button class="ua-btn" data-disk="${x.id}" ${x.disk>=max?'disabled':''}>${x.disk>=max?'已达上限':'扩容数据盘'}</button>
        </div>`;
      }).join('') || `<div class="ua-empty">${list.length?'没有匹配的实例':'<h3>暂无数据盘</h3><p>创建模拟实例后，数据盘会自动挂载。</p>'+link('/console/create','前往算力市场',true)}</div>`;
    }
    input.oninput=render;
    rows.onclick=e=>{
      const button=e.target.closest('[data-disk]');
      if (button) storageDialog(page,user,state,'expand',list.find(x=>x.id===button.dataset.disk));
    };
    render();
  }


  function instanceManager(page, user, state) {
    let filter = 'all', activeId = '', tab = '', busy = false, version = 0;
    const tabs = {detail:'实例详情', monitor:'资源监控', ssh:'SSH 连接', lab:'JupyterLab'};
    const operations = {start:'开机',stop:'关机',restart:'重启',release:'释放'};
    const byId = id => state.instances.find(x=>x.id===id);
    const status = x => `${x.mcpReady===false?'<small>MCP · 待部署环境</small>':''}<span class="ix-status ${x.on?'ix-on':''}">${x.on?'运行中':'已关机'}</span>`;
    function runtime(x) {
      if (!x.on) return '已停止';
      if (!x.startedAt) return '暂无记录';
      const mins = Math.max(0,Math.floor((Date.now()-Date.parse(x.startedAt))/60000));
      return mins ? (mins>=60?Math.floor(mins/60)+' 小时 ':'')+mins%60+' 分钟' : '不足 1 分钟';
    }
    const tools = (x,inner=false) => Object.entries(tabs).map(([key,label])=>
      `<button data-action="${key}" ${inner?'aria-pressed="'+(key===tab)+'"':''}
        ${(!x.on||x.mcpReady===false) && ['ssh','lab'].includes(key)?'disabled title="请先开机并完成环境部署"':''}>
        ${icon({detail:'list',monitor:'chart',ssh:'terminal',lab:'book'}[key])}${label}</button>`).join('');
    page.innerHTML = `<section class="ix-list">
      <div class="ix-bar"><div class="ix-filters"></div>
        <label>${icon('search')}<input type="search" aria-label="搜索实例" placeholder="名称、实例 ID 或显卡型号"></label>
      </div>
      <div class="ix-sync" role="status"></div>${alertBox}<div class="ix-rows"></div>
    </section><dialog class="ix-dialog" aria-labelledby="ix-title"></dialog>`;
    const search = page.querySelector('input'), dialog = page.querySelector('dialog');
    const rows = page.querySelector('.ix-rows'), sync = page.querySelector('.ix-sync');
    const notice = page.querySelector('.ua-notice');
    const filters = page.querySelector('.ix-filters');
    function draw() {
      const list = state.instances;
      const running = list.filter(x=>x.on).length;
      filters.innerHTML = [['all','全部',list.length],['on','运行中',running],['off','已关机',list.length-running]]
        .map(([key,title,count])=>`<button data-filter="${key}" aria-pressed="${filter===key}">${title} <b>${count}</b></button>`).join('');
      const term = search.value.trim().toLowerCase();
      const shown = list.filter(x=>(filter==='all'||x.on===(filter==='on')) &&
        [x.name,x.id,nodes[x.node][0]].some(v=>v.toLowerCase().includes(term)));
      if (!shown.length) {
        rows.innerHTML = `<div class="ua-empty"><img src="assets/orbit-compute.svg" width="84" alt="">
          ${list.length?'<h3>没有匹配的实例</h3><button data-filter="all" data-clear>清空筛选</button>':
          '<h3>还没有模拟实例</h3><p>选一台主机，配置镜像后即可开始体验。</p>'+link('/console/create','前往算力市场',true)}</div>`;
        return;
      }
      rows.innerHTML = shown.map(x=>{
        const [gpu,ram,cpu,mem,region,rate] = nodes[x.node];
        return `<article data-id="${x.id}" aria-label="${esc(x.name)}">
          <div class="ix-head">${status(x)}<button class="ix-name" data-action="detail">${esc(x.name)}</button>
            <span title="${x.id}">ID ${x.id.slice(0,8)}</span><small>${region} · ${hosts[x.node].code}</small></div>
          <div class="ix-body">
            <div><b>${gpu} × ${x.count}</b><small>单卡 ${ram} GB · ${cpu*x.count} 核 · ${mem*x.count} GB 内存</small></div>
            <div>${esc(x.personalImageName || images[x.image].split(' · ')[0])}<small>数据盘 ${x.disk} GB · ${environments[x.image][1].split(' · ').pop()}</small></div>
            <div>${x.on?'运行时长 <span data-clock>'+runtime(x)+'</span>':'已关机'}<small>创建于 ${dateLabel(x.createdAt)}</small></div>
            <div>¥${(rate*x.count).toFixed(2)} / 时<small><a href="#/console/billing?instance=${x.id}">查看账单 →</a></small></div>
          </div>
          <div class="ix-actions"><div class="ix-tools">${tools(x)}</div>
            <div class="ix-power"><button data-storage="save" ${x.on?'disabled title="请先关机再保存镜像"':''}>保存镜像</button>
            <button data-storage="expand" ${x.disk>=hosts[x.node].disk?'disabled title="已达扩容上限"':''}>数据盘扩容</button>
            <button data-action="${x.on?'stop':'start'}">${x.on?'关机':'开机'}</button>
            ${x.on?'<button data-action="restart">重启</button>':''}<button data-action="release">释放</button></div></div>
          </article>`;
      }).join('');
    }
    function details(x) {
      const [gpu,ram,cpu,mem,region,rate] = nodes[x.node], host = hosts[x.node];
      return `<dl class="ix-spec">${[
        ['实例 ID',x.id],...(x.mcpReady===undefined?[]:[['MCP 模拟环境',x.mcpReady?'已就绪':'待部署']]),['主机',region+' · '+host.code],['GPU',gpu+' × '+x.count+'（单卡 '+ram+' GB）'],
        ['处理器',host.cpu+' · '+cpu*x.count+' 核'],['内存',mem*x.count+' GB'],['网络带宽',host.network],
        ['系统盘 / 数据盘','30 GB / '+x.disk+' GB'],['镜像',imageLabel(x)],['创建时间',dateLabel(x.createdAt)],
        ['本次开机',x.on?(x.startedAt?dateLabel(x.startedAt):'暂无记录'):'已关机'],
        ['本次运行时长',runtime(x)],['模拟单价','¥'+(rate*x.count).toFixed(2)+' / 小时']
      ].map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
    }
    function connection(x) {
      const host = 'gpu-'+x.id.slice(0,8)+'.example.invalid';
      return `<h3>SSH 连接示例</h3><p>仅演示连接格式。此地址不可连接，未分配真实凭证。</p>
        <div class="ix-command"><code>ssh -p 22022 demo@${host}</code><button data-copy>${icon('copy')}复制示例</button></div>
        <small role="status"></small><p>真实实例开通后，可在电脑终端使用平台提供的指令和密钥连接。</p>`;
    }
    function notebook(x) {
      return `<h3>JupyterLab 预览</h3><p>模拟笔记本只展示示例结果，不执行代码，也不会访问服务器文件。</p>
        <div class="ix-book"><div>${icon('book')} gpu-check.ipynb <button class="ua-btn" data-run>${icon('play')}模拟运行</button></div>
        <pre><code>!nvidia-smi --query-gpu=index,name,memory.total --format=csv</code></pre>
        <pre role="status" hidden></pre></div><small>运行镜像 · ${esc(imageLabel(x))}</small>`;
    }
    function open(x, action) {
      tab = action;
      dialog.dataset.operation = action;
      activeId = x.id;
      const op = operations[action];
      dialog.classList.toggle('ix-confirm',!!op);
      dialog.innerHTML = `<div class="ix-head"><h2 id="ix-title">${op?'确认'+op:esc(x.name)}</h2>${status(x)}
        <button data-close aria-label="关闭">${icon('x')}</button></div>
        ${op?'':'<div class="ix-tools">'+tools(x,true)+'</div>'}<div class="ix-pane"></div>`;
      const pane = dialog.querySelector('.ix-pane');
      if (op) {
        const message = {start:'将重新占用共享模拟库存。',stop:'将归还 GPU，保留实例配置。下次开机需要有足够的空闲卡。',restart:'本次运行时长将重新计算，GPU 仍保留。',release:'所有设备将同步移除该模拟实例，操作无法撤销。'};
        pane.innerHTML = `<p>确定${op}「${esc(x.name)}」？${message[action]}</p>
          <div class="ix-confirm-actions"><button data-close>取消</button><button class="ua-btn ua-primary" data-apply>确认${op}</button></div>`;
      } else if (action==='monitor') monitorPanel(pane,x);
      else if (action==='detail') pane.innerHTML=details(x);
      else if (x.on) pane.innerHTML=action==='ssh'?connection(x):notebook(x);
      if (!dialog.open) dialog.showModal();
      dialog.scrollTop=0;
    }

    async function apply(x, action) {
      busy=true;
      version++;
      const op = operations[action];
      dialog.close();
      page.inert=true;
      notice.textContent='';
      sync.textContent=`正在${op}「${x.name}」…`;
      const power = action==='start'||action==='stop';
      try {
        state=await request(power?'power':action,{userId:user.id,id:x.id,...(power?{on:action==='start'}:{})},true);
        if (!page.isConnected) return;
        page.dispatchEvent(new Event('inbox-change'));
        if (power) filter='all';
        draw();
        sync.textContent=`「${x.name}」已${op}`;
      } catch(err) {
        sync.textContent='';
        try { state=await loadWorkspace(user); draw(); } catch {}
        report(page,err.message);
      } finally {busy=false;page.inert=false;}
    }
    search.oninput=draw;
    dialog.onclose=()=>{if (!dialog.open) {dialog.replaceChildren();activeId='';}};
    page.onclick=async e=>{
      const b=e.target.closest('button');
      if (!b || busy) return;
      if (b.dataset.filter) {
        filter=b.dataset.filter;
        if (b.hasAttribute('data-clear')) search.value='';
        draw();
        return;
      }
      if (b.hasAttribute('data-close')) return dialog.close();
      const x=byId(b.closest('article')?.dataset.id || activeId);
      if (!x) return;
      if (b.dataset.storage) return storageDialog(page,user,state,b.dataset.storage,x);
      if (b.dataset.action) return open(x,b.dataset.action);
      if (b.hasAttribute('data-apply')) return apply(x,tab);
      if (b.hasAttribute('data-copy')) {
        const msg=dialog.querySelector('[role=status]');
        try {
          await navigator.clipboard.writeText(dialog.querySelector('code').textContent);
          msg.textContent='示例已复制';
        } catch { msg.textContent='请手动选择上方示例并复制。'; }
      }
      if (b.hasAttribute('data-run')) {
        const output=dialog.querySelector('pre[role=status]'), [gpu,ram]=nodes[x.node];
        output.hidden=false;
        output.textContent='模拟输出 · GPU 编号 / 型号 / 显存\n'+Array.from({length:x.count},(_,i)=>`${i}   ${gpu}   ${ram*1024} MiB`).join('\n');
      }
    };
    draw();
    async function syncStatus() {
      if (!page.isConnected) return;
      if (!busy && !document.hidden) {
        const before=version;
        try {
          const next=await loadWorkspace(user);
          if (!page.isConnected || before!==version) return;
          if (sync.dataset.stale) {sync.textContent=''; delete sync.dataset.stale;}
          const previous=byId(activeId);
          const changed=JSON.stringify(next.instances)!==JSON.stringify(state.instances);
          state=next;
          if (changed) {
            if (dialog.open && JSON.stringify(previous)!==JSON.stringify(byId(activeId))) {
              dialog.close();
              sync.textContent='当前实例已在其他页面更新，请重新查看。';
            }
            draw();
          } else {
            for (const el of rows.querySelectorAll('[data-clock]')) el.textContent=runtime(byId(el.closest('article').dataset.id));
          }
        } catch (err) {
          if (err.status===401 && page.isConnected && before===version) {
            if (dialog.open) dialog.close();
            location.reload();
            return;
          }
          if (before===version) {
            sync.dataset.stale='true';
            sync.textContent='状态暂未同步，请检查登录和网络后刷新。';
          }
        }
      }
      if (page.isConnected) setTimeout(syncStatus,15000);
    }
    setTimeout(syncStatus,15000);
  }


  const money = cents => (cents<0?'−':'')+'¥'+(Math.abs(cents)/100).toFixed(2);
  function updateBell(box,n) {
    const bell=box.querySelector('.nc-bell');
    bell.querySelector('span').textContent=n>99?'99+':n||'';
    bell.setAttribute('aria-label','消息中心，'+n+' 条未读');
  }

  function messageRow(m,preview=false) {
    const [mark,title,detail,path]={
      system:['bell','算力租赁模拟体验说明','当前使用模拟 GPU 和模拟余额，不会产生真实扣款。关机停止计费，释放实例后数据盘同步移除。','/console/create'],
      warning:['alert',m.level==='empty'?'模拟余额已用尽':'余额不足 1 小时用量','按当前运行实例的总小时价估算。模拟期间不会自动关机，可前往费用中心模拟充值。','/console/billing'],
      recharge:['wallet','模拟充值到账',m.kind==='recharge'?'已到账 '+money(m.amount)+'，可在订单管理中核对。':'','/console/billing?tab=orders'],
      usage:['server',esc(m.name)+' · '+(m.hourly?'已开始计费':'本次运行已结算'),
        m.kind==='usage'?(m.hourly?'模拟单价 '+money(m.hourly)+' / 小时':'本段模拟消费 '+money(m.amount)):'',
        '/console/billing?instance='+m.instanceId]
    }[m.kind];
    const stamp=m.at?dateLabel(m.at):m.kind==='warning'?'当前预警':'系统通知';
    if (preview) return `<a class="nc-preview" href="#/console/messages?focus=${m.id}"><i class="${m.read?'':'nc-new'}"></i><span>${title}</span><small>${stamp}</small></a>`;
    return `<article class="nc-message ${m.read?'':'nc-unread'}" data-kind="${m.kind}" id="msg-${m.id}">
      ${icon(mark)}<div><h3>${title}</h3><p>${detail}</p><small>${stamp} · ${m.read?'已读':'未读'}</small></div>
      <div class="nc-actions">${m.read?'':`<button data-read="${m.id}">标为已读</button>`}<a href="#${path}">${m.kind==='system'?'前往市场':'查看费用'} →</a></div>
    </article>`;
  }

  function overview(state) {
    const {balance,hourly,current,spent,warning,unread,asOf}=state.summary;
    const minutes=hourly?Math.floor(Math.max(0,balance)*60/hourly):0;
    const left=hourly?(minutes?`约可用 ${Math.floor(minutes/60)} 小时 ${minutes%60} 分钟`:balance>0?'不足 1 分钟':'余额已用尽'):'暂无运行中实例';
    return `<div class="nc-overview">
      <section class="nc-wallet">
        <div><span>模拟账户余额</span><strong>${money(balance)}</strong><small>${left}</small></div>
        <div><span>当前每小时费用</span><strong>${money(hourly)}</strong><small>运行中实例合计</small></div>
        <div><span>当前运行已消费</span><strong>${money(current)}</strong><small>累计消费 ${money(spent)}</small></div>
        <div>${link('/console/billing?recharge=1','模拟充值',true)}<a href="#/console/billing">消费明细 →</a></div>
      </section>
      ${warning?`<div class="nc-warning" role="status">${icon('alert')}<span>${warning==='empty'?'模拟余额已用尽':'按当前费用，余额不足 1 小时用量'}。模拟期间不会自动关机。</span><a href="#/console/instances">管理实例 →</a></div>`:''}
      <section class="nc-recent"><div class="ua-bar"><h2>最新消息 <small>${unread} 条未读</small></h2><a href="#/console/messages">全部消息 →</a></div>
      ${state.messages.map(m=>messageRow(m,true)).join('')}</section>
      <div class="nc-sync">更新于 ${new Date(asOf).toLocaleTimeString('zh-CN')} · 每 15 秒刷新</div>
    </div>`;
  }

  function messageCenter(page,user,state) {
    const box=page.closest('.ua');
    const focus=new URLSearchParams(location.hash.split('?')[1]).get('focus');
    let busy=false,revision=0,limit=15;
    page.innerHTML=`<section class="nc-center"><div class="ua-bar"><h2></h2><div class="ua-ops"><a href="#/console/preferences">通知设置</a><button class="ua-btn" data-all>全部标为已读</button></div></div>
      <div class="nc-filters"><select aria-label="消息分类"><option value="">全部消息</option><option value="warning">余额预警</option><option value="usage">实例动态</option><option value="recharge">充值通知</option><option value="system">系统通知</option></select>
      <label><input type="checkbox"> 仅看未读</label></div>${alertBox}<div class="nc-list"></div></section>`;
    const filter=page.querySelector('select'),unread=page.querySelector('input'),all=page.querySelector('[data-all]');
    function render() {
      const count=state.summary.unread;
      updateBell(box,count);
      page.querySelector('h2').textContent=`站内消息 · ${count} 条未读`;
      all.disabled=!count;
      const items=state.messages.filter(m=>(!filter.value||filter.value===m.kind)&&(!unread.checked||!m.read));
      page.querySelector('.nc-list').innerHTML=items.length?items.slice(0,limit).map(m=>messageRow(m)).join('')+
        (items.length>limit?'<button class="nc-more" data-more>加载更多</button>':''):'<div class="ua-empty">暂无符合条件的消息</div>';
    }
    filter.onchange=unread.onchange=()=>{limit=15;render();};
    page.onclick=async e=>{
      const b=e.target.closest('button');
      if (!b||busy) return;
      if (b.hasAttribute('data-more')) {limit+=15;render();return;}
      busy=true;
      revision++;
      page.inert=true;
      try {
        state=await request('read-message',{userId:user.id,id:b===all?'all':b.dataset.read},true);
        page.querySelector('.ua-notice').textContent='';
        render();
      } catch(err) {report(page,err.message);}
      finally {page.inert=false;busy=false;}
    };
    render();
    const target=focus && document.getElementById('msg-'+focus);
    if (target && page.contains(target)) {target.scrollIntoView({block:'center'});target.classList.add('nc-focus');}
    async function refresh() {
      if (!page.isConnected) return;
      if (!busy&&!document.hidden) {
        const before=revision;
        try {
          const next=await request('messages',undefined,true);
          if (!page.isConnected) return;
          if (next.user.id!==user.id) return mount(page.closest('main'),'/console/messages');
          if (before===revision && JSON.stringify(next.messages)!==JSON.stringify(state.messages)) {
            state=next;
            render();
          }
        } catch {page.querySelector('.ua-notice').textContent='消息未同步，请刷新重试。';}
      }
      if (page.isConnected) setTimeout(refresh,30000);
    }
    setTimeout(refresh,30000);
  }


  function billingCenter(page,user,bill) {
    const time = value => new Date(value).toLocaleString('zh-CN',{hour12:false});
    const duration = s => [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,'0')).join(':');
    const status = o => o.type==='recharge'?'已到账':o.endedAt?'已结算':'计费中';
    const gpu = o => nodes[o.node][0]+' × '+o.count;
    const query = new URLSearchParams(location.hash.split('?')[1]);
    let index=0, revision=0;
    page.innerHTML=`<div class="fc">
      <section class="fc-stats">
        <div>模拟账户余额<strong></strong><button class="ua-btn ua-primary" data-pay>模拟充值</button></div>
        <div>累计充值<strong></strong></div><div>累计消费<strong></strong></div><div>当前每小时费用<strong></strong></div>
      </section>
      <div class="fc-note">按开机秒数模拟计费，每段费用四舍五入到分。关机或释放即停计，重启另起一单。余额可为负，不会自动停机。<span></span></div>
      <section>
        <div class="fc-tabs"><button>消费明细</button><button>订单管理</button></div>
        <div class="fc-filter"><input type="search" aria-label="搜索账单" placeholder="搜索实例名称、实例 ID 或订单号">
          <select aria-label="订单状态"></select><select aria-label="时间范围"><option value="0">全部时间</option><option value="7">近 7 天</option><option value="30">近 30 天</option></select>
        </div>
        <div class="fc-rows"></div>
        <div class="fc-foot"><span></span><button data-prev>上一页</button><button data-next>下一页</button></div>
      </section>
      <dialog class="ix-dialog ds-dialog"></dialog>
    </div>`;
    const root=page.firstElementChild, get=q=>root.querySelector(q);
    const search=get('input'),[filter,range]=root.querySelectorAll('select'),dialog=get('dialog');
    const tabs=root.querySelectorAll('.fc-tabs button');
    const notice=page.parentElement.querySelector('.ua-notice');
    search.value=query.get('instance')||'';
    function render() {
      const {balance,credited,spent,hourly,orders,asOf}=bill;
      root.querySelectorAll('.fc-stats strong').forEach((el,i)=>el.textContent=money([balance,credited,spent,hourly][i]));
      get('.fc-note span').textContent='更新于 '+time(asOf);
      const term=search.value.trim().toLowerCase();
      const all=tabs[1].getAttribute('aria-pressed')==='true';
      const matches=orders.filter(o=>(all||o.type==='usage') && (!filter.value||status(o)===filter.value)
        && (!+range.value||Date.parse(asOf)-Date.parse(o.createdAt)<=+range.value*86400000)
        && [o.id,o.name,o.instanceId].some(x=>x&&x.toLowerCase().includes(term)));
      const last=Math.max(0,Math.ceil(matches.length/10)-1);
      index=Math.min(index,last);
      get('.fc-rows').innerHTML=matches.length?`<div class="fc-row fc-label"><span>${all?'订单类型 / 订单号':'实例 / 规格'}</span><span>开始时间 / 时长</span><span>状态</span><span>${all?'收支金额':'消费金额'}</span><span>操作</span></div>`+
        matches.slice(index*10,index*10+10).map(o=>{
          const pay=o.type==='recharge';
          return `<div class="fc-row">
            <div><b>${pay?'模拟充值':esc(o.name)}</b><small>${all?o.id:gpu(o)+' · '+o.instanceId.slice(0,8)}</small></div>
            <div>${dateLabel(o.createdAt)}<small>${pay?'账户余额':duration(o.seconds)+' · '+money(o.hourly)+'/时'}</small></div>
            <span class="fc-state" data-live="${!o.endedAt}">${status(o)}</span>
            <b class="${pay?'fc-in':''}">${pay?'+':all?'−':''}${money(o.amount)}</b>
            <button data-order="${o.id}">详情</button></div>`;
        }).join(''):`<div class="ua-empty">${term||filter.value||+range.value?'没有符合条件的记录':'暂无'+(all?'订单':'消费记录')+'。开机后会自动生成模拟计费订单。'}</div>`;
      get('.fc-foot span').textContent=`共 ${matches.length} 条 · ${index+1} / ${last+1} 页`;
      get('[data-prev]').disabled=index===0;
      get('[data-next]').disabled=index===last;
    }
    function selectTab(i) {
      tabs.forEach((b,n)=>b.setAttribute('aria-pressed',n===i));
      filter.innerHTML='<option value="">全部状态</option><option>计费中</option><option>已结算</option>'+(i?'<option>已到账</option>':'');
      index=0;
      render();
    }
    tabs.forEach((b,i)=>b.onclick=()=>selectTab(i));
    get('.fc-filter').oninput=()=>{index=0;render();};
    get('[data-prev]').onclick=()=>{index--;render();};
    get('[data-next]').onclick=()=>{index++;render();};
    function open(title,body) {
      dialog.innerHTML=`<div class="ix-head"><h2>${title}</h2><button aria-label="关闭">${icon('x')}</button></div><div class="ix-pane">${body}</div>`;
      dialog.setAttribute('aria-label',title);
      dialog.querySelector('button').onclick=()=>dialog.close();
      dialog.showModal();
    }
    get('.fc-rows').onclick=e=>{
      const o=bill.orders.find(x=>x.id===e.target.closest('button')?.dataset.order);
      if (!o) return;
      const usage=o.type==='usage';
      const rows=[['订单号',o.id],['状态',status(o)],['创建时间',time(o.createdAt)]];
      if (usage) rows.push(['实例',o.name],['实例 ID',o.instanceId],['GPU',gpu(o)],['结束时间',o.endedAt?time(o.endedAt):'截至 '+time(bill.asOf)],
        ['计费计算',money(o.hourly)+' / 小时 × '+o.seconds+' 秒 ÷ 3600']);
      rows.push([usage?'模拟消费':'模拟到账',money(o.amount)]);
      open(usage?'实例计费详情':'充值订单详情',`<dl>${rows.map(([k,v])=>`<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`);
    };
    get('[data-pay]').onclick=()=>{
      open('模拟充值',`<form>
        <div class="fc-values">${[50,100,200,500].map(v=>`<button class="ua-btn" type="button">${v} 元</button>`).join('')}</div>
        <label>充值金额（元）<input type="number" min="1" max="10000" step="0.01" value="100" required></label>
        <p>单次 1 至 10,000 元。仅增加模拟余额，无需支付，不能提现或抵扣真实费用。</p>
        ${alertBox}<div class="ix-confirm-actions"><button class="ua-btn ua-primary">确认模拟充值</button></div></form>`);
      const form=dialog.querySelector('form'),input=form.querySelector('input');
      const key=crypto.randomUUID().replaceAll('-','');
      form.querySelectorAll('[type=button]').forEach(b=>b.onclick=()=>{input.value=parseInt(b.textContent,10);});
      form.onsubmit=async e=>{
        e.preventDefault();
        if (form.inert) return;
        const amount=Math.round(input.valueAsNumber*100);
        dialog.inert=true;
        form.inert=true;
        dialog.oncancel=e=>e.preventDefault();
        revision++;
        try {
          const updated=await request('recharge',{amount,userId:user.id,requestId:key},true);
          if (!page.isConnected) return;
          bill=updated;
          page.dispatchEvent(new Event('inbox-change'));
          dialog.close();
          search.value='';
          range.value='0';
          selectTab(1);
          notice.textContent='模拟充值 '+money(amount)+' 已到账，未发生真实支付。';
        } catch(err) {report(form,err.message);}
        finally {dialog.inert=false;form.inert=false;dialog.oncancel=null;}
      };
    };
    selectTab(query.get('tab')==='orders'?1:0);
    if (query.get('recharge')==='1') get('[data-pay]').click();
    async function refresh() {
      if (!page.isConnected) return;
      if (!dialog.open && !document.hidden) {
        const current=revision;
        try {
          const updated=await request('billing',undefined,true);
          if (!page.isConnected || current!==revision) return;
          if (updated.user.id!==user.id) return mount(page.closest('main'),'/console/billing');
          bill=updated;
          render();
        } catch {get('.fc-note span').textContent='更新失败，请刷新重试';}
      }
      if (page.isConnected) setTimeout(refresh,15000);
    }
    setTimeout(refresh,15000);
  }


  function simulate(page, user, path, state) {
    if (path === '/console/instances') return instanceManager(page,user,state);
    if (path === '/console/images') return imageCenter(page,user,state);
    if (path === '/console/storage') return storageCenter(page,user,state);
    const free = id => state.available[id];
    const box=page.closest('.ua');
    const loadDashboard=async ()=>{
      const next=await request('dashboard',undefined,true);
      if (next.user.id!==user.id) throw Error('账号已切换，请刷新页面');
      return next;
    };
    const renderList = () => {
      updateBell(box,state.summary.unread);
      const list = state.instances;
      const running = list.filter(x=>x.on);
      const stats = [['全部实例',list.length,'server'],['运行中',running.length,'activity'],
        ['已关机',list.length-running.length,'stop'],['使用中 GPU',running.reduce((n,x)=>n+x.count,0),'cpu']];
      page.innerHTML = `<div class="ua-stats">${stats.map(([title,value,mark])=>`<a href="#/console/instances">${icon(mark)}<span>${title}<strong>${value}</strong></span></a>`).join('')}</div>
        ${overview(state)}
        <section><div class="ua-bar"><h2>最近创建 <small>最多显示 4 台</small></h2><a href="#/console/instances">查看全部 →</a></div>
        ${list.length ? `<div class="ua-row ua-labels"><div>实例名称 / 运行镜像</div><div>GPU / 存储</div><div>状态 / 创建时间</div><div>操作</div></div>`+
          list.slice(0,4).map(x=>`<div class="ua-row">
          <div><strong>${esc(x.name)}</strong><small>${esc(imageLabel(x))}</small></div>
          <div>${nodes[x.node][0]} × ${x.count}<small>${nodes[x.node][4]} · 数据盘 ${Number(x.disk)} GB</small></div>
          <div><span class="ua-status ${x.on?'ua-on':''}">● ${x.on?'运行中':'已关机'}</span><small>${dateLabel(x.createdAt)}</small></div>
          <div class="ua-ops"><button data-power="${x.id}">${x.on?'关机':'开机'}</button><button class="ua-release" data-remove="${x.id}">释放</button></div>
        </div>`).join('') : `<div class="ua-empty"><img src="assets/orbit-compute.svg" width="86" height="86" alt=""><h3>还没有模拟实例</h3><p>在算力市场选择 GPU 和镜像，创建你的第一台实例。</p>${link('/console/create','前往算力市场',true)}</div>`}</section>${alertBox}
        <section class="ua-supply"><div class="ua-bar"><h2>算力市场 <small>共享模拟库存</small></h2><a href="#/console/create">全部规格 →</a></div>
          <div class="ua-stock">${nodes.map(([name,ram,,,region,price,total],i)=>`<a href="#/console/create?node=${i}">
            <div><strong>${name}</strong><small>${region} · ${ram} GB 显存</small></div>
            <div>${free(i)}/${total} 张空闲<small>¥${price.toFixed(2)} / 时</small></div>
          </a>`).join('')}</div></section>`;
    };
    let busy = false, revision=0;
    async function save(action, data) {
      revision++;
      if (busy) return;
      busy = true;
      page.inert = true;
      try {
        await request(action, {...data,userId:user.id}, true);
        if (!page.isConnected) return;
        if (action==='create') location.hash='/console/instances';
        else {state=await loadDashboard();renderList();}
      } catch (err) {
        if (err.status===409 || err.status===404) {
          try { state = action==='create'?await loadWorkspace(user):await loadDashboard(); if (action!=='create') renderList(); } catch {}
        }
        report(page,err.message);
      } finally { busy=false; page.inert=false; }
    }
    const params = new URLSearchParams(location.hash.split('?')[1]);
    const initialNode = params.get('node');
    const preset = params.get('image');
    const saved = state.personalImages.find(x=>x.id===params.get('personal'));
    const presetId = saved?.image ?? (/^[0-7]$/.test(preset)?Number(preset):null);
    const defaultFilters = {region:'全部', model:'全部', ram:'全部', count:1, stocked:false, sort:'default'};
    let filters = {...defaultFilters, model:/^[0-5]$/.test(initialNode) ? nodes[+initialNode][0] : '全部'};

    function market() {
      const {region,model,ram,count,stocked,sort} = filters;
      const unique = index => [...new Set(nodes.map(n => n[index]))];
      const options = (key,label,values,suffix='') => `
        <div class="gm-group" role="group" aria-label="${label}"><span>${label}</span><div>
          ${values.map(v => `<button data-filter="${key}" data-value="${v}" aria-pressed="${filters[key]===v}">${v}${v==='全部'?'':suffix}</button>`).join('')}
        </div></div>`;
      const matches = nodes.map((_,id)=>id).filter(id => {
        const n = nodes[id];
        return (region==='全部'||n[4]===region) && (model==='全部'||n[0]===model)
          && (ram==='全部'||ram===n[1]) && (!stocked||free(id)>=count);
      });
      if (sort!=='default') matches.sort((a,b)=>(nodes[a][5]-nodes[b][5])*(sort==='asc'?1:-1));

      function hostRow(id) {
        const [gpu,vram,cores,memory,city,price,total] = nodes[id];
        const host = hosts[id], left = free(id), ready = left >= count;
        return `<div class="gm-host">
          <div class="gm-grid">
            <div class="gm-model"><strong>${gpu}</strong><small>${vram} GB 显存 · ${city}</small></div>
            <div>${cores*count} 核 · ${memory*count} GB<small>${host.cpu}</small></div>
            <div>50 GB 起<small>可扩至 ${host.disk} GB</small></div>
            <div class="gm-stock ${ready?'':'gm-low'}">${left} / ${total} 张空闲
              <div aria-hidden="true">${Array.from({length:total},(_,n)=>`<i${n<left?' class="gm-free"':''}></i>`).join('')}</div>
            </div>
            <div class="gm-price"><strong>¥${(price*count).toFixed(2)}</strong> / 时<small>¥${price.toFixed(2)} × ${count} 卡</small></div>
            <div class="gm-act">
              <button class="ua-btn ${ready?'ua-primary':''}" data-gpu="${id}" ${ready?'':'disabled'}>${ready?'选择主机':'卡数不足'}</button>
              <button class="gm-more" aria-expanded="false" aria-controls="gm-detail-${id}">主机详情</button>
            </div>
          </div>
          <div class="gm-detail" id="gm-detail-${id}" hidden>
            <span>主机编号 <b>${host.code}</b></span><span>网络带宽 <b>${host.network}</b></span>
            <span>单卡配套 <b>${cores} 核 CPU · ${memory} GB 内存</b></span>
            <span>单卡显存 <b>${vram} GB</b></span>
          </div>
        </div>`;
      }

      if (params.has('personal') && !saved) {
        page.innerHTML = `<section class="ua-empty"><h3>个人镜像不可用</h3><p>该镜像已删除或不属于当前账号。</p>${link('/console/images?tab=personal','重新选择镜像')}</section>`;
        return;
      }
      page.innerHTML = `${presetId!==null?`<div class="ds-preset">已选镜像 · ${esc(saved?saved.name:images[presetId])} ${link('/console/images','更换镜像')}</div>`:''}
      <section class="gm-filters" aria-label="筛选主机">
        ${options('region','所在地区',['全部',...unique(4)])}
        ${options('model','GPU 型号',['全部',...unique(0)])}
        ${options('ram','单卡显存',['全部',...unique(1).sort((a,b)=>a-b)],' GB')}
        ${options('count','GPU 数量',[1,2,4,8],' 卡')}
        <button class="gm-reset" data-reset>重置筛选</button>
      </section>
      <section class="gm-results">
        <div class="ua-bar">
          <h2 aria-live="polite">主机列表 <small>共 ${matches.length} 台 · 模拟按量计费</small></h2>
          <div class="gm-tools">
            <label><input type="checkbox" ${stocked?'checked':''}>只看有货</label>
            <select aria-label="价格排序">${[['default','默认排序'],['asc','价格从低到高'],['desc','价格从高到低']].map(([key,label])=>
              `<option value="${key}" ${sort===key?'selected':''}>${label}</option>`).join('')}</select>
          </div>
        </div>
        ${matches.length ? `<div class="gm-grid gm-head"><div>GPU / 地区</div><div>CPU / 内存</div><div>数据盘</div><div>空闲 / 总量</div><div>模拟价格</div><div>操作</div></div>
        ${matches.map(hostRow).join('')}` :
        '<div class="ua-empty"><h3>没有符合条件的主机</h3><p>试试其他地区、型号或卡数。</p><button class="ua-btn" data-reset>清空筛选</button></div>'}
      </section>`;

      agentEntry(page);
      page.querySelectorAll('[data-filter]').forEach(button => button.onclick = () => {
        const {filter,value} = button.dataset;
        filters[filter] = value!=='全部' && (filter==='ram'||filter==='count') ? Number(value) : value;
        market();
        page.querySelector(`[data-filter="${filter}"][aria-pressed="true"]`).focus({preventScroll:true});
      });
      page.querySelectorAll('[data-reset]').forEach(button => button.onclick = () => {
        filters = {...defaultFilters};
        market();
      });
      page.querySelector('.gm-tools input').onchange = e => { filters.stocked = e.target.checked; market(); };
      page.querySelector('.gm-tools select').onchange = e => { filters.sort = e.target.value; market(); };
      page.querySelectorAll('.gm-more').forEach(button => button.onclick = () => {
        const detail = page.querySelector('#'+button.getAttribute('aria-controls'));
        detail.hidden = !detail.hidden;
        button.setAttribute('aria-expanded', String(!detail.hidden));
      });
      page.querySelectorAll('[data-gpu]').forEach(button => button.onclick = () => configure(+button.dataset.gpu,count));
    }

    function configure(id, initialCount) {
      const [gpu,ram,cores,memory,region,rate] = nodes[id];
      const host = hosts[id];
      const heading = page.closest('.ua-content').querySelector('h1');
      heading.textContent = '创建实例';
      const refresh = page.closest('.ua-content').querySelector('#ua-refresh');
      refresh.hidden = true;
      const choices = (name,values,unit,selected) => values.map(v=>
        `<label><input type="radio" name="${name}" value="${v}" ${v===selected?'checked':''}><span>${v} ${unit}</span></label>`).join('');
      page.innerHTML = `<form class="gc-build">
        <div class="gc-main">
          <section>
            <div class="ua-bar"><h2>主机配置</h2><button type="button" id="gc-back">← 重新选卡</button></div>
            <div class="gc-pad">
              <div class="gc-host">${icon('cpu')}<strong>${gpu}</strong>单卡 ${ram} GB <span>${region} · ${host.code}</span></div>
              <div class="gc-line"><b>GPU 数量</b><div class="gc-choices">${choices('count',[1,2,4,8],'卡',initialCount)}</div><small id="gc-free"></small></div>
              <p id="gc-spec"></p>
            </div>
          </section>
          <section>
            <div class="ua-bar"><h2>运行镜像</h2><small>已匹配 Python 与 CUDA 版本</small></div>
            <div class="gc-pad">
              <div class="gc-tabs">${['基础镜像','社区镜像','个人镜像'].map((v,i)=>`<button type="button" data-group="${i}" aria-pressed="${!i}">${v}</button>`).join('')}</div>
              <div class="gc-images"></div>
              <label class="gc-version">环境版本<select name="image"></select></label>
            </div>
          </section>
          <section>
            <div class="ua-bar"><h2>存储与命名</h2></div>
            <div class="gc-pad">
              <div class="gc-line"><b>数据盘</b><div class="gc-choices">${choices('disk',[50,100,200,500],'GB',50)}</div></div>
              <small>系统盘 30 GB，数据盘最多 ${host.disk} GB。本次模拟不另计存储费用。</small>
              <label class="gc-name">实例名称<input name="instance" maxlength="48" placeholder="留空自动命名，最多 48 个字符"></label>
            </div>
          </section>
        </div>
        <section class="gc-summary">
          <div class="ua-bar"><h2>配置确认</h2><span>按量模拟</span></div>
          <div class="gc-pad">
            <dl aria-live="polite"></dl>
            <div class="gc-rate"></div>
            <label class="gc-hours">预计使用<input type="number" min="1" max="720" step="1" required name="hours" value="1">小时</label>
            <div class="gc-total">预估费用 <strong></strong></div>
            <small>时长仅用于估算，不会自动关机。开机后按秒计入模拟账单。</small>
            ${alertBox}
            <button class="ua-btn ua-primary" type="submit">创建模拟实例并开机</button>
            <div class="gc-progress" role="status" hidden>正在核对库存并创建实例…</div>
          </div>
        </section>
      </form>`;
      const form = page.querySelector('form'), fields = form.elements;
      const submit = form.querySelector('[type=submit]');
      const progress = form.querySelector('.gc-progress');
      const back = form.querySelector('#gc-back');
      back.onclick = () => {
        filters.count = +fields.count.value;
        heading.textContent='算力市场';
        refresh.hidden=false;
        market();
        window.scrollTo(0,0);
      };
      let requestId = crypto.randomUUID();
      const versions = family => {
        fields.image.innerHTML = environments.map(([name,version],i)=>name===family
          ? `<option value="${i}">${version}</option>`:'').join('');
      };
      const personal = ()=>state.personalImages.find(x=>x.id===fields.personal?.value);
      function chooseGroup(group, index) {
        const families = group ? ['ComfyUI','LLaMA-Factory'] : ['PyTorch','Ubuntu'];
        form.querySelectorAll('[data-group]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.group===group)));
        fields.image.disabled=group===2;
        fields.image.closest('label').hidden=group===2;
        if (group===2) {
          form.querySelector('.gc-images').innerHTML=state.personalImages.length
            ? `<label class="ds-personal">个人镜像<select name="personal">${state.personalImages.map(item=>
              `<option value="${item.id}" ${item.id===saved?.id?'selected':''}>${esc(item.name)}</option>`).join('')}</select><small></small></label>`
            : '<p class="ds-personal">暂无可用的个人镜像。<a href="#/console/images?tab=personal">前往保存镜像 →</a></p>';
          return;
        }
        const selected=environments[index]?.[0] || families[0];
        form.querySelector('.gc-images').innerHTML = families.map((v,i)=>`<label>
          <input name="family" type="radio" value="${v}" ${v===selected?'checked':''}>
          <span>${icon(group?'spark':'cube')}<strong>${v}</strong><small>${descriptions[v]}</small></span></label>`).join('');
        versions(selected);
        if (index!=null) fields.image.value=String(index);
      }
      function update() {
        const n = +fields.count.value, disk = +fields.disk.value;
        const cents = Math.round(rate*100)*n;
        const cpu = `${cores*n} 核 · ${memory*n} GB 内存`;
        for (const el of fields.count) el.disabled = +el.value > free(id);
        form.querySelector('#gc-free').textContent = `空闲 ${free(id)} 张`;
        form.querySelector('#gc-spec').textContent = `${host.cpu} · ${cpu}`;
        const item=personal();
        const [family,version] = fields.image.disabled ? (environments[item?.image] || ['未选择','—']) : environments[+fields.image.value];
        if (item) form.querySelector('.ds-personal small').textContent=images[item.image];
        form.querySelector('dl').innerHTML = [
          ['主机',region+' · '+host.code],['GPU',gpu+' × '+n],['CPU / 内存',cpu],
          ['运行镜像',item?esc(item.name):family],['环境',item?family+' '+version:version],['数据盘',disk+' GB']
        ].map(([label,value])=>`<div><dt>${label}</dt><dd>${value}</dd></div>`).join('');
        form.querySelector('.gc-rate').textContent = `¥${rate.toFixed(2)} × ${n} 卡 = ¥${(cents/100).toFixed(2)} / 小时`;
        form.querySelector('.gc-total strong').textContent = fields.hours.validity.valid
          ? '¥'+(cents*fields.hours.valueAsNumber/100).toFixed(2) : '—';
        submit.disabled = n > free(id) || (fields.image.disabled && !item);
      }
      chooseGroup(saved?2:['ComfyUI','LLaMA-Factory'].includes(environments[presetId]?.[0])?1:0,presetId);
      update();
      form.querySelectorAll('[data-group]').forEach(button => button.onclick=()=>{
        if (button.getAttribute('aria-pressed')==='true') return;
        chooseGroup(+button.dataset.group);
        requestId = crypto.randomUUID();
        update();
      });
      form.oninput = e => {
        if (e.target.name==='family') versions(e.target.value);
        if (e.target.name!=='hours') requestId=crypto.randomUUID();
        update();
      };
      form.onsubmit = async e => {
        e.preventDefault();
        if (busy || submit.disabled) return;
        form.querySelector('.ua-notice').textContent='';
        progress.hidden=false;
        submit.disabled=true;
        const item=personal();
        await save('create',{node:id,count:+fields.count.value,image:item?.image ?? +fields.image.value,personalImageId:item?.id,disk:+fields.disk.value,
          name:fields.instance.value.trim() || 'gpu-'+requestId.slice(0,6),requestId});
        if (form.isConnected && location.hash.split('?')[0]==='#/console/create') {
          progress.hidden=true;
          update();
        }
      };
      window.scrollTo(0,0);
    }
    if (path === '/console/create') return market();
    renderList();
    async function syncDashboard() {
      if (!page.isConnected) return;
      if (!busy&&!document.hidden) {
        const before=revision;
        try {
          const next=await loadDashboard();
          if (!page.isConnected) return;
          if (before===revision) {
            if (JSON.stringify(next.instances)===JSON.stringify(state.instances) &&
                JSON.stringify(next.available)===JSON.stringify(state.available)) {
              page.querySelector('.nc-overview').outerHTML=overview(next);
              updateBell(box,next.summary.unread);
            } else {
              state=next;
              renderList();
            }
          }
        } catch {page.querySelector('.nc-sync').textContent='总览未同步，请刷新重试。';}
      }
      if (page.isConnected) setTimeout(syncDashboard,15000);
    }
    setTimeout(syncDashboard,15000);
    page.onclick = e => {
      const button = e.target.closest('button');
      if (!button) return;
      const {power,remove} = button.dataset;
      const row = state.instances.find(x=>x.id===(power ?? remove));
      if (!row) return;
      if (power !== undefined) save('power',{id:row.id,on:!row.on});
      else if (confirm(`确定释放「${row.name}」？该模拟实例将从所有设备移除，无法恢复。`)) {
        save('release',{id:row.id});
      }
    };
  }

  function personalCenter(page,state,path) {
    const {user,profile,settings}=state;
    const nickname=profile.nickname||user.username.split('@')[0];
    const verified=user.emailVerified && user.username.includes('@');
    const mask=email=>email.replace(/^(.).*@/,'$1***@');
    const passwordless=['sms','wechat'].includes(user.loginMethod);
    const status=verified?'邮箱已验证':user.username.includes('@')?'邮箱待验证':passwordless?(user.loginMethod==='sms'?'手机验证码登录':'微信扫码登录'):'用户名登录';
    const row=(mark,title,subtitle,control)=>`<div class="pc-row">${icon(mark)}<div><strong>${title}</strong><small>${subtitle}</small></div>${control}</div>`;
    const result='<div class="pc-result" role="status"></div>';
    page.classList.add('pc');
    async function save(form,changes,success) {
      if (form.inert) return;
      form.inert=true;
      form.querySelector('.ua-notice').textContent='';
      const feedback=form.querySelector('.pc-result');
      if (feedback) feedback.textContent='';
      try {
        const data=await request('save-settings',{...changes,userId:user.id},true);
        if (!page.isConnected) return;
        success(data);
        page.dispatchEvent(new Event('inbox-change'));
      } catch(err) {report(form,err.message);}
      finally {form.inert=false;}
    }
    if (path==='/console/profile') {
      page.innerHTML=`<section class="pc-summary">
        <div class="ua-person"><span class="ua-avatar">${esc(Array.from(nickname)[0].toUpperCase())}</span>
        <div><h2>${esc(nickname)}</h2><small>${esc(user.username)} · ${status}</small></div></div>
        <div><small>用户 ID</small><code>${esc(user.id)}</code></div>
        <div><small>注册时间</small>${dateLabel(user.createdAt)}</div>
      </section>
      <div class="pc-grid"><section><div class="ua-bar"><h2>基本资料</h2><small>随账号同步</small></div>
        <form class="ua-form">
          <label>昵称<input required maxlength="24" name="nickname" placeholder="输入 1–24 个字符" value="${esc(profile.nickname || '')}"></label>
          <label>企业或团队（选填）<input name="company" maxlength="40" placeholder="例如：云创实验室" value="${esc(settings.company)}"></label>
          <label>岗位或身份（选填）<input name="role" maxlength="24" placeholder="例如：算法工程师" value="${esc(settings.role)}"></label>
          ${alertBox}<button class="ua-btn ua-primary">保存资料</button>${result}
        </form>
      </section><section><div class="ua-bar"><h2>账号管理</h2></div>
        ${row('shield','账号安全',status,'<a href="#/console/security">管理 →</a>')}
        ${row('clock','登录记录','查看近期登录时间、IP 和客户端','<a href="#/console/security?tab=history">查看 →</a>')}
        ${row('bell','消息通知','管理站内消息的接收范围','<a href="#/console/preferences">设置 →</a>')}
      </section></div>`;
      const form=page.querySelector('form');
      form.onsubmit=e=>{
        e.preventDefault();
        save(form,Object.fromEntries(new FormData(form)),data=>{
          personalCenter(page,data,path);
          const identity=page.closest('.ua').querySelector('.ua-identity');
          identity.firstElementChild.textContent=Array.from(data.profile.nickname)[0].toUpperCase();
          identity.lastElementChild.textContent=data.profile.nickname;
          page.querySelector('.pc-result').textContent='个人资料已保存';
        });
      };
      return;
    }
    if (path==='/console/preferences') {
      const options=[
        ['warning','alert','余额预警','余额不足一小时用量或已用尽时提醒。关闭后，总览仍显示预警。'],
        ['usage','server','实例动态','实例开始计费、关机结算或重启时提醒。'],
        ['recharge','wallet','充值通知','模拟充值到账时提醒。']
      ];
      page.innerHTML=`<section><div class="ua-bar"><h2>站内消息</h2><a href="#/console/messages">查看消息 →</a></div>
        <form>${options.map(([key,mark,title,subtitle])=>row(mark,title,subtitle,
          `<input type="checkbox" role="switch" aria-label="${title}" name="${key}" ${settings[key]?'checked':''}>`)).join('')}
          ${row('bell','系统通知','平台使用说明和重要公告。','<small>始终开启</small>')}
          <div class="pc-foot"><p>设置仅影响站内消息和未读数。关闭后隐藏该类历史消息，重新开启后恢复。不会发送邮件或短信。</p>
          ${alertBox}<button class="ua-btn ua-primary">保存设置</button>${result}</div>
        </form></section>`;
      const form=page.querySelector('form');
      form.onchange=()=>{form.querySelector('.pc-result').textContent='更改尚未保存';};
      form.onsubmit=e=>{
        e.preventDefault();
        save(form,Object.fromEntries(options.map(([key])=>[key,form.elements[key].checked])),()=>{
          form.querySelector('.pc-result').textContent='通知设置已保存';
        });
      };
      return;
    }
    const history=new URLSearchParams(location.hash.split('?')[1]).get('tab')==='history';
    page.innerHTML=`<section><nav class="pc-tabs" aria-label="安全设置">
      <a href="#/console/security" ${history?'':'aria-current="page"'}>安全设置</a>
      <a href="#/console/security?tab=history" ${history?'aria-current="page"':''}>登录记录</a>
    </nav><div class="pc-panel"></div></section>`;
    const panel=page.querySelector('.pc-panel');
    if (history) {
      panel.textContent='正在读取登录记录…';
      request('login-history',undefined,true).then(result=>{
        if (user.id!==result.user?.id) throw Error('账号已切换，请刷新页面');
        panel.innerHTML=`<div class="pc-history"><p>最近 30 条成功登录和注册记录，自管理后台上线起记录。</p>
          ${result.events.map(e=>row('clock',esc(new Date(e.created_at).toLocaleString('zh-CN'))+' · '+esc(e.ip),
            esc(e.agent || '未知客户端'),'<span class="pc-ok">'+(e.action==='register'?'注册成功':'登录成功')+'</span>')).join('') || '<p>暂无记录</p>'}</div>`;
      }).catch(err=>{panel.textContent=err.message;});
      return;
    }
    const verify=user.username.includes('@')&&!verified;
    panel.innerHTML=`<div class="pc-caption">正式账号 · ${esc(mask(user.username))}</div>
      <div class="pc-providers">正在读取登录方式…</div>
      ${passwordless?'':row('mail','登录邮箱',status,verify?'<button class="ua-btn" data-verify>验证邮箱</button>':'<span class="pc-ok">'+(verified?'已绑定':'未绑定')+'</span>')}
      ${verify?`<form class="ua-form ua-verify" hidden method="post"><p>验证码将发至登录邮箱。验证后可用它找回密码。</p>
        ${codeFields()}${alertBox}<button class="ua-btn ua-primary" type="submit">确认验证</button></form>`:''}
      ${passwordless?'':row('lock','登录密码','修改后其他设备将退出登录。','<button class="ua-btn" data-real>修改登录密码</button>')}
      <div class="ua-password" hidden></div>
      <div class="pc-caption">模拟体验 · 不影响正式登录和密码找回</div>
      ${row('mail','模拟邮箱',settings.email?esc(mask(settings.email)):'尚未绑定，使用页面内的模拟验证码。',
        `<button class="ua-btn" data-email>${settings.email?'模拟换绑':'模拟绑定'}</button>`)}
      ${row('shield','模拟修改密码','使用演示密码练习修改流程，不保存密码。','<button class="ua-btn" data-demo>体验改密</button>')}
      ${result}<dialog class="ix-dialog ds-dialog"></dialog>`;
    const methods=panel.querySelector('.pc-providers');
    request('providers',undefined,true).then(providers=>{
      methods.innerHTML=[['sms','手机号','phone'],['wechat','微信','shieldCheck']].map(([method,label,mark])=>{
        const bound=providers.bound?.[method];
        return row(mark,label,method==='sms'?'短信验证码登录':'微信扫码登录',bound?'<span class="pc-ok">已绑定</span>':
          providers[method]?`<a class="ua-btn" href="#/login?bind=${method}">绑定${label}</a>`:'<small>暂未开放</small>');
      }).join('');
    }).catch(()=>{methods.textContent='暂时无法读取其他登录方式。';});
    const real=panel.querySelector('.ua-password');
    if (!passwordless) panel.querySelector('[data-real]').onclick=e=>{
      real.hidden=!real.hidden;
      real.innerHTML=real.hidden?'':authForm('password');
      e.currentTarget.textContent=real.hidden?'修改登录密码':'收起';
      if (!real.hidden) bindAuth(real,'password');
    };
    if (verify) {
      const form=panel.querySelector('.ua-verify');
      panel.querySelector('[data-verify]').onclick=()=>{form.hidden=!form.hidden;};
      bindCode(form,'verify',user.username);
      form.onsubmit=async e=>{
        e.preventDefault();
        form.inert=true;
        try {
          await request('verify',{code:form.elements.code.value});
          if (page.isConnected) await mount(page.closest('main'),path);
        } catch(err) {report(form,err.message);}
        finally {form.inert=false;}
      };
    }
    const dialog=panel.querySelector('dialog');
    function demo(email) {
      const title=email?'模拟绑定邮箱':'模拟修改密码';
      dialog.setAttribute('aria-label',title);
      dialog.innerHTML=`<div class="ix-head"><h2>${title}</h2><button aria-label="关闭">${icon('x')}</button></div>
        <form class="ix-pane" autocomplete="off">
        ${email?`<p>仅保存模拟地址，不发送邮件，不可用于登录。</p>
        <label>模拟邮箱地址<input type="email" name="email" maxlength="254" placeholder="demo@example.com" required></label>
        <div class="ua-code"><label>模拟验证码<input name="code" required pattern="[0-9]{6}" maxlength="6" inputmode="numeric"></label>
        <button type="button" class="ua-btn">获取模拟码</button></div><small role="status"></small>`:
        `<p>当前演示密码为 Demo-123456。请勿输入真实密码，输入内容只在本次弹窗中校验。</p>
        <label>当前演示密码<input name="current" type="password" autocomplete="off" required></label>
        <label>新演示密码<input name="next" type="password" autocomplete="off" minlength="10" maxlength="128" required></label>
        <label>确认演示密码<input name="confirm" type="password" autocomplete="off" required></label>`}
        ${alertBox}<div class="ix-confirm-actions"><button class="ua-btn ua-primary">${email?'确认模拟绑定':'确认模拟修改'}</button></div></form>`;
      const form=dialog.querySelector('form'),f=form.elements;
      dialog.querySelector('button').onclick=()=>dialog.close();
      dialog.onclose=()=>dialog.replaceChildren();
      let code='';
      if (email) {
        const hint=form.querySelector('small');
        f.email.oninput=()=>{code='';hint.textContent='';f.code.value='';};
        form.querySelector('[type=button]').onclick=()=>{
          if (!f.email.reportValidity()) return;
          code=String(100000+Math.floor(Math.random()*900000));
          hint.textContent='本次模拟验证码为 '+code;
        };
      }
      form.onsubmit=e=>{
        e.preventDefault();
        if (email) {
          if (!code||code!==f.code.value) return report(form,'模拟验证码不正确，请重新获取。');
          save(form,{email:f.email.value},data=>{
            dialog.close();
            personalCenter(page,data,path);
            page.querySelector('.pc-result').textContent='模拟邮箱已绑定，登录邮箱保持不变。';
          });
        } else {
          if (f.current.value!=='Demo-123456') return report(form,'当前演示密码错误。');
          if (f.next.value===f.current.value) return report(form,'新密码不能与当前密码相同。');
          if (f.next.value!==f.confirm.value) return report(form,'两次输入的演示密码不一致。');
          dialog.close();
          panel.querySelector('.pc-result').textContent='模拟改密成功，正式密码保持不变。';
        }
      };
      dialog.showModal();
    }
    panel.querySelector('[data-email]').onclick=()=>demo(true);
    panel.querySelector('[data-demo]').onclick=()=>demo(false);
  }


  const agentPrompt='请阅读 https://zjyccloud.com/account-api/agent.md，优先使用已配置的 aiyc MCP 工具。在本地分析我的项目和依赖，先问清预算，推荐合适的 GPU 和镜像并说明每小时费用。不要上传源码或密钥，等我确认具体方案后再模拟创建实例、部署环境并核对结果。释放前须另行确认。';
  async function copyAgent(button,value) {
    const original=button.textContent;
    try {
      await navigator.clipboard.writeText(value);
      button.textContent='已复制';
      setTimeout(()=>{if(button.isConnected)button.textContent=original;},2000);
    } catch {
      const area=document.createElement('textarea');
      area.readOnly=true;
      area.value=value;
      area.setAttribute('aria-label','请选择并手动复制');
      button.after(area);
      area.select();
      area.onblur=()=>area.remove();
    }
  }
  function agentEntry(root,home=false) {
    const entry=document.createElement('div');
    entry.className=home?'ag-home':'ag-market';
    entry.innerHTML=`<a href="#/console/agent">${icon('terminal')}<span>AI Agent 算力接入<small>将指令发给 Agent，按项目选卡</small></span></a><button type="button">复制指令</button>`;
    entry.querySelector('button').onclick=e=>copyAgent(e.currentTarget,agentPrompt);
    if(home) root.append(entry);
    else root.prepend(entry);
  }

  function keyCenter(page,state) {
    const userId=state.user.id;
    page.innerHTML=`<section class="ag"><div class="ua-bar"><h2>API Key 管理</h2><a href="#/console/agent">返回 Agent 接入 →</a></div>
      <form class="ag-form">
        <label>密钥名称<input name="label" maxlength="24" placeholder="例如：本地开发" required></label>
        <label>访问权限<select name="scope"><option value="read">只读</option><option value="deploy">模拟部署</option></select></label>
        <label>并发上限（元 / 小时）<input name="limit" type="number" min="0.01" step="0.01" max="10000" value="5" disabled required></label>
        <button class="ua-btn ua-primary">创建密钥</button>
      </form>
      <p class="ag-note">只读密钥可查询推荐，不能部署。部署密钥可查询自己创建的实例，并可部署、关机及释放本密钥通过 MCP 创建的实例。新增部署时按运行实例合计小时价限额。撤销不会关闭已有实例。</p>
      ${alertBox}<div class="ag-keys"></div>
      <dialog class="ix-dialog ds-dialog" aria-label="保存新密钥"></dialog></section>`;
    const form=page.querySelector('form'), f=form.elements, list=page.querySelector('.ag-keys'), dialog=page.querySelector('dialog');
    f.scope.onchange=()=>{f.limit.disabled=f.scope.value==='read';};
    function render(keys) {
      list.innerHTML=keys.map(k=>`<div class="pc-row">${icon('lock')}<div><strong>${esc(k.name)}</strong> · <code>${esc(k.prefix)}…</code>
        <small>${k.scope==='read'?'只读':'模拟部署 · '+money(k.limit)+'/时'} · 创建于 ${dateLabel(k.createdAt)}</small></div>
        ${k.revoked?'<small>已撤销</small>':`<button data-id="${k.id}">撤销</button>`}</div>`).join('')||'<div class="ua-empty">暂无密钥。网页模拟部署无需创建密钥。</div>';
    }
    async function change(action,values) {
      if (page.inert) return;
      page.inert=true;
      page.querySelector('.ua-notice').textContent='';
      try {
        const next=await request(action,{userId,...values},true);
        if (!page.isConnected) return;
        render(next.keys);
        if (next.secret) {
          form.reset();
          f.scope.onchange();
          dialog.innerHTML=`<div class="ix-head"><h2>保存新密钥</h2></div><div class="ix-pane">
            <p>密钥仅显示一次。请保存到本机凭据管理器，不要发给聊天机器人或写入项目文件。</p>
            <code>${esc(next.secret)}</code><div class="ix-confirm-actions"><button>复制密钥</button><button class="ua-btn ua-primary">我已保存</button></div></div>`;
          dialog.querySelector('button').onclick=e=>copyAgent(e.currentTarget,dialog.querySelector('code').textContent);
          dialog.querySelector('button:last-child').onclick=()=>dialog.close();
          dialog.onclose=()=>dialog.replaceChildren();
          page.inert=false;
          dialog.showModal();
        }
      } catch(err) {report(page,err.message);}
      finally {page.inert=false;}
    }
    form.onsubmit=e=>{
      e.preventDefault();
      change('issue-key',{name:f.label.value.trim(),scope:f.scope.value,limit:f.limit.disabled?0:Math.round(f.limit.valueAsNumber*100)});
    };
    list.onclick=e=>{
      const id=e.target.closest('button')?.dataset.id;
      if (id && confirm('撤销此密钥后，将无法再用它调用接口。已有模拟实例仍会运行，确定撤销？')) change('revoke-key',{id});
    };
    render(state.keys);
  }

  function mcpSetup(root) {
    const url='https://zjyccloud.com/account-api/mcp';
    const configs=[
      ['Codex','在终端中运行，重启 Codex 后检查 MCP 工具列表。',
        'codex mcp add aiyc --url '+url+' --bearer-token-env-var AIYC_AGENT_KEY'],
      ['Claude Code','合并到可信项目的 .mcp.json，在 /mcp 中检查连接。',
        JSON.stringify({mcpServers:{aiyc:{type:'http',url,headers:{Authorization:'Bearer ${AIYC_AGENT_KEY}'}}}},null,2)],
      ['Cursor','合并到 .cursor/mcp.json，在 MCP 设置中启用服务。',
        JSON.stringify({mcpServers:{aiyc:{url,headers:{Authorization:'Bearer ${env:AIYC_AGENT_KEY}'}}}},null,2)]
    ];
    const tabs=root.querySelectorAll('[data-client]');
    function select(i) {
      tabs.forEach((b,n)=>b.setAttribute('aria-pressed',i===n));
      root.querySelector('p').textContent=configs[i][1];
      root.querySelector('pre').textContent=configs[i][2];
    }
    tabs.forEach((b,i)=>b.onclick=()=>select(i));
    root.querySelector('[data-config]').onclick=e=>copyAgent(e.currentTarget,root.querySelector('pre').textContent);
    root.querySelector('[data-url]').onclick=e=>copyAgent(e.currentTarget,url);
    select(0);
  }


  function agentCenter(page,state) {
    const login='/login?next=%2Fconsole%2Fagent';
    const user=state?.user;
    const steps=d=>`<div class="ag-run"><strong>${esc(d.name)} · ${esc(d.gpu)}</strong> <span>${d.on?'运行中':'已关机'}${d.managed?(d.ready?' · MCP 环境已就绪':' · MCP 待部署环境'):''}</span>
      <small>${esc(d.environment)} · ${money(d.hourly)}/时</small>
      <ol>${d.steps.map(s=>`<li>${esc(s)}</li>`).join('')}</ol></div>`;
    page.innerHTML=`<div class="ag">
      <section class="ag-lead">
        <div><h2>把这段指令发给你的 Agent</h2><button class="ua-btn ua-primary" data-copy>复制指令</button></div>
        <p>${agentPrompt}</p>
        <nav><a href="/account-api/agent.md" target="_blank" rel="noopener">agent.md ↗</a>
          <a href="/account-api/aiyc.py" download="aiyc.py">下载 CLI</a>
          <a href="#/console/keys">API Key 管理 →</a></nav>
        <details><summary>使用 Python CLI</summary><p>下载 aiyc.py，检查脚本后，使用 Python 3.10+ 运行，将下方的点替换为项目目录。推荐无需授权，部署时通过本机隐藏输入提供密钥。</p>
          <code>python aiyc.py recommend --project . --vram 24 --budget 5</code></details>
      </section>
      <section class="ag-mcp">
        <div class="ua-bar"><h2>MCP Server <small>远程接入 · 无需安装 CLI</small></h2><button data-url>复制服务地址</button></div>
        <div class="ag-connect">
          <div class="ag-clients"><button data-client>Codex</button><button data-client>Claude Code</button><button data-client>Cursor</button></div>
          <p></p>
          <div><pre></pre><button data-config class="ua-btn">复制配置</button></div>
          <small>仅选卡可省略鉴权。管理模拟实例请创建<a href="#/console/keys">部署密钥</a>，在客户端环境中设置 AIYC_AGENT_KEY。请勿在聊天或配置文件里粘贴密钥。创建后即开始模拟计费，先关机再确认释放。</small>
        </div>
      </section>
      <section><div class="ua-bar"><h2>智能选卡 <small>按显存、余卡和预算匹配</small></h2></div>
        <form class="ag-form">
          <label>任务类型<select name="task"><option value="inference">模型推理</option><option value="train">模型训练</option><option value="image">图像生成</option><option value="finetune">模型微调</option></select></label>
          <label>单卡最低显存（GB）<input name="vram" type="number" min="1" max="1024" required value="24"></label>
          <label>GPU 数量<select name="count"><option>1</option><option>2</option><option>4</option></select></label>
          <label>总预算（元 / 小时）<input name="budget" type="number" step="0.01" min="0.01" max="10000" required value="5"></label>
          <button class="ua-btn ua-primary">推荐方案</button>
        </form>
        ${alertBox}<div class="ag-plans" aria-live="polite"></div>
      </section>
      <section><div class="ua-bar"><h2>模拟部署记录</h2>${user?link('/console/instances','管理实例'):link(login,'登录查看')}</div>
        <div class="ag-log">${state?.deployments.map(steps).join('')||'<p class="ag-note">确认方案后创建模拟实例，按镜像演示环境配置和检查。不会执行代码或产生真实费用。</p>'}</div>
      </section></div>`;
    const form=page.querySelector('form'),f=form.elements,plans=page.querySelector('.ag-plans');
    mcpSetup(page.querySelector('.ag-mcp'));
    const log=page.querySelector('.ag-log');
    // Carry only non-sensitive form values across the same-tab sign-in.
    let preferred=null;
    try {
      const pending=JSON.parse(sessionStorage.getItem('aiyc:agent-plan'));
      sessionStorage.removeItem('aiyc:agent-plan');
      if (user && pending && Date.now()-pending.at<900000) {
        f.task.value=pending.task;
        f.vram.value=pending.vram;
        f.count.value=pending.count;
        f.budget.value=pending.budget/100;
        preferred=pending.node;
      }
    } catch { /* The form is usable without storage. */ }
    async function call(route,data) {
      const response=await fetch('/account-api/'+route,{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(data),signal:AbortSignal.timeout(15000)});
      const result=await response.json();
      if (!response.ok) throw Error(result.error||'暂时无法完成请求');
      return result;
    }
    page.querySelector('[data-copy]').onclick=e=>copyAgent(e.currentTarget,agentPrompt);
    form.oninput=()=>{plans.replaceChildren();};
    form.onsubmit=async e=>{
      e.preventDefault();
      const spec={task:f.task.value,vram:f.vram.valueAsNumber,count:Number(f.count.value),budget:Math.round(f.budget.valueAsNumber*100)};
      form.inert=true;
      plans.textContent='正在查询模拟库存…';
      page.querySelector('.ua-notice').textContent='';
      try {
        const data=await call('recommend',spec);
        const chosen=preferred;
        preferred=null;
        plans.innerHTML=data.plans.map((p,i)=>`<div class="ag-plan">
          <div><strong>${esc(p.gpu)} × ${p.count}</strong> ${chosen===p.node?'<span class="pc-ok">上次选择</span>':i===0?'<span class="pc-ok">最低总价</span>':''}<small>${esc(p.region)} · 单卡 ${p.vram} GB · 空闲 ${p.available} 张</small></div>
          <div>${esc(p.environment)}<small>${esc(p.reason)}</small></div>
          <b>${money(p.hourly)} / 时</b>${user?`<button class="ua-btn" data-choose="${i}">模拟部署</button>`:link(login,'登录后部署')}</div>`).join('')||'<div class="ua-empty">没有符合预算和显存要求的空闲主机。请调整预算、卡数或显存后重试。</div>';
        if (chosen!==null && !data.plans.some(p=>p.node===chosen)) {
          report(page,'先前选择的主机已不可用，请重新选卡。');
        }
        plans.querySelectorAll('a').forEach((a,i)=>{
          a.onclick=()=>{
            try {
              sessionStorage.setItem('aiyc:agent-plan',JSON.stringify({...spec,node:data.plans[i].node,at:Date.now()}));
            } catch { /* Sign-in can continue without a saved choice. */ }
          };
        });
        plans.querySelectorAll('button').forEach(b=>{
          const p=data.plans[+b.dataset.choose],requestId=crypto.randomUUID().replaceAll('-','');
          b.onclick=async()=>{
            if (!confirm(`确认创建并开机？\n${p.gpu} × ${p.count} · ${p.environment}\n模拟费用 ${money(p.hourly)}/小时，关机前持续模拟计费。不会执行真实部署。`)) return;
            page.inert=true;
            page.querySelector('.ua-notice').textContent='';
            try {
              const res=await call('deploy',{...spec,userId:user.id,node:p.node,confirm:true,requestId});
              if (!page.isConnected) return;
              plans.textContent='环境模拟部署完成，可在「我的实例」查看或关机。';
              log.insertAdjacentHTML('afterbegin',steps(res.deployment));
              log.querySelector('p')?.remove();
              log.scrollIntoView({block:'nearest'});
              page.dispatchEvent(new Event('inbox-change'));
            } catch(err) {report(page,err.message);}
            finally {page.inert=false;}
          };
        });
      } catch(err) {plans.textContent='';report(page,err.message);}
      finally {form.inert=false;}
    };
    form.requestSubmit();
  }


  async function mount(root,path) {
    const auth = ['/register','/login','/reset'].includes(path);
    root.innerHTML = `<div class="ua${auth ? ' ua-auth-page' : ''}"><p class="ua-wait">正在检查登录状态…</p></div>`;
    const box = root.firstElementChild;
    let user;
    const query=new URLSearchParams(location.hash.split('?')[1]);
    const params=new URLSearchParams(location.search);
    const wxState=params.get('state');
    const validNext=value=>value==='/admin'||routes.some(([route])=>route===value)?value:'/gpu';
    if (path==='/login' && wxState?.startsWith('zjyc')) {
      history.replaceState(null,'',location.pathname+'#/login');
      box.textContent='正在确认微信授权…';
      try {
        const pending=JSON.parse(sessionStorage.getItem(wxKey)||'null');
        if (pending?.state!==wxState) throw Error('微信授权已过期，请重新扫码。');
        sessionStorage.removeItem(wxKey);
        const code=params.get('code');
        if (!code) throw Error('未完成微信授权。');
        await request('wechat-login',{code,state:wxState});
        if (box.isConnected) location.replace('#'+validNext(pending.next));
      } catch(err) {
        box.innerHTML=`<div class="ua-wait" role="alert">${esc(err.message)} <button class="ua-btn" type="button">返回</button></div>`;
        box.querySelector('button').onclick=()=>mount(root,path);
      }
      return;
    }
    try { user = await session(); }
    catch (err) {
      box.innerHTML = '<p class="ua-wait">账号服务暂时不可用。<button type="button" class="ua-btn">重新连接</button></p>';
      box.querySelector('button').onclick = () => mount(root,path);
      return;
    }
    if (!box.isConnected) return;
    const binding=path==='/login' && ['sms','wechat'].includes(query.get('bind'));
    if (binding && !user) { location.replace('#/login?next=%2Fconsole%2Fsecurity'); return; }
    const next = binding?'/console/security':validNext(auth?query.get('next'):path);
    if (!user && path==='/console/agent') {
      box.classList.add('ua-desk');
      box.innerHTML=`<div class="ag-guest"><div class="ua-heading"><a href="#/"><img src="assets/star-mark.svg" alt="" width="25">智算云创 AICloud</a>
        ${link('/login?next=%2Fconsole%2Fagent','登录',true)}</div><h1>Agent 算力接入</h1>
        <div class="ua-tip">模拟体验 · 无需登录即可选卡。登录后可以创建模拟实例，不会产生真实费用。</div><div class="ua-page"></div></div>`;
      agentCenter(box.querySelector('.ua-page'));
      return;
    }
    if (!user && !auth) { location.replace('#/login?next='+encodeURIComponent(next)); return; }
    if (auth && user && !binding) { location.replace('#'+next); return; }
    if (auth) {
      const providers=path==='/login'?await request('providers',undefined,true).catch(()=>({})):{};
      if (!box.isConnected) return;
      box.innerHTML = `<div class="ua-auth">
        <div class="ua-showcase" aria-hidden="true">
          <div class="ua-signature"><img src="assets/star-mark.svg" width="36" height="36" alt="">AICloud</div>
          <div class="ua-caption"><span>智算云创</span><p>AI 算力 · 大模型 · 智能体开发</p></div>
        </div>
        <div class="ua-card">${path==='/login'?'':authForm(path.slice(1),next)}</div>
      </div>`;
      if (path==='/login') {
        const method=binding?query.get('bind'):resetComplete||!providers.sms?'email':'sms';
        showLogin(box.querySelector('.ua-card'),next,providers,method,binding);
      } else bindAuth(box,path.slice(1),next);
      return;
    }

    if (path==='/admin') {
      if (!user.isAdmin) {
        box.innerHTML='<div class="ua-wait">此账号没有管理权限。<a href="#/console">返回用户控制台</a></div>';
        return;
      }
      if (!user.adminVerified) {
        box.classList.add('ua-auth-page');
        box.innerHTML = `<div class="ua-card" style="width:min(100%,480px);margin:auto;background:var(--surface);border:1px solid var(--line);border-radius:20px">
          <form class="ua-form" method="post">
          <h2>管理员双重验证</h2><p>输入管理员密码后获取邮箱验证码。验证成功后，本次会话可管理网站 30 分钟。</p>
          ${passwordField('admin-pwd','管理员密码','请输入账号密码','password','current-password')}
          ${codeFields()} ${alertBox}
          <button class="ua-btn ua-primary" type="submit">进入管理后台</button>
          <div class="ua-switch"><a href="#/gpu">返回算力页</a></div>
          </form></div>`;
        bindAuth(box,'admin-verify',next);
        return;
      }
      return window.renderAdmin(root,user);
    }
    const personal=['/console/security','/console/profile','/console/preferences'].includes(path);
    let state;
    try {
      const endpoint=personal?'settings':{'/console/agent':'keys','/console/keys':'keys','/console':'dashboard','/console/billing':'billing','/console/messages':'messages'}[path];
      state = endpoint ? await request(endpoint,undefined,true) : await loadWorkspace(user);
      if (state.user.id!==user.id) throw Error('账号已切换');
    }
    catch (err) {
      box.innerHTML = '<p class="ua-wait">加载控制台失败。<button>重新连接</button></p>';
      box.querySelector('button').onclick = () => mount(root,path);
      return;
    }
    if (!box.isConnected) return;
    user = state.user;
    box.classList.add('ua-desk');
    const nickname = state.profile?.nickname || user.username.split('@')[0];
    const avatar = `<span class="ua-avatar">${esc(Array.from(nickname)[0].toUpperCase())}</span>`;
    box.innerHTML = `<div class="ua-top">
      <button id="ua-fold" aria-controls="ua-nav" aria-label="展开或收起侧栏">${icon('menu')}</button>
      <a href="#/" class="ua-logo"><img width="27" height="27" src="assets/star-mark.svg" alt="">智算云创<b>AICloud</b></a>
      <strong>算力控制台</strong><a class="ua-home" href="#/">返回官网</a>
      <a class="nc-bell" href="#/console/messages" aria-label="消息中心" title="消息中心">${icon('bell')}<span></span></a>
      <a class="ua-identity" href="#/console/profile" aria-label="个人资料">${avatar}<span>${esc(nickname)}</span></a>
      <button id="ua-exit" aria-label="退出登录" title="退出登录">${icon('logout')}</button>
    </div>
    <div class="ua-shell"><aside id="ua-nav" aria-label="控制台导航">
      ${user.isAdmin?'<a href="#/admin" title="管理后台" aria-label="管理后台">'+icon('shield')+'<span>管理后台</span></a>':''}
      ${routes.map(([to,label,mark])=>`${to==='/console/create'?'<small>算力服务</small>':to==='/console/profile'?'<small>个人中心</small>':''}<a href="#${to}" aria-label="${label}" title="${label}" ${to===path?'aria-current="page"':''}>${icon(mark)}<span>${label}</span></a>`).join('')}
    </aside>
    <div class="ua-content"><div class="ua-heading"><h1>${routes.find(x=>x[0]===path)[1]}</h1>
      <div class="ua-ops"><button class="ua-btn" id="ua-refresh" title="刷新" aria-label="刷新">${icon('refresh')}</button>
      ${!personal && path!=='/console/create'?link('/console/create','＋ 创建实例',true):''}</div></div>
      ${alertBox}${personal?'':'<div class="ua-tip">模拟租赁 · 使用共享模拟库存，不占用真实 GPU，不产生真实费用。实例随账号同步。</div>'}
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
    if (state.summary) updateBell(box,state.summary.unread);
    else {
      let badgeVersion=0;
      const syncBadge=async (periodic=true)=>{
        const version=++badgeVersion;
        if (!box.isConnected) return;
        if (!periodic || !document.hidden) {
          try {
            const badge=await request('badge',undefined,true);
            if (version===badgeVersion && badge.user.id===user.id) updateBell(box,badge.unread);
          } catch { /* Other controls remain usable during a notification outage. */ }
        }
        if (periodic && box.isConnected) setTimeout(syncBadge,60000);
      };
      page.addEventListener('inbox-change',()=>syncBadge(false));
      syncBadge();
    }
    if (path==='/console/agent') {
      agentCenter(page,state);
    } else if (path==='/console/keys') {
      keyCenter(page,state);
    } else if (personal) {
      personalCenter(page,state,path);
    } else if (path==='/console/messages') {
      messageCenter(page,user,state);
    } else if (path==='/console/billing') {
      billingCenter(page,user,state);
    } else {
      page.innerHTML='<p class="ua-wait">正在同步实例…</p>';
      state = await migrate(user,state,box.querySelector('.ua-notice'));
      if (path==='/console' && !state.summary && box.isConnected) return mount(root,path);
      if (box.isConnected) simulate(page,user,path,state);
    }
    box.querySelector('#ua-exit').onclick = async () => {
      try { await request('logout',{}); location.hash = '/login'; }
      catch (err) { report(box,err.message); }
    };
  }
  window.AccountUI = {mount,session,agentEntry,
    partner:()=>request('partner',{},true),
    partnerClick:channelCode=>request('partner-click',{channelCode},true),
    logout:()=>request('logout',{})};
})();

(() => {
  'use strict';
  const pages = {
    overview:['运营总览','gauge'], users:['用户管理','users'], instances:['算力实例','server'],
    orders:['财务订单','wallet'], keys:['API 密钥','lock'], logins:['登录记录','clock'], audit:['操作审计','shield']
  };
  const labels = {kick:'强制下线',ban:'封禁账号',unban:'解除封禁'};
  const impacts = {
    kick:'将立即退出该用户的所有网页登录会话，API 密钥不受影响。',
    ban:'将退出所有网页登录会话，并暂停该用户的登录和 API 密钥访问。已运行的模拟实例不会自动关机。',
    unban:'将恢复登录权限及仍然有效的 API 密钥。用户需要重新登录。'
  };
  const esc = v => String(v ?? '—').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const icon = key => window.AIYC.icon(key,18);
  const money = cents => '¥' + (cents / 100).toFixed(2);
  const stamp = v => v ? new Date(v).toLocaleString('zh-CN',{hour12:false,timeZone:'Asia/Shanghai'}) : '—';
  const tag = (title,kind='') => `<span class="ad-status ad-${kind}">${esc(title)}</span>`;
  const status = u => u.banned ? tag('已封禁','red') : tag('正常','good');
  const role = u => u.admin ? tag('超级管理员') : '普通用户';
  const wrap = v => `<div class="ad-text">${esc(v)}</div>`;
  const formats = {
    users:['账号与昵称|身份|状态|最近登录|实例 / 密钥|注册时间|操作', u => [
      wrap(u.email)+'<small>'+esc(u.nickname || '未设置昵称')+'</small>',role(u),status(u),stamp(u.lastLogin),
      u.instances+' / '+u.keys,stamp(u.created),`<button data-detail="${esc(u.id)}">查看详情</button>`]],
    instances:['用户|实例|配置|来源|状态|创建时间', i => [wrap(i.email),wrap(i.name)+'<small>'+esc(i.id)+'</small>',
      esc(i.gpu)+' × '+i.count,esc(i.source),i.released ? tag('已释放','grey') : i.running ? tag('运行中','good') : tag('已关机'),stamp(i.created)]],
    orders:['用户|订单|类型|小时单价|模拟金额|创建时间|结算时间', o => [wrap(o.email),wrap(o.name || '模拟充值')+'<small>'+esc(o.id)+'</small>',
      o.type==='recharge'?'充值':'消费',o.type==='usage'?money(o.hourly):'—',money(o.amount),stamp(o.created),
      o.type==='usage'&&!o.ended ? tag('计费中') : stamp(o.ended)]],
    keys:['用户|密钥名称|权限|每小时上限|状态|创建时间', k => [wrap(k.email),wrap(k.name),
      k.scope==='deploy'?'模拟部署':'只读',k.scope==='deploy'?money(k.limit):'—',k.revoked?tag('已撤销','grey'):tag('未撤销','good'),stamp(k.created)]],
    logins:['时间|账号|事件|来源 IP|客户端', l => [stamp(l.at),wrap(l.email),l.event==='register'?'注册':'登录',esc(l.ip),wrap(l.agent)]],
    audit:['时间|操作人|操作|目标账号|原因|来源 IP', a => [stamp(a.at),wrap(a.actor),tag(labels[a.action] || a.action),wrap(a.email),wrap(a.reason),esc(a.ip)]]
  };

  function table(view, rows) {
    if (!rows.length) return '<div class="ad-empty">暂无匹配记录</div>';
    const [heads,format] = formats[view];
    return `<div class="ad-scroll"><table><thead><tr>${heads.split('|').map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(r=>`<tr>${format(r).map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }

  function overview({stats:s,trend,stock}) {
    const metrics = [
      ['users','注册用户',s.users,`今日新增 ${s.today} 人`],['logins','近 7 日活跃用户',s.active,`已封禁 ${s.banned} 人`],
      ['instances','运行实例 · 模拟',s.running,`共 ${s.instances} 台实例`],['keys','API 密钥',s.keys,'查看密钥权限与状态']
    ];
    const sum = stock.reduce((a,v)=>a+v.total,0), available = stock.reduce((a,v)=>a+v.available,0);
    const max = Math.max(1,...trend.map(t=>t.registrations));
    return `<div class="ad-metrics">${metrics.map(([key,title,n,desc])=>`
      <section class="ad-box ad-pad"><div class="ad-row"><button data-view="${key}">${title}</button>${icon(pages[key][1])}</div>
      <strong>${n}</strong>${desc}</section>`).join('')}</div>
      <div class="ad-grid">
        <section class="ad-box ad-pad"><div class="ad-row"><h2>新增用户趋势</h2><span class="ad-note">近 ${trend.length} 天 · 人</span></div>
          <div class="ad-columns">${trend.map(d=>`<div>${d.registrations}<i style="height:${d.registrations/max*70}%"></i>${esc(d.day.slice(5))}</div>`).join('')}</div>
        </section>
        <section class="ad-box ad-pad"><div class="ad-row"><h2>GPU 库存</h2>${tag('模拟','grey')}</div>
          <p class="ad-note">可用 ${available} 张，共 ${sum} 张</p>
          <div class="ad-track"><i style="width:${sum ? available/sum*100 : 0}%"></i></div>
          ${stock.map(g=>`<div class="ad-row"><span>${esc(g.gpu)}</span><span>${g.available} / ${g.total} 张可用</span></div>`).join('')}
        </section>
      </div>
      <section class="ad-box ad-pad"><div class="ad-row"><h2>模拟账务</h2><button data-view="orders">查看订单 ${icon('arrowRight')}</button></div>
        <div class="ad-row ad-pad"><span>累计充值　<b>${money(s.credited)}</b></span><span>累计消费　<b>${money(s.spent)}</b></span><span>订单总数　<b>${s.orders}</b></span></div>
      </section>`;
  }

  window.renderAdmin = async (root,user) => {
    if (!user?.isAdmin) { root.textContent='无管理权限'; return; }
    root.innerHTML = `<div class="ad10"><div class="ad-side">
      <div class="ad-brand"><img src="assets/star-mark.svg" alt="">智算云创</div>
      <nav aria-label="运营管理">${Object.entries(pages).map(([key,[title,glyph]])=>`<button data-view="${key}">${icon(glyph)}${title}</button>`).join('')}</nav>
      <a href="#/console">${icon('arrowLeft')}用户控制台</a></div>
      <div class="ad-main"><div class="ad-top"><b>平台管理后台</b><div class="ad-tools">${tag('超级管理员')}${esc(user.username)}</div></div>
        <div class="ad-wrap"><div class="ad-row"><h1></h1><button data-refresh class="ad-btn">${icon('refresh')}刷新</button></div>
        <div class="ad-note">北京时间 · 用户与登录数据来自账号系统，算力和账务均为模拟数据</div>
        <div role="status"></div><div data-content></div></div></div>
      <dialog aria-labelledby="ad-title"></dialog></div>`;
    const shell = root.querySelector('.ad10');
    const dialog = shell.querySelector('dialog'), box = shell.querySelector('[data-content]'), note = shell.querySelector('[role=status]');
    let view='overview',page=1,q='',serial=0,profile,busy=false;
    async function request(path,params) {
      const res=await fetch('/account-api/'+path,{method:'POST',credentials:'same-origin',cache:'no-store',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({...params,userId:user.id}),signal:AbortSignal.timeout(15000)});
      const result=await res.json();
      if (!res.ok) {
        if ([401,403].includes(res.status) && shell.isConnected) {
          dialog.close();
          shell.innerHTML='<div class="ad-main ad-pad" style="grid-column:1/-1">管理会话已失效或没有权限。 <a href="#/console">返回控制台</a></div>';
        }
        throw Error(result.error || '管理请求失败');
      }
      return result;
    }
    function list({rows,total,page,size}) {
      const pagesCount=Math.max(1,Math.ceil(total/size));
      return `<section class="ad-box"><div class="ad-pad ad-row">
        <h2>共 ${total} 条记录</h2>
        ${view==='users'?`<form class="ad-tools ad-search"><input name="q" type="search" placeholder="邮箱、用户 ID、昵称、邀请码或渠道码" aria-label="查找用户" maxlength="64" value="${esc(q)}"><button class="ad-primary">搜索</button>${q?'<button type="button" data-view="users">清空</button>':''}</form>`:''}
        ${view==='logins'?'<span class="ad-note">仅记录功能上线后的注册和成功登录</span>':''}
        </div>${table(view,rows)}
        <div class="ad-foot"><span>第 ${page} / ${pagesCount} 页</span><div class="ad-tools">
        <button class="ad-btn" data-page="${page-1}" ${page<=1?'disabled':''}>上一页</button>
        <button class="ad-btn" data-page="${page+1}" ${page>=pagesCount?'disabled':''}>下一页</button></div></div></section>`;
    }
    async function load(message='') {
      const seq=++serial;
      shell.querySelector('h1').textContent=pages[view][0];
      shell.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-current',b.dataset.view===view?'page':'false'));
      note.textContent=message;
      box.innerHTML='<div class="ad-empty">正在读取数据…</div>';
      try {
        const data=await request('admin',{view,page,q});
        if(seq===serial) box.innerHTML=view==='overview'?overview(data):list(data);
      } catch(e) {
        if(seq===serial) box.innerHTML=`<p class="ad-error">${esc(e.message)}，请刷新重试。</p>`;
      }
    }
    const title = text => `<div class="ad-head ad-row ad-pad"><h2 id="ad-title">${text}</h2><button data-close aria-label="关闭">${icon('x')}</button></div>`;
    async function detail(target) {
      const seq=++serial;
      profile=null;
      dialog.innerHTML=title('用户详情')+'<div class="ad-empty">正在查询…</div>';
      dialog.showModal();
      try {
        const data=await request('admin',{view:'detail',target});
        if(seq!==serial || !dialog.open)return;
        const u=profile=data.profile;
        const fields=[
          ['用户 ID',esc(u.id)],['账号',esc(u.email)],['昵称',esc(u.nickname || '—')],['身份',role(u)],['状态',status(u)],
          ['邮箱验证',u.verified?'已验证':'未验证'],['渠道',esc(u.channel)],['注册时间',stamp(u.created)],
          ['邀请人',esc(u.invitedBy || '—')],['个人邀请码',esc(u.inviteCode || '—')],['成功邀请',u.invited || 0],
          ['伴行渠道识别码',esc(u.partnerCode || '—')],['前往伴行次数',u.partnerClicks || 0],['最近跳转',stamp(u.lastClick)],
          ['最近登录',stamp(u.lastLogin)],['有效会话',u.sessions],['实例 / 密钥',u.instances+' / '+u.keys]
        ];
        dialog.innerHTML=title('用户详情')+`<dl class="ad-pad">${fields.map(([key,val])=>`<dt>${key}</dt><dd>${val}</dd>`).join('')}</dl>
          ${u.admin || u.id===user.id ? '<div class="ad-pad ad-note">超级管理员账号受保护</div>' :
            `<div class="ad-foot">${(u.banned?['unban']:['kick','ban']).map(action=>`<button class="${action==='ban'?'ad-danger':'ad-btn'}" data-action="${action}">${labels[action]}</button>`).join('')}</div>`}
          ${['logins','instances','keys','orders'].map(k=>`<details><summary class="ad-pad">近期${pages[k][0]}</summary>${table(k,data[k])}</details>`).join('')}`;
      } catch(e) { if(seq===serial)dialog.innerHTML=title('用户详情')+wrap(e.message); }
    }

    function confirm(action) {
      dialog.innerHTML=title(labels[action])+`<form data-confirm="${action}">
        <div class="ad-pad"><b>${wrap(profile.email)}</b><p class="ad-note">${impacts[action]}</p>
        <label><textarea name="reason" rows="3" placeholder="请输入操作原因，将记录在审计日志中" aria-label="操作原因" maxlength="100" required></textarea></label>
        <p class="ad-error" role="alert"></p></div>
        <div class="ad-foot"><button class="ad-btn" data-close type="button">取消</button>
        <button class="${action==='unban'?'ad-primary':'ad-danger'}">确认${labels[action]}</button></div></form>`;
      dialog.querySelector('textarea').focus();
    }

    dialog.addEventListener('cancel',e=>{ if(busy)e.preventDefault(); });
    shell.addEventListener('click',e=>{
      const b=e.target.closest('button');
      if(!b || busy)return;
      const d=b.dataset;
      if (d.view) { view=d.view; page=1; q=''; load(); }
      else if (d.page) { page=Number(d.page); load(); }
      else if ('refresh' in d) load();
      else if (d.detail) detail(d.detail);
      else if (d.action) confirm(d.action);
      else if ('close' in d) dialog.close();
    });
    shell.addEventListener('submit',async e=>{
      e.preventDefault();
      const form=e.target, action=form.dataset.confirm;
      if (!action) { q=form.elements.q.value.trim(); page=1; return load(); }
      if (busy)return;
      const reason=form.elements.reason.value.trim(), alert=form.querySelector('[role=alert]');
      if (!reason) { alert.textContent='请输入操作原因';return; }
      busy=true;
      dialog.querySelectorAll('button').forEach(b=>b.disabled=true);
      try {
        const result=await request('admin-action',{target:profile.id,action,reason});
        if (!result.ok) throw Error('请刷新确认操作结果');
        dialog.close();
        load(`${profile.email} 已完成${labels[action]}，可在操作审计中查看。`);
      } catch(err) { alert.textContent=err.message; }
      finally { busy=false; dialog.querySelectorAll('button').forEach(b=>b.disabled=false); }
    });
    await load();
  };
})();
