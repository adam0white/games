// Exercise the actual household authority. Press T before the animation
// finishes, as in the keyboard playthrough. No save fixture or clock shim.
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
    return {tick:w.tick,until:p.until,wood:p.bag.wood,grain:p.bag.grain,
      field:w.built.field,fence:w.sites?.field?.done.wood,tended:w.crop?.tended,warded:!!w.crop?.warded,panel};
  });
  async function town(){
    if(touch){
      await tap(page.locator('#quick [data-value=map]'));
      await tap(camp);
    }else await press('t');
    await page.locator('#panel[data-page=camp]:visible').waitFor();
  }
  async function work(id,button=action(id)){
    await tap(button);
    await panel.waitFor({state:'hidden'});
    await town();
    const held=await state();
    assert.ok(held.until>held.tick,'test did not reopen Town while the action was in progress');
    assert(await resume.isVisible(),'a paused player needs a way to finish the action');
    assert.match(await resume.innerText(),/Finish work.*\d\.\d s/);
    const usable=await resume.evaluate(b=>{
      const {x,y,width,height}=b.getBoundingClientRect();
      return width>=44&&height>=44&&x>=0&&y>=0&&x+width<=innerWidth+1&&y+height<=innerHeight+1&&
        b.contains(document.elementFromPoint(x+width/2,y+height/2));
    });
    assert(usable,'unobscured Finish work target');
    assert.equal(await panel.locator('[data-do=act]:enabled').count(),0);
    if(!touch)assert(await resume.evaluate(b=>b===document.activeElement));
    await page.waitForTimeout(1350);
    assert.deepEqual(await state(),held,'a solo menu always pauses the world');
    if(touch)await tap(resume);else await press('Enter');
    await panel.waitFor({state:'hidden'});
    return held;
  }
  await page.goto(origin+'/exile/?atlas=1&debug=1&labRunSource=agent');
  await tap(page.locator('[data-do=new]:visible').first());
  await tap(page.locator('[data-do=title][data-value=world]'));
  await page.fill('#seed','87201');await tap(page.locator('[data-do=begin]'));
  await page.locator('#hud:visible').waitFor();
  await town();
  const start=await state();
  const fence=await work('field',part('wood'));
  assert.equal(fence.wood,start.wood);
  await part('grain').waitFor();
  const half=await state();
  assert.equal(half.field,0);
  assert.equal(half.fence,3);
  assert.equal(half.wood,start.wood-3);
  assert.equal(half.grain,start.grain);
  assert.ok(half.tick>=fence.until);
  const planted=await work('field',part('grain'));
  assert.equal(planted.grain,start.grain);
  await action('sow').waitFor();
  const built=await state();
  assert.equal(built.field,1);
  assert.equal(built.fence,undefined);
  assert.equal(built.grain,start.grain-2);
  assert.equal(built.wood,start.wood-3);
  assert(await action('sow').isEnabled());
  assert(built.tick>=planted.until);
  const sown=await work('sow');
  assert.equal(sown.grain,start.grain-3);
  // Escape interrupts the planned return. It must pause immediately.
  await press('Escape');
  await page.locator('#panel[data-page=pause]:visible').waitFor();
  await press('Escape');
  await page.waitForFunction(()=>window.__exile.w.tick>=window.__exile.p.until+4);
  assert.equal((await state()).panel,null);
  await town();
  const tended=await work('water');
  assert(tended.tended);
  await action('sow0').filter({hasText:'Hang wind bells'}).waitFor();
  const before=await state();
  assert.equal(before.warded,false,'a return may not submit another action');
  assert.equal(before.wood,built.wood);
  await tap(action('sow0').filter({hasText:'Hang wind bells'}));
  await page.waitForFunction(()=>window.__exile.w.crop.warded);
  assert.equal((await state()).wood,0);
  assert.deepEqual(errors,[]);
  console.log(engine,device,'PASS paused work, explicit resume, Escape, return and wind bells');
}finally{await browser.close();}
