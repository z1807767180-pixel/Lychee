(() => {
  'use strict';

  const assetRoot='/client/painter-assets/';
  const sceneUrl=(mode)=>{
    const url=new URL(location.href);url.searchParams.set('painter',mode);
    history.replaceState(history.state,'',url);
  };
  const backingWait=4980;
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const editable=round=>round&&['drawing','retry'].includes(round.stage);
  const captions={caught:'抓到了！',revealed:'真身揭晓',escaped:'这回让它溜走了'};
  function readLocal(key){
    try{return JSON.parse(localStorage.getItem(key));}catch{return null;}
  }
  function writeLocal(key,value){
    try{if(value==null)localStorage.removeItem(key);else localStorage.setItem(key,JSON.stringify(value));}catch{}
  }
  function makeAudio(account) {
    const key='lychee.painter.sound.'+account;
    const sources={
      check:'/client/painter-assets/check.wav',
      caught:'/client/painter-assets/caught.wav',
      hint:'/client/painter-assets/hint.wav',
      escaped:'/client/painter-assets/escaped.wav'
    };
    let enabled=readLocal(key)!==false,context,active,token=0;
    const clips=new Map();
    function stop(){
      token++;
      if(active){try{active.stop();}catch{}active=null;}
    }
    function unlock(){
      if(!enabled)return;
      const Player=window.AudioContext||window.webkitAudioContext;
      if(!Player)return;
      try{
        context=context||new Player();
        if(context.state!=='running')void context.resume().catch(()=>{});
        for(const [kind,src] of Object.entries(sources)){
          if(clips.has(kind))continue;
          const ready=fetch(src).then(r=>{if(!r.ok)throw Error('audio');return r.arrayBuffer();})
            .then(bytes=>new Promise((resolve,reject)=>context.decodeAudioData(bytes,resolve,reject)))
            .catch(()=>{clips.delete(kind);return null;});
          clips.set(kind,ready);
        }
      }catch{}
    }
    function play(kind,offset=0){
      stop();
      if(!enabled||document.hidden||!context||!clips.has(kind))return;
      const id=token;
      void clips.get(kind).then(buffer=>{
        if(!buffer||!enabled||id!==token||document.hidden||offset>=buffer.duration)return;
        try{
          const cue=context.createBufferSource();cue.buffer=buffer;cue.connect(context.destination);
          active=cue;cue.onended=()=>{if(active===cue)active=null;};cue.start(0,offset);
        }catch{}
      });
    }
    return {unlock,play,stop,get enabled(){return enabled;},toggle(){
      enabled=!enabled;writeLocal(key,enabled);
      if(enabled)unlock();else stop();
    },close(){stop();if(context)void context.close().catch(()=>{});}};
  }

  function mount(ui,account){
    const {h,main,back}=ui, boardTools=window.LycheePainterBoard;
    // A tap immediately after a long drawing gesture can lose the synthesized
    // click. Keep the same tap behavior as the drawing controls.
    function btn(label,press,className){
      const button=ui.btn(label,press,className);
      let initial=null;
      button.addEventListener('touchstart',e=>{initial=e.touches.length===1?e.touches[0]:null;},{passive:true});
      button.addEventListener('touchcancel',()=>{initial=null;});
      button.addEventListener('touchend',e=>{
        const first=initial,last=e.changedTouches[0];initial=null;
        if(button.disabled||!first||!last||first.identifier!==last.identifier||e.touches.length||!e.cancelable)return;
        if(Math.hypot(last.clientX-first.clientX,last.clientY-first.clientY)>9||
          !button.contains(document.elementFromPoint(last.clientX,last.clientY)))return;
        e.preventDefault();button.click();
      },{passive:false});
      return button;
    }
    const root=h('article',null,'painter'), audio=makeAudio(account);
    main.append(root);
    const key='lychee.painter.unsaved.'+account;
    let pending=readLocal(key), sequence=0, timer, saveInFlight, board, submitButton, guide,
      state={round:null,rev:0},active=true,locked=false,checkToken=0,checkStarted=0,warning='',status;
    const checkedBody=()=>({...pending?.fields,round:state.round?.id,rev:state.rev});

    async function request(query={},body){
      const url='/api/v8/painter?'+new URLSearchParams({...query,accountId:account});
      const json=body&&JSON.stringify(body);
      const response=await fetch(url,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',
        headers:body?{'content-type':'application/json'}:undefined,body:json,keepalive:!!json&&json.length<58000,
        signal:window.lycheeTimeoutSignal(22000)});
      const result=await response.json();
      if(!response.ok){
        if(response.status===401){location.reload();return null;}
        const e=Error(result.error||(response.status===409?'这局已在另一页面更新，请重新打开画室。':'暂时连不上画室，请重试。'));
        if(response.status===409)e.latest=result;
        throw e;
      }
      return result;
    }
    function note(text){
      warning=text||'';
      if(status)status.textContent=warning;
    }
    function flag(){
      if(!board||!editable(state.round))return;
      pending={stamp:++sequence,round:state.round.id,rev:state.rev,fields:{draft:boardTools.snapshot(board),
        clue:state.round.clue,seen:state.round.seen,guideDone:!state.round.guide}};
      writeLocal(key,pending);
      clearTimeout(timer);
      timer=setTimeout(()=>void saveDraft().catch(error=>note(error.message)),350);
    }
    async function saveDraft(){
      if(saveInFlight)return saveInFlight;
      if(!pending||pending.round!==state.round?.id||!editable(state.round))return;
      const sent=pending;
      saveInFlight=request({}, {...checkedBody(),op:'save'}).then(next=>{
        if(!next)return;
        const current=state.round;
        state=next;
        if(pending?.stamp===sent.stamp){pending=null;writeLocal(key,null);}
        else if(pending){pending.rev=next.rev;writeLocal(key,pending);}
        if(current&&next.round?.id===current.id&&pending){
          next.round.clue=pending.fields.clue;next.round.seen=pending.fields.seen;
          next.round.guide=!pending.fields.guideDone;
        }
        note('');
      }).catch(error=>{
        if(error.latest){
          state=error.latest;
          pending=null;writeLocal(key,null);
          if(active)void displayRound();
        }
        throw error;
      }).finally(()=>{saveInFlight=null;});
      return saveInFlight;
    }
    async function flushDraft(){
      clearTimeout(timer);
      while(pending&&editable(state.round))await saveDraft();
    }
    function chooseClue(index){
      if(!editable(state.round))return;
      state.round.clue=(index+3)%3;
      state.round.seen=Array.from(new Set([...state.round.seen,state.round.clue]));
      dismissGuide();flag();
    }
    function dismissGuide(){
      if(!state.round?.guide)return;
      state.round.guide=false;if(guide)guide.remove();
    }
    function sound(){
      const b=btn(audio.enabled?'声音开':'声音关',()=>{
        audio.toggle();
        b.textContent=audio.enabled?'声音开':'声音关';
        b.setAttribute('aria-pressed',String(audio.enabled));
        if(audio.enabled&&checkStarted)audio.play('check',(performance.now()-checkStarted)/1000);
      },'painter-sound');
      b.setAttribute('aria-pressed',String(audio.enabled));return b;
    }
    async function openHome(){
      audio.stop();checkToken++;checkStarted=0;sceneUrl('1');
      const hero=h('section',null,'painter-home');
      const top=h('div',null,'painter-home-top');
      const text=h('div',null,'painter-home-copy');
      top.append(btn('‹ 一起玩',back,'painter-back'),sound());
      text.append(h('h1','荔枝小画家'),h('p','听三条线索，画出你想象的模样。'));
      const footer=h('div',null,'painter-home-actions');
      footer.append(btn(state.round?'继续作画':'开始作画',()=>run(start),'painter-primary'),
        btn('我的画册',()=>void gallery().catch(e=>note(e.message)),'painter-quiet'));
      const attribution=h('a','声音来源','painter-credits');
      attribution.href='/client/painter-assets/sound-credits.txt';attribution.target='_blank';attribution.rel='noopener';
      footer.append(attribution);
      hero.append(top,text,footer);install(hero);
    }
    function install(...items){
      const activePlay=items.some(item=>item.matches('.painter-workspace,.painter-check,.painter-hint'));
      ui.gameActive?.(activePlay);
      root.replaceChildren(...items);
      if(!activePlay){
        const actions=root.querySelector('.painter-home-top,.painter-top-actions');
        if(actions)ui.attachInbox?.(actions);
      }
      status=h('p',warning,'painter-status');status.setAttribute('role','status');root.append(status);
    }
    function top(label,onBack,action=null){
      const header=h('header',null,'painter-top');
      const exit=btn('‹',onBack,'painter-back');exit.setAttribute('aria-label','返回');
      header.append(exit,h('h1',label));
      const tail=h('div',null,'painter-top-actions');tail.append(sound());
      if(action)tail.append(action);header.append(tail);return header;
    }
    function source(clue,index,select){
      const card=h('section',null,'painter-clue');
      const header=h('div',null,'painter-clue-head');
      const avatar=h('img');avatar.alt='';avatar.src=assetRoot+clue.witness+'.webp';
      header.append(avatar,h('b',clue.label));
      if(select){
        const switcher=h('div',null,'painter-clue-switch');
        const prev=btn('‹',()=>select(index-1)),next=btn('›',()=>select(index+1));
        prev.setAttribute('aria-label','上一条线索');next.setAttribute('aria-label','下一条线索');
        switcher.append(prev,h('span',(index+1)+' / 3'),next);header.append(switcher);
      }
      card.append(header,h('p',clue.line));return card;
    }
    function picture(src,label,cls=''){
      const box=h('figure',null,'painter-picture '+cls),img=h('img');
      img.alt=label;img.src=src;
      box.append(h('figcaption',label),img);return box;
    }
    async function leaveDrawing(){
      board?.finish?.();
      void saveDraft().catch(()=>{});
      await openHome();
    }
    async function painting(r){
      if(board?.round!==r.id){
        const draft=pending?.round===r.id&&pending.rev===state.rev?pending.fields.draft:r.draft;
        board=await boardTools.restore(draft);
        board.round=r.id;
      }
      if(!active)return;
      submitButton=btn('交画',()=>{audio.unlock();void run(submit);},'painter-primary painter-submit');
      submitButton.disabled=!boardTools.hasInk(board);
      const workspace=h('section',null,'painter-workspace');
      const heading=h('div',null,'painter-paper-heading');
      heading.append(h('b',r.stage==='retry'?'在原画上补画':'你的画纸'),
        btn('换一案',()=>run(async()=>{
          if(boardTools.hasInk(board)&&!confirm('换案会放弃这张未交完的画。要换一案吗？'))return;
          await nextCase();
        }),'painter-quiet'));
      const boardArea=h('div',null,'painter-board-area');
      const mat=boardTools.paper(board,()=>{
        dismissGuide();
        submitButton.disabled=!boardTools.hasInk(board);flag();
      });
      if(r.guide){
        guide=h('p','先看一条线索，就可以动笔。','painter-guide');mat.append(guide);
      }
      boardArea.append(heading,mat);
      const aside=h('aside',null,'painter-aside'),current=h('div');
      let supplementary=r.stage==='retry';
      const clues=()=>{
        const today=state.round;
        const card=supplementary?source(today.hint,0,null):
          source(today.clues[today.clue],today.clue,index=>{chooseClue(index);clues();});
        if(r.stage==='retry'){
          card.append(btn(supplementary?'回看原线索':'再看补充提示',()=>{
            supplementary=!supplementary;clues();
          },'painter-clue-toggle'));
        }
        current.replaceChildren(card);
      };
      // The first visible clue is counted when the player actually enters the painting view.
      if(!r.seen.includes(r.clue)){r.seen=[...r.seen,r.clue];flag();}
      clues();aside.append(current);
      aside.append(boardTools.toolbar(board));
      if(r.ai)aside.append(h('p','这案交画时会把画稿发给AI 识图服务核对。','painter-small'));
      workspace.append(boardArea,aside);
      install(top(r.title,()=>void leaveDrawing(),submitButton),workspace);
      if(r.retryNotice)note(r.retryNotice);
    }
    function checking(r,preview=null){
      const content=h('section',null,'painter-check');
      const subtitle=h('p','正在把你的画和线索放在一起看。');
      content.append(h('h2','正在核对…'),subtitle,picture(preview||r.drawing,'你刚交的画'));
      install(top(r.title,()=>void openHome()),content);
    }
    function hint(r){
      const content=h('section',null,'painter-hint');
      const actions=h('div',null,'painter-actions');
      actions.append(btn('在原画上补一次',()=>run(async()=>{await change('retry');await displayRound();}),'painter-primary'),
        btn('直接看答案',()=>run(async()=>{audio.stop();await change('reveal');await displayRound();}),'painter-quiet'));
      content.append(h('h2','还差一点'),picture(r.drawing,'你的画','painter-first-picture'),source(r.hint,0,null),actions);
      install(top(r.title,()=>void openHome()),content);
    }
    function result(r,past=false){
      const content=h('section',null,'painter-result'),pair=h('div',null,'painter-compare');
      content.append(h('h2',captions[r.outcome]),h('p','原来是'+r.target.name,'painter-solution'));
      pair.append(picture(r.drawing,'你的画'),picture(r.target.src,'真身'));
      const actions=h('div',null,'painter-actions');
      if(past)actions.append(btn('回到画册',()=>void gallery().catch(e=>note(e.message)),'painter-quiet'));
      else actions.append(btn('画下一案',()=>run(nextCase),'painter-primary'),
        btn('回到画室',()=>void openHome(),'painter-quiet'));
      content.append(pair,h('p',r.comment,'painter-judgement'),h('p',r.target.story,'painter-story'),actions);
      const goBack=past?()=>void gallery().catch(e=>note(e.message)):()=>void openHome();
      install(top(r.title,goBack),content);
    }
    async function gallery(){
      const section=h('section',null,'painter-gallery');
      install(top('我的画册',()=>void openHome()),section);
      const list=h('div',null,'painter-gallery-list');section.append(list);
      async function page(cursor){
        const view=await request({view:'gallery',...(cursor?{before:cursor}:{})});
        if(!view||!list.isConnected)return;
        if(!cursor&&!view.items.length)list.append(h('p','完成一案后，你的画会留在这里。'));
        for(const r of view.items){
          const card=btn('',()=>void request({view:'result',round:r.id}).then(found=>{if(list.isConnected)result(found,true);}).catch(e=>note(e.message)));
          const img=h('img');img.src=r.thumbnail;img.alt='';img.loading='lazy';
          card.append(img,h('b',r.title));list.append(card);
        }
        if(view.next){
          const more=btn('再看一些',()=>{more.remove();void page(view.next).catch(e=>note(e.message));});
          section.append(more);
        }
      }
      await page();
    }
    async function displayRound(){
      if(!active)return;
      const r=state.round;
      if(!r){await openHome();return;}
      sceneUrl('resume');
      if(editable(r)){await painting(r);return;}
      if(r.stage==='checking'){checking(r);void follow(++checkToken,false).catch(e=>note(e.message));return;}
      if(r.stage==='hint'){hint(r);return;}
      result(r);
    }
    async function run(work){
      if(locked)return;
      locked=true;
      try{await work();}
      catch(e){
        if(e.latest){state=e.latest;await displayRound();}
        note(e.message||'暂时连不上画室，请重试。');
      }finally{locked=false;}
    }
    async function change(op){
      const current=await request({}, {op,round:state.round?.id,rev:state.rev});
      if(current)state=current;
    }
    async function start(){
      audio.unlock();
      state=await request();
      if(!state?.round)await change('start');
      await displayRound();
    }
    async function nextCase(){
      clearTimeout(timer);
      if(saveInFlight)await saveInFlight;
      await change('next');
      board=null;pending=null;writeLocal(key,null);note('');
      await displayRound();
    }
    async function submit(){
      if(!editable(state.round))return;
      board.finish();
      if(!boardTools.hasInk(board))return;
      dismissGuide();
      flag();
      const photo=boardTools.picture(board), prior=state.round;
      const id=++checkToken;
      checkStarted=performance.now();
      audio.play('check');note('');
      checking(prior,photo);
      try{
        await flushDraft();
        const next=await request({}, {op:'submit',round:state.round.id,rev:state.rev,picture:photo});
        if(next)state=next;
        if(active&&id===checkToken)await follow(id,true);
      }catch(error){
        audio.stop();checkStarted=0;
        if(active&&id===checkToken)await displayRound();
        throw error;
      }
    }
    async function follow(id,play){
      while(active&&id===checkToken&&state.round?.stage==='checking'){
        await wait(560);
        if(!active||id!==checkToken)return;
        try{state=await request();}
        catch(e){note('连接暂时中断，正在重连画室。');}
      }
      if(play&&active&&id===checkToken)await wait(Math.max(0,backingWait-(performance.now()-checkStarted)));
      if(!active||id!==checkToken)return;
      checkStarted=0;
      if(play)audio.play(state.round.stage==='hint'?'hint':state.round.outcome);
      note('');await displayRound();
    }
    function hidden(){
      if(document.hidden){audio.stop();void saveDraft().catch(()=>{});}
    }
    document.addEventListener('visibilitychange',hidden);
    window.addEventListener('pagehide',hidden);

    install(top('荔枝小画家',back),h('p','正在打开画室…','painter-status'));
    async function boot(){
      try{
        const next=await request();
        if(!active||!next)return;
        state=next;
        if(pending?.round===state.round?.id&&pending?.rev===state.rev&&editable(state.round)){
          const fields=pending.fields;
          state.round={...state.round,clue:fields.clue,seen:fields.seen,guide:!fields.guideDone};
          sequence=pending.stamp;
          void saveDraft().catch(e=>note(e.message));
        }else if(pending){pending=null;writeLocal(key,null);}
        if(new URL(location.href).searchParams.get('painter')==='resume'&&state.round)await displayRound();
        else await openHome();
      }catch(e){if(active)install(top('荔枝小画家',back),h('p',e.message),btn('重新打开画室',()=>void boot()));}
    }
    void boot();
    return ()=>{
      active=false;checkToken++;clearTimeout(timer);
      board?.finish?.();void saveDraft().catch(()=>{});
      document.removeEventListener('visibilitychange',hidden);
      window.removeEventListener('pagehide',hidden);
      audio.close();
    };
  }
  window.LycheePainter={mount};
})();
