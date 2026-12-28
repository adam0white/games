import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorld, addPlayer, tick, command, restore } from '../experiments/exile/frontier/simulation.js';
import { openRoads, schedule, carrierSpot, moveCarriers } from '../experiments/exile/frontier/wayfarers.js';
import { blocked, depth, distance, geography } from '../experiments/exile/frontier/valley.js';
import { quote } from '../experiments/exile/frontier/economy.js';
import { HZ } from '../experiments/exile/frontier/mechanics.js';
import { forageRace } from './bench-exile-years.mjs';
import { cargoLine, roadTalk } from '../experiments/exile/frontier/road-talk.js';
import { downlink, receiver } from '../experiments/exile/frontier/stream.js';

function advance(w,until){
  assert(until>=w.tick);
  while(w.tick<until)tick(w);
}
function reload(w){
  const raw=JSON.stringify(w),copy=restore(raw);
  assert.equal(JSON.stringify(copy),raw);
  return copy;
}
const dayCache=new Map();
function dawn(seed=7,day=20){
  const key=seed+'/'+day;
  if(!dayCache.has(key)){
    const w=createWorld({seed,difficulty:'hearth'});
    addPlayer(w,'p1');
    while(w.day<day)assert(command(w,'p1',{kind:'rest'}).ok);
    dayCache.set(key,JSON.stringify(w));
  }
  const w=restore(dayCache.get(key));
  if(seed===7&&day===20){
    // Recreate the original Dov decision in a controlled market. Later
    // economic policies can change which carrier arrives here naturally.
    const c=dov(w),m=w.market.marsh;
    Object.assign(m,{grain:0,fish:0,bread:0,meal:3,herb:14});
    reset(w,c,'marsh',quote(w,null,'marsh','meal').buy);
  }
  return w;
}
function reset(w,c,site,coin){
  Object.assign(c,{day:w.day-1,site,trip:null,receipt:null,coin,count:0,cost:0,key:null,from:null,missed:0});
  delete c.gathered;delete c.roadDays;
  openRoads(w);
}
const dov=w=>w.carriers.find(c=>c.trade==='tailor');
function act(w,kind,fields={}){
  return command(w,'p1',{kind,...fields});
}
function corrupt(w,mutate){
  const copy=reload(w);
  mutate(dov(copy),copy);
  assert.throws(()=>restore(JSON.stringify(copy)));
}

test('Senna can recover with no crowns. An earlier player harvest changes her next journey on either clock.',()=>{
  const {name,patchAt,departure,results}=forageRace();
  assert.equal(name,'Senna');
  assert(patchAt<departure);
  assert.deepEqual(results.map(r=>[r.playerGained,r.stockChange,r.stallPaid,r.carrierCrowns,
    r.nextTo,r.nextCargo,r.nextUnits,r.nextFee,r.nextPurse,r.sameDawn]),[
    [0,2,10,10,'marsh','grain',3,7,13,true],
    [2,0,0,0,'marsh','grain',2,6,6,true]
  ]);
});

test('Dov walks the path, stops, picks once and returns before receiving a crown. No transfer of player skill.',()=>{
  let w=dawn(),c=dov(w);
  const t=c.trip,f=t.forage,n=geography(w.seed).nodes[f.node],p=w.players.p1;
  p.skills.push('glean');
  assert(n.key>=12);
  assert.equal(schedule(w,c,p).forage.state,'waiting');
  assert.deepEqual([c.coin,c.key,c.count,c.cost],[0,null,0,0]);
  assert.equal(t.to,c.site);
  assert.equal(f.finish-f.at,2*HZ);
  for(let i=t.depart;i<t.end;i++){
    const point=carrierSpot(w,c,i);
    assert(!blocked(w,point.x,point.z,.4)&&depth(w,point.x,point.z)<=.35);
    if(i>=f.at&&i<f.finish){
      assert(point.gathering&&!point.speed);
      assert(distance(point,n)<=1.000001);
    }else assert(point.speed&&!point.gathering);
  }
  advance(w,t.depart+1);
  assert.equal(schedule(w,c,p).forage.state,'out');
  advance(w,f.at+1);
  assert.equal(schedule(w,c,p).forage.state,'gathering');
  w=reload(w);c=dov(w);
  advance(w,f.finish-1);
  assert.equal(c.count,0);
  assert.equal(w.regrow[n.key],undefined);
  const stock=w.market.marsh.herb,balance=w.market.marsh.coin;
  tick(w);
  assert.deepEqual([c.key,c.count,c.cost,c.coin,c.gathered.node],['herb',2,0,0,n.key]);
  assert.equal(w.regrow[n.key],f.finish+4200);
  assert.equal(schedule(w,c,w.players.p1).forage.state,'return');
  assert.equal(w.market.marsh.herb,stock);
  w=reload(w);c=dov(w);
  const spot=carrierSpot(w,c);
  Object.assign(w.players.p1,{x:spot.x,z:spot.z});
  for(const price of [0,4]){
    const raw=JSON.stringify(w);
    assert(!act(w,'road',{id:c.trade,day:w.day,action:'buy',key:'herb',price,left:2}).ok);
    assert(!act(w,'gather',{key:f.node}).ok);
    moveCarriers(w);openRoads(w);
    assert.equal(JSON.stringify(w),raw);
  }
  advance(w,t.end);
  assert.deepEqual([w.market.marsh.herb-stock,balance-w.market.marsh.coin,c.coin,c.count,c.gathered],[2,6,6,0,undefined]);
  assert.deepEqual(c.receipt.forage,{node:n.key,key:'herb',found:2,ate:0});
  const raw=JSON.stringify(reload(w));
  moveCarriers(w);openRoads(w);
  assert.equal(JSON.stringify(w),raw);
});

test('A player working the same patch at pickup keeps priority even before their own harvest resolves.',()=>{
  const w=dawn(),c=dov(w),p=w.players.p1;
  const {forage:f,end,points}=c.trip;
  advance(w,f.finish-1);
  Object.assign(p,{x:points[1].x,z:points[1].z});
  p.skills.push('glean');
  const before=p.bag.herb;
  assert(act(w,'gather',{key:f.node}).ok);
  tick(w);
  assert(p.work&&p.work.key===f.node);
  assert.equal(w.regrow[f.node],undefined);
  assert.equal(schedule(w,c,p).forage.state,'missed');
  assert.equal(c.trip.forage.reason,'taken');
  assert.equal(c.count,0);
  reload(w);
  const until=p.until;
  advance(w,end);
  assert.deepEqual([p.bag.herb-before,c.coin,c.receipt.units,c.receipt.earned],[3,0,0,0]);
  assert.equal(w.regrow[f.node],until+4200);
  reload(w);
});

test('A dry or nearly empty till leaves a real private lot and pays only for units accepted.',()=>{
  for(const paid of [0,1]){
    const w=dawn(),c=dov(w),t=c.trip,m=w.market.marsh,p=w.players.p1;
    advance(w,t.end-1);
    const amount=paid*quote(w,null,c.site,t.forage.key).sell;
    w.market.camp.coin+=m.coin-amount;m.coin=amount;
    const stock=m.herb;
    tick(w);
    assert.deepEqual([m.herb-stock,m.coin,c.count,c.coin,c.receipt.earned,c.receipt.units],
      [paid,0,2-paid,amount,amount,paid]);
    assert(c.gathered&&c.missed===1&&c.cost===0);
    const later=reload(w);
    assert(act(later,'rest').ok);
    const retry=dov(later);
    assert(retry.trip&&!retry.trip.forage&&retry.count===2-paid&&retry.gathered);
    reload(later);
    const spot=carrierSpot(w,c);
    p.x=spot.x;p.z=spot.z;
    const before=p.bag.herb;
    while(c.count){
      const q=schedule(w,c,p);
      assert(q.price>0);
      const offer={id:c.trade,day:w.day,action:'buy',key:c.key,price:q.price,left:c.count};
      assert(act(w,'road',offer).ok);
      assert(!act(w,'road',offer).ok);
      reload(w);
    }
    assert.equal(p.bag.herb-before,2-paid);
    assert.equal(c.gathered,undefined);
  }
});

// Hold tomorrow's market, meal, third-party jobs and all other people fixed.
// Only yesterday's real kind of outcome differs between the two workshops.
function decision(previous){
  const w=dawn(),c=dov(w),node=c.trip.forage.node;
  c.trip=null;c.day=w.day-1;
  const {marsh,camp}=w.market;
  marsh.herb=6;marsh.grain=7;
  marsh.fish=marsh.bread=marsh.meal=0;
  camp.grain=camp.fish=camp.bread=camp.meal=0;
  for(const q of Object.values(w.consumption))q.food='grain';
  w.consumption.camp.food=null;
  delete w.consumption.camp.local;
  if(previous!==null)c.receipt={
    site:c.site,day:w.day-1,key:previous?'herb':null,units:previous,earned:3*previous,
    forage:{key:'herb',node,found:previous,ate:0,reason:previous?undefined:'taken'}
  };
  return {w,c,node};
}

test('HF practice changes the same live choice between five prepaid crowns and a possible seven from yarrow.',()=>{
  for(const previous of [0,null,2]){
    const {w,c}=decision(previous);
    const residents=JSON.stringify(w.residents);
    const bids=[0,1].map(i=>quote(w,null,c.site,'herb',i).sell);
    assert.deepEqual(bids,[4,3]);
    openRoads(w);
    if(previous===2){
      assert(c.trip.forage&&!c.trip.hire);
      assert.deepEqual([c.coin,c.count,w.market.marsh.grain],[0,0,7]);
    }else{
      assert(c.trip.hire&&!c.trip.forage);
      assert.deepEqual([c.coin,c.count,w.market.marsh.grain],[5,1,6]);
    }
    assert.equal(JSON.stringify(w.residents),residents);
    reload(w);
  }
});

test('Empty, protected, last and unaffordable patches never become free goods or cash.',()=>{
  for(const reason of ['empty','last','opening','till','capacity']){
    const {w,c,node}=decision(2);
    // Remove the paid alternative. Waiting or seeking work can still be rational.
    w.market.marsh.grain=6;
    if(reason==='opening')c.site='camp';
    if(reason==='till')w.market.marsh.coin=0;
    else if(reason==='capacity')w.market.marsh.herb=47;
    else for(const n of geography(w.seed).nodes){
      if(!['grain','herb'].includes(n.kind)||reason==='last'&&n.key===node||reason==='opening'&&n.key<12)continue;
      w.regrow[n.key]=w.tick+4200;
    }
    const before=JSON.stringify(w.regrow);
    openRoads(w);
    assert(!c.trip?.forage&&!c.trip?.hire,reason);
    if(c.trip)advance(w,Math.ceil(c.trip.end/HZ)*HZ);
    assert.deepEqual([c.count,c.coin],[0,0],reason);
    assert.equal(JSON.stringify(w.regrow),before);
  }
});

test('A last patch still standing on arrival is left untouched. Planning reserves no harvest.',()=>{
  const w=dawn(),c=dov(w),f=c.trip.forage,end=c.trip.end;
  advance(w,f.at);
  for(const n of geography(w.seed).nodes)if(n.kind===f.key&&n.key!==f.node)w.regrow[n.key]=w.tick+4200;
  advance(w,end);
  assert.equal(w.regrow[f.node],undefined);
  assert.equal(c.receipt.forage.reason,'last');
  assert.match(cargoLine(c),/last patch of yarrow/);
  assert.deepEqual([c.receipt.forage.found,c.count,c.coin],[0,0,0]);
  reload(w);
});

test('Field checkpoints reject invented stops, early work, altered yields, missing cooldowns and inconsistent receipts.',()=>{
  const w=dawn(),c=dov(w),t=c.trip;
  for(const change of [
    a=>a.trip.forage.node=6,
    a=>a.trip.forage.key='grain',
    a=>a.trip.forage.finish--,
    a=>a.trip.forage.found=2,
    a=>a.trip.to='camp',
    a=>a.trip.hire={price:1,fee:5},
    a=>delete a.trip.forage
  ])corrupt(w,change);
  advance(w,t.forage.finish);
  for(const change of [
    a=>a.count++,
    a=>a.trip.forage.found++,
    a=>a.trip.forage.ate++,
    a=>a.cost++,
    a=>delete a.gathered,
    a=>a.gathered.day--,
    (a,world)=>delete world.regrow[a.gathered.node],
    (a,world)=>world.regrow[a.gathered.node]++
  ])corrupt(w,change);
  advance(w,t.end);
  for(const change of [
    a=>a.receipt.forage.node=6,
    a=>a.receipt.forage.key='grain',
    a=>a.receipt.forage.ate++,
    a=>a.receipt.forage.reason='last',
    a=>a.receipt.forage.found--,
    a=>a.receipt.units++,
    a=>a.receipt.earned=0
  ])corrupt(w,change);
});

test('A gathering trip changes the sow’s visit. Sleep and real ticks agree even when the mill was empty at dawn.',()=>{
  for(const hungry of [false,true]){
    const day=30,w=dawn(87201,day),c=w.carriers.find(a=>a.trade==='bowyer');
    Object.assign(w.market.mill,{grain:0,bread:3,fish:0,meal:0});
    reset(w,c,'mill',hungry?0:quote(w,null,'mill','bread').buy);
    const rested=reload(w);
    assert.equal(w.market.mill.grain,0);
    assert.equal(c.trip.forage.key,'grain');
    assert.equal(!c.meal,hungry);
    assert(act(rested,'rest').ok);
    advance(w,c.trip.end);
    const units=hungry?2:3;
    assert.equal(cargoLine(c).includes('I ate one.'),hungry);
    assert.deepEqual([c.receipt.forage.found,c.receipt.forage.ate,c.receipt.units,w.market.mill.grain],[3,Number(hungry),units,units]);
    while(w.day===day)tick(w);
    for(const world of [w,rested]){
      const took=world.events.filter(e=>e.actor==='sow1'&&e.t>=w.tick-w.dayLength&&e.text.includes('measure of grain'));
      assert.equal(took.length,hungry?0:1);
      assert.equal(world.herds.find(s=>s.id==='sow1').visited===day,!hungry);
      reload(world);
    }
    for(const k of ['market','carriers','regrow','consumption','residents'])assert.deepEqual(rested[k],w[k],k);
  }
});

function encounter(w,topic='goods',id='p1'){
  const c=dov(w),p=w.players[id],at=carrierSpot(w,c);
  p.x=at.x;p.z=at.z;
  return roadTalk({w,p,panel:{trade:c.trade,topic},room:id==='p2'});
}
test('A gathering conversation explains the shared patch, live journey, and actual payment. No zero-price sale appears.',()=>{
  const w=dawn(),c=dov(w),t=c.trip;
  assert.match(encounter(w,'hello'),/my pocket/);
  for(const instant of [w.tick,t.depart+1,t.forage.at]){
    advance(w,instant);
    const talk=encounter(w);
    assert.match(talk,/Wild yarrow/);
    assert.match(talk,/last crowns on fish stew/);
    assert.match(talk,/start gathering before Dov finishes/);
    assert.doesNotMatch(talk,/Buy goods|Buy 1|sold /);
  }
  advance(w,t.forage.finish);
  const loaded=encounter(w);
  assert.match(loaded,/2 bundles of yarrow/);
  assert.match(loaded,/stall gets first choice/);
  assert.doesNotMatch(loaded,/Buy goods|Buy 1|sold /);
  for(const dry of [false,true]){
    const copy=reload(w);
    if(dry)copy.market.marsh.coin=0;
    advance(copy,t.end);
    const result=encounter(copy);
    if(dry){
      assert.match(result,/couldn’t take any/);
      assert.match(result,/Buy 1 yarrow · 4 crowns/);
      assert.doesNotMatch(result,/I sold/);
    }else{
      assert.match(result,/Day 20 · Yarrow/);
      assert.match(result,/I sold 2 for 6 crowns at Reed Marsh/);
      assert.doesNotMatch(result,/Buy 1/);
    }
  }
});

test('A shared encounter shows a lost harvest without naming a player, disclosing their bag or inventing a sale.',()=>{
  const w=dawn(),c=dov(w),f=c.trip.forage,end=c.trip.end;
  const other=addPlayer(w,'p2'),send=downlink(other.id),read=receiver();
  const sync=()=>read(JSON.parse(JSON.stringify(send.state(w))));
  advance(w,f.at);
  const at=carrierSpot(w,c);
  for(const p of Object.values(w.players))Object.assign(p,{x:at.x,z:at.z});
  assert.match(encounter(sync(),'goods','p2'),/Time passes online/);
  assert(act(w,'gather',{key:f.node}).ok);
  advance(w,f.finish);
  const moved=sync();
  assert.equal(moved.players.p1.bag,undefined);
  assert.equal(moved.players.p1.work,undefined);
  assert.equal(moved.events.some(e=>e.actor==='p1'&&e.item===f.key),false);
  assert.match(encounter(moved,'goods','p2'),/Someone got to the yarrow/);
  advance(w,end);
  const world=sync(),talk=encounter(world,'goods','p2');
  assert.deepEqual(dov(world).receipt.forage,{node:f.node,key:'herb',found:0,ate:0,reason:'taken'});
  assert.match(talk,/came away empty/);
  assert.doesNotMatch(talk,/Buy 1|I sold|crowns for/);
  assert(!talk.includes(w.players.p1.title));
});
