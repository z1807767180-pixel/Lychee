from pathlib import Path
from shutil import copyfile
import os
import subprocess
import sys

HERE = Path(__file__).resolve().parent
FILES = ('painter-judge.py', 'painter-lamp.webp', 'painter-bell.webp', 'painter-postcard.webp',
         'painter-fruit.webp', 'painter-shadow.webp')


def mobile_painter(files, *, android=False):
    """Include the Painter entrance and assets in the mobile and desktop clients."""
    script = files['client/social-v8.js'].decode('utf8')
    guard = """    const painterEnabled=()=>!window.lycheeAndroidShellVersion&&!window.lycheeShellSettings&&
      window.Capacitor?.getPlatform?.()!=='android'&&
      !window.webkit?.messageHandlers?.lycheeAPI;"""
    if android:
        guard = """    function painterEnabled(){
      if(window.webkit?.messageHandlers?.lycheeAPI)return false;
      const reported=window.lycheeAndroidShellVersion;
      const shell=reported?/^(\\d{1,2})\\.(\\d{1,2})\\.\\d{1,2}$/.exec(reported):
        /(?:^|\\s)LycheeFriends\\/(\\d{1,2})\\.(\\d{1,2})\\.\\d{1,2}(?:\\s|$)/.exec(navigator.userAgent);
      if(shell)return Number(shell[1])>8||Number(shell[1])===8&&Number(shell[2])>=3;
      return !reported&&!window.lycheeShellSettings&&window.Capacitor?.getPlatform?.()!=='android';
    }"""
    edits = (
        ("new Set(['drawModes'", "new Set(['painter','drawModes'"),
        ("const toolLinks=[[", "const toolLinks=[['painter','荔枝小画家','/client/painter-assets/icon.webp'],["),
        ("  function mount(root,account,access,initialGroup){", "  function mount(root,account,access,initialGroup){\n" + guard),
        ("    function go(view,params={},replace=false){", """    function go(view,params={},replace=false){
      if(view==='painter'&&!painterEnabled())return;
      const painterUrl=new URL(location.href);
      if(view==='painter')painterUrl.searchParams.set('painter','1');
      else painterUrl.searchParams.delete('painter');
      if(painterUrl.href!==location.href)history.replaceState(history.state,'',painterUrl);"""),
        ("if(['drawModes','drawLobby','drawRoom','tools','tool','history'].includes(route.view))",
         "if(['painter','drawModes','drawLobby','drawRoom','tools','tool','history'].includes(route.view))"),
        ("['一起玩',['drawing','quiz'", "['一起玩',['drawing','painter','quiz'"),
        ("if(dest==='drawing'&&!drawingEnabled())continue;", "if(dest==='drawing'&&!drawingEnabled()||dest==='painter'&&!painterEnabled())continue;"),
        ("      if(dest==='drawing')return go('drawModes');", "      if(dest==='painter')return go('painter');\n      if(dest==='drawing')return go('drawModes');"),
        ("      if(view.startsWith('draw')){", """      if(view==='painter'){
        if(disposeTool)disposeTool();
        let mounted=true, unmount;
        disposeTool=()=>{mounted=false;unmount?.();};
        header('荔枝小画家');main.append(h('p','正在准备画纸…','s8-panel'));
        Promise.all(['/client/painter.css','/client/painter-board.js','/client/painter.js'].map(loadDrawingFile)).then(()=>{
          if(!mounted||!shell.isConnected)return;
          main.replaceChildren();unmount=window.LycheePainter.mount(ui,account.id);
        }).catch(()=>{
          if(!mounted||!shell.isConnected)return;
          main.replaceChildren(h('p','画室资源暂未载入。','s8-panel'),btn('重新打开',()=>go('painter',{},true)));
        });
        return;
      }
      if(view.startsWith('draw')){"""),
        ("    window.addEventListener('lychee:android-ready',()=>{", """    window.addEventListener('lychee:android-ready',()=>{
      if(route.view==='painter'&&!painterEnabled()){tab('tools');return;}"""),
        ("    else pendingDrawingEntry=new URLSearchParams(location.search).has('drawing');", """    else pendingDrawingEntry=new URLSearchParams(location.search).has('drawing');
    if(painterEnabled()&&new URLSearchParams(location.search).has('painter')){
      stack.push({view:'tools',params:{}});route={view:'painter',params:{}};
    }"""),
    )
    for before, after in edits:
        if script.count(before) != 1:
            raise ValueError('Expected a single mobile Painter entry: ' + before)
        script = script.replace(before, after)
    files['client/social-v8.js'] = script.encode('utf8')
    for name in ('painter.css', 'painter-board.js', 'painter.js'):
        files['client/'+name] = (HERE/'painter'/name).read_bytes()
    for art in sorted((HERE/'painter/painter-assets').iterdir()):
        files['client/painter-assets/'+art.name] = art.read_bytes()


def painter_service(source, services):
    for name in FILES:
        copyfile(source/name, services/name)
    if os.environ.get('RENDER') == 'true':
        # Render's Debian Python is managed by the OS. Keep image dependencies
        # local to this prepared output and available to the worker at start.
        target = services.parent/'painter-python'
        subprocess.run([sys.executable, '-m', 'pip', 'install', '--only-binary=:all:', '--no-compile',
                        '--disable-pip-version-check', '--target', str(target), '-r',
                        str(HERE/'painter/requirements.txt')], check=True)
        subprocess.run([sys.executable, '-c', 'import cv2, numpy, PIL; print("Prepared Painter image libraries")'],
                       env={**os.environ, 'PYTHONPATH': str(target.resolve())}, check=True)
