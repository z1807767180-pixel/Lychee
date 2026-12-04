import {randomInt,randomUUID} from 'node:crypto';
import {reject} from './accounts.mjs';
import {drawingWords} from './drawing-words.mjs';

export const modes={timed:'限时猜画',relay:'传画接龙',bluff:'真假画名'};
const durations={choose:18,draw:100,phrase:40,illustrate:100,caption:45,fakes:40,vote:24,reveal:8};
const tiers=['easy','normal','hard'];
function shuffle(items){const copy=items.slice();for(let n=copy.length-1;n>0;n--){const k=randomInt(n+1);[copy[n],copy[k]]=[copy[k],copy[n]];}return copy;}
export function phrase(value){if(typeof value!=='string'||!value.trim()||value.trim().length>40)reject(400,'请写 1 至 40 个字');return value.trim();}
export const normalized=s=>s.normalize('NFKC').replace(/[\s，,.。！？!?]/g,'').toLowerCase();
export function sketch(value){
  if(!Array.isArray(value)||value.length>150)reject(400,'笔画太多，请减少一些');
  let points=0;
  for(const line of value){
    if(!Array.isArray(line)||line.length<4||line.length%2||typeof line[0]!=='string'||!/^#[a-f0-9]{6}$/i.test(line[0])||![3,7,14,24].includes(line[1]))reject(400,'画笔格式无效');
    points+=(line.length-2)/2;
    if(points>5000||line.slice(2).some((v,i)=>!Number.isInteger(v)||v<0||v>(i%2?640:1000)))reject(400,'画布数据超出范围');
  }
  return value;
}
function finishedSketch(value){const board=sketch(value);if(!board.length)reject(400,'画上几笔再交棒吧');return board;}
const done=(s,entries,except)=>s.players.every(p=>p.id===except||Object.hasOwn(entries,p.id));
const artist=s=>s.players[s.turn]?.id;
function phase(s,name,now){s.phase=name;s.serial++;s.deadline=durations[name]?now+durations[name]*1000:0;}
export function makeRoom(mode,player,now){
  if(!Object.hasOwn(modes,mode))reject(400,'请选择玩法');
  return {id:randomUUID(),mode,host:player.id,players:[{...player,score:0}],turn:0,serial:0,phase:'waiting',deadline:0,created:now,history:[]};
}
function newTurn(s,now){
  s.board=[];s.guesses={};s.fakes={};s.votes={};s.ballot=[];s.correct=[];s.answer='';s.stepPoints={};s.boardRev=0;
  const used=new Set(s.offered||s.history.map(h=>h.answer));
  s.choiceTiers=tiers.slice();
  s.choices=tiers.map(tier=>{
    const bank=drawingWords[tier],fresh=bank.filter(word=>!used.has(word));
    const pool=fresh.length?fresh:bank;
    return pool[randomInt(pool.length)];
  });
  s.offered=[...used,...s.choices];
  phase(s,'choose',now);
}
function add(s,id,n){const p=s.players.find(p=>p.id===id);p.score+=n;s.stepPoints[id]=(s.stepPoints[id]||0)+n;}
function ballot(s,now){
  const all=[{name:s.answer,authors:[],real:true}];
  for(const [id,name] of Object.entries(s.fakes)){
    const same=all.find(item=>normalized(item.name)===normalized(name));
    if(same){if(!same.real)same.authors.push(id);}else all.push({name,authors:[id],real:false});
  }
  if(all.length===1)all.push({name:drawingWords.normal.find(w=>normalized(w)!==normalized(s.answer)),authors:[],real:false});
  s.ballot=shuffle(all).map(item=>({...item,id:randomUUID()}));phase(s,'vote',now);
}
function next(s,now){
  switch(s.phase){
    case 'choose': s.answer=s.answer||(s.choiceTiers?s.choices[1]:s.choices[0]);phase(s,'draw',now);break;
    case 'draw': if(s.mode==='bluff'){phase(s,'fakes',now);break;}phase(s,'reveal',now);break;
    case 'fakes': ballot(s,now);break;
    case 'vote':
      for(const [id,key] of Object.entries(s.votes)){const item=s.ballot.find(o=>o.id===key);if(item.real){add(s,id,2);}else for(const author of item.authors)add(s,author,1);}
      phase(s,'reveal',now);break;
    case 'reveal':
      s.history.push({answer:s.answer,artist:artist(s),points:s.stepPoints});
      if(++s.turn>=s.players.length)phase(s,'finished',now);else newTurn(s,now);break;
    case 'phrase':case 'illustrate':case 'caption': {
      for(let i=0;i<s.players.length;i++){
        const index=(i-s.turn+s.players.length)%s.players.length,id=s.players[i].id;
        s.books[index].push({by:id,kind:s.phase==='illustrate'?'drawing':'text',value:s.entries[id]??(s.phase==='illustrate'?[]:'（本棒留白）')});
      }
      s.entries={};s.ready={};s.boardVersions={};
      if(++s.turn>=s.players.length){s.likes={};phase(s,'album',now);}else phase(s,s.turn%2?'illustrate':'caption',now);
      break;
    }
  }
}
export function advance(s,now){while(s.deadline&&s.deadline<=now)next(s,s.deadline);}
export function play(s,me,p,now){
  const member=s.players.find(u=>u.id===me);
  if(!member)reject(403,'请先加入房间');
  if(p.op==='chat'){
    if(typeof p.key!=='string'||!/^[a-zA-Z0-9-]{8,72}$/.test(p.key))reject(400,'消息编号无效');
    const log=s.chat||(s.chat=[]);
    if(log.some(m=>m.by===me&&m.key===p.key))return;
    const text=typeof p.text==='string'?p.text.trim():'';
    if(!text||text.length>160)reject(400,'房间消息限 1 至 160 个字');
    const privateWords=[];
    if(s.phase==='choose'&&me===artist(s))privateWords.push(...s.choices);
    if(['draw','fakes','vote'].includes(s.phase)){
      if(s.answer)privateWords.push(s.answer);
      if(s.phase==='vote')privateWords.push(...s.ballot.map(o=>o.name));
      if(s.phase==='fakes'&&s.fakes[me])privateWords.push(s.fakes[me]);
    }
    if(s.mode==='relay'&&['phrase','illustrate','caption'].includes(s.phase)){
      for(const book of s.books)for(const page of book)if(page.kind==='text'&&page.value!=='（本棒留白）')privateWords.push(page.value);
      if(typeof s.entries[me]==='string')privateWords.push(s.entries[me]);
    }
    const compact=value=>normalized(value).replace(/[​-‍﻿]/g,'');
    if(privateWords.some(w=>compact(w)&&compact(text).includes(compact(w))))reject(400,'请换个提示，把题词和作品原文留到揭晓。');
    log.push({key:p.key,by:me,name:member.name,text,at:now});
    if(log.length>80)log.shift();
    return;
  }
  if(p.op==='ready'){
    if(s.phase!=='waiting'||typeof p.ready!=='boolean')reject(409,'请在等候房里准备');
    const ids=new Set(s.lobbyReady||[]);
    if(p.ready)ids.add(me);else ids.delete(me);
    s.lobbyReady=[...ids];return;
  }
  if(p.op==='again')reject(409,'这局已结束，请退出后新建房间');
  if(p.op==='start'){
    if(me!==s.host||s.phase!=='waiting')reject(409,'现在不能开局');
    if(s.players.length<(s.mode==='timed'?2:3))reject(409,'还需要好友加入');
    const pending=s.players.filter(u=>!(s.lobbyReady||[]).includes(u.id));
    if(pending.length)reject(409,'还在等'+pending.map(u=>u.name).join('、')+'准备；看不到准备按钮的好友可先更新荔枝。');
    s.lobbyReady=[];s.lobbyNotice='';s.turn=0;s.history=[];s.offered=[];for(const player of s.players)player.score=0;
    if(s.mode==='relay'){s.books=s.players.map(()=>[]);s.entries={};s.ready={};s.boardVersions={};phase(s,'phrase',now);}else newTurn(s,now);
    return;
  }
  if(p.serial!==s.serial)reject(409,'已进入下一阶段，请刷新');
  if(s.phase==='album'&&p.op==='like'){
    if(s.likes[me]!==undefined)return;
    const owner=(s.completedPlayers||s.players)[p.index];
    if(!Number.isInteger(p.index)||!s.books[p.index]||!owner||owner.id===me)reject(400,'请选择其他好友的画册');
    s.likes[me]=p.index;owner.score++;return;
  }
  if(s.mode==='relay'&&['phrase','caption','illustrate'].includes(s.phase)){
    if(s.ready[me])return;
    if(s.phase==='illustrate'&&p.op==='ink'){
      if(!Number.isInteger(p.rev)||p.rev<1)reject(400,'笔画版本无效');
      if(p.rev>(s.boardVersions[me]||0)){s.entries[me]=sketch(p.board);s.boardVersions[me]=p.rev;}return;
    }
    if(p.op!=='submit')reject(409,'当前无法执行');
    s.entries[me]=s.phase==='illustrate'?finishedSketch(p.board):phrase(p.text);s.ready[me]=true;
    if(done(s,s.ready))next(s,now);return;
  }
  if(s.phase==='choose'&&p.op==='choose'&&me===artist(s)){
    if(!s.choices.includes(p.text))reject(400,'请选择本轮词语');
    s.answer=p.text;next(s,now);return;
  }
  if(s.phase==='draw'&&me===artist(s)&&p.op==='ink'){
    if(!Number.isInteger(p.rev)||p.rev<1)reject(400,'笔画版本无效');
    if(p.rev>s.boardRev){s.board=sketch(p.board);s.boardRev=p.rev;}return;
  }
  if(s.phase==='draw'&&me===artist(s)&&s.mode==='bluff'&&p.op==='submit'){s.board=finishedSketch(p.board);next(s,now);return;}
  if(s.phase==='draw'&&s.mode==='timed'&&me!==artist(s)&&p.op==='guess'){
    if(s.correct.includes(me))return;
    const guess=phrase(p.text);s.guesses[me]=guess;
    if(normalized(guess)===normalized(s.answer)){add(s,me,Math.max(1,5-s.correct.length));s.correct.push(me);}
    if(s.correct.length===s.players.length-1)next(s,now);return;
  }
  if(s.phase==='fakes'&&me!==artist(s)&&p.op==='fake'){
    if(Object.hasOwn(s.fakes,me))return;const title=phrase(p.text);
    if(normalized(title)===normalized(s.answer))reject(400,'这个名字已被占用，换一个吧');
    s.fakes[me]=title;if(done(s,s.fakes,artist(s)))next(s,now);return;
  }
  if(s.phase==='vote'&&me!==artist(s)&&p.op==='vote'){
    if(Object.hasOwn(s.votes,me))return;
    const item=s.ballot.find(o=>o.id===p.option);if(!item||item.authors.includes(me))reject(400,'请选择其他人的画名');
    s.votes[me]=item.id;if(done(s,s.votes,artist(s)))next(s,now);return;
  }
  reject(409,'当前阶段无法执行这个操作');
}
// A relay book and a bluff ballot both belong to their original seats. If a
// departure would change those assignments, keep the room and start fresh.
export function leaveSeat(s,me,now){
  const index=s.players.findIndex(player=>player.id===me),who=s.players[index];
  if(!who)return;
  const finished=['finished','album'].includes(s.phase);
  if(finished&&!s.completedPlayers)s.completedPlayers=s.players.map(player=>({...player}));
  const wasArtist=artist(s)===me;
  s.players.splice(index,1);
  s.lobbyReady=(s.lobbyReady||[]).filter(id=>id!==me);
  if(s.phase==='waiting'||finished)return;
  if(s.mode==='timed'&&!wasArtist&&s.players.length>=2){
    if(index<s.turn)s.turn--;
    s.correct=(s.correct||[]).filter(id=>id!==me);
    if(s.phase==='draw'&&s.correct.length===s.players.length-1)next(s,now);
    return;
  }
  const waiting=makeRoom(s.mode,s.players[0],now);
  const roster=s.players.map(u=>({...u,score:0})),chat=s.chat,serial=s.serial;
  const {id,host,created}=s;
  for(const key of Object.keys(s))delete s[key];
  Object.assign(s,waiting,{id,host,created,players:roster,chat:chat||[],serial:serial+1,lobbyReady:[],
    lobbyNotice:who.name+'已离开，本局回到等候房，请重新准备。'});
}
export function roomView(s,me,now){
  const index=s.players.findIndex(p=>p.id===me);
  const v={id:s.id,mode:s.mode,host:s.host,phase:s.phase,serial:s.serial,deadline:s.deadline,now,turn:s.turn,players:s.players,member:index>=0,me};
  if(index<0)return v;
  v.chat=s.chat||[];
  if(s.phase==='waiting'){v.ready=s.lobbyReady||[];v.lobbyNotice=s.lobbyNotice||'';return v;}
  if(s.completedPlayers)v.players=s.completedPlayers;
  if(s.mode==='relay'){
    if(s.phase==='album'){v.books=s.books;v.likes=s.likes;return v;}
    const book=s.books[(index-s.turn+s.players.length)%s.players.length];
    v.previous=book[book.length-1]||null;v.ready=!!s.ready[me];v.draft=s.entries[me];v.rev=s.boardVersions[me]||0;v.readyCount=Object.keys(s.ready).length;v.responded=Object.keys(s.ready);return v;
  }
  if(s.phase==='finished'){v.history=s.history;return v;}
  v.artist=artist(s);v.board=s.board;v.rev=s.boardRev;v.correct=s.correct;
  if(me===v.artist){v.choices=s.phase==='choose'?s.choices:[];if(s.phase==='choose')v.choiceTiers=s.choiceTiers;v.answer=s.answer;}
  if(s.phase==='fakes'||s.phase==='vote')v.responded=Object.keys(s.phase==='fakes'?s.fakes:s.votes);
  v.guess=s.guesses[me];v.fake=s.fakes[me];v.vote=s.votes[me];
  if(s.phase==='vote')v.options=s.ballot.map(({id,name,authors})=>({id,name,own:authors.includes(me)}));
  if(s.phase==='reveal'){v.answer=s.answer;v.points=s.stepPoints;v.ballot=s.ballot;v.votes=s.votes;}return v;
}
