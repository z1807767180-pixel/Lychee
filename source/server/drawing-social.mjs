import {randomUUID} from 'node:crypto';
import {reject} from './accounts.mjs';
import {advance,leaveSeat,makeRoom,modes,normalized,phrase,play,roomView,sketch} from './drawing-game.mjs';

export const drawingSchema=[
  'CREATE TABLE IF NOT EXISTS mc_draw_post(id TEXT PRIMARY KEY,owner TEXT NOT NULL,created INTEGER NOT NULL,answer TEXT NOT NULL,board TEXT NOT NULL,request TEXT NOT NULL,UNIQUE(owner,request))',
  'CREATE TABLE IF NOT EXISTS mc_draw_post_hint(post TEXT PRIMARY KEY,hint TEXT NOT NULL)',
  'CREATE INDEX IF NOT EXISTS mc_draw_post_time ON mc_draw_post(created DESC)',
  'CREATE TABLE IF NOT EXISTS mc_draw_guess(post TEXT NOT NULL,person TEXT NOT NULL,guess TEXT NOT NULL,created INTEGER NOT NULL,PRIMARY KEY(post,person))',
  'CREATE TABLE IF NOT EXISTS mc_draw_reveal(post TEXT PRIMARY KEY,at INTEGER)',
  'CREATE TABLE IF NOT EXISTS mc_draw_unread(account TEXT NOT NULL,post TEXT NOT NULL,PRIMARY KEY(account,post))',
  'CREATE INDEX IF NOT EXISTS mc_draw_unread_post ON mc_draw_unread(post)',
  'CREATE TABLE IF NOT EXISTS mc_draw_revision(account TEXT PRIMARY KEY,value INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS mc_draw_deleted_request(owner TEXT NOT NULL,request TEXT NOT NULL,PRIMARY KEY(owner,request))',
  'CREATE TABLE IF NOT EXISTS mc_draw_room(id TEXT PRIMARY KEY,host TEXT NOT NULL,mode TEXT NOT NULL,state TEXT NOT NULL,created INTEGER NOT NULL,request TEXT NOT NULL,UNIQUE(host,request))',
  'CREATE TABLE IF NOT EXISTS mc_draw_pulse(room TEXT PRIMARY KEY,version TEXT NOT NULL,deadline INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS mc_draw_invite(room TEXT NOT NULL,guest TEXT NOT NULL,sender TEXT NOT NULL,entry TEXT NOT NULL,PRIMARY KEY(room,guest,sender))',
  'CREATE TABLE IF NOT EXISTS mc_draw_departed(room TEXT NOT NULL,person TEXT NOT NULL,PRIMARY KEY(room,person))',
  'CREATE TABLE IF NOT EXISTS mc_draw_member(room TEXT NOT NULL,person TEXT NOT NULL,PRIMARY KEY(room,person))',
  'CREATE INDEX IF NOT EXISTS mc_draw_member_person ON mc_draw_member(person,room)'
];
const legacyDelay=12*60*60*1000;
const friends=(a,b)=>`EXISTS(SELECT 1 FROM mc_v8_friends f WHERE f.accepted=1 AND ((f.lo=${a} AND f.hi=${b}) OR (f.lo=${b} AND f.hi=${a})))`;
const visiblePost='(p.owner=(SELECT me FROM actor) OR '+friends('p.owner','(SELECT me FROM actor)')+')';
const peers="SELECT CASE WHEN f.lo=me THEN f.hi ELSE f.lo END AS account FROM mc_v8_friends f,actor WHERE f.accepted=1 AND (f.lo=me OR f.hi=me)";
const visibleRoom='(EXISTS(SELECT 1 FROM mc_draw_member m WHERE m.room=r.id AND m.person=(SELECT me FROM actor)) OR (json_extract(r.state,\'$.phase\')=\'waiting\' AND NOT EXISTS(SELECT 1 FROM mc_draw_departed d WHERE d.room=r.id AND d.person=(SELECT me FROM actor)) AND '+friends('r.host','(SELECT me FROM actor)')+'))';
// A forwarded link or a copied chat message cannot grant access. The recorded invitation,
// original message, seated sender and current friendship must all still exist.
const invitedRoom=`EXISTS(SELECT 1 FROM mc_draw_invite i JOIN mc_draw_member m ON m.room=i.room AND m.person=i.sender
  JOIN mc_v8_entries e ON e.id=i.entry AND e.body<>'消息已撤回'
  WHERE i.room=r.id AND i.guest=(SELECT me FROM actor) AND ${friends('i.sender','i.guest')} AND json_extract(r.state,'$.phase')='waiting')`;
const accessibleRoom='('+visibleRoom+' OR '+invitedRoom+')';
const requestKey=p=>{if(typeof p.key!=='string'||!/^[a-zA-Z0-9-]{8,72}$/.test(p.key))reject(400,'请求编号无效');return p.key;};
export async function initDrawingPosts(store){
  const now=Date.now();
  // Classify only legacy posts, once. A past deadline without any guesses never opened the answer.
  await store.transaction(true,q=>q.run(`INSERT INTO mc_draw_reveal(post,at)
    SELECT p.id,CASE WHEN p.created+?<=? AND MIN(g.created)<=? THEN MAX(p.created+?,MIN(g.created)) END
    FROM mc_draw_post p LEFT JOIN mc_draw_guess g ON g.post=p.id
    WHERE NOT EXISTS(SELECT 1 FROM mc_draw_reveal r WHERE r.post=p.id) GROUP BY p.id`,
    legacyDelay,now,now,legacyDelay));
}
export async function drawingInfo(q,me){
  return q.first(`WITH actor(me) AS (VALUES(?)) SELECT
    COALESCE((SELECT value FROM mc_draw_revision WHERE account=me),0) AS revision,
    (SELECT COUNT(*) FROM mc_draw_unread u JOIN mc_draw_post p ON p.id=u.post
      WHERE u.account=me AND ${visiblePost}) AS unread FROM actor`,me);
}
export async function readDrawingChanges(store,me,params,wake,signal){
  const after=Number(params.get('after'));
  if(!Number.isSafeInteger(after)||after<0)reject(400,'留画位置无效');
  const current=()=>store.transaction(false,async q=>(await q.first('SELECT value FROM mc_draw_revision WHERE account=?',me))?.value||0);
  const wait=wake.watch('draw-feed:'+me,signal);
  try{
    let revision=await current();
    if(revision===after&&!signal.aborted){await wait.promise;if(!signal.aborted)revision=await current();}
    return {revision};
  }finally{wait.cancel();}
}
async function drawChange(q,owner,includeOwner=true){
  const audience=peers+(includeOwner?' UNION ALL SELECT me FROM actor':'');
  await q.run(`WITH actor(me) AS (VALUES(?))
    INSERT INTO mc_draw_revision(account,value) SELECT account,1 FROM (${audience}) WHERE 1
    ON CONFLICT(account) DO UPDATE SET value=value+1`,owner);
  return (await q.all(`WITH actor(me) AS (VALUES(?)) ${audience}`,owner)).map(row=>row.account);
}
const pageSize=32;
async function posts(q,me,params){
  const id=params.get('id'),before=params.get('before');
  const cursor=before&&/^([0-9]{1,16})\.([0-9a-f-]{36})$/.exec(before);
  if(before&&(!cursor||!Number.isSafeInteger(Number(cursor[1]))))reject(400,'留画翻页位置无效');
  const limit=id?1:pageSize+1;
  const rows=await q.all(`WITH actor(me) AS (VALUES(?)) SELECT p.*,h.hint,r.at,a.username AS name,
    EXISTS(SELECT 1 FROM mc_draw_unread u WHERE u.account=(SELECT me FROM actor) AND u.post=p.id) AS unread,
    (SELECT count(*) FROM mc_draw_guess g WHERE g.post=p.id) AS total
    FROM mc_draw_post p JOIN mc_accounts a ON a.id=p.owner
    LEFT JOIN mc_draw_post_hint h ON h.post=p.id LEFT JOIN mc_draw_reveal r ON r.post=p.id
    WHERE ${visiblePost} AND (? IS NULL OR p.id=?) ${cursor?'AND (p.created,p.id)<(?,?)':''}
    ORDER BY p.created DESC,p.id DESC LIMIT ?`,me,id,id,...(cursor?[Number(cursor[1]),cursor[2]]:[]),limit);
  const more=rows.length>pageSize;if(more)rows.pop();
  if(!rows.length)return {posts:[],next:null};
  // Apply the answer visibility to each work and its guesses in the same snapshot.
  const marks=rows.map(()=>'?').join(',');
  const answers=await q.all(`SELECT g.post,g.person,g.guess,g.created,a.username AS name FROM mc_draw_guess g
    JOIN mc_accounts a ON a.id=g.person LEFT JOIN mc_draw_reveal r ON r.post=g.post
    WHERE g.post IN (${marks}) AND (g.person=? OR r.at IS NOT NULL) ORDER BY g.created`,...rows.map(row=>row.id),me);
  const byPost=new Map();
  for(const {post,...guess} of answers){
    if(!byPost.has(post))byPost.set(post,[]);
    byPost.get(post).push(guess);
  }
  const result=[];
  for(const row of rows){
    const mine=me===row.owner,revealed=row.at!=null;
    const guesses=byPost.get(row.id)||[];
    result.push({id:row.id,owner:row.owner,name:row.name,hint:row.hint||'',mine,board:JSON.parse(row.board),created:row.created,total:row.total,unread:!!row.unread,revealed,answer:mine||revealed?row.answer:undefined,guesses:guesses.map(g=>({...g,correct:revealed?normalized(g.guess)===normalized(row.answer):undefined})),answered:guesses.some(g=>g.person===me)});
  }
  const last=rows.at(-1);
  return {posts:result,next:more?last.created+'.'+last.id:null};
}
async function readRoom(q,me,id){
  const row=await q.first(`WITH actor(me) AS (VALUES(?)) SELECT r.state FROM mc_draw_room r WHERE ${accessibleRoom} AND r.id=?`,me,id||'');
  if(!row)reject(404,'房间不存在或不可见');return JSON.parse(row.state);
}
async function bump(q,s){const version=randomUUID();await q.run('INSERT INTO mc_draw_pulse(room,version,deadline) VALUES(?,?,?) ON CONFLICT(room) DO UPDATE SET version=excluded.version,deadline=excluded.deadline',s.id,version,s.deadline);return version;}
async function save(q,s){await q.run('UPDATE mc_draw_room SET state=? WHERE id=?',JSON.stringify(s),s.id);return bump(q,s);}
// A quiet room costs one small, read-only metadata query per poll. A due deadline is rechecked inside a fresh write transaction.
export async function readDrawingRoom(store,me,params){
  const id=params.get('id');
  async function check(q,mayWrite){
    const now=Date.now(),pulse=await q.first(`WITH actor(me) AS (VALUES(?)) SELECT p.version,p.deadline FROM mc_draw_room r LEFT JOIN mc_draw_pulse p ON p.room=r.id WHERE ${accessibleRoom} AND r.id=?`,me,id||'');
    if(!pulse)reject(404,'房间不存在或不可见');
    const due=pulse.deadline&&pulse.deadline<=now;
    if((!pulse.version||due)&&!mayWrite)return null;
    if(!due&&pulse.version&&params.get('version')===pulse.version)return {unchanged:true,now,version:pulse.version};
    const s=await readRoom(q,me,id),before=s.serial;advance(s,now);
    const version=s.serial!==before?await save(q,s):pulse.version||await bump(q,s);return {...roomView(s,me,now),version};
  }
  return await store.transaction(false,q=>check(q,false))||store.transaction(true,q=>check(q,true));
}
export async function readDrawingChat(store,me,params,wake,abort){
  const id=params.get('id'),cursor=params.get('after');
  async function read(){
    return store.transaction(false,async q=>{
      const row=await q.first("SELECT json_extract(r.state,'$.chat') AS chat FROM mc_draw_room r JOIN mc_draw_member m ON m.room=r.id WHERE r.id=? AND m.person=?",id,me);
      if(!row)reject(404,'房间不存在或未入席');
      const chat=JSON.parse(row.chat||'[]'),latest=chat.at(-1);
      return {chat,cursor:latest?latest.by+'/'+latest.key:''};
    });
  }
  const wait=wake.watch('draw:'+id,abort,3000);
  try{
    let state=await read();
    if(cursor!==null&&cursor===state.cursor&&!abort.aborted){await wait.promise;if(!abort.aborted)state=await read();}
    if(cursor===state.cursor)return {unchanged:true,cursor};
    return state;
  }finally{wait.cancel();}
}
const player=(q,id)=>q.first('SELECT id,username AS name FROM mc_accounts WHERE id=?',id);
export async function getDrawing(q,me,view,params){
  const now=Date.now();
  if(view==='drawFeed')return {now,...await posts(q,me,params)};
  if(view==='drawInviteStatus'){
    const id=params.get('id'),room=await readRoom(q,me,id);
    if(!room.players.some(p=>p.id===me))reject(403,'请先入席');
    const rows=await q.all("SELECT i.guest FROM mc_draw_invite i JOIN mc_v8_entries e ON e.id=i.entry WHERE i.room=? AND i.sender=? AND e.body<>'消息已撤回'",id,me);
    return {sent:rows.map(r=>r.guest),members:room.players.map(p=>p.id),available:room.phase==='waiting'&&room.players.length<6};
  }
  if(view==='drawLobby'){
    const rows=await q.all(`WITH actor(me) AS (VALUES(?)) SELECT r.id,r.host,json_extract(r.state,'$.phase') AS phase,json_extract(r.state,'$.players') AS roster FROM mc_draw_room r WHERE ${accessibleRoom} AND r.mode=? ORDER BY r.created DESC LIMIT 36`,me,params.get('mode')||'timed');
    return {rooms:rows.map(row=>({...row,players:JSON.parse(row.roster)})).filter(s=>s.phase==='waiting'||s.players.some(p=>p.id===me)).map(s=>({id:s.id,phase:s.phase,players:s.players,host:s.host,member:s.players.some(p=>p.id===me)}))};
  }
  reject(400,'未知画室');
}
export async function changeDrawing(q,me,p){
  const now=Date.now();
  if(p.action==='drawPublish'){
    const key=requestKey(p);const prior=await q.first('SELECT id FROM mc_draw_post WHERE owner=? AND request=?',me,key);
    if(prior)return prior;
    if(await q.first('SELECT 1 FROM mc_draw_deleted_request WHERE owner=? AND request=?',me,key))reject(409,'这次发表的作品已删除');
    const answer=phrase(p.text),board=sketch(p.board);if(!board.length)reject(400,'画上几笔再发表吧');
    const hint=p.hint==null?'':p.hint;
    if(typeof hint!=='string'||[...hint.trim()].length>40)reject(400,'公开提示最多 40 个字');
    if(hint.trim()&&normalized(hint)===normalized(answer))reject(400,'提示与谜底相同，请换个说法');
    const id=randomUUID();await q.run('INSERT INTO mc_draw_post VALUES(?,?,?,?,?,?)',id,me,now,answer,JSON.stringify(board),key);
    await q.run('INSERT INTO mc_draw_reveal(post,at) VALUES(?,NULL)',id);
    if(hint.trim())await q.run('INSERT INTO mc_draw_post_hint(post,hint) VALUES(?,?)',id,hint.trim());
    await q.run(`WITH actor(me) AS (VALUES(?)) INSERT INTO mc_draw_unread(account,post) SELECT account,? FROM (${peers})`,me,id);
    return {id,drawingWake:await drawChange(q,me)};
  }
  if(['drawAnswer','drawReveal','drawRead','drawDelete'].includes(p.action)){
    const row=await q.first(`WITH actor(me) AS (VALUES(?)) SELECT p.owner,p.request,r.at FROM mc_draw_post p
      LEFT JOIN mc_draw_reveal r ON r.post=p.id WHERE ${visiblePost} AND p.id=?`,me,typeof p.id==='string'?p.id:'');
    if(p.action==='drawDelete'){
      if(!row)reject(404,'这幅画不存在或不可见');
      if(row.owner!==me)reject(403,'只有作者可以删除作品');
      // A delayed retry of the original publication must not recreate a deleted work.
      await q.run('INSERT OR IGNORE INTO mc_draw_deleted_request(owner,request) VALUES(?,?)',me,row.request);
      await q.run('DELETE FROM mc_draw_unread WHERE post=?',p.id);
      await q.run('DELETE FROM mc_draw_guess WHERE post=?',p.id);
      await q.run('DELETE FROM mc_draw_reveal WHERE post=?',p.id);
      await q.run('DELETE FROM mc_draw_post_hint WHERE post=?',p.id);
      await q.run('DELETE FROM mc_draw_post WHERE id=?',p.id);
      return {drawingWake:await drawChange(q,me)};
    }
    if(p.action==='drawReveal'){
      if(row?.owner!==me)reject(403,'只有作者可以揭晓答案');
      if(row.at!=null)return {id:p.id};
      await q.run('UPDATE mc_draw_reveal SET at=? WHERE post=?',now,p.id);
      return {id:p.id,drawingWake:await drawChange(q,me)};
    }
    if(p.action==='drawRead'){
      if(!row)reject(404,'这幅画不存在或不可见');
      const marked=await q.run('DELETE FROM mc_draw_unread WHERE account=? AND post=?',me,p.id);
      if(!marked.rowsAffected)return {};
      await q.run('INSERT INTO mc_draw_revision VALUES(?,1) ON CONFLICT(account) DO UPDATE SET value=value+1',me);
      return {drawingWake:[me]};
    }
    if(!row||row.owner===me)reject(403,'只有发布者的好友可以猜');
    const existing=await q.first('SELECT 1 AS ok FROM mc_draw_guess WHERE post=? AND person=?',p.id,me);
    if(existing)return {};
    if(row.at!=null)reject(409,'这幅画已经揭晓');
    await q.run('INSERT INTO mc_draw_guess VALUES(?,?,?,?)',p.id,me,phrase(p.text),now);
    return {drawingWake:await drawChange(q,row.owner)};
  }
  if(p.action==='drawCreate'){
    const key=requestKey(p),existing=await q.first('SELECT id FROM mc_draw_room WHERE host=? AND request=?',me,key);if(existing)return existing;
    const s=makeRoom(p.mode,await player(q,me),now);
    await q.run('INSERT INTO mc_draw_room VALUES(?,?,?,?,?,?)',s.id,me,s.mode,JSON.stringify(s),now,key);await q.run('INSERT INTO mc_draw_member VALUES(?,?)',s.id,me);await bump(q,s);return {id:s.id};
  }
  const s=await readRoom(q,me,p.id);
  advance(s,now);
  if(p.action==='drawInvite'){
    const guest=p.friendId;
    if(!s.players.some(u=>u.id===me))reject(403,'请先入席');
    if(s.phase!=='waiting'||s.players.length>=6)reject(409,'房间已开局或已满');
    if(typeof guest!=='string'||guest===me)reject(400,'请选择自己的好友');
    const pair=[me,guest].sort();
    const allowed=await q.first(`SELECT 1 AS ok WHERE ${friends('?','?')} `,me,guest,guest,me);
    if(!allowed)reject(403,'这位好友暂时无法受邀进入本房间');
    if(s.players.some(u=>u.id===guest))reject(409,'好友已经入席');
    const key='draw-invite:'+s.id+':'+guest;
    const existing=await q.first('SELECT e.id,e.body,i.entry FROM mc_v8_entries e LEFT JOIN mc_draw_invite i ON i.entry=e.id AND i.room=? AND i.sender=? AND i.guest=? WHERE e.author=? AND e.client_id=?',s.id,me,guest,me,key);
    if(existing?.entry&&existing.body!=='消息已撤回')return {id:s.id,entry:existing.id,already:true};
    // A recalled invitation remains in chat history; release its deduplication key for a new invitation.
    if(existing)await q.run('UPDATE mc_v8_entries SET client_id=id WHERE id=?',existing.id);
    const entry=randomUUID(),body='【一起玩】'+modes[s.mode]+'\n好友画室：'+s.id;
    await q.run("INSERT INTO mc_v8_entries(id,author,client_id,kind,scope,title,body,created) VALUES(?,?,?,'dm',?,'',?,?)",entry,me,key,pair.join(':'),body,now);
    await q.run('INSERT INTO mc_draw_invite(room,guest,sender,entry) VALUES(?,?,?,?) ON CONFLICT(room,guest,sender) DO UPDATE SET entry=excluded.entry',s.id,guest,me,entry);
    return {id:s.id,entry,already:false};
  }
  if(p.action==='drawJoin'){
    if(!s.players.some(p=>p.id===me)){
      if(s.phase!=='waiting'||s.players.length>=6)reject(409,'已经开局或房间已满');
      s.players.push({...await player(q,me),score:0});await q.run('DELETE FROM mc_draw_departed WHERE room=? AND person=?',s.id,me);await q.run('INSERT INTO mc_draw_member VALUES(?,?)',s.id,me);
    }
  }else if(p.action==='drawLeave'){
    if(!s.players.some(player=>player.id===me))reject(403,'你尚未加入这个房间');
    if(me===s.host||s.players.length<=1){
      for(const table of ['mc_draw_invite','mc_draw_member','mc_draw_departed','mc_draw_pulse'])
        await q.run('DELETE FROM '+table+' WHERE room=?',s.id);
      await q.run('DELETE FROM mc_draw_room WHERE id=?',s.id);
      return {id:s.id,closed:true};
    }
    await q.run('DELETE FROM mc_draw_invite WHERE room=? AND (guest=? OR sender=?)',s.id,me,me);
    await q.run('DELETE FROM mc_draw_member WHERE room=? AND person=?',s.id,me);
    await q.run('INSERT OR IGNORE INTO mc_draw_departed VALUES(?,?)',s.id,me);
    leaveSeat(s,me,now);
  }else if(p.action==='drawPlay'){
    play(s,me,p,now);
    if(p.op==='chat'){await q.run("UPDATE mc_draw_room SET state=json_set(state,'$.chat',json(?)) WHERE id=?",JSON.stringify(s.chat),s.id);return {id:s.id,message:s.chat.find(m=>m.key===p.key&&m.by===me)};}
  }else reject(400,'未知画室操作');
  await save(q,s);return {id:s.id};
}
