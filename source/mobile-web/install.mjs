import { constants } from 'node:fs';
import { createHash } from 'node:crypto';
import { copyFile, cp, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

// These are the public 6.4.7 server modules whose original behavior is extended in 7.0.
const previous = {
  'turso-accounts.mjs':'cce8434d2aff2a9094e81a0dfbfab413628793be2dc2a51a206ee11cabc14ba6',
  'accounts.mjs':'36ff0baf12e2ef58a04e64ba4c4038459b3ea624f21950e95df2038db0d0d014',
  'notices.mjs':'8384d0e4170c9f01605a0ba0886c4d952d23eff801bdae029762370a9c2ae6fe',
  'index.mjs':'54655bda28347c51c3c896a9b14658d58ffdf47e84ab5f1011fd63f58233c182',
  'domains.mjs':'f7b0fd83695861270aa1d2ffc22527789a0064c0356be4a1e43d627f8e07c284',
  'ai-quota.mjs':'ea64213e2f3a334b65c8a7c24ccec4ce9361b07222ff25f837b1f505234cf0ec',
};
const digest = data => createHash('sha256').update(data.toString('utf8').replace(/\r\n/g,'\n')).digest('hex');
const oldRoutes = "url.pathname.startsWith('/api/v640/')||url.pathname.startsWith('/g/')";
const v7Routes = "url.pathname.startsWith('/api/v640/')||url.pathname.startsWith('/api/v7/')||url.pathname.startsWith('/g/')";
const socialRoutes = "url.pathname.startsWith('/api/v640/')||url.pathname.startsWith('/api/v7/')||url.pathname==='/api/v8/social'||url.pathname.startsWith('/g/')";
const newRoutes = "url.pathname.startsWith('/api/v640/')||url.pathname.startsWith('/api/v7/')||url.pathname==='/api/v8/social'||url.pathname==='/api/v8/painter'||url.pathname.startsWith('/g/')";

// Static mobile files are streamed by the original outer server, ahead of the scoped API.
export function installGameContentTypes(entry) {
  const fallback = "types[extname(file)]||'application/octet-stream'";
  const gameTypes = "{'.wasm':'application/wasm','.zip':'application/zip','.md':'text/plain; charset=utf-8','.py':'text/plain; charset=utf-8','.txt':'text/plain; charset=utf-8'}";
  const typed = "((url.pathname.includes('/client/gomoku-bot/') && " + gameTypes + "[extname(file)]) || " + fallback + ")";
  const runnerTypes = "{'.glb':'model/gltf-binary','.mp3':'audio/mpeg'}";
  const runnerContent = "((url.pathname.startsWith('/mobile/lychee-run/') && " + runnerTypes + "[extname(file)]) || " + typed + ")";
  const allTypes = "((url.pathname.includes('/client/painter-assets/') && ({'.wav':'audio/wav','.txt':'text/plain; charset=utf-8'})[extname(file)]) || " + runnerContent + ")";
  if (!entry.includes(allTypes)) {
    const original = entry.includes(runnerContent) ? runnerContent : entry.includes(typed) ? typed : fallback;
    if (entry.split(original).length !== 2) throw Error('Unrecognized outer static file handler.');
    entry = entry.replace(original, allTypes);
  }
  const pageMarker = ' const page = ';
  const runnerDirectory = " if(url.pathname==='/mobile/lychee-run'){res.writeHead(308,{Location:'/mobile/lychee-run/'+url.search}).end();return}\n if(url.pathname==='/mobile/lychee-run/')url.pathname+='index.html';\n";
  if (entry.includes(runnerDirectory)) return entry;
  if (entry.split(pageMarker).length !== 2) throw Error('Unrecognized outer static page routing.');
  return entry.replace(pageMarker, runnerDirectory + pageMarker);
}

export async function installService(folder) {
  const server = join(folder,'server.mjs');
  const entry = await readFile(server,'utf8');
  const matches = [oldRoutes,v7Routes,socialRoutes,newRoutes].filter(routes => entry.includes(routes));
  if (matches.length!==1 || entry.split(matches[0]).length!==2 || !entry.includes('lychee-v640/server/coexist.mjs')) {
    throw Error('Mobile 7.0: unrecognized service router. Keep the prior release.');
  }
  const imported="import {mobileClientPath,mobileVary} from './lychee-v640/server/mobile-client.mjs';";
  const files=" const file=resolve(root,'.'+page);";
  const selection=" if(page.startsWith('/mobile/'))res.setHeader('Vary',mobileVary);\n const file=resolve(root,'.'+mobileClientPath(page,url,req.headers));";
  let routed = installGameContentTypes(entry.replace(matches[0],newRoutes));
  if(!routed.includes(imported)){
    if(routed.split(files).length!==2)throw Error('Unrecognized outer mobile file resolution.');
    routed=imported+'\n'+routed.replace(files,selection);
  }
  const changes = [];
  // build.py stages the reviewed server files in a fresh server-v7 directory.
  const bundled = await readdir(new URL('./server-v7/',import.meta.url), {withFileTypes:true});
  if (bundled.some(item=>!item.isFile() || !/^(?:[a-z][a-z0-9-]*\.(?:mjs|json)|painter-judge\.py|painter-(?:lamp|bell|postcard|fruit|shadow)\.webp)$/.test(item.name)) ||
      Object.keys(previous).some(name=>!bundled.some(item=>item.name===name))) {
    throw Error('Invalid mobile service bundle.');
  }
  for (const {name} of bundled) {
    const file = join(folder,'lychee-v640','server',name);
    const next = await readFile(new URL('./server-v7/'+name,import.meta.url));
    const current = await readFile(file).catch(error=>{
      if(error.code==='ENOENT')return null;
      throw error;
    });
    if(current && digest(current)===digest(next))continue;
    if(previous[name] ? !current || digest(current)!==previous[name] : current!==null) {
      throw Error('Mobile 7.0: unrecognized existing module '+name+'; keep the prior release.');
    }
    changes.push({file,next});
  }
  // This folder is freshly extracted by the original bootstrap; the server is not yet listening.
  for (const {file,next} of changes) await writeFile(file,next);
  if(routed!==entry)await writeFile(server,routed);
}

async function installAndroidUpdates(webRoot) {
  const source = new URL('./www/android-update/', import.meta.url);
  const manifest = await readFile(new URL('current.json', source));
  const {version, sha256} = JSON.parse(manifest);
  if (!/^(?:0|[1-9][0-9]?)(?:\.(?:0|[1-9][0-9]?)){2}$/.test(version)) {
    throw Error('Invalid Android friends release version');
  }
  const tag = 'android-friends-v'+version;
  const name = 'Lychee-Friends-V'+version+'.apk';
  const packageUrl = new URL(tag+'/'+name, source);
  const {size} = await stat(packageUrl);
  if (size < 1 || size > 128*1024*1024) throw Error('Invalid Android friends APK size');
  const apk = await readFile(packageUrl);
  if (createHash('sha256').update(apk).digest('hex') !== sha256) {
    throw Error('Prepared Android friends APK does not match its release manifest');
  }
  const page = await readFile(new URL('download.html', source));
  const target = join(webRoot, 'android-update');
  await mkdir(target);
  await mkdir(join(target,tag));
  await writeFile(join(target,tag,name),apk);
  if (Number(version.split('.')[0])>=8) await writeFile(join(target,tag,'Lychee-Friends-A'+version+'.apk'),apk);
  const archives = [
    ['8.3.0','f2498d33ef259d1fc89e4b342f73a436f902c5f57a2a95627d68c6411ca88a05',3011913],
    ['8.2.8','1833a05fff4948b9cf799b2ed4e3fa801d3e245f77edf3509260591eef599107',3011913],
    ['8.2.7','87283ba37b6c6a6e067316cee319518ca7ae69ca9d1d4425d8f202bbcf7de9a6',3011913],
    ['8.2.6','99827daa018c44d81830bb1cb56c2b06a79e34aad6e4c455ba85759697054c21',3011913],
    ['8.2.4','f64482746504caecfd2a9c50731b73ae717ebf3466fd6957a06d2b7584ff4f6c',3011913],
    ['8.2.3','68e57664605ddd3a67aa82111bdfa70d6f821c2b4ad351367d127374efa0d031',3011913],
    ['8.2.1','e363857986befe6dc6da3c3205f52f219b6ed95c7c8e5cc00ff3187808c95fd8',3007817],
    ['8.2.0','84e5a6b90811dd4c4d6e2c55c1ea4788305a0038a4284a762e8edd28fc8e391d',3007817],
    ['8.1.6','f4708d9377c97c6b5d0bec575cf3943c5e5afaa966986ca3f81e8db057e9bae1',3007817],
    ['8.1.5','3bfb3618883542507b4d4075b5e17ecbdb95e4352548b2a5eaa71379edd916cf',3007817],
    ['8.0.0','3a0b9149e8bf60b8e51acaa6b5274b9feb2d787100fcbb95e23240cb69abaf42'],
    ['8.1.4','409b7df2505a1efa0b355aae58b66121ae5bf4969c6498daa35ab00cab72d58c'],
    ['8.1.3','21c89c05aaa028284b3e079860327d0642415cc80b5d65179869d00390fb6cb1'],
    ['8.1.2','e9edd5e1ecc376bb24675ff42ae3b8fabad9589911d3587fc3717c09281a3ca7'],
    ['8.1.1','b07b3c07c06eb93c01ea334ccc3653d6a8478d85406d3310efe12435d6b40b3e'],
    ['8.0.1','a79805c9cf23ec4e9a485aa55e830cd119f966270cc74f52a4539913396e278c'],
  ];
  const versionCode = v => v.split('.').reduce((total,n) => total*100 + Number(n),0);
  for (const [oldVersion, expected, archiveBytes = 3007817] of archives) {
    if (versionCode(version) <= versionCode(oldVersion)) continue;
    const oldTag = 'android-friends-v'+oldVersion;
    const old = new URL(oldTag+'/Lychee-Friends-V'+oldVersion+'.apk',source);
    if ((await stat(old)).size !== archiveBytes) throw Error('Invalid archived APK size: '+oldVersion);
    const archive = await readFile(old);
    if (createHash('sha256').update(archive).digest('hex') !== expected) throw Error('Archived APK differs: '+oldVersion);
    const oldFolder = join(target,oldTag);
    await mkdir(oldFolder);
    for (const prefix of ['A','V']) await writeFile(join(oldFolder,'Lychee-Friends-'+prefix+oldVersion+'.apk'),archive);
  }
  await writeFile(join(target,'download.html'),page);
  await writeFile(join(target,'current.json'),manifest);
}

export async function install(webRoot) {
  const mobile = new URL('./www/mobile/', import.meta.url);
  const version = (await readFile(new URL('version.txt', mobile), 'utf8')).trim();
  const entry = await readFile(new URL('index.html', mobile), 'utf8');
  if (!/^\d+\.\d+\.\d+$/.test(version) || !entry.includes(`data-client-build="${version}"`) ||
      !entry.includes(`/mobile/assets-${version}/launch/start.js`)) {
    throw new Error('Mobile launch page differs from its release version');
  }
  const target = join(webRoot, 'mobile');
  await mkdir(target, { recursive: true });
  const manifest = new URL('app.webmanifest', mobile);
  // Keep the installed home screen app's original identity across upgrades.
  try {
    await copyFile(manifest, join(target, 'app.webmanifest'), constants.COPYFILE_EXCL);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  await cp(mobile, target, { recursive: true, filter: source => !source.endsWith('app.webmanifest') });
  await cp(new URL('./www/mobile-android-8.2.8/',import.meta.url),join(webRoot,'mobile-android-8.2.8'),{recursive:true});
  if (process.env.RENDER === 'true') {
    await cp(new URL('./www/windows-update/', import.meta.url), join(webRoot, 'windows-update'), {
      recursive: true, errorOnExist: true, force: false,
    });
    await installAndroidUpdates(webRoot);
  }
}
