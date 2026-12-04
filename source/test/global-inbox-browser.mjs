import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,mkdtemp,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {Browser,until} from './edge.mjs';
import {listen} from '../server/index.mjs';

const [site,out]=process.argv.slice(2).map(path=>resolve(path));
assert.ok(site&&out,'Provide the normal mobile build with the Windows site files and an evidence directory.');
await mkdir(out,{recursive:true});
const server=await listen({storage:'sqlite',webRoot:site,dataDir:await mkdtemp(join(out,'qa-'))});
const mobile=new Browser(),desktop=new Browser();
const evidence={checks:[],latencyMs:{},routes:[]};
const q=s=>'document.querySelector('+JSON.stringify(s)+')';
const findButton=label=>'[...document.querySelectorAll("button")].find(e=>(e.getAttribute("aria-label")==='+JSON.stringify(label)+'||e.textContent.trim()==='+JSON.stringify(label)+')&&e.getClientRects().length)';
const icon=q('.s8-header .s8-inbox-trigger');
const badge=q('.s8-inbox-trigger .s8-badge');
const panel=q('.s8-quick-inbox');
const inbox=q('.s8-quick-content');
const alert=q('.s8-alert');
const waiting=(b,code,label)=>until(()=>b.js(code),label);
const chatUrl=(user,view,params={})=>'/api/v8/social?'+new URLSearchParams({accountId:user.id,view,...params});
async function api(user,path,body,expected=200){
  const r=await fetch(server.url+path,{method:body?'POST':'GET',headers:{origin:server.url,cookie:user.cookie||'','content-type':'application/json'},body:body&&JSON.stringify(body)});
  const data=await r.json();assert.equal(r.status,expected,data.error);
  const c=r.headers.getSetCookie().find(v=>v.includes('lychee-account='));
  if(c)user.cookie=c.split(';')[0];
  return data;
}
const act=(u,action,fields)=>api(u,chatUrl(u,'home'),{action,...fields});
async function makeUser(name){
  const u={name};
  await api(u,'/api/v640/account',{mode:'register',name,password:randomUUID()});
  const home=await api(u,'/api/v640/workspace');u.id=home.account.id;
  return u;
}
async function open(browser,user,path){
  const [name,value]=user.cookie.split('=');
  await browser.call('Network.setCookie',{name,value,url:server.url,path:'/',httpOnly:true,secure:true});
  await browser.call('Page.navigate',{url:server.url+path});
  await waiting(browser,`(()=>{[...document.querySelectorAll("button")].find(e=>["已读，进入荔枝","标为已读"].includes(e.textContent))?.click();return Boolean(${icon}&&!document.querySelector("#lychee-launch"))})()`,'进入正常构建');
}
async function hit(browser,node){
  const point=await waiting(browser,`(()=>{const e=${node};if(!e||e.disabled)return false;e.scrollIntoView({block:"nearest"});const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return e.contains(document.elementFromPoint(x,y))&&{x,y};})()`,node);
  await browser.call('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...point});
  await browser.call('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...point});
}
const tap=(browser,label)=>hit(browser,findButton(label));
async function route(browser,label,view){
  await tap(browser,label);
  await waiting(browser,`${q('.s8')}?.dataset.view===${JSON.stringify(view)}&&${icon}?.getClientRects().length`,view);
  evidence.routes.push(label);
}
async function fill(browser,selector,value){
  await browser.js(`(()=>{const el=${q(selector)};el.focus();el.value=${JSON.stringify(value)};el.dispatchEvent(new Event("input",{bubbles:true}));})()`);
}
async function screenshot(browser,name){
  const shot=await browser.call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await writeFile(join(out,name+'.png'),Buffer.from(shot.data,'base64'));
}
async function waitForMessage(browser,name,hint,send){
  const began=Date.now();
  await send();
  await waiting(browser,`${badge}&&! ${badge}.hidden&&${alert}.textContent.includes(${JSON.stringify(hint)})`,name);
  evidence.latencyMs[name]=Date.now()-began;
  assert.ok(evidence.latencyMs[name]<2800,name+' 应在账号长等候接口唤醒后很快出现');
}
async function openUnread(browser,text){
  await hit(browser,icon);
  await waiting(browser,`${inbox}?.textContent.includes(${JSON.stringify(text)})`,text);
  await waiting(browser,`${badge}.hidden`,'已读角标清除');
}
async function close(browser){
  await hit(browser,q('.s8-quick-inbox header button:last-child'));
  assert.equal(await browser.js(`Boolean(${panel})`),false);
}
async function quickDraft(browser,text){await fill(browser,'.s8-quick-inbox textarea',text);}
try{
  const [a,b,c]=await Promise.all(['甲消息','乙消息','隔离账号'].map(makeUser));
  await act(a,'friendRequest',{accountId:b.id});await act(b,'friendAccept',{accountId:a.id});
  const {id:group}=await act(a,'groupCreate',{name:'消息试验群',friendIds:[b.id],clientId:randomUUID()});
  for(const [browser,w,h,phone] of [[mobile,390,844,true],[desktop,1040,750,false]]){
    await browser.open();await browser.size(w,h,phone);
    await browser.call('Page.addScriptToEvaluateOnNewDocument',{source:`{
      const original=window.fetch,active={},peak={};window.inboxNetwork={active,peak};
      window.fetch=async function(url,options){
        const p=new URL(url,location.href).searchParams;
        const view=p.get("view"),id=p.get("id"),key=view==="chatChanges"?view+"/"+id:view;
        if(!["messageChanges","chatChanges"].includes(view))return original.call(this,url,options);
        const current=active[key]=(active[key]||0)+1;peak[key]=Math.max(current,peak[key]||0);
        const abort=()=>{active[key]--;};options?.signal?.addEventListener("abort",abort,{once:true});
        try{const response=await original.call(this,url,options);return response;}
        finally{if(!options?.signal?.aborted){options?.signal?.removeEventListener("abort",abort);abort();}}
      };
    }`});
  }
  await Promise.all([open(mobile,b,'/mobile/'),open(desktop,a,'/windows/workspace.html')]);
  assert.equal(await mobile.js(`${badge}.hidden`),true);
  for(const [label,view] of [['我','me'],['设置','settings'],['账号公告','notices'],['工具箱','tools'],['番茄钟','tool'],['荔枝园','garden']])await route(mobile,label,view);
  const before=await mobile.js('location.href');
  await hit(desktop,q('[data-conversation="'+b.id+'"]'));
  await waiting(desktop,`${q('.s8-composer')}`,'Windows 私聊');
  const dm='私聊到园页，不换页';
  await waitForMessage(mobile,'手机园页私聊','发来新消息',async()=>{
    await fill(desktop,'.s8-composer textarea',dm);await hit(desktop,q('.s8-composer [type=submit]'));
  });
  await openUnread(mobile,dm);
  assert.equal(await mobile.js('location.href'),before);
  assert.equal(await mobile.js(`${q('.s8')}.dataset.view`),'garden');
  assert.equal(await mobile.js(`(()=>{const r=${panel}.getBoundingClientRect();return r.bottom>innerHeight-26&&r.top>50&&r.left>=0&&r.right<=innerWidth})()`),true);
  await screenshot(mobile,'手机园页底部消息');
  await quickDraft(mobile,'回到园页后继续写');
  await close(mobile);
  await hit(mobile,icon);await hit(mobile,q('.s8-quick-row[data-conversation="'+a.id+'"]'));
  assert.equal(await mobile.js(q('.s8-quick-inbox textarea')+'.value'),'回到园页后继续写');
  await hit(mobile,q('.s8-quick-inbox [type=submit]'));
  await waiting(desktop,`${q('.s8-log')}.textContent.includes("回到园页后继续写")`,'快捷回复实际送到 Windows 会话');
  await mobile.js(`(()=>{const canvas=document.createElement('canvas');canvas.width=5;canvas.height=5;canvas.getContext('2d').fillRect(0,0,5,5);
    canvas.toBlob(blob=>{const data=new DataTransfer();data.items.add(new File([blob],'试验.png',{type:'image/png'}));
    const input=${q('.s8-quick-inbox input[type=file]')};input.files=data.files;input.dispatchEvent(new Event('change'));});})()`);
  await waiting(mobile,q('.s8-quick-inbox img[alt="待发送图片"]'),'图片预览');
  await hit(mobile,q('.s8-quick-inbox [type=submit]'));
  await waiting(desktop,q('.s8-log .s8-photo-button img')+'?.naturalWidth','从快捷窗发图');
  await waiting(mobile,q('.s8-quick-inbox .s8-photo-button img')+'?.naturalWidth','快捷窗收图');
  await hit(mobile,q('.s8-quick-inbox .s8-photo-button'));await waiting(mobile,q('.s8-image-preview[open] img')+'?.naturalWidth','复用聊天查看原图');
  await hit(mobile,q('.s8-image-preview .chat-photo-close'));await waiting(mobile,`!${q('.s8-image-preview')}`,'关闭图片后回消息窗');
  await close(mobile);
  evidence.checks.push('手机底部原地读回关、原页保留、回到同一对话保留草稿、实际图片送达与原图查看');

  await route(desktop,'返回','home');
  await hit(desktop,q('[data-conversation="'+group+'"]'));await route(desktop,'群详情','members');
  await route(desktop,'聊天图片','groupPhotos');
  const legacy='原圈兼容端发来的新消息';
  await waitForMessage(desktop,'Windows 详情页原圈群聊','有新群消息',()=>api(b,'/g/'+group+'/api/for/'+b.id+'/camp',{type:'note',key:randomUUID(),name:b.name,avatar:0,body:legacy}));
  await openUnread(desktop,legacy);assert.equal(await desktop.js(`${q('.s8')}.dataset.view`),'groupPhotos');
  await screenshot(desktop,'Windows群详情底部消息');await close(desktop);
  await route(desktop,'工具箱','tools');await route(desktop,'五子棋','tool');
  await waiting(desktop,q('.s81-game-lobby'),'候场有图标');
  await waitForMessage(desktop,'Windows 游戏大厅群聊','有新群消息',()=>act(b,'message',{groupId:group,body:'在游戏大厅读群聊',clientId:randomUUID()}));
  await openUnread(desktop,'在游戏大厅读群聊');await close(desktop);
  await api(c,chatUrl(a,'messageChanges',{after:0}),null,403);
  assert.equal((await api(c,chatUrl(c,'home'))).unread.groups,0);

  await route(mobile,'工具箱','tools');await route(mobile,'你画我猜','drawModes');
  await hit(mobile,q('.dp-poster'));await waiting(mobile,`${q('.s8')}.dataset.view==="drawLobby"&&${icon}.getClientRects().length`,'画室大厅');
  await tap(mobile,'开个房间');
  await waiting(mobile,`${q('.dg-stage')}?.dataset.phase==="waiting"&&${icon}.getClientRects().length`,'画室候场');
  const lobby=await api(b,chatUrl(b,'drawLobby',{mode:'timed'})),room=lobby.rooms[0].id;
  await act(a,'drawJoin',{id:room});
  await tap(mobile,'准备');
  await act(a,'drawPlay',{id:room,op:'ready',ready:true,serial:(await api(a,chatUrl(a,'drawRoom',{id:room}))).serial});
  await tap(mobile,'开始游戏');
  await waiting(mobile,`${q('.dg-stage')}?.dataset.phase==="choose"&&!${icon}.getClientRects().length`,'进入正式画室后隐藏小消息');
  await act(a,'message',{friendId:b.id,body:'游戏中留给你的未读',clientId:randomUUID()});
  await waiting(mobile,`${badge}&&! ${badge}.hidden&&!${icon}.getClientRects().length`,'比赛中只累计未读');
  assert.equal(await mobile.js(`Boolean(${panel})`),false);
  for(let round=0;round<2;round++){
    const roomState=await api(b,chatUrl(b,'drawRoom',{id:room}));
    const drawer=roomState.artist===b.id?b:a,guesser=drawer===b?a:b;
    const choices=await api(drawer,chatUrl(drawer,'drawRoom',{id:room}));
    const word=choices.choices[0];
    await act(drawer,'drawPlay',{id:room,op:'choose',serial:choices.serial,text:word});
    await act(guesser,'drawPlay',{id:room,op:'guess',serial:(await api(guesser,chatUrl(guesser,'drawRoom',{id:room}))).serial,text:word});
    await waiting(mobile,`${q('.dg-stage')}?.dataset.phase==="reveal"`,'本轮揭晓');
    await delay(2000);
    await waiting(mobile,`${q('.dg-stage')}?.dataset.phase===${JSON.stringify(round===0?'choose':'finished')}`,'下一轮或结算');
  }
  await waiting(mobile,`${icon}.getClientRects().length&&!${badge}.hidden`,'结算时恢复小消息');
  await tap(mobile,'退出房间，回到大厅');
  await waiting(mobile,`${q('.s8')}?.dataset.view==="drawLobby"&&${q('.dg-lobby')}&&${icon}.getClientRects().length&&!${badge}.hidden`,'回到大厅补显未读');
  await openUnread(mobile,'游戏中留给你的未读');await close(mobile);
  evidence.checks.push('两端大厅与画室候场保留小消息，真实画室开局隐藏，退出补未读');

  await route(mobile,'我','me');
  await mobile.call('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await act(a,'message',{friendId:b.id,body:'断线期间的新私聊',clientId:randomUUID()});
  await delay(350);assert.equal(await mobile.js(`${badge}.hidden`),true);
  await mobile.call('Network.emulateNetworkConditions',{offline:false,latency:300,downloadThroughput:10000,uploadThroughput:10000});
  await waiting(mobile,`${badge}&&! ${badge}.hidden`,'弱网恢复补收');
  await openUnread(mobile,'断线期间的新私聊');await quickDraft(mobile,'账号乙独有草稿');await close(mobile);
  await mobile.call('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  await route(mobile,'荔圈','home');await hit(mobile,q('[data-conversation="'+a.id+'"]'));
  await waiting(mobile,q('.s8-composer'),'完整会话打开');
  await hit(mobile,icon);await hit(mobile,q('.s8-quick-row[data-conversation="'+a.id+'"]'));
  assert.equal(await mobile.js(q('.s8-quick-inbox textarea')+'.value'),'账号乙独有草稿');
  assert.equal(await mobile.js(`inboxNetwork.peak["messageChanges"]`),1);
  assert.equal(await mobile.js(`inboxNetwork.peak["chatChanges/${a.id}"]`),1);
  await open(mobile,c,'/mobile/');
  await hit(mobile,icon);
  assert.match(await mobile.js(inbox+'.textContent'),/还没有会话/);
  assert.equal(await mobile.js(`!${q('.s8-quick-inbox textarea')}.getClientRects().length`),true);
  assert.deepEqual(mobile.errors,[]);assert.deepEqual(desktop.errors,[]);
  evidence.checks.push('断线后补收，重复订阅峰值均为一，换账号无前一账号消息或草稿');
  evidence.pass=true;
}finally{
  await writeFile(join(out,'global-inbox.json'),JSON.stringify(evidence,null,2)+'\n');
  await Promise.all([mobile.close(),desktop.close()]);
  await server.close();
}
