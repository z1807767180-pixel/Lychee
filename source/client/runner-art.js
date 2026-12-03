/* Original canvas illustrations for the orchard runner. Coordinates are in a 360 × 600 scene. */
(() => {
  'use strict';
  const W=360,H=600,horizon=200,feet=484;
  const ink='#384d39',bark='#684b31';
  function shape(c,points,fill,stroke,lineWidth=1){
    c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();
    if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=lineWidth;c.stroke();}
  }
  function oval(c,x,y,rx,ry,color,angle=0,stroke){
    c.beginPath();c.ellipse(x,y,rx,ry,angle,0,Math.PI*2);c.fillStyle=color;c.fill();
    if(stroke){c.lineWidth=1.2;c.strokeStyle=stroke;c.stroke();}
  }
  function line(c,points,color,width){
    c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
    c.lineWidth=width;c.strokeStyle=color;c.stroke();
  }
  function rand(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
  function sprite(w,h,draw){
    const img=document.createElement('canvas');img.width=w*2;img.height=h*2;
    const c=img.getContext('2d');c.scale(2,2);c.lineCap='round';c.lineJoin='round';draw(c);return img;
  }
  function lychee(c,x,y,r){
    line(c,[[x,y-r*.6],[x+r*.24,y-r*1.65]],'#58603b',r*.17);
    oval(c,x+r*.58,y-r*1.35,r*.64,r*.23,'#537746',-.47);
    oval(c,x,y,r*.95,r,'#b94d49',-.15,'#8c4140');oval(c,x-r*.18,y-r*.16,r*.7,r*.72,'#e87963',-.3);
    for(const [dx,dy] of [[-.38,0],[-.12,-.34],[.22,-.15],[0,.25],[.42,.28],[-.32,.48]])line(c,[[x+r*dx,y+r*dy],[x+r*(dx+.15),y+r*(dy-.08)]],'#f6b297',Math.max(.55,r*.10));
  }
  function tree(seed){
    return sprite(126,140,c=>{
      const next=rand(seed);
      shape(c,[[53,139],[57,107],[53,76],[39,62],[43,56],[59,68],[71,44],[77,48],[65,80],[66,106],[74,139]],bark,'#534932',1);
      line(c,[[60,134],[61,104],[58,84]],'#ad8150',2.3);
      for(const [x,y,rx,ry] of [[28,58,25,20],[47,33,33,27],[77,24,30,21],[97,44,26,22],[93,62,24,18],[58,57,34,24]]){
        oval(c,x,y+3,rx,ry,'#496746');oval(c,x-1,y,rx*.95,ry*.88,'#74904b');oval(c,x-4,y-4,rx*.78,ry*.65,'#92a754');
      }
      for(let i=0;i<135;i++){
        const x=7+next()*110,y=8+next()*67;
        if(((x-63)/56)**2+((y-44)/35)**2>1)continue;
        oval(c,x,y,2+next()*4,1+next()*1.3,['#a6b967','#bec577','#617e46','#849a50'][i%4],next()-.5);
      }
      for(const [x,y] of [[20,57],[34,69],[50,41],[77,65],[97,48],[83,28],[65,72],[106,61]]){
        lychee(c,x-2,y,3.4);lychee(c,x+2,y+3,3.2);
      }
    });
  }
  const background=sprite(W,H,c=>{
    const sky=c.createLinearGradient(0,0,0,230);sky.addColorStop(0,'#95c9c1');sky.addColorStop(.55,'#e6dfb3');sky.addColorStop(1,'#f9dfa2');
    c.fillStyle=sky;c.fillRect(0,0,W,H);
    oval(c,248,83,29,29,'#fff0ba');oval(c,248,83,36,36,'#fff0ba32');
    for(const [x,y,s] of [[27,83,.9],[126,49,.65],[304,105,.7],[170,92,.38]]){
      oval(c,x,y,36*s,4*s,'#f8edd5');oval(c,x+8*s,y-2*s,18*s,5*s,'#f8edd5');oval(c,x-9*s,y+3*s,40*s,1.3*s,'#e6e9cd');
    }
    for(const [base,col,amp,phase] of [[158,'#a4bc9b',33,0],[176,'#85a789',25,1.8],[189,'#6b9478',17,3.6]]){
      const pts=[[0,210]];for(let x=-4;x<370;x+=4)pts.push([x,base-amp*(.45+.22*Math.sin(x*.042+phase)+.31*Math.sin(x*.021+phase)+.075*Math.cos(x*.121))]);
      pts.push([364,211]);shape(c,pts,col);
    }
    // Lime plaster walls and overlapping grey tile eaves at the end of the field.
    c.fillStyle='#ecd19d';c.fillRect(127,156,39,29);c.fillStyle='#f8e1ab';c.fillRect(160,161,38,23);
    shape(c,[[121,158],[130,150],[157,148],[171,155],[167,159]],'#5c7265');
    shape(c,[[156,162],[164,155],[190,155],[202,161],[198,164]],'#607168');
    c.fillStyle='#9e7952';c.fillRect(137,168,8,17);c.fillRect(177,171,7,9);
    const hedge=rand(28);
    for(let x=0;x<370;x+=5){const y=181+3*Math.sin(x*.042);oval(c,x,y,5+hedge()*6,2+hedge()*4,x%3?'#729063':'#81996c');}
    shape(c,[[0,183],[74,186],[161,184],[214,185],[299,182],[360,185],[360,199],[0,199]],'#8fa56d');
    for(let x=0;x<370;x+=8)line(c,[[x,190+hedge()*3],[x+4,190+hedge()*3]],'#acb67e',.7);
    c.fillStyle='#a9b56c';c.fillRect(0,194,360,406);
    const next=rand(512);for(let i=0;i<1150;i++){const x=next()*W,y=195+next()*410;oval(c,x,y,.5+(y-190)*.007,.3+(y-190)*.003,['#899951','#bec67c','#ccca82'][i%3]);}
    const path=c.createLinearGradient(0,195,0,600);path.addColorStop(0,'#e7d7a4');path.addColorStop(1,'#d9b078');
    shape(c,[[172,196],[188,196],[433,600],[-73,600]],path);
    for(const [a,b,fill] of [[-.52,-.45,'#f1c98b'],[.44,.51,'#ba9866'],[-1.52,-1.46,'#9e915e'],[1.46,1.52,'#9e915e']]){
      shape(c,[[180+a*3,198],[180+b*3,198],[180+b*171,600],[180+a*171,600]],fill);
    }
    for(let i=0;i<1250;i++){const y=200+next()*400,span=(y-196)*.62,x=180+(next()*2-1)*span;
      oval(c,x,y,.26+next()*Math.max(.3,(y-194)*.005),.24+next()*.5,i%3?'#ffffff1f':'#866f4a22');}
    // Silhouette of a pair of swallows; readable even behind the start panel.
    for(const [x,y] of [[180,78],[191,74]])line(c,[[x-3,y-1],[x,y],[x+3,y-2]],'#6c8174',.9);
  });
  const trees=[tree(44),tree(19)];
  const objects={
    fruit:sprite(52,80,c=>{oval(c,26,40,22,22,'#ffe8a22e');lychee(c,24,36,11);lychee(c,33,41,6);}),
    hurdle:sprite(78,82,c=>{
      for(const x of [9,64]){shape(c,[[x,80],[x,51],[x+5,49],[x+7,80]],'#78603d',bark);}
      shape(c,[[3,44],[70,44],[75,48],[75,65],[4,65]],'#b07846',bark,2);
      shape(c,[[3,44],[70,44],[75,48],[4,49]],'#e2b778');line(c,[[6,61],[71,61]],'#e8b779',1.5);
      for(const x of [16,36,56])shape(c,[[x-5,57],[x,50],[x+5,57],[x+2,57],[x,54],[x-2,57]],'#fff2d4');
      for(const x of [9,68])oval(c,x,53,1.3,1.3,'#664d35');
    }),
    arch:sprite(78,82,c=>{
      for(const x of [4,68]){line(c,[[x,80],[x+2,16]],bark,6);line(c,[[x+1,76],[x+2,16]],'#bc9e64',2);}
      line(c,[[3,15],[25,12],[50,18],[76,14]],'#637841',7);
      for(let i=0;i<11;i++){const x=6+i*6.5;oval(c,x,15+Math.sin(i)*3,7,3,'#819649',i%2?.6:-.5);}
      shape(c,[[20,14],[57,16],[56,30],[39,33],[20,28]],'#aa4d40','#884335');
      for(const x of [31,43])line(c,[[x-3,21],[x,25],[x+3,21]],'#ffe9c3',1.7);
      lychee(c,11,23,3);lychee(c,63,19,3);
    }),
    basket:sprite(78,82,c=>{
      oval(c,38,48,30,17,'#9d6b3e',0,bark);
      for(const [x,y] of [[21,42],[36,34],[54,40],[26,49],[43,44],[57,49]])lychee(c,x,y,7);
      shape(c,[[7,48],[69,48],[60,77],[19,77]],'#bb8b4e',bark,1.8);
      for(let y=51;y<75;y+=5)line(c,[[12+(y-51)*.3,y],[65-(y-51)*.3,y]],'#87673d',1);
      for(let x=15;x<66;x+=8)line(c,[[x,50],[x+(38-x)*.2,75]],'#e4b871',1.4);
      line(c,[[8,48],[69,48]],'#dfb069',4);
    })
  };
  function gardener(c,x,ground,jump,slide,time){
    const swing=Math.sin(time*11);
    oval(c,x,ground+1,17-jump*4,4,'#604c362f');
    c.save();c.translate(x,ground-jump*72);c.scale(1,1-slide*.45);
    for(const side of [-1,1]){
      line(c,[[side*6,-17],[side*8,-9+side*swing*3],[side*8,side*swing*3-2]],'#364e42',6);
      oval(c,side*8,-2+side*swing*3,5,3.4,'#6f4a34');
      line(c,[[side*10,-36],[side*15,-28+side*swing*5],[side*15,-24+side*swing*5]],'#637f62',6);
      oval(c,side*15,-23+side*swing*5,3,3.6,'#bd825b');
    }
    shape(c,[[-11,-38],[-7,-42],[7,-42],[11,-38],[14,-16],[9,-13],[-12,-15]],'#6d947c',ink,1.4);
    oval(c,0,-45,10.8,10.3,'#4e4a35');lychee(c,9,-55,4);
    shape(c,[[-9,-38],[9,-38],[3,-32],[-2,-27],[-4,-34]],'#ab4c43','#88463b');
    shape(c,[[-10,-29],[8,-29],[7,-17],[3,-13],[-6,-15]],'#c59961','#72543a',1.2);
    for(let y=-26;y<-16;y+=3)line(c,[[-8,y],[6,y+1]],'#996f44',1);
    line(c,[[-8,-36],[-8,-28]],'#d9bb82',2);line(c,[[7,-36],[7,-28]],'#d9bb82',2);
    oval(c,0,-49,21,5.3,'#ba8b4f',-.02,'#70573b');oval(c,0,-50.3,20.5,4.6,'#e2be75');
    oval(c,0,-53.5,12,8,'#d4aa61',0,'#a0804d');oval(c,-2,-55,9.3,5.5,'#e7c77d');
    line(c,[[-12,-50],[-6,-48.5],[4,-48.3],[12,-50]],'#ad5343',2.4);
    oval(c,9,-61.4,5.3,2.2,'#67874f',-.58);c.restore();
  }
  function position(lane,z){
    const scale=12/(12+Math.max(-4,z));
    return {x:180+lane*107*scale,y:horizon+(feet-horizon)*scale,s:scale};
  }
  function draw(ctx,state){
    const {distance,lane,jump,slide,objects:items,time,glow}=state;
    ctx.drawImage(background,0,0,W,H);
    for(let i=10;i>=0;i--){
      const z=i*11-distance%11-1;if(z<-4)continue;
      const {y,s}=position(0,z);
      for(const sign of [-1,1]){
        const cycle=Math.floor(distance/11)+i,off=(cycle%3)*4;
        const x=180+sign*(188+off)*s;
        const img=trees[(cycle+(sign===1?1:0))%2];
        ctx.drawImage(img,x-74*s,y-162*s,148*s,162*s);
      }
    }
    for(let i=12;i>=0;i--){
      const z=i*5-distance%5;if(z<-4)continue;
      const a=position(0,z),b=position(0,z+5);
      for(const side of [-1,1]){
        const xa=180+side*163*a.s,xb=180+side*163*b.s;
        line(ctx,[[xa,a.y-12*a.s],[xb,b.y-12*b.s]],'#a3895a',Math.max(.5,2.3*a.s));
        line(ctx,[[xa,a.y],[xa,a.y-20*a.s]],'#8d7754',Math.max(.5,4*a.s));
      }
    }
    for(let i=items.length-1;i>=0;i--){
      const item=items[i],z=item.at-distance;if(z<-3.7||z>92||item.collected)continue;
      const p=position(item.lane,z),fruit=item.type==='fruit',w=(fruit?49:87)*p.s,h=(fruit?75:91)*p.s;
      oval(ctx,p.x,p.y,w*.39,Math.max(.6,3.7*p.s),'#6f58382b');
      const bob=fruit?Math.sin(time*3+item.at)*2*p.s:0;
      ctx.drawImage(objects[item.type],p.x-w/2,p.y-h+bob,w,h);
    }
    gardener(ctx,180+lane*107,feet,jump,slide,time);
    if(glow>0){const t=1-glow;for(let i=0;i<6;i++){
      const a=i*1.05,dx=Math.cos(a)*(8+18*t),dy=Math.sin(a)*(8+14*t);
      oval(ctx,180+lane*107+dx,feet-32-14*t+dy,Math.max(.4,2*glow),Math.max(.4,2*glow),'#fff0a5');
    }}
  }
  window.LycheeRunnerArt=Object.freeze({draw,width:W,height:H});
})();
