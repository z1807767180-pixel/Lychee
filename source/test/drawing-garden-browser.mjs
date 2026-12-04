import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {lstat,mkdir,mkdtemp,realpath,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename,dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Browser,until} from './browser.mjs';
import {listen} from '../server/index.mjs';

const [www,out,baseline]=process.argv.slice(2);
if(!www||!out||!baseline)throw Error('需要手机网页构建目录、验收目录与旧服务入口');
const dataDir=await mkdtemp(join(tmpdir(),'lychee-garden-drawing-'));
const options={dataDir,webRoot:resolve(www)};
const {listen:oldListen}=await import(pathToFileURL(resolve(baseline)));
let server=await oldListen(options);
const left=new Browser(),right=new Browser();
const wall=Date.now;let offset=0;Date.now=()=>wall()+offset;
const board=[['#ae2233',24,10,10,990,630],['#124698',24,990,10,10,630]];
const receipt={viewport:[390,844],browser:process.env.LYCHEE_TEST_BROWSER?basename(process.env.LYCHEE_TEST_BROWSER):'Edge',screens:[]};

async function api(u,path,body,status=200){
  const response=await fetch(server.url+path,{method:body?'POST':'GET',
    headers:{origin:server.url,cookie:u.cookie||'','content-type':'application/json'},body:body?JSON.stringify(body):undefined});
  const cookie=response.headers.getSetCookie().find(v=>v.includes('lychee-account='));
  if(cookie)u.cookie=cookie.split(';')[0];
  const data=await response.json();assert.equal(response.status,status,JSON.stringify(data));return data;
}
async function account(name){
  const u={name};await api(u,'/api/v640/account',{name,mode:'register',password:randomUUID()});
  u.id=(await api(u,'/api/v640/workspace')).account.id;return u;
}
const path=(u,params={})=>'/api/v8/social?'+new URLSearchParams({accountId:u.id,...params});
const act=(u,action,fields={},status)=>api(u,path(u),{action,...fields},status);
const read=(u,view,fields={})=>api(u,path(u,{view,...fields}));
const post=(u,text,hint)=>act(u,'drawPublish',{key:randomUUID(),text,hint,board});
const view=(u,id)=>read(u,'drawFeed',{id}).then(d=>d.posts[0]);
const seen=(b,text)=>until(()=>b.js('document.body.innerText.includes('+JSON.stringify(text)+')'),text);
async function open(b,u){
  const [name,value]=u.cookie.split('=');
  await b.call('Network.setCookie',{name,value,url:server.url,path:'/',httpOnly:true,secure:true});
  await b.call('Page.navigate',{url:server.url+'/mobile/'});
  await until(async()=>{
    await b.js('[...document.querySelectorAll("button")].find(x=>x.textContent==="标为已读")?.click()');
    return b.js('!!document.querySelector(".s8-nav")&&!document.querySelector("#lychee-launch")');
  },u.name+'进入荔圈');
}
async function tap(b,element,label){
  const point=await until(()=>b.js(`(()=>{const node=${element};if(!node||node.disabled)return;
    node.scrollIntoView({block:'center',behavior:'instant'});
    const rect=node.getBoundingClientRect(),x=rect.x+rect.width/2,y=rect.y+rect.height/2;
    if(node.contains(document.elementFromPoint(x,y)))return {x,y};})()`),label);
  await b.call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
  await b.call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
}
const button=(b,name)=>tap(b,`[...document.querySelectorAll('button')].find(x=>
  x.getClientRects().length&&(x.getAttribute('aria-label')===${JSON.stringify(name)}||x.innerText.trim()===${JSON.stringify(name)}))`,name);
const portal=count=>`document.querySelector('.s8-garden-portals button:has(img[src*="draw-icon"]) .s8-badge')?.innerText===${JSON.stringify(String(count))}`;
const nav=count=>`document.querySelector('.s8-nav button[aria-label="荔枝园"] .s8-badge')?.innerText===${JSON.stringify(String(count))}`;
const openDrawings=b=>tap(b,'document.querySelector(".s8-garden-portals button:has(img[src*=draw-icon])")','画里有话入口');
async function badges(b,drawing,total){
  await until(()=>b.js(portal(drawing)+'&&'+nav(total)),`园内 ${drawing}、荔枝园页签 ${total}`);
}
async function artwork(b,hint){
  const marker=JSON.stringify(hint);
  await tap(b,`[...document.querySelectorAll('.dp-panel')].find(p=>p.querySelector('.dp-hint')?.innerText.includes(${marker}))?.querySelector('.dp-mini')`,hint+'原画');
  await seen(b,'留画原画');
}
async function capture(b,name){
  assert.ok(await b.js('document.documentElement.scrollWidth<=innerWidth'));
  const {data}=await b.call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await writeFile(join(out,name+'.png'),Buffer.from(data,'base64'));receipt.screens.push(name);
}
try{
  await mkdir(out,{recursive:true});
  const [a,b,c,x]=await Promise.all(['画手甲','好友乙','好友丙','同园丁'].map(account));
  for(const f of [b,c]){await act(a,'friendRequest',{accountId:f.id});await act(f,'friendAccept',{accountId:a.id});}
  const {id:garden}=await act(a,'groupCreate',{name:'留画浏览器验收'});
  const {code}=await act(a,'groupInviteCode',{groupId:garden});
  await api(x,'/api/v640/workspace',{action:'join',code});
  const {id:opened}=await post(a,'旧答案','旧版已揭晓');
  const {id:privateOld}=await post(a,'保密答案','旧版未揭晓');
  await act(b,'drawAnswer',{id:opened,text:'旧答案'});
  offset+=12*3600000+1000;
  assert.equal((await view(b,opened)).answer,'旧答案');
  assert.equal((await view(b,privateOld)).answer,undefined);
  await server.close();server=null;server=await listen(options);
  receipt.migratedFromOldServer=true;
  assert.equal((await view(b,opened)).answer,'旧答案');
  await act(b,'drawAnswer',{id:privateOld,text:'后来猜的'});
  assert.equal((await view(b,privateOld)).answer,undefined);
  await left.open();await right.open();
  for(const b of [left,right]){
    await b.size(390,844,true);
    await b.call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:3});
  }
  await open(left,b);await button(left,'荔枝园');
  await until(()=>left.urls.some(url=>url.includes('view=drawChanges')),'好友乙已经订阅变更');
  await act(a,'post',{kind:'feed',body:'园中事保留提醒',clientId:randomUUID()});
  const begin=performance.now(),{id:first}=await post(a,'叶片边线','双线原画');
  const {id:second}=await post(a,'格子边线','第二幅留画');
  await badges(left,2,3);
  receipt.foregroundBadgeMilliseconds=Math.round(performance.now()-begin);
  assert.ok(receipt.foregroundBadgeMilliseconds<6000);
  await capture(left,'好友乙-两级未读与园中事');
  await openDrawings(left);
  await seen(left,'双线原画');
  assert.equal((await read(b,'home')).unread.drawing,2);
  await artwork(left,'双线原画');
  const pixels=await until(()=>left.js(`(()=>{const c=document.querySelector('.dp-original canvas');if(!c)return;
    const pixel=(x,y)=>[...c.getContext('2d').getImageData(x,y,1,1).data];
    return {width:c.width,height:c.height,left:pixel(10,10),right:pixel(990,630),opposite:pixel(990,10)};})()`),'完整画布');
  assert.deepEqual(pixels,{width:1000,height:640,left:[174,34,51,255],right:[174,34,51,255],opposite:[18,70,152,255]});
  receipt.originalCanvas=pixels;
  await button(left,'放大画布');await button(left,'放大画布');
  assert.ok(await left.js('document.querySelector(".dp-original canvas").style.transform.includes("scale(1.69")'));
  await capture(left,'好友乙-放大原画');
  await button(left,'169%');
  await until(()=>left.js(nav(2)),'好友乙只清本幅，页签仍有两条');
  assert.equal((await view(b,second)).unread,true);
  assert.equal((await view(c,first)).unread,true);
  assert.equal((await read(c,'home')).unread.drawing,2);
  await open(right,c);await button(right,'荔枝园');await badges(right,2,3);
  await capture(right,'离线好友丙-尚有两幅待看');
  await open(right,a);await button(right,'荔枝园');
  await openDrawings(right);
  await artwork(right,'双线原画');
  await seen(right,'0 位好友已猜');await button(right,'揭晓答案');await seen(right,'已经揭晓');
  await seen(left,'叶片边线');
  assert.equal((await view(c,first)).total,0);
  await button(right,'删除作品');await seen(right,'确认删除');await button(right,'取消');
  assert.ok((await view(b,first)).revealed);
  await button(right,'删除作品');await button(right,'确认删除');
  await seen(left,'这幅画已不可见。');
  assert.equal(await left.js('!!document.querySelector(".dp-original canvas")'),false);
  await button(left,'返回留画');await seen(left,'第二幅留画');
  assert.equal((await read(c,'home')).unread.drawing,1);
  await artwork(right,'第二幅留画');await button(right,'删除作品');await button(right,'确认删除');
  await until(async()=>(await read(b,'home')).unread.drawing===0,'删除未揭晓作品只清对应未读');
  assert.equal((await read(b,'home')).unread.feed,1);
  await open(left,x);await button(left,'荔枝园');
  await openDrawings(left);
  await seen(left,'好友的画会留在这里');
  assert.equal(await left.js('!!document.querySelector(".dp-original canvas,.dp-mini")'),false);
  assert.equal(await view(x,privateOld),undefined);
  receipt.results={openedWhileOffline:true,viewerReadIndependent:true,manualRevealWithNoGuesses:true,
    confirmedDeleteOfOpenedAndClosedWorks:true,canceledDeleteKeptWork:true,
    deletedOpenDetailReturned:true,otherColumnUnreadKept:true,sameGardenNonFriendBlocked:true};
  assert.deepEqual(left.errors.concat(right.errors),[]);
  await writeFile(join(out,'验收.json'),JSON.stringify(receipt,null,2));console.log(JSON.stringify(receipt));
}catch(error){
  for(const b of [left,right])console.error(await b.js('document.body.innerText.slice(0,1100)').catch(()=>''));
  throw error;
}finally{
  Date.now=wall;await Promise.all([left.close(),right.close()]);await server?.close();
  const actual=await realpath(dataDir);
  if(!(await lstat(dataDir)).isSymbolicLink()&&dirname(actual)===await realpath(tmpdir())&&
    /^lychee-garden-drawing-[A-Za-z0-9]{6}$/.test(basename(actual)))await rm(actual,{force:true,recursive:true});
}
