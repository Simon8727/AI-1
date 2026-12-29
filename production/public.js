(function(A){

  const CORE = [
    { category: 'c_02', name: 'AI算力', href: '#/gpu', mark: 'orbit-compute.svg', tone: 'compute',
       },
    { category: 'c_01', name: 'AI大模型', href: '#/models', mark: 'orbit-model.svg', tone: 'model',
       },
    { category: 'c_03', name: 'AI智能体开发', href: '#/agents', mark: 'orbit-agent.svg', tone: 'agent',
       }
  ];
  const ENTERPRISE_APPLICATIONS = {
    category: 'c_03', track: 'enterprise', name: 'AI企业应用', path: '/agents/enterprise-applications',
    mark: 'orbit-agent.svg', tone: 'orange'
  };

  function isEnterpriseApplication(service) {
    return service.category_id === ENTERPRISE_APPLICATIONS.category && service.track === ENTERPRISE_APPLICATIONS.track;
  }

  function businessMark(business) {
    return '<span class="home-service-icon"><img src="assets/' + business.mark + '" width="384" height="384" alt="" draggable="false" decoding="async"></span>';
  }

const items=[["c_01", "通用对话大模型 API", "面向问答、写作、摘要与知识助手场景的通用对话模型服务。"], ["c_01", "多模态视觉理解服务", "图像识别、文档解析、图表理解与视觉问答，支持图片与文件输入。"], ["c_01", "代码生成与研发辅助", "代码补全、单测生成、代码审查与研发知识问答，支持 IDE 插件接入。"], ["c_01", "向量化与检索增强服务", "文本向量化、知识库构建与 RAG 检索接口，供企业知识助手调用。"], ["c_02", "GPU 容器算力", "为模型训练、推理与渲染任务配置 GPU、运行镜像和存储空间。"], ["c_02", "专属算力资源池", "为企业预留独占 GPU 资源，支持固定租期、专属网络与运维保障。"], ["c_03", "企业知识助手定制开发", "基于企业文档与业务系统构建问答、检索与流程助手，含需求梳理到交付验收。"], ["c_03", "业务流程智能体开发", "面向工单、审核、报表、客服等流程的智能体开发与系统集成。"], ["enterprise", "AI文档处理与问答", "在授权资料范围内检索、问答、提取关键字段与汇总长文，适用于企业制度、产品资料与项目文档。"], ["enterprise", "企业办公 AI 应用套件", "按团队开通办公写作、会议纪要与表格整理等应用，并提供成员使用配置与上手指导。"], ["c_03", "企业智能体方案咨询", "AI 场景盘点、智能体技术路线规划、投入产出评估与分阶段落地建议。"], ["c_03", "智能体私有化部署与运维", "智能体与大模型的私有化部署、数据隔离、权限体系与持续运维。"]] ;

const app=document.querySelector('#app');
const enterprise=ENTERPRISE_APPLICATIONS;
enterprise.href='#'+enterprise.path;
const about={name:'关于我们',href:'#/about',mark:'star-mark.svg',tone:'compute'};
const home={name:'首页',href:'#/'};
const menu=[home,...CORE,about];
const company='智建云（江西）信息科技有限公司';
let unmount,dark=true;
try{dark=localStorage.getItem('aiyc-night')!=='no'}catch{}
const descriptions=['按任务类型、显存和预算选择显卡，前往伴行算力租用训练、推理或渲染资源。','将语言、视觉和检索能力接入现有系统，让模型读懂企业资料并协助日常研发。','结合企业知识库与业务流程定制智能体，部署 AI 企业应用。'];
CORE.forEach((b,i)=>b.desc=descriptions[i]);
enterprise.desc='把文档问答、会议纪要、写作与表格整理融入日常办公。';
about.desc=company+'运营智算云创AICloud，为企业提供从 GPU 算力、模型接入到智能体开发与应用部署的服务。';
function header(page){
 const links=menu.map(p=>'<a class="nav-link'+(p===page||page===enterprise&&p===CORE[2]?' active':'')+'" href="'+p.href+'"'+(p===page?' aria-current="page"':'')+'>'+p.name+'</a>').join('');
 return '<header class="topbar"><div class="topbar-inner"><a class="brand" href="#/"><span class="brand-mark">'+A.logoMark(20)+'</span><span><span class="brand-name">智算云创<b>AICloud</b></span><span class="brand-sub" style="display:block">AI资源与服务综合门户</span></span></a><nav class="nav" aria-label="主导航">'+links+'</nav><div class="top-actions">'+(page!==home?'<button type="button" class="theme-toggle"></button>':'')+'<div class="account-links"></div></div><button class="menu-toggle" aria-label="导航菜单" aria-controls="mobile-nav" aria-expanded="false">'+A.icon('menu',19)+'</button></div><nav class="mobile-nav" id="mobile-nav" aria-label="移动导航">'+links+'</nav></header>';
}
function applyTheme(btn,night=dark){
 document.documentElement.dataset.theme=night?'dark':'light';
 document.querySelector('meta[name="theme-color"]').content=night?'#03091c':'#f3f9ff';
 if(!btn)return;
 btn.title=dark?'切换日间模式':'切换夜间模式';
 btn.setAttribute('aria-label',btn.title);
 btn.innerHTML=A.icon(dark?'sun':'moon',17);
}
function cards(b){
 const pool=b===about?CORE.map(p=>[p.name,p.desc,p.href]):items.filter(t=>t[0]===(b===enterprise?'enterprise':b.category)).map(t=>t.slice(1));
 const icons=b===CORE[1]?['message','image','code','database']:
   b===CORE[2]?['book','route','target','server']:['cpu','layers','bot'];
 return pool.map(([name,desc,href],i)=>{
 const tag=href?'a':'article';
 return `<${tag} class="pub-card"${href?' href="'+href+'"':''}>
   <div class="pub-symbol">${A.icon(icons[i],23)}</div>
   <div><h2>${name}${href?A.icon('arrowUpRight',18):''}</h2><p>${desc}</p></div>
  </${tag}>`;
 }).join('');
}
const partnerOffers=[
 ['RTX 4090','24 GB','图像生成、模型微调',6,198],
 ['RTX 5090','32 GB','多模态推理、视频生成',2,328],
 ['A100','80 GB','大模型训练与推理',0,680]
];
function partnerMarket(){
 return `<section class="partner" aria-label="智算云创 × 伴行算力">
  <section class="partner-demo" aria-labelledby="invite-title">
   <div class="partner-row">
    <h2 id="invite-title"><i>${A.icon('users',19)}</i>邀请计划</h2>
    <span class="demo-label">奖励模拟 · 不可兑换</span>
   </div>
   <div class="partner-access" aria-live="polite">
    <p>登录后获取个人邀请码和专属分享链接，查看已邀请人数并试算租赁优惠。</p>
    <div class="partner-guest"><a class="partner-go" href="#/register">注册并获取邀请码</a><a href="#/login">已有账号，去登录</a></div>
   </div>
  </section>
  <div class="partner-row partner-list">
   <h2>GPU 资源 <small>模拟库存与价格</small></h2>
   <div class="partner-preview"></div>
  </div>
  <div class="partner-grid" aria-live="polite">${partnerOffers.map(([name,memory,usage,count,cents])=>`
   <article><div><small>${A.icon('cpu',17)} NVIDIA · ${memory}</small><span class="${count?'stock':''}">${count?'可租 '+count+' 张':'暂时售罄'}</span></div>
   <h3>${name}</h3><p>${usage}</p>
   <div class="partner-price"><strong>¥${(cents/100).toFixed(2)}</strong><small>/ 卡时</small></div></article>`).join('')}</div>
  <p class="partner-note">租赁、付款和实例管理在伴行官网完成，实时库存和成交价格以伴行官网为准。</p>
 </section>`;
}
async function bindPartner(panel,user){
 const access=panel.querySelector('.partner-access');
 let result;
 try{result=await AccountUI.partner()}
 catch(err){
  if(panel.isConnected)A.toast(err.message);
  return;
 }
 if(!panel.isConnected || result.user.id!==user.id)return;
 const {inviteCode,channelCode,invited,referred}=result.partner;
 access.innerHTML=`
  <div class="partner-rewards">
   <div><small>${A.icon('users',16)}已邀请注册</small><strong><b>${invited}</b> 人</strong></div>
   <div><small>${A.icon('wallet',16)}模拟注册奖励</small><strong>赠送 <b>20 元</b> 算力金</strong></div>
   <div><small>${A.icon('trend',16)}模拟首充奖励</small><strong>额外赠送 <b>8%</b></strong></div>
   <div><small>${A.icon('tag',16)}模拟租赁优惠</small><strong>单卡时价 <b>九折</b></strong></div>
  </div>
  <div class="partner-actions">
   <div class="partner-code"><small>我的邀请码</small><code></code><button type="button" data-copy="code" aria-label="复制邀请码" title="复制邀请码">${A.icon('copy',17)}</button></div>
   <div class="partner-url"><input readonly aria-label="本站邀请注册链接"><button type="button" data-copy="link" aria-label="复制邀请链接" title="复制邀请链接">${A.icon('copy',17)}</button></div>
   <button type="button" class="partner-go">前往伴行官网 ${A.icon('arrowRight',17)}</button>
  </div>
  <p>好友用此链接在智算云创注册后计入邀请人数。奖励仅供模拟，不能在伴行兑换。</p>
  <p>我的渠道识别码 <code class="partner-channel"></code> · 点击前往伴行时，本站会记录账号、次数和最近时间，不向伴行传递个人信息。</p>`;
 panel.querySelector('.partner-code code').textContent=inviteCode;
 panel.querySelector('.partner-channel').textContent=channelCode;
 const go=panel.querySelector('.partner-go');
 go.onclick=async()=>{
  if(go.disabled)return;
  go.disabled=true;
  try{
   await AccountUI.partnerClick(channelCode);
   if(panel.isConnected)location.assign('https://buddygpu.com/');
  }catch(err){
   go.disabled=false;
   if(err.status===401 || err.status===409)render();
   A.toast(err.message);
  }
 };
 const field=panel.querySelector('input');
 field.value=location.origin+location.pathname+'#/register?ref='+encodeURIComponent(inviteCode);
 field.onclick=()=>field.select();
 panel.querySelectorAll('[data-copy]').forEach(btn=>{
  btn.onclick=async()=>{
   const link=btn.dataset.copy==='link';
   try{
    await navigator.clipboard.writeText(link?field.value:inviteCode);
    A.toast(link?'邀请注册链接已复制':'邀请码已复制');
   }catch{
    if(link)field.select();
    else window.getSelection().selectAllChildren(panel.querySelector('code'));
    A.toast('已选中，请手动复制');
   }
  };
 });
 app.querySelector('.partner-preview').innerHTML='<button type="button" class="partner-toggle" aria-pressed="false">试算九折</button>';
 const toggle=app.querySelector('.partner-toggle');
 function pricePreview(enabled){
  toggle.setAttribute('aria-pressed',String(enabled));
  toggle.textContent=enabled?'恢复原价':'试算九折';
  app.querySelectorAll('.partner-price').forEach((el,i)=>{
   const cents=partnerOffers[i][4];
   el.querySelector('strong').textContent='¥'+((enabled?Math.round(cents*0.9):cents)/100).toFixed(2);
   el.querySelector('small').textContent=enabled?'/ 卡时 · 模拟九折':'/ 卡时';
  });
 }
 toggle.onclick=()=>pricePreview(toggle.getAttribute('aria-pressed')!=='true');
 if(referred)pricePreview(true);
}
function detail(b){
 const back=b===enterprise?CORE[2]:home;
 const content=b===CORE[0]?partnerMarket():`<div class="pub-grid">${cards(b)}</div>`;
 return `<section class="container pub-detail">
   <div class="pub-hero${b===CORE[0]?" pub-hero--gpu":""}">
    <div class="pub-intro"><a class="pub-back" href="${back.href}">${A.icon('arrowLeft',15)}${back.name}</a>
     <h1>${b.name}</h1><p>${b.desc}</p>
    </div>
    <div class="pub-orbit" aria-hidden="true">${businessMark(b)}</div>
   </div>
   ${content}
   ${b===CORE[2]?`<a class="pub-more" href="${enterprise.href}">查看企业应用 ${A.icon('arrowRight',16)}</a>`:''}
  </section><footer class="pub-end">${company}</footer>`;
}
const accountPages = {
 '/admin':'运营管理后台',
 '/console/agent':'Agent 算力接入', '/console/keys':'API Key 管理',
 '/login':'登录', '/register':'注册', '/reset':'找回密码', '/console':'用户控制台', '/console/create':'算力市场',
 '/console/instances':'我的实例', '/console/security':'账号安全', '/console/profile':'个人资料', '/console/preferences':'通知设置',
 '/console/images':'镜像中心', '/console/storage':'存储管理', '/console/billing':'费用中心', '/console/messages':'消息中心'
};
function render(){
 if(unmount)unmount();
 if(app.classList.contains('is-home'))document.querySelector('#toast-root').classList.remove('visible');
 const path=location.hash.slice(1).split('?')[0];
 const account=Object.hasOwn(accountPages,path);
 const page=account ? {name:accountPages[path]} : [...menu,enterprise].find(p=>p.href==="#"+path)||home;
 const isHome=page===home;
 applyTheme(null,isHome || dark);
 const view=account?{html:''}:isHome?A.voyagePage(CORE,businessMark):{html:detail(page)};
 if(account && (path==='/admin' || path.startsWith('/console'))){
   unmount=null;
   app.dataset.layout='workspace';
   app.classList.remove('is-home');
   app.innerHTML='<main></main>';
   const root=app.querySelector('main');
   document.title=page.name+' · 智算云创AICloud';
   window.scrollTo(0,0);
   AccountUI.mount(root,path).catch(()=>{root.textContent='控制台暂时不可用，请刷新重试。'});
   return;
 }
 app.dataset.layout='portal';app.classList.toggle('is-home',isHome);
 app.innerHTML=header(page)+'<main>'+view.html+'</main>';
 const panel=app.querySelector('.partner-demo');
 const tools=app.querySelector('.account-links');
 const guest='<a href="#/login"'+(path==='/login'?' aria-current="page"':'')+'>登录</a><a class="join" href="#/register"'+(path==='/register'?' aria-current="page"':'')+'>注册</a>';
 tools.innerHTML=guest;
 if(window.AccountUI){
   AccountUI.session().then(user=>{
     if(!user || !tools.isConnected)return;
     if(panel)bindPartner(panel,user);
     tools.innerHTML=(user.isAdmin?'<a href="#/admin">管理后台</a>':'')+
       '<a href="#/console/security" aria-label="账号安全" title="账号安全">'+A.icon('shield',18)+'<span>账号安全</span></a>'+
       '<button type="button" class="join">退出登录</button>';
     const exit=tools.querySelector('button');
     exit.onclick=async()=>{
       exit.disabled=true;
       try{await AccountUI.logout();render()}
       catch{exit.disabled=false;A.toast('退出失败，请重试')}
     };
   }).catch(()=>{});
 }
 if(account){
   const main=app.querySelector('main');
   const failed=()=>{main.textContent='账户服务暂时不可用，请刷新重试。'};
   if(window.AccountUI) Promise.resolve(AccountUI.mount(main,path)).catch(failed);
   else failed();
 }
 if(!isHome){
   const btn=app.querySelector('.theme-toggle');
   applyTheme(btn);
   btn.onclick=()=>{
     dark=!dark;
     applyTheme(btn);
     try{localStorage.setItem('aiyc-night',dark?'yes':'no')}catch{}
   };
 }

 const nav=document.querySelector('#mobile-nav'),toggle=app.querySelector('.menu-toggle');
 toggle.onclick=()=>toggle.setAttribute('aria-expanded',String(nav.classList.toggle('open')));
 nav.onclick=()=>{if(nav.classList.contains('open'))toggle.click()};
 unmount=view.mount?view.mount(app):null;
 document.title=(isHome?'智算云创AICloud · AI聚合云创平台':page.name+' · 智算云创AICloud');
 window.scrollTo(0,0);
}
window.addEventListener('pageshow',event=>{if(event.persisted)render()});
window.addEventListener('hashchange',render);render();
})(window.AIYC);
