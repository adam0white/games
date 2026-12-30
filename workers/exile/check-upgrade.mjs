// Normal party controls in a single, disposable browser profile. No
// credential or party link leaves the page. Each restart retains SQLite.
import { chromium } from './browsers.mjs';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { wireVersion } from '../../experiments/exile/frontier/protocol.js';

export async function upgrade(origin,restart,prior=10) {
  assert.equal(new URL(origin).hostname,'127.0.0.1');
  const browser=await chromium.launch();
  const errors=[];
  const play=origin+'/exile/?atlas=1&debug=1&labRunSource=agent';
  const press=(p,id,v)=>p.locator('button[data-do="'+id+'"]'+(v?'[data-value="'+v+'"]':'')).filter({visible:true}).first().click();
  const ready=page=>page.waitForFunction(()=>window.__exile?.playing&&__exile.ready&&__exile.p.online);
  const state=page=>page.evaluate(()=>{
    const {w,p}=__exile;
    return {tick:w.tick,seed:w.seed,opening:p.story.opening,coin:p.bag.coin,grain:p.bag.grain,
      lived:w.lived===1,skills:!!p.training,trail:p.training?.skills.trail,
      hf:w.hf??null,practice:p.lastPractice??null,rules:w.rules??null,dayLength:w.dayLength};
  });
  // A 2.1 rehearsal starts without traveller clocks. Its fallback is 2.2.
  const checkEarlier=(data,lived)=>{
    assert.equal(data.lived,lived);assert.equal(data.skills,lived);
    if(lived)assert(data.trail.minutes>0);
    assert.equal(data.rules,null);
    if(prior===12){
      assert.equal(data.dayLength,12000);
      assert.equal(data.hf,'5.2.0');assert(data.practice.trail>0);
    }else{
      assert.equal(data.dayLength,6000);
      assert.equal(data.hf,null);assert.equal(data.practice,null);
    }
  };
  const mismatch=async revision=>{
    for(const op of ['new','enter','resume']){
      const r=await fetch(origin+'/exile-api/'+op,{method:'POST',body:JSON.stringify({revision}),
        headers:{Origin:origin,'Content-Type':'application/json'},signal:AbortSignal.timeout(8000)});
      assert.equal(r.status,409);
      assert.match((await r.json()).error,/Reload/);
      assert.ok(!r.headers.has('set-cookie'));
    }
  };
  try{
    const context=await browser.newContext({viewport:{width:936,height:640},serviceWorkers:'block'});
    await context.route(/^https?:/,r=>r.request().url().startsWith(origin+'/')?r.continue():r.fulfill({status:204}));
    const open=async()=>{
      const page=await context.newPage();
      page.setDefaultTimeout(24000);
      page.on('pageerror',e=>errors.push(e.name));
      await page.goto(play);await press(page,'title','party');
      return page;
    };
    const make=async(page,seed)=>{
      await press(page,'host');await press(page,'title','world');
      await page.locator('#seed').fill(String(seed));await press(page,'begin');
      await page.locator('#panel[data-page=party]:visible').waitFor();
      await ready(page);await press(page,'close');
      await press(page,'use');await page.locator('#panel[data-page=talk]:visible').waitFor();
      await page.locator('.choices button').first().click();
      await page.locator('[data-do=reply]').waitFor();await press(page,'close');
      if((await state(page)).lived){
        // Earn a non-default practice record before cutting over. Let
        // the host close the movement window after the traveller stops.
        await page.keyboard.down('s');
        try{await page.waitForTimeout(2100);}finally{await page.keyboard.up('s');}
        await page.waitForFunction(()=>__exile.p.training.skills.trail?.minutes>0&&__exile.p.speed===0);
      }
      const data=await state(page);
      assert.equal(data.seed,seed);assert.equal(data.opening,'grain');
      return data;
    };
    const hide=(page,hidden)=>page.evaluate(hidden=>{
      Object.defineProperty(document,'hidden',{configurable:true,value:hidden});
      document.dispatchEvent(new Event('visibilitychange'));
    },hidden);
    const resume=async(expected,older)=>{
      const page=await open();await press(page,'resume');await ready(page);
      let result=await state(page);
      assert.deepEqual({...result,tick:0},{...expected,tick:0});
      assert.ok(result.tick>=expected.tick&&result.tick-expected.tick<40,'an empty valley should stay paused');
      if(older){
        // The old tab missed the update while asleep. Its automatic reconnect
        // must stop at the reload notice, leaving the newer socket alive.
        await hide(older,false);
        if(prior===12)await older.getByRole('button',{name:'Reload Exile',exact:true}).waitFor();
        else await older.locator('#alert').filter({hasText:'Reload Exile'}).waitFor();
        await older.close();
        const tick=await page.evaluate(()=>__exile.w?.tick);
        await page.waitForFunction(t=>!__exile.playing||__exile.w.tick>t,tick);
        assert(await page.evaluate(()=>__exile.playing&&__exile.ready),'old tab replaced the current connection');
        result=await state(page);
      }
      await page.close();await delay(800);
      return result;
    };
    await mismatch(prior===wireVersion?10:wireVersion);
    const page=await open(),old=await make(page,87201);
    checkEarlier(old,prior>=11);
    if(prior>=11)await hide(page,true);
    else await page.close();
    await delay(950);
    await restart();
    await mismatch(prior===wireVersion?10:prior);
    const updated=await resume(old,prior>=11?page:null);
    // A pre-upgrade room must retain its original clock and header
    // after being served and saved by the new code.
    await restart(false);
    const former=await resume(updated);
    await restart();
    await resume(former);
    const other=await open(),modern=await make(other,31379);
    assert.equal(modern.lived,true);assert.equal(modern.skills,true);
    assert(modern.trail.minutes>0);
    assert.equal(modern.hf,'5.3.1');assert(modern.practice.trail>0);
    assert.equal(modern.rules,24);assert.equal(modern.dayLength,12000);
    await other.close();await delay(950);
    await restart();
    const saved=await resume(modern);
    // Even the 2.3 Worker with the same HF cannot decode a 2.4 header. The browser
    // stays at the title. A subsequent compatible restart must recover
    // the same seat, opening, inventory, private training and clock.
    await restart(false);
    const older=await open();
    const [refusal]=await Promise.all([
      older.waitForResponse(r=>r.url()===origin+'/exile-api/resume'&&r.request().method()==='POST'),
      press(older,'resume')
    ]);
    assert.equal(refusal.status(),500);
    assert.equal(await refusal.headerValue('set-cookie'),null);
    await older.waitForFunction(()=>!document.getElementById('opening').inert&&!__exile.playing);
    await older.getByText('The party service is unavailable.',{exact:true}).first().waitFor();
    await older.close();
    await restart('fallback');
    await resume(saved);
    // The compatible Worker can pause adoption while keeping existing rooms.
    // Create on 2.3 rules for wire 12 and on 2.2 rules for older rehearsals.
    const last=await open(),fallback=await make(last,93126);
    checkEarlier(fallback,true);
    await last.close();await delay(950);
    if(prior>=11){
      await restart(false);
      await resume(fallback);
    }
    await restart();
    await resume(fallback);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
}
