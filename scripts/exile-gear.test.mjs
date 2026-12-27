import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, createWorld, connect, command, restore } from '../experiments/exile/frontier/simulation.js';
import { project } from '../experiments/exile/frontier/protocol.js';
import { armorOf, equip, makeGear, packSize, wear, recipeQuote } from '../experiments/exile/frontier/progress.js';
import { travelCost } from '../experiments/exile/frontier/life.js';
import { dawnMarkets } from '../experiments/exile/frontier/economy.js';
import { PLACES } from '../experiments/exile/frontier/valley.js';

function game(seed=513){
  const w=createWorld({seed,difficulty:'winter'});
  const a=addPlayer(w,'p1'),b=addPlayer(w,'p2'),c=addPlayer(w,'p3');
  const ask=(p,kind,fields={})=>command(w,p.id,{kind,...fields});
  const yes=(...args)=>{
    const r=ask(...args);
    assert.ok(r.ok,r.message);
  };
  const no=(...args)=>{
    const before=JSON.stringify(w);
    const r=ask(...args);
    assert.equal(r.ok,false);
    assert.equal(JSON.stringify(w),before,r.message);
  };
  return {w,a,b,c,yes,no};
}
function corrupt(w,mutate){
  const copy=structuredClone(w);
  mutate(copy);
  assert.throws(()=>restore(JSON.stringify(copy)));
}
test('One marked piece and one payment, including a stale bid and disconnected seller',()=>{
  const {w,a,b,c,yes,no}=game();
  const bow=a.gear.find(g=>g.type==='bow'),id=bow.id;
  no(a,'fit',{key:'mine',id});
  a.artifacts.push('mine');a.bag.glass=1;a.bag.iron=1;
  no(a,'fit',{key:'ruins',id});
  yes(a,'fit',{key:'mine',id});
  assert.equal(a.bag.iron+a.bag.glass,0);
  a.bag.glass=1;a.bag.iron=1;
  no(a,'fit',{key:'mine',id:a.worn.hand});
  no(a,'salvage',{id});
  no(a,'list',{id:a.worn.body,amount:7});
  for(const amount of [0,1.5,101,'7'])no(a,'list',{id,amount});
  const start=a.bag.coin+b.bag.coin;
  yes(a,'list',{id,amount:7});
  const offer=w.offers[0];
  assert.equal(offer.piece,bow);
  no(a,'equip',{id});
  no(a,'withdraw',{id:offer.id-1});
  assert.equal(project(w,b.id).players.p1.fittings,undefined);
  assert.equal(project(w,b.id).offers[0].piece.orb.key,'mine');
  const saved=restore(JSON.stringify(w));
  assert.equal(saved.offers[0].piece.id,id);
  corrupt(w,x=>x.players.p1.gear.push(x.offers[0].piece));
  corrupt(w,x=>x.offers[0].piece.orb.by='p3');
  corrupt(w,x=>x.offers[0].piece.orb.key='ruins');
  corrupt(w,x=>x.offers[0].count=1);
  corrupt(w,x=>x.offers[0].piece.id='duplicate');
  c.x=PLACES.mill.x;c.z=PLACES.mill.z;
  no(c,'accept',{id:offer.id});
  no(a,'accept',{id:offer.id});
  connect(w,a.id,false);
  yes(b,'accept',{id:offer.id});
  no(b,'accept',{id:offer.id});
  assert.equal(a.bag.coin+b.bag.coin,start);
  assert.equal(b.bag.coin,1);
  assert.equal(b.gear.filter(g=>g.id===id).length,1);
  assert.equal(bow.bills[0].seller,a.title);
  assert.equal(bow.bills[0].buyer,b.title);
  assert.equal(w.offers.length,0);
  yes(b,'equip',{id});
  wear(b,'hand');
  assert.equal(bow.wear,100);
  const back=restore(JSON.stringify(w)).players.p2;
  wear(back,'hand');
  assert.equal(back.gear.find(g=>g.id===id).wear,99);
  corrupt(w,x=>x.players.p2.gear.at(-1).bills[0].day=0);
  corrupt(w,x=>delete x.players.p2.gear.at(-1).orb);
});
test('An offer reserves space through crafting, acquisition, expiry and cancellation',()=>{
  const {w,a,b,yes,no}=game(404);
  while(a.gear.length<24)makeGear(w,a,'dagger','camp');
  const id=a.gear.at(-1).id;
  yes(a,'list',{id,amount:5});
  yes(b,'list',{id:b.gear.at(-1).id,amount:5});
  assert.equal(a.gear.length,23);
  assert.equal(packSize(w,a),24);
  assert.equal(recipeQuote(w,a,'axe').lock,'Pack full');
  no(a,'accept',{id:w.offers[1].id});
  const old=w.offers[0].id;
  yes(a,'withdraw',{id:old});
  assert.equal(a.gear.length,24);
  yes(a,'list',{id,amount:1});
  no(a,'withdraw',{id:old});
  w.day+=2;dawnMarkets(w);
  assert.equal(w.offers.length,0);
  assert.equal(packSize(w,a),24);
  assert.equal(a.gear.filter(g=>g.id===id).length,1);
});
test('Expedition fittings protect a peaceful traveller. Only a working piece confers its benefit',()=>{
  const {w,a,b,yes}=game(137);
  a.artifacts.push('ruins','almanac');
  a.bag.glass=a.bag.iron=2;
  const coat=a.gear.find(g=>g.type==='coat');
  const cloak=makeGear(w,a,'cloak','camp');
  a.visited.push('mill');
  equip(a,cloak.id);
  const before=armorOf(a).warmth,cost=travelCost(w,a,'mill').coin;
  yes(a,'fit',{id:coat.id,key:'ruins'});
  yes(a,'fit',{id:cloak.id,key:'almanac'});
  assert.equal(armorOf(a).warmth,before+10);
  assert.equal(travelCost(w,a,'mill').coin,cost-1);
  equip(a,coat.id);equip(a,cloak.id);
  assert.equal(travelCost(w,a,'mill').coin,cost);
  for(let i=0;i<11;i++){
    const [seller,buyer]=i%2?[b,a]:[a,b];
    yes(seller,'list',{id:coat.id,amount:1});
    yes(buyer,'accept',{id:w.offers[0].id});
  }
  assert.equal(coat.bills.length,4);
  yes(b,'equip',{id:coat.id});
  assert.equal(armorOf(b).warmth,14);
  wear(b,'body',100);
  assert.equal(armorOf(b).warmth,0);
  assert.equal(restore(JSON.stringify(w)).players.p2.gear.at(-1).bills.length,4);
});
