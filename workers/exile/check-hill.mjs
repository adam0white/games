// A player should be able to repeat the barley lesson in an ordinary world.
// Use only visible information and the public controls, with a fresh household
// for each choice. Map rendering keeps this independent of the graphics tier.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';

const [engine='chromium',address='http://127.0.0.1:4563']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['127.0.0.1','localhost'].includes(hostname));
assert(['chromium','webkit'].includes(engine));
const pw=createRequire(process.env.PLAYWRIGHT?resolve(process.env.PLAYWRIGHT,'package.json'):import.meta.url)('playwright');
const browser=await pw[engine].launch(engine==='chromium'?{channel:'chromium'}:{});

async function play(sell){
  const page=await browser.newPage({viewport:{width:1180,height:736},serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(15000);
  await page.route(/^https?:/,r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?
    r.continue():r.fulfill({status:204}));
  const press=key=>page.keyboard.press(key);
  const click=(id,value)=>page.locator('[data-do="'+id+'"]'+(value?'[data-value="'+value+'"]':'')).filter({visible:true}).first().click();
  const panel=page.locator('#panel');
  const report=async()=>(await panel.innerText()).replace(/\s+/g,' ');
  const close=async()=>{await press('Escape');await panel.waitFor({state:'hidden'});};
  const rows=panel.locator('table.stall tbody tr');
  const item=name=>rows.filter({hasText:name});
  const stock=name=>item(name).locator('td').first();
  async function deal(side,name){
    const prior=Number(await stock(name).innerText());
    await item(name).locator('button.'+side).click();
    const next=prior+(side==='sell'?1:-1);
    await stock(name).filter({hasText:new RegExp('^'+next+'$')}).waitFor();
  }
  const location=page.locator('#location');
  async function news(time){
    await location.filter({hasText:time}).waitFor({timeout:25000});
    await press('n');await panel.waitFor();
    await click('panel','outlook');
    await panel.locator('.newsDeck').waitFor();
    return report();
  }
  await page.goto(origin+'/exile/?atlas=1&labRunSource=agent');
  assert.equal(await page.evaluate(()=>!!window.__exile),false);
  await click('new');await click('title','world');await click('difficulty','hearth');
  await page.fill('#seed','258');await click('begin');
  await page.locator('#hud [data-do=use]').filter({hasText:'Mara'}).waitFor();
  await press('m');await page.selectOption('#destination','hill');
  await click('pin','road-hill');
  await page.keyboard.down('Shift');await page.keyboard.down('w');
  for(let i=0;i<60&&!(await location.innerText()).includes('Lambing Hill');i++){
    if(i%2===0)await press('r');
    await page.waitForTimeout(205);
  }
  await page.keyboard.up('w');await page.keyboard.up('Shift');
  await click('panel','market');
  assert.match(await location.textContent(),/08:.*Lambing Hill/s);
  await deal('sell','Medicine');
  for(let i=0;i<5;i++)await deal('buy','Barley');
  assert.match(await report(),/Paused 18 crowns/);await close();
  const warning=await news(/09:0[1-9]/);
  assert.match(warning,/Dena and Lev need 1 more barley/);
  assert.match(warning,/Oda took 1 barley/);
  if(sell){
    await panel.getByRole('button',{name:'Local stall',exact:true}).click();
    await deal('sell','Barley');
    assert.match(await report(),/Paused 20 crowns/);
  }
  await close();
  const later=await news(/10:0[3-9]/);
  assert.match(later,/Lev supplied 2 flatbread/);
  assert.match(later,sell?/Dena supplied 3 rope/:/Dena stopped/);
  await close();await click('panel','market');
  const shelf=await Promise.all(['Barley','Rope','Flatbread'].map(name=>stock(name).innerText()));
  assert.deepEqual(shelf,sell?['6','7','5']:['7','4','5']);
  const buy=item('Rope').locator('button.buy'),price=await buy.getAttribute('title');
  assert.equal(price,sell?'Buy 1 Rope for 16 crowns':'Buy 1 Rope for 19 crowns · Need 1 crown more');
  assert.equal(await buy.isEnabled(),sell);
  if(sell){
    await deal('buy','Rope');
    assert.match(await report(),/Paused 4 crowns/);
    assert.equal(await item('Rope').locator('td').nth(1).innerText(),'1');
  }
  assert.deepEqual(errors,[]);
  console.log(engine,sell?'Sell one':'Keep five','→ barley, rope, flatbread',shelf,price);
  await page.close();
}
try{await play(false);await play(true);}finally{await browser.close();}
