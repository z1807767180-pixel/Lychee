import assert from 'node:assert/strict';
import {mkdir,mkdtemp,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {createServer} from 'node:net';
import {setTimeout as sleep} from 'node:timers/promises';
import {Browser,until} from './edge.mjs';
import {startDrawingTrial} from '../local-trial/drawing-trial.mjs';

const proof=resolve(process.argv[2]);await mkdir(proof,{recursive:true});
const trial=await startDrawingTrial({base:48660,data:await mkdtemp(join(proof,'qa-'))});
const tabs=[new Browser(),new Browser()], [garden,sender]=tabs;
const q=s=>'document.querySelector('+JSON.stringify(s)+')';
async function has(tab,expr){return until(()=>tab.js(expr),expr);}
async function click(tab,s){await has(tab,q(s)+'!=null');await tab.js(q(s)+'.click();true');}
async function send(tab,form,body){
  await has(tab,q(form+' textarea')+'!=null');
  await tab.js('(()=>{const f='+q(form)+',t=f.querySelector("textarea");t.value='+JSON.stringify(body)+';t.dispatchEvent(new Event("input",{bubbles:true}));f.requestSubmit();return true})()');
}
const checks=[];
const native=process.argv.includes('--windows-exe');
let nativeProcess,nativeExit;
async function openNative(tab){
  const exe=resolve(process.argv[process.argv.indexOf('--windows-exe')+1]);
  const reserve=createServer();reserve.listen(0,'127.0.0.1');await once(reserve,'listening');
  const port=reserve.address().port;await new Promise(done=>reserve.close(done));
  const tmp=await mkdtemp(join(proof,'host-'));
  nativeProcess=spawn('python',['-u',fileURLToPath(new URL('./resize-hwnd.py',import.meta.url)),exe,trial.url,String(port)],{windowsHide:true,env:{...process.env,TEMP:tmp,TMP:tmp},stdio:['pipe','pipe','inherit']});
  nativeExit=once(nativeProcess,'exit');
  const lines=createInterface({input:nativeProcess.stdout})[Symbol.asyncIterator]();
  const first=JSON.parse((await lines.next()).value);assert.notEqual(first.privateDesktop,first.inputDesktop);
  const page=await until(async()=>(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(p=>p.url===trial.url+'/windows/workspace.html'),'Windows 本机页面');
  const socket=tab.socket=new WebSocket(page.webSocketDebuggerUrl);await once(socket,'open');
  socket.onmessage=({data})=>{
    const m=JSON.parse(data),p=tab.pending.get(m.id);
    if(p){tab.pending.delete(m.id);clearTimeout(p.timer);m.error?p.fail(Error(m.error.message)):p.resolve(m.result);}
    if(m.method==='Runtime.exceptionThrown')tab.errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
  };
  await tab.call('Runtime.enable');await tab.call('Page.enable');
  assert.equal(await tab.js('window.lycheeDesktopHost'),true);
}
try{
  const res=await fetch(trial.url+'/api/v8/social?accountId='+trial.roles[0].id,{method:'POST',headers:{origin:trial.url,'content-type':'application/json'},body:JSON.stringify({action:'groupCreate',name:'周末小聚',friendIds:[trial.roles[1].id],clientId:crypto.randomUUID()})});
  assert.equal(res.status,200);const group=(await res.json()).id;
  await Promise.all(tabs.map(async(b,i)=>{
    if(native&&i===0)await openNative(b);
    else{
      await b.open();await b.size(i?390:1060,i?844:740,!!i);
      await b.js('location.replace('+JSON.stringify(trial.gateways[i]+'/mobile/')+')');
    }
    if(native&&i===0)await until(()=>b.js('(()=>{const read=[...document.querySelectorAll("button")].find(x=>x.textContent==="标为已读");if(read)read.click();return !!document.querySelector(".s8-card")})()'),'已读测试账号本端公告');
    await has(b,q('.s8-card')+'&&!'+q('#lychee-launch'));
  }));
  await click(garden,'.s8-nav [aria-label="荔枝园"]');
  await has(garden,q('.s8[data-view="garden"] .s8-inbox-trigger')+'!=null');
  const originalUrl=await garden.js('location.href');
  const entryOnly=process.argv.includes('--entry-only');
  for(const [kind,label,answer] of [['dm','周末一起去果园吗？','好呀，我带把伞。'],['group','大家三点在南门见。','收到，我会准时到。']]){
    const from=kind==='dm'?trial.roles[0].id:group;
    if(kind==='group')await click(sender,'.s8-back');
    await click(sender,'[data-conversation="'+from+'"]');
    await send(sender,'.s8-composer',label);
    let badge=false;
    for(let i=0;i<32&&!badge;i++){
      badge=await garden.js('!'+q('.s8-inbox-trigger .s8-badge')+'.hidden&&'+q('.s8-alert')+'.textContent.includes('+JSON.stringify(kind==='dm'?'发来新消息':'有新群消息')+')');
      if(!badge)await sleep(500);
    }
    assert.equal(badge,true,'未读角标');
    if(kind==='dm'){
      await click(garden,'.s8-inbox-trigger');
    }else{
      await click(garden,'.s8-alert button:first-child');
    }
    await has(garden,q('.s8-quick-content')+'?.textContent.includes('+JSON.stringify(label)+')');
    if(entryOnly){
      assert.equal(await garden.js(q('.s8')+'.dataset.view'),'garden');
      await writeFile(join(proof,'未读直达.png'),Buffer.from((await garden.call('Page.captureScreenshot',{format:'png'})).data,'base64'));
      checks.push({kind,received:label,oneClick:true,route:'garden'});
      break;
    }
    await send(garden,'.s8-quick-inbox form',answer);
    await has(sender,q('.s8-log')+'?.textContent.includes('+JSON.stringify(answer)+')');
    await has(garden,q('.s8-quick-content')+'?.textContent.includes('+JSON.stringify(answer)+')');
    assert.equal(await garden.js('location.href'),originalUrl);
    assert.equal(await garden.js(q('.s8')+'.dataset.view'),'garden');
    await writeFile(join(proof,kind+'-荔枝园快捷回复.png'),Buffer.from((await garden.call('Page.captureScreenshot',{format:'png'})).data,'base64'));
    await click(garden,'.s8-quick-inbox header button:last-child');
    assert.equal(await garden.js(q('.s8')+'.dataset.view'),'garden');
    checks.push({kind,received:label,peerReceivedReply:answer,badge:true,route:'garden',sameUrl:true});
  }
  assert.deepEqual(tabs.flatMap(t=>t.errors),[]);
  await writeFile(join(proof,'快捷消息验收.json'),JSON.stringify({pass:true,desktop:native?'Windows 8.2.8 本机候选 WPF WebView2':'1060×740 Edge',viewport:await garden.js('[innerWidth,innerHeight]'),peer:'390×844 Edge',checks},null,2));
}finally{
  if(native){garden.socket?.close();if(nativeProcess){nativeProcess.stdin.end('end\n');await nativeExit;}await sender.close();}
  else await Promise.all(tabs.map(t=>t.close()));
  await trial.stop();
}
