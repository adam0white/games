// The admission is real, but this browser cannot open its first socket.
// Exercise the title and the retry controls before allowing it into the valley.
import assert from 'node:assert/strict';
import pw from './browsers.mjs';
import { setTimeout as delay } from 'node:timers/promises';

const [engine='chromium',address='http://127.0.0.1:4746']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['localhost','127.0.0.1'].includes(hostname));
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
        // Report a lost connection or a retained socket's version close
        // without sending an upgrade.
        queueMicrotask(()=>{
          if(this.readyState!==Native.CONNECTING)return;
          this.readyState=Native.CLOSED;
          if(fixture.retired){
            this.onclose?.(new CloseEvent('close',{code:4003,reason:'Reload the game and rejoin the party.'}));
            return;
          }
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
  // A stale page must not offer a Return which the Worker would reject.
  const reload=page.getByRole('button',{name:'Reload Exile',exact:true});
  await page.evaluate(()=>{retryFixture.retired=true;});
  await returnToParty.click();await reload.waitFor();
  assert(await reload.evaluate(b=>document.activeElement===b),'focus should move to Reload Exile');
  await press('title','landing');
  await page.getByRole('button',{name:'Begin your exile',exact:true}).waitFor();
  await press('title','party');await reload.waitFor();
  assert(await reload.evaluate(b=>document.activeElement===b),'Reload Exile should regain focus on returning to Party');
  assert.equal(await page.locator('#startPanel :is([data-do=resume],[data-do=host],[data-do=joiner])').count(),0);
  await advance(90_000);
  assert.equal(await attempts(),1,'incompatible socket retried');
  // The secure seat cookie may outlive the optional menu hint.
  await page.evaluate(()=>localStorage.removeItem('exile:alder:lastParty'));
  await reload.click();await returnToParty.waitFor();
  assert.equal(new URL(page.url()).hash,'');
  assert.equal(await attempts(),0,'the reload joined without a choice');
  assert.deepEqual(posts,['/exile-api/new','/exile-api/resume']);
  // An expired party still allows the player to host or enter a code.
  // Intercept once, then rejoin the real local room below.
  await page.route(origin+'/exile-api/resume',r=>r.fulfill({status:410,json:{error:'This party has expired.'}}),{times:1});
  await returnToParty.click();
  const title=page.locator('#startPanel');
  await title.getByRole('alert').filter({hasText:'This party has expired.'}).waitFor();
  assert.doesNotMatch(await title.innerText(),/Return opens your last party/);
  for(const action of ['host','joiner'])assert(await title.locator('[data-do='+action+']').isEnabled());
  assert(await returnToParty.evaluate(b=>document.activeElement===b));
  assert.equal(await attempts(),0);
  await page.evaluate(()=>{retryFixture.block=false;});
  const [resumed]=await Promise.all([page.waitForResponse(origin+'/exile-api/resume'),returnToParty.click()]);
  assert(resumed.ok());
  assert((await resumed.json()).id===seat,'Return to party changed the saved seat');
  await page.locator('#hud:visible').waitFor();
  await page.locator('#reconnect').waitFor({state:'hidden'});
  assert.equal(await attempts(),1,'one normal socket should restore the seat');
  assert.deepEqual(posts,['/exile-api/new','/exile-api/resume','/exile-api/resume','/exile-api/resume']);
  assert.deepEqual(errors,[]);
  console.log(engine,'PASS first admission, retry wait, hidden and focus, cancellation, update, explicit reload and same seat');
}finally{await browser.close();}
