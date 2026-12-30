// Follow in-panel links on a real solo household. Back restores a selection,
// even when the goods and money changed elsewhere. The current object wins.
import assert from 'node:assert/strict';
import pw from './browsers.mjs';
const [engine='chromium',address='http://127.0.0.1:4563']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['localhost','127.0.0.1'].includes(hostname));
const browser=await pw[engine].launch();
try{
  const page=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,isMobile:engine!=='firefox',serviceWorkers:'block'});
  const errors=[];
  page.setDefaultTimeout(8800);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route(/^https?:/,r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?r.continue():r.fulfill({status:204}));
  await page.addInitScript(()=>localStorage.setItem('exile:set:scale','1.18'));
  const host=page.locator('#panel:visible');
  const snap=async name=>{if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+name+'.png'});};
  const hit=async (id,value)=>page.locator('[data-do="'+id+'"]'+(value?'[data-value="'+value+'"]':'')+':visible').first().tap();
  const shown=name=>page.locator('#panel[data-page='+name+']:visible').waitFor();
  const back=host.locator('.folioStatus [data-do=backPanel]');
  const record=()=>page.evaluate(()=>[__exile.w.tick,__exile.p.bag.grain,__exile.p.bag.coin]);
  const fit=async()=>{
    const bounds=await host.locator('.folioStatus').evaluate(h=>{
      const buttons=Array.from(h.querySelectorAll('button'));
      return {wide:h.scrollWidth-h.clientWidth,small:buttons.filter(b=>b.offsetWidth<43||b.offsetHeight<43).map(b=>b.title)};
    });
    assert(bounds.wide<2,JSON.stringify(bounds));
    assert.deepEqual(bounds.small,[]);
  };
  await page.goto(origin+'/exile/?debug=1&atlas=1&labRunSource=agent');
  await hit('new');await page.fill('#travellerName','Rowan');await hit('title','world');
  await page.fill('#seed','87201');await hit('begin');await hit('panel','pack');
  await hit('item','grain');
  const start=await record();
  assert(start[1]>1);
  const compare=host.locator('[data-do=compare][data-value=grain]');
  await compare.scrollIntoViewIfNeeded();
  const positions=()=>host.evaluate(h=>Array.from(h.querySelectorAll('.supplies,.packItem'),b=>b.scrollTop));
  const pos=await positions();
  await compare.tap();await shown('prices');await fit();await snap('prices');
  assert.equal(await back.getAttribute('aria-label'),'Back to Supplies');
  await hit('tradeMap');await shown('map');await fit();await snap('trade-map');
  assert.equal(await back.getAttribute('aria-label'),'Back to Trade routes');
  await back.tap();await shown('prices');await page.waitForTimeout(388);
  assert.deepEqual(await record(),start);
  await back.tap();await shown('pack');
  assert.deepEqual(await positions(),pos);
  assert(await compare.evaluate(b=>document.activeElement===b),'Restore focus to the original link');
  assert.equal(await back.count(),0);
  assert.equal(await host.locator('.supplies [aria-pressed=true]').getAttribute('data-value'),'grain');
  await compare.tap();await shown('prices');
  await page.waitForTimeout(380);
  await host.locator('.compareLots button').filter({hasText:/Sell 1\b/}).first().tap();
  await page.waitForFunction(before=>__exile.p.bag.grain===before-1,start[1]);
  const sold=await record();
  assert(sold[2]>start[2]);
  await back.tap();await shown('pack');
  assert.deepEqual(await record(),sold);
  const item=host.locator('.supplies [aria-pressed=true]');
  assert.match(await item.getAttribute('aria-label'),new RegExp('Barley × '+sold[1]));
  assert.match(await host.locator('.myPurse').innerText(),new RegExp('^'+sold[2]+'\\b'));
  await snap('sold');
  await compare.tap();await shown('prices');
  await host.locator('.folioNav [data-value=skills]').tap();await shown('skills');
  assert.equal(await back.count(),0,'A top-level tab starts a new path');
  await host.locator('.folioNav [data-value=market]').tap();await shown('market');
  const stock=()=>page.evaluate(()=>JSON.stringify([__exile.w.tick,__exile.p.bag,__exile.w.market.camp]));
  const actual=await stock();
  const puzzle=host.getByRole('button',{name:/Cart puzzle/});
  await puzzle.tap();
  const board=host.locator('.bellTable:modal');
  const turn=key=>board.locator('[data-turn='+key+']').first().tap();
  await board.waitFor();await snap('puzzle');
  await turn('mate');await turn('bread');await turn('wash');await turn('haul');
  await board.locator('.bellReceipt').waitFor();await snap('loaded');
  assert.match(await board.locator('.bellTally').innerText(),/6 sacks/);
  await turn('retry');
  assert.match(await board.locator('.bellTally').innerText(),/0 \/ 4 sacks/);
  await page.keyboard.press('Escape');
  assert(await puzzle.evaluate(el=>document.activeElement===el));
  assert.equal(await stock(),actual,'The cart puzzle must use its own money and goods');
  await hit('close');await hit('panel','pause');await hit('panel','options');
  for(const group of ['picture','controls','access','sound']){
    await hit('optionGroup',group);await fit();await snap(group);
    assert.equal(await host.locator('.optionNav [aria-pressed=true]').getAttribute('data-value'),group);
    assert.equal(await back.getAttribute('aria-label'),'Back to Today');
    assert(await host.locator('.scroll').evaluate(s=>s.scrollWidth<=s.clientWidth+1));
  }
  await back.tap();await shown('pause');await fit();assert.equal(await back.count(),0);
  // Seed the invention. Everything after entering Settlement is a real tap.
  // Previewing a gate and inspecting its accounts cannot spend a vote or
  // set it for everyone. Back should preserve the preview across both pages.
  await page.evaluate(()=>__exile.w.tech.push('waterwheel'));
  const pond=()=>page.evaluate(()=>JSON.stringify(__exile.w.race));
  const original=await pond();
  await host.locator('.folioNav [data-value=map]').tap();await shown('map');
  await host.locator('.subTabs [data-value=camp]').tap();
  await shown('camp');await hit('panel','mill');await shown('mill');
  await hit('gate','scour');
  await hit('readSection','water');
  const water=host.locator('.waterAccount');
  await water.getByRole('heading',{name:'Water at dawn · Flush'}).waitFor();
  await fit();await snap('water');
  const totals=await water.locator('tfoot td').allTextContents();
  assert.equal(totals.length,2);assert.equal(totals[0],totals[1]);
  assert.equal(await water.locator('button').count(),0);
  assert(await host.locator('.scroll').evaluate(s=>s.scrollWidth<=s.clientWidth+1));
  assert.equal(await back.getAttribute('aria-label'),'Back to Mill sluice');
  await back.tap();
  await host.locator('.millSetting [aria-pressed=true][data-value=scour]').waitFor();
  assert(await host.locator('[data-do=readSection][data-value=water]').evaluate(el=>document.activeElement===el));
  assert.equal(await pond(),original);
  await page.waitForTimeout(390);
  await back.tap();await shown('camp');
  assert.deepEqual(errors,[]);
  console.log(engine,'PASS 320 x 568 at 118%, Pack → Prices → Map and back, actual sale',start,'→',sold,'four option groups and a water forecast with Back');
}finally{await browser.close();}
