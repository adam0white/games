// Two ordinary travellers see a single checked load. The wagon keeps time
// while they read. Only one can take the premium. Run on a fresh local Worker.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const [address='http://127.0.0.1:4564',mode='map']=process.argv.slice(2);
const {hostname,origin}=new URL(address);
assert(['localhost','127.0.0.1'].includes(hostname));
assert(['map','unity','three'].includes(mode));
const pw=createRequire(resolve(process.env.PLAYWRIGHT||resolve(import.meta.dirname,'../../lab'),'package.json'))('playwright');
const browser=await pw.chromium.launch({channel:'chromium'});
const errors=[],shots=process.env.SHOTS;
const control=(page,doId,v)=>page.locator('button[data-do="'+doId+'"]'+(v?'[data-value="'+v+'"]':'')+':visible').first();
const click=(page,...args)=>control(page,...args).click();
const shot=(page,name)=>shots&&page.screenshot({path:shots+'/'+name+'.png'});
async function visit(view){
  const p=await browser.newPage({viewport:{width:1250,height:720},serviceWorkers:'block'});
  p.on('pageerror',e=>errors.push(e.message));
  await p.route(/^https?:/,r=>new URL(r.request().url()).origin===origin?r.continue():r.fulfill({status:204}));
  p.setDefaultTimeout(9500);
  await p.goto(origin+'/exile/?labRunSource=agent&debug=1&'+(view==='map'?'atlas=1':'renderer='+view));
  await p.waitForFunction(()=>document.getElementById('loading')?.hidden,null,{timeout:40000});
  return p;
}
async function state(page){
  return page.evaluate(async()=>{
    const {w,p,panel,view,choices}=__exile;
    const {caravanAt}=await import('/exile/frontier/economy.js');
    const cart=caravanAt(w);
    return {name:p.title,tick:w.tick,panel,view:view?.atlas?'map':view?.engine==='unity'?'unity':'three',
      distance:+Math.hypot(cart.x-p.x,cart.z-p.z).toFixed(2),x:+p.x.toFixed(1),z:+p.z.toFixed(1),
      purse:p.bag.coin,wool:p.bag.wool,booking:w.caravan.consignments.map(c=>c.price),
      paid:p.wagonReceipt?.paid,ready:w.ensemble?.drover?.ready,picks:choices.map(c=>c.label)};
  });
}
async function choose(page,name){
  const use=control(page,'use');
  for(let i=0;i<9;i++){
    if(name.test((await use.innerText()).replace(/\s+/g,' '))){await page.keyboard.press('e');return;}
    await page.keyboard.press('q');
  }
  throw Error('No option '+name);
}
async function catchDriver(page){
  await page.waitForFunction(()=>__exile.choices.some(c=>c.kind==='catchWagon'),null,{timeout:75000});
  const initial=await state(page);
  console.log('start',JSON.stringify(initial));
  assert.ok(initial.distance>7&&initial.distance<=20);
  await choose(page,/Catch wagon/);
  await control(page,'sendWagon').waitFor();
  const at=await state(page);
  console.log('met',JSON.stringify(at));
  assert.ok(at.tick>initial.tick&&at.distance<5);
  assert.equal(at.purse,15);assert.equal(at.wool,1);
  assert.match(await page.locator('#panel').innerText(),/12 crowns on delivery/);
  return at;
}
let a,b;
try{
  a=await visit(mode);b=await visit('map');
  await click(a,'title','party');await click(a,'host');await click(a,'title','world');
  await a.fill('#seed','87201');await click(a,'begin');
  await a.locator('.partyCode strong').waitFor();
  const code=(await a.locator('.partyCode strong').innerText()).replace('–','');
  await click(b,'title','party');await click(b,'joiner');await click(b,'title','join');
  await b.fill('#code',code);await click(b,'begin');
  await b.waitForFunction(()=>__exile.playing&&__exile.ready);
  await click(a,'close');
  if(await b.locator('#panel:visible').count())await click(b,'close');
  const [ra,rb]=await Promise.all([catchDriver(a),catchDriver(b)]);
  assert.equal(ra.view,mode);
  // Reading has to last longer than it takes the wagon to leave arm's reach.
  for(let i=0;i<6;i++){
    await a.waitForFunction(t=>__exile.w.tick>=t,ra.tick+(i+1)*20);
    const [sa,sb]=await Promise.all([state(a),state(b)]);
    console.log('pace',sa.tick,sa.distance,sb.distance,sa.panel,sb.panel);
    for(const s of [sa,sb]){
      assert.equal(s.panel,'talk');assert.ok(s.distance<5);
      assert.deepEqual(s.booking,[]);assert.equal(s.wool,1);
    }
  }
  await shot(a,'alongside');
  await click(a,'sendWagon');
  await a.waitForFunction(()=>__exile.p.bag.wool===0);
  await b.waitForFunction(()=>__exile.panel===null);
  const sa=await state(a),sb=await state(b);
  console.log('first',JSON.stringify(sa));console.log('other',JSON.stringify(sb));
  assert.equal(sa.purse,15);assert.deepEqual(sa.booking,[12]);
  assert.equal(sb.purse,15);assert.equal(sb.wool,1);assert.deepEqual(sb.booking,[]);
  await b.locator('#alert').filter({hasText:/offer changed/i}).waitFor();
  await shot(b,'changed');
  await choose(b,/Wagon · Wool/i);
  await control(b,'sendWagon').waitFor();
  assert.match(await b.locator('#panel').innerText(),/11 crowns on delivery/);
  await click(b,'sendWagon');
  await b.waitForFunction(()=>__exile.p.bag.wool===0);
  assert.deepEqual((await state(b)).booking,[11]);
  assert.deepEqual((await state(a)).booking,[12]);
  assert.deepEqual(errors,[]);
  console.log('PASS two independent bids, private receipts, unchanged purses');
} catch(error){
  for(const [page,label] of [[a,'first'],[b,'second']])if(page){
    console.log(label,JSON.stringify(await state(page).catch(()=>null)));
    if(!await page.locator('.partyCode').count())await shot(page,'error-'+label);
  }
  throw error;
}finally{await browser.close();}
