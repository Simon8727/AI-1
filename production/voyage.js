/* 首页 · 星际漫游。背景片段与文字同行，播放器、业务入口和粒子画布固定在视口。 */
(function (A) {
  'use strict';
  const scenes = [
    { key:'stars', title:'浩瀚星空', line:'穿过星门，开启一场探索 AI 的星际之旅。', next:'开启探索' },
    { key:'clouds', title:'穿越云层', line:'在云端汇聚算力，为模型训练搭建起点。', next:'进入AI数字世界' },
    { key:'network', title:'数字世界', line:'欢迎来到AI数字世界，让数字世界的数据在世界各地算力节点间流动。', next:'探索AI算力核心' },
    { key:'core', title:'AI 算力核心', line:'从模型训练到实时推理，按需选择 GPU 算力。', next:'了解 GPU 算力', href:'#/gpu' },
    { key:'mind', title:'大模型与智能体', line:'将企业知识接入大模型，搭建客服智能体。', next:'探索大模型', href:'#/models' }
  ];
  const icons = {
    sound:'<path d="M3 9h4l5-4v14l-5-4H3zM15.7 8.8a5 5 0 0 1 0 6.4M18.5 5.6a9 9 0 0 1 0 12.8"/>',
    muted:'<path d="M3 9h4l5-4v14l-5-4H3zM16.5 10l4.5 4.5m0-4.5-4.5 4.5"/>',
    expand:'<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>',
    shrink:'<path d="M4 9h5V4m6 0v5h5M9 20v-5H4m16 0h-5v5"/>',
    up:'<path d="m5 15 7-7 7 7"/>',
    down:'<path d="m5 9 7 7 7-7"/>',
    fall:'<path d="M12 3v17m-7-7 7 7 7-7"/>',
    pause:'<path stroke-linecap="round" stroke-width="3.4" d="M8 5v14m8-14v14"/>',
    play:'<path fill="currentColor" d="m6 4 13 8-13 8z"/>',
    star:'<path stroke="none" fill="currentColor" d="M12 0C13.6 9.6 14.4 10.4 24 12 14.4 13.6 13.6 14.4 12 24 10.4 14.4 9.6 13.6 0 12 9.6 10.4 10.4 9.6 12 0Z"/>'
  };
  const icon = name => icons[name] ?
    '<svg viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="1.65" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>' : A.icon(name,20);
  const number = value => String(value).padStart(2,'0');
  const control = (id, title, glyph) => '<button id="'+id+'" title="'+title+'" aria-label="'+title+'">'+icon(glyph)+'</button>';
  const asset = (i, vertical) => 'assets/voyage/'+scenes[i].key+(vertical?'-v':'');
  const media = '(max-aspect-ratio: 9/10)';
  function slide(scene,i) {
    const target=scene.href ? 'a href="'+scene.href+'"' : 'button data-next';
    const description=scene.key==='network' ? scene.line.replace('，','，<br>') : scene.line;
    const second=scene.key==='mind' ? '<a class="v-primary" href="#/agents">智能体开发'+icon('arrowUpRight')+'</a>' :
      '<button class="v-secondary" data-about>关于我们'+icon('arrowUpRight')+'</button>';
    return '<section class="v-scene" aria-label="'+scene.title+'" '+(i?'inert':'')+'>'+
      '<div class="v-art" aria-hidden="true"><picture><source media="'+media+'" srcset="'+asset(i,true)+'.webp">'+
      '<img draggable="false" alt="" fetchpriority="'+(i?'low':'high')+'" src="'+asset(i,false)+'.webp"></picture>'+
      '<video loop muted playsinline webkit-playsinline disablepictureinpicture preload="none" tabindex="-1"></video></div>'+
      '<div class="v-copy"><div class="v-chapter">'+icon('star')+'<span>星际漫游</span><i></i><b>'+number(i+1)+'</b><em>/</em>'+number(scenes.length)+'</div>'+
      '<h1 tabindex="-1">'+scene.title+'</h1><p>'+description+'</p>'+
      '<div class="v-actions"><'+target+' class="v-primary">'+scene.next+icon(scene.href?'arrowUpRight':'fall')+(scene.href?'</a>':'</button>')+second+'</div>'+
      '</div></section>';
  }
  A.voyagePage = function(core,mark) {
    const dots=scenes.map((s,i)=>'<button class="v-dot" data-jump="'+i+'" aria-label="第 '+(i+1)+' 幕，'+s.title+'"><span>'+s.title+'</span></button>').join('');
    const services=core.map(b=>'<a class="home-tone-'+b.tone+'" href="'+b.href+'">'+mark(b)+'<span>'+b.name.replace('AI','AI ')+'</span></a>').join('');
    const html='<div class="voyage" role="region" aria-label="星际漫游，使用上下方向键或滑动切换短片">'+
      '<div class="v-scenes">'+scenes.map(slide).join('')+'</div>'+
      '<nav class="v-rail" aria-label="章节导航">'+control('v-prev','上一幕','up')+'<div>'+dots+'</div>'+control('v-next','下一幕','down')+'</nav>'+
      '<div class="v-dock"><nav class="v-services" aria-label="核心业务">'+services+'</nav>'+
      '<button id="v-hint" aria-label="下一幕">'+icon('mouse')+'<span>滚动探索</span></button>'+
      '<div class="v-player" role="group" aria-label="视频播放控制">'+control('v-play','暂停视频','pause')+
      '<span class="v-clock">00:00</span><input type="range" min="0" max="1000" value="0" step="1" aria-label="当前短片进度"><span class="v-duration">00:00</span>'+
      '<button id="v-sequence" aria-pressed="false" title="自动连播五幕"><span>连播</span></button>'+
      control('v-music','开启音乐','muted')+control('v-expand','全屏','expand')+control('v-more','关于我们','more')+'</div></div>'+
      '<span class="v-sr" role="status" aria-live="polite"></span><canvas id="fx" aria-hidden="true"></canvas>'+
      '<audio loop preload="none" src="assets/voyage/orbit.mp3"></audio></div>';
    return {html,title:'星际漫游', mount};
  };
  function mount(root) {
    const $ = selector=>root.querySelector(selector);
    const deck=$('.voyage'), slides=Array.from(root.querySelectorAll('.v-scene'));
    const films=slides.map(s=>s.querySelector('video'));
    const dots=Array.from(root.querySelectorAll('.v-dot'));
    const mediaQuery=matchMedia(media), reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const cleanup=new AbortController(), signal=cleanup.signal;
    const on=(node,type,handler,options={})=>node.addEventListener(type,handler,{...options,signal});
    const audio=$('audio'), seek=$('.v-player input'), play=$('#v-play'), music=$('#v-music'), hint=$('#v-hint');
    const player=$('.v-player');
    const clamp=i=>Math.max(0,Math.min(i,slides.length-1));
    let current=clamp(Number(history.state?.voyage)||0);
    let paused=reduced.matches || A.Store.state.ui.heroMotionPaused===true, sound=false;
    let frame=0, wheelAt=-1000, wheelSum=0, lockedUntil=0, animation=0;
    let drag=null, swallow=false, cinema=false, sequence=false;
    const blocked=()=>root.inert || document.hidden || signal.aborted;
    // 五幕共用一条控制栏。保留布局和 Tab 顺序，隐藏时不拦截点击和滑动。
    let playerTimer=0;
    function hidePlayer() {
      clearTimeout(playerTimer);
      player.classList.remove('is-visible');
      if(player.contains(document.activeElement)) document.activeElement.blur();
    }
    function showPlayer() {
      player.classList.add('is-visible');
      clearTimeout(playerTimer);
      playerTimer=setTimeout(()=>{
        if(!player.querySelector(':focus-visible') && !player.matches(':active')) hidePlayer();
      },3000);
    }
    on(player,'focusin',showPlayer);
    on(player,'focusout',()=>{if(player.classList.contains('is-visible'))showPlayer();});
    // 触屏会在 pointerup 后合成 mousedown，进度条此时就会跳转，比 click 更早。
    on(player,'mousedown',e=>{if(swallow)e.preventDefault();},{capture:true});
    on(player,'click',showPlayer);
    on(player,'input',showPlayer);
    on(deck,'pointermove',e=>{
      if(e.pointerType!=='mouse' || e.buttons || drag || blocked() || e.clientY<innerHeight*.7)return;
      if(e.clientY>=player.getBoundingClientRect().top-12 && !e.target.closest('.v-services,#v-hint'))showPlayer();
    },{passive:true});
    const format=s=>'00:'+number(Math.floor(s||0));
    function label(el,text,glyph) {
      el.setAttribute('aria-label',text);
      el.title=text;
      el.innerHTML=icon(glyph);
    }
    let lastClock='';
    function clock() {
      const v=films[current];
      const length=v.duration || (current?6:8);
      const fraction=(v.currentTime||0)/length;
      seek.value=Math.round(fraction*1000);
      seek.style.setProperty('--fill',fraction*100+'%');
      const position=format(v.currentTime)+' / '+format(length);
      if(lastClock!==position){
        lastClock=position;
        seek.setAttribute('aria-valuetext',position);
        $('.v-clock').textContent=format(v.currentTime);
        $('.v-duration').textContent=format(length);
      }
    }
    function follow() {
      cancelAnimationFrame(frame);
      clock();
      if(!films[current].paused && !blocked()) frame=requestAnimationFrame(follow);
    }
    const cdn='https://static.zjyccloud.com/';
    let useCdn=['zjyccloud.com','www.zjyccloud.com'].includes(location.hostname);
    function fallback(v,i) {
      if(signal.aborted || !v.getAttribute('src')?.startsWith(cdn)) return false;
      useCdn=false;
      source(i,v.preload);
      if(i===current) sync();
      return true;
    }
    function source(i,preload) {
      const v=films[i];
      if(!v) return;
      const local=asset(i,mediaQuery.matches)+'.mp4';
      const url=useCdn ? cdn+local.split('/').pop() : local;
      if(v.getAttribute('src')===url) return;
      v.classList.remove('loaded');
      v.muted=true;
      v.preload=preload;
      v.src=url;
    }
    function soundtrack() {
      label(music,sound?'关闭音乐':'开启音乐',sound?'sound':'muted');
      music.setAttribute('aria-pressed',String(sound));
      if(!sound || paused || blocked()) { audio.pause(); return; }
      audio.play().catch(err=>{
        if(err.name==='AbortError'||blocked()) return;
        sound=false; soundtrack(); A.toast('音乐暂时无法播放',true);
      });
    }
    function sync() {
      const i=current, v=films[i];
      films.forEach((item,j)=>{ if(j!==i || paused || blocked()) item.pause(); });
      source(i,paused?'metadata':'auto');
      label(play,paused?'播放视频':'暂停视频',paused?'play':'pause');
      follow();
      soundtrack();
      if(paused||blocked()) return;
      const requested=v.src;
      v.play().catch(err=>{
        if(signal.aborted || current!==i || err.name==='AbortError') return;
        if(v.src!==requested || (v.error && fallback(v,i))) return;
        paused=true;
        sync();
      });

    }
    function toggle() {
      paused=!paused;
      A.Store.state.ui.heroMotionPaused=paused;
      A.Store.save();
      sync();
    }
    on($('#v-sequence'),'click',()=>{
      sequence=!sequence;
      films.forEach(v=>{v.loop=!sequence;});
      $('#v-sequence').setAttribute('aria-pressed',String(sequence));
      $('#v-sequence').title=sequence?'关闭连播，循环当前短片':'自动连播五幕';
      if(sequence && paused)toggle();
      A.toast(sequence?'已开启五幕连播':'循环播放当前短片');
    });
    films.forEach((v,i)=>{
      on(v,'loadeddata',()=>v.classList.add('loaded'));
      on(v,'ended',()=>{
        if(!sequence || blocked() || paused || current!==i)return;
        if(drag){ v.currentTime=0; sync(); return; }
        forward();
      });
      on(v,'playing',()=>{ if(current===i && !blocked() && !paused) follow(); else v.pause(); });
      on(v,'error',()=>{
        v.classList.remove('loaded');
        if(v.error && fallback(v,i)) return;
        if(current===i && !signal.aborted) A.toast('视频未能加载，当前显示静态画面');
      });
    });
    function position(offset,immediate=false) {
      deck.classList.toggle('instant',immediate || reduced.matches);
      slides.forEach((s,i)=>{
        const d=Math.min(1,Math.max(-1,i-current+offset));
        s.style.transform='translate3d(0,'+d*100+'%,0)';
        s.querySelector('.v-art').style.transform='scale('+(1+Math.abs(d)*.13)+')';
        s.querySelector('.v-copy').style.opacity=String(Math.max(0,1-Math.abs(d)*1.6));
      });
    }
    function go(to,initial=false) {
      const old=current, next=clamp(to);
      const refocus=slides[old].contains(document.activeElement);
      current=next;
      drag=null;
      if(old!==current || initial) {
        hidePlayer();
        deck.dataset.chapter=String(current+1);
        if(sequence && films[current].readyState>0)films[current].currentTime=0;
        slides.forEach((s,i)=>{ s.inert=i!==current; });
        dots.forEach((d,i)=>d.setAttribute('aria-current',i===current?'step':'false'));
        $('#v-prev').disabled=current===0;
        const last=current===slides.length-1;
        label($('#v-next'),last?'返回第一幕':'下一幕',last?'refresh':'down');
        hint.innerHTML=icon(last?'refresh':'mouse')+'<span>'+(last?'重新探索':'滚动探索')+'</span>';
        hint.setAttribute('aria-label',last?'返回第一幕':'下一幕');
        $('.v-sr').textContent='第 '+(current+1)+' 幕，'+scenes[current].title;
        if(!initial) {
          // 离线文件预览器可能禁止写入浏览记录，仍可继续切换短片。
          try {history.replaceState({...history.state,voyage:current},'');} catch (_) {}
        }
        if(refocus) slides[current].querySelector('h1').focus({preventScroll:true});
        sync();
      }
      // 跨章跳转时只让出发幕和目标幕入场，防止中间片段重叠。
      if(Math.abs(old-current)>1 && !initial) {
        deck.classList.add('instant');
        slides.forEach((s,i)=>{
          if(i!==old) s.style.transform='translate3d(0,'+(i<current?-100:i>current?100:Math.sign(current-old)*100)+'%,0)';
        });
        void deck.offsetHeight;
      }
      position(0,initial);
      if(initial) { void deck.offsetHeight; deck.classList.remove('instant'); }
      cancelAnimationFrame(animation);
      animation=requestAnimationFrame(()=>{if(!drag)deck.classList.remove('instant');});
    }
    function forward(){ go((current+1)%slides.length); }
    function wheel(e) {
      if(e.ctrlKey || blocked() || e.target.closest('.mobile-nav') || Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
      e.preventDefault();
      const now=performance.now(), gap=now-wheelAt;
      wheelAt=now;
      if(gap>150 || Math.sign(e.deltaY)!==Math.sign(wheelSum))wheelSum=0;
      if(now<lockedUntil)return;
      wheelSum+=e.deltaY*(e.deltaMode?26:1);
      if(Math.abs(wheelSum)<24)return;
      go(current+Math.sign(wheelSum));
      lockedUntil=now+460; wheelSum=0;
    }
    on(root,'wheel',wheel,{passive:false});
    on(document,'keydown',e=>{
      if(blocked() || e.altKey || e.ctrlKey || e.metaKey || e.target.closest('input,textarea,select,[contenteditable=true]'))return;
      if(e.key==='Escape') {
        if(cinema)setCinema(false);
        else if($('.mobile-nav.open'))$('.menu-toggle').click();
        return;
      }
      if($('.mobile-nav.open'))return;
      const step={ArrowUp:current-1,ArrowDown:current+1,PageUp:current-1,PageDown:current+1,Home:0,End:slides.length-1}[e.key];
      if(step!==undefined){ e.preventDefault(); if(!e.repeat)go(step); }
      if(e.code==='Space'&&!e.target.closest('button,a')) { e.preventDefault(); if(!e.repeat)toggle(); }
    });
    // 在整页被动观察指针。轻点穿透到原控件，纵向拖动达到阈值后才翻幕。
    const capture={passive:true,capture:true};
    on(root,'pointerdown',e=>{
      swallow=false;
      if(!e.isPrimary || e.button!==0 || blocked() || e.target.closest('input,.mobile-nav') || (window.visualViewport?.scale||1)>1.01)return;
      drag={x:e.clientX,y:e.clientY,id:e.pointerId,time:performance.now(),moving:false};
    },capture);
    on(window,'pointermove',e=>{
      if(!drag||drag.id!==e.pointerId)return;
      const dy=e.clientY-drag.y, dx=e.clientX-drag.x;
      if(Math.hypot(dx,dy)>10)swallow=true;
      if(!drag.moving && (Math.abs(dy)<10 || Math.abs(dx)>Math.abs(dy)*.85))return;
      drag.moving=true;
      if(!reduced.matches) {
        const amount=Math.max(-.94,Math.min(.94,dy/deck.clientHeight));
        position((amount>0 && current===0 || amount<0 && current===slides.length-1)?0:amount,true);
      }
    },capture);
    function finish(e) {
      if(player.classList.contains('is-visible'))showPlayer();
      if(!drag || drag.id!==e.pointerId)return;
      const dy=e.clientY-drag.y, dx=e.clientX-drag.x;
      const fast=performance.now()-drag.time<300;
      const move=Math.abs(dy)>(fast?33:Math.min(112,deck.clientHeight*.14)) && Math.abs(dy)>Math.abs(dx);
      if(Math.hypot(dx,dy)>10)swallow=true;
      if(move || drag.moving) {
        swallow=true;
        go(current-(move && e.type==='pointerup'?Math.sign(dy):0));
      } else if(!swallow && e.type==='pointerup' && e.pointerType!=='mouse' &&
                deck.contains(e.target) && !e.target.closest('button,a,input,.v-player')) {
        // 轻点只切换控制栏。拦住浏览器随后合成的点击，避免误按刚出现的按钮。
        swallow=true;
        if(player.classList.contains('is-visible'))hidePlayer();
        else showPlayer();
      }
      drag=null;
    }
    on(window,'pointerup',finish,capture);
    on(window,'pointercancel',finish,capture);
    on(window,'blur',()=>{hidePlayer();if(drag)go(current);});
    on(root,'dragstart',e=>e.preventDefault());
    on(root,'click',e=>{
      if(swallow && e.detail){ swallow=false; e.preventDefault(); e.stopPropagation(); return; }
      if(e.target.closest('a[href="#/"]') && !e.metaKey && !e.ctrlKey) {
        e.preventDefault(); e.stopPropagation(); go(0);
        if($('.mobile-nav.open'))$('.menu-toggle').click();
      }
    },{capture:true});
    on(deck,'click',e=>{
      const jump=e.target.closest('[data-jump]');
      if(jump)go(Number(jump.dataset.jump));
      if(e.target.closest('[data-next],#v-next,#v-hint'))forward();
      if(e.target.closest('#v-prev'))go(current-1);
    });
    on(play,'click',toggle);
    on(music,'click',()=>{sound=!sound; if(sound && paused)toggle(); else soundtrack();});
    on(seek,'input',()=>{
      const v=films[current];
      if(v.duration) { v.currentTime=v.duration*seek.value/1000; clock(); }
    });
    function setCinema(flag) {
      cinema=flag;
      root.classList.toggle('cinema',flag);
      label($('#v-expand'),flag?'退出全屏':'全屏',flag?'shrink':'expand');
    }
    on($('#v-expand'),'click',async()=>{
      if(fullActive()) { await document.exitFullscreen(); return; }
      if(cinema) { setCinema(false); return; }
      if(document.fullscreenEnabled) {
        try { await document.documentElement.requestFullscreen(); return; } catch(_) {}
      }
      setCinema(true);
    });
    function fullActive(){return !!document.fullscreenElement;}
    on(document,'fullscreenchange',()=>setCinema(fullActive()));
    on($('#v-more'),'click',()=>{
    location.hash='#/about';
    });
    on(root,'click',e=>{if(e.target.closest('[data-about]'))location.hash='#/about'});
    on(document,'visibilitychange',sync);
    on(window,'pagehide',()=>{ hidePlayer(); films.forEach(v=>v.pause()); audio.pause(); });
    on(window,'pageshow',sync);
    on(mediaQuery,'change',()=>{
      films.forEach(v=>{v.pause();v.classList.remove('loaded');v.removeAttribute('src');v.load();});
      go(current); sync();
    });
    on(reduced,'change',()=>{ paused=reduced.matches||!!A.Store.state.ui.heroMotionPaused; sync(); });
    const monitor=new MutationObserver(sync);
    monitor.observe(root,{attributes:true,attributeFilter:['inert']});
    A.mountStarfield(root,signal);
    go(current,true);
    return ()=>{
      clearTimeout(playerTimer);
      cleanup.abort();
      monitor.disconnect();
      cancelAnimationFrame(frame); cancelAnimationFrame(animation);
      [...films,audio].forEach(v=>{ v.pause(); v.removeAttribute('src'); v.load(); });
      root.classList.remove('cinema');
      if(fullActive())document.exitFullscreen().catch(()=>{});
    };
  }
})(window.AIYC);
