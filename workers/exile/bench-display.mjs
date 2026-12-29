// Real time, hardware hints and input events. Allow only local game GETs.
// Use a fresh, local-only browser. Counts new rendered frames observed at rAF boundaries,
// not GPU scan-out. Durations include stalls and exclude transitions between phases.
// The first GPU label comes from the initial WebGL context, before a possible switch.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const [backend='chromium',address='http://127.0.0.1:4564',choice='auto',quality='auto']=process.argv.slice(2);
const {hostname,origin}=new URL(address);
assert(['127.0.0.1','localhost'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(backend));
assert(['auto','unity','three'].includes(choice));
assert(['auto','high','full','light'].includes(quality));
const pw=createRequire(process.env.PLAYWRIGHT?resolve(process.env.PLAYWRIGHT,'package.json'):import.meta.url)('playwright');
const browser=await pw[backend].launch(backend==='chromium'?{channel:'chromium',args:['--enable-gpu','--enable-webgl']}:{});
try {
 const page=await browser.newPage({viewport:{width:1280,height:800},deviceScaleFactor:1,serviceWorkers:'block'});
 page.setDefaultTimeout(30000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route(/^https?:/,r=>new URL(r.request().url()).origin===origin&&r.request().method()==='GET'?r.continue():r.fulfill({status:204}));
 await page.addInitScript(()=>{
   const t=()=>Math.round(performance.now()*10)/10;
   const log=window.sceneLog={phase:'landing',samples:[],phases:{},transitions:[],hidden:false};
   let view,frame=-1,last,jaw;
   document.addEventListener('visibilitychange',()=>{if(document.hidden)log.hidden=true;});
   function record(){
     requestAnimationFrame(record);
     if(!window.__exile?.view)return;
     const {w,p,view:v,quality,scale,playing,ready}=__exile;
     const mode=v.atlas?'map':v.engine;
     if(log.first===undefined){
       log.first=t();
       const gl=v.renderer?.getContext();
       const gpu=gl?.getExtension('WEBGL_debug_renderer_info');
       log.gpu=gl?.getParameter(gpu?.UNMASKED_RENDERER_WEBGL??gl.RENDERER);
       log.hints=[navigator.hardwareConcurrency,navigator.deviceMemory??null,navigator.connection?.effectiveType??null];
     }
     if(playing&&ready&&!log.enter)log.enter=t();
     if(v!==view||mode!==last){
       log.transitions.push([t(),mode,log.phase]);
       frame=-1;view=v;last=mode;jaw=null;
     }
     const next=mode==='map'?undefined:mode==='unity'?v.unity.frames:v.renderer?.info.render.frame;
     if(!Number.isFinite(next)||frame===next)return;
     frame=next;
     if(!log.phases[log.phase])return;
     if(log.phase==='conversation')jaw??=v.actors?.get('mara')?.getObjectByName('jaw');
     log.samples.push([log.phase,t(),mode,quality,scale,w.tick,p.x,p.z,jaw?.rotation.x]);
   }
   requestAnimationFrame(record);
 });
 const root=origin+'/exile/?debug=1&labRunSource=agent'+(choice==='auto'?'':'&renderer='+choice);
 const hit=(id,value)=>page.locator('button[data-do="'+id+'"]'+(value?'[data-value="'+value+'"]':'')+':visible').first().click();
 await page.goto(root);
 await page.waitForFunction(()=>sceneLog.first);
 if(quality!=='auto'){
   await hit('title','options');
   await hit('setting','quality|'+quality);
   await hit('title','landing');
 }
 await hit('new');
 await hit('title','world');
 await hit('difficulty','hearth');
 await page.fill('#seed','87201');
 await hit('begin');
 await page.waitForFunction(()=>sceneLog.enter);
 await page.locator('#hud [data-do=use]').filter({hasText:'Mara'}).waitFor();
 if(choice!=='auto')await page.waitForFunction(name=>__exile.view.engine===name,choice);
 const start=key=>page.evaluate(key=>{
   sceneLog.phases[key]=[performance.now()];
   sceneLog.phase=key;
 },key);
 const end=async ms=>page.evaluate(ms=>new Promise(resolve=>{
   setTimeout(()=>{sceneLog.phases[sceneLog.phase].push(performance.now());sceneLog.phase='gap';resolve();},ms);
 }),ms);
 await start('camp');await end(4500);
 await page.keyboard.press('e');
 await page.locator('#panel .speech').waitFor();
 await start('conversation');await end(4400);
 await page.keyboard.press('1');
 await page.locator('#panel [data-do=reply]').waitFor();
 await hit('close');
 await page.keyboard.press('g');
 await page.waitForFunction(()=>__exile.p.mounted);
 await page.keyboard.press('r');
 await page.keyboard.down('Shift');
 await start('ride');
 await page.keyboard.down('w');
 try{await end(6000)}finally{await page.keyboard.up('w');await page.keyboard.up('Shift')}
 const {samples,phases,...info}=await page.evaluate(()=>sceneLog);
 assert(!info.hidden);assert.deepEqual(errors,[]);
 const round=n=>Math.round(n*10)/10;
 const report={};
 for(const [name,[a,b]] of Object.entries(phases)){
  const rows=samples.filter(q=>q[0]===name);
  const gaps=rows.slice(1).map((q,i)=>q[1]-rows[i][1]).sort((a,b)=>a-b);
  const t=rows.at(-1),h=rows[0];
  assert.ok(gaps.length>10,JSON.stringify({name,info}));
  const q=p=>round(gaps[Math.ceil(p*gaps.length)-1]);
  report[name]={frames:rows.length,duration:round(b-a),rate:round(rows.length*1000/(b-a)),
    median:q(.5),p95:q(.95),peak:q(1),over50:gaps.filter(d=>d>50).length,
    modes:[...new Set(rows.map(r=>r.slice(2,5).join('/')))],ticks:t[5]-h[5],
    metres:round(Math.hypot(t[6]-h[6],t[7]-h[7]))};
 }
 // This checks distinct jaw positions in the posed rig. The separate
 // check-unity-actors test compares visible pixels during speech.
 const angles=samples.filter(r=>r[0]==='conversation'&&Number.isFinite(r[8])).map(r=>Math.round(r[8]*1000));
 report.conversation.jawPoses=new Set(angles).size;
 assert(report.conversation.jawPoses>8);
 assert.equal(report.conversation.ticks,0);
 assert(report.ride.metres>18);
 assert(report.ride.ticks>=70);
 for(const {modes} of Object.values(report)){
   if(quality!=='auto')assert(modes.every(q=>q.includes('/'+quality+'/')));
   if(choice!=='auto')assert(modes.every(q=>q.startsWith(choice+'/')));
 }
 console.log(JSON.stringify({backend,version:browser.version(),choice,quality,...info,report}));
}finally{await browser.close()}
