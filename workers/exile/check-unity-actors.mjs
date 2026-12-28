// Exercise the production Unity player on the local fixture host.
// Use actual frame pixels for speech and stowage. Inspect the posed
// geometry separately so a camera angle cannot hide an intersection.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const pw=createRequire(process.env.PLAYWRIGHT?resolve(process.env.PLAYWRIGHT,'package.json'):import.meta.url)('playwright');
const [engine='chromium',address='http://127.0.0.1:4563']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['127.0.0.1','localhost'].includes(hostname));
assert(['chromium','webkit'].includes(engine));

async function observe(mode){
  const {view,w,p}=__exile;
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
  const {Matrix4,Ray,Vector3}=await import('/kitchen/vendor/r187/three.module.js');
  const speaker=mode==='speech',actor=view.actors.get(speaker?'mara':p.id);
  const joint=name=>actor.getObjectByName(name);
  const head=joint('head'),jaw=joint('jaw'),shaft=joint('weapon'),board=joint('shield');
  if(speaker){canvas.width=168;canvas.height=120;}
  const project=(part,x,y,z)=>new Vector3(x,y,z).applyMatrix4(part.matrixWorld).project(view.camera);

  // A 92 mm crop follows the face through its nods. The opening should be
  // visible even after the smaller display has downsampled the portrait.
  function mouth(frame){
    const mid=project(head,0,.034,.113);
    const x=(1+mid.x)*frame.width/2,y=(1-mid.y)*frame.height/2;
    const span=Math.abs(project(head,.046,.034,.113).x-project(head,-.046,.034,.113).x)*frame.width/2;
    if(!(span>12&&x>span/2&&y>span/2&&x+span/2<frame.width&&y+span/2<frame.height))throw Error('Mouth outside frame');
    ctx.drawImage(frame,x-span/2,y-span*60/168,span,span*120/168,0,0,168,120);
    const rgba=ctx.getImageData(58,32,52,69).data;
    let dark=0;
    for(let i=0;i<rgba.length;i+=4)if(.2126*rgba[i]+.7152*rgba[i+1]+.0722*rgba[i+2]<50)dark++;
    return {angle:jaw.rotation.x,dark};
  }

  // The brown shaft crosses the blue shield on the camera side of the
  // board. Sample the visible length between the rim and the boss.
  function painted(frame){
    canvas.width=frame.width;canvas.height=frame.height;ctx.drawImage(frame,0,0);
    let brown=0;
    for(let i=-4;i<=15;i++){
      const pt=project(shaft,0,i*.02,0);
      const x=Math.floor((1+pt.x)*frame.width/2),y=Math.floor((1-pt.y)*frame.height/2);
      const [r,,b]=ctx.getImageData(x,y,1,1).data;
      if(r>b+5)brown++;
    }
    return brown/20;
  }

  const skin=actor.children.find(o=>o.isSkinnedMesh),faces=[],vertices=new Map();
  if(!speaker){
    const {attributes,index,drawRange}=skin.geometry;
    const id=skin.skeleton.bones.indexOf(board);
    for(let i=drawRange.start;i<index.count;i+=3){
      if(attributes.skinIndex.getX(index.getX(i))!==id)continue;
      for(let j=i;j<i+3;j++){
        const k=index.getX(j);
        if(!vertices.has(k))vertices.set(k,new Vector3());
        faces.push(vertices.get(k));
      }
    }
    if(faces.length<3)throw Error('No shield geometry');
  }
  const matrix=new Matrix4(),hit=new Vector3(),ray=new Ray(new Vector3(0,-.744,0),new Vector3(0,1,0));
  function contacts(){
    matrix.copy(shaft.matrixWorld).invert().multiply(skin.matrixWorld);
    for(const [id,v] of vertices)skin.getVertexPosition(id,v).applyMatrix4(matrix);
    for(let i=0;i<faces.length;i+=3){
      if(ray.intersectTriangle(faces[i],faces[i+1],faces[i+2],false,hit)&&hit.y<=1.38)throw Error('Shaft pierced the shield');
    }
    for(const [part,side] of [[shaft,-1],[board,1]]){
      const palm=joint('palm'+side);
      const d=part.getWorldPosition(hit).distanceTo(palm.getWorldPosition(new Vector3()));
      if((mode==='roll'||mode==='guard'||mode==='strike')&&d>.004)throw Error(mode+' lost '+part.name);
      if(mode==='roll'){
        const axis=new Vector3(0,part===shaft?1:0,part===board?1:0).transformDirection(part.matrixWorld);
        if(axis.dot(new Vector3(0,0,1).transformDirection(palm.matrixWorld))<.96)throw Error('Handle turned across the fingers');
      }
    }
  }

  const active=()=>speaker?view.talking:mode==='guard'?p.block:mode==='ride'?p.mounted:
    mode==='strike'?p.attack?.weapon==='spear':mode==='roll'?p.motion==='roll'&&w.tick<p.until:true;
  const samples=[],end=performance.now()+(speaker?3700:1800);
  const count=speaker?90:mode==='strike'||mode==='roll'?48:5;
  for(let i=0;i<count&&performance.now()<end&&active();i++){
    const row=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('No Unity frame')),5000);
      view.capture(frame=>{
        clearTimeout(timer);
        try{
          if(view.engine!=='unity'||!actor.visible)throw Error(mode+' missing in Unity');
          if(!active())return resolve(null);
          if(speaker)return resolve(mouth(frame));
          contacts();
          resolve(mode==='stowed'?painted(frame):{phase:(w.tick-p.since)/(p.until-p.since||1)});
        }catch(error){reject(error);}
      });
    });
    if(row!==null)samples.push(row);
  }
  return samples;
}

const browser=await pw[engine].launch(engine==='chromium'?{channel:'chromium',args:['--enable-gpu','--enable-webgl']}:{});
async function exercise(width,height,quality){
  const phone=quality==='light';
  const page=await browser.newPage({viewport:{width,height},isMobile:phone,hasTouch:phone,
    serviceWorkers:'block',deviceScaleFactor:1,reducedMotion:'no-preference'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>{
    const url=new URL(r.request().url());
    return url.protocol==='blob:'||url.origin===origin?r.continue():r.abort();
  });
  const choose=(id,v)=>page.locator('[data-do="'+id+'"]'+(v?'[data-value="'+v+'"]':'')).filter({visible:true}).first().click();
  const settle=async()=>{
    const n=await page.evaluate(()=>__exile.view.unity.frames);
    await page.waitForFunction(n=>__exile.view.unity.frames>=n+6,n);
  };
  try{
    await page.goto(origin+'/exile/?fixture=1&debug=1&renderer=unity&labRunSource=agent',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__exile?.ready&&(__exile.view.unity?.reason||__exile.view.engine==='unity'),null,{timeout:65000});
    assert.equal(await page.evaluate(()=>__exile.view.unity?.reason||__exile.view.engine),'unity');
    await choose('title','options');await choose('setting','quality|'+quality);
    await choose('setting','talkFrame|close');await choose('title','landing');await choose('new');
    await choose('title','world');await page.fill('#seed','87201');await choose('begin');
    await page.locator('#hud [data-do=use]').filter({hasText:'Mara'}).waitFor();
    await page.waitForFunction(()=>__exile.view.engine==='unity');
    assert.equal(await page.evaluate(()=>__exile.quality),quality);
    await choose('use');
    await page.waitForFunction(()=>__exile.view.talking);
    const speech=await page.evaluate(observe,'speech');
    const avg=rows=>rows.reduce((sum,f)=>sum+f.dark,0)/rows.length;
    const open=speech.filter(f=>f.angle>.1),closed=speech.filter(f=>f.angle<.02);
    assert(open.length>=2&&closed.length>=2,'Missing open or closed mouth frames');
    assert(avg(open)>avg(closed)+18,'Mara moved her jaw without a visible opening');
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>!__exile.panel&&!__exile.view.talking);
    await page.evaluate(async()=>{
      const {w,p,control,view}=__exile;
      const {makeGear,equip}=await import('/exile/frontier/progress.js');
      for(const type of ['mail','spear'])equip(p,makeGear(w,p,type,'fort').id);
      control.align(p.yaw-.23);view.reset();
    });
    await settle();
    const stowed=await page.evaluate(observe,'stowed');
    const seen=stowed.reduce((a,b)=>a+b,0)/stowed.length;
    assert(seen>.8,'Shield occluded the shaft, visible fraction '+seen);
    await page.keyboard.press('g');await page.waitForFunction(()=>__exile.p.mounted);await settle();
    const ride=await page.evaluate(observe,'ride');
    await page.keyboard.press('g');await page.waitForFunction(()=>!__exile.p.mounted);
    await page.evaluate(()=>{
      const {p,view,control}=__exile;
      p.yaw=-2.295;control.align(p.yaw);view.reset();
    });
    await settle();
    await page.keyboard.down('k');await page.waitForFunction(()=>__exile.p.block);await settle();
    const guard=await page.evaluate(observe,'guard');
    await page.keyboard.up('k');await page.keyboard.down('j');
    await page.waitForFunction(()=>__exile.p.attack?.weapon==='spear');
    const strike=await page.evaluate(observe,'strike');
    await page.keyboard.up('j');await page.waitForFunction(()=>__exile.w.tick>__exile.p.until);
    await page.keyboard.press('Space');
    await page.waitForFunction(()=>__exile.p.motion==='roll'&&__exile.w.tick<__exile.p.until);
    const roll=await page.evaluate(observe,'roll');
    for(const frames of [stowed,ride,guard,strike,roll])assert(frames.length>=3,'Not enough poses');
    assert(roll.some(f=>f.phase>.25&&f.phase<.75),'Missed the middle of the roll');
    assert.deepEqual(errors,[]);
    console.log('PASS',engine,width,height,quality,'aperture',Math.round(avg(open)),Math.round(avg(closed)),
      'shaft',Math.round(seen*100)+'%','frames',speech.length,stowed.length,ride.length,guard.length,strike.length,roll.length);
  }finally{await page.close();}
}
try{
  await exercise(1200,740,'high');
  await exercise(844,390,'light');
}finally{await browser.close();}
