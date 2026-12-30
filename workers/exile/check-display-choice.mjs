// Run a real household through both directions without a new document,
// a new seat or a second simulation. Only loopback resources are allowed.
import assert from 'node:assert/strict';
import pw from './browsers.mjs';
const [engine='webkit',address='http://127.0.0.1:4563',renderer='three']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['127.0.0.1','localhost'].includes(hostname));
assert(['three','unity','auto','atlas','nogpu'].includes(renderer));
const browser=await pw[engine].launch();
try{
  const mobile=engine==='webkit';
  const page=await browser.newPage({viewport:mobile?{width:390,height:740}:{width:880,height:594},
    hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
  page.setDefaultTimeout(45000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin&&r.request().method()==='GET'?r.continue():r.abort());
  page.on('console',m=>{if(m.text().startsWith('Exile is using'))console.log('Fallback',m.text());});
  if(renderer==='nogpu')await page.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(name,...args){
      return name==='webgl2'?null:get.call(this,name,...args);
    };
  });
  const query=renderer==='atlas'||renderer==='nogpu'?'&atlas=1':renderer==='auto'?'':'&renderer='+renderer;
  const start=origin+'/exile/?debug=1&labRunSource=agent';
  const click=l=>mobile?l.tap():l.click();
  const button=(k,v)=>page.locator('button[data-do='+k+']'+(v?'[data-value="'+v+'"]':'')+':visible').first();
  const go=(k,v)=>click(button(k,v));
  const view=type=>page.waitForFunction(type=>{
    const v=window.__exile?.view;
    return !!v&&(type==='map'?v.atlas:type==='unity'?v.engine==='unity'&&v.unity.frames>=2:!v.atlas&&!!v.camera);
  },type);
  const state=()=>page.evaluate(()=>{
    const {w,p,control,view}=__exile;
    return {tag:view.atlas?'map':view.engine,x:p.x,z:p.z,tick:w.tick,zoom:control.zoom,yaw:control.yaw,
      following:control.followingRoad,target:control.target,canvas:document.querySelectorAll('#mapCanvas').length,
      visibleUnity:!!document.querySelector('#alderCanvas[style*="visibility: visible"]')};
  });
  const display=async id=>{
    await go('setting','display|'+id);
    await page.waitForFunction(()=>__exile.panel==='options');
    assert.equal(await page.locator('#scene').count(),1);
    assert((await page.locator('#alderCanvas').count())<=1);
    assert.equal(await page.evaluate(()=>window.sceneAtStart===document.getElementById('scene')&&
      window.worldAtStart===JSON.stringify(__exile.w)),true,'same input surface, no solo simulation changes during a switch');
    assert.equal(await page.locator('#scene').getAttribute('aria-label').then(s=>s.includes('live map')),id==='map'||renderer==='nogpu');
    console.log('choice',id,JSON.stringify(await state()));
  };
  await page.goto(start+query);
  const initialMap=renderer==='atlas'||renderer==='nogpu';
  await view(initialMap?'map':renderer);
  await go('new');await go('title','world');await go('difficulty','hearth');
  await page.locator('#seed').fill('87201');
  await go('begin');await go('use');
  await click(page.locator('#panel .choices button').first());
  await page.locator('#panel [data-do=reply]').waitFor();
  await go('close');
  await page.keyboard.press('c');
  await page.keyboard.press('Minus');
  await page.waitForFunction(()=>__exile.control.zoom>1);
  await go('panel','pause');await go('panel','options');
  await button('setting',initialMap?'display|map':'display|auto').waitFor();
  assert.equal(await button('setting',initialMap?'display|map':'display|auto').getAttribute('aria-pressed'),'true');
  await page.evaluate(()=>{
    window.sceneAtStart=document.getElementById('scene');
    window.worldAtStart=JSON.stringify(__exile.w);
  });
  if(renderer==='nogpu'){
    await display('auto');await view('map');
    assert.equal((await state()).canvas,0);
    assert.equal(await button('setting','display|auto').count(),0,'no broken 3D control');
  }else{
    const first=await state();
    const alternate=initialMap?'auto':'map',home=initialMap?'map':'auto';
    for(let i=0;i<2;i++){
      await display(alternate);
      await view(initialMap?'three':'map');
      const other=await state();
      assert.equal(other.canvas,initialMap?0:1);
      assert.equal(other.zoom,1,'per-view range');
      assert(!other.visibleUnity);
      await display(home);
      await view(initialMap?'map':renderer);
      const back=await state();
      assert.equal(back.zoom,first.zoom);
      assert(!back.following&&!back.target);
      assert.equal(back.yaw,first.yaw);
    }
    // Losing 3D while changing a setting closes the preview. A user who
    // explicitly asks for Light must not get the failing High scene again.
    if(renderer==='three'){
      await go('setting','quality|high');
      await go('previewPicture');
      await page.locator('dialog.pictureTry').waitFor();
      await page.evaluate(()=>{
        window.testLoss=document.getElementById('scene').getContext('webgl2').getExtension('WEBGL_lose_context');
        testLoss.loseContext();
      });
      await view('map');
      await page.locator('dialog.pictureTry').waitFor({state:'detached'});
      assert.equal(await button('previewPicture').count(),0);
      await page.evaluate(()=>testLoss.restoreContext());
      await go('retry3d');await view('three');
      assert.equal(await page.evaluate(()=>__exile.quality),'light');
      assert.equal(await button('setting','quality|light').getAttribute('aria-pressed'),'true');
      assert.equal(await page.evaluate(()=>document.activeElement.dataset.value),'quality|light');
      assert.doesNotMatch(await page.locator('#alert').textContent(),/live map/i);
      assert(await page.evaluate(()=>window.worldAtStart===JSON.stringify(__exile.w)));
    }
    if(!initialMap)await display('map');
    if(renderer==='three'&&engine==='webkit'){
      // A dormant context may be lost while the player uses the map.
      await page.evaluate(()=>{
        const gl=document.getElementById('scene').getContext('webgl2');
        window.testLoss=gl.getExtension('WEBGL_lose_context');
        testLoss.loseContext();
      });
      await page.waitForFunction(()=>document.getElementById('scene').getContext('webgl2').isContextLost());
      await go('setting','display|auto');await view('map');
      assert.match(await page.evaluate(()=>document.activeElement.dataset.value),/^mapScale\|/);
      await page.evaluate(()=>testLoss.restoreContext());
      await go('retry3d');await view('three');
      await display('map');
    }
  }
  await go('close');
  await page.waitForFunction(()=>!__exile.panel);
  const old=await state();
  await page.keyboard.down('s');
  try{await page.waitForFunction(q=>Math.hypot(__exile.p.x-q.x,__exile.p.z-q.z)>1,old);}
  finally{await page.keyboard.up('s');}
  assert.equal(await page.evaluate(()=>performance.getEntriesByType('navigation').length),1);
  if(renderer!=='nogpu'){
    // A normal reload respects the device choice. Direct URLs still win.
    await page.goto(start);await view('map');
    await page.goto(start+'&renderer=three');await view('three');
    await page.goto(start+'&atlas=1');await view('map');
  }
  assert.deepEqual(errors,[]);
  console.log('PASS',engine,renderer);
}finally{await browser.close();}
