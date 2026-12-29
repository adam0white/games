// Ephemeral browser and synthetic households only. Exercise the actual file
// picker, replay worker, review dialog and both generations of save slots.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { settle, move, choose } from '../../experiments/exile/hf/playback.js';
import { exported } from '../../experiments/exile/frontier/record.js';
import { context } from '../../experiments/exile/frontier/life.js';
import { conversation } from '../../experiments/exile/frontier/story/treaty.js';

const [engine='chromium',base='http://127.0.0.1:4563']=process.argv.slice(2);
const site=new URL(base);
assert(['127.0.0.1','localhost'].includes(site.hostname));
assert(['chromium','webkit','firefox'].includes(engine));
const url=site.origin+'/exile/?atlas=1&households=1&debug=1&labRunSource=agent';
const pw=createRequire(process.env.PLAYWRIGHT?resolve(process.env.PLAYWRIGHT,'package.json'):import.meta.url)('playwright');

const game=settle({seed:17,difficulty:'hearth'}),p=game.w.players.p1;
const choice=conversation(game.w,p,'mara',context(game.w,p),'opening').choices.find(o=>o.key==='cart');
assert.ok((await choose(game,{kind:'choice',npc:'mara',choice:choice.id})).ok);
move(game,4,{});
const clean=exported(game.w,game.record),file=JSON.parse(clean),world=JSON.parse(file.body);
delete file.sum;
delete world.events;
delete world.players.p1.story.history[0].speaker;
world.players.p1.story.history[0].text='Replaced journal line.';
const damaged=JSON.stringify({...file,body:JSON.stringify(world)});
// Even a fresh checksum and a genuinely broken display cache cannot
// authorize another 999 crowns.
world.players.p1.bag.coin+=999;
const forged=exported(world,game.record);

const browser=await pw[engine].launch();
try{
  const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width:375,height:680},hasTouch:true});
  await ctx.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin===site.origin?r.continue():r.abort());
  const errors=[];
  async function tab(){
    const page=await ctx.newPage();
    page.setDefaultTimeout(20000);
    page.on('pageerror',error=>errors.push(error.message));
    page.on('dialog',async dialog=>{errors.push('Unexpected native dialog');await dialog.dismiss();});
    await page.goto(url);
    return page;
  }
  const upload=async(page,raw,slot=1)=>{
    await page.setInputFiles('#householdFile',{name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(raw)});
    await page.locator('button[data-do="adopt"][data-value="'+slot+'"]').click();
  };
  const enter=async page=>{
    await page.locator('dialog.importReview[open] button[value="accept"]').click();
    await page.waitForFunction(()=>window.__exile?.playing&&__exile.ready);
  };
  const page=await tab(),review=page.locator('dialog.importReview[open]');
  const slots=()=>page.locator('#opening[data-step=slots]').waitFor();
  const heads=()=>page.evaluate(async()=>{
    const {households}=await import('./frontier/households.js');
    return households();
  });
  await upload(page,damaged);
  await review.waitFor();
  assert.deepEqual(await heads(),[]);
  assert.equal(await review.locator(':focus').getAttribute('value'),'cancel');
  const copy=await review.innerText();
  assert.match(copy,/Day 1 · 08:00 · Tick 4/);
  assert.match(copy,/file checksum.*recent notices.*journal wording/);
  assert.doesNotMatch(copy,/Replaced journal line/);
  await page.keyboard.press('Escape');
  await slots();
  assert.deepEqual(await heads(),[]);

  await upload(page,damaged);
  await enter(page);
  assert.equal(await page.evaluate(()=>__exile.p.bag.coin),18);
  assert.equal(await page.evaluate(()=>__exile.p.story.history[0].text),p.story.history[0].text);
  assert.equal(await page.evaluate(()=>__exile.p.story.history[0].speaker),p.story.history[0].speaker);
  await page.reload();await slots();
  const [head]=await heads();
  assert.equal(head.seed,17);
  assert.equal(head.lived,undefined);
  assert.match(await page.locator('[data-do=continue][data-value="1"]').innerText(),/Earlier rules/);
  assert.match(await page.locator('#startPanel').innerText(),/New households gain speed with practice/);
  await page.locator('[data-do=title][data-value=landing]').click();
  assert.match(await page.locator('[data-do=new]').innerText(),/Get faster with practice/);
  await page.locator('[data-do=title][data-value=slots]').click();await slots();
  await upload(page,forged);await slots();
  assert.match(await page.locator('#alert').innerText(),/crowns or goods differ/);
  assert.deepEqual(await heads(),[head]);
  await upload(page,damaged);
  assert.match(await review.innerText(),/Replace Rowan \(Day 1\) in household 1/);
  await review.locator('[value=cancel]').click();await slots();
  assert.deepEqual(await heads(),[head]);
  await upload(page,clean);
  assert.doesNotMatch(await review.innerText(),/Rebuild/);
  await enter(page);
  assert.notEqual((await heads())[0].revision,head.revision);

  // A different tab replaces this slot after verification but before consent.
  await page.reload();
  await upload(page,damaged);await review.waitFor();
  const other=await tab(),newer=settle({seed:24,difficulty:'hearth'});
  await upload(other,exported(newer.w,newer.record));await enter(other);
  await page.bringToFront();
  assert.equal((await heads())[0].seed,24);
  await review.locator('[value=accept]').click();await slots();
  assert.match(await page.locator('#alert').innerText(),/Another tab saved/);
  assert.equal((await heads())[0].seed,24);

  // A full household hides any early-edition save in the same slot. The
  // other tab can create, advance or recover one without touching IndexedDB.
  for(const state of ['empty','saved','backup']){
    if(state==='backup')await other.evaluate(()=>{
      const key='exile:alder:slot-2';
      localStorage.setItem(key,localStorage.getItem(key).slice(0,-1));
    });
    await upload(page,damaged,2);await review.waitFor();
    const change=await other.evaluate(async()=>{
      const {newSave,loadSlot}=await import('./frontier/archive.js');
      const {createWorld,addPlayer,tick}=await import('./frontier/simulation.js');
      const seen=loadSlot(2),w=seen?.w||createWorld({seed:91,difficulty:'hearth'});
      if(!seen)addPlayer(w,'p1');
      tick(w);
      const error=newSave(2)(w);
      return {error,from:!seen?'empty':seen.backup?'backup':'saved',revision:loadSlot(2).revision};
    });
    assert.equal(change.error,'');assert.equal(change.from,state);
    await review.locator('[value=accept]').click();
    await page.waitForFunction(()=>__exile.playing||document.querySelector('#opening[data-step=slots]'));
    assert.equal(await page.locator('#alert').textContent(),
      'Household 2 changed during import. No save was replaced. Choose the file again.');
    assert.equal(await page.evaluate(async()=>(await import('./frontier/archive.js')).loadSlot(2).revision),change.revision);
    assert(!(await heads()).some(h=>h.slot===2));
    await page.locator('[data-do=continue][data-value="2"]').filter({hasText:'Early edition'}).waitFor();
  }
  await upload(page,clean,2);await enter(page);
  assert.equal((await heads()).find(h=>h.slot===2).seed,17);
  const fresh=settle({seed:23,difficulty:'road',lived:true});
  await page.reload();await slots();
  await upload(page,exported(fresh.w,fresh.record),2);await enter(page);
  await page.reload();await slots();
  assert.equal((await heads()).find(h=>h.slot===2).lived,1);
  assert.match(await page.locator('[data-do=continue][data-value="1"]').innerText(),/Earlier rules/);
  assert.doesNotMatch(await page.locator('[data-do=continue][data-value="2"]').innerText(),/Earlier rules/);
  assert.deepEqual(errors,[]);
  console.log(engine,'PASS recovery, Escape, cancel, replacement, reload, forged balance and stale full and early-edition slots');
}finally{await browser.close();}
