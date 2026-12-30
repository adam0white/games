import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, addPlayer, command } from '../experiments/exile/frontier/simulation.js';
import { marker, carrierSpot, schedule } from '../experiments/exile/frontier/wayfarers.js';
import { HZ, intent, moveHero } from '../experiments/exile/frontier/mechanics.js';
import { blocked, distance } from '../experiments/exile/frontier/valley.js';
import { readingPace, walkingSpeaker, reachSeconds, leavingIn, toggleWalk, stepWalk, stopWalking } from '../experiments/exile/frontier/talk-walk.js';

function road(seed=7,index=0) {
  const w=createWorld({seed,difficulty:'hearth'}),p=addPlayer(w,'p1'),c=w.carriers[index];
  w.dayTime=w.tick=c.trip.depart+4*HZ;
  const q=carrierSpot(w,c);
  p.x=q.x-2*Math.sin(q.yaw);p.z=q.z+2*Math.cos(q.yaw);
  return {w,p,panel:{page:'talk',npc:marker(c.trade),trade:c.trade},c};
}
function walk(app,packet=intent()){
  const {w,p}=app;
  stepWalk(app,packet,1/HZ,walkingSpeaker(app));
  moveHero(w,p,intent(packet));
  w.tick++;w.dayTime++;
  return packet;
}

test('Earshot is the far intersection with the conversation radius, including a speaker approaching or turning',()=>{
  const p={x:0,z:0},q={x:2,z:0,yaw:Math.PI/2,speed:2};
  assert.equal(reachSeconds(p,q,6),2);
  assert.equal(reachSeconds(p,{...q,yaw:-Math.PI/2},6),4);
  assert.equal(reachSeconds(p,{...q,yaw:0},6),Math.sqrt(8));
  assert.equal(reachSeconds(p,{...q,speed:0},6),Infinity);
  assert.equal(reachSeconds(p,{...q,x:6.1},6),0);
});

test('Standing listeners lose the offer after the indicated time. The host will not sell from a distance.',()=>{
  const app=road(),{w,p,c,panel}=app,q=schedule(w,c,p);
  const before={...p.bag};
  const predicted=leavingIn(w,p,walkingSpeaker(app));
  assert.ok(predicted>reachSeconds(p,q.at,6)+.25,'the bend buys the listener time');
  assert.ok(q.close&&q.price>0);
  assert.equal(readingPace(panel),0);
  let i=0;
  while(walkingSpeaker(app)&&i<10*HZ){
    const packet=walk(app);
    assert.equal(packet.x,0);assert.equal(packet.z,0);
    i++;
  }
  assert.equal(i/HZ,predicted);
  const res=command(w,p.id,{kind:'road',id:c.trade,action:'buy',day:w.day,key:c.key,price:q.price,left:c.count,sales:c.sales});
  assert.equal(res.ok,false);
  assert.deepEqual(p.bag,before);
});

test('Walk beside each carrier at ordinary pace. No teleport, sprint, lesson, hire or exchange.',()=>{
  // Behind a walker the side projection can round to either sign.
  // Cover the centre line and real one-millimetre offsets on both sides.
  for(const seed of [7,87201,41])for(let i=0;i<6;i++)for(const offset of [0,-1e-13,1e-13,-.001,.001]){
    const app=road(seed,i),{p,c,w,panel}=app;
    const {yaw}=carrierSpot(w,c);
    p.x+=offset*Math.cos(yaw);p.z+=offset*Math.sin(yaw);
    const before=structuredClone(c),bag={...p.bag};
    assert.equal(toggleWalk(app),true);
    assert.equal(readingPace(panel),.5);
    for(let j=0;j<9*HZ;j++){
      const last={x:p.x,z:p.z},packet=walk(app);
      assert.ok(panel.walking,'seed '+seed+' · '+c.trade+' · offset '+offset+' · tick '+j);
      assert.equal(packet.sprint,false);
      assert.ok(distance(last,p)<=4.75/HZ+.0001);
      assert.ok(distance(p,carrierSpot(w,c))<3);
      assert.ok(Math.hypot(packet.x,packet.z)<=1.000001);
    }
    assert.ok(!p.trek);
    assert.deepEqual(p.bag,bag);
    assert.deepEqual(c,before);
    assert.equal(toggleWalk(app),false);
    assert.equal(readingPace(panel),0);
  }
});

test('Attack, lesson, rising water, stale world, rest, absence or manual movement stops the walk until asked again',()=>{
  for(const interrupt of [
    a=>{a.p.attack=true;},a=>{a.p.trek={trade:a.c.trade};},
    a=>{a.p.swimming=true;},a=>{a.room.late=true;},a=>{a.room.resting=true;},
    a=>{a.room.online=false;},a=>{a.room.active=false;},
    a=>{a.w.deceased=[a.panel.npc];},a=>{a.w.sleeping=[a.c.trade];},
    a=>{a.p.hitAt=a.w.tick;},a=>{a.p.x+=12;},
    a=>{a.panel.walking.left=.03;},(_a,m)=>{m.x=.3;}
  ]){
    const app=road(),packet=intent();
    app.room={online:true,active:true};
    assert.ok(toggleWalk(app));
    interrupt(app,packet);
    const expected={...packet};
    stepWalk(app,packet,1/HZ,walkingSpeaker(app));
    assert.equal(app.panel.walking,undefined,interrupt.toString());
    assert.deepEqual(packet,expected);
    assert.equal(walk(app).z,0);
  }
});

test('An HF worker supplies position and heading only. Stopping a solo walk clears prediction and never moves their post.',()=>{
  const app=road();
  const {w,p}=app;
  app.panel={page:'talk',npc:'mara'};
  const point={x:p.x+1.8,z:p.z,speed:1,yaw:Math.PI/2};
  w.postTraffic={mara:{action:'bring',point}};
  const before={...point};
  let stopped=0;
  app.solo={clearMotion(){stopped++;}};
  assert.equal(walkingSpeaker(app).range,5.2);
  assert.ok(toggleWalk(app));
  assert.ok(walk(app).x>0);
  stopWalking(app);
  stopWalking(app);
  assert.equal(stopped,1);
  assert.deepEqual(point,before);
  w.postTraffic.mara.point=null;
  assert.equal(toggleWalk(app),false);
});

test('Keep up leaves room on a turn and walks behind the joiner past the camp crate',()=>{
  for(const mounted of [false,true])for(const wait of [HZ,0]){
    const w=createWorld({seed:81283,difficulty:'road'}),p=addPlayer(w,'p1'),c=w.carriers.find(q=>q.trade==='joiner');
    // Approach from the fire. Use only the opening bends common to
    // the first Bell Ferry and Toll Fort roads.
    w.dayTime=w.tick=c.trip.depart-30;
    for(let i=0;i<30;i++){
      moveHero(w,p,intent({x:1,z:-.5,yaw:1.107}));
      w.dayTime=++w.tick;
    }
    w.tick+=wait;w.dayTime=w.tick;
    p.mounted=mounted;
    const r=mounted?.57:.34;
    assert(!blocked(w,p.x,p.z,r));
    const panel={page:'talk',npc:marker(c.trade),trade:c.trade};
    const app={w,p,panel,room:{online:true,active:true}};
    assert.ok(toggleWalk(app));
    for(let j=0;j<7*HZ;j++){
      const last={x:p.x,z:p.z};
      const packet=walk(app);
      assert.ok(panel.walking,'lost the joiner after '+j+' ticks');
      assert(!packet.sprint);
      assert(!blocked(w,p.x,p.z,r));
      assert(distance(last,p)<=(mounted?10:4.75)/HZ+.0001);
      const gap=distance(p,carrierSpot(w,c));
      assert(gap>=r+.34&&gap<=3,'unexpected spacing '+gap);
    }
    assert.equal(p.trek,null);
  }
});

test('Keep up stops before a crate when both lines are blocked',()=>{
  const w=createWorld({seed:81283}),p=addPlayer(w,'p1');
  Object.assign(p,{x:-31.5,z:23.2});
  const point={x:-29.2,z:20.5,speed:2,yaw:0};
  w.postTraffic={mara:{action:'bring',point}};
  assert(!blocked(w,p.x,p.z)&&!blocked(w,point.x,point.z));
  const panel={page:'talk',npc:'mara'};
  const app={w,p,panel};
  assert.ok(toggleWalk(app));
  const packet=walk(app);
  assert.equal(panel.walking,undefined);
  assert.equal(packet.x,0);assert.equal(packet.z,0);
  Object.assign(point,{x:-31.5,z:24});
  assert.equal(walk(app).x,0);
  assert.equal(panel.walking,undefined);
});
