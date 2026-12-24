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
    mark: 'business-mark-applications.webp', tone: 'orange'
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
const descriptions=['根据模型规模、显存需求和任务周期，选择用于训练、推理或渲染的 GPU 算力。','将语言、视觉和检索能力接入现有系统，让模型读懂企业资料并协助日常研发。','结合企业知识库与业务流程定制智能体，部署 AI 企业应用。'];
CORE.forEach((b,i)=>b.desc=descriptions[i]);
enterprise.desc='把文档问答、会议纪要、写作与表格整理融入日常办公。';
about.desc=company+'运营智算云创AICloud，为企业提供从 GPU 算力、模型接入到智能体开发与应用部署的服务。';
function header(page){
 const links=menu.map(p=>'<a class="nav-link'+(p===page||page===enterprise&&p===CORE[2]?' active':'')+'" href="'+p.href+'"'+(p===page?' aria-current="page"':'')+'>'+p.name+'</a>').join('');
 return '<header class="topbar"><div class="topbar-inner"><a class="brand" href="#/"><span class="brand-mark">'+A.logoMark(20)+'</span><span><span class="brand-name">智算云创<b>AICloud</b></span><span class="brand-sub" style="display:block">AI资源与服务综合门户</span></span></a><nav class="nav" aria-label="主导航">'+links+'</nav><div class="top-actions">'+(page===home?'<button type="button" class="theme-toggle"></button>':'')+'<div class="account-links"></div></div><button class="menu-toggle" aria-label="导航菜单" aria-controls="mobile-nav" aria-expanded="false">'+A.icon('menu',19)+'</button></div><nav class="mobile-nav" id="mobile-nav" aria-label="移动导航">'+links+'</nav></header>';
}
function applyTheme(btn){
 document.documentElement.dataset.theme=dark?'dark':'light';
 document.querySelector('meta[name="theme-color"]').content=dark?'#03091c':'#f3f9ff';
 if(!btn)return;
 btn.title=dark?'切换日间模式':'切换夜间模式';
 btn.setAttribute('aria-label',btn.title);
 btn.innerHTML=A.icon(dark?'sun':'moon',17);
}
function cards(b){
 const pool=b===about?CORE.map(p=>[p.name,p.desc,p.href]):items.filter(t=>t[0]===(b===enterprise?'enterprise':b.category)).map(t=>t.slice(1));
 if(b===CORE[2])pool.unshift([enterprise.name,enterprise.desc,enterprise.href]);
 return pool.map(([name,desc,href],i)=>{
 const tag=href?'a':'article';
 return '<'+tag+' class="pub-card"'+(href?' href="'+href+'"':'')+'><small>0'+(i+1)+'</small><h2>'+name+(href?' '+A.icon('arrowUpRight',19):'')+'</h2><p>'+desc+'</p></'+tag+'>';
 }).join('');
}
const partnerOffers=[
 ['RTX 4090','24 GB','图像生成、模型微调',6,198],
 ['RTX 5090','32 GB','多模态推理、视频生成',2,328],
 ['A100','80 GB','大模型训练与推理',0,680]
];
function partnerMarket(){
 return `<section class="container partner" aria-labelledby="partner-title">
  <div class="partner-head"><div><small>AI 算力 / GPU 租赁</small><h1 id="partner-title">伴行算力 <span>资源演示</span></h1>
   <p>以下为模拟库存与单卡时价。实际可租机型、价格及下单以伴行官网为准。</p></div>
   <a class="partner-go" href="https://buddygpu.com/" target="_blank" rel="noopener noreferrer">前往伴行算力 ${A.icon('arrowUpRight',18)}</a>
  </div>
  <div class="partner-demo"><div><strong>模拟注册码 <code>DEMO-10</code></strong><p>仅在本页试算九折价格，不能在伴行官网兑换。</p></div>
   <button type="button" aria-pressed="false">试算优惠</button></div>
  <div class="partner-grid" aria-live="polite">${partnerOffers.map(([name,memory,usage,count,cents])=>`
   <article><div><small>NVIDIA · ${memory}</small><span class="${count?'stock':''}">${count?'可租 '+count+' 张':'暂时售罄'}</span></div>
   <h2>${name}</h2><p>${usage}</p>
   <div class="partner-price"><strong>¥${(cents/100).toFixed(2)}</strong><small>/ 卡时</small></div></article>`).join('')}</div>
  <p class="partner-note">跳转后需使用伴行账号登录。本站不会向伴行传递你的登录信息或模拟注册码。</p>
 </section>`;
}
function bindPartner(){
 const button=app.querySelector('.partner-demo button');
 button.onclick=()=>{
  const enabled=button.getAttribute('aria-pressed')!=='true';
  button.setAttribute('aria-pressed',String(enabled));
  button.textContent=enabled?'恢复原价':'试算优惠';
  app.querySelectorAll('.partner-price').forEach((el,i)=>{
   const cents=partnerOffers[i][4];
   el.querySelector('strong').textContent='¥'+((enabled?Math.round(cents*0.9):cents)/100).toFixed(2);
   el.querySelector('small').textContent=enabled?'/ 卡时 · 模拟九折':'/ 卡时';
  });
 };
}
function detail(b){
 if(b===CORE[0])return partnerMarket();
 const back=b===enterprise?CORE[2]:home;
 return '<section class="section pub-detail"><div class="container"><div class="detail-hero home-tone-'+b.tone+'">'+businessMark(b)+'<div class="grow"><a class="pub-back" href="'+back.href+'">← '+back.name+'</a><h1>'+b.name+'</h1><p>'+b.desc+'</p></div></div><div class="pub-grid">'+cards(b)+'</div></div></section><footer class="pub-end">'+company+'</footer>';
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
 const path=location.hash.slice(1).split('?')[0];
 const account=Object.hasOwn(accountPages,path);
 const page=account ? {name:accountPages[path]} : [...menu,enterprise].find(p=>p.href===location.hash)||home;
 const isHome=page===home;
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
 if(page===CORE[0])bindPartner();
 const tools=app.querySelector('.account-links');
 const guest='<a href="#/login">登录</a><a class="join" href="#/register">注册</a>';
 tools.innerHTML=guest;
 if(window.AccountUI){
   AccountUI.session().then(user=>{
     if(!user)return;
     tools.innerHTML=(user.isAdmin?'<a href="#/admin">管理后台</a>':'')+'<button type="button" class="join">退出登录</button>';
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
 if(isHome){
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
applyTheme();
window.addEventListener('hashchange',render);render();
})(window.AIYC);
