/* Small account inbox shared by the website and the embedded Windows workspace. */
window.LycheeQuickInbox = function (ui, shell, mark, foreground, opened) {
  'use strict';
  const {h,btn,api}=ui;
  const drafts=new Map();
  const trigger=btn('',()=>{
    if(panel.isConnected){close();return;}
    const unread=conversations().find(c=>c.unread);
    open(unread?.kind,unread?.id);
  },'s8-inbox-trigger');
  const symbol=h('span','聊'),badge=h('b',null,'s8-badge');
  trigger.append(symbol,badge);
  trigger.setAttribute('aria-haspopup','dialog');
  trigger.setAttribute('aria-expanded','false');
  const panel=h('section',null,'s8-quick-inbox');
  panel.setAttribute('role','dialog');panel.setAttribute('aria-label','快捷消息');
  const top=h('header'),title=h('strong','消息');
  const listButton=btn('‹ 会话',list),dismiss=btn('关闭',close);
  top.append(listButton,title,dismiss);
  const content=h('div',null,'s8-quick-content'),status=h('p',null,'s8-quick-status');
  status.setAttribute('role','status');
  const form=h('form'),input=h('textarea'),submit=h('button','发送');
  input.rows=1;input.maxLength=2000;input.placeholder='写回复…';input.setAttribute('aria-label','快捷回复');
  submit.type='submit';form.append(input,submit);
  panel.append(top,content,status,form);
  let room=null,home=null;
  function update(latest){
    home=latest;
    const n=(latest?.unread?.groups||0)+(latest?.unread?.private||0);
    badge.textContent=n>99?'99+':String(n);badge.hidden=!n;
    trigger.setAttribute('aria-label',n?'消息，'+n+' 条未读':'消息');
    trigger.title='快捷消息';
    if(panel.isConnected&&!room)showRows();
  }
  function conversations(){
    const all=[...(home?.groups||[]).map(g=>({...g,kind:'group'})),...(home?.friends||[]).map(f=>({...f,kind:'dm'}))];
    return all.sort((a,b)=>Number(!!b.unread)-Number(!!a.unread)||(b.lastMessage?.created||0)-(a.lastMessage?.created||0)||a.name.localeCompare(b.name));
  }
  function showRows(){
    const all=conversations();
    content.replaceChildren(...all.map(c=>{
      const row=btn('',()=>open(c.kind,c.id),'s8-quick-row');
      row.dataset.conversation=c.id;
      row.append(h('strong',c.name),h('small',(c.kind==='dm'?'私聊':'群聊')+(c.unread?' · '+c.unread+' 条未读':'')));
      return row;
    }));
    if(!all.length)content.append(h('p','还没有会话'));
  }
  function leaveRoom(){
    if(room){room.draft.text=input.value;room.controller.abort();room=null;}
    status.textContent='';content.replaceChildren();
  }
  function list(){
    leaveRoom();title.textContent='消息';listButton.hidden=true;form.hidden=true;
    showRows();dismiss.focus({preventScroll:true});
  }
  function close(){
    if(!panel.isConnected)return false;
    leaveRoom();panel.remove();trigger.setAttribute('aria-expanded','false');
    trigger.focus({preventScroll:true});return true;
  }
  function open(kind,id){
    if(!panel.isConnected){shell.append(panel);trigger.setAttribute('aria-expanded','true');}
    if(!kind){list();return;}
    leaveRoom();
    opened(kind,id);
    const key=kind+':'+id,draft=drafts.get(key)||{text:''};
    drafts.set(key,draft);
    const r=room={kind,id,draft,controller:new AbortController(),through:-1,revision:-1};
    const entry=(kind==='group'?home?.groups:home?.friends)?.find(c=>c.id===id);
    title.textContent=entry?.name||(kind==='group'?'群聊':'私聊');
    listButton.hidden=false;form.hidden=false;input.value=draft.text;submit.disabled=!!draft.sending;
    status.textContent='正在读取…';dismiss.focus({preventScroll:true});
    void receive(r);
  }
  function paint(r,data){
    if(room!==r||(data.cycle||0)<(r.cycle||0))return;
    if(data.cycle===r.cycle&&(data.through<r.through||data.through===r.through&&(data.revision||0)<r.revision))return;
    r.cycle=data.cycle||0;
    const follow=r.through<0||content.scrollHeight-content.scrollTop-content.clientHeight<44;
    r.through=data.through||0;r.revision=data.revision||0;
    content.replaceChildren(...data.messages.map(m=>{
      const mine=m.authorId===home?.me?.id;
      const line=h('div',null,'s8-quick-message'+(mine?' mine':''));
      if(m.recalled||m.body==='消息已撤回')line.append(h('small',(mine?'你':m.name||'对方')+'撤回了一条消息'));
      else{
        const game=window.LycheeSocialTools?.gameCard(m.body);
        line.append(h('small',mine?'你':m.name||'对方'),h('span',game?'[游戏邀请] '+game.title:m.body||(m.imageUrl?'[图片]':'')));
      }
      return line;
    }));
    if(!data.messages.length)content.append(h('p','还没有消息'));
    if(follow)content.scrollTop=content.scrollHeight;
    if(foreground()){
      const entry=(r.kind==='group'?home?.groups:home?.friends)?.find(c=>c.id===r.id);
      void mark(r.kind,{id:r.id},data).then(async()=>{
        if(!entry?.unread||room!==r)return;
        const latest=await api.read('home',{},r.controller.signal);
        if(room===r)update(latest);
      }).catch(()=>{});
    }
  }
  async function receive(r){
    const signal=r.controller.signal;
    while(room===r&&panel.isConnected){
      try{
        const data=r.through<0?await api.read(r.kind,{id:r.id},signal):
          await api.read('chatChanges',{kind:r.kind,id:r.id,through:r.through,revision:r.revision,cycle:r.cycle},signal);
        if(room!==r||!panel.isConnected)return;
        if(!data.unchanged)paint(r,data);
        if(status.textContent==='正在读取…'||status.textContent==='正在重新连接…')status.textContent='';
      }catch(error){
        if(signal.aborted||room!==r)return;
        if([401,403,404].includes(error.status)){status.textContent=error.message;return;}
        status.textContent='正在重新连接…';await new Promise(done=>setTimeout(done,1500));r.through=-1;
      }
    }
  }
  form.addEventListener('submit',async e=>{
    e.preventDefault();const r=room,raw=input.value,body=raw.trim();
    if(!r||!body||r.draft.sending)return;
    const draft=r.draft;
    if(draft.lastText!==body){draft.clientId=window.LycheeSocialApi.requestId();draft.lastText=body;}
    draft.sending=true;submit.disabled=true;status.textContent='';
    try{
      await api.write('message',{...(r.kind==='dm'?{friendId:r.id}:{groupId:r.id}),body,clientId:draft.clientId});
      if(draft.text===raw)draft.text='';
      if(room?.draft===draft&&input.value===raw)input.value='';
      delete draft.lastText;
    }catch(error){if(room?.draft===draft)status.textContent=error.message||'发送失败，点发送可重试';}
    finally{draft.sending=false;if(room?.draft===draft)submit.disabled=false;}
  });
  input.addEventListener('input',()=>{if(room)room.draft.text=input.value;});
  input.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){e.preventDefault();form.requestSubmit();}
  });
  panel.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}});
  update(null);
  return {trigger,open,update,close,active:(kind,id)=>panel.isConnected&&room?.kind===kind&&room?.id===id,isOpen:()=>panel.isConnected};
};
