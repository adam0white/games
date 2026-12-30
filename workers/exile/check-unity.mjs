// Test the shipped browser player, including the handoff to Three.js and
// to the map. Hardware hints are controlled here. Record real-device frame
// timings separately. This test never touches a signed-in browser or service.
import assert from 'node:assert/strict';
import pw from './browsers.mjs';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';
const [engine='chromium',address='http://127.0.0.1:4563']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['127.0.0.1','localhost'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
const browser=await pw[engine].launch(engine==='chromium'?{channel:'chromium',args:['--enable-gpu','--enable-webgl']}:{});
const image=async(page,name)=>{
  if(process.env.EXILE_FRAMES)await page.screenshot({path:join(process.env.EXILE_FRAMES,engine+'-'+name+'.jpg'),quality:90});
};
const player=page=>page.evaluate(()=>{
  const {p,w,view}=window.__exile;
  return {engine:view.atlas?'map':view.engine,day:w.day,seed:w.seed,revision:w.version,bag:p.bag,
    opening:p.story.opening,slot:p.id,x:p.x,z:p.z,tick:w.tick,frames:view.unity?.frames};
});
// Compare the actual render input with the position the Worker admitted.
// Reading only __exile.p would miss a drifting camera or local avatar.
const trace=page=>page.evaluate(()=>{
  const {view}=__exile;
  if(view.traced)return;
  view.traced=true;
  const frame=view.frame;
  const log=__exile.motion={lead:0,frames:0};
  view.frame=function(w,p,opts){
    const q=w.players[p.id];
    log.lead=Math.max(log.lead,Math.hypot(q.x-p.x,q.z-p.z));
    log.frames++;
    const result=frame.call(this,w,p,opts);
    const model=view.actors?.get(p.id)?.position;
    log.offset=model?Math.hypot(model.x-q.x,model.z-q.z):Infinity;
    return result;
  };
});
const stationary=async page=>{
  await trace(page);
  await page.evaluate(()=>{__exile.motion.frames=__exile.motion.lead=0;});
  await page.waitForFunction(()=>__exile.motion.frames>=3&&(__exile.view.atlas||__exile.motion.offset<=.02));
  assert.equal(await page.evaluate(()=>__exile.motion.lead),0);
};
const compare=(before,after)=>{
  for(const key of ['day','seed','revision','bag','opening','slot','x','z'])assert.deepEqual(after[key],before[key],key);
  assert.ok(after.tick>=before.tick,'world went backwards');
};
const button=(page,id,v)=>page.locator('[data-do="'+id+'"]'+(v?'[data-value="'+v+'"]':'')).filter({visible:true}).first().click();
const lose=(page,id)=>page.evaluate(id=>{
  const ext=document.getElementById(id).getContext('webgl2').getExtension('WEBGL_lose_context');
  if(!ext)throw Error('No context loss extension');
  ext.loseContext();
},id);
async function exercise(kind,touch=false){
  const page=await browser.newPage({viewport:touch?{width:390,height:844}:{width:1148,height:736},
    isMobile:touch,hasTouch:touch,deviceScaleFactor:1});
  const files=[],errors=[];
  const manual=kind==='manual',explicit=kind==='explicit',late=kind==='late'||manual;
  page.setDefaultTimeout(26500);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{
    if(/missing shader|invalid operation|Shader .*is not supported|exception:|WebGL: INVALID/i.test(m.text()))errors.push(m.text().slice(0,130));
  });
  await page.addInitScript(kind=>{
    const light=kind==='light';
    const connection=Object.assign(new EventTarget(),{effectiveType:kind==='connection'?'3g':'4g',saveData:false});
    for(const [name,value] of Object.entries({hardwareConcurrency:light?4:8,deviceMemory:light?2:8,connection}))
      Object.defineProperty(navigator,name,{configurable:true,value});
  },kind);
  if(kind==='slow')await page.addInitScript(()=>{
    // Independent of the CPU and memory hints. Supply a visible page
    // whose actual animation frames arrive less than seven times a second.
    const raf=window.requestAnimationFrame.bind(window);
    window.slow=true;
    window.requestAnimationFrame=fn=>window.slow?setTimeout(()=>raf(fn),150):raf(fn);
  });
  let release;
  const waiting=new Promise(resolve=>{release=resolve;});
  await page.route('**/*',async r=>{
    const src=r.request().url();
    if(src.startsWith('blob:'))return r.continue();
    if(!src.startsWith(origin+'/'))return r.fulfill({status:204});
    if(src.includes('/exile/Alder/')){
      files.push(new URL(src).pathname.split('/').at(-1));
      if(kind==='blocked'||kind==='partial'&&src.endsWith('.wasm.unityweb'))return r.abort();
      if(kind==='decoded'&&src.endsWith('.unityweb')){
        const packed=await (await r.fetch()).body();
        return r.fulfill({contentType:'application/octet-stream',body:gunzipSync(packed)});
      }
      if(kind==='mismatch'&&src.endsWith('.data.unityweb')){
        const response=await r.fetch(),body=await response.body();
        body[body.length>>1]^=1;
        return r.fulfill({response,body});
      }
      if(late||explicit||kind==='connection')await waiting;
    }
    await r.continue();
  });
  try{
    const pick=kind==='independent'?'&renderer=three':explicit?'&renderer=unity':'';
    await page.goto(origin+'/exile/?debug=1&labRunSource=agent'+pick,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__exile?.ready);
    const use=(id,v)=>button(page,id,v);
    if(kind==='slow'){
      await use('new');await use('title','world');await page.fill('#seed','321');await use('begin');
      await page.waitForFunction(()=>__exile.playing&&__exile.w.tick>3);
      const initial=await player(page);
      assert.equal(files.length,0,'do not start a second renderer on a struggling display');
      await page.waitForFunction(()=>__exile.view.atlas,null,{timeout:14000});
      const onMap=await player(page);compare(initial,onMap);
      await page.evaluate(()=>{window.slow=false;});
      await use('use');await page.locator('#panel .choices button').first().click();
      await page.waitForFunction(()=>__exile.p.story.opening==='grain');
      await use('close');await use('panel','pause');await use('panel','options');
      const earned=await player(page);
      await use('retry3d');await page.waitForFunction(()=>__exile.view.engine==='three');
      assert.equal(await page.evaluate(()=>__exile.quality),'light');
      assert.equal(await page.locator('[data-value="quality|auto"]:visible').getAttribute('aria-pressed'),'true');
      const again=await player(page);compare(earned,again);
      assert.equal(again.bag.grain,7);
      assert.equal(files.length,0);assert.deepEqual(errors,[]);
      console.log(engine,kind,'PASS Auto to map, accepted claim, returned to light 3D');
      return;
    }
    const damaged=['blocked','partial','mismatch'].includes(kind);
    if(kind==='light'||kind==='independent'||damaged){
      if(damaged)await page.waitForFunction(()=>__exile.view.unity?.reason);
      if(kind==='blocked')await page.evaluate(()=>navigator.connection.dispatchEvent(new Event('change')));
      await use('new');await use('title','world');await use('begin');
      await page.waitForFunction(()=>__exile.playing&&__exile.w.tick>4);
      const v=await player(page);
      assert.equal(v.engine,'three');assert.equal(v.revision,10);
      assert.equal(await page.evaluate(()=>__exile.view.unityUnavailable),damaged);
      if(!damaged)assert.equal(files.length,0);
      else if(kind==='blocked')assert.deepEqual(files,['Alder.loader.js']);
      else assert(files.includes(kind==='partial'?'Alder.wasm.unityweb':'Alder.data.unityweb'));
      assert.deepEqual(errors,[]);
      console.log(engine,kind,'PASS gameplay without Unity');
      return;
    }
    const unity=async()=>{
      await page.waitForFunction(()=>__exile.view.engine==='unity'&&__exile.view.unity.frames>=5);
      await page.locator('#alderCanvas').waitFor({state:'visible'});
    };
    if(kind==='connection'){
      const change=saveData=>page.evaluate(saveData=>{
        const net=navigator.connection;
        net.effectiveType='4g';net.saveData=saveData;net.dispatchEvent(new Event('change'));
      },saveData);
      const frames=()=>page.evaluate(()=>new Promise(done=>{
        let n=16;requestAnimationFrame(function next(){if(--n)requestAnimationFrame(next);else done();});
      }));
      await use('new');await use('title','world');await page.fill('#seed','382');await use('begin');
      await page.waitForFunction(()=>__exile.playing&&__exile.w.tick>7);
      await use('panel','pause');await use('panel','options');
      const initial=await player(page);
      assert.equal(initial.engine,'three');
      await change(true);await frames();
      assert.equal(files.length,0,'Save Data still blocks the loader on a fast connection');
      const request=page.waitForRequest('**/Alder.loader.js',{timeout:5000});
      await change(false);await request;
      // Light can change before this frame paints. Do not fetch the
      // binaries on a stale quality setting when the loader arrives.
      await page.evaluate(()=>{
        document.querySelector('#panel [data-value="quality|light"]').click();
        Object.defineProperty(document,'hidden',{configurable:true,value:true});
        document.dispatchEvent(new Event('visibilitychange'));
      });
      release();
      await page.waitForFunction(()=>typeof window.createUnityInstance==='function',null,{polling:50});
      await page.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));});
      await frames();
      assert.deepEqual(files,['Alder.loader.js']);
      await change(true);await use('setting','quality|auto');await frames();
      assert.deepEqual(files,['Alder.loader.js']);
      await change(false);await unity();
      await change(true);await change(false);await frames();
      assert.equal(await page.locator('#alderCanvas').count(),1);
      const current=await player(page);
      assert.equal(current.engine,'unity');
      compare(initial,current);assert.equal(current.tick,initial.tick);
      assert.equal(await page.evaluate(()=>__exile.panel),'options');
      assert.equal(files.length,4);assert.deepEqual(errors,[]);
      console.log(engine,kind,'PASS resumed once after connection and quality recovered');
      return;
    }
    if(manual||explicit){
      await use('title','options');await use('setting','quality|high');await use('title','landing');
      await page.waitForFunction(()=>document.querySelector('#alderCanvas'));
    }else if(!late)await unity();
    if(kind==='decoded'){
      assert.equal(files.length,4);
      await use('new');await use('title','world');await use('begin');
      await page.waitForFunction(()=>__exile.playing&&__exile.w.tick>4&&__exile.view.engine==='unity');
      assert.deepEqual(errors,[]);
      console.log(engine,kind,'PASS browser-decoded files');return;
    }
    await use('new');await page.waitForTimeout(380);await image(page,'fit');
    await use('title','world');await page.fill('#seed','321');await use('begin');
    await page.locator('#hud [data-do=use]').filter({hasText:'Mara'}).waitFor();
    await use('use');await page.waitForFunction(()=>__exile.view.talking);
    if(explicit){
      release();await unity();
      assert.equal(await page.evaluate(()=>__exile.panel),'talk');
      assert.deepEqual(errors,[]);
      console.log(engine,kind,'PASS explicit Unity during speech');
      return;
    }
    if(late){
      const before=await player(page);
      assert.equal(before.engine,'three');
      release();
      await page.waitForFunction(()=>typeof window.createUnityInstance==='function');
      const after=await page.evaluate(()=>new Promise(finish=>{
        const frames=[];
        function sample(){
          frames.push(__exile.view.engine);
          if(frames.length===18)finish([...new Set(frames)]);else requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
      }));
      assert.deepEqual(after,['three'],'keep the starting renderer through speech');
      assert.deepEqual(files,['Alder.loader.js'],'a late loader cannot start the second renderer during dialogue');
      assert.equal(await page.evaluate(()=>__exile.panel),'talk');
      compare(before,await player(page));
    }else await unity();
    await page.waitForTimeout(580);await image(page,touch?'talk-phone':'talk');
    await page.locator('#panel .choices button').first().click();
    await page.waitForFunction(()=>__exile.p.story.opening==='grain');
    await use('close');
    if(late){
      await page.waitForFunction(()=>__exile.playing&&__exile.w.tick>4&&!__exile.panel);
      assert.equal((await player(page)).engine,'three','walking remains on Three');
      await use('panel','pause');
      const before=await player(page);
      await unity();
      const current=await player(page);
      compare(before,current);
      // Three may have passed the High trial before we released the loader.
      // Only manual High carries over to an unmeasured Unity player.
      const quality=await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>
        requestAnimationFrame(()=>ok(__exile.quality)))));
      if(manual)assert.equal(quality,'high','keep manual High across a renderer change');
      else assert.notEqual(quality,'high','do not inherit a different renderer’s High result');
      assert.equal(before.tick,current.tick);
      await use('close');
    }
    if(manual){
      // Unity first appeared in Pause. Keep it through both scene changes.
      await page.keyboard.press('/');await use('ride','start');
      await page.locator('#ride[data-stage=walk]').waitFor();await unity();
      await use('ride','exit');await page.locator('#ride').waitFor({state:'detached'});
      await unity();await use('close');
    }
    const selected=await player(page);
    assert.equal(selected.revision,10);
    assert.equal(selected.seed,321);
    assert.equal(selected.bag.grain,7);
    assert.equal(selected.engine,'unity');
    assert.deepEqual(files.sort(),['Alder.data.unityweb','Alder.framework.js.unityweb','Alder.loader.js','Alder.wasm.unityweb']);
    if(touch)await page.setViewportSize({width:844,height:390});
    await page.waitForFunction(()=>document.querySelector('#alderCanvas').width>=innerWidth);
    await image(page,touch?'side':'camp');
    if(kind==='late'){
      // Backgrounding between a submit and its GPU callback must not count
      // as a slow frame, even past the normal 4.5s render watchdog.
      await page.evaluate(()=>{
        const r=document.querySelector('#alderCanvas').alder;
        r.previous=r.take;r.take=()=>null;
      });
      await page.waitForTimeout(180);
      await page.evaluate(()=>{
        Object.defineProperty(document,'hidden',{configurable:true,value:true});
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await page.waitForTimeout(320);
      const hidden=await player(page);
      await page.waitForTimeout(4350);
      assert.equal((await player(page)).tick,hidden.tick);
      await page.evaluate(()=>{
        const r=document.querySelector('#alderCanvas').alder;
        r.take=r.previous;delete r.previous;
        delete document.hidden;
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await page.waitForFunction(t=>__exile.w.tick>t+3,hidden.tick);
      const resumed=await player(page);
      assert.equal(resumed.engine,'unity');
      assert.ok(resumed.frames>hidden.frames);
      compare(hidden,resumed);
      await stationary(page);
      await page.keyboard.down('d');
      try{
        await page.waitForFunction(p=>__exile.motion.lead>0&&(__exile.p.x!==p.x||__exile.p.z!==p.z),resumed);
      }finally{await page.keyboard.up('d');}
      // Five submitted ticks plus at most one partial step, walking.
      assert.ok(await page.evaluate(()=>__exile.motion.lead<=6*4.75/20+1e-8));
      const moved=await player(page);
      await page.waitForFunction(t=>__exile.w.tick>t+5&&!__exile.p.speed,moved.tick);
      await stationary(page);
    }
    await use('panel','pause');await use('panel','album');await use('field','finder');
    const paused=await player(page);
    if(kind==='late')await stationary(page);
    await use('field','shutter');
    await page.waitForFunction(()=>{
      const img=document.querySelector('.fieldView img');
      if(!img?.naturalWidth)return false;
      const c=document.createElement('canvas');c.width=50;c.height=34;
      const ctx=c.getContext('2d');ctx.drawImage(img,0,0,50,34);
      const words=new Uint32Array(ctx.getImageData(0,0,50,34).data.buffer);
      return new Set(words).size>140;
    });
    assert.equal((await player(page)).tick,paused.tick);
    await image(page,'album');
    await page.keyboard.press('Escape');
    if(await page.evaluate(()=>!!__exile.panel))await use('close');
    await page.waitForFunction(()=>!__exile.panel);
    const live=await player(page);
    await lose(page,'alderCanvas');
    await page.waitForFunction(t=>__exile.view.engine==='three'&&__exile.view.renderer?.info.render.triangles>500&&__exile.w.tick>t,live.tick);
    const three=await player(page);
    compare(live,three);
    assert.equal(three.engine,'three');
    if(manual)assert.equal(await page.evaluate(()=>__exile.quality),'high');
    if(kind==='late')await stationary(page);
    await image(page,'recovered');
    await lose(page,'scene');
    await page.waitForFunction(t=>__exile.view.atlas&&__exile.w.tick>t,three.tick);
    const map=await player(page);
    compare(three,map);
    assert.equal(map.engine,'map');
    if(kind==='late')await stationary(page);
    await use('panel','pause');await use('exit');await use('continue');
    await page.waitForFunction(t=>__exile.playing&&__exile.w.tick>t,map.tick);
    compare(map,await player(page));
    if(kind==='late')await stationary(page);
    assert.deepEqual(errors,[]);
    console.log(engine,kind,'PASS Unity, album, two losses, save and return',selected.frames);
  }catch(error){
    await image(page,'failure-'+kind);
    console.error(kind,files,errors,await page.locator('#alert').textContent().catch(()=>null));
    throw error;
  }finally{release();await page.close();}
}
try{
  for(const kind of (process.env.EXILE_RENDER_TEST||'late manual explicit mobile light blocked partial mismatch decoded independent slow connection').split(' '))await exercise(kind,kind==='light'||kind==='mobile');
}finally{await browser.close();}
