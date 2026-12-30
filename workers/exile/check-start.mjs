// Compare a cold browser context on each load. Timings are specific to this
// local HTTP/1.1 model. HTTP/2, HTTP/3, a warm kit and a CDN can differ.
// Compare the original import graph, just the built entry, and the same
// built entry with shared module hints in the initial HTML.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import pw from './browsers.mjs';
import { resolve, extname, sep } from 'node:path';
import { readFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { gzipSync } from 'node:zlib';
import { exileBundle } from '../../scripts/exile-bundle.mjs';

const root=resolve(import.meta.dirname,'../..'),base=resolve(root,'experiments');
const engine=process.argv[2]||'chromium';
assert(['chromium','webkit','firefox'].includes(engine));
const entry='/exile/frontier/main.js',files=new Map();
const types={'.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.html':'text/html','.png':'image/png','.woff2':'font/woff2'};
const bundle=await exileBundle(root);
const packed=gzipSync(bundle.code);
const household=await exileBundle(root,'solo'),packedHouse=gzipSync(household.code);
const withHints=gzipSync(readFileSync(resolve(base,'exile/index.html'),'utf8')
  .replace('<script type="module"',[...['three.core.js','three.module.js'].map(name=>
    '<link rel="modulepreload" href="../kitchen/vendor/r187/'+name+'">'),'<script type="module"'].join('\n')));
const digest=v=>createHash('sha256').update(v).digest('hex');
function read(path){
  if(!files.has(path)){
    if(!['/exile/','/kit/','/kitchen/','/all/'].some(k=>path.startsWith(k)))return;
    const file=resolve(base,'.'+path);
    if(!file.startsWith(base+sep)||!Object.hasOwn(types,extname(file))||!existsSync(file))return;
    files.set(path,gzipSync(readFileSync(file)));
  }
  return files.get(path);
}
let trial;
const server=createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  const path=pathname==='/exile/'?pathname+'index.html':pathname;
  const body=path==='/exile/index.html'&&trial.kind==='preload'?withHints:
    trial.kind!=='source'&&path===entry?packed:
    trial.kind!=='source'&&path==='/exile/hf/solo.js'?packedHouse:read(path);
  if(!body){res.writeHead(404);res.end();return;}
  if(path.endsWith('.js')){
    trial.js++;
    if(path==='/exile/hf/engine.js'||path==='/exile/hf/engine-5.2.js')trial.earlier=true;
    if(path==='/exile/hf/engine-5.3.1.js')trial.engines++;
    trial.gzip+=body.byteLength;
    // The retry script must load independently of the entry it watches.
    if(path==='/exile/frontier/loading.js')trial.retry++;
    else if(path.startsWith('/exile/frontier/'))trial.application++;
  }
  setTimeout(()=>{
    res.writeHead(200,{'Content-Type':types[extname(path)],'Content-Encoding':'gzip',
      'Content-Length':body.byteLength,'Cache-Control':'no-store'});
    res.end(body);
  },trial.delay);
});
const browser=await pw[engine].launch(engine==='chromium'?{channel:'chromium',args:['--enable-gpu','--enable-webgl']}:{});
const rows=[];
try{
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const address='http://127.0.0.1:'+server.address().port+'/exile/?debug=1&renderer=three&labRunSource=agent';
  let reference;
  async function run(kind,delay,warmup=false){
    trial={kind,delay,js:0,retry:0,application:0,gzip:0,engines:0};
    const page=await browser.newPage({viewport:{width:1064,height:650},deviceScaleFactor:1});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      const ready=()=>{
        if(!window.__exile||!document.querySelector('#loading')?.hidden)return requestAnimationFrame(ready);
        window.openedAt=performance.now();
      };
      document.addEventListener('DOMContentLoaded',()=>requestAnimationFrame(ready));
    });
    try{
      await page.goto(address);
      assert.deepEqual(errors,[]);
      await page.waitForFunction(()=>window.openedAt>0);
      const shot=await page.evaluate(()=>{
        const {w,view}=window.__exile;
        return {ms:window.openedAt,triangles:view.renderer.info.render.triangles,world:JSON.stringify(w)};
      });
      assert(shot.triangles>500);
      const {js,application,gzip}=trial;
      assert.equal(trial.retry,1,'one independent retry script');
      assert(kind==='source'?application>50:application===1);
      assert.equal(trial.engines,0,'the title must not load a private actor clock');
      const mark=digest(shot.world);
      const button=(id,v)=>page.locator('button[data-do="'+id+'"]'+(v?'[data-value="'+v+'"]':'')).filter({visible:true}).first().click();
      await button('new');await button('title','world');await button('difficulty','hearth');
      await page.locator('#seed').fill('87201');
      const start=performance.now();await button('begin');
      await page.locator('#hud button[data-do="use"]').filter({hasText:'Mara'}).waitFor();
      const firstPlay=Math.round(performance.now()-start),soloRequests=trial.js-js;
      assert.equal(trial.engines,1);
      assert(!trial.earlier,'a fresh household loaded the earlier engine');
      assert(kind==='source'?soloRequests>45:soloRequests<=10,'household dependencies');
      await button('use');
      await page.getByRole('dialog',{name:'Seven sacks'}).waitFor();
      const choices=await page.locator('#panel .choices button').allInnerTexts();
      assert.equal(choices.length,3);
      await page.locator('#panel .choices button').first().click();
      await page.locator('#panel [data-do=reply]').waitFor();
      const story=await page.evaluate(()=>window.__exile.p.story.opening);
      assert.equal(story,'grain');
      assert.deepEqual(errors,[]);
      const observed={mark,choices,story};
      if(!reference)reference=observed;
      assert.deepEqual(observed,reference,'initial world or first three alternatives changed');
      if(!warmup)rows.push({kind,delay,js,application,gzip,ms:Math.round(shot.ms),firstPlay,soloRequests});
    }finally{await page.close();}
  }
  const quick=process.argv.includes('--smoke');
  for(const arm of ['source','bundle','preload'])await run(arm,0,!quick);
  if(!quick)for(const delay of [0,40]){
    for(const arm of ['source','bundle','preload','preload','bundle','source'])await run(arm,delay);
  }
  console.log(JSON.stringify({engine,version:browser.version(),modules:bundle.modules.length,
    importCount:bundle.imports.length,entryBytes:Buffer.byteLength(bundle.code),digest:reference.mark,rows},null,2));
}finally{
  server.closeAllConnections();server.close();
  await browser.close();
}
