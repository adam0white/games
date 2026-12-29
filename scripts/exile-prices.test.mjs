import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, command, createWorld, restore, tick } from '../experiments/exile/frontier/simulation.js';
import { happenings } from '../experiments/exile/frontier/valley-news.js';
import { PLACES } from '../experiments/exile/frontier/valley.js';
import { cartTicket } from '../experiments/exile/frontier/cart.js';
import { cartButton } from '../experiments/exile/frontier/overland.js';
import { actionFeedback } from '../experiments/exile/frontier/field-notices.js';
import { marketPage } from '../experiments/exile/frontier/stall.js';
import { TRADE_SITES, quote, commission, deliveryStock, lotQuote, resale, caravanAt, freightQuote } from '../experiments/exile/frontier/economy.js';
import { goods, talentIndex } from '../experiments/exile/frontier/progress.js';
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
test('Caravan master raises both quotes but each stall order closes after one payment',()=>{
  const {w,p}=start();
  p.skills=['factor','bargain'];
  const base=commission(w,p,'camp');
  const {x,z}=caravanAt(w);
  Object.assign(p,{x,z});
  const before=freightQuote(w,p);
  p.skills.push('caravan');
  const after=freightQuote(w,p);
  assert.equal(after.method,'ship');
  assert.equal(after.key,before.key);
  assert(after.price>before.price);
  move(p,'camp');
  const order=commission(w,p,'camp');
  assert.equal(order.id,base.id);
  assert.equal(order.amount,base.amount);
  assert(order.reward>base.reward);
  const cash=p.bag.coin, till=w.market.camp.coin;
  p.bag[order.key]=2*order.amount;
  accept(w,{kind:'order',id:order.id});
  assert.equal(p.bag.coin,cash+order.reward);
  assert.equal(w.market.camp.coin,till-order.reward);
  assert.equal(p.bag[order.key],order.amount);
  assert.equal(commission(w,p,'camp').done,true);
  reject(w,{kind:'order',id:order.id});
  const desc=talentIndex(p).caravan.desc;
  assert.match(desc,/orders/i);
  assert.match(desc,/wagon/i);
  assert.doesNotMatch(desc,/second commission/i);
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
  assert.match(happenings(world,me)[0].text,/Paid 12.*Sold for 16.*Goods margin \+4 crowns/);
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

// A positive spread need not pay for a cart. Compare the same trout and
// the same buyer. Only cash in the purse measures the traveller's gain.
test('1 crown for carrying a trout becomes break-even by cart. The owner sees both receipts.',()=>{
  const {w,p}=start(5);
  accept(w,{kind:'choice',npc:'mara',choice:'0.mara.rope.grain'});
  const funds=p.bag.coin;
  const bid=quote(w,p,'camp','fish').sell;
  move(p,'crossing');tick(w);
  const bill=lotQuote(w,p,'crossing','fish','buy',1);
  assert.deepEqual([funds,bill.price,bid],[15,5,6]);
  accept(w,{...bill,to:'camp',estimate:bid,notedDay:w.day});
  const packed=JSON.stringify(w);
  const ticket=cartTicket(w,p,'camp');
  assert.equal(ticket.fare,1);
  assert.match(cartButton(w,p,'camp'),/Pay 1 crown.*[Bb]reak even/);
  accept(w,ticket);
  for(let i=0;i<ticket.ticks/2;i++)tick(w);
  const mid=restore(JSON.stringify(w));
  assert.equal(mid.players.p1.tradeSlip.fares,undefined);
  assert.match(stall(mid,mid.players.p1),/Your load · On cart/);
  assert.doesNotMatch(stall(mid,mid.players.p1),/Your load · Arrived/);
  for(let i=0;i<ticket.ticks/2;i++)tick(mid);
  const me=mid.players.p1;
  assert.equal(me.tradeSlip.fares,1);
  const peer=addPlayer(mid,'p2');
  assert.equal(project(mid,peer.id).players.p1.tradeSlip,undefined);
  const sell=(world,q)=>{
    const sale=lotQuote(world,q,'camp','fish','sell',1);
    assert.equal(sale.price,6);
    const out=command(world,q.id,sale);
    assert.ok(out.ok,out.message);
    assert.equal(out.margin,q.bag.coin-funds);
    return actionFeedback(sale,out,q);
  };
  assert.match(sell(mid,me),/Broke even/);
  assert.equal(me.bag.coin,15);
  assert.match(stall(mid,me),/Sold · Broke even.*Cart fares 1 crown/);
  assert.match(happenings(mid,me)[0].text,/Cart fares 1 crown.*Broke even/);
  const sold=structuredClone(me.tradeSlip);
  assert.deepEqual(restore(JSON.stringify(mid)).players.p1.tradeSlip,sold);
  for(const n of [-1,.5,false,'1',null,0]){
    me.tradeSlip.fares=n;
    assert.throws(()=>restore(JSON.stringify(mid)));
  }
  me.tradeSlip=sold;
  // A later paid ride cannot change a closed receipt.
  accept(mid,cartTicket(mid,me,'crossing'));
  while(me.cart)tick(mid);
  assert.equal(me.tradeSlip.fares,1);
  const walking=restore(packed),q=walking.players.p1;
  move(q,'camp');tick(walking);
  sell(walking,q);
  assert.equal(q.bag.coin,16);
  assert.match(stall(walking,q),/Sold · Goods margin \+1 crown.*Earlier cart fares excluded/);
  // In a new household all rides took time and left a fare record.
  const current={...walking,lived:1};
  assert.match(stall(current,q),/Sold · Profit 1 crown/);
  assert.doesNotMatch(stall(current,q),/Earlier cart fares/);
  assert.match(happenings(current,q)[0].text,/Profit 1 crown/);
  assert.equal(q.tradeSlip.fares,undefined);
});

test('a held fare costs nothing until the ride ends. Early stops charge only the distance travelled.',()=>{
  const {w,p}=start(258);
  p.visited.push('mill');
  const bill=lotQuote(w,p,'camp','grain','buy',1);
  accept(w,{...bill,to:'mill',estimate:bill.price+1,notedDay:w.day});
  const funds=p.bag.coin;
  const board=()=>{
    const t=cartTicket(w,p,'mill');
    assert.equal(t.fare,3);
    accept(w,t);
    assert.equal(p.bag.coin,funds-3);
    return {kind:'alight',id:t.id,since:p.since};
  };
  accept(w,board());
  assert.equal(p.bag.coin,funds);
  assert.equal(p.tradeSlip.fares,undefined);
  tick(w);
  const alight=board();
  for(let i=0;i<10;i++)tick(w);
  accept(w,alight);
  assert.equal(p.tradeSlip.fares,1);
  assert.equal(p.bag.coin,funds-1);
  reject(w,alight);
  const next=cartTicket(w,p,'mill');
  accept(w,next);
  for(let i=0;i<next.ticks;i++)tick(w);
  assert.equal(p.tradeSlip.fares,1+next.fare);
  assert.equal(p.tradeSlip.fares,funds-p.bag.coin);
});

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
    const note=actionFeedback({kind:'deal'},result,q);
    if(price===19)assert.equal(note,'Load total 92 crowns · 1 medicine left');
    else assert.doesNotMatch(note,/Load total/);
  }
  assert.deepEqual([q.bag.coin,q.bag.salve,q.tradeSlip.sold,q.tradeSlip.earned,q.tradeSlip.finished],[97,1,4,92,1]);
  assert.equal(after.market.hill.coin,141);
  assert.match(stall(after,q),/Stall and order · Goods margin \+48 crowns.*Earlier cart fares excluded/);
  assert.match(happenings(after,q)[0].text,/Paid 44.*Sold for 92.*Goods margin \+48 crowns/);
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
  assert.match(stall(copy,q),/Delivered · Goods margin \+55 crowns.*Earlier cart fares excluded/);
  assert.match(stall(copy,q),/Delivered for 77 crowns/);
  assert.equal(actionFeedback(order,sale,q),'Load total 77 crowns · 1 medicine left');
  assert.match(happenings(copy,q)[0].title,/You delivered 2 medicine/);
  assert.match(happenings(copy,q)[0].text,/Delivered for 77/);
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
