import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {delimiter} from 'node:path';

const script=fileURLToPath(new URL('./painter-judge.py',import.meta.url));

export function painterPixels(env=process.env) {
  let running=0;
  return input=>new Promise((resolve,reject)=>{
    if(running>=2){reject(Error('painter pixels busy'));return;}
    running++;
    const python=env.LYCHEE_PAINTER_PYTHON||(process.platform==='win32'?'python':'python3');
    const library=env.LYCHEE_PAINTER_PYTHON_PATH;
    const pythonPath=[library,env.PYTHONPATH].filter(Boolean).join(delimiter);
    // The image worker receives the pixels and rule id only, with no provider keys or database credentials.
    const child=spawn(python,[script],{windowsHide:true,env:{
      PATH:env.PATH, SystemRoot:env.SystemRoot, PYTHONPATH:pythonPath,
      OPENBLAS_NUM_THREADS:'1', OMP_NUM_THREADS:'1', PYTHONDONTWRITEBYTECODE:'1',
    }});
    let result='', failed=false;
    const timeout=setTimeout(()=>{failed=true;child.kill();},15000);
    child.stdout.setEncoding('utf8');
    child.stdout.on('data',chunk=>{
      result+=chunk;
      if(result.length>1_500_000){failed=true;child.kill();}
    });
    child.stderr.resume();
    child.on('error',()=>{failed=true;});
    child.on('close',code=>{
      running--;
      clearTimeout(timeout);
      if(failed||code!==0){reject(Error('painter pixels unavailable'));return;}
      try{resolve(JSON.parse(result));}catch{reject(Error('painter pixels returned invalid result'));}
    });
    child.stdin.on('error',()=>{failed=true;});
    child.stdin.end(JSON.stringify(input));
  });
}
