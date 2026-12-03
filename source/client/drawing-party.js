(function(){
  'use strict';
  const names={timed:'限时猜画',relay:'传画接龙',bluff:'真假画名'};
  const hints={timed:'一人画，大家抢着猜',relay:'一句话，一幅画，接着传',bluff:'给画起个名，猜猜谁是真的'};
  const phases={waiting:'等待好友',choose:'选词',draw:'作画',phrase:'写下开场词',illustrate:'接棒作画',caption:'看画写词',fakes:'写下假画名',vote:'投票选真名',reveal:'本轮揭晓',finished:'本局成绩',album:'展开画册'};
  const pictures={garden:'draw-header',modes:'draw-title'};
  const stamp=t=>new Date(t).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false});
  function mount(ui,route,params={}){
    const {h}=ui,root=h('section',null,'dp-screen'),content=h('div',null,'dp-content'),status=h('p','','dp-status');status.setAttribute('role','status');
    ui.main.append(root);root.append(content,status);
    let live=true,busy=false,refreshing=false,room=null,signature='',watch=null,watchRev=-1,clock=null,offset=0,inkTimer=0,revision=0,board=null,sendInk=null;
    let selected=null,posts=[],now=0,lastLoad=0;
    const mode=params.mode;
    const key=()=>window.LycheeSocialApi.requestId();
    const art=(file,alt,cls)=>{const img=h('img',null,cls);img.src='/client/'+file+'.webp';img.alt=alt||'';return img;};
    const action=(label,fn,cls)=>ui.btn(label,async()=>{if(busy)return;busy=true;status.textContent='';try{await fn();}catch(e){if(live)status.textContent=e.message;}finally{busy=false;}},cls||'dp-button');
    const nav=(r,p)=>ui.go(r,p||{});
    const field=(placeholder,submit,label)=>{const form=h('form',null,'dp-form'),input=h('input'),b=h('button',label,'dp-button');input.placeholder=placeholder;input.maxLength=40;input.autocomplete='off';input.required=true;input.setAttribute('aria-label',placeholder);b.type='submit';form.append(input,b);form.onsubmit=async e=>{e.preventDefault();if(busy||!input.value.trim())return;busy=true;b.disabled=true;status.textContent='';try{await submit(input.value.trim());}catch(error){if(live)status.textContent=error.message;}finally{busy=false;b.disabled=false;}};return form;};
    const panel=()=>h('article',null,'dp-panel');
    const label=(s)=>h('p',s,'dp-copy');
    const boardFor=(data,edit=false,fn)=>window.LycheeDrawingBoard(ui,data,edit,fn);
    const empty=s=>content.append(label(s));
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
        card.append(head);if(!large){const b=action('',()=>{selected=p.id;paintFeed({now,posts});},'dp-mini');b.setAttribute('aria-label','查看'+p.name+'的留画');b.append(boardFor(p.board).root,label(p.revealed?'已揭晓 · '+p.answer:p.total?p.total+' 位好友已猜':'等第一位好友来猜'));card.append(b);return card;}
        card.append(boardFor(p.board).root);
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
      const me=s.me,person=id=>s.players.find(p=>p.id===id)?.name||'好友',mine=s.artist===me;
      offset=s.now-Date.now();room=s;
      const mark=JSON.stringify([s.serial,s.phase,s.players,s.ready,s.correct,s.guess,s.fake,s.vote,s.likes,s.member]);
      if(mark===signature){if(watch&&s.rev!==watchRev){watch.set(s.board||[]);watchRev=s.rev;}tick();return;}
      // A teammate's guess changes the scoreboard mid-stroke. Keep the artist's active canvas intact.
      const kept=board&&board.root.isConnected&&board.serial===s.serial?board:null;
      signature=mark;watch=null;clock=null;board=kept;
      if(!kept){clearTimeout(inkTimer);inkTimer=0;sendInk=null;}
      const oldField=content.querySelector('input:focus'),oldText=oldField?.value,oldLabel=oldField?.placeholder;
      content.replaceChildren();const page=panel();content.append(page);
      if(oldField)queueMicrotask(()=>{const input=content.querySelector('input');if(input&&input.placeholder===oldLabel){input.value=oldText;input.focus();}});
      page.append(h('h2',names[s.mode]));const strip=h('div',null,'dp-foot');clock=h('b','','dp-timer');strip.append(h('strong',phases[s.phase]),clock);page.append(strip);tick();
      if(s.phase==='waiting'){
        page.append(label(s.players.map(p=>p.name+(p.id===me?'（你）':'')+(p.id===s.host?'（房主）':'')).join('、')),label('好友可在同一玩法里加入这个房间。'));
        page.append(action('复制房间链接',async()=>{const link=new URL(location.href);link.search='';link.searchParams.set('drawing','room');link.searchParams.set('room',s.id);link.searchParams.set('mode',s.mode);if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(link.href);status.textContent='已复制房间链接';}else status.textContent=link.href;},'dp-link'));
        if(!s.member)page.append(action('加入房间',async()=>{await ui.mutate('drawJoin',{id:s.id});await refresh(true);}));
        else {if(me===s.host)page.append(action('开始游戏',()=>send('start')));page.append(action('退出房间',async()=>{await ui.mutate('drawLeave',{id:s.id});nav('drawLobby',{mode:s.mode});},'dp-link'));}return;
      }
      if(s.phase==='finished'||s.phase==='album'){
        if(s.phase==='album')for(const [i,book] of s.books.entries()){
          const section=panel();section.append(h('h3',s.players[i].name+' 的接龙画册'));
          for(const step of book){section.append(label(person(step.by)),step.kind==='drawing'?boardFor(step.value).root:h('strong',step.value));}
          if(s.players[i].id!==me&&s.likes[me]===undefined)section.append(action('喜欢这本',()=>send('like',{index:i})));page.append(section);
        }
        const ordered=s.players.slice().sort((a,b)=>b.score-a.score);page.append(h('h3',s.phase==='album'?'画册获赞':'本局赢家 · '+ordered.filter(p=>p.score===ordered[0].score).map(p=>p.name).join('、')),label(ordered.map(p=>p.name+' '+p.score+(s.phase==='album'?' 赞':' 分')).join('　')));
        if(me===s.host)page.append(action('再玩一局',()=>send('again')));return;
      }
      page.append(label('第 '+(s.turn+1)+' / '+s.players.length+(s.mode==='relay'?' 棒':' 轮　'+person(s.artist)+' 作画')));
      const editable=(data)=>{if(kept){page.append(kept.root);return;}page.append(colorBoard(data,s.rev));board.serial=s.serial;};
      if(s.mode==='relay'){
        if(s.previous)page.append(s.previous.kind==='drawing'?boardFor(s.previous.value).root:h('h3',s.previous.value));
        if(s.ready){page.append(label('已交棒，等其他好友。'));return;}
        if(s.phase==='illustrate'){editable(s.draft||[]);page.append(action('交给下一位',()=>send('submit',{board:board.get()})));}
        else page.append(field(s.phase==='phrase'?'写一句让好友画':'看画写下一句',text=>send('submit',{text}),'交棒'));return;
      }
      if(s.phase==='choose'){
        if(mine)for(const word of s.choices)page.append(action(word,()=>send('choose',{text:word})));
        else page.append(label('画手正在选题。'));return;
      }
      if(s.phase==='draw'&&mine){page.append(h('h3','题目 · '+s.answer));editable(s.board);
        if(s.mode==='bluff')page.append(action('画好了',()=>send('submit',{board:board.get()})));
      }else page.append(observe(s.board,s.rev));
      if(s.phase==='draw'&&!mine&&s.mode==='timed'){
        if(s.correct.includes(me))page.append(label('猜中了！'));else {if(s.guess)page.append(label('刚才猜了「'+s.guess+'」，再试一次。'));page.append(field('猜猜是什么',text=>send('guess',{text}),'猜一猜'));}
      }
      if(s.mode==='bluff'&&s.phase==='draw'&&!mine)page.append(label('看好友作画，画好后为它起个假画名。'));
      if(mine&&['vote','fakes'].includes(s.phase))page.append(label(s.phase==='vote'?'好友正在选择真正的画名。':'好友正在给画起假名字。'));
      if(s.phase==='fakes'&&!mine)page.append(s.fake?label('已交画名，等好友。'):field('起一个以假乱真的画名',text=>send('fake',{text}),'交画名'));
      if(s.phase==='vote'&&!mine){if(s.vote)page.append(label('已投票。'));else for(const o of s.options.filter(o=>!o.own))page.append(action(o.name,()=>send('vote',{option:o.id})));}
      if(s.phase==='reveal'){
        page.append(h('h3','谜底 · '+s.answer),label(s.players.map(p=>p.name+' +'+(s.points[p.id]||0)).join('　')));
        for(const o of s.ballot||[]){const picked=Object.entries(s.votes||{}).filter(([,id])=>id===o.id).map(([id])=>person(id));page.append(label(o.name+'　'+(o.real?'真正画名':o.authors.map(person).join('、')||'备选画名')+(picked.length?' · '+picked.join('、')+' 投了票':'')));}
      }
    }
    function tick(){if(clock&&room)clock.textContent=room.deadline?Math.max(0,Math.ceil((room.deadline-Date.now()-offset)/1000))+' 秒':'';}
    function paintLobby(rows){
      const mark=JSON.stringify(rows);if(signature===mark)return;signature=mark;content.replaceChildren();
      const head=panel();head.append(h('h2',names[mode]),label(hints[mode]),label(mode==='timed'?'2–6 人 · 轮流作画，猜中得分':'3–6 人 · 好友一起开局'));content.append(head);
      const idempotent=key();head.append(action('开个房间',async()=>{const r=await ui.mutate('drawCreate',{mode,key:idempotent});nav('drawRoom',{id:r.id,mode});}));
      content.append(h('h3','好友的房间'));if(!rows.length)empty('还没有房间。开一间，好友就能加入。');
      for(const item of rows){const row=panel();row.append(h('b',item.players.find(p=>p.id===item.host)?.name+' 的房间'),label(item.players.length+' 人 · '+phases[item.phase]),action(item.member?'回到房间':'去加入',()=>nav('drawRoom',{id:item.id,mode})));content.append(row);}
    }
    async function refresh(force=false){
      if(!live||refreshing&&!force)return;const serial=++lastLoad;refreshing=true;
      try{
        if(route==='drawFeed'){const d=await ui.api.read('drawFeed');if(live&&serial===lastLoad&&(force||!content.querySelector('input:focus')))paintFeed(d);}
        if(route==='drawLobby'){const d=await ui.api.read('drawLobby',{mode});if(live&&serial===lastLoad)paintLobby(d.rooms);}
        if(route==='drawRoom'){const d=await ui.api.read('drawRoom',{id:params.id,...(room?.version?{version:room.version}:{})});if(live&&serial===lastLoad){if(d.unchanged){offset=d.now-Date.now();tick();}else paintRoom(d);}}
      }catch(e){if(live&&serial===lastLoad)status.textContent=e.message;}finally{if(serial===lastLoad)refreshing=false;}
    }
    if(route==='drawModes'){
      heading('一起玩');title('modes');for(const k of Object.keys(names)){const b=action('',()=>nav('drawLobby',{mode:k}),'dp-poster');b.setAttribute('aria-label',names[k]+'，'+hints[k]);b.append(art('draw-'+k,names[k]+' · '+hints[k]));content.append(b);}
    }else if(route==='drawCompose'){
      heading('我也画一张');const draft=boardFor([],true),p=panel(),idempotent=key();p.append(label('给好友留幅画。他们会在揭晓时看到谜底。'),draft.root,field('写下这幅画的谜底',async text=>{await ui.mutate('drawPublish',{text,board:draft.get(),key:idempotent});nav('drawFeed');},'发表给好友'));content.append(p);
    }else{
      heading(route==='drawFeed'?'荔枝园':route==='drawRoom'?names[mode]||'好友画室':'你画我猜',route==='drawFeed'?action('✎ 我也画一张',()=>nav('drawCompose'),'dp-pencil'):undefined);

      void refresh();
    }
    const periodic=setInterval(()=>{if(!document.hidden&&['drawRoom','drawLobby','drawFeed'].includes(route))void refresh();},route==='drawRoom'?1100:route==='drawLobby'?3500:12000);
    const seconds=setInterval(tick,280);
    return ()=>{live=false;clearInterval(periodic);clearInterval(seconds);clearTimeout(inkTimer);};
  }
  window.LycheeDrawing={mount};
})();
