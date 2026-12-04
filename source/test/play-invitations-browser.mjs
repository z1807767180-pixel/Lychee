import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {listen} from '../server/index.mjs';
import {Browser,until} from './browser.mjs';

// Register isolated accounts using the normal account API. All invitations and replies
// below are made by touching the same social interface used by a phone browser.
const [site,out]=process.argv.slice(2);
if(!site||!out)throw Error('需要已构建的网站目录和截图输出目录');
const dataDir=await mkdtemp(join(tmpdir(),'lychee-invite-ui-'));
await mkdir(out,{recursive:true});
const server=await listen({storage:'sqlite',dataDir,webRoot:resolve(site),legacyDir:fileURLToPath(new URL('../legacy/',import.meta.url))});
const a=new Browser(),b=new Browser(),summary={viewport:[390,320],cases:[],screens:[]},copiedLinks=new Map();
let step='';
function mark(label){step=label;console.log(label);}
async function api(u,path,body){
  const res=await fetch(server.url+path,{method:body?'POST':'GET',headers:{origin:server.url,cookie:u.cookie||'','content-type':'application/json'},body:body&&JSON.stringify(body)});
  const j=await res.json();assert.equal(res.status,200,j.error);
  const c=res.headers.getSetCookie().find(x=>x.startsWith('__Host-lychee-account='));if(c)u.cookie=c.split(';')[0];return j;
}
const read=(u,view,fields)=>api(u,'/api/v8/social?'+new URLSearchParams({accountId:u.id,view,...fields}));
const act=(u,action,fields)=>api(u,'/api/v8/social?accountId='+u.id,{action,...fields});
async function make(name){const u={name};await api(u,'/api/v640/account',{mode:'register',name,password:randomUUID()});u.id=(await api(u,'/api/v640/workspace')).account.id;return u;}
async function link(u,v){await act(u,'friendRequest',{accountId:v.id});await act(v,'friendAccept',{accountId:u.id});}
async function home(browser,u){
  const [name,value]=u.cookie.split('=');await browser.call('Network.setCookie',{name,value,url:server.url,path:'/',httpOnly:true,secure:true});
  await browser.call('Page.navigate',{url:server.url+'/mobile/'});
  await until(()=>browser.js('[...document.querySelectorAll("button")].find(x=>x.textContent==="标为已读")?.click();!!document.querySelector(".s8-thread-list")'),'荔圈首页');
}
async function touch(browser,expr){
  const xy=await until(()=>browser.js('(()=>{const e='+expr+';if(!e||e.disabled)return false;e.scrollIntoView({block:"center",behavior:"instant"});const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return e.contains(document.elementFromPoint(x,y))?{x,y}:false})()'),expr);
  await browser.call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[xy]});await browser.call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
}
const selector=(browser,s)=>touch(browser,'document.querySelector('+JSON.stringify(s)+')');
const label=(browser,s)=>touch(browser,'[...document.querySelectorAll("button")].find(x=>x.textContent.trim()==='+JSON.stringify(s)+'||x.getAttribute("aria-label")==='+JSON.stringify(s)+')');
const see=(browser,s)=>until(()=>browser.js('document.body.innerText.includes('+JSON.stringify(s)+')'),s);
async function shot(browser,file){
  await new Promise(r=>setTimeout(r,120));
  assert.ok(await browser.js('document.documentElement.scrollWidth<=innerWidth+1'),'宽度溢出 '+file);
  const image=await browser.call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await writeFile(join(out,file+'.png'),Buffer.from(image.data,'base64'));summary.screens.push(file+'.png');
}
async function search(browser,text){await browser.js('(()=>{const e=document.querySelector(".pg-invite-search");e.value='+JSON.stringify(text)+';e.dispatchEvent(new Event("input",{bubbles:true}));})()');}
async function enterTool(browser,u,title){await home(browser,u);await label(browser,'工具箱');await label(browser,title);}
async function openDm(browser,u,friend){await home(browser,u);await selector(browser,'[data-conversation="'+friend.id+'"]');}
async function inbox(browser,u,friend,text){
  await openDm(browser,u,friend);await see(browser,text);
  return '[...document.querySelectorAll(".s8-msg")].filter(m=>m.textContent.includes('+JSON.stringify(text)+')).at(-1).querySelector("button.pg-invite-message")';
}
try{
  const [host,guest,extra,lone]=await Promise.all(['青禾','阿宁','小满','新园友'].map(make));
  await link(host,guest);await link(host,extra);
  await Promise.all([a.open(),b.open()]);
  for(const [browser,width] of [[a,390],[b,320]]){await browser.size(width,width===390?844:720,true);await browser.call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:3});}
  mark('没有好友时');
  await enterTool(a,lone,'头脑王者');await selector(a,'.pg-open-invite');await see(a,'还没有好友可邀请');await shot(a,'00-暂无好友');await label(a,'关闭');
  const names={timed:'限时猜画',relay:'传画接龙',bluff:'真假画名',quiz:'头脑王者',gomoku:'五子棋',soup:'海龟汤',riddles:'脑筋急转弯'};
  for(const [mode,title] of Object.entries(names)){
    mark(title+' · 从工具箱发邀请');
    const draw=['timed','relay','bluff'].includes(mode);
    await enterTool(a,host,draw?'你画我猜':title);
    if(draw){
      await touch(a,'document.querySelectorAll(".dp-poster")['+['timed','relay','bluff'].indexOf(mode)+']');
      await label(a,'开个房间');await see(a,'复制邀请链接');
      // Capture the clipboard payload without overwriting the user's system clipboard.
      await a.js('Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async url=>{window.copiedRoomLink=url;}}})');
      await label(a,'复制邀请链接');
      const shared=new URL(await until(()=>a.js('window.copiedRoomLink'),'邀请链接'));
      assert.equal(shared.searchParams.get('mode'),mode);assert.equal(shared.searchParams.get('drawing'),'room');copiedLinks.set(mode,shared);
      if(mode==='timed')await shot(a,mode+'-房主空位');
      await selector(a,'.pg-empty-seat');
    }else await selector(a,'.pg-open-invite');
    await until(()=>a.js('document.querySelectorAll(".pg-invite-friend").length===2'),'所有好友');
    await shot(a,mode+'-全部好友');
    await search(a,'不存在的园友');await see(a,'没有找到这位好友');
    await search(a,'宁');assert.equal(await a.js('document.querySelectorAll(".pg-invite-friend").length'),1);
    await selector(a,'.pg-invite-friend');await see(a,draw?'已发给阿宁':'等待好友接受邀请');
    if(draw){
      await shot(a,mode+'-邀请已送达');await label(a,'关闭');await selector(a,'.pg-empty-seat');
      await see(a,'已邀请');await label(a,'关闭');
    }
    const id=draw?(await read(host,'drawLobby',{mode})).rooms[0].id:(await read(host,'playLobby',{game:mode})).matches[0].id;
    if(draw)assert.equal(copiedLinks.get(mode).searchParams.get('room'),id);
    mark(title+' · 从好友最近私聊收件，手动接受');
    const card=await inbox(b,guest,host,'【一起玩】'+title);await shot(b,mode+'-私聊邀请');await touch(b,card);
    if(draw){
      await see(b,'加入房间');assert.equal((await read(guest,'drawRoom',{id})).players.length,1);
      await shot(b,mode+'-收件人确认');await label(b,'加入房间');await see(b,'退出房间');
      const s=await read(guest,'drawRoom',{id});assert.ok(s.member);assert.deepEqual(s.players.map(p=>p.id),[host.id,guest.id]);
      await until(()=>a.js('document.querySelector(".dg-seats")?.innerText.includes("阿宁")'),'房主看到好友入席');
    }else{
      await see(b,'接受邀请');assert.equal((await read(guest,'playMatch',{id})).status,'pending');
      await shot(b,mode+'-收件人确认');await label(b,'接受邀请');
      for(const browser of [a,b])await until(()=>browser.js('document.querySelector(".s8-direct-tool")?.dataset.dest==='+JSON.stringify(mode)),'双方进入正式组件');
      for(const u of [host,guest]){const match=await read(u,'playMatch',{id});assert.equal(match.status,'active');assert.equal(match.id,id);assert.equal(match.guest,guest.id);}
      // Wait for the game component to finish mounting before recording the accepted view.
      await until(()=>b.js('document.querySelector(".s8-direct-tool")?.innerText.trim().length>12'),'游戏内页');
    }
    await shot(b,mode+'-双方同房');summary.cases.push({mode,title,room:id,sender:host.name,recipient:guest.name,acceptRequired:true,bothJoined:true});
  }
  mark('普通房员邀请自己的好友，转发链接不授予席位');
  const id=summary.cases.find(x=>x.mode==='timed').room;
  await link(guest,lone);
  await home(a,lone);
  await a.call('Page.navigate',{url:copiedLinks.get('timed').href});
  await see(a,'房间不存在或不可见');await see(a,'这份房间邀请已不可用');
  const readsBefore=a.urls.filter(url=>url.includes('view=drawRoom')&&url.includes(id)).length;
  await new Promise(r=>setTimeout(r,1450));
  assert.equal(a.urls.filter(url=>url.includes('view=drawRoom')&&url.includes(id)).length,readsBefore,'失效邀请应停止房间轮询');
  await shot(a,'失效邀请-可返回大厅');
  const oldCard=await inbox(b,guest,host,'【一起玩】限时猜画');await touch(b,oldCard);
  await selector(b,'.pg-empty-seat');await until(()=>b.js('document.querySelectorAll(".pg-invite-friend").length===2'),'普通房员的好友');
  await search(b,lone.name);await selector(b,'.pg-invite-friend');await see(b,'已发给新园友');await label(b,'关闭');
  const named=await inbox(a,lone,guest,'【一起玩】限时猜画');await touch(a,named);await see(a,'加入房间');
  assert.equal((await read(lone,'drawRoom',{id})).member,false);
  await label(a,'加入房间');await see(a,'退出房间');
  assert.equal((await read(host,'drawRoom',{id})).players.length,3);
  await shot(a,'普通成员好友-接受后同房');
  summary.memberInvitation={room:id,host:host.name,seatedSender:guest.name,namedRecipient:lone.name,hostAndRecipientFriends:false,rawLinkBeforeInvitation:'不可见',beforeAccept:'未入席',afterAccept:3};
  assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
  await writeFile(join(out,'逐模式实测.json'),JSON.stringify(summary,null,2));
}catch(e){
  for(const [key,br] of [['A',a],['B',b]]){if(br.socket){console.error(key,(await br.js('document.body.innerText')).slice(-1200));await shot(br,'调试-'+key).catch(()=>{});}}
  throw Error(step+'：'+e.message,{cause:e});
}finally{await Promise.allSettled([a.close(),b.close()]);await server.close();await rm(dataDir,{recursive:true,force:true});}
