// Opt in from the repo root, in two terminals with Lab Playwright installed
// python3 -m http.server --bind 127.0.0.1 --directory experiments 4563
// node workers/exile/check-dispatch.mjs chromium http://127.0.0.1:4563
// One synthetic import, a ride each way and two full reloads. Read the projected
// position and purse for checks. Use ordinary controls for every action.
import assert from 'node:assert/strict';
import pw from './browsers.mjs';
import { resolve } from 'node:path';
import { dispatchJourney } from './dispatch-journey.mjs';

const [engine='chromium',address='http://127.0.0.1:4563']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['127.0.0.1','localhost'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
const file=await dispatchJourney();
const browser=await pw[engine].launch();
try{
  const page=await browser.newPage({viewport:{width:900,height:690},serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(20000);
  await page.route('**/*',r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'?r.continue():r.abort());
  await page.routeWebSocket('**/*',s=>s.close());
  const url=origin+'/exile/?atlas=1&debug=1&labRunSource=agent';
  const click=selector=>page.locator(selector+':visible').first().click();
  const read=async row=>(await row.innerText()).replace(/\s+/g,' ');
  const text=selector=>read(page.locator(selector));
  const shot=name=>process.env.SHOTS&&page.screenshot({path:resolve(process.env.SHOTS,'dispatch-'+engine+'-'+name+'.png')});
  const ready=()=>page.waitForFunction(()=>window.__exile?.playing&&__exile.ready);
  const close=async()=>{await page.keyboard.press('Escape');await page.locator('#panel').waitFor({state:'hidden'});};
  const market=()=>click('#quick [data-value=market]');
  const map=async()=>{await page.keyboard.press('m');await click('[data-do=mapLayer][data-value=trade]');};
  const dispatch=()=>click('[data-do=readSection][data-value=dispatch]');
  const compare=()=>click('.dispatch [data-do=compare]');
  const quay=()=>read(page.locator('.marketQuote').filter({hasText:'Long Quay'}));
  const state=()=>page.evaluate(()=>{
    const {w,p}=__exile;
    return {x:p.x,z:p.z,visited:p.visited,coin:p.bag.coin,medicine:p.bag.salve,load:p.tradeSlip,posts:Object.keys(w.dispatches||{})};
  });
  async function select(site){
    await page.locator('#destination').selectOption(site);
    return text('.mapStop');
  }
  async function ride(place){
    await page.keyboard.press('r');await page.keyboard.down('w');
    try{await page.locator('#location b').filter({hasText:place}).waitFor({timeout:30000});}
    finally{await page.keyboard.up('w');}
  }
  async function reopen(){
    await page.keyboard.press('Escape');
    await page.locator('[data-do=exit]:visible').first().waitFor();
    const saved=await state();
    await click('[data-do=exit]');
    await page.locator('[data-do=continue]:visible').first().waitFor();
    await page.goto(url);await click('[data-do=continue]');await ready();
    assert.deepEqual(await state(),saved,'resuming must preserve position, goods, receipt and local report');
  }
  async function onRoad(){
    await map();
    assert.match(await select('marsh'),/Last seen here · Day 1.*Buy 12 crowns Sell 7 crowns Stock 19/);
    assert.match(await select('harbour'),/No board copied.*Original estimate · 1 Medicine for 16 crowns · Day 1/);
    assert.deepEqual((await state()).posts,[]);
    await shot('road');await close();
  }

  await page.goto(url+'&households=1');
  await page.setInputFiles('#householdFile',{name:'dispatch.json',mimeType:'application/json',buffer:Buffer.from(file)});
  await click('[data-do=adopt][data-value="1"]');await ready();
  const start=await state();
  assert.deepEqual(start.visited,['camp','marsh']);assert.equal(start.coin,17);
  await market();
  assert.match(await text('[data-do=readSection][data-value=dispatch]'),/Long Quay.*Day 1 bid 16 crowns for 1 medicine/i);
  await click('.subTabs [data-value=prices]');
  const terms=/Carry the goods yourself.*Sell at the new bid on arrival.*Estimates exclude fares/;
  assert.match(await text('#panel .scroll'),terms);
  assert.match(await text('.tradeRun'),/1 Medicine.*Est\. \+4 crowns.*Reed Marsh.*Pay 12 now.*Long Quay.*Day 1 bid 16.*~\d+[sm].*walk.*~\d+[sm].*ride.*Buy & mark · 12.*Mark only/);
  assert.deepEqual(await state(),start,'reading the plan does not pay the stall or move goods');
  await click('.subTabs [data-value=market]');await dispatch();
  assert.match(await text('.dispatch'),/Long Quay · Day 1 bid 16 crowns.*Minta · Arrived Day 1/);
  await compare();
  assert.match(await quay(),/Report Day 1 · Stock 3.*Bid 16.*Minta/);
  await click('[data-do=tradeMap]');
  assert.match(await select('harbour'),/Day 1 report · Minta.*Sell 16 crowns.*Est. \+4 crowns.*Pay 12 crowns/);
  assert.match(await text('.mapDeal'),terms);
  await shot('plan');
  await click('[data-do=loadRoute]');
  await page.waitForFunction(()=>__exile.p.tradeSlip?.estimate===16);
  const bought=await state();
  assert.deepEqual([bought.coin,bought.medicine],[5,1]);
  await ride('Reed fens');
  await onRoad();await reopen();await onRoad();

  await ride('Long Quay');await map();
  assert.match(await select('harbour'),/Local stall · Live.*Sell 14 crowns Stock 5.*Bid 14 crowns/);
  await shot('arrival');await close();await market();
  assert.match(await text('article.receipt'),/Paid 12 · Day 1 bid 16.*Current bid for 1 · 14 crowns.*Sell 1 for 14/);
  await click('article.receipt [data-do=act]');
  await page.locator('article.receipt.complete').waitFor();
  assert.match(await text('.receipt.complete'),/Profit 2 crowns.*Paid 12. Expected 16. Sold for 14 crowns/);
  const sold=await state();
  assert.deepEqual([sold.coin,sold.medicine,sold.load.earned],[19,0,14]);
  await shot('sold');await close();await map();
  await select('marsh');await click('[data-do=pin][data-value=road-marsh]');

  // The household saw the new board after the sale. On the same day its
  // own observation must win over the report in both views and the next plan.
  await ride('Reed Marsh');await market();await dispatch();
  assert.match(await text('.dispatch'),/bid 16 crowns.*Your Day 1 note takes priority/);
  await compare();
  const newer=await quay();
  assert.match(newer,/Noted Day 1 · Stock 6.*Asked 23 · Bid 14/);
  assert.doesNotMatch(newer,/Minta|Report Day/);
  await shot('returned');await close();await reopen();
  await market();await dispatch();await compare();
  assert.equal(await quay(),newer);
  await click('[data-do=tradeMap]');
  assert.match(await select('harbour'),/Last seen here · Day 1.*Sell 14 crowns Stock 6.*Est. \+2 crowns.*Day 1 bid 14 crowns/);
  assert.deepEqual(errors,[]);
  console.log(engine,'· Reed Marsh → Long Quay → Reed Marsh · paid 12 · reported 16 · sold 14 · profit 2 · both reloads passed');
}finally{await browser.close();}
