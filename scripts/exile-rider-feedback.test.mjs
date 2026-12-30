import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, command, createWorld } from '../experiments/exile/frontier/simulation.js';
import { HZ, rise, suffer } from '../experiments/exile/frontier/mechanics.js';
import { GRAIN_CART, PLACES } from '../experiments/exile/frontier/valley.js';
import { actionFeedback, recoveryText, warningText } from '../experiments/exile/frontier/field-notices.js';
import { firstDay } from '../experiments/exile/frontier/first-day.js';
import { headingName, nearbyReadings } from '../experiments/exile/frontier/field-list.js';
import { roadBearing, roadBookmark, sameRoad } from '../experiments/exile/frontier/bearing.js';
import { lockReason, pickTarget } from '../experiments/exile/frontier/sight.js';
import { wakeAt } from '../experiments/exile/frontier/attendance.js';

function valley(difficulty='road'){
  const w=createWorld({seed:3,difficulty}),p=addPlayer(w,'p1');
  return {w,p};
}
const idle={x:0,z:0},forward={x:0,z:-1};

test('Reading an island account cannot turn a held walk back toward the pier',()=>{
  const {p}=valley(),station={x:18,z:10},pier={x:3,z:40};
  const trip=landing=>roadBookmark({p,pin:'straits'},{site:'roads',route:true,landing});
  assert(sameRoad(trip(station),trip(station)));
  assert(!sameRoad(trip(station),trip(pier)));
});

test('A town visit keeps the intended road through reading only while the destination is still reachable',()=>{
  const {w,p}=valley(),pin='road-marsh',target={site:'marsh',route:true};
  const before=roadBookmark({p,pin},target);
  assert.ok(before);
  assert.equal(Object.hasOwn(before,'point'),false);
  const check=(player={},goal={},next=pin)=>sameRoad(before,roadBookmark({p:{...p,...player},pin:next},{...target,...goal}));
  assert(check({x:p.x+.01},{point:{x:21,z:14}}),'reread a new bend after the last step');
  for(const change of [{id:'p2'},{x:p.x+3},{mounted:!p.mounted},{health:0},{swimming:true},{aboard:'p2'}])
    assert(!check(change),JSON.stringify(change));
  for(const change of [{site:'hill'},{route:false},{npc:'nell'},{door:'mill'},{trial:true},
    {stop:true},{companion:'p2'},{carrier:'cobbler'},{here:true}])
    assert(!check({},change),JSON.stringify(change));
  assert(!check({}, {},null));
  assert(!sameRoad(before,null));
  assert(!sameRoad(null,null));
  assert(!roadBookmark({p,pin},null));
});
test('Orientation never starts movement. Movement, guidance and a forced stop remain separate',()=>{
  const bearing=roadBearing(),point={x:10,z:4},turn={x:12,z:6};
  let route={route:true,point};
  const face=()=>bearing.face(point,()=>route);
  face();
  assert.equal(bearing.steer(idle,0),null);
  assert.equal(bearing.steer(forward,20).point,point);
  route={route:true,point:turn};
  assert.equal(bearing.steer(forward,120).point,turn);
  route.stop=true;
  assert.deepEqual(bearing.steer(forward,220),{point:null,blocked:true,stop:true});
  assert.deepEqual(bearing.steer(forward,420),{point:null,blocked:false,stop:true},'warn once');
  bearing.steer(idle,421);
  assert.equal(bearing.steer(forward,500),null,'a new press is manual');
  for(const [d,interrupt] of [[{x:.5,z:-1},false],[{x:0,z:1},false],[forward,true]]){
    face();assert.equal(bearing.steer(d,510,interrupt),null);assert.equal(bearing.steer(forward,600),null);
  }
  route={point,here:true};
  face();assert.ok(bearing.steer(forward,700).stop);
  bearing.release();assert.equal(bearing.steer(forward,710),null);
});

test('Stopping on the approach keeps the road and checks the next bend before resuming',()=>{
  const road=roadBearing(),point={x:10,z:4},bend={x:4,z:9};
  let goal={route:true,point};
  road.face(point,()=>goal);
  assert.equal(road.steer(forward,20).point,point);
  assert.equal(road.steer(idle,40),null);
  assert.equal(road.active,true);
  goal={route:true,point:bend};
  assert.equal(road.steer(forward,41).point,bend,'no stale heading during the 90 ms refresh window');
  road.pause(); // A key can be released and pressed again between frames.
  goal={stop:true};
  assert.deepEqual(road.steer(forward,42),{stop:true,blocked:true,point:null});
  assert.equal(road.active,false);
  road.pause();
  assert.equal(road.steer(forward,43),null);
});

test('The first two solo cards each allow a short read. No free ticks, extra opportunities or frozen sleeping shifts',()=>{
  const {w,p}=valley();
  assert.equal(firstDay(w,p,true),null);
  assert.equal(firstDay({...w,difficulty:'iron'},p,false),null);
  const c=firstDay(w,p,false);
  assert.ok(!c.pause(w,p,idle,0));
  p.story.opening='grain';
  assert.equal(firstDay(w,p,false),null,'reloading does not grant a new pause');
  const before=JSON.stringify(w);
  assert.ok(c.pause(w,p,idle,500));
  assert.ok(c.pause(w,p,idle,900));
  assert.ok(!c.pause(w,p,forward,901));
  assert.ok(!c.pause(w,p,idle,2000));
  assert.equal(JSON.stringify(w),before);
  Object.assign(p,{x:PLACES.mill.x,z:PLACES.mill.z});
  w.postTraffic={nell:{action:'sleep',retryAt:w.tick+240}};
  assert.ok(wakeAt(w,'nell'));
  assert.ok(!c.pause(w,p,idle,4000));
  w.postTraffic={nell:{action:'carry',point:PLACES.camp}};
  assert.ok(!c.pause(w,p,idle,4300));
  w.postTraffic={};
  assert.ok(c.pause(w,p,idle,5000));
  assert.ok(!c.pause(w,p,idle,29000));
  assert.ok(!c.pause(w,p,idle,33000));
});
test('Immediate danger, low needs and work override reading time',()=>{
  for(const field of [{horseDue:90},{health:0},{warmth:10},{hunger:0},{work:{}},{hitAt:0},{trek:{}}]){
    const {w,p}=valley(),c=firstDay(w,p,false);
    p.story.opening='case';
    assert.ok(c.pause(w,p,idle,300));
    Object.assign(p,field);
    assert.equal(c.pause(w,p,idle,440),false,Object.keys(field)[0]);
  }
});

test('The pack, touch button and receipt agree on which food worked and what changed',()=>{
  const {p,w}=valley();
  Object.assign(p,{hunger:15,warmth:5});
  p.bag.bread=1;
  assert.match(warningText({p,w,touch:true}),/Freezing.*Hungry.*Tap Eat/);
  p.bag.bread=0;
  p.bag.meal=1;
  assert.match(warningText({p,w}),/Fish stew.*1 to eat/);
  const action={kind:'use',key:'meal'},result=command(w,'p1',action);
  assert.ok(result.ok);
  assert.equal(p.bag.meal,0);
  assert.match(actionFeedback(action,result,p),/Fish stew used · Food 90 · Warmth 55/);
  assert.equal(warningText({p,w}),'');
});

test('Show the actual cart payment, including one crown or none. A rescue costs nothing.',()=>{
  for(const [difficulty,purse,cost] of [['road',15,0],['iron',8,1],['iron',91,16],['road',50,3]]){
    const {w,p}=valley(difficulty);
    p.bag.coin=purse;
    suffer(w,p,500,'the cold');
    assert.equal(p.health,0);
    assert.ok(warningText({w,p}).includes(cost?'Cart · '+cost+' crown':'Free cart'));
    const old=w.market.camp.coin;
    rise(w,p);
    assert.deepEqual([p.bag.coin,w.market.camp.coin],[purse-cost,old+cost]);
    const saved=w.events.at(-1).text;
    assert.equal(saved,'Back at camp · '+cost+' crowns. Resting until you move or act.');
    const text=recoveryText(saved);
    assert.equal(text,'Back at camp · '+(cost?cost+(cost===1?' crown paid':' crowns paid'):'No fare'));
    const app={w,p,returnFare:{text,until:w.tick+20}};
    assert.ok(warningText(app).includes(text));
    p.recovering=false;
    assert.equal(warningText(app),text);
    w.tick+=21;
    assert.equal(warningText(app),'');
  }
  const {w,p}=valley('iron'),other=addPlayer(w,'p2'),old=p.bag.coin;
  suffer(w,p,500,'hunger');rise(w,p,other);
  assert.equal(p.bag.coin,old);assert.doesNotMatch(w.events.at(-1).text,/fare|crown/);
  assert.equal(recoveryText(w.events.at(-1).text),w.events.at(-1).text);
});

test('Rest after a fall describes the wait, keeps the fare and works at the exact end of recovery',()=>{
  const {w,p}=valley();
  p.bag.coin=28;
  suffer(w,p,500,'the cold');
  rise(w,p);
  const rest=()=>command(w,p.id,{kind:'rest'});
  assert.match(rest().message,/Return to play for 3s/);
  w.tick=w.dayTime=3*HZ-1;
  assert.match(rest().message,/Return to play for 1s/);
  assert.equal(p.bag.coin,27);
  assert.equal(w.day,1);
  w.tick++;w.dayTime++;
  assert.ok(rest().ok);
  assert.equal(w.day,2);
});

test('Nearby uses north-up bearings, suppresses an unbuilt door and does not reveal a wolf behind a solid cart',()=>{
  const {p,w}=valley();
  assert.deepEqual([0,Math.PI/2,Math.PI,-Math.PI/2].map(headingName),['north','east','south','west']);
  const old=JSON.stringify(w),list=nearbyReadings(w,p);
  assert.ok(list.some(q=>q.name==='Mara'));
  assert.ok(!list.some(q=>q.id==='door-inn'));
  assert.ok(list.every((q,i)=>!i||list[i-1].d<=q.d));
  assert.equal(JSON.stringify(w),old);
  const wolf={id:'grey',kind:'wolf',health:34,x:GRAIN_CART.x,z:GRAIN_CART.z-7};
  Object.assign(p,{x:wolf.x,z:GRAIN_CART.z+7});
  w.enemies=[wolf];
  const app={w,p,view:{project:()=>({visible:true,x:70,y:62})}};
  assert.equal(pickTarget(app,0,{width:140,height:120}),null);
  assert.match(lockReason(app,0),/Grey wolf.*Blocked/);
  assert.ok(!nearbyReadings(w,p).some(q=>q.name==='Grey wolf'));
  wolf.z=p.z-36;
  const camera=app.view;
  app.view={project(){assert.fail('out-of-range foes should never be inspected');}};
  assert.equal(lockReason(app,0),'No targets nearby.');
  wolf.z=p.z-32.01;
  assert.equal(lockReason(app,0),'No targets nearby.');
  app.view=camera;
  wolf.z=p.z-32;
  assert.match(lockReason(app,0),/Grey wolf.*Blocked/);
  wolf.z=p.z+5;
  assert.match(lockReason(app,0),/Turn to face/);
  app.view={project:()=>({visible:false})};
  assert.equal(lockReason(app,0),'No foe in sight. Drag to turn.');
  assert.doesNotMatch(lockReason(app,0),/wolf/);
  app.view=camera;
  wolf.health=0;
  assert.equal(lockReason(app,0),'No targets nearby.');
  w.enemies=[];
  assert.equal(lockReason(app,0),'No targets nearby.');
});
