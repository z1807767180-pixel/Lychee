/* The four main sections share one authenticated account and one navigation stack. */
(() => {
  'use strict';
  const tabs=[['home','荔圈','chat'],['garden','荔枝园','garden'],['tools','工具箱','tools'],['me','我','me']];
  const preserveOnRefresh=new Set(['drawModes','drawFeed','drawPost','drawCompose','drawLobby','drawRoom','tool','style','profile','funStatus','friendAdd','feedCompose','wallRestore','notifications','notices','goalEdit','groupEdit','groupArt','joinGroup','createGroup']);
  const toolLinks=[['drawing','你画我猜','/client/draw-icon.webp'],['wheel','交给命运','/client/wheel-card-v7.webp'],['diet','照记饮食','/client/diet-card-v7.webp'],['goal','约定倒计时','/mobile/tile-goal.webp'],['question','问一问','/mobile/garden-question.webp'],['tasks','提醒事项','/mobile/ai-icon-write.webp'],['focus','番茄钟','/mobile/ledger-clock.webp'],['ledger','记账本','/mobile/ledger-stall.webp'],['tree','荔枝树','/mobile/tile-tree.webp'],['quiz','头脑王者','/client/quiz-card-v7.webp'],['gomoku','五子棋','/mobile/tile-gomoku.webp'],['soup','海龟汤','/mobile/tile-soup.webp'],['riddles','脑筋急转弯','/mobile/tile-riddles.webp'],['runner','荔枝酷跑 · Demo 版','/mobile/lychee-run/icon.webp'],['ai-chat','AI 助手','/mobile/ai-chat-hero.webp'],['ai-image','AI 生图','/mobile/ai-image-hero.webp']];
  function h(tag,text,className){
    const node=document.createElement(tag);if(text!=null)node.textContent=text;
    if(className)node.className=className;return node;
  }
  function btn(label,fn,className){
    const b=h('button',label,className);b.type='button';b.addEventListener('click',fn);return b;
  }
  function photo(src,alt=''){const image=h('img',null,'s8-photo');image.src=src;image.alt=alt;return image;}
  function formField(label,input){const l=h('label',label,'s8-field');l.append(input);return l;}
  function heading(text,action){const box=h('div',null,'s8-heading');box.append(h('h2',text));if(action)box.append(action);return box;}
  function row(name,preview,open,art,meta={}){
    const b=btn('',open,'s8-row');b.setAttribute('aria-label',name);
    const avatar=art?photo(art):h('span',Array.from(name)[0]||'荔','s8-photo s8-avatar');
    const copy=h('span',null,'s8-copy'),title=h('strong',name);
    if(meta.kind)title.append(h('span',meta.kind,'s8-type'));copy.append(title,h('small',preview||''));
    const end=h('span',null,'s8-end');if(meta.time)end.append(h('small',meta.time));
    if(meta.unread)end.append(h('b',String(meta.unread),'s8-badge'));
    b.append(avatar,copy,end);return b;
  }
  const timeOf=stamp=>new Date(stamp).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false});
  function listTime(stamp){if(!stamp)return '';const date=new Date(stamp);return date.toDateString()===new Date().toDateString()?timeOf(stamp):date.toLocaleDateString('zh-CN',{month:'numeric',day:'numeric'});}
  // Shared bundles use /client on Windows and versioned mobile assets on the website.
  const drawingFiles=['/client/drawing-party.css','/client/drawing-board.js','/client/drawing-scenes.js','/client/drawing-party.js'];
  const loadedDrawingFiles=new Map();
  function loadDrawingFile(path){
    if(loadedDrawingFiles.has(path))return loadedDrawingFiles.get(path);
    const ready=new Promise((resolve,reject)=>{
      const style=path.endsWith('.css');
      const node=document.createElement(style?'link':'script');
      const source=path+'?v='+encodeURIComponent(document.body.dataset.clientBuild||'823');
      const timer=setTimeout(()=>finish(false),15000);
      function finish(ok){
        clearTimeout(timer);node.onload=null;node.onerror=null;
        if(ok){resolve();return;}
        node.remove();loadedDrawingFiles.delete(path);reject(new Error('画室资源暂未载入'));
      }
      node.onload=()=>finish(true);node.onerror=()=>finish(false);
      if(style){node.rel='stylesheet';node.href=source;}else node.src=source;
      document.head.append(node);
    });
    loadedDrawingFiles.set(path,ready);return ready;
  }
  function mount(root,account,access,initialGroup){
    function drawingEnabled(){
      if(document.body.dataset.drawingParty!=='enabled'||window.webkit?.messageHandlers?.lycheeAPI)return false;
      const shellVersion=window.lycheeAndroidShellVersion;
      if(shellVersion){
        const m=/^(\d+)\.(\d+)\.(\d+)/.exec(shellVersion);
        return !!m&&(Number(m[1])>8||Number(m[1])===8&&(Number(m[2])>2||Number(m[2])===2&&Number(m[3])>=3));
      }
      // Wait for the native version callback on an embedded Android WebView.
      return !(window.lycheeShellSettings||window.Capacitor?.getPlatform?.()==='android'||/Android.*;\s*wv\)/i.test(navigator.userAgent));
    }
    const api=window.LycheeSocialApi.connect(account.id),shell=h('div',null,'s8');
    const appearance=window.LycheeSocialAppearance.make(shell,account.id);
    const clock=window.LycheeSocialPlans.createClock(h);
    const bar=h('header',null,'s8-header'),scroll=h('div',null,'s8-scroll'),main=h('section',null,'s8-content');
    const alert=h('div',null,'s8-alert'),nav=h('nav',null,'s8-nav');
    nav.setAttribute('aria-label','主导航');alert.setAttribute('role','status');scroll.append(main);shell.append(bar,alert,scroll,nav);root.replaceChildren(shell);
    let home=null,route={view:'home',params:{}},sequence=0,timer,snapshot='',busy=false,activeData;
    let remarks=new Map();
    const displayName=(id,name)=>remarks.get(id)||name;
    const stack=[],drafts=new Map(),unreadPositions=new Map();let navState='';
    const bridge=document.body.dataset.app==='/windows/phone.js'?window.chrome?.webview:null;
    let nativeActive=false,refreshing=false,disposeTool=null,homeRead=0,homeApplied=0,unannounced=null;
    const foreground=()=>!document.hidden&&(!bridge||nativeActive);
    const calling=fn=>async(...args)=>{try{return await fn(...args);}catch(error){if(error.status===401){location.reload();return;}notice(error.message||'暂时无法连接，请重试。');}};
    function notice(msg){alert.textContent=msg||'';delete alert.dataset.quickRoom;}
    async function mutate(action,fields){return api.write(action,fields);}
    let chatWatch=null;
    function stopChatWatch(){
      if(chatWatch)chatWatch.controller.abort();
      chatWatch=null;
    }
    function olderChat(data,watch){
      if((data.cycle||0)!==(watch.cycle||0))return (data.cycle||0)<(watch.cycle||0);
      return data.through<watch.through||(data.revision||0)<watch.revision;
    }
    function chatPosition(details){
      return {cycle:details.cycle||0,through:details.through||0,revision:details.revision||0,legacyThrough:details.legacyThrough};
    }
    function watchChat(view,params,details){
      if(document.hidden||!window.AbortController||quick.active(view,params.id))return;
      if(chatWatch){if(!olderChat(details,chatWatch))Object.assign(chatWatch,chatPosition(details));return;}
      const watch={...chatPosition(details),controller:new AbortController()};
      chatWatch=watch;
      const current=()=>chatWatch===watch&&shell.isConnected&&!document.hidden&&route.view===view&&route.params.id===params.id;
      (async()=>{
        while(current()){
          const cursor=watch.through;
          try{
            const query={kind:view,id:params.id,through:cursor,revision:watch.revision,cycle:watch.cycle};
            if(watch.legacyThrough)query.legacyThrough=watch.legacyThrough;
            const next=await api.read('chatChanges',query,watch.controller.signal);
            if(!current())break;
            if(next.unchanged||olderChat(next,watch)||next.cycle===watch.cycle&&next.through===watch.through&&next.revision===watch.revision&&next.legacyThrough===watch.legacyThrough)continue;
            Object.assign(watch,chatPosition(next));activeData=next;
            appearance.apply(home,view==='group'?next:null,true);
            drawScreen(view,params,next,true,false);
            if(!quick.isOpen()&&await mark(view,params,next)&&current())await syncHome(watch.controller.signal);
          }catch(error){
            // A previous server or a dropped connection still has the regular refresh.
            if(!current()||[400,401,403,404].includes(error.status))break;
            await new Promise(resolve=>setTimeout(resolve,1200));
          }
        }
      })().finally(()=>{if(chatWatch===watch)chatWatch=null;});
    }
    let messageWatch=null;
    function showIncoming(latest,previous=home){
      if(!previous||!window.LycheeSocialPersonal.enabled(account.id))return;
      if(!foreground()||quick.playing()){
        unannounced ||= previous;
        return;
      }
      incoming(latest,unannounced||previous);
      unannounced=null;
    }
    async function syncHome(signal){
      const request=++homeRead,latest=await api.read('home',{},signal);
      if(!shell.isConnected||signal?.aborted||request<homeApplied)return home;
      homeApplied=request;
      if(bridge&&home&&!foreground()){
        const previous=new Map([...home.groups,...home.friends].map(c=>[c.id,c.unread]));
        if([...latest.groups,...latest.friends].some(c=>c.unread>(previous.get(c.id)||0))||
          latest.unread.drawing>(home.unread.drawing||0))bridge.postMessage('notify:attention');
      }
      if(home&&latest.chatCycle>home.chatCycle){
        for(const draft of drafts.values()){
          draft.recalledText?.clear();draft.quote=null;
          for(const item of draft.outbox||[]){item.quoteLabel='';item.replyTo=null;}
        }
        window.LycheeSocialChat.closePhoto();
        notice('');
      }
      remarks=new Map(latest.friends.filter(friend=>friend.remark).map(friend=>[friend.id,friend.remark]));
      showIncoming(latest);
      const drawingsChanged=home?.drawingRevision!==latest.drawingRevision;
      home=latest;drawNav();
      if(drawingsChanged)drawingUpdates.dispatchEvent(new Event('change'));
      return latest;
    }
    function watchMessages(){
      if(messageWatch||!Number.isSafeInteger(home?.messageRevision)||document.hidden||!window.AbortController)return;
      const controller=new AbortController();messageWatch=controller;
      const watching=()=>shell.isConnected&&!controller.signal.aborted&&!document.hidden;
      (async()=>{
        while(watching()){
          try{
            const after=home.messageRevision;
            const next=await api.read('messageChanges',{after},controller.signal);
            if(!watching())break;
            if(!Number.isSafeInteger(next.revision))break;
            if(next.revision!==after){
              await syncHome(controller.signal);
              if(watching()&&route.view==='home'&&!refreshing&&!quick.isOpen()){
                appearance.apply(home,null,false);drawScreen('home',route.params,null,false,false);
              }
            }
          }catch(error){
            if(!watching())break;
            if(error.status===401){location.reload();break;}
            if([400,403,404].includes(error.status))break;
            await new Promise(ok=>setTimeout(ok,1400));
          }
        }
      })().finally(()=>{if(messageWatch===controller)messageWatch=null;});
    }
    function reconnect(){
      if(shell.isConnected&&!document.hidden){
        watchMessages();
        if(!refreshing&&home)void refresh(false);
      }
    }
    const drawingUpdates=new EventTarget();
    let drawingWatch,drawingSyncPending=false;
    function syncDrawingHome(){
      if(!shell.isConnected)return;
      if(refreshing){drawingSyncPending=true;return;}
      drawingSyncPending=false;void refresh(false);
    }
    function watchDrawings(){
      if(drawingWatch||!Number.isSafeInteger(home?.drawingRevision)||document.hidden||!drawingEnabled())return;
      const controller=new AbortController();drawingWatch=controller;
      const watching=()=>shell.isConnected&&!controller.signal.aborted&&!document.hidden;
      (async()=>{
        let after=home.drawingRevision;
        while(watching()){
          try{
            const next=await api.read('drawChanges',{after},controller.signal);
            if(!watching()||!Number.isSafeInteger(next.revision))break;
            if(next.revision!==after){after=next.revision;syncDrawingHome();}
          }catch(error){
            if(!watching()||[400,401,403,404].includes(error.status))break;
            await new Promise(ok=>setTimeout(ok,1400));
          }
        }
      })().finally(()=>{if(drawingWatch===controller)drawingWatch=null;});
    }
    document.addEventListener('visibilitychange',function onDrawingVisibility(){
      if(document.hidden||!shell.isConnected){drawingWatch?.abort();drawingWatch=null;}
      if(!shell.isConnected){document.removeEventListener('visibilitychange',onDrawingVisibility);return;}
      if(!document.hidden&&Number.isSafeInteger(home?.drawingRevision))syncDrawingHome();
    });
    document.addEventListener('visibilitychange',function onVisibility(){
      if(!shell.isConnected){stopChatWatch();messageWatch?.abort();document.removeEventListener('visibilitychange',onVisibility);window.removeEventListener('online',reconnect);return;}
      quick.foregroundChanged();
      if(document.hidden){stopChatWatch();messageWatch?.abort();messageWatch=null;return;}
      if(home&&unannounced)showIncoming(home);
      reconnect();
    });
    window.addEventListener('online',reconnect);
    function go(view,params={},replace=false){
      if(!drawingEnabled()&&view.startsWith('draw'))return;
      quick.close(false);stopChatWatch();markAndroid();
      clock.stop();
      if(disposeTool){disposeTool();disposeTool=null;}
      shell.querySelector('.s8-menu-scrim')?.remove();
      if(route.view==='style')appearance.refresh(true);
      shell.querySelector('.s8-room-pin')?.remove();
      shell.querySelector('.s8-composer')?.remove();
      if(route.view==='drawRoom'&&view==='drawLobby'&&replace){
        for(let i=stack.length-1;i>=0;i--)if(stack[i].view==='drawRoom'&&stack[i].params.id===route.params.id)stack.splice(i,1);
        if(stack.at(-1)?.view==='drawLobby'&&stack.at(-1).params.mode===params.mode)stack.pop();
      }
      if(!replace)stack.push(route);route={view,params};sequence++;snapshot='';scroll.scrollTop=0;notice('');
      quick.setPlaying(false);
      return refresh(true,true);
    }
    function back(){const prev=stack.pop()||{view:'home',params:{}};return go(prev.view,prev.params,true);}
    function tab(view){stack.length=0;return go(view,{},true);}
    function openPerson(id,groupId){if(id)go('friendProfile',{id,groupId,tab:section()});}
    function section(){
      if(route.params.tab&&['friendProfile','feed','post'].includes(route.view))return route.params.tab;
      if(['drawFeed','drawPost','drawCompose','garden','post','feed','feedCompose','tree','goals','goalDetail','goalEdit'].includes(route.view))return 'garden';
      if(['drawModes','drawLobby','drawRoom','tools','tool','history'].includes(route.view))return route.params.tab||'tools';
      if(['me','settings','friends','friendAdd','friendRequests','friendProfile','profile','funStatus','style','wallRestore','notifications','notices'].includes(route.view))return 'me';
      return 'home';
    }
    function drawNav(){
      quick.update(home);
      const u=home?.unread||{};
      const state=[section(),u.garden,u.groups,u.private].join('/');if(state===navState)return;navState=state;
      nav.replaceChildren(...tabs.map(([view,name,icon])=>{
        const b=btn('',()=>tab(view)),image=photo('/mobile/nav-'+icon+(view===section()?'-on.webp':'-line.svg'));
        b.append(image,document.createTextNode(name));b.setAttribute('aria-label',name);
        if(view===section())b.setAttribute('aria-current','page');
        const count=view==='garden'?u.garden:view==='home'?(u.groups||0)+(u.private||0):0;
        if(count)b.append(h('b',String(count),'s8-badge'));return b;
      }));
    }
    function header(title,action){
      bar.replaceChildren();
      if(!tabs.some(t=>t[0]===route.view))bar.append(btn('‹ 返回',back,'s8-back'));
      bar.append(h('h1',title),quick.trigger);if(action)bar.append(action);
    }
    async function loadData(view,params){
      if(['group','members','groupEdit','groupArt','groupMembers','inviteGroup','groupPhotos'].includes(view))return api.read('group',{id:params.id});
      if(view==='friendProfile')return api.read(view,{id:params.id,...(params.groupId?{groupId:params.groupId}:{})});
      if(view==='dm'||view==='post')return api.read(view,{id:params.id});
      if(view==='feed')return api.read(view,{kind:params.kind,...(params.authorId?{authorId:params.authorId}:{}),...(params.before?{before:params.before}:{})});
      if(view==='tree')return api.read('tree',params.id?{id:params.id}:{});
      if(view==='notices')return access.listNotices();
      return null;
    }
    async function mark(view,params,data){
      if(!foreground()||!data||(view==='feed'&&params.authorId)||!['group','dm','feed'].includes(view))return;
      const key=view+':'+(params.id||params.kind),marker=String(data.through||0)+'/'+String(data.legacyThrough||0);
      if(unreadPositions.get(key)===marker||marker==='0/0')return;
      const scope=view==='group'?{groupId:params.id}:view==='dm'?{friendId:params.id}:{kind:params.kind};
      await api.write('read',{...scope,through:data.through||0,legacyThrough:data.legacyThrough||0});
      unreadPositions.set(key,marker);
      return true;
    }
    const ui={get drawingEnabled(){return drawingEnabled();},h,btn,go,back,api,main,clock,accountName:account.username,mutate,openPerson,formField,notice,header,displayName,prefs:appearance,avatar:appearance.avatar,legacy:(gardenId,detail)=>legacy(gardenId,detail,true),legacyGame:(id,match)=>match?legacy(id,'quiz',true,match):go('tool',{dest:'quiz'}),refreshChat:(view,id)=>route.view===view&&route.params.id===id?refresh(false):Promise.resolve(),repaint:()=>refresh(true)};
    Object.assign(ui,{drawingUpdates,foreground,syncDrawingHome,
      gameActive:active=>quick.setPlaying(active),attachInbox:target=>target.append(quick.trigger)});
    Object.defineProperties(ui,{home:{get:()=>home},route:{get:()=>route}});
    const quick=window.LycheeQuickInbox(ui,shell,mark,foreground,{
      opened(kind,id){
        if(route.view===kind&&route.params.id===id)stopChatWatch();
        if(alert.dataset.quickRoom===kind+':'+id)notice('');
      },
      left(kind,id){
        if(route.view===kind&&route.params.id===id&&activeData)watchChat(kind,route.params,activeData);
      },
      closed(){if(['garden','group','dm'].includes(route.view))void refresh(false);},
      read:signal=>syncHome(signal),
      resumed(){if(home&&unannounced)showIncoming(home);}
    });
    function screenSignature(view,params,details,chat){
      if(view.startsWith('draw')||view==='tools'||view==='chatGames')return view;
      if(!chat)return JSON.stringify([view,params,home,details]);
      const {group,members,friend,pin,messages}=details;
      const friends=group?home.friends.map(({id,name,avatarUrl,remark})=>[id,name,avatarUrl,remark]):remarks.get(params.id);
      return JSON.stringify([view,params.id,details.cycle,home.me,group?.name,group?.role,members,friend,pin,messages,friends]);
    }
    function drawScreen(view,params,details,chat,force){
      const signature=screenSignature(view,params,details,chat);
      if(!force&&signature===snapshot)return;
      snapshot=signature;
      const position=scroll.scrollTop,atEnd=chat&&scroll.scrollHeight-position-scroll.clientHeight<60;
      const oldLog=main.querySelector('.s8-log');
      const prior=chat&&!force&&oldLog?Array.from(oldLog.querySelectorAll('[data-message]')):[];
      const sameTail=prior.length&&prior.at(-1).dataset.message===details.messages.at(-1)?.id;
      const anchor=sameTail?prior.find(el=>el.getBoundingClientRect().bottom>scroll.getBoundingClientRect().top):null;
      const offset=anchor?.getBoundingClientRect().top;
      render(view,params,details,chat&&!force&&!!shell.querySelector('.s8-composer'));
      appearance.refresh();
      if(anchor){
        const restored=main.querySelector('[data-message="'+CSS.escape(anchor.dataset.message)+'"]');
        if(restored)scroll.scrollTop+=restored.getBoundingClientRect().top-offset;
        else scroll.scrollTop=position;
      }else if(chat)scroll.scrollTop=force||atEnd?scroll.scrollHeight:position;
      else if(!force)scroll.scrollTop=position;
    }
    async function refresh(force=false,navigation=false){
      const token=++sequence,{view,params}=route,chat=view==='dm'||view==='group';
      const current=()=>token===sequence&&shell.isConnected;
      let painted=false;
      refreshing=true;
      try{
        const details=!force&&['notices','groupEdit','groupArt'].includes(view)?activeData:await loadData(view,params);
        if(!current())return;
        // Chat details have already passed the server's membership check. Let people read or type while the unread counters catch up.
        if(chat&&chatWatch&&olderChat(details,chatWatch))return;
        if(home&&(navigation||chat)){
          appearance.apply(home,details?.group?details:null,chat);drawNav();
          drawScreen(view,params,details,chat,navigation);painted=true;
          if(chat)watchChat(view,params,details);
        }
        const editing=!force&&shell.contains(document.activeElement)&&document.activeElement.matches('input,textarea,select');
        if(chat?!quick.isOpen():!editing)await mark(view,params,details);
        if(!current())return;
        const latest=await syncHome();
        if(!current())return;
        if(chat&&chatWatch&&olderChat(details,chatWatch))return;
        watchMessages();watchDrawings();activeData=details;appearance.apply(latest,details?.group?details:null,chat);
        if(!force&&(quick.isOpen()||editing&&!chat||preserveOnRefresh.has(view)))return;
        drawScreen(view,params,details,chat,force&&!painted);
      }catch(error){
        if(!current())return;
        if(error.status===401){location.reload();return;}
        if(force&&!painted||error.status===403){
          shell.querySelector('.s8-menu-scrim')?.remove();
          snapshot='';
          shell.querySelector('.s8-room-pin')?.remove();
          shell.querySelector('.s8-composer')?.remove();
          header('荔圈');main.replaceChildren(h('p',error.message,'s8-panel'),btn('重试',()=>refresh(true)));
        }
        else notice(error.message||'暂时无法刷新');
        if(error.status===403&&window.lycheeShellSettings&&!window.lycheeAndroidShellVersion&&!main.querySelector('.s8-upgrade')){
          const a=h('a','检查安卓更新','s8-upgrade');a.href='lychee-android://settings/update';main.append(h('p','此安卓版本需要升级才能打开新版荔圈。'),a);
        }
      }finally{
        if(token===sequence){refreshing=false;clearTimeout(timer);if(shell.isConnected)timer=setTimeout(()=>document.hidden||busy?refreshDeferred():refresh(false),['group','dm'].includes(view)?4000:12000);if(drawingSyncPending)queueMicrotask(syncDrawingHome);}
      }
    }
    function refreshDeferred(){clearTimeout(timer);if(shell.isConnected)timer=setTimeout(()=>document.hidden||busy?refreshDeferred():refresh(false),4000);}
    function form(actionLabel,fields,run){
      const f=h('form',null,'s8-panel'),b=h('button',actionLabel,'s8-primary');b.type='submit';f.append(...fields,b);
      f.addEventListener('submit',calling(async ev=>{ev.preventDefault();if(busy)return;busy=true;b.disabled=true;try{await run();}finally{busy=false;b.disabled=false;}}));return f;
    }
    function input(type,limit,value=''){const i=h('input');i.type=type;i.value=value;if(limit)i.maxLength=limit;return i;}
    function circleQuizCard(invite){return {kind:'circleQuiz',title:'圈内头脑王者',params:{gardenId:invite.gardenId,match:invite.id}};}
    function incoming(latest,previous){
      let quickRoom;
      const circle=latest.groups.find(g=>g.quizInvite&&g.quizInvite.id!==previous.groups.find(old=>old.id===g.id)?.quizInvite?.id);
      if(circle){
        delete alert.dataset.quickRoom;
        alert.replaceChildren(h('span',displayName(circle.quizInvite.host,circle.quizInvite.hostName)+' 在'+circle.name+'邀你答五题'),window.LycheeSocialTools.inviteButton(ui,circleQuizCard(circle.quizInvite),true,'进入圈内对局'),btn('关闭',()=>notice('')));
        return;
      }
      const reading=(kind,id)=>quick.active(kind,id)||!quick.isOpen()&&route.view===kind&&route.params.id===id;
      const changed=(kind,collection,old)=>collection.find(c=>!reading(kind,c.id)&&c.unread>(old.find(p=>p.id===c.id)?.unread||0));
      const group=changed('group',latest.groups,previous.groups),friend=changed('dm',latest.friends,previous.friends);
      const invited=latest.friends.find(f=>f.unreadInvite && f.unreadInvite.id!==previous.friends.find(old=>old.id===f.id)?.unreadInvite?.id);
      const game=invited&&window.LycheeSocialTools.gameCard(invited.unreadInvite.body);
      if(game&&!reading('dm',invited.id)){
        delete alert.dataset.quickRoom;
        alert.replaceChildren(h('span',displayName(invited.id,invited.name)+' 邀你玩'+game.title),window.LycheeSocialTools.inviteButton(ui,game,true,'进入房间'),btn('关闭',()=>notice('')));
        return;
      }
      let title,open;
      if(group){quickRoom='group:'+group.id;title=group.name+(group.mentioned?' 有人 @ 你':' 有新群消息');open=()=>quick.open('group',group.id);}
      else if(friend){quickRoom='dm:'+friend.id;title=displayName(friend.id,friend.name)+' 发来新消息';open=()=>quick.open('dm',friend.id);}
      else if(latest.unread.drawing>(previous.unread.drawing||0)){title='荔枝园有新留画';open=()=>tab('garden');}
      else if(latest.unread.garden>previous.unread.garden){title='荔枝园有新消息';open=()=>tab('garden');}
      if(!open)return;
      alert.dataset.quickRoom=quickRoom||'';
      alert.replaceChildren(btn(title+'　查看',open),btn('关闭',()=>notice('')));
    }
    function homeView(){
      const actions=h('div',null,'s8-plus-menu');actions.hidden=true;
      const create=btn('＋',()=>{actions.hidden=!actions.hidden;create.setAttribute('aria-expanded',String(!actions.hidden));},'s8-header-icon');
      create.setAttribute('aria-label','创建或加入群聊');create.setAttribute('aria-expanded','false');
      actions.append(btn('创建群聊',()=>go('createGroup')),btn('加入群聊',()=>go('joinGroup')));
      header('荔圈',create);main.append(actions);
      const choices=home.bannerGoals||home.goals,goal=choices.find(g=>g.id===home.selectedGoalId)||(choices.length===1?choices[0]:null);
      const picker=h('div',null,'s8-panel');picker.hidden=true;
      const card=btn('',()=>{if(choices.length>1){picker.hidden=!picker.hidden;card.setAttribute('aria-expanded',String(!picker.hidden));}else go('goals');},'s8-card s8-hero');
      const content=h('span');content.append(h('small','我的约定'),h('b',goal?goal.title:(choices.length?'选择展示的约定':'暂无约定')));
      if(goal){
        const shared=goal.source==='shared',d=new Date(goal.due);
        const month=shared?Number(goal.date.slice(5,7)):d.getMonth()+1;
        const day=shared?Number(goal.date.slice(8,10)):d.getDate();
        content.append(h('span',month+'月'+day+'日　'+(shared?goal.groupName:timeOf(goal.due))),clock.show(goal.due,true));
      }
      card.append(content,h('i','›','s8-hero-arrow'));const threads=h('div',null,'s8-thread-list');main.append(card,picker,heading('最近消息'),threads);
      if(choices.length>1){
        card.setAttribute('aria-expanded','false');
        picker.append(h('h2','选择首页展示的约定'));
        for(const option of choices)picker.append(row(option.title,option.groupName||'我的计划',calling(async()=>{await mutate('goalSelect',{id:option.id});await refresh(true);})));
      }
      const chats=[...home.groups.map(g=>({...g,group:true})),...home.friends];
      chats.sort((a,b)=>(b.lastMessage?.created||0)-(a.lastMessage?.created||0)||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
      for(const c of chats){
        const last=c.lastMessage,kind=c.group?'群聊':'私聊';
        const gameSummary=last&&!c.group&&window.LycheeSocialTools.gameCard(last.body);
        const name=c.group?c.name:displayName(c.id,c.name);
        const summary=gameSummary?'[游戏邀请] '+gameSummary.title:last?(c.group&&last.name?displayName(last.authorId,last.name)+'：':'')+last.body:(c.group?'还没有群消息':'开始和好友聊天');
        const b=row(name,(c.mentioned?'[有人 @ 你] ':'')+summary,()=>go(c.group?'group':'dm',{id:c.id}),c.group?c.cover:null,{kind,unread:c.unread,time:listTime(last?.created)});
        if(!c.group)b.firstChild.replaceWith(appearance.avatar(c));b.dataset.conversation=c.id;threads.append(b);
        for(const invite of c.quizInvites||(c.quizInvite?[c.quizInvite]:[])){
          const panel=h('div',null,'pg-home-invitation');
          panel.append(h('span',displayName(invite.host,invite.hostName)+' 邀你在本群答五题'),window.LycheeSocialTools.inviteButton(ui,circleQuizCard(invite),true,'进入圈内对局'));
          threads.append(panel);
        }
        const game=c.unreadInvite&&window.LycheeSocialTools.gameCard(c.unreadInvite.body);
        if(game){
          const invitation=h('div',null,'pg-home-invitation');
          invitation.append(h('span',name+' 邀你玩'+game.title),window.LycheeSocialTools.inviteButton(ui,game,true,'进入房间'));
          threads.append(invitation);
        }
      }
      if(!chats.length)main.append(h('p','还没有会话。可以添加好友或创建群聊。','s8-panel'));
    }
    function joinGroup(){
      header('加入群聊');const code=input('text',64);code.required=true;code.autocapitalize='none';code.spellcheck=false;
      main.append(form('加入群聊',[formField('群邀请码',code)],async()=>{
        const id=await access.joinGroup(code.value.trim());await go('group',{id},true);
      }));
    }
    function friends(view){
      if(view==='friendAdd'){
        header('添加好友');const target=input('text',24),result=h('section');target.required=true;target.autocomplete='off';
        main.append(form('查找好友',[formField('对方的账号名或好友备注',target)],async()=>{
          const query=target.value.trim();
          const matches=query?home.friends.filter(friend=>friend.remark?.includes(query)):[];
          const {match}=query&&!matches.length&&query.length<=14?await api.read('friendLookup',{name:query}):{};
          if(match&&!matches.some(friend=>friend.id===match.id))matches.push(match);
          result.replaceChildren(heading('搜索结果'));
          if(!matches.length){result.append(h('p','没有找到这个账号或备注。','s8-panel'));return;}
          for(const person of matches){
            const box=h('div',null,'s8-panel s8-contact');box.append(appearance.avatar(person),h('strong',displayName(person.id,person.name)));result.append(box);
            const existing=home.friends.some(f=>f.id===person.id),request=home.requests.find(r=>r.id===person.id);
            if(existing)box.append(btn('好友资料',()=>go('friendProfile',{id:person.id})));
            else if(request)box.append(btn(request.direction==='incoming'?'处理申请':'已申请',()=>go('friendRequests')));
            else box.append(btn('发申请',calling(async()=>{await mutate('friendRequest',{accountId:person.id});await go('friendRequests',{},true);})));
          }
        }),result);return;
      }
      if(view==='friendRequests'){
        header('好友申请');
        for(const req of home.requests){const box=h('div',null,'s8-panel s8-contact');box.append(appearance.avatar(req),h('strong',req.name),h('small',req.direction==='incoming'?'想加你为好友':'已发送申请'));
          if(req.direction==='incoming')for(const [label,action] of [['同意','friendAccept'],['忽略','friendDecline']])box.append(btn(label,calling(async()=>{await mutate(action,{accountId:req.id});await refresh(true);})));main.append(box);}
        if(!home.requests.length)main.append(h('p','暂无好友申请。','s8-panel'));return;
      }
      header('我的好友');main.append(row('添加好友','查找对方的账号名',()=>go('friendAdd'),'/mobile/nav-chat-on.webp'),row('好友申请','待处理 '+home.requests.filter(r=>r.direction==='incoming').length+' 条',()=>go('friendRequests'),'/mobile/ai-icon-write.webp'),heading('联系人'));
      for(const f of home.friends){const button=row(displayName(f.id,f.name),'查看资料',()=>openPerson(f.id));button.firstChild.replaceWith(appearance.avatar(f));main.append(button);}
      if(!home.friends.length)main.append(h('p','双方同意后，好友会出现在这里。','s8-panel'));
    }
    function groupForm(id,data){
      const creating=!id,title=input('text',40);title.required=true;header(creating?'创建群聊':'邀请好友');
      const fields=creating?[formField('群名称',title)]:[],checks=[],clientId=window.LycheeSocialApi.requestId();
      const members=new Set((data?.members||[]).map(m=>m.id));fields.push(h('h3','从好友中选择'));
      for(const f of home.friends.filter(x=>!members.has(x.id))){
        const cb=input('checkbox');cb.value=f.id;const l=h('label',null,'s8-check');l.append(cb,document.createTextNode(displayName(f.id,f.name)));fields.push(l);checks.push(cb);
      }
      main.append(form(creating?'创建':'邀请加入',fields,async()=>{const friendIds=checks.filter(x=>x.checked).map(x=>x.value);
        const result=creating?await mutate('groupCreate',{name:title.value,friendIds,clientId}):await mutate('groupInvite',{groupId:id,friendIds});
        await go('group',{id:creating?result.id:id},true);}));
    }
    function members(id,data){
      const g=data.group;
      header('群资料');
      const section=h('section',null,'s8-group-overview'),backdrop=h('img',null,'s8-group-hero');
      backdrop.src=g.heroUrl||'/mobile/orchard-courtyard.jpg';backdrop.alt='';
      if(g.hasCustomHero===false||!g.heroUrl)backdrop.classList.add('s8-group-hero-default');
      const info=h('div',null,'s8-group-info'),labels=h('div');
      labels.append(h('h2',g.name),h('small',g.subtitle||''));
      info.append(photo(g.avatarUrl||g.cover,g.name+'群头像'),labels);
      section.append(backdrop,info);main.append(section);
      const people=row('群成员',data.members.length+' 人',()=>go('groupMembers',{id}));
      people.setAttribute('aria-label','群成员');
      const heads=h('div',null,'s8-member-strip');
      for(const m of data.members.slice(0,6))heads.append(memberChip(m,id));
      main.append(people,heads,row('邀请好友','选择要邀请的好友',()=>go('inviteGroup',{id})),
        row('群设置','群名、简介和邀请码',()=>go('groupEdit',{id}),'/mobile/nav-me-on.webp'),
        row('群头像与主图','选择照片或使用 AI 生图',()=>go('groupArt',{id,kind:'avatar'}),g.avatarUrl||g.cover));
      if(data.pin)main.append(row('置顶消息',data.pin.body,()=>go('group',{id,locate:true})));
      main.append(row('聊天图片','最近聊天中的图片',()=>go('groupPhotos',{id}),'/mobile/garden-feed.webp'),
        btn('退出群聊',calling(async()=>{if(confirm('退出此群？现有好友关系会保留。')){await mutate('groupLeave',{groupId:id});await tab('home');}})));
    }
    function memberChip(person,id){
      const b=btn('',()=>openPerson(person.id,id),'s8-member-chip');
      const name=displayName(person.id,person.name);
      b.setAttribute('aria-label','查看'+name+'的资料');
      b.append(appearance.avatar(person),h('small',name));return b;
    }
    function groupMembers(id,data){
      header('群成员（'+data.members.length+'）');
      for(const person of data.members){
        const item=row(displayName(person.id,person.name),person.role==='owner'?'群主':'成员',()=>openPerson(person.id,id));
        item.firstChild.replaceWith(appearance.avatar(person));main.append(item);
      }
    }
    function groupEdit(id,data){
      const g=data.group;header('群设置');
      const name=input('text',40,g.name),subtitle=input('text',80,g.subtitle||'');name.required=true;
      main.append(form('保存群资料',[formField('群聊名称',name),formField('群简介',subtitle)],async()=>{
        try{await mutate('groupEdit',{groupId:id,revision:g.revision,name:name.value.trim(),subtitle:subtitle.value.trim()});}
        catch(e){if(e.status===409){await refresh(true);notice('群资料刚更新过，请核对后再保存。');return;}throw e;}
        await back();
      }));
      const panel=h('section',null,'s8-panel'),code=h('code'),actions=h('div',null,'s8-actions');panel.append(h('h2','群邀请码'),code,actions);main.append(panel);
      function show(value){
        code.textContent=value||'';actions.replaceChildren();
        const update=btn(value?'更换邀请码':'获取邀请码',calling(async()=>{
          if(value&&!confirm('更换后原邀请码立即失效，已加入的成员不受影响。'))return;
          update.disabled=true;try{const result=await mutate('groupInviteCode',{groupId:id,rotate:!!value});if(panel.isConnected)show(result.code);}finally{update.disabled=false;}
        }));
        if(value&&navigator.clipboard?.writeText)actions.append(btn('复制邀请码',calling(async()=>{await navigator.clipboard.writeText(value);notice('已复制邀请码');})));
        actions.append(update);
      }
      const read=calling(async()=>{const result=await api.read('groupInviteCode',{id});if(panel.isConnected)show(result.code);});
      actions.append(btn('查看邀请码',read));
    }
    function groupArt(id,data,kind){
      let g=data.group;header('群头像与主图');
      const tabs=h('div',null,'s8-goal-tabs');main.append(tabs);
      for(const [key,label] of [['avatar','群头像'],['hero','群主图']]){
        const b=btn(label,()=>{if(key!==kind)go('groupArt',{id,kind:key},true);});b.setAttribute('aria-pressed',String(kind===key));tabs.append(b);
      }
      main.append(window.LycheeGroupArt.editor(ui,g,kind,async picture=>{
        try{await mutate('groupEdit',{groupId:id,revision:g.revision,name:g.name,subtitle:g.subtitle||'',[kind]:picture});}
        catch(e){
          if(e.status!==409)throw e;
          g=(await api.read('group',{id})).group;
          throw Error('群资料刚有变化，已保留预览。再次确认可使用这张图片。');
        }
        if(route.view==='groupArt'&&route.params.id===id&&route.params.kind===kind)await back();
      }));
    }
    function legacy(gardenId,detail,history=false,match){
      if(detail==='history'||detail==='garden')return go('history',{id:gardenId});
      return go('tool',{gardenId,dest:detail,history,match,tab:section()});
    }
    function tools(){
      const playing=route.view==='chatGames';header(playing?'一起玩':'工具箱');
      const sections=[['日常工具',['wheel','diet','tasks','focus','ledger']],['一起玩',['drawing','quiz','gomoku','soup','riddles','runner']],['AI 工具',['ai-chat','ai-image']]];
      for(const [label,destinations] of sections){
        if(playing&&label!=='一起玩')continue;
        const grid=h('div',null,label==='一起玩'?'s8-grid s8-grid-play':'s8-grid');main.append(heading(label),grid);
        for(const dest of destinations){if(dest==='drawing'&&!drawingEnabled())continue;const [,title,art]=toolLinks.find(x=>x[0]===dest);const button=btn('',()=>openTool(dest),'s8-tool');button.append(photo(art));
          if(dest==='runner'){
            const caption=h('span',null,'s8-game-card-name');caption.append(h('b','荔枝酷跑'),h('small','Demo 版'));
            button.setAttribute('aria-label',title);button.append(caption);
          }else button.append(h('b',title));
          grid.append(button);}
      }
    }
    function openTool(dest){
      if(dest==='drawing')return go('drawModes');if(dest==='tree')return go('tree');if(dest==='goal')return go('goals');if(dest==='question')return go('feed',{kind:'questions'});
      return go('tool',{dest});
    }
    function me(settings=false){
      header(settings?'设置':'我');
      if(!settings){
        const profile=btn('',()=>go('profile'),'s8-profile s8-hero'),identity=window.LycheeSocialPersonal.identity(ui,profile);main.append(profile);void identity.load();
        main.append(row('我的好友',home.friends.length+' 位好友',()=>go('friends'),'/mobile/nav-chat-on.webp'),heading('设置'),
          row('提醒与通知','消息提醒与通知记录',()=>go('notifications'),'/mobile/ai-icon-write.webp'),
          row('头像与主题','头像、主题和聊天壁纸',()=>go('style'),'/mobile/face-0.webp'),
          row('账号公告','近期更新与历史公告',()=>go('notices'),'/mobile/tile-goal.webp'),
          row('设置','版本、检查更新与账号',()=>go('settings'),'/mobile/nav-me-on.webp'));
        return;
      }
      const win=document.body.dataset.app==='/windows/phone.js',android=window.lycheeAndroidShellVersion,webVersion=document.body.dataset.clientBuild;
      const block=h('section',null,'s8-panel'),label=android?'安卓 A'+android:(win?'Windows W':'手机网页 V')+webVersion;
      block.append(h('h2','当前版本'),h('p',label,'settings-version'));
      if(android){block.append(h('small','手机网页 V'+webVersion));const link=h('a','检查安卓更新','s8-upgrade');link.href='lychee-android://settings/update';block.append(link);}
      if(win&&window.LycheeDesktopUpdate)block.append(btn('检查更新',()=>window.LycheeDesktopUpdate.check()));
      if(!win){
        const status=h('p','','s8-muted'),check=btn(android?'检查网页更新':'检查更新',calling(async()=>{
          const r=await fetch('/mobile/version.txt',{cache:'no-store',credentials:'same-origin'});if(!r.ok)throw Error('暂时无法检查网页更新，请稍后重试。');
          const version=(await r.text()).trim();if(!/^\d+\.\d+\.\d+$/.test(version))throw Error('暂时无法确认网页版本。');
          status.replaceChildren();if(version===webVersion)status.textContent='已是最新版本 V'+version;
          else status.append(document.createTextNode('新版本 V'+version+'　'),btn('刷新更新',()=>location.reload()));
        }));block.append(check,status);
      }
      main.append(block,row('账号公告','查看更新历史',()=>go('notices'),'/mobile/tile-goal.webp'),btn('退出登录',()=>access.logout()));
    }
    function noticesView(data){
      header('账号公告');
      for(const note of data||[]){
        const card=h('article',null,'s8-panel');card.append(h('h2',note.title),h('p',note.body,'s8-notice-text'));
        if(note.read)card.append(h('small','已读'));
        else card.append(btn('标为已读',calling(async()=>{await access.readNotice(note.id);await refresh(true);})));
        main.append(card);
      }
      if(!data?.length)main.append(h('p','暂无公告。','s8-panel'));
    }
    function render(view,params,data,keepComposer=false){
      clock.stop();
      shell.querySelector('.s8-room-pin')?.remove();
      if(!keepComposer)shell.querySelector('.s8-composer')?.remove();
      shell.dataset.drawingMode=['drawLobby','drawRoom'].includes(view)?params.mode||'timed':'';
      shell.dataset.playScene=String(view==='chatGames'||['drawModes','drawLobby','drawRoom'].includes(view)||view==='tool'&&['soup','riddles','quiz','gomoku'].includes(params.dest));
      main.replaceChildren();main.style.height='';shell.dataset.view=view;scroll.classList.remove('s8-has-legacy');if(view==='home')return homeView();
      if(view.startsWith('draw')){
        let active=true,unmount=null;
        if(disposeTool)disposeTool();
        disposeTool=()=>{active=false;if(unmount)unmount();};
        header('好友画室');
        const loading=h('p','正在打开画室…','s8-panel');main.append(loading);
        Promise.all(drawingFiles.map(loadDrawingFile)).then(()=>{
          if(!active||!shell.isConnected)return;
          main.replaceChildren();unmount=window.LycheeDrawing.mount(ui,view,params);
        }).catch(()=>{
          if(!active||!shell.isConnected)return;
          main.replaceChildren(h('p','画室资源暂未载入，请重试。','s8-panel'),btn('重新打开画室',()=>go(view,params,true)));
        });
        return;
      }
      if(['goals','goalEdit','goalDetail'].includes(view))return window.LycheeSocialGarden.render(ui,view,home);
      if(view==='joinGroup')return joinGroup();if(['friends','friendRequests','friendAdd'].includes(view))return friends(view);
      if(view==='friendProfile')return window.LycheeSocialPersonal.friend(ui,data);
      if(view==='wallRestore')return window.LycheeSocialPersonal.restore(ui);
      if(view==='createGroup'||view==='inviteGroup')return groupForm(params.id,data);
      if(view==='members')return members(params.id,data);
      if(view==='groupMembers')return groupMembers(params.id,data);
      if(view==='groupEdit')return groupEdit(params.id,data);
      if(view==='groupArt')return groupArt(params.id,data,params.kind||'avatar');
      if(view==='groupPhotos'){
        header('聊天图片');const endpoint=window.LycheeSocialAppearance.endpoint(home.me.id,params.id,'camp')+'?image=';
        const items=data.messages.filter(m=>(m.imageUrl?.startsWith(endpoint)||m.imageUrl?.startsWith('/api/v8/social?view=groupPhoto&'))&&m.body!=='消息已撤回');
        if(!items.length)main.append(h('p','最近聊天中暂无图片。','s8-panel'));
        const gallery=h('div',null,'s8-room-photos');for(const msg of items){
          const link=h('a');link.href=msg.imageUrl;link.target='_blank';link.rel='noopener';link.append(photo(msg.imageUrl,displayName(msg.authorId,msg.name)+'的群聊图片'));gallery.append(link);
        }main.append(gallery);return;
      }
      if(view==='group'||view==='dm')return window.LycheeSocialChat.display(ui,view,params.id,data,drafts,keepComposer);
      if(view==='tools'||view==='chatGames')return tools();if(view==='me'||view==='settings')return me(view==='settings');
      if(view==='style')return window.LycheeSocialPersonal.appearance(ui);
      if(view==='profile')return window.LycheeSocialPersonal.profile(ui);
      if(view==='funStatus')return window.LycheeSocialPersonal.funStatus(ui);
      if(view==='notifications')return window.LycheeSocialPersonal.notifications(ui);
      if(view==='notices')return noticesView(data);
      if(view==='tool'){disposeTool=window.LycheeSocialTools.mount(ui,params);return;}
      if(view==='history'){
        const group=home.groups.find(g=>g.id===params.id);header(group?group.name+' · 原圈资料':'原圈资料');
        if(!group){main.append(h('p','你已不在这个群里。'));return;}
        for(const [detail,label] of [['circle','原群聊与照片'],['feed','原圈园中事'],['question','原圈问一问'],['goal','原圈约定'],['tree','原圈荔枝树'],['album','原圈相册'],['me','原圈个人资料和记录'],['tools','原圈工具箱']]){
          main.append(row(label,group.name,()=>legacy(group.id,detail,true)));
        }
        return;
      }
      header(({garden:'荔枝园',feed:params.kind==='questions'?'问一问':'园中事',post:params.kind==='questions'?'问题与回答':'动态与评论',tree:'我的荔枝树'})[view]);
      window.LycheeSocialGarden.render(ui,view,data||home);
    }
    if(bridge){
      bridge.addEventListener('message',event=>{
        if(!shell.isConnected)return;
        if(event.data==='notify:active'){nativeActive=true;drawingUpdates.dispatchEvent(new Event('change'));}
        else if(event.data==='notify:inactive')nativeActive=false;
        else if(event.data!=='notify:poll')return;
        if(foreground()&&home&&unannounced)showIncoming(home);
        if(foreground())quick.foregroundChanged();
        if(!busy&&!refreshing&&home)void refresh();
      });
      bridge.postMessage('notify:state');
    }
    let edge,lastEdgeBack=-Infinity;
    const androidShell=()=>!!window.lycheeAndroidShellVersion;
    function markAndroid(){
      if(window.lycheeAndroidShellVersion)document.documentElement.classList.add('lychee-android-navigation');
    }
    markAndroid();
    let pendingDrawingEntry=false;
    window.addEventListener('lychee:android-ready',()=>{
      markAndroid();
      if(!drawingEnabled()&&route.view.startsWith('draw'))tab(section());
      else if(pendingDrawingEntry&&route.view==='home'&&drawingEnabled()){pendingDrawingEntry=false;openDrawingLink();void refresh(true);}
      else if(['garden','tools','chatGames'].includes(route.view))void refresh(true);
    },{once:true});
    function androidBack(native=false){
      if(native){
        edge=null;
        if(performance.now()-lastEdgeBack<250){lastEdgeBack=-Infinity;return true;}
      }
      if(!androidShell()||!shell.isConnected)return false;
      if(quick.close())return true;
      const remarkDialog=shell.querySelector('dialog.s8-remark-dialog[open]');
      if(remarkDialog){if(!remarkDialog.dataset.saving)remarkDialog.close();return true;}
      const picker=shell.querySelector('dialog.pg-invite-picker[open]');if(picker){picker.close();return true;}
      if(window.LycheeSocialChat.closePhoto())return true;
      const menu=shell.querySelector('.s8-menu-scrim');
      if(menu){menu.remove();return true;}
      if(route.view==='drawRoom'&&bar.querySelector('.s8-back')){bar.querySelector('.s8-back').click();return true;}
      if(!stack.length&&route.view==='home')return false;
      back();return true;
    }
    // The native system gesture cancels the WebView touch stream. Only a
    // completed in-page stroke may handle the three-button navigation case.
    window.lycheeSocialAndroidBack=()=>androidBack(true);
    shell.addEventListener('touchstart',e=>{
      edge=null;
      const inGame=route.view==='tool'&&['quiz','gomoku','soup','riddles','runner'].includes(route.params.dest);
      if(!androidShell()||inGame||e.touches.length!==1||e.target.closest('iframe,canvas,input,textarea,select,[role=slider],.s8-emoji-tabs'))return;
      const t=e.touches[0], side=t.clientX<=20?1:t.clientX>=innerWidth-20?-1:0;
      if(side)edge={id:t.identifier,x:t.clientX,y:t.clientY,side};
    },{passive:true});
    shell.addEventListener('touchmove',e=>{
      if(!edge)return;
      const t=e.touches[0];
      if(e.touches.length!==1||Math.abs(t.clientY-edge.y)>32){edge=null;return;}
      if((t.clientX-edge.x)*edge.side>20&&e.cancelable)e.preventDefault();
    },{passive:false});
    shell.addEventListener('touchcancel',()=>{edge=null;});
    shell.addEventListener('touchend',e=>{
      const start=edge;edge=null;if(!start)return;
      const t=e.changedTouches[0];
      if(t.identifier===start.id&&(t.clientX-start.x)*start.side>=64&&Math.abs(t.clientY-start.y)<=32&&androidBack()){
        lastEdgeBack=performance.now();
        if(e.cancelable)e.preventDefault();
      }
    },{passive:false});
    function openDrawingLink(){
      const query=new URLSearchParams(location.search),drawingLink=query.get('drawing'),mode=query.get('mode'),id=query.get('room');
      if(drawingLink==='garden'||drawingLink==='games'){stack.push({view:drawingLink==='garden'?'garden':'tools',params:{}});route={view:drawingLink==='garden'?'drawFeed':'drawModes',params:{}};}
      if(drawingLink==='room'&&['timed','relay','bluff'].includes(mode)&&/^[0-9a-f-]{36}$/i.test(id||'')){stack.push({view:'tools',params:{}},{view:'drawModes',params:{}},{view:'drawLobby',params:{mode}});route={view:'drawRoom',params:{id,mode}};}
    }
    if(initialGroup)route={view:'group',params:{id:initialGroup}};
    else if(drawingEnabled())openDrawingLink();
    else pendingDrawingEntry=new URLSearchParams(location.search).has('drawing');
    refresh(true);
    return {go,home:()=>tab('home')};
  }
  window.LycheeSocial={mount};
})();
