// Open a real household. Wait for the day-one wagon, catch it from camp,
// let an offer expire, then send a single item. No position or clock edits.
import pw from './browsers.mjs';
import assert from 'node:assert/strict';
const [engine='chromium',url='http://127.0.0.1:4563',view='map',device='touch']=process.argv.slice(2);
const {hostname,origin}=new URL(url);
assert(['localhost','127.0.0.1'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
assert(['map','three','unity'].includes(view));
const browser=await pw[engine].launch(engine==='chromium'?{channel:'chromium'}:{});
const touch=device==='touch',shots=process.env.SHOTS;
try{
  const page=await browser.newPage({viewport:touch?{width:360,height:680}:{width:1280,height:720},
    hasTouch:touch,isMobile:touch&&engine!=='firefox',serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,140));});
  page.setDefaultTimeout(11000);
  const shot=name=>shots&&page.screenshot({path:shots+'/'+engine+'-'+view+'-'+device+'-'+name+'.png'});
  const press=b=>touch?b.tap():b.click();
  const button=id=>page.locator('button[data-do="'+id+'"]:visible').first();
  const use=button('use'),order=button('sendWagon');
  const state=()=>page.evaluate(async()=>{
    const {w,p,panel,view,choices}=window.__exile;
    const {caravanAt}=await import('/exile/frontier/economy.js');
    const pos=caravanAt(w);
    return {t:w.tick,panel,view:view?.atlas?'map':view?.engine==='unity'?'unity':'three',
      x:p.x,z:p.z,wool:p.bag.wool,purse:p.bag.coin,sent:w.caravan.consignments,
      distance:Math.hypot(pos.x-p.x,pos.z-p.z),picks:choices.map(c=>c.label)};
  });
  async function pick(pattern){
    for(let i=0;i<8;i++){
      if(pattern.test((await use.innerText()).replace(/\s+/g,' ')))return;
      if(touch)await press(button('cycle'));else await page.keyboard.press('q');
    }
    throw new Error('No action '+pattern);
  }
  const act=()=>touch?press(use):page.keyboard.press('e');
  await page.route(/^https?:/,r=>new URL(r.request().url()).origin===origin&&r.request().method()==='GET'?r.continue():r.abort());
  await page.goto(origin+'/exile/?debug=1&labRunSource=agent&'+(view==='map'?'atlas=1':'renderer='+view)+(touch?'&touch=1':''));
  try{
    await press(button('new'));
    await press(page.locator('[data-do=title][data-value=world]'));
    await page.fill('#seed','87201');await press(button('begin'));
    await use.filter({hasText:'Talk to Mara'}).waitFor({timeout:45000});
    await page.waitForFunction(()=>__exile.choices.some(c=>c.kind==='catchWagon'),null,{timeout:85000});
    await pick(/Catch wagon/);
    const before=await state();
    console.log(engine,view,device,'hail',JSON.stringify(before));
    assert.equal(before.view,view);
    assert.ok(before.distance>8&&before.distance<=20);
    await shot('catch');await act();
    await order.waitFor();
    const caught=await state();console.log('met',JSON.stringify(caught));
    assert.ok(caught.distance<=5&&caught.t>before.t);
    assert.ok(Math.hypot(before.x-caught.x,before.z-caught.z)>1);
    assert.equal(caught.wool,before.wool);
    assert.equal(caught.purse,before.purse);
    const panel=page.locator('#panel');
    const offer=(await panel.innerText()).replace(/\s+/g,' ');console.log('offer',offer.replaceAll('\n',' '));
    assert.match(offer,/Offer · \d+s/);
    assert.match(offer,/World paused/);
    assert.match(offer,/Send 1 wool/i);
    assert.match(offer,/1 in pack/);
    const rate=Number(offer.match(/(\d+) crowns on delivery/)[1]);
    assert.equal(rate,12);
    assert.match(offer,/checked lashings/);
    if(view!=='map')await page.waitForFunction(()=>__exile.view.talking);
    await page.waitForTimeout(350);
    await shot('quote');
    if(view!=='map'){
      const together=button('walkAlong');
      assert.equal((await state()).t,caught.t,'solo does not advance just for reading');
      await press(together);
      assert.equal(await together.getAttribute('aria-pressed'),'true');
      const began=performance.now();
      await page.waitForFunction(t=>__exile.w.tick>=t+20,caught.t);
      const walking=await state();
      assert.ok(performance.now()-began>1500,'half speed while reading');
      assert.ok(walking.distance<5&&Math.hypot(walking.x-caught.x,walking.z-caught.z)>.2);
      assert.equal(walking.wool,before.wool);
      assert.deepEqual(walking.sent,[]);
      await press(together);
      assert.equal(await together.getAttribute('aria-pressed'),'false');
      await page.waitForTimeout(350);
      const held=await state();
      await page.waitForTimeout(300);
      assert.equal((await state()).t,held.t,'stop walking pauses again');
    }
    assert.ok(await order.evaluate(b=>{const r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}));
    if(view==='map'){
      await panel.waitFor({state:'hidden',timeout:27000});
      assert.equal((await state()).wool,before.wool);
      assert.deepEqual((await state()).sent,[]);
      await shot('expired');
    }else await press(panel.locator('.wagonOffer button[data-do=close]'));
    await pick(/Wagon · Wool/i);
    await act();await order.waitFor();
    await press(order);
    await panel.waitFor({state:'hidden'});
    await page.waitForFunction(()=>__exile.w.caravan.consignments.length>0);
    const end=await state();console.log('sent',JSON.stringify(end));
    assert.equal(end.purse,before.purse);
    assert.equal(end.wool,before.wool-1);
    assert.equal(end.sent.length,1);
    assert.equal(end.sent[0].price,rate);
    await page.locator('#alert').filter({hasText:'crowns on delivery'}).waitFor();
    await shot('sent');assert.deepEqual(errors,[]);
  }catch(error){
    console.log('last',JSON.stringify(await state().catch(()=>null)));
    await shot('failure');throw error;
  }
}finally{await browser.close();}
