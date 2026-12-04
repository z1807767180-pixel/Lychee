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
    const boardFor=(data,edit=false,fn)=>window.LycheeDrawingBoard(ui,data,edit,fn,route==='drawRoom');
    const scenes=window.LycheeDrawingScenes.create(ui,{action,field,boardFor,send,nav,refresh,leave,notify:msg=>{status.textContent=msg;}});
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
    async function leave(s){
      if(s?.member) {
        try { await ui.mutate('drawLeave',{id:s.id}); }
        catch(error){ if(![403,404,410].includes(error.status))throw error; }
      }
      if(!live)return;
      const link=new URL(location.href);
      if(link.searchParams.get('room')===params.id){
        for(const k of ['room','mode','drawing'])link.searchParams.delete(k);
        window.history.replaceState(window.history.state,'',link.href);
      }
      return ui.go('drawLobby',{mode},true);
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
    let chatBox,chatList,chatInput,chatStatus,chatRequest,chatTimer,chatCursor=null;
    let history=[],sendQueue=Promise.resolve(),selectedChat=null;
    const pending=new Map();
    const chatId=m=>m.by+'/'+m.key;
    function messages(){return history.concat([...pending.values()].filter(m=>!history.some(r=>chatId(r)===chatId(m))));}
    function paintChat(){
      if(!chatBox)return;
      const rows=messages();
      let index=selectedChat===null?-1:rows.findIndex(m=>chatId(m)===selectedChat);
      if(index<0){index=rows.length-1;selectedChat=null;}
      const m=rows[index];
      chatList.replaceChildren();
      const label=h('b',m?'房聊 · '+m.name:'房间聊天'),line=h('span',m?m.text:'可以给大家留一句提示');
      label.title=m?.name||'';line.title=m?.text||'';chatList.append(label,line);
      const older=chatBox.querySelector('.dg-chat-prev'),newer=chatBox.querySelector('.dg-chat-next');
      older.disabled=index<1;newer.hidden=index===rows.length-1;
      older.onclick=()=>{selectedChat=chatId(rows[index-1]);paintChat();};
      newer.onclick=()=>{selectedChat=index===rows.length-2?null:chatId(rows[index+1]);paintChat();};
      if(m?.failed)chatList.append(ui.btn('未发出，重试',()=>queueChat(m),'dg-chat-retry'));
      else if(m?.pending)label.append(h('small',' · 发送中'));
    }
    function queueChat(message){
      message.pending=true;message.failed=false;pending.set(message.key,message);paintChat();
      sendQueue=sendQueue.then(async()=>{
        try{
          const result=await ui.mutate('drawPlay',{id:params.id,op:'chat',key:message.key,text:message.text});
          if(!live)return;
          if(result.message){
            message.pending=false;
            if(history.some(row=>chatId(row)===chatId(result.message)))pending.delete(message.key);
          }
          paintChat();
        }catch(error){if(live){message.failed=true;message.pending=false;chatStatus.textContent=error.message;paintChat();}}
      });
    }
    async function listenChat(){
      if(chatRequest||!live||!room?.member||document.hidden)return;
      const request=new AbortController();chatRequest=request;
      let pause=0;
      try{
        const data=await ui.api.read('drawChat',{id:params.id,...(chatCursor!==null?{after:chatCursor}:{})},request.signal);
        if(!live||request.signal.aborted)return;
        if(!data.unchanged){
          history=data.chat;chatCursor=data.cursor;
          for(const r of history)if(r.by===room.me)pending.delete(r.key);
          paintChat();
        }
      }catch(error){if(!request.signal.aborted&&live){pause=1200;if(error.status===403||error.status===404)return;}}
      finally{chatRequest=null;}
      if(live&&!document.hidden)chatTimer=setTimeout(listenChat,pause);
    }
    function updateChat(s){
      if(!s.member){chatRequest?.abort();chatBox?.remove();chatBox=null;return;}
      if(chatBox)return;
      history=s.chat||[];const last=history[history.length-1];chatCursor=last?chatId(last):'';
      chatBox=h('section',null,'dg-chat dg-room-strip');chatBox.setAttribute('aria-label','房间聊天');
      const browse=h('div',null,'dg-chat-browse'),form=h('form'),submit=h('button','发送');
      chatList=h('div',null,'dg-chat-line');chatList.setAttribute('aria-live','polite');
      const older=ui.btn('‹',()=>{},'dg-chat-prev'),newer=ui.btn('›',()=>{},'dg-chat-next');
      older.setAttribute('aria-label','较早的房间消息');newer.setAttribute('aria-label','较新的房间消息');
      const write=ui.btn('发言',()=>{browse.hidden=true;form.hidden=false;chatInput.focus();},'dg-chat-write');
      function closeForm(){form.hidden=true;browse.hidden=false;write.focus({preventScroll:true});}
      const cancel=ui.btn('‹',closeForm,'dg-chat-cancel');cancel.type='button';cancel.setAttribute('aria-label','回看房间消息');
      chatInput=h('input');chatInput.maxLength=160;chatInput.placeholder='给全房发提示或聊天';chatInput.setAttribute('aria-label','房间聊天消息，与猜词分开');
      submit.type='submit';form.hidden=true;form.append(cancel,chatInput,submit);
      chatStatus=h('small','');chatStatus.setAttribute('role','status');chatStatus.className='dg-chat-status';
      browse.append(chatList,older,newer,write);chatBox.append(browse,form,chatStatus);
      root.insertBefore(chatBox,content);
      let composing=false;chatInput.oncompositionstart=()=>{composing=true;};chatInput.oncompositionend=()=>{composing=false;};
      chatInput.onkeydown=e=>{if(e.key==='Enter'&&(composing||e.isComposing||e.keyCode===229))e.preventDefault();};
      form.onsubmit=e=>{
        e.preventDefault();const text=chatInput.value.trim();if(!text||composing)return;
        chatStatus.textContent='';chatInput.value='';selectedChat=null;closeForm();
        queueChat({key:key(),text,by:s.me,name:s.players.find(p=>p.id===s.me).name});
      };
      paintChat();void listenChat();
    }
    function paintRoom(s){
      offset=s.now-Date.now();room=s;updateChat(s);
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
          if(route==='drawRoom'&&[403,404,410].includes(e.status)){
            roomUnavailable=true;chatRequest?.abort();clearTimeout(chatTimer);chatBox?.remove();scenes.dispose();clearTimeout(poll);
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

      if(route==='drawRoom'){
        const back=ui.main.closest('.s8')?.querySelector('.s8-back');
        back?.addEventListener('click',e=>{
          if(!room?.member)return;
          e.preventDefault();e.stopImmediatePropagation();
          if(!busy){busy=true;leave(room).catch(err=>{if(live)status.textContent=err.message;}).finally(()=>{busy=false;});}
        },true);
      }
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
    const wake=()=>{if(document.hidden){chatRequest?.abort();clearTimeout(chatTimer);}else if(chatBox)void listenChat();if(!document.hidden&&live&&['drawRoom','drawLobby','drawFeed'].includes(route))void refresh();};
    document.addEventListener('visibilitychange',wake);
    const seconds=route==='drawRoom'?setInterval(()=>{if(!document.hidden)tick();},500):0;
    return ()=>{scenes.dispose();if(sendInk)void sendInk();live=false;chatRequest?.abort();clearTimeout(chatTimer);clearTimeout(poll);clearInterval(seconds);clearTimeout(inkTimer);document.removeEventListener('visibilitychange',wake);};
  }
  window.LycheeDrawing={mount};
})();
