// Run one batch under lab/scripts/suite-lock.ts. The clocks below are real
// game ticks and real HF runs. No player profiles or imported saves.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';
import { gzipSync } from 'node:zlib';
import { addPlayer, command, createWorld, restore, tick } from '../experiments/exile/frontier/simulation.js';
import { bearing, stationPoint, distance, siteAt, PLACES } from '../experiments/exile/frontier/valley.js';
import { plan } from '../experiments/exile/frontier/interior.js';
import { caravanAt, freightQuote, lotQuote, restockQuote } from '../experiments/exile/frontier/economy.js';
import { portLedger } from '../experiments/exile/frontier/coast.js';
import { ISLANDS } from '../experiments/exile/frontier/tidewater.js';
import { onDuty, watch, urgent, wakeAt } from '../experiments/exile/frontier/attendance.js';
import { attach, checkpoint, prime } from '../experiments/exile/hf/kernel.js';
import { ensemble } from '../experiments/exile/hf/ensemble.js';
import { inspect } from '../experiments/exile/hf/engine.js';
import { openValley, forSeat, snapshot, reopen } from '../experiments/exile/hf/host.js';
import { host } from '../experiments/exile/hf/roles.js';
import { itinerary } from '../experiments/exile/frontier/roadbook.js';
import { clockAt, hourTicks } from '../experiments/exile/frontier/workdays.js';
import { wagonReport } from '../experiments/exile/frontier/market-traffic.js';
import { shifts } from '../experiments/exile/frontier/shifts.js';
import { marketPage } from '../experiments/exile/frontier/stall.js';
import { happenings } from '../experiments/exile/frontier/valley-news.js';
import { conversation } from '../experiments/exile/frontier/story/treaty.js';
import { context, interactions } from '../experiments/exile/frontier/life.js';
import { bellBooking, bellNews, meals } from '../experiments/exile/frontier/marsh-bell.js';
import { marshBellPanel } from '../experiments/exile/frontier/bell-house.js';
import { goods } from '../experiments/exile/frontier/progress.js';
import { HZ } from '../experiments/exile/frontier/mechanics.js';
import { buildClinic } from './bench-exile-bell.mjs';

const {values}=parseArgs({options:{
  bell:{type:'boolean'},vote:{type:'boolean'},hill:{type:'boolean'},proof:{type:'boolean'},days:{type:'string'},seats:{type:'string'},
  seed:{type:'string'},difficulty:{type:'string'},
}});
const output=x=>console.log(JSON.stringify(x));
const place=(p,{x,z})=>Object.assign(p,{x,z});
function advance(w,to){
  assert(to>=w.tick);
  while(w.tick<to)tick(w);
}
function accept(w,p,input){
  const reply=command(w,p.id,input);
  assert(reply.ok,input.kind+' · '+reply.message);
}
function room(w,old){
  const actors=ensemble(w,old?.actors),stats={total:0,peak:0,over50:0};
  attach(w,old?.people,{onCommit(world,t){
    const start=performance.now();
    actors.commit(world,t);
    const cost=performance.now()-start;
    stats.total+=cost;stats.peak=Math.max(stats.peak,cost);stats.over50+=Number(cost>50);
  }});
  return {w,actors,stats};
}
function start(difficulty,seats=1,seed=1){
  const w=createWorld({difficulty,seed,full:true});
  for(let n=1;n<=seats;n++)addPlayer(w,'p'+n);
  return room(w);
}
function copy({w,actors}){
  const image=JSON.parse(JSON.stringify({people:checkpoint(w),actors:actors.checkpoint()}));
  return room(restore(JSON.stringify(w)),image);
}
function body(actors,id){
  let state;
  actors.checkpoint(run=>{
    const q=inspect(run,{perspective:{kind:'host'},people:[id],select:['body']});
    if(q.ok)state=q.value.people[0].parts[0].value.state;
    return 0;
  });
  assert(state);return state;
}

// The HF site describes this fork. Use a new solo host, the original
// equipment, ordinary sprint inputs, the visible stall quotes and a real
// checkpoint. No grants, teleports, field edits or compressed clock.
function hill(){
  const seed=258,w=openValley({seed,difficulty:'hearth'}),p=addPlayer(w,'p1');
  assert(prime(w));
  const path=itinerary(w,p,'hill');
  for(const q of path.points.slice(1)){
    while(siteAt(p)!=='hill'&&distance(p,q)>1){
      assert(w.tick<250,'The opening road no longer gets here before breakfast.');
      const d=distance(p,q);
      tick(w,{p1:{x:(q.x-p.x)/d,z:(q.z-p.z)/d,sprint:d>3&&p.stamina>10}});
    }
  }
  assert.equal(siteAt(p),'hill');
  const place=PLACES.hill.name,arrival=clockAt(w,w.tick);
  function trade(world,key,side){
    const v=forSeat(world,p.id),q=lotQuote(v,v.players.p1,'hill',key,side,1);
    assert(q,'No quote for '+key);
    accept(world,world.players.p1,q);
    return q.price;
  }
  assert.equal(p.bag.coin,15);
  assert.equal(trade(w,'salve','sell'),22);
  assert.equal(p.bag.coin,37);
  const copy=snapshot(w),due=onDuty(w,'dena').until;
  assert.equal(due,onDuty(w,'lev').until);
  assert.equal(clockAt(w,due),'10:01');
  function read(world){
    const v=forSeat(world,p.id),profile=v.players[p.id];
    const view={w:v,p:profile,panel:{page:'market'}};
    const {grain,wool,rope,bread}=v.market.hill;
    const report=shifts(v,'hill');
    const html=marketPage(view);
    const news=happenings(v,profile).find(q=>q.title==='At '+place);
    return {stock:[grain,wool,rope,bread],html,news,report,oda:v.postTraffic.oda,rows:v.ensemble};
  }
  for(const bought of [4,5,7]){
    const world=reopen(copy);
    const lot=bought<=5&&lotQuote(world,world.players[p.id],'hill','grain','buy',bought);
    let paid=0;
    for(let n=0;n<bought;n++)paid+=trade(world,'grain','buy');
    if(bought<=5)assert.equal(paid,lot.price,'The single lot and unit quotes differ.');
    assert.equal(paid,4*bought-1);
    advance(world,250);
    const before=read(world);
    assert.equal(before.oda.action,'eat');
    assert.equal(before.oda.drew,undefined);
    assert.deepEqual(before.stock,[15-bought,12,4,3]);
    tick(world);
    assert.equal(clockAt(world,world.tick),'09:00');
    const earlier=read(world);
    assert.equal(earlier.oda.drew,'grain');
    assert.match(earlier.html,/Oda took 1 barley/);
    assert.deepEqual(earlier.stock,[14-bought,12,4,3]);
    if(bought===5){
      assert.equal(earlier.report.missing,'grain');
      assert.match(earlier.html,/Dena and Lev need 1 more barley/);
      const other=reopen(snapshot(world));
      const v=forSeat(other,p.id),seller=v.players[p.id];
      const q=restockQuote(v,seller,'hill'),returned=q.price;
      assert.deepEqual(q,{...lotQuote(v,seller,'hill','grain','sell',1),shift:due});
      assert.match(earlier.html,/Sell 1 barley for/);
      accept(other,other.players[p.id],q);
      assert(!command(other,p.id,q).ok);
      assert(!read(other).report.warning);
      advance(other,due);
      const after=read(other);
      assert.deepEqual(after.stock,[6,11,7,5]);
      output({case:'hill',seed,place,arrival,bought,paid,soldBack:1,returned,receipt:after.news.text,stock:after.stock});
    }
    advance(world,due);
    const after=read(world);
    const [madeRope,madeBread]=[bought===4,bought<=5];
    assert.deepEqual(after.stock,[14-bought-2*madeRope-2*madeBread,12-Number(madeRope),4+3*madeRope,3+2*madeBread]);
    for(const [who,done] of [['dena',madeRope],['lev',madeBread]]){
      assert.equal(!!after.rows[who].finished,done);
      assert.equal(after.rows[who].missed,done?undefined:'grain');
    }
    const quote=after.news?.text;
    assert.match(quote,/Oda took 1 barley/);
    assert.match(quote,madeRope?/Dena supplied 3 rope/:/Dena stopped/);
    assert.match(quote,madeBread?/Lev supplied 2 flatbread/:/Lev stopped/);
    assert.doesNotMatch(after.html,/Dena and Lev need/);
    output({case:'hill',seed,place,arrival,bought,paid,atNine:earlier.report.line,
      receipt:quote,stock:after.stock});
  }
}

// Keep the same people and histories through the third afternoon.
// Vary the shelves, never their appetites, plans or positions. Later,
// give the traveller one barley to sell or keep before day five.
function bell(){
  const seed=87201,world=openValley({seed,difficulty:'hearth'}),p=addPlayer(world,'p1');
  // Same host, different HF builds. Compare the world, one public seat
  // and full private continuations without hashing the package labels.
  // Only a digest of these synthetic checkpoints goes to stdout.
  const trace=createHash('sha256');
  function observe(w,decision){
    const s=snapshot(w);
    trace.update(JSON.stringify([decision,w.tick,forSeat(w,p.id)])).update(s.world);
    for(const group of [s.post,s.extra.civilians,s.extra.road,s.extra.raid]){
      if(group)trace.update(JSON.stringify(group.h)).update(group.copy.body);
    }
    return s;
  }
  assert(prime(world));
  buildClinic(world);
  for(let phase=0;phase<3;phase++){
    advance(world,phase?phase*world.dayLength:world.tick);
    accept(world,p,{kind:'marshBell',day:world.day,phase});
  }
  advance(world,2*world.dayLength+1899);
  const afternoon=observe(world,'afternoon');
  advance(world,3*world.dayLength-1);
  const eve=JSON.stringify(observe(world,'eve'));
  const edric=w=>w.carriers.find(c=>c.trade==='smith');
  const read=w=>forSeat(w,p.id);
  const show=w=>marshBellPanel({w:read(w),p:w.players[p.id]});
  const empty=w=>{for(const key of meals)w.market.marsh[key]=0;};
  for(const arm of ['busy','scarce','surplus','restocked']){
    let w;
    if(arm==='restocked'){
      w=reopen(afternoon);
      for(const shop of Object.values(w.market))for(const key of meals)shop[key]=0;
      advance(w,3*w.dayLength-1);
      w=reopen(observe(w,'empty shelves'));
    }else w=reopen(JSON.parse(eve));
    if(arm!=='busy')for(const m of Object.values(w.market)){
      for(const key of goods)m[key]=Math.min(2,m[key]);
      m.grain=arm==='scarce'?7:14;
    }
    empty(w);w.market.marsh.grain=2;
    tick(w);
    assert.equal(bellBooking(read(w)),'waiting');
    assert.match(show(w),/No one has taken the order yet/);
    if(arm!=='restocked'){
      if(arm==='surplus')assert.equal(w.carriers.find(c=>c.trade==='sailor').site,'marsh');
      advance(w,w.tick+1700);
      assert.equal(bellBooking(read(w)),'closed');
      assert.match(bellNews(read(w)).title,/No answer/);
      assert.equal(w.marshBell.parcel,undefined);
      observe(w,arm);
      output({case:'bell',arm,seed,receipt:bellNews(read(w)).text});
      continue;
    }
    advance(w,18187);
    const till=()=>[w.market.hill.grain,w.market.hill.coin,w.market.marsh.coin,edric(w).coin];
    const before=till();
    tick(w);
    assert.equal(bellBooking(read(w)),'smith');
    assert.deepEqual(till().map((n,i)=>n-before[i]),[-3,12,-19,7]);
    const booked=clockAt(w,w.tick),notice=bellNews(read(w)).text;
    assert.match(notice,/Edric took the order. 3 barley from Lambing Hill due at 20:04/);
    assert.match(show(w),/12 crowns to Lambing Hill and 7 to Edric/);
    w=reopen(observe(w,'booked'));
    const due=Math.ceil(edric(w).trip.end/HZ)*HZ;
    advance(w,due-1);
    const purse=edric(w).coin,stock=w.market.marsh.grain;
    assert.equal(w.marshBell.parcel,undefined);
    const atDoor=observe(w,'at door');
    tick(w);
    // Committing an HF decision swaps the carrier draft. Never keep a
    // pre-commit object reference when reading the resulting public receipt.
    const c=edric(w);
    assert.equal(w.tick,21020);
    assert.equal(clockAt(w,w.tick),'20:04');
    assert.equal(w.market.marsh.grain,stock);
    assert.equal(c.receipt.earned,7);
    const net=0-(c.receipt.lodging??0)-(c.receipt.repair?.price??0);
    assert.equal(c.coin-purse,net);
    assert.deepEqual(checkpoint(w,()=>0).h.posts['carrier-smith'].arrival,{units:3,earned:7,net});
    const parcel={day:4,trade:'smith',from:'hill',key:'grain',price:12,fee:7,units:3,left:3};
    assert.deepEqual(read(w).marshBell.parcel,parcel);
    assert.match(show(w),/Edric brought 3 barley from Lambing Hill/);
    const arrived=clockAt(w,w.tick);

    // Counterfactual only. Withhold one carrier's finish signal at the
    // door and at the retry. All the actors, clocks and transfers still
    // run normally, including a real paired reopen in the middle.
    const withhold=copy=>{
      const delayed=reopen(copy),hooks=host(delayed),arrive=hooks.arriving;
      hooks.arriving=trade=>trade!=='smith'&&arrive(trade);
      return delayed;
    };
    const delayed=withhold(atDoor);
    tick(delayed);
    const later=edric(delayed).trip.late;
    assert.equal(later,due+4*HZ);
    assert.equal(delayed.marshBell.parcel,undefined);
    assert.match(show(delayed),/At the door/);
    const asleep=observe(delayed,'delayed'),resumed=withhold(asleep);
    assert.equal(JSON.stringify(snapshot(resumed)),JSON.stringify(asleep));
    advance(delayed,later);advance(resumed,later);
    assert.equal(JSON.stringify(observe(delayed,'collected')),JSON.stringify(snapshot(resumed)));
    assert.deepEqual(resumed.marshBell.parcel,parcel);
    assert.equal(edric(resumed).receipt.handoff,'collected');
    assert.equal(edric(resumed).coin,purse);
    assert.equal(resumed.market.marsh.grain,stock);
    assert.match(show(resumed),/collected it at the door/);
    output({case:'bell-handover',forced:true,seed,due,later,purse,receipt:edric(resumed).receipt});

    w=reopen(observe(w,'on time'));
    advance(w,4*w.dayLength-1);
    empty(w);
    w.players[p.id].bag.grain++;
    const sale=reopen(snapshot(w)),me=sale.players[p.id];
    const quote=lotQuote(sale,me,'marsh','grain','sell',1);
    accept(sale,me,quote);
    tick(sale);tick(w);
    assert.equal(sale.consumption.marsh.food,'grain');
    assert.equal(w.consumption.marsh.food,'grain');
    assert.equal(sale.marshBell.fed,undefined);
    assert.deepEqual(sale.marshBell.parcel,parcel);
    assert.deepEqual(w.marshBell.fed,{day:5,key:'grain'});
    assert.equal(w.marshBell.parcel.left,2);
    observe(sale,'sale');
    assert.match(show(reopen(observe(w,'keep'))),/Ren served barley from the bell reserve/);
    output({case:'bell',arm,seed,booked,notice,arrived,parcel,net,offer:quote.price,
      ordinary:sale.marshBell.parcel.left,reserve:w.marshBell.parcel.left,trace:trace.digest('hex')});
  }
}

// The two guests and the shepherd are asleep at the same time on the
// final night. Finish real jobs, reject unrelated requests, reload before
// the private clocks hear the callers, then compare both continuations.
function vote(){
  const w=openValley({seed:1,difficulty:'hearth'}),p=addPlayer(w,'p1');
  assert(prime(w));
  function ask(npc,key,topic='treaty'){
    const v=forSeat(w,p.id),me=v.players[p.id];
    const d=conversation(v,me,npc,context(v,me),topic);
    const option=d?.choices.find(c=>c.key===key);
    assert(option&&!option.disabled,npc+' · '+key);
    return {kind:'choice',npc,choice:option.id};
  }
  accept(w,p,ask('mara','cart','opening'));
  for(const q of itinerary(w,p,'hill').points.slice(1)){
    while(distance(p,q)>1){
      assert(w.tick<500,'Check the route to Oda.');
      const d=distance(p,q);
      tick(w,{p1:{x:(q.x-p.x)/d,z:(q.z-p.z)/d,sprint:d>3&&p.stamina>10}});
    }
  }
  accept(w,p,ask('oda','farm'));
  accept(w,p,ask('oda','bread'));
  for(let day=2;day<=4;day++){
    accept(w,p,{kind:'rest'});
    assert.equal(w.day,day);
    assert.equal(w.postTraffic.oda.drew,undefined);
  }
  advance(w,w.dayLength*3+4800);
  const before=forSeat(w,p.id),ids=['dena','lev','oda'];
  const prompts=interactions(before,before.players[p.id]).filter(q=>q.kind==='talk');
  for(const id of ids){
    assert(wakeAt(before,id)>w.tick);
    assert.match(prompts.find(q=>q.npc===id)?.label??'',/before dawn/);
  }
  const help={kind:'help',npc:'oda',method:'ask'};
  const original=JSON.stringify(w);
  assert(!command(w,p.id,help).ok);
  assert.equal(JSON.stringify(w),original);
  const sign=(id,key)=>{
    const a=ask(id,key);
    assert(urgent(w,p,id,a));
    accept(w,p,a);
    assert(!command(w,p.id,a).ok,'A stale signature was accepted.');
    return a;
  };
  sign('dena','key');
  sign('dena','sill');
  assert(!urgent(w,p,'dena'));
  sign('lev','tray');
  const ballot=sign('oda','road');
  assert.deepEqual(Object.keys(w.treaty.members),[p.id]);
  assert.equal(w.treaty.members[p.id].vote,'road');
  const called=w.tick,again=reopen(snapshot(w));
  assert(!command(again,p.id,ballot).ok);
  const wake={};
  for(let i=0;i<200;i++){
    tick(w);tick(again);
    for(const id of ids){
      assert.equal(wakeAt(w,id),wakeAt(again,id));
      if(!wakeAt(w,id)&&!wake[id])wake[id]=w.tick;
    }
  }
  for(const id of ids)assert(wake[id]>called&&wake[id]<wakeAt(before,id),id+' did not hear the call');
  assert.deepEqual(w.treaty,again.treaty);
  accept(w,p,{kind:'rest'});
  assert.equal(w.treaty.outcome,'road');
  assert.equal(w.treaty.jobs.bench.by,p.id);
  assert.equal(w.treaty.jobs.seeds.by,p.id);
  output({case:'last night',seed:w.seed,called,wake,jobs:Object.keys(w.treaty.jobs),outcome:w.treaty.outcome});
}

function households(){
  // Controlled inputs. Position the two travellers at the two refuges, then
  // at the actual quays, wagon and camp. Every debit uses the game command.
  const s=start('hearth',2),{w}=s,party=Object.values(w.players);
  Object.assign(w.market.hill,{grain:20,wool:10,bread:0,rope:0});
  advance(w,10);
  const [a,b]=party;
  for(const [p,site,method] of [[a,'mine','salve'],[b,'ruins','bread']]){
    const worker=plan(w.seed,site).stations.find(q=>q.kind==='worker');
    place(p,stationPoint(site,worker));p.bag[method]=1;
    accept(w,p,{kind:'station',id:worker.id,method});
  }
  advance(w,175);
  const from=Object.keys(w.ports).find(id=>portLedger(w,a,id).run.to==='roads');
  for(const p of party){
    place(p,ISLANDS[from].dock);p.coasts.push(from);p.stats.landings++;
    accept(w,p,{kind:'quaytrade',id:from,method:'load',day:1,to:'roads'});
    place(p,ISLANDS.roads.dock);p.coasts.push('roads');p.stats.landings++;
  }
  const berthAt=onDuty(w,'maud').until;
  advance(w,berthAt);
  const paid=[],reserved=[],initial=[];
  for(const p of party){
    const book=portLedger(w,p,'roads'),before=p.bag.coin;
    accept(w,p,{kind:'quaytrade',id:'roads',method:'deliver',day:1,from,price:book.payout});
    paid.push(p.bag.coin-before);
    place(p,caravanAt(w));p.bag[w.caravan.key]++;
    const job=freightQuote(w,p);
    reserved.push(job.price);initial.push(p.bag.coin);
    accept(w,p,{kind:'freight',...job});
  }
  assert.equal(paid[0]-paid[1],1);
  assert.equal(reserved[0]-reserved[1],1);
  const finished=Math.max(onDuty(w,'dena').until,onDuty(w,'lev').until);
  advance(w,finished);
  const goods=['grain','wool','bread','rope'].map(k=>w.market.hill[k]);
  assert.deepEqual(goods,[16,9,2,3]);
  for(const [i,p] of party.entries())place(p,{x:-39+2*i,z:27});
  const slept=copy(s);
  for(const p of Object.values(slept.w.players))accept(slept.w,p,{kind:'rest'});
  // Observe the actual HF body during the stop. An offer, a driver status
  // or a parked wagon alone would also pass if the driver stayed awake.
  advance(w,10*hourTicks);
  const halt=caravanAt(w).halt,before=body(s.actors,'drover');
  assert.equal(halt.site,'fort');
  assert.equal(halt.now,true);
  advance(w,14*hourTicks);
  assert(body(s.actors,'drover').asleep);
  assert.equal(onDuty(w,'drover').action,'sleep');
  const driver=s.actors.checkpoint((run,g)=>g).civilians.h.rows.drover;
  assert.equal(driver.meals,2);
  const halted=copy(s);
  assert.deepEqual(caravanAt(halted.w),caravanAt(w));
  assert.deepEqual(wagonReport(halted.w,halted.w.players.p1),wagonReport(w,w.players.p1));
  for(const valley of [w,halted.w]){
    advance(valley,halt.until+1);
    assert(caravanAt(valley).speed>0);
    assert.notEqual(onDuty(valley,'drover').action,'sleep');
  }
  const after=body(s.actors,'drover');
  assert(!after.asleep&&after.sleepPressure<before.sleepPressure);
  assert.deepEqual(body(halted.actors,'drover'),after);
  advance(w,w.dayLength);
  advance(halted.w,w.dayLength);
  assert.equal(slept.w.tick,w.tick);
  for(const key of ['market','caravan','ports','consumption','halls'])assert.deepEqual(slept.w[key],w[key],key);
  assert.deepEqual(slept.actors.activity(slept.w),s.actors.activity(w));
  assert(JSON.stringify(slept.actors.checkpoint())===JSON.stringify(s.actors.checkpoint()),'Different private continuation after rest');
  assert(JSON.stringify(s.actors.checkpoint())===JSON.stringify(halted.actors.checkpoint()),'Driver changed on reload');
  for(const world of [w,slept.w,halted.w])assert.deepEqual(Object.values(world.players).map((p,i)=>p.bag.coin-initial[i]),reserved);
  const shifts={};
  for(const id of ['ferrin','sedge'])assert.equal(onDuty(w,id).finished,undefined);
  while(w.tick<w.dayLength+2800&&Object.keys(shifts).length<2){
    const before=[w.market.mine.iron,w.market.crossing.rope];
    tick(w);
    for(const [i,id] of ['ferrin','sedge'].entries()){
      const q=onDuty(w,id);
      if(!q.finished||shifts[id])continue;
      const after=i===0?w.market.mine.iron:w.market.crossing.rope;
      assert.equal(after-before[i],1);
      shifts[id]={tick:w.tick,report:q.status,before:before[i],after};
    }
  }
  assert.equal(Object.keys(shifts).length,2);
  output({case:'households',seed:w.seed,berthAt,paid,reserved,wagonPaid:true,finished,goods,
    driver:{site:halt.site,stop:clockAt(w,halt.from),leaves:clockAt(w,halt.until),meals:driver.meals,asleepAt22:true,
      pressure:[before.sleepPressure,after.sleepPressure],debtAtDeparture:after.sleepDebtHours},
    restAt:finished,samePrivateContinuation:true,shifts});
}

function night(){
  const {w,actors}=start('road');
  const p=w.players.p1,e=w.enemies.find(e=>e.kind==='raider');
  // A stationary protected target holds the encounter open for measurement.
  p.protectedUntil=w.dayLength*2;
  advance(w,3650);
  assert.equal(onDuty(w,e.id).status,'Asleep');
  place(p,{x:e.home.x+6,z:e.home.z});
  advance(w,3830);
  assert.equal(e.target,'');assert(!e.attack);assert(body(actors,e.id).asleep);
  place(p,{x:e.home.x+2,z:e.home.z});
  let alarm,attack,pause,slow;
  while(w.tick<4220){
    tick(w);
    const status=onDuty(w,e.id).status;
    if(status==='Rousing')alarm??=w.tick;
    if(e.attack&&!attack){
      attack=w.tick;assert(!body(actors,e.id).asleep);
    }
    if(status==='Catching breath'&&!e.attack&&e.until<=w.tick)pause??=w.tick;
    if(watch(w,e).pace<.95)slow??=w.tick;
  }
  assert(alarm&&attack>alarm&&slow&&pause);
  for(let i=0;i<220&&e.health>0;i++){
    if(p.until<=w.tick)accept(w,p,{kind:'strike',yaw:bearing(p,e)});
    tick(w);
  }
  assert.equal(e.health,0);
  const fallen=e.hitAt;
  place(p,{x:-39,z:27});
  advance(w,fallen+200);
  assert(body(actors,e.id).downed);
  const saved=copy({w,actors});
  accept(saved.w,saved.w.players.p1,{kind:'rest'});
  advance(saved.w,e.returnAt+160);
  const returned=saved.w.enemies.find(q=>q.id===e.id);
  assert.equal(returned.health,returned.max);
  assert(!body(saved.actors,e.id).downed);
  output({case:'watch',seed:w.seed,guard:e.id,alarm,attack,slow,pause,fallen,returned:e.returnAt});
}

function cost(){
  const days=Number(values.days??1),seats=Number(values.seats??1),seed=Number(values.seed??1);
  assert(Number.isSafeInteger(days)&&days>=1);
  assert(Number.isSafeInteger(seats)&&seats>=1&&seats<=6);
  const {w,actors,stats}=start(values.difficulty??'road',seats,seed);
  const started=performance.now();
  assert(prime(w));
  output({case:'opening',seed,seats,planMs:Math.round(performance.now()-started)});
  for(let day=1;day<=days;day++){
    Object.assign(stats,{total:0,peak:0,over50:0});
    const times=[];
    for(let i=0;i<w.dayLength;i++){
      const start=performance.now();tick(w);
      times.push(performance.now()-start);
    }
    const ms=times.reduce((x,y)=>x+y,0);
    times.sort((x,y)=>y-x);
    const started=performance.now(),extra=actors.checkpoint();
    const exportMs=performance.now()-started;
    const raw=JSON.stringify(extra);
    const all=JSON.stringify({people:checkpoint(w),extra,world:w});
    output({case:'cost',day,seed,seats,difficulty:w.difficulty,actors:14+Object.keys(actors.activity(w)).length,
      ms:Math.round(ms),peakMs:Math.round(times[0]),over50:times.filter(x=>x>50).length,
      extraMs:Math.round(stats.total),extraPeakMs:Math.round(stats.peak),extraOver50:stats.over50,
      extraExportMs:Math.round(exportMs),extraBytes:Buffer.byteLength(raw),extraGzip:gzipSync(raw).length,
      combinedBytes:Buffer.byteLength(all),combinedGzip:gzipSync(all).length});
  }
}
if(values.bell)bell();
else if(values.vote)vote();
else if(values.hill)hill();
else if(values.proof){households();night();}
else cost();
