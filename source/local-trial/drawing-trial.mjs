import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {mkdir,access,readFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

import {Readable} from 'node:stream';
// Keep this trial and its synthetic accounts separate from configured online services.
const osVariables=new Set(['SYSTEMROOT','WINDIR','COMSPEC','SYSTEMDRIVE','PATH','PATHEXT','TEMP','TMP','USERPROFILE','APPDATA','LOCALAPPDATA','HOMEDRIVE','HOMEPATH','LANG','TZ','PROCESSOR_ARCHITECTURE','NUMBER_OF_PROCESSORS']);
for(const name of Object.keys(process.env))if(!osVariables.has(name.toUpperCase()))delete process.env[name];
const {listen}=await import('../server/index.mjs');

const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const people=['青禾','小满','阿桃'];
export async function startDrawingTrial({base=48536,data=join(root,'.trial','friends'),site}={}){
  if(!site){const folder=(await readFile(join(root,'.trial','drawing-client.txt'),'ascii')).trim();if(!/^client-[a-f0-9]{16}$/.test(folder))throw Error('试玩构建记录无效');site=join(root,'.trial',folder);}
  await access(join(site,'mobile','index.html'));await mkdir(data,{recursive:true});
  const service=await listen({dataDir:data,storage:'sqlite',legacyDir:join(root,'source/legacy'),webRoot:site});
  const servers=[],roles=[],password='Drawing-Trial-Only-8';
  const stop=async()=>{await Promise.all(servers.map(s=>new Promise(ok=>s.close(ok))));await service.close();};
  try{
    async function api(role,path,body){
      const r=await fetch(service.url+path,{method:body?'POST':'GET',headers:{origin:service.url,cookie:role.cookie||'','content-type':'application/json'},body:body&&JSON.stringify(body)});
      const d=await r.json();if(!r.ok)throw Error(d.error||path);const c=r.headers.getSetCookie().find(v=>v.includes('lychee-account='));if(c)role.cookie=c.split(';')[0];return d;
    }
    const act=(role,action,rest={})=>api(role,'/api/v8/social?accountId='+role.id,{action,...rest});
    for(const name of people){
      const u={name};try{await api(u,'/api/v640/account',{mode:'login',name,password});}catch{await api(u,'/api/v640/account',{mode:'register',name,password});}
      const workspace=await api(u,'/api/v640/workspace?client=windows-8.2.0');u.id=workspace.account.id;
      for(const notice of workspace.notices||[])if(!notice.read)await api(u,'/api/v640/workspace',{action:'read',noticeId:notice.id});
      roles.push(u);
    }
    for(let i=0;i<roles.length;i++){
      const who=roles[i],home=await api(who,'/api/v8/social?accountId='+who.id);
      for(const friend of roles.slice(i+1))if(!home.friends.some(f=>f.id===friend.id)){await act(who,'friendRequest',{accountId:friend.id});await act(friend,'friendAccept',{accountId:who.id});}
    }
    const gateways=roles.map((r,i)=>'http://127.0.0.1:'+(base+i));
    const links=roles.map((r,i)=>'<section><b>'+r.name+'</b> <a target="_blank" rel="noopener" href="'+gateways[i]+'/mobile/">普通聊天</a> <a target="_blank" rel="noopener" href="'+gateways[i]+'/mobile/?drawing=games">你画我猜</a></section>').join('');
    const home='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>好友画室 · 本机试玩</title><style>body{max-width:650px;margin:10vh auto;padding:20px;font:17px/1.65 system-ui;color:#35472d;background:#f8efda}section{background:#fff8e8;padding:16px;margin:8px 0;border-radius:12px}a{color:#3f6949;margin-left:14px}</style><h1>好友画室 · 本机试玩</h1><p>三个角色互为好友。分别打开标签页，青禾开房，小满和阿桃选择同一个玩法加入。开局后可在房间里互聊；普通聊天可从荔圈好友私聊或新建群试发。</p>'+links;
    for(let i=0;i<roles.length;i++){
      const origin=gateways[i],role=roles[i];
      const gateway=createServer(async(req,res)=>{
        try{
          if(req.headers.host!==new URL(origin).host||!req.url.startsWith('/')||req.url.startsWith('//')){res.writeHead(400).end();return;}
          if(req.method==='POST'&&req.headers.origin!==origin){res.writeHead(403).end();return;}
          if(req.url==='/trial-id'){res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'}).end(JSON.stringify({edition:'drawing-room-chat-trial',client:site.split(/[\\/]/).pop()}));return;}
          if(req.url==='/'){res.writeHead(200,{'content-type':'text/html;charset=utf-8','cache-control':'no-store'}).end(home);return;}
          const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>2e6){res.writeHead(413).end();return;}chunks.push(chunk);}
          const controller=new AbortController();res.once('close',()=>controller.abort());
          const upstream=await fetch(service.url+req.url,{method:req.method,signal:controller.signal,headers:{origin:service.url,cookie:role.cookie,'content-type':req.headers['content-type']||'application/json'},body:req.method==='POST'?Buffer.concat(chunks):undefined,redirect:'manual'});
          const heads={};for(const k of ['content-type','cache-control','location','etag'])if(upstream.headers.has(k))heads[k]=upstream.headers.get(k);
          if(upstream.ok&&heads['content-type']?.includes('text/html')&&new URL(req.url,origin).pathname==='/mobile/'){
            const page=await upstream.text();res.writeHead(200,heads).end(page.replace('</head>','<script>document.addEventListener("DOMContentLoaded",()=>{document.title="'+role.name+' · 荔枝好友画室"})</script></head>'));return;
          }
          res.writeHead(upstream.status,heads);if(upstream.body)Readable.fromWeb(upstream.body).on('error',()=>res.destroy()).pipe(res);else res.end();
        }catch(e){if(!res.headersSent)res.writeHead(500);res.end('本机试玩连接失败');}
      });
      await new Promise((ok,no)=>{gateway.once('error',no);gateway.listen(base+i,'127.0.0.1',ok);});servers.push(gateway);
    }
    return {url:gateways[0],gateways,roles,stop};
  }catch(e){await stop();throw e;}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{const origin='http://127.0.0.1:48536';const active=await fetch(origin+'/trial-id',{signal:AbortSignal.timeout(850)}).then(r=>r.json()).catch(()=>null);
    const client=(await readFile(join(root,'.trial','drawing-client.txt'),'ascii')).trim();
    if(active?.edition==='drawing-room-chat-trial'&&active.client!==client)throw Error('旧版试玩还在运行，请先在旧窗口按 Ctrl+C');
    const trial=active?.edition==='drawing-room-chat-trial'?{url:origin}:await startDrawingTrial();console.log('好友画室 '+trial.url+(trial.stop?'　按 Ctrl+C 关闭':'　已在运行'));
    if(!process.argv.includes('--no-open')){const p=spawn('rundll32.exe',['url.dll,FileProtocolHandler',trial.url],{detached:true,stdio:'ignore',windowsHide:true});p.unref();}
    if(trial.stop)process.once('SIGINT',async()=>{await trial.stop();});
  }catch(e){console.error('启动失败：'+e.message);process.exitCode=1;}
}
