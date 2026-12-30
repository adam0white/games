// Local only. First run node scripts/exile-new-game-journey.mjs /tmp/earned.json
// with a fresh path. Pass the engine, local origin and that synthetic export.
// Compare the actual IndexedDB records before and after competing saves.
import assert from 'node:assert/strict';
import pw from './browsers.mjs';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
const [engine='chromium',base='http://127.0.0.1:4563',file,width='320',height='568']=process.argv.slice(2);
assert(['chromium','webkit','firefox'].includes(engine));
assert(file,'Pass the synthetic household export from scripts/exile-new-game-journey.mjs');
const url=new URL(base);
assert(['localhost','127.0.0.1'].includes(url.hostname));
const source=readFileSync(file);
const browser=await pw[engine].launch(),faults=[];
const screen={width:+width,height:+height};
const tag=engine+'-'+width;
try{
  const ctx=await browser.newContext({serviceWorkers:'block',viewport:screen,hasTouch:+width<750});
  await ctx.route('**/*',r=>r.request().url().startsWith(url.origin+'/')?r.continue():r.abort());
  const page=await ctx.newPage();
  page.on('pageerror',err=>faults.push(err.message));
  page.on('dialog',async d=>{faults.push('native dialog');await d.dismiss();});
  page.setDefaultTimeout(65000);
  const open=async(page)=>{await page.goto(url.origin+'/exile/?atlas=1&debug=1&labRunSource=agent&households=1');
    await page.waitForFunction(()=>window.__exile?.ready);
    await page.locator('#opening[data-step=slots]').waitFor();};
  const click=async(key,value)=>page.locator('button[data-do="'+key+'"]'+(value?'[data-value="'+value+'"]':'')).filter({visible:true}).first().click();
  const heads=async()=>page.evaluate(async()=>(await import('./frontier/households.js')).households());
  const step=async title=>page.locator('#opening[data-step="'+title+'"]').waitFor();
  const shot=async name=>{
    if(process.env.EXILE_SHOTS)await page.screenshot({path:resolve(process.env.EXILE_SHOTS,'ng-'+tag+'-'+name+'.png')});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  };
  const enter=async()=>page.waitForFunction(()=>window.__exile?.playing&&__exile.ready);
  const pause=async()=>{await click('panel','pause');await page.locator('#panel[data-page=pause] :is(.fileLink,section.gameFile)').waitFor();};
  const exit=async()=>{await click('exit');await step('landing');await click('title','slots');await step('slots');};
  const commitScreen=async(replace=false)=>{
    await click('inherit',1);await step('inherit');await shot('inherit');
    await click('takeCustom','seam');await step('branch');await shot('branch');
    assert.equal(await page.locator('#startPanel [data-do="overwrite"][data-value="1"]').count(),0);
    assert.equal(await page.locator('#startPanel [data-do="new"][data-value="1"]').count(),0);
    if(replace){await click('overwrite',2);await step('replace');await shot('replace');}
    await click('new',2);await step('origin');await click('title','world');await step('world');
    await page.locator('#seed').fill('92132');await shot('world');
  };
  const stale=async()=>{
    const before=await heads();
    await page.bringToFront();await click('begin');await step('slots');
    assert.match(await page.locator('#alert').innerText(),/Another tab saved/);
    assert.deepEqual(await heads(),before);
  };
  async function elsewhere(slot,fresh=false){
    const tab=await ctx.newPage();
    tab.setDefaultTimeout(65000);
    tab.on('pageerror',e=>faults.push(e.message));
    try{
      await open(tab);
      const tap=(id,v)=>tab.locator('button[data-do="'+id+'"]'+(v?'[data-value="'+v+'"]':'')).filter({visible:true}).first().click();
      if(fresh){
        await tap('new',slot);await tap('title','world');
        await tab.locator('#seed').fill('20501');await tap('begin');
      }else await tap('continue',slot);
      await tab.waitForFunction(()=>window.__exile?.playing&&__exile.ready);
      await tap('panel','pause');await tap('exit');
      await tab.locator('#opening[data-step=landing]').waitFor();
    }finally{await tab.close();}
  }
  try{
    await open(page);
    assert.equal(await page.locator('[data-do=inherit]').count(),0);
    await page.setInputFiles('#householdFile',{name:'test.json',mimeType:'application/json',buffer:source});
    await click('adopt',1);
    await enter();await pause();await exit();
    const [first]=await heads();
    assert.deepEqual(first.customs,['seam','tell']);
    await shot('households');
    await commitScreen();
    await elsewhere(1);
    const [original]=await heads();
    assert.notEqual(original.revision,first.revision);
    await stale(); // The source changed after selection.
    await commitScreen();
    await elsewhere(2,true);
    assert.equal((await heads())[1].seed,20501);
    await stale(); // The formerly empty slot now holds a new game.
    await commitScreen(true);
    await elsewhere(2);
    await stale(); // Replacement was confirmed against an older version.
    await commitScreen(true);
    await click('begin');await enter();
    await pause();
    const current=await page.evaluate(()=>{const {w,p}=__exile;return {seed:w.seed,lived:w.lived,custom:w.custom,g:p.story.generation,claims:p.story.opening,born:!!p.training};});
    assert.deepEqual(current,{seed:92132,lived:1,custom:'seam',g:1,claims:null,born:true});
    assert.equal(await page.evaluate(()=>__exile.w.hf),'5.3.1');
    const fresh=await heads();assert.equal(fresh.length,2);
    assert.deepEqual(fresh[0],original);
    assert.equal(fresh[1].hf,'5.3.1');
    assert.equal(fresh[1].rules,24);
    assert.equal(fresh[1].custom,'seam');assert.equal(fresh[1].customs,undefined);
    assert.notEqual(fresh[0].priceCopy,fresh[1].priceCopy);
    await exit();
    assert.doesNotMatch(await page.locator('[data-do=continue][data-value="2"]').innerText(),/2\.[23] rules|Earlier rules/);
    await click('continue','2');await enter();await pause();
    assert.equal(await page.evaluate(()=>__exile.w.custom),'seam');
    assert.equal(await page.evaluate(()=>__exile.w.hf),'5.3.1');
    assert.deepEqual((await heads())[0],original);
    assert.deepEqual(faults,[]);
    await exit();
    // A source can still change after the worker reads it and before
    // compression finishes. The destination must stay empty in that case.
    const result=await page.evaluate(async()=>{
      const {cabinet}=await import('./hf/cabinet.js');
      const {newGamePlus}=await import('./hf/playback.js');
      const {households}=await import('./frontier/households.js');
      const [parent,child]=await households();
      const from=await cabinet(1,parent.revision,true),to=await cabinet(3,undefined,false);
      const {fresh}=await import('./hf/host.js');
      const next=newGamePlus(from.session,{...fresh,seed:98331,difficulty:'hearth'},'seam');
      const changed=await from.save(from.session);
      let message='';
      try{await to.save(next,{slot:1,revision:parent.revision});}catch(e){message=e.message;}
      const after=await households();
      return {message,count:after.length,source:after[0].revision===changed.revision,child:after[1].revision===child.revision};
    });
    assert.match(result.message,/Another tab saved/);
    assert.deepEqual([result.count,result.source,result.child],[2,true,true]);
    assert.deepEqual(faults,[]);
    console.log('PASS',tag,'real file, one new household, source preserved, four stale writes rejected');
  }catch(error){
    if(process.env.EXILE_SHOTS)await page.screenshot({path:resolve(process.env.EXILE_SHOTS,'ng-'+tag+'-failure.png')});
    throw error;
  }
}finally{await browser.close();}
