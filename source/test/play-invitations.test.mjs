import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {createApp} from '../server/index.mjs';
import {startTursoFixture} from './turso-fixture.mjs';

for(const storage of ['sqlite','turso'])test('一起玩邀请的送达、重试、人数与权限 · '+storage,async()=>{
  const dataDir=await mkdtemp(join(tmpdir(),'lychee-play-invite-'));
  const fix=storage==='turso'?await startTursoFixture({databasePath:join(dataDir,'test.sqlite')}):null;
  const origin='https://local.test';
  let app;
  try{
    app=await createApp({storage,dataDir,origin,webRoot:fileURLToPath(new URL('../source/web/',import.meta.url)),turso:fix&&{url:fix.url,authToken:fix.authToken}});
    async function api(user,path,p,expected=200){
      const r=await app.handle(new Request(origin+path,{method:p?'POST':'GET',headers:{origin,cookie:user.cookie||'','content-type':'application/json'},body:p?JSON.stringify(p):undefined}));
      const data=await r.json();assert.equal(r.status,expected,data.error);const c=r.headers.getSetCookie().find(v=>v.startsWith('__Host-lychee-account='));
      if(c)user.cookie=c.split(';')[0];return data;
    }
    async function account(name){const u={};await api(u,'/api/v640/account',{name,password:randomUUID(),mode:'register'});u.id=(await api(u,'/api/v640/workspace')).account.id;return u;}
    const read=(u,view,p={},code)=>api(u,'/api/v8/social?'+new URLSearchParams({accountId:u.id,view,...p}),null,code);
    const act=(u,action,fields,code)=>api(u,'/api/v8/social?accountId='+u.id,{action,...fields},code);
    const dm=(u,v)=>read(u,'dm',{id:v.id});
    async function befriend(a,b){await act(a,'friendRequest',{accountId:b.id});await act(b,'friendAccept',{accountId:a.id});}
    const [a,b,c,outsider,...fill]=await Promise.all(['主画手','受邀好友','已入座好友','私人朋友','座四','座五','座六','座七'].map(account));
    for(const p of [b,c,...fill])await befriend(a,p);
    await befriend(c,outsider);await befriend(c,b);
    for(const [mode,name] of [['timed','限时猜画'],['relay','传画接龙'],['bluff','真假画名']]){
      const {id}=await act(a,'drawCreate',{key:randomUUID(),mode});
      const offer=(u,receiver,code)=>act(u,'drawInvite',{id,friendId:receiver.id},code);
      const inviteBody='【一起玩】'+name+'\n好友画室：'+id;
      const results=await Promise.all([offer(a,b),offer(a,b)]);
      assert.equal(results[0].entry,results[1].entry);
      assert.equal((await dm(b,a)).messages.filter(m=>m.body===inviteBody).length,1);
      assert.equal((await read(a,'drawRoom',{id})).players.length,1);
      assert.deepEqual((await read(a,'drawInviteStatus',{id})).sent,[b.id]);
      await read(b,'drawInviteStatus',{id},403);await act(b,'drawInvite',{id,friendId:c.id},403);
      await act(c,'drawJoin',{id});await read(outsider,'drawRoom',{id},404);await act(outsider,'drawJoin',{id},404);
      await offer(a,outsider,403);
      // Forwarding the displayed text creates a normal DM, never a room-scoped invitation.
      await act(c,'message',{friendId:outsider.id,clientId:randomUUID(),body:inviteBody});
      await read(outsider,'drawRoom',{id},404);
      const firstInvite=await offer(c,outsider);
      assert.ok((await dm(outsider,c)).messages.some(m=>m.body===inviteBody));
      assert.equal((await read(outsider,'drawRoom',{id})).member,false);
      assert.deepEqual((await read(c,'drawInviteStatus',{id})).sent,[outsider.id]);
      await act(c,'recallDm',{friendId:outsider.id,messageId:firstInvite.entry});
      await read(outsider,'drawRoom',{id},404);
      await offer(c,outsider);await act(outsider,'drawJoin',{id});await act(outsider,'drawLeave',{id});
      await read(outsider,'drawRoom',{id},404);
      await offer(c,b);assert.ok((await dm(b,c)).messages.some(m=>m.body===inviteBody));
      await act(b,'drawJoin',{id});await act(b,'drawJoin',{id});
      assert.equal((await read(b,'drawRoom',{id})).players.length,3);
      await offer(a,b,409);
      for(const u of fill.slice(0,3))await act(u,'drawJoin',{id});
      await offer(a,fill[3],409);await act(fill[3],'drawJoin',{id},409);
      assert.equal((await read(a,'drawInviteStatus',{id})).available,false);
      await act(a,'drawPlay',{id,op:'start'});await offer(a,fill[3],409);
      const closed=(await act(a,'drawCreate',{mode,key:randomUUID()})).id;
      await act(a,'drawInvite',{id:closed,friendId:b.id});await act(a,'drawLeave',{id:closed});
      await read(b,'drawRoom',{id:closed},404);await act(b,'drawJoin',{id:closed},404);
      const transfer=(await act(a,'drawCreate',{mode,key:randomUUID()})).id;
      await act(c,'drawJoin',{id:transfer});await act(c,'drawInvite',{id:transfer,friendId:outsider.id});
      assert.equal((await read(outsider,'drawRoom',{id:transfer})).member,false);
      await act(c,'drawLeave',{id:transfer});await read(outsider,'drawRoom',{id:transfer},404);
      await act(c,'drawJoin',{id:transfer});await act(outsider,'drawJoin',{id:transfer},404);
      await act(c,'drawInvite',{id:transfer,friendId:outsider.id});await act(outsider,'drawJoin',{id:transfer});

    }
    for(const [game,name] of [['quiz','头脑王者'],['gomoku','五子棋'],['soup','海龟汤'],['riddles','脑筋急转弯']]){
      const invite=(id)=>act(a,'playInvite',{game,id,friendId:b.id});
      const id=randomUUID();await Promise.all([invite(id),invite(id)]);
      assert.equal((await invite(randomUUID())).id,id);
      const reciprocal=await act(b,'playInvite',{id:randomUUID(),friendId:a.id,game});
      assert.equal(reciprocal.id,id);assert.equal(reciprocal.status,'pending');
      assert.equal((await dm(b,a)).messages.filter(m=>m.body==='【一起玩】'+name+'\n好友对局：'+id).length,1);
      await act(c,'playRespond',{id,decision:'accept'},404);
      await act(a,'playRespond',{id,decision:'accept'},403);
      const accepted=await act(b,'playRespond',{id,decision:'accept'});
      assert.equal(accepted.status,'active');assert.equal((await read(a,'playMatch',{id})).guest,b.id);
      const abandoned=randomUUID();await invite(abandoned);await act(a,'playRespond',{id:abandoned,decision:'cancel'});
      await act(b,'playRespond',{id:abandoned,decision:'accept'},409);
      await act(a,'playInvite',{id:randomUUID(),friendId:outsider.id,game},403);
    }
  }finally{await app?.close();await fix?.close();await rm(dataDir,{recursive:true,force:true});}
});
