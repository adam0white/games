import assert from 'node:assert/strict';
import test from 'node:test';
import { addPlayer, command, connect, restInSteps, restStatus, tick } from '../experiments/exile/frontier/simulation.js';
import { HZ, restReading } from '../experiments/exile/frontier/mechanics.js';
import { forSeat, fresh, learning, openValley, reopen, snapshot } from '../experiments/exile/hf/host.js';
import { act, ask, finish, founder, stand } from './exile-coat-fixture.mjs';

const room=(rules=fresh,dayLength=12000)=>{
  const w=openValley({seed:258,difficulty:'road',dayLength,...rules});
  Object.assign(addPlayer(w,'p1'),{x:-35.4,z:25,health:40,hunger:80.001});
  Object.assign(addPlayer(w,'p2'),{x:-34,z:23,health:41,hunger:65.001});
  return w;
};
const walk={p1:{x:1,z:0,yaw:0}};
function pace(w,n,input){
  const p=w.players.p1;
  let distance=0;
  while(n--){
    const {x,z}=p;
    tick(w,input);
    distance+=Math.hypot(p.x-x,p.z-z);
  }
  return distance;
}
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,actual+' vs '+expected);
// Road with no skills. Compare measured distance only. This walk stays
// below the 8 m/s cap. Sleeping and disconnected time have no steps.
const spent=(w,ticks,metres=0)=>.75*6000/w.dayLength*(.135*ticks/HZ+.011*metres);
function partial(w){
  const metres=pace(w,7,walk);
  assert.ok(metres>1&&metres<2);
  assert.equal(pace(w,6),0);
  return metres;
}
const reload=w=>reopen(snapshot(w));

test('A live seat reopens mid-second. Its next settlement matches uninterrupted play on both calendars',()=>{
  for(const rules of [learning,fresh])for(const dayLength of [6000,12000]){
    const w=room(rules,dayLength),metres=partial(w);
    const b=reload(w);
    assert.ok(connect(b,'p1',true));
    pace(w,7);pace(b,7);
    const {p1,p2}=b.players;
    assert.equal(b.tick,HZ);
    near(p1.health,rules===fresh?41.3:42);
    near(p1.hunger,80.001-spent(b,HZ,rules===fresh?metres:0));
    near(p2.hunger,65.001-spent(b,HZ));
    assert.equal(p2.health,43);
    assert.deepEqual(snapshot(b),snapshot(w));
  }
});

test('An offline seat pays only its own steps. Neither rest credit nor elapsed time follows the connection',()=>{
  let w=room();
  const metres=partial(w);
  for(const online of [false,false,true,false])assert.ok(connect(w,'p1',online));
  const paid=80.001-spent(w,13,metres);
  near(w.players.p1.hunger,paid);
  const old=snapshot(w).travellers.p1;
  w=reload(w);
  pace(w,13*HZ);
  const saved=snapshot(w);
  assert.deepEqual(saved.travellers.p1.h,old.h);
  assert.deepEqual(saved.travellers.p1.copy,old.copy);
  w=reopen(saved);
  const p=w.players.p1;
  near(p.hunger,paid);
  assert.equal(p.health,40);
  assert.ok(w.players.p2.health>65);
  assert.ok(connect(w,p.id,true));
  pace(w,7);
  near(p.health,40.7);
  near(p.hunger,paid-spent(w,7));
  // Reconnecting after every step cannot erase distance or active time.
  let moved=0;
  for(let i=0;i<HZ;i++){
    moved+=pace(w,1,i<7?walk:undefined);
    assert.ok(connect(w,p.id,false)&&connect(w,p.id,true));
  }
  near(p.hunger,paid-spent(w,7+HZ,moved));
  assert.equal(snapshot(w).travellers.p1.h.pending,2*HZ);
});

test('A pending vote preserves both clocks. Only voters pay to sleep',async()=>{
  let w=room(fresh,6000);
  Object.assign(addPlayer(w,'p3'),{health:50});
  const metres=partial(w),rest={kind:'rest'};
  connect(w,'p3',false);
  const away=snapshot(w).travellers.p3;
  act(w,w.players.p1,rest);
  act(w,w.players.p1,{...rest,cancel:true});
  assert.equal(restStatus(w,w.players.p1),null);
  act(w,w.players.p1,rest);
  w=reload(w);
  const {p1,p2,p3}=w.players;
  assert.deepEqual(restStatus(w,p2).ids,['p1']);
  assert.deepEqual([w.tick,p1.health,p1.hunger,p1.fireTicks,p2.fireTicks],[13,40,80.001,6,13]);
  const before=forSeat(w,'p1');
  assert.deepEqual(restReading(before,before.players.p1).food,[81,62]);
  const paid=80.001-spent(w,13,metres);
  let batches=0;
  const answer=await restInSteps(w,'p2',async()=>{
    batches++;
    near(p1.hunger,paid);
    near(p2.hunger,65.001-spent(w,13));
    assert.deepEqual([p1.fireTicks,p2.fireTicks,p1.foodDue,p2.foodDue],[0,0,0,0]);
  },500);
  assert.ok(answer.ok&&batches);
  assert.deepEqual([w.tick,w.day,p1.health,p2.health],[6000,2,66,67]);
  near(p1.hunger,paid-18);
  near(p2.hunger,65.001-spent(w,13)-18);
  near(p3.hunger,90-spent(w,13));
  assert.equal(p3.health,50);
  const after=snapshot(reload(w)).travellers.p3;
  assert.deepEqual(after.h,away.h);
  assert.deepEqual(after.copy,away.copy);
});

test('Signing settles the founder once. The heir starts with no partial credit',()=>{
  const w=room(),{p1,p2}=w.players;
  founder(w,p1);
  stand(w,p1,'home');
  p1.health=40;
  const metres=partial(w);
  finish(w,p1,'home','apprentice plan');
  const sign=ask(w,p1,'home','sign','home');
  const paid=80.001-spent(w,13,metres);
  assert.deepEqual([p1.story.generation,p1.fireTicks,p1.hunger],[1,6,80.001]);
  const peer=structuredClone(p2);
  act(w,p1,sign);
  assert.equal(command(w,p1.id,sign).ok,false);
  assert.deepEqual(p2,peer);
  const next=reload(w),p=next.players.p1;
  near(p.hunger,paid);
  assert.deepEqual([p.story.generation,p.fireTicks,p.foodDue],[2,0,0]);
  const h=snapshot(next).travellers.p1.h;
  assert.deepEqual([h.generation,h.joined,h.pending,h.work],[2,13,0,{}]);
  near(h.food,paid);
  pace(next,7);
  near(p.hunger,paid-spent(next,7));
  near(next.players.p2.health,43);
  assert.equal(snapshot(next).travellers.p1.h.pending,7);
});
