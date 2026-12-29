// Stage only the party races. The paid ride uses an independently walked
// household, a file import, the browser worker and ordinary journal controls.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {choose,move,settle} from '../../experiments/exile/hf/playback.js';
import {context} from '../../experiments/exile/frontier/life.js';
import {conversation} from '../../experiments/exile/frontier/story/treaty.js';
import {cartTicket} from '../../experiments/exile/frontier/cart.js';
import {itinerary} from '../../experiments/exile/frontier/roadbook.js';
import {siteAt,distance} from '../../experiments/exile/frontier/valley.js';
import {exported} from '../../experiments/exile/frontier/record.js';

const [engine='chromium',address='http://127.0.0.1:4563']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['localhost','127.0.0.1'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
const pw=createRequire(resolve(process.env.PLAYWRIGHT||resolve(import.meta.dirname,'../../lab'),'package.json'))('playwright');

async function household(){
  const game=settle({seed:87201,difficulty:'hearth'}),{w}=game,p=w.players.p1;
  const claim=conversation(w,p,'mara',context(w,p),'opening').choices.find(q=>q.key==='grain');
  assert((await choose(game,{kind:'choice',npc:'mara',choice:claim.id})).ok);
  for(const q of itinerary(w,p,'mill').points.slice(1)){
    while(!p.visited.includes('mill')&&distance(p,q)>1){
      assert(w.tick<1200,'lost the road to Barley Mill');
      const d=distance(p,q);
      move(game,1,{x:(q.x-p.x)/d,z:(q.z-p.z)/d,sprint:d>3&&p.stamina>10});
    }
  }
  assert.equal(siteAt(p),'mill');
  const home=cartTicket(w,p,'camp');
  assert.ok(home?.ticks>0&&!w.lived,'an earlier household books a timed return');
  assert((await choose(game,home)).ok);
  move(game,home.ticks,{});
  assert.equal(siteAt(p),'camp');
  return {file:exported(w,game.record),coins:p.bag.coin};
}

const browser=await pw[engine].launch();
try{
  const page=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,isMobile:engine!=='firefox',serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(20000);
  await page.route('**/*',route=>route.request().url().startsWith(origin+'/')&&route.request().method()==='GET'?route.continue():route.abort());
  const url=origin+'/exile/?atlas=1&debug=1&labRunSource=agent&touch=1';
  const quick=page.locator('#quick [data-value=journal]');
  const panel=page.locator('#panel'),lead=panel.locator('.leadQuest');
  const cart=lead.locator('[data-do=questCart]');
  const entry=panel.locator('.entry').filter({has:page.locator('[data-value=task-1-river]')});
  const site=async()=>page.evaluate(async()=>{
    const {siteAt}=await import('./frontier/valley.js'),{w,p,panel}=__exile;
    return [siteAt(p),p.bag.coin,panel,p.story.history.length,w.events.filter(q=>q.kind==='travel').length];
  });
  // Day one at 08:00. Use the world clock, independent of browser frame time.
  const clock=(tick,length)=>{
    const minutes=(480+Math.floor(1440*tick/length))%1440;
    return [Math.floor(minutes/60),minutes%60].map(n=>String(n).padStart(2,'0')).join(':');
  };
  async function terms(button,id,place,fare){
    const t=JSON.parse(await button.getAttribute('data-value'));
    assert.equal(t.id,id);
    assert.equal(t.fare,fare);
    assert.ok(Number.isSafeInteger(t.ticks)&&t.ticks>0);
    const [now,length]=await page.evaluate(()=>[__exile.w.tick,__exile.w.dayLength]);
    const when=clock(now+t.ticks,length);
    const eta=button.locator('[data-arrival]');
    assert.equal(await eta.getAttribute('data-arrival'),String(t.ticks));
    assert.equal(await eta.innerText(),when);
    const price=fare?'Pay '+fare+' crowns':'Free';
    const name=await button.getAttribute('aria-label');
    assert.ok(name.includes(place)&&name.includes('Arrive '+when)&&name.includes(price),name);
    assert.match(await button.innerText(),fare?new RegExp('Pay '+fare+'\\s*crowns'):/Free/);
    return t;
  }
  async function arrived(t,place){
    const moving=await page.waitForFunction(id=>{
      const {w,p}=__exile;
      if(p.cart?.id===id&&p.since<w.tick&&w.tick<p.until)
        return {since:p.since,until:p.until,clock:w.tick};
    },t.id);
    const {since,until,clock}=await moving.jsonValue();
    assert.equal(until-since,t.ticks);
    assert.ok(clock>since&&clock<until);
    await page.locator('#alert').filter({hasText:'Arrived · '+place}).waitFor({timeout:40000});
    const at=await page.evaluate(()=>__exile.w.events.filter(e=>e.kind==='travel'&&e.actor===__exile.p.id).at(-1)?.t);
    assert.equal(at,until,'the last tick of the quoted ride owns the arrival');
  }
  const {file,coins}=await household();
  await page.goto(url+'&households=1');
  await page.setInputFiles('#householdFile',{name:'errand.json',mimeType:'application/json',buffer:Buffer.from(file)});
  await page.locator('button[data-do=adopt][data-value="1"]').tap();
  await page.waitForFunction(()=>window.__exile?.playing&&__exile.ready);
  await page.evaluate(()=>document.documentElement.style.setProperty('--text','1.18'));
  await quick.tap();
  const start=await site();
  assert.equal(start[0],'camp');
  assert.equal(start[1],coins);
  assert.equal(await entry.locator('[data-do=pin]').count(),1);
  const outbound=await terms(cart,'mill','Barley Mill',3);
  // Simulate a party clock update on this button only. Keep the same focused
  // element, fare and duration while refreshing both forms of the arrival time.
  const reading=await cart.evaluate(async b=>{
    const {syncPanelReadings}=await import('./frontier/panels.js');
    const {w,p}=__exile,panel={page:'journal'},value=b.dataset.value;
    const later={...w,tick:w.tick+125,dayTime:w.dayTime+125};
    b.focus();
    syncPanelReadings({w:later,p,panel},b);
    const eta=b.querySelector('[data-arrival]').textContent;
    const result={eta,now:later.tick,length:w.dayLength,stable:b===document.activeElement&&b.dataset.value===value,
      name:b.getAttribute('aria-label'),title:b.title};
    syncPanelReadings({w,p,panel},b);
    return result;
  });
  assert.ok(reading.stable);
  assert.equal(reading.eta,clock(reading.now+outbound.ticks,reading.length));
  for(const label of [reading.name,reading.title])assert.ok(label.includes('Arrive '+reading.eta));
  assert.deepEqual(await terms(cart,'mill','Barley Mill',3),outbound);
  assert.equal(await cart.locator('use[href="#item-coin"]').count(),1);
  assert(await lead.evaluate(n=>n.scrollWidth<=n.clientWidth));
  const box=await cart.boundingBox();
  assert(box.width>=44&&box.height>=44);
  await cart.evaluate(b=>b.scrollIntoView({block:'center'}));
  await cart.tap();
  await arrived(outbound,'Barley Mill');
  const atMill=coins-outbound.fare;
  assert.deepEqual(await site(),['mill',atMill,null,start[3],start[4]+1]);
  await quick.tap();
  assert.match(await lead.innerText(),/following[\s\S]*The last sowing/i);
  assert.equal(await cart.count(),0);
  await page.keyboard.press('Escape');
  await page.keyboard.press('n');
  await entry.locator('[data-do=pin]').focus();
  await page.keyboard.press('Enter');
  const route=await site();
  assert.deepEqual(route,['mill',atMill,null,start[3],start[4]+1]);
  await page.keyboard.press('n');
  assert.match(await lead.innerText(),/A silent bell/);
  const onward=await terms(cart,'crossing','Bell Ferry',3);
  await cart.focus();
  await page.keyboard.press('Enter');
  await arrived(onward,'Bell Ferry');
  const atFerry=atMill-onward.fare;
  assert.deepEqual(await site(),['crossing',atFerry,null,start[3],start[4]+2]);
  await page.keyboard.press('m');
  await page.locator('#destination').selectOption('mill');
  const mapCart=panel.locator('.mapWays .cartAction');
  const quote=await terms(mapCart,'mill','Barley Mill',3);
  await mapCart.evaluate(b=>b.scrollIntoView({block:'center'}));
  await mapCart.tap();
  await arrived(quote,'Barley Mill');
  assert.deepEqual(await site(),['mill',atFerry-quote.fare,null,start[3],start[4]+3]);
  // Stage a changing quote and a stale quest while the journal is open.
  await page.goto(url+'&fixture=1');
  const tap=id=>page.locator('button[data-do='+id+']:visible').first().tap();
  await tap('new');
  await page.locator('[data-do=title][data-value=world]').tap();
  await page.locator('[data-do=difficulty][data-value=hearth]').tap();
  await page.locator('#seed').fill('87201');
  await tap('begin');
  await tap('use');
  await panel.locator('.choices button').first().tap();
  await panel.locator('[data-do=reply]').waitFor();
  await tap('close');
  await quick.tap();
  assert.equal(await panel.locator('[data-do=questCart]').count(),0,'unseen stops stay hidden');
  await page.keyboard.press('Escape');
  await page.evaluate(()=>__exile.p.visited.push('mill','crossing'));
  await quick.tap();
  const still=await site();
  // A party update can enable a disabled cart between repeat touches.
  const locked=await cart.boundingBox();
  const repeat=()=>page.touchscreen.tap(locked.x+locked.width/2,locked.y+locked.height/2);
  await cart.evaluate(b=>b.disabled=true);
  await repeat();
  await cart.evaluate(b=>b.disabled=false);
  await repeat();
  assert.deepEqual(await site(),still);
  await page.evaluate(()=>__exile.w.deceased=['nell']);
  await cart.focus();
  await page.keyboard.press('Enter');
  await page.locator('#alert').filter({hasText:'Your journal changed.'}).waitFor();
  assert.deepEqual(await site(),still);
  assert.match(await lead.innerText(),/Nell died[\s\S]*Track/);
  await page.evaluate(()=>__exile.p.skills.push('wind','rider','guide'));
  await lead.locator('[data-do=pin]').focus();
  await page.keyboard.press('Tab');
  assert(await cart.evaluate(b=>b===document.activeElement),'route and cart are adjacent tab stops');
  await page.keyboard.press('Enter');
  await page.locator('#alert').filter({hasText:'The road or fare changed.'}).waitFor();
  assert.deepEqual(await site(),still);
  assert.match(await cart.innerText(),/Free/);
  assert(await cart.evaluate(b=>b===document.activeElement),'a new price keeps keyboard focus on the same mission');
  // Only the bottom ten pixels of this second cart are visible. The first
  // tap must reveal the quote and leave the journal on this page.
  const next=entry.locator('[data-do=questCart]');
  const free=await terms(next,'crossing','Bell Ferry',0);
  const point=await next.evaluate(b=>{
    const s=b.closest('.scroll');
    s.scrollTop+=b.getBoundingClientRect().bottom-s.getBoundingClientRect().top-10;
    const r=b.getBoundingClientRect();
    return [r.left+r.width/2,r.bottom-4];
  });
  await page.touchscreen.tap(...point);
  await page.locator('#alert').filter({hasText:'Check the cost'}).waitFor();
  assert.deepEqual(await site(),still);
  const dest=await next.boundingBox();
  const x=dest.x+dest.width/2,y=dest.y+dest.height/2;
  await page.evaluate(()=>{
    window.presses=0;
    document.addEventListener('pointerdown',()=>window.presses++,true);
  });
  await page.touchscreen.tap(x,y);
  await page.touchscreen.tap(x,y);
  assert.equal(await page.evaluate(()=>window.presses),1,'a repeat must not pass through to the field');
  await arrived(free,'Bell Ferry');
  assert.deepEqual(await site(),['crossing',still[1],null,still[3],still[4]+1]);
  await quick.tap();
  assert.match(await lead.innerText(),/following[\s\S]*A silent bell/i,'a secondary mission stays active on arrival');
  assert.equal(await cart.count(),0);
  assert.deepEqual(errors,[]);
  console.log(engine,'PASS imported household, map and journal, timed ride, accessible arrival clock, exact fare, no forced speech, keyboard, changed desk and quote, free ride, disabled and repeat taps');
}finally{
  await browser.close();
}
