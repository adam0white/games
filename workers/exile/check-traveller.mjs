// Inspect the real preview across edits, a turn, a close crop and a reload.
// All HTTP and WebSocket traffic stays on a disposable loopback origin.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import pw from './browsers.mjs';

const [engine='chromium',address='http://127.0.0.1:4564',renderer='three',shots]=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['127.0.0.1','localhost'].includes(hostname));
assert(['chromium','webkit'].includes(engine));
assert(['three','unity'].includes(renderer));
if(shots)await mkdir(shots,{recursive:true});
const browser=await pw[engine].launch(engine==='chromium'?{channel:'chromium',args:['--enable-gpu','--enable-webgl']}:{});
async function exercise(width,height){
  const phone=width<900,label=[engine,renderer,width+'x'+height].join('-');
  const page=await browser.newPage({viewport:{width,height},hasTouch:phone,isMobile:phone,deviceScaleFactor:phone?2:1,
    reducedMotion:'no-preference',serviceWorkers:'block'});
  const errors=[];
  page.setDefaultTimeout(25000);
  page.on('pageerror',()=>errors.push('page error'));
  page.on('console',e=>{if(e.type()==='error')errors.push('console error');});
  await page.route(/^https?:/,r=>r.request().method()==='GET'&&new URL(r.request().url()).origin===origin?
    r.continue():r.fulfill({status:204}));
  await page.routeWebSocket('**/*',s=>s.close());
  const click=async s=>{if(phone)await page.tap(s);else await page.click(s);};
  const name=page.locator('#travellerName');
  const shot=async tag=>{if(shots)await page.screenshot({path:join(shots,label+'-'+tag+'.png')});};
  const ready=async()=>page.waitForFunction(r=>window.__exile?.ready&&__exile.view.engine===r,renderer,{timeout:65000});
  // The title faces the road. The fitting looks back at the traveller.
  // Check the whole turn before testing that edits hold a stationary shot.
  async function reframe(button){
    await page.evaluate(()=>{
      const {view}=__exile,{camera,frame}=view;
      const start=camera.quaternion.clone(),last=start.clone();
      const previous=camera.position.clone();
      const trip=window.trip={angle:0,step:0,lost:0,settled:0};
      view.frame=(w,p,o)=>{
        frame(w,p,o);
        const angle=last.angleTo(camera.quaternion),step=previous.distanceTo(camera.position);
        trip.angle=Math.max(trip.angle,angle);
        trip.step=Math.max(trip.step,step);
        const eye=view.actors.get(p.id).getObjectByName('socket').getWorldPosition(previous);
        if(!view.project(eye.x,eye.y,eye.z).visible)trip.lost++;
        previous.copy(camera.position);last.copy(camera.quaternion);
        trip.settled=start.angleTo(last)>2.8&&angle<.002&&step<.005?trip.settled+1:0;
        if(trip.settled===2)view.frame=frame;
      };
    });
    await click(button);
    await page.waitForFunction(()=>trip.settled===2);
    const {angle,step,lost}=await page.evaluate(()=>trip);
    assert(angle<.24&&step<2&&!lost,'fitting turn '+JSON.stringify({label,angle,step,lost}));
  }
  try{
    await page.goto(origin+'/exile/?debug=1&renderer='+renderer+'&labRunSource=agent');
    await ready();
    await reframe('[data-do=new]');
    const start=await page.evaluate(()=>({yaw:__exile.p.yaw,look:__exile.p.look}));
    assert(Number.isInteger(start.look.pattern)&&Number.isInteger(start.look.frame)&&start.look.scarfDye);
    assert(await page.locator('#openingBody').evaluate(el=>el.scrollHeight<=el.clientHeight+1&&el.scrollWidth<=el.clientWidth+1),
      'outfit fits '+label);
    await name.fill('N.a.z.i');
    await click('[data-do=title][data-value=world]');
    assert.equal(await name.getAttribute('aria-invalid'),'true');
    await click('[aria-label="Next name"]');
    assert.equal(await name.getAttribute('aria-invalid'),null);
    await name.fill('Oda');
    assert.match(await page.locator('#nameHint').textContent(),/seat number/);
    await name.fill('Lía Harrow');
    await click('[data-do=shuffle]');
    assert.notEqual(await page.evaluate(()=>__exile.p.look.pattern),start.look.pattern);
    assert.equal(await name.inputValue(),'Lía Harrow');
    // Read the actor and camera from every displayed frame, including an
    // edit which happens while the arrow turn is still in progress.
    await page.evaluate(async()=>{
      const {view}=__exile,draw=view.frame,actor=view.actors.get('p1');
      const {motion}=await import('/exile/frontier/art/rig.js');
      window.samples=[];
      view.frame=(w,p,o)=>{
        draw(w,p,o);
        if(!o.portrait)return;
        const rig=view.actors.get(p.id),head=rig.getObjectByName('head');
        const at=head.getWorldPosition(rig.position.clone());
        samples.push({angle:o.angle,mix:o.detailMix,editing:!!motion(rig).refit,
          same:actor===rig,eye:at.toArray(),camera:view.camera.matrixWorld.toArray(),zoom:view.camera.zoom});
      };
    });
    await page.waitForFunction(()=>samples.length>1&&!samples.at(-1).editing);
    const sex=await page.evaluate(()=>__exile.p.look.sex==='female'?'male':'female');
    await click('#turns [data-value=right]');
    await click('[data-value="sex|'+sex+'"]');
    await click('[aria-label="Next frame"]');
    await click('[aria-label="Next face"]');
    await click('[data-do=dye][data-value=scarfDye]');
    await click('[data-value^="scarfDye|"]:not([aria-pressed=true])');
    await page.waitForFunction(()=>samples.at(-1).angle===Math.PI/4&&!samples.at(-1).editing);
    const rows=await page.evaluate(()=>samples);
    assert(rows.every(r=>r.same),'the fitting recreated the actor');
    assert(rows.some(r=>r.angle>0&&r.angle<Math.PI/4),'a turn skipped the intermediate frames');
    assert(rows.some(r=>r.editing),'the body skipped the blend');
    for(const row of rows)assert.deepEqual(row.camera,rows[0].camera,'the fitting moved the camera');
    await click('#turns [data-value=left]');
    await page.waitForFunction(()=>samples.at(-1).angle===0);
    await shot('outfit');
    await click('#turns [data-value=focus]');
    await page.waitForFunction(()=>samples.at(-1).mix===1);
    const crop=await page.evaluate(()=>samples.filter(s=>s.mix>0&&s.mix<1));
    assert(crop.length>=3&&crop.every((v,i)=>!i||v.zoom>=crop[i-1].zoom),'close view changed abruptly');
    await page.evaluate(()=>{samples.length=0;});
    await click('[aria-label="Next likeness"]');
    await click('[aria-label="Next shape"]');
    await click('[aria-label="Randomize face"]');
    await page.waitForFunction(()=>samples.length>4&&!samples.at(-1).editing);
    const edited=await page.evaluate(()=>samples);
    const delta=Math.max(...edited.slice(1).map((r,i)=>Math.hypot(...r.eye.map((x,j)=>x-edited[i].eye[j]))));
    assert(delta<.01,'head moved '+(delta*1000).toFixed(2)+' mm between adjacent frames');
    assert(edited.every(r=>r.same&&r.angle===0&&r.mix===1));
    for(const r of edited)assert.deepEqual(r.camera,edited[0].camera);
    await shot('face');
    const chosen=await page.evaluate(()=>__exile.p.look);
    await reframe('[data-do=title][data-value=world]');
    await click('[data-do=difficulty][data-value=hearth]');
    await page.fill('#seed','87201');
    await click('[data-do=begin]');
    const verify=async()=>{
      await page.waitForFunction(()=>__exile.playing&&__exile.ready&&__exile.p.title==='Lía Harrow');
      assert.deepEqual(await page.evaluate(()=>__exile.p.look),chosen);
      assert.equal(await page.evaluate(()=>__exile.p.yaw),start.yaw);
      await page.locator('#hud [data-do=use]').filter({hasText:'Mara'}).waitFor();
    };
    await verify();
    await shot('world');
    await click('#quick [data-value=pause]');
    await click('#panel [data-do=exit]');
    await page.locator('#startPanel [data-do=continue]').first().waitFor();
    await page.reload();await ready();
    await click('#startPanel [data-do=continue]');
    await verify();
    assert.deepEqual(errors,[]);
    console.log('PASS',label,'outfit, edits, crop, world and reload ·',crop.length,'intermediate zoom frames ·',
      (delta*1000).toFixed(2),'mm maximum head step across face edits');
  }finally{await page.close();}
}
try{
  for(const [w,h] of [[360,640],[844,390],[1280,800]])await exercise(w,h);
}finally{await browser.close();}
