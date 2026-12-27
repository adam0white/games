import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, addPlayer, command, tick, restore } from '../experiments/exile/frontier/simulation.js';
import { PLACES, findSpace } from '../experiments/exile/frontier/valley.js';
import { trialGoal } from '../experiments/exile/frontier/challenges.js';
import { HZ } from '../experiments/exile/frontier/mechanics.js';

function at(w,p,site){
  const {x,z}=PLACES[site];
  Object.assign(p,findSpace(w,x,z));
}
function act(w,p,kind,extra={}){
  const r=command(w,p.id,{kind,...extra});
  assert(r.ok,r.message);
}
function next(w,p){
  const g=trialGoal(w,p);
  at(w,p,g.site);
  act(w,p,'aid',{action:g.action});
}
const pause=w=>restore(JSON.stringify(w));

test('replaying a rescue improves the record without creating another shipment',()=>{
  const w=createWorld({seed:7}),p=addPlayer(w,'p1');
  const start=w.market.camp.grain;
  const run=wait=>{
    act(w,p,'trial',{id:'ferry'});
    for(let i=0;i<wait;i++)tick(w);
    while(w.trial){next(w,p);tick(w);}
    assert(p.lastTrial.won);
  };
  run(HZ*28);
  assert.equal(w.market.camp.grain,start+7);
  const first=p.xp,paid=p.bag.coin,slow=p.records.ferry.best;
  run(HZ*17);
  assert(p.records.ferry.best<slow);
  assert.equal(p.records.ferry.wins,2);
  assert.equal(p.xp,first);
  assert.equal(p.bag.coin,paid);
  assert.equal(w.market.camp.grain,start+7);
  assert.equal(pause(w).players.p1.records.ferry.pennant,true);
  act(w,p,'rest');
  const morning=w.market.camp.grain;
  run(HZ*20);
  assert.equal(w.market.camp.grain,morning+7);
  assert.equal(p.xp,first+25);
});

test('an interruption between completing the relay and its next tick settles once',()=>{
  const w=createWorld({seed:7}),p=addPlayer(w,'p1');
  act(w,p,'trial',{id:'relay'});
  for(let i=0;i<7;i++){next(w,p);if(i<6)tick(w);}
  const before=p.xp,resumed=pause(w);
  tick(resumed);tick(resumed);
  assert.equal(resumed.players.p1.records.relay.wins,1);
  assert.equal(resumed.players.p1.xp,before+25);
  assert.equal(resumed.trial,null);
  const invalid=structuredClone(w);
  invalid.trial.step++;
  assert.throws(()=>pause(invalid));
});

test('a guard earns credit by stopping an actual attack, not by holding block during the countdown',()=>{
  const w=createWorld({seed:7}),p=addPlayer(w,'p1');
  act(w,p,'trial',{id:'raid'});
  for(let i=0;i<HZ*2;i++)tick(w,{p1:{block:true,yaw:0}});
  assert.equal(w.trial.wave,0);
  assert.equal(w.trial.points.p1,0);
});
test('the load and its delivery crew must fit on the current manifest',()=>{
  const w=createWorld({seed:7}),a=addPlayer(w,'p1'),b=addPlayer(w,'p2');
  for(const p of [a,b])act(w,p,'trial',{id:'ferry'});
  next(w,a);
  assert.equal(pause(w).trial.carrying.p1,2);
  for(const corrupt of [
    t=>t.carrying.p1=9,t=>t.carrying.p6=1,t=>t.saved=t.need,
    t=>t.members.pop(),t=>t.carts.push({who:'nell',at:w.tick}),
    t=>t.points.p1=-1,t=>t.until+=1000
  ]){
    const damaged=structuredClone(w);
    corrupt(damaged.trial);
    assert.throws(()=>pause(damaged));
  }
});
