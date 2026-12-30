import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, addPlayer, command } from '../experiments/exile/frontier/simulation.js';
import { marker, carrierSpot, schedule } from '../experiments/exile/frontier/wayfarers.js';
import { HZ, intent, moveHero } from '../experiments/exile/frontier/mechanics.js';
import { distance } from '../experiments/exile/frontier/valley.js';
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
  for(const seed of [7,87201,41])for(let i=0;i<6;i++){
    const app=road(seed,i),{p,c,w,panel}=app;
    const before=structuredClone(c),bag={...p.bag};
    assert.equal(toggleWalk(app),true);
    assert.equal(readingPace(panel),.5);
    for(let j=0;j<9*HZ;j++){
      const last={x:p.x,z:p.z},packet=walk(app);
      assert.ok(panel.walking);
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
