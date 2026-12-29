// One room, two signed deliveries, the same checkpoint on each route.
import assert from 'node:assert/strict';
import {openValley, forSeat, snapshot, reopen} from '../../../experiments/exile/hf/host.js';
import {prime} from '../../../experiments/exile/hf/kernel.js';
import {addPlayer, command, tick} from '../../../experiments/exile/frontier/simulation.js';
import {cartButton} from '../../../experiments/exile/frontier/overland.js';
import {clockText} from '../../../experiments/exile/frontier/mechanics.js';
import {nearby} from '../../../experiments/exile/frontier/life.js';
import {outlook} from '../../../experiments/exile/frontier/valley-news.js';
import {residentSpot} from '../../../experiments/exile/frontier/economy.js';
import {roadStep} from '../../../experiments/exile/frontier/road-step.js';
import {trailGoal} from '../../../experiments/exile/frontier/roadbook.js';
import {distance, siteAt} from '../../../experiments/exile/frontier/valley.js';

const npc='mara';
const room=openValley({seed:87201,difficulty:'hearth',lived:true});
addPlayer(room,'p1');
prime(room);
addPlayer(room,'p2');

function act(w,id,a){
  const r=command(w,id,a);
  assert(r.ok,r.message);
}
function deliver(w,id){
  const p=w.players[id];
  assert(nearby(w,p,npc));
  act(w,id,{kind:'contract',action:'deliver',npc,id:p.pact.serial});
}
function toward(p,to){
  const d=distance(p,to);
  assert(d>0);
  return {x:(to.x-p.x)/d,z:(to.z-p.z)/d,sprint:true};
}
function till(w,n){
  while(w.tick<n)tick(w);
  assert.equal(w.tick,n);
}

// Two separate agreements. The two travellers start within reach of Mara.
till(room,25);
for(const id of ['p1','p2']){
  const p=room.players[id];
  act(room,id,{kind:'contract',action:'read',npc,day:room.day});
  act(room,id,{kind:'contract',action:'sign',npc,id:p.pact.serial,price:p.pact.wage});
  const {key,units,held,due}=p.pact;
  assert.deepEqual([key,units,held,due],['grain',2,10,3]);
}
for(const id of ['p1','p2'])act(room,id,{kind:'rest'});
assert.equal(room.tick,6000);
const first=room.players.p1;
while(!first.visited.includes('hill')&&room.tick<6500){
  tick(room,{p1:toward(first,trailGoal(room,first,'hill').point)});
}
assert.equal(siteAt(first),'hill');
till(room,11850);
const saved=JSON.stringify(snapshot(room));

function ticket(v,eta){
  // Read the actual ticket from the projected Map button.
  const html=cartButton(v,v.players.p1,'camp');
  if(eta)assert(html.includes('data-arrival="55">'+eta+'</span>'));
  assert(!html.includes(' disabled'));
  return JSON.parse(html.match(/data-value="([^"]+)"/)[1].replaceAll('&quot;','"'));
}
function askForMore(w,id,agreed){
  const p=w.players[id];
  assert(nearby(w,p,npc));
  act(w,id,{kind:'contract',action:'read',npc,day:w.day});
  const {serial,wage,raise,key,units}=p.pact;
  assert.deepEqual([wage,raise,key,units],[10,13,'grain',2]);
  const before=w.market.camp.coin;
  act(w,id,{kind:'contract',action:'raise',npc,id:serial,price:raise});
  assert.equal(before-w.market.camp.coin,agreed?13:0);
  if(agreed)assert.equal(p.pact.held,13);
  else assert.deepEqual([p.pact,p.lastPact.kind],[null,'declined']);
  return agreed?'agreed':'refused';
}
// Both reach Mara. Swap who delivers, then swap who asks first.
function swap(delivered,askFirst){
  const w=reopen(JSON.parse(saved));
  till(w,11910);
  const v=forSeat(w,'p1');
  act(w,'p1',ticket(v));
  till(w,11998);
  for(const p of Object.values(w.players))assert(nearby(w,p,npc));
  deliver(w,delivered);
  till(w,12063);
  assert.equal(clockText(w),'08:15');
  const m=w.market.camp;
  assert.deepEqual([m.grain,m.coin],[19,243]);
  const askSecond=askFirst==='p1'?'p2':'p1';
  const answers={};
  for(const id of [askFirst,askSecond]){
    assert.equal(w.players[id].lastPact.kind,id===delivered?'kept':'late');
    answers[id]=askForMore(w,id,id===delivered);
  }
  assert.deepEqual([m.grain,m.coin],[19,230]);
  return {delivered,askFirst,answers};
}

function compare(mode,start,expectedArrival,kept){
  const w=reopen(JSON.parse(saved));
  till(w,start);
  const {p1:p,p2:q}=w.players;
  for(const a of [p,q])assert.deepEqual([a.bag.coin,a.bag.grain],[15,3]);
  const v=forSeat(w,'p1'),me=v.players.p1;
  const post=outlook(v,me).find(row=>row.target?.id==='agreement');
  assert.equal(post.when,'Before dawn · Day 3');
  assert.equal(post.text,'2 barley at Greywood Camp for 10 crowns.');
  const left=clockText(v);
  if(mode==='cart'){
    const eta=(expectedArrival>=12000?'Day 3 · ':'')+time(expectedArrival);
    act(w,'p1',ticket(v,eta));
    assert.equal(w.tick,start);
    assert.equal(p.until,expectedArrival);
    assert.equal(p.bag.coin,14);
  }
  let reached=null,at=null,peerDuringRide=false;
  while(w.tick<12060){
    if(w.tick===11998){
      peerDuringRide=!!p.cart;
      deliver(w,'p2');
      assert.equal(q.bag.coin,25);
    }
    if(!p.cart&&reached===null&&nearby(w,p,npc)){
      reached=w.tick;
      at=clockText(w);
      if(p.pact)deliver(w,'p1');
    }
    if(mode==='sprint'&&reached===null){
      const goal=siteAt(p)==='camp'?roadStep(w,p,residentSpot(w,npc)):trailGoal(w,p,'camp').point;
      tick(w,{p1:toward(p,goal)});
    }else tick(w);
    if(w.tick===12000){
      for(const id of ['p1','p2']){
        const seat=forSeat(w,id);
        assert.deepEqual([seat.day,clockText(seat)],[3,'08:00']);
      }
      assert.equal(p.pact,null);
    }
  }
  assert.equal(reached,expectedArrival);
  if(reached!==null)assert.equal(at,time(reached));
  assert.equal(peerDuringRide,mode==='cart'&&expectedArrival>11998);
  assert.deepEqual([q.lastPact.kind,q.bag.coin,q.bag.grain],['kept',25,1]);
  const goodwill=w.residents.mara.life.encounters.find(r=>r.other==='p1').goodwill;
  assert.equal(Math.sign(goodwill),kept?1:-1);
  assert.deepEqual([p.lastPact.kind,p.bag.coin,p.bag.grain],
    [kept?'kept':'late',15+10*Number(kept)-Number(mode==='cart'),kept?1:3]);
  const result=p.lastPact.kind;
  let nextAsk=null;
  if(reached!==null){
    till(w,12063);
    nextAsk=[askForMore(w,'p1',kept),askForMore(w,'p2',true)];
  }
  return {mode,start,left,reached,at,result,nextAsk,
    crowns:p.bag.coin,barley:p.bag.grain,peerDuringRide};
}
function time(tick){
  const minutes=Math.floor((tick*14400+8*3600000)/60000)%1440;
  return [Math.floor(minutes/60),minutes%60].map(n=>String(n).padStart(2,'0')).join(':');
}
console.log(JSON.stringify({trips:[
  compare('cart',11850,11905,true),
  compare('sprint',11850,11992,true),
  compare('cart',11910,11965,true),
  compare('sprint',11910,12052,false),
  compare('wait',11910,null,false),
  compare('cart',11944,11999,true),
  compare('cart',11945,12000,false)
],controls:['p1','p2'].flatMap(d=>['p1','p2'].map(a=>swap(d,a)))},null,2));
