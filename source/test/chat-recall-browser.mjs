import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir, mkdtemp, writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {Browser,until} from './edge.mjs';
import {startDrawingTrial} from '../local-trial/drawing-trial.mjs';

const proof=resolve(process.argv[2]);
await mkdir(proof,{recursive:true});
const trial=await startDrawingTrial({base:48632,data:await mkdtemp(join(proof,'isolated-'))});
const tabs=[new Browser(),new Browser()];
const check=[];
const api=async(i,action,params)=>{
  const query=new URLSearchParams({accountId:trial.roles[i].id,...(action?{}:params)});
  const r=await fetch(trial.gateways[i]+'/api/v8/social?'+query,{method:action?'POST':'GET',headers:{origin:trial.gateways[i],'content-type':'application/json'},body:action&&JSON.stringify({action,...params})||undefined});
  const j=await r.json();assert.equal(r.status,200,JSON.stringify(j));return j;
};
const shot=async(tab,name)=>writeFile(join(proof,name+'.png'),Buffer.from((await tab.call('Page.captureScreenshot',{format:'png'})).data,'base64'));
const visible=(tab,expr)=>until(()=>tab.js(expr),expr.slice(0,100));
const original='我们三点在南门见。';
try{
  const group=(await api(0,'groupCreate',{name:'周末逛市集',friendIds:[trial.roles[1].id],clientId:randomUUID()})).id;
  await Promise.all(tabs.map(async(b,i)=>{await b.open();await b.size(390,844,true);await b.js('location.replace('+JSON.stringify(trial.gateways[i]+'/mobile/')+')');await visible(b,'!!document.querySelector(".s8-card")&&!document.querySelector("#lychee-launch")');}));
  for(const view of ['group','dm']){
    const peer=i=>view==='group'?group:trial.roles[1-i].id;
    const scope=i=>view==='group'?{groupId:group}:{friendId:peer(i)};
    for(const [i,body] of [[1,'这个周末一起去市集吗？'],[0,'好呀，我把集合时间发过来。'],[0,original],[1,'我带上相机。'],[0,'到时候见！']])await api(i,'message',{...scope(i),body,clientId:randomUUID()});
    await Promise.all(tabs.map(async(b,i)=>{
      if(view==='dm'){await b.js('document.querySelector(".s8-back").click();true');}
      const find='document.querySelector(\'[data-conversation="'+peer(i)+'"]\')';
      await visible(b,'!!'+find);
      await b.js(find+'.click();true');
      await visible(b,'!!document.querySelector(".s8-composer textarea")&&document.querySelector(".s8-log").textContent.includes("到时候见！")');
    }));
    const read=()=>api(1,null,{view,id:peer(1)});
    const before=await read();
    const target=before.messages.find(m=>m.body===original);
    const ids=before.messages.map(m=>[m.id,m.seq,m.created]);
    await shot(tabs[0],view+'-撤回前');
    await tabs[0].js('document.querySelector(\'[data-message="'+target.id+'"]\').dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,clientX:190,clientY:380}));true');
    await visible(tabs[0],'[...document.querySelectorAll(".s8-message-menu button")].some(el=>el.textContent==="撤回")');
    await tabs[0].js('[...document.querySelectorAll(".s8-message-menu button")].find(el=>el.textContent==="撤回").click();true');
    const note='document.querySelector(\'.s8-recall-note[data-message="'+target.id+'"]\')';
    await Promise.all(tabs.map((b,i)=>visible(b,note+'?.textContent.includes('+JSON.stringify((i?'青禾':'你')+'撤回了一条消息')+')')));
    assert.equal(await tabs[0].js('!!'+note+'.querySelector("button")'),true);
    assert.equal(await tabs[1].js('!!'+note+'.querySelector("button,img,.s8-avatar")'),false);
    await Promise.all(tabs.map((b,i)=>shot(b,view+(i?'-好友看到':'-自己看到'))));
    await tabs[0].js('(()=>{const t=document.querySelector(".s8-composer textarea");t.value="先留着这句草稿";t.dispatchEvent(new Event("input"));'+note+'.querySelector("button").click();return true;})()');
    assert.equal(await tabs[0].js('document.querySelector(".s8-composer textarea").value'),'先留着这句草稿\n'+original);
    const after=await read();assert.deepEqual(after.messages.map(m=>[m.id,m.seq,m.created]),ids);assert.equal(after.through,before.through);
    assert(!JSON.stringify(after).includes(original));const home=await api(1,null,{view:'home'});
    const entry=(view==='group'?home.groups:home.friends).find(e=>e.id===peer(1));assert.equal(entry.unread,0);assert.equal(entry.lastMessage.body,'到时候见！');
    check.push({view,count:ids.length,sequenceAndTimePreserved:true,peerUnread:entry.unread,lastMessage:entry.lastMessage.body,privateOriginal:true,appendedToDraftWithoutSend:true});
  }
  await writeFile(join(proof,'撤回验收.json'),JSON.stringify({pass:true,viewport:'390×844 Edge',checks:check},null,2));
}finally{await Promise.all(tabs.map(b=>b.close()));await trial.stop();}
