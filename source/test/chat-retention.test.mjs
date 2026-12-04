import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtemp,mkdir,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {socialStore} from '../server/social-store.mjs';
import {chatRetention,chatBoundary,threeDays} from '../server/chat-retention.mjs';
import {createTursoClient} from '../server/turso-client.mjs';
import {startTursoFixture} from './turso-fixture.mjs';

for(const storage of ['sqlite','turso'])test('统一三天边界、停机补清和游戏保留 '+storage,async()=>{
  const dir=await mkdtemp(join(tmpdir(),'lychee-retention-'));
  const fixture=storage==='turso'?await startTursoFixture({databasePath:join(dir,'remote.sqlite')}):null;
  const client=fixture?await createTursoClient(fixture):undefined;
  const store=await socialStore({dataDir:dir,client});
  // Skip an entire cycle while the service is off. A newer writer's post-boundary
  // message must survive catch-up; a message a millisecond before it must disappear.
  const boundary=Date.parse('2026-12-10T00:00:00+08:00');
  assert.equal(chatBoundary(boundary-1),boundary-threeDays);
  assert.equal(chatBoundary(boundary),boundary);
  let time=boundary-threeDays-1,retention,legacy;
  const prefix=fixture?'g_0123456789abcdef0123456789abcdef_':'';
  try{
    retention=await chatRetention(store,fixture?undefined:dir,()=>time);
    await store.transaction(true,async q=>{
      for(const [id,kind,created] of [['dm','dm',boundary-1],['group','group',boundary-1],['current','dm',boundary],['post','post',0]]){
        await q.run("INSERT INTO mc_v8_entries(id,author,client_id,kind,scope,title,body,created) VALUES(?,'me',?,?,'scope','','正文',?)",id,id,kind,created);
      }
      await q.run("UPDATE mc_v8_entries SET reply_to='dm' WHERE id='current'");
      await q.run("INSERT INTO mc_v813_dm_photo VALUES('dm','旧图片'),('current','新图片')");
      await q.run("INSERT INTO mc_v8_legacy_delivery(entry) VALUES('group')");
      await q.run("INSERT INTO mc_chat_recall_state VALUES('dm',1)");
      await q.run("INSERT INTO mc_chat_mentions VALUES('group','friend')");
      await q.run("INSERT INTO mc_v81_group_pin VALUES('garden','group')");
      await q.run("INSERT INTO mc_draw_invite VALUES('room','guest','me','dm')");
      await q.run("INSERT INTO mc_v8_friends VALUES('a','b','a',1)");
      const state={phase:'draw',players:[{score:7}],board:[1],chat:[{at:boundary-1,text:'清除'},{at:boundary,text:'保留'}]};
      await q.run("INSERT INTO mc_draw_room VALUES('room','me','timed',?,0,'req')",JSON.stringify(state));
    });
    await mkdir(join(dir,'gardens'));
    legacy=new DatabaseSync(fixture?join(dir,'remote.sqlite'):join(dir,'gardens','legacy.sqlite'));
    legacy.exec(`CREATE TABLE ${prefix}notes(id TEXT,created INTEGER);
      CREATE TABLE ${prefix}chat_details(note_id TEXT,reply_to TEXT,edit_body TEXT);
      CREATE TABLE ${prefix}chat_pictures(note_id TEXT,jpeg TEXT);
      CREATE TABLE ${prefix}v61_events(id TEXT,kind TEXT,created INTEGER);
      CREATE TABLE ${prefix}v61_notices_read(member TEXT,id TEXT);
      CREATE TABLE ${prefix}phone_circle_chat_v1(team TEXT,room TEXT,id TEXT,reply TEXT,created INTEGER);
      CREATE TABLE ${prefix}soup_turn(mode TEXT,created INTEGER);
      CREATE TABLE ${prefix}gomoku_comments(id TEXT);
      INSERT INTO ${prefix}notes VALUES('chat.old',${boundary-1}),('chat.new',${boundary}),('wall',1);
      INSERT INTO ${prefix}chat_details VALUES('chat.old',NULL,'撤回的原文'),('chat.new','chat.old',NULL);
      INSERT INTO ${prefix}chat_pictures VALUES('chat.old','jpeg');
      INSERT INTO ${prefix}v61_events VALUES('msg','chat',1),('goal','goal',1);
      INSERT INTO ${prefix}v61_notices_read VALUES('a','msg');
      INSERT INTO ${prefix}phone_circle_chat_v1 VALUES('a','b','old','',1),('a','b','new','old',${boundary});
      INSERT INTO ${prefix}soup_turn VALUES('ask',1),('chat',1);
      INSERT INTO ${prefix}gomoku_comments VALUES('1.legacy'),('1.new.${boundary}')`);
    await retention.ensure();await retention.close();retention=null;
    time=boundary+10;
    retention=await chatRetention(store,fixture?undefined:dir,()=>time);
    await Promise.all([retention.ensure(),retention.ensure()]);
    await store.transaction(false,async q=>{
      const ids=(await q.all('SELECT id FROM mc_v8_entries ORDER BY id')).map(r=>r.id);
      assert.deepEqual(ids,['current','post']);
      assert.equal((await q.first("SELECT reply_to FROM mc_v8_entries WHERE id='current'")).reply_to,null);
      assert.deepEqual((await q.all('SELECT entry FROM mc_v813_dm_photo')).map(r=>r.entry),['current']);
      for(const t of ['mc_chat_recall_state','mc_chat_mentions','mc_v8_legacy_delivery','mc_v81_group_pin','mc_draw_invite'])assert.equal((await q.first('SELECT COUNT(*) n FROM '+t)).n,0,t);
      assert.equal((await q.first('SELECT accepted FROM mc_v8_friends')).accepted,1);
      const room=JSON.parse((await q.first('SELECT state FROM mc_draw_room')).state);
      assert.deepEqual(room,{phase:'draw',players:[{score:7}],board:[1],chat:[{at:boundary,text:'保留'}]});
    });
    const first=(name,column)=>legacy.prepare('SELECT '+column+' FROM '+prefix+name+' ORDER BY rowid').all().map(r=>r[column]);
    assert.deepEqual(first('notes','id'),['chat.new','wall']);
    assert.deepEqual(first('chat_details','reply_to'),[null]);assert.deepEqual(first('chat_pictures','jpeg'),[]);
    assert.deepEqual(first('v61_events','kind'),['goal']);assert.deepEqual(first('v61_notices_read','id'),[]);
    assert.deepEqual(first('phone_circle_chat_v1','reply'),['']);assert.deepEqual(first('soup_turn','mode'),['ask']);
    assert.deepEqual(first('gomoku_comments','id'),['1.new.'+boundary]);
  }finally{await retention?.close();legacy?.close();await store.close();client?.close();await fixture?.close();await rm(dir,{recursive:true,force:true});}
});
