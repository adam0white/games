// Exercise real buttons in two independent households. No test route or
// account access. Keep all browser storage in the disposable profile.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';

const pw=createRequire(process.env.PLAYWRIGHT?resolve(process.env.PLAYWRIGHT,'package.json'):import.meta.url)('playwright');
const [engine='chromium',address='http://127.0.0.1:4563']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['127.0.0.1','localhost'].includes(hostname));
assert(['chromium','webkit'].includes(engine));
const browser=await pw[engine].launch(engine==='chromium'?{channel:'chromium',args:['--enable-gpu','--enable-webgl']}:{});
try{
  for(const phone of [true,false]){
    const viewport=phone?{width:320,height:568}:{width:1340,height:788};
    const page=await browser.newPage({viewport,isMobile:phone,hasTouch:phone,deviceScaleFactor:1,reducedMotion:'no-preference'});
    page.setDefaultTimeout(15000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    // WebKit routes the verified local Unity blobs through the catch-all too.
    // Only intercept network traffic. A synthetic 204 is not a framework.
    await page.route(/^https?:/,r=>r.request().url().startsWith(origin+'/')?r.continue():r.fulfill({status:204}));
    const visible=selector=>page.locator(selector).filter({visible:true}).first();
    const click=loc=>phone?loc.tap():loc.click();
    const button=(id,value)=>visible('[data-do="'+id+'"]'+(value?'[data-value="'+value+'"]':''));
    const press=(id,value)=>click(button(id,value));
    const sample=value=>press('practice',value);
    const line=content=>page.locator('.practice:visible').filter({hasText:content}).waitFor();
    const fit=async()=>{
      const excess=await page.evaluate(()=>{
        const n=document.querySelector('#panel:not([hidden]) .scroll')||document.querySelector('#openingBody');
        return n.scrollWidth-n.clientWidth;
      });
      assert(excess<=1,'scrolled sideways by '+excess+' px');
    };
    const fingerprint=()=>page.evaluate(()=>{
      const {w,p}=__exile;
      return JSON.stringify([w.tick,p.title,p.bag,p.xp,p.story,w.market,w.annals,w.tech,w.built]);
    });
    await page.goto(origin+'/exile/?debug=1&labRunSource=agent&lesson=barley'+(phone?'':'&renderer=unity'));
    await line('15 barley left');await fit();
    await sample('barley|1|five');await line('Oda took 1 barley');await line('need 1 more barley');
    await sample('barley|2|keep');await line('Dena stopped');await line('Lev supplied 2 flatbread');await fit();
    await sample('barley');await sample('barley|1|five');await sample('barley|2|sell');
    await line('Dena supplied 3 rope');await line('Lev supplied 2 flatbread');
    await sample('barley');await sample('barley|1|four');await line('enough left for both shifts');
    await sample('barley|2|keep');await line('Dena supplied 3 rope');await fit();
    assert.equal(await page.evaluate(()=>new Promise((resolve,reject)=>{
      const r=indexedDB.open('exile:alder:residents');
      r.onsuccess=()=>{
        const q=r.result.transaction('households').objectStore('households').count();
        q.onsuccess=()=>{resolve(q.result);r.result.close();};
        q.onerror=()=>reject(q.error);
      };
    })),0,'practice must not save a household');
    await sample('list');await fit();
    await sample('bread');await sample('bread|1|eat');await line('Food +12');
    await sample('bread');await sample('bread|1|bake');await sample('bread|2|bread');await line('Food +40');await fit();
    await sample('sale');await sample('sale|1|buy');await sample('sale|2|fort');await line('earned 4 crowns');
    await sample('ren');await sample('ren|1|leave');await line('delivered 2');await fit();
    assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('exile:alder:slot'))),[]);
    await press('title','landing');await press('title','options');
    await click(visible('[data-fold=advanced] summary'));await press('setting','gain|.65');
    await button('setting','gain|1').waitFor();
    if(phone)await press('setting','scale|1.18');
    await press('title','landing');await press('new');await press('title','world');
    await page.locator('#seed').fill('11');await press('begin');
    await page.locator('#hud [data-do=use]').filter({hasText:'Mara'}).waitFor();
    await press('use');await page.waitForFunction(()=>__exile.view.talking);
    const conversation=page.getByRole('dialog',{name:'Seven sacks'});
    await conversation.waitFor();
    assert.equal(await conversation.count(),1,'the opening conversation has a name');
    assert.equal((await conversation.innerText()).match(/Seven sacks/g)?.length,1,'the active topic labels the conversation once');
    await click(visible('.choices button'));
    await button('panel','help').waitFor();
    const afterMara=await fingerprint();
    await press('panel','help');
    const name=page.locator('#panel .myLevel strong');
    await name.waitFor();
    assert(await name.evaluate(n=>n.textContent===__exile.p.title&&n.scrollWidth<=n.clientWidth+1),
      'your name must fit next to Level and crowns');
    await sample('ren');await sample('ren|1|gather');
    await line('You took 3 barley');await fit();
    assert.equal(await fingerprint(),afterMara);
    if(phone)await page.setViewportSize({width:568,height:320});
    await sample('list');await fit();
    await sample('sale');await sample('sale|1|buy');await sample('sale|2|crossing');
    await line('lost 2 crowns');await fit();
    assert.equal(await fingerprint(),afterMara);
    // Help should now lead to the next stop. Previewing the route must
    // not spend a cart fare, set off for the mill or advance a solo world.
    await sample('list');await fit();
    assert.doesNotMatch(await page.locator('#panel').innerText(),/Meet Mara by the fire/);
    await press('place','mill');
    await page.locator('#destination').waitFor();
    assert.equal(await page.locator('#destination').inputValue(),'mill');
    assert.equal(await fingerprint(),afterMara);
    await press('panel','pause');await press('panel','options');
    const canFull=await button('screen').count();
    if(canFull){
      await press('screen');
      await page.waitForFunction(()=>!!(document.fullscreenElement||document.webkitFullscreenElement));
      await visible('[data-do=screen]').filter({hasText:'Exit full screen'}).waitFor();
      await press('screen');
      await page.waitForFunction(()=>!(document.fullscreenElement||document.webkitFullscreenElement));
    }
    await click(visible('[data-fold=advanced] summary'));await press('setting','gain|1');
    await button('setting','gain|.65').waitFor();await fit();
    await press('close');await page.waitForFunction(()=>!__exile.panel);
    if(!phone)await page.waitForFunction(()=>__exile.view.engine==='unity');
    assert.deepEqual(errors,[]);
    console.log(engine,phone?'touch':'desktop','practice, speech, fold, return ok. Native fullscreen',canFull?'passed':'unavailable');
    await page.close();
  }
}finally{await browser.close();}
