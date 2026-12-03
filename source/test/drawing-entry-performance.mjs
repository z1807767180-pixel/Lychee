import assert from 'node:assert/strict';
import {setTimeout as sleep} from 'node:timers/promises';
import {until} from './edge.mjs';

export async function measureDrawingEntry(browser,groupName,{mobile=false}={}){
  const js=x=>browser.js(x), observed=[];
  const href='window.__lycheePaintProbe';
  async function point(selector,text){
    return js(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(selector)})].find(n=>n.offsetWidth&&(!${JSON.stringify(text??'')}||n.getAttribute('aria-label')===${JSON.stringify(text??'')}||n.innerText.trim()===${JSON.stringify(text??'')}));if(!e)throw Error("missing control: "+${JSON.stringify(text??selector)});e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
  }
  async function action(selector,label,{ready,menu=false}){
    const xy=await point(selector,label),event=menu?(mobile?'touchstart':'contextmenu'):'click';
    await js(`(()=>{const p=${href}={done:false},started=()=>{const start=performance.now(),paint=()=>{if(${ready})requestAnimationFrame(()=>{p.ms=Math.round(performance.now()-start);p.done=true;});else if(performance.now()-start<8000)requestAnimationFrame(paint);};paint();};document.addEventListener(${JSON.stringify(event)},started,{once:true,capture:true});return true;})()`);
    if(mobile){await browser.call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[xy]});if(menu)await sleep(620);await browser.call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
    else{await browser.call('Input.dispatchMouseEvent',{type:'mouseMoved',...xy});for(const type of ['mousePressed','mouseReleased'])await browser.call('Input.dispatchMouseEvent',{...xy,type,button:menu?'right':'left',clickCount:1});}
    try{await until(()=>js(href+'.done'),'可见画面 '+(label||selector));}catch(e){throw Error(e.message+' '+await js('document.querySelector(".s8").innerText.slice(0,180)'));}return js(href+'.ms');
  }
  const view=n=>`document.querySelector('.s8')?.dataset.view===${JSON.stringify(n)}`;
  for(let run=0;run<3;run++){
    await action('[data-conversation]',groupName,{ready:view('group')+'&&document.querySelector(".s8-msg")'});
    await sleep(220);
    const context=await action('.s8-msg:last-of-type p',null,{ready:'document.querySelector(".s8-message-menu")',menu:true});
    const menuStayedOpen=await js('!!document.querySelector(".s8-menu-scrim")');
    if(menuStayedOpen)await js('document.querySelector(".s8-menu-scrim").click();true');
    await action('.s8-back','返回',{ready:view('home')});
    await action('.s8-nav button','工具箱',{ready:view('tools')});
    const gomoku=await action('.s8-tool','五子棋',{ready:view('tool')+'&&document.querySelector(".s8").innerText.includes("自己玩")'});
    await action('.s8-back',null,{ready:view('tools')});
    const hasDrawing=await js('[...document.querySelectorAll(".s8-tool")].some(e=>e.innerText.trim()==="你画我猜")');
    let drawing=null;
    if(hasDrawing){
      drawing=await action('.s8-tool','你画我猜',{ready:view('drawModes')+'&&[...document.querySelectorAll(".s8 button")].some(e=>((e.getAttribute("aria-label")||e.innerText).includes("真假画名"))&&e.offsetWidth)&&[...document.querySelectorAll(".dp-content img")].every(im=>im.complete&&im.naturalWidth)'});
      await action('.s8-back',null,{ready:view('tools')});
    }
    await action('.s8-nav button','荔圈',{ready:view('home')});
    observed.push({context,menuStayedOpen,gomoku,drawing});
  }
  assert.equal(observed.length,3);return observed;
}
