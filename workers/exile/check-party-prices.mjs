// Use the local room Worker. Rejoining with the invitation and entering its
// code both restore the same seat, even with a different name selected.
import assert from 'node:assert/strict';
import pw from './browsers.mjs';

const [engine='chromium',address='http://127.0.0.1:4564']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['localhost','127.0.0.1'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
const browser=await pw[engine].launch(),errors=[];
const url=origin+'/exile/?atlas=1&labRunSource=agent';
const press=(page,id,value)=>page.locator('button[data-do="'+id+'"]'+(value?'[data-value="'+value+'"]':'')+':visible').first().click();
const notes=page=>page.evaluate(()=>{
  const key='exile:alder:prices:party';
  const position=JSON.parse(localStorage.getItem(key+':recent'))?.[0]??0;
  return JSON.parse(localStorage.getItem(key+(position?':'+position:''))).rows;
});
const name=page=>page.locator('#hud .who b').innerText();

async function host(){
  const page=await browser.newPage({viewport:{width:930,height:614},serviceWorkers:'block'});
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route(/^https?:/,r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await page.goto(url);
  await press(page,'title','party');await press(page,'host');await page.fill('#travellerName','Rowan');await press(page,'title','world');
  await page.fill('#seed','258');await press(page,'begin');
  const code=(await page.locator('.partyCode strong').innerText()).replace('–','');
  return {page,code};
}
async function enter(page,code,invite){
  // Change the query so the browser loads the page on an invitation.
  await page.goto(invite?url+'&src=friend#party='+code:url);
  if(!invite){await press(page,'title','party');await press(page,'joiner');}
  await page.fill('#travellerName','Merryn');await press(page,'title','join');
  if(!invite)await page.fill('#code',code);
  await press(page,'begin');await page.locator('#hud:visible').waitFor();
}
try{
  const {page,code}=await host();
  assert.doesNotMatch(await page.locator('#panel').innerText(),/Earlier rules/);
  await press(page,'panel','market');
  await page.locator('.stall').waitFor();
  await press(page,'close');
  const board=await notes(page);
  assert(board.some(([key,site])=>key==='wood'&&site==='camp'));
  const original=await name(page);
  await page.reload();await press(page,'title','party');
  assert.match(await page.locator('#startPanel').innerText(),/Copy invite/);
  await press(page,'resume');
  await page.locator('#hud:visible').waitFor();
  assert.deepEqual(await notes(page),board,'Return to party');
  await enter(page,code,false);
  assert.equal(await name(page),original);
  assert.deepEqual(await notes(page),board,'same seat by code');
  await enter(page,code,true);
  assert.equal(await name(page),original);
  assert.deepEqual(await notes(page),board,'same seat by invitation');
  const other=await host();
  await enter(page,other.code,false);
  const second=await name(page);
  assert.notEqual(second,original);
  assert.deepEqual(await notes(page),[],'another seat on the same seed');
  await enter(page,code,true);
  assert.equal(await name(page),original);
  assert.deepEqual(await notes(page),board,'returning to the first seat restores its board');
  await enter(page,other.code,false);
  assert.equal(await name(page),second);
  assert.deepEqual(await notes(page),[],'returning to the second seat keeps its notebook empty');
  // Hold the second traveller's sale while the host buys. The stall updates
  // before pointerup. Releasing the old control cannot accept the new bid.
  const seller=page,buyer=other.page;
  const wool=p=>p.locator('.stall [data-value=wool]').locator('../..');
  for(const p of [buyer,seller]){
    if(!await p.locator('#panel:visible').count())await press(p,'panel','pause');
    await press(p,'panel','market');
    await wool(p).evaluate(row=>row.scrollIntoView({block:'center'}));
  }
  const buy=wool(buyer).locator('.buy'),sell=wool(seller).locator('.sell');
  const terms=b=>b.evaluate(e=>JSON.parse(e.dataset.value));
  const balance=p=>p.locator('.myPurse').evaluate(e=>parseInt(e.textContent,10));
  const ask=await terms(buy),old=await terms(sell);
  const cash=await balance(seller),otherCash=await balance(buyer);
  const box=await sell.boundingBox();
  const x=box.x+box.width/2,y=box.y+box.height/2;
  const pointed=()=>sell.evaluate((b,{x,y})=>b.contains(document.elementFromPoint(x,y)),{x,y});
  assert(await pointed(),'press starts on the sale');
  await seller.mouse.move(x,y);
  await seller.mouse.down();
  try{
    await buy.click();
    await seller.waitForFunction(bid=>JSON.parse(document.querySelector('.stall [data-value=wool]').closest('tr').querySelector('.sell').dataset.value).price!==bid,old.price);
    assert(await pointed(),'release still points to the sale');
  }finally{await seller.mouse.up();}
  await seller.waitForTimeout(380);
  const fresh=await terms(sell);
  assert(fresh.price>old.price,'the buyer changed the bid');
  assert.equal(await balance(buyer),otherCash-ask.price);
  assert.equal(await balance(seller),cash);
  await sell.click();
  await seller.locator('.myPurse').filter({hasText:new RegExp('^'+(cash+fresh.price)+'\\s')}).waitFor();
  assert.deepEqual(errors,[]);
  console.log(engine,'PASS peer purchase between pointerdown and pointerup · old bid',old.price,'· sale after review',fresh.price);
  console.log(engine,'PASS party prices on rejoining by code, by invitation and alternating two seats on one seed');
}finally{await browser.close();}
