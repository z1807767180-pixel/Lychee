(function(){
  'use strict';
  const palette=['#31342c','#895037','#cf504d','#df962e','#e7c540','#51844f','#509aae','#53609b','#a45b86','#ffffff'];
  const colorNames=['炭黑','棕褐','朱红','橙黄','金黄','叶绿','湖蓝','靛青','玫红','白色'];
  function board(ui,initial,editable,onInk,navigable=false,previewWidth=1000){
    const root=ui.h('div',null,'dp-board'),canvas=ui.h('canvas'),tools=ui.h('div',null,'dp-pens');
    canvas.width=previewWidth;canvas.height=Math.round(previewWidth*.64);canvas.setAttribute('aria-label',editable?'绘画画布，可用手指、触笔或鼠标作画':'好友的画');
    const frame=ui.h('div',null,'dp-canvas-frame');const viewport=navigable?ui.h('div',null,'dp-viewport'):frame;
    if(navigable)frame.append(viewport);viewport.append(canvas);root.append(frame);const ctx=canvas.getContext('2d');
    if(previewWidth!==1000)ctx.setTransform(canvas.width/1000,0,0,canvas.height/640,0,0);
    let lines=structured(initial),color=palette[0],width=7,active=null,pointer=null,points=lines.reduce((n,l)=>n+(l.length-2)/2,0);
    function structured(a){return Array.isArray(a)?a.map(l=>l.slice()):[];}
    function stroke(line){
      ctx.strokeStyle=line[0];ctx.fillStyle=line[0];ctx.lineWidth=line[1];ctx.lineCap='round';ctx.lineJoin='round';
      if(line.length===4){ctx.beginPath();ctx.arc(line[2],line[3],line[1]/2,0,Math.PI*2);ctx.fill();return;}
      ctx.beginPath();ctx.moveTo(line[2],line[3]);for(let i=4;i<line.length;i+=2)ctx.lineTo(line[i],line[i+1]);ctx.stroke();
    }
    function paint(){ctx.clearRect(0,0,1000,640);for(const l of lines)stroke(l);}
    function coord(e){const r=canvas.getBoundingClientRect();return [Math.max(0,Math.min(1000,Math.round((e.clientX-r.left)*1000/r.width))),Math.max(0,Math.min(640,Math.round((e.clientY-r.top)*640/r.height)))];}
    function end(){if(!active)return;active=null;pointer=null;onInk?.(lines);}
    if(editable){
      canvas.classList.add('dp-writable');root.append(tools);
      const colors=ui.h('div',null,'dp-colors'),extra=ui.h('div',null,'dp-more-colors');extra.hidden=true;
      const primary=new Set([0,2,3,5,6]);
      for(const [i,c] of palette.entries()){
        const b=ui.btn('',()=>{color=c;for(const swatch of tools.querySelectorAll('.dp-swatch'))swatch.setAttribute('aria-pressed',String(swatch===b));},'dp-swatch');
        b.style.setProperty('--pen',c);b.setAttribute('aria-label',colorNames[i]+'画笔');b.title=colorNames[i];b.setAttribute('aria-pressed',String(c===color));
        (primary.has(i)?colors:extra).append(b);
      }
      const more=ui.btn('•••',()=>{extra.hidden=!extra.hidden;more.setAttribute('aria-expanded',String(!extra.hidden));},'dp-more');
      more.setAttribute('aria-label','更多颜色');more.setAttribute('aria-expanded','false');colors.append(more);tools.append(colors);
      const sizes=ui.h('select');sizes.setAttribute('aria-label','笔刷粗细');for(const [value,label] of [[3,'细笔'],[7,'铅笔'],[14,'粗笔'],[24,'大笔刷']]){const opt=ui.h('option',label);opt.value=value;sizes.append(opt);}sizes.value=width;sizes.onchange=()=>width=Number(sizes.value);
      tools.append(sizes,ui.btn('撤销',()=>{end();const line=lines.pop();if(line){points-=(line.length-2)/2;paint();onInk?.(lines);}}),extra);
    }
    // Keep zoom in display coordinates. Shared strokes always use the original paper.
    const touches=new Map();
    let scale=1,tx=0,ty=0,hand=false,moving=false,pinch=null,first=null,percent;
    const clamp=(v,min,max)=>Math.max(min,Math.min(v,max));
    function position(){
      tx=clamp(tx,viewport.clientWidth*(1-scale),0);ty=clamp(ty,viewport.clientHeight*(1-scale),0);
      canvas.style.transform='translate('+tx+'px,'+ty+'px) scale('+scale+')';
      percent.textContent=Math.round(scale*100)+'%';
    }
    function zoom(value,cx,cy,fromX=cx,fromY=cy){
      const next=clamp(value,1,5),factor=next/scale;
      tx=cx-(fromX-tx)*factor;ty=cy-(fromY-ty)*factor;scale=next;position();
    }
    function pinchView(){
      const [a,b]=[...touches.values()],r=viewport.getBoundingClientRect();
      return {x:(a.x+b.x)/2-r.left,y:(a.y+b.y)/2-r.top,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
    }
    if(navigable){
      const bar=ui.h('div',null,'dp-view-controls');
      const step=factor=>zoom(scale*factor,viewport.clientWidth/2,viewport.clientHeight/2);
      const minus=ui.btn('−',()=>step(1/1.3)),plus=ui.btn('＋',()=>step(1.3));
      minus.setAttribute('aria-label','缩小画布');plus.setAttribute('aria-label','放大画布');
      percent=ui.btn('100%',()=>step(1/scale));percent.title='恢复原始大小';
      bar.append(minus,percent,plus);
      if(editable){
        const pan=ui.btn('移动画布',()=>{hand=!hand;pan.setAttribute('aria-pressed',String(hand));viewport.classList.toggle('is-panning',hand);});
        pan.setAttribute('aria-pressed','false');bar.append(pan);
      }
      bar.title='双指缩放或平移；鼠标用 Ctrl 加滚轮缩放，中键拖动画布';
      if(editable)tools.append(bar);else root.append(bar);
      viewport.addEventListener('wheel',e=>{
        if(!e.ctrlKey&&!e.metaKey)return;
        e.preventDefault();const r=viewport.getBoundingClientRect();
        zoom(scale*Math.exp(-clamp(e.deltaY,-160,160)*.01),e.clientX-r.left,e.clientY-r.top);
      },{passive:false});
      if(typeof ResizeObserver!=='undefined'){const observer=new ResizeObserver(()=>{if(!viewport.isConnected){observer.disconnect();return;}position();});observer.observe(viewport);}
    }
    function startLine(xy){
      if(lines.length>=150||points>=5000){ui.notice('画板已满，可撤销最后一笔');return false;}
      active=[color,width,...xy];lines.push(active);points++;stroke(active);return true;
    }
    function extend(xy){
      if(!active||points>=5000)return;
      const [x,y]=xy,i=active.length;if(Math.abs(x-active[i-2])+Math.abs(y-active[i-1])<3)return;
      active.push(x,y);points++;stroke([active[0],active[1],active[i-2],active[i-1],x,y]);
    }
    if(editable||navigable){
      viewport.addEventListener('pointerdown',e=>{
        if(e.button!==0&&!(navigable&&e.button===1))return;
        e.preventDefault();viewport.setPointerCapture(e.pointerId);
        touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
        if(touches.size>1){
          if(!navigable)return;
          first=null;end();moving=true;pinch=pinchView();return;
        }
        moving=navigable&&(hand||!editable||e.button===1);
        if(moving)return;
        pointer=e.pointerId;
        if(navigable&&e.pointerType==='touch')first={points:[coord(e)],at:e.timeStamp};
        else startLine(coord(e));
      });
      viewport.addEventListener('pointermove',e=>{
        const prior=touches.get(e.pointerId);if(!prior)return;
        touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
        if(navigable&&touches.size>=2){
          const now=pinchView();if(pinch)zoom(scale*now.d/pinch.d,now.x,now.y,pinch.x,pinch.y);pinch=now;return;
        }
        if(moving){
          if(navigable){tx+=e.clientX-prior.x;ty+=e.clientY-prior.y;position();}return;
        }
        if(pointer!==e.pointerId)return;
        const xy=coord(e);
        if(first){
          first.points.push(xy);
          if(e.timeStamp-first.at<110||Math.hypot(xy[0]-first.points[0][0],xy[1]-first.points[0][1])<4)return;
          if(startLine(first.points[0]))for(const p of first.points.slice(1))extend(p);
          first=null;
        }else extend(xy);
        if(active)onInk?.(lines);
      });
      function finish(e){
        if(!touches.has(e.pointerId))return;
        touches.delete(e.pointerId);
        if(pointer===e.pointerId){
          if(first&&e.type==='pointerup'&&!moving&&startLine(first.points[0]))for(const p of first.points.slice(1))extend(p);
          first=null;end();pointer=null;
        }
        if(!touches.size){moving=false;pinch=null;}else if(touches.size===1)pinch=null;
      }
      for(const name of ['pointerup','pointercancel','lostpointercapture'])viewport.addEventListener(name,finish);
    }
    paint();
    return {root,get:()=>structured(lines),set(data){if(editable)return;lines=structured(data);paint();}};
  }
  window.LycheeDrawingBoard=board;
})();
