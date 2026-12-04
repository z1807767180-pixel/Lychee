import {createHash,randomInt,randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {firstCase,seedCases} from './painter-cases.mjs';
import {openAiQuota,quotaImageId} from './ai-quota.mjs';

// The image receipt uses an internal space, distinct from a user's AI image album.
const workshopGarden='09b5480a-0277-5a5a-8d77-4cc9c39dd354';

const day=now=>new Date(now+8*60*60*1000).toISOString().slice(0,10);
const versionKey=c=>c.id+'@'+c.version;
const schema=[
  'CREATE TABLE IF NOT EXISTS mc_painter_cases (key TEXT PRIMARY KEY, dossier TEXT NOT NULL, picture TEXT NOT NULL, fingerprint TEXT UNIQUE NOT NULL, created INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS mc_painter_budget (kind TEXT NOT NULL, day TEXT NOT NULL, used INTEGER NOT NULL, PRIMARY KEY(kind,day))',
  'CREATE TABLE IF NOT EXISTS mc_painter_workshop (id INTEGER PRIMARY KEY CHECK(id=1), owner TEXT NOT NULL, until INTEGER NOT NULL, work TEXT)',
  "INSERT OR IGNORE INTO mc_painter_workshop(id,owner,until) VALUES(1,'',0)",
];

export function painterLibrary(execute,provider,{now=Date.now,pick=randomInt,quotaConfig}={}) {
  const authored=new Map(seedCases.map(c=>[versionKey(c),c]));
  const first=seedCases.find(c=>c.id===firstCase);
  let installed,workshop=null;
  const rows=async(sql,...args)=>(await execute(sql,args)).rows;
  const write=async(sql,...args)=>(await execute(sql,args)).rowsAffected;
  const prepare=()=>installed??=Promise.resolve().then(async()=>{
    for(const sql of schema)await execute(sql,[]);
  }).catch(error=>{installed=null;throw error;});

  async function spend(kind,limit) {
    if(!limit)return true;
    await prepare();
    const date=day(now());
    await write('INSERT OR IGNORE INTO mc_painter_budget(kind,day,used) VALUES(?,?,0)',kind,date);
    return !!await write('UPDATE mc_painter_budget SET used=used+1 WHERE kind=? AND day=? AND used<?',kind,date,limit);
  }
  async function visionAvailable(){
    if(!provider.visionCap)return true;
    const [budget]=await rows("SELECT used FROM mc_painter_budget WHERE kind='vision' AND day=?",day(now()));
    return (Number(budget?.used)||0)<provider.visionCap;
  }
  async function cases(){
    await prepare();
    const generated=await rows('SELECT dossier FROM mc_painter_cases ORDER BY created,key');
    return [...seedCases,...generated.map(row=>JSON.parse(row.dossier))];
  }

  async function forge(account,played) {
    const token=randomUUID(), clock=now();
    const claim=await write('UPDATE mc_painter_workshop SET owner=?,until=? WHERE id=1 AND until<=?',token,clock+300000,clock);
    if(!claim)return;
    let retryAt=0,quota;
    const persist=work=>write('UPDATE mc_painter_workshop SET work=? WHERE id=1 AND owner=?',work&&JSON.stringify(work),token);
    try{
      const all=await cases();
      // Another process may have published a playable case after we read the
      // inventory and before this process acquired the workshop.
      if(!all.every(c=>played.has(versionKey(c))))return;
      quota=await openAiQuota({...quotaConfig,clock:now});
      const [entry]=await rows('SELECT work FROM mc_painter_workshop WHERE id=1 AND owner=?',token);
      let work=entry.work&&JSON.parse(entry.work);
      if(!work&&!(await quota.status(account)).remaining.image)return;
      if(!await spend('generation',provider.generationCap))return;
      if(!work){
        const dossier=await provider.design(all);
        work={dossier:{...dossier,id:'generated-'+randomUUID(),version:1,origin:'ai'},
          account,receipt:randomUUID()};
        await persist(work);
      }
      {
        const op={kind:'image',gardenId:workshopGarden,key:'request:'+work.receipt,
          signature:createHash('sha256').update(JSON.stringify(work.dossier)).digest('hex')};
        const pictureId=quotaImageId(work.account,op);
        const imageReceipt=await quota.run(work.account,op,async meter=>{
          if(work.picture)return Response.json({stored:true});
          const picture=await provider.draw(work.dossier,meter);
          if(await persist({...work,picture,pictureId})){
            work={...work,picture,pictureId};
          }
          return Response.json({stored:!!work.picture});
        },{getImageInGarden:async(id,{sealIfMissing})=>{
          const [row]=await rows('SELECT work FROM mc_painter_workshop WHERE id=1 AND owner=?',token);
          if(!row)throw Error('workshop lease changed');
          const saved=row.work&&JSON.parse(row.work);
          if(saved?.pictureId===id)return {id};
          // The provider promise has already stopped writing after this step.
          return sealIfMissing?null:undefined;
        }});
        const receipt=await imageReceipt.json();
        if(receipt.state!=='ready'||!work.picture){
          if(receipt.state==='refunded'||imageReceipt.status===429){
            await persist({...work,account,receipt:randomUUID()});
          }
          retryAt=now()+10*60*1000;return;
        }
      }
      const audit=work.audit??await provider.review(work.dossier,work.picture,all.filter(c=>c.id!==work.dossier.id));
      if(!audit){await persist(null);return;}
      if(!work.audit){
        work.audit=audit;
        await persist(work);
      }
      const fingerprint=createHash('sha256').update(work.picture).digest('hex');
      await write(`INSERT OR IGNORE INTO mc_painter_cases(key,dossier,picture,fingerprint,created)
        SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM mc_painter_workshop WHERE id=1 AND owner=?)`,
        versionKey(work.dossier),JSON.stringify({...work.dossier,audit}),work.picture,fingerprint,now(),token);
      await persist(null);
    }catch(error){
      retryAt=now()+10*60*1000;
      throw error;
    }finally{
      quota?.close();
      await write("UPDATE mc_painter_workshop SET owner='',until=? WHERE id=1 AND owner=?",retryAt,token);
    }
  }

  function refill(account,garden,played,inventory) {
    if(!quotaConfig||workshop||!provider.canGenerate(garden)||!inventory.every(c=>played.has(versionKey(c))))return;
    workshop=forge(account,played).catch(()=>console.info('lychee-painter workshop incomplete')).finally(()=>{workshop=null;});
  }

  return {
    key:versionKey, first, prepare, spend, canJudge:provider.canJudge,
    async settle(){await workshop;},
    async get(key){
      if(authored.has(key))return authored.get(key);
      await prepare();
      const [row]=await rows('SELECT dossier FROM mc_painter_cases WHERE key=?',key);
      return row&&JSON.parse(row.dossier);
    },
    async picture(c){
      if(c.origin==='authored')return readFile(new URL('./painter-'+c.image+'.webp',import.meta.url));
      const [row]=await rows('SELECT picture FROM mc_painter_cases WHERE key=?',versionKey(c));
      return row&&Buffer.from(row.picture,'base64');
    },
    async refill(account,garden,played){
      if(quotaConfig&&provider.canGenerate(garden))refill(account,garden,played,await cases());
    },
    async choose({account,garden,current,played}) {
      const inventory=await cases();
      refill(account,garden,played,inventory);
      let available=provider.canJudge(garden)&&await visionAvailable()?inventory:seedCases;
      if(available.some(c=>versionKey(c)!==current))available=available.filter(c=>versionKey(c)!==current);
      return available[pick(available.length)];
    },
  };
}
