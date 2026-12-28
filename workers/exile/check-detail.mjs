// Run on the actual player assets. Compare the same frames across tiers,
// including rebuild, resize and context recovery. No game commands.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const engines=createRequire(process.env.PLAYWRIGHT?resolve(process.env.PLAYWRIGHT,'package.json'):import.meta.url)('playwright');
const [engine='chromium',site='http://127.0.0.1:4564']=process.argv.slice(2);
const {origin,hostname}=new URL(site);
assert(['127.0.0.1','localhost'].includes(hostname)&&['chromium','webkit'].includes(engine));
const browser=await engines[engine].launch(engine==='chromium'?{channel:'chromium',args:['--enable-gpu','--enable-webgl']}:{});
try{
  const page=await browser.newPage({viewport:{width:1170,height:732},deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300));});
  await page.route(origin+'/detail',r=>r.fulfill({contentType:'text/html',body:
    '<body style="margin:0"><canvas style="display:block;width:100vw;height:100vh"></canvas>'}));
  await page.goto(origin+'/detail');
  const results=await page.evaluate(async()=>{
    const {createWorld,addPlayer}=await import('/exile/frontier/simulation.js');
    const {makeView}=await import('/exile/frontier/view.js');
    const world=createWorld({seed:87201}),p=addPlayer(world,'p1');
    const original=JSON.stringify(world);
    const c=document.querySelector('canvas'),view=makeView(c,world.seed,{quality:'light'});
    const gl=view.renderer.getContext(),sample=document.createElement('canvas');
    const read=sample.getContext('2d',{willReadFrequently:true});
    sample.width=96;sample.height=60;
    function frame(quality,speaker=null){
      view.reset();
      for(let i=0;i<4;i++)view.frame(world,p,{quality,speaker,dt:0,paused:true,reduced:true});
      read.drawImage(c,0,0,96,60);
      const pixels=read.getImageData(0,0,96,60).data;
      const range=new Set();
      for(let i=0;i<pixels.length;i+=4)range.add(pixels[i+1]);
      const r=view.renderer;
      return {quality,glError:r.getContext().getError(),range:range.size,...r.info.memory,
        size:[c.width,c.height],calls:r.info.render.calls,triangles:r.info.render.triangles,
        actor:view.actors.get('p1').uuid,pixels};
    }
    const rows=[];
    const capture=q=>{const data=frame(q);rows.push(data);return data;};
    // Visit both stock detail levels before measuring. Light uses its own assets.
    frame('full');
    frame('light');
    const a=capture('full'),b=capture('high');
    let difference=0;
    for(let i=0;i<a.pixels.length;i++)difference+=Math.abs(a.pixels[i]-b.pixels[i]);
    capture('full');
    for(let i=0;i<3;i++){capture('high');capture('light');capture('full');}
    const changed=JSON.stringify(world)!==original;
    window.detailSample=async (restore=false)=>{
      if(restore){
        const loss=gl.getExtension('WEBGL_lose_context');
        if(!loss)return null;
        const wait=name=>new Promise(resolve=>c.addEventListener(name,resolve,{once:true}));
        c.addEventListener('webglcontextlost',event=>event.preventDefault(),{once:true});
        const lost=wait('webglcontextlost');
        loss.loseContext();await lost;
        // Allow the browser to finish dispatching loss and mark the canvas restorable.
        await new Promise(resolve=>requestAnimationFrame(resolve));
        const restored=wait('webglcontextrestored');
        loss.restoreContext();await restored;
      }
      const {pixels,...result}=frame('high','mara');
      return result;
    };
    window.endTest=()=>view.dispose();
    return {changed,difference:difference/a.pixels.length,rows:rows.map(({pixels,...row})=>row)};
  });
  const {rows,difference}=results;
  const [a,b,c]=rows;
  assert.equal(results.changed,false,'Drawing changed the simulation');
  assert.notEqual(a.actor,b.actor,'Tier switch kept old actor');
  assert.notEqual(b.actor,c.actor,'High actor survived returning to Standard');
  assert.equal(b.textures-a.textures,2,'High needs a colour and a depth target');
  assert(difference>1,'The High pass left the picture unchanged');
  for(const row of rows.filter(x=>x.quality==='full')){
    assert.equal(row.textures,a.textures,'Leaked a render target');
    assert.equal(row.geometries,a.geometries,'Leaked a mesh');
  }
  for(const [width,height] of [[320,568],[568,320],[977,641]]){
    await page.setViewportSize({width,height});
    const result=await page.evaluate(()=>window.detailSample());
    assert.deepEqual(result.size,[width,height]);
    rows.push(result);
  }
  const restored=await page.evaluate(()=>Promise.race([window.detailSample(true),
    new Promise((_,reject)=>setTimeout(()=>reject(Error('No context restoration')),8000))]));
  if(restored)rows.push(restored);
  assert(restored||engine!=='chromium','Expected context loss support');
  for(const row of rows){
    assert.equal(row.glError,0,row.quality);
    assert(row.range>80,'Blank or posterised frame');
  }
  await page.evaluate(()=>window.endTest());
  assert.deepEqual(errors,[]);
  console.log(engine,'tier changes, resize, disposal, context recovery:',!!restored,'colour difference',difference.toFixed(2), 'High calls',b.calls);
}finally{await browser.close();}
