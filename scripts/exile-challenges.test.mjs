import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, addPlayer, command, tick, restore } from '../experiments/exile/frontier/simulation.js';
import { PLACES, findSpace, distance, bearing } from '../experiments/exile/frontier/valley.js';
import { stepTrials, trialGoal, trialNotice, trialQuote } from '../experiments/exile/frontier/challenges.js';
import { HZ } from '../experiments/exile/frontier/mechanics.js';
import { exported, readJourney } from '../experiments/exile/frontier/record.js';
import { settle, move, choose, replay } from '../experiments/exile/hf/playback.js';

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

test('A 2.0 ferry award replays exactly and shows the blue flag',async()=>{
  const s=settle({seed:17,difficulty:'hearth'}),p=s.w.players.p1;
  const ride=(x,z,within=.84)=>{
    const target={x,z};
    while(distance(p,target)>within){
      assert(s.w.tick<400,'Could not reach the ferry in time');
      const d=distance(p,target);
      move(s,1,{x:(x-p.x)/d,z:(z-p.z)/d,yaw:bearing(p,target),sprint:true});
    }
  };
  const doAction=async a=>assert((await choose(s,a)).ok);
  await doAction({kind:'mount'});
  ride(-34,24);ride(-28,24);ride(-24,13);
  await doAction({kind:'trial',id:'ferry'});
  for(let trip=0;trip<4;trip++){
    if(trip){ride(-27.6,23.7);ride(-24,13);}
    ride(-12,0,5.35);await doAction({kind:'aid',action:'load'});
    ride(-24,13);ride(-27.6,23.7);ride(-34,23,5.35);
    await doAction({kind:'aid',action:'unload'});
  }
  move(s,1,{});
  // The exact 6b6501df receipt for this route, including the rounded time.
  assert.equal(p.lastTrial.reason,'12.1 s · Blue pennant earned.');
  const file=readJourney(exported(s.w,s.record));
  const restored=await replay(file,async()=>{});
  assert.equal(restored.w.players.p1.lastTrial.reason,p.lastTrial.reason);
  assert.equal(trialNotice(restored.w.players.p1.lastTrial),'Salvage at Bell Ferry · 12.1 s · Blue flag earned.');
  file.w.players.p1.lastTrial.reason='12.1 s · Gold pennant earned.';
  await assert.rejects(replay(file,async()=>{}),/replay differs/);
  const recovered=await replay(file,async()=>{},{recover:true});
  assert.deepEqual(recovered.repair.items,['challenge message']);
  assert.deepEqual(recovered.w.players.p1.lastTrial,p.lastTrial);
  assert.deepEqual(recovered.w.players.p1.records,p.records);
});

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

test('the stake shown before a challenge matches the first loss at the stall, even after a win',()=>{
  const w=createWorld({seed:7}),p=addPlayer(w,'p1');
  const risk=id=>trialQuote(w,p,id).risk;
  assert.match(risk('ferry'),/first failed rescue each day costs the camp stall up to 3 barley/);
  assert.match(risk('raid'),/first defeat each day costs the camp stall up to 3 barley/);
  assert.equal(risk('relay'),'');
  act(w,p,'trial',{id:'ferry'});
  while(w.trial){next(w,p);tick(w);}
  assert(p.lastTrial.won);
  const afterWin=w.market.camp.grain;
  assert.match(risk('ferry'),/up to 3 barley/);
  const lose=id=>{
    act(w,p,'trial',{id});
    if(id==='raid')w.trial.integrity=0;
    else w.tick=w.trial.until;
    stepTrials(w);
    assert(!p.lastTrial.won);
    assert.equal(w.trial,null);
  };
  lose('ferry');
  assert.equal(w.market.camp.grain,afterWin-3);
  assert.match(risk('ferry'),/already counted today/);
  assert.doesNotMatch(risk('raid'),/already counted today/);
  lose('ferry');lose('relay');
  assert.equal(w.market.camp.grain,afterWin-3);
  w.market.camp.grain=2;
  lose('raid');
  assert.equal(w.market.camp.grain,0);
  w.market.camp.grain=4;
  lose('raid');
  assert.equal(w.market.camp.grain,4);
  w.day++;
  assert.doesNotMatch(risk('ferry'),/already counted today/);
  lose('ferry');
  assert.equal(w.market.camp.grain,1);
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
