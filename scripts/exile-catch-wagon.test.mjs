import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, addPlayer } from '../experiments/exile/frontier/simulation.js';
import { HZ, moveHero, intent } from '../experiments/exile/frontier/mechanics.js';
import { blocked, distance, INNS } from '../experiments/exile/frontier/valley.js';
import { caravanAt, freightQuote } from '../experiments/exile/frontier/economy.js';
import { clearPath } from '../experiments/exile/frontier/combat.js';
import { dashboard } from '../experiments/exile/frontier/wayfinding.js';
import { wagonChase, paceWagon } from '../experiments/exile/frontier/catch-wagon.js';

function field(time=1040,full=false){
  const w=createWorld({seed:7,difficulty:'hearth',full}),p=addPlayer(w,'p1');
  w.dayTime=w.tick=time;
  const notices=[];
  const app={w,p,control:{yaw:0},settings:{get:()=>'0'},view:{project:()=>({visible:false})},
    choices:[],cycleIndex:0,notify:text=>notices.push(text)};
  app.chase=wagonChase(app);
  return {app,w,p,chase:app.chase,notices};
}
function show(t,app){
  const prior=globalThis.document,nodes={};
  globalThis.document={getElementById:id=>nodes[id]??={style:{},dataset:{}}};
  t.after(()=>{if(prior)globalThis.document=prior;else delete globalThis.document;});
  const hud=dashboard(app);
  hud.refresh();
  return hud;
}

test('A passing wagon stays on Next behind Mara. The same selection becomes a conversation, never a sale.',t=>{
  const {app,w,p,chase}=field(),hud=show(t,app);
  assert.equal(hud.selected().npc,'mara');
  assert.equal(freightQuote(w,p),null);
  hud.cycle(1);
  const catchIt=hud.selected();
  assert.equal(catchIt.label,'Catch wagon');
  w.dayTime=w.tick=1250;
  assert.equal(hud.selected(),null,'the visible action changed since the press');
  const near=hud.selected();
  assert.equal(near.page,'freight');
  assert.equal(near.id,w.day);
  assert.equal(near.label,'Wagon · Wool');
  assert.equal(near.price,undefined);
  chase.start(catchIt,0);
  assert(!chase.active);
  assert.equal(freightQuote(w,p).method,'ship');
  w.dayTime=w.tick=1450;
  hud.refresh();
  assert.equal(hud.selected().kind,'catchWagon');
  const fallen=addPlayer(w,'p2');
  Object.assign(fallen,{health:0,x:p.x,z:p.z});
  hud.refresh();
  assert.equal(hud.selected().kind,'tend');
  assert.deepEqual(w.caravan.consignments,[]);
});

test('Catch is first on the open road. Leave the inn door, a route, practice and the private party controls alone.',t=>{
  const {app,w,p,chase}=field(2200);
  const q=caravanAt(w);
  Object.assign(p,{x:q.x-12,z:q.z});
  const hud=show(t,app);
  assert.equal(hud.selected().kind,'catchWagon');
  p.mounted=true;
  hud.refresh();
  assert.equal(hud.selected().kind,'catchWagon');
  assert(app.choices.some(a=>a.kind==='mount'));
  p.mounted=false;
  app.control.following=true;
  assert(!chase.choice());
  app.control.following=false;
  app.room={online:false};
  assert(!chase.choice());
  app.room.online=true;
  app.practice=[];
  assert(!chase.choice());
  Object.assign(p,{x:q.x,z:q.z});
  hud.refresh();
  assert(!app.choices.some(a=>a.page==='freight'));
  app.practice=null;
  Object.assign(p,{x:INNS.mill.x,z:INNS.mill.z,warmth:20});
  w.dayTime=w.tick=5120;
  hud.refresh();
  assert.equal(hud.selected().kind,'warm');
  assert.equal(app.choices[1].kind,'catchWagon');
  p.motion='warm';
  assert(!chase.choice());
});

for(const mounted of [false,true])test((mounted?'Mounted':'On foot')+' catch around a camp obstacle and 18 seconds beside the moving driver',()=>{
  const {app,w,p,chase,notices}=field(995,true);
  app.room={online:true};
  p.mounted=mounted;
  const bag=structuredClone(p.bag);
  assert.equal(clearPath(w,p,caravanAt(w),mounted?.57:.34),false);
  assert(!freightQuote(w,p));
  chase.start(chase.choice(),0);
  assert.equal(chase.choice().kind,'stopWagon');
  function stride(packet){
    assert(Math.hypot(packet.x||0,packet.z||0)<=1.000001);
    moveHero(w,p,intent(packet));
    assert(!blocked(w,p.x,p.z,mounted?.57:.34));
    assert.equal(p.mounted,mounted);
    w.tick++;w.dayTime++;
  }
  let caught=false;
  for(let t=0;t<9*HZ&&chase.active;t++){
    const packet={yaw:0},before=[p.x,p.z];
    caught=chase.step(packet,t*1000/HZ);
    assert.deepEqual([p.x,p.z],before,'only the host may move the player');
    if(caught)break;
    stride(packet);
  }
  assert(caught);
  assert(!chase.active);
  assert(freightQuote(w,p));
  // Let each accepted movement stand for 150 ms between corrections.
  for(let t=0;t<18*HZ;t+=3){
    const packet={yaw:0};
    assert(paceWagon(w,p,packet));
    for(let i=0;i<3;i++){
      stride(packet);
      assert(distance(p,caravanAt(w))<=5);
    }
  }
  assert.deepEqual(notices,[]);
  assert.deepEqual(p.bag,bag);
  assert.deepEqual(w.caravan.consignments,[]);
  p.x+=9;
  const idle={yaw:0};
  assert(!paceWagon(w,p,idle));
  assert.deepEqual(idle,{yaw:0});
});

test('Manual input, danger, a lost driver, a change of day or the time limit stops the chase immediately',()=>{
  for(const change of [
    ({packet})=>packet.x=.1,({packet})=>packet.block=true,({packet})=>packet.attack=true,
    ({p})=>p.swimming=true,({p})=>p.aboard='boat',({p,w})=>p.hitAt=w.tick,
    ({w})=>w.unavailable=['drover'],({w})=>w.day++,({app})=>app.room={online:false},
    ({w})=>w.trial={},({app})=>app.control.following=true,({p})=>p.until=Infinity,
    ({chase})=>chase.cancel(),f=>f.now=9100
  ]){
    const f={...field(),packet:{yaw:0},now:50},{chase,notices,packet}=f;
    chase.start(chase.choice(),0);
    assert(chase.active);
    change(f);
    const expected={...packet};
    assert(!chase.step(packet,f.now));
    assert(!chase.active);
    assert.deepEqual(packet,expected);
    assert.equal(notices.length,1);
    assert(!chase.cancel());
  }
});

test('The far bank is not a shortcut to the wagon',()=>{
  const {p,chase,notices}=field(1880);
  Object.assign(p,{x:6,z:-3.77});
  chase.start(chase.choice(),0);
  assert(chase.active);
  const packet={yaw:0};
  assert(!chase.step(packet,50));
  assert(!chase.active);
  assert.match(notices[0],/blocked/);
  assert.deepEqual(packet,{yaw:0});
});

// Through a gateway or around a bend six guests can talk to the driver for the same
// six seconds without converging on one point or taking anyone's goods.
for(const time of [825,865,1210])test('Six travellers make room beside the wagon at tick '+time,()=>{
  const {w,p}=field(time,true);
  const party=[p,...Array.from({length:5},(_,i)=>addPlayer(w,'p'+(i+2)))];
  if(time===825)for(const q of party.slice(0,3))q.mounted=true;
  const pos=caravanAt(w);
  for(const [i,q] of party.entries())Object.assign(q,{x:pos.x+1+i*.16,z:pos.z+1+i*.08});
  const before=party.map(q=>({...q.bag}));
  const closest=[];
  for(let t=0;t<6*HZ;t+=3){
    const packets=party.map(q=>{
      const packet={yaw:0};
      assert.ok(paceWagon(w,q,packet),q.id+' lost the wagon at '+t);
      assert.ok(Math.hypot(packet.x||0,packet.z||0)<=1.000001);
      return intent(packet);
    });
    for(let i=0;i<3;i++){
      for(const [j,q] of party.entries())moveHero(w,q,packets[j]);
      w.tick++;w.dayTime++;
    }
    if(t>=3*HZ){
      const gaps=party.flatMap((q,i)=>party.slice(i+1).map(r=>distance(q,r)));
      closest.push(Math.min(...gaps));
    }
  }
  assert.ok(Math.min(...closest)>.68,'closest '+Math.min(...closest));
  assert.deepEqual(party.map(q=>q.bag),before);
  assert.deepEqual(w.caravan.consignments,[]);
});
