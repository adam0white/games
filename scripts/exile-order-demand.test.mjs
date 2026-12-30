import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, command } from '../experiments/exile/frontier/simulation.js';
import { householdDemand, validConsumption } from '../experiments/exile/frontier/market-needs.js';
import { commission, staples, validSlip, deliveryStock, lotQuote, orderXP, TRADE_SITES } from '../experiments/exile/frontier/economy.js';
import { marketPage, pricePage, saleReview } from '../experiments/exile/frontier/stall.js';
import { fieldBid, readSearch, searchGoal } from '../experiments/exile/frontier/supply-route.js';
import { PLACES } from '../experiments/exile/frontier/valley.js';
import { openValley, fresh, forSeat } from '../experiments/exile/hf/host.js';
import { prime } from '../experiments/exile/hf/kernel.js';
import { settle, choose, replay } from '../experiments/exile/hf/playback.js';
import { exported, readJourney } from '../experiments/exile/frontier/record.js';

const camp=(w,p)=>commission(w,p,'camp');

test('An empty purse can start with a local harvest. The plan cannot spend or reserve stock.',()=>{
  const {w}=settle({seed:37,difficulty:'road',...fresh}),p=w.players.p1;
  const {x,z}=PLACES.fort;
  Object.assign(p,{x,z});p.bag.coin=0;
  const read=()=>pricePage({w,p,panel:{page:'prices'},seenPrices:new Map()});
  const before=JSON.stringify(w);
  const plan=read();
  assert.match(plan,/Gather nearby/);
  assert.match(plan,/3 barley/);
  assert.match(plan,/14 crowns/);
  assert.match(plan,/1\.4 s/);
  assert.match(plan,/5 stamina/);
  assert.doesNotMatch(plan,/data-do="(?:act|pin|loadRoute)"/);
  assert.equal(JSON.stringify(w),before);
  // Local knowledge of the habitat is not a remote stock or regrowth feed.
  w.market.mill.grain=0;w.market.camp.herb=0;
  w.regrow={1:w.tick+1234,2:w.tick+100};
  assert.equal(read(),plan);
  w.market.fort.coin=0;
  assert.doesNotMatch(read(),/Gather nearby|14 crowns/);
  Object.assign(p,{x:-124,z:63});
  assert.doesNotMatch(read(),/Gather nearby/);
});

test('An optional field bearing targets one extra harvest. Local purchases only count against deliveries.',()=>{
  const {w}=settle({seed:37,difficulty:'road',...fresh}),p=w.players.p1;
  const {x,z}=PLACES.fort;
  Object.assign(p,{x,z});
  p.bought['fort/grain']=2;
  const app={w,p,panel:{page:'prices'},seenPrices:new Map(),settings:new Map([['findMaterials','1']])};
  const link=pricePage(app).match(/data-value="(find-[^"]+)"/)?.[1];
  const order=readSearch(link);
  assert.equal(order?.site,'fort');
  assert.equal(order?.target,p.bag.grain+3);
  assert.match(searchGoal(w,p,order).text,/Need 3/);
  p.bag.grain+=3;
  assert.equal(searchGoal(w,p,order).title,'Check bid');
  assert.match(pricePage({...app,panel:{good:'grain',section:'lots',harvest:true}}),/Sell 3 · \+14/);
  assert.doesNotMatch(pricePage({...app,practice:true}),/Gather nearby/);
  p.pact={held:17,name:'Nell',site:'mill',key:'grain',units:1};
  assert.notEqual(fieldBid(w,p)?.key,'grain','do not suggest selling a promised harvest');
});

test('Another traveller can exhaust the stall before the harvest sells. An expired bid costs nothing.',()=>{
  const {w,p,m}=room(2),peer=w.players.p2;
  const {key,amount,price}=fieldBid(w,p);
  p.bag[key]=peer.bag[key]=amount;
  m.coin=price;
  const sale=q=>lotQuote(w,q,'camp',key,'sell',amount);
  const old=sale(p);
  assert.equal(old.price,price);
  assert(command(w,peer.id,sale(peer)).ok);
  assert.equal(m.coin,0);
  assert.equal(fieldBid(w,p),undefined);
  refuse(w,p,old);
  assert.equal(p.bag[key],amount);
});

const order=q=>({kind:'order',id:q.id});
const stall=(w,p,section)=>marketPage({w,p,panel:{section},seenPrices:new Map()});
function room(seats=1){
  const w=openValley({seed:87201,difficulty:'road',...fresh});
  for(let i=1;i<=seats;i++)addPlayer(w,'p'+i);
  prime(w);
  return {w,p:w.players.p1,m:w.market.camp};
}
function refuse(w,p,a){
  const before=JSON.stringify(w);
  const result=command(w,p.id,a);
  assert.equal(result.ok,false,result.message);
  assert.equal(JSON.stringify(w),before);
}

test('Opening stock admits a full order. A full reserve still has its normal counter.',()=>{
  const {w,p,m}=room();
  for(const site of TRADE_SITES){
    const q=commission(w,p,site);
    assert(q.id&&q.amount===2&&q.reward>0&&!q.done&&!q.paused,site);
    assert(w.market[site][q.key]+q.amount<=12);
  }
  m.stone=10;
  const tap=order(camp(w,p));
  m.stone=11;
  assert.equal(camp(w,p).paused,true);
  refuse(w,p,tap);
  m.stone=192;
  const html=stall(w,p);
  assert.match(html,/No order · 192 stone in stock/);
  assert.doesNotMatch(html,/class="request"|Nearest markets|Order filled today|undefined|NaN/);
  const sale=lotQuote(w,p,'camp','stone','sell',1);
  assert(sale&&command(w,p.id,sale).ok);
  assert.equal(m.stone,193);
  assert.equal(p.stats.orders,0);
  w.day=3;
  m.stone=10;
  assert.equal(camp(w,p).paused,true);
  m.stone=9;
  assert.equal(camp(w,p).amount,3);
});

test('Six travellers read one shelf. The last seat can fill it first. Late taps cost nothing.',()=>{
  const {w,m}=room(6);
  assert.equal(m.stone,5);
  const seats=Object.values(w.players).reverse();
  const taps=seats.map(p=>{
    const view=forSeat(w,p.id),mine=view.players[p.id];
    assert.deepEqual(camp(view,mine),camp(w,p));
    return order(camp(view,mine));
  });
  const cash=()=>m.coin+seats.reduce((n,p)=>n+p.bag.coin,0);
  const money=cash(),goods=m.stone+seats.reduce((n,p)=>n+p.bag.stone,0);
  for(let i=0;i<seats.length;i++){
    const p=seats[i],a=taps[i],xp=p.xp;
    if(i>=3){refuse(w,p,a);continue;}
    assert(command(w,p.id,a).ok);
    assert.equal(p.xp,xp+orderXP);
    refuse(w,p,a);
  }
  assert.equal(m.stone,11);
  assert.equal(cash(),money);
  assert.equal(m.stone+seats.reduce((n,p)=>n+p.bag.stone,0),goods);
  assert.deepEqual(seats.map(p=>p.stats.orders),[1,1,1,0,0,0]);
  assert.match(stall(w,w.players.p6),/Order filled today/);
  const view=forSeat(w,'p1');
  assert.equal(view.players.p6.orders,undefined);
  assert.equal(view.players.p6.pact,undefined);
  assert.equal(camp(view,view.players.p1).paused,true);
  assert.match(stall(view,view.players.p1),/No order/);
});

test('Real withdrawals can reopen a stall. Same-day local purchases, stale rates and short tills still fail.',()=>{
  const {w,p,m}=room();
  m.stone=12;p.bag.stone=0;p.bag.coin=80;
  const purchase=lotQuote(w,p,'camp','stone','buy',2);
  assert(command(w,p.id,purchase).ok);
  const old=camp(w,p);
  assert.equal(m.stone,10);
  assert(old.id&&!old.paused);
  assert.equal(deliveryStock(p,'camp','stone'),0);
  refuse(w,p,order(old));
  p.bag.stone+=2;
  p.skills.push('caravan');
  const q=camp(w,p);
  assert(q.reward>old.reward);
  refuse(w,p,order(old));
  m.coin=q.reward-1;
  refuse(w,p,order(q));
  m.coin=q.reward;
  assert(command(w,p.id,order(q)).ok);
  assert.equal(m.coin,0);
  assert.equal(p.bag.stone,2);
  assert.equal(camp(w,p).done,true);
});

test('An original 2.2 site-day command and a current quoted command each replay unchanged',async()=>{
  for(const options of [{lived:true},fresh]){
    const run=settle({seed:87201,difficulty:'road',...options}),{w,record}=run;
    const p=w.players.p1,q=camp(w,p);
    if(!options.hf)assert.equal(q.id,'camp-1');
    assert((await choose(run,order(q))).ok);
    const raw=exported(w,record),copy=await replay(readJourney(raw),async()=>{});
    assert.equal(exported(copy.w,copy.record),raw);
    if(!options.hf){
      w.market.camp.stone=192;p.orders=[];
      assert.deepEqual(camp(w,p),q);
    }
  }
});

test('A cookfire order replaces stone only on a short shelf. The first tap cannot debit another item.',()=>{
  const {w,p,m}=room(2),peer=w.players.p2;
  // Controlled second-day demand with an actual cookfire withdrawal.
  w.day=2;m.stone=10;m.wood=2;
  householdDemand(w,'camp',staples('camp'));
  const first=camp(w,p),tap=order(first);
  assert(command(w,peer.id,order(camp(w,peer))).ok);
  const next=camp(w,p),freshTap=order(next);
  assert.equal(next.key,'wood');
  assert.equal(next.reward,lotQuote(w,p,'camp','wood','sell',2).price+1);
  assert.notEqual(next.id,first.id);
  assert.equal(camp(w,peer).done,true);
  refuse(w,peer,freshTap);
  p.pact={held:17,name:'Nell',site:'camp',key:'wood',units:3};
  assert.equal(saleReview(w,p,tap),'');
  refuse(w,p,tap);
  m.wood=7;
  assert.equal(camp(w,p).paused,true);
  refuse(w,p,freshTap);
  m.wood=6;
  assert.notEqual(camp(w,p).id,next.id);
  refuse(w,p,freshTap);
  m.wood=1;
  m.stone=10;
  refuse(w,p,freshTap);
  m.stone=12;
  p.tradeSlip={from:'harbour',to:'camp',price:6,day:1,estimate:9,key:'wood',amount:2,earned:0,sold:0};
  refuse(w,p,freshTap);
  const offer={...freshTap,load:2};
  assert.match(saleReview(w,p,offer),/Deliver 2 timber.*\n.*Nell/);
  assert.match(stall(w,p),/cookfires.*Give 2 timber.*From your load/);
  const result=command(w,p.id,offer);
  assert.equal(result.margin,next.reward-6);
  assert.equal(m.wood,3);
  assert.equal(m.stone,12);
  assert.equal(p.pact.held,17);
  assert(validSlip(w,p));
  assert(!validSlip({...w,hf:undefined},p));
  assert(!validSlip(w,{...p,tradeSlip:{...p.tradeSlip,key:'grain'}}));
  assert(!validSlip(w,{...p,tradeSlip:{...p.tradeSlip,finished:1}}));
});

test('A six-seat relay cannot draw money by emptying and refilling the cookfire reserve',()=>{
  const {w,m}=room(6);
  w.day=2;m.stone=12;m.wood=9;
  householdDemand(w,'camp',staples('camp'));
  const till=m.coin,stock=m.wood,seats=Object.values(w.players);
  for(const p of seats){p.skills.push('bargain','factor','caravan');p.bag.coin=40;}
  for(let i=0;i<seats.length;i++){
    const seller=seats[i],buyer=seats[(i+1)%seats.length];
    const out=lotQuote(w,buyer,'camp','wood','buy',2);
    assert(command(w,buyer.id,out).ok);
    const q=camp(w,seller);
    assert.equal(q.key,'wood');
    const bid=lotQuote(w,seller,'camp','wood','sell',2);
    assert(q.reward>bid.price);
    assert(command(w,seller.id,order(q)).ok);
  }
  assert.equal(m.wood,stock);
  assert(m.coin>=till,'Same stock, '+(till-m.coin)+' crowns removed');
});

test('A primary order cannot pay more than two travellers spend to replace its stock',()=>{
  const {w,m}=room(6);
  w.day=2;m.stone=12;
  const till=m.coin,stock=m.stone,seats=Object.values(w.players);
  for(const p of seats){p.skills.push('bargain','factor','caravan');p.bag.coin=40;}
  for(let i=0;i<seats.length;i++){
    const seller=seats[i],buyer=seats[(i+1)%seats.length];
    const out=lotQuote(w,buyer,'camp','stone','buy',2);
    assert(command(w,buyer.id,out).ok);
    const q=camp(w,seller);
    assert.equal(q.key,'stone');
    assert(command(w,seller.id,order(q)).ok);
  }
  assert.equal(m.stone,stock);
  assert(m.coin>=till,'Same stock, '+(till-m.coin)+' crowns removed');
});

test('The hill wagon leaves wheel ruts once per delivery. The camp stall buys only actual labour.',()=>{
  for(const [weather,need] of [['clear',1],['rain',2],['storm',2]]){
    for(const [supply,coins] of [[4,180],[1,105],[0,180],[3,16],[2,12],[2,10]]){
      const {w,m,p}=room(2);
      const earnings=Object.values(w.players).map(q=>q.bag.coin);
      w.day=2;w.weather=weather;
      w.caravan={...w.caravan,arrived:true,count:4,recalled:false};
      m.stone=supply;m.coin=coins;
      m.wood=9;m.grain=9;
      householdDemand(w,'camp',[]);
      const receipt=w.consumption.camp;
      const paid=coins+receipt.local;
      const used=Math.min(need,supply,Math.max(0,Math.floor((paid-24)/4)));
      assert.deepEqual(receipt.road,{need,used});
      assert.deepEqual([m.stone,m.coin],[supply-used,coins-4*used]);
      assert.ok(m.coin+receipt.local>=Math.min(paid,24));
      assert.deepEqual(Object.values(w.players).map(q=>q.bag.coin),earnings);
      if(used){
        assert.match(stall(w,p,'board'),new RegExp('Road crew.*'+used+' stone.*'+used*4+' crowns'));
      }else assert.match(stall(w,p,'board'),/Wagon ruts still need/);
      assert.ok(validConsumption(w,['camp']));
      for(const bad of [null,{need:3,used},{need,used:need+1},{need,used:.25},{need,used:-1}]){
        assert.equal(validConsumption({...w,consumption:{camp:{...receipt,road:bad}}},['camp']),false);
      }
    }
  }
});

test('No road bill on a recall, a light or unfinished run, or an earlier household',()=>{
  for(const [changes,old] of [[{recalled:true}],[{count:0}],[{arrived:false}],[{},true]]){
    const {w,m}=room();
    w.day=2;w.weather='storm';
    w.caravan={...w.caravan,arrived:true,count:3,recalled:false,...changes};
    if(old)delete w.hf;
    m.stone=10;m.coin=150;
    householdDemand(w,'camp',staples('camp'));
    assert.deepEqual([m.stone,m.coin],[10,150]);
    assert.ok(!('road' in w.consumption.camp));
  }
});
