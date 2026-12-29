import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, command, createWorld, restore, tick } from '../experiments/exile/frontier/simulation.js';
import { forSeat, reopen, snapshot } from '../experiments/exile/hf/host.js';
import { choose, move, replay, settle } from '../experiments/exile/hf/playback.js';
import { agrees, exported, readJourney } from '../experiments/exile/frontier/record.js';
import { canFeedHorse } from '../experiments/exile/frontier/life.js';
import { finishingWork } from '../experiments/exile/frontier/folio.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';

const start={seed:258,difficulty:'hearth'};
const action={kind:'feed',grain:3};
const fixture=()=>{
  const w=createWorld(start),p=addPlayer(w,'p1');
  assert.equal(p.bag.grain,3);
  assert(canFeedHorse(w,p));
  return {w,p};
};

test('The rider pays one barley once, even on repeated or stale presses. The gesture has no other reward.',()=>{
  const {w,p}=fixture();
  const bag={...p.bag},before=[p.health,p.hunger,p.warmth,p.xp,p.stamina];
  const open=panelStateKey(w,p,'pack');
  for(const grain of [null,undefined,'3',2,4])assert(!command(w,p.id,{...action,grain}).ok);
  assert.deepEqual({...p.bag},bag);
  assert(command(w,p.id,action).ok);
  assert.deepEqual({...p.bag},{...bag,grain:2});
  assert.deepEqual([p.health,p.hunger,p.warmth,p.xp,p.stamina],before);
  assert.deepEqual([p.motion,p.until-w.tick],['feed',65]);
  assert(!command(w,p.id,{...action,grain:2}).ok);
  assert(finishingWork({w,p}));
  assert(!finishingWork({w,p,room:{}}));
  assert(!finishingWork({w,p,practice:{}}));
  const during=panelStateKey(w,p,'pack');
  assert.notEqual(open,during);
  while(w.tick<p.until)tick(w);
  assert(!finishingWork({w,p}));
  assert.notEqual(panelStateKey(w,p,'pack'),during);
  assert(!command(w,p.id,action).ok);
  assert.equal(restore(JSON.stringify(w)).players.p1.bag.grain,2);
});

test('The host checks distance, activity and the entire promised and marked stock at the time of feeding',()=>{
  const pact={held:22,key:'grain',units:2,site:'fort'};
  const tradeSlip={key:'grain',amount:4,sold:3,to:'mill'};
  for(const change of [
    {health:0},{mounted:true},{horseDue:500},{horse:{x:0,z:0}},{until:3},{block:true},
    {sailing:true},{swimming:true},{aboard:'boat'},
    {pact:{...pact,units:3}},{pact,bought:{'fort/grain':1}},
    {pact,tradeSlip},{tradeSlip:{...tradeSlip,sold:1}},
  ]){
    const {w,p}=fixture();
    Object.assign(p,change);
    assert.equal(canFeedHorse(w,p),false,JSON.stringify(change));
    assert(!command(w,p.id,action).ok);
    assert.equal(p.bag.grain,3);
  }
  for(const change of [
    {pact},{pact:{...pact,held:null,units:3}},{pact,bought:{'hill/grain':2}},
    {tradeSlip},{tradeSlip:{...tradeSlip,sold:1,split:true}},
  ]){
    const {w,p}=fixture();
    Object.assign(p,change);
    assert(canFeedHorse(w,p),JSON.stringify(change));
    assert(command(w,p.id,action).ok);
    assert.equal(p.bag.grain,2);
  }
});

test('A full household can resume midway through feeding and replay the handoff and its rejected duplicate',async()=>{
  const session=settle(start),{w}=session;
  assert((await choose(session,action)).ok);
  move(session,20,{});
  assert(!(await choose(session,action)).ok);
  const restored=reopen(snapshot(w)),seat=forSeat(restored,'p1');
  assert.equal(seat.players.p1.motion,'feed');
  assert.equal(seat.players.p1.bag.grain,2);
  move(session,60,{});
  for(let i=0;i<60;i++)tick(restored,{p1:{x:0,z:0,yaw:0}});
  assert(agrees(JSON.parse(JSON.stringify(restored)),JSON.parse(JSON.stringify(w))));
  const file=readJourney(exported(w,session.record));
  const back=await replay(file,()=>{});
  assert.equal(back.w.players.p1.bag.grain,2);
  assert(canFeedHorse(back.w,back.w.players.p1));
});
