import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {createApp} from '../server/index.mjs';
import {startTursoFixture} from './turso-fixture.mjs';

const origin='https://drawing.test',board=[['#31342c',7,12,14,35,60]];
for(const storage of ['sqlite','turso'])test('正式接口 · 四人、三种房间、留画揭晓、断线与并发 '+storage,async()=>{
  const dir=await mkdtemp(join(tmpdir(),'lychee-drawing-test-'));
  const fix=storage==='turso'?await startTursoFixture({databasePath:join(dir,'fixture.sqlite')}):null;
  const options={origin,storage,dataDir:dir,webRoot:fileURLToPath(new URL('../local-trial/',import.meta.url)),turso:fix&&{url:fix.url,authToken:fix.authToken}};
  let app=await createApp(options),delta=0;const original=Date.now;Date.now=()=>original()+delta;
  try{
    async function call(path,user,body,status=200){
      const res=await app.handle(new Request(origin+path,{method:body?'POST':'GET',headers:{origin,cookie:user?.cookie||'','content-type':'application/json'},body:body?JSON.stringify(body):undefined}));const d=await res.json();
      assert.equal(res.status,status,JSON.stringify([path,body?.action,body?.op,d]));return {d,cookie:res.headers.getSetCookie().find(c=>c.includes('lychee-account='))?.split(';')[0]};
    }
    async function account(name){const {cookie}=await call('/api/v640/account',null,{name,password:randomUUID(),mode:'register'});const u={cookie,name};u.id=(await call('/api/v640/workspace',u)).d.account.id;return u;}
    const [a,b,c,x]=await Promise.all(['画手小甲','朋友小乙','朋友小丙','路人小丁'].map(account));
    const action=(u,action,p={},status)=>call('/api/v8/social?accountId='+u.id,u,{action,...p},status).then(r=>r.d);
    const read=(u,view,p={},status)=>call('/api/v8/social?'+new URLSearchParams({accountId:u.id,view,...p}),u,null,status).then(r=>r.d);
    for(const friend of [b,c]){await action(a,'friendRequest',{accountId:friend.id});await action(friend,'friendAccept',{accountId:a.id});}
    const {id:garden}=await action(a,'groupCreate',{name:'同园留画验证'});
    const {code}=await action(a,'groupInviteCode',{groupId:garden});
    await call('/api/v640/workspace',x,{action:'join',code});
    const xHome=await read(x,'home');
    assert.ok(xHome.groups.some(g=>g.id===garden));
    const count=async u=>(await read(u,'home')).unread;
    assert.equal(await count(a).then(r=>r.drawing),0);
    const after=(await read(b,'home')).drawingRevision,start=performance.now();
    const changed=read(b,'drawChanges',{after});
    const key=randomUUID(),{id:post,drawingWake}=await action(a,'drawPublish',{key,text:'荷花',hint:'  猜一种花  ',board});
    assert.equal(drawingWake,undefined);
    assert.ok((await changed).revision>after);
    assert.ok(performance.now()-start<5000,'foreground drawing change wakes promptly');
    await action(a,'drawPublish',{key:randomUUID(),text:'荷花',hint:'荷花',board},400);
    await action(a,'drawPublish',{key:randomUUID(),text:'荷花',hint:'花'.repeat(41),board},400);
    await action(a,'drawPublish',{key:randomUUID(),text:'荷花',hint:['猜花'],board},400);
    const ownerPost=(await read(a,'drawFeed',{id:post})).posts[0];assert.equal(ownerPost.hint,'猜一种花');assert.equal(ownerPost.answer,'荷花');
    const friendPost=(await read(b,'drawFeed',{id:post})).posts[0];assert.equal(friendPost.hint,'猜一种花');assert.equal(friendPost.answer,undefined);assert.deepEqual((await read(x,'drawFeed',{id:post})).posts,[]);
    assert.deepEqual(friendPost.board,board);assert.deepEqual((await read(c,'drawFeed',{id:post})).posts[0].board,board);
    assert.equal(friendPost.unread,true);assert.equal(ownerPost.unread,false);
    assert.equal((await action(a,'drawPublish',{key,text:'荷花',board})).id,post);
    assert.equal((await read(x,'drawFeed')).posts.length,0);await action(x,'drawAnswer',{id:post,text:'荷花'},403);
    assert.equal((await read(x,'home')).drawingRevision,xHome.drawingRevision);
    await action(x,'drawRead',{id:post},404);await action(x,'drawReveal',{id:post},403);await action(b,'drawReveal',{id:post},403);
    const empty=(await action(a,'drawPublish',{key:randomUUID(),text:'迟到的谜底',board})).id;
    const fromB=(await action(b,'drawPublish',{key:randomUUID(),text:'乙的画',board})).id;
    assert.equal((await read(a,'drawFeed',{id:fromB})).posts.length,1);
    assert.equal((await read(c,'drawFeed',{id:fromB})).posts.length,0);
    await action(a,'post',{kind:'feed',title:'园中事',body:'独立的园中事未读',clientId:randomUUID()});
    const before=await count(b);
    assert.equal(before.drawing,2);assert.equal(before.garden,before.feed+before.questions+2);assert.equal(before.private,0);
    await Promise.all([action(b,'drawRead',{id:post}),action(b,'drawRead',{id:post})]);
    const seen=await count(b);assert.equal(seen.drawing,1);assert.equal(seen.garden,before.garden-1);assert.equal(seen.feed,before.feed);
    assert.equal((await read(b,'drawFeed',{id:empty})).posts[0].unread,true);
    assert.equal((await read(c,'drawFeed',{id:post})).posts[0].unread,true);assert.equal((await count(c)).drawing,2);
    await action(b,'drawReveal',{id:fromB});
    const early=(await read(a,'drawFeed',{id:fromB})).posts[0];
    assert.equal(early.answer,'乙的画');assert.equal(early.total,0);
    await app.close();app=await createApp(options);
    assert.equal((await count(b)).drawing,1);assert.equal((await count(c)).drawing,2);
    await action(a,'drawAnswer',{id:post,text:'荷花'},403);await action(b,'drawAnswer',{id:post,text:'雨伞'});
    let p=(await read(c,'drawFeed',{id:post})).posts[0];assert.equal(p.answer,undefined);assert.deepEqual(p.guesses,[]);assert.equal(p.total,1);
    await action(c,'drawAnswer',{id:post,text:'荷花'});delta+=12*3600000+10;
    p=(await read(b,'drawFeed',{id:post})).posts[0];assert.equal(p.answer,undefined);assert.equal(p.revealed,false);
    await Promise.all([action(a,'drawReveal',{id:post}),action(a,'drawReveal',{id:post})]);
    p=(await read(b,'drawFeed',{id:post})).posts[0];assert.equal(p.answer,'荷花');assert.equal(p.guesses.filter(g=>g.correct).length,1);
    delta+=12*3600000+1;p=(await read(b,'drawFeed',{id:empty})).posts[0];assert.equal(p.revealed,false);assert.equal(p.hint,'');assert.equal(p.answer,undefined);
    await action(b,'drawAnswer',{id:empty,text:'不知道'});p=(await read(c,'drawFeed',{id:empty})).posts[0];assert.equal(p.revealed,false);assert.deepEqual(p.guesses,[]);
    await action(a,'drawReveal',{id:empty});p=(await read(c,'drawFeed',{id:empty})).posts[0];assert.equal(p.revealed,true);assert.equal(p.guesses[0].correct,false);await action(c,'drawAnswer',{id:empty,text:'再来'},409);

    // Supply rows with the old schema, as if the current server had never seen these works.
    await app.close();
    const db=fix?.sqlite||new DatabaseSync(join(dir,'accounts.sqlite'));
    const oldDelay=12*3600000,oldNow=Date.now();
    const oldPosts=Array.from({length:34},()=>randomUUID()),[publicOld,waitingOld,freshOld]=oldPosts;
    const seedPost=db.prepare('INSERT INTO mc_draw_post VALUES(?,?,?,?,?,?)');
    for(const id of oldPosts)seedPost.run(id,a.id,id===freshOld?oldNow:oldNow-oldDelay-10000,'旧画',JSON.stringify(board),randomUUID());
    const seedGuess=db.prepare('INSERT INTO mc_draw_guess VALUES(?,?,?,?)');
    for(const id of [publicOld,freshOld])seedGuess.run(id,b.id,'旧画',oldNow);
    if(!fix)db.close();
    app=await createApp(options);
    assert.equal((await read(b,'drawFeed',{id:publicOld})).posts[0].answer,'旧画');
    assert.equal((await read(b,'drawFeed',{id:waitingOld})).posts[0].answer,undefined);
    assert.equal((await read(c,'drawFeed',{id:freshOld})).posts[0].answer,undefined);
    assert.equal((await count(c)).drawing,2);
    const first=await read(b,'drawFeed'),second=await read(b,'drawFeed',{before:first.next});
    const ids=new Set([...first.posts,...second.posts].map(p=>p.id));
    assert.equal(first.posts.length,32);assert.equal(ids.size,oldPosts.length+3);
    assert.ok(oldPosts.every(id=>ids.has(id)));assert.equal(second.next,null);
    await action(b,'drawAnswer',{id:waitingOld,text:'补猜'});
    delta+=oldDelay+1;await app.close();app=await createApp(options);
    for(const id of [waitingOld,freshOld])assert.equal((await read(c,'drawFeed',{id})).posts[0].revealed,false);
    await action(a,'drawReveal',{id:waitingOld});assert.equal((await read(c,'drawFeed',{id:waitingOld})).posts[0].answer,'旧画');
    const deleting=(await read(c,'home')).unread;
    await action(b,'drawDelete',{id:post},403);await action(x,'drawDelete',{id:post},404);
    assert.equal((await read(c,'drawFeed',{id:post})).posts[0].revealed,true);
    await action(a,'drawDelete',{id:post});await action(a,'drawDelete',{id:post},404);
    await action(a,'drawPublish',{key,text:'荷花',board},409);
    assert.deepEqual((await read(c,'drawFeed',{id:post})).posts,[]);
    assert.equal((await count(c)).drawing,deleting.drawing-1);
    assert.equal((await count(c)).feed,deleting.feed);
    assert.equal((await read(c,'drawFeed',{id:empty})).posts[0].unread,true);
    await action(a,'drawDelete',{id:freshOld});
    await action(b,'drawAnswer',{id:freshOld,text:'迟到的作答'},403);
    const afterDelete=fix?.sqlite||new DatabaseSync(join(dir,'accounts.sqlite'));
    for(const table of ['mc_draw_post','mc_draw_guess','mc_draw_reveal','mc_draw_unread','mc_draw_post_hint']){
      const column=table==='mc_draw_post'?'id':'post';
      assert.equal(afterDelete.prepare('SELECT COUNT(*) AS n FROM '+table+' WHERE '+column+' IN (?,?)').get(post,freshOld).n,0);
    }
    if(!fix)afterDelete.close();
    const people=[a,b,c];
    const get=(u,id)=>read(u,'drawRoom',{id});
    const move=(u,s,op,info={},status)=>action(u,'drawPlay',{id:s.id,serial:s.serial,op,...info},status);
    const ready=(u,id)=>action(u,'drawPlay',{id,op:'ready',ready:true});
    async function room(mode){
      const {id}=await action(a,'drawCreate',{mode,key:randomUUID()});
      await read(x,'drawRoom',{id},404);await action(x,'drawJoin',{id},404);
      assert.ok((await read(b,'drawLobby',{mode})).rooms.some(s=>s.id===id));
      await Promise.all([b,c].map(u=>action(u,'drawJoin',{id})));let s=await get(a,id);
      assert.equal((await read(a,'drawRoom',{id,version:s.version})).unchanged,true);assert.equal(s.players.length,3);
      await Promise.all(people.map(u=>ready(u,id)));
      await move(a,await get(a,id),'start');return id;
    }
    async function chatCase(id,mode){
      const key=randomUUID(),message={id,op:'chat',key,text:'来看看轮到谁啦'};
      await Promise.all([action(a,'drawPlay',message),action(a,'drawPlay',message)]);
      const before=await get(b,id);assert.equal(before.chat.filter(m=>m.key===key).length,1);
      await action(b,'drawPlay',{id,op:'chat',key:randomUUID(),text:'看到啦'});
      assert.equal((await get(a,id)).chat.at(-1).by,b.id);
      await action(x,'drawPlay',message,404);
      assert.equal((await get(a,id)).phase,before.phase,mode);
    }
    const timed=await room('timed');let s=await get(a,timed);await chatCase(timed,'timed');
    for(let turn=0;turn<3;turn++){
      const drawer=people.find(p=>p.id===s.artist),guessers=people.filter(u=>u!==drawer),ds=await get(drawer,timed);
      assert.equal((await get(guessers[0],timed)).choices,undefined);
      assert.deepEqual(ds.choiceTiers,['easy','normal','hard']);const word=ds.choices[0];await move(drawer,s,'choose',{text:word});s=await get(drawer,timed);
      assert.equal((await get(guessers[0],timed)).answer,undefined);
      await move(drawer,s,'chat',{text:'答案是'+word,key:randomUUID()},400);
      await move(drawer,s,'chat',{text:'有一个圆圆的轮廓',key:randomUUID()});
      assert.deepEqual((await get(guessers[0],timed)).correct,[]);
      await Promise.all([move(drawer,s,'ink',{rev:2,board}),move(guessers[0],s,'guess',{text:word})]);await move(drawer,s,'ink',{rev:1,board:[]});
      const snapshot=await get(guessers[1],timed);assert.deepEqual(snapshot.board,board);assert.equal(snapshot.correct.length,1);
      if(turn===0){await app.close();app=await createApp(options);assert.deepEqual((await get(drawer,timed)).board,board);}
      await move(guessers[1],s,'guess',{text:word});s=await get(drawer,timed);assert.equal(s.phase,'reveal');assert.equal(s.answer,word);
      delta+=8100;const parallel=await Promise.all(people.map(u=>get(u,timed)));assert.ok(parallel.every(p=>p.serial===s.serial+1));s=parallel[0];
    }
    assert.equal(s.phase,'finished');assert.equal(s.history.length,3);assert.equal(s.players.reduce((t,p)=>t+p.score,0),27);
    await move(a,s,'again',{},409);
    const timedNext=await room('timed');s=await get(a,timedNext);const standard=s.choices[1];delta+=18001;s=await get(a,timedNext);assert.equal(s.phase,'draw');assert.equal(s.answer,standard);delta+=100001;s=await get(a,timedNext);assert.equal(s.phase,'reveal');
    const relay=await room('relay');await chatCase(relay,'relay');s=await get(a,relay);await Promise.all(people.map((u,i)=>move(u,s,'submit',{text:'第'+i+'本'})));
    s=await get(b,relay);assert.equal(s.phase,'illustrate');assert.equal(s.books,undefined);
    const prior=s.previous.value;await move(b,s,'ink',{rev:1,board});assert.deepEqual((await get(b,relay)).draft,board);assert.equal((await get(a,relay)).draft,undefined);
    await Promise.all(people.map(u=>move(u,s,'submit',{board})));s=await get(b,relay);assert.equal(s.phase,'caption');assert.deepEqual(s.previous.value,board);assert.equal(s.previous.by===b.id,false);
    await Promise.all(people.map((u,i)=>move(u,s,'submit',{text:'猜词'+i})));s=await get(b,relay);assert.equal(s.phase,'album');assert.equal(s.books.length,3);assert.ok(s.books.every(book=>book.length===3));assert.ok(s.books.some(book=>book[0].value===prior));
    const index=s.players.findIndex(p=>p.id===a.id);await move(b,s,'like',{index});assert.equal((await get(a,relay)).players[index].score,1);
    const bluff=await room('bluff');await chatCase(bluff,'bluff');s=await get(a,bluff);
    for(let turn=0;turn<3;turn++){
      const drawer=people.find(u=>u.id===s.artist),others=people.filter(u=>u!==drawer);
      const word=(await get(drawer,bluff)).choices[0];await move(drawer,s,'choose',{text:word});s=await get(drawer,bluff);
      await move(drawer,s,'submit',{board});s=await get(drawer,bluff);
      await Promise.all(others.map((u,i)=>move(u,s,'fake',{text:'假名'+i})));s=await get(others[0],bluff);
      assert.equal(s.phase,'vote');assert.equal(s.answer,undefined);assert.ok(s.options.every(o=>o.real===undefined&&o.authors===undefined));
      await move(others[0],s,'vote',{option:s.options.find(o=>o.own).id},400);
      await Promise.all([move(others[0],s,'vote',{option:s.options.find(o=>o.name===word).id}),move(others[1],s,'vote',{option:s.options.find(o=>o.name==='假名0').id})]);
      s=await get(drawer,bluff);assert.equal(s.phase,'reveal');assert.equal(s.points[others[0].id],3);assert.equal(s.points[drawer.id]||0,0);
      delta+=8100;s=await get(a,bluff);
    }
    assert.equal(s.phase,'finished');assert.equal(s.history.length,3);
    const extras=await Promise.all(['候场丁','候场戊','候场己','候场庚'].map(account));
    for(const u of extras){
      await action(a,'friendRequest',{accountId:u.id});await action(u,'friendAccept',{accountId:a.id});
    }
    for(const mode of ['timed','relay','bluff']){
      const {id}=await action(a,'drawCreate',{mode,key:randomUUID()});
      await move(a,await get(a,id),'start',{},409);
      await action(b,'drawJoin',{id});
      if(mode==='timed'){await Promise.all([a,b].map(u=>ready(u,id)));await move(a,await get(a,id),'start');assert.equal((await get(b,id)).phase,'choose');}
      else await move(a,await get(a,id),'start',{},409);
      const full=(await action(a,'drawCreate',{mode,key:randomUUID()})).id;
      for(const guest of [b,c,...extras.slice(0,3)])await action(guest,'drawJoin',{id:full});
      await action(extras[3],'drawJoin',{id:full},409);assert.equal((await get(a,full)).players.length,6);
      await Promise.all([a,b,c,...extras.slice(0,3)].map(u=>ready(u,full)));
      await move(a,await get(a,full),'start');
    }
  }finally{Date.now=original;await app.close();await fix?.close();await rm(dir,{recursive:true,force:true});}
});
