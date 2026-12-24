// Phone acceptance checks. PLAYWRIGHT points to node_modules containing playwright.
// Arguments: chromium or webkit for one engine; only=run,recording,extras,firstMinute,lookingBack,keys for some parts (a loaded machine).
const parts=(process.argv.find(a=>a.startsWith('only='))||'').slice(5).split(',').filter(Boolean),want=part=>!parts.length||parts.includes(part);
{const known=['run','recording','extras','firstMinute','lookingBack','keys'],bad=parts.filter(p=>!known.includes(p));if(bad.length)throw Error(`only=: unknown part ${bad.join(', ')} (known: ${known.join(', ')})`);}
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, join, extname, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { answerLab, allowLocalSend, withAgent, assertNotice, assertRun, assertNoLeak, assertOffSendsNothing, waitForRuns, runRecords, eventRecords } from '../../kit/check/lab-record.mjs';
import { keyPlay, tabTo, keyShown } from '../../kit/check/keys.mjs';
const here=dirname(fileURLToPath(import.meta.url)), root=resolve(here,'../..');
const shots=process.env.SHOTS || join(tmpdir(),'thankful-shots'); await mkdir(shots,{recursive:true});
const server=createServer(async(req,res)=>{try {
 const url=new URL(req.url,'http://localhost');
 if(url.pathname==='/favicon.ico'){res.writeHead(204);res.end();return;}
 if(url.pathname==='/notes/button.js'){res.writeHead(200,{'content-type':'text/javascript'});res.end('');return;} // served by the site, not this folder
 let file=resolve(root,'.'+decodeURIComponent(url.pathname)); if(url.pathname.endsWith('/'))file=join(file,'index.html');
 if(!file.startsWith(root+sep))throw Error('outside root');
 const body=await readFile(file);res.writeHead(200,{'content-type':({'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css'})[extname(file)] || 'application/octet-stream','cache-control':'no-store'});res.end(body);
 }catch{res.writeHead(404);res.end('not found');}});
if(!process.env.PLAYWRIGHT)throw Error('Set PLAYWRIGHT to a node_modules directory that has playwright');
const require=createRequire(join(resolve(process.env.PLAYWRIGHT),'x.js'));
const {webkit,chromium,devices}=require('playwright');
const state=page=>page.evaluate(()=>window.__thankful.state);
const total=s=>Object.values(s.days).reduce((n,a)=>n+a.length,0);
async function tapStep(page,name,selector,options){
 try{await page.locator(selector).tap(options);}
 catch(error){throw new Error(`${name}: ${error.message}`,{cause:error});}
}
async function secondDay(page,base){
 await page.goto(`${base}/small/thankful/?day=2026-11-24&lang=en`);await page.waitForFunction(()=>!!window.__thankful);
 const rain='[data-kind="rain"]';
 assert.equal(await page.textContent('#line'),'Thanks today · 0 of 3 · 3 left');
 assert.equal(await page.locator('#tray [aria-pressed=true]').count(),0,'yesterday’s picks do not carry over');
 await tapStep(page,'day two, pick rain',rain);
 assert.equal(await page.getAttribute(rain,'aria-pressed'),'true');
 assert.equal(await page.locator(rain).isDisabled(),true);
 assert.equal(await page.textContent('#line'),'Thanks today · 1 of 3 · 2 left');
 await tapStep(page,'day two, repeat rain',rain,{force:true});
 assert.equal(total(await state(page)),4,'a repeat does not fill another slot');
 // Read the star on the first animation frame after the click, before a fade could finish.
 await page.evaluate(()=>document.querySelector('#look').addEventListener('click',()=>{
   window.firstSky=new Promise(resolve=>requestAnimationFrame(()=>{
     const c=document.querySelector('#c'),scale=c.width/innerWidth;
     const p=window.__thankful.lights.find(l=>l.day===window.__thankful.today);
     resolve(p?c.getContext('2d').getImageData(Math.floor(p.x*scale),Math.floor(p.y*scale),1,1).data[0]:0);
   }));
 },{once:true}));
 await tapStep(page,'switch to sky after planting','#look');
 assert.equal(await page.textContent('#look'),'sky');
 assert.ok(await page.evaluate(()=>window.firstSky)>200,'today’s star has a bright centre on the first sky frame');
 await tapStep(page,'switch to lamps','#look');
 assert.equal(await page.textContent('#look'),'lamps');
 assert.equal(await page.textContent('#name'),'Thankful Lamps');
 assert.equal(await page.title(),'Thankful Lamps');
 await page.reload();await page.waitForFunction(()=>!!window.__thankful);
 assert.equal(await page.getAttribute(rain,'aria-pressed'),'true','rain stays marked after reload');
 await tapStep(page,'day two, pick rest','[data-kind="rest"]');
 assert.equal(await page.textContent('#line'),'Thanks today · 2 of 3 · 1 left');
 assert.equal(total(await state(page)),5);
 await tapStep(page,'day two, finish with bread','[data-kind="bread"]');
 assert.match(await page.textContent('#info'),/^Day 2 · 6 thanks/);
 assert.equal(await page.textContent('#line'),'Your lamps are lit for today.');
}
async function nonblank(page){assert.ok(await page.locator('canvas').first().evaluate(c=>{const ctx=c.getContext('2d'), p=ctx.getImageData(0,0,c.width,c.height).data;let first=null;for(let i=0;i<p.length;i+=Math.max(4,Math.floor(p.length/4096/4)*4)){const v=`${p[i]},${p[i+1]},${p[i+2]},${p[i+3]}`;if(first===null)first=v;else if(v!==first)return true;}return false;}),'canvas contains rendered detail');}
async function run(name,engine,device,base){
 const browser=await engine.launch();
 try{const context=await browser.newContext({...device});const page=await context.newPage();const errors=[],external=[];
 page.on('pageerror',e=>errors.push(String(e)));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 page.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});
 await context.route('**/*',route=>{if(new URL(route.request().url()).origin!==base){external.push(route.request().url());return route.abort();}return route.continue();});
 for(const look of ['sky','lamps','garden']){
  await page.goto(`${base}/small/thankful/?day=2026-11-23&look=${look}`);await page.waitForFunction(()=>!!window.__thankful);
  await page.evaluate(()=>localStorage.clear());await page.reload();await page.waitForFunction(()=>!!window.__thankful);
  assert.equal(await page.evaluate(()=>window.__thankful.look),look,'look query selects renderer');
  assert.equal(total(await state(page)),0);await nonblank(page);await page.screenshot({path:join(shots,`${name}-${look}-empty.png`)});
  await page.locator('[data-kind="bread"]').tap();await page.locator('[data-kind="water"]').tap();await page.locator('[data-kind="home"]').tap();
  assert.equal(total(await state(page)),3,'three taps add three lights');
  const picture=await page.evaluate(()=>window.__thankful.picture());
  assert.equal(picture.width,1080,`${look} picture width`);assert.equal(picture.height,1350,`${look} picture height`);assert.ok(picture.bytes>20000,`${look} picture contains PNG data`);
  await page.waitForFunction(()=>window.__thankful.lights.some(p=>p.day==='2026-11-23'));
  const point=await page.evaluate(()=>window.__thankful.lights.find(p=>p.day==='2026-11-23'));
  assert.ok(point,'a recorded light has a hit target');
  await page.locator('canvas').first().tap({position:{x:point.x,y:point.y}});
  assert.match(await page.locator('#label').innerText(),/Mon 23 Nov/,'light label shows its recorded date');
  assert.match(await page.locator('#label').innerText(),/bread|water|home|🍞|💧|🏠/i,'light label shows its recorded picture');
  assert.equal(await page.locator('[data-kind="family"]').isDisabled(),true,'fourth tap control disabled');
  // The disabled fourth control is also tested through the public action boundary.
  await page.evaluate(()=>window.__thankful.give('family'));assert.equal(total(await state(page)),3,'fourth light rejected');
  await page.reload();await page.waitForFunction(()=>!!window.__thankful);assert.equal(total(await state(page)),3,'reload preserves lights');
  if(look==='garden')await secondDay(page,base);
  const saved=await page.evaluate(()=>JSON.stringify({...localStorage}));
  await page.goto(`${base}/small/thankful/?day=2026-11-23&look=${look}&demo=40`);await page.waitForFunction(()=>!!window.__thankful);
  assert.equal(await page.evaluate(()=>window.__thankful.look),look,'demo look query selects renderer');
  assert.equal(total(await state(page)),120,'40 completed demo days');await nonblank(page);
  assert.ok(await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(window.__thankful.lights.length)))))>=45,'a grown sky shows at least 15 days at once');
  await page.screenshot({path:join(shots,`${name}-${look}-demo40.png`)});
  for(const k of ['bread','rain','tree'])await page.evaluate(k=>window.__thankful.give(k),k);await page.waitForTimeout(2600);await page.screenshot({path:join(shots,`${name}-${look}-demo40-done.png`)});
  assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),saved,'demo never writes storage');
 }
 assert.deepEqual(external,[],'no external network requests');assert.deepEqual(errors,[],'no browser exceptions');console.log(`ok thankful ${name}`);
 }finally{await browser.close();}}
// Play recording: the notice is on the page before the first thanks, a day's three thanks send one run record
// under the page's name, typed words are never sent, and with the switch off nothing is sent.
async function recording(name,engine,device,base){
 const browser=await engine.launch();
 try{const context=await browser.newContext({...device});const page=await context.newPage();const errors=[];
 page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
 const lab=await answerLab(context,base);await allowLocalSend(context);
 const url=day=>withAgent(`${base}/small/thankful/?day=${day}&look=lamps`);
 await page.goto(url('2026-11-24'));await page.waitForFunction(()=>!!window.__thankful);await page.evaluate(()=>localStorage.removeItem('thankful:v1'));await page.reload();await page.waitForFunction(()=>!!window.__thankful);
 await assertNotice(page);assert.equal(lab.sent.length,0,'nothing is sent before a thanks is given');
 // The notice says that typed words are not recorded, and so does the card they are typed on, in the page's language.
 for(const [l,notice,card] of [['en',/words you type are not recorded\./,/does not record them/],['tr',/Yazdığın kelimeler bu kayda girmez\./,/kaydına girmez/]]){
  await page.locator('#settings').tap();if(await page.evaluate(()=>document.documentElement.lang)!==l)await page.locator('#lang').tap();await page.locator('#settingsCard .close').tap();
  if(await page.locator('.lab-notice-more').first().getAttribute('aria-expanded')!=='true')await page.locator('.lab-notice-more').first().tap(); // one line until it is opened
  await page.waitForFunction(s=>new RegExp(s).test(document.querySelector('.lab-notice').innerText),notice.source);
  await page.locator('[data-kind="spark"]').tap();assert.match(await page.locator('#wordsKept').innerText(),card);
  assert.ok(await page.evaluate(()=>{const r=document.querySelector('#wordForm').getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;}),`${l}: the words card fits the screen`);
  await page.waitForTimeout(500);await page.screenshot({path:join(shots,`${name}-words-${l}.png`)});await page.locator('#words .close').tap();await page.screenshot({path:join(shots,`${name}-notice-${l}.png`)});}
 await page.locator('#settings').tap();await page.locator('#lang').tap();await page.locator('#settingsCard .close').tap();
 await page.locator('[data-kind="bread"]').tap();await page.locator('[data-kind="water"]').tap();
 assert.equal(lab.sent.length,0,'a run that is not finished sends nothing yet');
 await page.locator('[data-kind="spark"]').tap();await page.fill('#word','SECRETWORD');await page.locator('#wordForm button[type=submit]').tap();
 await waitForRuns(lab,'thankful',1);
 const run=assertRun(lab,'thankful',{outcomes:['won'],summaryKeys:['thanks']});
 assert.deepEqual(run.data.summary,{thanks:3,look:'lamps',back:0});
 assert.deepEqual(run.data.events.filter(e=>e.type==='thanks').map(e=>e.data),[{n:1},{n:2},{n:3}]);
 const events=run.data.events.map(e=>e.type);assert.deepEqual(events,['thanks','thanks','thanks','daily-finished']);
 assertNoLeak(lab,['SECRETWORD','bread','water','spark','wheat','sunflower']);
 for(const record of lab.sent)assert.ok((record.data.trace??[]).every(item=>!['d','u','m','x','p','b','k','K','kf'].includes(item[1])),'no input trace');assert.equal(await page.evaluate(()=>window.__thankful.state.days['2026-11-24'][2].t),'SECRETWORD','the words stay on the device');
 await page.locator('#settings').tap();await assertOffSendsNothing(page,lab,'thankful',{play:async()=>{await page.locator('#settingsCard .close').tap();await page.goto(url('2026-11-25'));await page.waitForFunction(()=>!!window.__thankful);for(const k of ['bread','water','home'])await page.locator(`[data-kind="${k}"]`).tap();}});
 assert.equal(runRecords(lab,'thankful').length,1,'one run record in all');assert.equal(eventRecords(lab,'thankful').length,1);
 assert.deepEqual(errors,[],'no browser exceptions');console.log(`ok thankful recording ${name}`);
 }finally{await browser.close();}}

// Daily flowers, Turkish, sound for each action, the smallest phone and the frame budget (2026-11-25).
async function extras(name,engine,device,base){
 const browser=await engine.launch();
 try{const errors=[];
 const fresh=async(opts={})=>{const context=await browser.newContext({...device,...opts});await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
  await context.addInitScript(()=>{window.__notes=0;const A=window.AudioContext||window.webkitAudioContext;if(A){for(const m of ['createOscillator','createBufferSource']){const f=A.prototype[m];A.prototype[m]=function(...a){window.__notes++;return f.apply(this,a);};}}
   const raf=window.requestAnimationFrame.bind(window);window.__work=[];window.requestAnimationFrame=cb=>raf(t=>{const a=performance.now();cb(t);window.__work.push(performance.now()-a);});
   try{Object.defineProperty(navigator,'canShare',{value:undefined});}catch{}});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});return {context,page};};
 // The flowers on the buttons follow the date, the same for everyone; days before the change grow the old ones.
 let {context,page}=await fresh();
 for(const [day,bread,light] of [['2026-11-24','wheat','sunflower'],['2026-11-25','barley','dandelion'],['2026-11-26','oats','sunflower'],['2026-11-27','wheat','marigold']]){
  await page.goto(`${base}/small/thankful/?day=${day}&lang=en`);await page.waitForFunction(()=>!!window.__thankful);
  assert.equal(await page.locator('[data-kind="bread"]').getAttribute('aria-label'),`bread: ${bread}`,`${day}: bread grows ${bread}`);assert.equal(await page.locator('[data-kind="light"]').getAttribute('aria-label'),`light: ${light}`);}
 // Every action makes a sound (counted as notes started on the one audio context) and moves something.
 await page.goto(`${base}/small/thankful/?day=2026-11-26&lang=en`);await page.evaluate(()=>localStorage.removeItem('thankful:v1'));await page.reload();await page.waitForFunction(()=>!!window.__thankful);
 const notes=()=>page.evaluate(()=>window.__notes);const sounds={};
 const act=async(label,fn)=>{const a=await notes();await fn();await page.waitForTimeout(250);sounds[label]=(await notes())-a;};
 await act('thanks',()=>page.locator('[data-kind="bread"]').tap());
 assert.ok(await page.evaluate(()=>window.__thankful.zoom)>1.3,'a one-day garden is drawn larger');
 await act('look',()=>page.locator('#look').tap());await act('look back',async()=>{await page.locator('#look').tap();await page.locator('#look').tap();});
 await act('settings',()=>page.locator('#settings').tap());await act('language',()=>page.locator('#lang').tap());
 assert.equal(await page.locator('[data-kind="bread"] span').innerText(),'ekmek','the buttons speak Turkish');assert.equal(await page.locator('#line').innerText(),'Bugün · 1/3 teşekkür · 2 kaldı');
 await act('language back',()=>page.locator('#lang').tap());await act('back',()=>page.locator('#settingsCard .close').tap());
 await act('something else',()=>page.locator('[data-kind="spark"]').tap());await act('give words',async()=>{await page.fill('#word','tea');await page.locator('#wordForm button[type=submit]').tap();});
 await page.waitForTimeout(1300);const p=await page.evaluate(()=>window.__thankful.lights.find(l=>l.day==='2026-11-26'));
 await act('flower',()=>page.locator('canvas').first().tap({position:{x:p.x,y:p.y}}));assert.match(await page.locator('#label').innerText(),/oats|passionflower/,'the label names the flower');
 await act('third',()=>page.locator('[data-kind="home"]').tap());await page.waitForTimeout(1200);
 assert.match(await page.locator('#info').innerText(),/^Day 1 · 3 thanks/,'the finished day says which day it is');
 await act('picture',async()=>{await Promise.all([page.waitForEvent('download'),page.locator('#picture').tap()]);});
 await act('reset',async()=>{await page.locator('#settings').tap();await page.locator('#reset').tap();});await act('clear',()=>page.locator('#clear').tap());
 for(const [k,v] of Object.entries(sounds))assert.ok(v>0,`${k} makes a sound`);
 // Nothing hides behind the words in a grown garden, and the page stays inside the frame budget.
 await page.goto(`${base}/small/thankful/?day=2026-11-26&lang=en&demo=60`);await page.waitForFunction(()=>!!window.__thankful);await page.waitForTimeout(800);
 await page.evaluate(()=>{window.__work.length=0;for(const k of ['bread','rain','tree'])window.__thankful.give(k);});await page.waitForTimeout(3000);
 const work=await page.evaluate(()=>{const a=window.__work;return {mean:a.reduce((x,y)=>x+y,0)/a.length,max:Math.max(...a),n:a.length};});
 assert.ok(work.mean<8,`mean page work per frame ${work.mean.toFixed(2)} ms`);
 const under=await page.evaluate(()=>{const L=document.getElementById('line').getBoundingClientRect(),P=document.getElementById('picture').getBoundingClientRect();return window.__thankful.lights.filter(l=>l.y>L.top-20&&l.y<P.bottom).length;});
 assert.equal(under,0,'no flower behind the words');
 // Zoom never pushes days in a column into each other: where the rows are already tight (a short screen), the garden stays at zoom 1, as on main.
 for(const n of [2,4,14]){await page.goto(`${base}/small/thankful/?day=2026-11-28&lang=en&demo=${n}`);await page.waitForFunction(()=>!!window.__thankful);await page.waitForTimeout(2500);
  const gap=await page.evaluate(()=>{const z=window.__thankful.zoom,c=new Map();for(const l of window.__thankful.lights)c.set(l.day,l);const a=[...c.values()];let worst=Infinity;for(const p of a)for(const q of a)if(p!==q&&Math.abs(p.cx-q.cx)<1)worst=Math.min(worst,Math.abs(p.cy-q.cy)-(2*p.radius+20*z)*.85);return {worst,z};});
  assert.ok(gap.worst>=0||gap.z<1.01,`demo ${n}: zoom ${gap.z.toFixed(2)} pushes days in a column together (${gap.worst.toFixed(1)} px)`);}
 await context.close();
 // The smallest phone, in both languages: every control inside the screen, the title clear of the look button, no scroll.
 for(const lang of ['en','tr']){({context,page}=await fresh({viewport:{width:320,height:568}}));
  await page.goto(`${base}/small/thankful/?day=2026-11-26&lang=${lang}${lang==='tr'?'&from=small':''}`);await page.waitForFunction(()=>!!window.__thankful);await page.waitForTimeout(500);
  if(lang==='tr')assert.equal(await page.locator('#ritual .kit-home').innerText(),'‹ Cep','opened from the small games: a way back under the tray');
  const fit=await page.evaluate(()=>({out:[...document.querySelectorAll('header button,#tray button,#line,#ritual .kit-home')].filter(e=>{const q=e.getBoundingClientRect();return q.left<0||q.top<0||q.right>innerWidth||q.bottom>innerHeight;}).length,gap:document.getElementById('looks').getBoundingClientRect().left-document.getElementById('name').getBoundingClientRect().right,scroll:document.scrollingElement.scrollHeight-innerHeight+document.scrollingElement.scrollWidth-innerWidth}));
  assert.deepEqual([fit.out,fit.scroll],[0,0],`${lang} 320x568: everything inside, no scroll`);assert.ok(fit.gap>=8,`${lang} 320x568: title clear of the look button (${fit.gap} px)`);
  await page.screenshot({path:join(shots,`${name}-320-${lang}.png`)});await context.close();}
 assert.deepEqual(errors,[],'no browser exceptions');console.log(`ok thankful extras ${name}: sounds ${Object.keys(sounds).length}/${Object.keys(sounds).length} actions, mean work ${work.mean.toFixed(2)} ms, max ${work.max.toFixed(1)} ms over ${work.n} frames`);
 }finally{await browser.close();}}
// The first minute (2026-11-26): what a first-time visitor who has not tapped yet sees, in variant a (the default) and b (as before).
async function firstMinute(name,engine,device,base){
 const browser=await engine.launch();
 try{const context=await browser.newContext({...device});const page=await context.newPage();const errors=[];
 page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await context.route('**/*',route=>new URL(route.request().url()).origin!==base?route.abort():route.continue());
 const T=()=>page.evaluate(()=>{const t=window.__thankful;return {bed:t.bed,visitors:t.visitors,lineTop:t.lineTop,variant:t.variant};});
 const fresh=async q=>{await page.goto(`${base}/small/thankful/?day=2026-11-26${q}`);await page.waitForFunction(()=>!!window.__thankful);await page.evaluate(()=>localStorage.clear());await page.reload();await page.waitForFunction(()=>!!window.__thankful&&window.__thankful.lineTop>0);await page.waitForTimeout(300);};
 const hinted=()=>page.evaluate(()=>!!document.querySelector('.kit-hint.on'));
 // a: a cold open shows where a thanks goes, says what to do, and the tray breathes.
 await fresh('');let s=await T();
 assert.equal(s.variant,'a','a is the default');
 assert.ok(s.bed&&s.bed.seeds===3,'an empty garden shows today\'s bed with three seeds');assert.ok(s.bed.y<s.lineTop,'the bed is above the words');
 assert.equal(await page.textContent('#info'),'Tap something you are thankful for.','a first visit says what to do');
 assert.equal(await page.evaluate(()=>document.querySelector('#tray').classList.contains('invite')),true,'the tray invites a tap');
 const t0=Date.now();await page.waitForFunction(()=>!!document.querySelector('.kit-hint.on'),null,{timeout:9000}).catch(()=>{});assert.equal(await hinted(),true,'a visitor who does not tap is shown the tap');assert.ok(Date.now()-t0>2500,'not before about 3.5 s of idle');
 await page.screenshot({path:join(shots,`${name}-first-hint.png`)});
 await page.locator('[data-kind="bread"]').tap();await page.waitForTimeout(200);
 assert.equal(await hinted(),false,'the hint goes on the first thanks');assert.equal(await page.evaluate(()=>localStorage.getItem('thankful:hint')),'1','and is remembered');
 assert.equal(await page.evaluate(()=>document.querySelector('#tray').classList.contains('invite')),false,'the tray stops breathing after the first thanks');
 assert.equal((await T()).bed.seeds,2,'one seed fewer');assert.equal(await page.textContent('#info'),'','the first-visit line goes once a thanks is given');
 await page.waitForTimeout(1300);await page.screenshot({path:join(shots,`${name}-first-one.png`)});
 await page.locator('[data-kind="friend"]').tap();await page.locator('[data-kind="spark"]').tap();await page.fill('#word','the sea');await page.locator('#wordForm [type=submit]').tap();
 await page.waitForFunction(()=>window.__thankful.visitors===1,null,{timeout:4000});s=await T();
 assert.equal(s.bed,null,'a full day has no bed');
 const want=await page.evaluate(async()=>{const m=await import('./sim.js'),w=await import('./words.js');return ['bread','friend','spark'].map(k=>w.t(m.species('2026-11-27',k)));});
 assert.equal(await page.isVisible('#tomorrow'),true,'tomorrow shows under a finished day');
 assert.deepEqual(await page.$$eval('#tomorrow i',els=>els.map(e=>e.textContent)),want,'tomorrow names the flowers today\'s kinds grow tomorrow');
 assert.deepEqual(Object.keys(JSON.parse(await page.evaluate(()=>localStorage.getItem('thankful:v1')))).sort(),['days','look','sound','v'],'the save format is unchanged');
 await page.waitForTimeout(2600);await page.screenshot({path:join(shots,`${name}-first-done.png`)});
 // A returning visitor gets no first-visit line and no hint.
 await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('thankful:v1'));s.days={'2026-11-20':[{k:'bread'}]};localStorage.setItem('thankful:v1',JSON.stringify(s));localStorage.removeItem('thankful:hint');});
 await page.reload();await page.waitForFunction(()=>!!window.__thankful);await page.waitForTimeout(4200);
 assert.equal(await page.textContent('#info'),'','no first-visit line for a garden with days');assert.equal(await hinted(),false,'no hint for a player with a save');
 assert.equal((await T()).bed?.seeds,3,'the bed shows every day until the first thanks');
 // b: the page as it was before.
 await fresh('&v=b');s=await T();
 assert.equal(s.variant,'b');assert.equal(s.bed,null,'b: no bed');assert.equal(await page.textContent('#info'),'','b: no first-visit line');
 assert.equal(await page.evaluate(()=>document.querySelector('#tray').classList.contains('invite')),false,'b: the tray is still');
 await page.waitForTimeout(4200);assert.equal(await hinted(),false,'b: no hint');
 for(const k of ['bread','water','home'])await page.locator(`[data-kind="${k}"]`).tap();await page.waitForTimeout(400);
 assert.equal(await page.isVisible('#tomorrow'),false,'b: no tomorrow');assert.equal((await T()).visitors,0,'b: no butterflies');
 // A short screen: the bed never sits on the words.
 await page.setViewportSize({width:320,height:568});
 for(const l of ['en','tr']){await fresh(`&lang=${l}`);s=await T();assert.ok(!s.bed||s.bed.y<s.lineTop,`320x568 ${l}: the bed is clear of the words`);await page.screenshot({path:join(shots,`${name}-first-320-${l}.png`)});}
 assert.deepEqual(errors,[],'no browser exceptions');console.log(`ok thankful first minute ${name}`);
 }finally{await browser.close();}}
// Looking back and the long garden (2026-12-22): a year of days seeded in the real save format, with words typed long ago.
// The diary shows them on the device; nothing of them is sent, drawn into a kept wreath or put in the address.
// The elements kit/lab.js treats as buttons when it names what was pressed.
const LABELLED='button,[role=button],a[href],summary,label,input[type=button],input[type=submit],input[type=checkbox],input[type=radio],[role=tab],[role=menuitem],[role=switch],[role=checkbox]';
async function lookingBack(name,engine,device,base){
 const browser=await engine.launch();
 try{const errors=[],today='2026-12-22';
 const add=(day,n)=>{const d=new Date(day+'T12:00:00');d.setDate(d.getDate()+n);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
 const K=['bread','water','home','family','friend','health','rain','rest','work','tree','light'];
 const seed=n=>{const days={};for(let i=1;i<=n;i++){if(i%9===4)continue;const day=add(today,-i);days[day]=i%7===0?[{k:K[i%11]},{k:'spark',t:'OLDSECRET '+i}]:[{k:K[i%11]},{k:K[(i+3)%11]},{k:K[(i+7)%11]}];}return {v:1,days,look:'garden',sound:true};};
 const open=async(n,opts={},lang='en',edit=null)=>{const context=await browser.newContext({...device,...opts});await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
  const lab=await answerLab(context,base);await allowLocalSend(context);
  await context.addInitScript(()=>{const raf=window.requestAnimationFrame.bind(window);window.__work=[];window.requestAnimationFrame=cb=>raf(t=>{const a=performance.now();cb(t);window.__work.push(performance.now()-a);});
   window.__texts=[];const f=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(...a){window.__texts.push(String(a[0]));return f.apply(this,a);};try{Object.defineProperty(navigator,'canShare',{value:undefined});}catch{}});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  const url=withAgent(`${base}/small/thankful/?day=${today}&lang=${lang}`),made=seed(n);edit?.(made);const save=JSON.stringify(made);
  await page.goto(url);await page.evaluate(s=>{localStorage.clear();localStorage.setItem('thankful:v1',s);},save);await page.goto(url);await page.waitForFunction(()=>!!window.__thankful&&window.__thankful.lineTop>0);await page.waitForTimeout(400);return {context,page,lab,save};};
 const T=(page,f,arg)=>page.evaluate(f,arg);
 let {context,page,lab,save}=await open(360);
 // An old save loads unchanged, and a year of days shows its trees.
 assert.equal(await T(page,()=>localStorage.getItem('thankful:v1')),save,'opening the page leaves a year-long save byte for byte');
 assert.equal(await T(page,()=>window.__thankful.ambient.trees),10,'320 days with thanks: ten trees');assert.equal(await T(page,()=>window.__thankful.ambient.light),null,'the sky is the night it always was until the player chooses otherwise');
 // The cull draws exactly the lights that working out every day would, at the newest days, mid-way and the oldest.
 for(const where of [0,.37,1]){await page.evaluate(async w=>{const t=window.__thankful;if(w){const all=Object.keys(t.state.days).sort();t.goTo(all[w===1?0:Math.floor(all.length*(1-w))]);}await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));},where);
  const same=await T(page,()=>new Promise(r=>requestAnimationFrame(()=>{const t=window.__thankful,a=t.lights.map(p=>[p.day,p.index,p.x,p.y]),b=t.reference();r({a:JSON.stringify(a)===JSON.stringify(b),n:a.length,m:b.length,pan:t.pan});})));
  assert.ok(same.a&&same.n>=30,`pan ${same.pan.toFixed(0)}: the lights drawn (${same.n}) are the lights of the whole garden on this screen (${same.m})`);}
 await T(page,()=>{document.querySelector('#label').hidden=true;});await page.keyboard.press('Escape');
 // Coming back: one earlier day by how long ago it was, never a gap; it opens the diary on that day, where the old words are.
 await page.reload();await page.waitForFunction(()=>!!window.__thankful&&window.__thankful.lineTop>0);
 assert.equal(await page.locator('#memory span').innerText(),'A month ago today','the day to remember');assert.doesNotMatch(await page.locator('#ritual').innerText(),/missed|away|since|streak/i,'no word about a gap');
 await page.locator('#memory').tap();await page.waitForFunction(()=>document.querySelector('#back').classList.contains('on'));
 assert.equal(await T(page,()=>window.__thankful.book.month),'2026-11');assert.equal(await page.locator('.dayRow.mark').getAttribute('data-day'),'2026-11-22','the diary opens on that day');assert.match(await page.locator('#dayList').innerText(),/OLDSECRET 28/,'the diary shows a day\'s own words on the device');
 assert.equal(await page.locator('.dayRow').count(),await T(page,()=>Object.keys(window.__thankful.state.days).filter(d=>d.startsWith('2026-11')).length),'one row for each November day with thanks, none for a day without');
 assert.equal(await T(page,()=>document.querySelector('#c').inert),true,'the garden behind the diary is inert');
 // What a recorder of pressed buttons would read from a row (kit/lab.js: aria-label, else text) holds no date and no typed word; a screen reader still gets both, as the row's description.
 const rows=await T(page,()=>[...document.querySelectorAll('.dayRow')].map(b=>({label:b.getAttribute('aria-label'),told:(b.getAttribute('aria-describedby')||'').split(' ').map(id=>document.getElementById(id)?.textContent||'').join(' ')})));
 assert.ok(rows.every(r=>r.label==='Show this day in the garden'),`a row's label says what it does and nothing else (${rows.find(r=>r.label!=='Show this day in the garden')?.label})`);assert.ok(rows.some(r=>/OLDSECRET 28/.test(r.told))&&rows.every(r=>/\d/.test(r.told)),'the date and the words are the row\'s description');
 assert.doesNotMatch(await T(page,()=>[...document.querySelectorAll('[aria-label],[title]')].map(e=>(e.getAttribute('aria-label')||'')+(e.getAttribute('title')||'')).join('|')),/SECRET/,'no label or title on the page carries a typed word');
 assert.doesNotMatch(await T(page,lab=>[...document.querySelectorAll(lab)].map(e=>e.getAttribute('aria-label')||e.textContent||e.getAttribute('title')||'').join('|'),LABELLED),/SECRET/,'with the diary open, nothing a recorder of pressed buttons reads (kit/lab.js: aria-label, else text, else title) carries a typed word');
 // A month far back: two taps to the page, one more to stand in the garden on that day.
 const oldest=await T(page,()=>[...document.querySelectorAll('#month option')].length);assert.equal(oldest,13,'thirteen months to choose from');
 await page.selectOption('#month',{index:oldest-1});assert.equal(await T(page,()=>window.__thankful.book.month),'2025-12');
 await page.locator('#newerMonth').tap();assert.equal(await T(page,()=>window.__thankful.book.month),'2026-01');assert.match(await page.locator('#monthLine').innerText(),/^\d+ thanks · \d+ days$/);
 const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#wreathKeep').tap()]);assert.equal(download.suggestedFilename(),'thankful-2026-01.png');
 const drawn=await T(page,()=>window.__texts.join('|'));assert.ok(drawn.includes('January 2026')&&!/OLDSECRET/.test(drawn),'the kept wreath names the month and none of the words');
 const day=await page.locator('.dayRow').nth(2).getAttribute('data-day');await page.locator('.dayRow').nth(2).tap();
 await page.waitForFunction(d=>!document.querySelector('#back').classList.contains('on')&&window.__thankful.lights.some(p=>p.day===d)&&!document.querySelector('#label').hidden,day);
 const lay=await T(page,()=>{const L=document.querySelector('#label').getBoundingClientRect(),t=window.__thankful,d=document.querySelector('#label p').textContent;const p=t.lights.filter(p=>d&&p.day).find(p=>Math.abs(p.x-innerWidth/2)<200);return {top:L.top,bottom:L.bottom,left:L.left,right:L.right,line:t.lineTop,text:document.querySelector('#label').innerText};});
 assert.match(lay.text,/Jan/);assert.match(lay.text,/Also that day/,'the note reads the whole day');assert.ok(lay.bottom<=lay.line&&lay.left>=0&&lay.right<=device.viewport.width,`the note is inside the garden, above the words (${JSON.stringify(lay)})`);
 assert.ok((await T(page,()=>window.__texts)).includes('JAN 2026'),'the month sign of a new year names the year');
 const hit=await T(page,d=>{const t=window.__thankful,p=t.lights.find(p=>p.day===d),L=document.querySelector('#label').getBoundingClientRect();return p.x>L.left&&p.x<L.right&&p.y>L.top&&p.y<L.bottom;},day);assert.equal(hit,false,'the note does not cover the flower it is about');
 // The option: the sky follows the clock only when chosen, kept in its own key; the diary save is untouched.
 await page.locator('#settings').tap();await page.locator('#options [data-value="clock"]').tap();assert.notEqual(await T(page,()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(window.__thankful.ambient.light))))),null,'Follows the clock lights the sky by the hour');
 assert.equal(await T(page,()=>localStorage.getItem('thankful:set:hours')),'clock');assert.equal(await T(page,()=>localStorage.getItem('thankful:v1')),save,'looking back and options never rewrite the diary');
 await page.locator('#lookBack2').tap();await page.waitForFunction(()=>document.querySelector('#back').classList.contains('on'));await page.keyboard.press('Escape');assert.equal(await T(page,()=>document.querySelector('.screen.on')),null,'Escape closes the diary');
 // In the sky and lamps a finished day promises no flowers (lab-92i0), and the record holds counts only.
 await page.locator('#look').tap();assert.equal(await T(page,()=>window.__thankful.look),'sky');
 for(const k of ['bread','water'])await page.locator(`[data-kind="${k}"]`).tap();await page.locator('[data-kind="spark"]').tap();await page.fill('#word','NEWSECRET');await page.locator('#wordForm button[type=submit]').tap();
 assert.match(await page.locator('#info').innerText(),/^Day 321 · \d+ thanks$/);assert.equal(await page.isVisible('#tomorrow'),false,'no flowers for tomorrow under the sky');assert.equal(await page.isVisible('#lookBack'),true,'a finished day offers Look back');
 await waitForRuns(lab,'thankful',1);const run=assertRun(lab,'thankful',{outcomes:['won'],summaryKeys:['thanks','back']});assert.equal(run.data.summary.back,2,'the record counts the diary opened twice');
 assert.match(JSON.stringify(lab.sent),/"hours":"clock"/,'the run names the option in use');
 assertNoLeak(lab,['OLDSECRET','NEWSECRET','bread','water','spark','wheat','sunflower','2026-01','2025-12']);assert.doesNotMatch(await T(page,()=>location.href+document.title+document.cookie),/SECRET/);
 await context.close();
 // Two long typed thanks on one day, opened from the diary at 390 wide: the note is wider than half the screen and stands clear of its flower.
 const wide=add(today,-3);({context,page}=await open(12,{viewport:{width:390,height:664}},'en',s=>{s.days[wide]=[{k:'spark',t:'OLDSECRET WWWWWWWWWWWWWW'},{k:'spark',t:'OLDSECRET MMMMMMMMMMMMMM'}];}));
 await page.locator('#settings').tap();await page.locator('#lookBack2').tap();await page.waitForFunction(()=>document.querySelector('#back').classList.contains('on'));await page.locator(`.dayRow[data-day="${wide}"]`).tap();
 await page.waitForFunction(d=>!document.querySelector('.screen.on')&&window.__thankful.lights.some(p=>p.day===d)&&!document.querySelector('#label').hidden,wide);
 await page.waitForTimeout(700);const note=await T(page,d=>{const t=window.__thankful,L=document.querySelector('#label').getBoundingClientRect(),shown=document.querySelector('#label').innerText;const p=t.lights.filter(p=>p.day===d).sort((a,b)=>Math.abs(a.x-innerWidth/2)-Math.abs(b.x-innerWidth/2))[0];return {w:L.width,over:t.lights.filter(q=>q.day===d).filter(q=>shown.includes(t.state.days[d][q.index].t)&&q.x>L.left&&q.x<L.right&&q.y>L.top&&q.y<L.bottom&&q===p).length,in:L.left>=0&&L.right<=innerWidth&&L.top>=0,px:p.x,py:p.y,top:L.top,bottom:L.bottom,left:L.left,right:L.right};},wide);
 const centre=await T(page,d=>{const t=window.__thankful,L=document.querySelector('#label').getBoundingClientRect(),first=document.querySelector('#label').innerText;const i=t.state.days[d].findIndex(x=>first.indexOf(x.t)>=0&&first.indexOf(x.t)<first.indexOf('Also'));const p=t.lights.find(q=>q.day===d&&q.index===i);return p?p.x>L.left&&p.x<L.right&&p.y>L.top&&p.y<L.bottom:null;},wide);
 const seen=await T(page,()=>{const L=document.querySelector('#label'),r=L.getBoundingClientRect(),t=window.__thankful;return {top:r.top,bottom:r.bottom,line:t.lineTop,opacity:getComputedStyle(L).opacity,through:!L.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)),front:(L.style.pointerEvents='auto',[[.5,.5],[.1,.1],[.9,.9]].every(([a,b])=>L.contains(document.elementFromPoint(r.left+r.width*a,r.top+r.height*b)))),text:(L.style.pointerEvents='',L.innerText)};});
 assert.equal(centre,false,`390 wide: the note of two long thanks does not cover its flower (${JSON.stringify(note)})`);assert.ok(note.in&&Math.abs(note.px-(note.left+note.right)/2)>=note.w/2+7,`the note stands beside its flower, inside the screen (${JSON.stringify(note)})`);
 assert.ok(seen.opacity==='1'&&seen.front&&seen.through&&seen.top>=56&&seen.bottom<=664-8,`the note is whole and in front of all it overlaps, under the buttons, and a tap goes through it (${JSON.stringify(seen)})`);assert.match(seen.text,/OLDSECRET W+[\s\S]*OLDSECRET M+/,'both long thanks are in the note');await page.screenshot({path:join(shots,`${name}-wide-note.png`)});
 assert.doesNotMatch(await T(page,lab=>[...document.querySelectorAll(lab)].map(e=>e.getAttribute('aria-label')||e.textContent||e.getAttribute('title')||'').join('|'),LABELLED),/SECRET/,'with a note open, nothing a recorder of pressed buttons reads carries a typed word');
 // "Clear it all" in another tab while the diary is open: no old row stays on the screen, and the card closes.
 await page.keyboard.press('Escape');await page.locator('#settings').tap();await page.locator('#lookBack2').tap();await page.waitForFunction(()=>document.querySelector('#back').classList.contains('on')&&document.querySelectorAll('.dayRow').length>0);
 const other=await context.newPage();await other.goto(`${base}/small/thankful/words.js`);await other.evaluate(()=>localStorage.removeItem('thankful:v1'));await page.waitForFunction(()=>!Object.keys(window.__thankful.state.days).length);await page.waitForTimeout(200);
 assert.deepEqual(await T(page,()=>[document.querySelectorAll('.dayRow').length,/SECRET/.test(document.body.innerText),document.querySelector('.screen.on')===null]),[0,false,true],'cleared elsewhere: the diary shows no old row or word and has closed');await context.close();
 // A young garden has no trees and no month signs; a first day has nothing to remember.
 ({context,page}=await open(7));assert.equal(await T(page,()=>window.__thankful.ambient.trees),0);assert.ok(!(await T(page,()=>window.__texts)).some(x=>/^[A-Z]{3}( \d{4})?$/.test(x)),'no month sign in a young garden');assert.equal(await page.locator('#memory span').innerText(),'A week ago today');await context.close();
 ({context,page}=await open(0));assert.equal(await page.isVisible('#memory'),false,'a first visit has no day to remember');assert.equal(await page.isVisible('#lookBack'),false);await context.close();
 // The smallest phone in Turkish: the day to remember gives its room to the garden; the diary opens from the settings card and fits.
 ({context,page}=await open(40,{viewport:{width:320,height:568}},'tr'));assert.equal(await page.locator('#line').innerText(),'Bugün · 0/3 teşekkür · 3 kaldı','the page is in Turkish');const low=await T(page,()=>{const r=e=>document.querySelector(e).getBoundingClientRect(),m=r('#memory'),t=r('#tray');return {under:m.top>=t.bottom,inside:m.left>=0&&m.right<=innerWidth&&m.bottom<=innerHeight,older:document.querySelector('#older').offsetParent===null,text:document.querySelector('#memory span').textContent};});
 assert.deepEqual(low,{under:true,inside:true,older:true,text:'Bir ay önce bugün'},'320x568: the day to remember stands under the tray, in the drag hint\'s place, so the garden keeps its room');
 await page.locator('#settings').tap();await page.locator('#lookBack2').tap();await page.waitForFunction(()=>document.querySelector('#back').classList.contains('on'));await page.waitForTimeout(300);
 const fit=await T(page,()=>{const r=e=>document.querySelector(e).getBoundingClientRect(),c=r('#backCard'),b=r('#backNav .close'),m=r('#month');const sel=document.querySelector('#month'),g=document.createElement('canvas').getContext('2d');g.font=getComputedStyle(sel).font;const text=sel.options[sel.selectedIndex].textContent;return {card:c.left>=0&&c.right<=innerWidth&&c.top>=0&&c.bottom<=innerHeight,close:b.right<=innerWidth&&b.top>=0&&b.bottom<=innerHeight,month:m.width,text,room:m.width-44-g.measureText(text).width,back:document.querySelector('#backNav .close').textContent,scroll:document.documentElement.scrollWidth>innerWidth};});
 assert.deepEqual([fit.card,fit.close,fit.scroll],[true,true,false],'tr 320x568: the diary and its Back are inside the screen');assert.equal(fit.back,'Geri');assert.match(fit.text,/^\S+ 2026$/,'the month picker names the year');assert.ok(fit.room>=0,`tr 320x568: the month and its year fit the picker (${fit.text}, ${fit.room.toFixed(0)} px to spare)`);
 await page.screenshot({path:join(shots,`${name}-back-320-tr.png`)});await context.close();
 // A year costs a frame about what a month does (Chromium, processor slowed four times).
 if(engine===chromium){const cost={};for(const n of [30,365]){({context,page}=await open(n));const cdp=await context.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});await page.waitForTimeout(600);await T(page,()=>{window.__work.length=0;});await page.waitForTimeout(2500);
   cost[n]=await T(page,()=>{const a=window.__work;return a.reduce((x,y)=>x+y,0)/a.length;});if(n===365)await page.screenshot({path:join(shots,`${name}-back-365.png`)});await context.close();}
  assert.ok(cost[365]<=cost[30]*1.6+1,`mean frame work at 4x slowdown: ${cost[365].toFixed(2)} ms for a year, ${cost[30].toFixed(2)} ms for a month`);console.log(`ok thankful long garden ${name}: ${cost[30].toFixed(2)} ms a frame at 30 days, ${cost[365].toFixed(2)} ms at 365 (4x slowdown)`);}
 assert.deepEqual(errors,[],'no browser exceptions');console.log(`ok thankful looking back ${name}`);
 }finally{await browser.close();}}
await new Promise(done=>server.listen(0,'127.0.0.1',done));const base=`http://127.0.0.1:${server.address().port}`;
try{const failures=[];for(const [name,engine,device] of [['iphone13',webkit,devices['iPhone 13']],['pixel7',chromium,devices['Pixel 7']]].filter(([,engine])=>!process.argv.includes('chromium')||engine===chromium)){try{for(const [part,fn] of Object.entries({run,recording,extras,firstMinute,lookingBack}))if(want(part))await fn(name,engine,device,base);}catch(error){console.error(`${name}: ${error.stack || error}`);failures.push(error);}}// Keys only (kit/keys.js): Tab to the garden; an arrow and Enter read a flower's note, Escape puts it away.
if(!process.argv.includes('webkit')&&want('keys'))try{await keyPlay(chromium,`${base}/small/thankful/?demo=40`,async page=>{await tabTo(page,'#c');await keyShown(page,'#c');await page.keyboard.press('ArrowLeft');await page.keyboard.press('Enter');
 await page.waitForFunction(()=>!document.querySelector('#label').hidden);await page.keyboard.press('Escape');assert.ok(await page.evaluate(()=>document.querySelector('#label').hidden),'Escape puts the note away');});console.log('ok thankful by keys');}catch(error){console.error(`keys: ${error.stack||error}`);failures.push(error);}
if(failures.length)throw new AggregateError(failures,'Phone checks failed');console.log(`Screenshots: ${shots}`);}finally{await new Promise(done=>server.close(done));}
