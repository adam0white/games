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
  await page.goto(pageUrl+'&gpu=on');
  await press('continue');
  await page.locator('#objective').filter({hasText:'The last sowing'}).waitFor();
  await page.waitForFunction(()=>__exile.view.renderer?.info.render.triangles>500);
  const resumed=await page.evaluate(([x,z])=>{
    const {view,p}=window.__exile;
    return [Math.hypot(p.x-x,p.z-z)>1.9,p.story.opening,view.actors.get(p.id).visible,view.camera.position.distanceTo(view.actors.get(p.id).position)<7];
  },start);
  assert.deepEqual(resumed,[true,'grain',true,true]);
  assert.deepEqual(errors,[]);
  console.log(engine,'PASS no WebGL, movement, 11 map scenes and a return to 3D with the same decision and position',spots);
}finally{await browser.close();}
