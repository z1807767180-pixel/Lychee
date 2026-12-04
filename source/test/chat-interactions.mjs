import assert from 'node:assert/strict';
import {dirname,join} from 'node:path';
import {writeFile} from 'node:fs/promises';
import {until} from './edge.mjs';

export async function runChatInteractions({app,a,b,primary,js,click,client,api,qa,output,delayRequests}){
  const report=[];
  const field='.s8-composer textarea';
  const key=async(modifiers=0)=>{
    for(const type of ['keyDown','keyUp'])await client.call('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13,modifiers,...(type==='keyDown'?{text:'\r'}:{})});
  };
  const type=async text=>{
    await js('document.querySelector('+JSON.stringify(field)+').focus()');
    await client.call('Input.insertText',{text});
  };
  const read=(u,view,id)=>api(u,'/api/v8/social?'+new URLSearchParams({accountId:u.id,view,...(id?{id}:{})}));
  const shot=async name=>{
    const {data}=await client.call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
    await writeFile(join(dirname(output),name),Buffer.from(data,'base64'));
  };
  const menu=async message=>{
    const pos=await until(()=>js('(()=>{const r=[...document.querySelectorAll(".s8-msg")].find(e=>e.querySelector("p")?.innerText==='+JSON.stringify(message)+');if(!r)return null;r.scrollIntoView({block:"center"});const b=r.querySelector("p").getBoundingClientRect();return {x:b.left+b.width/2,y:b.top+b.height/2}})()'),'右键目标');
    for(const type of ['mousePressed','mouseReleased'])await client.call('Input.dispatchMouseEvent',{type,...pos,button:'right',clickCount:1});
    await until(()=>js('!!document.querySelector(".s8-message-menu")'),'右键菜单');
  };
  for(const [view,peer,peerView,label] of [['group',primary,primary,'长记录群'],['dm',b.id,a.id,b.name]]){
    await click('.s8-nav button','荔圈');await click('[data-conversation]',label);
    await until(()=>js('!!document.querySelector(".s8-composer textarea")'),'聊天输入框');
    const compose=()=>js('document.querySelector(".s8-composer textarea").value');
    await js('(()=>{const e=document.querySelector(".s8-composer textarea");e.value="";e.dispatchEvent(new Event("input"));e.focus();return true;})()');
    await type('第一行');await key(8);await type('第二行');
    assert.match(await compose(),/第一行\n第二行/);
    assert.equal(await js('(()=>{const e=document.querySelector(".s8-composer textarea");e.dispatchEvent(new CompositionEvent("compositionstart"));const k=new KeyboardEvent("keydown",{key:"Enter",isComposing:true,cancelable:true,bubbles:true});e.dispatchEvent(k);e.dispatchEvent(new CompositionEvent("compositionend"));return !k.defaultPrevented&&!!e.value;})()'),true);
    await key();delayRequests(140);
    for(const n of [1,2,3]){await type('连发 '+view+n);await key();}
    const messages=await until(async()=>{
      const {messages}=await read(b,view,peerView);
      return messages.some(m=>m.body==='连发 '+view+'3')&&messages;
    },'接收三条连发');
    delayRequests(0);
    assert.deepEqual(messages.filter(m=>m.body.startsWith('连发 '+view)).map(m=>m.body),[1,2,3].map(n=>'连发 '+view+n));
    await menu('连发 '+view+'2');if(view==='group')await shot('Windows-右键菜单.png');
    await click('.s8-message-menu button','引用');
    if(view==='group'){
      await type('@');await click('.s8-mention-picker button',b.name);
      await until(async()=>(await compose()).includes('@'+b.name),'选中成员写入输入框');
    }
    await type('收到并回复');await key();
    const quoted=await until(async()=> (await read(b,view,peerView)).messages.find(m=>m.body.includes('收到并回复')),'实际接收引用');
    assert.equal(quoted.replyTo,messages.find(m=>m.body==='连发 '+view+'2').id);
    if(view==='group'){assert.equal(quoted.mentionedMe,1);assert.ok((await read(b,'home')).groups.find(g=>g.id===peer).mentioned);}
    await menu('连发 '+view+'1');
    const incoming='菜单里的来信 '+view;
    const destination=view==='group'?{groupId:peer}:{friendId:a.id};
    await api(b,'/api/v8/social?accountId='+b.id,{action:'message',...destination,body:incoming,clientId:crypto.randomUUID()});
    await until(()=>js('document.querySelector(".s8-log").innerText.includes('+JSON.stringify(incoming)+')'),'菜单期间收到新消息 '+view);
    assert(await js('!!document.querySelector(".s8-message-menu")'),'来信刷新不会打断消息操作 '+view);
    await click('.s8-message-menu button','撤回');
    await until(async()=> (await read(b,view,peerView)).messages.find(m=>m.id===messages.find(m=>m.body==='连发 '+view+'1').id)?.body==='消息已撤回','另一方看到撤回');
    const {fileURLToPath}=await import('node:url');
    const jpg=fileURLToPath(new URL('../source/web/mobile/sticker-1.jpg',import.meta.url));
    const dom=await client.call('DOM.getDocument');
    const {nodeId}=await client.call('DOM.querySelector',{nodeId:dom.root.nodeId,selector:'.s8-composer input[type=file]'});
    await client.call('DOM.setFileInputFiles',{nodeId,files:[jpg]});
    await until(()=>js('document.querySelector(".s8-draft-photo img")?.naturalWidth>0'),'所选图片可预览');
    await click('.s8-inputbar button','发送');
    await until(async()=> (await read(b,view,peerView)).messages.some(m=>m.imageUrl),'图片已到达');
    await js('(async()=>{const c=document.createElement("canvas");c.width=40;c.height=25;const ctx=c.getContext("2d");ctx.fillStyle="#53a";ctx.fillRect(0,0,40,25);const png=await new Promise(r=>c.toBlob(r));const d=new DataTransfer();d.items.add(new File([png],"截图.png",{type:"image/png"}));document.querySelector(".s8-composer textarea").dispatchEvent(new ClipboardEvent("paste",{clipboardData:d,bubbles:true,cancelable:true}));return true;})()');
    await until(()=>js('document.querySelector(".s8-draft-photo img")?.naturalWidth===40'),'截图粘贴可预览');
    await click('.s8-inputbar button','发送');
    const photos=await until(async()=>{const photos=(await read(b,view,peerView)).messages.filter(m=>m.imageUrl);return photos.length>=2&&photos;},'两种图片均收到');
    for(const m of photos.slice(-2)){
      const r=await fetch(app.url+m.imageUrl,{headers:{cookie:b.cookie}});assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'image/jpeg');assert.ok((await r.arrayBuffer()).byteLength>10);
    }
    const first='单条失败 '+view,next='在它之后 '+view;
    await js('(()=>{const original=window.fetch;window.fetch=function(url,opts){const p=opts?.body&&JSON.parse(opts.body);if(p?.action==="message"&&p.body==='+JSON.stringify(first)+'){window.fetch=original;throw TypeError("发送前断开");}return original.apply(this,arguments);};return true;})()');
    await type(first);await key();await type(next);await key();
    await until(async()=>(await read(b,view,peerView)).messages.some(m=>m.body===next),'后续消息独立送达');
    assert.equal((await read(b,view,peerView)).messages.filter(m=>m.body===first).length,0);
    await click('.s8-delivery button','重试');
    await until(async()=>(await read(b,view,peerView)).messages.some(m=>m.body===first),'仅重试失败消息');
    const dropped='已提交但无回执 '+view;
    await js('(()=>{const original=window.fetch;window.fetch=async function(url,opts){const p=opts?.body&&JSON.parse(opts.body);const response=await original.apply(this,arguments);if(p?.action==="message"&&p.body==='+JSON.stringify(dropped)+'){window.fetch=original;throw TypeError("回执丢失");}return response;};return true;})()');
    await type(dropped);await key();
    await until(()=>js('(()=>{const rows=[...document.querySelectorAll(".s8-log article")].filter(r=>r.querySelector("p")?.textContent==='+JSON.stringify(dropped)+');return rows.length===1&&!!rows[0].dataset.message})()'),'聊天记录合并丢失回执的消息');
    assert.equal((await read(b,view,peerView)).messages.filter(m=>m.body===dropped).length,1);
    report.push({view,ordered:true,failedItemDoesNotBlock:true,lostAcknowledgmentReconciled:true,enter:true,shiftEnter:true,compositionEvents:true,quote:true,recall:true,fileSelection:true,pasteEvent:true,mention:view==='group'});
  }
  return report;
}
