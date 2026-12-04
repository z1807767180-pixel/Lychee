import {randomUUID} from 'node:crypto';
import {painterPixels} from './painter-pixels.mjs';
import {createPainterProvider,validLevels} from './painter-provider.mjs';
import {painterLibrary} from './painter-library.mjs';
import {witnesses,firstCase} from './painter-cases.mjs';

const headers={'cache-control':'private, no-store','x-content-type-options':'nosniff'};
const json=(data,status=200)=>Response.json(data,{status,headers});
const error=(status,message)=>json({error:message},status);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const image='data:image/png;base64,';
const color=/^#[0-9a-f]{6}$/i;
const png=/^data:image\/png;base64,iVBORw0KGgo[a-zA-Z0-9+/]+=*$/;
const isImage=x=>typeof x==='string'&&x.length<=730000&&png.test(x);
const present=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=1000;
const schema=[
  'CREATE TABLE IF NOT EXISTS mc_painter_player (account TEXT PRIMARY KEY, rev INTEGER NOT NULL, data TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS mc_painter_artwork (account TEXT NOT NULL, round TEXT NOT NULL, id TEXT NOT NULL, drawing TEXT NOT NULL, PRIMARY KEY(account,round,id))',
  'CREATE TABLE IF NOT EXISTS mc_painter_results (account TEXT NOT NULL, round TEXT NOT NULL, case_key TEXT NOT NULL, ended INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY(account,round))',
  'CREATE INDEX IF NOT EXISTS mc_painter_recent ON mc_painter_results(account,ended DESC,round DESC)',
];

export function painterVerdict(levels){
  if(!validLevels(levels))throw Error('Invalid painter evidence');
  const parts=levels.map((n,i)=>n*[20,20,10][i]);
  const total=parts.reduce((sum,n)=>sum+n,0);
  return {levels,parts,total,passed:total>=60};
}

function sanitizeDraft(draft) {
  if(draft===null)return null;
  if(!draft||typeof draft!=='object'||!Array.isArray(draft.history)||draft.history.length>400||
    !['pen','eraser','fill'].includes(draft.tool)||!color.test(draft.color)||![0,1,2].includes(draft.size)||
    (draft.base!=null&&(!isImage(draft.base)||draft.base.length>375000)))throw Error('draft');
  let pointCount=0;
  const history=draft.history.map(op=>{
    if(op?.tool==='clear')return {tool:'clear'};
    if(!color.test(op?.color)||typeof op.color!=='string')throw Error('draft');
    if(op.tool==='fill'&&present(op.x)&&present(op.y))return {tool:op.tool,color:op.color,x:op.x,y:op.y};
    if(!['pen','eraser'].includes(op.tool)||![4,8,10,20,22,44].includes(op.width)||
      !Array.isArray(op.points)||!op.points.length)throw Error('draft');
    pointCount+=op.points.length;
    if(pointCount>17000||!op.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(present)))throw Error('draft');
    return {tool:op.tool,color:op.color,width:op.width,points:op.points};
  });
  return {history,tool:draft.tool,color:draft.color,size:draft.size,base:draft.base??null};
}

function keepClues(round,body) {
  const clue=Number.isInteger(body.clue)&&body.clue>=0&&body.clue<3?body.clue:round.clue;
  const opened=Array.isArray(body.seen)?body.seen.filter(i=>[0,1,2].includes(i)):[];
  return {...round,clue,seen:[...new Set([...round.seen,...opened,clue])]};
}

export function createPainterGame({execute,env=process.env,pixels=painterPixels(env),provider=createPainterProvider(env,pixels),
  now=Date.now,pick,quotaConfig}){
  const library=painterLibrary(execute,provider,{now,pick,quotaConfig});
  const pending=new Map();
  let installed;
  const prepare=()=>installed??=Promise.resolve().then(async()=>{
    await library.prepare();
    for(const sql of schema)await execute(sql,[]);
  }).catch(e=>{installed=null;throw e;});
  const rows=async(sql,...args)=>(await execute(sql,args)).rows;
  const write=async(sql,...args)=>(await execute(sql,args)).rowsAffected;
  const url=(query,account)=>'/api/v8/painter?'+new URLSearchParams({...query,accountId:account});

  async function player(account) {
    const [row]=await rows('SELECT rev,data FROM mc_painter_player WHERE account=?',account);
    return row?{rev:Number(row.rev),round:JSON.parse(row.data)}:{rev:0,round:null};
  }
  async function save(account,previous,round){
    const data=JSON.stringify(round);
    const updated=previous.rev?
      await write('UPDATE mc_painter_player SET rev=rev+1,data=? WHERE account=? AND rev=?',data,account,previous.rev):
      await write('INSERT OR IGNORE INTO mc_painter_player(account,rev,data) VALUES(?,1,?)',account,data);
    return updated?{rev:previous.rev+1,round}:await player(account);
  }
  async function archive(account,round) {
    if(round?.stage!=='result')return;
    const {id,caseKey,resultAt,outcome,picture,comment,verdict}=round;
    await write('INSERT OR IGNORE INTO mc_painter_results(account,round,case_key,ended,data) VALUES(?,?,?,?,?)',
      account,id,caseKey,resultAt,JSON.stringify({id,caseKey,resultAt,outcome,picture,comment,verdict,stage:'result'}));
  }
  async function playedCases(account){
    const played=await rows('SELECT DISTINCT case_key FROM mc_painter_results WHERE account=?',account);
    return new Set(played.map(r=>r.case_key));
  }
  async function finish(account,garden,round){
    await archive(account,round);
    if(library.canJudge(garden))await library.refill(account,garden,await playedCases(account));
  }
  async function archived(account,id){
    const current=(await player(account)).round;
    if(current?.id===id&&current.stage==='result')return current;
    const [row]=await rows('SELECT data FROM mc_painter_results WHERE account=? AND round=?',account,id);
    return row&&JSON.parse(row.data);
  }
  async function art(account,round,attempt){
    const [row]=await rows('SELECT drawing FROM mc_painter_artwork WHERE account=? AND round=? AND id=?',account,round,attempt);
    return row?.drawing;
  }
  function resultFor(account,c,round) {
    return {id:round.id,title:c.title,stage:'result',outcome:round.outcome,comment:round.comment,
      target:{name:c.target.name,story:c.target.story,src:url({view:'answer',round:round.id},account)},
      drawing:url({view:'drawing',round:round.id},account)};
  }
  async function publicState(account,{round,rev}) {
    if(!round)return {rev,round:null};
    const c=await library.get(round.caseKey);
    if(round.stage==='result')return {rev,round:resultFor(account,c,round)};
    const {id,stage,clue,seen,draft,guide,retryNotice,attempt}=round;
    const current={id,title:c.title,scene:c.scene,stage,clue,seen,draft,guide,retryNotice,ai:c.origin==='ai',
      clues:c.clues.map(({witness,line})=>({witness,...witnesses[witness],line}))};
    if(stage==='checking')current.pendingAt=round.pendingAt;
    if(stage==='hint'||stage==='retry'||(stage==='checking'&&round.previousStage==='retry')){
      const {witness,hint}=c.clues[round.hintIndex];
      current.hint={witness,...witnesses[witness],line:hint};
    }
    if(stage==='hint'||stage==='checking')current.drawing=url({view:'drawing',round:id,attempt},account);
    return {rev,round:current};
  }

  function finalRound(round,outcome,comment,verdict){
    const {id,caseKey,attempt}=round;
    return {id,caseKey,stage:'result',outcome,comment,verdict,picture:attempt,resultAt:now()};
  }
  function comment(c,levels,seen,pass){
    const index=levels.reduce((best,level,i)=>seen.includes(i)&&level>(levels[best]??0)?i:best,-1);
    if(index<0)return pass?'画里的几个细节已经对上了。':'这幅画还有些细节可以再找找。';
    const evidence=levels[index]===2?c.clues[index].clear:c.clues[index].partial;
    return pass?'我在你的画里认出'+c.clues[index].feature+'了。':'这次画里能看到'+evidence+'。';
  }
  async function check(account,previous,c,garden,drawing) {
    const round=previous.round;
    let next;
    try{
      const inspected=await pixels({caseId:c.origin==='authored'?c.id:null,drawing:drawing.slice(image.length)});
      if(inspected.invalid||inspected.empty){
        next={...round,stage:round.previousStage,retryNotice:inspected.empty?'画纸上还没有看得见的笔迹。':'这张画暂时读不出来，请再交一次。'};
      }else{
        let ratings=inspected;
        if(c.origin==='ai'){
          if(!provider.canJudge(garden)||!await library.spend('vision',provider.visionCap))throw Error('painter vision limit');
          ratings=await provider.judge(c,drawing);
        }
        const verdict=painterVerdict(ratings.levels);
        const reason=comment(c,verdict.levels,round.seen,verdict.passed);
        if(verdict.passed||round.previousStage==='retry'){
          next=finalRound(round,verdict.passed?'caught':'escaped',reason,verdict);
        }else{
          const hintIndex=verdict.levels.indexOf(Math.min(...verdict.levels));
          next={...round,stage:'hint',firstPicture:round.attempt,hintIndex,firstVerdict:verdict};
        }
      }
    }catch{
      next={...round,stage:round.previousStage,retryNotice:'核对暂时中断，画已经替你留住。可以重试或换一案。'};
    }
    const saved=await save(account,previous,next);
    if(saved.round===next&&next.retryNotice){
      await write('DELETE FROM mc_painter_artwork WHERE account=? AND round=? AND id=?',account,round.id,round.attempt);
    }
    if(saved.round===next&&next.stage==='result')await finish(account,garden,next);
  }

  async function state(account) {
    const current=await player(account);
    const round=current.round;
    if(round?.stage==='checking'&&now()-round.pendingAt>85000&&pending.get(account)?.attempt!==round.attempt){
      return save(account,current,{...round,stage:round.previousStage,
        retryNotice:'上一次核对中断了，画已经替你留住。可以再交一次。'});
    }
    return current;
  }
  async function drawings(account,round,specified){
    const allowed=round.stage==='result'?round.picture:
      ['checking','hint'].includes(round.stage)?round.attempt:null;
    if(!allowed||(specified&&specified!==allowed))return error(404,'没有找到这幅画');
    const drawing=await art(account,round.id,allowed);
    if(!drawing)return error(404,'没有找到这幅画');
    return new Response(Buffer.from(drawing.slice(image.length),'base64'),{headers:{...headers,'content-type':'image/png'}});
  }

  async function read(request,account,u){
    const view=u.searchParams.get('view');
    const id=u.searchParams.get('round');
    if(!view)return json(await publicState(account,await state(account)));
    if(view==='gallery'){
      await archive(account,(await state(account)).round);
      const cursor=u.searchParams.get('before')||'';
      const match=/^(\d{1,16}):([0-9a-f-]{36})$/.exec(cursor);
      const result=await rows(`SELECT round,case_key,ended,data FROM mc_painter_results
        WHERE account=? AND (ended<? OR (ended=? AND round<?)) ORDER BY ended DESC,round DESC LIMIT 13`,
        account,match?Number(match[1]):Number.MAX_SAFE_INTEGER,match?Number(match[1]):Number.MAX_SAFE_INTEGER,match?.[2]||'');
      const items=await Promise.all(result.slice(0,12).map(async r=>{
        const c=await library.get(r.case_key), finished=JSON.parse(r.data);
        return {id:r.round,title:c.title,date:Number(r.ended),outcome:finished.outcome,
          thumbnail:url({view:'drawing',round:r.round},account)};
      }));
      return json({items,next:result.length>12?result[11].ended+':'+result[11].round:null});
    }
    if(!id||!uuid.test(id))return error(404,'没有找到这幅画');
    if(view==='drawing'){
      const current=(await state(account)).round;
      const round=current?.id===id?current:await archived(account,id);
      return round?drawings(account,round,u.searchParams.get('attempt')):error(404,'没有找到这幅画');
    }
    const found=await archived(account,id);
    if(!found)return error(404,'还没有揭晓');
    const c=await library.get(found.caseKey);
    if(view==='result')return json(resultFor(account,c,found));
    if(view==='answer')return new Response(await library.picture(c),{headers:{...headers,'content-type':'image/webp'}});
    return error(404,'这个入口不存在');
  }

  async function submit(body,account,current,c,garden) {
    const base=current.round;
    if(base.stage==='checking'||base.stage==='hint'||base.stage==='result')return publicState(account,current);
    if(!isImage(body.picture))return error(400,'请选择画纸上完整的画稿');
    let draft;
    try{draft=body.draft===undefined?base.draft:sanitizeDraft(body.draft);}catch{return error(400,'画稿暂时不能保存，请重试');}
    if(c.origin==='ai'&&!provider.canJudge(garden))
      return error(503,'现在还无法核对这幅画，可以先换一案。');
    const started=now(), attempt=randomUUID();
    const next=keepClues({...base,guide:false,stage:'checking',attempt,previousStage:base.stage,pendingAt:started,
      draft,retryNotice:null},body);
    await write('INSERT INTO mc_painter_artwork(account,round,id,drawing) VALUES(?,?,?,?)',account,base.id,attempt,body.picture);
    const changed=await save(account,current,next);
    if(changed.round?.attempt!==attempt){
      await write('DELETE FROM mc_painter_artwork WHERE account=? AND round=? AND id=?',account,base.id,attempt);
      return publicState(account,changed);
    }
    const task=check(account,changed,c,garden,body.picture).catch(()=>{
      console.info('lychee-painter result temporarily unavailable');
    }).finally(()=>{
      if(pending.get(account)?.attempt===attempt)pending.delete(account);
    });
    pending.set(account,{attempt,task});
    return publicState(account,changed);
  }

  async function change(request,account,garden) {
    const body=await request.json().catch(()=>null);
    if(!body||!['start','next','save','submit','retry','reveal'].includes(body.op))return error(400,'画室操作无效');
    const current=await state(account);
    const round=current.round;
    if(body.op==='start'&&round)return json(await publicState(account,current));
    if(round&&(body.round!==round.id||body.rev!==current.rev))return json(await publicState(account,current),409);
    if(!round&&!['start','next'].includes(body.op))return error(404,'请先开始作画');
    if(body.op==='start'||body.op==='next'){
      if(round?.stage==='checking')return json(await publicState(account,current));
      await archive(account,round);
      const played=await playedCases(account);
      const c=!round?library.first:await library.choose({account,garden,current:round.caseKey,played});
      const fresh={id:randomUUID(),caseKey:library.key(c),stage:'drawing',clue:0,seen:[],draft:null,
        guide:!round&&c.id===firstCase};
      const updated=await save(account,current,fresh);
      if(round&&updated.round?.id===fresh.id&&round.stage!=='result')
        await write('DELETE FROM mc_painter_artwork WHERE account=? AND round=?',account,round.id);
      return json(await publicState(account,updated));
    }
    const c=await library.get(round.caseKey);
    if(body.op==='submit'){
      const result=await submit(body,account,current,c,garden);
      return result instanceof Response?result:json(result,result.round?.stage==='checking'?202:200);
    }
    let next;
    if(body.op==='save'&&['drawing','retry'].includes(round.stage)){
      let draft;
      try{draft=sanitizeDraft(body.draft);}catch{return error(400,'画稿暂时不能保存，请重试');}
      next=keepClues({...round,guide:round.guide&&!body.guideDone,draft},body);
    }else if(body.op==='retry'&&round.stage==='hint'){
      next={...round,stage:'retry',retryNotice:null};
    }else if(body.op==='reveal'&&round.stage==='hint'){
      next=finalRound(round,'revealed','你的初稿和这一次的真身，都留在这里。',round.firstVerdict);
    }else return json(await publicState(account,current));
    const updated=await save(account,current,next);
    if(updated.round===next&&next.stage==='result')await finish(account,garden,next);
    return json(await publicState(account,updated));
  }

  return {
    async handle(request,account,garden){
      const u=new URL(request.url);
      if(u.searchParams.get('accountId')!==account)return error(403,'账号已切换，请重新打开画室');
      if(!['GET','POST'].includes(request.method))return error(405,'画室操作无效');
      await prepare();
      return request.method==='GET'?read(request,account,u):change(request,account,garden);
    },
    async close(){
      // Local process completion is best effort; durable pending rows will recover on the next visit.
      await Promise.all([...pending.values()].map(x=>x.task));
      await library.settle();
    },
  };
}
