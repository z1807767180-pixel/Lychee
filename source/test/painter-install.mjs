import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {copyFile,mkdir,mkdtemp,readdir,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {composeOriginal} from '../server/compose-original.mjs';

const [built,bootstrap,evidence]=process.argv.slice(2);
if(!built||!bootstrap||!evidence)throw Error('Expected mobile build parent, known code-only bootstrap fixture, and report file.');

const temporary=await mkdtemp(join(tmpdir(),'lychee-painter-install-'));
const root=resolve(built),baseline=resolve(bootstrap),server=join(temporary,'lychee-v640','server');
const stage=join(root,'server-v7'),legacy=fileURLToPath(new URL('../legacy/',import.meta.url));
const source=fileURLToPath(new URL('../server/',import.meta.url));

try{
  await mkdir(server,{recursive:true});
  const bundle=await readdir(stage);
  await copyFile(new URL('../mobile-web/install.mjs',import.meta.url),join(root,'install.mjs'));
  // The original runtime supplies these modules. New candidates must be copied
  // by the actual installer instead of being preloaded in the test directory.
  for(const file of await readdir(source)){
    if(file.endsWith('.mjs')&&!bundle.includes(file))await copyFile(join(source,file),join(server,file));
  }
  for(const file of ['turso-accounts.mjs','accounts.mjs','notices.mjs','index.mjs','domains.mjs','ai-quota.mjs']){
    await copyFile(join(baseline,'lychee-v640','server',file),join(server,file));
  }
  const original=await readFile(new URL('../upstream/6.3.3/server.mjs',import.meta.url));
  await writeFile(join(temporary,'server.mjs'),composeOriginal(original));
  const {installService,install}=await import(pathToFileURL(join(root,'install.mjs')));
  await installService(temporary);
  await installService(temporary);
  const webRoot=join(temporary,'web');
  await install(webRoot);
  const entry=await readFile(join(temporary,'server.mjs'),'utf8');
  assert.ok(entry.includes("url.pathname==='/api/v8/painter'"));
  assert.ok(entry.includes("'.wav':'audio/wav'"));
  for(const file of bundle)assert.deepEqual(await readFile(join(server,file)),await readFile(join(stage,file)));
  await import(pathToFileURL(join(server,'coexist.mjs')));
  const {listen}=await import(pathToFileURL(join(server,'index.mjs')));
  const app=await listen({dataDir:join(temporary,'database'),storage:'sqlite',legacyDir:legacy,webRoot});
  try{
    const version=(await readFile(join(webRoot,'mobile','version.txt'),'utf8')).trim();
    const wait=await fetch(app.url+'/mobile/assets-'+version+'/client/painter-assets/check.wav');
    assert.equal(wait.status,200);assert.equal(wait.headers.get('content-type'),'audio/wav');
    assert.equal(Buffer.from(await wait.arrayBuffer()).subarray(0,4).toString(),'RIFF');
    const publicMissing=await fetch(app.url+'/mobile/assets-'+version+'/client/painter-lamp.webp');
    assert.equal(publicMissing.status,404);
    const anonymous=await fetch(app.url+'/api/v8/painter');
    assert.equal(anonymous.status,401);
    const registration=await fetch(app.url+'/api/v640/account',{method:'POST',
      headers:{origin:app.url,'content-type':'application/json'},body:JSON.stringify({
        mode:'register',name:'小画家装配检查',password:randomUUID()})});
    assert.equal(registration.status,200);
    const cookie=registration.headers.getSetCookie()[0].split(';')[0];
    const workspace=await fetch(app.url+'/api/v640/workspace',{headers:{cookie}});
    assert.equal(workspace.status,200);
    const {account}=await workspace.json();
    const painter=app.url+'/api/v8/painter?accountId='+account.id;
    const initial=await fetch(painter,{headers:{cookie}});
    assert.equal(initial.status,200);
    assert.equal((await initial.json()).round,null);
    const started=await fetch(painter,{method:'POST',headers:{cookie,origin:app.url,'content-type':'application/json'},
      body:JSON.stringify({op:'start'})});
    const {round}=await started.json();
    assert.equal(round.title,'夜市的亮光');
    assert.equal(round.clues.length,3);
    const report={webClient:version,serverFiles:bundle.length,coexistImported:true,outerRoute:'painter',outerMedia:'audio/wav',
      anonymous:anonymous.status,privateStaticArt:publicMissing.status,accountWorkspace:workspace.status,
      start:started.status,firstCase:round.title};
    await writeFile(resolve(evidence),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify(report));
  }finally{await app.close();}
}finally{await rm(temporary,{recursive:true,force:true});}
