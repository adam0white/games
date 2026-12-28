import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, addPlayer, command, tick, restore } from '../experiments/exile/frontier/simulation.js';
import { carrierSpot, openRoads, moveCarriers, schedule } from '../experiments/exile/frontier/wayfarers.js';
import { householdDemand } from '../experiments/exile/frontier/market-needs.js';
import { dawnMarkets, quote } from '../experiments/exile/frontier/economy.js';
import { GOODS } from '../experiments/exile/frontier/progress.js';
import { geography } from '../experiments/exile/frontier/valley.js';
import { sample, accountSize } from './bench-exile-years.mjs';

function reload(w){
  const raw=JSON.stringify(w);
  const next=restore(raw);
  assert.equal(JSON.stringify(next),raw);
  return next;
}

// Six broke workshops stand at one source. Exactly two portions above
// reserve. The buyer has exactly enough cash for both, including carriage.
function fixture(){
  const w=createWorld({seed:87201,difficulty:'hearth'});
  addPlayer(w,'p1');
  assert(command(w,'p1',{kind:'rest'}).ok);
  for(const c of w.carriers)Object.assign(c,{
    day:w.day-1,trip:null,receipt:null,meal:null,site:'camp',key:null,count:0,cost:0,from:null,
    coin:0,earnings:0,missed:0,sales:0
  });
  for(const c of w.carriers)delete c.roadDays;
  const {camp,marsh}=w.market;
  for(const key of ['grain','fish','bread','meal'])camp[key]=marsh[key]=0;
  w.consumption.marsh.food=null;
  delete w.consumption.marsh.local;
  camp.grain=8;
  marsh.coin=quote(w,null,'camp','grain').buy+quote(w,null,'camp','grain',-1).buy+6;
  return w;
}

function totals(w){
  return Object.fromEntries(Object.keys(GOODS).map(k=>[k,
    Object.values(w.players).reduce((n,p)=>n+p.bag[k],0)+
    Object.values(w.market).reduce((n,m)=>n+m[k],0)+
    w.carriers.reduce((n,c)=>n+(k==='coin'?c.coin:c.key===k?c.count:0),0)+
    (w.caravan.key===k&&!w.caravan.arrived?w.caravan.count:0)
  ]));
}

function hired(w){
  const matches=w.carriers.filter(c=>c.trip?.hire);
  assert.equal(matches.length,1);
  return matches[0];
}

test('One prepaid order survives travel, a changed bid and a reload. No second payment or resale.',()=>{
  let w=fixture();
  // Isolate the transaction. On this day an unguarded mill loses one
  // grain to the sow while the carrier is still walking.
  w.herds.find(a=>a.id==='sow1').warded=w.day;
  // Other penniless workshops can now pick wild crops. Use a valley still
  // regrowing those crops so the only goods transfer here is the order.
  for(const n of geography(w.seed).nodes)if(['grain','herb'].includes(n.kind))w.regrow[n.key]=w.tick+w.dayLength;
  const before=totals(w),supplier=w.market.camp.coin;
  openRoads(w);
  const c=hired(w),p=w.players.p1;
  assert.deepEqual([c.from,c.trip.to,c.key,c.count],['camp','marsh','grain',2]);
  assert.deepEqual(c.trip.hire,{price:8,fee:6});
  assert.deepEqual([w.market.camp.grain,w.market.camp.coin,w.market.marsh.coin],[6,supplier+8,0]);
  assert.deepEqual([c.coin,c.earnings,c.sales],[6,6,0]);
  assert.deepEqual(totals(w),before);
  const justLoaded=JSON.stringify(w);
  openRoads(w);
  assert.equal(JSON.stringify(w),justLoaded);

  const spot=carrierSpot(w,c);
  p.x=spot.x;p.z=spot.z;
  const q=schedule(w,c,p);
  assert(q.close&&q.canLearn);
  assert.equal(q.price,0);
  assert.deepEqual(q.hire,c.trip.hire);
  const action={kind:'road',id:c.trade,day:w.day};
  for(const price of [0,c.cost+1]){
    const raw=JSON.stringify(w);
    assert.equal(command(w,p.id,{...action,action:'buy',key:c.key,price,left:c.count}).ok,false);
    assert.equal(JSON.stringify(w),raw);
  }
  assert(command(w,p.id,{...action,action:'learn'}).ok);
  assert(command(w,p.id,{...action,action:'leave'}).ok);

  // A different shipment can arrive first. It changes the next open bid
  // but the kitchen still owns both portions and has no further bill.
  w.market.camp.grain--;w.market.marsh.grain++;
  while(w.tick<=c.trip.depart)tick(w);
  w=reload(w);
  const moving=hired(w);
  while(moving.trip&&w.day===2)tick(w);
  assert.equal(w.day,2);
  assert.deepEqual(moving.receipt,{day:2,site:'marsh',key:'grain',units:2,earned:6,hire:{from:'camp',price:8}});
  assert.deepEqual([moving.coin,moving.earnings,moving.sales,moving.count],[6,6,0,0]);
  assert.deepEqual([w.market.marsh.grain,w.market.marsh.coin],[3,0]);
  assert.deepEqual(totals(w),before);
  const settled=JSON.stringify(w);
  moveCarriers(w);
  openRoads(w);
  assert.equal(JSON.stringify(w),settled);
  reload(w);
});

function coalRoad(source){
  const w=fixture(),c=w.carriers.find(a=>a.trade==='smith');
  for(const town of Object.keys(w.market)){
    for(const key of Object.keys(GOODS))w.market[town][key]=0;
    w.market[town].coin=650;
    w.market[town].coal=48;
    w.consumption[town].food='grain';
  }
  for(const other of w.carriers)other.day=w.day;
  c.site=source;c.day=w.day-1;
  return {w,c};
}

test('The harbour bids high but has only one space. A fresh load respects that space.',()=>{
  const {w,c}=coalRoad('mine');
  w.market.harbour.coal=47;
  c.coin=54;
  assert(quote(w,null,'harbour','coal').sell>quote(w,null,'mine','coal').buy);
  const before=totals(w);
  openRoads(w);
  assert.deepEqual([c.trip.to,c.count],['harbour',1]);
  assert.deepEqual(totals(w),before);
  reload(w);
});

test('Only a prosperous carrier on a paid stop rents a bed. The destination receives the two crowns once.',()=>{
  for(const coin of [108,109]){
    const w=fixture();
    openRoads(w);
    const c=hired(w);
    c.coin=coin;
    const before=totals(w).coin;
    while(c.trip&&w.day===2)tick(w);
    const bed=coin>108?2:0;
    assert.equal(c.receipt.lodging??0,bed);
    assert.equal(c.receipt.earned,6);
    assert.deepEqual([c.coin,w.market.marsh.coin],[coin-bed,bed]);
    assert.equal(totals(w).coin,before);
    const copy=reload(w),settled=JSON.stringify(copy);
    moveCarriers(copy);
    assert.equal(JSON.stringify(copy),settled);
    // Forge both sides of a payment from exactly the threshold balance.
    // A receipt alone with 108 left could describe a payment from 110.
    if(!bed){c.coin-=2;w.market.marsh.coin+=2;}
    for(const amount of coin>108?[1,3]:[2]){
      c.receipt.lodging=amount;
      assert.throws(()=>restore(JSON.stringify(w)));
    }
  }
  const {w,c}=coalRoad('mine');
  c.coin=200;
  openRoads(w);
  assert(c.trip&&!c.count);
  while(c.trip&&w.day===2)tick(w);
  assert.equal(c.coin,200);
  assert.equal(c.receipt.lodging,undefined);
  c.receipt.lodging=2;
  assert.throws(()=>restore(JSON.stringify(w)));
});

test('An old unsold lot leaves the full harbour and marsh for an actual buyer. Nothing is discarded.',()=>{
  const {w,c}=coalRoad('marsh');
  Object.assign(c,{from:'mine',count:2,cost:6,key:'coal',missed:41});
  w.market.camp.coal=46;
  const before=totals(w);
  openRoads(w);
  assert.equal(c.trip.to,'camp');
  while(w.day===2&&c.trip)tick(w);
  assert.equal(w.day,2);
  assert.deepEqual([c.sales,c.missed,c.count,w.market.camp.coal],[2,0,0,48]);
  assert.deepEqual(totals(w),before);
  reload(w);
});

test('A full till funds one carrier only. The second portion costs more than the first.',()=>{
  const w=fixture();
  w.market.camp.grain=15;
  w.market.marsh.coin=650;
  assert.equal(quote(w,null,'camp','grain').buy,3);
  assert.equal(quote(w,null,'camp','grain',-1).buy,4);
  openRoads(w);
  const c=hired(w);
  assert.deepEqual(c.trip.hire,{price:7,fee:6});
  assert.deepEqual([w.market.camp.grain,w.market.marsh.coin],[13,637]);
  reload(w);
});

test('A missed meal alone cannot fund an order or drain the seller. A smaller affordable lot can leave.',()=>{
  for(const change of [
    w=>{w.market.marsh.coin=8;},
    w=>{w.market.camp.grain=6;},
    w=>{w.market.marsh.meal=1;},
    w=>{w.consumption.marsh.food='bread';},
    w=>{w.market.camp.grain=0;w.market.camp.meal=9;w.market.marsh.coin=650;}
  ]){
    const w=fixture();
    change(w);
    const stock=structuredClone(w.market);
    openRoads(w);
    assert(!w.carriers.some(c=>c.trip?.hire));
    assert.deepEqual(w.market,stock);
    reload(w);
  }
  const w=fixture();
  w.market.marsh.coin=9;
  openRoads(w);
  const c=hired(w);
  assert.deepEqual([c.count,c.coin,w.market.camp.grain,w.market.marsh.coin],[1,5,7,0]);
  reload(w);
});

test('Only the funded kitchen receives food the following morning',()=>{
  const paid=fixture(),empty=structuredClone(paid);
  empty.market.marsh.coin=0;
  for(const w of [paid,empty]){
    openRoads(w);
    while(w.day===2)tick(w);
    reload(w);
  }
  assert.deepEqual([paid.consumption.marsh.food,empty.consumption.marsh.food],['grain',null]);
});

test('Two individually valid routes cannot both claim the same kitchen. Invalid receipts do not reload.',()=>{
  const w=fixture(),other=structuredClone(w);
  openRoads(w);
  const carrier=hired(w),i=w.carriers.indexOf(carrier);
  other.carriers[i].day=other.day;
  openRoads(other);
  const second=hired(other);
  reload(w);reload(other);
  const duplicate=structuredClone(w);
  duplicate.carriers[other.carriers.indexOf(second)]=second;
  assert.throws(()=>restore(JSON.stringify(duplicate)));
  function refuses(changes){
    for(const change of changes){
      const copy=structuredClone(w);
      change(copy.carriers[i],copy);
      assert.throws(()=>restore(JSON.stringify(copy)));
    }
  }
  refuses([
    c=>{c.from='mine';},c=>{c.key='wool';},c=>{c.cost++;},c=>{c.trip.hire.fee++;},
    c=>{c.trip.hire.price=0;},c=>{c.count=3;},c=>{c.trip.hire=null;},
    (_,v)=>{v.consumption.marsh.food='grain';}
  ]);
  while(carrier.trip&&w.day===2)tick(w);
  reload(w);
  refuses([
    c=>{c.receipt.hire.from='marsh';},c=>{c.receipt.hire.from='nowhere';},
    c=>{c.receipt.earned++;},c=>{c.receipt.hire.price=120;},c=>{c.receipt.units=0;}
  ]);
});

test('The mill uses only surplus wool, including an extra bundle in winter. Old dawn records still load.',()=>{
  for(const [season,wool,used] of [['spring',10,0],['spring',13,1],['autumn',28,3],['winter',28,4]]){
    const w=createWorld({seed:7,difficulty:'hearth'});
    w.season=season;w.market.mill.wool=wool;
    const coin=w.market.mill.coin;
    householdDemand(w,'mill',[]);
    assert.deepEqual([w.consumption.mill.blankets??0,w.market.mill.wool,w.market.mill.coin],[used,wool-used,coin]);
  }
  const w=fixture();
  openRoads(w);
  delete w.consumption.mill.blankets;
  reload(w);
  for(const [site,n] of [['mill',4],['mill',-1],['mill',1.5],['camp',1]]){
    const copy=structuredClone(w);
    copy.consumption[site].blankets=n;
    assert.throws(()=>restore(JSON.stringify(copy)));
  }
});

test('Stalls earn for meals and delivered work. Surplus pays hands only for stock gathered that morning.',()=>{
  const w=createWorld({seed:87201,difficulty:'hearth'});
  const {camp,mine,marsh,harbour,crossing,mill}=w.market;
  Object.assign(camp,{wood:10,grain:10,coin:220});
  // Also remove the stone and charcoal a crew could otherwise use.
  Object.assign(mine,{grain:0,fish:0,bread:0,meal:0,iron:0,stone:0,coal:0,coin:220});
  Object.assign(marsh,{grain:0,fish:0,bread:0,meal:0,herb:10,coin:220});
  Object.assign(harbour,{coin:700,fish:47,rope:48,wood:48});
  Object.assign(crossing,{coin:700,fish:48,rope:48});
  Object.assign(mill,{coin:652,grain:10,bread:10});
  dawnMarkets(w);
  assert.deepEqual([camp.coin,mine.coin,marsh.coin],[232,223,226]);
  assert.deepEqual([harbour.coin,crossing.coin,mill.coin],[696,700,650]);
  assert.deepEqual([w.consumption.camp.local,w.consumption.mine.local,w.consumption.marsh.local],[12,3,6]);
  assert.deepEqual([w.consumption.harbour.local,w.consumption.crossing.local,w.consumption.mill.local],[-4,undefined,-2]);
  const old=fixture();
  openRoads(old);
  reload(old);
  for(const n of [-13,1.5,0,7,13]){
    const bad=structuredClone(old);
    bad.consumption.marsh.local=n;
    assert.throws(()=>restore(JSON.stringify(bad)));
  }
});

test('The years probe advances real ticks, distinguishes rest and verifies all three backup pairs',async()=>{
  const slots={};
  const [first]=[87201,7,13].map((seed,i)=>sample({seed,days:2},slots,i+1));
  const rested=sample({seed:first.seed,mode:'rest',days:first.days});
  assert.equal(first.ticks,12000);
  assert.equal(first.mode,'ticks');
  assert.equal(rested.mode,'rest');
  assert.equal(first.marketHistory,rested.marketHistory);
  assert.equal(first.cash.gaps,0);
  assert.equal(first.cash.opening+first.cash.households-first.cash.wages,first.cash.closing);
  const result=await accountSize(slots);
  assert.equal(result.keys,6);
  assert(result.characters<result.limit);
  assert(result.fallbackCharacters<result.limit);
  slots['exile:alder:slot-3-previous']='{}';
  await assert.rejects(accountSize(slots));
});
