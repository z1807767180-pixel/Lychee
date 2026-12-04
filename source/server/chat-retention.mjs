import {DatabaseSync} from 'node:sqlite';
import {readdir} from 'node:fs/promises';
import {join} from 'node:path';

// All accounts share the same calendar. Midnight in Beijing on this date is a boundary.
const anchor=Date.UTC(2026,11,3,16);
export const threeDays=3*24*60*60*1000;
export function chatBoundary(time){
  return anchor+Math.floor((time-anchor)/threeDays)*threeDays;
}
const localGarden=/^(legacy|[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})\.sqlite$/;
const domainTable=/^(g_[a-f0-9]{32}_)?(notes|chat_pictures|chat_mentions|chat_details|v61_events|v61_notices_read|phone_circle_chat_v1|soup_turn|gomoku_comments)$/;
async function clearGardenTables(q,boundary,pins,unpin,garden){
  const groups=new Map();
  for(const {name} of await q.all("SELECT name FROM sqlite_master WHERE type='table'")){
    const found=domainTable.exec(name);if(!found)continue;
    const [,prefix='',short]=found;
    if(!groups.has(prefix))groups.set(prefix,new Set());
    groups.get(prefix).add(short);
  }
  for(const [prefix,tables] of groups){
    const table=name=>prefix+name;
    for(const pin of pins){
      const sameGarden=garden?pin.garden===garden:(pin.garden==='legacy'?'':'g_'+pin.garden.replaceAll('-','')+'_')===prefix;
      if(sameGarden&&tables.has('notes')&&!(await q.all('SELECT id FROM '+table('notes')+' WHERE id=? AND created>=?',pin.message,boundary)).length){
        await unpin(pin);
      }
    }
    if(tables.has('notes')){
      const notes=table('notes'),expired="SELECT id FROM "+notes+" WHERE id GLOB 'chat.*' AND created<?";
      for(const name of ['chat_details','chat_pictures','chat_mentions']){
        if(tables.has(name))await q.run('DELETE FROM '+table(name)+' WHERE note_id IN ('+expired+')',boundary);
      }
      await q.run('DELETE FROM '+notes+" WHERE id GLOB 'chat.*' AND created<?",boundary);
      if(tables.has('chat_details'))await q.run('UPDATE '+table('chat_details')+' SET reply_to=NULL WHERE reply_to LIKE \'chat.%\' AND NOT EXISTS(SELECT 1 FROM '+notes+' WHERE id=reply_to)');
    }
    if(tables.has('phone_circle_chat_v1')){
      const circles=table('phone_circle_chat_v1');
      await q.run('DELETE FROM '+circles+' WHERE created<?',boundary);
      await q.run("UPDATE "+circles+" AS c SET reply='' WHERE reply<>'' AND NOT EXISTS(SELECT 1 FROM "+circles+" t WHERE t.team=c.team AND t.room=c.room AND t.id=c.reply)");
    }
    if(tables.has('v61_events')){
      const events=table('v61_events'),where="kind IN ('chat','room-chat') AND created<?";
      if(tables.has('v61_notices_read'))await q.run('DELETE FROM '+table('v61_notices_read')+' WHERE id IN (SELECT id FROM '+events+' WHERE '+where+')',boundary);
      await q.run('DELETE FROM '+events+' WHERE '+where,boundary);
    }
    if(tables.has('soup_turn'))await q.run("DELETE FROM "+table('soup_turn')+" WHERE mode='chat' AND created<?",boundary);
    // Older chess comments have no date. New IDs end in the creation cycle.
    if(tables.has('gomoku_comments'))await q.run('DELETE FROM '+table('gomoku_comments')+" WHERE id NOT LIKE '%.%.'||?",String(boundary));
  }
}
async function localGardens(dir,boundary,pins,unpin){
  const folder=join(dir,'gardens');
  const files=await readdir(folder,{withFileTypes:true}).catch(e=>{if(e.code==='ENOENT')return [];throw e;});
  for(const f of files){
    if(!f.isFile()||!localGarden.test(f.name))continue;
    const db=new DatabaseSync(join(folder,f.name));
    try{
      db.exec('PRAGMA busy_timeout=5000;BEGIN IMMEDIATE');
      await clearGardenTables({all:(sql,...args)=>db.prepare(sql).all(...args),run:(sql,...args)=>db.prepare(sql).run(...args)},boundary,pins,unpin,f.name.slice(0,-7));
      db.exec('COMMIT');
    }finally{db.close();}
  }
}
async function clearMessages(q,boundary){
  const expired="SELECT id FROM mc_v8_entries WHERE kind IN ('dm','group') AND created<?";
  for(const table of ['mc_v813_dm_photo','mc_chat_mentions','mc_chat_recall_state','mc_v8_legacy_delivery','mc_draw_invite']){
    await q.run('DELETE FROM '+table+' WHERE entry IN ('+expired+')',boundary);
  }
  await q.run('DELETE FROM mc_v81_group_pin WHERE message IN ('+expired+')',boundary);
  await q.run("UPDATE mc_v8_entries SET reply_to=NULL WHERE kind IN ('dm','group') AND reply_to IN ("+expired+')',boundary);
  await q.run("DELETE FROM mc_v8_entries WHERE kind IN ('dm','group') AND created<?",boundary);
  await q.run("UPDATE mc_draw_room SET state=json_set(state,'$.chat',json(COALESCE((SELECT json_group_array(json(value)) FROM json_each(state,'$.chat') WHERE json_extract(value,'$.at')>=?), '[]'))) WHERE EXISTS(SELECT 1 FROM json_each(state,'$.chat') WHERE COALESCE(json_extract(value,'$.at'),0)<?)",boundary,boundary);
  await q.run('DELETE FROM mc_v8_legacy_reads WHERE created<?',boundary);
}
// The durable marker and social data commit together. A missed timer or a restart
// retries the same cutoff; another process can safely win the transaction first.
export async function chatRetention(store,dataDir,now=Date.now){
  const schema='CREATE TABLE IF NOT EXISTS mc_chat_cycle(id INTEGER PRIMARY KEY CHECK(id=1),boundary INTEGER NOT NULL)';
  let finished=await store.transaction(true,async q=>{
    await q.run(schema);
    await q.run('INSERT OR IGNORE INTO mc_chat_cycle VALUES(1,?)',chatBoundary(now()));
    return Number((await q.first('SELECT boundary FROM mc_chat_cycle WHERE id=1')).boundary);
  });
  let running,timer,closed=false;
  async function ensure(){
    const due=chatBoundary(now());if(due<=finished)return;
    if(!running)running=store.transaction(true,async q=>{
      const row=await q.first('SELECT boundary FROM mc_chat_cycle WHERE id=1');
      if(Number(row.boundary)<due){
        const pins=await q.all("SELECT garden,message FROM mc_v81_group_pin WHERE message LIKE 'chat.%'");
        const unpin=(target,pin)=>target.run('DELETE FROM mc_v81_group_pin WHERE garden=? AND message=?',pin.garden,pin.message);
        if(q.batch){
          const statements=[],plan={all:q.all,run:(sql,...args)=>{statements.push({sql,args});}};
          await clearMessages(plan,due);await clearGardenTables(plan,due,pins,pin=>unpin(plan,pin));
          // Keep the remote transaction brief, including installations with many gardens.
          for(let i=0;i<statements.length;i+=100)await q.batch(statements.slice(i,i+100));
        }else{
          await clearMessages(q,due);
          await localGardens(dataDir,due,pins,pin=>unpin(q,pin));
        }
        await q.run('UPDATE mc_chat_cycle SET boundary=? WHERE id=1',due);
      }
    }).then(()=>{finished=due;}).finally(()=>{running=null;});
    await running;if(chatBoundary(now())>finished)await ensure();
  }
  function schedule(delay){
    if(closed)return;
    timer=setTimeout(()=>ensure().then(()=>schedule(),()=>schedule(10000)),delay??Math.max(1,finished+threeDays-now()));
    timer.unref();
  }
  await ensure();schedule();
  return {ensure,async close(){closed=true;clearTimeout(timer);await running;}};
}
