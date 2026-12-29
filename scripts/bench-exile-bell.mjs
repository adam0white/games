// Compare the same clinic one action before and after rigging the signal.
// See experiments/exile/ALMANAC.md. Serialize batches with lab/scripts/suite-lock.ts.
import { ride } from './exile-timetable.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';
import { createWorld, addPlayer, command, tick, restore, SEASONS } from '../experiments/exile/frontier/simulation.js';
import { itinerary } from '../experiments/exile/frontier/roadbook.js';
import { distance, siteAt, geography } from '../experiments/exile/frontier/valley.js';
import { goods } from '../experiments/exile/frontier/progress.js';
import { lotQuote } from '../experiments/exile/frontier/economy.js';
import { wayfarer } from '../experiments/exile/frontier/wayfarers.js';
import { HZ } from '../experiments/exile/frontier/mechanics.js';
import { meals } from '../experiments/exile/frontier/marsh-bell.js';

const seeds=[87201,7,13,0xf854991c,0x3919a2cd,0x92de678c,0xb6e2d443,0xcb2eb861,0x20261228];
const year=SEASONS.length*4;
const act=(w,a)=>{
  const result=command(w,'p1',a);
  assert(result.ok,result.message);
  while(w.players.p1.until>w.tick)tick(w);
};
const step=(w,phase)=>act(w,{kind:'marshBell',phase,day:w.day});
const dawn=(w,mode)=>{
  const day=w.day;
  if(mode==='rest')act(w,{kind:'rest'});
  else while(w.day===day)tick(w);
  assert.equal(w.day,day+1);
  assert.equal(w.dayTime,0);
};

// Supply enough materials for both technology paths, a first-rank clinic and
// three workdays. This isolates the project's effect from the player's earlier
// market orders and harvesting. No edits to the valley, positions or clock.
export const materials={wood:15,stone:11,iron:18,coal:12,glass:3,herb:10,grain:3,fish:2,wool:3,rope:3};
export function foundation(seed=87201){
  const w=createWorld({seed,difficulty:'hearth'});
  addPlayer(w,'p1');
  return buildClinic(w);
}
export function buildClinic(w){
  const p=w.players.p1;
  Object.assign(p.bag,materials);
  for(const id of ['garden','medicine','kiln','smith','steel','bellfounding'])act(w,{kind:'research',id});
  for(const point of itinerary(w,p,'marsh').points.slice(1)){
    while(distance(p,point)>1.1){
      assert(w.dayTime<120*HZ&&w.day===1,'Route to Reed Marsh blocked.');
      const d=distance(p,point);
      tick(w,{p1:{x:(point.x-p.x)/d,z:(point.z-p.z)/d,sprint:d>2}});
    }
  }
  assert.equal(siteAt(p),'marsh');
  act(w,{kind:'build',id:'clinic',rank:0});
  return w;
}
export function bellFork(seed=87201){
  const w=foundation(seed);
  step(w,0);dawn(w,'rest');
  step(w,1);dawn(w,'rest');
  const signal=restore(JSON.stringify(w));
  step(signal,2);
  while(w.tick<signal.tick)tick(w);
  for(const key of Object.keys(materials))assert.equal(signal.players.p1.bag[key],0,key);
  return {quiet:w,signal};
}
function cash(w){
  const shops=Object.values(w.market).reduce((n,m)=>n+m.coin,0);
  return w.carriers.reduce((n,c)=>n+c.coin,shops);
}
function stock(w){
  return Object.values(w.market).reduce((s,m)=>goods.reduce((n,k)=>n+m[k],s),0);
}
const rounded=n=>Math.round(n*100)/100;
export function followBell(w,days,mode='rest'){
  dawn(w,mode);
  const stats={
    calls:0,orders:0,paidForFood:0,paidForWalk:0,units:0,used:0,peakReserve:0,
    missed:0,otherMissed:0,renWalks:0,otherWalks:0,paidLoads:0,sales:0,
    lowestTill:w.market.marsh.coin,opening:cash(w),net:0,
  };
  let lastMeals=0,lastStock=0,lastTill=0,lastPurses=0;
  const finalDays=Math.min(days,year*5),history=createHash('sha256');
  const sales=()=>w.carriers.reduce((n,c)=>n+c.sales,0);
  const start=w.day,priorSales=sales();
  for(let i=0;i<days;i++){
    const day=w.day,b=w.marshBell,r=b.parcel;
    assert.equal(day,start+i);
    const food=meals.reduce((n,k)=>n+w.market.marsh[k],0);
    const incoming=w.carriers.filter(c=>c.trip?.hire?.bell);
    assert(incoming.length<=1);
    const t=incoming[0];
    if(b.rang===day)stats.calls++;
    if(t){
      assert.equal(b.rang,day);assert.equal(t.trip.to,'marsh');assert(!r?.left);
      const {price,fee}=t.trip.hire;
      stats.orders++;stats.paidForFood+=price;stats.paidForWalk+=fee;stats.units+=t.count;
      if(!stats.first)stats.first={
        day,trade:t.trade,name:wayfarer(w.seed,t.trade).name,from:t.site,key:t.key,units:t.count,
        price,fee,leaves:t.trip.depart/HZ-(day-1)*w.dayLength/HZ,arrives:Math.ceil(t.trip.end/HZ)-(day-1)*w.dayLength/HZ
      };
    }
    stats.peakReserve=Math.max(stats.peakReserve,r?.left??0,t?.count??0);
    for(const [id,post] of Object.entries(w.residents)){
      if(post.field)stats[id==='ren'?'renWalks':'otherWalks']++;
    }
    stats.paidLoads+=w.carriers.filter(c=>c.trip?.hire&&!c.trip.hire.bell).length;
    if(i>=days-finalDays){
      lastMeals+=food;lastStock+=stock(w);lastTill+=w.market.marsh.coin;lastPurses+=cash(w);
    }
    stats.lowestTill=Math.min(stats.lowestTill,w.market.marsh.coin);
    history.update(JSON.stringify([w.market,w.consumption,w.carriers,w.residents,w.regrow,b]));
    const expected=t&&[t.trade,t.site,t.key,t.count,t.trip.hire.price,t.trip.hire.fee];
    dawn(w,mode);
    const delivered=b.parcel,served=b.fed?.day===w.day;
    for(const [site,row] of Object.entries(w.consumption)){
      if(!row.food)stats[site==='marsh'?'missed':'otherMissed']++;
    }
    stats.net+=Object.values(w.consumption).reduce((n,q)=>n+(q.local??0),0);
    assert.equal(cash(w),stats.opening+stats.net,'Cash drift on day '+day);
    if(expected){
      assert.equal(delivered.day,day);
      assert.deepEqual([delivered.trade,delivered.from,delivered.key,delivered.units,delivered.price,delivered.fee],expected);
      assert.equal(t.receipt.hire.bell,true);
    }else assert.equal(delivered,r);
    if(served){
      stats.used++;
      assert.equal(b.fed.key,w.consumption.marsh.food);
      if(!stats.firstUse)stats.firstUse=b.fed;
    }
    assert.equal(stats.units-stats.used,delivered?.left??0,'Stock drift on day '+day);
    assert((delivered?.left??0)<=3);
    if(i%year===0)restore(JSON.stringify(w));
  }
  restore(JSON.stringify(w));
  stats.sales=sales()-priorSales;
  return {...stats,closing:cash(w),marshTill:w.market.marsh.coin,remaining:w.marshBell.parcel?.left??0,
    trailingDawns:finalDays,meanFood:rounded(lastMeals/finalDays),meanStock:rounded(lastStock/finalDays),
    meanTill:rounded(lastTill/finalDays),meanPurses:rounded(lastPurses/finalDays),
    fingerprint:history.digest('hex')};
}

// A second check earns the entire project in a new valley. The numbered
// stands are a recorded walk on this one seed, never edits to positions,
// inventory, time, experience, market stock or workshop decisions.
export function bellJourney(){
  const w=createWorld({seed:87201,difficulty:'hearth'}),p=addPlayer(w,'p1');
  let sold=0,bought=0,fare=0;
  const start=p.bag.coin;
  function walk(q,radius){
    const until=w.tick+60*HZ;
    while(distance(p,q)>radius){
      assert(w.tick<until,'Check the recorded walk near '+q.x+', '+q.z);
      const d=distance(p,q);
      tick(w,{p1:{x:(q.x-p.x)/d,z:(q.z-p.z)/d,sprint:d>3&&p.stamina>10}});
    }
  }
  function trip(to){
    for(const q of itinerary(w,p,to).points.slice(1))walk(q,1);
    assert.equal(siteAt(p),to);
  }
  function gather(...keys){
    const trail=[];
    for(const key of keys){
      trail.push({x:p.x,z:p.z});
      walk(geography(w.seed).nodes[key],2.36);
      while(p.stamina<6){
        assert(w.day===1,'Opening walk ran out of time.');
        tick(w);
      }
      act(w,{kind:'gather',key});
    }
    while(trail.length)walk(trail.pop(),.22);
  }
  function trade(side,key,units){
    for(let left=units;left>0;left-=6){
      const bill=lotQuote(w,p,siteAt(p),key,side,Math.min(left,6));
      assert(bill,'Could not '+side+' '+key);
      act(w,bill);
      if(side==='sell')sold+=bill.price;
      else bought+=bill.price;
    }
  }
  act(w,{kind:'research',id:'kiln'});
  gather(8,0,1);
  act(w,{kind:'study',id:'mason'});
  act(w,{kind:'craft',id:'axe'});
  gather(9,922,961,556,1382,744);
  gather(2,564,443,691);
  act(w,{kind:'study',id:'glean'});
  gather(10,181,1053,133,737,1324);
  gather(312,97);gather(6,7,1011,318);
  for(let i=0;i<6;i++)act(w,{kind:'craft',id:'coal'});
  for(const [k,n] of Object.entries({stone:16,grain:3,herb:3,salve:1,arrow:12,bread:2}))trade('sell',k,n);
  trade('buy','wool',4);trade('buy','fish',1);
  for(const id of ['garden','medicine','weaving'])act(w,{kind:'research',id});
  act(w,{kind:'craft',id:'rope'});
  act(w,{kind:'research',id:'smith'});
  trip('keep');trade('buy','glass',3);
  for(const id of ['steel','bellfounding'])act(w,{kind:'research',id});
  const before=p.bag.coin;
  ride(w,p,'camp');fare=before-p.bag.coin;
  trip('marsh');act(w,{kind:'build',id:'clinic',rank:0});
  step(w,0);
  const firstWork=w.dayTime/HZ;
  for(let i=1;i<=2;i++){
    dawn(w,'rest');step(w,i);
  }
  assert.equal(p.bag.coin,start+sold-bought-fare);
  const copy=restore(JSON.stringify(w));
  assert.equal(copy.marshBell.phase,3);
  return {seed:w.seed,firstWork,day:w.day,start,sold,bought,fare,closing:p.bag.coin,xp:p.xp,
    actions:p.stats,nextTwoYears:followBell(copy,2*year,'ticks')};
}

function compare(seed,days,mode){
  const {quiet,signal}=bellFork(seed);
  return {seed,days,mode,quiet:followBell(quiet,days,mode),signal:followBell(signal,days,mode)};
}
if(import.meta.main){
  const {values}=parseArgs({options:{years:{type:'string',default:'10'},seed:{type:'string'},clock:{type:'boolean'},journey:{type:'boolean'}}});
  if(values.journey){
    console.log(JSON.stringify(bellJourney(),null,2));
  }else report(values);
}
function report(values){
  const years=Number(values.years),seed=Number(values.seed);
  assert(Number.isSafeInteger(years)&&years>0&&years<=100);
  const selection=values.seed===undefined?seeds:[seed];
  if(values.clock)assert.equal(selection.length,1,'Choose one seed with --seed for a full-clock comparison.');
  const rows=selection.map(n=>{
    const rest=compare(n,years*year,'rest');
    if(values.clock){
      const exact=compare(n,years*year,'ticks');
      for(const key of ['quiet','signal'])assert.deepEqual(exact[key],rest[key],key);
      rest.sameOnClock=true;
    }
    return rest;
  });
  console.log(JSON.stringify(rows,null,2));
}
