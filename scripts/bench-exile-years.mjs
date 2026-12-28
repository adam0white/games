// See experiments/exile/ALMANAC.md for the sampling plan and baseline.
// Run through node lab/scripts/suite-lock.ts -- node scripts/bench-exile-years.mjs
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';
import { circulation, balance } from './exile-circulation.mjs';
import { createWorld, addPlayer, command, tick, restore, SEASONS } from '../experiments/exile/frontier/simulation.js';
import { wayfarer } from '../experiments/exile/frontier/wayfarers.js';
import { lotQuote, quote } from '../experiments/exile/frontier/economy.js';
import { WORKERS, geography, distance } from '../experiments/exile/frontier/valley.js';
import { itinerary } from '../experiments/exile/frontier/roadbook.js';
import { merchantRoutes } from '../experiments/exile/frontier/price-book.js';
import { HZ } from '../experiments/exile/frontier/mechanics.js';
import { goods } from '../experiments/exile/frontier/progress.js';
import { exportFile, importFile } from '../experiments/exile/frontier/archive.js';
import { accountGroup, encodeBody, decodeBody, MAX_BODY } from '../experiments/kit/account-sync.js';

const year=4*SEASONS.length;
const diagnosis=[87201,7,13],holdout=[0xf854991c,0x3919a2cd,0x92de678c];
const lateHoldout=[0xb6e2d443,0xcb2eb861,0x20261228];
// Whole-group counts in year ten of revision f854991c. The instructions in
// ALMANAC.md reproduce these with the very same measuring code.
const baseline={
  diagnosis:{work:226,missed:108,idle:8,sales:219},
  holdout:{work:206,missed:87,idle:11,sales:196}
};

function nextDawn(w,mode){
  if(mode==='rest'){
    const answer=command(w,'p1',{kind:'rest'});
    assert(answer.ok,answer.message);
  }else{
    assert.equal(mode,'ticks');
    for(let i=0;i<w.dayLength;i++)tick(w);
  }
}

function yearBook(w){
  return {from:w.day,work:0,missed:0,bySite:{},hungry:0,idle:0,sales:0,
    deliveries:0,portions:0,fees:0,blankets:0,wool:0,recalled:0,arrivals:0,
    offers:0,daysWithOldCargo:0,walks:0,picked:0,eaten:0,fieldSales:0,fieldCrowns:0,emptyReturns:0};
}

// The no-input worlds have no player listings, private consignments or
// contract escrow. Every internal sale, fee, fall and night's rent cancels
// out across these three sets of purses.
function crowns(w){
  const stalls=Object.values(w.market).reduce((n,m)=>n+m.coin,0);
  const carriers=w.carriers.reduce((n,c)=>n+c.coin,0);
  const travellers=Object.values(w.players).reduce((n,p)=>n+p.bag.coin,0);
  return stalls+carriers+travellers;
}

export function sample({seed,difficulty='hearth',mode='ticks',days=10*year,bridge=false,seats=1},slots,slot=1){
  assert(Number.isSafeInteger(days)&&days>=2);
  assert(!slots||seats===1);
  let w=createWorld({seed,difficulty});
  for(let i=1;i<=seats;i++)addPlayer(w,'p'+i);
  // Change just this public work after the first caravan and workshops load.
  if(bridge)w.built.bridge=1;
  const study=circulation(year),history=[],digest=createHash('sha256');
  const cash={opening:crowns(w),households:0,wages:0,lodging:0,repairs:0,gaps:0};
  const field={walks:0,picked:0,eaten:0,sold:0,crowns:0,missed:0,stock:0};
  const posts={announced:0,cancelled:0,empty:0,picked:0,eaten:0,stored:0,deferred:0,completed:0};
  const workshops=w.carriers.map(c=>({trade:c.trade,lastSale:0,lastJob:0,lastMeal:0,nights:0,oldestLot:0}));
  let firstDelivery=null,firstPick=null,firstReturn=null,firstEmpty=null,peakBytes=0,row;
  for(let day=1;day<=days;day++){
    const caravan=w.caravan,prior=w.carriers.map(c=>({sales:c.sales,field:c.gathered?c.count:0,coin:c.coin}));
    const opening=crowns(w);
    const fields=Object.keys(w.residents).filter(id=>w.residents[id].field);
    if((day-1)%year===0){row=yearBook(w);history.push(row);}
    // A player with the same starting purse can inspect these at camp.
    // Count listed destinations once each season. A quoted margin can move.
    const offers=(day-1)%4===0?merchantRoutes(w,w.players.p1):[];
    row.offers+=offers.length;
    study.open(w,offers[0]?.profit??0);
    nextDawn(w,mode);
    assert.equal(w.tick,day*w.dayLength);
    assert.equal(w.dayTime,0);
    assert.equal(w.day,day+1);
    const raw=JSON.stringify(w);
    w=restore(raw);
    assert.equal(JSON.stringify(w),raw);
    peakBytes=Math.max(peakBytes,Buffer.byteLength(raw));
    if(slots&&day>=days-1){
      const name='exile:alder:slot-'+slot+(day===days?'':'-previous');
      assert.equal(accountGroup(name),'exile');
      const pack=JSON.parse(exportFile(w));
      slots[name]=JSON.stringify({when:1_800_000_000_000+day,...pack});
    }

    study.close(w);
    digest.update(JSON.stringify([w.market,w.consumption,w.carriers,w.residents,w.regrow]));
    if(caravan.arrived)row[caravan.recalled?'recalled':'arrivals']++;
    row.work+=Object.values(w.residents).filter(r=>r.contribution>0).length;
    posts.announced+=fields.length;
    for(const [id,r] of Object.entries(w.residents)){
      if(r.deferred?.day===day){
        posts.deferred++;posts.completed+=Number(r.deferred.units>0);
      }
      if(!fields.includes(id))continue;
      const lot=r.harvest;
      if(lot?.day!==day){posts.cancelled++;continue;}
      if(!lot.stored){posts.empty++;continue;}
      assert.equal(lot.stored,2);
      posts.picked+=3;posts.eaten++;posts.stored+=lot.stored;
    }
    let external=0;
    for(const [site,q] of Object.entries(w.consumption)){
      const amount=q.local??0;
      external+=amount;
      cash.households+=Math.max(0,amount);
      cash.wages+=Math.max(0,-amount);
      if(q.food)continue;
      row.missed++;
      row.bySite[site]=(row.bySite[site]||0)+1;
    }
    cash.gaps+=Math.abs(crowns(w)-opening-external);
    row.blankets+=w.consumption.mill.blankets??0;
    row.wool=w.market.mill.wool;
    for(const [i,c] of w.carriers.entries()){
      const craft=workshops[i],sold=c.sales-prior[i].sales,r=c.receipt;
      if(r?.day===day){
        cash.lodging+=r.lodging??0;
        cash.repairs+=r.repair?.price??0;
      }
      const harvest=r?.day===day&&r.forage,owned=prior[i].field;
      const picked=harvest?harvest.found-harvest.ate:0;
      assert.equal(owned+picked-(owned||harvest?sold:0),c.gathered?c.count:0,'Unexplained change in gathered goods.');
      if(harvest){
        field.walks++;field.picked+=harvest.found;field.eaten+=harvest.ate;field.missed+=Number(!harvest.found);
        row.walks++;row.picked+=r.forage.found;row.eaten+=r.forage.ate;
        if(!r.forage.found){
          row.emptyReturns++;
          firstReturn??={...r,trade:c.trade,name:wayfarer(w.seed,c.trade).name,
            neighbours:w.carriers.filter(a=>a!==c&&a.receipt?.forage&&a.receipt.site===r.site&&a.receipt.day===day)
              .map(a=>({trade:a.trade,name:wayfarer(w.seed,a.trade).name,...a.receipt}))};
        }
        else firstPick??={...r,trade:c.trade,name:wayfarer(w.seed,c.trade).name,startingCrowns:prior[i].coin};
      }
      if(sold){
        if(owned||harvest){
          field.sold+=sold;field.crowns+=r.earned;
          row.fieldSales+=sold;row.fieldCrowns+=r.earned;
        }else row.sales+=sold;
        craft.lastSale=day;
      }
      if(c.meal)craft.lastMeal=w.day;
      else row.hungry++;
      // A carrier can stay put after a failed visit. Count nights holding
      // that load even on days when no buyer can accept a new trip.
      craft.nights=c.missed?craft.nights+1:0;
      craft.oldestLot=Math.max(craft.oldestLot,craft.nights);
      if(craft.nights>year)row.daysWithOldCargo++;
      if(r?.hire&&r.day===day){
        craft.lastJob=day;
        row.deliveries++;row.portions+=r.units;row.fees+=r.earned;
        firstDelivery??={...r,trade:c.trade,name:wayfarer(w.seed,c.trade).name,breakfast:w.consumption[r.site].food};
      }
    }
    if(day%year===0||day===days){
      row.idle=workshops.filter(c=>Math.max(c.lastSale,c.lastJob)<row.from).length;
      const stalls=Object.values(w.market);
      row.stallCrowns=stalls.reduce((sum,m)=>sum+m.coin,0);
      row.carrierCrowns=w.carriers.reduce((sum,c)=>sum+c.coin,0);
      row.richestWorkshop=Math.max(...w.carriers.map(c=>c.coin));
      row.largestStock=Math.max(...stalls.flatMap(m=>goods.map(k=>m[k])));
    }
    if(w.players.p1.hunger===0)firstEmpty??=w.day;
  }
  const p=w.players.p1;
  cash.closing=crowns(w);
  field.stock=w.carriers.reduce((sum,c)=>sum+(c.gathered?c.count:0),0);
  const survey=study.finish();
  for(const [i,row] of history.entries())row.circulation=survey.history[i];
  return {seed,difficulty,mode,bridge,seats,days,ticks:w.tick,turnover:balance([survey]),
    longest:survey.longest,poorest:survey.poorest,richest:survey.richest,marketHistory:digest.digest('hex'),
    history,workshops,cash,field,posts,firstDelivery,firstPick,firstReturn,peakBytes,firstEmpty,falls:p.stats.falls,
    generation:p.story.generation,age:p.story.age,crowns:p.bag.coin,hunger:p.hunger,health:p.health};
}

export async function accountSize(slots){
  const group={localStorage:slots,indexedDB:{}};
  const encoded=await encodeBody(group);
  const plain='j'+Buffer.from(JSON.stringify(group)).toString('base64url');
  for(const text of [encoded,plain]){
    const decoded=await decodeBody(text);
    assert.deepEqual(decoded,group);
    for(const entry of Object.values(decoded.localStorage)){
      assert.equal(JSON.stringify(importFile(entry)),JSON.parse(entry).body);
    }
  }
  return {keys:Object.keys(slots).length,encoding:encoded[0],characters:encoded.length,
    fallbackCharacters:plain.length,limit:MAX_BODY};
}

export function totals(worlds){
  const keys=['work','missed','hungry','idle','sales','deliveries','portions','fees','walks','picked','eaten','fieldSales','fieldCrowns','emptyReturns'];
  return Object.fromEntries(keys.map(k=>[k,worlds.reduce((sum,w)=>sum+w.history.at(-1)[k],0)]));
}

// Show both sides of a journey before the next dawn can spend the proceeds.
// Always run the clock from day one, even when printing just a few days.
export function traceWorkshop({seed,trade,from,through}){
  assert(Number.isSafeInteger(seed)&&seed>=0&&seed<=0xffffffff,'Choose a valley seed.');
  assert(Number.isSafeInteger(from)&&from>=1&&Number.isSafeInteger(through)&&through>=from,'Choose a day range.');
  const w=createWorld({seed,difficulty:'hearth'}),rows=[];
  addPlayer(w,'p1');
  const c=w.carriers.find(q=>q.trade===trade);
  assert(c,'Choose a workshop trade.');
  while(w.day<from)nextDawn(w,'ticks');
  while(w.day<=through){
    const day=w.day,to=c.trip?.to;
    const row={day,weather:w.weather,tick:w.tick,from:c.site,to,meal:c.meal,crowns:c.coin,
      key:c.key,units:c.count,unitCostCeiling:c.cost,hire:c.trip?.hire,forage:c.trip?.forage&&{...c.trip.forage},breakfast:w.consumption[to]?.food};
    if(to&&c.key&&!c.trip.hire)row.dawnBid=quote(w,null,to,c.key).sell;
    while(w.day===day){
      tick(w);
      if(to&&!row.arrival&&c.receipt?.day===day){
        row.arrival={tick:w.tick,crowns:c.coin,...c.receipt};
        const others=w.carriers.filter(q=>q!==c&&q.receipt?.day===day&&q.receipt.site===to&&
          q.receipt.key===row.key&&q.receipt.units>0);
        if(others.length)row.otherArrivalsByThisTick=others.map(q=>({trade:q.trade,units:q.receipt.units}));
      }
    }
    if(to){
      assert(row.arrival,'A scheduled trip did not finish that day.');
      row.nextBreakfast=w.consumption[to].food;
    }
    rows.push(row);
  }
  return {seed,trade,name:wayfarer(w.seed,trade).name,rows};
}

// Fork on arrival at the marsh. Change only the quantity bought and
// resold ahead of the sailmaker. No edits to clocks, positions or funds.
export function intervene(){
  const w=createWorld({seed:87201,difficulty:'hearth'}),p=addPlayer(w,'p1');
  while(w.day<6)nextDawn(w,'ticks');
  const sailor=world=>world.carriers.find(c=>c.trade==='sailor');
  const c=sailor(w),day=w.day;
  assert.deepEqual([c.site,c.trip?.to,c.key,c.count],['marsh','mill','herb',3]);
  const dawnBid=Array.from({length:c.count},(_,i)=>quote(w,null,'mill',c.key,i).sell).reduce((n,bid)=>n+bid,0);
  let swam=false;
  function walk(world,site){
    const player=world.players.p1;
    for(const point of itinerary(world,player,site).points.slice(1)){
      while(distance(player,point)>.5){
        assert(world.tick<c.trip.end,'The workshop got to the mill first.');
        const d=distance(player,point);
        tick(world,{p1:{x:(point.x-player.x)/d,z:(point.z-player.z)/d,sprint:d>2}});
        if(player.swimming)swam=true;
      }
    }
  }
  walk(w,'marsh');
  const saved=JSON.stringify(w),results=[];
  for(const units of [0,1,2]){
    const copy=restore(saved),player=copy.players.p1,later=sailor(copy);
    function trade(site,side){
      if(!units)return 0;
      const order=lotQuote(copy,player,site,'herb',side,units);
      assert(order&&command(copy,player.id,order).ok);
      return order.price;
    }
    const spent=trade('marsh','buy');
    walk(copy,'mill');
    const received=trade('mill','sell'),millAt=copy.dayTime/HZ;
    assert.equal(player.bag.herb,p.bag.herb);
    while(copy.day===day&&later.trip)tick(copy);
    assert.equal(later.receipt.day,day);
    assert.equal(later.receipt.units,c.count);
    results.push({units,spent,received,profit:received-spent,remainingCrowns:player.bag.coin,
      millAt,sailorAt:copy.dayTime/HZ,sailorEarned:later.receipt.earned,millStock:copy.market.mill.herb});
  }
  assert.equal(results[0].sailorEarned,dawnBid);
  for(const row of results){
    assert(row.millAt<row.sailorAt);
    assert.equal(row.remainingCrowns,p.bag.coin+row.profit);
    assert.equal(row.millStock,results[0].millStock+row.units);
    if(row.units)assert(row.profit>0&&row.sailorEarned<dawnBid,'The early sale no longer changes the bid.');
  }
  return {seed:w.seed,day,trade:c.trade,name:wayfarer(w.seed,c.trade).name,weather:w.weather,swam,marshAt:w.dayTime/HZ,dawnBid,results};
}

function approach(world,q,until,range=.5){
  const p=world.players.p1;
  while(distance(p,q)>range){
    assert(world.tick<until,'The other harvester reached the patch first.');
    const d=distance(p,q);
    tick(world,{p1:{x:(q.x-p.x)/d,z:(q.z-p.z)/d,sprint:d>2}});
  }
}

// Senna reaches camp with an empty purse after breakfast. Start each
// branch on the same public seed. All walking and gathering use real inputs.
export function forageRace(){
  const seed=11,day=23,trade='joiner';
  const w=createWorld({seed,difficulty:'hearth'});
  addPlayer(w,'p1');
  const carrier=world=>world.carriers.find(c=>c.trade===trade);
  while(w.day<day)nextDawn(w,'ticks');
  const c=carrier(w),t=c.trip,f=t?.forage;
  assert.deepEqual([c.site,c.coin,f?.key],['camp',0,'herb']);
  const dawn=w.tick;
  // Travel to the same place in both branches. Return to the shelter
  // before Senna departs to allow an independent rest-vs-active comparison.
  approach(w,t.points[0],f.finish);approach(w,t.points[1],f.finish);
  const patchAt=w.dayTime/HZ,results=[];
  for(const pick of [false,true]){
    const world=restore(JSON.stringify(w)),p=world.players.p1;
    if(pick){
      const answer=command(world,p.id,{kind:'gather',key:f.node});
      assert(answer.ok,answer.message);
      while(p.work)tick(world);
    }
    approach(world,t.points[0],f.finish);
    assert(world.tick<t.depart);
    const rested=restore(JSON.stringify(world));
    nextDawn(rested,'rest');
    const m=world.market[c.site],before={coin:m.coin,stock:m[f.key]};
    while(carrier(world).trip)tick(world);
    const receipt=carrier(world).receipt;
    const row={pick,playerGained:p.bag[f.key]-w.players.p1.bag[f.key],
      returnedAt:world.dayTime/HZ,carrierCrowns:carrier(world).coin,
      stallPaid:before.coin-m.coin,stockChange:m[f.key]-before.stock,
      regrow:world.regrow[f.node],receipt};
    assert.equal(row.playerGained+receipt.forage.found,2);
    assert.equal(row.stallPaid,row.carrierCrowns);
    assert.equal(row.stockChange,receipt.units);
    while(world.day===day)tick(world);
    for(const key of ['carriers','market','consumption','residents','regrow'])assert.deepEqual(world[key],rested[key],key);
    results.push({...row,sameDawn:true,nextBreakfast:carrier(world).meal,nextPurse:carrier(world).coin,
      nextTo:carrier(world).trip?.to,nextCargo:carrier(world).key,nextUnits:carrier(world).count,nextFee:carrier(world).trip?.hire?.fee??0});
  }
  assert(results[0].carrierCrowns>0&&results[1].carrierCrowns===0);
  return {seed,day,trade,name:wayfarer(seed,trade).name,site:c.site,node:f.node,key:f.key,patchAt,
    departure:(t.depart-dawn)/HZ,workStart:(f.at-dawn)/HZ,workEnd:(f.finish-dawn)/HZ,results};
}

// A missed meal can send the healer out for barley. Walk the same way
// twice and compare both mornings. The player gets no teleport or supplies.
export function clinicRace(){
  const seed=87201,day=22;
  const w=createWorld({seed,difficulty:'hearth'}),p=addPlayer(w,'p1');
  while(w.day<day)nextDawn(w,'ticks');
  const start=WORKERS.find(c=>c.id==='ren'),f=w.residents.ren.field,dawn=w.tick;
  assert(f&&w.consumption.marsh.food===null);
  const node=geography(seed).nodes[f.node];
  for(const q of itinerary(w,p,'marsh').points.slice(1))approach(w,q,f.finish,1.1);
  approach(w,start,f.finish,1.1);
  approach(w,node,f.finish,1.1);
  const patchAt=w.dayTime/HZ,results=[];
  for(const pick of [false,true]){
    const a=restore(JSON.stringify(w)),q=a.players.p1;
    if(pick){
      const answer=command(a,q.id,{kind:'gather',key:f.node});
      assert(answer.ok,answer.message);
      while(q.work)tick(a);
    }
    approach(a,start,f.finish,1.1);
    const rested=restore(JSON.stringify(a));
    nextDawn(rested,'rest');
    while(a.tick<f.end)tick(a);
    const receipt=a.residents.ren.harvest;
    assert.equal(receipt.day,day);
    while(a.day===day)tick(a);
    for(const key of ['carriers','market','consumption','residents','regrow'])assert.deepEqual(a[key],rested[key],key);
    const playerGained=q.bag.grain-p.bag.grain,ate=Number(receipt.stored>0);
    assert.equal(playerGained+ate+receipt.stored,3);
    results.push({pick,playerGained,ate,receipt,sameDawn:true,breakfast:a.consumption.marsh.food,stock:a.market.marsh.grain});
  }
  assert.equal(results[0].breakfast,'grain');
  assert.equal(results[1].breakfast,null);
  return {seed,day,person:start.id,node:f.node,patchAt,departure:(f.depart-dawn)/HZ,
    gathered:(f.finish-dawn)/HZ,returned:(f.end-dawn)/HZ,results};
}

function check(worlds,heldOut){
  const before=heldOut?baseline.holdout:baseline.diagnosis;
  const now=totals(worlds);
  assert(now.missed*2<=before.missed,'Missed meals did not halve.');
  assert(now.idle*2<=before.idle,'Idle workshops did not halve.');
  assert(now.work*4>=before.work*3,'Resident workdays fell by over a quarter.');
  assert(now.sales*4>=before.sales*3,'Ordinary sales fell by over a quarter.');
  assert(worlds.every(w=>w.history.at(-1).wool<=48),'Wool accumulated at the mill.');
}

function century(world){
  const {history,...summary}=world;
  const checkpoints=[1,10,25,50,100].map(year=>({year,...history[year-1]}));
  return {...summary,checkpoints};
}

function lastFive(worlds){
  const rows=worlds.flatMap(w=>w.history.slice(-5));
  const annual=key=>rows.reduce((sum,q)=>sum+q[key],0)/5;
  return {active:18-annual('idle'),missed:annual('missed'),sales:annual('sales'),
    offers:annual('offers'),walks:annual('walks'),fieldSales:annual('fieldSales'),daysWithOldCargo:annual('daysWithOldCargo')};
}

if(import.meta.main){
  const {values}=parseArgs({options:{
    holdout:{type:'boolean'},controls:{type:'boolean'},rest:{type:'boolean'},century:{type:'boolean'},
    check:{type:'boolean'},forage:{type:'boolean'},clinic:{type:'boolean'},intervene:{type:'boolean'},trace:{type:'string'},seed:{type:'string'},from:{type:'string'},through:{type:'string'},
    years:{type:'string',default:'10'}
  }});
  const years=Number(values.years);
  assert(Number.isSafeInteger(years)&&years>=1,'Choose a whole number of valley years.');
  const days=year*years,long=years===100&&values.rest;
  if(values.check)assert((long||years===10&&!values.rest)&&!values.trace&&!values.controls&&!values.intervene&&!values.century,
    'Check ten untreated years or one hundred years of rest.');
  if(values.forage||values.clinic){
    assert(!values.trace&&!values.holdout&&!values.rest&&!values.controls&&!values.intervene&&!values.check&&!values.century);
    assert(!(values.forage&&values.clinic));
    console.log(JSON.stringify(values.forage?forageRace():clinicRace(),null,2));
  }else if(values.century){
    assert(!values.trace&&!values.holdout&&!values.rest&&!values.controls&&!values.intervene);
    const seed=Number(values.seed??diagnosis[0]);
    assert(Number.isSafeInteger(seed)&&seed>=0&&seed<=0xffffffff);
    const [awake,rested]=['ticks','rest'].map(mode=>sample({seed,days:100*year,mode}));
    console.log(JSON.stringify({sameMarketHistory:awake.marketHistory===rested.marketHistory,
      awake:century(awake),rested:century(rested)},null,2));
    assert(!awake.cash.gaps&&!rested.cash.gaps,'Unexplained changes in crowns.');
    if(seed===diagnosis[0])assert.equal(awake.marketHistory,rested.marketHistory,'Review the changed rest control.');
  }else if(values.intervene){
    assert(!values.trace&&!values.holdout&&!values.rest&&!values.controls,'The intervention uses the real clock.');
    console.log(JSON.stringify(intervene(),null,2));
  }else if(values.trace){
    assert(!values.holdout&&!values.rest&&!values.controls,'Trace one workshop on the real clock.');
    const trace=traceWorkshop({seed:Number(values.seed),trade:values.trace,from:Number(values.from),through:Number(values.through)});
    console.log(JSON.stringify(trace,null,2));
  }else if(values.controls){
    assert(!values.holdout&&!values.rest,'Controls use the first diagnosis seed.');
    const worlds=[{},{mode:'rest'},{mode:'rest',bridge:true},{difficulty:'road'},
      {difficulty:'winter'},{seats:6}].map(options=>sample({seed:diagnosis[0],days,...options}));
    console.log(JSON.stringify({worlds},null,2));
  }else{
    const slots={},seeds=values.holdout?(long?lateHoldout:holdout):diagnosis,mode=values.rest?'rest':'ticks';
    const worlds=seeds.map((seed,i)=>sample({seed,days,mode},slots,i+1));
    const turnover=balance(worlds.map(w=>({history:w.history.map(row=>row.circulation),longest:w.longest})));
    const summary={lastYear:totals(worlds),turnover,account:await accountSize(slots)};
    if(long)summary.lastFive=lastFive(worlds);
    console.log(JSON.stringify({...summary,worlds:long&&values.check?worlds.map(century):worlds},null,2));
    if(values.check)assert(worlds.every(w=>w.cash.gaps===0),'Unexplained changes in crowns.');
    if(values.check&&long){
      const late=summary.lastFive;
      assert(late.active>=15&&late.missed<60&&late.sales>=164,'Late activity fell short.');
      assert(late.offers>0&&!late.daysWithOldCargo,'Check listed opportunities and stranded workshops.');
      // In years 96–100 before changing routines, 5.58 large stacks
      // per world kept the same level for a year and 192.65 units lay
      // above eight loads per stack. At least halve both measures.
      assert(turnover.unchanged*2<=5.58&&turnover.excess*2<=192.65,'Large persistent stockpiles returned.');
      assert(turnover.secondaryShare<25,'Alternate duties displaced a quarter of all ordinary work.');
      assert(turnover.arrived===turnover.announced&&turnover.announced>0,'Listed journeys did not arrive.');
    }else if(values.check)check(worlds,values.holdout);
  }
}
