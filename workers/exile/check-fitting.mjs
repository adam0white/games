// A new household fits public works in stages. On short phones keep the title,
// material cost, time and progress visible together. Resume a paused fitting.
import assert from 'node:assert/strict';
import pw from './browsers.mjs';

const [engine='webkit',base='http://127.0.0.1:4563',width='568',height='320']=process.argv.slice(2);
const {origin,hostname}=new URL(base);
assert(['127.0.0.1','localhost'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
const touch=+width<=740;
const browser=await pw[engine].launch();
try{
  const p=await browser.newPage({viewport:{width:+width,height:+height},hasTouch:touch,
    isMobile:touch&&engine!=='firefox',serviceWorkers:'block'});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(12000);
  await p.route(/^https?:/,r=>r.request().method()==='GET'&&new URL(r.request().url()).origin===origin?
    r.continue():r.fulfill({status:204}));
  await p.routeWebSocket('**/*',r=>r.close());
  const press=b=>touch?b.first().tap():b.first().click();
  const hit=s=>press(p.locator(s+':visible'));
  const panel=p.locator('#panel');
  const town=panel.locator('[data-do=panel][data-value=camp][aria-pressed=true]');
  const house=panel.locator('[data-project=house]');
  const close=panel.locator('.folioStatus [data-do=close]');
  const state=()=>p.evaluate(()=>{
    const {w,p,panel}=__exile;
    return {tick:w.tick,until:p.until,panel,lived:w.lived,stone:p.bag.stone,wood:p.bag.wood,grain:p.bag.grain,
      work:p.work,house:w.built.house,footing:w.sites?.house?.done.stone,fences:w.sites?.field?.done.wood};
  });
  async function visiblePress(button){
    const target=await button.evaluate(b=>{
      const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
      return r.width>=44&&r.height>=44&&r.top>=0&&r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&
        b.contains(document.elementFromPoint(x,y))?{x,y}:null;
    });
    assert(target,'unobscured 44px target');
    if(touch)await p.touchscreen.tap(target.x,target.y);else await button.click();
  }
  async function readable(){
    const visibility=await house.evaluate(card=>{
      const scroll=card.closest('.scroll').getBoundingClientRect();
      const shown=node=>{
        const r=node.getBoundingClientRect();
        return r.top>=scroll.top-1&&r.bottom<=scroll.bottom+1&&
          node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      };
      return {height:scroll.height,title:shown(card.querySelector(':scope>b')),
        parts:[...card.querySelectorAll('.workParts>*')].every(shown)};
    });
    if(+width>=540&&+width<=720&&+height>=320&&+height<=400){
      assert(visibility.parts&&visibility.title,'read whole project title and both material controls: '+JSON.stringify(visibility));
    }
    return visibility;
  }
  const reveal=loc=>loc.scrollIntoViewIfNeeded();
  async function directTown(){
    if(touch)await visiblePress(p.locator('#touchButtons [data-do=panel][data-value=camp]'));
    else await p.keyboard.press('t');
    await town.waitFor();
  }
  await p.goto(origin+'/exile/?debug=1&atlas=1&labRunSource=agent'+(touch?'&touch=1':''));
  await hit('[data-do=title][data-value=options]');
  await hit('#startPanel .optionNav [data-value=access]');
  await hit('[data-do=setting][data-value="scale|1.18"]');
  await hit('#startPanel [data-do=title][data-value=landing]');
  assert.equal(await p.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--text').trim()),'1.18');
  await hit('[data-do=new]');
  await hit('[data-do=title][data-value=world]');
  await hit('[data-do=difficulty][data-value=hearth]');
  await p.fill('#seed','1');await hit('[data-do=begin]');
  await p.locator('#hud:visible').waitFor();
  await hit('#quick [data-value=map]');
  await visiblePress(panel.locator('[data-do=panel][data-value=camp]'));
  await town.waitFor();
  const start=await state();
  assert.equal(start.lived,1);
  assert.equal(start.stone,2);
  await hit('#panel [data-do=siteWork][data-value=house]');
  await reveal(house.locator(':scope>b'));await reveal(house.locator('.workParts'));
  assert.match(await house.innerText(),/Lay footings · 2\.5 s\s+2 stone · Have 2/);
  const first=await readable();
  const footing=house.locator('.workParts button[data-value*=stone]');
  await visiblePress(footing);
  await panel.waitFor({state:'hidden'});
  await p.waitForFunction(()=>__exile.p.work?.material==='stone');
  assert.equal((await state()).stone,start.stone);
  await town.waitFor({timeout:15000});
  const done=await state();
  assert.equal(done.stone,0);
  assert.equal(done.footing,2);
  assert.equal(done.house,0);
  assert.equal(done.wood,start.wood);
  assert.equal(done.grain,start.grain);
  assert.equal(done.work,null);
  assert.match(await house.innerText(),/Longhouse · 1\/2 fitted[\s\S]*2 stone fitted[\s\S]*Raise rafters · 3\.5 s\s+6 timber · Have 4/);
  assert(await house.locator('.workParts button').isDisabled());
  assert.equal(await house.locator('progress').getAttribute('value'),'1');
  assert.equal(await house.getByRole('status').innerText(),'You fitted 2 stone.');
  const returned=await readable();
  assert(returned.title&&returned.parts,'keep the title and both parts visible on return');
  if(+width===568&&+height===320)
    assert(await panel.locator('.scroll').evaluate(n=>n.scrollTop>0),'keep the scrolled project on return');
  await visiblePress(close);
  await panel.waitFor({state:'hidden'});

  await directTown();
  await hit('#panel [data-do=siteWork][data-value=field]');
  const fences=panel.locator('[data-project=field] .workParts button[data-value*=wood]');
  await reveal(fences);await visiblePress(fences);
  await panel.waitFor({state:'hidden'});
  await p.waitForFunction(()=>__exile.p.work?.material==='wood');
  await directTown();
  const held=await state();
  assert(held.until>held.tick,'reopen before fitting completes');
  const resume=panel.locator('[data-do=finishWork]');
  assert.match(await resume.innerText(),/Finish work · \d\.\d s/);
  assert.equal(await panel.locator('[data-do=act]:enabled').count(),0);
  await p.waitForTimeout(500);
  assert.deepEqual(await state(),held,'solo menu pauses the fitting');
  await visiblePress(resume);
  await panel.waitFor({state:'hidden'});
  await town.waitFor({timeout:15000});
  const finished=await state();
  assert.equal(finished.wood,start.wood-3);
  assert.equal(finished.fences,3);
  assert.equal(finished.grain,start.grain);
  assert.equal(finished.work,null);
  await visiblePress(close);
  await panel.waitFor({state:'hidden'});
  assert.deepEqual(errors,[]);
  console.log(engine,width+'x'+height,'PASS quotes, fitted parts, return, close, pause and resume',JSON.stringify({first,returned}));
}finally{await browser.close();}
