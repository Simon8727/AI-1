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
        if (err.status===409 || err.status===404) {
          try { state = await loadWorkspace(user); if (action!=='create') renderList(); } catch {}
        }
        report(page,err.message);
      } finally { busy=false; page.inert=false; }
    }
    const initialNode = new URLSearchParams(location.hash.split('?')[1]).get('node');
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

      page.innerHTML = `<section class="gm-filters" aria-label="筛选主机">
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
              <div class="gc-tabs">${['基础镜像','社区镜像'].map((v,i)=>`<button type="button" data-group="${i}" aria-pressed="${!i}">${v}</button>`).join('')}</div>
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
            <small>时长仅用于估算，不会自动关机。模拟实例不扣费。</small>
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
      function chooseGroup(group) {
        const families = group ? ['ComfyUI','LLaMA-Factory'] : ['PyTorch','Ubuntu'];
        form.querySelectorAll('[data-group]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.group===group)));
        form.querySelector('.gc-images').innerHTML = families.map((v,i)=>`<label>
          <input name="family" type="radio" value="${v}" ${i?'':'checked'}>
          <span>${icon(group?'spark':'cube')}<strong>${v}</strong><small>${descriptions[v]}</small></span></label>`).join('');
        versions(families[0]);
      }
      function update() {
        const n = +fields.count.value, disk = +fields.disk.value;
        const cents = Math.round(rate*100)*n;
        const cpu = `${cores*n} 核 · ${memory*n} GB 内存`;
        for (const el of fields.count) el.disabled = +el.value > free(id);
        form.querySelector('#gc-free').textContent = `空闲 ${free(id)} 张`;
        form.querySelector('#gc-spec').textContent = `${host.cpu} · ${cpu}`;
        const [family,version] = environments[+fields.image.value];
        form.querySelector('dl').innerHTML = [
          ['主机',region+' · '+host.code],['GPU',gpu+' × '+n],['CPU / 内存',cpu],
          ['运行镜像',family],['环境',version],['数据盘',disk+' GB']
        ].map(([label,value])=>`<div><dt>${label}</dt><dd>${value}</dd></div>`).join('');
        form.querySelector('.gc-rate').textContent = `¥${rate.toFixed(2)} × ${n} 卡 = ¥${(cents/100).toFixed(2)} / 小时`;
        form.querySelector('.gc-total strong').textContent = fields.hours.validity.valid
          ? '¥'+(cents*fields.hours.valueAsNumber/100).toFixed(2) : '—';
        submit.disabled = n > free(id);
      }
      chooseGroup(0);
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
        await save('create',{node:id,count:+fields.count.value,image:+fields.image.value,disk:+fields.disk.value,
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
