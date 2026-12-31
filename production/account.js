(() => {
  'use strict';
  const routes = [
    ['/account/profile', '个人资料', 'user'],
    ['/account/security', '账号安全', 'shield'],
  ];
  const esc = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const icon = name => window.AIYC.icon(name, 18);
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

  function authForm(mode, next, method, providers={}, binding=false) {
    const signup = mode === 'register', reset = mode === 'reset', change = mode === 'password';
    const setup = mode === 'set-password', login = mode === 'login', byCode = login && method === 'code';
    const idPrefix = change || setup ? 'ua-pw-' : 'ua-';
    const title = signup ? '创建账号' : reset ? '找回密码' : change ? '修改密码' : setup ? '设置登录密码' : '欢迎回来';
    const params = new URLSearchParams(location.hash.split('?')[1]);
    const referral = params.get('ref') || '';
    const code = /^ZJ[A-F0-9]{12}$/i.test(referral) ? referral.toUpperCase() : '';
    const query = '?next=' + encodeURIComponent(next || '/account/profile') + (code ? '&ref='+code : '');
    const methods = login
      ? [['password','密码登录'],['code','验证码登录'],...(providers.wechat ? [['wechat','微信扫码']] : [])]
      : (signup || reset) && providers.sms ? [['sms',signup?'手机注册':'手机找回'],['email',signup?'邮箱注册':'邮箱找回']] : [];
    const tabs = methods.length
      ? `<nav class="ua-tabs ua-methods" aria-label="${signup?'注册':reset?'找回密码':'登录'}方式">${methods.map(([key,label])=>`<button type="button" data-method="${key}" aria-pressed="${key===method}">${label}</button>`).join('')}</nav>`
      : '';
    const phoneFields = `<div class="ua-field"><label for="ua-phone">手机号</label>
      <div class="ua-input-wrap">${icon('phone')}<span class="ua-country">+86</span><input id="ua-phone" name="phone" type="tel" inputmode="numeric" pattern="1[3-9][0-9]{9}" maxlength="11" autocomplete="tel-national" placeholder="请输入 11 位手机号" required></div>
      </div>${codeFields('ua-sms-code','短信验证码')}`;
    if (binding || method === 'wechat') {
      const sms = method==='sms';
      const enabled = providers[method]===true;
      return `<form class="ua-form" method="post">${binding?'<a class="ua-back-inline" href="#/account/security">返回账号安全</a>':tabs}
        <h2>${binding?'绑定'+(sms?'手机号':'微信'):title}</h2>
        <p>${binding?'绑定后可使用此方式登录当前账号。请仅绑定本人持有的账号。':'请在微信官方页面扫码并在手机上确认。已有账号请先登录，在账号安全中绑定微信。'}</p>
        ${!enabled ? `<div class="ua-provider-note">${icon('shield')}<div><strong>${sms?'短信验证码':'微信扫码'}暂未开放</strong><br>请先使用邮箱登录或注册。</div></div>`
        : sms ? phoneFields
        : `<div class="ua-provider-note ua-wechat">${icon('shieldCheck')}<div><strong>微信安全授权</strong><br>授权后自动返回智算云创。</div></div>`}
        ${alertBox}
        ${enabled?`<button class="ua-btn ua-primary" type="submit">${binding?(sms?'确认绑定手机号':'前往微信扫码绑定'):'前往微信扫码登录'}</button>`:''}
        ${binding?'':`<div class="ua-switch">还没有账号？<a href="#/register${query}">立即注册</a></div>`}
      </form>`;
    }
    const desc = change ? '保存后，其他设备需要重新登录。'
      : setup ? '短信登录后 5 分钟内可设置密码。你的账号和邀请记录保持不变。'
      : reset ? '验证已绑定的' + (method==='sms'?'手机号':'邮箱') + '后设置新密码。'
      : signup ? '验证' + (method==='sms'?'手机号':'邮箱') + '并设置密码，注册智算云创账号。'
      : byCode ? '仅限已注册账号。未设置密码的手机用户可在验证后设置。'
      : '登录你的智算云创账号';
    const accountLabel = byCode && !providers.sms ? '邮箱地址' : '手机号或邮箱';
    const identity = setup ? '' : change
      ? passwordField(idPrefix + 'old', '当前密码', '请输入当前密码', 'oldPassword', 'current-password')
      : signup || reset
        ? method === 'sms' ? phoneFields
        : `<div class="ua-field">
            <label for="${idPrefix}email">邮箱地址</label>
            <div class="ua-input-wrap">${icon('mail')}<input id="${idPrefix}email" type="email" name="email" placeholder="${reset?'请输入注册邮箱':'请输入常用邮箱'}" maxlength="254" autocomplete="username" autocapitalize="none" required></div>
          </div>
          ${codeFields(idPrefix + 'code')}`
        : `<div class="ua-field">
            <label for="${idPrefix}username">${accountLabel}</label>
            <div class="ua-input-wrap">${icon('user')}<input id="${idPrefix}username" name="username" placeholder="请输入${byCode?accountLabel:'手机号、邮箱或原用户名'}" maxlength="254" autocomplete="username" autocapitalize="none" required></div>
          </div>${byCode?codeFields('ua-login-code','验证码'):''}`;
    const forgot = login ? `<a class="ua-forgot" href="#/reset${query}">忘记密码？</a>` : '';
    return `<form class="ua-form" method="post">
      ${tabs}
      <h2>${title}</h2>
      <p>${desc}</p>
      ${identity}
      ${byCode?'':passwordField(idPrefix + 'pwd', change||reset?'新密码':signup||setup?'设置密码':'密码', login?'请输入密码':'请输入 10–128 位密码', 'password', login?'current-password':'new-password', login ? {} : { minlength: 10 }, forgot)}
      ${login?'':passwordField(idPrefix + 'repeat', '确认密码', '请再次输入密码', 'repeat', 'new-password')}
      ${signup?`<details class="ua-invite" ${code?'open':''}>
        <summary>邀请码（选填）</summary>
        <div class="ua-input-wrap">${icon('users')}<input aria-label="邀请人邀请码" name="inviteCode" value="${code}" maxlength="32" placeholder="请输入邀请码" autocomplete="off"></div>
        <small>填写后会绑定邀请人，对方只能看到邀请人数。清空可取消绑定。</small>
      </details>`:''}
      ${alertBox}
      <button class="ua-btn ua-primary" type="submit">${setup?'保存密码':change?'保存新密码':reset?'重置密码':signup?'注册并登录':byCode?'验证并登录':'登录'}</button>
      ${setup&&next?`<div class="ua-switch"><a href="#${esc(next)}">暂不设置，继续访问</a></div>`:''}
      ${change||setup?'':`<div class="ua-switch">${reset?'记起密码了？':signup?'已有账号？':'还没有账号？'}<a href="#/${login?'register':'login'}${query}">${reset?'返回登录':signup?'直接登录':'立即注册'}</a></div>`}
    </form>`;
  }

  function loginAddress(value) {
    const address = value.trim();
    if (/^1[3-9]\d{9}$/.test(address)) return {phone:address};
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) return {email:address};
    throw Error('请输入有效的手机号或邮箱地址。');
  }

  function bindCode(form, purpose, accountEmail) {
    const button = form.querySelector('.ua-code button');
    const status = form.querySelector('.ua-code-status');
    const {email, phone, username, code} = form.elements;
    const field = phone || email || username;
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
        const address = username ? loginAddress(username.value)
          : phone ? {phone:phone.value} : {email:accountEmail || email?.value};
        const result = await request(address.phone?'sms-code':'code',
          admin ? {purpose,password:form.elements.password.value}
            : purpose==='sms-bind' ? {...address,bind:true} : {...address,purpose}, true);
        if (address.phone && !result.ok) throw Error('短信发送失败，请稍后重试。');
        status.textContent = purpose === 'reset' || purpose === 'login'
          ? '已绑定的手机号或邮箱会收到验证码。未注册请先注册。'
          : address.phone ? '短信已发送，请查收验证码。' : '请查收邮箱验证码，5 分钟内有效。';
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
  function showAuth(card,mode,next,providers,method,binding=false) {
    card.innerHTML=authForm(mode,next,method,providers,binding);
    const form=card.querySelector('form');
    form.querySelectorAll('[data-method]').forEach(button=>{
      button.onclick=()=>{
        if (button.dataset.method===method || form.inert) return;
        const {username,inviteCode} = form.elements;
        showAuth(card,mode,next,providers,button.dataset.method);
        const inputs = card.querySelector('form').elements;
        if (username && inputs.username) inputs.username.value=username.value;
        if (inviteCode && inputs.inviteCode) {
          inputs.inviteCode.value=inviteCode.value;
          inputs.inviteCode.closest('details').open=inviteCode.closest('details').open;
        }
        card.querySelector('[data-method][aria-pressed="true"]')?.focus();
      };
    });
    if (!binding && method!=='wechat') return bindAuth(card,mode,next);
    if (!providers[method]) { form.onsubmit=e=>e.preventDefault(); return; }
    if (method==='sms') return bindAuth(card,'sms-bind',next);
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
        const address = mode==='login' && 'code' in values ? loginAddress(values.username) : null;
        const action = address ? (address.phone?'sms-login':'email-login') : mode;
        const user = await request(action, address ? {...address,code:values.code}
          : mode === 'password' ? {oldPassword:values.oldPassword,newPassword:values.password} : values);
        form.reset();
        if (!form.isConnected) return;
        if (mode === 'password') report(form,'密码已更新，其他设备已退出登录。','success');
        else if (action==='sms-login' && user?.needsPassword) {
          location.replace('#/login?setup=1&next='+encodeURIComponent(next));
        } else if (mode==='set-password') {
          if (next) location.replace('#'+next);
          else location.reload();
        }
        else if (mode === 'reset') {
          resetComplete = true;
          location.replace('#/login' + location.hash.slice('#/reset'.length));
        } else location.hash = user?.isAdmin && next==='/account/profile' ? '/admin' : next;
      } catch (err) {
        report(form,err.message);
        if (mode==='set-password' && err.status===403) {
          form.reset();
          const retry = document.createElement('button');
          retry.type='button';
          retry.className='ua-btn';
          retry.textContent='退出并重新短信登录';
          retry.onclick=async()=>{
            try {
              await request('logout',{});
              location.replace('#/login?method=code&next='+encodeURIComponent(next||'/account/security'));
            } catch(error) { report(form,error.message); }
          };
          form.querySelector('.ua-notice').append(retry);
        }
      }
      finally { button.disabled = false;form.inert=false; }
    };
  }


  const dateLabel = iso => new Date(iso).toLocaleString('zh-CN', {
    year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hour12:false
  });

  function personalCenter(page,state,path) {
    const {user,profile,settings}=state;
    const nickname=profile.nickname||user.username.split('@')[0];
    const verified=user.emailVerified && user.username.includes('@');
    const mask=email=>email.replace(/^(.).*@/,'$1***@');
    const external=['sms','wechat'].includes(user.loginMethod);
    const passwordMode=user.needsPassword?'set-password':'password';
    const passwordLabel=user.needsPassword?'设置登录密码':'修改登录密码';
    const status=verified?'邮箱已验证':user.username.includes('@')?'邮箱待验证':external?(user.loginMethod==='sms'?'手机登录':'微信扫码登录'):'用户名登录';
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
      } catch(err) {report(form,err.message);}
      finally {form.inert=false;}
    }
    if (path==='/account/profile') {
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
        ${row('shield','账号安全',status,'<a href="#/account/security">管理 →</a>')}
        ${row('clock','登录记录','查看近期登录时间、IP 和客户端','<a href="#/account/security?tab=history">查看 →</a>')}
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
    const history=new URLSearchParams(location.hash.split('?')[1]).get('tab')==='history';
    page.innerHTML=`<section><nav class="pc-tabs" aria-label="安全设置">
      <a href="#/account/security" ${history?'':'aria-current="page"'}>安全设置</a>
      <a href="#/account/security?tab=history" ${history?'aria-current="page"':''}>登录记录</a>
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
      ${external?'':row('mail','登录邮箱',status,verify?'<button class="ua-btn" data-verify>验证邮箱</button>':'<span class="pc-ok">'+(verified?'已绑定':'未绑定')+'</span>')}
      ${verify?`<form class="ua-form ua-verify" hidden method="post"><p>验证码将发至登录邮箱。验证后可用它找回密码。</p>
        ${codeFields()}${alertBox}<button class="ua-btn ua-primary" type="submit">确认验证</button></form>`:''}
      ${user.loginMethod==='wechat'?'':row('lock','登录密码',user.needsPassword?'尚未设置，可继续使用短信验证码登录。':'修改后其他设备将退出登录。',`<button class="ua-btn" data-real>${passwordLabel}</button>`)}
      <div class="ua-password" hidden></div>`;
    const methods=panel.querySelector('.pc-providers');
    request('providers',undefined,true).then(providers=>{
      methods.innerHTML=[['sms','手机号','phone'],['wechat','微信','shieldCheck']].map(([method,label,mark])=>{
        const bound=providers.bound?.[method];
        return row(mark,label,method==='sms'?'短信验证码登录':'微信扫码登录',bound?'<span class="pc-ok">已绑定</span>':
          providers[method]?`<a class="ua-btn" href="#/login?bind=${method}">绑定${label}</a>`:'<small>暂未开放</small>');
      }).join('');
    }).catch(()=>{methods.textContent='暂时无法读取其他登录方式。';});
    const real=panel.querySelector('.ua-password');
    if (user.loginMethod!=='wechat') panel.querySelector('[data-real]').onclick=e=>{
      real.hidden=!real.hidden;
      real.innerHTML=real.hidden?'':authForm(passwordMode);
      e.currentTarget.textContent=real.hidden?passwordLabel:'收起';
      if (!real.hidden) bindAuth(real,passwordMode);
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
  }

  async function mount(root,path) {
    const auth = ['/register','/login','/reset'].includes(path);
    root.innerHTML = `<div class="ua${auth ? ' ua-auth-page' : ''}"><p class="ua-wait">正在检查登录状态…</p></div>`;
    const box = root.firstElementChild;
    let user;
    const query=new URLSearchParams(location.hash.split('?')[1]);
    const params=new URLSearchParams(location.search);
    const wxState=params.get('state');
    const validNext=value=>value==='/admin'||value==='/gpu'||routes.some(([route])=>route===value)?value:query.get('ref')?'/gpu':'/account/profile';
    if (path==='/login' && wxState?.startsWith('zjyc')) {
      history.replaceState(null,'',location.pathname+'#/login');
      box.textContent='正在确认微信授权…';
      try {
        const pending=JSON.parse(sessionStorage.getItem(wxKey)||'null');
        if (pending?.state!==wxState) throw Error('微信授权已过期，请重新扫码。');
        sessionStorage.removeItem(wxKey);
        const code=params.get('code');
        if (!code) throw Error('未完成微信授权。');
        const signedIn=await request('wechat-login',{code,state:wxState});
        if (box.isConnected) location.replace('#'+(signedIn.isAdmin && pending.next==='/account/profile'?'/admin':validNext(pending.next)));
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
    if (binding && !user) { location.replace('#/login?next=%2Faccount%2Fsecurity'); return; }
    const next = binding?'/account/security':validNext(auth?query.get('next'):path);
    if (!user && !auth) { location.replace('#/login?next='+encodeURIComponent(next)); return; }
    const setup = path==='/login' && !binding && query.get('setup')==='1' && user?.needsPassword;
    if (auth && user && !binding && !setup) { location.replace('#'+next); return; }
    if (auth) {
      const providers=await request('providers',undefined,true).catch(()=>({}));
      if (!box.isConnected) return;
      box.innerHTML = `<div class="ua-auth">
        <div class="ua-showcase" aria-hidden="true">
          <div class="ua-signature"><img src="assets/star-mark.svg" width="36" height="36" alt="">AICloud</div>
          <div class="ua-caption"><span>智算云创</span><p>AI 算力 · 大模型 · 智能体开发</p></div>
        </div>
        <div class="ua-card"></div>
      </div>`;
      const method = binding ? query.get('bind')
        : path==='/login' ? (query.get('method')==='code' && !resetComplete?'code':'password')
        : providers.sms?'sms':'email';
      showAuth(box.querySelector('.ua-card'),setup?'set-password':path.slice(1),next,providers,method,binding);
      return;
    }

    if (path==='/admin') {
      if (!user.isAdmin) {
        box.innerHTML='<div class="ua-wait">此账号没有管理权限。<a href="#/account/profile">返回个人中心</a> <button class="ua-btn" type="button">切换管理员账号</button></div>';
        box.querySelector('button').onclick=async()=>{
          try { await request('logout',{}); location.replace('#/login?next=%2Fadmin'); }
          catch { window.AIYC.toast('退出失败，请重试'); }
        };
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
          <div class="ua-switch"><a href="#/account/profile">返回个人中心</a></div>
          </form></div>`;
        bindAuth(box,'admin-verify',next);
        return;
      }
      return window.renderAdmin(root,user);
    }
    let state;
    try {
      state = await request('settings',undefined,true);
      if (state.user.id!==user.id) throw Error('账号已切换');
    }
    catch (err) {
      box.innerHTML = '<p class="ua-wait">加载个人资料失败。<button>重新连接</button></p>';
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
      <strong>个人中心</strong><a class="ua-home" href="#/">返回官网</a>
      <a class="ua-identity" href="#/account/profile" aria-label="个人资料">${avatar}<span>${esc(nickname)}</span></a>
      <button id="ua-exit" aria-label="退出登录" title="退出登录">${icon('logout')}</button>
    </div>
    <div class="ua-shell"><aside id="ua-nav" aria-label="个人中心导航">
      ${user.isAdmin?'<a href="#/admin" title="管理后台" aria-label="管理后台">'+icon('shield')+'<span>管理后台</span></a>':''}
      ${routes.map(([to,label,mark])=>`<a href="#${to}" aria-label="${label}" title="${label}" ${to===path?'aria-current="page"':''}>${icon(mark)}<span>${label}</span></a>`).join('')}
    </aside>
    <div class="ua-content"><div class="ua-heading"><h1>${routes.find(x=>x[0]===path)[1]}</h1>
      <div class="ua-ops"><button class="ua-btn" id="ua-refresh" title="刷新" aria-label="刷新">${icon('refresh')}</button>
      </div></div>${alertBox}<div class="ua-page"></div></div></div>`;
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
    personalCenter(page,state,path);
    box.querySelector('#ua-exit').onclick = async () => {
      try { await request('logout',{}); location.hash = '/login'; }
      catch (err) { report(box,err.message); }
    };
  }
  window.AccountUI = {mount,session,
    partner:()=>request('partner',{},true),
    partnerClick:channelCode=>request('partner-click',{channelCode},true),
    logout:()=>request('logout',{})};
})();

(() => {
  'use strict';
  const pages = {
    overview:['运营总览','gauge'], users:['用户管理','users'],
    logins:['登录记录','clock'], audit:['操作审计','shield']
  };
  const labels = {kick:'强制下线',ban:'封禁账号',unban:'解除封禁'};
  const impacts = {
    kick:'将立即退出该用户的所有网页登录会话。',
    ban:'将退出所有网页登录会话，并暂停该用户的登录。',
    unban:'将恢复登录权限。用户需要重新登录。'
  };
  const esc = v => String(v ?? '—').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const icon = key => window.AIYC.icon(key,18);
  const stamp = v => v ? new Date(v).toLocaleString('zh-CN',{hour12:false,timeZone:'Asia/Shanghai'}) : '—';
  const tag = (title,kind='') => `<span class="ad-status ad-${kind}">${esc(title)}</span>`;
  const status = u => u.banned ? tag('已封禁','red') : tag('正常','good');
  const role = u => u.admin ? tag(u.adminRole==='operator'?'运营管理员':'超级管理员') : '普通用户';
  const wrap = v => `<div class="ad-text">${esc(v)}</div>`;
  const formats = {
    users:['账号与昵称|身份|状态|最近登录|注册时间|操作', u => [
      wrap(u.email)+'<small>'+esc(u.nickname || '未设置昵称')+'</small>',role(u),status(u),stamp(u.lastLogin),
      stamp(u.created),`<button data-detail="${esc(u.id)}">查看详情</button>`]],
    logins:['时间|账号|事件|来源 IP|客户端', l => [stamp(l.at),wrap(l.email),l.event==='register'?'注册':'登录',esc(l.ip),wrap(l.agent)]],
    audit:['时间|操作人|操作|目标账号|原因|来源 IP', a => [stamp(a.at),wrap(a.actor),tag(labels[a.action] || a.action),wrap(a.email),wrap(a.reason),esc(a.ip)]]
  };

  function table(view, rows) {
    if (!rows.length) return '<div class="ad-empty">暂无匹配记录</div>';
    const [heads,format] = formats[view];
    return `<div class="ad-scroll"><table><thead><tr>${heads.split('|').map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(r=>`<tr>${format(r).map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }

  function overview({stats:s,trend}) {
    const metrics = [
      ['users','注册用户',s.users,`今日新增 ${s.today} 人`],['logins','近 7 日活跃用户',s.active,`已封禁 ${s.banned} 人`],
    ];
    const max = Math.max(1,...trend.map(t=>t.registrations));
    return `<div class="ad-metrics">${metrics.map(([key,title,n,desc])=>`
      <section class="ad-box ad-pad"><div class="ad-row"><button data-view="${key}">${title}</button>${icon(pages[key][1])}</div>
      <strong>${n}</strong>${desc}</section>`).join('')}</div>
        <section class="ad-box ad-pad"><div class="ad-row"><h2>新增用户趋势</h2><span class="ad-note">近 ${trend.length} 天 · 人</span></div>
          <div class="ad-columns">${trend.map(d=>`<div>${d.registrations}<i style="height:${d.registrations/max*70}%"></i>${esc(d.day.slice(5))}</div>`).join('')}</div>
      </section>`;
  }

  window.renderAdmin = async (root,user) => {
    if (!user?.isAdmin) { root.textContent='无管理权限'; return; }
    const operator=user.adminRole==='operator';
    const visiblePages=Object.entries(pages).filter(([key])=>!operator||['users','logins'].includes(key));
    root.innerHTML = `<div class="ad10"><div class="ad-side">
      <div class="ad-brand"><img src="assets/star-mark.svg" alt="">智算云创</div>
      <nav aria-label="运营管理">${visiblePages.map(([key,[title,glyph]])=>`<button data-view="${key}">${icon(glyph)}${title}</button>`).join('')}</nav>
      <a href="#/account/profile">${icon('arrowLeft')}个人中心</a></div>
      <div class="ad-main"><div class="ad-top"><b>平台管理后台</b><div class="ad-tools">${tag(operator?'运营管理员':'超级管理员')}${esc(user.username)}</div></div>
        <div class="ad-wrap"><div class="ad-row"><h1></h1><button data-refresh class="ad-btn">${icon('refresh')}刷新</button></div>
        <div class="ad-note">北京时间 · 用户与登录数据来自账号系统</div>
        <div role="status"></div><div data-content></div></div></div>
      <dialog aria-labelledby="ad-title"></dialog></div>`;
    const shell = root.querySelector('.ad10');
    const dialog = shell.querySelector('dialog'), box = shell.querySelector('[data-content]'), note = shell.querySelector('[role=status]');
    let view=visiblePages[0][0],page=1,q='',serial=0,profile,busy=false;
    async function request(path,params) {
      const res=await fetch('/account-api/'+path,{method:'POST',credentials:'same-origin',cache:'no-store',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({...params,userId:user.id}),signal:AbortSignal.timeout(15000)});
      const result=await res.json();
      if (!res.ok) {
        if ([401,403].includes(res.status) && shell.isConnected) {
          dialog.close();
          shell.innerHTML='<div class="ad-main ad-pad" style="grid-column:1/-1">管理会话已失效或没有权限。 <a href="#/account/profile">返回个人中心</a></div>';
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
          ['最近登录',stamp(u.lastLogin)],['有效会话',u.sessions]
        ];
        dialog.innerHTML=title('用户详情')+`<dl class="ad-pad">${fields.map(([key,val])=>`<dt>${key}</dt><dd>${val}</dd>`).join('')}</dl>
          ${u.admin || u.id===user.id ? '<div class="ad-pad ad-note">管理员账号受保护</div>' :
            `<div class="ad-foot">${(u.banned?['unban']:['kick','ban']).map(action=>`<button class="${action==='ban'?'ad-danger':'ad-btn'}" data-action="${action}">${labels[action]}</button>`).join('')}</div>`}
          ${['logins'].filter(k=>Array.isArray(data[k])).map(k=>`<details><summary class="ad-pad">近期${pages[k][0]}</summary>${table(k,data[k])}</details>`).join('')}`;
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
