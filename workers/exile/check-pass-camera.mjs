// Cast from the actual follow camera through the rendered stair mesh to
// the traveller. A camera can clear the deck and still look through a rail.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const pw=createRequire(process.env.PLAYWRIGHT?resolve(process.env.PLAYWRIGHT,'package.json'):import.meta.url)('playwright');
const [renderer='three',address='http://127.0.0.1:4563']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['127.0.0.1','localhost'].includes(hostname));
assert(['three','unity'].includes(renderer));
const browser=await pw.chromium.launch({channel:'chromium',args:['--enable-gpu','--enable-webgl']});
try{
  const page=await browser.newPage({viewport:{width:1194,height:738},serviceWorkers:'block'});
  await page.route('**/*',r=>{
    const url=new URL(r.request().url());
    return url.protocol==='blob:'||url.origin===origin?r.continue():r.abort();
  });
  await page.goto(origin+'/exile/?fixture=1&debug=1&renderer='+renderer+'&labRunSource=agent',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(id=>window.__exile?.ready&&__exile.view.engine===id,renderer,{timeout:60000});
  const button=id=>page.locator('[data-do="'+id+'"]').filter({visible:true}).first().click();
  await button('new');await page.locator('[data-do=title][data-value=world]').first().click();
  await page.fill('#seed','87201');await button('begin');
  await page.locator('#hud [data-do=use]').filter({hasText:'Mara'}).waitFor();
  const result=await page.evaluate(async()=>{
    const {p,control,view}=__exile;
    const {Raycaster}=await import('/kitchen/vendor/r187/three.module.js');
    const {NEEDLE_ROUTE}=await import('/exile/frontier/needle.js');
    const {bearing}=await import('/exile/frontier/valley.js');
    const start={x:p.x,z:p.z,yaw:p.yaw};
    const hits=[];
    async function place(q,yaw){
      Object.assign(p,{x:q.x,z:q.z,yaw});control.align(yaw);view.reset();
      for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);
    }
    for(const i of [1,2,3,4,5]){
      const q=NEEDLE_ROUTE[i];
      await place(q,bearing(q,NEEDLE_ROUTE[i-1]));
      const hero=view.actors.get(p.id),eye=view.camera.position;
      const stairs=hero.parent.getObjectByName('Needle stair');
      if(!stairs?.visible||!hero.visible)throw Error('Missing stair or player at turn '+i);
      const target=hero.position.clone();
      for(let k=3;k<=19;k++){
        target.copy(hero.position);target.y+=k*.084;
        const length=eye.distanceTo(target);
        const ray=new Raycaster(eye,target.sub(eye).normalize(),.075,length-.05);
        if(ray.intersectObject(stairs,false).length)hits.push([i,k]);
      }
    }
    await place(start,start.yaw);
    return {engine:view.engine,hits,level:Math.abs(view.camera.rotation.x+control.pitch)<1e-6};
  });
  assert.equal(result.engine,renderer);
  assert.equal(result.level,true,'Camera stayed tilted at Greywood');
  assert.deepEqual(result.hits,[],'Stair between camera and player (turn, height sample)');
  console.log(renderer,'PASS clear view at five Needle Gate turns and unchanged pitch back at camp');
  await page.setViewportSize({width:390,height:844});
  // Compare the first zoom frame with a fresh shot at the requested
  // distance. Full motion should still travel through an intermediate frame.
  const zooms=await page.evaluate(()=>{
    const {w,p,control,view}=__exile;
    const measure=(from,to,reduced)=>{
      function frame(zoom){
        view.frame(w,p,{mode:'follow',yaw:control.yaw,pitch:control.pitch,dt:1/60,reduced,zoom});
        return view.camera.position.clone();
      }
      view.reset();const a=frame(from),b=frame(to);
      view.reset();const target=frame(to);
      return [a.distanceTo(target),b.distanceTo(target)];
    };
    return [measure(1.5,.57,true),measure(.57,1.5,true),measure(.57,1.5,false)];
  });
  for(const [span,remaining] of zooms.slice(0,2)){
    assert.ok(span>1&&remaining<.001,'Reduced zoom kept moving '+JSON.stringify(zooms));
  }
  assert.ok(zooms[2][1]>0&&zooms[2][1]<zooms[2][0]);
  const combat=await page.evaluate(async()=>{
    const {w,p,control,view}=__exile;
    const {plan}=await import('/exile/frontier/interior.js');
    const {bearing,deltaAngle}=await import('/exile/frontier/valley.js');
    const mine=plan(w.seed,'mine'),den=mine.rooms.find(q=>q.id==='den');
    const entry=mine.paths.find(q=>Math.abs(q.x+q.dx-den.x)<.01&&Math.abs(q.z+q.dz-den.z)<.01);
    const wolf=w.enemies.find(e=>e.kind==='wolf'&&e.x>1900);
    const len=Math.hypot(entry.dx,entry.dz);
    p.x=wolf.x-1.94*entry.dx/len;p.z=wolf.z-1.94*entry.dz/len;
    p.yaw=bearing(p,wolf);control.align(p.yaw);view.reset();
    const wait=async count=>{for(let i=0;i<count;i++)await new Promise(requestAnimationFrame);};
    await wait(4);
    control.lock();view.reset();
    await wait(5);
    const actor=view.actors.get(p.id).position,foe=view.actors.get(wolf.id).position;
    const body=view.project(actor.x,actor.y+1,actor.z),face=view.project(foe.x,foe.y+.6,foe.z);
    const locked=control.target===wolf.id,facing=Math.abs(deltaAngle(control.yaw,bearing(p,wolf)));
    control.lock();view.reset();
    await wait(3);
    return {locked,facing,separation:face.x-body.x,visible:face.visible,restored:Math.abs(view.camera.rotation.x+control.pitch)<1e-6};
  });
  assert(combat.locked&&combat.facing<.03,JSON.stringify(combat));
  assert(combat.visible&&combat.separation>70,'Wolf hidden behind cloak '+JSON.stringify(combat));
  assert(combat.restored,'Lock changed the chosen pitch');
  console.log(renderer,'PASS portrait melee lock. Body centres '+Math.round(combat.separation)+' px apart.');
}finally{await browser.close();}
