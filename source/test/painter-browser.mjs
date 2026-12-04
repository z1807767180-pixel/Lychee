import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,mkdir,rm,writeFile,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {listen} from '../server/index.mjs';
import {Browser,until} from './browser.mjs';

const [site,out]=process.argv.slice(2);
if(!site||!out)throw Error('node source/test/painter-browser.mjs <built www> <evidence>');
const root=await mkdtemp(join(tmpdir(),'lychee-painter-browser-'));
const web=resolve(site),proof=resolve(out);
await mkdir(proof,{recursive:true});
const app=await listen({dataDir:root,webRoot:web});
const browser=new Browser(), report={screens:[],stages:[]};
async function signIn(name){
  let cookie='';
  async function request(path,body){
    const r=await fetch(app.url+path,{method:body?'POST':'GET',headers:{origin:app.url,cookie,'content-type':'application/json'},
      body:body&&JSON.stringify(body)});
    cookie=r.headers.getSetCookie()[0]?.split(';')[0]||cookie;
    assert.ok(r.ok,path+': '+r.status);return r.json();
  }
  await request('/api/v640/account',{mode:'register',name,password:randomUUID()});
  const active=await request('/api/v640/workspace?client=mobile-web');
  for(const notice of active.notices.filter(n=>!n.read))await request('/api/v640/workspace',{action:'read',noticeId:notice.id});
  const social=await request('/api/v8/social?accountId='+active.account.id);
  return {cookie,id:active.account.id,garden:social.accountToolsGardenId,request};
}
async function useCookie(user){
  const [name,value]=user.cookie.split('=');
  const response=await browser.call('Network.setCookie',{name,value,url:app.url+'/',path:'/',secure:true,httpOnly:true});
  assert.ok(response.success);
}
const expression=text=>JSON.stringify(text);
async function screen(name){
  const shot=await browser.call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await writeFile(join(proof,name+'.png'),Buffer.from(shot.data,'base64'));report.screens.push(name);
}
async function press(label){
  const point=await until(()=>browser.js(`(()=>{const e=[...document.querySelectorAll('button')].find(b=>!b.disabled&&((b.getAttribute('aria-label')||b.textContent.trim())===${expression(label)})&&b.getClientRects().length);if(!e)return false;e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return e.contains(document.elementFromPoint(x,y))&&{x,y};})()`),label);
  await touch([point]);await wait(45);await touch([]);
  await wait(90);
}
let holding=false;
async function touch(points){
  const type=points.length?(holding?'touchMove':'touchStart'):'touchEnd';
  await browser.call('Input.dispatchTouchEvent',{type,touchPoints:points.map((p,id)=>({...p,id}))});
  holding=!!points.length;
}
async function paper(){
  return until(()=>browser.js("(()=>{const c=document.querySelector('#painter-paper');if(!c)return null;c.scrollIntoView({block:'nearest'});const {x,y,width,height}=c.parentElement.getBoundingClientRect();return {x,y,width,height};})()"),'画纸显示');
}
async function pixels(){
  return browser.js("document.querySelector('#painter-paper').toDataURL()");
}
async function line(points){
  const {x,y,width,height}=await paper();
  const map=([p,q])=>({x:x+width*p,y:y+height*q});
  const [head,...tail]=points.map(map);
  await touch([head]);for(const p of tail)await touch([p]);await touch([]);
}
async function sees(selector,label=selector){await until(()=>browser.js('!!document.querySelector('+expression(selector)+')?.getClientRects().length'),label);}
async function waitForRound(user,pred){
  return until(async()=>{const data=await user.request('/api/v8/painter?accountId='+user.id);return pred(data.round)&&data.round;},'独立草稿状态');
}
async function selected(skin,mode='resume'){
  await browser.call('Page.navigate',{url:app.url+'/mobile/?painter='+mode});
  await until(()=>browser.js("!document.querySelector('#lychee-launch')&&document.querySelector('.s8')?.dataset.skin==="+expression(skin)),'使用 '+skin+' 主题');
}
async function pickTheme(user,index){
  await browser.js(`localStorage.setItem(${expression('lychee.v640.'+user.id+'.'+user.garden+'.lychee.phone.1.theme')},'${index}')`);
}

try{
  const a=await signIn('画室试玩一'),b=await signIn('画室试玩二');
  await browser.open();
  await browser.call('Page.addScriptToEvaluateOnNewDocument',{source:
    `window.painterAudioStarts=[];const oldStart=AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start=function(...args){
        window.painterAudioStarts.push({seconds:this.buffer?.duration,time:performance.now()});
        return oldStart.apply(this,args);
      };`});
  await browser.size(390,844,true);
  await browser.call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  await useCookie(a);
  // A generic embedded browser (e.g. WeChat) still gets the website game.
  const ua='Mozilla/5.0 (Linux; Android 15; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/133.0.6943.141 Mobile Safari/537.36';
  await browser.call('Network.setUserAgentOverride',{userAgent:ua});
  await browser.call('Page.navigate',{url:app.url+'/mobile/'});
  await until(()=>browser.js("!document.querySelector('#lychee-launch')&&!!document.querySelector('.s8-nav')?.offsetWidth"),'荔枝主导航');
  await press('工具箱');
  await press('荔枝小画家');
  await sees('.painter-home');
  await screen('01-工具箱进入画室');
  await press('开始作画');
  await sees('#painter-paper');
  assert.equal(await browser.js("document.querySelector('.painter-submit').disabled"),true);
  await screen('02-首案空纸与引导');
  await press('下一条线索');
  await until(()=>browser.js("document.querySelector('.painter-clue p').textContent.includes('账本')"),'真实第二个证词');
  assert.ok(await browser.js("!document.querySelector('.painter-guide')"));

  // Freehand input travels through real touch events and the production canvas.
  const first=[[.50,.18],[.55,.19],[.58,.24],[.61,.32],[.68,.39],[.72,.46],[.71,.53],[.66,.58],[.59,.60],[.48,.61],[.37,.59],[.30,.55],[.28,.48],[.32,.43],[.37,.36],[.41,.30],[.44,.23],[.47,.19],[.50,.18]];
  await line(first);
  const photo=await pixels();
  assert.equal(await browser.js("document.querySelector('.painter-submit').disabled"),false);
  await waitForRound(a,r=>r?.draft?.history.length===1);
  const box=await paper();
  function center(a,b){return {x:box.x+box.width*a,y:box.y+box.height*b};}
  await touch([center(.41,.44),center(.60,.56)]);
  await touch([center(.23,.36),center(.74,.69)]);
  await touch([center(.22,.29),center(.72,.60)]);
  await touch([]);
  assert.match(await browser.js("document.querySelector('#painter-paper').style.transform"),/scale\((?:[2-4]|1\.[1-9])/);
  assert.equal(await pixels(),photo);
  await press('回全图');
  assert.equal(await pixels(),photo);
  await selected('orchard');
  await sees('#painter-paper');
  assert.equal(await pixels(),photo);
  await screen('03-首稿与证词保留');

  await press('交画');
  await sees('.painter-check');
  report.stages.push('核对');
  assert.ok(!browser.urls.some(url=>url.includes('view=answer')));
  await sees('.painter-hint','首次未中提示');
  report.stages.push('首次未中');
  const cues=await until(async()=>{const events=await browser.js('window.painterAudioStarts');return events.length===2&&events;},'鼓点与短惋惜');
  assert.ok(Math.abs(cues[0].seconds-4.98)<.01);assert.ok(Math.abs(cues[1].seconds-.815)<.02);
  assert.ok(cues[1].time-cues[0].time>4000);
  report.audio=cues.map(c=>c.seconds);
  await screen('04-首次未中');
  await press('声音开');
  assert.equal(await browser.js("document.querySelector('.painter-sound').textContent"),'声音关');
  await press('在原画上补一次');
  await sees('#painter-paper');
  assert.equal(await pixels(),photo);

  for(const points of [[[.42,.65],[.35,.75]],[[.49,.655],[.49,.76]],[[.56,.65],[.64,.75]]])await line(points);
  const second=await pixels();
  assert.notEqual(second,photo);
  await screen('05-原画上补画');
  await press('交画');
  await sees('.painter-result','进入最终揭晓');
  const result=await waitForRound(a,r=>r?.outcome==='caught');
  assert.equal(await browser.js("document.querySelector('.painter-result h2').textContent"),'抓到了！');
  assert.ok(await browser.js("document.querySelector('.painter-result').innerText.includes('梨形台灯')"));
  assert.equal(await browser.js("/(?:分数|百分比|评分|得分|[0-9]+%)/.test(document.querySelector('.painter-result').innerText)"),false);
  const original=await browser.js("(async()=>{const r=await fetch(document.querySelector('.painter-result img').src);const bytes=new Uint8Array(await r.arrayBuffer());let txt='';for(const n of bytes)txt+=String.fromCharCode(n);return 'data:image/png;base64,'+btoa(txt)})()");
  assert.equal(original,second);
  assert.equal(await browser.js('window.painterAudioStarts.length'),2);
  assert.equal(await browser.js("document.querySelector('.painter-sound').textContent"),'声音关');
  await screen('06-最终抓到与原笔迹');

  await press('回到画室');await press('我的画册');await sees('.painter-gallery img');await press('夜市的亮光');await sees('.painter-result');
  await screen('07-画册中找回');
  assert.equal(result.stage,'result');
  assert.equal((await b.request('/api/v8/painter?accountId='+b.id+'&view=gallery')).items.length,0);

  // Width and theme vary without changing the proportions of the original paper.
  await browser.size(320,640,true);await pickTheme(a,1);await selected('miffy');
  await sees('.painter-result');
  await press('画下一案');await sees('#painter-paper');
  assert.ok(await browser.js("document.querySelector('.s8-scroll').scrollWidth<=innerWidth"));
  await screen('08-320米菲窄屏');
  await browser.size(1024,760,false);
  await pickTheme(a,2);await selected('tutu');await sees('#painter-paper');
  assert.ok(await browser.js("document.querySelector('.painter-aside').getBoundingClientRect().left>document.querySelector('.painter-board-area').getBoundingClientRect().left"));
  const originalWide=await pixels(),wide=await paper();
  await browser.call('Input.dispatchMouseEvent',{type:'mouseWheel',x:wide.x+wide.width/2,y:wide.y+wide.height/2,deltaY:-360,deltaX:0});
  await until(()=>browser.js("!document.querySelector('[data-action=reset]').disabled"),'宽屏滚轮放大');
  assert.equal(await pixels(),originalWide);
  await screen('09-1024图图宽屏');
  await browser.size(390,844,true);
  await pickTheme(a,3);await selected('kitty');await sees('#painter-paper');
  assert.notEqual(await browser.js("getComputedStyle(document.querySelector('.painter-submit')).backgroundColor"),'');
  await screen('10-凯蒂主题画纸');

  await browser.call('Page.addScriptToEvaluateOnNewDocument',{source:"Object.defineProperty(window,'lycheeAndroidShellVersion',{value:'8.2.8'});"});
  await browser.call('Page.navigate',{url:app.url+'/mobile/?painter=1'});
  await until(()=>browser.js("!document.querySelector('#lychee-launch')&&!!document.querySelector('.s8-nav')?.offsetWidth"),'安卓原入口仍工作');await press('工具箱');
  assert.equal(await browser.js("[...document.querySelectorAll('.s8-tool')].some(b=>b.textContent.includes('荔枝小画家'))"),false);
  assert.deepEqual(browser.errors,[]);
  report.stages.push('抓到','画册','四色主题','普通内嵌浏览器','旧安卓隔离');
  report.version=(await readFile(join(web,'mobile/version.txt'),'utf8')).trim();
  report.pass=true;
  await writeFile(join(proof,'browser.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report));
}catch(e){
  if(browser.socket)console.error(await browser.js('document.body.innerText.slice(-1500)').catch(()=>''),browser.errors,
    browser.responses.filter(x=>x[1].includes('/api/v8/painter')).slice(-30),
    browser.posts.filter(x=>x.path.includes('/painter')).slice(-20));
  throw e;
}finally{
  await browser.close();
  await app.close();
  await rm(root,{recursive:true,force:true});
}
