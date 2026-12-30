import test from 'node:test';
import assert from 'node:assert/strict';
import { openValley, forSeat } from '../experiments/exile/hf/host.js';
import { prime } from '../experiments/exile/hf/kernel.js';
import { currentRules } from '../experiments/exile/frontier/rules.js';
import { addPlayer, command, connect, createWorld, tick } from '../experiments/exile/frontier/simulation.js';
import { HZ, PARTY_DAY, intent, moveHero } from '../experiments/exile/frontier/mechanics.js';
import { activeBuildings, blocked, distance, homeFor, inFootprint } from '../experiments/exile/frontier/valley.js';
import { interactions, nearby } from '../experiments/exile/frontier/life.js';
import { currentGoal, missionPin } from '../experiments/exile/frontier/wayfinding.js';
import { alight, board, cartOffer, cartRoute, cartStep, validCart } from '../experiments/exile/frontier/cart.js';
import { clear } from '../experiments/exile/frontier/road-step.js';
import { RoomClient } from '../experiments/exile/frontier/room.js';
import { Household } from '../experiments/exile/frontier/household-client.js';
import { applyMotion, motion, project } from '../experiments/exile/frontier/protocol.js';
import { recordedIntent } from '../experiments/exile/frontier/record.js';
import { training } from '../experiments/exile/frontier/training.js';

const previous={seed:87201,difficulty:'road',full:true,lived:true,hf:'5.2.0'};
const current={...previous,hf:'5.3.1',rules:24};
const point=({x,z})=>({x,z});
const west=w=>activeBuildings(w).find(b=>b.id==='camp-12');

test('The household marker, prompt and physical chest agree across same-seed editions',()=>{
  const old=createWorld(previous),w=createWorld(current);
  assert(currentRules(w)&&!currentRules(old));
  for(const world of [old,w,old,w]){
    const chest=activeBuildings(world).find(b=>b.kind==='chest'&&b.site==='camp');
    assert.deepEqual(homeFor('home',world),point(chest));
    assert.equal(inFootprint(chest.x,chest.z,west(world),0),world===w);
  }
  assert.deepEqual(homeFor('home',old),{x:-38.65,z:22.7});
  const at=homeFor('home',w);
  for(let i=1;i<=6;i++){
    const p=addPlayer(w,'p'+i);
    assert(!blocked(w,p.x,p.z,.4)&&!blocked(w,p.horse.x,p.horse.z,.67));
    assert(nearby(w,p,'mara'));
    const prompt=interactions(w,p).find(a=>a.npc==='home');
    assert.deepEqual(prompt?.point,[1,5,6].includes(i)?at:undefined);
  }
  const p=w.players.p1;
  Object.assign(p.story,{opening:'grain',decisions:{midnight:'crews'},endings:{bread:'commons',river:'ferries',crown:'assembly'}});
  assert.deepEqual(currentGoal(w,p,missionPin(p,{id:'keys'})).point,at);
  assert(nearby(w,{...p,x:at.x,z:at.z+5.199},'home'));
  assert(!nearby(w,{...p,x:at.x,z:at.z+5.201},'home'));
});

function clearStep(w,a,b){
  for(let j=0;j<=32;j++)assert(!blocked(w,a.x+(b.x-a.x)*j/32,a.z+(b.z-a.z)*j/32,.34));
}

// W+A at the initial bearing, W at +17°, W at −37° then −16°. On the old
// layout all three stop at the join and remain still for the last second.
for(const dayLength of [6000,PARTY_DAY])test('Both predictors follow the west entrance on a '+dayLength+' tick day',()=>{
  const w=createWorld({...current,dayLength});
  for(const [id,n,degrees] of [['p3',23],['p5',13,17],['p6',7,-37]]){
    const p=addPlayer(w,id),yaw=p.yaw;
    p.training=training(p.story.generation);
    let at;
    for(let i=0;i<n+HZ;i++){
      const a=id==='p3'?yaw-Math.PI/4:(id==='p6'&&i>=6?-16:degrees)*Math.PI/180;
      const input=recordedIntent({x:Math.sin(a),z:-Math.cos(a),yaw:a});
      const room=Object.assign(new RoomClient({id},{}),{online:true,space:w,input});
      const from=point(p);
      const solo=Household.prototype.local.call({live:true,input,elapsed:1/HZ},w,p);
      const party=room.local(1/HZ,0);
      assert.deepEqual(point(p),from);
      moveHero(w,p,input);
      for(const pose of [solo,party])assert(distance(p,pose)<1e-8);
      clearStep(w,from,p);
      if(i===n-1)at=point(p);
      if(i===n+1)assert(distance(p,at)>.05);
    }
    assert(distance(p,at)>.8);
    const end=point(p);
    moveHero(w,p,intent());
    assert.equal(distance(p,end),0);
    assert.equal(p.speed,0);
  }
});

test('A direct press stays blocked and a clear endpoint cannot cut across a corner',()=>{
  const w=createWorld(current),p=addPlayer(w,'p1'),b=west(w);
  const c=Math.cos(b.angle),s=Math.sin(b.angle);
  const at=(x,z)=>({x:b.x+c*x+s*z,z:b.z-s*x+c*z});
  const front=at(0,b.depth/2+.341);
  for(const input of [recordedIntent({x:-s,z:-c}),recordedIntent({x:-s*.15,z:-c*.15}),
    intent({x:-.4,z:-.9,block:true}),intent({x:-.4,z:-.9,aim:true})]){
    Object.assign(p,front);
    moveHero(w,p,input);
    assert.equal(distance(p,front),0);
  }
  const from=at(b.width/2+.355,b.depth/2+.22),to=at(b.width/2+.255,b.depth/2+.39);
  assert(!blocked(w,from.x,from.z,.34)&&!blocked(w,to.x,to.z,.34));
  assert(blocked(w,(from.x+to.x)/2,(from.z+to.z)/2,.34));
  Object.assign(p,from);
  const d=distance(from,to);
  moveHero(w,p,intent({x:(to.x-from.x)/d,z:(to.z-from.z)/d}));
  assert(distance(p,from)>.1);
  clearStep(w,from,p);
});

test('The millimetre motion row stays outside the canvas on a shallow approach',()=>{
  const w=createWorld({...current,seed:347}),p=addPlayer(w,'p6'),b=west(w);
  p.training=training(p.story.generation);
  const c=Math.cos(b.angle),s=Math.sin(b.angle),a=Math.PI/5;
  const u=-b.width/2-.34-.35,v=-1.1;
  Object.assign(p,{x:b.x+c*u+s*v,z:b.z-s*u+c*v});
  const input=intent({x:c*Math.cos(a)+s*Math.sin(a),z:c*Math.sin(a)-s*Math.cos(a)});
  const packet=structuredClone(project(w,p.id));
  for(let k=0;k<5;k++){
    w.tick++;
    moveHero(w,p,input);
    applyMotion(packet,motion(w,p.id));
    const q=packet.players[p.id];
    assert(distance(p,q)<.00071);
    assert(!blocked(packet,q.x,q.z,.34));
  }
});

test('The cart keeps the same entrance through booking, validation and a companion’s wait',()=>{
  const w=openValley({...current,seed:81283,dayLength:PARTY_DAY});
  const p=addPlayer(w,'p1'),friend=addPlayer(w,'p2');
  prime(w);
  const origin={x:-39,z:23.5};
  assert(clear(w,p,origin,.34,false));
  Object.assign(p,origin);
  p.visited.push('crossing');
  const old=createWorld({...previous,seed:w.seed});
  const ticket={kind:'travel',id:'crossing',from:'camp',fare:1,ticks:40};
  assert.equal(cartOffer(old,p,ticket.id).wait,'Move to the road');
  assert.deepEqual(cartOffer(forSeat(w,p.id),p,ticket.id).ticket,ticket);
  const coin=p.bag.coin;
  assert(!command(w,p.id,{...ticket,fare:0}).ok);
  assert(command(w,p.id,ticket).ok);
  assert.equal(p.bag.coin,coin-1);
  assert(validCart(w,p));
  assert(!validCart(old,p),'a cached plan belongs to its own layout');
  const peer=forSeat(w,friend.id).players.p1;
  assert.equal(peer.motion,'cart');
  assert.equal(peer.cart,undefined);
  const end=cartRoute(w,p).points.at(-1);
  for(let n=1;n<=40;n++){
    if(n===12){
      connect(w,p.id,false);
      const parked=point(p);
      for(let k=0;k<5;k++)tick(w);
      assert.deepEqual(point(p),parked);
      assert(validCart(w,structuredClone(p)));
      connect(w,p.id,true);
    }
    const from=point(p);
    tick(w);
    assert(distance(from,p)<=1.201);
    if(n<40)assert(p.cart&&validCart(w,structuredClone(p)));
  }
  assert.equal(w.tick,45);
  assert.equal(p.cart,undefined);
  assert.deepEqual(point(p),end);
  assert(w.events.some(e=>e.actor===p.id&&e.kind==='travel'&&/^Arrived/.test(e.text)));
});

// The first journey used to cross between samples. The others returned
// “Road closed” immediately or on tick two after selling a valid ticket.
for(const [seed,x,z,id,ticks] of [
  [81283,-43.634,19.522,'crossing',50],
  [81283,-39.108,22.924,'crossing',40],
  [347,-42.413,18.484,'hill',65],
])test('A cart leaving '+x+' reaches '+id+' around the canvas',()=>{
  const w=createWorld({...current,seed}),p=addPlayer(w,'p1'),b=west(w);
  Object.assign(p,{x,z});
  assert(!blocked(w,x,z,.34));
  p.visited.push(id);
  const coin=p.bag.coin,ticket={kind:'travel',from:'camp',id,fare:1,ticks};
  assert.deepEqual(cartOffer(w,p,id).ticket,ticket);
  assert(board(w,p,ticket).ok);
  assert(alight(w,p,{id,since:p.since}).ok);
  assert.equal(p.bag.coin,coin);
  assert(board(w,p,ticket).ok);
  const outside=(a,q)=>{
    for(let i=1;i<=256;i++)assert(!inFootprint(a.x+(q.x-a.x)*i/256,a.z+(q.z-a.z)*i/256,b,.34));
  };
  const {points}=cartRoute(w,p);
  for(let j=1;j<points.length;j++)outside(points[j-1],points[j]);
  for(let j=1;j<=ticks;j++){
    const from=point(p);
    w.tick=j;
    cartStep(w,p);
    outside(from,p);
    if(j<ticks)assert(p.cart&&validCart(w,j===2?structuredClone(p):p));
  }
  assert.deepEqual(point(p),points.at(-1));
  assert.equal(p.bag.coin,coin-1);
});

test('The first cart step uses the same clearance samples as the paid quote',()=>{
  const w=createWorld({...current,seed:81283}),p=addPlayer(w,'p1'),id='crossing';
  const tent=west(w);
  Object.assign(p,{x:tent.x+.8926,z:tent.z-3.3804});
  p.visited.push(id);
  const mm=v=>Math.round(v*1000)/1000;
  const rounded={...p,x:mm(p.x),z:mm(p.z)};
  const ticket=cartOffer(w,rounded,id).ticket,coin=p.bag.coin;
  assert.deepEqual(ticket,{kind:'travel',from:'camp',id,fare:1,ticks:45});
  assert.deepEqual(cartOffer(w,p,id).ticket,ticket);
  assert(board(w,p,ticket).ok);
  const from=point(p);
  w.tick=1;cartStep(w,p);
  assert(p.cart&&validCart(w,p));
  clearStep(w,from,p);
  assert(distance(from,p)>.5);
  for(w.tick=2;w.tick<=ticket.ticks;w.tick++)cartStep(w,p);
  assert(!p.cart&&w.events.some(e=>e.kind==='travel'&&/^Arrived/.test(e.text)));
  assert.equal(p.bag.coin,coin-1);
});

test('A passenger faces the turn in increments the map and the cart can follow',()=>{
  const w=createWorld({...current,seed:81283}),p=addPlayer(w,'p1'),id='crossing';
  Object.assign(p,{x:-43.634,z:19.522});
  p.visited.push(id);
  const ticket=cartOffer(w,p,id).ticket;
  assert(board(w,p,ticket).ok);
  let changed=false;
  for(w.tick=1;w.tick<ticket.ticks;w.tick++){
    const from=p.yaw;
    cartStep(w,p);
    const d=Math.abs(Math.atan2(Math.sin(p.yaw-from),Math.cos(p.yaw-from)));
    assert(d<=6.2/HZ+1e-10,'Cart reversed at tick '+w.tick);
    if(d>.1)changed=true;
    assert(p.cart&&validCart(w,p));
  }
  assert(changed);
});
