import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {join,resolve,dirname,basename} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {listen} from '../server/index.mjs';
import {Browser,until} from './edge.mjs';

const [site,receipt,mode]=process.argv.slice(2);
const temp=await mkdtemp(join(tmpdir(),'lychee-mobile-candidate-'));
const server=await listen({storage:'sqlite',host:'127.0.0.1',webRoot:resolve(site),dataDir:temp});
const b=new Browser(),result={mode,view:'390×844 Edge touch viewport',runs:[],checks:[]};
let db;
try{
  async function api(u,path,body){
    const r=await fetch(server.url+path,{method:body?'POST':'GET',headers:{origin:server.url,cookie:u.cookie||'','content-type':'application/json'},body:body&&JSON.stringify(body)});
    const j=await r.json();assert.equal(r.status,200,JSON.stringify(j));u.cookie=r.headers.getSetCookie()[0]?.split(';')[0]||u.cookie;return j;
  }
  async function user(name){
    const u={name};await api(u,'/api/v640/account',{mode:'register',name,password:randomUUID()});
    const w=await api(u,'/api/v640/workspace?client=mobile-web');u.id=w.account.id;
    for(const n of w.notices.filter(n=>!n.read))await api(u,'/api/v640/workspace',{action:'read',noticeId:n.id});return u;
  }
  const a=await user('橙子'),c=await user('樱桃');
  const act=(u,action,p)=>api(u,'/api/v8/social?accountId='+u.id,{action,...p});
  await act(a,'friendRequest',{accountId:c.id});await act(c,'friendAccept',{accountId:a.id});
  const group=(await act(a,'groupCreate',{name:'街坊群',friendIds:[c.id],clientId:randomUUID()})).id;
  for(let i=0;i<100;i++)await act(a,'message',{groupId:group,body:'第'+i+'条',clientId:randomUUID()});
  await b.open();await b.size(390,844,true);await b.call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  const [n,v]=c.cookie.split('=');
  await b.call('Network.setCookie',{name:n,value:v,url:server.url+'/',path:'/',secure:true,httpOnly:true});
  await b.js('location.replace('+JSON.stringify(server.url+'/mobile/')+')');
  const js=s=>b.js(s), wait=(s,n)=>until(()=>js(s),n);
  await wait('document.querySelector(".s8-card")&&!document.querySelector("#lychee-launch")','手机首页');
  await js("window.__net=0;{const f=window.fetch;window.fetch=async function(u,...a){if(String(u).includes('/api/v8/social')&&window.__net)await new Promise(r=>setTimeout(r,window.__net));return f.call(this,u,...a);};}true");
  async function go(label,view){
    if(label==='荔圈'&&await js('!!document.querySelector(".s8[data-chat=true] .s8-back")'))label='返回';
    return js('(async()=>{const b=[...document.querySelectorAll("button")].find(e=>(e.getAttribute("aria-label")==='+JSON.stringify(label)+'||e.innerText.trim()==='+JSON.stringify(label)+')&&e.offsetWidth);if(!b)throw Error("button missing");const t=performance.now();b.click();while(document.querySelector(".s8")?.dataset.view!=='+JSON.stringify(view)+'){await new Promise(r=>requestAnimationFrame(r));if(performance.now()-t>5000)throw Error("transition timeout");}await new Promise(r=>requestAnimationFrame(r));return Math.round(performance.now()-t);})()');
  }
  if(process.argv.includes('--chat-receive')){
    const recipient=new Browser();
    try{
      await recipient.open();await recipient.size(390,844,true);
      const [name,value]=a.cookie.split('=');
      await recipient.call('Network.setCookie',{name,value,url:server.url+'/',path:'/',secure:true,httpOnly:true});
      await recipient.js('location.replace('+JSON.stringify(server.url+'/mobile/')+')');
      await until(()=>recipient.js('document.querySelector(".s8-card")&&!document.querySelector("#lychee-launch")'),'接收者首页');
      result.remote=[];
      for(const [view,title,recipientTitle] of [['dm',a.name,c.name],['group','街坊群','街坊群']]){
        await go(title,view);
        await recipient.js(`[...document.querySelectorAll('[data-conversation]')].find(el=>el.textContent.includes(${JSON.stringify(recipientTitle)})).click();true`);
        await until(()=>recipient.js(`document.querySelector('.s8')?.dataset.view===${JSON.stringify(view)}&&!!document.querySelector('.s8-composer textarea')`),'接收会话');
        await recipient.js(`(()=>{
          const area=document.querySelector('.s8-composer textarea');area.focus();area.value='我还在打字';area.dispatchEvent(new Event('input'));
          window.chatSeen={};
          // Two frames after insertion also include a visible paint opportunity.
          window.chatObserver=new MutationObserver(()=>{
            for(const p of document.querySelectorAll('.s8-log article p')){
              const text=p.textContent;
              if(!text.startsWith('双窗口 ')||text in chatSeen)continue;
              chatSeen[text]=0;requestAnimationFrame(()=>requestAnimationFrame(()=>chatSeen[text]=Date.now()));
            }
          });chatObserver.observe(document.querySelector('.s8-content'),{childList:true,subtree:true});
        })();true`);
        const measured=[];
        for(let i=0;i<3;i++){
          const body='双窗口 '+view+' '+i;
          const start=await js(`(()=>{
            const area=document.querySelector('.s8-composer textarea');area.focus();area.value=${JSON.stringify(body)};area.dispatchEvent(new Event('input'));
            const sent=Date.now();document.querySelector('.s8-inputbar [type=submit]').click();return sent;
          })()`);
          const seen=await until(()=>recipient.js('chatSeen['+JSON.stringify(body)+']'),'对方窗口画出消息');
          measured.push(seen-start);
        }
        assert(await recipient.js('document.activeElement===document.querySelector(".s8-composer textarea")&&document.activeElement.value==="我还在打字"'),'收件时保留输入');
        if(mode!=='receive-before')assert(Math.max(...measured)<2000,'局域无延迟时不应等待四秒轮询');
        result.remote.push({view,messages:3,senderClickToReceiverPaintMs:measured,receiverDraftAndFocusRetained:true});
        await recipient.js('chatObserver.disconnect();document.querySelector(".s8-back").click();true');
        await until(()=>recipient.js('document.querySelector(".s8")?.dataset.view==="home"'),'接收者返回');
        await go('荔圈','home');
      }
    }finally{await recipient.close();}
  }
  if(process.argv.includes('--chat-outbox')){
    result.outbox=[];
    for(const [view,label,id] of [['dm',a.name,a.id],['group','街坊群',group]]){
      const prefix='即时发送 '+view+' ';
      const read=()=>api(c,'/api/v8/social?'+new URLSearchParams({view,id,accountId:c.id}));
      await go(label,view);
      const start=await js(`(()=>{
        const prefix=${JSON.stringify(prefix)},original=window.fetch,attempts={};
        const gate=new Promise(resolve=>window.releaseChatSend=resolve);
        window.fetch=async function(url,opts){
          const p=opts?.body&&JSON.parse(opts.body);
          if(p?.action==='message'&&p.body.startsWith(prefix)){
            const n=p.body.slice(prefix.length);
            (attempts[n]??=[]).push(p.clientId);
            await gate;
            if(n==='1'&&attempts[n].length===1)throw TypeError('模拟未送出');
            const response=await original.apply(this,arguments);
            if(n==='3'&&attempts[n].length===1)throw TypeError('模拟回执失联');
            return response;
          }
          return original.apply(this,arguments);
        };
        window.chatAttempts=attempts;window.restoreChatFetch=()=>{window.fetch=original;};
        const area=document.querySelector('.s8-composer textarea'),button=document.querySelector('.s8-inputbar [type=submit]');
        const started=performance.now(),immediate=[];
        for(let n=1;n<=3;n++){
          area.focus();area.value=prefix+n;area.dispatchEvent(new Event('input'));
          if(n===2){button.focus();button.click();}else area.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',cancelable:true,bubbles:true}));
          immediate.push({cleared:area.value==='',focus:area===document.activeElement,visible:[...document.querySelectorAll('.s8-log article p')].some(p=>p.textContent===prefix+n)});
        }
        area.value='继续输入';area.dispatchEvent(new Event('input'));
        return {immediate,localMs:Math.round(performance.now()-started)};
      })()`);
      assert(start.immediate.every(x=>x.cleared&&x.focus&&x.visible));
      assert.equal((await read()).messages.filter(m=>m.body.startsWith(prefix)).length,0);
      await go('荔圈','home');
      await go(view==='dm'?'街坊群':a.name,view==='dm'?'group':'dm');
      await js('releaseChatSend();true');
      await until(async()=>(await read()).messages.some(m=>m.body===prefix+'3'),'离开后其余消息继续送达');
      assert(!(await js('document.querySelector(".s8-log").textContent')).includes(prefix));
      await go('荔圈','home');await go(label,view);
      await wait('!!document.querySelector(".s8-delivery button")','返回原会话仍可重试');
      assert.equal(await js('document.querySelector(".s8-composer textarea").value'),'继续输入');
      const positions=await js(`[...document.querySelectorAll('.s8-log article p')].map(e=>e.textContent).filter(t=>t.startsWith(${JSON.stringify(prefix)}))`);
      assert.deepEqual(positions,['1','2','3'].map(n=>prefix+n));
      await js('document.querySelector(".s8-delivery button").click();true');
      await until(async()=> (await read()).messages.filter(m=>m.body.startsWith(prefix)).length===3,'单条重试后唯一送达');
      await wait('!document.querySelector(".s8-log [data-local-message]")','所有本地气泡已对齐');
      const attempts=await js('restoreChatFetch();chatAttempts');
      assert.deepEqual(attempts['1'],[attempts['1'][0],attempts['1'][0]]);
      assert.equal(attempts['2'].length,1);assert.equal(attempts['3'].length,1);
      assert.deepEqual((await read()).messages.filter(m=>m.body.startsWith(prefix)).map(m=>m.body),['2','3','1'].map(n=>prefix+n));
      result.outbox.push({view,...start,backgroundDrain:true,retryIdStable:true,draftAndFocusRetained:true,noDuplicates:true});
      await go('荔圈','home');
    }
  }
  if(process.argv.includes('--menu-during-refresh')){
    await go('街坊群','group');
    await wait('document.querySelector(".s8-msg p")','消息行');
    await js('(()=>{const line=[...document.querySelectorAll(".s8-msg p")].at(-1);line.dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,clientX:100,clientY:200}));return true;})()');
    assert(await js('!!document.querySelector(".s8-message-menu")'));
    await act(a,'message',{groupId:group,body:'菜单打开期间收到的来信',clientId:randomUUID()});
    await wait('document.querySelector(".s8-log")?.innerText.includes("菜单打开期间收到的来信")','聊天已经真实刷新');
    result.menuAfterIncoming=await js('!!document.querySelector(".s8-message-menu")');
    if(mode!=='before')assert(result.menuAfterIncoming,'新消息刷新后仍能操作打开的消息菜单');
    if(result.menuAfterIncoming){
      await js('document.querySelector(".s8-message-menu button").click();true');
      assert(await js('document.querySelector(".s8-compose-context").innerText.includes("引用")'));
    }
    await go('荔圈','home');
  }
  if(process.argv.includes('--drawing-performance')){
    const {measureDrawingEntry}=await import('./drawing-entry-performance.mjs');
    result.drawingEntry=await measureDrawingEntry(b,'街坊群',{mobile:true});
  }
  for(const ms of (process.argv.includes('--quick')?[]:[0,150])){
    await js('window.__net='+ms);
    for(let i=0;i<3;i++){
      const tools=await go('工具箱','tools');await new Promise(r=>setTimeout(r,ms+120));
      const home=await go('荔圈','home');await new Promise(r=>setTimeout(r,ms+120));
      await act(a,'message',{groupId:group,clientId:randomUUID(),body:'未读 '+ms+i});
      const chat=await go('街坊群','group');await new Promise(r=>setTimeout(r,ms*2+210));
      result.runs.push({delay:ms,tools,home,chat});await go('荔圈','home');await new Promise(r=>setTimeout(r,ms+120));
    }
  }
  await js('window.__net=0');
  if(!['before','outbox','receive-before','receive-after'].includes(mode)){
    for(const view of ['group','dm']){
      const dest=view==='group'?{groupId:group}:{friendId:c.id}, rows=[];
      const stamp=new Date();stamp.setHours(0,0,0,0);
      const t=stamp.getTime();
      for(let i=0;i<4;i++)rows.push(await act(a,'message',{...dest,body:'时间'+i,clientId:randomUUID()}));
      db??=new DatabaseSync(join(temp,'accounts.sqlite'));
      rows.forEach((r,i)=>db.prepare('UPDATE mc_v8_entries SET created=? WHERE id=?').run(t+[ -10000,1000,300000,600000 ][i],r.id));
      await go(view==='group'?'街坊群':a.name,view);
      const dividers=await js('Array.from(document.querySelectorAll(".s8-msg")).filter(e=>e.querySelector("p")?.textContent.startsWith("时间")).map(e=>({body:e.querySelector("p").textContent,time:e.previousElementSibling?.tagName==="TIME"?e.previousElementSibling.textContent:""}))');
      assert.equal(dividers.length,4);
      assert.match(dividers[1].time,/00:00$/);assert.equal(dividers[2].time,'');assert.equal(dividers[3].time,'00:10');
      result.checks.push({view,dividers});
      await go('荔圈','home');
    }
    await act(a,'message',{groupId:group,clientId:randomUUID(),body:'@樱桃 一起过来',mentions:[c.id]});
    await go('工具箱','tools');await go('荔圈','home');await wait('document.querySelector("[data-conversation]")?.innerText.includes("有人 @ 你")','接收者首页提及');
    await writeFile(join(dirname(receipt),'手机-有人提及.png'),Buffer.from((await b.call('Page.captureScreenshot',{format:'png'})).data,'base64'));
    await go('街坊群','group');await wait('document.querySelector(".s8-mention-flag")?.textContent==="有人 @ 你"','聊天内定向标记');
    result.checks.push('接收者实际首页和群内标记');
    await js('window.lycheeAndroidShellVersion="8.2.0-test"');
    await js('document.querySelector(".s8-room-details").click()');await wait('document.querySelector(".s8").dataset.view==="members"','群资料');
    result.androidBefore=await js('({class:document.documentElement.className,scrollX:getComputedStyle(document.documentElement).overscrollBehaviorX,win:innerWidth,target:document.elementFromPoint(180,210)?.outerHTML.slice(0,140),touch:getComputedStyle(document.querySelector(".s8")).touchAction,history:history.length})');
    const view=()=>js('document.querySelector(".s8")?.dataset.view||location.href');
    async function stroke(x,end,dy=0,cancel=false,alsoNative=false){
      await b.call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y:210}]});
      await b.call('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:end,y:210+dy}]});
      await b.call('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});
      if(alsoNative)await js('window.lycheeSocialAndroidBack()');
      await new Promise(r=>setTimeout(r,220));
    }
    await stroke(180,280);assert.equal(await view(),'members');
    await stroke(4,90,70);assert.equal(await view(),'members');
    await stroke(4,110,0,true);assert.equal(await view(),'members');
    await stroke(4,115,0,false,true);assert.equal(await view(),'group');
    await js('document.querySelector(".s8-msg").dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,clientX:50,clientY:180}));true');
    await stroke(388,275);assert.equal(await view(),'group');
    assert.equal(await js('!!document.querySelector(".s8-menu-scrim")'),false);
    await js('document.querySelector(".s8-composer textarea").click();document.querySelector(".s8-composer textarea").focus();true');
    assert.equal(await js('document.activeElement.matches(".s8-composer textarea")'),true);
    await stroke(388,275);assert.equal(await view(),'home');
    await new Promise(r=>setTimeout(r,280));assert.equal(await js('window.lycheeSocialAndroidBack()'),false);
    await go('工具箱','tools');await go('五子棋','tool');await stroke(4,115);
    assert.equal(await view(),'tool');
    assert.equal(await js('window.lycheeSocialAndroidBack()'),true);await wait('document.querySelector(".s8").dataset.view==="tools"','游戏系统返回');
    await go('番茄钟','tool');await stroke(4,115);assert.equal(await view(),'tools');
    result.checks.push('游戏内滑动不退场，普通工具边缘可以返回');
    result.checks.push('安卓标记下的双边、取消、中间和斜滑、菜单优先、根页回退');
  }
  result.pass=true;
}finally{
  await writeFile(receipt,JSON.stringify(result,null,2)+'\n');await b.close();db?.close();await server.close();
  assert.equal(dirname(temp),tmpdir());assert.match(basename(temp),/^lychee-mobile-candidate-[a-z0-9]{6}$/i);
  await rm(temp,{recursive:true,force:true});
}
