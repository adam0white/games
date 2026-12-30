// One disposable household, real solo worker, touch and keyboard selection.
// The fixture supplies damaged equipment, an orb and materials. All spending
// and changes thereafter pass through the normal menu actions.
import assert from 'node:assert/strict';
import pw from './browsers.mjs';
const [engine='chromium',address='http://127.0.0.1:4563']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['127.0.0.1','localhost'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
const browser=await pw[engine].launch();
try{
  const page=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,isMobile:engine!=='firefox',serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(10000);
  await page.route(/^https?:/,r=>r.request().method()==='GET'&&new URL(r.request().url()).origin===origin?
    r.continue():r.fulfill({status:204}));
  await page.context().routeWebSocket('**/*',ws=>ws.close());
  await page.goto(origin+'/exile/?debug=1&atlas=1&labRunSource=agent');
  await page.locator('[data-do=new]:visible').first().waitFor();
  await page.evaluate(async()=>{
    const {cabinet}=await import('./hf/cabinet.js');
    const {fresh}=await import('./hf/host.js');
    const {settle,move}=await import('./hf/playback.js');
    const s=settle({seed:2,difficulty:'hearth',...fresh}),p=s.w.players.p1;
    p.gear.find(g=>g.id===p.worn.hand).wear=38;
    Object.assign(p.bag,{coin:15,stone:3,glass:1,iron:1,grain:4});
    p.artifacts.push('mine');
    move(s,1,{});
    const file=await cabinet(1,undefined,false);
    await file.save(s);
  });
  await page.reload();
  await page.locator('[data-do=continue]:visible').first().tap();
  await page.waitForFunction(()=>__exile.playing&&__exile.ready);
  const panel=page.locator('#panel');
  const press=async(button)=>{
    await button.tap();
    // A deliberate confirmation of the new selection is a fresh tap.
    await page.waitForTimeout(370);
  };
  const state=()=>page.evaluate(()=>{
    const {p,panel}=__exile;
    return {panel,bag:p.bag,gear:p.gear,worn:p.worn,craft:p.stats.craft};
  });
  const before=await state(),sword=before.gear.find(g=>g.id===before.worn.hand);
  const bow=before.gear.find(g=>g.type==='bow');
  const item=id=>panel.locator('.toolRow[data-value="'+id+'"]');
  const selected=id=>panel.locator('.toolPage[data-tool-item="'+id+'"]');
  const cost=section=>section.locator('.materialCost td').allInnerTexts();
  async function shot(name,section){
    if(!process.env.SHOTS)return;
    await section.scrollIntoViewIfNeeded();
    await page.screenshot({path:process.env.SHOTS+'/'+engine+'-'+name+'.png'});
  }
  await press(page.locator('#quick [data-value=pack]'));
  await press(panel.locator('.subTabs [data-value=gear]'));
  assert.equal(await panel.locator('.kitPiece').count(),0,'choosing a piece precedes its actions');
  await press(item(sword.id));
  assert.equal(await selected(sword.id).count(),1);
  assert.deepEqual(await state(),{...before,panel:'gear'});
  const repair=panel.locator('.toolSection').filter({has:page.getByRole('heading',{name:'Repair',exact:true})});
  assert.deepEqual(await cost(repair),['3','1','15','4']);
  await shot('repair',repair);
  await press(repair.getByRole('button',{name:/Repair ·/}));
  await page.waitForFunction(id=>__exile.p.gear.find(g=>g.id===id).wear===100,sword.id);
  assert.equal((await state()).bag.coin,11);
  assert.equal((await state()).bag.stone,2);
  assert.equal(await selected(sword.id).count(),1);
  assert.equal(await repair.count(),0);

  const fit=panel.locator('.toolSection').filter({has:page.getByRole('heading',{name:'Cinder orb',exact:true})});
  assert.deepEqual(await cost(fit),['1','1','1','1']);
  await shot('fitting',fit);
  page.once('dialog',dialog=>dialog.accept());
  await press(fit.getByRole('button',{name:'Fit Cinder orb'}));
  await page.waitForFunction(id=>__exile.p.gear.find(g=>g.id===id).orb?.key==='mine',sword.id);
  assert.equal((await state()).bag.glass,0);
  assert.equal((await state()).bag.iron,0);
  await press(panel.getByRole('button',{name:'Unequip',exact:true}));
  assert.equal(await panel.locator('[data-do=salvage]').count(),0,'the permanent fitting protects the piece');
  await page.keyboard.press('Escape');
  assert.equal(await selected('').count(),1);
  assert(await item(sword.id).evaluate(n=>document.activeElement===n));
  await press(item(bow.id));
  await press(panel.getByRole('button',{name:'Equip',exact:true}));
  await page.waitForFunction(id=>__exile.p.worn.hand===id,bow.id);
  await press(panel.getByRole('button',{name:'Unequip',exact:true}));
  await page.waitForFunction(()=>!__exile.p.worn.hand);
  page.once('dialog',dialog=>dialog.accept());
  await press(panel.locator('[data-do=salvage]'));
  await page.waitForFunction(id=>!__exile.p.gear.some(g=>g.id===id),bow.id);
  assert.equal((await state()).bag.stone,3);
  assert.equal(await selected('').count(),1);

  await press(panel.locator('.subTabs [data-value=craft]'));
  assert.equal(await panel.locator('.recipeGrid').count(),0,'the recipe catalogue cannot spend supplies');
  // The axe occupies the same screen coordinates as its newly revealed
  // Make button. An immediate second tap must not spend the materials.
  await press(item('axe'));
  const axe=panel.locator('[data-project=axe] .recipeActions button');
  assert(await axe.isEnabled());
  const action=await axe.boundingBox();
  await press(panel.locator('.toolBack'));
  const row=await item('axe').boundingBox();
  const left=Math.max(action.x,row.x),right=Math.min(action.x+action.width,row.x+row.width);
  const top=Math.max(action.y,row.y),bottom=Math.min(action.y+action.height,row.y+row.height);
  assert(right-left>4&&bottom-top>4,'fixture must place the new Make action under the repeated tap');
  const x=(left+right)/2,y=(top+bottom)/2;
  const supplies=await state();
  await page.touchscreen.tap(x,y);
  assert.equal(await selected('axe').count(),1);
  assert(await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.closest('[data-do=act]')?.textContent.includes('Make'),[x,y]));
  await page.touchscreen.tap(x,y);
  await page.waitForTimeout(420);
  assert.deepEqual(await state(),supplies,'a double tap on selection cannot make a piece');
  await page.keyboard.press('Escape');
  await press(item('bread'));
  const card=panel.locator('.recipeGrid [data-project=bread]');
  const make=card.getByRole('button',{name:'Make',exact:true});
  const ready=await state();
  for(let batch=1;batch<=2;batch++){
    assert.deepEqual(await cost(card),[String(ready.bag.grain-2*(batch-1)),'2']);
    await make.tap();
    await page.waitForFunction(n=>__exile.panel==='craft'&&__exile.p.stats.craft===n,ready.craft+batch);
    assert.equal((await state()).bag.grain,ready.bag.grain-2*batch);
    assert.equal((await state()).bag.bread,ready.bag.bread+2*batch);
    assert.equal(await selected('bread').count(),1);
  }
  assert(await make.isDisabled());
  assert.equal(await panel.locator('.stockFilters [aria-pressed=true]').getAttribute('data-value'),'supply');
  await page.keyboard.press('Escape');
  assert(await item('bread').evaluate(n=>document.activeElement===n));
  await page.keyboard.press('Escape');
  assert.equal((await state()).panel,null);
  assert.deepEqual(errors,[]);
  console.log(engine,'PASS repair, permanent fitting, dismantle, equipment focus, repeat craft and back navigation.');
}finally{await browser.close();}
