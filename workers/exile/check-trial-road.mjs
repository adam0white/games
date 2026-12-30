// All travel, mounting and decisions use the visible controls. The browser
// worker runs the same seeded HF household as a solo game.
import assert from 'node:assert/strict';
import pw from './browsers.mjs';
import {resolve} from 'node:path';

const [engine='chromium',address='http://127.0.0.1:4563',id='relay',device='desktop',view='map']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['localhost','127.0.0.1'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
assert(['relay','ferry'].includes(id));
assert(['map','three'].includes(view));
const phone=device==='phone',viewport=phone?{width:320,height:568}:{width:1100,height:736};
const browser=await pw[engine].launch(engine==='chromium'&&view==='three'?
  {channel:'chromium',args:['--enable-gpu','--enable-webgl']}:{});
try{
  const page=await browser.newPage({viewport,isMobile:phone&&engine!=='firefox',hasTouch:phone,serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(25000);
  await page.route('**/*',route=>route.request().url().startsWith(origin+'/')&&route.request().method()==='GET'?route.continue():route.abort());
  await page.goto(origin+'/exile/?debug=1&labRunSource=agent'+(view==='map'?'&atlas=1':'&renderer=three')+(phone?'&touch=1':''));
  const panel=page.locator('#panel'),goal=page.locator('#objective button');
  const touch=loc=>phone?loc.tap():loc.click();
  const button=(name,value)=>page.locator('button[data-do='+name+']'+(value?'[data-value='+value+']':'')+':visible').first();
  const activate=(name,value)=>touch(button(name,value));
  const press=key=>page.keyboard.press(key);
  const cdp=phone&&engine==='chromium'?await page.context().newCDPSession(page):null;
  const send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  async function start(){
    if(!phone){await page.keyboard.down('Shift');await page.keyboard.down('w');return;}
    const box=await page.locator('#stick').boundingBox();
    const x=box.x+box.width/2,y=box.y+box.height/2;
    if(cdp){await send('touchStart',{x,y});await send('touchMove',{x,y:y-66});}
    else{await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x,y-66);}
  }
  async function stop(){
    if(!phone){await page.keyboard.up('w');await page.keyboard.up('Shift');return;}
    if(cdp)await send('touchEnd');else await page.mouse.up();
  }
  const state=()=>page.evaluate(async()=>{
    const {trialGoal}=await import('./frontier/challenges.js');
    const {PLACES,distance,siteAt}=await import('./frontier/valley.js');
    const {FULL_REVISION}=await import('./frontier/simulation.js');
    const {p,w,panel,control,choices}=__exile,g=trialGoal(w,p);
    return {tick:w.tick,hf:w.version===FULL_REVISION,view:__exile.view.atlas?'map':'three',panel,site:siteAt(p),target:g?.site,time:g?.time,d:g&&Number(distance(p,PLACES[g.site]).toFixed(2)),
      action:choices[0]?.kind,label:choices[0]?.label,road:control.followingRoad,x:p.x,z:p.z,last:p.lastTrial,
      ride:p.mounted,swim:p.swimming,top:document.querySelector('#objective').innerText.replace(/\s+/g,' '),
      note:document.querySelector('#alert').innerText.replace(/\s+/g,' ')};
  });
  const shot=label=>process.env.EXILE_FRAMES&&page.screenshot({path:resolve(process.env.EXILE_FRAMES,[device,id,engine,label].join('-')+'.png')});
  await activate('new');
  await activate('title','world');
  await activate('difficulty','hearth');
  await page.locator('#seed').fill('87201');
  await activate('begin');
  await activate('use');
  await touch(panel.locator('.choices button').first());
  await panel.locator('[data-do=reply]').waitFor();
  await activate('close');
  await touch(page.locator('#quick [data-value=journal]'));
  await touch(panel.locator('.leadQuest [data-do=pin]'));
  if(phone)await activate('fire','mount');else await press('g');
  await page.waitForFunction(()=>__exile.p.mounted);
  await touch(page.locator('#quick [data-value=map]'));
  await touch(panel.locator('.subTabs [data-value=trials]'));
  const rescue=panel.locator('article').filter({hasText:'Salvage at Bell Ferry'});
  await rescue.getByText(/first failed rescue each day/).waitFor();
  assert.match(await rescue.innerText(),/up to 3 barley/);
  assert.equal(await rescue.locator('.itemLabel').filter({hasText:'barley'}).count(),1);
  assert.equal(await panel.getByText('Hold the road').count(),0,'Hearth keeps the armed defense out of the list');
  const pick=value=>panel.locator('[data-do=briefing][data-value='+value+']');
  await touch(pick('relay'));
  assert.match(await panel.innerText(),/The signal fires/);
  assert.doesNotMatch(await panel.innerText(),/costs the camp stall/);
  if(id==='ferry')await touch(pick(id));
  assert.equal(await page.evaluate(()=>!!(__exile.w.trial||__exile.p.ready)),false,'browsing never opts in');
  assert.equal(await pick(id).getAttribute('aria-pressed'),'true');
  const begin=panel.locator('[data-do=act]').filter({hasText:'Start'});
  assert.equal(await begin.count(),1);
  assert.deepEqual(JSON.parse(await begin.getAttribute('data-value')),{kind:'trial',id});
  await touch(begin);
  await page.waitForFunction(id=>__exile.w.trial?.id===id,id);
  const initial=await state();
  assert(initial.hf);
  assert.equal(initial.view,view);
  await shot('field');
  await page.evaluate(()=>{
    const alert=document.querySelector('#alert');
    window.receipts=[];
    new MutationObserver(()=>receipts.push(alert.innerText)).observe(alert,{childList:true,subtree:true});
  });
  const target=await goal.elementHandle();
  const stamp=()=>target.evaluate(node=>node.innerText);
  const hold=async()=>page.waitForFunction(([node,label])=>node.innerText!==label,[target,await stamp()]);
  if(phone){
    await goal.focus();await hold();
    assert(await target.evaluate(node=>node===document.activeElement));
    await touch(goal);
  }else{
    const b=await target.boundingBox();
    await page.mouse.move(b.x+b.width/2,b.y+b.height/2);
    await page.mouse.down();await hold();await page.mouse.up();
    assert(await target.evaluate(node=>node.isConnected));
  }
  const active=panel.locator('.leadQuest');
  await active.waitFor();
  await shot('active');
  assert.doesNotMatch(await panel.innerText(),/Show Greywood on map|One challenge at a time/);
  await touch(active.locator('[data-do=panel][data-value=map]'));
  await panel.locator('#destination').waitFor();
  assert.equal(await page.locator('#destination').inputValue(),initial.target);
  await shot('map');
  const preview=await state();
  assert(!preview.road);
  assert.deepEqual([preview.x,preview.z],[initial.x,initial.z]);
  assert.equal(preview.target,initial.target);
  const road=panel.locator('[data-do=trialWay][data-value^="road|"]');
  if(id==='relay')await touch(panel.locator('.subTabs [data-value=trials]'));
  await touch(road);
  await page.waitForFunction(()=>__exile.control.followingRoad);
  await page.waitForFunction(t=>__exile.w.tick>=t+4,(await state()).tick);
  const before=await state();
  assert.deepEqual([before.x,before.z],[initial.x,initial.z]);
  console.log('START',engine,device,id,JSON.stringify(before));
  let steps=0;
  for(;steps<12;steps++){
    if(steps){
      const prev=await state();
      assert.equal(prev.road,false);
      if(phone)await activate('fire','orient');else await press('r');
      await page.waitForFunction(()=>__exile.control.followingRoad);
    }
    await start();
    await page.waitForFunction(()=>!__exile.control.followingRoad,null,{timeout:32000});
    if(phone)await stop();
    const arrived=await state();
    console.log('Leg',steps+1,JSON.stringify(arrived));
    assert.equal(arrived.panel,null);
    assert.equal(arrived.action,'aid');
    assert(arrived.d<5.5);
    if(!steps){
      assert.equal(await page.locator('#compass .roadArrow').count(),0);
      await shot('first');
    }
    if(phone)await touch(page.locator('#actions [data-do=use]'));else await press('e');
    await page.waitForFunction(old=>{
      const t=__exile.w.trial;
      if(!t)return true;
      if(t.id==='relay')return t.step>old.step&&t.step<t.route.length;
      return t.saved<t.need&&!!t.carrying.p1!==old.carry;
    },{step:steps,carry:steps%2===1});
    if(!phone)await stop();
    const after=await state();
    assert.equal(after.panel,null);
    if(!steps){
      await page.waitForFunction(text=>receipts.some(s=>s.includes(text)),phone?'Face →':'R →');
      await shot('next');
    }
    if(after.last)break;
  }
  await page.waitForFunction(()=>__exile.p.lastTrial?.won);
  const result=await state();
  assert(result.last.contributed);
  assert.equal(result.view,view);
  assert.equal(result.last.id,id);
  if(id==='relay')assert.equal(steps+1,7);
  await shot('won');
  await touch(page.locator('#quick [data-value=journal]'));
  assert.match(await active.innerText(),/following[\s\S]*The last sowing/i);
  assert.deepEqual(errors,[]);
  console.log('PASS',engine,device,id,steps+1,JSON.stringify(result.last));
}finally{await browser.close();}
