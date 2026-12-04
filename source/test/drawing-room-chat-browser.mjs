import assert from 'node:assert/strict';
import {mkdir,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {Browser,until} from './browser.mjs';
import {startDrawingTrial} from '../local-trial/drawing-trial.mjs';

const out=resolve(process.argv[2]),data=await mkdtemp(join(tmpdir(),'lychee-room-chat-'));
const trial=await startDrawingTrial({base:48556,data}),clients=[new Browser(),new Browser()];
const report={screens:[],games:[]};await mkdir(out,{recursive:true});
async function api(seat,p,view){
  const url=trial.gateways[seat]+'/api/v8/social?'+new URLSearchParams({accountId:trial.roles[seat].id,...view});
  const response=await fetch(url,{method:p?'POST':'GET',headers:{origin:trial.gateways[seat],'content-type':'application/json'},body:p&&JSON.stringify(p)});const result=await response.json();
  assert.equal(response.status,200,JSON.stringify(result));return result;
}
const state=(seat,id)=>api(seat,null,{view:'drawRoom',id});
const play=async(seat,id,op,extra)=>api(seat,{action:'drawPlay',id,op,serial:(await state(seat,id)).serial,...extra});
async function touch(b,sel){
  const pt=await until(()=>b.js('(()=>{const e=document.querySelector('+JSON.stringify(sel)+');if(!e||e.disabled)return false;e.scrollIntoView({block:"center",behavior:"instant"});const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return e.contains(document.elementFromPoint(x,y))&&{x,y}})()'),sel);
  await b.call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pt]});await b.call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
}
async function screenshot(b,name){const shot=await b.call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(join(out,name+'.png'),Buffer.from(shot.data,'base64'));report.screens.push(name);}
async function say(i,text){
  const b=clients[i];await touch(b,'.dg-chat input');await b.call('Input.insertText',{text});await touch(b,'.dg-chat form button');
  await until(()=>clients[1-i].js('document.querySelector(".dg-chat ol")?.textContent.includes('+JSON.stringify(text)+')'),'另一位看到 '+text);
}
try{
  for(const [i,b] of clients.entries()){await b.open();await b.size(i===0?390:320,i===0?844:620,true);await b.call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});}
  for(const mode of ['timed','relay','bluff']){
    const {id}=await api(0,{action:'drawCreate',mode,key:randomUUID()});for(const seat of [1,2])await api(seat,{action:'drawJoin',id});
    for(const [i,b] of clients.entries()){
      await b.call('Page.navigate',{url:trial.gateways[i]+'/mobile/?drawing=room&mode='+mode+'&room='+id});
      await until(()=>b.js('[...document.querySelectorAll("button")].find(e=>e.textContent==="标为已读")?.click();!!document.querySelector(".dg-stage")&&!document.querySelector("#lychee-launch")?.getClientRects().length'),'实际页面');
    }
    await play(0,id,'start');
    if(mode!=='relay'){
      await until(()=>clients[0].js('document.querySelectorAll(".dg-word").length===3'),'画手三档');
      assert.deepEqual(await clients[0].js('[...document.querySelectorAll(".dg-word")].map(e=>e.dataset.tier)'),['简单','标准','困难']);
      assert.equal(await clients[1].js('document.querySelectorAll(".dg-word").length'),0);
      if(mode==='timed')await screenshot(clients[0],'三档各一题');
      await touch(clients[0],'.dg-word[data-tier="标准"]');
    }
    for(const b of clients)await touch(b,'.dg-chat summary');
    await say(0,mode+'：我先画个轮廓');await say(1,mode+'：看到了');
    await screenshot(clients[1],mode+'-房内双向聊天');
    const s=await state(1,id);assert.equal(s.chat.length,2);assert.equal(s.guess,undefined);assert.equal(s.fake,undefined);assert.equal(s.ready||false,false);
    if(mode==='timed'){
      const [sender,receiver]=clients;
      await touch(receiver,'.dg-chat summary');
      await touch(receiver,'.dp-form input');
      await receiver.call('Input.insertText',{text:'草稿'});
      await receiver.js(`window.chatMeasurements={};window.paper=document.querySelector("canvas");window.guessBox=document.activeElement;
        new MutationObserver(()=>{const node=document.querySelector(".dg-chat-preview:not([hidden])");if(!node?.getClientRects().length)return;
          const entries=[...node.children].map(c=>c.textContent.split("：").at(-1));
          requestAnimationFrame(()=>{for(const word of entries)if(!window.chatMeasurements[word])window.chatMeasurements[word]=Date.now();});
        }).observe(document.querySelector(".dp-screen"),{subtree:true,childList:true,attributes:true});true`);
      await sender.js(`window.sendStamps={};document.querySelector(".dg-chat form").addEventListener("submit",()=>{const t=document.querySelector(".dg-chat input").value;window.sendStamps[t]=Date.now();},true);true`);
      await touch(sender,'.dg-chat input');
      const messages=['快发一','快发二','快发三'];
      for(const word of messages){
        await sender.call('Input.insertText',{text:word});
        await sender.call('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
        await sender.call('Input.dispatchKeyEvent',{type:'char',text:'\r',key:'Enter',windowsVirtualKeyCode:13});
        await sender.call('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
      }
      await until(()=>receiver.js('Object.keys(window.chatMeasurements).length>=3'),'三条消息到达屏幕');
      const sent=await sender.js('window.sendStamps'),received=await receiver.js('window.chatMeasurements');
      report.receiveMs=messages.map(w=>received[w]-sent[w]);assert.ok(report.receiveMs.every(n=>Number.isFinite(n)&&n>=0));
      assert.ok(await receiver.js('window.paper===document.querySelector("canvas") && window.guessBox===document.activeElement && window.guessBox.value==="草稿"'));
      assert.equal((await state(1,id)).guess,undefined);report.chatPreservedCanvasFocus=true;
      await touch(sender,'.dg-chat summary');
    }else for(const b of clients)await touch(b,'.dg-chat summary');
    if(mode==='timed'){
      const answer=(await state(0,id)).answer;
      await play(1,id,'guess',{text:answer});await play(2,id,'guess',{text:answer});
      await until(()=>clients[1].js('document.querySelector(".dg-round-scores")?.textContent.includes("第 1 位猜中")'),'限时计分解释');
      await screenshot(clients[1],'限时猜画-结分');assert.deepEqual((await state(0,id)).players.map(p=>p.score),[0,5,4]);
    }
    if(mode==='bluff'){
      const answer=(await state(0,id)).answer;
      await play(0,id,'submit',{board:[['#31342c',7,20,20,24,26]]});
      await play(1,id,'fake',{text:'云端小剧场'});await play(2,id,'fake',{text:'周五看电影'});
      const options=(await state(1,id)).options;await play(1,id,'vote',{option:options.find(o=>o.name===answer).id});await play(2,id,'vote',{option:options.find(o=>o.name==='云端小剧场').id});
      await until(()=>clients[1].js('document.querySelector(".dg-round-scores")?.textContent.includes("真名 +2")'),'真假画名计分解释');await screenshot(clients[1],'真假画名-结分');assert.deepEqual((await state(0,id)).players.map(p=>p.score),[0,3,0]);
    }
    assert.ok(await clients[1].js('document.documentElement.scrollWidth<=innerWidth'));report.games.push(mode);
  }
  for(const b of clients)assert.deepEqual(b.errors,[]);report.pass=true;
  await writeFile(join(out,'多人试玩.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}catch(e){for(const b of clients)if(b.socket)console.error(await b.js('document.body.innerText.slice(-650)').catch(()=>''));throw e;}
finally{await Promise.all(clients.map(b=>b.close()));await trial.stop();await rm(data,{recursive:true,force:true});}