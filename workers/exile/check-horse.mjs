// Replay a real approach to the camp chest in the solo worker. Only the
// camera turns for the check. The player and horse keep their replayed positions.
// PLAYWRIGHT=$PWD/lab node workers/exile/check-horse.mjs chromium http://127.0.0.1:4563 three keyboard
import assert from 'node:assert/strict';
import pw from './browsers.mjs';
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
  if(renderer!=='map'){
    // Use a separate world. The production view must keep posing both rigs
    // when a remote rider crosses the shorter range for loose horses.
    const {rows,steps,alighting}=await page.evaluate(async()=>{
      const {view,quality}=__exile;
      const {createWorld,addPlayer,command}=await import('./frontier/simulation.js');
      const w=createWorld({seed:__exile.w.seed}),p=addPlayer(w,'p1'),q=addPlayer(w,'p2');
      function frame(range,mounted=true,horse=range){
        Object.assign(q,{x:p.x,z:p.z-range,mounted,speed:mounted?6.5:0});
        Object.assign(q.horse,{x:p.x,z:p.z-horse});
        view.frame(w,p,{quality,dt:.05,mode:'follow',yaw:0,pitch:.1});
        const rider=view.actors.get(q.id),mount=view.actors.get('horse'+q.id);
        return {range,mounted,horseRange:horse,rider:!!rider?.visible,horse:!!mount?.visible,
          seated:mount?.position.equals(rider.position)&&mount.rotation.y===rider.rotation.y,
          hoof:mount?.getObjectByName('f1p')?.rotation.x};
      }
      const rows=[frame(49),frame(50),frame(56),frame(56.3),frame(63.99),frame(64),
        frame(57),frame(8,true,70),frame(56)];
      const alighting=Array.from({length:23},()=>frame(56,false));
      rows.push(frame(56,false),frame(56,false,47));
      // Watch the actual follow camera and both visible rigs through a
      // mount, a conversation and a dismount. Measure the posed pelvis
      // as well as its parent. Only the former moves in a climb.
      view.reset();
      q.online=false;
      p.horse={x:p.x-3.8,z:p.z-1.9};
      const steps=[];
      function observe(talking=false){
        // Switch the exposed face topology partway up and back.
        const detail=steps.length>=38&&steps.length<44?'high':'light';
        view.frame(w,p,{quality:detail,scale:.55,dt:1/30,mode:'follow',yaw:1.57,pitch:.202,
          speaker:talking?'mara':null,line:talking?'Hello.':'',paused:talking});
        const hero=view.actors.get(p.id),horse=view.actors.get('horse'+p.id);
        const pelvis=hero.getObjectByName('root').getWorldPosition(hero.position.clone());
        steps.push({horse:horse.position.toArray(),angle:horse.rotation.y,hips:pelvis.toArray(),
          camera:view.camera.position.toArray(),pair:hero.visible===horse.visible,visible:hero.visible,talking});
      }
      function toggle(){
        if(!command(w,p.id,{kind:'mount'}).ok)throw Error('Mount command unavailable');
      }
      observe();toggle();
      for(let i=0;i<84;i++)observe();
      for(let i=0;i<48;i++)observe(true);
      for(let i=0;i<48;i++)observe();
      toggle();
      p.look={...p.look,color:'#405030'};
      for(let i=0;i<60;i++)observe();
      view.reset();
      return {rows,steps,alighting};
    });
    for(const row of rows){
      assert.equal(row.rider,row.range<64,'rider at '+row.range+' m');
      assert.equal(row.horse,row.mounted?row.rider:row.horseRange<50,'horse at '+row.horseRange+' m');
      if(row.mounted&&row.rider)assert(row.seated,'saddle at '+row.range+' m');
    }
    assert(alighting.every(row=>row.rider&&row.horse),'rider alighted from an invisible horse');
    assert(Math.abs(rows[2].hoof-rows[3].hoof)>.0001,'distant horse stopped animating');
    const gap=(a,b)=>Math.hypot(...a.map((x,j)=>x-b[j]));
    assert(steps.every(q=>q.pair),'an empty saddle appeared in conversation');
    assert(steps.some(q=>q.talking&&!q.visible)&&steps.at(-1).visible);
    assert(steps[84].hips[1]>steps[0].hips[1]+.5);
    assert(gap(steps.at(-1).hips,steps[0].hips)<.1,'back on the ground');
    for(let i=1;i<steps.length;i++){
      const a=steps[i-1],b=steps[i];
      assert(gap(a.horse,b.horse)<.18&&gap(a.hips,b.hips)<.12,'horse or rider jumped');
      assert(Math.abs(b.angle-a.angle)<.14,'horse spun');
      if(i<=84||i>180)assert(gap(a.camera,b.camera)<.18,'follow camera cut');
    }
  }
  assert.deepEqual(errors,[]);
  console.log(engine,renderer,device,'PASS call, Pack pause, distance, arrival and mount');
}finally{await browser.close();}
