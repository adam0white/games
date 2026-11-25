// Phone acceptance checks. PLAYWRIGHT points to node_modules containing playwright.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, join, extname, sep } from 'node:path';
import { tmpdir } from 'node:os';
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
const navigation={waitUntil:'commit'};
const ready=page=>page.waitForFunction(()=>window.__thankful && document.getElementById('c').getContext('2d').getImageData(0,0,1,1).data[3]===255);
async function open(page,url){await page.goto(url,navigation);await ready(page);}
async function reload(page){await page.reload(navigation);await ready(page);}
async function nonblank(page){assert.ok(await page.locator('canvas').first().evaluate(c=>{const ctx=c.getContext('2d'), p=ctx.getImageData(0,0,c.width,c.height).data;let first=null;for(let i=0;i<p.length;i+=Math.max(4,Math.floor(p.length/4096/4)*4)){const v=`${p[i]},${p[i+1]},${p[i+2]},${p[i+3]}`;if(first===null)first=v;else if(v!==first)return true;}return false;}),'canvas contains rendered detail');}
async function run(name,engine,device,base){
 const browser=await engine.launch(),errors=[],external=[];
 try{const context=await browser.newContext({...device});const page=await context.newPage();
 page.on('pageerror',e=>errors.push(String(e)));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 page.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});
 await context.route(url=>url.origin!==base,route=>{external.push(route.request().url());return route.abort();});
 for(const look of ['sky','lamps','garden']){
  await open(page,`${base}/lab/thankful/?day=2026-11-23&look=${look}`);
  await page.evaluate(()=>localStorage.clear());await reload(page);
  assert.equal(await page.evaluate(()=>window.__thankful.look),look,'look query selects renderer');
  assert.equal(total(await state(page)),0);await nonblank(page);
  if(look==='garden'){await page.locator('#settings').tap();await page.locator('#whatGrew').tap();assert.match(await page.locator('#grown').innerText(),/Nothing yet\. Give your first thanks\./);await page.locator('#grownBack').tap();await page.locator('#settingsCard .close').tap();}
  await page.screenshot({path:join(shots,`${name}-${look}-empty.png`)});
  await page.locator('[data-kind="bread"]').tap();await page.locator('[data-kind="water"]').tap();await page.locator('[data-kind="home"]').tap();
  assert.equal(total(await state(page)),3,'three taps add three lights');
  if(look==='garden'){await page.locator('#settings').tap();await page.locator('#whatGrew').tap();const rows=page.locator('#grownList .grownRow');assert.equal(await rows.count(),3,'What grew lists each given kind');for(const kind of ['bread','water','home'])assert.match((await rows.allTextContents()).join(' '),new RegExp(kind));assert.equal(await rows.locator('canvas').count(),3,'each kind has a flower drawing');await page.locator('#grownBack').tap();await page.locator('#settingsCard .close').tap();}
  const picture=await page.evaluate(()=>window.__thankful.picture());
  assert.equal(picture.width,1080,`${look} picture width`);assert.equal(picture.height,1350,`${look} picture height`);assert.ok(picture.bytes>20000,`${look} picture contains PNG data`);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(()=>window.__thankful.lights.filter(p=>p.day==='2026-11-23').length===3);
  const point=await page.evaluate(()=>window.__thankful.lights.find(p=>p.day==='2026-11-23'));
  assert.ok(point,'a recorded light has a hit target');
  await page.locator('canvas').first().tap({position:{x:point.x,y:point.y}});
  assert.match(await page.locator('#label').innerText(),/Mon 23 Nov/,'light label shows its recorded date');
  assert.match(await page.locator('#label').innerText(),/bread|water|home/i,'light label shows its recorded kind');
  if(look==='garden'){const names={bread:'wheat',water:'bluebell',home:'tulip'};assert.match((await page.locator('#label').innerText()).toLowerCase(),new RegExp(names[point.item.k]),'garden label names its flower');}
  assert.equal(await page.locator('[data-kind="family"]').isDisabled(),true,'fourth tap control disabled');
  // The disabled fourth control is also tested through the public action boundary.
  await page.evaluate(()=>window.__thankful.give('family'));assert.equal(total(await state(page)),3,'fourth light rejected');
  await reload(page);assert.equal(total(await state(page)),3,'reload preserves lights');
  await page.emulateMedia({reducedMotion:'no-preference'});
  const saved=await page.evaluate(()=>JSON.stringify({...localStorage}));
  await open(page,`${base}/lab/thankful/?day=2026-11-23&look=${look}&demo=40`);
  assert.equal(await page.evaluate(()=>window.__thankful.look),look,'demo look query selects renderer');
  assert.equal(total(await state(page)),120,'40 completed demo days');await nonblank(page);
  assert.ok(await page.evaluate(()=>window.__thankful.lights.length)>=45,'a grown sky shows at least 15 days at once');
  await page.screenshot({path:join(shots,`${name}-${look}-demo40.png`)});
  for(const k of ['bread','rain','tree'])await page.evaluate(k=>window.__thankful.give(k),k);await page.waitForTimeout(2600);await page.screenshot({path:join(shots,`${name}-${look}-demo40-done.png`)});
  assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),saved,'demo never writes storage');
 }
 await open(page,`${base}/lab/thankful/?day=2026-11-23&look=garden`);
 await page.evaluate(()=>localStorage.setItem('thankful:v1',JSON.stringify({v:1,look:'garden',sound:false,days:{'2026-11-22':[{k:'water'},{k:'bread'},{k:'bread'}]}})));await reload(page);
 await page.locator('#settings').tap();await page.locator('#whatGrew').tap();const ranked=await page.locator('#grownList .grownRow').allTextContents();assert.equal(ranked.length,2);assert.match(ranked[0],/bread.*2/i,'most given kind is first with its count');assert.match(ranked[1],/water.*1/i,'next kind has its count');
 const skyPixel=()=>page.locator('#c').evaluate(c=>Array.from(c.getContext('2d').getImageData(20,4,1,1).data));
 await open(page,`${base}/lab/thankful/?day=2026-11-23&look=garden&demo=40&hour=0`);const night=await skyPixel();
 await open(page,`${base}/lab/thankful/?day=2026-11-23&look=garden&demo=40&hour=14`);await nonblank(page);
 assert.notDeepEqual(await skyPixel(),night,'forced day changes the sky palette');
 await page.screenshot({path:join(shots,`${name}-garden-day.png`)});
 assert.deepEqual(external,[],'no external network requests');assert.deepEqual(errors,[],'no browser exceptions');console.log(`ok thankful ${name}`);
 }catch(error){if(errors.length)throw new Error(`${error.message}\n${errors.join('\n')}`,{cause:error});throw error;}finally{await browser.close();}}
await new Promise(done=>server.listen(0,'127.0.0.1',done));const base=`http://127.0.0.1:${server.address().port}`;
try{const failures=[];for(const [name,engine,device] of [['iphone13',webkit,devices['iPhone 13']],['pixel7',chromium,devices['Pixel 7']]]){try{await run(name,engine,device,base);}catch(error){console.error(`${name}: ${error.stack || error}`);failures.push(error);}}if(failures.length)throw new AggregateError(failures,'Phone checks failed');console.log(`Screenshots: ${shots}`);}finally{await new Promise(done=>server.close(done));}
