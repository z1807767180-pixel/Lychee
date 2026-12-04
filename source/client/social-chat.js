/* The group attachment and recall controls use the existing member-scoped
   chat protocol. Direct messages continue to use their separate endpoint. */
(function(){
  'use strict';
  const favorites=['😊','🥰','😂','👍','❤️','🌱','🎉','🍵','📷','🙌','✨','🍃'];
  const categories=/* original-emoji-categories */ [];
  const stickers=['喝杯茶','打个盹','加油呀','去打球','嗨','太棒了'];
  const lines={back:'M14 4 6 12l8 8', dots:'M4 12h.2m7.8 0h.2m7.8 0h.2',plus:'M12 4v16M4 12h16',smile:'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm-4 8h.1m7.9 0h.1M8 14q4 5 8 0',photo:'M3 5h18v14H3zM4 17l5-5 4 4 3-3 4 4M15 9h.2',game:'M7 8h10c3 0 4 2 5 8 0 3-2 4-4 1l-2-2H8l-2 2c-2 3-4 2-4-1 1-6 2-8 5-8Zm0 3v4m-2-2h4m6-1h.1m3 2h.1',pin:'m8 3 9 0-2 3v4l3 3v1H6v-1l3-3V6zM12 14v7'};
  function icon(name){
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width',name==='dots'?'3.5':'1.65');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');
    path.setAttribute('d',name==='message'?'M4 4h16v12h-9l-5 4v-4H4zM8 9h8M8 12h5':lines[name]);svg.appendChild(path);return svg;
  }
  function fitKeyboard(){
    const shell=document.querySelector('.s8[data-chat=true]'),vp=window.visualViewport;
    if(!shell||!vp)return;
    const open=vp.scale===1 && shell.querySelector('.s8-inputbar textarea')===document.activeElement && window.innerHeight-vp.height>80;
    shell.classList.toggle('s8-keyboard',open);
    if(open){shell.style.setProperty('--s8-vv-height',vp.height+'px');shell.style.setProperty('--s8-vv-top',vp.offsetTop+'px');}
  }
  if(window.visualViewport){window.visualViewport.addEventListener('resize',fitKeyboard);window.visualViewport.addEventListener('scroll',fitKeyboard);}
  async function jpeg(file){
    if(!file||!file.type.startsWith('image/'))throw Error('请选择图片');
    const url=URL.createObjectURL(file),img=new Image();
    try{
      await new Promise((ok,fail)=>{img.onload=ok;img.onerror=()=>fail(Error('无法读取这张图片'));img.src=url;});
      for(const edge of [1024,800,640,480]){
        const ratio=Math.min(1,edge/Math.max(img.width,img.height)),c=document.createElement('canvas');
        c.width=Math.max(1,Math.round(img.width*ratio));c.height=Math.max(1,Math.round(img.height*ratio));
        const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);
        const picture=c.toDataURL('image/jpeg',.78).split(',')[1];if(picture&&picture.length<=384000)return picture;
      }
      throw Error('图片较大，请裁剪后重试');
    }finally{URL.revokeObjectURL(url);}
  }
  let activePhoto=null;
  function openChatPhoto(ui,src,trigger){
    if(activePhoto)return;
    const {h,btn,main}=ui;
    const viewer=h('dialog',null,'s8-image-preview chat-photo-viewer');
    viewer.setAttribute('aria-label','聊天图片预览');
    const stage=h('div',null,'chat-photo-stage'),picture=h('img');
    picture.alt='聊天原图';picture.draggable=false;
    const bar=h('div',null,'chat-photo-bar'),zoom=h('div',null,'chat-photo-zoom');
    const close=btn('关闭',requestClose,'chat-photo-close');
    const less=btn('−',()=>zoomAt(scale/1.3)),more=btn('＋',()=>zoomAt(scale*1.3));
    const reset=btn('100%',()=>{scale=1;x=0;y=0;paint();},'chat-photo-percent');
    less.setAttribute('aria-label','缩小图片');more.setAttribute('aria-label','放大图片');reset.setAttribute('aria-label','恢复适应屏幕');
    const status=h('p','正在载入图片…','chat-photo-status');
    zoom.append(less,reset,more);bar.append(close);stage.append(picture,status);viewer.append(bar,stage,zoom);
    const scroller=main.closest('.s8-scroll'),scrollTop=scroller?.scrollTop;
    const points=new Map(),token=Date.now().toString(36)+Math.random().toString(36).slice(2);
    let x=0,y=0,scale=1,baseW=0,baseH=0,hasHistory=false,leaving=false;
    function paint(){
      const limitX=Math.max(0,(baseW*scale-stage.clientWidth)/2),limitY=Math.max(0,(baseH*scale-stage.clientHeight)/2);
      x=Math.max(-limitX,Math.min(limitX,x));y=Math.max(-limitY,Math.min(limitY,y));
      picture.style.transform='translate(-50%, -50%) translate('+x+'px,'+y+'px) scale('+scale+')';
      reset.textContent=Math.round(scale*100)+'%';less.disabled=scale<=1;more.disabled=scale>=8;
      stage.classList.toggle('can-pan',scale>1);
    }
    function fit(){
      if(!picture.naturalWidth||!stage.clientWidth||!stage.clientHeight)return;
      const ratio=Math.min(stage.clientWidth/picture.naturalWidth,stage.clientHeight/picture.naturalHeight);
      baseW=picture.naturalWidth*ratio;baseH=picture.naturalHeight*ratio;
      picture.style.width=baseW+'px';picture.style.height=baseH+'px';paint();
    }
    function zoomAt(next,anchor={x:0,y:0},dest=anchor){
      if(!baseW)return;
      next=Math.max(1,Math.min(8,next));
      x=dest.x-(anchor.x-x)*next/scale;y=dest.y-(anchor.y-y)*next/scale;
      scale=next;paint();
    }
    function point(e){const r=stage.getBoundingClientRect();return {x:e.clientX-r.left-r.width/2,y:e.clientY-r.top-r.height/2};}
    function pair(){
      const [a,b]=points.values();
      return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)};
    }
    stage.onpointerdown=e=>{
      if(e.button!==0||points.size>=2)return;
      e.preventDefault();points.set(e.pointerId,point(e));stage.setPointerCapture(e.pointerId);
    };
    stage.onpointermove=e=>{
      const old=points.get(e.pointerId);if(!old)return;
      const next=point(e),both=points.size===2?pair():null;
      points.set(e.pointerId,next);
      if(both){const now=pair();if(both.d>0)zoomAt(scale*now.d/both.d,both,now);}
      else if(scale>1){x+=next.x-old.x;y+=next.y-old.y;paint();}
    };
    stage.onpointerup=stage.onpointercancel=stage.onlostpointercapture=e=>points.delete(e.pointerId);
    stage.addEventListener('wheel',e=>{
      e.preventDefault();const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?stage.clientHeight:1);
      zoomAt(scale*Math.exp(-Math.max(-600,Math.min(600,delta))*.002),point(e));
    },{passive:false});
    function dismiss(){
      if(!viewer.isConnected)return;
      window.removeEventListener('popstate',pop,true);window.removeEventListener('keydown',key,true);window.removeEventListener('resize',fit);
      window.removeEventListener('pagehide',dismiss);observer?.disconnect();activePhoto=null;
      if(viewer.open&&viewer.close)viewer.close();viewer.remove();
      if(trigger?.isConnected)trigger.focus({preventScroll:true});
      if(scroller?.isConnected&&scrollTop!==undefined)scroller.scrollTop=scrollTop;
    }
    function pop(e){if(history.state?.lycheeChatPhoto===token)return;e.stopImmediatePropagation();dismiss();}
    function requestClose(){
      if(leaving)return true;
      leaving=true;
      if(hasHistory&&history.state?.lycheeChatPhoto===token){history.back();}
      else dismiss();
      return true;
    }
    function key(e){if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();requestClose();}}
    viewer.oncancel=e=>{e.preventDefault();requestClose();};
    document.body.append(viewer);
    if(typeof viewer.showModal==='function')viewer.showModal();else viewer.setAttribute('open','');
    activePhoto=requestClose;
    const observer=typeof ResizeObserver==='function'?new ResizeObserver(fit):null;observer?.observe(stage);
    window.addEventListener('resize',fit);window.addEventListener('pagehide',dismiss);
    window.addEventListener('popstate',pop,true);window.addEventListener('keydown',key,true);
    try{history.pushState({...history.state,lycheeChatPhoto:token},'');hasHistory=true;}catch{}
    picture.onload=()=>{status.hidden=true;fit();};
    picture.onerror=()=>{status.textContent='图片暂时无法打开';};
    picture.src=src;paint();close.focus({preventScroll:true});
  }
  function photoButton(ui,view,id,msg){
    if(!msg.imageUrl)return null;
    const {h,btn}=ui,me=ui.home.me.id,group=view==='group';
    const legacy=group&&msg.imageUrl.startsWith(window.LycheeSocialAppearance.endpoint(me,id,'camp')+'?image=');
    const url=new URL(msg.imageUrl,location.origin),query=url.searchParams;
    const scoped=url.origin===location.origin&&url.pathname==='/api/v8/social'&&query.get('view')===(group?'groupPhoto':'dmPhoto')&&
      query.get('accountId')===me&&query.get('id')===id&&query.get('messageId')===msg.id;
    if(!legacy&&!scoped)return null;
    const button=btn('',e=>openChatPhoto(ui,msg.imageUrl,e.currentTarget),'s8-photo-button');
    const image=h('img');image.src=msg.imageUrl;image.alt='聊天图片';image.loading='lazy';button.append(image);
    return button;
  }
  function display(ui,view,id,data,drafts,keepComposer){
    const {h,btn,home,main,header,avatar,notice,displayName}=ui,group=view==='group',me=home.me.id;
    const meInGroup=group&&data.members.find(m=>m.id===me),key=view+':'+id;
    const endpoint=window.LycheeSocialAppearance.endpoint(me,id,'camp');
    const title=group?data.group.name:displayName(data.friend.id,data.friend.name);
    const openDetails=()=>group?ui.go('members',{id}):ui.openPerson(id);
    const details=btn('',openDetails,'s8-room-details');
    details.setAttribute('aria-label',group?'群详情':'好友资料');details.append(icon('dots'));header(title,details);
    const back=main.closest('.s8').querySelector('.s8-back');
    if(back){back.setAttribute('aria-label','返回');const label=h('span',back.textContent,'s8-room-back-label');back.replaceChildren(icon('back'),label);}
    const titleNode=main.closest('.s8').querySelector('.s8-header h1'),titleButton=btn('',openDetails,'s8-room-title');
    titleButton.append(h('span',title,'s8-room-name'));
    if(group)titleButton.append(h('span','（'+data.members.length+'）','s8-room-count'));
    titleButton.setAttribute('aria-label',group?title+'，'+data.members.length+'位成员，查看群资料':title+'，查看资料');
    titleNode.replaceChildren(titleButton,h('small',group?'群聊':'私聊','s8-room-meta'));
    const log=h('section',null,'s8-log');log.setAttribute('aria-label','聊天记录');
    const draft=drafts.get(key)||{text:'',picture:'',quote:null,mentions:[],outbox:[],sending:false};
    if(draft.cycle!==data.cycle){
      draft.recalledText?.clear();draft.quote=null;
      for(const item of draft.outbox){item.quoteLabel='';item.replyTo=null;}
      draft.cycle=data.cycle;
    }
    drafts.set(key,draft);
    async function scoped(body){const response=await fetch(endpoint,{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify(body)});if(!response.ok){const result=await response.json().catch(()=>({}));throw Error(result.error||'操作失败，请重试');}}
    function redrawDraft(){
      const visibleLog=main.querySelector('.s8-log');
      if(visibleLog?.dataset.roomKey===key)visibleLog.dispatchEvent(new Event('outboxchange'));
      const composer=main.closest('.s8')?.querySelector('.s8-composer');
      if(composer?.dataset.roomKey===key)composer.dispatchEvent(new Event('draftchange'));
    }
    let menu;
    function closeMenu(){if(menu)menu.remove();menu=null;}
    let previous;const messages=new Map();
    const items=data.messages.slice();
    const outside=group&&data.pin&&!items.some(m=>m.id===data.pin.id);
    if(outside)items.push(data.pin);
    if(outside)items.sort((a,b)=>a.created-b.created||(a.seq||0)-(b.seq||0));
    const membersById=group?new Map(data.members.map(m=>[m.id,m])):null;
    const friendsById=group?new Map(home.friends.map(f=>[f.id,f])):null;
    for(const msg of items)messages.set(msg.id,msg);
    const shell=main.closest('.s8');
    // This room draft belongs to the mounted account and is discarded at sign-out.
    const originals=draft.recalledText??=new Map();
    const recalled=msg=>msg.recalled==null?msg.body==='消息已撤回':!!msg.recalled;
    function editAgain(messageId){
      const original=originals.get(messageId),composer=shell.querySelector('.s8-composer'),area=composer?.querySelector('textarea');
      if(!original||composer.dataset.roomKey!==key||!area)return;
      const value=area.value+(area.value&&!area.value.endsWith('\n')?'\n':'')+original;
      if(value.length>area.maxLength){notice('当前草稿放不下这条原文，请先保存或发送已有草稿。');return;}
      area.value=value;area.setSelectionRange(value.length,value.length);
      area.dispatchEvent(new Event('input'));area.focus({preventScroll:true});
    }
    function menuState(msg){
      return JSON.stringify([key,msg.id,msg.body,msg.authorId,group&&data.group.role,data.pin?.id===msg.id]);
    }
    const activeMenu=shell.querySelector('.s8-menu-scrim');
    if(activeMenu){
      const target=messages.get(activeMenu.dataset.message);
      if(!target||activeMenu.dataset.state!==menuState(target))activeMenu.remove();
    }
    for(const msg of items){
      const divider=window.LycheeSocialApi.chatDivider(previous,msg.created,300000);previous=msg.created;if(divider)log.append(h('time',divider,'s8-time'));
      const mine=msg.authorId===me,row=h('article',null,'s8-msg'+(mine?' mine':''));
      row.dataset.message=msg.id;
      const member=group&&membersById.get(msg.authorId);
      const person=mine?home.me:(group?member||friendsById.get(msg.authorId):data.friend);
      const sender=displayName(msg.authorId,person?.name||msg.name)||'园友';
      if(recalled(msg)){
        const line=h('div',null,'s8-recall-note');line.dataset.message=msg.id;
        line.append(h('span',(mine?'你':sender)+'撤回了一条消息'));
        if(mine&&originals.has(msg.id))line.append(btn('重新编辑',()=>editAgain(msg.id),'s8-recall-edit'));
        log.append(line);continue;
      }
      if(person&&person.id===msg.authorId){
        const chip=btn('',()=>ui.openPerson(person.id,member?id:undefined),'s8-chat-person');
        chip.setAttribute('aria-label','查看'+sender+'的资料');chip.append(avatar(person));row.append(chip);
      }else row.append(avatar(msg));
      row.append(h('small',sender,'s8-sender'));
      if(msg.mentionedMe)row.append(h('b','有人 @ 你','s8-mention-flag'));
      if(msg.replyTo&&!recalled(msg)){
        const target=messages.get(msg.replyTo);
        row.append(h('blockquote',target?(displayName(target.authorId,target.name)+'：'+(target.body||'[图片]')):'引用的较早消息','s8-quote'));
      }
      const picture=photoButton(ui,view,id,msg);
      if(picture)row.append(picture);
      const invitation=!group&&window.LycheeSocialTools?.gameCard(msg.body);
      if(invitation){
        const card=h('div',null,'pg-chat-invitation');
        card.append(h('small','一起玩 · 好友邀请'),h('b',invitation.title),window.LycheeSocialTools.inviteButton(ui,invitation,!mine));
        row.append(card);
      }else if(msg.body&&(!msg.imageUrl||msg.body!=='[图片]'))row.append(h('p',msg.body));
      if(group&&/^【头脑王者】/.test(msg.body||'')){
        const match=(msg.body.match(/对局编号：([\da-f-]{36})/i)||[])[1];
        const thread=ui.home.groups.find(g=>g.id===id);
        const invited=(thread?.quizInvites||[]).some(invite=>invite.id===match)||thread?.quizInvite?.id===match&&!!match;
        if(invited)row.append(window.LycheeSocialTools.inviteButton(ui,{kind:'circleQuiz',title:'圈内头脑王者',params:{gardenId:id,match}},true,'应战并进入本局'));
        else if(match)row.append(btn('查看对局',()=>ui.legacyGame(id,match)));
      }
      row.tabIndex=0;log.append(row);
    }
    main.append(log);
    if(group&&data.pin){
      const pin=btn('',locate,'s8-room-pin'),target=Array.from(log.querySelectorAll('.s8-msg')).find(el=>el.dataset.message===data.pin.id);
      const sender=displayName(data.pin.authorId,data.pin.name);
      pin.append(icon('pin'),h('b','置顶'),h('span',(sender?sender+'：':'')+data.pin.body),h('i','›'));
      main.closest('.s8').querySelector('.s8-header').after(pin);
      function locate(){if(!target)return;target.classList.add('s8-highlight');target.scrollIntoView({block:'center'});target.focus({preventScroll:true});setTimeout(()=>target.classList.remove('s8-highlight'),1800);}
      if(ui.route.params.locate){delete ui.route.params.locate;requestAnimationFrame(locate);}
    }
    function actions(row,point){
      if(!row)return;const msg=messages.get(row.dataset.message);if(!msg)return;
      closeMenu();shell.querySelector('.s8-menu-scrim')?.remove();
      menu=h('div',null,'s8-menu-scrim');menu.dataset.message=msg.id;menu.dataset.state=menuState(msg);
      const panel=h('div',null,'s8-message-menu');panel.setAttribute('role','group');panel.setAttribute('aria-label','消息操作');
      menu.append(panel);menu.onclick=e=>{if(e.target===menu)closeMenu();};
      menu.onkeydown=e=>{if(e.key==='Escape'){closeMenu();row.focus();}};
      const add=(label,action,cls)=>panel.append(btn(label,()=>{closeMenu();return action();},cls));
      if(!recalled(msg))add('引用',()=>{
        draft.quote={id:msg.id,label:(displayName(msg.authorId,msg.name)||'园友')+'：'+(msg.body||'[图片]')};
        redrawDraft();main.closest('.s8').querySelector('.s8-composer textarea')?.focus();
      });
      if(group&&data.group.role==='owner'&&!recalled(msg)){
        const remove=msg.id===data.pin?.id;
        add(remove?'取消置顶':'置顶',async()=>{try{await ui.mutate('pinGroupMessage',{groupId:id,messageId:msg.id,remove});await ui.repaint();}catch(e){notice(e.message);}});
      }
      if(msg.body&&navigator.clipboard)add('复制',async()=>{try{await navigator.clipboard.writeText(msg.body);}catch{notice('未能复制，可以选中文字复制。');}});
      if(msg.authorId===me&&!recalled(msg))add('撤回',async()=>{
        const textOnly=msg.body&&!msg.imageUrl&&!window.LycheeSocialTools?.invitation(msg.body)&&!window.LycheeSocialTools?.drawingInvitation(msg.body);
        if(textOnly)originals.set(msg.id,msg.body);
        try{
          if(group)await scoped({type:'recall',id:msg.source==='legacy'?msg.id:'chat.'+meInGroup.slot+'.'+msg.id});
          else await ui.mutate('recallDm',{friendId:id,messageId:msg.id});
        }catch(e){originals.delete(msg.id);notice(e.message);return;}
        try{await ui.refreshChat(view,id);}catch(e){notice(e.message);}
      },'s8-destructive');
      if(panel.childElementCount){
        shell.append(menu);
        const rect=row.getBoundingClientRect();
        const x=point?point.clientX:rect.left+16,y=point?point.clientY:rect.top;
        panel.style.left=Math.max(6,Math.min(innerWidth-panel.offsetWidth-6,x))+'px';
        panel.style.top=Math.max(6,Math.min(innerHeight-panel.offsetHeight-6,y))+'px';
        panel.firstChild.focus({preventScroll:true});
      }
    }
    log.oncontextmenu=e=>{e.preventDefault();actions(e.target.closest('.s8-msg'),e);};
    log.onkeydown=e=>{if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10')){e.preventDefault();actions(e.target.closest('.s8-msg'));}};
    let press,startX,startY,longPressOpened=false;
    const cancel=()=>clearTimeout(press);
    log.addEventListener('touchstart',e=>{cancel();longPressOpened=false;if(e.touches.length!==1||e.target.closest('.s8-chat-person'))return;startX=e.touches[0].clientX;startY=e.touches[0].clientY;const row=e.target.closest('.s8-msg');press=setTimeout(()=>{if(row?.isConnected){actions(row,{clientX:startX,clientY:startY});longPressOpened=!!menu?.isConnected;}},550);},{passive:true});
    log.addEventListener('touchmove',e=>{if(Math.abs(e.touches[0].clientX-startX)+Math.abs(e.touches[0].clientY-startY)>10)cancel();},{passive:true});
    log.addEventListener('touchend',e=>{cancel();if(longPressOpened&&e.cancelable)e.preventDefault();longPressOpened=false;},{passive:false});
    log.addEventListener('touchcancel',()=>{cancel();longPressOpened=false;});
    const empty=!items.length&&h('p','还没有消息。','s8-muted');
    if(empty)log.append(empty);
    log.dataset.roomKey=key;
    const mineByClient=new Map(items.filter(msg=>msg.authorId===me&&msg.clientId).map(msg=>[msg.clientId,msg.id]));
    const confirmedRows=new Map(Array.from(log.querySelectorAll('[data-message]'),row=>[row.dataset.message,row]));
    const localRows=new Map();
    function updateOutbox(){
      // A poll may confirm a write even when the POST response was lost.
      let nextConfirmed=null;
      for(let index=draft.outbox.length-1;index>=0;index--){
        const job=draft.outbox[index],serverId=mineByClient.get(job.id)||job.serverId;
        if(confirmedRows.has(serverId)||job.seq&&data.through>=job.seq){
          if(confirmedRows.has(serverId))nextConfirmed=serverId;
          draft.outbox.splice(index,1);
        }else if(nextConfirmed)job.before=nextConfirmed;
      }
      const live=new Set(draft.outbox.map(job=>job.id));
      for(const [id,entry] of localRows)if(!live.has(id)){
        entry.time.remove();entry.row.remove();localRows.delete(id);
      }
      if(empty)empty.hidden=!!draft.outbox.length;
      let stamp=previous;
      for(const job of draft.outbox){
        let entry=localRows.get(job.id);
        if(!entry){
          const time=h('time',null,'s8-time'),row=h('article',null,'s8-msg mine');
          row.dataset.localMessage=job.id;
          row.append(avatar(home.me),h('small',home.me.name,'s8-sender'));
          if(job.quoteLabel)row.append(h('blockquote',job.quoteLabel,'s8-quote'));
          if(job.picture){
            const photo=h('img',null,'s8-local-photo');photo.alt='聊天图片';photo.src='data:image/jpeg;base64,'+job.picture;row.append(photo);
          }
          if(job.text)row.append(h('p',job.text));
          const status=h('div',null,'s8-delivery');row.append(status);
          entry={time,row,status};localRows.set(job.id,entry);
        }
        const label=window.LycheeSocialApi.chatDivider(stamp,job.created,300000);
        stamp=job.created;entry.time.textContent=label;entry.time.hidden=!label;
        const anchor=confirmedRows.get(job.before)||null;
        if(!entry.row.parentNode||entry.anchor!==anchor){
          log.insertBefore(entry.time,anchor);log.insertBefore(entry.row,anchor);entry.anchor=anchor;
        }
        const state=job.error?'failed':job.done?'sent':'sending';
        if(entry.state===state)continue;
        entry.state=state;entry.status.replaceChildren();
        entry.status.textContent=state==='failed'?'发送失败':state==='sending'?'发送中':'已发送';
        if(job.error){
          entry.status.title=job.error;
          entry.status.append(btn('重试',()=>{job.error='';redrawDraft();void drain();}),
            btn('取消',()=>{draft.outbox=draft.outbox.filter(other=>other!==job);redrawDraft();}));
        }else entry.status.removeAttribute('title');
      }
    }
    log.addEventListener('outboxchange',updateOutbox);
    updateOutbox();
    // A background poll can update the timeline without disturbing IME composition.
    if(keepComposer)return;
    const composer=h('form',null,'s8-composer'),tray=h('div',null,'s8-chat-tray'),bar=h('div',null,'s8-inputbar'),area=h('textarea');
    const attachment=h('div',null,'s8-draft-photo'),file=h('input');file.type='file';file.accept='image/*';file.hidden=true;
    area.rows=1;area.maxLength=2000;area.placeholder='发消息…';area.setAttribute('aria-label','消息内容');area.value=draft.text;
    const send=h('button','发送','s8-primary');send.type='submit';
    const context=h('div',null,'s8-compose-context');
    const picker=h('div',null,'s8-mention-picker');
    function remember(){drafts.set(key,draft);}
    function listPeople(){
      picker.replaceChildren();
      const match=group&&area.value.slice(0,area.selectionEnd).match(/@([^@\r\n]{0,24})$/);
      if(!match)return;
      const choices=data.members.filter(m=>m.id!==me&&(m.name.includes(match[1])||displayName(m.id,m.name).includes(match[1])));
      for(const m of choices){
        const end=area.selectionEnd,start=end-match[0].length;
        const choice=btn(displayName(m.id,m.name),()=>{
          // The picker label is private. Shared message text uses the public nickname.
          const tag='@'+m.name+' ';
          area.focus();
          area.value=area.value.slice(0,start)+tag+area.value.slice(end);
          area.setSelectionRange(start+tag.length,start+tag.length);
          if(!draft.mentions.some(x=>x.id===m.id))draft.mentions.push({id:m.id,name:m.name});
          area.dispatchEvent(new Event('input'));
        });
        choice.onmousedown=e=>e.preventDefault();
        picker.append(choice);
      }
    }
    function showState(){
      context.replaceChildren();
      if(draft.quote)context.append(h('span','引用 '+draft.quote.label),btn('取消引用',()=>{draft.quote=null;showState();}));
    }
    composer.dataset.roomKey=key;
    composer.addEventListener('draftchange',showState);
    function update(){send.hidden=!draft.text.trim()&&!draft.picture;attachment.replaceChildren();if(draft.picture){const im=h('img');im.src='data:image/jpeg;base64,'+draft.picture;im.alt='待发送图片';attachment.append(im,btn('移除图片',()=>{draft.picture='';remember();update();}));}}
    function resize(){area.style.height='38px';area.style.height=Math.min(114,Math.max(38,area.scrollHeight+2))+'px';}
    area.oninput=()=>{draft.text=area.value;remember();resize();update();listPeople();};
    async function pickImage(blob){draft.picture=await jpeg(blob);remember();update();toggle('');}
    area.addEventListener('paste',e=>{
      const clipboard=e.clipboardData;
      const item=Array.from(clipboard?.items||[]).find(v=>v.kind==='file'&&v.type.startsWith('image/'));
      const blob=item?.getAsFile()||Array.from(clipboard?.files||[]).find(f=>f.type.startsWith('image/'));
      if(blob){e.preventDefault();pickImage(blob).catch(err=>notice(err.message));}
    });
    file.onchange=async()=>{try{if(file.files[0])await pickImage(file.files[0]);}catch(e){notice(e.message);}file.value='';};
    const palette=btn('',()=>toggle('emoji'),'s8-compose-icon');palette.append(icon('smile'));palette.setAttribute('aria-label','选表情');
    const plus=btn('',()=>toggle('more'),'s8-compose-icon');plus.append(icon('plus'));plus.setAttribute('aria-label','更多聊天操作');
    function selectSymbol(symbol){const start=area.selectionStart,end=area.selectionEnd;if(area.value.length-(end-start)+symbol.length>area.maxLength)return;area.setRangeText(symbol,start,end,'end');area.dispatchEvent(new Event('input'));}
    function showSymbols(name){
      tray.replaceChildren();const grid=h('div',null,'s8-symbols');
      if(name==='荔枝贴纸'){
        stickers.forEach((label,i)=>{const src='/mobile/sticker-'+i+'.jpg',b=btn('',async()=>{
          try{const res=await fetch(src);if(!res.ok)throw Error('贴纸未能加载');await pickImage(await res.blob());}catch(e){notice(e.message);}
        });b.setAttribute('aria-label',label);const im=h('img');im.src=src;im.alt=label;im.loading='lazy';b.append(im);grid.append(b);});
      }else{
        const symbols=name==='常用'?favorites:categories.find(pair=>pair[0]===name)[1].split(' ');
        for(const symbol of symbols)grid.append(btn(symbol,()=>selectSymbol(symbol)));
      }
      const tabs=h('div',null,'s8-emoji-tabs');
      for(const label of ['常用',...categories.map(pair=>pair[0]),'荔枝贴纸']){const b=btn(label,()=>showSymbols(label));b.setAttribute('aria-pressed',String(name===label));tabs.append(b);}
      tray.append(grid,tabs);const active=tabs.querySelector('[aria-pressed=true]');tabs.scrollLeft=Math.max(0,active.offsetLeft-tabs.offsetLeft-70);
    }
    function toggle(tab){
      const next=tray.dataset.open===tab?'':tab;tray.dataset.open=next;tray.replaceChildren();palette.setAttribute('aria-expanded',String(next==='emoji'));plus.setAttribute('aria-expanded',String(next==='more'));
      if(next){area.blur();}if(next==='emoji')showSymbols('常用');
      if(next==='more')for(const [name,label,action] of [['photo','发图片',()=>file.click()],['smile','表情',()=>toggle('emoji')],['game','一起玩',()=>ui.go('chatGames')]]){
        const b=btn('',action);const tile=h('span',null,'s8-action-tile');tile.append(icon(name));b.append(tile,h('span',label));tray.append(b);
      }
    }
    area.onfocus=()=>{if(tray.dataset.open)toggle('');fitKeyboard();};
    area.onblur=()=>main.closest('.s8')?.classList.remove('s8-keyboard');
    async function drain(){
      if(draft.sending)return;
      draft.sending=true;
      try{
        let job;
        while((job=draft.outbox.find(j=>!j.done&&!j.error))){
          try{
            const response=await ui.mutate('message',{...(group?{groupId:id}:{friendId:id}),body:job.text,clientId:job.id,
              ...(job.picture?{picture:job.picture}:{}),...(job.replyTo?{replyTo:job.replyTo}:{}),...(job.mentions.length?{mentions:job.mentions}:{})});
            job.serverId=response.id;job.seq=response.seq;job.done=true;
          }catch(error){job.error=error.message||'连接失败';}
          redrawDraft();
        }
      }finally{draft.sending=false;}
      if(draft.outbox.some(j=>j.done))void ui.refreshChat(view,id);
    }
    function sendNow(){
      const text=area.value.trim();if(!text&&!draft.picture)return;
      if(draft.picture&&text.length>200){notice('带图片的消息说明限 200 字');return;}
      draft.outbox.push({id:window.LycheeSocialApi.requestId(),text,picture:draft.picture,created:Date.now(),replyTo:draft.quote?.id,quoteLabel:draft.quote?.label,
        mentions:draft.mentions.filter(m=>text.includes('@'+m.name)).map(m=>m.id)});
      area.value='';draft.text='';draft.picture='';draft.quote=null;draft.mentions=[];
      picker.replaceChildren();resize();update();redrawDraft();
      area.focus({preventScroll:true});
      const scroll=main.closest('.s8-scroll');if(scroll)scroll.scrollTop=scroll.scrollHeight;
      void drain();
    }
    send.onmousedown=e=>e.preventDefault();
    composer.addEventListener('submit',e=>{e.preventDefault();sendNow();});
    let composing=false;
    area.oncompositionstart=()=>{composing=true;};area.oncompositionend=()=>{composing=false;};
    area.onkeydown=e=>{
      if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&!composing&&e.keyCode!==229){
        e.preventDefault();if(!e.repeat)sendNow();
      }
      if(e.key==='Escape')picker.replaceChildren();
    };
    if(group){
      const at=btn('@',()=>{area.focus();selectSymbol('@');listPeople();},'s8-compose-icon');at.setAttribute('aria-label','提及群成员');bar.append(at);
    }
    bar.append(area,palette,plus,send);composer.append(context,attachment,picker,bar,tray,file);shell.insertBefore(composer,shell.querySelector('.s8-nav'));resize();update();showState();
  }
  window.LycheeSocialChat={display,icon,photoButton,compress:jpeg,closePhoto:()=>activePhoto?.()||false};
})();
