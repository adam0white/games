// Use the real title, including a quick Start before its first full-rate sample.
// Run against a local checkout. Frame delays affect the client, never the world.
import pw from './browsers.mjs';
import assert from 'node:assert/strict';
const [engine='chromium',address='http://127.0.0.1:4563',...modes]=process.argv.slice(2);
const {origin:url,hostname}=new URL(address);
assert(['127.0.0.1','localhost'].includes(hostname));
assert(['chromium','webkit'].includes(engine));
if(!modes.length)modes.push('fast','slow','cold','crawl','stalled','late','overrun','reduced','hidden','suspended','manual','chat','recover','stride',...(engine==='chromium'?['unity']:[]));

const browser=await pw[engine].launch(engine==='chromium'?{channel:'chromium',args:['--enable-gpu','--enable-webgl']}:{});
try{for(const mode of modes){
 const errors=[];
 const phone=mode==='manual'||mode==='hidden';
 const p=await browser.newPage({viewport:phone?{width:360,height:740}:{width:950,height:650},hasTouch:phone,isMobile:phone,deviceScaleFactor:phone?2:1,serviceWorkers:'block'});
 p.setDefaultTimeout(22000);
 p.on('pageerror',err=>errors.push(err.message));
 p.on('console',m=>{if(/(invalid operation|missing shader|WebGL: INVALID|GL_INVALID|Uncaught|exception:)/i.test(m.text()))errors.push(m.text().slice(0,110))});
 await p.route(/^https?:/,r=>r.request().url().startsWith(url+'/')&&r.request().method()==='GET'?r.continue():r.fulfill({status:204}));
 await p.addInitScript(mode=>{
  if(mode==='reduced')localStorage.setItem('exile:set:motion','reduced');
  if(mode==='manual')localStorage.setItem('exile:set:scale','1.18');
  const raf=window.requestAnimationFrame.bind(window);
  if(mode==='slow')window.requestAnimationFrame=f=>setTimeout(()=>raf(f),80);
  if(mode==='cold')window.requestAnimationFrame=f=>setTimeout(()=>raf(f),310);
  if(mode==='chat'||mode==='stalled'||mode==='late'||mode==='overrun'||mode==='crawl'||mode==='recover'||mode==='stride'){
    Object.defineProperty(navigator,'hardwareConcurrency',{configurable:true,value:4});
    window.requestAnimationFrame=f=>window.hold?setTimeout(()=>raf(f),window.hold):raf(f);
  }
  const log=window.log=[];
  let start,last,previous=0;
  raf(function watch(now){
   raf(watch);
   if(!window.__exile)return;
   const {quality,view,detail,playing,scale}=__exile;
   start??=now;
   const frame=view.unity?.active?view.unity.frames:view.renderer?.info.render.frame;
   const row=[view.engine,quality,scale,detail,playing].join(' ');
   if(last!==row){
    log.push([Math.round(now-start),row,frame-previous]);last=row;previous=frame;
   }
  });
 },mode);
 const state=()=>p.evaluate(()=>({log:window.log,label:document.querySelector('.edition')?.innerText,width:document.querySelector('#scene').width,shadow:__exile?.view.renderer?.shadowMap.enabled,engine:__exile.view.engine,playing:__exile.playing,detail:__exile.detail}));
 const click=async(id,value)=>p.locator('button[data-do="'+id+'"]'+(value?'[data-value="'+value+'"]':'')).filter({visible:true}).first().click();
 try{
  const renderer=mode==='unity'?'unity':mode==='chat'||mode==='stride'?'auto':'three';
  await p.goto(url+'/exile/?debug=1&fixture=1&labRunSource=agent&renderer='+renderer+(mode==='cold'?'&lesson=ride':''));
  await p.waitForFunction(()=>window.__exile?.ready,null,{polling:50});
  if(mode==='cold'){
   // No fast refreshes before Start. The link starts the ride on its own.
   const result=await state();
   console.log(mode,JSON.stringify(result));
   assert.match(result.detail,/Light 65%/);
   assert(result.log.some(([n,s])=>n>=1700&&s.includes('Checking')));
   assert(await p.locator('#opening').isHidden());
  }else if(mode==='suspended'){
   // Hide the tab after a quick Start through the entire failsafe. The
   // world must stay closed. Only visible frames may set the detail.
   await p.evaluate(()=>{
    for(const selector of ['[data-do=new]','[data-do=title][data-value=world]','[data-do=begin]'])document.querySelector(selector).click();
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    document.dispatchEvent(new Event('visibilitychange'));
   });
   await p.waitForTimeout(3700);
   assert.equal((await state()).playing,false);
   const resumed=await p.evaluate(()=>{
    const opening=document.querySelector('#opening'),start=performance.now();
    const observe=new MutationObserver(records=>{
      if(!records.some(entry=>entry.oldValue!==null))return;
      window.pictureReady=performance.now()-start;
      observe.disconnect();
    });
    observe.observe(opening,{attributeFilter:['inert'],attributeOldValue:true});
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
    return start;
   });
   await p.waitForFunction(()=>__exile.playing,null,{polling:50});
   const [elapsed,picture]=await p.evaluate(at=>[performance.now()-at,window.pictureReady],resumed);
   const result=await state();
   console.log(mode,Math.round(picture),'ms picture +',Math.round(elapsed-picture),'ms household ·',Math.round(elapsed),'ms after return ·',result.detail);
   assert(picture>=2650&&picture<=elapsed,'Start must sample the visible title before opening the household');
   assert(elapsed>=2750&&elapsed<4450,'Start needs a fresh visible sample after a suspended tab. Got '+elapsed);
   assert.match(result.detail,/%/);
  }else if(mode==='stalled'||mode==='late'||mode==='overrun'||mode==='chat'||mode==='crawl'||mode==='recover'||mode==='stride'){
   const delay=mode==='late'?450:mode==='overrun'?980:0;
   const at=await p.evaluate(({mode,delay})=>{
    if(mode==='stalled'||delay)window.hold=7000;
    // A missing animation callback alone says nothing about the GPU.
    // Delay the Start timer as well in both foreground overrun cases.
    const timer=window.setTimeout;
    if(delay)window.setTimeout=(f,ms,...args)=>timer(f,ms===3300?ms+delay:ms,...args);
    if(mode==='crawl')window.hold=225;
    document.querySelector('[data-do=new]').click();
    document.querySelector('[data-do=title][data-value=world]').click();
    document.querySelector('#seed').value='87201';
    document.querySelector('[data-do=begin]').click();
    window.setTimeout=timer;
    return performance.now();
   },{mode,delay});
   await p.waitForFunction(()=>__exile.playing,null,{polling:50});
   const elapsed=await p.evaluate(at=>performance.now()-at,at);
   assert(elapsed-delay<4450,'A hidden or stalled display cannot leave Start blocked');
   if(mode==='crawl'){
    // Four visible frames a second must not look like a fast display or
    // a loader with no frames. Judge the setting at admission, before play.
    await p.waitForFunction(()=>window.log.at(-1)?.[1].endsWith('true')&&
      document.querySelector('#scene').width===Math.floor(950*.65),null,{polling:25,timeout:2400});
    const entry=await state();
    console.log(mode,Math.round(elapsed),JSON.stringify(entry));
    assert.match(entry.log.find(([,row])=>row.endsWith('true'))[1],/Light 65%/);
    assert.match(entry.detail,/Light 65%/);
    assert.equal(entry.width,617);
   }else if(mode==='stride'){
    // Auto can give up on 3D while the player is already moving. Never
    // require another keydown to continue or a second keyup to stop.
    await p.waitForFunction(()=>__exile.view.engine==='three');
    const here=()=>p.evaluate(()=>[__exile.w.tick,__exile.p.x,__exile.p.z]);
    const ticks=n=>p.waitForFunction(n=>__exile.w.tick>=n,n,{polling:40});
    await p.keyboard.down('d');
    await p.evaluate(()=>window.hold=135);
    await p.waitForFunction(()=>__exile.view.atlas,null,{polling:40});
    await p.evaluate(()=>window.hold=0);
    const map=await here();
    await ticks(map[0]+5);
    const start=await here();
    await ticks(start[0]+6);
    const end=await here();
    await p.keyboard.up('d');
    await ticks(end[0]+6);
    const stop=await here();
    await ticks(stop[0]+5);
    const rest=await here();
    console.log(mode,{map,start,end,stop,rest});
    assert(Math.hypot(end[1]-start[1],end[2]-start[2])>.6,'Auto dropped held movement');
    assert.deepEqual(rest.slice(1),stop.slice(1),'movement continued after release');
    await click('panel','pause');await click('panel','options');
    await click('retry3d');
    assert.equal(await p.evaluate(()=>__exile.quality),'light');
    assert.equal(await p.evaluate(()=>__exile.scale),.8);
    await click('setting','quality|high');
    await click('setting','quality|auto');
    assert.equal(await p.evaluate(()=>__exile.scale),1,'explicit Auto is still capped by the last retry');
   }else if(mode==='recover'){
    const first=await state();
    assert.equal(first.engine,'three');
    assert.equal(await p.evaluate(()=>__exile.scale),1);
    await p.evaluate(()=>window.hold=75);
    await p.waitForFunction(()=>__exile.scale<1,null,{polling:50,timeout:8000});
    const scale=await p.evaluate(()=>{window.hold=0;return __exile.scale;});
    await p.waitForTimeout(3900);
    assert((await p.evaluate(()=>__exile.scale))<=scale,'slow frames should not cause a bounce');
    await p.waitForFunction(scale=>__exile.scale>scale,scale,{polling:100,timeout:16000});
    console.log(mode,scale,'→',(await state()).detail);
   }else if(mode==='chat'){
    await click('use');await p.waitForFunction(()=>__exile.panel==='talk');
    const first=await state();
    await p.evaluate(()=>window.hold=160);await p.waitForTimeout(3200);
    const end=await state();
    assert.equal(end.detail,first.detail);assert.equal(end.engine,'three');
    console.log(mode,JSON.stringify({elapsed,first,end}));
   }else{
    const result=await state();
    assert.match(result.detail,delay?/Light 65%/:/Light 100%/);console.log(mode,JSON.stringify({elapsed,result}));
   }
  }else if(mode==='fast'||mode==='slow'){
   await p.evaluate(()=>{
    for(const selector of ['[data-do=new]','[data-do=title][data-value=world]','[data-do=begin]']) document.querySelector(selector).click();
   });
   await p.waitForFunction(()=>__exile.playing&&window.log.at(-1)[1].endsWith('true'));
   const result=await state();
   console.log(mode,JSON.stringify(result));
   assert.match(result.detail,/%/);
   assert(result.log.find(r=>r[1].endsWith('true'))[0]>=1700);
   const first=result.log.find(r=>r[1].endsWith('true'));
   assert.match(first[1],/% true|% .*true/,'Detail must be ready on the first playable frame');
   if(mode==='slow'){
    assert((await p.evaluate(()=>__exile.scale))<1);
    assert.match(first[1],/ (0\.[0-9]+) Auto/);
   }
  }else{
   await click('title','options');
   if(mode==='manual'){
    await click('setting','quality|high');await click('setting','resolution|down');await click('setting','resolution|down');await click('setting','dynamic|0');await click('setting','distant|0');
    await p.waitForTimeout(1600);
    let result=await state();
    console.log(mode,JSON.stringify(result));
    assert.equal(result.shadow,false);
    assert.equal(result.width,Math.floor(360*2*.9));
    const manualRows=await p.locator('.finePicture .pair').evaluateAll(rows=>rows.map(r=>{
      const a=r.querySelector('b').getBoundingClientRect();
      const buttons=[...r.querySelectorAll('button')].map(b=>b.getBoundingClientRect());
      return {sameLine:buttons.every(b=>b.bottom>a.top&&b.top<a.bottom),size:Math.min(...buttons.flatMap(b=>[b.width,b.height]))};
    }));
    assert.equal(manualRows.length,3);
    assert(manualRows.every(r=>r.sameLine&&r.size>=44),JSON.stringify(manualRows));
    const visible=await p.evaluate(()=>{
      const sheet=document.getElementById('openingBody').getBoundingClientRect();
      return sheet.top/innerHeight;
    });
    assert(visible>.23&&visible<.5,'Keep the valley above the Picture controls');
    await p.waitForFunction(()=>__exile.view.camera.view?.offsetY>innerHeight*.25);
    await click('previewPicture');
    const sheet=p.getByRole('dialog',{name:'Picture preview'});
    const aspect=sheet.getByRole('combobox');
    await p.waitForFunction(()=>!__exile.view.camera.view?.enabled);
    assert(await sheet.getByRole('button',{name:'Options'}).evaluate(b=>b===document.activeElement),
      'Preview opens without activating the native picker');
    const copper=sheet.getByRole('button',{name:'Copper sky'});
    await copper.tap();
    assert.equal(await copper.getAttribute('aria-pressed'),'true','the first tap changes the lighting');
    await sheet.getByRole('button',{name:'River light'}).tap();
    await aspect.selectOption('resolution');
    await sheet.getByRole('button',{name:'Raise resolution'}).click();
    await p.waitForFunction(()=>__exile.scale===.95&&document.querySelector('#scene').width===684);
    assert.equal(await sheet.locator('.cap').innerText(),'95%');
    await sheet.getByRole('button',{name:'Lower resolution'}).click();
    await aspect.selectOption('quality');
    await sheet.getByRole('button',{name:'Light'}).click();
    assert.equal(await aspect.locator('option').count(),3);
    await sheet.getByRole('button',{name:'High'}).click();
    assert.equal(await aspect.locator('option').count(),5);
    await p.keyboard.press('Escape');
    await sheet.waitFor({state:'detached'});
    await p.waitForFunction(()=>document.activeElement?.dataset.do==='previewPicture');
    assert.equal(await p.evaluate(()=>__exile.scale),.9);
    if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/manual-'+engine+'.png'});
    assert.ok(await p.evaluate(()=>document.querySelector('#openingBody').scrollWidth<=document.querySelector('#openingBody').clientWidth));
    await p.setViewportSize({width:740,height:360});
    await p.waitForFunction(()=>__exile.view.camera.view?.offsetX<0);
    assert(await p.evaluate(()=>document.getElementById('openingBody').getBoundingClientRect().right<innerWidth*.72));
    await p.setViewportSize({width:360,height:740});
    await click('setting','quality|auto');
    await p.waitForFunction(()=>__exile.detail.includes('%'));
    assert.equal(await p.locator('[data-value="resolution|up"]').count(),0);
    await click('setting','quality|full');
    assert.equal(await p.locator('[data-value="distant|0"]').getAttribute('aria-pressed'),'true');
    assert.equal(await p.evaluate(()=>__exile.scale),.9);
    await click('setting','quality|light');await click('setting','resolution|up');
    assert.equal(await p.evaluate(()=>__exile.scale),.95);
    await p.reload();await p.waitForFunction(()=>window.__exile?.ready);
    assert.equal(await p.evaluate(()=>__exile.scale),.95);
    assert.equal(await p.evaluate(()=>__exile.quality),'light');
   }else{
    if(mode==='hidden'){
     await p.waitForFunction(()=>__exile.detail.includes('Checking'));
     await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));});
     await p.waitForTimeout(2500);
     await p.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));});
     await p.waitForTimeout(950);
     assert.match((await state()).detail,/Warming/);
    }
    await p.waitForFunction(()=>__exile.detail.includes('%'));
    if(mode==='unity')await p.waitForFunction(()=>__exile.view.engine==='unity');
    const result=await state();console.log(mode,JSON.stringify(result));
    assert.equal(result.engine,renderer);
    assert.equal(result.playing,false);
    assert.ok(result.log.some(([n,s])=>s.includes('Checking')&&n>=1700));
   }
  }
  assert.deepEqual(errors,[]);
 }catch(e){console.log('FAIL',mode,errors,await state().catch(()=>null),e);process.exitCode=1}
 finally{await p.close()}
}}finally{await browser.close();}
