(function(){
  'use strict';
  const palette=['#31342c','#895037','#cf504d','#df962e','#e7c540','#51844f','#509aae','#53609b','#a45b86','#ffffff'];
  function board(ui,initial,editable,onInk){
    const root=ui.h('div',null,'dp-board'),canvas=ui.h('canvas'),tools=ui.h('div',null,'dp-pens');
    canvas.width=1000;canvas.height=640;canvas.setAttribute('aria-label',editable?'绘画画布，可用手指、触笔或鼠标作画':'好友的画');
    root.append(canvas);const ctx=canvas.getContext('2d');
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
      for(const c of palette){const b=ui.btn('',()=>{color=c;for(const s of tools.querySelectorAll('.dp-swatch'))s.setAttribute('aria-pressed',String(s===b));},'dp-swatch');b.style.backgroundColor=c;b.setAttribute('aria-label','颜色 '+c);b.setAttribute('aria-pressed',String(c===color));tools.append(b);}
      const sizes=ui.h('select');sizes.setAttribute('aria-label','笔刷粗细');for(const [value,label] of [[3,'细笔'],[7,'铅笔'],[14,'粗笔'],[24,'大笔刷']]){const opt=ui.h('option',label);opt.value=value;sizes.append(opt);}sizes.value=width;sizes.onchange=()=>width=Number(sizes.value);
      tools.append(sizes,ui.btn('撤销',()=>{end();const line=lines.pop();if(line){points-=(line.length-2)/2;paint();onInk?.(lines);}}));
      canvas.addEventListener('pointerdown',e=>{if(pointer!==null||e.button!==0)return;if(lines.length>=150||points>=5000){ui.notice('画板已满，可撤销最后一笔');return;}e.preventDefault();pointer=e.pointerId;canvas.setPointerCapture(pointer);active=[color,width,...coord(e)];lines.push(active);points++;stroke(active);});
      canvas.addEventListener('pointermove',e=>{if(!active||e.pointerId!==pointer||points>=5000)return;const [x,y]=coord(e),i=active.length;if(Math.abs(x-active[i-2])+Math.abs(y-active[i-1])<3)return;active.push(x,y);points++;stroke([color,width,active[i-2],active[i-1],x,y]);onInk?.(lines);});
      for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>{if(e.pointerId===pointer)end();});
    }
    paint();
    return {root,get:()=>structured(lines),set(data){if(editable)return;lines=structured(data);paint();}};
  }
  window.LycheeDrawingBoard=board;
})();
