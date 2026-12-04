import {initCircleInvitations,attachCircleInvitations,deliverCircleInvitation} from './circle-quiz-invitation.mjs';
import {createHash,randomUUID,randomBytes} from 'node:crypto';
import {InputError,reject,json,joinMembership,gardenText} from './accounts.mjs';
import {chatBoundary,chatRetention} from './chat-retention.mjs';
import {createSocialWake} from './social-wake.mjs';
import {getDrawing,changeDrawing,readDrawingRoom,readDrawingChat,initDrawingPosts,drawingInfo,readDrawingChanges} from './drawing-social.mjs';
import {socialStore} from './social-store.mjs';
import {socialHistory} from './social-history.mjs';
import {getPlay,changePlay,playRoom} from './social-play.mjs';

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const day=()=>new Date(Date.now()+28800000).toISOString().slice(0,10);
const pair=(a,b)=>[a,b].sort();
const covers=['/mobile/break-room.webp','/mobile/tile-garden.webp','/mobile/garden-feed.webp'];
const cover=id=>covers[createHash('sha256').update(id).digest()[0]%covers.length];
const assertUuid=value=>{if(typeof value!=='string'||!uuid.test(value))reject(400,'标识无效');return value;};
const text=(value,max,empty=false)=>{
  if(typeof value!=='string'||value.trim().length>max||(!empty&&!value.trim())||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value))reject(400,'请检查文字内容和长度');
  return value.trim();
};
const validKind=k=>{if(k!=='feed'&&k!=='questions')reject(400,'栏目无效');return k;};
export function accountToolsGarden(account){
  const hex=createHash('sha256').update('lychee/v8/private-tools/'+account).digest('hex');
  // UUID v5 format is disjoint from all UUID v4 gardens created by the product.
  return [hex.slice(0,8),hex.slice(8,12),'5'+hex.slice(13,16),'8'+hex.slice(17,20),hex.slice(20,32)].join('-');
}
const groupSelect="SELECT g.id,g.name,g.subtitle,g.revision,(SELECT revision FROM mc_v815_group_media x WHERE x.garden=g.id AND x.kind='avatar') AS avatarRevision,(SELECT revision FROM mc_v815_group_media x WHERE x.garden=g.id AND x.kind='hero') AS heroRevision,m.role,m.slot AS selfSlot,(SELECT COUNT(*) FROM mc_members others WHERE others.garden=g.id) AS memberCount,"+
  "EXISTS(SELECT 1 FROM mc_chat_mentions t JOIN mc_v8_entries e ON e.id=t.entry WHERE t.recipient=m.account AND e.kind='group' AND e.scope=g.id AND e.seq>COALESCE((SELECT through FROM mc_v8_reads WHERE account=m.account AND scope='group:'||g.id),0)) AS mentioned,"+
  "(SELECT COUNT(*) FROM mc_v8_entries e WHERE e.kind='group' AND e.scope=g.id AND e.author<>m.account AND e.seq>COALESCE((SELECT through FROM mc_v8_reads r WHERE r.account=m.account AND r.scope='group:'||g.id),0)) AS unread "+
  'FROM mc_members m JOIN mc_gardens g ON g.id=m.garden WHERE m.account=?';
const mediaUrl=(accountId,view,id,extra)=>'/api/v8/social?'+new URLSearchParams({accountId,view,id,...extra});
function groupFields({avatarRevision,heroRevision,...g},me){
  const avatarUrl=avatarRevision?mediaUrl(me,'groupMedia',g.id,{kind:'avatar',rev:avatarRevision}):cover(g.id);
  const heroes=['/mobile/orchard-courtyard.jpg','/mobile/hd-theme-1.webp','/mobile/hd-theme-2.webp','/mobile/hd-theme-3.webp'];
  const heroUrl=heroRevision?mediaUrl(me,'groupMedia',g.id,{kind:'hero',rev:heroRevision}):heroes[createHash('sha256').update(g.id).digest()[1]%heroes.length];
  return {...g,cover:avatarUrl,avatarUrl,heroUrl,hasCustomHero:!!heroRevision};
}
async function group(q,me,id){
  if(typeof id!=='string')reject(400,'请选择群聊');
  const g=await q.first(groupSelect+' AND g.id=?',me,id);
  if(!g)reject(403,'你不在这个群聊中');
  return groupFields(g,me);
}
const friendsCte='WITH viewer(me) AS (VALUES(?)), peers(id) AS (SELECT CASE WHEN lo=me THEN hi ELSE lo END FROM mc_v8_friends,viewer WHERE accepted=1 AND (lo=me OR hi=me)) ';
const feedCte=friendsCte.trimEnd()+', roots AS (SELECT e.* FROM mc_v8_entries e,viewer WHERE e.kind=? AND (e.author=me OR e.author IN peers)), '+
  "visible AS (SELECT r.seq,r.id,r.author,r.id AS postId,r.author AS owner,r.kind,r.title,r.body,r.created,r.reply_to FROM roots r UNION ALL "+
  "SELECT e.seq,e.id,e.author,p.id,p.author,e.kind,e.title,e.body,e.created,e.reply_to FROM mc_v8_entries e JOIN roots p ON e.scope=p.id,viewer WHERE e.kind='reply' AND (e.author=me OR e.author IN peers)) ";
async function feedInfo(q,me,kind){
  return q.first(feedCte+"SELECT COALESCE(MAX(seq),0) AS through,COUNT(CASE WHEN author<>? AND seq>COALESCE((SELECT through FROM mc_v8_reads WHERE account=? AND scope=?),0) THEN 1 END) AS unread FROM visible",me,kind,me,me,kind);
}
async function friend(q,me,id){
  assertUuid(id);
  const row=await q.first('SELECT a.id,a.username AS name FROM mc_v8_friends f JOIN mc_accounts a ON a.id=? WHERE f.lo=? AND f.hi=? AND f.accepted=1',id,...pair(me,id));
  if(!row)reject(403,'请先成为好友');
  return row;
}
async function roster(q,me,id){
  return q.all("SELECT a.id,a.username AS name,m.role,m.slot,CASE WHEN a.id=? THEN 'self' WHEN f.accepted=1 THEN 'friend' WHEN f.sender=? THEN 'outgoing' WHEN f.sender IS NOT NULL THEN 'incoming' ELSE 'none' END AS friendStatus "+
    'FROM mc_members m JOIN mc_accounts a ON a.id=m.account LEFT JOIN mc_v8_friends f ON f.lo=MIN(a.id,?) AND f.hi=MAX(a.id,?) WHERE m.garden=? ORDER BY m.slot',me,me,me,me,id);
}
async function personContext(q,me,id,context){
  assertUuid(id);
  const [person,groups]=await Promise.all([
    q.first("SELECT a.id,a.username AS name,s.status,CASE WHEN a.id=? THEN 'self' WHEN f.accepted=1 THEN 'friend' WHEN f.sender=? THEN 'outgoing' WHEN f.sender IS NOT NULL THEN 'incoming' ELSE 'none' END AS friendStatus FROM mc_accounts a LEFT JOIN mc_v8_friends f ON f.lo=MIN(a.id,?) AND f.hi=MAX(a.id,?) LEFT JOIN mc_v81_my_status s ON s.account=a.id WHERE a.id=?",me,me,me,me,id),
    q.all('SELECT g.id,g.name,other.slot FROM mc_members mine JOIN mc_members other ON other.garden=mine.garden JOIN mc_gardens g ON g.id=mine.garden WHERE mine.account=? AND other.account=? ORDER BY g.name,g.id',me,id)
  ]);
  const canSeeFeed=person&&['friend','self'].includes(person.friendStatus);
  if(!person||(!canSeeFeed&&!groups.length)||(context&&!groups.some(g=>g.id===context)))reject(403,'你无法查看这张名片');
  return {person,groups,canSeeFeed};
}
async function stylePeople(q,history,me,rows,garden=null,eager=false){
  if(!rows.length)return;
  const [old,personal]=await Promise.all([
    garden?history.people(q,garden):[],
    Promise.all(rows.map(p=>(eager||p.id===me)?history.people(q,accountToolsGarden(p.id)):history.cached(accountToolsGarden(p.id))))
  ]);
  for(const [i,person] of rows.entries()){
    const mine=personal[i]?.find(p=>p.account===person.id),prior=old.find(p=>p.account===person.id);
    const portrait=mine&&(mine.revision||mine.selected!=null)?mine:prior||mine;
    if(mine?.name&&mine.name!==person.name)person.name=mine.name;
    else person.name=prior?.name||mine?.name||person.name;
    const preset=portrait?.selected??(portrait?.day?portrait.avatar:null);
    person.avatarUrl=portrait?.revision?mediaUrl(me,'memberAvatar',person.id,{rev:portrait.revision,...(portrait===prior?{groupId:garden}:{})}):'/mobile/face-'+(Number.isInteger(preset)&&preset>=0&&preset<=15?preset:createHash('sha256').update(person.id).digest()[0]%16)+'.webp';
    if(!personal[i]&&!person.direction)person.avatarUrl=mediaUrl(me,'memberFace',person.id,garden?{groupId:garden}:{});
    // A saved personal profile (including a deliberately blank signature) wins.
    // A fresh camp profile has an empty day and is only a placeholder.
    const publicText=mine&&(mine.day||mine.mood)?mine:prior;
    person.mood=publicText?.mood||'';
    if(Object.hasOwn(person,'status')&&person.status==null&&publicText?.day&&publicText.action!=='休息')person.status=publicText.action||null;
  }
}
async function authorPosts(q,me,author,limit,before=null){
  const rows=await q.all(feedCte+'SELECT '+fields+",EXISTS(SELECT 1 FROM mc_v81_post_photo p WHERE p.post=v.id) AS hasPhoto,(SELECT COUNT(*) FROM visible c WHERE c.postId=v.id AND c.kind='reply') AS replyCount FROM visible v JOIN mc_accounts a ON a.id=v.author WHERE v.kind='feed' AND v.author=?"+(before?' AND v.seq<?':'')+" ORDER BY v.seq DESC LIMIT ?",me,'feed',author,...(before?[before]:[]),limit);
  for(const row of rows){row.hasPhoto=!!row.hasPhoto;if(row.hasPhoto)row.photoUrl=mediaUrl(me,'postPhoto',row.id,{});}
  return rows;
}
async function tree(q,me){
  const r=await q.first("SELECT COALESCE(t.fruit,0) AS fruit,COALESCE(t.water_count,0) AS waterCount,COALESCE(t.last_day,'') AS lastDay,COALESCE(g.progress,0) AS progress FROM (SELECT ? AS owner) p LEFT JOIN mc_v8_trees t ON t.account=p.owner LEFT JOIN mc_v8_tree_growth g ON g.account=p.owner",me);
  return {...r,wateredToday:r.lastDay===day(),mature:r.progress===3};
}
async function planList(q,me,groups,personal,original,history){
  const [sharedGoals,choice]=await Promise.all([history.sharedGoals(q,groups),q.first('SELECT goal FROM mc_v8_goal_choice WHERE account=?',me)]);
  const goals=[...personal,...original].sort((a,b)=>a.due-b.due||a.id.localeCompare(b.id));
  const bannerGoals=[...goals,...sharedGoals].sort((a,b)=>a.due-b.due||a.id.localeCompare(b.id));
  const selectedGoalId=bannerGoals.length===1?bannerGoals[0].id:bannerGoals.find(g=>g.id===choice?.goal)?.id||null;
  return {goals,sharedGoals,bannerGoals,selectedGoalId};
}
async function inviteRevision(q,account){
  return (await q.first('SELECT revision FROM mc_invite_revision WHERE account=?',account))?.revision||0;
}
async function bumpInvite(q,account){
  await q.run('INSERT INTO mc_invite_revision VALUES(?,1) ON CONFLICT(account) DO UPDATE SET revision=revision+1',account);
}
async function messageRevision(q,account){
  const row=await q.first(`SELECT COALESCE((SELECT revision FROM mc_message_revision WHERE account=?),0)
    +COALESCE((SELECT revision FROM mc_invite_revision WHERE account=?),0) AS revision`,account,account);
  return row.revision;
}
async function bumpMessages(q,me,groupId,friendId){
  await q.run(`INSERT INTO mc_message_revision(account,revision)
    SELECT recipient,1 FROM (
      SELECT account AS recipient FROM mc_members WHERE garden=?
      UNION SELECT ? WHERE ? IS NOT NULL
    ) WHERE recipient<>? ON CONFLICT(account) DO UPDATE SET revision=revision+1`,
    groupId??null,friendId??null,friendId??null,me);
}
async function recallRevision(q,topic){
  return (await q.first('SELECT revision FROM mc_chat_recall_revision WHERE topic=?',topic))?.revision||0;
}
async function bumpRecall(q,topic){
  await q.run('INSERT INTO mc_chat_recall_revision VALUES(?,1) ON CONFLICT(topic) DO UPDATE SET revision=revision+1',topic);
}
async function messages(q,kind,scope,before,viewer,peer){
  const params=[kind,scope];
  let filter='';
  if(before){const n=Number(before);if(!Number.isSafeInteger(n)||n<1)reject(400,'无效的翻页位置');filter=' AND seq<?';params.push(n);}
  const attachment=",COALESCE((SELECT r.recalled FROM mc_chat_recall_state r WHERE r.entry=e.id),e.body='消息已撤回') AS recalled"+',e.reply_to AS replyTo,EXISTS(SELECT 1 FROM mc_v813_dm_photo p WHERE p.entry=e.id) AS hasPhoto,EXISTS(SELECT 1 FROM mc_chat_mentions t WHERE t.entry=e.id AND t.recipient=?) AS mentionedMe';
  params.unshift(viewer,viewer);
  const rows=await q.all('SELECT e.seq,e.id,e.author AS authorId,a.username AS name,e.body,e.created,CASE WHEN e.author=? THEN e.client_id END AS clientId'+attachment+' FROM mc_v8_entries e JOIN mc_accounts a ON a.id=e.author WHERE kind=? AND scope=?'+filter+' ORDER BY seq DESC LIMIT 100',...params);
  rows.reverse();
  const {boundary:cycle}=await q.first('SELECT boundary FROM mc_chat_cycle WHERE id=1');
  return {cycle,revision:await recallRevision(q,kind+':'+scope),messages:rows.map(({hasPhoto,...row})=>hasPhoto?{...row,imageUrl:'/api/v8/social?'+new URLSearchParams({view:kind==='dm'?'dmPhoto':'groupPhoto',accountId:viewer,id:kind==='dm'?peer:scope,messageId:row.id})}:row),through:rows.at(-1)?.seq??0,before:rows[0]?.seq??0};
}
function legacyCursor(rows){
  const last=rows.at(-1);
  return last?last.created+':'+last.ordinal:'0:0';
}
async function pinMessage(q,history,me,scope,id){
  if(!id)return null;
  const item=id.startsWith('chat.')
    ?(await history.chat(q,scope,me,id))[0]
    :await q.first("SELECT e.id,e.seq,e.body,e.created,e.author AS authorId,a.username AS name FROM mc_v8_entries e JOIN mc_accounts a ON a.id=e.author WHERE e.id=? AND e.kind='group' AND e.scope=?",id,scope);
  return item&&item.body!=='消息已撤回'?item:null;
}
async function addPreviews(q,me,groups,friends,history){
  const [received,readRows,old]=await Promise.all([
    q.all("SELECT scope,kind,authorId,name,body,created FROM (SELECT e.scope,e.kind,e.author AS authorId,a.username AS name,e.body,e.created,ROW_NUMBER() OVER(PARTITION BY kind,scope ORDER BY seq DESC) AS place FROM mc_v8_entries e JOIN mc_accounts a ON a.id=e.author WHERE (kind='group' AND scope IN (SELECT garden FROM mc_members WHERE account=?)) OR (kind='dm' AND scope IN (SELECT lo||':'||hi FROM mc_v8_friends WHERE accepted=1 AND (lo=? OR hi=?)))) WHERE place=1",me,me,me),
    q.all('SELECT garden,created,ordinal FROM mc_v8_legacy_reads WHERE account=?',me),
    Promise.all(groups.map(g=>history.chat(q,g.id,me)))]);
  const recents=new Map(received.map(({scope,kind,...r})=>[kind+scope,r]));
  const reads=new Map(readRows.map(r=>[r.garden,r]));
  for(const [i,g] of groups.entries()){
    const existing=old[i],last=existing.at(-1),read=reads.get(g.id);
    g.unread+=existing.filter(x=>x.authorId!==me && (!read||x.created>read.created||(x.created===read.created&&x.ordinal>read.ordinal))).length;
    const fresh=recents.get('group'+g.id);
    g.lastMessage=last&&(!fresh||last.created>fresh.created)?{body:last.body,authorId:last.authorId,name:last.name,created:last.created}:fresh??null;
  }
  for(const f of friends)f.lastMessage=recents.get('dm'+pair(me,f.id).join(':'))??null;
  if(friends.some(f=>f.unread)){
    const invites=await q.all(`SELECT id,author,body FROM (
      SELECT e.id,e.author,e.body,ROW_NUMBER() OVER(PARTITION BY e.author ORDER BY e.seq DESC) AS place
      FROM mc_v8_friends f JOIN mc_v8_entries e ON e.kind='dm' AND e.scope=f.lo||':'||f.hi
      LEFT JOIN mc_v8_reads r ON r.account=? AND r.scope='dm:'||e.author
      WHERE f.accepted=1 AND (f.lo=? OR f.hi=?) AND e.author<>? AND e.seq>COALESCE(r.through,0)
        AND e.body LIKE '【一起玩】%' AND (
          EXISTS(SELECT 1 FROM mc_draw_invite i JOIN mc_draw_room room ON room.id=i.room
            JOIN mc_draw_member sender ON sender.room=i.room AND sender.person=i.sender
            WHERE i.room=substr(e.body,-36) AND i.guest=? AND i.sender=e.author AND i.entry=e.id
              AND json_extract(room.state,'$.phase')='waiting' AND json_array_length(room.state,'$.players')<6
              AND NOT EXISTS(SELECT 1 FROM mc_draw_member taken WHERE taken.room=i.room AND taken.person=i.guest))
          OR EXISTS(SELECT 1 FROM mc_v8_play p WHERE p.id=substr(e.body,-36)
            AND p.host=e.author AND p.guest=? AND p.status='pending'))) WHERE place=1`,me,me,me,me,me,me);
    const byFriend=new Map(invites.map(i=>[i.author,{id:i.id,body:i.body}]));
    for(const f of friends)if(byFriend.has(f.id))f.unreadInvite=byFriend.get(f.id);
  }
}
const fields='v.id,v.seq,v.author AS authorId,a.username AS name,v.title,v.body,v.created,v.postId,v.kind,v.reply_to AS replyTo';
const gardenEmoji=new Set(['⭐','❤️','👍','✈️']);
async function rootFor(q,me,id){
  const row=await q.first(friendsCte+"SELECT e.kind FROM mc_v8_entries e,viewer WHERE e.id=? AND e.kind IN ('feed','questions') AND (author=me OR author IN peers)",me,assertUuid(id));
  if(!row)reject(404,'内容不可见');return row;
}
async function enrichGarden(q,me,kind,items){
  if(!items.length)return;
  // Join each attachment and response through the viewer's allowed root/peer set.
  const [previews,counts,pictures]=await Promise.all([
    q.all(feedCte+"SELECT * FROM (SELECT "+fields+",ROW_NUMBER() OVER(PARTITION BY postId ORDER BY seq) AS pos FROM visible v JOIN mc_accounts a ON a.id=v.author WHERE v.kind='reply' AND (?='feed' OR v.reply_to IS NULL OR NOT EXISTS(SELECT 1 FROM visible parent WHERE parent.id=v.reply_to AND parent.kind='reply'))) WHERE pos<=2 ORDER BY seq",me,kind,kind),
    kind==='feed'?q.all(feedCte+"SELECT x.post,x.emoji,COUNT(*) AS total,MAX(x.account=me) AS mine FROM mc_v81_post_reaction x JOIN roots r ON r.id=x.post,viewer WHERE x.account=me OR x.account IN peers GROUP BY x.post,x.emoji ORDER BY x.emoji",me,kind):[],
    kind==='feed'?q.all(feedCte+"SELECT x.post FROM mc_v81_post_photo x JOIN roots r ON r.id=x.post",me,kind):[]
  ]);
  const map=new Map(items.map(item=>[item.id,item]));
  for(const row of previews){const it=map.get(row.postId);if(it)(it.preview??=[]).push(row);}
  for(const row of counts){const it=map.get(row.post);if(it)(it.reactions??=[]).push({emoji:row.emoji,count:row.total,mine:!!row.mine});}
  for(const row of pictures){const it=map.get(row.post);if(it)it.hasPhoto=true;}
}
async function get(q,session,params,history){
  const me=session.accountId,id=params.get('id'),view=params.get('view')||'home';
  if(['drawFeed','drawLobby','drawInviteStatus'].includes(view))return getDrawing(q,me,view,params);
  if(view==='playLobby'||view==='playMatch')return getPlay(q,me,view,params);
  if(view==='friendLookup'){
    const name=text(params.get('name'),14);
    const match=await q.first('SELECT id,username AS name FROM mc_accounts WHERE username=? AND id<>?',name,me);
    return {match:match||null};
  }
  if(view==='myStatus'){
    const saved=await q.first('SELECT status FROM mc_v81_my_status WHERE account=?',me);
    return {status:saved?.status??null};
  }
  if(view==='friendProfile'){
    const context=params.get('groupId'),card=await personContext(q,me,id,context);
    const [posts,remark]=await Promise.all([
      card.canSeeFeed?authorPosts(q,me,id,4):[],
      card.person.friendStatus==='friend'?q.first('SELECT remark FROM mc_friend_remarks WHERE owner=? AND friend=?',me,id):null,
      stylePeople(q,history,me,[card.person],context||card.groups[0]?.id,true)
    ]);
    for(const post of posts)post.name=card.person.name;
    if(remark)card.person.remark=remark.remark;
    return {...card,posts};
  }
  if(view==='groupInviteCode'){
    await group(q,me,id);
    const saved=await q.first('SELECT code FROM mc_garden_codes WHERE garden=?',id);
    return {code:saved?.code||null};
  }
  if(view==='home'){
    const [groupRows,friends,requests,goals,originalGoals,plant,feedState,questionState,cycle,invites,inboxRevision,drawing]=await Promise.all([
      q.all(groupSelect+' ORDER BY g.name,g.id',me),
      q.all(friendsCte+"SELECT a.id,a.username AS name,alias.remark,(SELECT COUNT(*) FROM mc_v8_entries e WHERE e.kind='dm' AND e.author=a.id AND e.scope=MIN(a.id,me)||':'||MAX(a.id,me) AND e.seq>COALESCE((SELECT through FROM mc_v8_reads r WHERE r.account=me AND r.scope='dm:'||a.id),0)) AS unread FROM peers JOIN mc_accounts a ON a.id=peers.id CROSS JOIN viewer LEFT JOIN mc_friend_remarks alias ON alias.owner=me AND alias.friend=a.id ORDER BY a.username",me),
      q.all("SELECT a.id,a.username AS name,CASE WHEN f.sender=? THEN 'outgoing' ELSE 'incoming' END AS direction FROM mc_v8_friends f JOIN mc_accounts a ON a.id=CASE WHEN f.lo=? THEN f.hi ELSE f.lo END WHERE f.accepted=0 AND (f.lo=? OR f.hi=?) ORDER BY a.username",me,me,me,me),
      q.all("SELECT id,title,body,due,created,'account' AS source FROM mc_v8_goals WHERE account=?",me),
      history.goals(q,me),tree(q,me),feedInfo(q,me,'feed'),feedInfo(q,me,'questions'),
      q.first('SELECT boundary FROM mc_chat_cycle WHERE id=1'),inviteRevision(q,me),messageRevision(q,me),drawingInfo(q,me)]);
    const groups=groupRows.map(g=>groupFields(g,me));
    await attachCircleInvitations(q,me,groups);
    const self={id:me,name:session.username};
    const [plans]=await Promise.all([planList(q,me,groups,goals,originalGoals,history),addPreviews(q,me,groups,friends,history),stylePeople(q,history,me,[self,...friends,...requests])]);
    const feed=feedState.unread,questions=questionState.unread;
    return {me:self,chatCycle:cycle.boundary,inviteRevision:invites,messageRevision:inboxRevision,drawingRevision:drawing.revision,accountToolsGardenId:accountToolsGarden(me),groups,friends,requests,...plans,tree:plant,
      unread:{feed,questions,drawing:drawing.unread,garden:feed+questions+drawing.unread,groups:groups.reduce((n,g)=>n+g.unread,0),private:friends.reduce((n,f)=>n+f.unread,0)}};
  }
  if(view==='group'){
    const g=await group(q,me,id),page=await messages(q,'group',id,params.get('before'),me);
    if(!params.has('before')){
      const old=await history.chat(q,id,me);
      page.messages.push(...old.slice(-100));page.legacyThrough=legacyCursor(old);
    }
    page.messages.sort((a,b)=>a.created-b.created||(a.seq??0)-(b.seq??0));
    const saved=await q.first('SELECT message FROM mc_v81_group_pin WHERE garden=?',id);
    const pin=saved?await pinMessage(q,history,me,id,saved.message):null;
    const members=await roster(q,me,id);await stylePeople(q,history,me,members,id);
    return {group:g,members,pin,...page};
  }
  if(view==='dm'){
    const peer=await friend(q,me,id);await stylePeople(q,history,me,[peer]);
    return {friend:peer,...await messages(q,'dm',pair(me,id).join(':'),params.get('before'),me,id)};
  }
  if(view==='tree'){
    const mine=!id||id===me,owner=mine?{id:me,name:session.username}:await friend(q,me,id);
    const [plant,notes,help,gifts]=await Promise.all([
      tree(q,owner.id),
      q.all('SELECT n.id,n.body,n.created,n.author AS authorId,a.username AS name FROM mc_v8_tree_notes n JOIN mc_accounts a ON a.id=n.author WHERE n.owner=? ORDER BY n.created DESC,n.id LIMIT 40',owner.id),
      mine?null:q.first('SELECT 1 AS done FROM mc_v8_tree_help WHERE owner=? AND helper=? AND day=?',owner.id,me,day()),
      mine?q.all('SELECT g.id,g.sender AS fromId,g.recipient AS toId,a.username AS fromName,b.username AS toName,g.created,1 AS amount FROM mc_v8_gifts g JOIN mc_accounts a ON a.id=g.sender JOIN mc_accounts b ON b.id=g.recipient WHERE sender=? OR recipient=? ORDER BY g.created DESC,g.id LIMIT 100',me,me):[]
    ]);
    if(!mine)delete plant.fruit;
    return {owner,mine,tree:plant,helpedToday:!!help,notes,gifts};
  }
  if(view==='feed'){
    const kind=validKind(params.get('kind'));
    if(params.has('authorId')){
      const author=assertUuid(params.get('authorId'));
      if(kind!=='feed')reject(400,'请选择园中事');
      const card=await personContext(q,me,author,null);
      if(!card.canSeeFeed)reject(403,'请先成为好友');
      const before=params.has('before')?Number(params.get('before')):null;
      if(before!==null&&(!Number.isSafeInteger(before)||before<=0))reject(400,'无效的翻页位置');
      const items=await authorPosts(q,me,author,31,before),more=items.length>30;
      if(more)items.pop();
      await Promise.all([enrichGarden(q,me,kind,items),stylePeople(q,history,me,[card.person],card.groups[0]?.id,true)]);
      for(const post of items){
        post.name=card.person.name;
        for(const reply of post.preview||[])if(reply.authorId===author)reply.name=card.person.name;
      }
      return {items,repliesToMe:[],through:0,nextBefore:more?items.at(-1).seq:null};
    }
    const info=await feedInfo(q,me,kind);
    const items=await q.all(feedCte+'SELECT '+fields+",(SELECT COUNT(*) FROM visible c WHERE c.postId=v.id AND c.kind='reply') AS replyCount,(SELECT COUNT(*) FROM visible c WHERE c.postId=v.id AND c.kind='reply' AND (c.reply_to IS NULL OR NOT EXISTS(SELECT 1 FROM visible pr WHERE pr.id=c.reply_to AND pr.kind='reply'))) AS answerCount,EXISTS(SELECT 1 FROM visible c WHERE c.postId=v.id AND c.author<>? AND c.seq>COALESCE((SELECT through FROM mc_v8_reads WHERE account=? AND scope=?),0)) AS unread FROM visible v JOIN mc_accounts a ON a.id=v.author WHERE v.kind<> 'reply' ORDER BY v.seq DESC",me,kind,me,me,kind);
    const repliesToMe=await q.all(feedCte+'SELECT '+fields+" FROM visible v JOIN mc_accounts a ON a.id=v.author WHERE v.kind='reply' AND v.author<>? AND ((v.reply_to IS NULL AND v.owner=?) OR v.reply_to IN (SELECT id FROM visible WHERE author=?)) ORDER BY v.seq DESC",me,kind,me,me,me);
    await enrichGarden(q,me,kind,items);
    return {items:items.map(r=>({...r,unread:!!r.unread})),repliesToMe,through:info.through};
  }
  if(view==='post'){
    assertUuid(id);
    const root=await q.first(friendsCte+"SELECT e.kind FROM mc_v8_entries e,viewer WHERE e.id=? AND e.kind IN ('feed','questions') AND (author=me OR author IN peers)",me,id);
    if(!root)reject(404,'内容不可见');
    const result=await q.all(feedCte+'SELECT '+fields+' FROM visible v JOIN mc_accounts a ON a.id=v.author WHERE v.postId=? ORDER BY v.seq',me,root.kind,id);
    if(root.kind==='feed')await enrichGarden(q,me,'feed',[result[0]]);
    return {post:result[0],replies:result.slice(1)};
  }
  reject(400,'未知页面');
}
async function append(q,me,p,kind,scope,title,body,replyTo=null){
  const key=assertUuid(p.clientId),id=randomUUID();
  await q.run('INSERT INTO mc_v8_entries(id,author,client_id,kind,scope,title,body,reply_to,created) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(author,client_id) DO NOTHING',id,me,key,kind,scope,title,body,replyTo,Date.now());
  const row=await q.first('SELECT id,seq,kind,scope,title,body,reply_to FROM mc_v8_entries WHERE author=? AND client_id=?',me,key);
  if(row.kind!==kind||row.scope!==scope||row.title!==title||row.body!==body||row.reply_to!==replyTo)reject(409,'此操作标识已使用');
  return kind==='dm'||kind==='group'?{id:row.id,seq:row.seq}:{id:row.id};
}
async function invite(q,me,id,ids){
  if(!Array.isArray(ids)||ids.length>100)reject(400,'请从好友中选择成员');
  for(const other of new Set(ids)){
    await friend(q,me,other);
    await q.run(joinMembership,other,id);
  }
}
async function change(q,session,p,history){
  const me=session.accountId;
  if(typeof p.action==='string'&&p.action.startsWith('draw'))return changeDrawing(q,me,p);
  if(['playInvite','playRespond','playMove'].includes(p.action))return changePlay(q,me,p);
  switch(p.action){
    case 'recallDm': {
      const peer=await friend(q,me,p.friendId),messageId=assertUuid(p.messageId);
      const result=await q.run("UPDATE mc_v8_entries SET body='消息已撤回',reply_to=NULL WHERE id=? AND author=? AND kind='dm' AND scope=?",messageId,me,pair(me,peer.id).join(':'));
      if(!result.rowsAffected)reject(404,'没有可撤回的本人消息');
      await q.run('INSERT OR REPLACE INTO mc_chat_recall_state VALUES(?,1)',messageId);
      await bumpRecall(q,'dm:'+pair(me,peer.id).join(':'));
      await q.run('DELETE FROM mc_v813_dm_photo WHERE entry=?',messageId);
      return {};
    }
    case 'myStatus': {
      if(!['去采风','看书中','喝茶中','忙一会','听音乐','休息','喝咖啡','挥手','犯困','疲惫',''].includes(p.status))reject(400,'请选择趣味状态');
      await q.run('INSERT INTO mc_v81_my_status VALUES(?,?) ON CONFLICT(account) DO UPDATE SET status=excluded.status',me,p.status);
      return {};
    }
    case 'pinGroupMessage': {
      const g=await group(q,me,p.groupId);
      if(g.role!=='owner')reject(403,'只有群主可以管理置顶');
      const id=text(p.messageId,160);
      if(p.remove===true){await q.run('DELETE FROM mc_v81_group_pin WHERE garden=? AND message=?',g.id,id);return {};}
      if(!await pinMessage(q,history,me,g.id,id))reject(404,'本群没有这条可置顶的消息');
      await q.run('INSERT INTO mc_v81_group_pin(garden,message) VALUES(?,?) ON CONFLICT(garden) DO UPDATE SET message=excluded.message',g.id,id);
      return {};
    }
    case 'goalSelect': {
      const value=text(p.id,200);
      let allowed;
      if(value.startsWith('shared:')){
        const g=await group(q,me,value.slice(7));
        allowed=(await history.sharedGoals(q,[g])).some(goal=>goal.id===value);
      }else if(value.startsWith('legacy:')){
        allowed=(await history.goals(q,me)).some(goal=>goal.id===value);
      }else allowed=await q.first('SELECT 1 AS found FROM mc_v8_goals WHERE account=? AND id=?',me,assertUuid(value));
      if(!allowed)reject(404,'这个约定已不在你的计划里');
      await q.run('INSERT INTO mc_v8_goal_choice VALUES(?,?) ON CONFLICT(account) DO UPDATE SET goal=excluded.goal',me,value);
      return {id:value};
    }
    case 'goalSave': {
      const id=p.id===undefined?randomUUID():assertUuid(p.id);
      const title=text(p.title,80),body=text(p.body??'',300,true);
      if(!Number.isSafeInteger(p.due)||p.due<0||p.due>8640000000000000)reject(400,'日期无效');
      const result=await q.run('INSERT INTO mc_v8_goals VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,body=excluded.body,due=excluded.due WHERE account=excluded.account',id,me,title,body,p.due,Date.now());
      if(!result.rowsAffected)reject(403,'无权修改此约定');
      return {id};
    }
    case 'goalDelete': {
      if(!(await q.run('DELETE FROM mc_v8_goals WHERE id=? AND account=?',assertUuid(p.id),me)).rowsAffected)reject(404,'约定不存在');
      return {};
    }
    case 'groupEdit': {
      const g=await group(q,me,p.groupId);
      const [name,subtitle]=gardenText(p.name,p.subtitle);
      if(!Number.isSafeInteger(p.revision)||p.revision<1)reject(400,'缺少有效的群资料版本');
      if(!(await q.run('UPDATE mc_gardens SET name=?,subtitle=?,revision=revision+1 WHERE id=? AND revision=?',name,subtitle,g.id,p.revision)).rowsAffected)reject(409,'群资料已更新，请刷新后再保存');
      for(const kind of ['avatar','hero']){
        if(p[kind]===undefined)continue;
        const jpeg=p[kind];
        if(typeof jpeg!=='string'||jpeg.length>384000||!/^\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(jpeg))reject(400,'请选择有效的图片');
        const bytes=Buffer.from(jpeg,'base64');
        if(bytes.length<12||!bytes.subarray(-2).equals(Buffer.from([255,217])))reject(400,'图片不完整');
        const revision=createHash('sha256').update(bytes).digest('hex');
        await q.run('INSERT INTO mc_v815_group_media(garden,kind,revision,jpeg) VALUES(?,?,?,?) ON CONFLICT(garden,kind) DO UPDATE SET revision=excluded.revision,jpeg=excluded.jpeg',g.id,kind,revision,jpeg);
      }
      return {id:g.id,revision:p.revision+1};
    }
    case 'groupInviteCode': {
      const g=await group(q,me,p.groupId);
      const saved=await q.first('SELECT code FROM mc_garden_codes WHERE garden=?',g.id);
      if(saved&&p.rotate!==true)return {code:saved.code};
      const code='LZ-'+randomBytes(16).toString('hex').toUpperCase();
      await q.run('INSERT INTO mc_garden_codes(garden,code) VALUES(?,?) ON CONFLICT(garden) DO UPDATE SET code=excluded.code',g.id,code);
      return {code};
    }
    case 'groupCreate': {
      const [name,subtitle]=gardenText(p.name,p.subtitle??''),id=randomUUID();
      const key=p.clientId===undefined?null:assertUuid(p.clientId),ids=p.friendIds??[];
      if(!Array.isArray(ids)||ids.length>100)reject(400,'请从好友中选择成员');
      const request=JSON.stringify([name,subtitle,[...new Set(ids.map(assertUuid))].sort()]);
      const prior=key&&await q.first('SELECT garden,request FROM mc_v8_group_requests WHERE account=? AND client_id=?',me,key);
      if(prior){if(prior.request!==request)reject(409,'此操作标识已使用');return {id:prior.garden};}
      await q.run('INSERT INTO mc_gardens(id,name,subtitle) VALUES(?,?,?)',id,name,subtitle);
      await q.run("INSERT INTO mc_members VALUES(?,?,1,'owner')",me,id);
      await invite(q,me,id,ids);
      if(key)await q.run('INSERT INTO mc_v8_group_requests VALUES(?,?,?,?)',me,key,id,request);
      return {id};
    }
    case 'groupInvite': {await group(q,me,p.groupId);await invite(q,me,p.groupId,p.friendIds);return {id:p.groupId};}
    case 'groupLeave': {
      const id=p.groupId;
      await group(q,me,id);
      await q.run('INSERT OR IGNORE INTO mc_retired_slots(garden,account,slot) SELECT garden,account,slot FROM mc_members WHERE garden=? AND account=?',id,me);
      await q.run('DELETE FROM mc_members WHERE garden=? AND account=?',id,me);
      await q.run("UPDATE mc_members SET role='owner' WHERE garden=? AND slot=(SELECT MIN(slot) FROM mc_members WHERE garden=?) AND NOT EXISTS(SELECT 1 FROM mc_members WHERE garden=? AND role='owner')",id,id,id);
      await q.run('DELETE FROM mc_garden_codes WHERE garden=? AND NOT EXISTS(SELECT 1 FROM mc_members WHERE garden=?)',id,id);
      await q.run('UPDATE mc_accounts SET last_garden=NULL WHERE id=? AND last_garden=?',me,id);
      await q.run('UPDATE mc_sessions SET active_garden=NULL WHERE account=? AND active_garden=?',me,id);
      return {};
    }
    case 'friendRequest': {
      const other=p.accountId?await q.first('SELECT id FROM mc_accounts WHERE id=?',assertUuid(p.accountId)):await q.first('SELECT id FROM mc_accounts WHERE username=?',text(p.name,14));
      if(!other)reject(404,'没有找到这个账号');
      if(other.id===me)reject(400,'请选择其他账号');
      const ids=pair(me,other.id);
      const current=await q.first('SELECT sender,accepted FROM mc_v8_friends WHERE lo=? AND hi=?',...ids);
      if(current&&!current.accepted&&current.sender!==me)reject(409,'对方已向你发出申请，请接受申请');
      await q.run('INSERT OR IGNORE INTO mc_v8_friends(lo,hi,sender) VALUES(?,?,?)',...ids,me);
      return {id:other.id};
    }
    case 'friendRemark': {
      const {id}=await friend(q,me,p.accountId);
      const remark=text(p.remark,24,true);
      if(/[\r\n\t]/.test(remark))reject(400,'请填写一行备注');
      if(remark)await q.run('INSERT INTO mc_friend_remarks(owner,friend,remark) VALUES(?,?,?) ON CONFLICT(owner,friend) DO UPDATE SET remark=excluded.remark',me,id,remark);
      else await q.run('DELETE FROM mc_friend_remarks WHERE owner=? AND friend=?',me,id);
      return {};
    }
    case 'friendAccept':
    case 'friendDecline': {
      const id=assertUuid(p.accountId),ids=pair(me,id),accept=p.action==='friendAccept';
      const row=await q.first('SELECT * FROM mc_v8_friends WHERE lo=? AND hi=?',...ids);
      if(!row||(!row.accepted&&row.sender!==id)||(!accept&&row.accepted))reject(403,'没有可处理的好友申请');
      if(accept)await q.run('UPDATE mc_v8_friends SET accepted=1 WHERE lo=? AND hi=?',...ids);
      else await q.run('DELETE FROM mc_v8_friends WHERE lo=? AND hi=?',...ids);
      return {id};
    }
    case 'message':
    case 'read': {
      const scopes=[p.groupId,p.friendId,p.kind].filter(v=>v!==undefined);
      if(scopes.length!==1)reject(400,'请选择一个会话或栏目');
      let kind,scope,readKey;
      if(p.groupId!==undefined){kind='group';scope=(await group(q,me,p.groupId)).id;readKey='group:'+scope;}
      else if(p.friendId!==undefined){kind='dm';const f=await friend(q,me,p.friendId);scope=pair(me,f.id).join(':');readKey='dm:'+f.id;}
      else{kind=validKind(p.kind);readKey=kind;}
      if(p.action==='message'){
        if(!scope)reject(400,'请选择聊天对象');
        const picture=p.picture;
        if(picture!==undefined){
          if(typeof picture!=='string'||picture.length>384000||picture.length%4!==0||!/^\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(picture))reject(400,'请选择有效的 JPEG 图片');
          const bytes=Buffer.from(picture,'base64');
          if(bytes.length<4||bytes.readUInt16BE(bytes.length-2)!==0xffd9||bytes.toString('base64')!==picture)reject(400,'图片数据不完整');
        }
        {
          const prior=await q.first('SELECT p.jpeg FROM mc_v8_entries e LEFT JOIN mc_v813_dm_photo p ON p.entry=e.id WHERE e.author=? AND e.client_id=?',me,assertUuid(p.clientId));
          if(prior&&(prior.jpeg??undefined)!==picture)reject(409,'此操作标识已使用');
        }
        const body=text(p.body??'',4000,picture!==undefined)||'[图片]';
        const replyTo=p.replyTo==null?null:text(p.replyTo,160);
        if(replyTo){
          const target=kind==='group'?await pinMessage(q,history,me,scope,replyTo):await q.first("SELECT id FROM mc_v8_entries WHERE kind='dm' AND scope=? AND id=? AND body<>'消息已撤回'",scope,replyTo);
          if(!target)reject(409,'引用的消息已撤回或不可用');
        }
        const mentions=p.mentions??[];
        if(!Array.isArray(mentions)||mentions.length>32||(kind!=='group'&&mentions.length))reject(400,'请选择本群成员');
        const recipients=[...new Set(mentions.map(assertUuid))].sort();
        if(recipients.length){
          const members=await q.all('SELECT account FROM mc_members WHERE garden=? AND account<>? AND account IN ('+recipients.map(()=>'?').join(',')+')',scope,me,...recipients);
          if(members.length!==recipients.length)reject(400,'被提及的成员已不在群内');
        }
        const item=await append(q,me,p,kind,scope,recipients.join(','),body,replyTo);
        if(body==='消息已撤回')await q.run('INSERT OR IGNORE INTO mc_chat_recall_state VALUES(?,0)',item.id);
        for(const recipient of recipients)await q.run('INSERT OR IGNORE INTO mc_chat_mentions VALUES(?,?)',item.id,recipient);
        if(picture!==undefined)await q.run('INSERT INTO mc_v813_dm_photo(entry,jpeg) VALUES(?,?) ON CONFLICT(entry) DO NOTHING',item.id,picture);
        if(kind==='group')await q.run('INSERT OR IGNORE INTO mc_v8_legacy_delivery(entry) VALUES(?)',item.id);
        return item;
      }
      if(!Number.isSafeInteger(p.through)||p.through<0)reject(400,'已读位置无效');
      const latest=scope?(await q.first('SELECT COALESCE(MAX(seq),0) AS through FROM mc_v8_entries WHERE kind=? AND scope=?',kind,scope)).through:(await feedInfo(q,me,kind)).through;
      await q.run('INSERT INTO mc_v8_reads VALUES(?,?,?) ON CONFLICT(account,scope) DO UPDATE SET through=MAX(through,excluded.through)',me,readKey,Math.min(p.through,latest));
      if(kind==='group' && p.legacyThrough && p.legacyThrough!=='0:0'){
        const match=/^(\d{1,16}):(\d{1,16})$/.exec(String(p.legacyThrough));
        if(!match)reject(400,'原群已读位置无效');
        const [created,ordinal]=match.slice(1).map(Number);
        const seen=(await history.chat(q,scope,me)).filter(x=>x.created<created||(x.created===created&&x.ordinal<=ordinal)).at(-1);
        if(seen)await q.run('INSERT INTO mc_v8_legacy_reads VALUES(?,?,?,?) ON CONFLICT(account,garden) DO UPDATE SET created=excluded.created,ordinal=excluded.ordinal WHERE (created,ordinal)<(excluded.created,excluded.ordinal)',me,scope,seen.created,seen.ordinal);
      }
      return {};
    }
    case 'post': {
      const kind=validKind(p.kind),title=text(p.title??'',120,true);
      const jpeg=p.photo||'';
      if(jpeg&&(kind!=='feed'||typeof jpeg!=='string'||jpeg.length>384000||!/^\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(jpeg)||!Buffer.from(jpeg,'base64').subarray(-2).equals(Buffer.from([255,217]))))reject(400,'请选择有效的手机图片');
      if(kind==='questions'&&!title)reject(400,'请填写问题');
      const prior=await q.first('SELECT e.id,p.jpeg FROM mc_v8_entries e LEFT JOIN mc_v81_post_photo p ON p.post=e.id WHERE e.author=? AND e.client_id=?',me,assertUuid(p.clientId));
      if(prior&&(prior.jpeg||'')!==jpeg)reject(409,'此操作标识已使用');
      const result=await append(q,me,p,kind,'',title,text(p.body??'',4000,!!(title||jpeg)));
      if(jpeg)await q.run('INSERT INTO mc_v81_post_photo(post,jpeg) VALUES(?,?) ON CONFLICT(post) DO NOTHING',result.id,jpeg);
      return result;
    }
    case 'postReact': {
      const post=await rootFor(q,me,p.postId);
      if(post.kind!=='feed'||!gardenEmoji.has(p.emoji)||typeof p.active!=='boolean')reject(400,'回应无效');
      if(p.active)await q.run('INSERT INTO mc_v81_post_reaction(post,account,emoji) VALUES(?,?,?) ON CONFLICT DO NOTHING',p.postId,me,p.emoji);
      else await q.run('DELETE FROM mc_v81_post_reaction WHERE post=? AND account=? AND emoji=?',p.postId,me,p.emoji);
      return {};
    }
    case 'reply': {
      const id=assertUuid(p.postId);
      const post=await q.first(friendsCte+"SELECT kind FROM mc_v8_entries,viewer WHERE id=? AND kind IN ('feed','questions') AND (author=me OR author IN peers)",me,id);
      if(!post)reject(404,'内容不可见');
      if(p.replyTo && !await q.first(feedCte+'SELECT id FROM visible WHERE postId=? AND id=?',me,post.kind,id,assertUuid(p.replyTo)))reject(404,'回复不可见');
      return append(q,me,p,'reply',id,'',text(p.body,2000),p.replyTo??null);
    }
    case 'water':
      await q.run('INSERT INTO mc_v8_trees VALUES(?,1,1,?) ON CONFLICT(account) DO UPDATE SET fruit=fruit+1,water_count=water_count+1,last_day=excluded.last_day WHERE last_day<>excluded.last_day',me,day());
      return {tree:await tree(q,me)};
    case 'treeWater': {
      const owner=p.friendId?(await friend(q,me,p.friendId)).id:me;
      const today=day(),plant=await tree(q,owner);
      if(plant.mature)return {mature:true,changed:false};
      let marked;
      if(owner===me){
        marked=await q.run('INSERT INTO mc_v8_trees(account,water_count,last_day) VALUES(?,1,?) ON CONFLICT(account) DO UPDATE SET water_count=water_count+1,last_day=excluded.last_day WHERE last_day<>excluded.last_day',me,today);
      }else{
        marked=await q.run('INSERT INTO mc_v8_tree_help VALUES(?,?,?) ON CONFLICT DO NOTHING',owner,me,today);
      }
      if(marked.rowsAffected)await q.run('INSERT INTO mc_v8_tree_growth VALUES(?,1) ON CONFLICT(account) DO UPDATE SET progress=MIN(3,progress+1)',owner);
      return {changed:!!marked.rowsAffected,mature:!!marked.rowsAffected&&plant.progress===2};
    }
    case 'treeHarvest': {
      if(p.friendId&&p.friendId!==me)reject(403,'只有主人能采摘荔枝');
      const key=assertUuid(p.clientId);
      if(await q.first('SELECT 1 FROM mc_v8_tree_harvest WHERE account=? AND client_id=?',me,key))return {amount:3};
      if(!(await q.run('UPDATE mc_v8_tree_growth SET progress=0 WHERE account=? AND progress=3',me)).rowsAffected)reject(409,'荔枝还没有熟');
      await q.run('INSERT INTO mc_v8_tree_harvest VALUES(?,?)',me,key);
      await q.run('INSERT INTO mc_v8_trees(account,fruit) VALUES(?,3) ON CONFLICT(account) DO UPDATE SET fruit=fruit+3',me);
      return {amount:3};
    }
    case 'treeNote': {
      const owner=p.friendId?(await friend(q,me,p.friendId)).id:me;
      const key=assertUuid(p.clientId),body=text(p.body,240);
      await q.run('INSERT INTO mc_v8_tree_notes VALUES(?,?,?,?,?,?) ON CONFLICT(author,client_id) DO NOTHING',randomUUID(),owner,me,body,Date.now(),key);
      const note=await q.first('SELECT id,owner,body FROM mc_v8_tree_notes WHERE author=? AND client_id=?',me,key);
      if(note.owner!==owner||note.body!==body)reject(409,'操作标识已使用');
      return {id:note.id};
    }
    case 'gift': {
      const other=(await friend(q,me,p.friendId)).id,key=assertUuid(p.clientId);
      const prior=await q.first('SELECT id,recipient FROM mc_v8_gifts WHERE sender=? AND client_id=?',me,key);
      if(prior){if(prior.recipient!==other)reject(409,'此操作标识已使用');return {id:prior.id};}
      if(!(await q.run('UPDATE mc_v8_trees SET fruit=fruit-1 WHERE account=? AND fruit>0',me)).rowsAffected)reject(409,'树上暂时没有可送的荔枝');
      await q.run('INSERT INTO mc_v8_trees(account,fruit) VALUES(?,1) ON CONFLICT(account) DO UPDATE SET fruit=fruit+1',other);
      const id=randomUUID();await q.run('INSERT INTO mc_v8_gifts VALUES(?,?,?,?,?)',id,me,other,key,Date.now());return {id};
    }
    default:reject(400,'未知操作');
  }
}
export async function createSocial(options){
  const store=await socialStore(options),history=socialHistory(options.dataDir),wake=createSocialWake();
  await initCircleInvitations(store);
  await initDrawingPosts(store);
  const retention=await chatRetention(store,options.dataDir);
  return {ensureRetention:retention.ensure,circleQuizInvite:(member,id,guestSlot)=>deliverCircleInvitation(store,wake,bumpInvite,member,id,guestSlot),close:async()=>{wake.close();await retention.close();return store.close();},invalidateProfile:garden=>history.invalidate(garden),async handle(request,session){
    try{
      const params=new URL(request.url).searchParams;
      if(params.get('accountId')!==session.accountId)reject(403,'账号已切换，请重新打开');
      const view=params.get('view');
      if(request.method==='GET'&&['inviteChanges','messageChanges'].includes(view)){
        const message=view==='messageChanges';
        const me=session.accountId,after=Number(params.get('after'));
        if(!Number.isSafeInteger(after)||after<0)reject(400,'消息位置无效');
        const wait=wake.watch('invite:'+me,request.signal);
        try{
          const current=()=>store.transaction(false,q=>message?messageRevision(q,me):inviteRevision(q,me));
          let revision=await current();
          if(revision===after&&!request.signal.aborted){await wait.promise;if(!request.signal.aborted)revision=await current();}
          return json({revision});
        }finally{wait.cancel();}
      }
      if(request.method==='GET'&&view==='chatChanges'){
        const kind=params.get('kind'),id=assertUuid(params.get('id')),through=Number(params.get('through'));
        if(!['group','dm'].includes(kind)||!Number.isSafeInteger(through)||through<0)reject(400,'聊天位置无效');
        const me=session.accountId,scope=kind==='group'?id:pair(me,id).join(':');
        const current=()=>store.transaction(false,async q=>{
          if(kind==='group')await group(q,me,id);else await friend(q,me,id);
          const last=await q.first('SELECT MAX(seq) AS seq,(SELECT boundary FROM mc_chat_cycle WHERE id=1) AS cycle FROM mc_v8_entries WHERE kind=? AND scope=?',kind,scope);
          if((!params.has('cycle')||Number(params.get('cycle'))===last.cycle)&&(last.seq||0)<=through&&
            (!params.has('revision')||Number(params.get('revision'))===await recallRevision(q,kind+':'+scope))&&
            (kind!=='group'||!params.has('legacyThrough')||params.get('legacyThrough')===legacyCursor(await history.chat(q,id,me))))return null;
          return get(q,session,new URLSearchParams({view:kind,id}),history);
        });
        const waiting=wake.watch(kind+':'+scope,request.signal);
        try{
          const changed=await current();
          if(changed)return json(changed);
          await waiting.promise;
          if(request.signal.aborted)return json({unchanged:true});
          return json(await current()||{unchanged:true});
        }finally{waiting.cancel();}
      }
      if(request.method==='GET'&&view==='memberFace'){
        const id=params.get('id'),me=session.accountId,context=params.get('groupId');
        const address=await store.transaction(false,async q=>{
          const {person}=await personContext(q,me,id,context);
          await stylePeople(q,history,me,[person],context,true);
          return person.avatarUrl;
        });
        return new Response(null,{status:302,headers:{location:address,'cache-control':'private, no-store'}});
      }
      if(request.method==='GET'&&['groupMedia','memberAvatar'].includes(view)){
        const id=params.get('id'),me=session.accountId,rev=params.get('rev'),context=params.get('groupId');
        if(!/^[0-9a-f]{64}$/.test(rev||''))reject(404,'图片不可见');
        const picture=await store.transaction(false,async q=>{
          if(view==='groupMedia'){
            await group(q,me,id);
            return q.first('SELECT jpeg FROM mc_v815_group_media WHERE garden=? AND kind=? AND revision=?',id,params.get('kind'),rev);
          }
          await personContext(q,me,id,context);
          return history.picture(q,context||accountToolsGarden(id),id,rev);
        });
        if(!picture)reject(404,'图片不可见');
        const headers={'content-type':'image/jpeg','cache-control':'private, no-cache','x-content-type-options':'nosniff','etag':'"'+rev+'"'};
        if(request.headers.get('if-none-match')===headers.etag)return new Response(null,{status:304,headers});
        return new Response(Buffer.from(picture.jpeg,'base64'),{headers});
      }
      if(request.method==='GET'&&(view==='postPhoto'||view==='dmPhoto'||view==='groupPhoto')){
        const id=params.get('id'),me=session.accountId;
        const picture=await store.transaction(false,async q=>{
          if(view==='groupPhoto'){
            await group(q,me,id);
            return q.first("SELECT p.jpeg FROM mc_v813_dm_photo p JOIN mc_v8_entries e ON e.id=p.entry WHERE e.kind='group' AND e.scope=? AND e.id=?",id,assertUuid(params.get('messageId')));
          }
          if(view==='dmPhoto'){
            await friend(q,me,id);
            return q.first("SELECT p.jpeg FROM mc_v813_dm_photo p JOIN mc_v8_entries e ON e.id=p.entry WHERE e.kind='dm' AND e.scope=? AND e.id=?",pair(me,id).join(':'),assertUuid(params.get('messageId')));
          }
          await rootFor(q,me,id);
          return q.first('SELECT jpeg FROM mc_v81_post_photo WHERE post=?',id);
        });
        if(!picture)reject(404,'图片不可见');
        return new Response(Buffer.from(picture.jpeg,'base64'),{headers:{'content-type':'image/jpeg','cache-control':'private, no-store','x-content-type-options':'nosniff'}});
      }
      if(['playRoom','playPractice'].includes(params.get('view')))return await playRoom(request,session,store,options.domains);
      if(request.method==='GET'&&view==='drawChat')return json(await readDrawingChat(store,session.accountId,params,wake,request.signal));
      if(request.method==='GET'&&view==='drawChanges')return json(await readDrawingChanges(store,session.accountId,params,wake,request.signal));
      if(request.method==='GET'&&params.get('view')==='drawRoom')return json(await readDrawingRoom(store,session.accountId,params));
      if(request.method==='GET')return json(await store.transaction(['playLobby','playMatch'].includes(params.get('view')),q=>get(q,session,params,history)));
      if(request.method!=='POST')reject(405,'不支持此操作');
      const p=await request.json().catch(()=>null);
      if(!p||typeof p!=='object'||Array.isArray(p))reject(400,'请求内容无效');
      const invitation=p.action==='drawInvite'||p.action==='playInvite';
      const committed=await store.transaction(true,async q=>{
        const changed=await change(q,session,p,history);
        if(invitation&&!changed.already)await bumpInvite(q,p.friendId);
        const message=p.action==='message'||p.action==='recallDm';
        if(message)await bumpMessages(q,session.accountId,p.groupId,p.friendId);
        const recipients=message&&p.groupId?await q.all('SELECT account FROM mc_members WHERE garden=? AND account<>?',p.groupId,session.accountId):[];
        return {changed,recipients};
      });
      const {changed:{drawingWake,...result},recipients}=committed;
      for(const account of drawingWake||[])wake.signal('draw-feed:'+account);
      for(const row of recipients)wake.signal('invite:'+row.account);
      if(p.action==='message'&&!p.groupId||p.action==='recallDm')wake.signal('invite:'+p.friendId);
      if(invitation&&!result.already)wake.signal('invite:'+p.friendId);
      if(p.action==='message'||p.action==='recallDm'||p.action==='drawInvite'||p.action==='playInvite'){
        const topic=p.groupId?'group:'+p.groupId:'dm:'+pair(session.accountId,p.friendId).join(':');
        wake.signal(topic);
      }
      if(p.action==='drawPlay'&&p.op==='chat'||p.action==='drawLeave')wake.signal('draw:'+p.id);
      if(p.action==='message' && p.groupId && options.publish){
        const row=await store.transaction(false,q=>q.first("SELECT e.id,e.body,e.created,m.slot,(SELECT jpeg FROM mc_v813_dm_photo WHERE entry=e.id) AS picture FROM mc_v8_entries e JOIN mc_v8_legacy_delivery d ON e.id=d.entry AND d.delivered=0 AND d.recalled=0 JOIN mc_members m ON m.garden=e.scope AND m.account=e.author WHERE e.id=? AND e.author=? AND e.scope=?",result.id,session.accountId,p.groupId));
        if(row&&row.created>=chatBoundary(Date.now())){
          await options.publish(request,session,p.groupId,row);
          await store.transaction(true,q=>q.run('UPDATE mc_v8_legacy_delivery SET delivered=1 WHERE entry=?',row.id));
        }
      }
      return json({ok:true,...result});
    }catch(error){
      if(error instanceof InputError)return json({error:error.message},error.code);
      console.error('Social service unavailable:',error.name);
      return json({error:'暂时无法同步，请重试。'},503);
    }
  },async legacyMessage(member){
    const recipients=await store.transaction(true,async q=>{
      await bumpMessages(q,member.accountId,member.gardenId);
      return q.all('SELECT account FROM mc_members WHERE garden=? AND account<>?',member.gardenId,member.accountId);
    });
    for(const row of recipients)wake.signal('invite:'+row.account);
    wake.signal('group:'+member.gardenId);
  },async recall(member,id){
    const parts=typeof id==='string'?id.split('.'):[];
    if(parts.length!==3||parts[1]!==String(member.slot)||!uuid.test(parts[2]))return;
    await store.transaction(true,async q=>{
      await q.run("UPDATE mc_v8_entries SET body='消息已撤回' WHERE id=? AND kind='group' AND author=? AND scope=?",parts[2],member.accountId,member.gardenId);
      await q.run("INSERT OR REPLACE INTO mc_chat_recall_state SELECT id,1 FROM mc_v8_entries WHERE id=? AND kind='group' AND author=? AND scope=?",parts[2],member.accountId,member.gardenId);
      for(const table of ['mc_chat_mentions','mc_v813_dm_photo'])await q.run("DELETE FROM "+table+" WHERE entry IN(SELECT id FROM mc_v8_entries WHERE id=? AND kind='group' AND author=? AND scope=?)",parts[2],member.accountId,member.gardenId);
      await q.run("UPDATE mc_v8_legacy_delivery SET recalled=1 WHERE entry IN(SELECT id FROM mc_v8_entries WHERE id=? AND author=? AND scope=?)",parts[2],member.accountId,member.gardenId);
      await bumpRecall(q,'group:'+member.gardenId);
    });
    wake.signal('group:'+member.gardenId);
  }};
}

