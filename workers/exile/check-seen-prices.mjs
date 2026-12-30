// The loopback fixture places the traveller at each stall. Opening a
// physical stall copies the full board. Map selections never do.
import assert from 'node:assert/strict';
import pw from './browsers.mjs';
import { resolve } from 'node:path';

const [engine='webkit',address='http://127.0.0.1:4692']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['localhost','127.0.0.1'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
const browser=await pw[engine].launch();
try{
  const page=await browser.newPage({viewport:{width:740,height:320},hasTouch:true,isMobile:engine!=='firefox',serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(8000);
  await page.route('**/*',r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'?r.continue():r.abort());
  await page.routeWebSocket('**/*',s=>s.close());
  await page.goto(origin+'/exile/?debug=1&fixture=1&atlas=1&labRunSource=agent');
  const control=id=>page.locator('[data-do="'+id+'"]:visible').first();
  const settle=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r)))));
  const close=async()=>{await page.keyboard.press('Escape');await settle();};
  const shot=name=>process.env.SHOTS&&page.screenshot({path:resolve(process.env.SHOTS,'seen-'+engine+'-'+name+'.png')});
  const row=key=>page.locator('.stall [data-value='+key+']').locator('../..');
  const title=(key,side)=>row(key).locator('.'+side).getAttribute('title');
  async function place(site){
    await page.evaluate(async id=>{
      const {PLACES}=await import('/exile/frontier/valley.js');
      const {x,z}=PLACES[id];Object.assign(__exile.p,{x,z});
    },site);
    await page.waitForFunction(s=>__exile.p.visited.includes(s),site);
  }
  async function visit(site,key='wood'){
    await place(site);
    await page.locator('#quick [data-value=market]').tap();
    await row(key).evaluate(el=>{
      const sc=el.closest('.scroll');
      sc.scrollTop+=el.getBoundingClientRect().bottom-sc.getBoundingClientRect().bottom+13;
    });
    await settle();
  }
  await control('new').tap();
  await page.locator('[data-do=title][data-value=world]').tap();
  await page.fill('#seed','7');await control('begin').tap();
  await page.locator('#quick [data-value=market]').waitFor();
  await visit('camp');await shot('before');
  assert.equal(await page.locator('.paidCue').count(),0);
  assert(await row('grain').evaluate(el=>{
    const box=el.getBoundingClientRect(),cut=el.closest('.scroll').getBoundingClientRect().bottom;
    return box.top<cut&&box.bottom>cut;
  }));
  await row('wood').locator('.compare').tap();
  assert.equal(await page.locator('.unknownQuote:visible').count(),0);
  await page.locator('[data-do=readSection][data-value=unvisited]').tap();
  await page.locator('.marketQuote').filter({hasText:'Toll Fort'}).first().waitFor();
  assert.match(await page.locator('#panel .scroll').innerText(),/No price noted/);
  assert.equal(await page.locator('.unknownQuote').count(),8);
  assert.equal(await page.locator('.unitRates,[data-do=act],[data-do=loadRoute]').count(),0);
  await control('tradeMap').tap();
  await page.locator('#destination').selectOption('fort');
  await page.locator('.mapStop').getByText(/No price noted/).scrollIntoViewIfNeeded();
  await settle();await shot('unknown');
  assert.equal(await page.locator('.mapQuotes,[data-do=loadRoute]').count(),0);
  await close();await visit('camp');
  assert.equal(await page.locator('.paidCue').count(),0,'clicking the map cannot reveal a distant price');
  await close();await visit('fort','grain');await shot('fort');
  assert.match(await title('wood','sell'),/2 above .*Greywood Camp/);
  assert.match(await title('grain','sell'),/4 above .*Greywood Camp/,'the full board includes the clipped Barley quote');
  await close();await visit('camp');await shot('after');
  assert.match(await title('wood','buy'),/2 below .*Toll Fort/);
  assert.match(await title('grain','buy'),/6 below .*Toll Fort/);
  await page.setViewportSize({width:360,height:660});
  await row('wood').locator('.compare').tap();await settle();await shot('prices360');
  assert.match(await page.locator('.paidAverage').innerText(),/Seen 7 at Toll Fort/);
  assert.match(await page.locator('.localQuote .paidGap').innerText(),/2 below/);
  await control('tradeMap').tap();
  await page.locator('#destination').selectOption('camp');
  await page.locator('.mapQuotes').evaluate(el=>el.scrollIntoView({block:'center'}));
  await settle();await shot('map360');
  assert.match(await page.locator('.paidGap').innerText(),/Buy 2 below/);
  await page.locator('#destination').selectOption('fort');
  await page.locator('.mapQuotes').evaluate(el=>el.scrollIntoView({block:'center'}));
  await settle();await shot('remembered');
  assert.match(await page.locator('.mapStop').innerText(),/Last seen here · Day 1/);

  await close();await page.setViewportSize({width:740,height:360});
  await close();await control('exit').tap();await control('continue').tap();
  await page.locator('#quick [data-value=market]').waitFor();
  await visit('camp');
  assert.match(await title('wood','buy'),/Toll Fort/,'the same household remembers the trip');
  await close();await visit('fort');await close();await visit('camp');
  assert.match(await title('wood','buy'),/Toll Fort/);
  await close();await page.evaluate(()=>__exile.w.market.fort.wood=120);
  await visit('fort');await close();await visit('camp');
  assert.doesNotMatch(await title('wood','buy'),/in your notes/,'the latest ask replaces the old one');
  await close();await page.evaluate(()=>__exile.w.market.fort.wood=10);
  await visit('fort');await close();await page.evaluate(()=>__exile.p.bag.coin=0);
  await visit('camp');assert.doesNotMatch(await title('wood','buy'),/in your notes/);
  await close();await page.evaluate(()=>Object.assign(__exile.p.bag,{coin:15,wood:0}));
  await visit('fort');assert.doesNotMatch(await title('wood','sell'),/in your notes/);
  await close();await page.evaluate(()=>{__exile.p.bag.wood=4;__exile.w.market.fort.coin=0;});
  await visit('fort');
  assert.equal(await row('wood').locator('.sell').count(),0,'an empty till offers no price');
  assert.equal(await row('wood').locator('[aria-label="No buyer"]').count(),1);

  await close();await visit('camp');
  assert.match(await title('wood','buy'),/Toll Fort/);
  const buy=row('wood').locator('.buy'),box=await buy.boundingBox();
  const tap=()=>page.touchscreen.tap(box.x+box.width*.6,box.y+box.height*.6);
  await tap();await page.waitForFunction(()=>__exile.p.bag.wood===5);await settle();
  assert.deepEqual(await buy.boundingBox(),box);
  assert.doesNotMatch(await title('wood','buy'),/in your notes/,'the first paid price takes precedence');
  await tap();await page.waitForTimeout(380);
  assert.equal(await page.evaluate(()=>__exile.p.bag.wood),5,'one double tap buys one item');
  await tap();await page.waitForFunction(()=>__exile.p.bag.wood===6);
  await close();await close();await control('exit').tap();
  await control('new').tap();await page.locator('[data-do=title][data-value=world]').tap();
  await page.fill('#seed','7');await control('begin').tap();
  await page.locator('#quick [data-value=market]').waitFor();
  await page.setViewportSize({width:360,height:490});
  async function mapGood(key){
    await page.keyboard.press('m');await page.locator('[data-do=mapLayer][data-value=trade]').tap();
    await page.locator('#mapGood').tap();await page.locator('.goodsDialog button[value='+key+']').tap();
    await settle();
  }
  await mapGood('wood');
  assert.equal(await page.locator('#destination').inputValue(),'camp');
  assert(await page.locator('.mapQuotes').evaluate(el=>el.getBoundingClientRect().top>el.closest('.scroll').getBoundingClientRect().bottom));
  await close();await visit('fort');
  assert.equal(await page.locator('.paidCue').count(),0,'a new household on the same seed knows no old prices or clipped map quotes');
  await close();await place('camp');await mapGood('grain');
  await page.locator('#destination').selectOption('camp');
  await page.locator('.mapQuotes').evaluate(el=>el.scrollIntoView({block:'center'}));
  await settle();await close();await visit('fort');
  assert.match(await title('grain','sell'),/Greywood Camp/);
  assert.doesNotMatch(await title('wood','sell'),/Greywood Camp/,'a map quote records only the visible local good');
  assert.deepEqual(errors,[]);
  console.log(engine+' · physical boards, unseen map links, save and same-seed isolation, revisits, depleted funds and repeat purchases passed');
}finally{await browser.close();}
