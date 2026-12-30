import test from 'node:test';
import assert from 'node:assert/strict';
import { crossingTrip } from './exile-timetable.mjs';
import { createWorld, addPlayer, command, connect, tick, restore } from '../experiments/exile/frontier/simulation.js';
import { PLACES, findSpace, distance, bearing, deltaAngle, siteAt } from '../experiments/exile/frontier/valley.js';
import { ISLANDS, TIDE_X, atSea, canSail } from '../experiments/exile/frontier/tidewater.js';
import { seaRoute } from '../experiments/exile/frontier/sea-chart.js';
import { CROSSING_TICKS, aboard, withinLine, courseFor, windAt } from '../experiments/exile/frontier/navigation.js';
import { seaVisit, seaLife } from '../experiments/exile/frontier/story/straits.js';
import { portLedger } from '../experiments/exile/frontier/coast.js';
import { interactions } from '../experiments/exile/frontier/life.js';
import { project, applyMotion, motion } from '../experiments/exile/frontier/protocol.js';

const copy=w=>restore(JSON.stringify(w));
function yes(w,p,kind,opts={}){
  const q=command(w,p.id,{kind,...opts});
  assert.equal(q.ok,true,kind+' · '+q.message);
  return q;
}
function no(w,p,kind,opts={}){
  const before=JSON.stringify(w);
  assert.equal(command(w,p.id,{kind,...opts}).ok,false,kind);
  assert.equal(JSON.stringify(w),before,kind+' mutated world');
}
test('Riders can find the ferry without boarding or remounting by accident',()=>{
  const w=createWorld({seed:7,difficulty:'hearth'}),p=addPlayer(w,'p1');
  Object.assign(p,findSpace(w,PLACES.harbour.x,PLACES.harbour.z));
  p.mounted=true;
  const [first]=interactions(w,p);
  assert.equal(first.kind,'mount');
  assert.match(first.label,/Dismount for ferry/);
  no(w,p,'passage',{ticks:CROSSING_TICKS});
  yes(w,p,'mount');
  for(let i=0;i<24;i++)tick(w);
  assert.equal(p.mounted,false);
  assert.equal(siteAt(p),'harbour');
  const choices=interactions(w,p);
  assert.equal(choices[0].kind,'passage');
  assert.ok(choices.some(a=>a.kind==='mount'));
  assert.ok(choices.some(a=>a.page==='market'));
});
function trip(count=1,seed=7,difficulty='hearth'){
  const w=createWorld({seed,difficulty});
  const crew=Array.from({length:count},(_,n)=>addPlayer(w,'p'+(n+1)));
  for(const p of crew){
    no(w,p,'passage',{ticks:CROSSING_TICKS});
    Object.assign(p,findSpace(w,PLACES.harbour.x,PLACES.harbour.z));
    assert.equal(siteAt(p),'harbour');
    assert.ok(interactions(w,p).some(a=>a.kind==='passage'));
    crossingTrip(w,p,{kind:'passage'});assert.ok(atSea(p.x));
  }
  return {w,crew,p:crew[0]};
}
function sail(w,p,id){
  const path=seaRoute(w,p,id);
  assert.ok(path.length>1,w.seed+': no bearing to '+id);
  for(const [k,point] of path.entries()){
    if(!k)continue;
    for(let t=0;distance(p,point)>(k===path.length-1?8:2.6);t++){
      assert.ok(t<1600,w.seed+': shoal on course to '+id+' at turn '+k);
      const d=deltaAngle(p.yaw,bearing(p,point));
      tick(w,{[p.id]:{x:Math.max(-1,Math.min(1,d*3)),z:Math.abs(d)<.48?-Math.min(1,distance(p,point)/8):0,sprint:true}});
      assert.equal(canSail(w,p.x,p.z,1.53,p.yaw),true);
    }
  }
  assert.equal(withinLine(p)?.id,id);
  yes(w,p,'land',{id});
}
function walk(w,p,trail){
  for(const q of trail){
    for(let t=0;distance(p,q)>.44;t++){
      assert.ok(t<170,'walk to '+JSON.stringify(q));
      const yaw=bearing(p,q);
      tick(w,{[p.id]:{x:Math.sin(yaw),z:-Math.cos(yaw),yaw}});
    }
  }
}
function reply(w,p,id,key){
  const view=seaVisit(w,p,id),offer=view.choices.find(x=>x.key===key);
  assert.ok(offer,key+' at '+id);
  const data={id,choice:offer.id};
  yes(w,p,'straits',data);
  no(w,p,'straits',data);
  copy(w);
}

test('A whole voyage by helm and foot earns an agreement and the deposit exactly once',()=>{
  const {p,w}=trip(1,42);
  const start=p.bag.coin;
  const route={roads:'bond',light:'order',arch:'crew',green:'marks',salt:'weight'};
  for(const [id,key] of Object.entries(route)){
    if(id!=='roads')sail(w,p,id);
    const trail=ISLANDS[id].trail;
    no(w,p,'straits',{id,choice:seaVisit(w,p,id).choices[0].id});
    walk(w,p,trail);
    assert.ok(interactions(w,p).some(a=>a.kind==='sound'&&a.id===id));
    reply(w,p,id,key);
    if(id==='roads'){
      assert.equal(p.bag.coin,start-2);reply(w,p,id,'raise');
      assert.deepEqual(w.signals,['roads']);assert.equal(p.bag.wood,3);
    }
    walk(w,p,[...trail].reverse());
    yes(w,p,'sail',{id});
  }
  sail(w,p,'roads');
  walk(w,p,ISLANDS.roads.trail);
  reply(w,p,'roads','guide');
  reply(w,p,'roads','pilot');
  assert.equal(p.bag.coin,start);
  assert.equal(seaLife(w,p).beacon,true);
  assert.equal(p.stats.landings,5);
  assert.equal(p.stats.kills,0);
  walk(w,p,[...ISLANDS.roads.trail].reverse());
  crossingTrip(w,p,{kind:'packet',id:'roads'});
  assert.equal(siteAt(p),'harbour');
  copy(w);
});

test('Six berths, voluntary helm, disconnected skipper, return and separate landings',()=>{
  const {w,p,crew}=trip(6);
  const [a,b,c,d]=crew;
  yes(w,p,'sail',{id:'roads'});
  for(const q of crew.slice(1))yes(w,q,'join',{id:p.id});
  assert.equal(aboard(w,a.id).length,6);
  no(w,c,'helm',{id:p.id});
  no(w,b,'hold');no(w,p,'land',{id:'arch'});
  const start={x:p.x,z:p.z},yaw=p.yaw;
  for(let i=0;i<35;i++)tick(w,{p2:{x:1,z:-1}});
  assert.equal(p.yaw,yaw);assert.equal(distance(start,p),0);
  for(let i=0;i<80;i++)tick(w,{p1:{z:-1},p2:{z:-1}});
  assert.ok(distance(start,p)>12);assert.ok(b.stamina<100);
  assert.deepEqual(crew.map(q=>q.x),Array(6).fill(p.x));
  no(w,p,'land',{id:'roads'});
  yes(w,p,'offerHelm',{id:c.id});
  no(w,d,'helm',{id:p.id});
  yes(w,c,'helm',{id:p.id});
  assert.equal(w.ships.p1,undefined);assert.equal(a.aboard,c.id);
  const point={x:c.x,z:c.z};
  connect(w,c.id,false);
  for(let i=0;i<15;i++)tick(w,{p1:{z:-1}});
  assert.equal(aboard(w,'p1').length,5);
  assert.equal(distance(point,c),0);
  connect(w,c.id,true);assert.equal(distance(point,c),0);
  yes(w,a,'hold');yes(w,c,'join',{id:a.id});
  const saved=copy(w);
  assert.equal(aboard(saved,'p1').length,6);
  assert.ok(!('cargo' in project(w,p.id).players[c.id]));
  assert.ok(!('straits' in project(w,p.id).players[c.id]));
  const other=JSON.parse(JSON.stringify(project(w,d.id)));
  tick(w,{p1:{x:.4,z:-1}});
  applyMotion(other,JSON.parse(JSON.stringify(motion(w,d.id))));
  assert.deepEqual(other.ships,w.ships);
  for(const q of crew)crossingTrip(w,q,{kind:'tow',id:'roads'});
  assert.deepEqual(w.ships,{});
  for(const q of crew)assert.equal(q.aboard,null);
  copy(w);
});

test('Docket, inventory and reserved fee survive a disconnect. Delivery pays once',()=>{
  const {w,p}=trip();
  const {run}=portLedger(w,p,'roads');
  const order={id:'roads',method:'load',day:w.day,to:run.to};
  const sum=()=>Object.values(w.ports).reduce((n,m)=>n+m.coin,0)+p.bag.coin+(p.cargo?.fee||0);
  const before=sum(),market=w.ports.roads,buyer=w.ports[run.to];
  const initial=market.stock[run.key],expected=buyer.stock[run.key],capital=p.bag.coin;
  no(w,p,'quaytrade',{...order,day:2});
  yes(w,p,'quaytrade',order);assert.equal(sum(),before);
  no(w,p,'quaytrade',order);assert.equal(market.stock[run.key],initial-2);
  yes(w,p,'quaytrade',{...order,method:'return',from:'roads'});
  assert.equal(sum(),before);assert.equal(market.stock[run.key],initial);assert.equal(p.course,null);
  yes(w,p,'quaytrade',order);
  assert.equal(courseFor(w,p).id,run.to);
  yes(w,p,'sail',{id:'roads'});
  connect(w,p.id,false);connect(w,p.id,true);
  const deliver={id:run.to,method:'deliver',day:w.day,from:run.from};
  no(w,p,'quaytrade',deliver);
  for(const mutate of [
    x=>x.players.p1.cargo.fee++,
    x=>x.players.p1.cargo.to='roads',
    x=>x.ships.p1.x-=60,
    x=>x.ships.p1.offer='p1',
    x=>x.players.p1.aboard='p6',
    x=>x.signals.push('light','light'),
    x=>x.ports.arch.coin=-1,
  ]){
    const x=structuredClone(w);mutate(x);
    assert.throws(()=>copy(x));
  }
  copy(w);sail(w,p,run.to);
  yes(w,p,'quaytrade',deliver);
  assert.equal(buyer.stock[run.key],expected+2);
  no(w,p,'quaytrade',deliver);
  assert.equal(sum(),before);assert.equal(p.bag.coin,capital+run.fee);
  const item=portLedger(w,p,run.to).items.find(i=>i.key===run.key);
  const sale={method:'buy',id:run.to,key:item.key,price:item.price};
  no(w,p,'quaytrade',{...sale,price:-1});
  yes(w,p,'quaytrade',sale);
  assert.equal(sum(),before);assert.equal(buyer.stock[item.key],expected+1);
  copy(w);
});

test('a full crew on a broad reach can restore a checkpoint at peak storm speed',()=>{
  const {w,p,crew}=trip(4,466);
  for(const q of crew){
    Object.assign(q,ISLANDS.roads.goal);
    yes(w,q,'rest');
  }
  assert.equal(w.weather,'storm');
  w.tech.push('weaving','rigging');
  p.skills.push('boatman','tiller','mariner');
  for(const q of crew)Object.assign(q,ISLANDS.roads.dock);
  yes(w,p,'sail',{id:'roads'});
  for(const q of crew.slice(1))yes(w,q,'join',{id:p.id});

  // The gust peaks in open water north of South Roads, 28 s into day two.
  for(let i=0;i<458;i++)tick(w);
  const ship=w.ships[p.id],start={x:TIDE_X-96,z:-13,yaw:.194};
  for(const q of [ship,...crew])Object.assign(q,start);
  assert.ok(canSail(w,ship.x,ship.z,1.53,ship.yaw));
  copy(w);
  const rowing=Object.fromEntries(crew.map(q=>[q.id,{z:-1,sprint:true}]));
  for(let i=0;i<102;i++)tick(w,rowing);
  assert.ok(canSail(w,ship.x,ship.z,1.53,ship.yaw));
  assert.ok(windAt(w,ship).wind>9.6);
  const saved=copy(w);
  assert.equal(ship.speed,19);
  assert.deepEqual(saved.ships,w.ships);
  assert.equal(aboard(saved,p.id).length,4);
  saved.ships[p.id].speed=19.01;
  assert.throws(()=>copy(saved));
});

test('Crew can retreat under oars. Letting go stops an unattended boat. Saving does not change the trajectory',()=>{
  const {w,p}=trip();
  yes(w,p,'sail',{id:'roads'});
  const flow=windAt(w,p);
  assert.ok(flow.wind>0);
  assert.equal(windAt(w,{...p,yaw:flow.yaw+Math.PI}).drive,0);
  assert.ok(windAt(w,{...p,yaw:flow.yaw}).drive>.5);
  for(let i=0;i<70;i++)tick(w,{p1:{z:-1}});
  const restored=copy(w);
  for(const state of [w,restored]){
    for(let i=0;i<50;i++)tick(state,{p1:{z:1,x:.15}});
    assert.ok(state.ships.p1.speed<0);
    for(let i=0;i<80;i++)tick(state);
    assert.equal(state.ships.p1.speed,0);assert.equal(state.ships.p1.still,true);
  }
  assert.deepEqual(w.ships,restored.ships);
  no(w,p,'strike');no(w,p,'mount');no(w,p,'tow',{id:'green',ticks:CROSSING_TICKS});
  crossingTrip(w,p,{kind:'tow',id:'roads'});
  no(w,p,'sail',{id:'green'});no(w,p,'enter',{id:'inn'});
});
