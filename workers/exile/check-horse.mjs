// Replay a real approach to the camp chest in the solo worker. Only the
// camera turns for the check. The player and horse keep their replayed positions.
// PLAYWRIGHT=$PWD/lab node workers/exile/check-horse.mjs chromium http://127.0.0.1:4563 three keyboard
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { settle, move } from '../../experiments/exile/hf/playback.js';
import { exported } from '../../experiments/exile/frontier/record.js';
import { saddleDistance } from '../../experiments/exile/frontier/horse-path.js';

const [engine='chromium',address='http://127.0.0.1:4563',renderer='map',device='keyboard']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['localhost','127.0.0.1'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
assert(['map','three','unity'].includes(renderer));
assert(['keyboard','touch'].includes(device));
const s=settle({seed:258,difficulty:'hearth'});
move(s,28,{x:.77301,z:-.63439});
const file=Buffer.from(exported(s.w,s.record));
const pw=createRequire(resolve(process.env.PLAYWRIGHT||resolve(import.meta.dirname,'../../lab'),'package.json'))('playwright');
const browser=await pw[engine].launch(engine==='chromium'?{channel:'chromium',args:['--enable-gpu','--enable-webgl']}:{});
try{
  const touch=device==='touch',errors=[];
  const page=await browser.newPage({viewport:touch?{width:390,height:844}:{width:1120,height:752},
    hasTouch:touch,isMobile:touch&&engine!=='firefox',deviceScaleFactor:1,serviceWorkers:'block'});
  page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(19000);
  await page.route('**/*',r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'?r.continue():r.abort());
  const use=(key,selector)=>touch?page.locator(selector+':visible').first().tap():page.keyboard.press(key);
  await page.goto(origin+'/exile/?labRunSource=agent&debug=1&households=1&'+(renderer==='map'?'atlas=1':'renderer='+renderer));
  await page.setInputFiles('#householdFile',{name:'walk.json',mimeType:'application/json',buffer:file});
  await page.locator('button[data-do=adopt][data-value="1"]').click();
  await page.waitForFunction(()=>window.__exile?.playing&&__exile.ready);
  if(renderer==='unity')await page.waitForFunction(()=>document.getElementById('alderCanvas')?.style.visibility==='visible',null,{timeout:45000});
  const drawing=await page.evaluate(async()=>{
    const {bearing}=await import('./frontier/valley.js');
    const {p,control,view}=__exile;
    control.align(bearing(p,p.horse));view.reset();
    window.horseFrames=[];
    function sample(){
      const {p,view,panel}=__exile,h=p.horse;
      const actor=view.actors?.get('horsep1');
      const metres=selector=>parseInt(document.querySelector(selector)?.textContent.match(/(\d+) m/)?.[1]);
      if(!panel&&p.horseDue&&h.speed>0)horseFrames.push({
        range:Math.ceil(Math.hypot(p.x-h.x,p.z-h.z)),hint:metres('.tips'),marker:metres('.marker.horse'),
        x:actor?.position.x,z:actor?.position.z,foot:actor?.getObjectByName('f1p')?.rotation.x
      });
      if(p.horseDue||!horseFrames.length)requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
    return view.atlas?'map':view.engine;
  });
  assert.equal(drawing,renderer);
  await use('h','button[data-do=fire][data-value=whistle]');
  await page.waitForFunction(()=>horseFrames.length);
  const due=await page.evaluate(()=>__exile.p.horseDue);
  if(device==='touch')assert.equal(await page.locator('button[data-do=fire][data-value=whistle]').innerText(),'Called');
  await use('h','button[data-do=fire][data-value=whistle]');
  await page.locator('#alert').filter({hasText:/Horse (called|approaching) · \d+ m/}).waitFor({timeout:1000});
  assert.equal(await page.evaluate(()=>__exile.p.horseDue),due,'rechecking the horse cannot reset a call');
  await use('b','#quick button[data-value=pack]');
  await page.locator('#panel[data-page=pack]:visible').waitFor();
  const state=()=>page.evaluate(()=>({tick:__exile.w.tick,h:__exile.p.horse,due:__exile.p.horseDue}));
  const paused=await state();
  assert(paused.due>0);
  assert(!await page.locator('#alert').isVisible()&&!await page.locator('#hud').isVisible());
  await page.waitForTimeout(450);
  assert.deepEqual(await state(),paused);
  await use('Escape','button[data-do=close]');
  const hint='Your horse is here · '+(device==='touch'?'Tap Mount':'Press G to mount');
  await page.locator('#alert').filter({hasText:hint}).waitFor({timeout:3400});
  const end=await state();
  assert.equal(end.due,0);
  assert(Math.hypot(end.h.x-s.w.players.p1.x,end.h.z-s.w.players.p1.z)<=saddleDistance);
  const frames=await page.evaluate(()=>horseFrames);
  assert(frames.some(q=>q.marker>0));
  for(const q of frames){
    if(q.marker)assert.equal(q.marker,q.range);
    if(q.hint)assert.equal(q.hint,q.range);
  }
  if(renderer!=='map'){
    assert(Math.hypot(frames[0].x-end.h.x,frames[0].z-end.h.z)>4);
    assert(new Set(frames.map(q=>q.foot.toFixed(2))).size>3);
    await page.waitForFunction(()=>{
      const {p,view}=__exile,q=view.actors.get('horsep1').position;
      return Math.hypot(q.x-p.horse.x,q.z-p.horse.z)<.05;
    });
  }
  if(device==='keyboard'){
    // Repeat H after arrival, with no requirement to see the horse.
    await page.locator('#alert').waitFor({state:'hidden',timeout:4500});
    await page.keyboard.press('h');
    await page.locator('#alert').filter({hasText:hint}).waitFor({timeout:2700});
  }
  await use('g','button[data-do=fire][data-value=mount]');
  await page.waitForFunction(()=>__exile.p.mounted);
  assert.deepEqual(errors,[]);
  console.log(engine,renderer,device,'PASS call, Pack pause, distance, arrival and mount');
}finally{await browser.close();}
