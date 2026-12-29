// Verify that a catalogue item has the same picture in text, in the
// price picker and on the trade map. Inspect labels and rendered SVGs,
// not event handlers. An ordinary browse must never buy or sell anything.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

import { GOODS, goods } from '../../experiments/exile/frontier/progress.js';

const [engine='chromium',address='http://127.0.0.1:4692']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['localhost','127.0.0.1'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
const pw=createRequire(resolve(process.env.PLAYWRIGHT||resolve(import.meta.dirname,'../../lab'),'package.json'))('playwright');
const browser=await pw[engine].launch();
try{
  for(const [width,height,scale] of [[1366,830,1],[360,660,1],[740,360,1.18],[320,568,1.18]]){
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
    await page.evaluate(s=>document.documentElement.style.setProperty('--text',s),String(scale));
    const panel=page.locator('#panel');
    await press(page.locator('#quick [data-value=skills]'));
    await press(panel.locator('.studyNode[data-value=glean]'));
    const effect=panel.locator('.studyCard p').filter({hasText:'Take another unit'});
    assert.deepEqual(await effect.locator('.itemLabel').evaluateAll(labels=>
      labels.map(label=>[label.textContent,label.querySelector('use').getAttribute('href')])),
      [['barley','#item-grain'],['yarrow','#item-herb']]);
    await page.keyboard.press('Escape');
    await press(page.locator('#quick [data-value=market]'));
    const before=await bag();
    const labels=goods.map(k=>[k,GOODS[k].name]);
    const dialog=panel.locator('dialog.goodsDialog');
    const verify=async(trigger,k,title)=>{
      assert.equal(await dialog.count(),0);
      assert.equal(await trigger.getAttribute('value'),k);
      assert.equal(await trigger.innerText(),GOODS[k].name);
      assert.equal(await trigger.locator('svg.itemIcon use').getAttribute('href'),'#item-'+k);
      assert.equal(await trigger.getAttribute('aria-label'),title+' · '+GOODS[k].name);
      assert.ok((await trigger.boundingBox()).height>=44);
    };
    async function open(trigger,selected){
      await press(trigger);
      await dialog.waitFor();
      const rows=await dialog.locator('button[value]:not([value=""])').evaluateAll(bs=>bs.map(b=>{
        const svg=b.querySelector('.itemIcon'),use=svg.querySelector('use');
        return [b.value,b.innerText,use.getAttribute('href'),
          b.querySelectorAll('.itemIcon').length===1&&use.getBBox().width>0&&b.getBoundingClientRect().height>=44&&
          b.clientWidth>=b.scrollWidth-1&&svg.getBoundingClientRect().width>12];
      }));
      assert.deepEqual(rows,labels.map(([k,label])=>[k,label,'#item-'+k,true]));
      assert.equal(await dialog.locator('button[aria-pressed=true]').getAttribute('value'),selected);
      assert.equal(await dialog.evaluate(el=>el.contains(document.activeElement)&&el.scrollWidth<=el.clientWidth+1),true);
      if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+engine+'-'+width+'-'+selected+'.png'});
    }
    await press(panel.locator('.stall [data-value=herb]'));
    const prices=page.locator('#pricedGood');
    await verify(prices,'herb','Compare prices');
    await open(prices,'herb');
    await page.keyboard.press('End');
    assert.equal(await dialog.locator(':focus').getAttribute('value'),'glass');
    await page.keyboard.press('Escape');
    await verify(prices,'herb','Compare prices');
    assert.equal(await page.evaluate(()=>document.activeElement?.id),'pricedGood');
    await open(prices,'herb');
    await page.keyboard.press('r');
    await page.keyboard.press('Enter');
    await verify(prices,'rope','Compare prices');
    await press(panel.locator('[data-do=tradeMap]'));
    const map=page.locator('#mapGood');
    await verify(map,'rope','Goods on map');
    await open(map,'rope');
    await press(dialog.locator('[value=salve]'));
    await verify(map,'salve','Goods on map');
    await open(map,'salve');
    await press(dialog.locator('[aria-label=Cancel]'));
    await verify(map,'salve','Goods on map');
    assert.deepEqual(await bag(),before);
    // A phrase can be split across speaker and price spans. Running the
    // decorator again must leave labels, screen reader text and counts intact.
    const copy=await page.evaluate(async()=>{
      const {illustrate}=await import('./frontier/goods-art.js');
      const root=document.createElement('section');
      root.innerHTML='<p class="speech">I need 2 barley. I can pay 3 crowns.</p>'+
        '<button>Make medicine with 2 yarrow</button><p>Barley Mill, Crown Arch, Iron oath, the crown, arrow keys.</p>'+
        '<p>Fish stew, flatbread and river glass. <em data-plain>3 timber</em></p>'+
        '<p>Barley Vale, Charcoal kiln, Stone by stone, the stone road, the Crown’s seal.</p>'+
        '<p>See how the grain forks at that knot? Bread on a ship. Wood grain, wild herbs and coins.</p>'+
        '<p>W A S D or arrows. Use the arrows to select an action. Red arrows. Left arrow.</p>'+
        '<p>Buy timber or arrows. Use the arrows to hunt. One crown. <span data-plain>Barley</span></p>';
      const old=root.textContent;
      illustrate(root);illustrate(root);
      return [old===root.textContent,...Array.from(root.querySelectorAll('use'),u=>u.getAttribute('href'))];
    });
    assert.deepEqual(copy,[true,'#item-grain','#item-coin','#item-salve','#item-herb','#item-meal','#item-bread','#item-glass',
      '#item-wood','#item-arrow','#item-arrow','#item-coin']);
    assert.deepEqual(errors,[]);
    console.log(engine,width,height,scale,labels.length,'goods · compare, map, cancel, browse, text OK');
    await page.close();
  }
}finally{await browser.close();}
