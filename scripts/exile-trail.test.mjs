import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, addPlayer, command, tick, restore } from '../experiments/exile/frontier/simulation.js';
import { distance, PLACES, blocked, depth, SITES_LIST, BUILDINGS, findSpace } from '../experiments/exile/frontier/valley.js';
import { itinerary, trailGoal } from '../experiments/exile/frontier/roadbook.js';
import { saddleDistance } from '../experiments/exile/frontier/horse-path.js';

test('Leaving either dry pier at Bell Ferry warns about the crossing actually taken',()=>{
  const w=createWorld({seed:3852810461});
  w.flood=.16;
  for(const [x,across,home] of [[-4,'fort','camp'],[4,'camp','mill']]){
    const p={x,z:0,mounted:true};
    assert.equal(depth(w,x,0),0);
    const trip=itinerary(w,p,across);
    assert.ok(trip.points.includes(PLACES.falls));
    assert.deepEqual(trip.water,{name:'King’s Ford',swim:false});
    assert.equal(itinerary(w,p,home).water,null);
    for(const wet of [{x:Math.sign(x)*3,z:0},{x,z:2}]){
      assert.ok(depth(w,wet.x,wet.z)>.84);
      assert.deepEqual(itinerary(w,wet,home).water,{name:'Bell Ferry',swim:true});
    }
  }
});

test('A trail is independent of the camera and distinguishes the two fords from a repaired span',()=>{
  const w=createWorld({seed:31,difficulty:'hearth'}),p=addPlayer(w,'p1');
  Object.assign(p,{x:PLACES.camp.x,z:PLACES.camp.z,mounted:true});
  w.flood=0;
  const dry=itinerary(w,p,'mill');
  assert.ok(!dry.water?.swim);
  assert.ok(dry.points.some(q=>q.z<-104||q.z>66));
  for(const yaw of [-3,-2,0,2,3])assert.deepEqual(itinerary(w,{...p,yaw},'mill'),dry);
  w.flood=.95;
  const flood=itinerary(w,p,'mill');
  assert.ok(flood.water?.swim);
  w.built.bridge=1;
  const span=itinerary(w,p,'mill');
  assert.equal(span.water?.swim||false,false);
  assert.ok(span.meters<dry.meters);
  assert.ok(span.points.some(q=>q.x===0&&q.z===0));
  assert.equal(trailGoal(w,p,'camp').point,PLACES.camp);
  assert.equal(itinerary(w,p,'camp'),null);
});
test('All named places connect. A dry route does not conceal a river swim',()=>{
  for(const seed of [1,81,422]){
    const w=createWorld({seed});w.flood=.16;
    for(const a of SITES_LIST)for(const b of SITES_LIST){
      if(a===b)continue;
      const trip=itinerary(w,a,b.id);
      assert.ok(trip&&trip.points.at(-1)===b,a.id+' to '+b.id);
      assert.ok(trip.meters>=distance(a,b)-.035&&trip.meters<1100);
      assert.ok(!trip.water?.swim);
      for(let i=1;i<trip.points.length;i++){
        const q=trip.points[i-1],r=trip.points[i];
        if(Math.min(Math.abs(q.x),Math.abs(r.x))>17&&q.x*r.x>0)continue;
        for(let j=0,n=Math.ceil(distance(q,r));j<=n;j++){
          const at=depth(w,q.x+(r.x-q.x)*j/n,q.z+(r.z-q.z)*j/n);
          assert.ok(at<=.84,[seed,a.id,b.id,at].join(' '));
        }
      }
    }
  }
});
test('Calling a horse and mounting are separate. A horse comes around a tent in view',()=>{
  const w=createWorld({seed:195,difficulty:'hearth'}),p=addPlayer(w,'p1');
  const tent=BUILDINGS.find(b=>b.kind==='tent'&&b.site==='camp');
  Object.assign(p,findSpace(w,tent.x,tent.z+5,.81));
  p.horse=findSpace(w,tent.x,tent.z-5,.74);
  assert.ok(!command(w,p.id,{kind:'mount'}).ok);
  assert.equal(p.horseDue,0);
  assert.ok(command(w,p.id,{kind:'whistle'}).ok);
  assert.ok(!command(w,p.id,{kind:'whistle'}).ok);
  let n=0,deviation=0;
  tick(w);
  const other=restore(JSON.stringify(w));
  while(p.horseDue&&n++<600){
    const last={...p.horse};
    tick(w);tick(other);
    assert.ok(distance(p.horse,last)<.56,'The horse cannot jump across a wall.');
    assert.ok(!blocked(w,p.horse.x,p.horse.z,.5));
    deviation=Math.max(deviation,Math.abs(p.horse.x-tent.x));
  }
  assert.equal(p.horseDue,0);
  assert.ok(n>10&&deviation>1);
  assert.deepEqual(other.players.p1.horse,p.horse);
  assert.ok(!p.mounted&&distance(p,p.horse)<=saddleDistance);
  assert.ok(command(w,p.id,{kind:'mount'}).ok);
  assert.equal(p.mounted,true);
  assert.ok(!command(w,p.id,{kind:'whistle'}).ok);
});
