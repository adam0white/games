import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, addPlayer, command } from '../experiments/exile/frontier/simulation.js';
import { caravanAt } from '../experiments/exile/frontier/economy.js';
import { startOffer, driverTalk, wagonOrder } from '../experiments/exile/frontier/driver.js';
import { carrierSpot, schedule } from '../experiments/exile/frontier/wayfarers.js';
import { roadTalk } from '../experiments/exile/frontier/road-talk.js';
import { marshBellPanel } from '../experiments/exile/frontier/bell-house.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { PLACES } from '../experiments/exile/frontier/valley.js';

function traveller(seed){
  const w=createWorld({seed,difficulty:'hearth'}),p=addPlayer(w,'p1');
  const seenPrices=new Map();
  for(const key of ['wood','stone','wool','rope'])seenPrices.set(key,
    new Map(['hill','fort'].map(site=>[site,{site,day:1,buy:10,sell:5}])));
  return {w,p,seenPrices};
}
const grade=/\b(Bad|Good|Best)\b/;

test('The wagon pays for one item on arrival. A rescue rope has no sale price',()=>{
  const app=traveller(2),{w,p}=app;
  function hail(t,weather){
    w.tick=w.dayTime=Math.round(w.dayLength*t);w.weather=weather;
    const {x,z}=caravanAt(w);
    Object.assign(p,{x,z});
    app.panel=startOffer(w,p,w.day);
  }
  hail(.13,'clear');
  const {price}=app.panel.wagon,purse=p.bag.coin,stock=w.market.mill.coin;
  const terms=driverTalk(app);
  w.market.mill.wool++;
  assert.equal(driverTalk(app),terms);
  assert.match(driverTalk(app),/Best · My estimate 10 crowns/);
  assert.ok(driverTalk(app).includes(price+' crowns on delivery'));
  w.market.mill.coin=price-1;
  assert.doesNotMatch(driverTalk(app),grade);
  assert.equal(wagonOrder(app),null);
  w.market.mill.coin=stock;
  hail(.66,'storm');p.bag.rope=1;
  assert.match(driverTalk(app),/My estimate 10 crowns · 14 XP/);
  assert.doesNotMatch(driverTalk(app),grade);
  assert.ok(command(w,p.id,wagonOrder(app)).ok);
  assert.deepEqual([p.bag.rope,p.bag.coin,p.xp],[0,purse,14]);
});

test('A workshop sells one unit from its pack. A lesson or prepaid load gets no grade',()=>{
  const app=traveller(1),{w,p}=app,c=w.carriers.find(q=>q.trade==='joiner');
  const {x,z}=carrierSpot(w,c);
  Object.assign(p,{x,z});
  app.panel={trade:c.trade,topic:'goods'};
  const {price}=schedule(w,c,p);
  assert.equal(c.count,3);
  assert.match(roadTalk(app),/Buy 1 timber · 7 crowns.*Best · My estimate 10 crowns/);
  p.bag.coin=price-1;
  assert.doesNotMatch(roadTalk(app),grade);
  assert.match(roadTalk(app),/disabled.*Buy 1 timber/);
  p.bag.coin=price;
  const order={kind:'road',id:c.trade,day:w.day,action:'buy',price,key:c.key,left:c.count,sales:c.sales};
  assert.ok(command(w,p.id,order).ok);
  assert.deepEqual([p.bag.wood,p.bag.coin,p.xp,c.count],[5,0,1,2]);
  assert.ok(!command(w,p.id,order).ok);
  app.panel.topic='learn';
  assert.doesNotMatch(roadTalk(app),/My estimate|Buy 1/);
  app.panel.topic='goods';
  c.trip.hire={price:12,fee:6,bell:true};
  assert.doesNotMatch(roadTalk(app),/My estimate|Buy 1/);
  assert.match(roadTalk(app),/12 crowns for the food and 6 crowns for delivery/);
});

test('The Marsh Bell values each entire contribution and leaves the stall ledger alone',()=>{
  const app=traveller(1),{w,p}=app;
  w.tech.push('bellfounding');w.built.clinic=1;
  const {x,z}=PLACES.marsh;
  Object.assign(p,{x,z});Object.assign(p.bag,{wood:6,stone:3});
  p.tradeSlip={key:'wood',amount:1,sold:0,to:'hill'};
  const page=marshBellPanel(app);
  assert.match(page,/Timber.*My estimate 60 crowns.*Tracking for your load will stop/);
  assert.match(page,/Stone.*My estimate 30 crowns/);
  assert.doesNotMatch(page,grade);
  const key=panelStateKey(w,p,'camp');
  w.market.marsh.wood++;
  assert.notEqual(panelStateKey(w,p,'camp'),key);
  delete p.tradeSlip;
  const before=structuredClone(w.market);
  assert.ok(command(w,p.id,{kind:'marshBell',phase:0,day:w.day}).ok);
  assert.deepEqual([p.bag.wood,p.bag.stone,p.xp],[0,0,16]);
  assert.deepEqual(w.market,before);
});
