import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, addPlayer, command } from '../experiments/exile/frontier/simulation.js';
import { caravanAt, freightQuote, advanceCaravan } from '../experiments/exile/frontier/economy.js';
import { PLACES } from '../experiments/exile/frontier/valley.js';
import { startOffer, driverTalk, wagonOrder, visitEnded } from '../experiments/exile/frontier/driver.js';

function trip(t=.13,full=true){
  const w=createWorld({seed:2,difficulty:'hearth',full});
  const p=addPlayer(w,'p1');
  w.tick=w.dayTime=Math.round(w.dayLength*t);
  w.weather='clear';
  const {x,z}=caravanAt(w);
  Object.assign(p,{x,z});
  p.bag.wool=1;
  const panel={page:'talk',...startOffer(w,p,w.day)};
  return {w,p,panel};
}

test('the driver quotes the whole exchange before taking a load and keeps no deposit on timeout',()=>{
  const app=trip(),{w,p,panel}=app;
  const before=structuredClone(w);
  const text=driverTalk(app);
  assert.match(text,/1 wool/);
  assert.ok(text.includes(PLACES.mill.name));
  assert.ok(text.includes(panel.wagon.price+' crowns'));
  assert.match(text,/on delivery/);
  assert.match(text,/1 in pack/);
  assert.match(text,/Send 1 wool/);
  assert.match(text,/Offer · 20s max/);
  assert.ok(panel.seconds>=12&&panel.seconds<=30);
  assert.ok(wagonOrder(app));
  assert.ok(!visitEnded(app,5));
  assert.ok(visitEnded(app,30));
  assert.ok(!wagonOrder(app));
  assert.deepEqual(w,before);
});

test('a delivery pays once, on arrival, and uses an ordinary freight order',()=>{
  const app=trip(.13,false),{w,p}=app;
  const price=freightQuote(w,p).price,purse=p.bag.coin;
  const order=wagonOrder(app);
  assert.deepEqual(order,{kind:'freight',id:1,method:'ship',key:'wool',price});
  assert.ok(command(w,p.id,order).ok);
  assert.equal(p.bag.wool,0);
  assert.equal(p.bag.coin,purse);
  assert.ok(!wagonOrder(app));
  assert.ok(!command(w,p.id,order).ok);
  w.tick=w.dayTime=Math.round(w.dayLength*.9);
  advanceCaravan(w);
  advanceCaravan(w);
  assert.equal(p.bag.coin,purse+price);
});

test('a changed rate, day or location never silently replaces the agreement',()=>{
  const app=trip(),{w,p}=app;
  w.ensemble={drover:{ready:true}};
  const premium=startOffer(w,p,w.day);
  assert.ok(premium.wagon.extra);
  app.panel={page:'talk',...premium};
  assert.match(driverTalk(app),/checked lashings/);
  assert.ok(!startOffer(w,p,w.day+1));
  w.caravan.consignments.push({id:'p2',price:premium.wagon.price});
  assert.ok(!wagonOrder(app));
  assert.match(visitEnded(app,.05),/changed/);
  w.caravan.consignments=[];
  p.x+=7;
  assert.ok(!wagonOrder(app));
  assert.ok(visitEnded(app,.05));
  p.x-=7;
  w.day++;
  assert.ok(!wagonOrder(app));
});

test('an empty pack, a reserved load and a broke buyer keep the Send button disabled',()=>{
  const app=trip(),{w,p}=app;
  p.bag.wool=0;
  assert.match(driverTalk(app),/0 in pack/);
  assert.ok(!wagonOrder(app));
  p.bag.wool=1;
  p.tradeSlip={key:'wool',amount:1,sold:0,to:'mill'};
  assert.match(driverTalk(app),/reserved/);
  assert.ok(!wagonOrder(app));
  p.bag.wool++;
  assert.ok(wagonOrder(app));
  w.market.mill.coin=0;
  assert.match(driverTalk(app),/can’t pay/);
  assert.ok(!wagonOrder(app));
});

test('a stranded driver waits, offers a rope recipe and cannot take a load instead',()=>{
  const app=trip(.48),{w,p}=app;
  w.weather='storm';
  const {x,z}=caravanAt(w);
  Object.assign(p,{x,z});
  w.tech.push('weaving');
  p.bag.wool=4;p.bag.grain=9;p.bag.rope=0;
  app.panel={page:'talk',...startOffer(w,p,w.day)};
  assert.match(driverTalk(app),/Make 3 rope/);
  assert.ok(!wagonOrder(app));
  assert.ok(!visitEnded(app,120));
  p.bag.rope=1;
  assert.deepEqual(wagonOrder(app),{kind:'freight',id:1,method:'rig'});
  w.caravan.rigged=true;
  assert.ok(!wagonOrder(app));
});

test('planned stops and story conversations have no reading deadline',()=>{
  const app=trip(.5);
  assert.equal(caravanAt(app.w).speed,0);
  assert.ok(!app.panel.seconds);
  assert.ok(!visitEnded(app,300));
  app.panel={page:'talk',npc:'mara'};
  assert.ok(!visitEnded(app,300));
});
