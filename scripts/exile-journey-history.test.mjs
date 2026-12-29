import test from 'node:test';
import assert from 'node:assert/strict';
import { choose, move, replay, settle } from '../experiments/exile/hf/playback.js';
import { command, replayCommand, tick } from '../experiments/exile/frontier/simulation.js';
import { exported, input, readJourney } from '../experiments/exile/frontier/record.js';
import { cartTicket } from '../experiments/exile/frontier/cart.js';
import { siteAt } from '../experiments/exile/frontier/valley.js';

// Recorded on Exile 2.1.1, seed 258, Hearth. Follow the road through the
// marsh to Long Quay. Keep the original movement rows so a road planner
// change cannot silently update this household. The sums below cover the
// entire exported world and its decision log at each stop.
const road=[
  [4,83205,-55470,98279,1],[4,72505,-68870,81111,1],[8,78730,61657,223517,1],
  [6,6802,99768,307352,1],[28,16467,98635,297617,1],[29,70122,71294,236448,1],
  [38,100000,-142,156937,1],[40,96737,25337,182696,1],[23,55072,83469,255836,1],
  [15,99574,-9218,147848,1],[36,-83149,55553,-215980,1],[32,-48165,87636,-263905,1],
  [26,-42801,90377,-269930,1],[9,-99880,-4896,-152182,1]
];
const stops=[
  [{kind:'passage'},'e6b370bb'],
  [{kind:'packet',id:'roads'},'dc4eca0a'],
  [{kind:'travel',id:'camp'},'87691e25']
];
const pause=async()=>{};

test('2.1.1 ferry, packet and paid cart replay only as accepted history. The next cart takes time',async()=>{
  const s=settle({seed:258,difficulty:'hearth'}),{w,record}=s;
  assert.ok((await choose(s,{kind:'mount'})).ok);
  for(const row of road){
    const controls=input(row);
    for(let i=0;i<row[0];i++)tick(w,controls);
    record.moves.push(row);
  }
  assert.ok((await choose(s,{kind:'mount'})).ok);
  assert.equal(w.tick,298);
  assert.equal(siteAt(w.players.p1),'harbour');
  assert.equal(JSON.parse(exported(w,record)).sum,'5c386e22');
  for(const [action,sum] of stops){
    const before=JSON.stringify(w);
    assert.equal(command(w,'p1',action).ok,false);
    assert.equal(JSON.stringify(w),before);
    assert.ok(replayCommand(w,action).ok);
    record.moves.push([0,action,true]);
    assert.equal(JSON.parse(exported(w,record)).sum,sum,action.kind);
  }

  const file=exported(w,record);
  const copy=await replay(readJourney(file),pause);
  const p=copy.w.players.p1;
  assert.equal(exported(copy.w,copy.record),file);
  assert.equal(copy.w.tick,298);
  assert.equal(siteAt(p),'camp');
  assert.equal(p.bag.coin,13);
  assert.equal(copy.w.market.camp.coin,230);
  assert.deepEqual(p.coasts,['roads']);

  // A continued file mixes accepted 2.1.1 receipts, a refused old-style
  // command and a current ticket. Replaying it must retain all three.
  const ticket=cartTicket(copy.w,p,'harbour');
  assert.ok(ticket);
  assert.equal((await choose(copy,{kind:'travel',id:'harbour'})).ok,false);
  assert.ok((await choose(copy,ticket)).ok);
  move(copy,1,{});
  const saved=exported(copy.w,copy.record);
  const again=await replay(readJourney(saved),pause);
  assert.equal(exported(again.w,again.record),saved);
  assert.equal(again.w.tick,299);
  assert.equal(again.w.players.p1.cart.id,'harbour');
  assert.equal(again.w.players.p1.until,298+ticket.ticks);
});

// Recorded on Exile 2.1.1, seed 258, Iron oath. Run towards the grey
// wolf and stop. Five ticks after falling, pay for the trip back to camp.
test('2.1.1 paid recovery stays in its original tick only when replaying a completed return',async()=>{
  const session=settle({seed:258,difficulty:'iron'}),{w,record}=session;
  move(session,145,{x:-.6,z:-.8,yaw:-.6435,sprint:true});
  move(session,266,{yaw:-.6435});
  const p=w.players.p1;
  assert.deepEqual([w.tick,p.health,p.downUntil,p.bag.coin],[411,0,591,8]);
  move(session,5,{});
  const action={kind:'rise'};
  const before=exported(w,record);
  assert.equal(command(w,'p1',action).ok,false);
  assert.equal(exported(w,record),before);
  assert.ok(replayCommand(w,action).ok);
  record.moves.push([0,action,true]);
  const file=exported(w,record);
  assert.equal(JSON.parse(file).sum,'68b55020');
  const copy=await replay(readJourney(file),pause);
  const q=copy.w.players.p1;
  assert.equal(exported(copy.w,copy.record),file);
  assert.deepEqual([copy.w.tick,q.health,q.bag.coin,copy.w.market.camp.coin],[416,63,7,229]);
  assert.equal(siteAt(q),'camp');
  move(copy,1,{x:1});
  assert.equal(q.bag.coin,7);
  assert.ok(!q.recovering);
  assert.deepEqual(readJourney(exported(copy.w,copy.record)).record.moves.at(-2),[0,action,true]);

  // An earlier household making that choice today waits on the valley clock.
  const current=await replay(readJourney(before),pause);
  const call={kind:'rise',since:current.w.players.p1.since};
  assert.ok((await choose(current,call,pause)).ok);
  move(current,19,{});
  const pending=exported(current.w,current.record);
  const resumed=await replay(readJourney(pending),pause);
  const waiting=resumed.w.players.p1;
  assert.equal(exported(resumed.w,resumed.record),pending);
  assert.deepEqual([resumed.w.tick,waiting.health,waiting.bag.coin,waiting.downUntil],[435,0,8,436]);
  move(resumed,1,{});
  assert.deepEqual([resumed.w.tick,waiting.health,waiting.bag.coin,siteAt(waiting)],[436,63,7,'camp']);
});
