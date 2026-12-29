import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, addPlayer, command } from '../experiments/exile/frontier/simulation.js';
import { HZ, intent, moveHero } from '../experiments/exile/frontier/mechanics.js';
import { bearing, blocked, depth, distance, PLACES, siteAt } from '../experiments/exile/frontier/valley.js';
import { NEEDLE_BELL, NEEDLE_ROUTE, needleFloor } from '../experiments/exile/frontier/needle.js';
import { merchantRoutes } from '../experiments/exile/frontier/price-book.js';
import { itinerary, roadStep, trailGoal } from '../experiments/exile/frontier/roadbook.js';

function start(seed,from,riding){
  const w=createWorld({seed,difficulty:'hearth'}),p=addPlayer(w,'p1');
  if(from){
    p.x=from.x;p.z=from.z;
    p.horse={x:p.x,z:p.z};
  }
  if(riding)assert.ok(command(w,p.id,{kind:'mount'}).ok);
  return {w,p};
}

function forward(p,point){
  const yaw=bearing(p,point);
  return intent({yaw,x:Math.sin(yaw),z:-Math.cos(yaw)});
}

// R faces the live marker. Hold W between presses. Only the normal movement
// code may change position or dismount the rider. Leave the weather fixed.
function follow(w,p,site,seconds=.3,stopAtBank=false){
  const riding=p.mounted,steps=Math.round(seconds*HZ),start=itinerary(w,p,site);
  const limit=HZ*(start.meters/(riding?5:2)+10);
  let still=0;
  for(let i=0;i<limit;i+=steps){
    const goal=trailGoal(w,p,site);
    if(!goal.route)break;
    if(goal.stop){
      assert.ok(stopAtBank,'A safe road cannot ask for a dismount');
      assert.equal(p.mounted,true);
      assert.match(goal.text,/Deep water.*Dismount/);
      return goal;
    }
    const input=forward(p,goal.point);
    const last={x:p.x,z:p.z};
    for(let t=0;t<steps;t++){
      moveHero(w,p,input);
      assert.ok(!blocked(w,p.x,p.z,riding?.57:.34));
      assert.ok(depth(w,p.x,p.z)<=.84,'Deep water at '+[p.x,p.z]+' on '+goal.text);
      assert.equal(p.mounted,riding);
      if(siteAt(p)===site){
        assert.ok(!stopAtBank,'Reached the other bank without stopping');
        return;
      }
    }
    still=distance(p,last)<.02?still+1:0;
    assert.ok(still<4,'Stuck at '+[p.x,p.z]+' with '+Math.round(goal.meters)+' m left to '+site);
  }
  assert.fail('Did not reach '+site+' from '+JSON.stringify(start.points[0])+'; stopped at '+[p.x,p.z]);
}

test('A four-barley delivery clears the Greywood crates and crosses King’s Ford in the saddle',()=>{
  for(const seed of [3,87201])for(const seconds of [.1,.3]){
    const {w,p}=start(seed);
    const {bill,to,revenue}=merchantRoutes(w,p).find(q=>q.to==='fort'&&q.bill.key==='grain'&&q.bill.amount===4);
    assert.ok(command(w,p.id,{...bill,to,estimate:revenue}).ok);
    assert.ok(command(w,p.id,{kind:'mount'}).ok);
    follow(w,p,to,seconds);
  }
});

test('The marked road keeps a rider or walker out of deep water on both banks',()=>{
  for(const seconds of [.1,.3])for(const riding of [true,false])for(const [from,to] of [[null,'mill'],[PLACES.mill,'hill'],[PLACES.fort,'camp']]){
    const {w,p}=start(2082360127,from,riding);
    assert.deepEqual(itinerary(w,p,to).water,{name:'King’s Ford',swim:false});
    assert.doesNotMatch(trailGoal(w,p,to).place,/Bell Ferry/);
    follow(w,p,to,seconds);
  }
});

test('A shallow road also needs a shallow bearing around the bend at King’s Ford',()=>{
  const {w,p}=start(81,{x:6,z:-102},true);
  function peak(q){
    let value=0;
    for(let i=0;i<=100;i++)
      value=Math.max(value,depth(w,p.x+(q.x-p.x)*i/100,p.z+(q.z-p.z)*i/100));
    return value;
  }
  // The old 15 m look ahead sent the horse across a 1.23 m channel.
  assert.ok(peak({x:-4.1741,z:-111.2783})>1.2);
  const road=itinerary(w,p,'hill');
  assert.deepEqual(road.water,{name:'King’s Ford',swim:false});
  assert.ok(peak(road.step)<=.84);
  follow(w,p,'hill');
});

test('A rider can recover from the old jam against the Greywood crate',()=>{
  const {w,p}=start(3,{x:-31.41979333851119,z:22.73390086661958},true);
  follow(w,p,'fort');
});

test('After a direct bearing hits the cliff, the road leads down the stairs to Greywood',()=>{
  for(const seconds of [.1,.3]){
    const {w,p}=start(2082360127,NEEDLE_BELL);
    const direct=forward(p,PLACES.camp);
    for(let i=0;i<5*HZ;i++)moveHero(w,p,direct);
    assert.equal(p.speed,0);
    assert.equal(needleFloor(p.x,p.z,NaN),NEEDLE_BELL.y);
    const trip=itinerary(w,p,'camp');
    assert.ok(trip.points.includes(NEEDLE_ROUTE[0]));
    assert.match(trip.direction,/stairs down/);
    follow(w,p,'camp',seconds);
  }
});

test('Survey markers stay on the stairs in both directions',()=>{
  const {w,p}=start(3,NEEDLE_ROUTE[0]);
  for(const end of [NEEDLE_BELL,PLACES.summit]){
    for(let t=0;t<30*HZ&&distance(p,end)>1.5;t+=6){
      const input=forward(p,roadStep(w,p,end));
      for(let j=0;j<6;j++)moveHero(w,p,input);
    }
    assert.ok(distance(p,end)<=1.5);
  }
});

test('Greywood’s north entrance leads past the grain cart even from the wrong side',()=>{
  for(const riding of [false,true]){
    const {w,p}=start(87201,PLACES.hollow,riding);
    follow(w,p,'crossing',.1);
  }
});

test('A storm stops guidance before either bank forces a dismount. A repaired bridge stays open.',()=>{
  for(const [from,to] of [['falls','fort'],['fort','falls'],['camp','marsh'],['marsh','camp'],['camp','mill'],['mill','camp']]){
    const {w,p}=start(2082360127,PLACES[from],true);
    w.flood=.96;
    assert.equal(itinerary(w,p,to).water.swim,true);
    const stop=follow(w,p,to,.3,true);
    assert.ok(depth(w,p.x,p.z)<=.84);
    // Without a stop, continuing along this exact bearing would cost the mount.
    const rider=structuredClone(p),input=forward(p,stop.point);
    for(let i=0;i<HZ;i++)moveHero(w,rider,input);
    assert.equal(rider.mounted,false);
    assert.ok(command(w,p.id,{kind:'mount'}).ok);
    assert.match(trailGoal(w,p,to).text,/Swim ahead/);
  }
  const {w,p}=start(3,null,true);
  w.flood=.96;w.built.bridge=1;
  follow(w,p,'mill');
});

test('Roads name a river bend outside the old 17 m cutoff, away from either ford',()=>{
  const {w}=start(0),point={x:18,z:36};
  assert.ok(depth(w,point.x,point.z)>.84);
  assert.deepEqual(itinerary(w,point,'marsh').water,{name:'River Alder',swim:true});
});

test('Player maps count a flooded ford once even when two road segments meet in the water',()=>{
  const {w,p}=start(3,PLACES.falls,true);
  w.flood=.96;
  const resident=itinerary(w,PLACES.falls,'fort');
  const crossing=itinerary(w,p,'fort');
  assert.ok(crossing.meters<70,'Toll Fort is about 68 m away by the north road');
  assert.deepEqual(crossing.water,{name:'King’s Ford',swim:true});
  assert.equal(itinerary(w,PLACES.falls,'fort').meters,resident.meters);
  w.flood=.16;
  Object.assign(p,{x:PLACES.camp.x,z:PLACES.camp.z});
  const shallow=itinerary(w,p,'mill');
  assert.deepEqual(shallow.water,{name:'King’s Ford',swim:false});
  assert.ok(shallow.points.includes(PLACES.falls));
});
