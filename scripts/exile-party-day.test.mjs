import assert from 'node:assert/strict';
import test from 'node:test';
import { renderPanel, syncPanelReadings } from '../experiments/exile/frontier/panels.js';
import { openValley, fresh, learning, forSeat, snapshot, reopen } from '../experiments/exile/hf/host.js';
import { addPlayer, command, tick, createWorld } from '../experiments/exile/frontier/simulation.js';
import { HZ, maintain, clockText, restReading } from '../experiments/exile/frontier/mechanics.js';
import { dockAt } from '../experiments/exile/frontier/navigation.js';
import { findSpace, PLACES } from '../experiments/exile/frontier/valley.js';
import { fieldNotes } from '../experiments/exile/frontier/field-notes.js';
import { bookPlan } from '../experiments/exile/hf/occasions.js';

const slow={...fresh,dayLength:12000};
function room(rules=slow){
  const w=openValley({seed:634679538,difficulty:'iron',...rules});
  for(let n=1;n<=6;n++)addPlayer(w,'p'+n);
  return w;
}
test('Parties from 2.3 onward take ten minutes at 20 Hz. Solo and earlier parties keep five',()=>{
  assert.equal(HZ,20);
  for(const [rules,length] of [[slow,12000],[fresh,6000],[{...learning,dayLength:12000},12000],[learning,6000],[{lived:true},6000]]){
    const w=room(rules);
    assert.equal(w.dayLength,length);
    assert.equal(clockText(w),'08:00');
    for(const id of Object.keys(w.players))assert.equal(forSeat(w,id).dayLength,length);
    const p=w.players.p1,initial=p.hunger;
    const book=fieldNotes(w,p);
    // Isolate needs from work, raids and sleep. Check one minute of wall time.
    for(let t=1;t<=60*HZ;t++){
      w.tick=w.dayTime=t;
      maintain(w,p);
    }
    assert.equal(clockText(w),length===12000?'10:24':'12:48');
    assert(Math.abs(initial-p.hunger-(length===12000?5.0625:10.125))<1e-9);
    p.purchases={wood:{units:3,crowns:13}};
    book.observe(w,p);
    assert.equal(book.acquisitions.get('wood')[0].at,length===12000?8640000:17280000);
    w.dayTime=length*3/4;
    assert.equal(restReading(w,p).sleep,360);
    w.day=3;w.tick=2*length;w.dayTime=0;
    const h={posts:{sefa:{}}};
    bookPlan(w,h,{id:'sefa'});
    assert(h.posts.sefa.booked);
    const [[from,until]]=w.residents.sefa.holds;
    assert.equal(from,3*length+length/12);
    assert.equal(until-from,length/24);
  }
});

test('only new full valleys allow the longer calendar and the header must match',()=>{
  for(const dayLength of [0,11999,12001,18000,'12000'])assert.throws(()=>room({...fresh,dayLength}));
  assert.throws(()=>openValley({lived:true,dayLength:12000}));
  assert.throws(()=>createWorld({dayLength:12000}));
  const a=snapshot(room()),b=snapshot(room(fresh));
  assert.notEqual(a.format,b.format);
  assert.throws(()=>reopen({...a,format:b.format}));
  assert.throws(()=>reopen({...b,format:a.format}));
  assert.equal(reopen(b).dayLength,6000);
});

test('the half-hour ferry holds its fare and landing across a six-seat return',()=>{
  let w=room();
  const id='p2',p=w.players[id],q=PLACES.harbour;
  Object.assign(p,findSpace(w,q.x,q.z));
  const coins=p.bag.coin;
  assert.equal(command(w,id,{kind:'passage',ticks:125}).ok,false);
  assert(command(w,id,{kind:'passage',ticks:250}).ok);
  for(let i=0;i<127;i++)tick(w);
  w=reopen(snapshot(w));
  assert.equal(w.dayLength,12000);
  while(w.tick<249)tick(w);
  assert.equal(w.players[id].motion,'ferry');
  assert.equal(w.players[id].stats.landings,0);
  tick(w);
  for(const viewer of Object.keys(w.players)){
    const view=forSeat(w,viewer);
    assert.equal(clockText(view),'08:30');
    assert.equal(dockAt(view.players[id])?.id,'roads');
  }
  assert.equal(w.players[id].stats.landings,1);
  assert.equal(w.players[id].bag.coin,coins);
  assert.equal(reopen(snapshot(w)).tick,250);
});

test('a party conversation keeps the clock and the listener’s food in sight', t=>{
  const before=globalThis.document;
  const host={dataset:{},querySelector:()=>null,querySelectorAll:()=>[]};
  globalThis.document={getElementById:()=>host};
  t.after(()=>{if(before)globalThis.document=before;else delete globalThis.document;});
  for(const [rules,after] of [[{lived:true},'08:04'],[slow,'08:02']]){
    const world=room(rules);
    world.players.p6.hunger=61.05;
    const panel={page:'talk',npc:'mara'};
    const read=()=>{
      const w=forSeat(world,'p6');
      return {w,p:w.players.p6,panel,room:{},settings:{get:()=>0}};
    };
    renderPanel(read());
    assert.match(host.innerHTML,/Mara/);
    assert.match(host.innerHTML,/<time data-clock>08:00<\/time>/);
    assert.match(host.innerHTML,/data-vital="hunger">62</);
    const clock={},food={dataset:{vital:'hunger'}};
    for(let n=0;n<HZ;n++)tick(world);
    syncPanelReadings(read(),{
      querySelector:q=>q==='time[data-clock]'?clock:null,
      querySelectorAll:q=>q==='[data-vital]'?[food]:[],
    });
    assert.equal(clock.textContent,after);
    assert.equal(food.textContent,'61');
    renderPanel({...read(),room:null});
    assert.doesNotMatch(host.innerHTML,/data-clock|data-vital/);
  }
});
