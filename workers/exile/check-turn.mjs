// Turn to a rear attacker using only the keyboard in both field views.
// Use a loopback server rooted at experiments. No room or external requests.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';

const pw=createRequire(resolve(process.env.PLAYWRIGHT||resolve(import.meta.dirname,'../../lab'),'package.json'))('playwright');
const [engine='chromium',address='http://127.0.0.1:4692']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['localhost','127.0.0.1'].includes(hostname));
assert(['chromium','webkit'].includes(engine));
const browser=await pw[engine].launch(engine==='chromium'?{channel:'chromium',args:['--enable-gpu','--enable-webgl']}:{});
try{
  for(const atlas of [true,false]){
    const page=await browser.newPage({viewport:{width:1084,height:676}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.fulfill({status:204}));
    await page.goto(origin+'/exile/?debug=1&fixture=1&labRunSource=agent&'+(atlas?'atlas=1&touch=1':'renderer=three'));
    const click=(id,v)=>page.locator('[data-do="'+id+'"]'+(v?'[data-value="'+v+'"]':'')).filter({visible:true}).first().click();
    await click('new');await click('title','world');await click('difficulty','road');
    await page.locator('#seed').fill('42');await click('begin');
    await page.waitForFunction(()=>window.__exile?.playing);
    if(!atlas){
      const hints=page.locator('#actions .tips:visible');
      await hints.waitFor();
      const keys=await hints.locator('kbd').allTextContents();
      assert(keys.includes(',')&&keys.includes('.'),'show both turn keys on arrival');
    }
    // As in check-feel, freeze one foe on open ground so its AI cannot
    // turn a failed acquisition into a passing test by walking into view.
    const wolf=await page.evaluate(async()=>{
      const {w,p,view,control}=window.__exile;
      const {spawnFoe}=await import('/exile/frontier/combat.js');
      Object.assign(p,{x:-118,z:63,yaw:0});
      w.enemies=[];
      const e=spawnFoe(w,'wolf',p.x,p.z+3);
      e.since=w.tick;e.until=w.tick+4000;
      view.reset();control.align(0);
      return e.id;
    });
    const fourTicks=async()=>page.waitForFunction(t=>window.__exile.w.tick>=t,await page.evaluate(()=>window.__exile.w.tick+4));
    await fourTicks();
    assert.equal(await page.evaluate(()=>!!window.__exile.view.atlas),atlas);
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(()=>window.__exile.control.target),null);
    const refusal=await page.locator('#alert').textContent();
    if(atlas)assert.match(refusal,/wolf.*Turn/i);
    assert.match(refusal,/Hold comma or period/);
    await page.keyboard.down('.');
    await page.waitForFunction(()=>Math.abs(window.__exile.control.yaw)>2.8,null,{timeout:4000});
    await page.keyboard.up('.');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(()=>window.__exile.control.target),wolf);
    await page.keyboard.down('k');
    await page.waitForFunction(()=>{const {p}=window.__exile;return p.block&&Math.cos(p.yaw)<-.98;});
    if(atlas){
      await page.setViewportSize({width:568,height:320});
      await page.evaluate(()=>document.documentElement.style.setProperty('--text','1.18'));
    }
    // Hold the same wind-up and vary only the remaining stamina. Guard
    // direction alone cannot turn an unaffordable block green.
    await page.evaluate(()=>{
      const {w,p}=window.__exile;
      p.stamina=4;
      w.enemies[0].attack={target:p.id,at:w.tick+100,damage:10,yaw:0};
    });
    // Stamina recovers between automation calls. Capture the first visible
    // warning and both bounds in the same rendered frame.
    const weak=await (await page.waitForFunction(()=>{
      const cue=document.querySelector('#instrument .threat:not(.covered)');
      if(!cue?.textContent.includes('Low stamina')||!cue.checkVisibility({visibilityProperty:true}))return;
      const eat=document.querySelector('#touchButtons [data-value=food]');
      const r=cue.getBoundingClientRect(),b=eat?.getBoundingClientRect();
      return {label:cue.getAttribute('aria-label'),height:r.height,bottom:r.bottom,
        foodHeight:b?.height,foodTop:b?.top};
    },null,{timeout:3000})).jsonValue();
    assert.ok(weak.height>0);
    assert.match(weak.label,/Guard raised. Low stamina/);
    if(atlas)assert.ok(weak.foodHeight>0&&weak.bottom<=weak.foodTop,'Low stamina must stay above the touch controls.');
    await page.evaluate(()=>{window.__exile.p.stamina=80;});
    await page.locator('#instrument .threat.covered').filter({hasText:'Guard'}).waitFor({timeout:3000});
    await page.evaluate(()=>{window.__exile.w.enemies[0].attack=null;});
    await page.keyboard.up('k');
    assert.deepEqual(await page.evaluate(()=>{const {p}=window.__exile;return [p.x,p.z];}),[-118,63]);

    // A manual turn releases lock. Opening a panel clears held intent.
    await page.keyboard.down(',');
    await page.waitForFunction(()=>!window.__exile.control.target);
    await page.keyboard.press('m');
    await page.waitForFunction(()=>window.__exile.panel==='map');
    const yaw=await page.evaluate(()=>window.__exile.control.yaw);
    await page.keyboard.press('.');
    assert.equal(await page.evaluate(()=>window.__exile.control.yaw),yaw);
    await page.keyboard.press('Escape');
    await fourTicks();
    assert.equal(await page.evaluate(()=>window.__exile.control.yaw),yaw);
    await page.keyboard.up(',');
    await page.keyboard.down('.');
    await page.waitForFunction(yaw=>window.__exile.control.yaw!==yaw,yaw);
    const stopped=await page.evaluate(()=>{
      window.dispatchEvent(new Event('blur'));
      return window.__exile.control.yaw;
    });
    const paused=await page.evaluate(()=>({tick:__exile.w.tick,panel:__exile.panel}));
    assert.equal(paused.panel,'pause','a visible window losing focus must stop the solo clock');
    await page.waitForTimeout(420);
    assert.equal(await page.evaluate(()=>window.__exile.w.tick),paused.tick);
    assert.equal(await page.evaluate(()=>window.__exile.control.yaw),stopped);
    await page.keyboard.up('.');
    await page.keyboard.press('Escape');
    await fourTicks();
    assert.equal(await page.evaluate(()=>window.__exile.control.yaw),stopped);
    assert.deepEqual(errors,[]);
    console.log(engine,atlas?'atlas':'three','rear wolf acquired in place, low and sufficient stamina distinguished');
    await page.close();
  }
}finally{await browser.close();}
