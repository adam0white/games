// See the same captain's blow from a phone with either motion preference.
// The player's loss belongs on the meter. The captain has taken no damage.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';

const [engine='chromium',address='http://127.0.0.1:4563',view='map',motion='reduce']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['localhost','127.0.0.1'].includes(hostname));
assert(['chromium','webkit'].includes(engine));
assert(['three','unity','map'].includes(view));
const pw=createRequire(resolve(process.env.PLAYWRIGHT||resolve(import.meta.dirname,'../../lab'),'package.json'))('playwright');
const browser=await pw[engine].launch(engine==='chromium'?{channel:'chromium'}:{});
try{
  const page=await browser.newPage({viewport:{width:390,height:780},reducedMotion:motion,isMobile:true,hasTouch:true,serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'?r.continue():r.abort());
  await page.routeWebSocket('**/*',ws=>ws.close());
  await page.clock.install();
  await page.goto(origin+'/exile/?debug=1&fixture=1&labRunSource=agent&'+(view==='map'?'atlas=1':'renderer='+view));
  const tap=(id,value)=>page.locator('button[data-do="'+id+'"]'+(value?'[data-value="'+value+'"]':'')+':visible').first().tap();
  await tap('new');await tap('title','world');await tap('difficulty','road');
  await page.locator('#seed').fill('42');await tap('begin');
  await page.waitForFunction(()=>window.__exile?.playing);
  await page.setViewportSize({width:360,height:660});
  await page.evaluate(()=>document.documentElement.style.setProperty('--text','1.18'));
  await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now()+2000)));
  const advance=ms=>page.clock.runFor(ms);
  await page.evaluate(async()=>{
    const {w,p,view,control}=window.__exile;
    const {spawnFoe}=await import('/exile/frontier/combat.js');
    Object.assign(p,{x:-89,z:63,yaw:0,horse:{x:-89,z:71.4}});
    w.enemies=[];
    spawnFoe(w,'captain',p.x,p.z-1.9).cooldown=w.tick;
    view.reset();control.align(0);
  });
  await advance(270);
  const guard=page.locator('#touchButtons [data-hold=guard]');
  assert.equal((await guard.innerText()).trim(),'Guard');
  const ticks=await page.evaluate(()=>__exile.w.enemies[0].attack.at-__exile.w.tick);
  assert(ticks>0);
  await advance(ticks*50+65);
  const read=()=>page.evaluate(()=>{
    const {p,w,view}=__exile;
    const q=w.enemies[0],meter=document.querySelector('#status .health');
    const text=meter.querySelector('.loss');
    const r=text?.getBoundingClientRect(),s=meter.getBoundingClientRect();
    const end=meter.querySelector('span').getBoundingClientRect();
    return {hp:p.health,foe:q?.health,max:q?.max,loss:text?.innerText,current:meter.querySelector('span').textContent,
      inside:r?.left>=s.left&&r.right<=end.left&&Math.abs(r.y-s.y)<5,flash:+getComputedStyle(document.getElementById('hurt')).opacity,
      floats:document.querySelectorAll('.marker.damage').length,reduced:document.body.classList.contains('reduce'),
      mode:view.atlas?'map':view.engine==='unity'?'unity':'three'};
  });
  const result=await read();
  console.log(engine,JSON.stringify(result));
  if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+engine+'-'+view+'-'+motion+'.png'});
  assert.equal(result.mode,view);
  assert.equal(result.hp,78);
  assert.equal(result.foe,result.max);
  assert.equal(result.current,'78');
  assert.equal(result.loss,'−22 HP');
  assert(result.inside);
  assert.equal(result.floats,0);
  assert.equal(result.reduced,motion==='reduce');
  if(result.reduced)assert.equal(result.flash,0);
  else assert(result.flash>0);
  await advance(1040);
  const sight=()=>page.evaluate(()=>{
    const goal=document.getElementById('objective'),m=document.querySelector('#pinOverlay .foe');
    const g=goal.getBoundingClientRect(),r=m?.getBoundingClientRect();
    const shown=getComputedStyle(goal).visibility==='visible'&&g.height>0;
    return {bar:!!r&&r.width>0,shown,conflict:shown&&r?.left<g.right&&r.right>g.left&&r.top<g.bottom&&r.bottom>g.top};
  });
  if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+engine+'-'+view+'-'+motion+'-backswing.png'});
  assert.ok((await sight()).bar);
  assert.equal((await sight()).conflict,false,'the tracked objective hides a health bar');
  await page.evaluate(()=>{const {w}=__exile;w.enemies=[];});
  await advance(1450);
  const end=await read();
  assert.equal(end.loss,undefined);
  assert.equal(end.flash,0);
  assert.equal(end.current,String(Math.ceil(end.hp)));
  assert.equal((await sight()).shown,true);
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
