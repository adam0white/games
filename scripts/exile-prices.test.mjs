import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, command, createWorld, restore, tick } from '../experiments/exile/frontier/simulation.js';
import { happenings } from '../experiments/exile/frontier/valley-news.js';
import { PLACES } from '../experiments/exile/frontier/valley.js';
import { marketPage } from '../experiments/exile/frontier/stall.js';
import { TRADE_SITES, quote, commission, deliveryStock, lotQuote, resale, caravanAt, freightQuote } from '../experiments/exile/frontier/economy.js';
import { goods } from '../experiments/exile/frontier/progress.js';
import { merchantRoutes, priceBook } from '../experiments/exile/frontier/price-book.js';
import { project } from '../experiments/exile/frontier/protocol.js';
import { downlink, receiver } from '../experiments/exile/frontier/stream.js';

function start(seed=87201){
  const w=createWorld({seed,difficulty:'hearth'});
  const p=addPlayer(w,'p1');
  return {w,p};
}
function reject(w,a){
  const before=JSON.stringify(w);
  assert.equal(command(w,'p1',a).ok,false);
  assert.equal(JSON.stringify(w),before);
}
function accept(w,a){
  const out=command(w,'p1',a);assert(out.ok,out.message);
}
function move(p,site){
  p.x=PLACES[site].x;p.z=PLACES[site].z;
}
test('A market pays less than the cheapest repurchase, including low stock and trade bonuses',()=>{
  const {w,p}=start();
  p.skills=['bargain','factor'];
  Object.assign(p.story,{legacy:{rank:'trade'},council:{post:'trade'},relic:{rank:'trade'}});
  for(const season of ['summer','winter'])for(const bridge of [0,1])for(const site of TRADE_SITES){
    w.season=season;w.built.bridge=bridge;
    for(const key of goods)for(let n=1;n<=49;n++){
      const market=w.market[site];
      market[key]=n;
      const buy=quote(w,p,site,key).buy;
      market[key]--;
      assert(quote(w,p,site,key).sell<buy,key+' stock '+n+' at '+site);
    }
  }
});
test('The suggested load earns its stated margin when prices stand. A lot pays exactly as repeated single trades.',()=>{
  const {w,p}=start();
  const reference=structuredClone(w),other=reference.players.p1;
  const routes=merchantRoutes(w,p),deal=routes[0],{bill,to}=deal;
  assert.equal(new Set(routes.map(r=>r.to)).size,routes.length);
  assert(bill.amount>1&&deal.profit>0&&deal.meters>0);
  assert.equal(priceBook(w,p,bill.key).length,TRADE_SITES.length);
  assert.deepEqual(w,reference);
  const purse=p.bag.coin;
  const transact=(order,site,side)=>{
    accept(w,order);
    for(let i=0;i<bill.amount;i++){
      const key=bill.key,price=quote(reference,other,site,key)[side];
      accept(reference,{kind:'deal',side,key,price});
    }
    assert.deepEqual(w.market,reference.market);
    assert.deepEqual(w.inquest,reference.inquest);
    assert.deepEqual(p,other);
  };
  transact(bill,bill.site,'buy');
  assert.equal(p.bag.coin,purse-bill.price);
  assert.deepEqual(restore(JSON.stringify(w)).players.p1.bought,p.bought);
  move(p,to);move(other,to);
  transact(lotQuote(w,p,to,bill.key,'sell',bill.amount),to,'sell');
  assert.equal(p.bag.coin,purse+deal.profit);
  assert.deepEqual(merchantRoutes(w,p),merchantRoutes(reference,other));
});
test('A lot is all or nothing on repricing, another buyer, expiry, changed place or an empty purse',()=>{
  const {w,p}=start(),peer=addPlayer(w,'p2');
  const {bill}=merchantRoutes(w,p)[0];
  for(const amount of [0,-1,1.2,7,'2'])reject(w,{...bill,amount});
  reject(w,{...bill,day:0});reject(w,{...bill,site:'fort'});
  reject(w,{...bill,price:bill.price+1});reject(w,{...bill,key:'coin'});
  const money=p.bag.coin;p.bag.coin=0;reject(w,bill);p.bag.coin=money;
  p.bag.coin=100;
  w.market.camp[bill.key]=bill.amount;
  const last=lotQuote(w,p,'camp',bill.key,'buy',bill.amount);
  assert(last);
  peer.bag.coin=100;
  assert(command(w,peer.id,lotQuote(w,peer,'camp',bill.key,'buy',1)).ok);
  reject(w,last);
});
test('A delivery requires a net import from another source. A new day releases the prior day’s reserve.',()=>{
  const {w,p}=start(),q=commission(w,p,'camp');
  p.bag[q.key]=0;p.bag.coin=100;
  accept(w,lotQuote(w,p,'camp',q.key,'buy',q.amount));
  assert.equal(deliveryStock(p,'camp',q.key),0);
  assert.equal(deliveryStock(p,'mill',q.key),q.amount);
  reject(w,{kind:'order',id:q.id});
  const later=structuredClone(w);
  accept(later,{kind:'rest'});
  assert.deepEqual(later.players.p1.bought,{});
  assert.equal(deliveryStock(later.players.p1,'camp',q.key),q.amount);
  move(p,'mill');accept(w,lotQuote(w,p,'mill',q.key,'buy',q.amount));
  move(p,'camp');accept(w,{kind:'order',id:q.id});
  assert.equal(p.bag[q.key],q.amount);
  p.bought['camp/'+q.key]=-1;
  assert.throws(()=>restore(JSON.stringify(w)));
});
test('A wagon receipt is visible only to its sender, including on the next compressed packet',()=>{
  const {w,p}=start(3),peer=addPlayer(w,'p2');
  const line=downlink(peer.id),read=receiver(),transmit=()=>read(JSON.parse(JSON.stringify(line.state(w))));
  transmit();
  const at=caravanAt(w);
  p.x=at.x;p.z=at.z;p.bag[w.caravan.key]++;
  const offer=freightQuote(w,p);assert(offer);
  accept(w,{...offer,kind:'freight'});
  assert.equal(project(w,p.id).caravan.consignments[0].price,offer.price);
  assert.deepEqual(project(w,peer.id).caravan.consignments,[]);
  assert.deepEqual(transmit().caravan.consignments,[]);
  assert.equal(w.caravan.consignments.length,1);
});

for(const storm of [false,true])test('Wagon delivery stays in the sender’s News through a dawn and reload · '+(storm?'recall':'paid'),()=>{
  const {w,p}=start(3),peer=addPlayer(w,'p2');
  if(storm)w.weather='storm';
  const coins=p.bag.coin;
  const {x,z}=caravanAt(w);Object.assign(p,{x,z});p.bag.wool++;
  const wool=p.bag.wool;
  const offer=freightQuote(w,p);
  assert.equal(offer.price,11);
  accept(w,{kind:'freight',...offer});
  assert(!p.wagonReceipt);
  const pair=downlink(peer.id),read=receiver();
  read(JSON.parse(JSON.stringify(pair.state(w))));
  const reports=(v,id)=>happenings(v,v.players[id]).filter(q=>/wagon/i.test(q.title));
  for(let i=0;i<5900;i++)tick(w);
  assert(w.caravan.arrived);
  const expected=storm?/1 wool.*back in your pack.*no payment/i:/11 crowns.*1 wool/i;
  const [own]=reports(project(w,p.id),p.id);
  assert.match(own.text,expected);
  assert.equal(reports(project(w,p.id),p.id).length,1);
  assert.equal(p.bag.coin,coins+(storm?0:11));
  assert.equal(p.bag.wool,wool-(storm?0:1));
  const publicView=read(JSON.parse(JSON.stringify(pair.state(w))));
  assert.equal(publicView.players[p.id].wagonReceipt,undefined);
  assert.doesNotMatch(reports(publicView,peer.id)[0].text,expected);
  while(w.day===1)tick(w);
  const loaded=restore(JSON.stringify(w));
  assert.deepEqual(reports(loaded,p.id),[own]);
  assert.deepEqual(reports(loaded,peer.id),[]);
  const receipt=loaded.players[p.id].wagonReceipt;
  for(const invalid of [{paid:1e6},{paid:-1},{paid:'0'},{key:'grain'},{day:2},{day:0},{who:peer.id}]){
    loaded.players[p.id].wagonReceipt={...receipt,...invalid};
    assert.throws(()=>restore(JSON.stringify(loaded)));
  }
  loaded.players[p.id].wagonReceipt=receipt;
  while(loaded.day===2)tick(loaded);
  assert.deepEqual(reports(loaded,p.id),[]);
});

test('A private trade receipt survives reload, repricing and a split payment. Only actual proceeds count.',()=>{
  const {w,p}=start(),peer=addPlayer(w,'p2');
  const {bill,to,revenue}=merchantRoutes(w,p)[0];
  // Historical fixture. This is the second stall's offer at departure.
  assert.deepEqual([bill.site,to,bill.key,bill.amount,bill.price,revenue],['camp','fort','grain',4,12,17]);
  const buy={...bill,to,estimate:revenue};
  for(const bad of [{estimate:18},{estimate:'17'},{to:'camp'},{to:'bogus'},{to:2},{side:'sell'}])reject(w,{...buy,...bad});
  const initial=p.bag.coin;
  accept(w,buy);
  assert.equal(p.tradeSlip.estimate,17);
  assert.equal(project(w,peer.id).players.p1.tradeSlip,undefined);
  assert.deepEqual(project(w,p.id).players.p1.tradeSlip,p.tradeSlip);
  move(peer,to);
  assert(command(w,peer.id,lotQuote(w,peer,to,'grain','sell',3)).ok);
  move(p,to);
  reject(w,{kind:'deal',key:'grain',amount:4,side:'sell',price:17,site:to,day:w.day});
  const first=command(w,p.id,lotQuote(w,p,to,'grain','sell',1));
  assert(first.ok);
  assert.equal(first.margin,undefined);
  const world=restore(JSON.stringify(w)),me=world.players.p1;
  assert.deepEqual(me.tradeSlip,p.tradeSlip);
  assert.equal(me.tradeSlip.earned,4);
  const second=command(world,me.id,lotQuote(world,me,to,'grain','sell',3));
  assert.equal(second.margin,4);
  assert.equal(second.margin,me.bag.coin-initial);
  assert.deepEqual([me.tradeSlip.sold,me.tradeSlip.earned,me.tradeSlip.finished],[4,16,1]);
  assert.match(happenings(world,me)[0].text,/Paid 12.*Sold for 16.*Profit 4 crowns/);
  const receipt=structuredClone(me.tradeSlip);
  assert(command(world,me.id,lotQuote(world,me,to,'grain','sell',1)).ok);
  assert.deepEqual(restore(JSON.stringify(world)).players.p1.tradeSlip,receipt);
  for(const change of [{earned:1},{sold:30},{estimate:999},{day:50},{finished:0},{from:to},{key:'coin'}]){
    me.tradeSlip={...receipt,...change};
    assert.throws(()=>restore(JSON.stringify(world)));
  }
});

test('Spending the cargo retires the estimate even after restocking. Clearing the note leaves inventory alone.',()=>{
  const {w,p}=start();
  p.bag.grain=0;
  const {bill,to,revenue}=merchantRoutes(w,p)[0];
  accept(w,{...bill,to,estimate:revenue});
  accept(w,{kind:'use',key:'grain'});
  assert.equal(restore(JSON.stringify(w)).players.p1.tradeSlip.split,true);
  p.bag.grain++;
  p.until=w.tick;
  move(p,to);
  const result=command(w,'p1',lotQuote(w,p,to,'grain','sell',bill.amount));
  assert(result.ok);
  assert.equal(result.margin,undefined);
  assert.equal(p.tradeSlip.earned,0);
  const bag=structuredClone(p.bag);
  accept(w,{kind:'dropSlip'});
  assert.deepEqual(p.bag,bag);
  assert.equal(p.tradeSlip,undefined);
  reject(w,{kind:'dropSlip'});
});

function lambingHill(count=4,rank=['factor','bargain']){
  const w=createWorld({seed:2892272400,difficulty:'road'}),p=addPlayer(w,'p1');
  p.xp=350;p.skills=rank;
  Object.assign(p.bag,{coin:49,salve:1});
  w.market.marsh.salve=18;Object.assign(w.market.hill,{salve:5,coin:233});
  move(p,'marsh');
  const bill=lotQuote(w,p,'marsh','salve','buy',count);
  accept(w,{...bill,to:'hill',estimate:resale(w,p,'hill','salve',count)});
  move(p,'hill');
  return {w,p};
}
const stall=(w,p)=>marketPage({w:project(w,p.id),p,panel:{}});

test('A commission at the destination plus two single sales credits all 92 crowns to the four salves',()=>{
  // Recorded in play at Lambing Hill. One extra salve was in the pack before departure.
  const {p,w}=lambingHill();
  const order={kind:'order',id:'hill-1',load:4};
  assert.deepEqual([p.bag.coin,p.bag.salve,p.tradeSlip.price,p.tradeSlip.estimate],[5,5,44,82]);
  assert.match(stall(w,p),/From your load · 4 → 2/);
  for(const load of ['4',3,5,true,0])reject(w,{...order,load});
  accept(w,order);
  reject(w,order);
  assert.deepEqual([p.bag.coin,p.bag.salve,p.tradeSlip.sold,p.tradeSlip.earned],[58,3,2,53]);
  assert.equal(p.tradeSlip.split,undefined);
  assert.match(stall(w,p),/2 by order/);
  assert.match(stall(w,p),/Sell 2 for 39/);
  const after=restore(JSON.stringify(w)),q=after.players.p1;
  for(const price of [20,19]){
    const result=command(after,q.id,{kind:'deal',key:'salve',side:'sell',price});
    assert(result.ok,result.message);
    assert.equal(result.margin,price===20?undefined:48);
  }
  assert.deepEqual([q.bag.coin,q.bag.salve,q.tradeSlip.sold,q.tradeSlip.earned,q.tradeSlip.finished],[97,1,4,92,1]);
  assert.equal(after.market.hill.coin,141);
  assert.match(happenings(after,q)[0].text,/Paid 44.*Sold for 92.*Profit 48 crowns/);
  assert.deepEqual(restore(JSON.stringify(after)).players.p1.tradeSlip,q.tradeSlip);
  for(const ordered of [0,1,5,1.5,'2',-2]){
    q.tradeSlip.ordered=ordered;
    assert.throws(()=>restore(JSON.stringify(after)));
  }
});

test('A whole load sold by order records the actual premium and ignores an expired load offer',()=>{
  const {w,p}=lambingHill(2,['factor','bargain','caravan']);
  const price=p.tradeSlip.price,order={kind:'order',id:'hill-1',load:2};
  const copy=restore(JSON.stringify(w));
  accept(w,{kind:'dropSlip'});
  reject(w,order);
  const q=copy.players.p1;
  const reward=commission(copy,q,'hill').reward;
  assert.equal(reward,77);
  const sale=command(copy,q.id,order);
  assert.equal(sale.margin,reward-price);
  assert.equal(restore(JSON.stringify(copy)).players.p1.tradeSlip.earned,reward);
  q.tradeSlip.earned=100;
  assert.throws(()=>restore(JSON.stringify(copy)));
});

test('Original orders replay as recorded. A split note never guesses where goods went.',()=>{
  const {w,p}=lambingHill();
  accept(w,{kind:'order',id:'hill-1'});
  assert.equal(p.tradeSlip.split,true);
  assert.equal(p.tradeSlip.earned,0);
  assert.doesNotMatch(stall(w,p),/load elsewhere/);
});
