import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, command, createWorld, restore } from '../experiments/exile/frontier/simulation.js';
import { PLACES } from '../experiments/exile/frontier/valley.js';
import { TRADE_SITES, quote, commission, deliveryStock, lotQuote, caravanAt, freightQuote } from '../experiments/exile/frontier/economy.js';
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
