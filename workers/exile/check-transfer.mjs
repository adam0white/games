// Real downloads cross browser engines without going through the simulation's
// JS API. Each action runs in an isolated context against the local static site.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { buffer } from 'node:stream/consumers';
const pw=createRequire(process.env.PLAYWRIGHT?resolve(process.env.PLAYWRIGHT,'package.json'):import.meta.url)('playwright');
const site=new URL(process.argv[2]||'http://127.0.0.1:4563');
assert(['127.0.0.1','localhost'].includes(site.hostname));
const versions={};
const overnight=process.argv.includes('--overnight');
async function check(engine,bytes){
  const browser=await pw[engine].launch(engine==='chromium'?{channel:'chromium',args:['--enable-gpu','--enable-webgl']}:{});
  try{
    versions[engine]=browser.version();
    const page=await browser.newPage({viewport:{width:1000,height:720},acceptDownloads:true});
    const errors=[];
    page.setDefaultTimeout(25000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.route(/^https?:/,r=>r.request().url().startsWith(site.origin+'/')?r.continue():r.fulfill({status:204}));
    const click=async(id,value)=>page.locator('[data-do="'+id+'"]'+(value?'[data-value="'+value+'"]':'')).filter({visible:true}).first().click();
    await page.goto(site.origin+'/exile/?labRunSource=agent');
    if(!bytes){
      await click('new');
      await click('title','world');
      await click('difficulty','hearth');
      await page.fill('#seed','3');
      await click('begin');
      await page.locator('#hud [data-do=use]').filter({hasText:'Mara'}).waitFor();
      await page.keyboard.press('t');
      await page.locator('#panel[data-page="camp"]').waitFor();
      await click('panel','market');
      await click('panel','prices');
      await click('loadRoute');
      await page.locator('#panel').waitFor({state:'hidden'});
      if(overnight){
        await click('panel','pause');await click('panel','camp');
        await page.getByRole('button',{name:'Rest until dawn'}).click();
        await page.waitForFunction(()=>document.querySelector('#panel').hidden,undefined,{timeout:60000});
      }
    }else{
      await click('title','slots');
      const put=async file=>page.setInputFiles('#householdFile',{name:'house.json',mimeType:'application/json',buffer:file});
      const broken=JSON.parse(bytes);
      broken.body+=' ';
      await put(Buffer.from(JSON.stringify(broken)));
      await page.locator('#alert').filter({hasText:'complete household'}).waitFor();
      assert.equal(await page.locator('button[data-do=adopt]').count(),0);
      await put(bytes);
      await click('adopt','1');
    }
    await page.locator('#hud').waitFor({state:'visible',timeout:overnight?60000:25000});
    await page.keyboard.press('Escape');
    await page.locator('details.gameFile summary').click();
    const [receipt]=await Promise.all([page.waitForEvent('download'),click('export')]);
    const raw=await buffer(await receipt.createReadStream());
    const w=JSON.parse(JSON.parse(raw).body);
    assert.equal(w.version,10);
    assert.equal(w.day,overnight?2:1);
    assert.doesNotMatch(raw.toString(),/alder-people|alder-ensemble|run-copy|"digest"/);
    assert.equal(w.seed,3);
    assert.equal(w.difficulty,'hearth');
    if(overnight)assert.equal(w.players.p1.bought['camp/grain'],undefined);
    else assert.equal(w.players.p1.bought['camp/grain'],4);
    assert.equal(w.players.p1.bag.coin,3);
    assert.equal(w.carriers.length,6);
    if(bytes){
      const old=JSON.parse(JSON.parse(bytes).body);
      assert.deepEqual(w.carriers,old.carriers);
      assert.deepEqual(w.market,old.market);
      assert.deepEqual(w.players.p1.bag,old.players.p1.bag);
      assert.deepEqual(w.players.p1.story,old.players.p1.story);
      assert(w.tick>=old.tick);
    }
    assert.deepEqual(errors,[]);
    return raw;
  }finally{await browser.close();}
}
for(const [from,to] of [['chromium','webkit'],['webkit','chromium']]){
  const source=await check(from);
  const result=await check(to,source);
  console.log(JSON.stringify({from,to,versions,bytes:[source.length,result.length],rejectedDamaged:true,restored:true}));
}
