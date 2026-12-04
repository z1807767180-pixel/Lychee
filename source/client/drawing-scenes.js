/* The three rooms share account and game state, but each has its own play surface. */
(function(){
  'use strict';
  const modes={
    timed:{name:'限时猜画',place:'速写画桌',min:2,rule:'先猜中得 5 分，之后依次 4、3、2、1 分。画手本轮 0 分。',enter:'围坐画桌'},
    relay:{name:'传画接龙',place:'接龙画册',min:3,rule:'写一句、画一页，最后翻开每个人的画册。',enter:'围坐画册'},
    bluff:{name:'真假画名',place:'无名画展',min:3,rule:'投中真名得 2 分，假名每获一票得 1 分。画手本轮不投票、不得分。',enter:'参观画展'}
  };
  function create(ui,context){
    const {h}=ui,{action,field,boardFor,send,nav,refresh}=context;
    let album=0,leaf=0,albumState='',closePicker;
    function el(tag,cls,text){return h(tag,text,cls);}
    function stack(cls,...children){const n=el('div',cls);for(const child of children)if(child)n.append(child);return n;}
    function text(s){return el('p','dg-note',s);}
    function art(type){const im=el('div','dg-art dg-art-'+type);im.setAttribute('aria-hidden','true');return im;}
    function btn(label,fn,cls='dg-primary',disabled=false){
      const b=action(label,fn,cls);b.disabled=disabled;return b;
    }
    function heading(s){return el('h2','dg-title',s);}
    function top(mode,kicker,title,description){
      return stack('dg-banner',art(mode),stack('dg-banner-copy',el('p','dg-kicker',kicker),heading(title),text(description)));
    }
    const playerName=p=>ui.displayName(p.id,p.name);
    function person(s,id){return ui.displayName(id,s.players.find(p=>p.id===id)?.name)||'好友';}
    function avatar(p){const a=ui.avatar({id:p.id,name:p.name});a.classList.add('dg-avatar');return a;}
    function activity(s,p){
      if(s.phase==='waiting')return (p.id===s.host?'房主 · ':'')+((s.ready||[]).includes(p.id)?'已准备':'未准备');
      if(s.phase==='album')return '画册作者';
      if(s.mode==='relay'){
        if(s.responded?.includes(p.id))return '已交棒';
        return s.phase==='illustrate'?'正在作画':s.phase==='phrase'?'正在开篇':'正在写词';
      }
      if(p.id===s.artist)return ({choose:'正在选题',draw:'正在作画',fakes:'画手',vote:'画手'})[s.phase]||'本轮画手';
      if(s.correct?.includes(p.id))return '已猜中';
      if(s.phase==='fakes')return s.responded?.includes(p.id)?'已提名':'正在提名';
      if(s.phase==='vote')return s.responded?.includes(p.id)?'已投票':'正在选签';
      if(s.phase==='draw')return s.mode==='timed'?'正在猜词':'观画中';
      return s.phase==='choose'?'等待题目':p.score+' 分';
    }
    function openFriends(s){
      if(closePicker)closePicker();
      closePicker=window.LycheeSocialTools.friendPicker(ui,{
        game:modes[s.mode].name,
        load:async()=>{
          const data=await ui.api.read('drawInviteStatus',{id:s.id}),states=new Map();
          for(const id of data.sent)states.set(id,{label:'已邀请'});
          for(const id of data.members)states.set(id,{label:'已入席'});
          return {available:data.available,states};
        },
        invite:friendId=>ui.mutate('drawInvite',{id:s.id,friendId})
      });
    }
    function players(s,expanded=false){
      const row=el('div',expanded?'dg-seats':'dg-players');row.setAttribute('aria-label','玩家');
      const seated=expanded?stack('dg-seated-list'):row,openSeats=expanded?stack('dg-open-seats'):row;
      if(expanded)row.append(seated,openSeats);
      for(const p of s.players){
        const me=p.id===s.me,role=activity(s,p);
        const name=el('b','dg-player-name',playerName(p));name.title=playerName(p);
        const end=el('small','dg-player-meta',me?'你 · '+role:role);
        const pcard=stack('dg-player'+(me?' is-me':'')+(p.id===s.artist?' is-artist':''),avatar(p),stack('dg-player-copy',name,end));
        seated.append(pcard);
      }
      if(expanded)for(let i=s.players.length;i<6;i++){
        if(!s.member){openSeats.append(stack('dg-player dg-empty-seat',el('span','dg-avatar','＋'),el('span','','空位')));continue;}
        const seat=btn('',()=>openFriends(s),'dg-player dg-empty-seat pg-empty-seat');
        seat.append(el('span','dg-avatar','＋'));seat.setAttribute('aria-label','空位 '+(i+1)+'，邀请好友');openSeats.append(seat);
      }
      return row;
    }
    let rosterKey='';
    function updatePlayers(container,s,force=false){
      const list=container.querySelector('.dg-players');
      if(!list)return;
      const mark=JSON.stringify([s.players,s.correct,s.responded]);
      if(force||rosterKey!==mark){
        rosterKey=mark;list.replaceWith(players(s));
        const count=container.querySelector('.dg-ready-count');
        if(count)count.textContent=s.readyCount+' / '+s.players.length+' 人已完成';
      }
    }
    function roundDots(s){
      const row=el('span','dg-round-dots');row.setAttribute('aria-hidden','true');
      for(let i=0;i<s.players.length;i++)row.append(el('i',i<=s.turn?'on':''));
      return row;
    }
    function hud(s,clock){
      const turn=(s.mode==='relay'?'第 '+(s.turn+1)+' 棒':'第 '+(s.turn+1)+' 幅')+' / '+s.players.length;
      const c=stack('dg-clock',el('span','dg-clock-face','◷'),clock);c.setAttribute('aria-label','剩余时间');
      return stack('dg-hud',stack('dg-mode-name',art(s.mode),el('strong','',modes[s.mode].place)),stack('dg-round',roundDots(s),el('b','',turn)),c);
    }
    function share(s){
      const link=new URL('/mobile/',location.pathname.startsWith('/windows/')||!/^https?:$/.test(location.protocol)?'https://lychee-link-check.onrender.com':location.origin);link.searchParams.set('drawing','room');link.searchParams.set('room',s.id);link.searchParams.set('mode',s.mode);
      return btn('复制邀请链接',async()=>{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(link.href);context.notify('已复制房间链接');}else context.notify(link.href);},'dg-secondary');
    }
    function lobby(container,mode,rows){
      const info=modes[mode];container.replaceChildren();
      const stage=el('section','dg-lobby dg-'+mode);container.append(stage);
      stage.append(top(mode,'一起玩 · '+info.min+'–6 人',info.place,info.rule));
      const key=window.LycheeSocialApi.requestId();
      stage.append(btn('开个房间',async()=>{const r=await ui.mutate('drawCreate',{mode,key});nav('drawRoom',{id:r.id,mode});}));
      const label=el('h3','dg-section-title','好友的房间');stage.append(label);
      rows=rows.filter(r=>!['finished','album'].includes(r.phase));
      if(!rows.length){stage.append(stack('dg-empty',el('span','dg-empty-symbol','✎'),text('还没有人开房。你开房后，好友就能在这里加入。')));return;}
      for(const r of rows){
        const owner=r.players.find(p=>p.id===r.host)||r.players[0];
        stage.append(stack('dg-room-row',avatar(owner),stack('dg-row-copy',el('b','',playerName(owner)+'的房间'),text(r.players.length+' 人 · '+(r.phase==='waiting'?'等人入席':['album','finished'].includes(r.phase)?'已结束':'进行中'))),btn(r.member?'回到房间':'去加入',()=>nav('drawRoom',{id:r.id,mode}),'dg-secondary')));
      }
    }
    function waiting(stage,s){
      const info=modes[s.mode],needed=Math.max(0,info.min-s.players.length);
      stage.append(top(s.mode,'好友房间',info.place,info.rule));
      const table=stack('dg-table',stack('dg-seating-head',el('h3','dg-section-title',info.enter),el('span','dg-occupancy',s.players.length+' / 6 人')),players(s,true));
      const actions=stack('dg-wait-actions');
      if(s.lobbyNotice)table.append(text(s.lobbyNotice));
      const ready=s.ready||[],waiting=s.players.filter(p=>!ready.includes(p.id));
      if(s.member)table.append(text(needed?'还差 '+needed+' 位好友。':waiting.length?'等待准备 · '+waiting.map(playerName).join('、'):'全员已准备，等房主开局。'));
      if(!s.member)actions.append(btn(s.players.length>=6?'房间已满':'加入房间',async()=>{await ui.mutate('drawJoin',{id:s.id});await refresh(true);},'dg-primary',s.players.length>=6));
      else {
        if(s.players.length<6)actions.append(btn('邀请好友',()=>openFriends(s),needed?'dg-primary':'dg-secondary'));
        const mine=ready.includes(s.me);
        actions.append(btn(mine?'取消准备':'准备',()=>send('ready',{ready:!mine}),mine?'dg-secondary':'dg-primary'));
        if(s.me===s.host)actions.append(btn('开始游戏',()=>send('start'),'dg-primary',needed>0||waiting.length>0));
      }
      table.append(actions);
      if(s.member)table.append(stack('dg-wait-links',share(s),exitButton(s)));
      stage.append(table);
    }
    function exitButton(s,end=false){
      return btn(end?'退出房间，回到大厅':'退出房间',()=>context.leave(s),'dg-secondary dg-exit-room');
    }
    function results(stage,s){
      let best=Math.max(...s.players.map(p=>p.score));const sorted=s.players.slice().sort((a,b)=>b.score-a.score),winners=sorted.filter(p=>p.score===best);
      stage.append(top(s.mode,'全场结算',s.mode==='timed'?'画桌成绩单':'画展闭幕',best?(winners.length>1?'并列第一 · ':'本局赢家 · ')+winners.map(playerName).join('、'):'本局没有人得分'));
      stage.append(text(modes[s.mode].rule));
      const list=el('ol','dg-ranks');let position=0,prior=null;
      sorted.forEach((p,i)=>{if(p.score!==prior)position=i+1;prior=p.score;const li=el('li',position===1?'first':'');li.append(el('b','dg-rank',String(position)),avatar(p),el('strong','dg-row-copy',playerName(p)),el('b','dg-score',p.score+' 分'));list.append(li);});stage.append(list);
      stage.append(exitButton(s,true));
    }
    function roleTitle(kicker,title){return stack('dg-role-head',el('p','dg-kicker',kicker),heading(title));}
    function drawingSheet(contents,tag,style='desk'){
      const sheet=stack('dg-sheet dg-sheet-'+style);
      if(tag)sheet.append(el('span','dg-sheet-tag',tag));
      sheet.append(contents);return sheet;
    }
    function statusLine(message){const p=el('p','dg-confirm',message);p.setAttribute('role','status');return p;}
    function choose(stage,s,mine){
      stage.append(roleTitle(mine?'你是本轮画手':'本轮画手 · '+person(s,s.artist),mine?'挑一张题签':'画手正在选题'));
      if(mine){
        const deck=el('div','dg-deck'),levels={easy:'简单',normal:'标准',hard:'困难'};
        s.choices.forEach((word,i)=>{
          const choice=btn(word,()=>send('choose',{text:word}),'dg-word'),tier=s.choiceTiers?.[i];
          if(tier){choice.dataset.tier=levels[tier];choice.setAttribute('aria-label',levels[tier]+' · '+word);}
          deck.append(choice);
        });
        stage.append(deck);if(s.choiceTiers)stage.append(text('超时将选标准题，三个难度的计分相同。'));
      }
      else stage.append(stack('dg-wait-art',art(s.mode),text('画手选好题目后，这里会出现画纸。')));
    }
    function timed(stage,s,media){
      const mine=s.artist===s.me;
      if(s.phase==='choose'){choose(stage,s,mine);return;}
      if(s.phase==='reveal'){
        stage.append(roleTitle('本轮揭晓',s.answer),drawingSheet(media.watch(),'画手 · '+person(s,s.artist)),scores(s));return;
      }
      stage.append(roleTitle(mine?'本轮画手 · '+person(s,s.artist):'画手 · '+person(s,s.artist),mine?'轮到你画':'猜猜画的是什么'));
      stage.append(drawingSheet(mine?media.edit():media.watch(),mine?'只有我可见 · '+s.answer:'实时画纸'));
      if(!mine){
        if(s.correct.includes(s.me))stage.append(statusLine('✓ 猜中了，等其他好友。'));
        else {if(s.guess)stage.append(text('上次猜了「'+s.guess+'」'));stage.append(field('写下你的猜测',t=>send('guess',{text:t}),'猜一猜'));}
      }
    }
    function scores(s){
      const panel=el('div','dg-round-scores');
      for(const p of s.players){
        let why='';
        if(p.id===s.artist)why='本轮画手';
        else if(s.mode==='timed'){
          const rank=s.correct.indexOf(p.id);
          why=rank<0?'本轮未猜中':'第 '+(rank+1)+' 位猜中';
        }else{
          const vote=s.ballot.find(o=>o.id===s.votes[p.id]);
          const fooled=Object.values(s.votes).filter(id=>s.ballot.find(o=>o.id===id)?.authors.includes(p.id)).length;
          why=[vote?.real?'投中真名 +2':'',fooled?'假名获 '+fooled+' 票':''].filter(Boolean).join(' · ')||'本轮没有得分';
        }
        panel.append(stack('dg-award',stack('dg-award-person',el('b','',playerName(p)),el('small','',why)),el('b','','+'+(s.points?.[p.id]||0))));
      }
      return panel;
    }
    function albumView(stage,s){
      const identity=s.id+'/'+s.serial;if(identity!==albumState){albumState=identity;album=0;leaf=0;}
      const gallery=el('div','dg-album');stage.append(gallery);
      function redraw(){
        gallery.replaceChildren();const book=s.books[album],step=book[leaf],owner=s.players[album],tabs=el('div','dg-books');tabs.setAttribute('aria-label','选择画册');
        for(const [i,p] of s.players.entries()){
          const pick=btn(playerName(p),()=>{album=i;leaf=0;redraw();},'dg-book-tab');pick.setAttribute('aria-pressed',String(i===album));tabs.append(pick);
        }
        gallery.append(roleTitle('接龙回放','翻开画册'),tabs);
        const page=stack('dg-book-page',el('small','dg-kicker',playerName(owner)+'的画册 · 第 '+(leaf+1)+' / '+book.length+' 页'),el('h3','dg-book-by',person(s,step.by)+(step.kind==='drawing'?' 画下':' 写下')));
        page.append(step.kind==='drawing'?boardFor(step.value).root:el('p','dg-manuscript',step.value));gallery.append(page);
        gallery.append(stack('dg-turn-page',btn('‹ 上一棒',()=>{leaf--;redraw();},'dg-secondary',leaf===0),btn('下一棒 ›',()=>{leaf++;redraw();},'dg-secondary',leaf===book.length-1)));
        const count=s.players[album].score;gallery.append(el('p','dg-like-count',count+' 人喜欢这本画册'));
        if(owner.id!==s.me&&s.likes[s.me]===undefined)gallery.append(btn('喜欢这本',()=>send('like',{index:album}),'dg-secondary'));
        else if(s.likes[s.me]===album)gallery.append(statusLine('你已喜欢这本画册'));
        gallery.append(exitButton(s,true));
      }
      redraw();
    }
    function relay(stage,s,media){
      const prev=s.previous;
      stage.append(roleTitle('接龙画册',s.phase==='phrase'?'写下开场词':s.phase==='illustrate'?'接过这一页，画下来':'看这幅画，写下一句'));
      const page=stack('dg-book-page',el('small','dg-kicker',prev?'上一棒 · '+person(s,prev.by):'第一页 · 由你开笔'));
      if(prev)page.append(prev.kind==='drawing'?boardFor(prev.value).root:el('blockquote','dg-manuscript',prev.value));
      if(s.ready){
        page.append(statusLine('✓ 已交棒'),el('p','dg-note dg-ready-count',s.readyCount+' / '+s.players.length+' 人已完成'));
        if(s.phase==='illustrate'&&s.draft)page.append(boardFor(s.draft).root);
        else if(s.draft)page.append(el('p','dg-handwriting',s.draft));
      }else if(s.phase==='illustrate'){page.append(media.edit(),btn('交给下一位',()=>send('submit',{board:media.get()})));}
      else page.append(field(s.phase==='phrase'?'写一句，让好友来画':'写下你看到的画面',t=>send('submit',{text:t}),'交棒'));
      stage.append(page);
    }
    function exhibit(stage,s,media){
      const mine=s.me===s.artist;
      if(s.phase==='choose'){choose(stage,s,mine);return;}
      const title={draw:mine?s.answer:'画家正在创作',fakes:mine?'候场收签':'给这幅画起个假名',vote:mine?'观众正在投票':'哪张才是真画名？',reveal:s.answer};
      stage.append(roleTitle(s.phase==='reveal'?'真名揭晓':mine&&s.phase==='draw'?'只有画家可见的真名':'无名画展 · '+person(s,s.artist)+' 作',title[s.phase]));
      if(s.phase==='draw'&&mine){stage.append(drawingSheet(media.edit(),'创作中','gallery'),btn('画好了',()=>send('submit',{board:media.get()})));return;}
      stage.append(drawingSheet(media.watch(),s.phase==='reveal'?'真迹':'展品 '+String(s.turn+1).padStart(2,'0'),'gallery'));
      if(s.phase==='fakes'&&!mine)stage.append(s.fake?statusLine('已交画名 · '+s.fake):field('写个以假乱真的画名',t=>send('fake',{text:t}),'交画名'));
      if(s.phase==='vote'&&!mine){
        if(s.vote)stage.append(statusLine('已投票，等其他好友。'));
        const options=el('div','dg-ballot');for(const [i,o] of s.options.entries()){
          const b=btn('',()=>send('vote',{option:o.id}),'dg-ballot-option',!!s.vote||o.own);
          b.append(el('i','',String.fromCharCode(65+i)),el('b','',o.name),el('small','',o.own?'你的提名':s.vote===o.id?'已投':''));
          b.setAttribute('aria-label',o.name+(o.own?'，你的提名':''));options.append(b);
        }stage.append(options);
      }
      if(mine&&['vote','fakes'].includes(s.phase))stage.append(statusLine(s.phase==='vote'?'等观众选出真名':'等好友交来假画名'));
      if(s.phase==='reveal'){
        const list=el('div','dg-captions');for(const o of s.ballot||[]){
          const voters=Object.entries(s.votes||{}).filter(e=>e[1]===o.id).map(e=>person(s,e[0]));
          const tag=stack('dg-result-tag'+(o.real?' is-real':''),el('small','',o.real?'真正画名':'假名 · '+(o.authors.map(id=>person(s,id)).join('、')||'备选')),el('b','',o.name),text(voters.length?'投给它的好友 · '+voters.join('、'):'无人投票'));list.append(tag);
        }stage.append(list,scores(s));
      }
    }
    function room(container,s,media,clock){
      const stage=el('section','dg-stage dg-'+s.mode);stage.dataset.phase=s.phase;container.replaceChildren(stage);
      if(s.phase==='waiting'){waiting(stage,s);return;}
      if(!s.member){stage.append(top(s.mode,'好友房间',modes[s.mode].name,'这个房间已经开局。'),btn('回到大厅',()=>nav('drawLobby',{mode:s.mode})));return;}
      if(s.phase==='album'){albumView(stage,s);return;}
      if(s.phase==='finished'){results(stage,s);return;}
      stage.append(hud(s,clock));
      if(s.mode==='timed')timed(stage,s,media);
      if(s.mode==='relay')relay(stage,s,media);
      if(s.mode==='bluff')exhibit(stage,s,media);
      stage.append(players(s),exitButton(s));rosterKey=JSON.stringify([s.players,s.correct,s.responded]);
    }
    return {room,lobby,updatePlayers,dispose:()=>{if(closePicker)closePicker();}};
  }
  window.LycheeDrawingScenes={create};
})();
