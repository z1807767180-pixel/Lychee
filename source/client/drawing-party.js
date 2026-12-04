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
    let lastLoad=0,feedStamp='',postRead=false,markingPost=false;
    let feedPages=params.pages||1;
    const mode=params.mode;
    const key=()=>window.LycheeSocialApi.requestId();
    const art=(file,alt,cls)=>{const img=h('img',null,cls);img.src='/client/'+file+'.webp';img.alt=alt||'';return img;};
    const action=(label,fn,cls)=>ui.btn(label,async()=>{if(busy)return;busy=true;status.textContent='';try{await fn();}catch(e){if(live)status.textContent=e.message;}finally{busy=false;}},cls||'dp-button');
    const nav=(r,p)=>ui.go(r,p||{});
    const field=(placeholder,submit,label)=>{const form=h('form',null,'dp-form'),input=h('input'),b=h('button',label,'dp-button');input.placeholder=placeholder;input.maxLength=40;input.autocomplete='off';input.required=true;input.setAttribute('aria-label',placeholder);b.type='submit';form.append(input,b);form.onsubmit=async e=>{e.preventDefault();if(busy||!input.value.trim())return;busy=true;b.disabled=true;status.textContent='';try{await submit(input.value.trim());}catch(error){if(live)status.textContent=error.message;}finally{busy=false;b.disabled=false;}};return form;};
    const panel=()=>h('article',null,'dp-panel');
    const label=(s)=>h('p',s,'dp-copy');
    const boardFor=(data,edit=false,fn)=>window.LycheeDrawingBoard(ui,data,edit,fn,route==='drawRoom'||route==='drawPost');
    const scenes=window.LycheeDrawingScenes.create(ui,{action,field,boardFor,send,nav,refresh,leave,notify:msg=>{status.textContent=msg;}});
    const heading=(title,extra)=>ui.header(title,extra);
    function title(which){content.append(art(pictures[which],which==='garden'?'画里有话':'你画我猜','dp-title'));}
    function author(p){
      const head=h('div',null,'dp-author'),avatar=ui.avatar({id:p.owner,name:p.name}),who=h('div');
      avatar.classList.add('dp-avatar');who.append(h('strong',ui.displayName(p.owner,p.name)),h('small',stamp(p.created)+' 留画'));head.append(avatar,who);
      if(p.unread)head.append(h('span','未读','s8-badge'));
      return head;
    }
    function paintFeed({posts,next}){
      content.replaceChildren();title('garden');
      if(!posts.length){const el=panel();el.append(h('h2','好友的画会留在这里'),label('画一幅给好友猜，或等好友来留画。'),action('我也画一张',()=>nav('drawCompose')));content.append(el);return;}
      for(const [index,p] of posts.entries()){
        const card=panel(),preview=action('',()=>nav('drawPost',{id:p.id}),'dp-mini');
        card.classList.add(index===0?'dp-feature':'dp-small');
        preview.setAttribute('aria-label','查看'+ui.displayName(p.owner,p.name)+'的留画原画');
        const thumbnail=window.LycheeDrawingBoard(ui,p.board,false,null,false,index===0?520:240);
        preview.append(thumbnail.root,h('span','查看原画 ›','dp-original-label'));
        card.append(author(p),preview);
        if(p.hint)card.append(h('p','提示 · '+p.hint,'dp-hint'));
        const caption=p.revealed?'已揭晓 · '+p.answer:p.mine?'我的画 · '+p.answer:p.answered?'已猜过':'等你来猜';
        card.append(label(caption));content.append(card);
      }
      if(next)content.append(action('查看更多留画',async()=>{feedPages++;params.pages=feedPages;await refresh(true);}));
    }
    function paintPost(p){
      content.replaceChildren();
      const card=panel();card.classList.add('dp-original');
      card.append(author({...p,unread:false}),boardFor(p.board).root);
      if(p.hint)card.append(h('p','提示 · '+p.hint,'dp-hint'));
      const footer=h('div',null,'dp-foot'),meta=h('div');
      meta.append(h('strong',p.total+' 位好友已猜'),h('small',p.revealed?'已经揭晓':'等作者揭晓答案'));
      footer.append(meta);
      if(p.revealed)footer.append(h('b',p.answer));
      else if(p.mine){
        meta.append(h('b','我的画 · '+p.answer));
        footer.append(action('揭晓答案',async()=>{await ui.mutate('drawReveal',{id:p.id});await refresh(true);}));
      }else if(p.answered)footer.append(h('b','已猜过'));
      else footer.append(action('猜一猜',()=>{
        footer.replaceChildren(field('你猜画的是什么',async text=>{await ui.mutate('drawAnswer',{id:p.id,text});await refresh(true);},'提交'));
        footer.querySelector('input').focus();
      }));
      card.append(footer);
      if(p.revealed)for(const g of p.guesses)card.append(label(ui.displayName(g.person,g.name)+'　'+g.guess+(g.correct?' ✓':'')));
      if(p.mine){
        const tools=h('div',null,'dp-post-actions');
        function confirmDelete(){
          const confirmation=h('div',null,'dp-delete-confirm');
          confirmation.setAttribute('role','group');confirmation.setAttribute('aria-label','确认删除作品');
          const cancel=action('取消',()=>{tools.replaceChildren(remove);remove.focus();});
          const accept=action('确认删除',async()=>{
            try{await ui.mutate('drawDelete',{id:p.id});}
            catch(error){if(error.status!==404)throw error;}
            if(live)await ui.back();
          },'dp-button dp-delete');
          confirmation.append(label('删除后，好友也无法再看这幅画和作答。'),cancel,accept);
          tools.replaceChildren(confirmation);cancel.focus();
        }
        const remove=action('删除作品',confirmDelete,'dp-button dp-delete');
        tools.append(remove);card.append(tools);
      }
      content.append(card);
    }
    async function markPost(p){
      if(!p.unread||postRead||markingPost||!ui.foreground())return;
      markingPost=true;
      try{
        await ui.mutate('drawRead',{id:p.id});
        postRead=true;
        if(live)ui.syncDrawingHome();
      }finally{markingPost=false;}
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
    let activities,activityTab,chatTab,headCount,chatPanel,previousRoom=null;
    let history=[],sendQueue=Promise.resolve(),tab='chat',followChat=true;
    const pending=new Map();
    const chatId=m=>m.by+'/'+m.key;
    function messages(){return history.concat([...pending.values()].filter(m=>!history.some(r=>chatId(r)===chatId(m))));}
    function paintChat(){
      if(!chatBox)return;
      const oldTop=chatList.scrollTop,wasFollowing=followChat;
      const lines=document.createDocumentFragment();
      for(const m of messages()){
        const row=h('li',null,'dg-room-message');
        const face=ui.avatar({id:m.by,name:m.name});face.classList.add('dg-room-avatar');
        const body=h('div'),name=h('b',ui.displayName(m.by,m.name)),line=h('span',m.text);
        body.append(name,line);
        if(m.failed)body.append(ui.btn('未发出，重试',()=>queueChat(m),'dg-chat-retry'));
        else if(m.pending)name.append(h('small',' · 发送中'));
        row.append(face,body);lines.append(row);
      }
      if(!lines.childNodes.length)lines.append(h('li','还没有消息，一起聊两句吧。','dg-chat-empty'));
      chatList.replaceChildren(lines);
      if(tab==='chat'){
        if(wasFollowing)chatList.scrollTop=chatList.scrollHeight;
        else chatList.scrollTop=oldTop;
      }
    }
    function switchChatTab(value){
      tab=value;
      const show=value==='chat';
      chatPanel.hidden=!show;activities.hidden=show;
      chatTab.setAttribute('aria-selected',String(show));activityTab.setAttribute('aria-selected',String(!show));
      if(show&&followChat)chatList.scrollTop=chatList.scrollHeight;
    }
    function roomActivity(s){
      headCount.textContent=s.players.length+' 人在场';
      const artist=ui.displayName(s.artist,s.players.find(p=>p.id===s.artist)?.name)||'画手';
      const stage={waiting:'等候好友准备',choose:artist+'正在选题',draw:artist+'正在作画',fakes:'大家正在给作品起名',vote:'正在匿名投票',reveal:'本轮已经揭晓',phrase:'大家正在写开场词',illustrate:'大家正在接棒作画',caption:'大家正在给收到的作品写一句话',album:'画册已经完成',finished:'本局已经结束'}[s.phase];
      const events=[];
      if(!previousRoom||s.phase!==previousRoom.phase||s.turn!==previousRoom.turn){
        if(stage)events.push(stage);
      }
      if(previousRoom){
        for(const p of s.players)if(!previousRoom.players.some(old=>old.id===p.id))events.push(ui.displayName(p.id,p.name)+'入座了');
        for(const p of previousRoom.players)if(!s.players.some(next=>next.id===p.id))events.push(ui.displayName(p.id,p.name)+'已离开');
        if(s.phase==='waiting'&&previousRoom.phase==='waiting')for(const p of s.players){
          const now=(s.ready||[]).includes(p.id),before=(previousRoom.ready||[]).includes(p.id);
          if(now!==before)events.push(ui.displayName(p.id,p.name)+(now?'已准备':'取消了准备'));
        }
      }
      previousRoom=s;
      for(const event of events)activities.prepend(h('li',event));
      while(activities.children.length>24)activities.lastChild.remove();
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
      if(chatBox){roomActivity(s);return;}
      history=s.chat||[];const last=history[history.length-1];chatCursor=last?chatId(last):'';
      chatBox=h('section',null,'dg-room-conversation');chatBox.setAttribute('aria-label','画室交流');
      const tabs=h('div',null,'dg-room-tabs');tabs.setAttribute('role','tablist');
      activityTab=ui.btn('房间动态',()=>switchChatTab('activity'));
      chatTab=ui.btn('房间聊天',()=>switchChatTab('chat'));
      activityTab.setAttribute('role','tab');chatTab.setAttribute('role','tab');
      headCount=h('small',null,'dg-member-count');tabs.append(activityTab,chatTab,headCount);
      activities=h('ul',null,'dg-activity-log');activities.setAttribute('aria-label','房间动态');
      chatPanel=h('div',null,'dg-room-chat-panel');
      chatList=h('ol',null,'dg-room-messages');chatList.setAttribute('aria-label','房间消息');
      chatList.addEventListener('scroll',()=>{if(tab==='chat')followChat=chatList.scrollHeight-chatList.scrollTop-chatList.clientHeight<20;},{passive:true});
      const form=h('form',null,'dg-room-chat-form'),submit=h('button','发送');
      chatInput=h('input');chatInput.maxLength=160;chatInput.placeholder='聊两句…';chatInput.setAttribute('aria-label','房间消息，与猜词分开');
      submit.type='submit';form.append(chatInput,submit);
      chatStatus=h('small','');chatStatus.setAttribute('role','status');chatStatus.className='dg-chat-status';
      chatPanel.append(chatList,form,chatStatus);chatBox.append(tabs,activities,chatPanel);
      roomActivity(s);switchChatTab('chat');
      let composing=false;chatInput.oncompositionstart=()=>{composing=true;};chatInput.oncompositionend=()=>{composing=false;};
      chatInput.onkeydown=e=>{if(e.key==='Enter'&&(composing||e.isComposing||e.keyCode===229))e.preventDefault();};
      form.onsubmit=e=>{
        e.preventDefault();const text=chatInput.value.trim();if(!text||composing)return;
        chatStatus.textContent='';chatInput.value='';followChat=true;chatInput.focus({preventScroll:true});
        queueChat({key:key(),text,by:s.me,name:s.players.find(p=>p.id===s.me).name});
      };
      paintChat();void listenChat();
    }
    function paintRoom(s){
      ui.gameActive?.(!['waiting','finished','album'].includes(s.phase));
      offset=s.now-Date.now();room=s;updateChat(s);
      const mark=JSON.stringify([s.serial,s.ready,s.correct?.includes(s.me),s.guess,s.fake,s.vote,s.likes,s.member,s.phase==='waiting'?s.players:null]);
      if(mark===signature){
        if(watch&&s.rev!==watchRev){watch.set(s.board||[]);watchRev=s.rev;}
        scenes.updatePlayers(content,s);tick();return;
      }
      const restoreChat=chatInput&&document.activeElement===chatInput;
      const oldField=restoreChat?null:content.querySelector('input:focus');
      const oldText=oldField?.value,oldLabel=oldField?.placeholder;
      signature=mark;watch=null;board=null;sendInk=null;
      clearTimeout(inkTimer);inkTimer=0;clock=h('b','','dg-time');
      scenes.room(content,s,{
        edit:()=>{const node=colorBoard(s.mode==='relay'?s.draft:s.board,s.rev);board.serial=s.serial;return node;},
        watch:()=>observe(s.board||[],s.rev),
        get:()=>board?.get()||[]
      },clock);
      const stage=content.querySelector('.dg-stage');
      if(chatBox&&stage&&s.member){
        const roster=Array.from(stage.children).find(node=>node.classList.contains('dg-players')||node.classList.contains('dg-exit-room'));
        stage.insertBefore(chatBox,roster||null);
        if(tab==='chat'&&followChat)chatList.scrollTop=chatList.scrollHeight;
        if(restoreChat)chatInput.focus({preventScroll:true});
      }
      tick();
      if(oldField){
        const input=[...content.querySelectorAll('input')].find(el=>el!==chatInput&&el.placeholder===oldLabel);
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
        if(route==='drawFeed'){
          let {posts,next}=await ui.api.read('drawFeed');
          for(let page=1;page<feedPages&&next&&live&&serial===lastLoad;page++){
            const older=await ui.api.read('drawFeed',{before:next});
            posts.push(...older.posts);next=older.next;
          }
          if(live&&serial===lastLoad){
            const stamp=JSON.stringify([posts.map(p=>[p.id,p.revealed,p.answered,p.unread]),next]);
            if(force||stamp!==feedStamp){feedStamp=stamp;paintFeed({posts,next});}
          }
        }
        if(route==='drawPost'){
          const {posts:[post]}=await ui.api.read('drawFeed',{id:params.id});
          if(live&&serial===lastLoad){
            if(!post){content.replaceChildren(label('这幅画已不可见。'),action('返回留画',()=>ui.back()));feedStamp='';return;}
            const stamp=JSON.stringify([post.id,post.total,post.revealed,post.answered]);
            if(force||stamp!==feedStamp&&!content.querySelector('.dp-form,.dp-delete-confirm')){feedStamp=stamp;paintPost(post);}
            await markPost(post);
          }
        }
        if(route==='drawLobby'){const d=await ui.api.read('drawLobby',{mode});if(live&&serial===lastLoad)paintLobby(d.rooms);}
        if(route==='drawRoom'){const d=await ui.api.read('drawRoom',{id:params.id,...(room?.version?{version:room.version}:{})});if(live&&serial===lastLoad){if(d.unchanged){offset=d.now-Date.now();tick();}else paintRoom(d);}}
      }catch(e){
        if(live&&serial===lastLoad){
          status.textContent=e.message;
          if(route==='drawRoom'&&[403,404,410].includes(e.status)){
            ui.gameActive?.(false);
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
      p.append(label('所有好友都能看画。答案由你来揭晓。'),draft.root,ui.formField('给好友的提示（选填）',hint),
        field('写下这幅画的谜底',async text=>{
          await ui.mutate('drawPublish',{text,hint:hint.value.trim(),board:draft.get(),key:idempotent});nav('drawFeed');
        },'发表给好友'));
      content.append(p);
    }else{
      heading(route==='drawFeed'?'荔枝园':route==='drawPost'?'留画原画':route==='drawRoom'?names[mode]||'好友画室':'你画我猜',route==='drawFeed'?action('✎ 我也画一张',()=>nav('drawCompose'),'dp-pencil'):undefined);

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
    const gardenDrawing=route==='drawFeed'||route==='drawPost';
    async function schedule(){
      if(!live)return;
      if(!document.hidden)await refresh();
      if(!live||roomUnavailable)return;
      const delay=gardenDrawing?12000:route==='drawLobby'?4500:room?.phase==='waiting'?2800:
        ['finished','album'].includes(room?.phase)?5500:1150;
      poll=setTimeout(schedule,delay);
    }
    if(gardenDrawing||['drawRoom','drawLobby'].includes(route))poll=setTimeout(schedule,route==='drawRoom'?1150:route==='drawLobby'?4500:12000);
    const updateDrawing=()=>{if(!document.hidden)void refresh();};
    if(gardenDrawing)ui.drawingUpdates.addEventListener('change',updateDrawing);
    const wake=()=>{if(document.hidden){chatRequest?.abort();clearTimeout(chatTimer);}else if(chatBox)void listenChat();if(!document.hidden&&live&&(gardenDrawing||['drawRoom','drawLobby'].includes(route)))void refresh();};
    document.addEventListener('visibilitychange',wake);
    const seconds=route==='drawRoom'?setInterval(()=>{if(!document.hidden)tick();},500):0;
    return ()=>{scenes.dispose();if(sendInk)void sendInk();live=false;chatRequest?.abort();clearTimeout(chatTimer);clearTimeout(poll);clearInterval(seconds);clearTimeout(inkTimer);document.removeEventListener('visibilitychange',wake);if(gardenDrawing)ui.drawingUpdates.removeEventListener('change',updateDrawing);};
  }
  window.LycheeDrawing={mount};
})();
