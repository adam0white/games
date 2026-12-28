// A single traveller backgrounds the browser during a real local party
// request. Keep the response and cookie. Delay the socket until visibility.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const pw=createRequire(process.env.PLAYWRIGHT?resolve(process.env.PLAYWRIGHT,'package.json'):import.meta.url)('playwright');
const [engine='chromium',base='http://127.0.0.1:4564']=process.argv.slice(2);
const {origin,hostname}=new URL(base);
assert(['localhost','127.0.0.1'].includes(hostname));
const browser=await pw[engine].launch();
try{
  const page=await browser.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  page.setDefaultTimeout(10000);
  const errors=[],joins=[];
  let sockets=0;
  page.on('pageerror',e=>errors.push(e.name));
  page.on('request',req=>{
    if(req.method()==='POST'&&req.url().startsWith(origin+'/exile-api/'))joins.push(new URL(req.url()).pathname);
  });
  page.on('websocket',ws=>{if(new URL(ws.url()).pathname==='/exile-api/play')sockets++;});
  await page.route(/^https?:/,r=>r.request().url().startsWith(origin+'/')?r.continue():r.fulfill({status:204}));
  const press=(id,v)=>page.locator('button[data-do="'+id+'"]'+(v?'[data-value="'+v+'"]':'')).filter({visible:true}).first().tap();
  const visibility=hidden=>page.evaluate(hidden=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:hidden});
    document.dispatchEvent(new Event('visibilitychange'));
  },hidden);
  const ready=()=>page.waitForFunction(()=>__exile.playing&&__exile.ready);
  async function hideDuring(op,button){
    const url=origin+'/exile-api/'+op,prior=sockets;
    await page.route(url,async route=>{
      const response=await route.fetch();
      await visibility(true);
      await route.fulfill({response});
    },{times:1});
    const [response]=await Promise.all([page.waitForResponse(url),press(button)]);
    assert(response.ok());
    await page.waitForTimeout(450);
    assert.equal(sockets,prior,'no active seat while the sole traveller is hidden');
    assert.equal(await page.evaluate(()=>__exile.playing),false);
    await visibility(false);await ready();
    assert.equal(sockets,prior+1);
  }
  const current=()=>page.evaluate(()=>({id:__exile.p.id,opening:__exile.p.story.opening,grain:__exile.p.bag.grain,count:Object.keys(__exile.w.players).length}));
  await page.goto(origin+'/exile/?debug=1&atlas=1&labRunSource=agent');
  await press('title','party');await press('host');await press('title','world');
  await page.locator('#seed').fill('87201');
  await hideDuring('new','begin');
  await press('close');await press('use');
  await page.locator('.choices button').first().tap();
  await page.locator('[data-do=reply]').waitFor();
  const before=await current();
  assert(before.opening&&before.count===1);
  await visibility(true);
  await page.waitForTimeout(250);
  const tick=()=>page.evaluate(()=>__exile.w.tick);
  const frozen=await tick();
  await page.waitForTimeout(350);assert.equal(await tick(),frozen);
  await visibility(false);await ready();
  await page.waitForFunction(t=>__exile.w.tick>t,frozen);
  assert.equal(sockets,1);
  await page.reload();await press('title','party');
  await hideDuring('resume','resume');
  const after=await current();
  assert(after.id===before.id,'resume kept the same traveller');
  assert.equal(after.count,1);
  assert.equal(after.opening,before.opening);
  assert.equal(after.grain,before.grain);
  assert.deepEqual(joins,['/exile-api/new','/exile-api/resume']);
  // Background the page one microtask after constructing a real socket.
  // HTTP admission is complete. The browser has not emitted open yet.
  await page.reload();await press('title','party');
  await page.evaluate(()=>{
    window.WebSocket=class extends WebSocket{
      constructor(...args){
        super(...args);
        if(window.firstUpgrade)return;
        window.firstUpgrade=this;
        queueMicrotask(()=>{
          Object.defineProperty(document,'hidden',{configurable:true,value:true});
          document.dispatchEvent(new Event('visibilitychange'));
          window.cancelled=[WebSocket.CLOSING,WebSocket.CLOSED].includes(this.readyState);
        });
      }
    };
  });
  await press('resume');
  await page.waitForFunction(()=>typeof window.cancelled==='boolean');
  assert(await page.evaluate(()=>window.cancelled),'the pending socket survived backgrounding');
  await page.waitForTimeout(350);
  assert.equal(await page.evaluate(()=>__exile.playing),false);
  await visibility(false);await ready();
  assert.deepEqual(await current(),before);
  assert.deepEqual(joins,['/exile-api/new','/exile-api/resume','/exile-api/resume']);
  assert.deepEqual(errors,[]);
  console.log(engine,'PASS hidden join, upgrade, pause, resume, same seat and opening choice');
}finally{await browser.close();}
