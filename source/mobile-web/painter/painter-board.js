/* One backing canvas per case. Layout changes scale the paper, never the drawing. */
(() => {
  'use strict';

  const colors = [
    ['墨黑', '#322f33'], ['朱红', '#c04843'], ['橙色', '#dd883f'], ['金黄', '#e6ba40'],
    ['叶绿', '#447958'], ['湖蓝', '#467eab'], ['藤紫', '#87629f'], ['白色', '#ffffff']
  ];
  const widths = [4, 10, 22];
  function element(tag, className, label) {
    const node = document.createElement(tag);
    node.className = className;
    if (label) node.textContent = label;
    return node;
  }
  function create() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 624;
    return {
      canvas, context: canvas.getContext('2d', {willReadFrequently:true}), history: [],
      base:null, zoom:1, x:0, y:0, pan:false, color: colors[0][1], size: 1, tool: 'pen', ink: false,
      active: null, tools: null, changed: null
    };
  }
  function reflect(model) {
    const toolbar = model.tools;
    if (!toolbar) return;
    for (const b of toolbar.querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === model.tool));
    for (const b of toolbar.querySelectorAll('[data-size]')) {
      b.setAttribute('aria-pressed', String(Number(b.dataset.size) === model.size));
      b.disabled = model.tool === 'fill';
    }
    for (const b of toolbar.querySelectorAll('[data-color]')) b.setAttribute('aria-pressed', String(b.dataset.color === model.color));
    const custom = toolbar.querySelector('input[type=color]');
    custom.value = model.color;
    custom.parentElement.classList.toggle('custom-selected', !colors.some(pair => pair[1] === model.color));
    toolbar.querySelector('[data-action=pan]').setAttribute('aria-pressed',String(model.pan));
    toolbar.querySelector('[data-action=reset]').disabled=model.zoom===1;
    toolbar.querySelector('[data-action=pan]').disabled=model.zoom===1;
    toolbar.querySelector('[data-action=undo]').disabled = !model.history.length;
    const clear=toolbar.querySelector('[data-action=clear]');
    clear.disabled=!model.ink;
    clear.textContent=model.confirmClear?'确认清空':'清空';
    toolbar.querySelector('[data-action=cancel-clear]').hidden=!model.confirmClear;
  }
  function changed(model) {
    model.confirmClear=false;
    reflect(model);
    if (model.changed) model.changed();
  }
  function midpoint(a, b) {return [(a[0]+b[0])/2, (a[1]+b[1])/2];}
  function drawSegment(model, stroke, from, control, to) {
    const ctx = model.context;
    ctx.save();
    ctx.globalCompositeOperation = stroke.tool === 'eraser' ? 'destination-out' : 'source-over';
    ctx.strokeStyle = ctx.fillStyle = stroke.color;
    ctx.lineWidth = stroke.width;
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.beginPath();
    if (!to) {
      ctx.arc(from[0], from[1], stroke.width/2, 0, 2*Math.PI);
      ctx.fill();
    } else {
      ctx.moveTo(...from);
      if (control) ctx.quadraticCurveTo(...control, ...to);
      else ctx.lineTo(...to);
      ctx.stroke();
    }
    ctx.restore();
  }
  function appendPoint(model, stroke, p) {
    const points = stroke.points;
    const last = points[points.length-1];
    if (last && p[0] === last[0] && p[1] === last[1]) return;
    if (!last) drawSegment(model, stroke, p);
    else {
      const previous = points[points.length-2];
      drawSegment(model, stroke, previous ? midpoint(previous,last) : last, last, midpoint(last,p));
    }
    points.push(p);
  }
  function finishStroke(model, stroke) {
    const points = stroke.points;
    if (points.length > 1) {
      const last = points[points.length-1];
      drawSegment(model, stroke, midpoint(points[points.length-2],last), null, last);
    }
  }

  // Four-neighbour fill. Pixels along antialiased outlines form the boundary.
  function fillRegion(model, x, y, color) {
    const {canvas, context} = model, w = canvas.width, h = canvas.height;
    const bitmap = context.getImageData(0,0,w,h);
    const pixels = new Uint32Array(bitmap.data.buffer);
    const offset = Math.min(h-1,Math.max(0,Math.floor(y)))*w + Math.min(w-1,Math.max(0,Math.floor(x)));
    const old = pixels[offset];
    const rgba = Uint8Array.of(parseInt(color.slice(1,3),16),parseInt(color.slice(3,5),16),parseInt(color.slice(5,7),16),255);
    const replacement = new Uint32Array(rgba.buffer)[0];
    if (old === replacement) return false;
    const stack = new Int32Array(pixels.length);
    let count = 0;
    function visit(index) { if (pixels[index] === old) {pixels[index] = replacement;stack[count++] = index;} }
    visit(offset);
    while (count) {
      const here = stack[--count], col = here % w;
      if (col) visit(here-1);
      if (col<w-1) visit(here+1);
      if (here>=w) visit(here-w);
      if (here+w<pixels.length) visit(here+w);
    }
    context.putImageData(bitmap,0,0);
    return true;
  }
  function checkInk(model) {
    const {canvas,context} = model;
    const bytes = context.getImageData(0,0,canvas.width,canvas.height).data;
    for (let i=3;i<bytes.length;i+=4) if (bytes[i]) return true;
    return false;
  }
  function clearPixels(model) {model.context.clearRect(0,0,model.canvas.width,model.canvas.height);}
  function undo(model) {
    if (model.active || !model.history.length) return;
    model.history.pop();
    repaint(model);
    changed(model);
  }
  function repaint(model) {
    clearPixels(model);
    // Replay only after an undo and skip everything prior to the last clear.
    let first = model.history.length;
    while (first && model.history[first-1].tool !== 'clear') first--;
    if(!first&&model.base)model.context.drawImage(model.base,0,0,model.canvas.width,model.canvas.height);
    for (const op of model.history.slice(first)) {
      if (op.tool === 'fill') fillRegion(model,op.x,op.y,op.color);
      else {
        const replay = {...op,points:[]};
        for (const p of op.points) appendPoint(model,replay,p);
        finishStroke(model,replay);
      }
    }
    model.ink = checkInk(model);
  }
  function compact(model) {
    const points=model.history.reduce((count,op)=>count+(op.points?.length||0),0);
    if(model.history.length<=350&&points<=13500)return;
    let first=model.history.length, retained=0;
    while(first>0&&model.history.length-first<30){
      const count=model.history[first-1].points?.length||0;
      if(retained+count>8400)break;
      retained+=count;first--;
    }
    const recent=model.history.splice(first);
    repaint(model);
    const base=document.createElement('canvas');
    base.width=model.canvas.width;base.height=model.canvas.height;
    base.getContext('2d').drawImage(model.canvas,0,0);
    model.base=base;model.history=recent;repaint(model);
  }
  function snapshot(model) {
    compact(model);
    const {history,color,size,tool,base}=model;
    return {history,color,size,tool,base:base?.toDataURL('image/png')||null};
  }
  async function restore(saved) {
    const model=create();
    if(!saved)return model;
    const {history,color,size,tool,base}=saved;
    Object.assign(model,{history,color,size,tool});
    if(base){
      model.base=await new Promise((resolve,reject)=>{
        const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=base;
      });
      // Keep the same representation after loading so further strokes can be saved.
      const restored=model.base;
      model.base=document.createElement('canvas');
      model.base.width=model.canvas.width;model.base.height=model.canvas.height;
      model.base.getContext('2d').drawImage(restored,0,0,model.canvas.width,model.canvas.height);
    }
    repaint(model);return model;
  }
  function transform(model,zoom,x,y) {
    const mat=model.canvas.parentElement;
    if(!mat)return;
    model.zoom=Math.max(1,Math.min(4,zoom));
    model.x=Math.min(0,Math.max(x,mat.clientWidth*(1-model.zoom)));
    model.y=Math.min(0,Math.max(y,mat.clientHeight*(1-model.zoom)));
    if(model.zoom===1)model.pan=false;
    model.canvas.style.transform=`translate(${model.x}px,${model.y}px) scale(${model.zoom})`;
    mat.classList.toggle('ds-is-panning',model.pan);
    reflect(model);
  }
  function bind(model,mat) {
    const canvas=model.canvas, touches=new Map();
    let movement=null, blockTouch=false;
    const screen=e=>[e.clientX,e.clientY];
    function point(e) {
      const r=canvas.getBoundingClientRect();
      return [Math.round(Math.max(0,Math.min(canvas.width,(e.clientX-r.left)*canvas.width/r.width))*4)/4,
              Math.round(Math.max(0,Math.min(canvas.height,(e.clientY-r.top)*canvas.height/r.height))*4)/4];
    }
    function end(e,commit) {
      if(!model.active||(e&&e.pointerId!==model.active.id))return;
      const {op}=model.active;
      model.active=null;
      if(!commit){repaint(model);return;}
      if(op.tool==='fill'){
        if(!fillRegion(model,op.x,op.y,op.color))return;
      }else{
        if(e?.type==='pointerup')appendPoint(model,op,point(e));
        finishStroke(model,op);
      }
      model.history.push(op);model.ink=checkInk(model);changed(model);
    }
    function pinching(){
      const [a,b]=touches.values();
      return {center:midpoint(a,b),distance:Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]))};
    }
    mat.onpointerdown=e=>{
      if(![0,1].includes(e.button)||e.target!==canvas)return;
      e.preventDefault();
      mat.setPointerCapture(e.pointerId);
      if(e.pointerType==='touch'){
        touches.set(e.pointerId,screen(e));
        if(touches.size>=2){
          end(null,false);blockTouch=true;
          movement={kind:'pinch',...pinching(),zoom:model.zoom,x:model.x,y:model.y};
          return;
        }
        if(blockTouch)return;
      }
      if(model.active||movement)return;
      if(model.zoom>1&&(model.pan||e.button===1||e.shiftKey)){
        movement={kind:'pan',id:e.pointerId,center:screen(e),x:model.x,y:model.y};return;
      }
      if(e.button!==0)return;
      const [x,y]=point(e);
      if(model.tool==='fill'){
        model.active={id:e.pointerId,op:{tool:'fill',x,y,color:model.color}};return;
      }
      if(model.tool==='eraser'&&!model.ink)return;
      const op={tool:model.tool,color:model.color,width:widths[model.size]*(model.tool==='eraser'?2:1),points:[]};
      model.active={id:e.pointerId,op};
      appendPoint(model,op,[x,y]);
    };
    mat.onpointermove=e=>{
      if(touches.has(e.pointerId))touches.set(e.pointerId,screen(e));
      if(movement?.kind==='pinch'&&touches.size>=2){
        const {center,distance}=pinching(), r=mat.getBoundingClientRect();
        const zoom=Math.max(1,Math.min(4,movement.zoom*distance/movement.distance));
        const k=zoom/movement.zoom;
        transform(model,zoom,center[0]-r.left-(movement.center[0]-r.left-movement.x)*k,
                            center[1]-r.top-(movement.center[1]-r.top-movement.y)*k);
        return;
      }
      if(movement?.kind==='pan'&&movement.id===e.pointerId){
        transform(model,model.zoom,movement.x+e.clientX-movement.center[0],movement.y+e.clientY-movement.center[1]);return;
      }
      if(e.pointerId!==model.active?.id||model.active.op.tool==='fill')return;
      const op=model.active.op,samples=e.getCoalescedEvents?.()||[];
      // Keep the vector draft bounded even for very long uninterrupted strokes.
      if(op.points.length>3200)op.points=op.points.filter((_,i)=>i%2===0);
      for(const sample of samples)appendPoint(model,op,point(sample));
      appendPoint(model,op,point(e));
    };
    const exit=e=>{
      touches.delete(e.pointerId);
      if(!touches.size)blockTouch=false;
      if(movement?.id===e.pointerId||(movement?.kind==='pinch'&&touches.size<2))movement=null;
      end(e,e.type==='pointerup');
    };
    mat.onpointerup=mat.onpointercancel=mat.onlostpointercapture=exit;
    mat.addEventListener('wheel',e=>{
      e.preventDefault();
      if(model.active||movement)return;
      const r=mat.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
      const zoom=Math.max(1,Math.min(4,model.zoom*Math.exp(-e.deltaY*(e.deltaMode===1?.052:.0017))));
      const k=zoom/model.zoom;
      transform(model,zoom,x-(x-model.x)*k,y-(y-model.y)*k);
    },{passive:false});
    model.finish=()=>end(null,true);
  }
  function paper(model,onChange) {
    if(model.active)model.finish();
    const mat=element('div','ds-paper');
    model.changed=onChange;
    const c=model.canvas;
    c.id='painter-paper';c.className='ds-canvas';c.setAttribute('aria-label','画纸，可用鼠标或手指作画');
    mat.append(c);bind(model,mat);transform(model,model.zoom,model.x,model.y);
    return mat;
  }
  function toolbar(model) {
    const box=element('div','ds-tools');box.id='drawing-tools';box.setAttribute('aria-label','画像工具');
    function group(name,label) {
      const g=element('div','ds-group ds-'+name);g.setAttribute('role','group');g.setAttribute('aria-label',label);box.append(g);return g;
    }
    function button(parent,text,field,value,fn) {
      const b=element('button','ds-control',text);b.type='button';b.dataset[field]=value;
      b.addEventListener('click',fn);
      // A touch after a continuous drawing gesture may never produce a compatibility click.
      let touch=null;
      b.addEventListener('touchstart',e=>{touch=e.touches.length===1?e.touches[0]:null;},{passive:true});
      b.addEventListener('touchcancel',()=>{touch=null;});
      b.addEventListener('touchend',e=>{
        const end=e.changedTouches[0],start=touch;touch=null;
        if (!start||!end||start.identifier!==end.identifier||e.touches.length||!e.cancelable) return;
        if (Math.hypot(end.clientX-start.clientX,end.clientY-start.clientY)>9) return;
        if (!b.contains(document.elementFromPoint(end.clientX,end.clientY))) return;
        e.preventDefault();b.click();
      },{passive:false});
      parent.append(b);return b;
    }
    const modes=group('modes','绘画工具');
    for (const [tool,label] of [['pen','画笔'],['eraser','橡皮'],['fill','填色']]) {
      button(modes,label,'tool',tool,()=>{model.tool=tool;reflect(model);});
    }
    function pick(color) {
      model.color=color;
      if (model.tool==='eraser') model.tool='pen';
      reflect(model);
    }
    const swatches=group('colors','颜色');
    for (const [name,value] of colors) {
      const b=button(swatches,'','color',value,()=>pick(value));
      b.style.setProperty('--swatch',value);b.setAttribute('aria-label',name);b.title=name;
    }
    const label=element('label','ds-custom','＋');label.title='自选颜色';
    const input=element('input','ds-color-picker');input.type='color';input.setAttribute('aria-label','自选颜色');
    input.oninput=input.onchange=()=>pick(input.value);label.append(input);swatches.append(label);
    const sizes=group('sizes','笔触粗细');
    for (const [i,name] of ['细','中','粗'].entries()) {
      const b=button(sizes,name,'size',String(i),()=>{model.size=i;reflect(model);});
      b.setAttribute('aria-label',name+'笔触');
    }
    const history=group('history','修改画稿');
    button(history,'撤销','action','undo',()=>undo(model));
    button(history,'清空','action','clear',()=>{
      if (model.active || !model.ink) return;
      if (!model.confirmClear) {model.confirmClear=true;reflect(model);return;}
      clearPixels(model);model.history.push({tool:'clear'});model.ink=false;changed(model);
    });
    button(history,'取消','action','cancel-clear',()=>{model.confirmClear=false;reflect(model);});
    const viewport=group('viewport','画纸视野');
    button(viewport,'拖动画纸','action','pan',()=>{
      model.pan=!model.pan;transform(model,model.zoom,model.x,model.y);
    });
    button(viewport,'回全图','action','reset',()=>transform(model,1,0,0));
    model.confirmClear=false;model.tools=box;reflect(model);return box;
  }
  window.LycheePainterBoard={create,paper,toolbar,snapshot,restore,hasInk:model=>model.ink,
    picture:model=>model.canvas.toDataURL('image/png')};
})();
