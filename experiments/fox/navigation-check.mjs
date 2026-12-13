import assert from 'node:assert/strict';
import {beginSwipe,moveSwipe,finishSwipe} from './navigation.js';
import {page,through} from './harness.mjs';
import {oldSave} from './fixtures.mjs';
import {boxFaults} from './layout.js';

// Read the placement sent to CSS by the actual page. An unseen toast
// still owns its row, and the moving films must meet on the same pixel.
function dragBoxes(get,w,h){
  const box=id=>{
    const prop=k=>Number.parseFloat(get(id).style['--floor-'+k]);
    const left=prop('x'),top=prop('y');
    return {left,top,right:left+prop('w'),bottom:top+prop('h')};
  };
  const fixed=['travel','climb','places','discovery','playNext','moonTale','tryPart','wicks','cloth','seats']
    .filter(id=>id==='discovery'||!get(id).hidden)
    .map(id=>({box:box(id),control:true,name:id,label:id}));
  const bounds={left:0,top:0,right:w,bottom:h};
  assert.deepEqual(boxFaults(bounds,fixed),[],w+' held drag');
  const a=box('stage'),b=box('neighbour');
  assert.deepEqual(a,b);
  const shift=id=>parseFloat(get(id).style.transform.split('(')[1])*w/100;
  assert.equal(get('theatre').dataset.moving,'slide');
  assert.ok(shift('stage')<0 && shift('neighbour')>0);
  assert.ok(Math.abs(a.right+shift('stage')-b.left-shift('neighbour'))<.01);
  assert.ok(a.top>=0 && a.bottom<=h);
}
const point=(clientX,clientY=100,timeStamp=0)=>({clientX,clientY,timeStamp,isPrimary:true,button:0,pointerId:1});
for(const x of [0,23,297,319])assert.equal(beginSwipe(point(x),320),null);
for(const x of [24,296])assert.ok(beginSwipe(point(x),320));
for(const [x,ms,dir] of [[81,600,0],[80,600,1],[200,60,1],[214,15,0]]){
  const p=beginSwipe(point(240),320);
  assert.equal(finishSwipe(p,point(x,100,ms)),dir);
}
const vertical=beginSwipe(point(240),320);
moveSwipe(vertical,point(220,141,30));
assert.equal(finishSwipe(vertical,point(20,141,105)),0);
const save=oldSave();
const seed=()=>JSON.stringify({...save,at:Date.now()});
for(const [w,h,motion] of [[320,568,'full'],[414,725,'reduced']]){
  const p=await page(w,h,new Map([['fox:run:v1',seed()],['fox:set:motion',motion],['fox:set:layout','classic']]));
  through(p);p.frame();
  const {get,state}=p,swipe=()=>{
    p.event('down',w*.85,document);p.frame();
    p.event('move',w*.42,document);
  };
  p.frames(310);
  assert.equal(get('bridge').textContent,W.swipeOnce);
  const key=key=>window.fire('keydown',{key,preventDefault(){}});
  assert.equal(get('marks').children.at(-1).dataset.stop,'locked');
  assert.ok(!get('marks').children.at(-1).title.includes('Call'));
  get('marks').children.at(-1).click();
  assert.match(get('bridge').textContent,/Locked/);
  swipe();
  assert.equal(get('theatre').dataset.moving,motion==='full'?'slide':'fade');
  p.event('up',w*.2,document);p.frame();
  assert.equal(state().run.job,2);
  assert.equal(get('marks').children[1].getAttribute('aria-current'),'step');
  p.frames(245);
  assert.match(get('bridge').textContent,/Steady.*Moon.*Bird/);
  p.press('previous');assert.equal(state().run.job,1);
  key('ArrowRight');assert.equal(state().run.job,2);
  p.press('following');assert.equal(state().run.job,3);
  p.press('troupe');swipe();p.event('up',w*.2,document);key('ArrowLeft');assert.equal(state().run.job,3);
  p.press('moon');assert.ok(get('rooms').hidden);
  get('marks').children[1].click();p.idle();
  const restored=await page(w,h,p.store);through(restored);
  assert.equal(restored.state().run.job,2);
  assert.equal(restored.state().run.didSwipe,true);
  assert.notEqual(restored.get('bridge').textContent,W.swipeOnce);
  restored.press('playNext');through(restored);
  restored.event('down',w*.85,document);restored.event('move',w*.2,document);restored.event('up',w*.2,document);
  assert.equal(restored.get('stage').dataset.job,'bird');
  assert.equal(restored.get('neighbour').hidden,true);
}
console.log('PASS edge and axis rejection, drag, flick, fade, keys, arrow, overview, marks, reload and take exclusion');

// A buyer should be visible long before it earns enough to act. The saved
// troupe has Light 10, one helper on it and no helper on Bird.
const early=await page(320,568,seed());through(early);
const poor=early.state();
poor.run.company.echoes=180000;
poor.run.company.paused.wicks=false;
poor.at=Date.now();
const shop=await page(320,568,JSON.stringify(poor));
through(shop);shop.idle();
assert.equal(shop.get('prop0').textContent,'Light 10');
assert.equal(shop.get('wicks').dataset.buyer,'on');
assert.match(shop.get('wicks').getAttribute('aria-label'),/Nell saves 62%/);
assert.equal(shop.get('wicks').tileNote.hidden,false);
shop.press('nell');
const priorSeats=shop.state().run.assignments;
shop.get('pupils').children[0].click();shop.idle();
assert.match(shop.get('roomHelp').textContent,/28%.*prop power.*Sparks/);
assert.equal(shop.get('wicks').tileNote.textContent,'128% → 156%');
assert.ok(shop.get('bird').children.some(c=>c.textContent==='100% → 128%'));
assert.deepEqual(shop.state().run.assignments,priorSeats);
console.log('PASS buyer shows Light 10 at 62%, helper previews on props and parts before placement');

import {freshHouse} from './fixtures.mjs';
const first=await freshHouse();
const level=p=>p.state().run.company.gear.wicks;
// Drive the actual delegated listeners. The test DOM does not bubble,
// so provide the hit and timer without sleeping or faking the purchase.
const nativeTimer=globalThis.setTimeout;
let held;
try{
  document.closest=selector=>selector==='#props button'?first.get('wicks'):null;
  globalThis.setTimeout=(cb,ms)=>{assert.equal(ms,480);held=cb;};
  first.event('down',7,document);
  assert.equal(held,undefined);
  first.event('down',118,document);
  assert.equal(typeof held,'function');
  held();
}finally{
  delete document.closest;
  globalThis.setTimeout=nativeTimer;
}
assert.equal(level(first),0);
assert.ok(!first.get('propOrders').hidden);
document.fire('click');
assert.ok(first.get('propOrders').hidden);
first.press('nell');
const panel=first.get('rooms');
panel.contains=()=>true;
first.event('down',108,document,110);
first.event('up',117,document,202);
delete panel.contains;
assert.ok(panel.hidden);
assert.equal(level(first),0);
assert.equal(first.store.get('fox:set:buying~def'),'quickBuy');
assert.equal(first.get('wicks').dataset.state,'available');
first.press('wicks');
assert.equal(level(first),1);
assert.equal(first.get('wicks').dataset.state,'bought');
assert.match(first.get('wicks').tileNote.textContent,/→/);
assert.ok(first.get('propOrders').hidden);
const reload=await page(320,568,first.store);through(reload);
assert.equal(reload.store.get('fox:set:buying~def'),'quickBuy');
for(const pref of [undefined,'previewFirst']){
  const data=new Map(first.store);
  data.delete('fox:set:buying~def');
  if(pref)data.set('fox:set:buying',pref);
  data.set('fox:set:windows','hard');
  const prior=JSON.parse(data.get('fox:run:v1'));
  prior.run.company.version='0.25.0';
  data.set('fox:run:v1',JSON.stringify(prior));
  const old=await page(320,568,data);through(old);
  assert.equal(old.store.get('fox:set:windows'),'hard');
  assert.equal(level(old),1);
  old.press('wicks');
  assert.equal(level(old),2);
  assert.ok(old.get('propOrders').hidden);
  old.press('undoBuy');assert.equal(level(old),1);
}
console.log('PASS hold, outside tap, pull down, one press, feedback, reload, existing preview and hard windows');

import {reviewSaves} from './fixtures.mjs';
import {act} from './sim.js';
import {words as W} from './text.js';
const cases=await reviewSaves();
async function load(name,width=320,height=568){
  const {save}=cases[name];
  const p=await page(width,height,JSON.stringify({...save,at:Date.now()}));
  through(p);p.frame();return p;
}
cases['night-unlocked'].save.run.chapters=Object.keys(W.chapters);
const row=['moon','bird','tour','bite','school','lamp','open','call','street','answer','towns','night'];
for(const [w,h] of [[320,568],[414,725],[390,844],[1222,883],[1280,720]]){
  const p=await load('night-unlocked',w,h);
  const {get}=p;
  const marks=()=>get('marks').children;
  const current=()=>marks().find(b=>b.getAttribute('aria-current')==='step').dataset.stop;
  assert.deepEqual(marks().map(b=>b.dataset.stop),row);
  assert.ok(get('curtain').hidden && !get('encore').hidden);
  const cols=Number(get('marks').style['--cols']);
  assert.ok(cols*46-2<=w-12 && cols>=6);
  for(const b of marks())assert.match(b.style['--ready'],/^\d+%$/);
  marks()[0].click();p.idle();
  for(const [i,id] of row.entries()){
    assert.equal(current(),id);
    const reset=['tour','school','open'].includes(id);
    const primary=reset?['route','close','reset']:['playNext','moonTale','tryPart'];
    assert.equal(primary.filter(k=>!get(k).hidden && !get(k).disabled && get(k).classList.contains('primary')).length,1,id);
    if(!reset)assert.doesNotMatch(get('bridge').textContent,/→|×1\.00|[0-9]%/,id);
    assert.ok(!get('travel').hidden);
    assert.equal(!get('ticket').hidden,['tour','school','open'].includes(id));
    if(i===11)break;
    p.event('down',w*.86,document);p.event('move',w*.5,document);
    if(!reset)dragBoxes(get,w,h);
    p.event('up',w*.14,document);through(p);p.frame();
  }
  assert.ok(get('following').disabled);
  const reload=await page(w,h,p.store);through(reload);
  assert.equal(reload.get('stage').dataset.job,'night');
  reload.press('troupe');
  assert.equal(reload.get('roomName').textContent,W.locations);
  reload.get('directory').children[1].click();through(reload);
  assert.equal(reload.get('house').dataset.destination,'school');
  reload.press('following');
  assert.equal(reload.get('stage').dataset.job,'lamp');
}
for(const [name,{ticket:id}] of Object.entries(cases)){
  if(!id)continue;
  let p=await load(name);
  p.click(id);through(p);
  assert.ok(!p.get('ticket').hidden && !p.get('reset').disabled,name);
  if(id==='tour'){
    const locked=p.get('marks').children.find(b=>b.dataset.locked==='yes');
    assert.ok(locked);
    locked.click();p.frames(18);
    assert.match(p.get('bridge').textContent,/Locked/);
    p.press('loft'); // flush income earned during the lock hint
    const s=p.state().run.company;
    const pay=key=>p.get(key).children[3].textContent;
    const left=pay('loft'),right=pay('square');
    assert.ok(left!==right);
    assert.ok([left,right].every(t=>t.includes('echoes per show')));
    p.press('square');assert.equal(pay('loft'),left);assert.equal(pay('square'),right);
    assert.deepEqual(p.state().run.company,s);
    p=await page(320,568,p.store);through(p);p.click(id);through(p);
    assert.equal(p.get('square').getAttribute('aria-pressed'),'true');
    p.press('loft');
  }
  const prior=p.state().run,expected=structuredClone(prior.company);
  assert.ok(act(expected,{type:id,job:prior.job,specialty:prior.job,venue:id==='tour'?'loft':undefined}));
  p.press('reset');
  assert.ok(p.get('returnChart').open && p.get('rooms').hidden && p.get('ticket').hidden,name);
  const after=p.state().run.company;
  for(const key of ['applause','bookings','apprentices','gear','echoes','venue','encores','schools','tours'])
    assert.deepEqual(after[key],expected[key],id+' '+key);
  assert.deepEqual(after.jobs.map(j=>j.rehearsal.record),expected.jobs.map(j=>j.rehearsal.record));
}
console.log('PASS 12 screens, 11 swipes, five sizes, room jumps, venue memory and four receipts without tickets');
