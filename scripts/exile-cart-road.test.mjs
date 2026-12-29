import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, command, connect, replayCommand, restore, tick } from '../experiments/exile/frontier/simulation.js';
import { BUILDINGS, bearing, blocked, depth, distance, siteAt } from '../experiments/exile/frontier/valley.js';
import { HZ, suffer } from '../experiments/exile/frontier/mechanics.js';
import { interactions } from '../experiments/exile/frontier/life.js';
import { itinerary } from '../experiments/exile/frontier/roadbook.js';
import { cartTicket, cartRoute } from '../experiments/exile/frontier/cart.js';
import { syncPanelReadings, renderPanel } from '../experiments/exile/frontier/panels.js';
import { cartButton } from '../experiments/exile/frontier/overland.js';
import { applyMotion, motion } from '../experiments/exile/frontier/protocol.js';
import { agrees, exported, readJourney } from '../experiments/exile/frontier/record.js';
import { openValley, forSeat, reopen, snapshot } from '../experiments/exile/hf/host.js';
import { prime } from '../experiments/exile/hf/kernel.js';
import { settle, choose, move, replay } from '../experiments/exile/hf/playback.js';

function start(n=1,difficulty='hearth'){
  const w=openValley({seed:258,difficulty,lived:true});
  for(let i=1;i<=n;i++)addPlayer(w,'p'+i).visited.push('mill');
  prime(w);
  return w;
}
function act(w,p,a){
  const r=command(w,p.id,a);
  assert.ok(r.ok,r.message);
}
function unchanged(w,p,a){
  const before=JSON.stringify(w);
  assert.equal(command(w,p.id,a).ok,false);
  assert.equal(JSON.stringify(w),before);
}
const stop=p=>({kind:'alight',id:p.cart.id,since:p.since});
const step=(w,n)=>{for(let i=0;i<n;i++)tick(w);};
const coins=(w,p)=>[p.bag.coin,w.market.camp.coin];

test('both buttons quote one road. A changed bridge, price or source cannot buy stale passage',()=>{
  const w=start(),p=w.players.p1,t=cartTicket(w,p,'mill');
  assert.equal(t.from,'camp');
  assert.equal(t.fare,3);
  assert.equal(cartTicket(w,p,'fort'),null);
  for(const task of [undefined,{pin:'task-1-bread',npc:'nell'}]){
    const html=cartButton(w,p,'mill',task);
    assert.match(html,/Pay 3 crowns/);
    assert.ok(html.includes(Math.ceil(t.ticks/HZ)+'s'));
  }
  for(const changed of [{ticks:1},{from:'fort'},{fare:0},{id:'fort'},{fare:'3'}])unchanged(w,p,{...t,...changed});
  unchanged(w,p,{kind:'travel',id:'mill'});
  p.bag.coin=2;unchanged(w,p,t);
  p.bag.coin=15;w.built.bridge=1;
  assert.ok(cartTicket(w,p,t.id).ticks<t.ticks);
  unchanged(w,p,t);
  w.built.bridge=0;w.flood=1;
  assert.equal(cartTicket(w,p,t.id),null);
  unchanged(w,p,t);
  w.flood=.16;
  p.skills.push('wind','rider','guide');
  unchanged(w,p,t);
  const free=cartTicket(w,p,t.id);
  assert.equal(free.fare,0);
  assert.equal(free.ticks,t.ticks);
  act(w,p,free);
  assert.ok(p.cart);
  assert.equal(siteAt(p),'camp');
});

test('only ordinary ticks cover the quoted road. No discovery, training or remote errands from a cart',()=>{
  const w=start(),p=w.players.p1;
  act(w,p,{kind:'mount'});
  const t=cartTicket(w,p,'mill'),startAt={...p};
  act(w,p,t);
  assert.equal(w.tick,0);
  assert.equal(distance(startAt,p),0);
  const route=cartRoute(w,p);
  assert.ok(route.points.some(q=>q.z<-110),'road over King’s Ford');
  for(const a of [t,{kind:'rest'},{kind:'study',id:'wind'},{kind:'mount'},{kind:'roll'},{kind:'use',key:'bread'}])
    unchanged(w,p,a);
  w.built.bridge=1;
  assert.deepEqual(cartRoute(w,p),route,'the booked crossing cannot change mid-trip');
  let bank=false,crossed=false,cash;
  for(let i=1;i<=t.ticks;i++){
    // Residents also trade during this ride. Isolate the arrival receipt.
    if(i===t.ticks)cash=w.market.camp.coin;
    const at={...p};
    tick(w,{p1:{x:-1,z:0,sprint:true,aim:true,block:true}});
    assert.equal(w.tick,i);
    assert.equal(p.speed,0);
    assert.ok(distance(p,at)<=1.201);
    assert.ok(!blocked(w,p.x,p.z,.34));
    assert.equal(!!p.cart,i<t.ticks);
    if(!bank&&depth(w,p.x,p.z)>.45){
      bank=true;
      unchanged(w,p,stop(p));
    }
    if(siteAt(p)==='crossing')crossed=true;
  }
  assert.ok(crossed&&bank);
  assert.equal(siteAt(p),'mill');
  assert.deepEqual(p.visited,['camp','mill']);
  assert.equal(p.xp,startAt.xp);
  assert.deepEqual(p.training.skills,{});
  assert.deepEqual(snapshot(w).travellers.p1.h.work,{});
  assert.equal(p.mounted,true);
  assert.deepEqual(coins(w,p),[12,cash+t.fare]);
});

test('six seats share one clock. Only the absent passenger pauses, even across a host restore',t=>{
  let w=start(6),p=w.players.p1;
  const tickets=Object.values(w.players).map(q=>cartTicket(w,q,'mill'));
  for(const [i,q] of Object.values(w.players).entries())act(w,q,tickets[i]);
  const peer=structuredClone(forSeat(w,'p6'));
  assert.equal(peer.players.p1.motion,'cart');
  assert.equal(peer.players.p1.cart,undefined);
  assert.equal(peer.players.p1.bag,undefined);
  const host={dataset:{},querySelectorAll:()=>[],querySelector:q=>q==='.scroll'?{scrollTop:0}:null};
  const old=globalThis.document;
  globalThis.document={getElementById:()=>host};
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document;});
  const app={w:peer,p:peer.players.p6,room:{},panel:{page:'map'},settings:{get:()=>'tree'}};
  renderPanel(app,true);
  const length=Number(/data-cart-left>(\d+) m/.exec(host.innerHTML)[1]);
  assert.ok(length>200);
  assert.match(host.innerHTML,/Arrival/);
  assert.doesNotMatch(host.innerHTML,/Resume cart/);
  const left={};
  step(w,10);applyMotion(peer,motion(w,'p6'));
  syncPanelReadings(app,{querySelector:s=>s==='[data-cart-left]'?left:null});
  assert.ok(parseInt(left.textContent)<length);
  assert.ok(distance(peer.players.p1,p)<.001);
  const parked={...p};
  connect(w,p.id,false);
  step(w,17);
  assert.equal(distance(parked,p),0);
  assert.ok(distance(peer.players.p6,w.players.p6)>5);
  w=reopen(snapshot(w));p=w.players.p1;
  connect(w,p.id,true);
  assert.equal(p.until,tickets[0].ticks+17);
  assert.equal(distance(parked,p),0);
  const stale=stop(p);
  act(w,p,stale);
  assert.deepEqual(coins(w,p),[14,221]);
  unchanged(w,p,stale);
  act(w,p,cartTicket(w,p,'mill'));
  unchanged(w,p,stale);
  assert.ok(p.cart);
});

test('a saved fall uses the original paid return only for earlier accepted actions',()=>{
  for(const lived of [false,true]){
    const w=openValley({seed:258,difficulty:'road',lived}),p=addPlayer(w,'p1');
    prime(w);
    suffer(w,p,200,'cold');
    unchanged(w,p,{kind:'rise'});
    const resumed=reopen(snapshot(w)),q=resumed.players.p1;
    assert.equal(replayCommand(w,{kind:'rise'}).ok,!lived);
    assert.equal(p.health,lived?0:63);
    assert(replayCommand(resumed,{kind:'rise',since:q.since}).ok);
    assert.equal(q.health,0);
    step(resumed,HZ);
    assert.equal(q.health,63);
  }
});

test('a requested stop lets the traveller offer aid in person. A recovery cancels the stop',()=>{
  for(const recover of [false,true]){
    const w=start(2,'road'),{p1:p,p2:q}=w.players;
    Object.assign(q,{x:-12,z:0});
    suffer(w,q,200,'a fall');
    act(w,p,cartTicket(w,p,'mill'));
    unchanged(w,p,{...stop(p),near:'p3'});
    const request=interactions(w,p)[0];
    assert.equal(request.near,q.id);
    act(w,p,request);
    assert.equal(q.health,0);
    assert.ok(distance(p,q)>20);
    if(recover)act(w,q,{kind:'rise',since:q.since});
    step(w,36);
    if(recover){
      assert.ok(p.cart);
      assert.equal(p.cart.help,undefined);
    }else{
      assert.equal(p.cart,undefined);
      assert.ok(distance(p,q)<=3);
      assert.equal(q.health,0);
      act(w,p,{kind:'tend',id:q.id});
      assert.equal(q.health,70);
      assert.deepEqual(coins(w,p),[14,221]);
    }
  }
});

test('a new house can close the road during a disconnect. Release the fare exactly once',()=>{
  const w=start(2),p=w.players.p1,house=BUILDINGS.find(b=>b.build==='house');
  p.x=house.x;p.z=house.z;
  const horse={...p.horse},before=coins(w,p);
  act(w,p,cartTicket(w,p,'mill'));
  act(w,p,stop(p));
  assert.deepEqual(coins(w,p),before);
  assert.equal(distance(p.horse,horse),0,'no free horse call');
  act(w,p,cartTicket(w,p,'mill'));
  connect(w,p.id,false);
  w.built.house=1;
  step(w,3);
  const resumed=reopen(snapshot(w)),r=resumed.players.p1;
  assert.ok(blocked(resumed,r.x,r.z,.34));
  connect(resumed,r.id,true);connect(resumed,r.id,true);
  assert.equal(r.cart,undefined);
  assert.ok(!blocked(resumed,r.x,r.z,.34));
  assert.deepEqual(coins(resumed,r),before);
});

test('a rising river stops the cart on dry ground. Starvation also ends a ride',()=>{
  for(const flood of [true,false]){
    const w=start(1,'road'),p=w.players.p1;
    act(w,p,cartTicket(w,p,'mill'));
    if(flood)w.naturalFlood=1;
    else {p.health=1;p.hunger=0;}
    const deadline=p.until;
    while(p.cart&&w.tick<deadline)tick(w);
    assert.ok(w.tick>0&&w.tick<deadline);
    assert.equal(p.cart,undefined);
    assert.equal(p.bag.coin,flood?13:14);
    if(flood){
      assert.ok(depth(w,p.x,p.z)<=.45&&p.x<0);
      assert.ok(w.events.some(e=>e.text.includes('Road closed')));
    }else{
      assert.equal(p.motion,'fall');
      assert.equal(p.health,0);
    }
  }
});

test('no stray hits, unsafe voluntary stops, or unannounced damage on landing',()=>{
  const w=start(1,'road'),p=w.players.p1;
  p.visited.push('crossing');
  const t=cartTicket(w,p,'crossing');
  const fire=at=>({x:at.x,z:at.z,until:t.ticks+HZ});
  const end={x:-15,z:3};
  w.fires.push(fire(end));
  unchanged(w,p,t);
  w.fires=[];
  act(w,p,t);
  assert.deepEqual(cartRoute(w,p).points.at(-1),end);
  step(w,HZ-1);
  w.fires.push(fire(p),fire(end));
  tick(w);
  assert.equal(p.health,100);
  assert.deepEqual(interactions(w,p),[]);
  unchanged(w,p,stop(p));
  step(w,t.ticks-HZ);
  assert.equal(p.health,100);
  assert.ok(p.protectedUntil>=w.tick+5*HZ);
  assert.ok(w.events.some(e=>/Danger/.test(e.text)));
});

test('export in transit, replay real controls, refuse an edited clock, receipt, passenger or ticket',async()=>{
  const s=settle({seed:258,difficulty:'hearth',lived:true}),{w}=s,p=w.players.p1;
  assert.ok((await choose(s,{kind:'mount'})).ok);
  while(!p.visited.includes('crossing')&&w.tick<120){
    const yaw=bearing(p,itinerary(w,p,'crossing').step);
    move(s,2,{x:Math.sin(yaw),z:-Math.cos(yaw),yaw,sprint:true});
  }
  assert.equal(siteAt(p),'crossing');
  const t=cartTicket(w,p,'camp');
  assert.ok((await choose(s,t)).ok);
  move(s,16,{x:1,z:0,yaw:0,sprint:true});
  assert.ok(p.cart);
  const file=exported(w,s.record);
  const copy=await replay(readJourney(file),async()=>{});
  assert.ok(agrees(snapshot(w),snapshot(copy.w)));
  for(const edit of [q=>q.until--,q=>q.cart.fare=0,q=>q.cart.paused=1,q=>q.cart.x++,q=>q.x++,q=>delete q.cart]){
    const claimed=JSON.parse(JSON.stringify(w));
    edit(claimed.players.p1);
    assert.throws(()=>restore(JSON.stringify(claimed)));
  }
  const record=structuredClone(s.record);
  record.moves.find(row=>row[1]?.kind==='travel')[1].ticks=1;
  const forged=readJourney(exported(w,record));
  await assert.rejects(replay(forged,async()=>{}),/No save was replaced/);
});
