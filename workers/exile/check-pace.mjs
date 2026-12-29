// A pace is never a movement command. Exercise the assigned keyboard
// shortcuts and the actual field input delivered to the simulation.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';

const [engine='chromium',base='http://127.0.0.1:4563']=process.argv.slice(2);
const {origin,hostname}=new URL(base);
assert(['127.0.0.1','localhost'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
const pw=createRequire(resolve(process.env.PLAYWRIGHT||resolve(import.meta.dirname,'../../lab'),'package.json'))('playwright');
const browser=await pw[engine].launch();
try{
  const page=await browser.newPage({viewport:{width:1280,height:800},serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(12000);
  await page.route(/^https?:/,r=>r.request().method()==='GET'&&new URL(r.request().url()).origin===origin?
    r.continue():r.fulfill({status:204}));
  const hit=s=>page.locator(s+':visible').first().click();
  const k=page.keyboard;
  const field=async()=>{
    await page.waitForFunction(()=>window.__exile?.playing&&__exile.ready&&!__exile.panel);
    await page.locator('#scene').focus();
  };
  const state=async(moving,run)=>{
    const got=await page.evaluate(()=>{
      const {control,p,w}=__exile;
      const input=control.read(w,p,0,false);
      return [Math.hypot(input.x||0,input.z||0)>.05,Boolean(input.sprint)];
    });
    assert.deepEqual(got,[moving,run]);
  };
  await page.goto(origin+'/exile/?debug=1&atlas=1&labRunSource=agent');
  await hit('[data-do=new]');
  await hit('[data-do=title][data-value=world]');
  await page.fill('#seed','42');
  await hit('[data-do=begin]');
  await field();
  await k.press('ShiftLeft');
  await k.down('w');await state(true,false);
  await k.down('ShiftLeft');await state(true,true);
  await k.up('ShiftLeft');await state(true,false);await k.up('w');
  await k.press('Escape');
  await hit('#panel [data-value=options]');
  const menu=page.locator('#panel details[data-fold=advanced]');
  assert.equal(await menu.getAttribute('open'),null);
  await menu.locator('summary').click();
  const mode=value=>'[data-value="keyboardRun|'+value+'"]';
  assert.equal(await page.locator(mode('hold')).getAttribute('aria-pressed'),'true');
  await hit(mode('toggle'));
  await k.press('ShiftLeft');await k.press('Escape');await field();
  await state(false,false);
  const prompt=page.locator('#actions .prompt');
  const first=await prompt.innerText();
  await k.press('q');assert.notEqual(await prompt.innerText(),first);
  await k.press('Shift+q');assert.equal(await prompt.innerText(),first);
  for(const chord of ['Shift+Equal','Shift+Tab']){
    await k.press(chord);await field();
    await k.down('ArrowUp');await state(true,false);await k.up('ArrowUp');
  }
  await k.press('ShiftLeft');await state(false,false);
  const hint=page.locator('#runMode');
  assert.match(await hint.innerText(),/Run selected/);
  await k.down('w');await state(true,true);await k.up('w');await state(false,false);
  await k.press('ShiftRight');
  assert.match(await hint.innerText(),/Walk selected/);
  await k.down('w');await state(true,false);await k.up('w');
  for(const blur of [false,true]){
    await k.press('ShiftLeft');await k.down('w');await state(true,true);
    if(blur)await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
    else await k.press('Escape');
    await k.up('w');
    if(await page.evaluate(()=>__exile.panel))await k.press('Escape');
    await field();
    assert.equal(await hint.textContent(),'');
    await k.down('w');await state(true,false);await k.up('w');
  }
  await page.reload();
  await hit('[data-do=title][data-value=options]');
  await hit('details[data-fold=advanced] summary');
  assert.equal(await page.locator(mode('toggle')).getAttribute('aria-pressed'),'true');
  assert.deepEqual(errors,[]);
  console.log(engine,'PASS hold, tap, chords, stationary, movement, focus loss, menu and reload');
}finally{await browser.close();}
