// Exercise the failure that left a WebGL-less browser at the loading card.
// The next navigation uses the real GPU and the same local household.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const pw=createRequire(process.env.PLAYWRIGHT?resolve(process.env.PLAYWRIGHT,'package.json'):import.meta.url)('playwright');
const [engine='chromium',address='http://127.0.0.1:4563']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['127.0.0.1','localhost'].includes(hostname));
assert(['chromium','webkit'].includes(engine));
const touch=engine==='webkit';
const browser=await pw[engine].launch(touch?{}:{channel:'chromium',args:['--enable-gpu','--enable-webgl']});
try{
  const page=await browser.newPage({viewport:touch?{width:375,height:725}:{width:1134,height:758},
    isMobile:touch,hasTouch:touch,deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.setDefaultTimeout(12000);
  await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await page.addInitScript(()=>{
    if(location.search.includes('gpu=on'))return;
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(kind,...args){
      if(kind.startsWith('webgl')){
        window.rejected=true;
        if(navigator.maxTouchPoints)throw Error('No accelerated surface');
        return null;
      }
      return get.call(this,kind,...args);
    };
  });
  const click=async selector=>{
    const loc=page.locator(selector).filter({visible:true}).first();
    await (touch?loc.tap():loc.click());
  };
  const press=(id,v)=>click('button[data-do="'+id+'"]'+(v?'[data-value="'+v+'"]':''));
  const pageUrl=origin+'/exile/?debug=1&labRunSource=agent';
  // A fresh seed creates a second renderer. The first HUD draw runs before
  // the new map's frame(), and may already try to project a raised marker.
  await page.goto(pageUrl+'&atlas=1&touch=1');
  await press('new');await press('title','world');await press('difficulty','hearth');
  await page.locator('#seed').fill('11');await press('begin');
  assert.deepEqual(errors,[]);
  await page.locator('#hud [data-do=use]').filter({hasText:'Mara'}).waitFor();
  assert.equal(await page.evaluate(()=>__exile.w.seed),11);
  if(!touch){
    await page.keyboard.press('Tab');
    assert.ok(await page.evaluate(()=>document.activeElement.matches('#hud button')),
      'Tab should reach a control in a peaceful valley');
    await page.keyboard.press('Shift+Tab');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'scene');
  }
  // A bystander's name can hide the player completely when zoomed out.
  // Check the rendered labels against the centre of the shield on the map.
  const prior=page.viewportSize();
  await page.setViewportSize({width:320,height:568});
  await page.keyboard.press('c');
  await page.locator('#alert').filter({hasText:'Survey'}).waitFor();
  await page.evaluate(()=>__exile.control.align(4));
  for(const key of ['-','0','=']){
    for(let n=0;n<(key==='0'?1:5);n++)await page.keyboard.press(key);
    await page.waitForTimeout(900);
    const covered=await page.evaluate(()=>{
      const {view,p,control}=__exile;
      const foot=view.project(p.x,null,p.z);
      const unit=view.project(p.x+Math.cos(control.yaw),null,p.z+Math.sin(control.yaw)).x-foot.x;
      const y=foot.y-.54*Math.max(unit,10);
      return [...document.querySelectorAll('#pinOverlay .marker')].filter(n=>{
        const b=n.getBoundingClientRect();
        return b.left<=foot.x&&foot.x<=b.right&&b.top<=y&&y<=b.bottom;
      }).map(n=>n.innerText);
    });
    assert.deepEqual(covered,[],'A label covered the player at zoom '+key);
  }
  await page.evaluate(()=>document.documentElement.style.setProperty('--text','1.18'));
  await page.keyboard.press('c'); // Close, at maximum zoom.
  for(const mounted of [false,true]){
    if(mounted){
      await page.keyboard.press('g');
      await page.waitForFunction(()=>__exile.p.mounted);
    }
    await page.waitForTimeout(mounted?250:950);
    const room=await page.evaluate(()=>{
      const {view,p,control}=__exile,b=view.playerBox();
      const unit=view.project(p.x+Math.cos(control.yaw),null,p.z+Math.sin(control.yaw)).x-view.project(p.x,null,p.z).x;
      return {above:b.top-document.querySelector('#objective').getBoundingClientRect().bottom,
        below:document.querySelector('.promptRow').getBoundingClientRect().top-b.bottom,height:b.bottom-b.top,unit};
    });
    assert.ok(room.above>0&&room.below>0&&room.height>60&&room.unit>60,
      (mounted?'Rider':'Traveller')+' must fit between the goal and controls without losing map detail '+JSON.stringify(room));
  }
  await page.keyboard.press('0');
  await page.keyboard.press('c');
  await page.setViewportSize(prior);
  await page.goto(pageUrl);
  await press('new');
  assert(await page.evaluate(()=>window.rejected&&window.__exile.view.atlas));
  assert.match(await page.locator('#scene').getAttribute('aria-label'),/live map/);
  await press('turn','focus');await press('turn','right');
  await press('title','world');await press('difficulty','hearth');
  await page.locator('#seed').fill('87201');await press('begin');
  await page.locator('#hud [data-do=use]').filter({hasText:'Mara'}).waitFor();
  await press('use');await click('#panel .choices button');await press('close');
  await page.locator('#objective').filter({hasText:'The last sowing'}).waitFor();
  await page.keyboard.press('c');
  await page.locator('#alert').filter({hasText:'Survey'}).waitFor();
  const start=await page.evaluate(()=>[__exile.p.x,__exile.p.z]);
  await page.keyboard.down('s');
  try{
    await page.waitForFunction(([x,z])=>Math.hypot(__exile.p.x-x,__exile.p.z-z)>2,start);
  }finally{await page.keyboard.up('s');}
  await press('panel','pause');
  const spots=await page.evaluate(async()=>{
    const {view,w,p}=window.__exile,initial=JSON.stringify(w);
    const {ISLANDS}=await import('/exile/frontier/tidewater.js');
    const {PLACES,OFFSETS}=await import('/exile/frontier/valley.js');
    const {plan}=await import('/exile/frontier/interior.js');
    const c=document.getElementById('scene').getContext('2d');
    const options={yaw:.1,pitch:.18,mode:'follow',zoom:1};
    const people=structuredClone(w);
    // The same frame must lose both the pawn and the portrait, even if a
    // conversation still names its previous speaker during a room update.
    const frame=(world,speaker)=>{
      view.frame(world,world.players[p.id],{...options,speaker});
      return new Uint32Array(c.getImageData(0,0,c.canvas.width,c.canvas.height).data.buffer);
    };
    const changed=(a,b)=>a.some((pixel,i)=>pixel!==b[i]);
    const closed={...people,deceased:['mara']};
    const living=frame(people),speaking=frame(people,'mara');
    const empty=frame(closed),stale=frame(closed,'mara');
    if(!changed(living,empty)||!changed(living,speaking)||changed(empty,stale))
      throw Error('Atlas did not remove the closed post and its portrait');
    const rows={};
    const render=(label,where)=>{
      const q=people.players[p.id];Object.assign(q,{x:where.x,z:where.z});
      const before=JSON.stringify(people);
      view.frame(people,q,options);
      if(before!==JSON.stringify(people))throw Error('Renderer changed '+label);
      const image=c.getImageData(0,0,c.canvas.width,c.canvas.height);
      const pixels=new Uint32Array(image.data.buffer);
      const colours=new Set();
      for(let i=0;i<pixels.length;i+=101)colours.add(pixels[i]);
      const at=view.project(q.x,null,q.z);
      if(!at.visible||!Number.isFinite(at.x+at.y))throw Error('No projected player at '+label);
      rows[label]=colours.size;
    };
    render('camp',p);render('bridge',PLACES.crossing);render('high pass',PLACES.summit);
    for(const i of Object.values(ISLANDS))render(i.id,i.keeper);
    for(const [id,x] of Object.entries(OFFSETS)){
      const q=plan(w.seed,id).spawn;
      render(id,{x:q.x+x,z:q.z});
    }
    // The dry mine road climbs between two waypoints. Snow has slightly
    // more blue than red. Treating it as water used to erase this road.
    people.season='winter';
    const hero=people.players[p.id];
    Object.assign(hero,{x:-106.5,z:-101});
    view.frame(people,hero,options);
    let ochre=0;
    for(let i=-4;i<=4;i++){
      const at=view.project(-109.5+i*.15,null,-101+i);
      const [r,g,b]=c.getImageData(at.x,at.y,1,1).data;
      if(at.visible&&r>b+43&&g>b+12)ochre++;
    }
    if(ochre<5)throw Error('Snow covered the mine road ('+ochre+'/9 road samples)');
    view.frame(w,p,options);
    if(JSON.stringify(w)!==initial)throw Error('Reading the map changed the world');
    return rows;
  });
  assert.equal(Object.keys(spots).length,11);
  assert.ok(Math.min(...Object.values(spots))>25,'empty map '+JSON.stringify(spots));
  await press('exit');
  await page.locator('#startPanel [data-do=continue]').first().waitFor();
  await page.goto(pageUrl+'&gpu=on&renderer=three');
  await press('continue');
  await page.locator('#objective').filter({hasText:'The last sowing'}).waitFor();
  await page.waitForFunction(()=>__exile.view.renderer?.info.render.triangles>500);
  const resumed=await page.evaluate(([x,z])=>{
    const {view,p}=window.__exile;
    return [Math.hypot(p.x-x,p.z-z)>1.9,p.story.opening,view.actors.get(p.id).visible,view.camera.position.distanceTo(view.actors.get(p.id).position)<7];
  },start);
  assert.deepEqual(resumed,[true,'grain',true,true]);
  await page.evaluate(async()=>{
    const {view,w,p,quality}=window.__exile;
    const {residentSpot,caravanAt}=await import('/exile/frontier/economy.js');
    const {carrierSpot,marker}=await import('/exile/frontier/wayfarers.js');
    const carrier=w.carriers[0];
    for(const [id,point] of [['mara',residentSpot(w,'mara')],[marker(carrier.trade),carrierSpot(w,carrier)],
        ['lev',residentSpot(w,'lev')],['drover',caravanAt(w)]]){
      const world=structuredClone(w),q=world.players[p.id],actor=id==='drover'?'caravan':id;
      Object.assign(q,{x:point.x-2,z:point.z+2});
      const options={quality,speaker:id,talkFrame:'close',line:'Hello',paused:true};
      view.reset();view.frame(world,q,options);
      if(!view.actors.get(actor)?.visible)throw Error('Missing living '+id);
      if(id==='lev'||id==='drover')world.ensemble[id]={...world.ensemble[id],deceased:true};
      else world.deceased=[id];
      view.frame(world,q,options);
      if(view.actors.get(actor)?.visible||view.talking||view.camera.userData.speakerDistance)
        throw Error('The view still shows '+id+' after a confirmed loss');
    }
    view.reset();view.frame(w,p,{quality});
  });
  assert.deepEqual(errors,[]);
  console.log(engine,'PASS no WebGL, movement, 11 map scenes and a return to 3D with the same decision and position',spots);
}finally{await browser.close();}
