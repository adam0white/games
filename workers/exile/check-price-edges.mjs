// A thin strip of the next purchase can be a valid hit target. Require
// a visible quote before moving money, including after the order folds up.
import assert from 'node:assert/strict';
import pw from './browsers.mjs';
const [engine='chromium',url='http://127.0.0.1:4563']=process.argv.slice(2);
const {hostname,origin}=new URL(url);
assert(['localhost','127.0.0.1'].includes(hostname));
assert(['webkit','chromium','firefox'].includes(engine));
const browser=await pw[engine].launch();
try{
  const p=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,isMobile:engine!=='firefox',serviceWorkers:'block'});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(10000);
  await p.route(/^https?:/,r=>r.request().method()==='GET'&&new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const panel=p.locator('#panel'),money=()=>panel.locator('.myPurse').evaluate(el=>parseInt(el.textContent,10));
  await p.goto(origin+'/exile/?labRunSource=agent&atlas=1');
  await p.locator('button[data-do=new]:visible').first().tap();
  await p.locator('[data-do=title][data-value=world]').tap();
  await p.fill('#seed','105379506');await p.locator('[data-do=begin]').tap();
  await p.locator('#quick [data-value=market]').tap();
  const trade=name=>panel.getByRole('button',{name});
  const purse=n=>panel.locator('.myPurse').filter({hasText:new RegExp('^\\s*'+n+'\\s+crowns')}).waitFor();
  await purse(15);
  const wood=trade(/Sell 1 Timber/i);
  await wood.scrollIntoViewIfNeeded();await wood.tap();await purse(17);
  // The starting traveller has no trade practice. Match the delivery
  // receipt to the displayed wage before checking the two edge taps.
  const request=panel.locator('.request');
  assert.match(await request.innerText(),/Give 2 stone.*Earn\s+16\s+crowns/is);
  await request.locator('button').filter({hasText:'Deliver'}).tap();
  // The filled request and new purse are part of the same redraw.
  await request.waitFor({state:'detached'});
  assert(await panel.locator('.myPurse').isVisible());
  assert.match(await panel.locator('.myPurse').innerText(),/^\s*33\s+crowns/);
  assert.equal(await panel.locator('.request').count(),0);
  async function sliver(b,top){
    const count=await money();
    const target=await b.evaluate(async(b,top)=>{
      const scroll=b.closest('.scroll'),head=b.closest('.stall').tHead;
      const rect=node=>node.getBoundingClientRect();
      // Start with the header pinned. Expose only the last or first 7px.
      const limits=rect(scroll);
      scroll.scrollTop=scroll.scrollHeight;
      const h=rect(head).height;
      scroll.scrollTop+=top?rect(b).bottom-limits.top-h-7:rect(b).top-limits.bottom+7;
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const box=rect(b),x=box.x+box.width/2,y=top?box.bottom-3:box.top+3;
      return {x,y,hits:b.contains(document.elementFromPoint(x,y)),
        visible:top?box.bottom-rect(head).bottom:rect(scroll).bottom-box.top};
    },top);
    assert.ok(target.hits&&target.visible>2&&target.visible<12,JSON.stringify(target));
    await p.touchscreen.tap(target.x,target.y);
    await panel.locator('.reviewPrice').waitFor();
    await p.touchscreen.tap(target.x,target.y);
    await p.waitForTimeout(410);
    assert.equal(await money(),count);
    assert.ok(await b.evaluate(b=>{
      const r=b.getBoundingClientRect();
      return r.top>b.closest('.stall').tHead.getBoundingClientRect().bottom-1&&
        r.bottom<b.closest('.scroll').getBoundingClientRect().bottom+1;
    }));
  }
  await sliver(trade(/Buy 1 Medicine/i),true);
  const herb=trade(/Buy 1 Yarrow/i);
  // The compact completed order leaves Yarrow fully visible at 568px.
  await p.setViewportSize({width:320,height:490});
  await sliver(herb,false);
  await herb.tap();await purse(24);
  await sliver(trade(/Sell 1 Medicine/i),true);
  await trade(/Sell 1 Medicine/i).tap();await purse(36);
  assert.deepEqual(errors,[]);
  console.log(engine,'hidden buys and sale preserved the purse, visible trades settled');
}finally{await browser.close();}
