// Inspect the rendered game and the skinned boot vertices independently.
// The game capture callback reads the Unity frame before any DOM overlays.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const pw=createRequire(process.env.PLAYWRIGHT?resolve(process.env.PLAYWRIGHT,'package.json'):import.meta.url)('playwright');
const [engine='chromium',address='http://127.0.0.1:4563']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['127.0.0.1','localhost'].includes(hostname));
assert(['chromium','webkit'].includes(engine));

// Project the lowest visible point of each boot. Compare the strip of soil
// immediately below the silhouette to exposed soil farther down the image.
async function measure(id){
  const {view,w,p,quality}=__exile;
  const {floorAt}=await import('/exile/frontier/valley.js');
  const source=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('No camera output')),6000);
    view.capture(surface=>{
      clearTimeout(timer);
      const copy=document.createElement('canvas');
      copy.width=surface.width;copy.height=surface.height;
      const ctx=copy.getContext('2d');ctx.drawImage(surface,0,0);
      resolve(ctx.getImageData(0,0,copy.width,copy.height));
    });
  });
  const {width,height,data}=source,actor=view.actors.get(id??p.id);
  const skin=actor.children.find(o=>o.isSkinnedMesh);
  const {skinIndex}=skin.geometry.attributes;
  const point=actor.position.clone();
  const feet=['foot-1','foot1'].map(name=>{
    const index=skin.skeleton.bones.findIndex(b=>b.name===name);
    let x=0,y=-Infinity,gap=Infinity,lo=Infinity,hi=0;
    for(let i=0;i<skinIndex.count;i++){
      if(skinIndex.getX(i)!==index)continue;
      skin.getVertexPosition(i,point).applyMatrix4(skin.matrixWorld);
      gap=Math.min(gap,point.y-floorAt(w,point.x,point.z));
      point.project(view.camera);
      const sx=(1+point.x)*.5*width,sy=(1-point.y)*.5*height;
      lo=Math.min(lo,sx);hi=Math.max(hi,sx);
      if(sy>y){x=sx;y=sy;}
    }
    const span=hi-lo;
    if(!(span>10&&lo>=0&&hi<width&&y>0&&y+.5*span<height))throw Error('Boot outside frame');
    function luma(a,b){
      let sum=0,samples=0;
      for(let row=Math.ceil(y+a);row<=Math.ceil(y+b);row++){
        for(let col=Math.round(x-span*.16);col<=Math.round(x+span*.16);col++){
          const i=(row*width+col)*4;
          sum+=data[i]*.2126+data[i+1]*.7152+data[i+2]*.0722;samples++;
        }
      }
      return sum/samples;
    }
    const contact=luma(1,.09*span),soil=luma(.33*span,.47*span);
    return {name,mm:gap*1000,contrast:1-contact/soil};
  });
  return {quality,feet,engine:view.engine};
}

const browser=await pw[engine].launch(engine==='chromium'?{channel:'chromium',args:['--enable-gpu','--enable-webgl']}:{});
async function exercise(width,height,quality){
  const phone=quality==='light';
  const page=await browser.newPage({viewport:{width,height},isMobile:phone,hasTouch:phone,
    serviceWorkers:'block',deviceScaleFactor:1,reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>{
    const url=new URL(r.request().url());
    return url.protocol==='blob:'||url.origin===origin?r.continue():r.abort();
  });
  const choose=(id,v)=>page.locator('[data-do="'+id+'"]'+(v?'[data-value="'+v+'"]':'')).filter({visible:true}).first().click();
  async function check(pose,id){
    const result=await page.evaluate(measure,id);
    assert.equal(result.engine,'unity');
    assert.equal(result.quality,quality);
    for(const {name,mm,contrast} of result.feet){
      const label=[engine,width,height,quality,pose,name,mm.toFixed(1)+'mm',Math.round(100*contrast)+'%'].join(' ');
      assert.ok(Math.abs(mm)<2,label+' sole gap or penetration');
      assert.ok(contrast>.10,label+' contact too light');
      console.log('PASS',label);
    }
  }
  try{
    await page.goto(origin+'/exile/?debug=1&renderer=unity&labRunSource=agent',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__exile?.ready&&(__exile.view.unity?.reason||__exile.view.engine==='unity'),null,{timeout:65000});
    assert.equal(await page.evaluate(()=>__exile.view.unity?.reason||__exile.view.engine),'unity');
    await choose('title','options');await choose('setting','quality|'+quality);
    await choose('setting','camera|eyes');
    await choose('title','landing');await choose('new');
    for(const pose of ['front','side']){
      if(pose==='side')for(let i=0;i<2;i++)await choose('turn','right');
      const before=await page.evaluate(()=>__exile.view.unity.frames);
      await page.waitForFunction(n=>__exile.view.unity.frames>=n+2||__exile.view.unity.reason,before);
      await check(pose);
    }
    // Walk past the fire to Tamsin in first person. Her feet sit on the
    // ground, but the broad shadow alone leaves sunlit soil under a toe.
    await choose('title','world');await page.fill('#seed','87201');await choose('begin');
    await page.locator('#hud [data-do=use]').filter({hasText:'Mara'}).waitFor();
    await page.mouse.move(width/2,height/2);await page.mouse.down();
    await page.mouse.move(width/2+73,height/2+34,{steps:3});await page.mouse.up();
    await page.keyboard.down('w');
    await page.waitForFunction(()=>__exile.p.x>-33.9,null,{timeout:4500});
    await page.keyboard.up('w');
    const start=await page.evaluate(()=>__exile.w.tick);
    await page.waitForFunction(t=>__exile.w.tick>=t+12,start);
    await check('Tamsin','carrier-joiner');
    assert.deepEqual(errors,[]);
  }finally{await page.close();}
}
try{
  await exercise(1200,740,'full');
  await exercise(390,844,'light');
  await exercise(844,390,'light');
}finally{await browser.close();}
