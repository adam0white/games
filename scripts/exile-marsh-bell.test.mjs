import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorld, addPlayer, command, tick, restore } from '../experiments/exile/frontier/simulation.js';
import { blocked, depth, distance, geography, WORKERS, PLACES } from '../experiments/exile/frontier/valley.js';
import { HZ } from '../experiments/exile/frontier/mechanics.js';
import { bellNews, bellAppearance, ringBell, drawBell } from '../experiments/exile/frontier/marsh-bell.js';
import { marshBellPanel } from '../experiments/exile/frontier/bell-house.js';
import { departureTick, clockAt } from '../experiments/exile/frontier/workdays.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { person } from '../experiments/exile/frontier/story/people.js';
import { outlook } from '../experiments/exile/frontier/valley-news.js';
import { fieldSpot } from '../experiments/exile/frontier/village-fields.js';
import { mealRequests, provisions } from '../experiments/exile/frontier/relief-trade.js';
import { response, lotQuote } from '../experiments/exile/frontier/economy.js';
import { merchantRoutes } from '../experiments/exile/frontier/price-book.js';
import { roadTalk } from '../experiments/exile/frontier/road-talk.js';
import { carrierSpot } from '../experiments/exile/frontier/wayfarers.js';
import { pathTo } from '../experiments/exile/frontier/learning.js';
import { downlink, receiver } from '../experiments/exile/frontier/stream.js';
import { prop } from '../experiments/exile/frontier/art/places.js';
import { animate, dispose } from '../experiments/exile/frontier/art/rig.js';
import { foundation, bellFork, followBell, bellJourney, materials } from './bench-exile-bell.mjs';

const turn=(day,phase)=>({kind:'marshBell',day,phase});
const panel=w=>marshBellPanel({w,p:w.players.p1});
const jori=w=>w.carriers.find(c=>c.trade==='sailor');
const ren=WORKERS.find(person=>person.id==='ren');
function reload(w){
  const raw=JSON.stringify(w),next=restore(raw);
  assert.equal(JSON.stringify(next),raw);
  return next;
}
function refuse(w,mutation){
  const q=structuredClone(w);
  mutation(q);
  assert.throws(()=>restore(JSON.stringify(q)));
}
function act(w,action,id='p1'){
  const r=command(w,id,action);
  assert(r.ok,r.message);
}
function rejected(w,id,action){
  const once=JSON.stringify(w),r=command(w,id,action);
  assert(!r.ok);
  assert.equal(JSON.stringify(w),once);
  return r.message;
}
function wait(w){
  while(w.players.p1.until>w.tick)tick(w);
}
function advance(w,day){
  while(w.day<day)act(w,{kind:'rest'});
  assert.equal(w.day,day);
  return w;
}
function arrival(w){
  const c=jori(w),t=c.trip;
  while(w.tick<Math.ceil(t.end/HZ)*HZ-1)tick(w);
  return c;
}

test('One clinic and two research paths. Older worlds can start whenever they have the means.',()=>{
  const w=createWorld({seed:87201,difficulty:'hearth'}),p=addPlayer(w,'p1');
  assert.equal(panel(w),'');assert.equal(bellNews(w),null);assert.equal(bellAppearance(w),undefined);
  assert.equal(reload(w).marshBell,undefined);
  const path=pathTo(w,p,'tech','bellfounding');
  assert.deepEqual(path.steps,['kiln','smith','steel','bellfounding']);
  assert.deepEqual(path.total,{wood:4,stone:5,coal:9,iron:13,glass:3});
  Object.assign(p.bag,materials);
  rejected(w,p.id,{kind:'research',id:'bellfounding'});
  for(const id of path.steps)act(w,{kind:'research',id});
  assert.match(panel(w),/clinic first/);
  rejected(w,p.id,turn(1,0));
  const marsh=foundation();
  assert.deepEqual(marsh.tech,['garden','medicine','kiln','smith','steel','bellfounding']);
  assert.equal(marsh.built.clinic,1);
  assert.match(panel(marsh),/Raise the frame/);
  const peer=addPlayer(marsh,'p2');
  Object.assign(peer.bag,materials);
  assert.match(rejected(marsh,'p2',turn(1,0)),/Visit Reed Marsh/);
  assert.match(panel({...marsh,players:{p1:peer}}),/road-marsh/);
  const a=marsh.players.p1;
  a.bag.wood--;
  assert.match(rejected(marsh,a.id,turn(1,0)),/timber/);
  a.bag.wood++;
  rejected(marsh,a.id,turn(1,1));
  rejected(marsh,a.id,turn(2,0));
  rejected(marsh,a.id,{kind:'marshBell',day:1});
  rejected(marsh,a.id,{kind:'marshBell',day:1,phase:'0'});
  reload(marsh);
});

test('Two travellers cannot fund the same stage or rush a second day. Anyone can finish later.',()=>{
  const w=foundation(),p=w.players.p1,peer=addPlayer(w,'p2');
  Object.assign(peer,{x:p.x,z:p.z});
  Object.assign(peer.bag,materials);
  const remote=downlink(peer.id),read=receiver();
  read(remote.state(w));
  act(w,turn(1,0));
  assert.equal(p.bag.wood,0);assert.equal(p.bag.stone,0);
  rejected(w,'p2',turn(1,0));
  assert.match(rejected(w,'p2',turn(1,1)),/tomorrow/);
  assert.deepEqual(read(remote.state(w)).marshBell,{phase:1,day:1});
  assert.match(panel(w),/Next day/);
  const state=reload(w);
  wait(state);
  while(state.day<5){
    act(state,{kind:'rest'});act(state,{kind:'rest'},'p2');
  }
  assert.deepEqual(state.marshBell,{phase:1,day:1});
  rejected(state,'p2',turn(1,1));
  act(state,turn(5,1),'p2');
  assert.equal(state.players.p2.bag.iron,materials.iron-5);
  assert.equal(state.players.p2.bag.coal,materials.coal-3);
  assert.equal(state.players.p1.bag.iron,5);
  while(state.players.p2.until>state.tick)tick(state);
  act(state,{kind:'rest'});act(state,{kind:'rest'},'p2');
  act(state,turn(6,2));
  assert.deepEqual(state.marshBell,{phase:3,day:6});
  assert.equal(state.players.p1.bag.wool,0);assert.equal(state.players.p1.bag.rope,0);
  assert.equal(state.bellAt,-1);
  rejected(state,'p2',turn(6,3));
  assert.match(bellNews(state).text,/ready/);
  reload(state);
  for(const edit of [
    q=>q.marshBell=null,q=>q.marshBell.phase=4,q=>q.marshBell.day=2,
    q=>q.marshBell.rang=6,q=>q.marshBell.by='p1',q=>q.built.clinic=0,
    q=>q.tech=q.tech.filter(k=>k!=='bellfounding'),
  ])refuse(state,edit);
});

test('Clinic news waits for full workshops to decide. Camp and News refresh at booking or expiry.',()=>{
  const w=createWorld({seed:87201,difficulty:'hearth',full:true}),p=addPlayer(w,'p1');
  w.day=7;w.tech=['bellfounding'];w.built.clinic=1;w.postTraffic={};
  w.marshBell={phase:3,day:3,rang:w.day};
  for(const c of w.carriers)Object.assign(c,{site:'marsh',trip:null,count:0});
  const c=jori(w);
  c.site='hill';
  const depart=departureTick(w,c);
  const at=tick=>{w.tick=tick;w.dayTime=tick%w.dayLength;};
  const keys=()=>['camp','outlook'].map(page=>panelStateKey(w,p,page));
  at(depart-1);
  const pending=keys();
  assert.match(panel(w),/No one has taken the order yet/);
  assert.doesNotMatch(bellNews(w).title,/No answer/);
  const peer=addPlayer(w,'p2');
  peer.story.generation=2;
  const healer=person(peer.story,'ren').name;
  assert.notEqual(healer,'Ren');
  const report=q=>outlook(w,q).find(n=>n.title==='The Marsh Bell rang').text;
  assert(report(peer).includes(healer+' asked'));
  assert.match(report(p),/Ren asked/);
  assert.doesNotMatch(marshBellPanel({w,p:peer}),/\bRen\b/);
  at(depart);
  assert.match(bellNews(w).title,/No answer/);
  keys().forEach((key,i)=>assert.notEqual(key,pending[i]));
  at(depart-1);
  const end=depart+41*HZ+1;
  Object.assign(c,{from:'hill',key:'grain',count:3,trip:{depart,end,to:'marsh',hire:{bell:true,price:12,fee:7}}});
  const due=clockAt(w,depart+42*HZ);
  assert.notEqual(due,clockAt(w,end));
  assert.match(bellNews(w).text,/Jori took the order/);
  assert(panel(w).includes('3 barley from '+PLACES.hill.name+' due at '+due));
  assert(panel(w).includes('Due at '+due));
  assert.doesNotMatch(panel(w),/On the road|No answer/);
  keys().forEach((key,i)=>assert.notEqual(key,pending[i]));
  // Ren can order again after serving the last portion at dawn.
  w.marshBell.fed={key:'fish',day:w.day};
  assert.match(bellNews(w).text,/Ren served trout.*Jori took the order/);
  assert(report(peer).includes(healer+' served trout'));
  assert.doesNotMatch(marshBellPanel({w,p:peer}),/\bRen\b/);
});

test('A request can go unanswered. Jori takes a real paid load the next day. Nothing goes on sale.',()=>{
  const {quiet,signal:w}=bellFork();
  advance(quiet,20);advance(w,20);
  assert.deepEqual(w.market,quiet.market);
  assert.equal(w.marshBell.rang,20);
  assert(!mealRequests(w).includes('marsh'));
  assert(mealRequests(w,true).includes('marsh'));
  assert(!w.residents.ren.field);
  assert.match(bellNews(w).title,/No answer/);
  assert.equal(w.marshBell.parcel,undefined);
  advance(quiet,21);advance(w,21);
  const c=jori(w),p=w.players.p1;
  assert.deepEqual([c.from,c.trip.to,c.key,c.count,c.trip.hire],['hill','marsh','grain',3,{price:12,fee:7,bell:true}]);
  assert.equal(quiet.market.hill.grain-w.market.hill.grain,3);
  assert.equal(quiet.market.marsh.coin-w.market.marsh.coin,19);
  assert.equal(w.carriers.filter(q=>q.trip?.hire?.bell).length,1);
  assert(!mealRequests(w,true).includes('marsh'));
  assert.match(panel(w),/12 crowns/);assert.match(panel(w),/7 to Jori/);
  assert(panel(w).includes(PLACES.hill.name));
  assert.match(bellNews(w).text,/Jori/);
  assert.equal(bellAppearance(w).flag,'high');
  const linked=downlink(p.id),read=receiver();
  assert(jori(read(linked.state(w))).trip.hire.bell);
  const loaded=reload(w);
  for(const edit of [
    q=>delete q.marshBell,q=>delete q.marshBell.rang,q=>jori(q).trip.hire.bell=1,
    q=>delete jori(q).trip.hire.bell,q=>jori(q).trip.hire.price=90,
    q=>jori(q).trip.hire.fee=8,q=>q.consumption.marsh.food=null,
  ])refuse(w,edit);
  const passenger=loaded.players.p1;
  const at=carrierSpot(loaded,jori(loaded));
  passenger.x=at.x;passenger.z=at.z;
  const talk=roadTalk({w:loaded,p:passenger,panel:{topic:'goods',trade:'sailor'}});
  assert.match(talk,/Marsh Bell/);assert.doesNotMatch(talk,/Buy 1/);
  assert.match(rejected(loaded,'p1',{kind:'road',action:'buy',id:'sailor',day:21,key:'grain',left:3,price:1}),/already paid/);
  assert.equal(lotQuote(w,p,'marsh','grain','buy',1),null);
  const carrier=arrival(w),before=w.market.marsh.coin,purse=carrier.coin;
  assert.equal(w.dayTime+1,168*HZ);
  assert.equal(w.marshBell.parcel,undefined);
  tick(w);
  assert.equal(w.market.marsh.coin,before);assert.equal(carrier.coin,purse);
  assert.equal(carrier.count,0);
  assert.deepEqual(w.marshBell.parcel,{day:21,trade:'sailor',from:'hill',key:'grain',units:3,price:12,fee:7,left:3});
  assert.equal(w.market.marsh.grain,0);
  assert.equal(lotQuote(w,p,'marsh','grain','buy',1),null);
  assert.equal(bellAppearance(w).flag,'low');
  assert.match(bellNews(w).text,/brought 3 barley/);
  const peer=read(linked.state(w));
  assert.deepEqual(peer.marshBell,w.marshBell);
  assert.match(panel(peer),/reserve · 3/);
  assert.equal(drawBell(w),undefined);
  reload(w);
  for(const edit of [
    q=>delete q.marshBell.parcel,q=>q.marshBell.parcel.left=2,q=>q.marshBell.parcel.price=11,
    q=>q.marshBell.parcel.trade='tailor',q=>q.marshBell.parcel.from='marsh',q=>q.marshBell.parcel.key='fish',
    q=>q.marshBell.parcel.fee=9,q=>q.marshBell.parcel.units=4,q=>q.marshBell.parcel.left=4,
    q=>delete jori(q).receipt.hire.bell,q=>delete jori(q).receipt.hire,
  ])refuse(w,edit);
});

test('Ordinary food comes first. Ren serves three breakfasts from one delivery, including day 22.',()=>{
  const {quiet,signal:w}=bellFork();
  advance(quiet,22);advance(w,22);
  assert.equal(quiet.consumption.marsh.food,null);assert(quiet.residents.ren.field);
  assert.equal(w.consumption.marsh.food,'grain');assert(!w.residents.ren.field);
  assert.deepEqual(w.marshBell.fed,{day:22,key:'grain'});
  assert.match(response(w,w.players.p1,'ren').word,/barley/);
  assert.match(bellNews(w).title,/Breakfast/);
  assert.equal(drawBell(w),undefined);
  assert.equal(w.marshBell.parcel.left,2);
  assert.match(panel(w),/Day 22/);
  reload(w);
  for(const edit of [
    q=>q.marshBell.parcel.left=1,q=>q.marshBell.parcel.left=-1,q=>q.marshBell.fed.day=21,
    q=>q.marshBell.fed.key='bread',q=>delete q.marshBell.fed,q=>q.marshBell.rang=22,
  ])refuse(w,edit);
  advance(w,23);assert.equal(w.marshBell.parcel.left,1);
  advance(w,24);assert.equal(w.consumption.marsh.food,'meal');assert.equal(w.marshBell.parcel.left,1);
  advance(w,25);assert.equal(w.marshBell.fed.day,25);assert.equal(w.marshBell.parcel.left,0);
  assert.equal(drawBell(w),undefined);
  reload(w);
});

test('Without the signal the new clinic does not cut Ren off from the fields.',()=>{
  const w=advance(bellFork().quiet,22),r=w.residents.ren,f=r.field;
  assert(Number.isInteger(f.via));
  const node=geography(w.seed).nodes[f.node];
  const rested=advance(reload(w),23);
  refuse(w,q=>q.residents.ren.field.via=7);
  refuse(w,q=>delete q.residents.ren.field.via);
  let previous=ren;
  while(w.tick<f.end){
    const spot=fieldSpot(w,ren,f);
    assert(!blocked(w,spot.x,spot.z,.4));
    assert(depth(w,spot.x,spot.z)<=.35);
    assert(distance(spot,previous)<=2/HZ+.001);
    if(w.tick===f.at)assert(Math.abs(distance(spot,node)-1)<1e-6);
    if(w.tick===f.finish)reload(w);
    previous=spot;tick(w);
  }
  assert.equal(r.harvest.stored,2);
  assert.equal(w.market.marsh.grain,2);
  while(w.day===22)tick(w);
  for(const key of ['market','carriers','residents','regrow','consumption','marshBell'])assert.deepEqual(w[key],rested[key]);
  reload(w);
});

test('An advance shipment protects the till. Empty sellers and unfunded buyers keep their stock.',()=>{
  const w=advance(bellFork().signal,20);
  delete w.marshBell.rang;
  const m=w.market.marsh,s=w.market.hill;
  m.coin=24;
  ringBell(w);
  assert.equal(w.marshBell.rang,undefined);
  m.coin=100;
  ringBell(w);
  assert.equal(w.marshBell.rang,20);
  Object.assign(s,{grain:14,bread:0,meal:0,fish:0});
  const expected=provisions(w,'hill','marsh',3);
  assert(expected?.bell);assert.equal(expected.units,3);
  m.coin=24+expected.spent+expected.fee;
  assert.deepEqual(provisions(w,'hill','marsh',3),expected);
  assert.equal(provisions(w,'hill','marsh',2),null);
  m.coin--;
  assert.equal(provisions(w,'hill','marsh',3),null);
  m.coin=24;
  assert.equal(provisions(w,'hill','marsh',3),null);
  m.coin=100;s.grain=6;
  const before=JSON.stringify(w);
  assert.equal(provisions(w,'hill','marsh',3),null);
  assert.equal(JSON.stringify(w),before);
});

test('A protected load never appears as a competing seller on a route quote.',()=>{
  const w=advance(bellFork().signal,21),p=w.players.p1;
  Object.assign(p,{x:PLACES.mill.x,z:PLACES.mill.z});
  w.market.mill.grain=40;
  const offers=()=>merchantRoutes(w,p,'grain',30).find(q=>q.to==='marsh');
  const quote=offers();
  assert(quote);
  assert.equal(quote.incoming,0);
  delete jori(w).trip.hire.bell;
  assert.equal(offers().incoming,3);
});

test('Three physical stages and a damped swing respect reduced motion.',()=>{
  const w=bellFork().signal;
  const meshes=[];
  try{
    for(const phase of [0,1,2,3]){
      const bell=phase?{phase,flag:'high',ringing:phase===3}:null;
      const g=prop('clinic',{rank:1,site:'marsh',seed:'marsh-7',bell});
      meshes.push(g);
      for(const child of g.children)assert(child.geometry.attributes.position.array.every(Number.isFinite));
    }
    const count=g=>g.children.reduce((n,c)=>n+c.geometry.attributes.position.count,0);
    for(let i=1;i<meshes.length;i++)assert(count(meshes[i])>count(meshes[i-1]));
    const top=meshes[3],body=top.getObjectByName('clinic · bell'),tongue=top.getObjectByName('clinic · clapper');
    animate(top,{time:1,bellTime:.25});
    assert(Math.abs(body.rotation.x)>.3);assert.notEqual(body.rotation.x,tongue.rotation.x);
    animate(top,{time:1,bellTime:.25,reduced:true});assert.equal(body.rotation.x,0);
    animate(top,{time:9,bellTime:9});assert(Math.abs(tongue.rotation.x)===0);
    assert.equal(bellAppearance(w).flag,'furled');
  }finally{
    for(const m of meshes)dispose(m);
  }
});

test('Thirty-two dawns match between unanimous rest and the 20 Hz world, cash and parcels reconciled.',()=>{
  const {signal}=bellFork();
  const rested=followBell(reload(signal),32,'rest');
  const exact=followBell(signal,32,'ticks');
  assert.deepEqual(exact,rested);
  assert(exact.orders>=1&&exact.used>=3);
  assert.equal(exact.opening+exact.net,exact.closing);
  assert.equal(exact.units-exact.used,exact.remaining);
});

test('A new traveller can earn and build the bell without grants or combat.',()=>{
  const r=bellJourney();
  assert.equal(r.day,3);
  assert.equal(r.start+r.sold-r.bought-r.fare,r.closing);
  assert(r.closing>0);
  assert.equal(r.actions.kills,0);
  assert.equal(r.actions.build,4);
  assert(r.actions.harvest>0&&r.actions.craft>0&&r.actions.trade>0);
});
