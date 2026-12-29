// The admission is real, but this browser cannot open its first socket.
// Exercise the title and the retry controls before allowing it into the valley.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const [engine='chromium',address='http://127.0.0.1:4746']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['localhost','127.0.0.1'].includes(hostname));
const pw=createRequire(resolve(process.env.PLAYWRIGHT||resolve(import.meta.dirname,'../../lab'),'package.json'))('playwright');
assert(['chromium','webkit','firefox'].includes(engine));
const browser=await pw[engine].launch();
try{
  const page=await browser.newPage({viewport:{width:320,height:568},serviceWorkers:'block'});
  page.setDefaultTimeout(15000);
  const errors=[],posts=[];
  page.on('pageerror',e=>errors.push(e.name));
  page.on('request',req=>{
    if(req.method()==='POST'&&req.url().startsWith(origin+'/exile-api/'))posts.push(new URL(req.url()).pathname);
  });
  await page.route(/^https?:/,r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await page.addInitScript(()=>{
    const Native=window.WebSocket,fixture=window.retryFixture={block:true,attempts:0,failures:0};
    window.WebSocket=class {
      static CONNECTING=Native.CONNECTING;
      static OPEN=Native.OPEN;
      static CLOSING=Native.CLOSING;
      static CLOSED=Native.CLOSED;
      constructor(url,protocols){
        const target=new URL(url);
        if(target.host!==location.host||target.pathname!=='/exile-api/play')throw Error('Only the local party is available.');
        fixture.attempts++;
        if(!fixture.block)return new Native(url,protocols);
        this.readyState=Native.CONNECTING;
        // Report the browser's abnormal close without sending any upgrade.
        queueMicrotask(()=>{
          if(this.readyState!==Native.CONNECTING)return;
          this.readyState=Native.CLOSED;
          this.onerror?.(new Event('error'));
          this.onclose?.(new CloseEvent('close',{code:1006}));
          fixture.failures++;
        });
      }
      close(){this.readyState=Native.CLOSED;}
    };
  });
  await page.clock.install();
  const press=(id,v)=>page.locator('button[data-do="'+id+'"]'+(v?'[data-value="'+v+'"]':'')+':visible').first().click();
  const cancel=page.getByRole('button',{name:'Cancel retry',exact:true});
  const returnToParty=page.getByRole('button',{name:'Return to party',exact:true});
  const attempts=()=>page.evaluate(()=>retryFixture.attempts);
  const failures=()=>page.evaluate(()=>retryFixture.failures);
  const visibility=hidden=>page.evaluate(hidden=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:hidden});
    document.dispatchEvent(new Event('visibilitychange'));
    if(!hidden)window.dispatchEvent(new Event('focus'));
  },hidden);
  const advance=ms=>page.clock.fastForward(ms);
  async function partyTitle(){
    if(!await returnToParty.isVisible())await press('title','party');
    await returnToParty.waitFor();
  }

  await page.goto(origin+'/exile/?atlas=1&debug=1&labRunSource=agent');
  await press('title','party');await press('host');await press('title','world');
  await page.locator('#seed').fill('87201');
  const [admitted]=await Promise.all([page.waitForResponse(origin+'/exile-api/new'),press('begin')]);
  assert(admitted.ok(),'first-time admission failed');
  const seat=(await admitted.json()).id;
  await page.waitForFunction(()=>retryFixture.failures>0);
  // Advance the browser clock in bounded steps so each close can schedule
  // the following retry. No throttling or upgrade load hits the Worker.
  for(let n=0;n<16&&!await cancel.isVisible();n++){
    await advance(3000);
    await delay(100);
  }
  assert.equal(await failures(),7,'the initial failure and six quick retries should reach the long wait');
  assert.deepEqual(posts,['/exile-api/new']);
  await cancel.waitFor();
  const notice=await page.locator('#reconnect').boundingBox(),button=await cancel.boundingBox();
  assert(notice&&button&&notice.y+notice.height<button.y&&button.x>=0&&button.x+button.width<=320);
  assert(button.y+button.height<=568);
  assert.match(await page.locator('#reconnect').innerText(),/Reconnecting/i);
  assert.match(await page.locator('#reconnect').innerText(),/Next try/i);
  assert.equal(await page.locator('#hud').isVisible(),false);
  const beforeCancel=await attempts();
  await visibility(true);await advance(2000);
  assert.equal(await attempts(),beforeCancel,'hidden page opened another socket');
  await visibility(false);await delay(150);
  assert.equal(await attempts(),beforeCancel,'focus bypassed the admission wait');

  await cancel.click();
  await returnToParty.waitFor();
  assert(await returnToParty.evaluate(b=>document.activeElement===b),'focus should be on Return to party');
  await advance(90_000);await visibility(true);await visibility(false);await delay(150);
  assert.equal(await attempts(),beforeCancel,'a cancelled retry returned by itself');
  assert.deepEqual(posts,['/exile-api/new']);
  await returnToParty.waitFor();

  await page.reload();await partyTitle();
  await advance(90_000);await delay(150);
  assert.equal(await attempts(),0,'reload opened a socket without Return to party');
  assert.deepEqual(posts,['/exile-api/new']);
  await page.evaluate(()=>{retryFixture.block=false;});
  const [resumed]=await Promise.all([page.waitForResponse(origin+'/exile-api/resume'),returnToParty.click()]);
  assert(resumed.ok());
  assert((await resumed.json()).id===seat,'Return to party changed the saved seat');
  await page.locator('#hud:visible').waitFor();
  await page.locator('#reconnect').waitFor({state:'hidden'});
  assert.equal(await attempts(),1,'one normal socket should restore the seat');
  assert.deepEqual(posts,['/exile-api/new','/exile-api/resume']);
  assert.deepEqual(errors,[]);
  console.log(engine,'PASS first admission, retry wait, hidden and focus, cancellation, reload and same seat');
}finally{await browser.close();}
