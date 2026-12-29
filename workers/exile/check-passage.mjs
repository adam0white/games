// Serve experiments on loopback. Generate a file through ordinary decisions,
// then use the browser's file picker, worker, controls and save slot.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {choose,move,settle} from '../../experiments/exile/hf/playback.js';
import {context,interactions} from '../../experiments/exile/frontier/life.js';
import {conversation} from '../../experiments/exile/frontier/story/treaty.js';
import {currentGoal} from '../../experiments/exile/frontier/wayfinding.js';
import {bearing,distance,siteAt} from '../../experiments/exile/frontier/valley.js';
import {exported} from '../../experiments/exile/frontier/record.js';

const [engine='chromium',address='http://127.0.0.1:4563']=process.argv.slice(2);
const {origin,hostname,protocol}=new URL(address);
assert.equal(protocol,'http:');
assert(['localhost','127.0.0.1'].includes(hostname));
assert(['chromium','webkit'].includes(engine));
const pw=createRequire(resolve(process.env.PLAYWRIGHT||resolve(import.meta.dirname,'../../lab'),'package.json'))('playwright');

async function household(){
  const game=settle({seed:258,difficulty:'hearth',lived:true}),{w}=game,p=w.players.p1;
  const talk=async(npc,topic,key)=>{
    const choice=conversation(w,p,npc,context(w,p),topic).choices.find(c=>c.key===key);
    assert.ok((await choose(game,{kind:'choice',npc,choice:choice.id})).ok);
  };
  await talk('mara','opening','cart');
  assert.ok((await choose(game,{kind:'mount'})).ok);
  while(!interactions(w,p).some(a=>a.npc==='nell')){
    assert.ok(w.tick<1000,'lost the road to Nell');
    const yaw=bearing(p,currentGoal(w,p).point);
    move(game,2,{x:Math.sin(yaw),z:-Math.cos(yaw),yaw,sprint:true});
  }
  assert.equal(siteAt(p),'mill');
  await talk('nell','measure','loan');
  return Buffer.from(exported(w,game.record));
}

const file=await household(),phone=engine==='webkit';
const browser=await pw[engine].launch(phone?{}:{channel:'chromium',args:['--enable-gpu','--enable-webgl']});
try{
  const errors=[],viewport=phone?{width:390,height:780}:{width:1060,height:660};
  const page=await browser.newPage({viewport,isMobile:phone,hasTouch:phone,deviceScaleFactor:1,
    reducedMotion:phone?'reduce':'no-preference',serviceWorkers:'block'});
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(20000);
  await page.route('**/*',r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'?r.continue():r.fulfill({status:204}));
  const button=q=>page.locator(q).filter({visible:true}).first();
  const press=q=>phone?button(q).tap():button(q).click();
  const read=()=>page.evaluate(()=>{
    const {w,p,view}=window.__exile;
    return {x:p.x,z:p.z,coins:p.bag.coin,tick:w.tick,since:p.since,until:p.until,id:p.cart?.id,
      visible:view.actors?.get('cart-p1')?.visible,title:document.querySelector('#objective').innerText};
  });
  const ready=()=>page.waitForFunction(()=>window.__exile?.playing&&window.__exile.ready);
  await page.goto(origin+'/exile/?debug=1&households=1&labRunSource=agent&'+(phone?'atlas=1':'renderer=three'));
  await page.setInputFiles('#householdFile',{name:'mill.json',mimeType:'application/json',buffer:file});
  await press('[data-do=adopt]');
  await ready();
  const before=await read();
  await press('#quick [data-value='+(phone?'map':'journal')+']');
  if(phone)await page.locator('#destination').selectOption('crossing');
  const offer=phone?'.mapWays .cartAction':'#panel [data-do=questCart]';
  const cart=button(offer);
  const terms=JSON.parse(await cart.getAttribute('data-value'));
  const [now,dayTicks]=await page.evaluate(()=>[__exile.w.tick,__exile.w.dayLength]);
  // Derive the in-game time from the public length of a day. A fare of
  // zero still buys a timed seat. Wall time is not part of this reading.
  const minutes=(8*60+Math.floor((now+terms.ticks)*1440/dayTicks))%1440;
  const eta=[Math.floor(minutes/60),minutes%60].map(n=>String(n).padStart(2,'0')).join(':');
  const time=cart.locator('[data-arrival]');
  assert.equal(await time.getAttribute('data-arrival'),String(terms.ticks));
  assert.equal(await time.innerText(),eta);
  const label=await cart.getAttribute('aria-label');
  assert.ok(label.includes('Arrive '+eta),label);
  assert.equal(await cart.getAttribute('title'),label);
  assert.ok(await cart.evaluate(b=>b.scrollWidth<=b.clientWidth+1),'The complete quote fits the button');
  assert.equal(terms.fare,phone?3:0);
  assert.match(await button(offer).innerText(),phone?/Pay 3\s*crowns/:/Free/);
  await press(offer);
  await page.waitForFunction(()=>window.__exile.p.cart&&window.__exile.w.tick-window.__exile.p.since>=16);
  const moving=await read();
  assert.equal(moving.until-moving.since,terms.ticks);
  assert.ok(distance(before,moving)>6);
  assert.equal(moving.id,terms.id);
  assert.equal(moving.coins,before.coins-terms.fare);
  assert.match(moving.title,phone?/Cart.*Bell Ferry/:/Cart.*Greywood/);
  if(phone){
    await press('#actions [data-do=use]');
    await page.waitForFunction(()=>!window.__exile.p.cart);
    const stopped=await read();
    assert.equal(stopped.coins,before.coins-1);
    assert.ok(stopped.tick<moving.until);
  }else{
    assert.equal(moving.visible,true);
    await press('#quick [data-value=map]');
    await page.waitForTimeout(300);
    const paused=await read();
    await page.waitForTimeout(220);
    assert.equal((await read()).tick,paused.tick);
    const receipt=await page.locator('.roadLength').innerText();
    assert.match(receipt,/Arrival/);
    assert.ok(receipt.includes(eta),receipt);
    await press('button:has-text("Resume cart")');
    await page.waitForFunction(t=>window.__exile.w.tick>t,paused.tick+6);
    await press('#quick [data-value=pause]');
    await press('#panel [data-do=exit]');
    await press('[data-do=continue]');
    await ready();
    const resumed=await read();
    assert.equal(resumed.id,moving.id);
    assert.equal(resumed.until,moving.until);
    assert.ok(resumed.tick>paused.tick);
    await page.waitForFunction(()=>!window.__exile.p.cart,null,{timeout:40000});
    const landed=await read();
    assert.equal(siteAt(landed),'camp');
    assert.equal(landed.coins,before.coins);
    assert.ok(landed.tick>=moving.until);
    const arrived=await page.evaluate(()=>__exile.w.events.filter(e=>e.kind==='travel'&&e.actor==='p1').map(e=>e.t));
    assert.deepEqual(arrived,[moving.until]);
  }
  assert.deepEqual(errors,[]);
  console.log(engine,'PASS',phone?'map, seat, tap to stop, partial refund':'journal, seat, paused map, resume, save, continue, arrival');
}finally{
  await browser.close();
}
