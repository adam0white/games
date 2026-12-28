// Controlled incapacity on otherwise ordinary journeys. This exercises the
// public timetable and accounting even if no one falls ill in a live run.
// The separate --bell proof follows real HF choices and one forced delay.
import assert from 'node:assert/strict';
import test from 'node:test';
import { addPlayer, command, createWorld, FULL_REVISION, restore, tick } from '../experiments/exile/frontier/simulation.js';
import { carrierSpot, holdRoad, moveCarriers, plan, schedule, timetable } from '../experiments/exile/frontier/wayfarers.js';
import { blocked, depth } from '../experiments/exile/frontier/valley.js';
import { arrivalTick, arrivalTime, clockAt, doorstep, protectTime } from '../experiments/exile/frontier/workdays.js';
import { scheduled, stops } from '../experiments/exile/frontier/road-stops.js';
import { fieldTimes } from '../experiments/exile/frontier/fieldwork.js';
import { cargoLine, roadTalk } from '../experiments/exile/frontier/road-talk.js';
import { marshBellPanel } from '../experiments/exile/frontier/bell-house.js';
import { bellNews } from '../experiments/exile/frontier/marsh-bell.js';
import { HZ } from '../experiments/exile/frontier/mechanics.js';
import { downlink, receiver } from '../experiments/exile/frontier/stream.js';
import { outlook } from '../experiments/exile/frontier/valley-news.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { bind, stateRevision } from '../experiments/exile/hf/roles.js';
import { bellFork } from './bench-exile-bell.mjs';

const find=(w,trade='joiner')=>w.carriers.find(c=>c.trade===trade);
function stationed(w,c){
  const {x,z}=carrierSpot(w,c);
  Object.assign(w.players.p1,{x,z});
}
function ready(){
  const w=createWorld({seed:87201,difficulty:'hearth'});
  addPlayer(w,'p1');
  return w;
}
function act(w,a){
  const r=command(w,'p1',a);
  assert(r.ok,r.message);
}
function advance(w,at){while(w.tick<at)tick(w);}
function attach(w,arriving){
  const projected=w.version!==FULL_REVISION;
  w.version=FULL_REVISION;
  // Keep the projected test's loaded cargo and destination. Use the full
  // workshop's own departure window when creating an initial fixture.
  if(projected)for(const c of w.carriers){
    const t=c.trip;
    if(!t)continue;
    Object.assign(t,timetable(w,c,t.meters));
    if(t.forage){
      const {at,finish,end}=fieldTimes(t);
      Object.assign(t.forage,{at,finish});t.end=end;
    }
    if(scheduled(t))t.rests=true;
  }
  bind(w,{workshops:true,arriving});
  return w;
}
function reload(w,arriving){
  const raw=JSON.stringify(w),copy=restore(raw);
  assert.equal(JSON.stringify(copy),raw);
  return attach(copy,arriving);
}
function invalid(w,change){
  const copy=structuredClone(w);
  change(copy);
  assert.throws(()=>restore(JSON.stringify(copy)));
}

test('a roadside stop holds the position and the lesson meter until the actual departure',()=>{
  const w=attach(ready(),()=>true),p=w.players.p1,c=find(w,'smith');
  const pauses=stops(c.trip);
  assert.ok(pauses.length>1);
  const {from,until}=pauses[0];
  const at=carrierSpot(w,c,from);
  assert.equal(at.speed,0);
  assert.equal(at.resting,until);
  assert.deepEqual(carrierSpot(w,c,until-1),at);
  const resume=carrierSpot(w,c,until);
  assert.equal(resume.meters,at.meters);
  assert.ok(resume.speed>0&&resume.speed<4);
  assert.equal(carrierSpot(w,c,c.trip.end).meters,c.trip.meters);
  advance(w,from);stationed(w,c);
  act(w,{kind:'road',day:1,id:c.trade,action:'learn'});
  assert.match(schedule(w,c,p).status,/Resting on the road/);
  const copy=reload(w,()=>true);
  const view={...copy,sleeping:[c.trade],workshopWake:{[c.trade]:until}};
  assert.equal(schedule(view,c,p).status,'Sleeping by the road · try around '+clockAt(w,until));
  advance(copy,until-1);
  assert.equal(copy.players.p1.trek.walked,0);
  advance(copy,until+HZ);
  assert.ok(copy.players.p1.trek.walked>0);
  invalid(w,v=>{find(v,'smith').trip.rests=2;});
  invalid(w,v=>{delete find(v,'smith').trip.rests;});
  invalid(w,v=>{find(v,'bowyer').trip.rests=true;});
});

test('breaks on ford routes use dry ground without exceeding a four-metre lesson step',t=>{
  const seeds=[1,11,42,258,87201],stages=['opening'];
  if(process.env.EXILE_FORD_SWEEP==='1'){
    while(seeds.length<45)seeds.push((Math.imul(0x9e3779b9,seeds.length)+0x10203)>>>0);
    stages.push('rain','flood','unfed');
  }
  let seen=0,wet=0,peak=0;
  function checkSpeed(v){
    peak=Math.max(peak,v);
    assert.ok(v<=4);
  }
  for(const stage of stages)for(const seed of seeds){
    const w=createWorld({seed,difficulty:'hearth'});
    if(stage==='rain'||stage==='flood'){
      w.built.bridge=1;
      w.flood=w.naturalFlood=stage==='rain'?.52:.96;
    }
    if(stage==='unfed')for(const c of w.carriers)c.meal=null;
    for(const carrier of w.carriers)for(const site of Object.keys(w.market)){
      const c={...carrier,site,count:0,trip:null};
      for(const {line} of plan(w,c,null,true)){
        const t=c.trip={...line,...timetable(w,c,line.meters)};
        if(!scheduled(t))continue;
        const walking={...c,trip:{...t}};
        t.rests=true;
        const intervals=stops(t),span=t.end-t.depart;
        const moving=span-intervals.reduce((n,s)=>n+s.until-s.from,0);
        let paused=0;
        for(const s of intervals){
          // The original equal-distance scheme can stop in the South ford.
          const even=carrierSpot(w,walking,t.depart+span*(s.from-t.depart-paused)/moving);
          if(depth(w,even.x,even.z)>0)wet++;
          const at=carrierSpot(w,c,s.from);
          assert.equal(at.speed,0);
          assert.equal(depth(w,at.x,at.z),0);
          assert(!blocked(w,at.x,at.z,.48));
          checkSpeed(carrierSpot(w,c,s.from-1).speed);
          assert.equal(carrierSpot(w,c,s.until).meters,at.meters);
          assert.equal(carrierSpot(w,{...c,trip:structuredClone(t)},s.from).meters,at.meters);
          paused+=s.until-s.from;
          seen++;
        }
        checkSpeed(carrierSpot(w,c,t.end-1).speed);
        assert.equal(carrierSpot(w,c,t.end).meters,t.meters);
      }
    }
  }
  assert.ok(seen>3000&&wet>100,'the fixture must include the flooded stops');
  t.diagnostic(seeds.length+' seeds, '+seen+' stops, '+wet+' wet at equal fractions, peak '+peak.toFixed(3)+' m/s');
});

test('a late private sale waits at the door. Reopening preserves the same lot and lesson',()=>{
  const w=attach(ready(),trade=>trade!=='joiner'),c=find(w),p=w.players.p1;
  const until=doorstep(c.trip),shop=w.market.crossing;
  stationed(w,c);
  act(w,{kind:'road',day:1,id:c.trade,action:'learn'});
  while(w.tick<until-1){stationed(w,c);tick(w);}
  const old=panelStateKey(w,p,'outlook');
  const bill=[shop.wood,shop.coin,c.coin,c.count,c.trips];
  const prior=stateRevision(w);
  tick(w);
  assert(stateRevision(w)>prior);
  assert.deepEqual([shop.wood,shop.coin,c.coin,c.count,c.trips],bill);
  const later=arrivalTick(c.trip);
  assert.equal(later,until+4*HZ);
  assert.notEqual(panelStateKey(w,p,'outlook'),old);
  assert.ok(outlook(w,p).some(q=>q.when==='Delayed until '+clockAt(w,later)));
  assert.ok(p.patterns.joiner&&p.trek===null);
  const work=structuredClone(p.patterns.joiner);
  assert.equal(schedule(w,c,p).price,0);
  assert.match(roadTalk({w,p,panel:{trade:'joiner'}}),/handover delayed/);
  assert.equal(command(w,p.id,{kind:'road',day:1,id:c.trade,action:'buy',key:'wood',price:0,left:3}).ok,false);
  invalid(w,v=>{find(v).trip.late++;});
  invalid(w,v=>{delete find(v).trip.late;});
  invalid(w,v=>{v.tick--;v.dayTime--;});
  const accepted=reload(w,()=>true);
  advance(accepted,later-1);
  assert.equal(find(accepted).count,3);
  const held=stateRevision(accepted);
  tick(accepted);
  assert(stateRevision(accepted)>held);
  const delivered=find(accepted);
  assert.equal(delivered.receipt.handoff,'late');
  assert.equal(delivered.receipt.units,3);
  assert.equal(accepted.market.crossing.wood,bill[0]+3);
  assert.equal(accepted.market.crossing.coin,bill[1]-delivered.receipt.earned);
  assert.equal(delivered.coin,bill[2]+delivered.receipt.earned);
  assert.equal(delivered.trips,bill[4]+1);
  assert.deepEqual(accepted.players.p1.patterns.joiner,work);
  const final=reload(accepted,()=>true);
  moveCarriers(final);
  assert.deepEqual(final.market,accepted.market);
  assert.deepEqual(find(final),delivered);

  // The next buyer can spend the last crown while the workshop rests.
  const unfunded=reload(w,()=>true);
  unfunded.market.crossing.coin=0;
  advance(unfunded,later);
  assert.equal(find(unfunded).count,3);
  assert.equal(find(unfunded).coin,bill[2]);
  assert.equal(find(unfunded).receipt.units,0);
  assert.match(cargoLine(find(unfunded)),/without a sale/);
  reload(unfunded,()=>true);
});

test('after a second refusal, private sellers retain their goods and have no wage or lodging charge',()=>{
  const w=attach(ready(),trade=>trade!=='joiner'),c=find(w);
  c.coin=180;c.trips=2;
  const until=doorstep(c.trip);
  advance(w,until-1);
  const {wood,coin}=w.market.crossing;
  advance(w,until+4*HZ);
  assert.deepEqual([c.count,c.coin,c.trips,c.missed],[3,180,3,1]);
  assert.deepEqual([w.market.crossing.wood,w.market.crossing.coin],[wood,coin]);
  assert.deepEqual(c.receipt,{day:1,site:'crossing',key:'wood',units:0,earned:0,handoff:'missed'});
  assert.match(cargoLine(c),/No payment from the stall/);
  reload(w,()=>true);
  invalid(w,v=>{find(v).receipt.earned=1;});
  invalid(w,v=>{find(v).receipt.handoff='collected';});
  invalid(w,v=>{find(v).receipt.lodging=2;});
});

test('a protected commitment prevents a new wait. Rest and live time agree on the two handovers',()=>{
  const refusals=trade=>trade!=='joiner';
  const w=attach(ready(),refusals),c=find(w);
  const until=doorstep(c.trip);
  assert.equal(protectTime(w,'carrier-joiner',{from:until,until:until+2*HZ}),true);
  advance(w,until);
  assert.equal(c.trip,null);
  assert.equal(c.receipt.handoff,'missed');

  const online=attach(ready(),refusals),sleep=reload(online,refusals);
  act(sleep,{kind:'rest'});
  advance(online,online.dayLength);
  assert.equal(sleep.day,2);
  assert.equal(find(sleep).receipt.handoff,'missed');
  assert.deepEqual(find(sleep),find(online));
  assert.deepEqual(sleep.market,online.market);
});

test('a prepaid Bell order is collected exactly once after a failed handover, including during rest',()=>{
  const {signal:w}=bellFork();
  while(w.day<21)act(w,{kind:'rest'});
  const absent=trade=>trade!=='sailor';
  attach(w,absent);
  const c=find(w,'sailor'),p=w.players.p1;
  assert.deepEqual(c.trip.hire,{bell:true,fee:7,price:12});
  const until=doorstep(c.trip),later=until+4*HZ;
  advance(w,until-1);
  invalid(w,v=>{find(v,'sailor').trip.depart+=HZ;});
  const sleeping=reload(w,absent);
  const budget=v=>[v.market.hill.coin,v.market.marsh.coin,v.market.marsh.grain,
    find(v,'sailor').coin,find(v,'sailor').earnings];
  const coins=budget(w);
  const linked=downlink(p.id),read=receiver();
  const before=panelStateKey(w,p,'camp');
  read(linked.state(w));
  tick(w);
  assert.notEqual(panelStateKey(w,p,'camp'),before);
  const v=read(linked.state(w));
  assert.equal(v.marshBell.parcel,undefined);
  assert.equal(find(v,'sailor').trip.late,later);
  assert.match(marshBellPanel({w:v,p:v.players[p.id]}),/At the door/);
  assert.match(bellNews(v).text,/Lambing Hill/);
  const waiting=reload(w,absent);
  advance(waiting,later);
  const receipt=find(waiting,'sailor').receipt;
  assert.equal(receipt.handoff,'collected');
  assert.equal(receipt.earned,7);
  assert.deepEqual(budget(waiting),coins);
  assert.equal(waiting.marshBell.parcel.left,3);
  assert.equal(find(waiting,'sailor').count,0);
  assert.match(bellNews(read(linked.state(waiting))).text,/collected it at the door/);
  const replay=reload(waiting,absent);
  moveCarriers(replay);moveCarriers(replay);
  assert.deepEqual(budget(replay),coins);
  assert.equal(replay.marshBell.parcel.left,3);
  invalid(waiting,q=>{q.marshBell.parcel.left=6;});
  invalid(waiting,q=>{find(q,'sailor').receipt.earned=14;});
  act(sleeping,{kind:'rest'});
  advance(replay,replay.day*replay.dayLength);
  assert.equal(find(sleeping,'sailor').receipt.handoff,'collected');
  assert.deepEqual(sleeping.marshBell,replay.marshBell);
  assert.deepEqual(budget(sleeping),budget(replay));
});

test('A recovering carrier waits out a prior commitment and keeps the same pace and cash through dawn',()=>{
  let w=attach(ready(),()=>true);
  const c=find(w),due=arrivalTick(c.trip),at=c.trip.depart+31;
  stationed(w,c);
  act(w,{kind:'road',day:1,id:c.trade,action:'learn'});
  assert(protectTime(w,'carrier-joiner',{from:due,until:3129}));
  const before=carrierSpot(w,c,at),after=carrierSpot(w,c,at+1);
  advance(w,at);
  holdRoad(w,c,at,true);
  const purse=c.coin,units=c.count,taught=w.players.p1.trek.walked;
  assert.equal(arrivalTime(w,c.trip),undefined);
  advance(w,at+23);
  holdRoad(w,c,w.tick,false);
  assert.equal(c.trip.resume,3131);
  assert.equal(arrivalTick(c.trip),due+3131-at);
  assert.equal(carrierSpot(w,c).meters,before.meters);
  w=reload(w,()=>true);
  advance(w,3132);
  assert.deepEqual(carrierSpot(w,find(w)),after);
  holdRoad(w,find(w),w.tick,true);
  const copy=reload(w,()=>true);
  act(copy,{kind:'rest'});
  advance(w,w.dayLength);
  assert.deepEqual(find(copy),find(w));
  w=reload(w,()=>true);
  const delayed=find(w);
  assert.equal(delayed.coin,purse);
  assert.equal(delayed.count,units);
  assert.equal(w.players.p1.trek.day,2);
  assert.equal(w.players.p1.trek.walked,taught);
  assert.deepEqual(w.players.p1.trek,copy.players.p1.trek);
  assert.equal(carrierSpot(w,delayed).meters,after.meters);
  holdRoad(w,delayed,w.tick,false);
  const finish=arrivalTick(delayed.trip);
  assert(finish>w.tick&&finish<2*w.dayLength);
  invalid(w,q=>find(q).trip.delay-=1);
  invalid(w,q=>find(q).trip.resume=find(q).trip.end);
  advance(w,finish-1);
  assert.equal(delayed.receipt,null);
  tick(w);
  assert.equal(delayed.trips,1);
  assert.equal(delayed.receipt.day,2);
  assert.equal(delayed.count+delayed.receipt.units,units);
  assert.equal(delayed.coin,purse+delayed.receipt.earned);
  reload(w,()=>true);
});

test('A stalled workshop cannot cross a freshly flooded ford or jump to its destination on recovery',()=>{
  const w=attach(ready(),()=>true),c=find(w,'smith'),at=c.trip.depart+137;
  advance(w,at);
  const position=carrierSpot(w,c),due=arrivalTick(c.trip);
  holdRoad(w,c,at,true);
  w.flood=w.naturalFlood=.96;
  advance(w,at+132);
  holdRoad(w,c,w.tick,false);
  assert(c.trip.closed);
  assert.equal(arrivalTime(w,c.trip),undefined);
  assert.match(schedule(w,c,w.players.p1).status,/Road blocked/);
  advance(w,due);
  assert.equal(c.trips,0);
  assert.equal(carrierSpot(w,c).meters,position.meters);
  w.flood=w.naturalFlood=.03;
  advance(w,due+HZ);
  assert(!c.trip.closed);
  assert.equal(carrierSpot(w,c).meters,position.meters);
  assert(arrivalTick(c.trip)>due);
});

test('A prepaid clinic delivery stays booked through dawn, with no new fee, fabricated ETA or duplicate parcel',()=>{
  let {signal:w}=bellFork();
  while(w.day<21)act(w,{kind:'rest'});
  attach(w,()=>true);
  const c=find(w,'sailor'),at=arrivalTick(c.trip)-27;
  advance(w,at);
  holdRoad(w,c,at,true);
  const purse=c.coin,earned=c.earnings;
  act(w,{kind:'rest'});
  w=reload(w,()=>true);
  assert.equal(w.marshBell.rang,21);
  assert.equal(w.marshBell.parcel,undefined);
  assert.match(bellNews(w).text,/Arrival time unknown/);
  const page=marshBellPanel({w,p:w.players.p1});
  assert.match(page,/Journey paused/);
  assert.doesNotMatch(page,/NaN|Infinity|Due at/);
  const courier=find(w,'sailor');
  assert.equal(courier.count,3);
  holdRoad(w,courier,w.tick,false);
  assert.equal(courier.trip.closed,undefined);
  advance(w,arrivalTick(courier.trip));
  assert.equal(courier.receipt.hire.ordered,21);
  assert.equal(courier.receipt.day,22);
  assert.deepEqual([courier.coin,courier.earnings,courier.count],[purse,earned,0]);
  assert.equal(w.marshBell.parcel.day,22);
  assert.equal(w.marshBell.parcel.left,3);
  assert.equal(w.marshBell.parcel.ordered,21);
  const copy=reload(w,()=>true);
  moveCarriers(copy);
  assert.deepEqual(find(copy,'sailor'),courier);
  assert.deepEqual(copy.marshBell,w.marshBell);
  invalid(w,v=>{find(v,'sailor').receipt.hire.ordered=22;});
  invalid(w,v=>{delete v.marshBell.parcel.ordered;});
});

test('A journey due on the dawn boundary gets the next real handover second',()=>{
  const w=attach(ready(),()=>true),c=find(w);
  const wait=w.dayLength-arrivalTick(c.trip);
  advance(w,c.trip.depart+40);
  holdRoad(w,c,w.tick,true);
  advance(w,w.tick+wait);
  holdRoad(w,c,w.tick,false);
  assert.equal(arrivalTick(c.trip),w.dayLength+HZ);
  assert.equal(arrivalTime(w,c.trip),'Day 2 · 08:04');
  const copy=reload(w,()=>true);
  advance(copy,w.dayLength);
  assert(find(copy).trip);
  advance(copy,w.dayLength+HZ);
  assert.equal(find(copy).receipt.day,2);
  reload(copy,()=>true);
});
