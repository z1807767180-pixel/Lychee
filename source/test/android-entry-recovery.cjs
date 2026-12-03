// Run with a JDK, Playwright and Chromium. NODE_PATH may point at an existing Playwright install.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {chromium} = require('playwright');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'lychee-entry-'));
const probe = 'dev.lychee.pilot.AndroidEntryRecoveryProbe';
const src = path.resolve(__dirname, '../android/android/app/src/main/java/dev/lychee/pilot/EntryRecovery.java');
const classifyArgs = ['-cp', work, probe];
const requests = [];
let mode = 'app';
function expect(commands, expected) {
    const result = execFileSync('java', classifyArgs, {input:commands.join('\n')+'\n', encoding:'utf8'});
    assert.deepEqual(result.replace(/\r/g,'').split('\n').slice(0,-1), expected);
}
function driver(){
    const history=[];
    return command=>{
        history.push(command);
        const observed=execFileSync('java',classifyArgs,{input:history.join('\n')+'\n',encoding:'utf8'});
        return observed.replace(/\r/g,'').split('\n').at(-2);
    };
}
async function run(){
    execFileSync('javac', ['-encoding','UTF-8','-d',work,src,path.join(__dirname,'AndroidEntryRecoveryProbe.java')]);
    const script = execFileSync('java', [...classifyArgs,'script'], {encoding:'utf8'}).trim();
    let pendingImage;
    const server = http.createServer(async(req,res)=>{
        if(req.url==='/pending.png'){pendingImage=res;return;}
        if(req.url!='/mobile/'){res.writeHead(503).end('test subresource unavailable');return;}
        const form=mode; requests.push(form);
        if(form==='slow')await new Promise(resolve=>setTimeout(resolve,300));
        const code={wake503:503,down502:502,forbidden:403}[form]||200;
        const waking=form.startsWith('wake');
        const html=waking?'<title>Application loading</title><main>Render · SERVICE WAKING UP</main>'+
           (form==='wakePending'?'<img src="/pending.png">':''):
           ['app','slow'].includes(form)?'<section id="lychee-launch">荔枝</section><img src="/thumbnail">':'<main>Unavailable</main>';
        res.writeHead(code,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}).end(html);
    });
    let browser;
    try{
        await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
        browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined});
        const context=await browser.newContext();
        const page=await context.newPage();
        const url='http://127.0.0.1:'+server.address().port+'/mobile/';
        await page.goto(url);
        await page.evaluate(()=>localStorage.setItem('logged-in-fixture','retained'));
        const kinds={};
        for(const form of ['wake200','wake503','down502','slow','forbidden']){
            mode=form;
            const response=await page.goto(url);
            kinds[form]=[response.status(),await page.evaluate(script)];
        }
        assert.deepEqual(kinds,{wake200:[200,'waking'],wake503:[503,'waking'],down502:[502,'other'],slow:[200,'app'],forbidden:[403,'other']});
        const automatic=[];
        for(const form of ['wake200','wake503','down502']){
            const [code,kind]=kinds[form];
            expect(['resume','start','response '+code,'render '+kind,'render '+kind,'tick','start','stale','render '+kinds.slow[1],'tick','pause','resume'],
                   ['','','','timer=5000','','clear,reload','','','clear,ready','','','']);
            const send=driver(),begin=requests.length;
            send('resume');
            async function navigate(){
                send('start');
                const response=await page.goto(url);
                send('response '+response.status());
                return send('render '+await page.evaluate(script));
            }
            mode=form; assert.equal(await navigate(),'timer=5000');
            mode='app'; assert.equal(send('tick'),'clear,reload');
            assert.equal(await navigate(),'clear,ready');
            send('pause');assert.equal(send('resume'),'');
            const visits=requests.slice(begin);assert.deepEqual(visits,[form,'app']);
            automatic.push({scenario:form,documents:visits});
        }
        // Real provider document already committed, but its image has not finished.
        // Waiting for the window load event here would leave the user behind the interstitial.
        const send=driver();send('resume');send('start');mode='wakePending';
        await page.goto(url,{waitUntil:'domcontentloaded'});
        assert.equal(await page.evaluate(()=>document.readyState),'interactive');
        assert.equal(send('render '+await page.evaluate(script)),'timer=5000');
        assert.equal(send('tick'),'clear,reload');
        mode='app';send('start');await page.goto(url);
        assert.equal(send('render '+await page.evaluate(script)),'clear,ready');
        pendingImage?.end();automatic.push({scenario:'wakePending',documents:['wakePending','app']});
        // Background cancels the outstanding timer; resume rearms exactly one. A provider's own successful
        // navigation cancels it. No timer is ever scheduled for a normal slow document or a subresource.
        expect(['resume','start','render waking','pause','tick','resume','start','render app','tick','pause','resume'],
               ['','','timer=5000','cancel','','timer=5000','cancel','clear,ready','','','']);
        expect(['resume','start','tick','tick','render app','render app'],['','','','','clear,ready','']);
        expect(['resume','start','response 403','render other','tick'],['','','unavailable','','']);
        await context.setOffline(true);await assert.rejects(page.goto(url));
        expect(['resume','network false','launch','error true','tick','pause','network true','resume','start','render app'],
               ['','','unavailable','unavailable','','','','clear,reload','','clear,ready']);
        await context.setOffline(false);mode='app';await page.goto(url);
        assert.equal(await page.evaluate(()=>localStorage.getItem('logged-in-fixture')),'retained');
        const chain=['resume','start']; const events=['',''];
        for(const seconds of [5,10,15,20,25,30]){
            chain.push('error true','tick','start');events.push('timer='+seconds*1000,'clear,reload','');
        }
        chain.push('error true','tick','manual');events.push('unavailable','','clear,reload');expect(chain,events);
        console.log(JSON.stringify({browser:browser.version(),fixtures:kinds,automatic,offlineRejected:true,
          boundedForegroundRetries:6,retainedStorage:true,nonReloadingWarmResume:true},null,2));
    }finally{
        pendingImage?.end();
        try {if(browser)await browser.close();}finally{if(server.listening)await new Promise(resolve=>server.close(resolve));}
    }
}
run().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>{
    fs.rmSync(work,{recursive:true,force:true});
});
