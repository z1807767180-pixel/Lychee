import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {mkdir,mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {extname,join,relative,resolve} from 'node:path';
import {createInterface} from 'node:readline';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {createApp} from '../server/index.mjs';
import {Browser} from './edge.mjs';

const [buildDir,runnerDir,evidenceDir]=process.argv.slice(2);
if(!buildDir||!runnerDir||!evidenceDir)throw Error('Usage: node windows-runner-demo-native.mjs <desktop build> <runner site> <evidence>');
const build=resolve(buildDir), runner=resolve(runnerDir), proof=resolve(evidenceDir);
const {version}=JSON.parse(await readFile(join(build,'stable.json'),'utf8'));
const prefix='/mobile/lychee-run/';
const label='荔枝酷跑 · Demo 版';
const serverHits=[],browserResponses=[],errors=[];
const testDir=await mkdtemp(join(tmpdir(),'lychee-wpf-demo-'));
await mkdir(proof,{recursive:true});
const app=await createApp({dataDir:join(testDir,'accounts'),webRoot:join(build,'site')});
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2',
  '.mp3':'audio/mpeg','.wav':'audio/wav','.glb':'model/gltf-binary','.json':'application/json'};
const server=createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,origin), path=url.pathname;
    if(path.startsWith(prefix)){
      serverHits.push([req.method,path]);
      const target=resolve(runner,decodeURIComponent(path.slice(prefix.length))||'index.html');
      if(relative(runner,target).startsWith('..'))return res.writeHead(404).end();
      if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
      const bytes=await readFile(target);
      return res.writeHead(200,{'Content-Type':types[extname(target)]||'application/octet-stream',
        'Content-Length':bytes.length,'Cache-Control':'no-store'}).end(req.method==='HEAD'?undefined:bytes);
    }
    if(path==='/mobile/lychee-run-sibling/probe.html'){
      serverHits.push([req.method,path]);
      return res.writeHead(200,{'Content-Type':'text/html'}).end('<title>not an allowed asset</title>');
    }
    const pieces=[];
    for await(const part of req)pieces.push(part);
    const response=await app.handle(new Request(url,{method:req.method,headers:req.headers,
      body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(pieces)}));
    const headers=Object.fromEntries(response.headers);
    if(response.headers.has('set-cookie'))headers['set-cookie']=response.headers.getSetCookie();
    res.writeHead(response.status,headers).end(Buffer.from(await response.arrayBuffer()));
  }catch(error){
    if(error.code==='ENOENT')return res.writeHead(404).end();
    errors.push(error.message);
    res.writeHead(500).end();
  }
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port;
const debug=createServer();
debug.listen(0,'127.0.0.1');
await once(debug,'listening');
const port=debug.address().port;
await new Promise(done=>debug.close(done));
const report={pass:false,exe:build,runnerSource:runner};
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
report.exeSha256=digest(await readFile(join(build,'Lychee.exe')));
report.runnerIndexSha256=digest(await readFile(join(runner,'index.html')));
report.runnerIconSha256=digest(await readFile(join(runner,'icon.webp')));
const host=spawn(process.env.LYCHEE_QA_PYTHON||'python',['-u',
  fileURLToPath(new URL('./resize-hwnd.py',import.meta.url)),join(build,'Lychee.exe'),origin,String(port)],{
  windowsHide:true,env:{...process.env,LYCHEE_NATIVE_WEBGL_QA:'1'},stdio:['pipe','pipe','pipe']
});
const ended=once(host,'exit');
const lines=createInterface({input:host.stdout})[Symbol.asyncIterator]();
let hostError='';
host.stderr.on('data',value=>hostError+=value);
const browser=new Browser();

async function wait(fn,description,ms=44000){
  const stop=Date.now()+ms;
  let detail='';
  while(Date.now()<stop){
    try{const result=await fn();if(result)return result;}catch(error){detail=error.message;}
    await delay(105);
  }
  throw Error(description+' '+detail+' '+hostError);
}
async function click(query,description,inside=false){
  const point=await wait(()=>browser.js(`(()=>{
    const frame=${inside?"document.querySelector('.s8-runner-frame')":"null"};
    const doc=frame?.contentDocument||document, b=(${query})(doc);
    if(!b||!b.offsetWidth||b.disabled||b.hidden)return;
    b.scrollIntoView({block:'nearest'});
    const box=b.getBoundingClientRect(), parent=frame?.getBoundingClientRect();
    return {x:box.left+box.width/2+(parent?.left||0),y:box.top+box.height/2+(parent?.top||0)};
  })()`),description);
  for(const type of ['mousePressed','mouseReleased'])await browser.call('Input.dispatchMouseEvent',{
    type,...point,button:'left',clickCount:1
  });
}
const byName=value=>`doc=>[...doc.querySelectorAll('button')].find(x=>x.offsetWidth&&
  (x.textContent.trim()===${JSON.stringify(value)}||x.getAttribute('aria-label')===${JSON.stringify(value)}))`;
async function shot(filename){
  const data=await browser.call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await writeFile(join(proof,filename),Buffer.from(data.data,'base64'));
}
try{
  const line=await lines.next();
  const native=JSON.parse(line.value);
  assert(native.started&&native.privateDesktop!==native.inputDesktop);
  report.privateDesktop=true;
  const target=await wait(async()=>{
    const pages=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();
    return pages.find(page=>page.type==='page'&&page.url.startsWith(origin));
  },'WPF WebView2 appeared');
  const socket=browser.socket=new WebSocket(target.webSocketDebuggerUrl);
  await once(socket,'open');
  socket.onmessage=({data})=>{
    const value=JSON.parse(data), p=browser.pending.get(value.id);
    if(p){browser.pending.delete(value.id);clearTimeout(p.timer);
      value.error?p.fail(Error(value.error.message)):p.resolve(value.result);}
    if(value.method==='Network.responseReceived')browserResponses.push([value.params.response.status,value.params.response.url]);
    if(value.method==='Runtime.exceptionThrown')errors.push(value.params.exceptionDetails.exception?.description||value.params.exceptionDetails.text);
  };
  for(const name of ['Page','Runtime','Network'])await browser.call(name+'.enable');
  const loginName='桌面游戏验收', password='QA-'+randomUUID();
  const account=await fetch(origin+'/api/v640/account',{method:'POST',
    headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({
      mode:'register',name:loginName,password
    })});
  assert.equal(account.status,200);
  const cookies=account.headers.getSetCookie();
  assert(cookies.length>0);
  const session={Cookie:cookies.map(line=>line.split(';')[0]).join('; '),origin};
  const view=await fetch(origin+'/api/v640/workspace?client=windows-'+version,{headers:session});
  const notices=(await view.json()).notices??[];
  report.notice=notices.find(item=>item.id==='windows-'+version)?.title;
  assert.match(report.notice??'',/荔枝酷跑 Demo 版/);
  for(const notice of notices){
    const read=await fetch(origin+'/api/v640/workspace',{method:'POST',headers:{...session,'Content-Type':'application/json'},
      body:JSON.stringify({action:'read',noticeId:notice.id})});
    assert.equal(read.status,200);
  }
  await wait(()=>browser.js("!document.querySelector('#lychee-launch')&&!!document.querySelector('.garden-access input[name=username]')"),'native sign-in');
  await browser.js(`(()=>{
    const f=document.querySelector('.garden-access form');
    f.elements.username.value=${JSON.stringify(loginName)};
    f.elements.password.value=${JSON.stringify(password)};
  })()`);
  await click(byName('登录'),'isolated test sign-in');
  await wait(()=>browser.js("document.body.dataset.clientBuild==="+JSON.stringify(version)+" && !!document.querySelector('.s8-nav')"),'W'+version+' workspace');
  if(!(await browser.js(`document.body.innerText.includes(${JSON.stringify(label)})`)))
    await click(byName('工具箱'),'工具箱');
  await click(`doc=>[...doc.querySelectorAll('button')].find(b=>b.offsetWidth&&b.textContent.trim().includes(${JSON.stringify(label)}))`,label);
  const info=await wait(()=>browser.js(`(()=>{
    const f=document.querySelector('.s8-runner-frame'),d=f?.contentDocument,p=d?.querySelector('#primary');
    if(!p||p.hidden||p.textContent.trim()!=='出发')return;
    return {title:d.title,edition:d.body.dataset.runnerRelease,mode:d.body.dataset.courseMode,
      src:f.getAttribute('src'),outer:location.pathname,canvas:[d.querySelector('canvas')?.width,d.querySelector('canvas')?.height]};
  })()`),'runner ready');
  assert.deepEqual([info.title,info.edition,info.mode,info.src,info.outer],[label,'25','market-thirty',prefix,'/windows/workspace.html']);
  assert(info.canvas.every(size=>size>0));
  report.ready=info;
  await shot('W'+version+'-荔枝酷跑候场.png');
  await click(byName('出发'),'出发',true);
  report.running=await wait(()=>browser.js(`(()=>{
    const d=document.querySelector('.s8-runner-frame')?.contentDocument;
    const m=d?.getElementById('hud-meters')?.textContent;
    return d?.getElementById('overlay')?.dataset.phase==='running'&&Number.parseInt(m,10)>0?m:null;
  })()`),'actual runner distance');
  await shot('W'+version+'-荔枝酷跑实跑.png');
  report.boundary=await browser.js(`Promise.all([
    fetch('/mobile/lychee-run-sibling/probe.html').then(r=>r.status),
    fetch('/mobile/lychee-run/index.html',{method:'POST'}).then(r=>r.status),
    fetch('/mobile/lychee-run/icon.webp',{method:'HEAD'}).then(r=>[r.status,r.headers.get('content-type')])
  ])`);
  assert.deepEqual(report.boundary,[404,404,[200,'image/webp']]);
  assert(serverHits.some(([method,asset])=>method==='GET'&&asset===prefix));
  assert(serverHits.some(([method,asset])=>method==='GET'&&asset.endsWith('.glb')));
  assert(!serverHits.some(([method,asset])=>method==='POST'||asset.includes('sibling')));
  assert.deepEqual(errors,[]);
  report.pass=true;
}catch(error){
  report.error=error.message;
  if(browser.socket?.readyState===WebSocket.OPEN){
    report.page=await browser.js("({build:document.body.dataset.clientBuild,text:document.body.innerText.slice(0,350)})").catch(()=>null);
  }
  process.exitCode=1;
}finally{
  report.serverHits=serverHits;
  report.browserResponses=browserResponses.filter(([,url])=>url.includes('lychee-run'));
  report.errors=errors;
  browser.socket?.close();
  host.stdin.end('\n');
  await ended;
  server.close();
  await writeFile(join(proof,'native-game.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({pass:report.pass,ready:report.ready,running:report.running,
    boundary:report.boundary,error:report.error},null,2));
}
