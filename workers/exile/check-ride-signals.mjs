// Check the actual notice and UI. Intercept every upload in this process.
// Never send test records to the Lab. No browser data is retained.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {ENDPOINT} from '../../experiments/kit/lab.js';
import {BUILD,rideStages} from '../../experiments/exile/frontier/signals.js';

const [engine='chromium',address='http://127.0.0.1:4563']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['127.0.0.1','localhost'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
const pw=createRequire(resolve(process.env.PLAYWRIGHT||resolve(import.meta.dirname,'../../lab'),'package.json'))('playwright');
const browser=await pw[engine].launch();
try{
  for(const entry of ['title','off','direct']){
    const context=await browser.newContext({viewport:{width:1200,height:800},serviceWorkers:'block'});
    const page=await context.newPage(),stages=[],unexpected=[];
    const cors={'access-control-allow-origin':origin,'access-control-allow-headers':'content-type',
      'access-control-allow-methods':'POST'};
    await context.route('**/*',async r=>{
      const req=r.request(),url=new URL(req.url()),method=req.method();
      if(url.origin===origin&&method==='GET'&&!url.pathname.startsWith('/exile-api/'))return r.continue();
      if(url.href===ENDPOINT&&method==='OPTIONS')return r.fulfill({status:204,headers:cors});
      if(url.href===ENDPOINT&&method==='POST'){
        try{
          const {kind,game,build,runSource,data}=JSON.parse(gunzipSync(req.postDataBuffer()));
          assert.equal(game,'exile');
          assert.equal(build.a,BUILD);
          assert.equal(runSource,'agent');
          assert.equal(kind,'run');
          assert.equal(data.outcome,'between-runs');
          for(const e of data.events||[]){
            if(e.type!=='ride')continue;
            assert.deepEqual(Object.keys(e.data),['stage']);
            assert(rideStages.includes(e.data.stage));
            stages.push(e.data.stage);
          }
        }catch{unexpected.push('unexpected envelope');}
        return r.fulfill({status:200,headers:cors,json:{ok:true}});
      }
      unexpected.push(method);
      await r.abort();
    });
    await context.routeWebSocket('**/*',s=>{unexpected.push('socket');s.close();});
    await page.addInitScript(()=>localStorage.setItem('hf-lab-send-localhost','1'));
    const click=id=>page.locator('button[data-do=ride][data-value="'+id+'"]:visible').first().click();
    const at=name=>page.locator('#ride[data-stage="'+name+'"]').waitFor();
    await page.goto(origin+'/exile/?atlas=1&labRunSource=agent'+(entry==='direct'?'&lesson=ride':''));
    if(entry!=='direct'){
      await page.locator('#privacy .lab-notice:visible').waitFor();
      if(entry==='off')await page.locator('#privacy .lab-toggle input').uncheck();
      await click('start');
    }
    await at('walk');await click('parts');await at('parts');await click('chapter2');
    await at('offer');await page.keyboard.press('1');await at('result');
    await click('outlook');await page.locator('#rideBook[data-page=outlook]:visible').waitFor();
    await page.keyboard.press('Escape');await click('direct');await at('home');
    const expected=entry==='title'?['start','view-pause','skip','traded','view-outlook','direct','finished']:[];
    for(let i=0;i<50&&stages.length<expected.length;i++)await page.waitForTimeout(100);
    await page.waitForTimeout(300);
    assert.deepEqual(unexpected,[],entry);
    assert.deepEqual(stages.sort(),expected.sort(),entry);
    console.log(engine,entry,stages.length,'intercepted tutorial events');
    await context.close();
  }
}finally{await browser.close();}
