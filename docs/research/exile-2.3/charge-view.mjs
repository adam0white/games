// Deterministic two-seat repro. Stage the initial positions. Advance the live
// sim in lockstep over synthetic admission and transport. No public rooms.
import pw from '../../../workers/exile/browsers.mjs';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {mkdir} from 'node:fs/promises';
import {openValley,forSeat,fresh} from '../../../experiments/exile/hf/host.js';
import {prime} from '../../../experiments/exile/hf/kernel.js';
import {addPlayer,tick} from '../../../experiments/exile/frontier/simulation.js';
import {boarSites} from '../../../experiments/exile/frontier/boar-sites.js';
import {PARTY_DAY} from '../../../experiments/exile/frontier/mechanics.js';
import {bearing} from '../../../experiments/exile/frontier/valley.js';
import {downlink} from '../../../experiments/exile/frontier/stream.js';
import {wireVersion} from '../../../experiments/exile/frontier/protocol.js';
const [engine,origin,view='atlas',off='']=process.argv.slice(2);
assert(!off||off==='off');
assert(['localhost','127.0.0.1'].includes(new URL(origin).hostname));
assert(['chromium','webkit'].includes(engine));
assert(['atlas','three','unity'].includes(view));
const browser=await pw[engine].launch(engine==='chromium'?{channel:'chromium'}:{});
const base=process.env.SHOTS&&resolve(process.env.SHOTS,engine+'-'+view+off);
if(base)await mkdir(base,{recursive:true});
const errors=[];
const tap=(page,op,value)=>page.locator('button[data-do="'+op+'"]'+(value?'[data-value="'+value+'"]':'')+':visible').first().tap();
const snap=async(page,tag)=>{
  const result=await page.evaluate(()=>{
    const el=sel=>document.querySelector(sel),rect=sel=>el(sel)?.getBoundingClientRect();
    const sel='.threat',box=rect(sel);
    const prompt=rect('#actions .prompt.gather'),caption=rect('#actions .prompt.gather > span');
    const overlaps=b=>!!(box?.width&&b?.width&&box.left<b.right&&box.right>b.left&&box.top<b.bottom&&box.bottom>b.top);
    return {view:__exile.view.atlas?'atlas':__exile.view.engine==='unity'?'unity':'three',tick:__exile.w.tick,id:__exile.p.id,hp:__exile.p.health,heading:__exile.control.yaw,
      graphic:document.querySelector('#instrument .threat')?.getAttribute('aria-label')||'',text:el(sel)?.innerText||'',
      button:prompt&&[prompt.x,prompt.y,prompt.width,prompt.height],caption:caption?.height,
      box:box?.toJSON(),inFrame:!box||box.left>=0&&box.right<=innerWidth&&box.top>=0&&box.bottom<=innerHeight,
      underneath:['#status','#objective','#stick','#quick','#touchButtons','#actions .promptRow','#survivalWarning'].filter(s=>overlaps(rect(s))),
      hint:[...document.querySelectorAll('.marker.foe')].map(n=>n.innerText).filter(t=>/Step aside|Guard|Boar|Charg/.test(t)),alert:el('#alert')?.innerText||'',textScale:getComputedStyle(document.documentElement).getPropertyValue('--text')};
  });
  console.log(tag,JSON.stringify(result));
  if(base)await page.screenshot({path:base+'/'+tag+'.png',animations:'allow'});
  return result;
};
async function seat(w,id,width,height){
  const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  page.setDefaultTimeout(15000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'?r.continue():r.abort());
  const stream=downlink(id,forSeat);
  await page.route(origin+'/exile-api/new',r=>r.fulfill({json:{id,code:'2222222222',selector:'local-charge-test',revision:wireVersion}}));
  let socket;
  const send=obj=>socket?.send(JSON.stringify(obj));
  await page.routeWebSocket('**/exile-api/play',ws=>{
    socket=ws;
    send({...stream.state(w,true),type:'world',id,seq:0,revision:wireVersion});
    ws.onMessage(data=>{
      const msg=JSON.parse(data);
      if(msg.type==='pulse')send({type:'pong'});
      if(msg.type==='act')errors.push('Unexpected act '+msg.action.kind);
    });
    ws.onClose(()=>socket=null);
  });
  await page.addInitScript(hide=>{
    localStorage.setItem('exile:set:scale','1.18');
    if(hide)localStorage.setItem('exile:set:warnings','0');
  },!!off);
  await page.goto(origin+'/exile/?debug=1&fixture=1&'+(view==='atlas'?'atlas=1':'renderer='+view)+'&touch=1&labRunSource=agent');
  await page.waitForFunction(()=>document.querySelector('#loading').hidden);
  await tap(page,'title','party');await tap(page,'host');await tap(page,'title','world');
  await tap(page,'difficulty','road');await page.fill('#seed','87201');await tap(page,'begin');
  await page.waitForFunction(()=>__exile?.playing&&__exile.ready);
  await page.locator('#panel[data-page=party]:visible').waitFor();
  await tap(page,'close');
  await page.waitForFunction(()=>!__exile.panel);
  return {page,send:()=>send(stream.state(w)),settle:async()=>{
    await page.waitForFunction(t=>__exile.w.tick===t,w.tick);
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  }};
}
async function run(width,height){
  const w=openValley({seed:87201,difficulty:'road',...fresh,dayLength:PARTY_DAY});
  const p=addPlayer(w,'p1'),other=addPlayer(w,'p2');
  prime(w);
  const q=w.herds.find(e=>e.id==='sow0'),site=boarSites(w.seed,w).find(e=>e.id===q.id),yaw=bearing(q,site.wallow),front=yaw+Math.PI;
  const right={x:Math.cos(front),z:Math.sin(front),yaw:front};
  Object.assign(p,{x:q.x+1.2*Math.sin(yaw),z:q.z-1.2*Math.cos(yaw),yaw:front});
  Object.assign(other,{x:p.x+right.x*2,z:p.z+right.z*2});
  const seats=[];
  for(const id of ['p1','p2'])seats.push(await seat(w,id,width,height));
  const advance=async(steps,input)=>{
    for(let i=0;i<steps;i++)tick(w,input?{p1:input}:{});
    seats.forEach(s=>s.send());
    await Promise.all(seats.map(s=>s.settle()));
  };
  const capture=tag=>Promise.all(seats.map((s,i)=>snap(s.page,width+'-'+tag+'-'+(i+1))));
  await advance(3);
  assert.equal(q.motion,'warn');
  const [a,b]=await capture('warn');
  assert.equal(a.view,view);assert.equal(b.view,view);
  assert.equal(a.id,p.id);assert.equal(b.id,other.id);
  assert.equal(a.textScale.trim(),'1.18');
  if(off){assert.equal(a.graphic,'');assert.deepEqual(a.hint,['Step aside']);}
  else{assert.match(a.graphic,/Boar.*1\.4 s/);assert.deepEqual(a.hint,[]);}
  assert.equal(b.graphic,'');assert.deepEqual(b.hint,[]);
  assert(!/Sow|Boar|Step aside/.test(b.alert));
  await advance(6,right);
  const [c,d]=await capture('safe');
  assert.equal(c.graphic+d.graphic,'');
  if(width===320&&!off){
    assert(a.button&&a.button[3]>=44);
    assert(a.caption<a.button[3]*.6);
    assert.deepEqual(a.button,c.button);
  }assert.deepEqual([...c.hint,...d.hint],[]);
  assert(!/Sow|Boar|Step aside/.test(c.alert+d.alert));
  await advance(33);
  assert.equal(p.health,a.hp);assert.equal(other.health,b.hp);
  for(const s of seats)await s.page.close();
  assert(a.inFrame);assert.deepEqual(a.underneath,[]);
}
try{
  await run(568,320);
  await run(320,568);
  assert.deepEqual(errors,[]);
}finally{await browser.close();if(errors.length)console.error(errors);}
