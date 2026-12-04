/* Small account inbox shared by the website and the embedded Windows workspace. */
window.LycheeQuickInbox = function (ui, shell, mark, foreground, callbacks) {
  'use strict';
  const {h,btn,api}=ui;
  const drafts=new Map();
  const trigger=btn('',()=>{
    if(panel.isConnected){close();return;}
    const unread=conversations().find(c=>c.unread);
    open(unread?.kind,unread?.id);
  },'s8-inbox-trigger');
  const symbol=window.LycheeSocialChat.icon('message'),badge=h('b',null,'s8-badge');
  trigger.append(symbol,badge);
  trigger.setAttribute('aria-haspopup','dialog');
  trigger.setAttribute('aria-expanded','false');
  const panel=h('section',null,'s8-quick-inbox');
  panel.setAttribute('role','dialog');panel.setAttribute('aria-label','快捷消息');
  const top=h('header'),title=h('strong','消息');
  const listButton=btn('‹ 会话',list),dismiss=btn('关闭',()=>close());
  top.append(listButton,title,dismiss);
  const content=h('div',null,'s8-quick-content'),status=h('p',null,'s8-quick-status');
  status.setAttribute('role','status');
  const form=h('form'),input=h('textarea'),submit=h('button','发送');
  const file=h('input'),attachment=h('div',null,'s8-draft-photo');
  const pick=btn('',()=>file.click(),'s8-quick-pick');
  pick.append(window.LycheeSocialChat.icon('photo'));pick.setAttribute('aria-label','添加聊天图片');
  file.type='file';file.accept='image/*';file.hidden=true;
  input.rows=1;input.maxLength=2000;input.placeholder='写回复…';input.setAttribute('aria-label','快捷回复');
  submit.type='submit';form.append(pick,input,submit,file);
  panel.append(top,content,status,attachment,form);
  let room=null,home=null,playing=false,composing=false,rowSignature=null;
  function setPlaying(active){
    if(playing===active)return;
    playing=active;shell.dataset.gameActive=String(active);trigger.hidden=active;
    if(active)close(false);else callbacks.resumed();
  }
  function fitKeyboard(){
    const vp=window.visualViewport,focused=panel.isConnected&&document.activeElement===input;
    const offset=focused&&vp?.scale===1?Math.max(0,innerHeight-vp.height-vp.offsetTop):0;
    panel.style.setProperty('--s8-quick-keyboard',offset+'px');
    panel.style.setProperty('--s8-quick-visible-height',(vp?.height||innerHeight)+'px');
  }
  function watchKeyboard(active){
    for(const event of ['resize','scroll']){
      if(active)window.visualViewport?.addEventListener(event,fitKeyboard);
      else window.visualViewport?.removeEventListener(event,fitKeyboard);
    }
    fitKeyboard();
  }
  function update(latest){
    const before=JSON.stringify(home?.friends.filter(f=>f.remark).map(f=>[f.id,f.remark]));
    home=latest;
    const n=(latest?.unread?.groups||0)+(latest?.unread?.private||0);
    badge.textContent=n>99?'99+':String(n);badge.hidden=!n;
    trigger.setAttribute('aria-label',n?'消息，'+n+' 条未读':'消息');
    trigger.title='快捷消息';
    if(panel.isConnected&&!room)showRows();
    else if(room&&before!==JSON.stringify(home?.friends.filter(f=>f.remark).map(f=>[f.id,f.remark]))){
      if(room.kind==='dm')title.textContent=roomTitle(room.kind,room.id);
      if(room.data)paint(room,room.data);
    }
  }
  function conversations(){
    const all=[...(home?.groups||[]).map(g=>({...g,kind:'group'})),...(home?.friends||[]).map(f=>({...f,name:ui.displayName(f.id,f.name),kind:'dm'}))];
    return all.sort((a,b)=>Number(!!b.unread)-Number(!!a.unread)||(b.lastMessage?.created||0)-(a.lastMessage?.created||0)||a.name.localeCompare(b.name));
  }
  function showRows(){
    const all=conversations();
    const signature=JSON.stringify(all.map(c=>[c.kind,c.id,c.name,c.unread]));
    if(signature===rowSignature)return;
    rowSignature=signature;
    const focused=content.contains(document.activeElement)?document.activeElement.dataset.conversation:null;
    content.replaceChildren(...all.map(c=>{
      const row=btn('',()=>open(c.kind,c.id),'s8-quick-row');
      row.dataset.conversation=c.id;
      row.append(h('strong',c.name),h('small',(c.kind==='dm'?'私聊':'群聊')+(c.unread?' · '+c.unread+' 条未读':'')));
      return row;
    }));
    if(!all.length)content.append(h('p','还没有会话'));
    if(focused)content.querySelector('[data-conversation="'+CSS.escape(focused)+'"]')?.focus({preventScroll:true});
  }
  function leaveRoom(resume=true){
    if(room){
      const r=room;room=null;r.draft.text=input.value;r.controller?.abort();
      if(resume)callbacks.left(r.kind,r.id);
    }
    composing=false;rowSignature=null;status.textContent='';content.replaceChildren();
  }
  function list(){
    leaveRoom();title.textContent='消息';listButton.hidden=true;form.hidden=true;attachment.hidden=true;
    showRows();dismiss.focus({preventScroll:true});
  }
  function close(resume=true){
    if(!panel.isConnected)return false;
    window.LycheeSocialChat.closePhoto();
    panel.remove();leaveRoom(resume);watchKeyboard(false);trigger.setAttribute('aria-expanded','false');
    if(resume&&!playing){trigger.focus({preventScroll:true});callbacks.closed();}
    return true;
  }
  function showAttachment(){
    const draft=room?.draft;
    attachment.replaceChildren();attachment.hidden=!draft?.picture;
    if(attachment.hidden)return;
    const img=h('img');img.alt='待发送图片';img.src='data:image/jpeg;base64,'+draft.picture;
    attachment.append(img,btn('移除图片',()=>{draft.picture='';showAttachment();}));
  }
  async function attachPicture(blob){
    const r=room;
    if(!r||!blob)return;
    try{r.draft.picture=await window.LycheeSocialChat.compress(blob);if(room===r)showAttachment();}
    catch(error){if(room===r)status.textContent=error.message;}
  }
  function roomTitle(kind,id){
    const entry=(kind==='group'?home?.groups:home?.friends)?.find(c=>c.id===id);
    return kind==='group'?entry?.name||'群聊':ui.displayName(id,entry?.name)||'私聊';
  }
  function open(kind,id){
    if(playing||!shell.isConnected)return;
    if(!panel.isConnected){shell.append(panel);trigger.setAttribute('aria-expanded','true');watchKeyboard(true);}
    if(!kind){list();return;}
    leaveRoom();
    const key=kind+':'+id,draft=drafts.get(key)||{text:''};
    drafts.set(key,draft);
    const r=room={kind,id,draft};
    callbacks.opened(kind,id);
    title.textContent=roomTitle(kind,id);
    listButton.hidden=false;form.hidden=false;input.value=draft.text;submit.disabled=!!draft.sending;showAttachment();
    status.textContent='正在读取…';dismiss.focus({preventScroll:true});
    void receive(r);
  }
  function paint(r,data){
    const follow=!r.data||content.scrollHeight-content.scrollTop-content.clientHeight<44;
    const scroll=content.scrollTop;
    r.data=data;
    content.replaceChildren(...data.messages.map(m=>{
      const mine=m.authorId===home?.me?.id;
      const sender=mine?'你':ui.displayName(m.authorId,m.name)||'对方';
      const line=h('div',null,'s8-quick-message'+(mine?' mine':''));
      if(m.recalled||m.body==='消息已撤回')line.append(h('small',sender+'撤回了一条消息'));
      else{
        const game=r.kind==='dm'&&window.LycheeSocialTools.gameCard(m.body);
        const photo=window.LycheeSocialChat.photoButton(ui,r.kind,r.id,m);
        line.append(h('small',sender));
        if(photo)line.append(photo);
        if(game)line.append(h('span','[游戏邀请] '+game.title),window.LycheeSocialTools.inviteButton(ui,game,!mine));
        else if(m.body&&(!photo||m.body!=='[图片]'))line.append(h('span',m.body));
      }
      return line;
    }));
    if(!data.messages.length)content.append(h('p','还没有消息'));
    content.scrollTop=follow?content.scrollHeight:scroll;
  }
  async function acknowledge(r){
    if(!foreground()||room!==r||!r.data)return;
    if(await mark(r.kind,{id:r.id},r.data)&&room===r)await callbacks.read(r.controller?.signal);
  }
  async function receive(r){
    if(r.controller||document.hidden)return;
    const controller=r.controller=new AbortController(),signal=controller.signal;
    const live=()=>room===r&&shell.isConnected&&!signal.aborted;
    let initial=true;
    try{
      while(live()){
        try{
          const data=initial?await api.read(r.kind,{id:r.id},signal):await api.read('chatChanges',{
            kind:r.kind,id:r.id,through:r.data.through||0,revision:r.data.revision||0,cycle:r.data.cycle||0,
            ...(r.data.legacyThrough?{legacyThrough:r.data.legacyThrough}:{})
          },signal);
          if(!live())return;
          initial=false;
          if(!data.unchanged)paint(r,data);
          if(status.textContent==='正在读取…'||status.textContent==='正在重新连接…')status.textContent='';
          await acknowledge(r);
        }catch(error){
          if(!live())return;
          if([401,403,404].includes(error.status)){status.textContent=error.message;return;}
          status.textContent='正在重新连接…';await new Promise(done=>setTimeout(done,1500));initial=true;
        }
      }
    }finally{
      if(r.controller===controller)r.controller=null;
    }
  }
  form.addEventListener('submit',async e=>{
    e.preventDefault();const r=room,raw=input.value,body=raw.trim();
    if(!r||r.draft.sending)return;
    const draft=r.draft;
    const picture=draft.picture;
    if(!body&&!picture)return;
    if(picture&&body.length>200){status.textContent='带图片的消息说明限 200 字';return;}
    if(draft.lastText!==body||draft.lastPicture!==picture){
      draft.clientId=window.LycheeSocialApi.requestId();draft.lastText=body;draft.lastPicture=picture;
    }
    draft.sending=true;submit.disabled=true;status.textContent='';
    try{
      await api.write('message',{...(r.kind==='dm'?{friendId:r.id}:{groupId:r.id}),body,clientId:draft.clientId,...(picture?{picture}:{})});
      if(draft.text===raw)draft.text='';
      if(room?.draft===draft&&input.value===raw)input.value='';
      if(draft.picture===picture)draft.picture='';
      if(room?.draft===draft)showAttachment();
      delete draft.lastText;delete draft.lastPicture;
    }catch(error){if(room?.draft===draft)status.textContent=error.message||'发送失败，点发送可重试';}
    finally{draft.sending=false;if(room?.draft===draft)submit.disabled=false;}
  });
  file.onchange=()=>{void attachPicture(file.files[0]);file.value='';};
  input.addEventListener('paste',e=>{
    const blob=Array.from(e.clipboardData?.files||[]).find(f=>f.type.startsWith('image/'))||
      Array.from(e.clipboardData?.items||[]).find(item=>item.kind==='file'&&item.type.startsWith('image/'))?.getAsFile();
    if(blob){e.preventDefault();void attachPicture(blob);}
  });
  input.addEventListener('input',()=>{if(room)room.draft.text=input.value;});
  input.addEventListener('focus',fitKeyboard);input.addEventListener('blur',fitKeyboard);
  input.addEventListener('compositionstart',()=>{composing=true;});
  input.addEventListener('compositionend',()=>{composing=false;});
  input.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&!e.shiftKey&&!composing&&!e.isComposing&&e.keyCode!==229){e.preventDefault();if(!e.repeat)form.requestSubmit();}
  });
  panel.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}});
  update(null);
  function foregroundChanged(){
    if(!room)return;
    if(document.hidden){room.controller?.abort();room.controller=null;}
    else{
      void acknowledge(room).catch(()=>{});
      void receive(room);
    }
  }
  return {trigger,open,update,close,setPlaying,foregroundChanged,playing:()=>playing,active:(kind,id)=>panel.isConnected&&room?.kind===kind&&room?.id===id,isOpen:()=>panel.isConnected};
};
