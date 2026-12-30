// Start fresh households beside the working smith. The real player
// chooses the guided recipe and returns to the page with a single receipt.
import assert from 'node:assert/strict';
import pw from './browsers.mjs';
const [engine='chromium',address='http://127.0.0.1:4563']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['127.0.0.1','localhost'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
const browser=await pw[engine].launch();
try{
  for(const [late,last] of [[false,false],[true,false],[false,true]]){
    const page=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,isMobile:engine!=='firefox',serviceWorkers:'block'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(10000);
    await page.route(/^https?:/,r=>r.request().method()==='GET'&&new URL(r.request().url()).origin===origin?
      r.continue():r.fulfill({status:204}));
    await page.goto(origin+'/exile/?debug=1&atlas=1&labRunSource=agent');
    await page.locator('[data-do=new]:visible').first().waitFor();
    await page.evaluate(async ([late,last])=>{
      const {cabinet}=await import('./hf/cabinet.js');
      const {fresh}=await import('./hf/host.js');
      const {settle,move}=await import('./hf/playback.js');
      const {residentSpot}=await import('./frontier/economy.js');
      const s=settle({seed:1,difficulty:'hearth',...fresh}),{w}=s,p=w.players.p1;
      const {x,z}=residentSpot(w,'tam');
      Object.assign(p,{x:x+1,z});
      Object.assign(p.bag,last?{wood:2,iron:3,coal:1}:{wood:9,iron:9,coal:6});
      w.tech.push('kiln','smith');
      // Tam leaves for food on tick 250. The late lesson cannot finish.
      move(s,late?214:1,{});
      const files=await cabinet(1,undefined,false);
      await files.save(s);
    },[late,last]);
    await page.reload();
    await page.locator('[data-do=continue]:visible').first().tap();
    await page.locator('#quick [data-value=pack]').tap();
    await page.locator('#panel [data-value=craft]').tap();
    await page.locator('#panel .toolRow[data-value=hammer]').tap();
    // Reading the selected lesson is a deliberate second tap.
    await page.waitForTimeout(370);
    const make=page.getByRole('button',{name:/Make & equip with Tam/});
    assert.match(await make.getAttribute('aria-label'),/One Craft lesson per traveller/);
    assert.match(await make.evaluate(n=>n.closest('article').innerText),
      /materials, spent now[\s\S]*ends early, you keep the hammer/);
    await make.scrollIntoViewIfNeeded();
    const card=page.locator('.recipeGrid article').filter({hasText:'Sledgehammer'});
    const before=await card.boundingBox();
    await make.tap();
    const note=page.locator('#alert.receipt:visible').filter({hasText:late?/ended early/:/Give the head a tug/});
    await note.waitFor();
    assert.match(await note.innerText(),/Equipped · Alder · Sledgehammer · 42 damage/);
    assert(await note.evaluate(n=>n.getBoundingClientRect().bottom<=document.querySelector('.folioNav').getBoundingClientRect().top+1));
    const read=()=>page.evaluate(()=>{
      const {w,p}=__exile;
      return {tick:w.tick,start:p.since,goods:[p.bag.wood,p.bag.iron,p.bag.coal,p.stats.craft],
        bench:p.training.skills.bench??null,waiting:!!p.pendingPractice?.includes('bench')};
    });
    const result=await read();
    assert.deepEqual(result.goods,last?[0,0,0,1]:[7,6,5,1]);
    // At tick 214 the final hammer stroke falls on the ordinary HF
    // boundary at 250. One tick later it needs a new 125-tick window.
    const expected={minutes:9,ability:late?183:186};
    const pending=late&&result.start>214&&result.tick<result.start+125;
    assert.equal(result.waiting,pending,JSON.stringify(result));
    assert.deepEqual(result.bench,pending?null:expected);
    assert.equal(await page.locator('.stockFilters [aria-pressed=true]').innerText(),last?'Gear':'Ready');
    assert.equal(await card.getByRole('button',{name:'Make & equip',exact:true}).isDisabled(),last);
    assert.equal(await make.count(),0);
    assert(await card.evaluate(n=>document.activeElement===n),'no other action inherits the press');
    const after=await card.boundingBox();
    const view=await page.locator('#panel .scroll').boundingBox();
    const actionBox=await card.getByRole('button',{name:'Make & equip',exact:true}).boundingBox();
    assert.equal(await page.locator('.toolPage').getAttribute('data-tool-item'),'hammer');
    // The selected lesson was taller than the reading area and its
    // heading was clipped. The finished recipe now fits, so reveal the
    // complete updated quote at once rather than restore a clipped top.
    if(before.y>=view.y&&before.y+after.height<=view.y+view.height)
      assert(Math.abs(after.y-before.y)<2,'keep the recipe in place when it fits');
    else assert(after.y>=view.y-1&&after.y+after.height<=view.y+view.height+1,'complete updated recipe is visible');
    assert(actionBox.y>=view.y&&actionBox.y+actionBox.height<=view.y+view.height);
    const back=await page.locator('.toolBack:visible').boundingBox();
    if(before.y<view.y&&after.y+after.height-back.y<=view.height-16)
      assert(back.y>=view.y-1,'show the entire Recipes button when both it and the shorter quote fit');
    if(late){
      assert(result.start>=214&&result.start<250);
      await page.locator('#panel [data-do=close]:visible').first().tap();
      await page.waitForFunction(t=>__exile.w.tick>=t,result.start+125,{timeout:16000});
      const settled=await read();
      assert.deepEqual(settled.goods,result.goods);
      assert.deepEqual(settled.bench,expected);
      assert.equal(settled.waiting,false);
      console.log(engine,'Interrupted hammer',result,'settled',settled);
    }
    assert.deepEqual(errors,[]);
    await page.close();
  }
  console.log(engine,'PASS guided and interrupted hammer receipts.');
}finally{await browser.close();}
