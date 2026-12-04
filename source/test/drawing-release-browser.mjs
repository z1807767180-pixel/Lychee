import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,mkdtemp,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {Browser,until} from './browser.mjs';
import {listen} from '../server/index.mjs';

const [www,out,oldServer]=process.argv.slice(2);
if(!www||!out)throw Error('Specify built mobile web directory and receipt directory');
const cwd=fileURLToPath(new URL('../',import.meta.url));
const directory=await mkdtemp(join(tmpdir(),'lychee-draw-upgrade-'));
const options={storage:'sqlite',dataDir:directory,webRoot:resolve(www),legacyDir:join(cwd,'legacy')};
await mkdir(out,{recursive:true});
let server=await (oldServer?(await import(pathToFileURL(resolve(oldServer)))).listen:listen)(options);
const users=[],b=new Browser();
const wallTime=Date.now;let fastForward=0;Date.now=()=>wallTime()+fastForward;
const delay=ms=>new Promise(done=>setTimeout(done,ms));
const example=[['#895037',7,140,340,310,170,470,330,320,430,140,340],['#509aae',14,310,170,310,440,690,550]];
const receipt={screens:[],homeRequests:null,lazyFirstOpen:null,oldSession:!!oldServer,clock:'只跳过已核过的8秒揭晓等待'};
async function api(u,path,body){
  const r=await fetch(server.url+path,{method:body?'POST':'GET',headers:{origin:server.url,cookie:u.cookie||'','content-type':'application/json'},body:body?JSON.stringify(body):undefined});
  const data=await r.json();assert.equal(r.status,200,data.error);
  const cookie=r.headers.getSetCookie().find(v=>v.includes('lychee-account='));
  if(cookie)u.cookie=cookie.split(';')[0];return data;
}
const base=u=>'/api/v8/social?accountId='+u.id;
const act=(u,action,fields)=>api(u,base(u),{action,...fields});
const room=(u,id)=>api(u,base(u)+'&view=drawRoom&id='+id);
const play=async(u,id,op,p={})=>act(u,'drawPlay',{id,serial:(await room(u,id)).serial,op,...p});
const artRequests=urls=>urls.filter(x=>/\/drawing-(?:board|scenes|party)\.(js|css)\b/.test(x));
const seen=t=>until(()=>b.js('document.body.innerText.includes('+JSON.stringify(t)+')'),t);
const phase=p=>until(()=>b.js('document.querySelector(".dg-stage")?.dataset.phase==='+JSON.stringify(p)),p);
async function touch(where){
  const xy=await until(()=>b.js('(()=>{const e='+where+';if(!e||e.disabled)return null;e.scrollIntoView({block:"center",behavior:"instant"});const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return e.contains(document.elementFromPoint(x,y))?{x,y}:null})()'),where);
  await b.call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[xy]});await b.call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await delay(85);
}
const tap=t=>touch('[...document.querySelectorAll("button")].find(e=>e.textContent.trim()==='+JSON.stringify(t)+'||e.getAttribute("aria-label")==='+JSON.stringify(t)+')');
async function open(u,query=''){
  const [name,value]=u.cookie.split('=');await b.call('Network.setCookie',{name,value,url:server.url,path:'/',httpOnly:true,secure:true});
  await b.call('Page.navigate',{url:server.url+'/mobile/'+query});
  await until(async()=>{const notice=await b.js('[...document.querySelectorAll("button")].find(x=>x.textContent==="标为已读")?.click();Boolean(document.querySelector(".s8"))');return notice;},'账号进入荔园');
}
const joinLink=(mode,id)=>'?drawing=room&mode='+mode+'&room='+id;
async function enter(u,mode,id){await open(u,joinLink(mode,id));await until(()=>b.js('!!document.querySelector(".dg-stage")'),'房间载入');}
async function field(input,button){await b.js('document.querySelector(".dp-form input").value='+JSON.stringify(input));await tap(button);}
async function capture(name){
  assert.ok(await b.js('document.documentElement.scrollWidth<=innerWidth+1'),name+' content overflow');
  const {data}=await b.call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(join(out,name+'.png'),Buffer.from(data,'base64'));receipt.screens.push(name);
}
async function stroke(){
  const r=await until(()=>b.js('(()=>{const c=document.querySelector(".dp-writable");if(!c)return null;c.scrollIntoView({block:"center"});const b=c.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height}})()'),'画纸');
  const points=[[.22,.52],[.26,.42],[.32,.29],[.43,.21],[.54,.18],[.65,.25],[.75,.36],[.79,.51],[.70,.46],[.62,.52],[.54,.46],[.48,.54],[.39,.46],[.32,.54],[.22,.52]];
  async function line(ps){for(const [i,[x,y]] of ps.entries())await b.call('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',touchPoints:[{x:r.x+x*r.w,y:r.y+y*r.h}]});await b.call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  await line(points);await line([[.51,.51],[.51,.77],[.50,.82],[.46,.84],[.43,.80]]);
}
async function finishTurns(mode,id){
  fastForward+=8100;
  for(let i=1;i<users.length;i++){
    const state=await room(users[0],id),drawer=users.find(u=>u.id===state.artist),guessers=users.filter(u=>u!==drawer);
    if(i===1){await enter(drawer,mode,id);await phase('choose');await capture(mode+'-轮换到下一位画手');}
    const privateView=await room(drawer,id),word=privateView.choices[0];await play(drawer,id,'choose',{text:word});
    if(mode==='timed'){for(const g of guessers)await play(g,id,'guess',{text:word});}
    else{
      await play(drawer,id,'submit',{board:example});
      for(const [index,g] of guessers.entries())await play(g,id,'fake',{text:'好友提名'+index});
      for(const g of guessers){const voting=await room(g,id);await play(g,id,'vote',{option:voting.options.find(o=>o.name===word).id});}
    }
    fastForward+=8100;
  }
  await phase('finished');await capture(mode+'-整局结算');
}
async function start(mode){
  const owner=users[0];await open(owner,'?drawing=games');
  await until(()=>b.js('document.querySelectorAll(".dp-poster").length===3'),'3 modes');
  await touch('document.querySelectorAll(".dp-poster")['+['timed','relay','bluff'].indexOf(mode)+']');
  await seen('开个房间');await tap('开个房间');await phase('waiting');
  const lobby=await api(owner,base(owner)+'&view=drawLobby&mode='+mode);const id=lobby.rooms[0].id;
  for(const p of users.slice(1)){await act(p,'drawJoin',{id});}
  for(const p of users){await play(p,id,'ready',{ready:true});}
  await until(()=>b.js('[...document.querySelectorAll("button")].some(e=>e.innerText==="开始游戏"&&!e.disabled)'),'房主可开始');
  await capture(mode+'-等待好友');await tap('开始游戏');return id;
}
try{
  for(const name of ['青禾','小满','园友长名字阿宁']){
    const u={name,password:'Test-'+randomUUID()};await api(u,'/api/v640/account',{mode:'register',name,password:u.password});
    u.id=(await api(u,'/api/v640/workspace')).account.id;users.push(u);
  }
  const [a,g,c]=users;
  for(const u of [g,c]){await act(a,'friendRequest',{accountId:u.id});await act(u,'friendAccept',{accountId:a.id});}
  await act(a,'message',{friendId:g.id,body:'升级前的好友消息',clientId:randomUUID()});
  await act(a,'drawPublish',{key:randomUUID(),text:'旧伞',board:example});
  if(oldServer){await server.close();server=null;server=await listen(options);}
  assert.equal((await api(a,base(a)+'&view=dm&id='+g.id)).messages.at(-1).body,'升级前的好友消息');
  await b.open();await b.size(390,844,true);await b.call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:3});
  await open(a);await seen('工具箱');receipt.homeRequests=artRequests(b.urls);assert.deepEqual(receipt.homeRequests,[]);
  await tap('工具箱');await until(()=>b.js('[...document.querySelectorAll(".s8-tool")].some(x=>x.innerText==="你画我猜")'),'正常工具箱');
  await b.call('Network.setBlockedURLs',{urls:['*drawing-scenes.js*']});await tap('你画我猜');await seen('重新打开画室');
  await b.call('Network.setBlockedURLs',{urls:[]});await tap('重新打开画室');await until(()=>b.js('document.querySelectorAll(".dp-poster").length===3'),'首次失败重试');
  receipt.lazyFirstOpen=artRequests(b.urls).map(v=>new URL(v).pathname);receipt.retryRecovered=true;
  await open(a,'?drawing=garden');await seen('我的画 · 旧伞');await tap('✎ 我也画一张');await seen('给好友的提示（选填）');await stroke();
  await b.js('document.querySelector("input[placeholder*=人名]").value="猜一种天气用品"');await field('雨伞','发表给好友');await seen('猜一种天气用品');
  await open(g,'?drawing=garden');await seen('提示 · 猜一种天气用品');assert.ok(!(await b.js('document.querySelector(".dp-content").textContent')).includes('我的画 · 雨伞'));
  await tap('查看'+a.name+'的留画原画');await seen('留画原画');
  await tap('猜一猜');await capture('留画-公开提示与猜题');await field('雨伞','提交');await seen('已猜过');
  const timed=await start('timed');await phase('choose');await capture('限时-私有选词');const word=await b.js('document.querySelector(".dg-word").textContent');
  await tap(word);await phase('draw');await stroke();await until(async()=>(await room(g,timed)).board.length===2,'房间真实笔画');await capture('限时-画手画纸');
  await enter(g,'timed',timed);await seen('猜猜画的是什么');await b.js('window.savedCanvas=document.querySelector("canvas");window.savedInput=document.querySelector(".dp-form input");window.savedInput.focus();window.savedInput.value="还在输入"');
  await capture('限时-猜手看画');await play(c,timed,'guess',{text:word});await until(()=>b.js('document.querySelector(".dg-players").innerText.includes("已猜中")'),'好友猜中');
  assert.ok(await b.js('window.savedCanvas===document.querySelector("canvas")&&document.activeElement===window.savedInput&&window.savedInput.value==="还在输入"'));
  receipt.guessKeptCanvasAndInput=true;await capture('限时-好友猜中仍能输入');
  await enter(c,'timed',timed);await seen('✓ 猜中了');await capture('限时-我猜中了');
  await enter(g,'timed',timed);await field(word,'猜一猜');await phase('reveal');await capture('限时-本轮揭晓');await finishTurns('timed',timed);
  const relay=await start('relay');await phase('phrase');await capture('接龙-同时开篇');await field('小猫打着伞','交棒');await seen('已交棒');await capture('接龙-交棒等待');
  await play(g,relay,'submit',{text:'猫在钓鱼'});await play(c,relay,'submit',{text:'海边的灯塔'});await phase('illustrate');await stroke();await capture('接龙-接词作画');
  await tap('交给下一位');await seen('已交棒');await capture('接龙-画已交出');await play(g,relay,'submit',{board:example});await play(c,relay,'submit',{board:example});await phase('caption');await capture('接龙-收到画写词');await field('撑伞的猫','交棒');await seen('已交棒');await capture('接龙-末棒等待');
  await play(g,relay,'submit',{text:'一把伞'});await play(c,relay,'submit',{text:'小猫'});await phase('album');await capture('接龙-翻册开篇');await tap('下一棒 ›');await capture('接龙-翻册看上一棒');await tap('下一棒 ›');await seen('第 3 / 3 页');await capture('接龙-翻册结尾');
  const bluff=await start('bluff');await phase('choose');await capture('真假-私有选题');const truth=await b.js('document.querySelector(".dg-word").textContent');await tap(truth);await phase('draw');await stroke();await capture('真假-画手作画');
  await enter(c,'bluff',bluff);await seen('画家正在创作');await capture('真假-好友同步看画');
  await enter(a,'bluff',bluff);await tap('画好了');await phase('fakes');
  await b.size(320,700,true);await enter(g,'bluff',bluff);await seen('给这幅画起个假名');await capture('真假-私下提名');await field('狐狸看雨','交画名');await seen('已交画名');await capture('真假-提名已交');await play(c,bluff,'fake',{text:'一只猫的帽子'});await phase('vote');await capture('真假-匿名选画名');
  assert.ok(await b.js('[...document.querySelectorAll(".dg-ballot-option")].find(e=>e.textContent.includes("狐狸看雨")).disabled'));
  await touch('[...document.querySelectorAll(".dg-ballot-option")].find(e=>e.textContent.includes("一只猫的帽子"))');await seen('已投票');await capture('真假-已投等待');
  await enter(a,'bluff',bluff);await seen('观众正在投票');await capture('真假-画手等待投票');
  const ballot=(await room(c,bluff)).options;await play(c,bluff,'vote',{option:ballot.find(x=>x.name===truth).id});await phase('reveal');await capture('真假-揭票与得分');
  const q=await room(g,bluff);assert.equal(q.players.find(x=>x.id===c.id).score,3);await finishTurns('bluff',bluff);
  await tap('工具箱');await seen('日常工具');const n=b.urls.length;await delay(3200);
  receipt.roomReadsAfterExit=b.urls.slice(n).filter(u=>u.includes('view=drawRoom')).length;assert.equal(receipt.roomReadsAfterExit,0);
  // The Android host injects the version on PageCommitVisible. Emulate late callbacks, including after login.
  const desktopAgent=await b.js('navigator.userAgent');
  await b.call('Network.setUserAgentOverride',{userAgent:'Mozilla/5.0 (Linux; Android 9; Test; wv) AppleWebKit/537.36 Version/4.0 Chrome/69.0.0.0 Mobile Safari/537.36'});
  await open(a,joinLink('bluff',bluff));await until(()=>b.js('document.querySelector(".s8")?.dataset.view==="home"'),'WebView等壳版本');
  const mark=version=>b.js('Object.defineProperty(window,"lycheeAndroidShellVersion",{value:'+JSON.stringify(version)+'});window.dispatchEvent(new Event("lychee:android-ready"));true');
  await mark('8.2.1');await tap('工具箱');await seen('日常工具');
  assert.ok(!(await b.js('[...document.querySelectorAll(".s8-tool")].some(x=>x.textContent==="你画我猜")')));
  await open(a,joinLink('bluff',bluff));await until(()=>b.js('document.querySelector(".s8")?.dataset.view==="home"'),'新壳首次回调前');
  await mark('8.2.3');await phase('finished');receipt.androidLateBridgeDeepLink=true;receipt.oldAndroidNoMenu=true;
  await b.call('Network.setUserAgentOverride',{userAgent:desktopAgent});
  await b.call('Network.clearBrowserCookies');await b.call('Page.navigate',{url:server.url+'/mobile/'+joinLink('timed',timed)});
  await until(()=>b.js('!!document.querySelector("input[name=username]")'),'旧账号密码登录');
  await b.js('document.querySelector("input[name=username]").value='+JSON.stringify(a.name)+';document.querySelector("input[name=password]").value='+JSON.stringify(a.password)+';document.querySelector(".garden-access form button").click()');
  await phase('finished');receipt.passwordLoginAndDeepLink=true;
  receipt.jsErrors=b.errors;assert.deepEqual(b.errors,[]);await writeFile(join(out,'验收.json'),JSON.stringify(receipt,null,2));console.log(JSON.stringify(receipt));
} catch(e){console.error('页面末次文字',await b.js('document.body.innerText.slice(-900)').catch(()=>''));throw e;}
finally{Date.now=wallTime;await b.close();await server?.close();}
