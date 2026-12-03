(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./market-layout-25.js'));
  else root.LycheeMarketThirty = factory(root.LycheeMarketLayouts25);
})(typeof window === 'object' ? window : globalThis, function (layouts) {
  'use strict';
  const {cards} = layouts;
  const themes = ['siding','dispatch','loading','sorting','siding'];
  const roofEntry = action => 'TKGVF'.includes(action);
  const roofExit = action => 'UTKG'.includes(action);
  const rowLanes = [-1, 0, 1];
  const roofHeight = 3.15;
  const singleEntrances = [1,2,3,4,5,6,7,8,9,10,11,12,14,15,17,19,22,25,26,27,28,30];
  function make(kit) {
    const {writerAt, shuffled, speed, time, after, gearSizes} = kit;
    const schedules = new Map();
    function deckOrder(seed, cycle) {
      const key = seed+':'+cycle;
      if (schedules.has(key)) return schedules.get(key);
      // Match an actual high exit to each roof-only entrance. Left-hand decks
      // can accept either left-top card; both mixed-height forks can feed 29.
      const leftEnds=shuffled(seed,cycle,9127,[20,24]);
      const mixed=shuffled(seed,cycle,9151,[18,21]);
      const compatible=[[13,leftEnds[0]],[16,23,leftEnds[1]],[mixed[0],29],[mixed[1]],...singleEntrances.map(id=>[id])];
      const draws = shuffled(seed,cycle,2017,compatible);
      // Begin the first run with a centered, ground-level entrance.
      if (cycle===0) {
        const first=draws.findIndex(block => ['2'].includes(cards[block[0]-1][2][0]) && !roofEntry(cards[block[0]-1][3][0]));
        [draws[0],draws[first]]=[draws[first],draws[0]];
      }
      const deck=draws.flat();
      if(schedules.size>=20) schedules.delete(schedules.keys().next().value);
      schedules.set(key,deck);
      return deck;
    }
    function routesFor(card) {
      const route=(lanes,actions)=>({lanes:Array.from(lanes,n=>Number(n)-2),actions});
      return [route(card[2],card[3]), ...(card[4]?[route(card[4],card[5])]:[])];
    }
    const rewardCycles=new Map();
    function rewards(seed,cycle,order) {
      const key=seed+':'+cycle;
      if(rewardCycles.has(key))return rewardCycles.get(key);
      const candidates=[];
      const cycleStart=cycle*3100;
      // Try the drawn reward first. If no slot in a shuffled cycle has a safe
      // arrival, slide a reward along the same decision interval and try again.
      for(const fraction of [.64,.52,.76,.42,.85]){
        if(candidates.length)break;
        for(let slot=0;slot<order.length;slot++){
        const card=cards[order[slot]-1], i=card[7];
        if(i==null)continue;
        const beats=card[1], mark=beats[i]+fraction*((beats[i+1]??100)-beats[i]);
        const pickup=cycleStart+slot*100+mark;
        const land=after(pickup-.30,10), landSlot=Math.floor((land-cycleStart)/100);
        if(landSlot>=30)continue;
        const destination=cards[order[landSlot]-1], marks=destination[1], local=land-cycleStart-landSlot*100;
        const before=marks.findLastIndex(z=>z<=local), afterIndex=before+1;
        if(before<0 || afterIndex>=marks.length)continue;
        // Touch down on a street interval. Leave enough distance after a previous
        // action and enough time for a fresh jump or roll. A roof route on the
        // alternative branch requires a different reward bay.
        const routes=routesFor(destination);
        if(routes.some(r=>roofExit(r.actions[before])||roofEntry(r.actions[afterIndex])))continue;
        const v=speed(land), since=(local-marks[before])/v, until=(marks[afterIndex]-local)/v;
        const margin=Math.min(since-.18,until-.56);
        if(margin<0)continue;
        const r=routes[0],aim=local<(marks[before]+marks[afterIndex])/2?r.lanes[before]:r.lanes[afterIndex];
        candidates.push({slot,aim,margin,fraction});
        }
      }
      candidates.sort((a,b)=>b.margin-a.margin);
      const flights=candidates.filter((item,i)=>!i||Math.abs(item.slot-candidates[0].slot)>=8).slice(0,2);
      const result=new Map();
      let serial=0;
      for(let slot=0;slot<order.length;slot++){
        if(cards[order[slot]-1][7]==null)continue;
        const air=flights.find(site=>site.slot===slot);
        result.set(slot,air?{type:'flight',landingLane:air.aim,fraction:air.fraction}:{type:['shoes','magnet','board','multiplier'][serial++%4]});
      }
      if(rewardCycles.size>=20)rewardCycles.delete(rewardCycles.keys().next().value);
      rewardCycles.set(key,result);
      return result;
    }
    function describe(seed, distance) {
      const index=Math.max(0,Math.floor(distance/100)), start=index*100, end=start+100;
      const slot=index%31, cycle=Math.floor(index/31);
      const objects=[], {put,fruit,arc,roll}=writerAt(start,objects,seed);
      const localSpeed=z=>speed(start+z);
      const common={index,start,end,objects};
      function line(lane,at,count,y=.86) {
        const spacing=localSpeed(at)*.24;
        for(let i=0;i<count;i++) Object.assign(fruit(lane,at+i*spacing,y),{groundBand:start+at,straightClass:'ground',lineEnd:i===count-1});
      }
      if(slot===30){
        for(const lane of rowLanes){
          line(lane,7,6); if(lane===[0,-1,1][cycle%3]) arc(lane,48,48.4); else line(lane,41,6);
          line(lane,72,6);
        }
        return {...common,name:'market-rest',title:'果街缓冲',theme:'clearing',kind:4,isRest:true,designId:0,beats:[],routes:[]};
      }
      const order=deckOrder(seed,cycle), designId=order[slot], card=cards[designId-1];
      const [title,designBeats]=card, routes=routesFor(card), group=Math.floor((designId-1)/6);
      const prior=slot?routesFor(cards[order[slot-1]-1]):[];
      const beats=designBeats.slice();
      // A two-swipe entrance still needs its first low-bar cue to appear in
      // front of the new lane after the previous gate or a drop from its roof.
      if(routes.some(r=>r.actions[0]==='J' && prior.some(prev=>Math.abs(prev.lanes.at(-1)-r.lanes[0])===2 || roofExit(prev.actions.at(-1))))){
        beats[0]+=.22*localSpeed(beats[0]);
      }
      const rows=beats.map(()=>['X','X','X']);
      for(const {lanes,actions} of routes) lanes.forEach((lane,i)=>rows[i][lane+1]=actions[i]);
      for(const mark of card[6].split(' ').filter(Boolean)) rows[Number(mark.slice(0,-1))-1]['LCR'.indexOf(mark.at(-1))]='M';
      const chain='market-'+index;
      function platform(lane,a,b) {
        if(b-a<=.02) return;
        return Object.assign(put('parked',lane,a,b,[2.44,roofHeight]),{roofWagon:1,roofChain:chain,descentExit:true});
      }
      function slope(lane,a,b,descending=false) {
        return Object.assign(put('ramp',lane,a,b,[2.48,roofHeight]),{roofRamp:true,roofChain:chain,descending,descentExit:!descending});
      }
      function moving(lane,a,b,rideable) {
        const v=rideable ? localSpeed(a)*.47 : localSpeed(a)*1.38;
        const trigger=Math.max(0,a-15);
        const nose=a+v*time(start+trigger,start+a);
        const tail=b+v*time(start+trigger,start+b);
        return Object.assign(put('moving',lane,nose,tail,[2.42,roofHeight],trigger),
          {approachSpeed:v,meetStart:start+a,meetEnd:start+b,readDistance:nose-trigger,...(rideable?{roofChain:chain,roofWagon:1}:{})});
      }
      const next=slot<29?routesFor(cards[order[slot+1]-1]):[];
      const highOnly=routes.every(r=>roofEntry(r.actions[0]));
      const toHigh=next.length>0&&next.every(r=>roofEntry(r.actions[0]));
      const carriesTo=lane=>toHigh || next.some(r=>r.lanes[0]===lane&&roofEntry(r.actions[0]));
      for(const lane of rowLanes){
        for(let i=0;i<beats.length;i++){
          const action=rows[i][lane+1], mark=beats[i];
          if(action==='.') continue;
          let j=i;
          while('XTK'.includes(action)&&j+1<beats.length&&rows[j+1][lane+1]===action)j++;
          let a=mark-3.25, b=beats[j]+3.25;
          if(action==='X') {
            Object.assign(put('parked',lane,a,b,[2.42,roofHeight]),{trainWall:true,marketSeal:true});
          } else if(action==='M') moving(lane,a,b,false);
          else if(action==='J') {
            put('hurdle',lane,mark,mark+.40,[1.55,.86]); arc(lane,mark,mark+.40);
          } else if(action==='D'){
            put('beam',lane,mark,mark+.52,[1.625,2.45,1.029]);
            const gap=.19*localSpeed(mark); roll(lane,mark,[mark-gap,mark,mark+gap]);
          } else {
            if(roofEntry(action)) a=i===0?0:beats[i-1]+(mark-beats[i-1])*.34;
            if(roofExit(action)) b=j===beats.length-1?(carriesTo(lane)?(toHigh?104.5:100):Math.min(97,beats[j]+4.3))
              : beats[j]+(beats[j+1]-beats[j])*.66;
            // Keep same-lane supports flush at ramp ends. Overlap is only needed for a lateral transfer.
            if(i&&['U','V','F'].includes(rows[i-1][lane+1])&&roofExit(rows[i-1][lane+1])) a=(beats[i-1]+mark)/2;
            if(j+1<beats.length&&'UVF'.includes(rows[j+1][lane+1])&&roofEntry(rows[j+1][lane+1])) b=(beats[j]+beats[j+1])/2;
            if(action==='U'){
              if(j+1<beats.length && roofEntry(rows[j+1][lane+1]) && rows[j+1][lane+1]!=='X') b=(beats[j]+beats[j+1])/2;
              if(rows[j+1]?.[lane+1]==='V'){
                platform(lane,b-.55,b+.55); b-=.55;
              }
              slope(lane,a,b);
            } else if(action==='V'){
              if(i&&roofExit(rows[i-1][lane+1])) a=(beats[i-1]+mark)/2+(rows[i-1][lane+1]==='U'?.55:0);
              slope(lane,a,b,true);
            } else if(action==='F'){
              if(i&&roofExit(rows[i-1][lane+1])) a=(beats[i-1]+mark)/2;
              platform(lane,a,mark-1.5);
            } else if(action==='K') moving(lane,a,b,true);
            else {
              if(i===0&&!highOnly&&!prior.some(r=>r.lanes.at(-1)===lane&&roofExit(r.actions.at(-1)))){
                const entry=mark-1.5; slope(lane,3.4,entry);a=entry;
              }
              if(action==='G'){
                const half=Math.min(2.5,.20*localSpeed(mark));platform(lane,a,mark-half);platform(lane,mark+half,b);
              } else platform(lane,a,b);
            }
          }
          i=j;
        }
      }
      if(toHigh){
        // A fork can end on the street or on a wagon. Bring the lower branch
        // to deck level before the next card's explicitly elevated entrance.
        for(const r of routes){
          if(roofExit(r.actions.at(-1)))continue;
          const lane=r.lanes.at(-1);
          slope(lane,95,101);platform(lane,101,104.5);
        }
      }
      // Interpolate the visible stepping line through the same station marks as the approved drawing.
      function pose(route,z) {
        let i=0; while(i+1<beats.length&&z>beats[i+1]) i++;
        let lane=route.lanes[i];
        if(i+1<beats.length&&z>beats[i]){
          const middle=(beats[i]+beats[i+1])/2;
          const duration=.19*localSpeed(middle);
          const t=Math.max(0,Math.min(1,(z-middle)/duration+.5));
          lane+=(route.lanes[i+1]-lane)*t*t*(3-2*t);
        }
        const rail=Math.round(lane), world=start+z;
        let floor=0;
        for(const o of objects) {
          if(o.lane!==rail||o.trainWall||o.type==='coin')continue;
          if(o.type==='moving'&&o.roofChain) {
            const displacement=o.approachSpeed*time(o.launchAt,Math.max(o.launchAt,world));
            if(world>=o.start-displacement&&world<=o.end-displacement)floor=roofHeight;
          } else if(world>=o.start&&world<=o.end) {
            if(o.type==='parked') floor=Math.max(floor,o.height);
            if(o.type==='ramp'){const u=(world-o.start)/(o.end-o.start);floor=Math.max(floor,o.height*(o.descending?1-u:u));}
          }
        }
        return {lane,floor};
      }
      const seen=new Set();
      function placePathFruit(route,z,band,finish,tag='weaveBand',fold=false,straightClass=null,window=null){
        const {lane,floor}=pose(route,z);
        const key=z.toFixed(3)+':'+lane.toFixed(3);
        if(seen.has(key))return;
        seen.add(key);
        const pickup=fruit(lane,z,floor+.75);
        pickup[tag]=start+band;
        pickup.lineEnd=finish;
        if(fold)pickup.foldPath=true;
        if(straightClass){pickup.straightClass=straightClass;pickup.rowWindow=window;}
      }
      routes.forEach((route,ri)=>{
        // A painted return arrow needs a complete outward AND return fruit line.
        // Use a free middle landing so the fold cannot cut across a low-bar arc.
        const turn=route.lanes.findIndex((lane,i,lanes)=>i>0&&i+1<lanes.length&&route.actions[i]==='.'
          && lanes[i-1]===lanes[i+1]&&lane!==lanes[i-1]);
        if(turn>0){
          const a=(beats[turn-1]+beats[turn])/2,b=(beats[turn]+beats[turn+1])/2;
          const lead=.22*localSpeed(a),tail=.22*localSpeed(b);
          const marks=[a-lead,a,a+lead,beats[turn],b-tail,b,b+tail];
          marks.forEach((z,i)=>placePathFruit(route,z,marks[0],i===marks.length-1,'weaveBand',true));
          return;
        }
        const i=Math.min(1+ri,beats.length-2), a=beats[i]+3, b=beats[i+1]-3;
        const staysInLane=route.lanes[i]===route.lanes[i+1];
        const straightClass=staysInLane ? (roofExit(route.actions[i]) && roofEntry(route.actions[i+1]) ? 'roof' : 'ground') : null;
        const window={arm:ri,afterDrop:route.actions[i]==='F'?start+beats[i]-1.5:null,afterJump:'JG'.includes(route.actions[i])?start+beats[i]:null,
          beforeJump:'JG'.includes(route.actions[i+1])?start+beats[i+1]:null};
        const same=staysInLane&&route.actions[i]==='.'&&route.actions[i+1]==='.';
        if(same){
          const gap=Math.min((b-a)/5,.24*localSpeed(a)),first=(a+b)/2-2.5*gap;
          for(let n=0;n<6;n++)placePathFruit(route,first+gap*n,first,n===5,'groundBand',false,straightClass,window);
        }else {
          for(const f of [.19,.39,.59,.79])placePathFruit(route,a+(b-a)*f,a,f===.79,'weaveBand',false,straightClass,window);
        }
      });
      for(const [key,slot] of Object.entries(card[8]??{})){
        const roof=key==='roofReward', route=routes[slot.arm], beat=slot.beat;
        const center=beats[beat], lane=route.lanes[beat], band=start+center;
        // These are optional branch rewards; the ordinary line on the other
        // branch remains intact. The fixed pitch is applied in world space.
        for(let i=0;i<4;i++){
          const z=center+(i-1.5)*(roof?3.45:4.25);
          Object.assign(fruit(lane,z,(roof?roofHeight:0)+.75),{
            branchReward:key,rewardArm:slot.arm,[roof?'roofBand':'groundBand']:band,
            straightClass:roof?'roof':'ground',rowWindow:{arm:slot.arm},lineEnd:i===3
          });
        }
      }
      if(card[7]!=null) {
        const {type,landingLane,fraction=.64}=rewards(seed,cycle,order).get(slot);
        const i=card[7], z=beats[i]+fraction*((beats[i+1]??100)-beats[i]);
        const {lane,floor}=pose(routes.at(-1),z), dimensions=gearSizes[type];
        const reward=put(type,Math.round(lane),z,z+.55,[dimensions[0],dimensions[1],floor+dimensions[2]]);
        reward.trackFloor=floor;
        if(type==='flight'){
          reward.flightSeconds=10;
          reward.landingLane=landingLane;
          const launch=Math.round(lane), far=launch===-1?1:-1;
          const turns=[];
          let origin=launch;
          for(const target of [far,landingLane]){
            while(origin!==target){
              const lane=origin+Math.sign(target-origin);
              turns.push({from:origin,to:lane});
              origin=lane;
            }
          }
          // One fruit lies midway through each real .19 s sidestep. Leave a run
          // of stable fruit before the next cue and hold the landing lane at the end.
          const times=turns.map((_,i)=>.95+7.55*(6+Math.round(i*17/Math.max(1,turns.length-1)))/31);
          for(let n=0;n<32;n++){
            const dz=after(start+z,.95+7.55*n/31)-start;
            const elapsed=.95+7.55*n/31;
            let x=launch;
            for(let i=0;i<turns.length;i++){
              const t=Math.max(0,Math.min(1,(elapsed-times[i]+.095)/.19));
              x+=(turns[i].to-turns[i].from)*t*t*(3-2*t);
            }
            Object.assign(fruit(x,dz,5.72),{requiresGear:true,flightBand:start+z,lineEnd:n===31});
          }
        }
      }
      return {...common,name:'market-card-'+designId,title,theme:themes[group],kind:group,isRest:false,designId,designBeats,beats,routes};
    }
    return {describe};
  }
  // Compile the drawn decision windows into physical props. World speed stretches
  // the windows and the spaces between props, never the body of a vehicle.
  const MARKET_CAR_LENGTH={moving:18,parked:14,ramped:16};
  const MARKET_RAMP_LENGTH=7.2;
  function fitMarketVehicles(section,speedAt,elapsedAt) {
    const {objects,start,end,beats,designId}=section;
    const structural=new Set(['parked','moving','ramp']);
    const out=objects.filter(o=>!structural.has(o.type));
    const tops=[], ramps=objects.filter(o=>o.type==='ramp').map(o=>({...o,rampLength:MARKET_RAMP_LENGTH}));
    const incoming=objects.filter(o=>o.type==='moving');
    let platforms=objects.filter(o=>o.type==='parked'&&!o.trainWall).map(o=>({...o}));
    const walls=objects.filter(o=>o.type==='parked'&&o.trainWall);
    const transfers=[], streetTrains=[];
    function deck(lane,a,b){
      if(b-a<.02)return;
      tops.push({type:'parked',lane,start:a,end:b,y:2.48,height:.67,width:2.44,
        stationPlatform:true,deckStyle:'loading-platform',roofWagon:1,roofChain:'station-'+section.index,descentExit:true});
    }
    function car(lane,a,kind,source){
      const item={...source,type:'parked',lane,start:a,end:a+MARKET_CAR_LENGTH[kind],vehicleKind:kind,y:0,height:3.15,width:2.44};
      tops.push(item);
      return item;
    }
    function travelMarker(t,lo,hi){
      for(let n=0;n<32;n++){const mid=(lo+hi)/2;if(elapsedAt(mid)<t)lo=mid;else hi=mid;}
      return (lo+hi)/2;
    }
    function placeMoving(item,center){
      const v=item.approachSpeed,half=MARKET_CAR_LENGTH.moving/2;
      const front=center+v*(elapsedAt(center)-elapsedAt(item.launchAt))-half;
      const separation=z=>z+v*(elapsedAt(z)-elapsedAt(item.launchAt))-front;
      function meeting(t){
        let lo=center-24,hi=center+24;
        for(let i=0;i<32;i++){const mid=(lo+hi)/2;if(separation(mid)<t)lo=mid;else hi=mid;}return (lo+hi)/2;
      }
      return {...item,start:front,end:front+half*2,vehicleKind:'moving',meetStart:meeting(0),meetEnd:meeting(half*2),readDistance:front-item.launchAt};
    }
    for(const item of incoming){
      if(!item.roofChain){streetTrains.push(item);continue;}
      const route=section.routes[0], i=route.actions.indexOf('K');
      const center=start+beats[i], train=placeMoving(item,center);
      out.push(train);
      // Cross the short moving deck from a neighbouring loading apron. For the
      // two-beat left siding, return to the centre apron before joining the next
      // stationary left wagon. The ground alternative runs beneath that apron.
      const origin=route.lanes[i-1], entry=train.meetStart, exit=train.meetEnd;
      const nextLane=designId===29?origin:route.lanes[i+1];
      const inTime=elapsedAt(entry)-.10, outTime=elapsedAt(exit)-.10;
      const enter=travelMarker(inTime,start,center), leave=travelMarker(outTime,enter,end);
      const previousMark=start+beats[i-1], nextMark=start+beats[designId===29?i+2:i+1];
      const rejoin=designId===29?(start+beats[i+1]+nextMark)/2:null;
      const apron=(lane,a,b)=>platforms.push({type:'parked',lane,start:a,end:b,transferApron:true,y:2.48,height:.67,width:2.44});
      apron(origin,previousMark,entry+speedAt(entry)*.16);
      apron(nextLane,exit-speedAt(exit)*.17,rejoin==null?nextMark:rejoin+speedAt(rejoin)*.23);
      transfers.push({arm:0,fromLane:origin,rideLane:item.lane,exitLane:nextLane,center,enter,leave,rejoin,meets:[entry,exit],first:i,last:designId===29?i+1:i});
    }
    const structure={roofWagon:1,descentExit:true,roofChain:'market-'+section.index};
    for(const lane of [-1,0,1]){
      const spans=[];
      const pieces=platforms.filter(o=>o.lane===lane).sort((a,b)=>a.start-b.start);
      for(const p of pieces){
        const last=spans.at(-1);
        if(last&&last.end>=p.start-.04){last.end=Math.max(last.end,p.end);if(p.transferApron)last.aprons.push(p);}
        else spans.push({start:p.start,end:p.end,aprons:p.transferApron?[p]:[]});
      }
      for(const span of spans){
        const up=ramps.find(o=>!o.descending&&o.lane===lane&&Math.abs(o.end-span.start)<.06);
        const down=ramps.find(o=>o.descending&&o.lane===lane&&Math.abs(o.start-span.end)<.06);
        let a=span.start,b=span.end;
        // A short elevated handoff over the card boundary is an actual dock.
        // Moving its ramp backwards to fit a wagon can bury the new incline
        // in the preceding drop. The following card supplies the next vehicle.
        const handoff=up&&!down&&b>end&&b-a<16;
        if(!handoff&&(up||down)&&b-a<16){
          if(up&&down){const mid=(a+b)/2;a=mid-8;b=mid+8;}
          else if(up)a=b-16;
          else b=a+16;
        }
        if(up){up.end=a;up.start=a-MARKET_RAMP_LENGTH;}
        if(down){down.start=b;down.end=b+MARKET_RAMP_LENGTH;}
        let left=a,right=b;
        if(up&&!handoff){car(lane,left,'ramped',structure);left+=16;}
        if(down&&right-left>=16){
          if(!up||right-left>=22){right-=16;car(lane,right,'ramped',structure);}
        }
        // Do not put a carriage in an open transfer apron. Use a raised deck
        // with load-bearing side posts and clear space below for the street route.
        const apronOverlaps=span.aprons.some(o=>o.end>left&&o.start<right);
        if(!apronOverlaps&&right-left>=16){
          const length=right-left, count=Math.max(1,Math.floor(length/36));
          const gutter=(length-count*14)/(count+1);
          let at=left;
          for(let j=0;j<count;j++){
            const front=at+gutter;
            deck(lane,at,front);car(lane,front,'parked',structure);at=front+14;
          }
          deck(lane,at,right);
        }else deck(lane,left,right);
      }
    }
    for(const ramp of ramps){
      if(!ramp.descending)ramp.start=ramp.end-MARKET_RAMP_LENGTH;
      else ramp.end=ramp.start+MARKET_RAMP_LENGTH;
    }
    out.push(...ramps,...tops);
    function laneOnRoute(route,z){
      let j=0;
      while(j+1<beats.length && start+beats[j+1]<=z)j++;
      if(j+1===beats.length)return route.lanes[j];
      const mid=start+(beats[j]+beats[j+1])/2;
      const t=Math.max(0,Math.min(1,.5+(z-mid)/(.19*speedAt(mid))));
      return route.lanes[j]+(route.lanes[j+1]-route.lanes[j])*t*t*(3-2*t);
    }
    // An approaching train needs free rail all the way from its launch point.
    // Reserve physically occupied rail rather than checking only its spawn box.
    const runway=t=>[t.meetEnd-MARKET_CAR_LENGTH.moving-4,t.end];
    function routeClear(lane,a,b){
      for(let z=a-.45;z<=b+.45;z+=.22){
        if(section.routes.some(route=>Math.abs(laneOnRoute(route,z)-lane)<.66))return false;
      }
      return true;
    }
    function available(train){
      const [lo,hi]=runway(train);
      if(lo<start+1 || hi>end-1)return false;
      if(out.some(o=>{
        if(o.lane!==train.lane || !structural.has(o.type))return false;
        const [a,b]=o.type==='moving'?runway(o):[o.start,o.end];
        return a<hi+1&&b>lo-1;
      }))return false;
      return routeClear(train.lane,train.meetStart,train.meetEnd);
    }
    for(const source of streetTrains){
      const center=(source.meetStart+source.meetEnd)/2, v=speedAt(center);
      let placed=null;
      for(const shift of [0,-.18,.18,-.4,.4,-.65,.65,-.9,.9]){
        const mark=center+shift*v;
        if(mark<start || mark>end)continue;
        for(const warning of [1.25,.95]){
          const launch=Math.max(start,Math.min(mark-.75*v, Math.max(source.launchAt,mark-warning*v)));
          const train=placeMoving({...source,launchAt:launch},mark);
          if(available(train)){placed=train;break;}
        }
        if(placed)break;
      }
      if(placed)out.push(placed);
      else {
        // A blocked siding cannot dispatch a train through a standing wagon.
        // Keep its marked lane closed using a real handcart where the rail is clear.
        const a=center-.8,b=center+.8;
        if(routeClear(source.lane,a,b)&&!out.some(o=>o.lane===source.lane&&structural.has(o.type)
          &&(o.type==='moving'?runway(o)[0]:o.start)<b+1 && o.end>a-1))
          out.push({type:'cart',variant:'loading-cart',lane:source.lane,start:a,end:b,
            y:0,width:1.72,height:2.42,dispatchBlocked:true});
      }
    }
    for(const wall of walls){
      let lo=Math.max(start+.65,wall.start), hi=Math.min(end-.65,wall.end);
      const length=MARKET_CAR_LENGTH.parked;
      const count=Math.max(1,Math.floor((hi-lo+12)/(length+12)));
      for(let j=0;j<count;j++){
        let front=count===1?(lo+hi-length)/2:lo+j*(hi-lo-length)/(count-1);
        // The seam belongs to both possible exits and entrances. Leave enough
        // room for two touch swipes before the first and after the last wall.
        const seam=Math.max(4.2,speedAt(start)*.32);
        if(hi-lo<length && (front<start+seam || front+length>end-seam))continue;
        front=Math.max(start+seam,Math.min(front,end-seam-length));
        const back=front+length;
        const obstructs=out.some(o=>{
          if(o.lane!==wall.lane||!structural.has(o.type)&&o.type!=='cart')return false;
          // A moving body occupies the corridor from its parked spawn through
          // the rear passing the player. Keep its rail free of siding walls.
          const near=o.type==='moving'?o.meetEnd-MARKET_CAR_LENGTH.moving-3:o.start;
          return near<back+2.2&&o.end>front-2.2;
        });
        if(obstructs)continue;
        if(routeClear(wall.lane,front,back))out.push({...wall,start:front,end:back,vehicleKind:'parked'});
        else {
          const center=(front+back)/2,a=center-.8,b=center+.8;
          if(routeClear(wall.lane,a,b))out.push({type:'cart',variant:'loading-cart',lane:wall.lane,
            start:a,end:b,y:0,width:1.72,height:2.42,shortSiding:true});
        }
      }
    }
    return {objects:out,rideTransfers:transfers};
  }

  return {make,cards,fitMarketVehicles};
});
