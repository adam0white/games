// Start at a real camp. Let an action complete or deliberately interrupt
// the planned return before the end. Only the player can spend supplies.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';

const [engine='chromium',url='http://127.0.0.1:4563',device='keyboard']=process.argv.slice(2);
const {hostname,origin}=new URL(url);
assert(['127.0.0.1','localhost'].includes(hostname));
assert(['chromium','firefox','webkit'].includes(engine));
const touch=device==='touch';
const pw=createRequire(resolve(process.env.PLAYWRIGHT||resolve(import.meta.dirname,'../../lab'),'package.json'))('playwright');
const browser=await pw[engine].launch(engine==='chromium'?{channel:'chromium'}:{});
try{
  const page=await browser.newPage({viewport:touch?{width:360,height:660}:{width:1240,height:768},
    hasTouch:touch,isMobile:touch&&engine!=='firefox',serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(7000);
  await page.route(/^https?:/,r=>r.request().method()==='GET'&&new URL(r.request().url()).origin===origin?
    r.continue():r.fulfill({status:204}));
  const press=key=>page.keyboard.press(key);
  const tap=button=>touch?button.tap():button.click();
  const panel=page.locator('#panel');
  const camp=panel.locator('[data-do=panel][data-value=camp]');
  const resume=panel.locator('[data-do=finishWork]');
  const action=id=>panel.locator('button[data-do=act][data-value*=\"\\\"id\\\":\\\"'+id+'\\\"\"]');
  const field=panel.locator('[data-project=field]');
  const part=key=>field.locator('.workParts button[data-value*="'+key+'"]');
  const state=()=>page.evaluate(()=>{
    const {w,p,panel}=window.__exile;
    return {tick:w.tick,until:p.until,part:p.work?.material,wood:p.bag.wood,grain:p.bag.grain,
      field:w.built.field,fence:w.sites?.field?.done.wood,tended:w.crop?.tended,warded:!!w.crop?.warded,panel};
  });
  async function town(){
    if(touch){
      await tap(page.locator('#quick [data-value=map]'));
      await tap(camp);
    }else await press('t');
    await page.locator('#panel[data-page=camp]:visible').waitFor();
  }
  await page.goto(origin+'/exile/?atlas=1&debug=1&labRunSource=agent');
  await tap(page.locator('[data-do=new]:visible').first());
  await tap(page.locator('[data-do=title][data-value=world]'));
  await page.fill('#seed','87201');await tap(page.locator('[data-do=begin]'));
  await page.locator('#hud:visible').waitFor();
  await town();
  const start=await state();
  const shot=id=>process.env.SHOTS&&page.screenshot({path:process.env.SHOTS+'/'+engine+'-'+device+'-'+id+'.png'});
  const position=()=>field.evaluate(b=>b.getBoundingClientRect().y);
  async function watch(id){
    await panel.waitFor({state:'hidden'});
    await page.waitForFunction(()=>__exile.p.motion==='work'&&__exile.p.until>__exile.w.tick);
    const during=await state();
    assert(!during.panel);
    await shot(id+'-work');
    return during;
  }
  async function back(held,id){
    // Each part settles on time. The view then stays on the new work for
    // 0.7 seconds before Town returns. Ordinary farm jobs return at once.
    if(held.part){
      const finish=await page.waitForFunction(due=>{
        const {w,p,panel}=window.__exile;
        if(w.tick>=due)return {tick:w.tick,work:p.work,panel};
      },held.until);
      const at=await finish.jsonValue();
      assert.ok(at.tick<=held.until+5,'late finish '+JSON.stringify(at));
      assert.equal(at.work,null);
      assert.equal(at.panel,null);
    }
    await panel.locator('[data-do=panel][data-value=camp][aria-pressed=true]').waitFor({timeout:5800});
    const seen=await state();
    assert.equal(seen.panel,'camp');
    const due=held.until+(held.part?14:0);
    assert.ok(seen.tick>=due&&seen.tick<=due+5,'returned at '+seen.tick+', due '+due);
    await page.waitForTimeout(350);
    assert.deepEqual(await state(),seen,'return did not pause solo time');
    assert.equal(await resume.count(),0);
    await shot(id+'-back');
    return seen;
  }
  await field.evaluate(b=>b.scrollIntoView({block:'center'}));
  const old=await position();
  await shot('field-before');
  await tap(part('wood'));
  const held=await watch('fence');
  assert.equal(held.field,0);
  assert.equal(held.wood,start.wood);
  const half=await back(held,'fence');
  assert.equal(half.fence,3);
  assert.equal(half.field,0);
  assert.equal(half.wood,start.wood-3);
  assert.equal(half.grain,start.grain);
  assert.ok(Math.abs((await position())-old)<3,'keep the fence in place');
  await tap(part('grain'));
  const seed=await watch('field');
  assert.equal(seed.grain,start.grain);
  const done=await back(seed,'field');
  assert.equal(done.field,1);
  assert.equal(done.fence,undefined);
  assert.equal(done.wood,start.wood-3);
  assert.equal(done.grain,start.grain-2);
  assert.ok(Math.abs((await position())-old)<3,'keep the field card in place');
  assert.ok(await action('sow').isEnabled());
  await tap(action('sow'));
  const sown=await back(await watch('sow'),'sow');
  assert.equal(sown.grain,0);
  assert.equal(sown.warded,false);assert.equal(sown.tended,false);
  await tap(action('water'));
  const water=await watch('water');
  // Taking control should keep the player in the world.
  await press('w');
  await page.waitForFunction(t=>__exile.w.tick>t+5,water.until);
  assert.equal((await state()).panel,null);
  await town();
  await tap(action('sow0').filter({hasText:'Hang wind bells'}));
  const bells=await watch('bells');
  await press('Escape');
  await page.locator('#panel[data-page=pause]:visible').waitFor();
  await press('Escape');
  await page.waitForFunction(t=>__exile.w.tick>t+5,bells.until);
  const last=await state();
  assert.equal(last.wood,0);assert.equal(last.panel,null);
  assert.ok(last.warded&&last.tended);
  assert.deepEqual(errors,[]);
  console.log(engine,device,'PASS automatic camp return, same project, one spend, resume, interrupt with movement and Escape');
}finally{await browser.close();}
