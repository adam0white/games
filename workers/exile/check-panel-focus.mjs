// The solo worker owns the bag and rejects stale quotes. Run against
// a local server rooted at experiments.
import assert from 'node:assert/strict';
import pw from './browsers.mjs';

const [engine='chromium',address='http://127.0.0.1:4692']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['localhost','127.0.0.1'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
const browser=await pw[engine].launch();
try{
  const page=await browser.newPage({viewport:{width:1240,height:768},serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(12000);
  await page.route(/^https?:/,r=>r.request().method()==='GET'&&new URL(r.request().url()).origin===origin?
    r.continue():r.fulfill({status:204}));
  await page.routeWebSocket('**/*',r=>r.close());
  await page.goto(origin+'/exile/?debug=1&atlas=1&labRunSource=agent');
  await page.locator('button[data-do=new]:visible').first().click();
  await page.locator('button[data-do=title][data-value=world]').click();
  await page.fill('#seed','2');
  await page.locator('button[data-do=begin]').click();
  await page.locator('#quick [data-value=market]').click();
  const panel=page.locator('#panel');
  const {keyboard}=page;
  const enter=()=>keyboard.press('Enter');
  const presses=await panel.evaluateHandle(host=>{
    const count={clicks:0};
    host.addEventListener('click',()=>count.clicks++);
    return count;
  });
  const clicks=()=>presses.evaluate(count=>count.clicks);
  const bag=()=>page.evaluate(()=>__exile.p.bag);
  const focused=button=>button.evaluate(b=>b===document.activeElement&&b.matches(':focus-visible'));
  async function tabTo(button){
    await button.waitFor();
    for(let i=0;i<60;i++){
      if(await focused(button))return;
      await keyboard.press('Tab');
    }
    assert.fail('Cannot tab to '+button);
  }
  const have=(key,n)=>page.waitForFunction(([k,count])=>__exile.p.bag[k]===count,[key,n]);
  async function holdEnter(key,n){
    const count=await clicks();
    await keyboard.down('Enter');
    await have(key,n);
    await keyboard.down('Enter'); // Repeat after the new quote is in the DOM.
    await keyboard.up('Enter');
    assert.equal(await clicks(),count+1,'one press must activate once');
  }
  const barley=panel.locator('button[title^="Sell 1 Barley"]');
  await tabTo(barley);
  const start=await bag();
  await holdEnter('grain',start.grain-1);
  assert(await focused(barley),'keep the same sell button after one sale');
  assert.deepEqual(await bag(),{...start,grain:start.grain-1,coin:start.coin+1});
  await enter();
  await have('grain',start.grain-2);
  assert(await focused(barley));
  assert.deepEqual(await bag(),{...start,grain:start.grain-2,coin:start.coin+2});

  // The next stone earns six crowns instead of seven. Replaying the first
  // quote must fail, leave focus on Sell, and require a fresh key press.
  const stone=panel.locator('button[title^="Sell 1 Stone"]');
  await tabTo(stone);
  assert.match(await stone.getAttribute('title'),/7 crowns/);
  const old=await stone.getAttribute('data-value');
  await enter();
  await have('stone',1);
  assert(await focused(stone),'keep Sell after a price change');
  assert.match(await stone.getAttribute('title'),/6 crowns/);
  const first=await bag();
  await stone.evaluate((b,quote)=>b.dataset.value=quote,old);
  await enter();
  await page.locator('#alert').filter({hasText:'price changed'}).waitFor();
  assert.deepEqual(await bag(),first);
  assert(await focused(stone),'keep Sell after a refusal');
  await enter();
  await have('stone',0);
  assert.deepEqual(await bag(),{...first,stone:0,coin:first.coin+6});
  assert(await stone.isDisabled());
  assert.equal(await panel.locator('button:focus').count(),0,'never move to Buy or the next good');
  const count=await clicks();
  await enter();
  assert.equal(await clicks(),count);
  assert.deepEqual(await bag(),{...first,stone:0,coin:first.coin+6});

  const buy=panel.locator('button[title^="Buy 1 Barley"]');
  await tabTo(buy);
  for(let n=2;n<=4;n++){
    if(n===4){
      // Move before the household responds. The redraw must honour the
      // current focus even if the request started on another button.
      await page.evaluate(()=>document.addEventListener('click',()=>{
        document.querySelector('#panel [data-do=close]').focus();
      },{once:true}));
    }
    await holdEnter('grain',n);
    assert(await focused(n===4?panel.locator('[data-do=close]'):buy));
  }
  await keyboard.press('v');
  const recipe=panel.locator('.toolRow[data-value=bread]');
  await tabTo(recipe);await enter();
  const bake=panel.locator('[data-project=bread] .recipeActions [data-do=act]');
  await tabTo(bake);
  await enter();
  await have('grain',2);
  assert(await focused(bake),'keep Make while the same recipe is ready');
  await enter();
  await have('grain',0);
  assert.equal((await bag()).bread,start.bread+4);
  assert.equal(await panel.locator('button:focus').count(),0,'never move to another recipe');

  await panel.locator('.folioNav [data-value=market]').click();
  await panel.locator('.subTabs [data-value=prices]').click();
  assert.equal(await panel.locator('[data-do=loadRoute]').count(),0,'there is no known buyer yet');
  // Copy the actual posted board at Bell Ferry. Walk home to plan a load
  // of timber without injecting a price or moving the worker by script.
  async function visit(site,name){
    const pin=panel.locator('[data-do=pin][data-value=road-'+site+']').first();
    if(!await pin.isVisible())await panel.locator('[data-do=readSection][data-value=unvisited]').click();
    await pin.click();
    await keyboard.down('Shift');await keyboard.down('w');
    try{await page.locator('#location').filter({hasText:name}).waitFor({timeout:22000});}
    finally{await keyboard.up('w');await keyboard.up('Shift');}
    await page.locator('#quick [data-value=market]').click();
    await panel.locator('.locationTitle').filter({hasText:name}).first().waitFor();
  }
  // The local gathering suggestion depends on the nearby stock. Choose
  // barley explicitly instead of following a different suggested crop.
  const goods=panel.locator('#pricedGood');
  await tabTo(goods);await enter();
  await keyboard.press('Home');await keyboard.press('b');
  assert.equal(await panel.locator('.goodsDialog :focus').getAttribute('value'),'grain');
  await enter();
  assert.equal(await goods.evaluate(b=>b.value),'grain');
  assert(await focused(goods));
  await visit('crossing','Bell Ferry');
  await panel.locator('.stall [data-value=wood]').click();
  await visit('camp','Greywood Camp');
  await panel.locator('.subTabs [data-value=prices]').click();
  const load=panel.locator('[data-do=loadRoute]').first();
  await tabTo(load);
  const before=await bag();
  await load.evaluate(b=>{
    const q=JSON.parse(b.dataset.value);
    q.revenue++;
    b.dataset.value=JSON.stringify(q);
  });
  await enter();
  await page.locator('#alert').filter({hasText:'no longer matches your price notes'}).waitFor();
  assert(await focused(load),'a new bid for the same load keeps focus');
  assert.deepEqual(await bag(),before);
  await load.evaluate(b=>{
    const q=JSON.parse(b.dataset.value);
    q.bill.amount++;
    b.dataset.value=JSON.stringify(q);
  });
  await enter();
  await page.locator('#alert').filter({hasText:'no longer matches your price notes'}).waitFor();
  assert.equal(await panel.locator('button:focus').count(),0,'never redirect a purchase to a different lot');
  assert.deepEqual(await bag(),before);
  await tabTo(load);
  const {bill,to,revenue}=JSON.parse(await load.getAttribute('data-value'));
  await enter();
  await page.waitForFunction(()=>__exile.p.tradeSlip?.notedDay);
  const receipt=await page.evaluate(()=>__exile.p.tradeSlip);
  assert.equal(receipt.notedDay,bill.notedDay);
  assert.equal(receipt.estimate,revenue);
  assert.equal(receipt.to,to);
  assert.deepEqual(await bag(),{...before,coin:before.coin-bill.price,[bill.key]:before[bill.key]+bill.amount});
  assert.deepEqual(errors,[]);
  console.log(engine,'two barley sales, fresh and refused quotes, exhausted stock, focus change, two bakes, changed lots and a dated load passed');
}finally{await browser.close();}
