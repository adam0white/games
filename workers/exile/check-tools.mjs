// Walk from Greywood with the real controls. Only the 2.2 import is synthetic.
import assert from 'node:assert/strict';
import pw from './browsers.mjs';
import { settle } from '../../experiments/exile/hf/playback.js';
import { exported } from '../../experiments/exile/frontier/record.js';

const [engine='chromium',address='http://127.0.0.1:4692']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['127.0.0.1','localhost'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
const browser=await pw[engine].launch();
const errors=[];
async function journey(earlier){
  const page=await browser.newPage({viewport:{width:360,height:688},hasTouch:true,isMobile:engine!=='firefox',serviceWorkers:'block'});
  page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  const tap=selector=>page.locator(selector+':visible').first().tap();
  const close=()=>tap('#panel [data-do=close]');
  const pack=()=>tap('#quick [data-value=pack]');
  const guide='#panel #packFind';
  const use='#actions [data-do=use]';
  const text=selector=>page.locator(selector).innerText().then(t=>t.replace(/\s+/g,' ').trim());
  const state=()=>page.evaluate(()=>{
    const {p}=window.__exile;
    return {bag:p.bag,xp:p.xp,harvest:p.stats.harvest,craft:p.stats.craft,held:p.pact?.held,hand:p.gear.find(a=>a.id===p.worn.hand)};
  });
  const walk=async label=>{
    await tap('#hud [data-do=fire][data-value=orient]');
    await page.keyboard.down('w');
    try{await page.locator(use).filter({hasText:label}).waitFor();}
    finally{await page.keyboard.up('w');}
    assert.equal(await page.evaluate(()=>window.__exile.choices[0]?.label),label);
  };
  const settings=async enabled=>{
    await tap('#quick [data-value=pause]');
    await tap('#panel [data-value=options]');
    await tap('#panel .optionNav [data-value=access]');
    const option=n=>'#panel [data-value="findMaterials|'+n+'"]';
    assert.equal(await page.locator(option(enabled?0:1)).getAttribute('aria-pressed'),'true');
    await tap(option(enabled?1:0));
    assert.equal(await page.locator(option(enabled?1:0)).getAttribute('aria-pressed'),'true');
    await close();
  };
  const find=async key=>{
    const before=await state();
    await pack();
    assert.equal(await page.locator('#panel details').count(),0);
    await tap(guide);
    const chooser=page.getByRole('dialog',{name:'Find supplies',exact:true});
    assert.equal(await chooser.locator('button .itemIcon').count(),7);
    assert.equal(await chooser.locator('button[value=""]').count(),0);
    await page.keyboard.press('b');
    assert.equal(await chooser.locator('button:focus').getAttribute('value'),'grain');
    await chooser.getByRole('button',{name:'Cancel'}).tap();
    assert.equal(await page.locator(guide+':focus').count(),1);
    assert.deepEqual(await state(),before);
    await tap(guide);
    await chooser.locator('button[value="'+key+'"]').tap();
    await page.waitForFunction(()=>!window.__exile.panel);
    assert.deepEqual(await state(),before);
    assert.match(await text('#objective'),new RegExp('Find '+(key==='wood'?'timber':key)));
  };
  const harvest=async(key,amount)=>{
    const n=(await state()).bag[key];
    await tap(use);
    await page.waitForFunction(({k,n})=>window.__exile.p.bag[k]>n,{k:key,n});
    assert.equal((await state()).bag[key],n+amount);
  };
  const gear=async()=>{
    await pack();
    await tap('#panel [data-value=craft]');
    await tap('#panel [data-do=goods][data-value=kit]');
  };
  const make=async id=>{
    const project='#panel article[data-project='+id+']';
    if(!await page.locator(project).count())await tap('#panel .toolRow[data-value='+id+']');
    const card=await text(project);
    if(id==='axe')assert.match(card,/5 timber per tree.*Timber 4 2.*Stone 2 2.*Make & equip/);
    else assert.match(card,/2 iron or 4 stone.*Timber 2 1.*Stone 1 1.*Make & equip/);
    await tap(project+' [data-do=act]');
    await page.waitForFunction(id=>{
      const {p,panel}=window.__exile;
      return panel==='craft'&&p.gear.find(a=>a.id===p.worn.hand)?.type===id;
    },id);
    await close();
  };
  try{
    await page.goto(origin+'/exile/?debug=1&atlas=1&households=1&labRunSource=agent');
    if(earlier){
      const game=settle({seed:87201,difficulty:'hearth',lived:true});
      await page.setInputFiles('#householdFile',{name:'earlier.json',mimeType:'application/json',buffer:Buffer.from(exported(game.w,game.record))});
      await tap('button[data-do=adopt][data-value="1"]');
      await page.waitForFunction(()=>window.__exile?.playing&&window.__exile.ready);
      assert.deepEqual(await page.evaluate(()=>[window.__exile.w.lived,window.__exile.w.hf]),[1,undefined]);
      await gear();
      assert.equal(await page.locator('#panel .toolRow[data-value=stonePick]').count(),0);
      await tap('#panel .toolRow[data-value=axe]');
      assert.match(await text('#panel [data-project=axe]'),/2 more timber/);
      await tap('#panel .toolBack');
      await tap('#panel .toolRow[data-value=pick]');
      assert.match(await text('#panel [data-project=pick]'),/2 more iron or stone/);
      await close();
      await settings(true);
      await find('iron');
      assert.doesNotMatch(await text('#objective'),/pick/i);
      await walk('Mine iron');
      await harvest('iron',2);
      return;
    }
    await tap('[data-do=new]');
    await tap('[data-do=title][data-value=world]');
    await tap('[data-do=difficulty][data-value=hearth]');
    await page.fill('#seed','87201');
    await tap('[data-do=begin]');
    await page.locator(use).filter({hasText:'Talk to Mara'}).waitFor();
    await pack();
    assert.equal(await page.locator(guide).count(),0);
    await close();
    // Selling the starter barley makes the two-sack job a genuine shortage.
    await tap('#quick [data-value=market]');
    await tap('#panel [data-do=compare][data-value=grain]');
    await page.locator('#panel .compareLots button').filter({hasText:/Sell 3/}).tap();
    await page.waitForFunction(()=>!window.__exile.p.bag.grain);
    await close();
    await tap(use);
    await tap('#panel [data-value=assistance]');
    assert.equal(await page.locator('#panel .paidWork .findMaterial').count(),0);
    await page.getByRole('button',{name:/Review job/}).tap();
    await page.getByRole('button',{name:/Accept job/}).tap();
    await page.waitForFunction(()=>window.__exile.p.pact?.held);
    await close();
    await tap('#quick [data-value=journal]');
    const signed=await state();
    assert.equal(signed.held,10);
    assert.match(await text('#panel .jobTerms'),/You need 2 more/);
    await tap('#panel .jobTerms .findMaterial');
    assert.deepEqual(await state(),signed);
    assert.match(await text('#objective'),/Find barley/);
    await walk('Gather barley');
    await harvest('grain',3);
    assert.match(await text('#objective'),/Mara/);
    await walk('Talk to Mara');
    await tap(use);
    const hand=page.getByRole('button',{name:/Hand over goods/});
    if(!await hand.count())await tap('#panel [data-value=assistance]');
    await hand.tap();
    await page.waitForFunction(()=>!window.__exile.p.pact);
    const paid=await state();
    assert.equal(paid.bag.coin,signed.bag.coin+signed.held);
    assert.equal(paid.bag.grain,1);
    await close();
    // Spend the last stone. The hand action must still yield enough for a pick.
    await gear();
    await make('axe');
    await settings(true);
    await find('stone');
    await walk('Collect 1 stone');
    await harvest('stone',1);
    await find('iron');
    assert.match(await text('#objective b'),/Pick required/);
    await walk('Stone pick recipe');
    assert.ok(await page.evaluate(()=>!window.__exile.choices.some(a=>/^Mine/.test(a.label))));
    const before=await state();
    await tap(use);
    await page.locator('#panel [data-project=stonePick]').waitFor();
    assert.deepEqual(await state(),before);
    await make('stonePick');
    const made=await state();
    assert.equal(made.bag.wood,1);
    assert.equal(made.bag.stone,0);
    assert.match(await text(use),/Mine 2 iron/);
    await harvest('iron',2);
    assert.equal((await state()).hand.wear,made.hand.wear-1);
    await find('wood');
    await walk('Equip hewing axe');
    await tap(use);
    await page.locator(use).filter({hasText:/Cut 5 timber/}).waitFor();
    await harvest('wood',5);
    await find('stone');
    // Switching the guide off clears the bearing and hides the controls.
    await settings(false);
    assert.doesNotMatch(await text('#objective'),/Find stone|Quarry 4 stone/);
    await pack();
    assert.equal(await page.locator(guide).count(),0);
    await close();
    await settings(true);
    assert.doesNotMatch(await text('#objective'),/Find stone|Quarry 4 stone/);
  }finally{await page.close();}
}
try{
  await journey(false);
  await journey(true);
  assert.deepEqual(errors,[]);
  console.log(engine+' · first delivery, tools and gathering guide · earlier hand mining passed');
}finally{await browser.close();}
