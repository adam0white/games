// Interrupt the entry before any household opens. Recover the same private
// invitation. Do not join, create a room, or contact a public service.
import assert from 'node:assert/strict';
import pw from './browsers.mjs';
const [engine='chromium',address='http://127.0.0.1:4563']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['localhost','127.0.0.1'].includes(hostname));
assert(['chromium','webkit'].includes(engine));
const browser=await pw[engine].launch();
try{
  for(const slow of [false,true]){
    const page=await browser.newPage({viewport:{width:320,height:568},serviceWorkers:'block'});
    const calls=[],errors=[];
    let attempts=0,release;
    const held=new Promise(resolve=>{release=resolve;});
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.pathname.startsWith('/exile-api/'))calls.push(url.pathname);
      if(url.origin!==origin||route.request().method()!=='GET')return route.abort();
      if(url.pathname==='/exile/frontier/main.js'&&++attempts===1){
        if(!slow)return route.abort('connectionreset');
        await held;
      }
      await route.continue();
    });
    const code='2222222222';
    await page.goto(origin+'/exile/?atlas=1&debug=1&labRunSource=agent#party='+code,{waitUntil:'commit'});
    const retry=page.getByRole('button',{name:'Reload Exile',exact:true});
    if(slow){
      await page.locator('#loading').waitFor();
      assert(!await retry.isVisible());
    }
    await retry.waitFor({timeout:slow?13500:3500});
    assert.equal(attempts,1);
    assert(!await page.evaluate(()=>!!window.__exile));
    if(slow)release();
    else await retry.click();
    await page.locator('#opening [data-value=join]').click({timeout:15000});
    assert.equal(await page.locator('#code').inputValue(),code);
    assert.equal(new URL(page.url()).hash,'');
    assert.equal(attempts,slow?1:2);
    assert(!await retry.isVisible());
    assert(!await page.evaluate(()=>__exile.playing));
    assert.deepEqual(calls,[]);
    assert.deepEqual(errors,[]);
    console.log('PASS',engine,slow?'Late script completes without reload':'One retry after a dropped script','· invite kept, no admission');
    await page.close();
  }
}finally{await browser.close();}
