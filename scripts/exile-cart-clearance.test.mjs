// Test the actual wheels, shafts and load, independently of the support
// dimensions used by the renderer. A valid centreline alone is insufficient.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from '../experiments/kitchen/vendor/r187/three.module.js';
import { addPlayer, createWorld } from '../experiments/exile/frontier/simulation.js';
import { prop, animate, dispose } from '../experiments/exile/frontier/art/index.js';
import { CART_PACE, HZ } from '../experiments/exile/frontier/mechanics.js';
import { caravanAt, freightQuote } from '../experiments/exile/frontier/economy.js';
import { clearWalk } from '../experiments/exile/frontier/fieldwork.js';
import { saddleDistance } from '../experiments/exile/frontier/horse-path.js';
import { PLACES, activeBuildings, blocked, cartLane, clamp, depth, distance, floorAt, inFootprint } from '../experiments/exile/frontier/valley.js';
import { nearby } from '../experiments/exile/frontier/life.js';
import { board, cartOffer, cartRoute, cartStep, validCart } from '../experiments/exile/frontier/cart.js';

const cases=[
  [81283,-43.634,19.522,'crossing'],
  [81283,-39.108,22.924,'crossing'],
  [347,-42.413,18.484,'hill'],
  [81283,-39,23.5,'crossing'],
];

function intersects(w,cart,tents){
  const {x,y,z}=cart.position,angle=cart.rotation.y;
  const rise=floorAt(w,x+2.85*Math.sin(angle),z+2.85*Math.cos(angle))-y;
  const grade=clamp(Math.atan2(rise,2.85),-.48,.48);
  animate(cart,{time:w.tick/HZ,dt:1/HZ,grade,speed:CART_PACE,travel:w.tick*CART_PACE/HZ});
  cart.updateMatrixWorld(true);
  const vertex=new Vector3();
  for(const label of ['front wheels','rear wheels','shafts','load']){
    const part=cart.getObjectByName('cart · '+label);
    const attr=part.geometry.attributes.position;
    assert(attr.count>0);
    for(let i=0;i<attr.count;i++){
      vertex.fromBufferAttribute(attr,i).applyMatrix4(part.matrixWorld);
      for(const tent of tents)if(inFootprint(vertex.x,vertex.z,tent,0))return label;
    }
  }
}

test('The step from the chest clears canvas with both wheels, shafts and load',()=>{
  const cart=prop('cart',{seed:'p1',freight:true,cargo:false,passenger:true});
  let rawHits=0;
  try{
    for(const [seed,x,z,id] of cases){
      const w=createWorld({seed,difficulty:'road',full:true,lived:true,hf:'5.3.1',rules:24});
      const p=addPlayer(w,'p1');
      const tents=activeBuildings(w).filter(b=>b.kind==='tent'&&b.site==='camp');
      assert(tents.length>=2);
      Object.assign(p,{x,z});p.visited.push(id);
      assert(board(w,p,cartOffer(w,p,id).ticket).ok);
      for(w.tick=0;w.tick<=14;w.tick++){
        if(w.tick)cartStep(w,p);
        assert(p.cart);
        cart.rotation.y=Math.PI-p.yaw;
        cart.position.set(p.x,floorAt(w,p.x,p.z),p.z);
        if(intersects(w,cart,tents))rawHits++;
        cartLane(w,cart.position,cart.rotation.y);
        cart.position.y=floorAt(w,cart.position.x,cart.position.z);
        assert.equal(intersects(w,cart,tents),undefined,'Departure '+x+' at tick '+w.tick);
      }
    }
    assert(rawHits>0,'Control must include a collision before clearance');
  }finally{dispose(cart);}
});

test('The lane keeps a distant axle and both previous editions on their centreline',()=>{
  for(const [hf,rules,x,z] of [['5.1.3',undefined,-39,23.5],['5.2.0',undefined,-39,23.5],['5.3.1',24,52,62]]){
    const w=createWorld({seed:81283,difficulty:'road',full:true,lived:true,hf,rules});
    const pt={x,z};
    cartLane(w,pt,.5);
    assert.deepEqual(pt,{x,z});
  }
});

// At first light the freight wagon used to occupy the exact place where
// the passenger cart turns. The old stop also put a horse 34 cm from its rider.
test('The hill turnout moves the driver and the quote together without delaying trade',()=>{
  const start={seed:347,difficulty:'road',lived:true,full:true};
  const old=createWorld({...start,hf:'5.2.0'}),w=createWorld({...start,hf:'5.3.1',rules:24});
  const hill=PLACES.hill;
  assert.equal(distance(caravanAt(old),hill),0);
  const parked=caravanAt(w);
  assert(distance(parked,hill)>=2.5);
  const p=addPlayer(w,'p1');
  Object.assign(p,{x:parked.x,z:parked.z+4.8});
  assert(distance(p,hill)>5);
  assert(freightQuote(w,p));
  assert(!freightQuote(old,p));
  let prior=parked;
  for(let t=0;t<w.dayLength;t++){
    w.dayTime=w.tick=old.dayTime=old.tick=t;
    const q=caravanAt(w),centre=caravanAt(old);
    assert.equal(q.travel,centre.travel);
    assert(distance(prior,q)<.2);
    if(distance(centre,hill)>31){assert.deepEqual(q,centre);break;}
    for(const [d,r] of [[-1.4,1],[0,1],[2.85,.65],[4.25,.48]]){
      assert(!blocked(w,q.x+d*Math.sin(q.angle),q.z+d*Math.cos(q.angle),r),'freight at '+t);
    }
    prior=q;
  }
});

test('A horse stands clear of the last cart step, in reach and on dry ground',()=>{
  for(const [seed,x,z,id] of cases){
    const w=createWorld({seed,difficulty:'road',lived:true,full:true,hf:'5.3.1',rules:24});
    const p=addPlayer(w,'p1');
    Object.assign(p,{x,z});p.visited.push(id);
    const {ticket}=cartOffer(w,p,id);
    assert(board(w,p,ticket).ok);
    let prior;
    for(w.tick=1;w.tick<=ticket.ticks;w.tick++){
      prior={x:p.x,z:p.z};
      cartStep(w,p);
    }
    assert(!p.cart&&!p.mounted);
    const horse=p.horse;
    assert(distance(p,horse)>2&&distance(p,horse)<saddleDistance);
    assert(distance(prior,horse)>1.8);
    assert(clearWalk(w,p,horse));
    for(const d of [-1,0,1.2]){
      const x=horse.x+d*Math.sin(horse.yaw),z=horse.z-d*Math.cos(horse.yaw);
      assert(!blocked(w,x,z,.65)&&depth(w,x,z)<.45);
    }
  }
});

// Keep the surveyed road, quoted fare and dismount in agreement even if
// the authority has to reconstruct the plan from a copy halfway through.
test('Arrive from the pass, woods and camp close enough to speak and ride on',()=>{
  const starts=[PLACES.camp,PLACES.mine,PLACES.summit,PLACES.woods,PLACES.falls];
  for(const {id,x,z} of starts){
    const w=createWorld({seed:347,difficulty:'road',lived:true,full:true,hf:'5.3.1',rules:24});
    const p=addPlayer(w,'p1');
    Object.assign(p,{x,z,visited:Object.keys(PLACES)});
    const {ticket}=cartOffer(w,p,'hill');
    assert(board(w,p,ticket).ok);
    const route=cartRoute(w,p);
    const metres=route.points.slice(1).reduce((d,q,i)=>d+distance(route.points[i],q),0);
    assert(Math.abs(metres-route.meters)<.001);
    assert.equal(ticket.fare,Math.ceil(metres/120));
    assert.equal(ticket.ticks,Math.max(2*HZ,Math.ceil(metres/CART_PACE*4)*HZ/4));
    while(w.tick<ticket.ticks){
      if(w.tick===Math.floor(ticket.ticks/2))p.cart=JSON.parse(JSON.stringify(p.cart));
      assert(validCart(w,p),id+' at '+w.tick);
      w.dayTime=++w.tick;
      cartStep(w,p);
    }
    assert(!p.cart);
    assert(distance(p,route.points.at(-1))<.01);
    assert(nearby(w,p,'oda')&&nearby(w,p,'dena')&&nearby(w,p,'lev'),id);
    assert(freightQuote(w,p));
    assert(distance(p,p.horse)>2&&distance(p,p.horse)<saddleDistance&&clearWalk(w,p,p.horse));
    assert(distance(p,caravanAt(w))>2.5);
  }
});
