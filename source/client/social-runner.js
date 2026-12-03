/* Offline, single-player orchard runner. The host owns navigation and calls dispose when leaving. */
(() => {
  'use strict';
  const opening=[
    [6,0,'fruit'],[10,0,'fruit'],[14,0,'fruit'],[24,0,'hurdle'],[31,0,'fruit'],
    [41,0,'arch'],[48,0,'fruit'],[53,-1,'fruit'],[58,-1,'fruit'],[61,0,'basket']
  ];
  const keys={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'jump',KeyW:'jump',Space:'jump',ArrowDown:'slide',KeyS:'slide'};
  const summaries={hurdle:'碰到了木栏',arch:'碰到了低枝架',basket:'碰到了果筐'};
  const jumpTime=.91,slideTime=.87;
  function element(tag,className,text){
    const el=document.createElement(tag);el.className=className;if(text)el.textContent=text;return el;
  }
  function button(className,text,label,action){
    const el=element('button',className,text);el.type='button';el.setAttribute('aria-label',label);el.addEventListener('click',action);return el;
  }
  function mount({node,accountId,back}){
    if(!node||!window.LycheeRunnerArt)throw Error('跑酷场景暂时未能打开');
    const art=window.LycheeRunnerArt,key='lychee.runner.v1.'+(accountId||'guest');
    let best=0,sound=false;
    try{best=Math.max(0,Math.floor(Number(localStorage.getItem(key+'.best'))||0));sound=localStorage.getItem(key+'.sound')==='on';}catch{/* Private mode can play without persistence. */}
    const frame=element('section','lr-game');frame.tabIndex=0;frame.setAttribute('aria-label','荔枝跑酷游戏区');
    const canvas=element('canvas','lr-canvas');canvas.setAttribute('aria-label','逐渐靠近的三条果园小道');const ctx=canvas.getContext('2d');
    const panel=element('div','lr-panel'),sheet=element('div','lr-sheet'),bar=element('div','lr-hud'),stats=element('div','lr-stats');
    const meters=element('b','lr-distance','0'),fruit=element('b','lr-fruit-count','0');
    function metric(icon,value,unit,name){
      const block=element('span','lr-metric');block.setAttribute('aria-label',name);
      const pic=element('i','lr-icon lr-icon-'+icon);pic.setAttribute('aria-hidden','true');
      block.append(pic,value);if(unit)block.append(element('small','',unit));return block;
    }
    stats.append(metric('flag',meters,'米','已跑距离'),metric('fruit',fruit,'','收集荔枝'));
    const controls=element('div','lr-controls');
    const audioButton=button('lr-round','♫','开启声音',()=>{sound=!sound;try{localStorage.setItem(key+'.sound',sound?'on':'off');}catch{}updateSound();if(sound)tone('fruit');});
    const pauseButton=button('lr-round lr-pause','Ⅱ','暂停',()=>{if(mode==='running')pause();else if(mode==='paused')resume();});
    controls.append(audioButton,pauseButton);bar.append(stats,controls);
    panel.append(sheet);frame.append(canvas,bar,panel);node.replaceChildren(frame);
    const status=element('span','lr-status');status.setAttribute('role','status');frame.append(status);
    let mode='ready',distance=0,count=0,lane=0,displayLane=0,jumpLeft=0,slideLeft=0,time=0,glow=0,wave=0,nextWave=78,items=[],raf=0,last=0,pointer=null,audio,disposed=false;
    const listeners=[];
    function listen(el,event,fn,params){el.addEventListener(event,fn,params);listeners.push(()=>el.removeEventListener(event,fn,params));}
    function updateSound(){audioButton.setAttribute('aria-label',sound?'关闭声音':'开启声音');audioButton.setAttribute('aria-pressed',String(sound));}
    function tone(kind){
      if(!sound)return;
      try{
        const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;
        if(!audio)audio=new Audio();if(audio.state==='suspended')audio.resume().catch(()=>{});
        const freq=kind==='fruit'?[698,932]:kind==='crash'?[138,87]:kind==='jump'?[290,415]:[235,190];
        const osc=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime;
        osc.type=kind==='crash'?'triangle':'sine';osc.frequency.setValueAtTime(freq[0],t);osc.frequency.exponentialRampToValueAtTime(freq[1],t+.095);
        gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(.085,t+.012);gain.gain.exponentialRampToValueAtTime(.0001,t+.14);
        osc.connect(gain);gain.connect(audio.destination);osc.start(t);osc.stop(t+.15);osc.onended=()=>{osc.disconnect();gain.disconnect();};
      }catch{/* Sound is optional when a browser restricts audio. */}
    }
    function record(){
      const result=Math.floor(distance);if(result<=best)return;
      best=result;try{best=Math.max(best,Number(localStorage.getItem(key+'.best'))||0);localStorage.setItem(key+'.best',String(best));}catch{}
    }
    function setMode(value){
      mode=value;frame.dataset.phase=value;panel.hidden=value==='running';pauseButton.hidden=!['running','paused'].includes(value);
      pauseButton.textContent=value==='paused'?'▷':'Ⅱ';pauseButton.setAttribute('aria-label',value==='paused'?'继续跑':'暂停');
    }
    const scroll=node.closest('.s8-scroll');
    function resizeCanvas(){
      if(scroll){
        const inset=node.getBoundingClientRect().top-scroll.getBoundingClientRect().top+scroll.scrollTop;
        const available=Math.max(1,scroll.clientHeight-inset-5);
        const fit=Math.floor(available*.6)+'px';
        if(frame.style.getPropertyValue('--lr-fit')!==fit)frame.style.setProperty('--lr-fit',fit);
      }
      const r=canvas.getBoundingClientRect();if(!r.width||!r.height)return;
      const scale=Math.min(window.devicePixelRatio||1,2);
      const w=Math.round(r.width*scale),h=Math.round(r.height*scale);
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      paint();
    }
    function paint(){
      ctx.setTransform(canvas.width/art.width,0,0,canvas.height/art.height,0,0);
      const jump=jumpLeft>0?Math.sin(Math.PI*jumpLeft/jumpTime):0;
      art.draw(ctx,{distance,lane:displayLane,jump,slide:Math.min(1,slideLeft*12),objects:items,time,glow});
    }
    function updateHud(){const n=String(Math.floor(distance));if(meters.textContent!==n)meters.textContent=n;if(fruit.textContent!==String(count))fruit.textContent=String(count);}
    function showSheet(title,summary,primary,fn){
      sheet.replaceChildren();const heading=element('h2','lr-title',title);
      const line=element('p','lr-summary',summary);
      sheet.append(heading,line,button('lr-primary',primary,primary,fn));
      if(mode==='paused')sheet.append(button('lr-link','重新开始','重新开始',start));
      if(mode==='over'&&typeof back==='function')sheet.append(button('lr-link','返回工具箱','返回工具箱',back));
      sheet.append(element('small','lr-record','最远纪录　'+best+' 米'));
    }
    const buttons=element('div','lr-guide');
    for(const [sign,text] of [['↔','换道'],['↑','跳过木栏'],['↓','滑过枝架']]){
      const action=element('span','');action.append(element('b','',sign),document.createTextNode(text));buttons.append(action);
    }
    function ready(){
      setMode('ready');showSheet('荔枝跑酷','滑动屏幕或按方向键，沿途收集荔枝。','开始奔跑',start);
      sheet.querySelector('.lr-primary').before(buttons);
    }
    function seed(){items=opening.map(([at,lane,type])=>({at,lane,type}));wave=0;nextWave=78;}
    function addWave(){
      const a=Math.floor(Math.random()*3)-1,free=[-1,0,1].filter(l=>l!==a),safe=free[Math.floor(Math.random()*2)];
      const obstacle=['hurdle','basket','arch'][wave%3];
      for(const offset of [-8,-4])items.push({at:nextWave+offset,lane:safe,type:'fruit'});
      items.push({at:nextWave,lane:a,type:obstacle});
      if(wave%3===2)items.push({at:nextWave,lane:free.find(l=>l!==safe),type:obstacle==='arch'?'hurdle':'arch'});
      items.push({at:nextWave+3,lane:safe,type:'fruit'});nextWave+=20+Math.random()*7;wave++;
    }
    function start(){
      if(mode==='paused')record();
      distance=count=time=glow=lane=displayLane=jumpLeft=slideLeft=0;seed();setMode('running');last=0;pointer=null;updateHud();status.textContent='已出发';
      frame.focus({preventScroll:true});cancelAnimationFrame(raf);raf=requestAnimationFrame(loop);
    }
    function pause(){
      if(mode!=='running')return;
      cancelAnimationFrame(raf);last=0;pointer=null;setMode('paused');showSheet('歇一会儿','已跑 '+Math.floor(distance)+' 米，收获 '+count+' 颗荔枝。','继续奔跑',resume);
      status.textContent='游戏已暂停';paint();
    }
    function resume(){
      if(mode!=='paused'||document.hidden)return;setMode('running');last=0;frame.focus({preventScroll:true});raf=requestAnimationFrame(loop);
    }
    function finish(type){
      record();setMode('over');tone('crash');showSheet(summaries[type],'本次跑了 '+Math.floor(distance)+' 米，收获 '+count+' 颗荔枝。','再跑一次',start);
      status.textContent='本轮结束，'+summaries[type];
    }
    function step(dt){
      const previous=distance;distance+=dt*(8+Math.min(7.8,distance*.012));time+=dt;
      displayLane+=(lane-displayLane)*(1-Math.exp(-dt*17));jumpLeft=Math.max(0,jumpLeft-dt);slideLeft=Math.max(0,slideLeft-dt);glow=Math.max(0,glow-dt*3.6);
      while(nextWave-distance<90)addWave();
      while(items.length&&items[0].at<distance-4)items.shift();
      for(const it of items){
        if(it.at<=previous||it.at>distance||Math.abs(it.lane-displayLane)>.47)continue;
        if(it.type==='fruit'){it.collected=true;count++;glow=1;tone('fruit');continue;}
        if(it.type==='hurdle'&&jumpLeft>0&&Math.sin(Math.PI*jumpLeft/jumpTime)>.32)continue;
        if(it.type==='arch'&&slideLeft>.035)continue;
        finish(it.type);break;
      }
    }
    function loop(now){
      if(mode!=='running'||disposed)return;
      if(last&&now-last>1500){pause();return;}
      let dt=last?Math.min((now-last)/1000,.12):0;last=now;
      while(dt>.00001&&mode==='running'){const t=Math.min(dt,1/60);step(t);dt-=t;}
      updateHud();paint();if(mode==='running')raf=requestAnimationFrame(loop);
    }
    function act(action){
      if(mode!=='running')return;
      if(action==='left'||action==='right')lane=Math.max(-1,Math.min(1,lane+(action==='left'?-1:1)));
      if(action==='jump'&&jumpLeft===0){slideLeft=0;jumpLeft=jumpTime;tone('jump');}
      if(action==='slide'&&slideLeft===0){jumpLeft=0;slideLeft=slideTime;tone('slide');}
    }
    function swipe(dx,dy){
      if(Math.max(Math.abs(dx),Math.abs(dy))<Math.max(14,frame.clientWidth*.045))return;
      act(Math.abs(dx)>Math.abs(dy)?dx>0?'right':'left':dy<0?'jump':'slide');
    }
    if('PointerEvent' in window){
      listen(canvas,'pointerdown',e=>{if(mode!=='running'||!e.isPrimary)return;pointer={x:e.clientX,y:e.clientY,id:e.pointerId};canvas.setPointerCapture(e.pointerId);});
      listen(canvas,'pointerup',e=>{if(pointer&&pointer.id===e.pointerId){swipe(e.clientX-pointer.x,e.clientY-pointer.y);pointer=null;}});
      listen(canvas,'pointercancel',()=>{pointer=null;});
    }else{
      listen(canvas,'touchstart',e=>{if(mode==='running'&&e.touches.length===1){const t=e.touches[0];pointer={id:t.identifier,x:t.clientX,y:t.clientY};}},{passive:true});
      listen(canvas,'touchend',e=>{const t=Array.from(e.changedTouches).find(t=>t.identifier===pointer?.id);if(t&&pointer)swipe(t.clientX-pointer.x,t.clientY-pointer.y);pointer=null;},{passive:true});
      listen(canvas,'touchcancel',()=>{pointer=null;},{passive:true});
    }
    listen(frame,'keydown',e=>{
      if(e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
      if(e.code==='Escape'||e.code==='KeyP'){if(mode==='running'){e.preventDefault();pause();}else if(mode==='paused'){e.preventDefault();resume();}return;}
      if(mode==='running'&&keys[e.code]&&!(e.code==='Space'&&e.target.tagName==='BUTTON')){e.preventDefault();act(keys[e.code]);}
    });
    listen(document,'visibilitychange',()=>{if(document.hidden)pause();});listen(document,'freeze',pause);
    listen(window,'pagehide',pause);listen(window,'blur',pause);
    listen(window,'resize',resizeCanvas);
    const resize=typeof ResizeObserver==='function'?new ResizeObserver(resizeCanvas):null;resize?.observe(canvas);if(scroll)resize?.observe(scroll);
    seed();updateSound();ready();resizeCanvas();
    return ()=>{if(disposed)return;disposed=true;if(mode==='running'||mode==='paused')record();cancelAnimationFrame(raf);listeners.forEach(fn=>fn());resize?.disconnect();audio?.close().catch(()=>{});frame.remove();};
  }
  window.LycheeRunner=Object.freeze({mount});
})();
