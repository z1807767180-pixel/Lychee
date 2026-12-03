(function(){
  'use strict';
  const names={timed:'限时猜画',relay:'传画接龙',bluff:'真假画名'};
  const hints={timed:'一人画，大家抢着猜',relay:'一句话，一幅画，接着传',bluff:'给画起个名，猜猜谁是真的'};
  const pictures={garden:'draw-header',modes:'draw-title'};
  const stamp=t=>new Date(t).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false});
  function mount(ui,route,params={}){
    const {h}=ui,root=h('section',null,'dp-screen'),content=h('div',null,'dp-content'),status=h('p','','dp-status');status.setAttribute('role','status');
    ui.main.append(root);root.append(content,status);
    let live=true,busy=false,refreshing=false,roomUnavailable=false,room=null,signature='',watch=null,watchRev=-1,clock=null,offset=0,inkTimer=0,revision=0,board=null,sendInk=null;
    let selected=null,posts=[],now=0,lastLoad=0,feedStamp='';
    const mode=params.mode;
    const key=()=>window.LycheeSocialApi.requestId();
    const art=(file,alt,cls)=>{const img=h('img',null,cls);img.src='/client/'+file+'.webp';img.alt=alt||'';return img;};
    const action=(label,fn,cls)=>ui.btn(label,async()=>{if(busy)return;busy=true;status.textContent='';try{await fn();}catch(e){if(live)status.textContent=e.message;}finally{busy=false;}},cls||'dp-button');
    const nav=(r,p)=>ui.go(r,p||{});
    const field=(placeholder,submit,label)=>{const form=h('form',null,'dp-form'),input=h('input'),b=h('button',label,'dp-button');input.placeholder=placeholder;input.maxLength=40;input.autocomplete='off';input.required=true;input.setAttribute('aria-label',placeholder);b.type='submit';form.append(input,b);form.onsubmit=async e=>{e.preventDefault();if(busy||!input.value.trim())return;busy=true;b.disabled=true;status.textContent='';try{await submit(input.value.trim());}catch(error){if(live)status.textContent=error.message;}finally{busy=false;b.disabled=false;}};return form;};
    const panel=()=>h('article',null,'dp-panel');
    const label=(s)=>h('p',s,'dp-copy');
    const boardFor=(data,edit=false,fn)=>window.LycheeDrawingBoard(ui,data,edit,fn);
    const scenes=window.LycheeDrawingScenes.create(ui,{action,field,boardFor,send,nav,refresh,notify:msg=>{status.textContent=msg;}});
    const heading=(title,extra)=>ui.header(title,extra);
    function title(which){content.append(art(pictures[which],which==='garden'?'画里有话':'你画我猜','dp-title'));}
    function paintFeed(data){
      now=data.now;posts=data.posts;content.replaceChildren();title('garden');
      if(selected&&!posts.some(p=>p.id===selected))selected=null;
      if(!posts.length){const el=panel();el.append(h('h2','好友的画会留在这里'),label('画一幅给好友猜，或等好友来留画。'),action('我也画一张',()=>nav('drawCompose')));content.append(el);return;}
      const top=posts.find(p=>p.id===selected)||posts[0];
      function card(p,large){
        const card=panel();card.classList.add(large?'dp-feature':'dp-small');
        const head=h('div',null,'dp-author'),avatar=ui.avatar({id:p.owner,name:p.name}),who=h('div');
        avatar.classList.add('dp-avatar');who.append(h('strong',p.name),h('small',stamp(p.created)+' 留画'));head.append(avatar,who);
        card.append(head);if(!large){const b=action('',()=>{selected=p.id;paintFeed({now,posts});},'dp-mini');b.setAttribute('aria-label','查看'+p.name+'的留画');b.append(boardFor(p.board).root,label(p.revealed?'已揭晓 · '+p.answer:p.total?p.total+' 位好友已猜':'等第一位好友来猜'));card.append(b);if(p.hint)card.append(h('p','提示 · '+p.hint,'dp-hint'));return card;}
        card.append(boardFor(p.board).root);if(p.hint)card.append(h('p','提示 · '+p.hint,'dp-hint'));
        const footer=h('div',null,'dp-foot'),meta=h('div');meta.append(h('strong',p.total+' 位好友已猜'),h('small',p.revealed?'已经揭晓':p.deadline<=now?'等第一位好友猜过再揭晓':(new Date(p.deadline).toDateString()===new Date(now).toDateString()?'今天 ':'明天 ')+stamp(p.deadline)+' 揭晓'));footer.append(meta);
        if(p.revealed)footer.append(h('b',p.answer));else if(p.mine)footer.append(h('b','我的画 · '+p.answer));else if(p.answered)footer.append(h('b','已猜过'));else footer.append(action('猜一猜',()=>{footer.replaceChildren(field('你猜画的是什么',async text=>{await ui.mutate('drawAnswer',{id:p.id,text});await refresh(true);},'提交'));footer.querySelector('input').focus();}));card.append(footer);
        if(p.revealed)for(const g of p.guesses)card.append(label(g.name+'　'+g.guess+(g.correct?' ✓':'')));return card;
      }
      content.append(card(top,true));for(const p of posts.filter(x=>x!==top))content.append(card(p,false));
    }
    async function send(op,fields={}){
      const serial=room.serial;await ui.mutate('drawPlay',{id:params.id,op,serial,...fields});if(live)await refresh(true);
    }
    function colorBoard(data,rev){
      revision=rev||0;let pending=false,sending=false;
      const serial=room.serial;const editable=boardFor(data,true,()=>{revision++;pending=true;schedule();});
      function schedule(){if(!inkTimer&&!sending&&live)inkTimer=setTimeout(flush,340);}
      async function flush(){inkTimer=0;if(!live||sending||!pending||serial!==room.serial)return;pending=false;sending=true;
        try{await ui.mutate('drawPlay',{id:params.id,op:'ink',serial,rev:revision,board:editable.get()});}catch(e){if(live&&serial===room.serial){status.textContent=e.message;pending=true;}}finally{sending=false;if(pending)schedule();}}
      board=editable;sendInk=flush;return editable.root;
    }
    function observe(data,rev){watch=boardFor(data);watchRev=rev;return watch.root;}
    function paintRoom(s){
      offset=s.now-Date.now();room=s;
      const mark=JSON.stringify([s.serial,s.ready,s.correct?.includes(s.me),s.guess,s.fake,s.vote,s.likes,s.member,s.phase==='waiting'?s.players:null]);
      if(mark===signature){
        if(watch&&s.rev!==watchRev){watch.set(s.board||[]);watchRev=s.rev;}
        scenes.updatePlayers(content,s);tick();return;
      }
      const oldField=content.querySelector('input:focus');
      const oldText=oldField?.value,oldLabel=oldField?.placeholder;
      signature=mark;watch=null;board=null;sendInk=null;
      clearTimeout(inkTimer);inkTimer=0;clock=h('b','','dg-time');
      scenes.room(content,s,{
        edit:()=>{const node=colorBoard(s.mode==='relay'?s.draft:s.board,s.rev);board.serial=s.serial;return node;},
        watch:()=>observe(s.board||[],s.rev),
        get:()=>board?.get()||[]
      },clock);
      tick();
      if(oldField){
        const input=content.querySelector('input');
        if(input&&input.placeholder===oldLabel){input.value=oldText;input.focus();}
      }
    }
    function tick(){
      if(!clock||!room?.deadline)return;
      const value=Math.max(0,Math.ceil((room.deadline-Date.now()-offset)/1000))+' 秒';
      if(clock.textContent!==value)clock.textContent=value;
    }
    function paintLobby(rows){
      const mark=JSON.stringify(rows);if(signature===mark)return;
      signature=mark;scenes.lobby(content,mode,rows);
    }
    async function refresh(force=false){
      if(!live||roomUnavailable||refreshing&&!force)return;const serial=++lastLoad;refreshing=true;
      try{
        if(route==='drawFeed'){const d=await ui.api.read('drawFeed');if(live&&serial===lastLoad){const stamp=JSON.stringify(d.posts.map(p=>[p.id,p.total,p.revealed,p.answered,p.hint]));if(force||stamp!==feedStamp&&!content.querySelector('.dp-form')){feedStamp=stamp;paintFeed(d);}}}
        if(route==='drawLobby'){const d=await ui.api.read('drawLobby',{mode});if(live&&serial===lastLoad)paintLobby(d.rooms);}
        if(route==='drawRoom'){const d=await ui.api.read('drawRoom',{id:params.id,...(room?.version?{version:room.version}:{})});if(live&&serial===lastLoad){if(d.unchanged){offset=d.now-Date.now();tick();}else paintRoom(d);}}
      }catch(e){
        if(live&&serial===lastLoad){
          status.textContent=e.message;
          if(route==='drawRoom'&&(e.status===403||e.status===404)){
            roomUnavailable=true;scenes.dispose();clearTimeout(poll);
            content.replaceChildren(label('这份房间邀请已不可用。'),action('回到大厅',()=>nav('drawLobby',{mode})));
          }
        }
      }finally{if(serial===lastLoad)refreshing=false;}
    }
    if(route==='drawModes'){
      heading('一起玩');title('modes');for(const k of Object.keys(names)){const b=action('',()=>nav('drawLobby',{mode:k}),'dp-poster');b.setAttribute('aria-label',names[k]+'，'+hints[k]);b.append(art('draw-'+k,names[k]+' · '+hints[k]));content.append(b);}
    }else if(route==='drawCompose'){
      heading('我也画一张');
      const draft=boardFor([],true),p=panel(),idempotent=key(),hint=h('input');
      hint.type='text';hint.maxLength=40;hint.placeholder='例如：猜一个人名';hint.autocomplete='off';
      p.append(label('给好友留幅画。他们会在揭晓时看到谜底。'),draft.root,ui.formField('给好友的提示（选填）',hint),
        field('写下这幅画的谜底',async text=>{
          await ui.mutate('drawPublish',{text,hint:hint.value.trim(),board:draft.get(),key:idempotent});nav('drawFeed');
        },'发表给好友'));
      content.append(p);
    }else{
      heading(route==='drawFeed'?'荔枝园':route==='drawRoom'?names[mode]||'好友画室':'你画我猜',route==='drawFeed'?action('✎ 我也画一张',()=>nav('drawCompose'),'dp-pencil'):undefined);

      void refresh();
    }
    // Sleep on a quiet lobby and after the game. Only active play needs frequent updates.
    let poll=0;
    async function schedule(){
      if(!live)return;
      if(!document.hidden)await refresh();
      if(!live||roomUnavailable)return;
      const delay=route==='drawFeed'?12000:route==='drawLobby'?4500:room?.phase==='waiting'?2800:
        ['finished','album'].includes(room?.phase)?5500:1150;
      poll=setTimeout(schedule,delay);
    }
    if(['drawRoom','drawLobby','drawFeed'].includes(route))poll=setTimeout(schedule,route==='drawRoom'?1150:route==='drawLobby'?4500:12000);
    const wake=()=>{if(!document.hidden&&live&&['drawRoom','drawLobby','drawFeed'].includes(route))void refresh();};
    document.addEventListener('visibilitychange',wake);
    const seconds=route==='drawRoom'?setInterval(()=>{if(!document.hidden)tick();},500):0;
    return ()=>{scenes.dispose();if(sendInk)void sendInk();live=false;clearTimeout(poll);clearInterval(seconds);clearTimeout(inkTimer);document.removeEventListener('visibilitychange',wake);};
  }
  window.LycheeDrawing={mount};
})();
