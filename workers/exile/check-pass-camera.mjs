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
}finally{await browser.close();}
