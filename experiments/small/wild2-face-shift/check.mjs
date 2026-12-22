// Run with PLAYWRIGHT=<node_modules directory> node check.mjs.
// Real browser mouse PointerEvents drag and hold on both touch-device profiles.
// No state mutation, accelerated clock, or rules bypass. Notes UI alone is stubbed.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {dirname,resolve,join,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {create,LEVELS} from './sim.js';
import {createBooth,RUNGS} from './booth.js';
import {solveOne} from './drive.mjs';
import {assertHomeLinks} from '../../kit/check/home-link.mjs';
import {assertTomorrow} from '../../kit/check/tomorrow.mjs';
import {tabTo,keyShown} from '../../kit/check/keys.mjs';
import {answerLab,allowLocalSend,withAgent,assertNotice,assertRun,assertOffSendsNothing,assertNoLeak,waitForRuns} from '../../kit/check/lab-record.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const shots=resolve(dirname(fileURLToPath(import.meta.url)),'.review-artifacts/check');await mkdir(shots,{recursive:true});
const server=createServer(async(req,res)=>{const url=new URL(req.url,'http://local');if(url.pathname==='/notes/button.js'){res.writeHead(200,{'content-type':'text/javascript'});res.end('');return;}try{let path=resolve(root,'.'+decodeURIComponent(url.pathname));if(!path.startsWith(root+sep))throw Error('outside root');if(url.pathname.endsWith('/'))path=join(path,'index.html');const data=await readFile(path);res.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript'}[extname(path)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404);res.end('not found');}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}/small/wild2-face-shift/?seed=17&v=b`;
const require=createRequire(process.env.PLAYWRIGHT?join(resolve(process.env.PLAYWRIGHT),'x.js'):import.meta.url);
const {webkit,chromium,devices}=require('playwright');
const state=p=>p.evaluate(()=>window.faceShiftState());
async function shot(p,name){await p.bringToFront();await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));await p.screenshot({path:join(shots,name+'.png')});}
async function wait(p,fn,arg,timeout=10000){await p.waitForFunction(fn,arg,{timeout});}
async function step(name,run){
 try{return await run();}catch(error){throw new Error(name+' — '+error.message,{cause:error});}
}
async function boothKeys(page){
 const press=(key,why)=>step(why,()=>page.keyboard.press(key));
 const label=text=>step('Ring says '+text,()=>wait(page,t=>document.querySelector('#part:not([hidden])')?.textContent===t,text,2000));
 await page.goto(base.replace('&v=b','&keys=1&lang=en'));
 await step('Cold board receives focus',()=>wait(page,()=>document.activeElement===document.querySelector('#c')));
 await label('Head');
 await press('c','Cycle on a head-only face');await label('Head only');
 await press('m','Try a locked mouth');await label('Head · Mouth locked');
 assert.equal((await state(page)).state.elapsed,0,'selection alone does not start Patience');
 await press('ArrowRight','Stretch with one short press');
 await step('One press widens the face',()=>wait(page,()=>window.faceShiftState().state.x>=.1,null,2000));
 await press('Escape','Pause the booth');
 await step('Choose pause while holding arrows',()=>page.locator('#timing').click());
 await press('Escape','Resume the booth');
 await step('Hold Left with timer help',async()=>{
  await page.keyboard.down('ArrowLeft');
  await wait(page,()=>window.faceShiftState().state.patienceAge!==undefined);
  const before=(await state(page)).state;
  await wait(page,n=>window.faceShiftState().state.age>n+.35,before.age);
  const after=(await state(page)).state;
  assert.equal(after.patienceAge,before.patienceAge);assert.ok(after.x<before.x);
  await page.keyboard.up('ArrowLeft');
  await wait(page,n=>window.faceShiftState().state.patienceAge>n,after.patienceAge);
 });
 await page.goto(base.replace('&v=b','&rung=5&lang=tr'));
 await step('Tab to the Turkish board',()=>tabTo(page,'#c'));
 await press('m','Select the unlocked mouth');await label('Ağız');
 await press('ArrowUp','Raise the mouth corners');
 await press('h','Return to the head');await label('Baş');
 await step('Only the mouth moved',()=>wait(page,()=>{const f=window.faceShiftState().state.faces[0];return f.m>=.1&&f.w===0&&f.o===0;}));
}
async function aim(p,target){const st=await state(p);const origin={x:st.center.x,y:Math.min(st.center.y+100,p.viewportSize().height-120)};await p.mouse.move(origin.x,origin.y);await p.mouse.down();await p.mouse.move(origin.x+target.x*st.reach,origin.y+target.y*st.reach,{steps:10});}
async function solve(p){for(let level=0;level<4;level++){const targets=create(17,level).targets;for(let index=0;index<targets.length;index++){await wait(p,([level,index])=>{const v=window.faceShiftState();return v.mode==='play'&&v.state.level===level&&v.state.index===index&&v.state.phase==='play';},[level,index]);await aim(p,targets[index]);await wait(p,([level,index])=>{const v=window.faceShiftState();return v.mode==='end'||v.state.level!==level||v.state.shots.length>index;},[level,index]);await p.mouse.up();}console.log(`  ${p.label}: round ${level+1} captured ${targets.length}`);}}
// Recording: a played go sends one run record under the page's name; with the switch off nothing is sent.
async function recording(kind,device){const browser=await kind.launch({headless:true});try{const context=await browser.newContext({...device});const lab=await answerLab(context,new URL(base).origin);await allowLocalSend(context);const page=await context.newPage();page.label=kind.name();const errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(withAgent(base));await wait(page,()=>!!window.faceShiftState());await assertNotice(page,'#play');assert.equal(lab.sent.length,0,'nothing is sent before Play');
 await page.getByRole('button',{name:'Classic',exact:true}).tap();await solve(page);await wait(page,()=>window.faceShiftState().mode==='end');await waitForRuns(lab,'wild2-face-shift',1);
 const won=assertRun(lab,'wild2-face-shift',{outcomes:['won'],summaryKeys:['rounds','score','photos','best','stars']});assert.equal(won.data.summary.rounds,4);assert.equal(won.data.events.filter(e=>e.type==='round-cleared').length,4,'each of the four rounds is a cleared event');assertNoLeak(lab,['hf-lab']);
 await page.locator('#again').tap();await wait(page,()=>window.faceShiftState().mode==='play');await page.locator('#pause').tap();await wait(page,()=>window.faceShiftState().mode==='paused');
 await assertOffSendsNothing(page,lab,'wild2-face-shift',{play:async()=>{await page.locator('#resume').tap();await solve(page);await wait(page,()=>window.faceShiftState().mode==='end');}});
 assert.deepEqual(errors,[],'no errors');}finally{await browser.close();}}
async function phone(kind,device){const browser=await kind.launch({headless:true});try{const context=await browser.newContext({...device});const page=await context.newPage();page.label=device.defaultBrowserType==='webkit'?'webkit':'chromium';const label=kind.name();page.label=label;const errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});page.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});await page.goto(base);await wait(page,()=>!!window.faceShiftState());assert.equal((await state(page)).audio,false);await shot(page,label+'-menu');await page.getByRole('button',{name:'Classic',exact:true}).tap();assert.equal((await state(page)).audio,true);await wait(page,()=>window.faceShiftState().hint===true,null,5000);await shot(page,label+'-hint');await page.locator('#pause').tap();const paused=await state(page);await page.waitForTimeout(300);assert.equal((await state(page)).state.elapsed,paused.state.elapsed);await page.locator('#resume').tap();await aim(page,{x:-.8,y:.8});await page.waitForTimeout(350);assert.equal((await state(page)).state.shots.length,0);assert.equal((await state(page)).hint,false);await shot(page,label+'-mid-play');await page.mouse.up();try{await solve(page);}catch(error){console.error('Failure snapshot',await state(page));await shot(page,label+'-failure');throw error;}await wait(page,()=>window.faceShiftState().mode==='end');let end=await state(page);assert.equal(end.cleared,4);assert.equal(end.shots,18);assert.equal(end.saved.best,1800);assert.equal(end.saved.runs,1);assert.ok(end.saved.stars.every(n=>n>=1));await shot(page,label+'-end');await page.locator('#again').tap();assert.equal((await state(page)).state.level,0);assert.equal((await state(page)).shots,0);await page.evaluate(()=>window.dispatchEvent(new Event('blur')));assert.equal((await state(page)).mode,'paused');await page.reload();await wait(page,()=>!!window.faceShiftState());assert.equal((await state(page)).saved.best,1800);assert.equal((await state(page)).saved.runs,1);
 const small=await browser.newContext({...device,viewport:{width:360,height:640}});const sp=await small.newPage();sp.on('pageerror',e=>errors.push(String(e)));sp.on('console',m=>{if(m.type()==='error')errors.push(m.text());});await sp.goto(base);await wait(sp,()=>!!window.faceShiftState());await shot(sp,label+'-small-menu');await sp.locator('#classic').tap();await shot(sp,label+'-small-play');const geometry=await sp.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,buttons:[...document.querySelectorAll('button')].filter(e=>e.getClientRects().length).map(e=>{const b=e.getBoundingClientRect();return {w:b.width,h:b.height,x:b.x,y:b.y};})}));assert.equal(geometry.overflow,false);assert.ok(geometry.buttons.every(b=>b.w>=48&&b.h>=48&&b.y>=0&&b.y+b.h<=640));
 // Actual touch pointer dispatch also exercises the shared stick, cancellation and no stale drag.
 await sp.evaluate(()=>{const c=document.querySelector('#c');const ev=(type,x,y)=>c.dispatchEvent(new PointerEvent(type,{pointerId:9,pointerType:'touch',clientX:x,clientY:y,bubbles:true}));ev('pointerdown',180,440);ev('pointermove',222.5,397.5);});await sp.waitForTimeout(100);let touch=await state(sp);assert.equal(touch.state.x,.5);assert.equal(touch.state.y,-.5);await sp.evaluate(()=>document.querySelector('#c').dispatchEvent(new PointerEvent('pointercancel',{pointerId:9,pointerType:'touch',bubbles:true})));await sp.waitForTimeout(100);assert.equal((await state(sp)).state.held,0);await wait(sp,()=>window.faceShiftState().mode==='end',null,23000);assert.equal((await state(sp)).cleared,0);await shot(sp,label+'-small-loss');await sp.locator('#again').tap();assert.equal((await state(sp)).mode,'play');await small.close();assert.deepEqual(errors,[]);console.log(`PASS ${label}: 18 real-pointer photos, 4 rounds, pause/blur/restart/save, 360x640, touch cancel, 0 page/console/HTTP errors`);await context.close();}finally{await browser.close();}}
// The cold open (2026-11-26, the default): the page opens on the first sitter with the notice on screen. Nothing is sent and
// no sound is made before the first touch; the first drag starts the run; a page put away mid-run sends what it has.
async function coldOpen(kind,device,viewport){const browser=await kind.launch({headless:true});try{const context=await browser.newContext({...device,...(viewport?{viewport}:{})});const lab=await answerLab(context,new URL(base).origin);await allowLocalSend(context);const page=await context.newPage();const label=`${kind.name()}-cold-${page.viewportSize().width}x${page.viewportSize().height}`;const errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});page.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});
 await page.goto(withAgent(base.replace('?seed=17&v=b','?seed=3')));await wait(page,()=>window.faceShiftState()?.mode==='play');let st=await state(page);assert.equal(st.game,'booth');assert.equal(st.audio,false,'no sound before the first touch');
 await step('Show grab hint on the opening frame',async()=>{
  assert.equal(await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(window.faceShiftState().hint)))),true);
 });
 await assertNotice(page,'#c');const notice=await page.locator('#cold .lab-notice').boundingBox();assert.ok(notice&&notice.y>=st.faces[0].y+st.faces[0].r,'the notice sits below the face');
 const overlap=await page.evaluate(()=>{const c=document.querySelector('#cold').getBoundingClientRect(),p=document.querySelector('#pause').getBoundingClientRect();return {overflow:document.documentElement.scrollWidth>innerWidth,clash:c.top<p.bottom,coldTop:c.top};});assert.equal(overlap.overflow,false);assert.equal(overlap.clash,false);
 await page.waitForTimeout(900);assert.equal((await state(page)).state.elapsed,0,'the first sitter waits for the first touch');assert.equal(lab.sent.length,0,'nothing is sent before the first touch');await shot(page,label+'-open');
 const goal=st.state.target.w;const t0=Date.now();const sp=st.faces[0];await page.mouse.move(sp.x-60*sp.r/100,sp.y+20*sp.r/100);await page.mouse.down();await page.mouse.move(sp.x-60*sp.r/100+goal*85,sp.y+20*sp.r/100,{steps:6});await wait(page,()=>window.faceShiftState().shots>=1,null,8000);await page.mouse.up();const firstPhoto=(Date.now()-t0)/1000;
 st=await state(page);assert.equal(st.audio,true,'the first touch makes the sound');assert.equal(await page.locator('#cold').isVisible(),false,'the strip leaves after the first photo');await shot(page,label+'-photo');
 const visibility=v=>page.evaluate(v=>{Object.defineProperty(document,'visibilityState',{value:v,configurable:true});document.dispatchEvent(new Event('visibilitychange',{bubbles:true}));},v);const partSent=()=>lab.sent.find(r=>r.kind==='run'&&r.game==='wild2-face-shift'&&r.data.sofar);
 // kit/lab.js queues the part made as the page is hidden (a post made as a page unloads is cancelled) and posts it when the page is back.
 await visibility('hidden');await page.waitForTimeout(300);assert.equal(partSent(),undefined,'the part waits while the page is away');await visibility('visible');for(let t=0;t<8000&&!partSent();t+=50)await page.waitForTimeout(50);const run=partSent();assert.ok(run,'the part made on hide is sent when the page is back');assert.equal(run.data.outcome,null,'the run is still open');assert.equal(run.data.sofar.start.cold,true);assert.ok(run.data.sofar.events.some(e=>e.type==='first-photo'),'the first photo is in the record');
 await page.locator('#pause').tap();await page.locator('#toMenu').tap();assert.equal((await state(page)).mode,'menu');await page.locator('#play').tap();assert.equal((await state(page)).mode,'play','the menu still plays');
 assert.deepEqual(errors,[]);console.log(`PASS ${label}: opens in play, notice on screen, nothing sent or heard before the touch, first photo ${firstPhoto.toFixed(1)}s after it, partial run held on hide and sent on return, menu reachable`);}finally{await browser.close();}}
// The booth (2026-11-24): real pointer drags on the parts of the face. Play opens it; the classic save is untouched.
const DAY='2026-11-24';
async function booth(kind,device){const browser=await kind.launch({headless:true});try{const context=await browser.newContext({...device,viewport:{width:390,height:844}});const lab=await answerLab(context,new URL(base).origin);await allowLocalSend(context);const errors=[];const label=kind.name()+'-booth';
 const open=async query=>{const page=await context.newPage();page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});page.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});await page.goto(withAgent(base.replace('?seed=17','?'+query)));await wait(page,()=>!!window.faceShiftState());return page;};
 const drag=async(page,face,lx,ly,dx,dy)=>{const st=await state(page);const sp=st.faces[face],f=st.state.faces[face],wide=1+f.w*.3,tall=1-f.w*.2;const x=sp.x+lx*sp.r/100*wide,y=sp.y+ly*sp.r/100*tall;await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx,y+dy,{steps:6});await page.waitForTimeout(80);await page.mouse.up();await page.waitForTimeout(60);return (await state(page)).state;};
 // First ten seconds: Play, then one sideways drag anywhere on the face takes the first photo.
 // The whole ladder runs on WebKit; Chromium plays the last three rungs so the full check fits in 10 minutes.
 const full=kind.name()==='webkit',from=full?1:RUNGS.length-2;let page=await open(full?'seed=3':`seed=3&rung=${from}`);const tapped=Date.now();await page.getByRole('button',{name:'Play',exact:true}).tap();assert.equal((await state(page)).game,'booth');
 let firstPhoto=NaN;if(full){const goal=(await state(page)).state.target.w;await drag(page,0,-60,20,goal*85,0);await wait(page,()=>window.faceShiftState().shots>=1,null,8000);firstPhoto=(Date.now()-tapped)/1000;assert.ok(firstPhoto<10,`first photo in ${firstPhoto}s`);}
 // Pause freezes the booth clock.
 await page.locator('#pause').tap();const paused=(await state(page)).state.elapsed;await page.waitForTimeout(300);assert.equal((await state(page)).state.elapsed,paused);await shot(page,label+'-pause');await page.locator('#resume').tap();
 // The whole ladder with real drags; a photo strip at the end; new keys only.
 const t0=Date.now();while(Date.now()-t0<300000){const st=await state(page);if(st.mode==='end')break;if(st.mode==='play'&&st.state.phase==='play'){await solveOne(page);await page.waitForTimeout(200);}else await page.waitForTimeout(120);}
 let end=await state(page);assert.equal(end.mode,'end','the ladder ends with the photo strip');await assertTomorrow(page,false);assert.ok(full?end.shots>=32:end.shots>=2,`${end.shots} photos`);assert.equal(end.booth.runs,1);assert.equal(end.booth.best,end.score);assert.deepEqual(end.saved,{v:1,best:0,runs:0,stars:[0,0,0,0],sound:true},'the classic save is not touched');
 await waitForRuns(lab,'wild2-face-shift',1);const run=assertRun(lab,'wild2-face-shift',{outcomes:['won'],summaryKeys:['mode','rungs','score','photos','missed','bestStreak','best']});assert.equal(run.data.summary.mode,'booth');assert.equal(run.data.events.filter(e=>e.type==='rung-cleared').length,RUNGS.length-from+1,'one event for each rung played');
 const fits=await page.evaluate(()=>{const r=document.querySelector('#end .card').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth;});assert.ok(fits,'the end card fits the screen width');await shot(page,label+'-end');console.log(`  ${label}: ${full?`first photo ${firstPhoto.toFixed(1)}s, full ladder`:`rungs ${from}-${RUNGS.length}`}: ${end.shots} photos, ${end.state.missed} left early, score ${end.score}, ${((Date.now()-t0)/1000).toFixed(0)}s`);
 // Encore (2026-11-26): the end card offers it; it plays with every part open and three lives, and the menu keeps it.
 assert.equal(await page.locator('#encore').isVisible(),true,'the booth end card offers the encore');await page.locator('#encore').tap();await wait(page,()=>window.faceShiftState().mode==='play');
 let en=await state(page);assert.equal(en.game,'encore');assert.equal(en.state.mode,'encore');assert.equal(en.state.open.length,7,'every part is open in the encore');
 const e0=Date.now();while(Date.now()-e0<40000){const v=await state(page);if(v.shots>=2)break;if(v.mode==='play'&&v.state.phase==='play'){await solveOne(page);await page.waitForTimeout(200);}else await page.waitForTimeout(120);}
 en=await state(page);assert.ok(en.shots>=2,`encore photos ${en.shots}`);await shot(page,label+'-encore');await page.locator('#pause').tap();await page.locator('#toMenu').tap();assert.equal(await page.locator('#encoreMenu').isVisible(),true,'the menu offers the encore after a booth run');
 await page.close();
 // Parts: the brow moves the brows only; mirror flips; twins move the face they land on.
 page=await open('seed=5&rung=4');await page.locator('#play').tap();let st=await drag(page,0,0,-50,0,-40);assert.ok(st.faces[0].b>.3&&st.faces[0].w===0&&st.faces[0].o===0,'a brow drag moves the brows only');await page.close();
 page=await open('seed=5&rung=11');await page.locator('#play').tap();st=await drag(page,0,-62,18,40,0);assert.ok(st.faces[0].w<-.3,'mirror: a drag right narrows the head');await page.close();
 page=await open('seed=5&rung=14');await page.locator('#play').tap();{const s0=Date.now();let v,seen=false;while(Date.now()-s0<30000){v=await state(page);if(v.shots>=1)break;if(v.state.sneezed&&!seen){seen=true;await shot(page,label+'-sneeze');}if(v.mode==='play'&&v.state.phase==='play'){await solveOne(page);await page.waitForTimeout(150);}else await page.waitForTimeout(100);}
  v=await state(page);assert.ok(v.shots>=1,'the sneeze rung takes a photo');assert.ok(seen,'the sitter sneezed before the photo');const sh=v.state.shots.find(x=>!x.missed);assert.ok(sh,'a photo');}await page.close();
 page=await open('seed=5&rung=13');await page.locator('#play').tap();st=await drag(page,1,-62,18,40,0);assert.ok(st.faces[1].w>.3&&st.faces[0].w===0,'twins: the drag works on the face it lands on');await shot(page,label+'-twins');await page.close();
 // The daily: the page's sitters are the rules' sitters for that day; its best is kept under its own key.
 page=await open(`day=${DAY}`);await page.locator('#daily').tap();st=(await state(page)).state;assert.equal(st.mode,'daily');assert.deepEqual(st.targets,structuredClone(createBooth({mode:'daily',day:DAY}).targets),'the daily matches the rules for that day');
 if(!full){const d0=Date.now();while(Date.now()-d0<120000){const v=await state(page);if(v.mode==='end')break;if(v.mode==='play'&&v.state.phase==='play'){await solveOne(page);await page.waitForTimeout(200);}else await page.waitForTimeout(120);}
 end=await state(page);assert.equal(end.mode,'end');assert.ok(await page.evaluate(()=>document.querySelector('#end .card').getBoundingClientRect().right<=innerWidth),'the daily end card fits the screen width');assert.deepEqual(end.daily,{v:1,day:DAY,best:end.score});assert.ok(await page.locator('#shareDay').isVisible(),'Share today on the daily end card');await assertTomorrow(page,true);assert.ok(await page.evaluate(()=>document.querySelector('#shareDay').getBoundingClientRect().bottom<=innerHeight),'Share today is on screen');await page.locator('#endMenu').tap();assert.match(await page.locator('#dailyLine').textContent(),new RegExp(String(end.score)));}await page.close();
 // Turkish: every card word comes from words.js.
 page=await open('lang=tr');assert.equal(await page.locator('#play').textContent(),'Oyna');assert.equal(await page.evaluate(()=>document.documentElement.lang),'tr');await page.locator('#lang').tap();assert.equal(await page.locator('#play').textContent(),'Play');await page.close();
 await assertHomeLinks(context,`${base}&from=small&lang=tr`,['menu','end'],'‹ Cep');
 assert.deepEqual(errors,[]);console.log(`PASS ${label}: ${full?'first photo <10s, full ladder':'last three rungs'} with real drags, recording, parts, mirror, twins, daily, pause, Turkish, 0 errors`);}finally{await browser.close();}}
try{if(!process.argv.includes('--desktop')){if(!process.argv.includes('--chromium'))await coldOpen(webkit,devices['iPhone 13']);if(!process.argv.includes('--webkit')){await coldOpen(chromium,devices['Pixel 7']);await coldOpen(chromium,devices['Pixel 7'],{width:360,height:640});}if(process.argv.includes('--cold'))process.exit(0);if(!process.argv.includes('--chromium')){if(!process.argv.includes('--booth')){await phone(webkit,devices['iPhone 13']);await recording(webkit,devices['iPhone 13']);}await booth(webkit,devices['iPhone 13']);}if(!process.argv.includes('--webkit')){if(!process.argv.includes('--booth')){await phone(chromium,devices['Pixel 7']);await recording(chromium,devices['Pixel 7']);}await booth(chromium,devices['Pixel 7']);}}
 const browser=await chromium.launch();try{const page=await browser.newPage({viewport:{width:1280,height:800}});await page.goto(base);await page.locator('#classic').click();await page.keyboard.down('ArrowRight');await page.waitForTimeout(690);await page.keyboard.up('ArrowRight');await page.keyboard.down('ArrowUp');await page.waitForTimeout(625);await page.keyboard.up('ArrowUp');await page.keyboard.down('Space');await wait(page,()=>window.faceShiftState().state.shots.length===1);await page.keyboard.up('Space');await aim(page,create(17,0).targets[1]);await wait(page,t=>{const s=window.faceShiftState().state;return s.index===1&&Math.abs(s.x-t.x)<.01&&Math.abs(s.y-t.y)<.01;},create(17,0).targets[1],1500);let during=await state(page);assert.ok(Math.abs(during.state.x-create(17,0).targets[1].x)<.01,'touch during shutter remains tracked');await page.mouse.up();await page.locator('#pause').click();await page.locator('#resume').focus();await page.keyboard.press('Space');assert.equal((await state(page)).mode,'play','Space activates focused Resume');await shot(page,'desktop-keyboard');console.log('PASS desktop: keyboard captures a photo');
 // Keys only (kit/keys.js): on the brow rung, Tab to Play and to the face; B takes the brows and Up raises them, the head stays.
 const kp=await browser.newPage({viewport:{width:1280,height:800}});await kp.goto(base.replace('seed=17','seed=5&rung=4'));await tabTo(kp,'#play');await kp.keyboard.press('Enter');await tabTo(kp,'#c',{back:true});await keyShown(kp,'#c');
 await kp.keyboard.press('b');await kp.keyboard.down('ArrowUp');await kp.waitForTimeout(500);await kp.keyboard.up('ArrowUp');const kf=(await state(kp)).state.faces[0];assert.ok(Math.abs(kf.b)>.05&&kf.w===0&&kf.o===0,`B and Up move the brows only: ${JSON.stringify(kf)}`);console.log('PASS desktop: keys pick a part');
 await boothKeys(kp);console.log('PASS desktop: focused booth, short presses, locked and unlocked parts, timer help');}finally{await browser.close();}
}finally{server.close();}
