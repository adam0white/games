// In a first play at Lambing Hill, buying a second timber with the pointer
// still in place sold the entire pack instead. Reproduce the same 1 -> 2
// change at camp using live quotes. No commands outside the controls.
import assert from 'node:assert/strict';
import pw from './browsers.mjs';

const [engine='chromium',address='http://127.0.0.1:4692']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['localhost','127.0.0.1'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
const browser=await pw[engine].launch();
try{
  for(const [width,height,canBuy] of [[1366,830,true],[360,660,true],[740,360,false],[1280,720,false],[320,568,false]]){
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
    if(width===320)await page.evaluate(()=>document.documentElement.style.setProperty('--text','1.18'));
    await page.locator('#quick [data-value=market]').click();
    const panel=page.locator('#panel');
    // Measure before a locator can scroll a clipped price into view.
    const visible=await panel.locator('.stall').evaluate(table=>{
      const rows=[...table.tBodies[0].rows],scroll=table.closest('.scroll');
      const top=table.tHead.getBoundingClientRect().bottom,bottom=scroll.getBoundingClientRect().bottom;
      return rows.filter(row=>row.querySelectorAll('button').length===3&&[...row.querySelectorAll('button')].every(b=>{
        const r=b.getBoundingClientRect();
        return r.top>=top-1&&r.bottom<=bottom+1&&r.height>=44&&r.width>=44&&
          b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
      })).length;
    });
    assert.ok(visible>=(width===320?1:width===740?2:4),width+' opens on '+visible+' full rows');
    if(width===320){
      // A quoted lot costs more than multiplying the first ask. Read the
      // totals, pay through the solo worker and return to the same filter.
      const back=panel.locator('[data-do=backPanel]');
      const section=id=>panel.locator('[data-do=readSection][data-value='+id+']');
      const shown=()=>panel.locator('.stall .compare').evaluateAll(bs=>bs.map(b=>b.dataset.value));
      const fit=async()=>{
        assert.equal(await panel.locator('details').count(),0);
        assert(await panel.locator('.scroll').evaluate(n=>[n,...n.querySelectorAll('button')].every(b=>b.scrollWidth<=b.clientWidth+1)));
      };
      const all=await shown();
      assert.equal(all.length,14);
      await fit();
      await press(panel.locator('[data-do=goods][data-value=food]'));
      const food=await shown();
      assert.deepEqual([...food].sort(),['bread','fish','grain','herb','meal','salve']);
      await press(panel.locator('[data-do=goods][data-value=work]'));
      assert.deepEqual(await shown(),all.filter(k=>!food.includes(k)));
      await press(section('board'));await fit();
      await press(back);
      assert.equal(await section('board').evaluate(b=>b===document.activeElement),true);
      await press(panel.locator('[data-do=goods][data-value=own]'));
      const before=await bag(),owned=all.filter(k=>before[k]>0);
      assert.deepEqual(await shown(),owned);
      await press(panel.locator('.compare[data-value=wood]'));await fit();
      assert.match(await panel.locator('.localQuote').innerText(),/You pay 4 · Stall pays 2/);
      await press(section('lots'));await fit();
      const three=panel.getByRole('button',{name:/Buy 3 Timber for 13 crowns/i});
      const start=await page.evaluate(()=>__exile.w.tick);
      await three.press('Enter');
      await page.waitForFunction(n=>__exile.p.bag.wood===n+3,before.wood);
      assert.equal(await page.evaluate(()=>__exile.w.tick),start,'a local trade takes no game time');
      assert.deepEqual(await bag(),{...before,wood:before.wood+3,coin:before.coin-13});
      await press(back);
      assert.match(await panel.locator('.paidAverage').innerText(),/4\.33 each/);
      await press(section('value'));
      assert.match(await panel.locator('.readingPage').innerText(),/Timber.*two other stalls/s);
      await press(back);await page.waitForTimeout(380);await press(back);
      assert.deepEqual(await shown(),owned);
      assert(await panel.locator('.compare[data-value=wood]').evaluate(b=>b===document.activeElement));
      assert.deepEqual(errors,[]);
      console.log(engine,'320 · filters, paid average, repriced lot, Back and large text passed');
      await page.close();continue;
    }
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
    const target=await point();
    const second=canBuy&&await buy.count()?await buy.evaluate(b=>JSON.parse(b.dataset.value).price):null;
    // Two taps on the same quote are one charge. A later press is a new order.
    await repeat();
    await page.waitForTimeout(380);
    assert.deepEqual(await bag(),after,'a double tap cannot execute the refreshed trade');
    await shot('two');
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
