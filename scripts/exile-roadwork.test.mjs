// The public stall and the private actor receive the same settlement.
// Inject requests to exercise the host. HF chooses in the separate full-clock replay.
import assert from 'node:assert/strict';
import test from 'node:test';
import { addPlayer } from '../experiments/exile/frontier/simulation.js';
import { householdDemand, validConsumption } from '../experiments/exile/frontier/market-needs.js';
import { project } from '../experiments/exile/frontier/protocol.js';
import { marketPage } from '../experiments/exile/frontier/stall.js';
import { time, HOUR } from '../experiments/exile/hf/people-cast.js';
import { fresh, learning, openValley } from '../experiments/exile/hf/host.js';
import { checkpoint } from '../experiments/exile/hf/kernel.js';
import { candidate, refresh, resolve } from '../experiments/exile/hf/people-world.js';
import { refreshRoad } from '../experiments/exile/hf/people-roads.js';
import { CAST } from '../experiments/exile/frontier/story/people.js';

const visitor='carrier-joiner';
function noon(dayLength=6000,edition=fresh,granary=1){
  const w=openValley({seed:40,difficulty:'road',...edition,dayLength});
  addPlayer(w,'p1');
  const h=checkpoint(w,()=>0).h;
  Object.assign(w,{tick:dayLength,day:2,weather:'rain'});
  w.built.granary=granary;
  Object.assign(w.caravan,{arrived:true,recalled:false,count:5});
  const m=w.market.camp;
  Object.assign(m,{stone:2,coin:20,grain:12,wood:9});
  householdDemand(w,'camp',[]);
  m.coin+=w.consumption.camp.local;
  const at=hour=>{
    w.dayTime=(hour-8)*dayLength/24;
    w.tick=dayLength+w.dayTime;
    return time(w);
  };
  at(12);
  Object.assign(h.posts.mara,{made:2,meals:1,pot:null});
  h.day=w.day;
  const actor=CAST.find(c=>c.id==='mara');
  const offers=()=>[refresh(w,h,actor,time(w)),refreshRoad(w,h,visitor,time(w))];
  function ask(person,stage,action='mend'){
    const r=h.posts[person];
    const offer=r.recipes.find(q=>q.action===action);
    return {person,stage,boundaryAt:time(w),activityId:r.active?.activityId??'activity-'+person,
      offerRevision:r.version,offerId:offer?.id};
  }
  return {w,h,m,at,offers,ask};
}
const report=w=>marketPage({w,p:w.players.p1,panel:{section:'board'},seenPrices:new Map()});
const repair=list=>list?.offers?.find(q=>q.actionId==='mend');
const settle=(s,...args)=>resolve(s.w,s.h,s.ask(...args));

test('A granary changes the paid crew only on new rules. A cover shift cannot collect twice.',()=>{
  for(const [edition,rank] of [[learning,1],[fresh,0]]){
    const {w,m,offers}=noon(6000,edition,rank);
    assert.deepEqual(w.consumption.camp.road,{need:2,used:2});
    assert.deepEqual([m.stone,m.coin],[0,24]);
    assert(!offers().some(repair));
  }
  const s=noon(12000),{w,h,m,offers,at}=s;
  assert.deepEqual([m.stone,m.coin],[1,28]);
  for(const open of offers()){
    const q=repair(open);
    assert.deepEqual([q.place,q.durationMs,q.expected.material],['camp',2*HOUR,4]);
  }
  const before=w.carriers[0].coin;
  assert.equal(settle(s,visitor,'start').disposition,'accepted');
  assert.equal(settle(s,'mara','start').disposition,'rejected');
  assert.deepEqual([m.stone,m.coin,w.carriers[0].coin],[1,28,before]);
  at(14);
  assert.equal(settle(s,visitor,'finish').outcome.actual.material,4);
  assert.deepEqual([m.stone,m.coin,w.carriers[0].coin,w.carriers[0].earnings],[0,24,before+4,4]);
  assert.equal(settle(s,'mara','start').disposition,'rejected');
  assert.match(report(w),/Greywood paid \w+ 4 crowns to fill a wagon rut with 1 stone/);
  assert(validConsumption(w,['camp']));
  for(const mutation of [{hand:'absent'},{shift:false},{used:0}]){
    const b=structuredClone(w);
    Object.assign(b.consumption.camp.road,mutation);
    assert.equal(validConsumption(b,['camp']),false);
  }
});

test('An interruption or a late withdrawal earns nothing. Rejected batches cannot move supplies.',()=>{
  for(const key of ['stone','coin','interrupt','discard']){
    const s=noon(),{w,h,m,offers,at,ask}=s;
    offers();
    assert.equal(settle(s,'mara','start').disposition,'accepted');
    if(key==='stone'||key==='coin')m[key]--;
    if(key==='stone'||key==='coin')assert.match(report({...w,mending:'mara'}),
      key==='stone'?/needs 1 stone/:/waiting for funds/);
    const before=[m.stone,m.coin];
    at(14);
    const draft=candidate(w,h);
    const receipt=resolve(draft.w,draft.h,ask('mara',key==='interrupt'?'interrupt':'finish'));
    assert.equal(receipt.disposition,key==='discard'?'completed':key==='interrupt'?'interrupted':'failed');
    if(key!=='discard')draft.commit();
    assert.deepEqual([m.stone,m.coin],before);
    assert.equal(w.residents.mara.purse,undefined);
    assert.equal(w.consumption.camp.road.hand,undefined);
  }
});

test('The carter can buy supper from a completed wage. Players see the public wage alone.',()=>{
  const s=noon(),{w,h,m,offers,at}=s;
  offers();
  assert.equal(settle(s,'mara','start').disposition,'accepted');
  at(14);
  assert.equal(settle(s,'mara','finish').disposition,'completed');
  const packet=project(w,'p1');
  assert.match(report(packet),/Greywood paid Mara 4 crowns/);
  assert.match(marketPage({w:packet,p:packet.players.p1,panel:{},seenPrices:new Map()}),/Mara earned 4 crowns/);
  assert(!('purse' in packet.residents.mara));
  assert.deepEqual([m.coin,w.residents.mara.purse,m.grain],[24,4,11]);
  at(16);
  const meal=offers()[0].offers.find(q=>q.actionId==='eat');
  assert.equal(meal.expected.material,-4);
  assert.equal(settle(s,'mara','start','eat').disposition,'accepted');
  at(16.5);
  const paid=settle(s,'mara','finish','eat');
  assert.equal(paid.outcome.actual.material,-4);
  assert.deepEqual([m.coin,w.residents.mara.purse,m.grain,h.posts.mara.meals],[28,0,10,2]);
});

test('A dearer supper cannot take her old bid or the new price. The common pot remains open.',()=>{
  const s=noon(),{w,h,m,offers,at}=s;
  w.residents.mara.purse=4;
  at(16);
  offers();
  assert.equal(settle(s,'mara','start','eat').disposition,'accepted');
  m.grain=1;
  at(16.5);
  assert.equal(settle(s,'mara','finish','eat').disposition,'failed');
  assert.deepEqual([m.coin,w.residents.mara.purse,m.grain,h.posts.mara.meals],[28,4,1,1]);
  offers();
  assert.equal(settle(s,'mara','start','eat').disposition,'accepted');
  at(17);
  assert.equal(settle(s,'mara','finish','eat').disposition,'completed');
  assert.deepEqual([m.coin,w.residents.mara.purse,m.grain,h.posts.mara.meals],[28,4,0,2]);
});
