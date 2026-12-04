import assert from 'node:assert/strict';
import test from 'node:test';
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {createApp} from '../server/index.mjs';
import {createPainterGame,painterVerdict} from '../server/painter-game.mjs';
import {painterPixels} from '../server/painter-pixels.mjs';
import {createPainterProvider,validateAiCase} from '../server/painter-provider.mjs';
import {seedCases,witnesses} from '../server/painter-cases.mjs';
import {startTursoFixture} from './turso-fixture.mjs';

const python=process.platform==='win32'?'python':'python3';
const fixtures=JSON.parse(execFileSync(python,[fileURLToPath(new URL('./painter-sketch-fixtures.py',import.meta.url))],{encoding:'utf8'}));
const origin='https://painter.test';
const image=name=>'data:image/png;base64,'+fixtures[name];
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const drawing={history:[{tool:'pen',color:'#362a20',width:10,points:[[120,120],[160,185],[230,260]]}],color:'#362a20',size:1,tool:'pen',base:null};
function connect(handler) {
  return (url,body,cookie='')=>handler(new Request(origin+url,{
    method:body?'POST':'GET',headers:{origin,cookie,'content-type':'application/json'},body:body&&JSON.stringify(body)}));
}
const query=(id,extra={})=>'/api/v8/painter?'+new URLSearchParams({accountId:id,...extra});

test('评画实际读取 PNG，校准颜色、粗形、反例、恰好通过和刚差一档',async()=>{
  const evaluate=painterPixels();
  const expected={first:[2,0,0],light:[2,2,0],colorRough:[2,2,0],knob:[2,0,2],halfKnob:[2,0,1],near:[2,1,0],ordinaryFruit:[0,0,0],dot:[0,0,0],
    fruit:[2,2,0],fruitColor:[2,2,0]};
  for(const [name,levels] of Object.entries(expected)){
    const {levels:observed}=await evaluate({caseId:name.startsWith('fruit')?'rain-fruit':'night-lamp',drawing:fixtures[name]});
    assert.deepEqual(observed,levels,name);
  }
  assert.deepEqual(await evaluate({caseId:'night-lamp',drawing:fixtures.blank}),{empty:true});
  assert.equal(painterVerdict(expected.knob).total,60);
  assert.equal(painterVerdict(expected.knob).passed,true);
  assert.equal(painterVerdict(expected.halfKnob).total,50);
  assert.equal(painterVerdict(expected.halfKnob).passed,false);
  assert.equal(painterVerdict(expected.near).total,60);
  assert.equal(Object.keys(witnesses).length,12);
  for(const c of seedCases){
    assert.equal(new Set(c.clues.map(x=>x.witness)).size,3);
    assert.equal(new Set(c.clues.map(x=>x.feature)).size,3);
    const buf=await readFile(new URL('../server/painter-'+c.image+'.webp',import.meta.url));
    assert.equal(buf.subarray(8,12).toString(),'WEBP');
  }
});

for(const storage of ['sqlite','turso']){
  test('正式账号入口、草稿、一次补画、原图画册、匿名及跨账号隔离 '+storage,async()=>{
    const dir=await mkdtemp(join(tmpdir(),'lychee-painter-api-'));
    const fixture=storage==='turso'?await startTursoFixture({databasePath:join(dir,'fixture.sqlite')}):null;
    const options={origin,storage,dataDir:dir,webRoot:fileURLToPath(new URL('../local-trial/',import.meta.url)),
      turso:fixture?{url:fixture.url,authToken:fixture.authToken}:undefined};
    let app=await createApp(options);
    const call=connect(r=>app.handle(r));
    async function user(name){
      const r=await call('/api/v640/account',{mode:'register',name,password:randomUUID()});
      assert.equal(r.status,200);
      const cookie=r.headers.getSetCookie()[0].split(';')[0];
      const {account}=await (await call('/api/v640/workspace',null,cookie)).json();
      return {id:account.id,cookie};
    }
    const get=(u,extra)=>call(query(u.id,extra),null,u.cookie);
    const state=async u=>(await get(u)).json();
    const post=(u,s,op,extra={})=>call(query(u.id),{round:s.round?.id,rev:s.rev,op,...extra},u.cookie);
    async function act(u,s,op,extra={},status=200){
      const r=await post(u,s,op,extra);const body=await r.json();
      assert.equal(r.status,status,JSON.stringify([op,body.error,body.round?.stage]));
      return body;
    }
    async function settle(u){
      for(let i=0;i<90;i++){
        const s=await state(u);
        if(s.round.stage!=='checking')return s;
        await pause(45);
      }
      throw Error('painter timed out');
    }
    try{
      const [a,b]=await Promise.all([user('小画家甲'),user('小画家乙')]);
      assert.equal((await call(query(a.id))).status,401);
      assert.equal((await call(query(a.id),null,b.cookie)).status,403);
      const initial=await state(a);
      let s=await act(a,initial,'start');
      assert.equal(s.round.title,'夜市的亮光');
      assert.equal(s.round.guide,true);
      const first=s.round.id;
      assert.match(s.round.clues[1].line,/账本/);
      const firstPublic=JSON.stringify(s);
      for(const secret of ['梨形台灯','@1','night-lamp','answer','target','parts','total']){
        assert.ok(!firstPublic.includes(secret),secret);
      }
      assert.equal((await get(a,{view:'answer',round:first})).status,404);
      assert.equal((await get(b,{view:'drawing',round:first})).status,404);
      s=await act(a,s,'save',{draft:drawing,clue:1,seen:[0,1],guideDone:true});
      assert.equal(s.round.guide,false);
      assert.deepEqual(s.round.draft,drawing);
      await app.close();
      app=await createApp(options);
      s=await state(a);
      assert.deepEqual(s.round.draft,drawing);
      assert.deepEqual(s.round.seen,[0,1]);
      assert.equal((await state(b)).round,null);
      const wrong=await post(a,s,'submit',{picture:'data:image/jpeg;base64,000'});
      assert.equal(wrong.status,400);
      const submissions=await Promise.all([post(a,s,'submit',{picture:image('first')}),post(a,s,'submit',{picture:image('first')})]);
      assert.ok(submissions.some(r=>r.status===202));
      s=await settle(a);
      assert.equal(s.round.stage,'hint');
      assert.match(s.round.hint.line,/朝桌面/);
      assert.equal((await get(a,{view:'answer',round:first})).status,404);
      const firstDrawing=await fetchLocal(s.round.drawing,a);
      assert.equal(firstDrawing.toString('base64'),fixtures.first);
      s=await act(a,s,'retry');
      assert.deepEqual(s.round.draft,drawing);
      await act(a,s,'retry');
      await post(a,s,'submit',{picture:image('knob')});
      s=await settle(a);
      assert.equal(s.round.outcome,'caught');
      assert.equal(s.round.target.name,'梨形台灯');
      assert.equal(JSON.stringify(s).includes('total'),false);
      assert.equal((await fetchLocal(s.round.drawing,a)).toString('base64'),fixtures.knob);
      const target=await get(a,{view:'answer',round:first});
      assert.equal(target.headers.get('cache-control'),'private, no-store');
      assert.equal(target.headers.get('content-type'),'image/webp');
      assert.equal((await get(b,{view:'answer',round:first})).status,404);
      assert.equal((await get(b,{view:'result',round:first})).status,404);
      const c=await act(a,s,'next');
      assert.notEqual(c.round.title,s.round.title);
      assert.equal(c.round.draft,null);
      const gallery=await (await get(a,{view:'gallery'})).json();
      assert.equal(gallery.items[0].id,first);
      assert.equal((await fetchLocal(gallery.items[0].thumbnail,a)).toString('base64'),fixtures.knob);
      assert.deepEqual((await (await get(b,{view:'gallery'})).json()).items,[]);

      let another=await act(b,await state(b),'start');
      await act(b,another,'submit',{picture:image('dot')},202);
      another=await settle(b);
      assert.equal(another.round.stage,'hint');
      another=await act(b,another,'reveal');
      assert.equal(another.round.outcome,'revealed');
      assert.equal((await fetchLocal(another.round.drawing,b)).toString('base64'),fixtures.dot);
    }finally{
      await app.close();
      if(fixture)await fixture.close();
      await rm(dir,{recursive:true,force:true});
    }
    async function fetchLocal(path,u){
      const r=await call(path,null,u.cookie);assert.equal(r.status,200);return Buffer.from(await r.arrayBuffer());
    }
  });
}

const aiCase={
  title:'晨跑前的老院门',scene:'院子还没开门，晨练的人绕到后墙，各从一个地方看到等人接走的物件。',
  category:'日常旅行物件',
  target:{name:'带轮的手提箱',aliases:['行李箱','拉杆箱'],description:'一只立着的红色矩形箱子，顶部伸出拉杆形成细长的倒 U，底部在两侧各有黑色小轮。',story:'主人绕回后墙，从晨练的人手中接过遗失的物件。'},
  clues:[
    {witness:'he',line:'我进门找扫把，侧眼见它像立起来的一块四方板子。',feature:'立起的矩形主体',clear:'主体立着且有四方轮廓',partial:'轮廓近似长方形',hint:'把宽扁的一面竖起来，边上略方也可以。'},
    {witness:'zhou',line:'我在楼上垫花盆，低头见顶上两根细条连着一条横梁。',feature:'顶部倒 U 拉柄',clear:'顶端有两个立边加一个横边',partial:'上方出现突起把手',hint:'把竖起的两根细条用上面那一横连起来。'},
    {witness:'chen',line:'我蹲着系鞋带，看见底下分开的两个小圆在地上滚。',feature:'底部两个车轮',clear:'底部两旁各有一个圆轮',partial:'底面见到一个小轮',hint:'在最下面两边各添一个小圆，留一点间隔。'},
  ]
};
test('方舟视觉沿用现行图片输入并兼容代码围栏中的 JSON',async()=>{
  const env={LYCHEE_ENABLE_PROVIDER_CALLS:'1',LYCHEE_ENABLE_DIET_VISION:'1',
    ARK_API_KEY:'fixture-ark',DEEPSEEK_API_KEY:'fixture-deepseek',LYCHEE_DIET_VISION_MODEL:'fixture-existing-ark-endpoint'};
  const provider=createPainterProvider(env,null,async(url,options)=>{
    assert.equal(url,'https://ark.cn-beijing.volces.com/api/v3/chat/completions');
    const body=JSON.parse(options.body);
    assert.equal(body.model,env.LYCHEE_DIET_VISION_MODEL);
    assert.equal(body.response_format,undefined);
    assert.equal(body.messages.at(-1).content[1].image_url.url,image('knob'));
    return Response.json({choices:[{message:{content:['```json','{"levels":[2,0,2]}','```'].join('\n')}}]});
  });
  assert.equal(provider.canJudge(randomUUID()),true);
  assert.deepEqual(await provider.judge(aiCase,image('knob')),{levels:[2,0,2]});
});

test('使用真实适配器、两实例共用领取和配额，保留已生成图并审核后入库',async()=>{
  assert.equal(validateAiCase(aiCase).title,aiCase.title);
  const leak=structuredClone(aiCase);leak.clues[0].line+='是行李箱';
  assert.throws(()=>validateAiCase(leak),/public text/);
  const dir=await mkdtemp(join(tmpdir(),'lychee-painter-provider-'));
  const quotaFile=join(dir,'accounts.sqlite'), db=new DatabaseSync(quotaFile);
  const execute=(sql,args)=>{
    const s=db.prepare(sql);return s.columns().length?{rows:s.all(...args)}:{rows:[],rowsAffected:s.run(...args).changes};
  };
  const env={...process.env,LYCHEE_ENABLE_PROVIDER_CALLS:'1',LYCHEE_ENABLE_DIET_VISION:'1',
    LYCHEE_PAINTER_GENERATION_DAILY_LIMIT:'3',LYCHEE_PAINTER_VISION_DAILY_LIMIT:'2',LYCHEE_PROVIDER_GARDEN_ID:'registered-with-daily-limits',
    LYCHEE_ACCOUNT_AI_QUOTAS:'1',DEEPSEEK_API_KEY:'fixture-text',ARK_API_KEY:'fixture-art',ARK_IMAGE_MODEL:'fixture-seedream'};
  delete env.LYCHEE_PAINTER_VISION_MODEL;
  delete env.LYCHEE_DIET_VISION_MODEL;
  delete env.LYCHEE_ENABLE_PAINTER_GENERATION;
  let failAudit=true,failJudge=true,now=Date.now();
  const messages=[];
  const completions=payload=>Response.json({choices:[{message:{content:JSON.stringify(payload)}}]});
  const pixels=painterPixels(env);
  const provider=createPainterProvider(env,pixels,async(url,options)=>{
    const payload=JSON.parse(options.body);
    if(url.endsWith('/images/generations')){
      messages.push('draw');assert.equal(payload.model,'fixture-seedream');
      assert.equal(payload.sequential_image_generation,'disabled');
      assert.match(payload.prompt,/带轮的手提箱/);
      assert.doesNotMatch(payload.prompt,/晨跑前的老院门/);
      return Response.json({data:[{b64_json:fixtures.light}]});
    }
    assert.equal(url,'https://api.deepseek.com/chat/completions');
    const content=payload.messages.at(-1).content;
    if(typeof content==='string'){messages.push('design');return completions(aiCase);}
    const picture=content[1].image_url.url;
    if(picture.startsWith('data:image/webp;')){
      messages.push('review');
      if(failAudit)return Response.json({error:'fixture'}, {status:503});
      return completions({oneTarget:true,featuresVisible:true,threeIndependentMarks:true,fairTogether:true,
        hintDrawable:true,rubricMatches:true,noReveal:true,newConcept:true,marks:['方形轮廓','上方倒U形','底部两只分开的圆轮']});
    }
    messages.push('judge');assert.equal(picture,image('knob'));
    if(failJudge)return completions({levels:[2,42,2]});
    return completions({levels:[2,0,2]});
  });
  const a=randomUUID(),b=randomUUID(),ga=randomUUID(),gb=randomUUID();
  const options={execute,env,pixels,provider,now:()=>now,pick:n=>n-1,quotaConfig:{quotaFile}};
  const g1=createPainterGame(options),g2=createPainterGame(options);
  async function call(g,u,scope,body,extra){
    const r=await g.handle(new Request(origin+query(u,extra),{method:body?'POST':'GET',body:body&&JSON.stringify(body),headers:{'content-type':'application/json'}}),u,scope);
    return {status:r.status,data:await r.json()};
  }
  const state=(g,u,scope)=>call(g,u,scope).then(r=>r.data);
  const op=(g,u,scope,s,action,extra)=>call(g,u,scope,{round:s.round?.id,rev:s.rev,op:action,...extra}).then(r=>r.data);
  async function eligible(g,u,scope){
    const s=await op(g,u,scope,await state(g,u,scope),'start');
    for(const c of seedCases)db.prepare("INSERT INTO mc_painter_results VALUES(?,?,?,?,?)").run(u,randomUUID(),c.id+'@1',now,'{}');
    return s;
  }
  try{
    const [sa,sb]=await Promise.all([eligible(g1,a,ga),eligible(g2,b,gb)]);
    const first=await Promise.all([op(g1,a,ga,sa,'next'),op(g2,b,gb,sb,'next')]);
    assert.ok(first.every(x=>x.round.ai===false));
    await Promise.all([g1.close(),g2.close()]);
    assert.deepEqual(messages,['design','draw','review']);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM mc_painter_cases').get().n,0);
    const budget=db.prepare("SELECT consumed,response_status FROM mc_ai_quota_requests WHERE kind='image'").all();
    assert.deepEqual(budget.map(x=>[x.consumed,x.response_status]),[[1,200]]);

    failAudit=false;now+=11*60*1000;
    await op(g2,b,gb,first[1],'next');
    await g2.close();
    assert.deepEqual(messages,['design','draw','review','review']);
    const row=db.prepare('SELECT dossier,picture FROM mc_painter_cases').get();
    assert.equal(JSON.parse(row.dossier).audit.checks.featuresVisible,true);
    assert.equal(Buffer.from(row.picture,'base64').subarray(8,12).toString(),'WEBP');
    let next=await op(g1,a,ga,first[0],'next');
    const shared=await op(g2,b,gb,await state(g2,b,gb),'next');
    assert.equal(next.round.title,shared.round.title);
    assert.equal(next.round.ai,true);
    assert.equal(JSON.stringify(next).includes('带轮的手提箱'),false);
    next=await op(g1,a,ga,next,'submit',{picture:image('knob'),draft:drawing,seen:[0]});
    await g1.close();
    next=await state(g1,a,ga);
    assert.equal(next.round.stage,'drawing');
    assert.deepEqual(next.round.draft,drawing);
    assert.match(next.round.retryNotice,/核对暂时中断/);
    failJudge=false;
    next=await op(g1,a,ga,next,'submit',{picture:image('knob'),seen:[0]});
    await g1.close();
    next=await state(g1,a,ga);
    assert.equal(next.round.outcome,'caught');
    assert.equal(next.round.target.name,'带轮的手提箱');
    assert.equal((await state(g2,b,gb)).round.stage,'drawing');
    assert.deepEqual(messages,['design','draw','review','review','judge','judge','design']);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM mc_painter_cases').get().n,1);
  }finally{
    await Promise.all([g1.close(),g2.close()]);
    db.close();
    await rm(dir,{recursive:true,force:true});
  }
});
