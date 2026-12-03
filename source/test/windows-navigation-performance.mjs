import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {copyFile,lstat,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {basename,dirname,join,resolve} from 'node:path';
import {performance} from 'node:perf_hooks';
import {createInterface} from 'node:readline';
import {setTimeout as sleep} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {listen} from '../server/index.mjs';
import {Browser,until} from './edge.mjs';

const [packagePath,evidencePath,flag]=process.argv.slice(2);
if(process.platform!=='win32'||!packagePath||!evidencePath||(flag&&flag!=='--baseline')){
  throw Error('Pass a local Windows candidate build directory and an evidence JSON path. Optional: --baseline');
}
const packageDir=resolve(packagePath),output=resolve(evidencePath),baseline=flag==='--baseline';
const probe=fileURLToPath(new URL('./resize-hwnd.py',import.meta.url));
const builtPage=await readFile(join(packageDir,'site','windows','workspace.html'),'utf8');
const version=builtPage.match(/data-client-build="([\d.]+)"/)?.[1];
assert.ok(version,'Expected a Windows candidate build marker');
const sharedClientSha256=createHash('sha256').update(await readFile(join(packageDir,'site','client','social-v8.js'))).digest('hex');
const scratch=await realpath(tmpdir()),temp=await mkdtemp(join(scratch,'lychee-navigation-'));
const delayMs=150;
await mkdir(dirname(output),{recursive:true});
const app=await listen({dataDir:join(temp,'data'),host:'127.0.0.1',webRoot:join(packageDir,'site')});
const report={baseline,delayMs,sharedClientSha256,runs:[],errors:[],external:[],refresh:[],pass:false};
let child,exit,client;
try{
  async function api(user,path,action){
    const response=await fetch(app.url+path,{method:action?'POST':'GET',headers:{origin:app.url,cookie:user.cookie||'','content-type':'application/json'},body:action?JSON.stringify(action):undefined});
    const parsed=await response.json();
    assert.equal(response.status,200,JSON.stringify(parsed));
    user.cookie=response.headers.getSetCookie()[0]?.split(';')[0]||user.cookie;
    return parsed;
  }
  const a={name:'秋梨'+randomUUID().slice(0,6)},b={name:'小桃'+randomUUID().slice(0,6)};
  for(const u of [a,b]){
    u.password=randomUUID();await api(u,'/api/v640/account',{mode:'register',name:u.name,password:u.password});
    const ws=await api(u,'/api/v640/workspace?client=windows-'+version);u.id=ws.account.id;
    for(const n of ws.notices.filter(x=>!x.read))await api(u,'/api/v640/workspace',{action:'read',noticeId:n.id});
  }
  const social=(u,action,data)=>api(u,'/api/v8/social?accountId='+u.id,{action,...data});
  await social(a,'friendRequest',{accountId:b.id});
  await social(b,'friendAccept',{accountId:a.id});
  const primary=(await social(b,'groupCreate',{name:'长记录群',friendIds:[a.id],clientId:randomUUID()})).id;
  const other=(await social(b,'groupCreate',{name:'旁边的群',friendIds:[a.id],clientId:randomUUID()})).id;
  const send=(groupId,body)=>social(b,'message',{groupId,body,clientId:randomUUID()});
  await send(other,'另外的会话');
  for(let n=1;n<=105;n++)await send(primary,'第'+n+'条消息，今天的荔枝很甜。');
  const exe=join(temp,'Lychee.exe'),tmp=join(temp,'tmp');
  await mkdir(tmp);
  await copyFile(join(packageDir,'Lychee.exe'),exe);
  const free=createServer();free.listen(0,'127.0.0.1');await once(free,'listening');const port=free.address().port;await new Promise(ok=>free.close(ok));
  const startup=performance.now();
  child=spawn('python',['-u',probe,exe,app.url,String(port)],{windowsHide:true,env:{...process.env,TEMP:tmp,TMP:tmp,WEBVIEW2_USER_DATA_FOLDER:join(temp,'profile')},stdio:['pipe','pipe','pipe']});
  exit=once(child,'exit');
  const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();
  child.stderr.on('data',chunk=>{report.errors.push(String(chunk));});
  const first=await lines.next();
  const host=JSON.parse(first.value);
  assert.ok(host.started&&host.privateDesktop!==host.inputDesktop);
  report.privateDesktop=true;
  const page=await until(async()=>(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(p=>p.type==='page'&&p.url===app.url+'/windows/workspace.html'),'WPF');
  client=new Browser();
  const socket=client.socket=new WebSocket(page.webSocketDebuggerUrl);
  await once(socket,'open');
  let delay=0,capture=null,holdGroup=false,heldGroup,heldGroupFinished=false;
  socket.onmessage=({data})=>{
    const m=JSON.parse(data), reply=client.pending.get(m.id);
    if(reply){client.pending.delete(m.id);clearTimeout(reply.timer);m.error?reply.fail(Error(m.error.message)):reply.resolve(m.result);return;}
    if(m.method==='Runtime.exceptionThrown')report.errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
    if(m.method==='Network.requestWillBeSent'){
      const u=new URL(m.params.request.url);
      if(['https:','http:'].includes(u.protocol)&&u.origin!==app.url)report.external.push(u.origin);
    }
    if(m.method==='Network.loadingFinished'&&heldGroup?.networkId===m.params.requestId)heldGroupFinished=true;
    if(m.method==='Fetch.requestPaused'){
      const {request,requestId,networkId}=m.params,u=new URL(request.url);
      const kind=request.method==='POST'?JSON.parse(request.postData||'{}').action:u.searchParams.get('view');
      if(capture)capture.push({kind,t:performance.now()});
      if(holdGroup&&kind==='group'&&u.searchParams.get('id')===primary){
        heldGroup={requestId,networkId};
        return;
      }
      sleep(delay).then(()=>client.call('Fetch.continueRequest',{requestId})).catch(e=>report.errors.push(e.message));
    }
  };
  for(const domain of ['Runtime','Page','Network'])await client.call(domain+'.enable');
  await client.call('Browser.getVersion').then(v=>report.browser=v.product);
  await client.call('Fetch.enable',{patterns:[{urlPattern:app.url+'/api/v8/social?*'}]});
  const js=expr=>client.js(expr);
  const qa='window.__wpfQA';
  await js(qa+"={native:[],logReplacements:0,sceneTimes:[]};chrome.webview.addEventListener('message',e=>"+qa+".native.push(e.data));true");
  await until(()=>js("!!document.querySelector('.garden-access input[name=username]')&&!document.querySelector('#lychee-launch')"),'登录页可实际操作');
  report.spawnToLoginMs=Math.round(performance.now()-startup);
  report.version=await js('document.body.dataset.clientBuild');
  assert.equal(report.version,version);
  assert.equal(await js('window.lycheeDesktopHost'),true);
  async function click(selector,name){
    const locator='[...document.querySelectorAll('+JSON.stringify(selector)+')].find(e=>e.offsetWidth&&!e.disabled&&(!'+JSON.stringify(name??'')+'||e.innerText.trim()==='+JSON.stringify(name??'')+'||e.getAttribute("aria-label")==='+JSON.stringify(name??'')+'))';
    const point=await until(()=>js('(async()=>{const e='+locator+';if(!e)return null;e.scrollIntoView({block:"nearest",behavior:"instant"});const a=e.getBoundingClientRect();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const b=e.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;return a.top===b.top&&a.left===b.left&&e.contains(document.elementFromPoint(x,y))?{x,y}:null})()'),name||selector);
    await client.call('Input.dispatchMouseEvent',{type:'mouseMoved',...point});
    for(const type of ['mousePressed','mouseReleased'])await client.call('Input.dispatchMouseEvent',{...point,type,button:'left',clickCount:1});
  }
  await js("document.querySelector('.garden-access input[name=username]').value="+JSON.stringify(a.name)+";document.querySelector('.garden-access input[name=password]').value="+JSON.stringify(a.password)+";true");
  await click('.garden-access button','登录');
  await until(()=>js("!!document.querySelector('.s8[data-view=home] [data-conversation]')"),'登录进荔圈');
  await js("chrome.webview.postMessage('notify:state');true");
  await until(()=>js(qa+".native.includes('notify:active')"),'WPF 窗口前台');
  report.viewport=await js('[innerWidth,innerHeight]');
  if(process.env.LYCHEE_DRAWING_ENTRY_PERF==='1'){
    const {measureDrawingEntry}=await import('./drawing-entry-performance.mjs');
    report.drawingEntry=await measureDrawingEntry(client,'长记录群');
  }
  const tabs=['工具箱','荔圈'];
  async function sample(selector,name,view){
    capture=[];
    await js(qa+'.transition=null;'+qa+'.watch='+JSON.stringify(view)+';document.addEventListener("click",()=>{const start=performance.now(),measure=()=>{if(document.querySelector(".s8")?.dataset.view==='+qa+'.watch){requestAnimationFrame(()=>{'+qa+'.transition=Math.round(performance.now()-start)})}else requestAnimationFrame(measure);};measure();},{once:true,capture:true});true');
    await click(selector,name);
    const ms=await until(()=>js(qa+'.transition || null'),'切页测量 '+view);
    const t=capture[0]?.t??0;
    const requests=capture.map(x=>({kind:x.kind,issuedMs:Math.round(x.t-t)}));
    capture=null;
    return {ms,requests};
  }
  for(const net of [0,delayMs]){
    delay=net;
    for(let repeat=0;repeat<3;repeat++){
      const tools=await sample('.s8-nav button',tabs[0],'tools');
      await sleep(net+80);
      const home=await sample('.s8-nav button',tabs[1],'home');
      await sleep(net+80);
      await send(primary,'补入未读 '+net+'-'+repeat);
      const chat=await sample('[data-conversation]','长记录群','group');
      assert.equal(await js("document.querySelectorAll('.s8-log article').length"),100);
      report.runs.push({delay:net,tools,home,chat});
      await sleep(2*net+120);
      if(repeat!==2||net!==delayMs){
        await click('.s8-nav button','荔圈');
        await until(()=>js("document.querySelector('.s8')?.dataset.view==='home'"),'回荔圈');
      }
    }
  }
  delay=0;
  await js(qa+".log=document.querySelector('.s8-log');"+qa+".area=document.querySelector('.s8-composer textarea');"+qa+".area.focus();"+qa+".area.value='正在写的草稿';"+qa+".area.dispatchEvent(new Event('input'));"+qa+".area.setSelectionRange(1,3);true");
  const scroll=await js("(()=>{const s=document.querySelector('.s8-scroll');s.scrollTop=180;return s.scrollTop})()");
  const oldUnread=await js("Number(document.querySelector('.s8-nav button[aria-label=荔圈] .s8-badge')?.textContent) || 0");
  await send(other,'旁边新消息但不改这边的画面');
  await until(()=>js("Number(document.querySelector('.s8-nav button[aria-label=荔圈] .s8-badge')?.textContent)>"+oldUnread),'旁边群未读变化');
  async function retained(which){
    return {which,...await js("({log:"+qa+".log===document.querySelector('.s8-log'),area:"+qa+".area===document.querySelector('.s8-composer textarea'),active:"+qa+".area===document.activeElement,draft:"+qa+".area.value,range:["+qa+".area.selectionStart,"+qa+".area.selectionEnd],scroll:document.querySelector('.s8-scroll').scrollTop})")};
  }
  report.refresh.push(await retained('another chat activity'));
  assert.equal(report.refresh[0].scroll,scroll);
  await send(primary,'正在编辑时本群新消息');
  await until(()=>js("document.querySelector('.s8-log')?.textContent.includes('正在编辑时本群新消息')"),'本群来信出现在画面');
  report.refresh.push(await retained('current chat activity'));
  assert.ok(report.refresh.every(x=>x.area&&x.active&&x.draft==='正在写的草稿'&&x.range.join()=== '1,3'));
  assert.equal(report.refresh[1].scroll,scroll);
  assert.equal(report.refresh[0].log,!baseline,'Unrelated unread changes should preserve the displayed chat log');

  await click('.s8-nav button','荔圈');
  await until(()=>js("document.querySelector('.s8')?.dataset.view==='home'"),'回荔圈');
  holdGroup=true;
  await click('[data-conversation]','长记录群');
  await until(()=>heldGroup,'等待被截住的长群请求');
  await click('.s8-nav button','工具箱');
  await until(()=>js("document.querySelector('.s8')?.dataset.view==='tools'"),'被挂起时仍能切页');
  holdGroup=false;
  await client.call('Fetch.continueRequest',{requestId:heldGroup.requestId});
  await until(()=>heldGroupFinished,'旧会话请求迟到');
  await js('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))');
  report.lateChatIgnored=await js("document.querySelector('.s8')?.dataset.view==='tools'&&!document.querySelector('.s8-composer')");
  assert.ok(report.lateChatIgnored);

  if(!baseline){
    const {runChatInteractions}=await import('./chat-interactions.mjs');
    report.chat=await runChatInteractions({app,a,b,primary,js,click,client,api,qa,output,delayRequests:ms=>delay=ms});
  }
  assert.deepEqual(report.external,[]);
  assert.deepEqual(report.errors,[]);
  report.pass=true;
}catch(error){
  report.error=error.message;
  throw error;
}finally{
  await writeFile(output,JSON.stringify(report,null,2));
  if(child){child.stdin.end('end\n');await exit;}
  client?.socket.close();
  await app.close();
  const actual=await realpath(temp);
  if(dirname(actual)!==scratch||!basename(actual).startsWith('lychee-navigation-')||(await lstat(temp)).isSymbolicLink()){
    throw Error('性能临时目录超出预期');
  }
  await rm(actual,{recursive:true,force:true,maxRetries:10,retryDelay:160});
}
console.log(JSON.stringify(report));
