import assert from 'node:assert/strict';
import test from 'node:test';
import {addPlayer,command,createWorld,restore,tick} from '../experiments/exile/frontier/simulation.js';
import {openValley,forSeat,reopen,snapshot} from '../experiments/exile/hf/host.js';
import {PLACES,bearing,siteAt} from '../experiments/exile/frontier/valley.js';
import {playerGoal,bearingGoal} from '../experiments/exile/frontier/wayfinding.js';
import {pathTo,researchGoal} from '../experiments/exile/frontier/learning.js';
import {tree} from '../experiments/exile/frontier/learning-view.js';
import {actionFeedback} from '../experiments/exile/frontier/field-notices.js';
import {milestones} from '../experiments/exile/frontier/annals.js';
import {bind} from '../experiments/exile/hf/roles.js';
import {itinerary} from '../experiments/exile/frontier/roadbook.js';
import {arrivalTick} from '../experiments/exile/frontier/workdays.js';
import {holdRoad,openRoads} from '../experiments/exile/frontier/wayfarers.js';
import {lotQuote} from '../experiments/exile/frontier/economy.js';
import {localPrice,priceBook,rememberedRoutes,recordedBid} from '../experiments/exile/frontier/price-book.js';
import {mapReading,overland} from '../experiments/exile/frontier/overland.js';
import {marketPage,pricePage} from '../experiments/exile/frontier/stall.js';
import {panelStateKey} from '../experiments/exile/frontier/live-panel.js';
import {downlink,receiver} from '../experiments/exile/frontier/stream.js';

const learn=id=>({kind:'research',id}),ledger=learn('ledger');
const at=(p,q)=>Object.assign(p,{x:q.x,z:q.z});
const materials={wood:3,iron:2,rope:1};
const treePage=(w,p)=>tree({w,p,panel:{page:'tech',detail:'ledger'},settings:{get:()=> 'tree'}});
function reject(w,p,a){
  const before=JSON.stringify(w);
  assert.equal(command(w,p.id,a).ok,false);
  assert.equal(JSON.stringify(w),before);
}
test('A dispatch ledger requires Counterweights, spare materials and an operating granary at Greywood',()=>{
  const w=openValley({seed:1,difficulty:'hearth',lived:true}),p=addPlayer(w,'p1'),q=addPlayer(w,'p2');
  const plan=()=>pathTo(w,p,'tech','ledger');
  assert.deepEqual(plan()?.steps,['weaving','rigging','hoist','ledger']);
  assert.deepEqual(plan().total,{grain:3,wool:1,rope:6,wood:7,iron:5,stone:4});
  Object.assign(p.bag,plan().total);
  reject(w,p,ledger);
  for(const id of ['weaving','rigging','hoist'])assert.ok(command(w,p.id,learn(id)).ok);
  assert.equal(plan().ready,false);reject(w,p,ledger);
  assert.match(treePage(w,p),/Build the granary/);
  w.built.granary=1;
  at(p,PLACES.mill);
  assert.equal(researchGoal(w,p,'ledger').point,PLACES.camp);
  reject(w,p,ledger);
  at(p,PLACES.camp);
  p.bag.iron--;reject(w,p,ledger);p.bag.iron++;
  p.tradeSlip={from:'mine',to:'hill',key:'iron',amount:1,sold:0};
  reject(w,p,ledger);delete p.tradeSlip;
  assert.equal(plan().ready,true);
  const ok=command(w,p.id,ledger);
  assert.ok(ok.ok,ok.message);
  assert.match(actionFeedback(ledger,ok,p),/Learned Dispatch ledger · Spent 3 timber · 2 iron · 1 rope/);
  assert.deepEqual([p.bag.wood,p.bag.iron,p.bag.rope],[0,0,0]);
  assert.match(treePage(w,q),/Known throughout the valley/);
  assert.equal(milestones(w)[0].title,'Dispatch ledger learned');
  Object.assign(q.bag,materials);reject(w,q,ledger);
  assert.equal(reopen(snapshot(w)).tech.at(-1),'ledger');
});
test('Earlier valleys never offer, learn or restore the new invention',()=>{
  for(const w of [createWorld(),openValley({seed:9,difficulty:'hearth'})]){
    const p=addPlayer(w,'p1');
    Object.assign(p.bag,materials);w.built.granary=1;w.tech.push('weaving','rigging','hoist');
    assert.equal(pathTo(w,p,'tech','ledger'),null);
    assert.doesNotMatch(treePage(w,p),/Dispatch ledger/);
    reject(w,p,ledger);
    w.tech.push('ledger');assert.throws(()=>restore(JSON.stringify(w)));
  }
});


const advance=(w,end)=>{while(w.tick<end)tick(w);};
function send(w,p,a){
  const r=command(w,p.id,a);
  assert.ok(r.ok,r.message);
}
function ride(w,p,to){
  const until=w.tick+900;
  while(w.tick<until&&siteAt(p)!==to){
    const yaw=bearing(p,itinerary(w,p,to).step);
    const input={yaw,x:Math.sin(yaw),z:-Math.cos(yaw),run:true};
    for(let i=0;i<6&&siteAt(p)!==to;i++)tick(w,{[p.id]:input});
  }
  assert.equal(siteAt(p),to);
}
const sailor=w=>w.carriers.find(c=>c.trade==='sailor');
const trade={layer:'trade',selected:'harbour',good:'salve'};
test('A physical return trade uses Minta’s stale report, then the live bid in the previously unvisited port',()=>{
  let w=openValley({seed:1,difficulty:'hearth',lived:true}),p=addPlayer(w,'p1'),q=addPlayer(w,'p2');
  // Supply the building and invention inputs. Both users start with
  // ordinary purses and stock. All displacements use the road controls.
  Object.assign(p.bag,{grain:3,wool:1,rope:6,wood:12,iron:5,stone:8});
  for(const [material,amount] of [['stone',4],['wood',5]]){
    send(w,p,{kind:'build',id:'granary',rank:0,material,amount});
    advance(w,p.until);
  }
  for(const id of ['weaving','rigging','hoist','ledger'])send(w,p,learn(id));
  for(const rider of [p,q])send(w,rider,{kind:'mount'});
  ride(w,p,'marsh');ride(w,q,'harbour');
  const {depart}=sailor(w).trip,end=arrivalTick(sailor(w).trip);
  advance(w,depart-1);
  assert.equal(sailor(w).trip.dispatch,undefined);
  tick(w);
  const board=localPrice(w,q,'salve');
  assert.deepEqual([board.stock,board.sell],[3,16]);
  assert.equal(sailor(w).trip.dispatch.stock,3);
  for(const seat of [p,q])assert.equal(sailor(forSeat(w,seat.id)).trip.dispatch,undefined);
  w=reopen(snapshot(w));({p1:p,p2:q}=w.players);
  send(w,q,lotQuote(w,q,'harbour','salve','sell',1));
  advance(w,end-1);
  const before=forSeat(w,p.id);
  assert.equal(before.dispatches,undefined);
  assert.equal(mapReading(before,p,trade).quote.unknown,true);
  const old=panelStateKey(before,p,'map',trade);
  tick(w);
  const here=forSeat(w,p.id),away=forSeat(w,q.id);
  assert.deepEqual(Object.keys(here.dispatches),['marsh']);
  assert.deepEqual(Object.keys(away.dispatches),['harbour']);
  assert.notEqual(panelStateKey(here,p,'map',trade),old);
  assert.deepEqual(p.visited,['camp','marsh']);
  assert.equal(localPrice(away,q,'salve').sell,14);
  const seenPrices=new Map(),app={w:here,p:here.players.p1,panel:{},seenPrices};
  const reading=mapReading(here,p,trade,null,seenPrices);
  assert.deepEqual(reading.quote.bids,board.bids);
  assert.equal(reading.quote.stock,3);
  assert.match(marketPage(app),/Dispatch · Long Quay.*Day 1 bid 16 crowns for 1 medicine/i);
  for(const html of [marketPage({...app,panel:{section:'dispatch'}}),pricePage(app),pricePage({...app,panel:trade}),overland(app,reading)])
    assert.match(html,/Minta · Arrived Day 1/);
  assert.equal(seenPrices.size,0);
  const {bill,to,revenue}=reading.load;
  assert.deepEqual([bill.key,bill.price,revenue,to],['salve',12,16,'harbour']);
  assert.deepEqual(rememberedRoutes(here,p,seenPrices),[reading.load]);
  assert.ok(recordedBid(seenPrices,bill,to,revenue,here,p));
  assert.equal(recordedBid(seenPrices,bill,to,revenue,away,q),false);
  // If either reader consults an unvisited stall this throws.
  const blind={...here,market:{marsh:here.market.marsh}};
  assert.deepEqual(mapReading(blind,p,trade),reading);
  const own=new Map([['salve',new Map([['harbour',localPrice(away,q,'salve')]])]]);
  assert.equal(priceBook(here,p,'salve',own).find(q=>q.site==='harbour').sell,14);
  assert.equal(recordedBid(own,bill,to,revenue,here,p),false);
  const from=w.market.marsh,buyer=w.market.harbour;
  const coins=[p.bag.coin,from.coin,buyer.coin],stock=[p.bag.salve,from.salve,buyer.salve];
  send(w,p,{...bill,to,estimate:revenue});
  assert.deepEqual([p.bag.coin,from.coin,buyer.coin],[coins[0]-12,coins[1]+12,coins[2]]);
  assert.deepEqual([p.bag.salve,from.salve,buyer.salve],[stock[0]+1,stock[1]-1,stock[2]]);
  assert.equal(forSeat(w,q.id).players[p.id].tradeSlip,undefined);
  ride(w,p,to);
  assert.match(marketPage({w,p,panel:{}}),/Current bid for 1 · 14 crowns/);
  send(w,p,lotQuote(w,p,to,bill.key,'sell',bill.amount));
  assert.deepEqual([p.bag.coin,from.coin,buyer.coin],[17,coins[1]+12,coins[2]-14]);
  assert.deepEqual([p.bag.salve,from.salve,buyer.salve],[stock[0],stock[1]-1,stock[2]+1]);
  const final=reopen(snapshot(w)).players.p1.tradeSlip;
  assert.deepEqual([final.estimate,final.earned,final.finished],[16,14,1]);
  for(const damage of [{key:'coin'},{arrived:2},{trade:'joiner'},{site:'marsh'},{funded:1},{private:true}]){
    const copy=structuredClone(w);
    Object.assign(copy.dispatches.marsh,damage);
    assert.throws(()=>restore(JSON.stringify(copy)));
  }
});

// Fault injection on a fixed roster. The full host run above covers
// actual job selection. These cases control only the handover and road.
function controlled(arriving=()=>true,learned=true){
  const w=createWorld({seed:1,difficulty:'hearth',full:true,lived:true});
  addPlayer(w,'p1');openRoads(w);
  bind(w,{workshops:true,arriving});
  if(learned){
    w.tech.push('weaving','rigging','hoist','ledger');w.built.granary=1;w.annals=[[1,'ledger',0]];
  }
  return w;
}
test('A halted journey waits across dawn. A refused handover and an empty till post nothing.',()=>{
  const w=controlled(),c=w.carriers[0],until=arrivalTick(c.trip);
  advance(w,c.trip.depart+40);
  const report=structuredClone(c.trip.dispatch);
  holdRoad(w,c,w.tick,true);
  advance(w,w.dayLength+40);
  assert.equal(w.dispatches?.crossing,undefined);
  holdRoad(w,c,w.tick,false);
  const retry=arrivalTick(c.trip);assert.ok(Number.isFinite(retry));
  advance(w,retry-1);
  assert.equal(w.dispatches?.crossing,undefined);
  tick(w);
  assert.deepEqual(w.dispatches.crossing,{...report,day:1,arrived:2,trade:'joiner'});
  const stopped=controlled(()=>false);
  advance(stopped,until);
  assert.ok(stopped.carriers[0].trip.late);
  assert.equal(stopped.dispatches?.crossing,undefined);
  advance(stopped,stopped.carriers[0].trip.late);
  assert.equal(stopped.carriers[0].receipt.handoff,'missed');
  assert.equal(stopped.dispatches?.crossing,undefined);
  const broke=controlled();
  broke.market.camp.coin=0;
  advance(broke,until);
  assert.equal(broke.dispatches?.crossing,undefined);
});

test('A night carries the same reports as walking. A moving seat gets just the local board once.',()=>{
  const w=controlled(),sleep=controlled(),original=controlled(undefined,false);
  send(sleep,sleep.players.p1,{kind:'rest'});
  send(original,original.players.p1,{kind:'rest'});
  advance(w,w.dayLength);
  assert.deepEqual(w.dispatches,sleep.dispatches);
  assert.equal(original.dispatches,undefined);
  assert.ok(original.carriers.every(c=>!c.trip?.dispatch));
  const p=w.players.p1,link=downlink(p.id),apply=receiver();
  const receive=msg=>apply(JSON.parse(JSON.stringify(msg)));
  assert.equal(receive(link.state(w)).dispatches,undefined);
  at(p,PLACES.marsh);
  const first=receive(link.frame(w));
  assert.deepEqual(first.dispatches,{marsh:w.dispatches.marsh});
  assert.equal(link.frame(w).dispatches,undefined);
  assert.deepEqual(receive(link.state(w)).dispatches,first.dispatches);
  at(p,PLACES.hill);
  assert.deepEqual(receive(link.frame(w)).dispatches,{hill:w.dispatches.hill});
  at(p,PLACES.camp);
  assert.equal(receive(link.frame(w)).dispatches,undefined);
  assert.equal(receive(link.state(w)).dispatches,undefined);
});

test('Another traveller buying the last charcoal cannot redirect an unobserved supply bearing',()=>{
  const w=openValley({seed:3,difficulty:'hearth',lived:true}),p=addPlayer(w,'p1'),q=addPlayer(w,'p2');
  assert.ok(command(w,p.id,learn('kiln')).ok);
  Object.assign(p.bag,{stone:3,iron:3});
  at(q,PLACES.crossing);
  const sell=lotQuote(w,q,'crossing','salve','sell',1);
  assert.ok(command(w,q.id,sell).ok);
  const pin='learn-smith',stream=downlink(p.id,forSeat),read=receiver();
  const look=(seenPrices=new Map())=>{
    const v=read(stream.state(w)),actor=v.players[p.id],app={w:v,p:actor,pin,seenPrices};
    const goal=playerGoal(app);
    assert.equal(goal.point,bearingGoal(v,actor,pin,seenPrices).point);
    assert.deepEqual(actor.visited,['camp']);
    const check=mapReading(v,actor,{layer:'trade',good:'coal',metric:'stock'},goal,seenPrices);
    assert.equal(check.values.crossing,seenPrices.size?'1':'?');
    return goal;
  };
  const before=look(),old=localPrice(w,q,'coal');
  assert.equal(old.stock,1);
  assert.ok(command(w,q.id,lotQuote(w,q,'crossing','coal','buy',1)).ok);
  assert.equal(w.market.crossing.coal,0);
  assert.deepEqual(look(),before);
  assert.equal(before.site,'mine');
  assert.match(before.text,/Check the stall · Need 2 charcoal/);
  const seen=new Map([['coal',new Map([['crossing',old]])]]);
  const note=look(seen);
  assert.equal(note.site,'crossing');
  assert.match(note.text,/Noted Day 1 · Need 2 charcoal/);
  const blind={...w,market:{camp:w.market.camp}};
  assert.deepEqual(researchGoal(blind,p,'smith',seen),note);
  p.bag.wood=2;
  assert.match(look().text,/Make .*charcoal/);
  p.bag.wood=0;
  w.market.camp.coal=1;
  assert.ok(look().trade);
});
