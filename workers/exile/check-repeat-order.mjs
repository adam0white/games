// In a first play at Lambing Hill, buying a second timber with the pointer
// still in place sold the entire pack instead. Reproduce the same 1 -> 2
// change at camp using live quotes. No commands outside the controls.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const [engine='chromium',address='http://127.0.0.1:4692']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['localhost','127.0.0.1'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
const pw=createRequire(resolve(process.env.PLAYWRIGHT||resolve(import.meta.dirname,'../../lab'),'package.json'))('playwright');
const browser=await pw[engine].launch();
try{
  for(const [width,height,canBuy] of [[1366,830,true],[360,660,true],[740,360,false],[1280,720,false]]){
    const touch=width<=740;
    const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch&&engine!=='firefox',serviceWorkers:'block'});
    const press=b=>touch?b.tap():b.click();
    const bag=()=>page.evaluate(()=>__exile.p.bag);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(12000);
    await page.route(/^https?:/,r=>r.request().method()==='GET'&&new URL(r.request().url()).origin===origin?
      r.continue():r.fulfill({status:204}));
    await page.goto(origin+'/exile/?debug=1&atlas=1&labRunSource=agent');
    await page.locator('button[data-do=new]:visible').first().click();
    await page.locator('button[data-do=title][data-value=world]').click();
    await page.fill('#seed','2');
    await page.locator('button[data-do=begin]').click();
    await page.locator('#quick [data-value=market]').click();
    const panel=page.locator('#panel');
    if(canBuy){
      const before=await bag();
      await press(panel.locator('.stall [data-value=wood]').locator('../..').locator('.sell'));
      await page.waitForFunction(n=>__exile.p.bag.wood===n,before.wood-1);
    }
    await press(panel.locator('.stall [data-value=herb]'));
    const buy=panel.locator('button').filter({hasText:/^Buy 1$/}).first();
    const row=panel.locator('.row').filter({hasText:/· Here/}).first();
    await buy.scrollIntoViewIfNeeded();
    const before=await bag();
    const first=(await buy.evaluate(b=>JSON.parse(b.dataset.value))).price;
    const box=await buy.boundingBox(),x=box.x+box.width*.65,y=box.y+box.height/2;
    const point=()=>page.evaluate(([x,y])=>{
      const b=document.elementFromPoint(x,y)?.closest('button');
      return b&&{text:b.innerText,disabled:b.disabled};
    },[x,y]);
    const repeat=()=>touch?page.touchscreen.tap(x,y):page.mouse.click(x,y);
    const shot=step=>process.env.SHOTS&&page.screenshot({path:process.env.SHOTS+'/'+engine+'-'+width+'-'+step+'.png'});
    assert.equal(before.herb,1);
    await shot('one');
    assert.equal((await point()).text,'Buy 1');
    await repeat();
    await page.waitForFunction(()=>__exile.p.bag.herb===2);
    await row.locator('button').filter({hasText:/^Sell 2/}).waitFor();
    const after=await bag();
    assert.equal(after.coin,before.coin-first);
    await shot('two');
    const target=await point();
    const second=canBuy&&await buy.count()?await buy.evaluate(b=>JSON.parse(b.dataset.value).price):null;
    await repeat();
    if(canBuy&&target?.text==='Buy 1')await page.waitForFunction(()=>__exile.p.bag.herb===3);
    else await page.waitForTimeout(450);
    const end=await bag();
    console.log(engine,width,target,[before.herb,after.herb,end.herb],[before.coin,after.coin,end.coin]);
    assert.equal(end.herb,canBuy?3:2,'a second click at Buy 1 never sells the pack');
    assert.deepEqual(target,{text:'Buy 1',disabled:!canBuy});
    assert.equal(end.coin,before.coin-first-(second||0));
    assert.equal(await panel.locator('.scroll').evaluate(e=>e.scrollWidth>e.clientWidth+1),false);
    assert.deepEqual(errors,[]);
    await page.close();
  }
}finally{await browser.close();}
