import {randomUUID} from 'node:crypto';
import {circleQuizTables} from './quiz-game.mjs';

export async function initCircleInvitations(store){
  await store.transaction(true,async q=>{
    for(const sql of circleQuizTables)await q.run(sql);
    await q.run('CREATE TABLE IF NOT EXISTS mc_circle_quiz_delivery(match_id TEXT PRIMARY KEY,guest TEXT NOT NULL,host TEXT NOT NULL)');
  });
}

export async function attachCircleInvitations(q,me,groups){
  if(!groups.length)return;
  const rows=await q.all(`SELECT g.id,g.garden AS gardenId,author.id AS host,author.username AS hostName
    FROM mc_members guest JOIN mc_quiz_game g ON g.garden=guest.garden AND g.guest=guest.slot
    JOIN mc_members host ON host.garden=g.garden AND host.slot=g.host
    JOIN mc_accounts author ON author.id=host.account
    LEFT JOIN mc_circle_quiz_delivery d ON d.match_id=g.id
    WHERE guest.account=? AND g.status='pending'
      AND (d.match_id IS NULL OR (d.guest=guest.account AND d.host=host.account))
    ORDER BY g.created DESC,g.id`,me);
  const map=new Map(groups.map(g=>[g.id,g]));
  for(const invitation of rows){
    const group=map.get(invitation.gardenId);
    if(!group)continue;
    if(!group.quizInvites)group.quizInvites=[];
    group.quizInvites.push(invitation);
    group.quizInvite=group.quizInvites[0];
    group.mentioned=true;
  }
}

// Keep the old circle game and its member slots authoritative. Only the named
// guest receives the account wake. A DM is added only for an existing friendship.
export async function deliverCircleInvitation(store,wake,bumpInvite,member,id,guestSlot){
  const to=await store.transaction(true,async q=>{
    const guest=await q.first(`SELECT g.account,room.name FROM mc_members g JOIN mc_gardens room ON room.id=g.garden
      JOIN mc_quiz_game game ON game.id=? AND game.garden=g.garden AND game.guest=g.slot AND game.host=? AND game.status='pending'
      WHERE g.garden=? AND g.slot=?`,id,member.slot,member.gardenId,guestSlot);
    if(!guest)return null;
    const inserted=await q.run('INSERT INTO mc_circle_quiz_delivery VALUES(?,?,?) ON CONFLICT(match_id) DO NOTHING',id,guest.account,member.accountId);
    if(!inserted.rowsAffected)return null;
    const [lo,hi]=[guest.account,member.accountId].sort();
    const friend=await q.first('SELECT 1 AS ok FROM mc_v8_friends WHERE lo=? AND hi=? AND accepted=1',lo,hi);
    if(friend){
      const body='【圈内约战】头脑王者\n'+guest.name.replace(/[\r\n]+/g,' ')+' · 请到原群应战\n圈子：'+member.gardenId+'\n对局编号：'+id;
      await q.run("INSERT INTO mc_v8_entries(id,author,client_id,kind,scope,title,body,created) VALUES(?,?,?,'dm',?,'',?,?)",randomUUID(),member.accountId,'circle-quiz:'+id,lo+':'+hi,body,Date.now());
    }
    await bumpInvite(q,guest.account);
    return {id:guest.account,scope:friend?lo+':'+hi:null};
  });
  if(to){wake.signal('invite:'+to.id);if(to.scope)wake.signal('dm:'+to.scope);wake.signal('group:'+member.gardenId);}
}
