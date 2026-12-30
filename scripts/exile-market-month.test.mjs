import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { addPlayer, command, createWorld, tick, restore } from '../experiments/exile/frontier/simulation.js';
import { householdDemand } from '../experiments/exile/frontier/market-needs.js';
import { openValley, forSeat } from '../experiments/exile/hf/host.js';
import { marketPage, pricePage } from '../experiments/exile/frontier/stall.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { PLACES } from '../experiments/exile/frontier/valley.js';
import { merchantRoutes } from '../experiments/exile/frontier/price-book.js';
import { lotQuote } from '../experiments/exile/frontier/economy.js';
import { goods } from '../experiments/exile/frontier/progress.js';
import { marker, moveCarriers, purchase, travellingWorkshops } from '../experiments/exile/frontier/wayfarers.js';
import { closeDue } from '../experiments/exile/hf/people-care.js';
import { marketMonth, summarize, years } from './exile-market-month.mjs';
import { compareControls, readControls, resumeControl, saveControl } from './exile-market-copy.mjs';
import { dawnRoutes } from './exile-market-roads.mjs';

test('the local prices explain a single missing ingredient before a shift starts',()=>{
  const w=openValley({seed:461,difficulty:'road'}),p=addPlayer(w,'p1');
  Object.assign(p,{x:PLACES.hill.x,z:PLACES.hill.z});
  Object.assign(w.market.hill,{grain:3,bread:0,wool:0,rope:8});
  p.bag.grain=5;
  const v=structuredClone(forSeat(w,p.id)),me=v.players[p.id],panel={good:'grain'};
  const view=()=>pricePage({w:v,p:me,panel});
  const state=()=>panelStateKey(v,me,'prices',panel);
  const hint=/Lev needs 5 more barley to bake\./;
  assert.match(marketPage({w:v,p:me,panel:{}}),/Compare Barley prices/);
  const shown=view(),idle=state();
  assert.match(shown,hint);
  const old=v.version;
  v.version=9;
  assert.doesNotMatch(view(),hint);
  assert.equal(view(),shown.replace('<small>Lev needs 5 more barley to bake.</small>',''),
    'the comparison adds no extra trade control');
  v.version=old;
  const lev=v.ensemble.lev;
  for(const detail of [null,{action:'sleep'},{task:'mill',until:100},{unavailable:true},
    {deceased:true},{finished:true}]){
    v.ensemble.lev=detail&&{...lev,...detail};
    assert.doesNotMatch(view(),hint);
    assert.notEqual(state(),idle);
  }
  v.ensemble.lev=lev;
  Object.assign(me,{x:PLACES.camp.x,z:PLACES.camp.z});
  assert.doesNotMatch(view(),hint);
  Object.assign(me,{x:p.x,z:p.z});
  const stock=v.market.hill;
  stock.bread=5;
  assert.doesNotMatch(view(),hint);
  Object.assign(stock,{bread:0,rope:2,wool:3});
  assert.doesNotMatch(view(),hint,'two competing shifts');
  v.ensemble.dena.task='haul';
  assert.doesNotMatch(view(),hint);
  v.ensemble.dena.task='';
  Object.assign(stock,{wool:2,bread:5});
  assert.doesNotMatch(view(),/Dena needs/,'two missing supplies');
  panel.good='wool';
  assert.doesNotMatch(view(),/Dena needs/);
  Object.assign(stock,{grain:8,bread:0});
  assert.match(view(),/Dena needs 1 more wool to twist rope\./);
  v.ensemble.lev={...lev,task:'mill',until:100};
  assert.doesNotMatch(view(),/Dena needs/,'the baker can use the same barley first');
  v.ensemble.lev=lev;
  stock.wool=3;
  assert.doesNotMatch(view(),/Dena needs/);

  // The existing local sale covers the measured shortfall without
  // promising that a worker will subsequently choose the job.
  const sale=lotQuote(w,p,'hill','grain','sell',5);
  assert(command(w,p.id,sale).ok);
  const after=forSeat(w,p.id);
  assert.equal(after.market.hill.grain,8);
  assert.doesNotMatch(pricePage({w:after,p:after.players[p.id],panel:{good:'grain'}}),/Lev needs/);
});

// Reduced market from the seed 461 study, dawn 49. These are the
// observed shelves, purses and flood. Neither clock nor trip advances.
function deepFord(){
  const w=openValley({seed:461,difficulty:'road'}),p=addPlayer(w,'p1');
  Object.assign(w,{weather:'rain',flood:.52,naturalFlood:.52});
  for(const id of ['mine','keep']){
    Object.assign(w.market[id],{grain:0,bread:0,meal:0,fish:0,coin:id==='mine'?606:650});
    w.consumption[id]={food:null};
  }
  Object.assign(w.market.mill,{grain:0,bread:17,meal:6,fish:8,coin:671});
  const cobbler=w.carriers.find(c=>c.trade==='cobbler');
  Object.assign(cobbler,{site:'mill',coin:4,meal:null});
  Object.assign(p,{x:PLACES.mill.x,z:PLACES.mill.z});
  return {w,p,cobbler};
}

test('a funded kitchen order waits for Bell Bridge while a player can carry the same bread across water',()=>{
  const {w,p,cobbler}=deepFord();
  const before=dawnRoutes(w),carrier=before.carriers.cobbler;
  assert.deepEqual(before.stalls.mill.supply.find(q=>q.to==='mine'),
    {to:'mine',key:'bread',units:2,price:14,fee:6});
  assert.deepEqual(carrier.actual.offers,[{to:'keep',key:'bread',units:2,fee:6}]);
  assert(!carrier.actual.destinations.includes('mine'));
  assert(!carrier.withPurse.destinations.includes('mine'));
  assert.equal(cobbler.count,0,'an offer cannot move bread');
  const route=merchantRoutes(w,p,'bread',9).find(q=>q.to==='mine');
  assert.deepEqual([p.bag.coin,route.bill.amount,route.bill.price,route.revenue,route.profit],[15,2,14,24,10]);
  assert.match(route.note,/King’s Ford · deep water, dismount/);

  const initial=p.bag.bread;
  assert(command(w,p.id,{...route.bill,to:'mine',estimate:route.revenue}).ok);
  assert.deepEqual([p.bag.coin,p.bag.bread,w.market.mill.bread,w.market.mine.bread],[1,initial+2,15,0]);
  // Place the traveller at the buyer. No one moved the bid in this arm.
  Object.assign(p,{x:PLACES.mine.x,z:PLACES.mine.z});
  assert.equal(command(w,p.id,lotQuote(w,p,'mine','bread','sell',2)).margin,10);
  assert.deepEqual([p.bag.coin,p.bag.bread,w.market.mine.bread],[25,initial,2]);

  // Rewind. Build instead, without buying or holding any bread.
  const {w:other,p:builder,cobbler:waiting}=deepFord();
  Object.assign(builder,{x:PLACES.crossing.x,z:PLACES.crossing.z});
  Object.assign(builder.bag,{wood:8,stone:3});
  assert(command(other,builder.id,{kind:'build',id:'bridge',rank:0}).ok);
  assert.deepEqual([builder.bag.wood,builder.bag.stone,other.built.bridge],[0,0,1]);
  const after=dawnRoutes(other).carriers.cobbler;
  assert.deepEqual(after.actual,carrier.withBridge);
  assert.deepEqual(after.actual.offers.find(q=>q.to==='mine'),{to:'mine',key:'bread',units:2,fee:6});
  assert.deepEqual([waiting.coin,waiting.count,other.market.mill.bread,other.market.mine.bread],[4,0,17,0]);
});

test('Camp pays road wages in addition to local receipts, only on stone used',()=>{
  for(const [weather,stone,used,arrived] of [
    ['clear',7,1,true],['rain',3,2,true],['rain',1,1,true],
    ['storm',2,2,true],['storm',0,0,true],['clear',7,0,false]
  ]){
    const w=createWorld({seed:81283,difficulty:'road',full:true,lived:true,hf:'5.2.0'});
    addPlayer(w,'p1');
    Object.assign(w.market.camp,{coin:229,stone,wood:9,grain:9});
    const study=marketMonth(w,['p1']);
    w.weather=weather;w.day=2;w.tick=w.dayLength;
    Object.assign(w.caravan,{arrived,count:5,recalled:false});
    w.consumption=Object.fromEntries(Object.keys(w.market).map(s=>[s,{food:'grain',used:1,wanted:1}]));
    householdDemand(w,'camp',[]);
    const q=w.consumption.camp;
    assert.equal(q.local,12);
    assert.equal(q.road?.used??0,used);
    w.market.camp.coin+=q.local;
    assert.deepEqual([w.market.camp.stone,w.market.camp.coin],[stone-used,241-4*used]);
    w.market.hill.coin--;
    assert.throws(()=>study.dawn(w),/Unexplained crowns/);
    w.market.hill.coin++;
    if(used){
      const repair=q.road;
      delete q.road;
      assert.throws(()=>study.dawn(w),/Unexplained crowns/);
      q.road=repair;
    }
    const {gain,wages,gap}=study.dawn(w);
    assert.deepEqual([gain,wages,gap],[12,4*used,0]);
  }
});

function setup(){
  const w=createWorld({difficulty:'road',seed:1}),players=['p1','p2'];
  for(const id of players)addPlayer(w,id);
  const study=marketMonth(w,players);
  return {w,study};
}

test('two dawns on the road count the fee and loading meal once, including a refund or a delivery',()=>{
  for(const lost of [false,true]){
    const w=createWorld({seed:461,full:true,difficulty:'road'});
    addPlayer(w,'p1');
    w.consumption=Object.fromEntries(Object.keys(w.market).map(s=>[s,{wanted:1,used:1,food:'grain'}]));
    const length=w.dayLength,rows=[];
    let study=marketMonth(w,['p1']);
    function close(){
      w.dayTime=length-1;w.tick=w.day*length-1;
      study.close(w);
      w.tick++;w.day++;w.dayTime=0;
      const market=study.dawn(w);
      rows.push({day:market.day,market,samples:0,elapsedMs:0,threadMs:0,over50Ms:0,maxMs:0,room:{rowBytes:1,observedHeapPeak:1}});
      return market;
    }
    close();
    const c=w.carriers[0],id=marker(c.trade);
    c.site='mill';c.meal='grain';
    const mine=w.market.mine,stock=mine.bread,cash=mine.coin;
    purchase(w,c,{key:'bread',spent:14,units:2,fee:6},'mine');
    c.trip={depart:length+80,end:length+180,stoppedAt:length+100,to:'mine',hire:{price:14,fee:6}};
    const booked=close();
    assert.deepEqual([booked.receipts,booked.kitchens,booked.net,booked.workshopMeals],[6,0,6,1]);
    // Restart the observer on the same opening as a continued benchmark.
    study=marketMonth(w,['p1']);
    const held=close();
    assert.deepEqual([held.receipts,held.kitchens,held.net,held.workshopMeals],[0,0,0,0]);
    if(lost)closeDue(w,{endings:{[id]:1},posts:{[id]:{}},crew:[id]},1);
    else{
      delete c.trip.stoppedAt;
      c.trip.delay=2*length;c.trip.depart+=2*length;c.trip.end+=2*length;
      w.tick=c.trip.end;w.dayTime=180;
      moveCarriers(w);
      assert.equal(c.receipt.hire.ordered,2);
      assert.equal(c.receipt.earned,6,'the delivery still records the original fee');
    }
    const end=close();
    assert.deepEqual([end.receipts,end.kitchens,end.net,end.workshopMeals],[0,lost?0:2,lost?-6:0,0]);
    assert.equal(mine.bread,stock+(lost?0:2));
    assert.equal(mine.coin,cash-14-(lost?0:6));
    const {workshops:q}=years(rows)[0];
    assert.equal(q.gross,6);
    assert.equal(q.refunds??0,lost?6:0);
    assert.equal(q.stockCost,0);
    assert.equal(q.paid,lost?0:1);
    // Counting only the arrival would lose the advance from day two.
    booked.trades[c.trade].earned=0;
    assert.throws(()=>years(rows),/Day 2 .* costs/);
  }
});

test('The paired observer samples settled goods before dawn and household receipts after it',()=>{
  const {w,study}=setup();
  const opening=travellingWorkshops().reduce((n,c)=>n+c.coin,0);
  const firstLoad=opening-w.carriers.reduce((n,c)=>n+c.coin,0);
  assert(firstLoad>0);
  assert.throws(()=>study.close(w));
  while(w.dayTime<w.dayLength-1)tick(w);
  const before=JSON.stringify(w);
  const count=Object.values(w.market).flatMap(m=>goods.map(k=>m[k])).reduce((a,b)=>a+b);
  const listed=Object.values(w.market).filter(m=>m.grain>0).length;
  study.close(w);
  assert.equal(JSON.stringify(w),before);
  tick(w);
  const raw=JSON.stringify(w),other=restore(raw);
  const row=study.dawn(other);
  assert.equal(row.day,1);
  assert.equal(row.stock,count);
  assert.equal(row.gap,0);
  assert.equal(JSON.stringify(other),raw);
  assert.equal(row.journeys,other.carriers.filter(c=>c.receipt?.day===1).length);
  assert.equal(row.units,other.carriers.reduce((n,c)=>n+c.sales,0));
  const sample=summarize([row]);
  assert.equal(sample.workshops.marketUnits,row.units);
  assert.equal(sample.workshops.stockCost,firstLoad);
  assert.equal(sample.workshops.mealCost,0);
  assert.equal(opening+row.net-row.personal,row.workshopCrowns);
  const sum=(rows,key)=>Object.values(rows).reduce((n,item)=>n+item[key],0);
  assert.equal(sum(row.shelves,'stock'),count);
  assert.equal(sum(row.shelves,'food'),row.food);
  assert.equal(sum(row.shelves,'coin'),row.stallCrowns);
  assert.equal(sum(row.trades,'coin'),row.workshopCrowns);
  assert.equal(sum(row.trades,'units'),row.units+row.kitchens);
  assert.equal(sum(row.trades,'held'),row.cargo);
  assert.equal(sum(sample.distribution.trades,'paid'),row.paid);
  assert.equal(sum(sample.distribution.trades,'gross'),row.receipts);
  assert.equal(sum(sample.distribution.trades,'net'),row.net);
  assert.equal(sum(sample.distribution.trades,'personal'),row.personal);
  assert.equal(sum(sample.distribution.trades,'mealMarks'),row.workshopMeals);
  assert.equal(sum(sample.distribution.posts,'productive'),row.posts);
  assert.equal(sample.distribution.barley.offers,listed);
  assert.equal(sample.distribution.barley.out,Object.keys(w.market).length-listed);
  const key=Object.keys(row.trades)[0];
  const days=[0,0,3,0].map((units,i)=>({...row,day:i+1,gain:0,wages:0,
    trades:{...row.trades,[key]:{site:'camp',units,coin:50+i}}}));
  assert.deepEqual(summarize(days).distribution.trades[key],{
    cash:{min:50,max:53,end:53},paid:1,longestUnpaid:2,sites:1,
  });
  assert.doesNotMatch(JSON.stringify(row),/"(?:p1|p2|story|turn|body|profile|choices|dialogue|people|title|encounters)"/);
  assert.throws(()=>study.dawn(other));
  while(other.dayTime<other.dayLength-1)tick(other);
  study.close(other);
  tick(other);
  const next=study.dawn(other);
  const two=summarize([row,next]);
  assert(two.workshops.mealCost>0);
  assert.equal(opening+two.workshops.net-two.workshops.personal,next.workshopCrowns);
  assert.equal(two.workshops.gross-two.workshops.stockCost,two.workshops.net);
  const logs=[row,next].map(m=>({day:m.day,market:m,samples:w.dayLength,
    elapsedMs:15,threadMs:12,over50Ms:0,maxMs:3,room:{rowBytes:470-m.day,observedHeapPeak:765}}));
  const [year]=years(logs);
  assert(!('lives' in year));
  assert.equal(year.days,2);
  assert.equal(year.ticks.samples,w.dayLength*2);
  assert.equal(year.close.purses,next.workshopCrowns);
  assert.equal(year.workshops.gross,two.workshops.gross);
  assert.deepEqual(year.room,{rowBytes:468,peakBytes:469,observedHeapPeak:765});
  // Aggregate cash still balances if one traveller takes another's crown.
  const diverted=structuredClone(logs);
  diverted[1].market.trades.joiner.coin++;
  diverted[1].market.trades.tailor.coin--;
  assert.throws(()=>years(diverted),/Day 2 · joiner purse/);

  const counted=logs.map((q,i)=>{
    const readings=n=>({total:n,alive:n,downed:0,hungry:0,critical:0,minHealth:.98,maxDebtHours:2,leadMinutes:0});
    const posts={...readings(8),hungry:1};
    const workshops={...readings(6),alive:6-i,downed:1,critical:1,minHealth:.21,leadMinutes:24.8-i};
    const kitchens={stock:4-i,served:1+i,short:1,fromStalls:4,fromGranary:1,gifts:0};
    return {...q,lives:{posts,workshops,civilians:readings(7),road:readings(6),kitchens}};
  });
  const {lives}=years(counted)[0];
  assert.equal(lives.observations,2);
  assert.equal(lives.lastDawn,3);
  assert.equal(lives.firstLossDawn,3);
  assert.equal(lives.alive,26);
  assert.equal(lives.downed,1);
  assert.equal(lives.maxLeadMinutes,24.8);
  assert.equal(lives.roles.posts.hungryReadings,2);
  assert.equal(lives.roles.workshops.criticalReadings,2);
  assert.equal(lives.roles.workshops.liveReadings,11);
  assert.equal(lives.kitchens.served,2,'the kitchen counters are cumulative');
  assert.equal(lives.kitchens.lastShortDay,1);
  const partial=years([counted[0],logs[1]])[0].lives;
  assert.equal(partial.observations,1);
  assert.equal(partial.firstLossDawn,null);
  assert.equal(partial.lastDawn,2,'a missing census must never be filled forward');
  const wrong=structuredClone(counted);
  wrong[1].lives.kitchens.served++;
  assert.throws(()=>years(wrong),/road kitchen/);
  wrong[1].lives.kitchens.served--;
  wrong[1].lives.workshops.downed=6;
  assert.throws(()=>years(wrong),/workshops census/);
});

test('Late meals stay separate from loading capacity. A prior receipt cannot fund a new day.',()=>{
  const {w,study}=setup();
  while(w.dayTime<w.dayLength-1)tick(w);
  const dawn=restore(JSON.stringify(w));
  const [delivered,waiting]=w.carriers;
  delivered.meal=null;
  delivered.receipt={day:1,key:'grain',units:2,earned:11,supper:{key:'fish',price:5}};
  waiting.receipt={day:0,key:'wool',units:1,earned:9,supper:{key:'bread',price:4}};
  Object.assign(waiting,{key:'rope',count:2,trip:{to:'marsh'}});
  study.close(w);
  delivered.receipt.supper.price=0;
  waiting.trip.to='camp';
  tick(dawn);
  const row=study.dawn(dawn);
  const a=row.trades[delivered.trade],b=row.trades[waiting.trade];
  assert.deepEqual([a.meal,a.earned,a.supper],[null,11,{key:'fish',price:5}]);
  assert.deepEqual([b.earned,b.units,b.supper,b.held,b.heldKey,b.road],[0,0,null,2,'rope','marsh']);
  const trades=summarize([row]).distribution.trades;
  const x=trades[delivered.trade],y=trades[waiting.trade];
  assert.deepEqual([x.gross,x.mealMarks,x.suppers,x.supperCost],[11,0,1,5]);
  assert.deepEqual([y.gross,y.daysWithCargo,y.daysOnRoad],[0,1,1]);
});

test('An unexplained crown fails the audit. Correcting it leaves a usable observer.',()=>{
  const {w,study}=setup();
  const missing=marketMonth(w,['p1','p2']);
  while(w.day===1)tick(w);
  w.market.hill.coin++;
  assert.throws(()=>study.dawn(w),/Unexplained crowns/);
  w.market.hill.coin--;
  const row=study.dawn(w);
  assert.equal(row.stock,undefined,'A rest-only measurement has no pre-dawn report');
  assert.deepEqual(row,missing.dawn(w));
});

test('The board distinguishes a blocked kitchen delivery from a lack of working capital',()=>{
  const w=createWorld({seed:1,difficulty:'road',full:true});
  w.flood=w.naturalFlood=.52;
  const c=w.carriers[0];
  c.site='hill';c.coin=0;
  w.consumption.fort={food:null};
  Object.assign(w.market.fort,{grain:0,bread:0,fish:0,meal:0});
  const before=JSON.stringify(w);
  const report=dawnRoutes(w),q=report.carriers[c.trade];
  assert.equal(JSON.stringify(w),before);
  assert.deepEqual(report.requests,['fort']);
  assert.equal(report.stalls.hill.supply[0].to,'fort');
  assert.deepEqual(q.actual.destinations.sort(),['camp','crossing','mine']);
  assert.deepEqual(q.actual.offers,[]);
  assert.deepEqual(q.withPurse.offers,[]);
  assert.equal(q.withBridge.destinations.length,8);
  assert.deepEqual(q.withBridge.offers,[{to:'fort',key:'grain',units:2,fee:6}]);
  w.built.bridge=1;
  const actual=dawnRoutes(w).carriers[c.trade];
  assert.deepEqual(actual.actual,q.withBridge);
  assert.equal(actual.withBridge,undefined);
  assert.equal(c.coin,0);
  assert.equal(c.trip,null);
});

test('Split and uninterrupted synthetic traces match. Refuse a reused copy or the wrong dawn.',t=>{
  const dir=mkdtempSync(join(tmpdir(),'alder-market-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const path=name=>join(dir,name);
  const digest=text=>createHash('sha256').update(text).digest('hex');
  const setup={version:10,mode:'tick',seed:1,difficulty:'road',opening:'prime',seats:6};
  const saved={world:JSON.stringify({tick:6000})},text=JSON.stringify(saved);
  const one={day:1,market:{day:1,gap:0,stock:99},paired:digest(text),world:digest(saved.world),build:'test'};
  const two={day:2,market:{day:2,gap:0,stock:95},paired:digest('later'),build:'test'};
  function report(name,rows,extra={}){
    writeFileSync(path(name),[{...setup,days:rows.length,...extra},...rows].map(q=>JSON.stringify(q)).join('\n'));
    return path(name);
  }
  const a=report('start',[one]);
  const b=report('next',[two],{first:2,previous:one.paired});
  const all=report('both',[one,two]);
  assert.equal(readControls([a,b]).trace,readControls([all]).trace);
  assert.throws(()=>readControls([a,a]),/Unmatched dawn/);
  assert.throws(()=>readControls([b]),/Start with day one/);
  assert.throws(()=>readControls([a,report('fork',[two],{first:2,previous:two.paired})]),/Unmatched dawn/);
  assert.throws(()=>readControls([a,report('fronts',[two],{first:2,previous:one.paired,weatherFronts:true})]),/Different weatherFronts/);
  assert.throws(()=>readControls([a,report('package',[{...two,hf:'other'}],{first:2,previous:one.paired})]),/Different engine package/);
  const file=path('first.gz');
  assert.equal(resumeControl(undefined,undefined,setup),undefined);
  assert.throws(()=>saveControl(file,text,two.paired),/Wrong dawn/);
  saveControl(file,text,one.paired);
  assert.equal(statSync(file).mode&0o077,0);
  assert.throws(()=>saveControl(file,text,one.paired),{code:'EEXIST'});
  assert.deepEqual(resumeControl(file,a,setup),{saved,first:2,previous:one.paired});
  assert.throws(()=>resumeControl(file,b,setup),/copy and benchmark output differ/);
  assert.throws(()=>resumeControl(file,a,{...setup,seed:2}),/Different seed/);
  assert.throws(()=>resumeControl(file,a,{...setup,weatherFronts:true}),/Different weatherFronts/);
  assert.throws(()=>resumeControl(file,a,{...setup,project:'granary'}),/Different first morning/);
  assert.throws(()=>resumeControl(file,a,{...setup,edition:'5.2.0'}),/Different edition/);
  const current={...setup,lived:true,edition:'5.2.0'};
  const learning={...one,hf:'@adam0white/human-framework@5.2.0'};
  const earlier={...one,hf:'@adam0white/human-framework@5.1.3'};
  assert.throws(()=>readControls([report('old-run',[earlier],current)]),/Wrong engine for this edition/);
  assert.equal(readControls([report('new-run',[learning],current)]).options.edition,'5.2.0');
  assert.throws(()=>resumeControl(file,undefined,setup),/Give both/);
});

test('a paired engine check rejects a silent actor change even when every market still agrees',t=>{
  const dir=mkdtempSync(join(tmpdir(),'alder-engines-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const digest=text=>createHash('sha256').update(text).digest('hex');
  function study(name,{body='opaque content',rate=7,earned=4,seed=1}={}){
    const input=join(dir,name+'.gz'),log=join(dir,name+'.log');
    const setup={version:10,mode:'tick',seed,seats:1,opening:'prime',difficulty:'road',ticksPerDay:6000,days:1};
    const engine={package:'test-'+name,build:digest(name)};
    const actor={h:{revision:23},copy:{engine,body:'unchanged'}};
    const world=JSON.stringify({tick:6000});
    const text=JSON.stringify({world,post:actor,extra:{civilians:{...actor,copy:{engine,body}}}});
    const row={day:1,world:digest(world),paired:digest(text),hf:engine.package,build:engine.build.slice(0,12),
      market:{day:1,stock:6,gap:0,earned},elapsedMs:rate,threadMs:rate-1};
    saveControl(input,text,row.paired);
    writeFileSync(log,[setup,row].map(q=>JSON.stringify(q)).join('\n'));
    return [input,log];
  }
  const base=study('base');
  const pass=compareControls(base,study('fast',{rate:3}));
  assert(pass.match);
  assert.notEqual(pass.before.trace,pass.after.trace);
  assert.notEqual(pass.before.build,pass.after.build);
  assert.equal(pass.after.elapsedMs,3);
  const hidden=compareControls(base,study('mutated',{body:'changed content'}));
  assert(!hidden.match);
  assert.deepEqual(hidden.end.civilians,{host:true,body:false});
  assert.deepEqual(hidden.firstDifference,{});
  assert.doesNotMatch(JSON.stringify(hidden),/content/);
  const ledger=compareControls(base,study('receipt',{earned:5}));
  assert(!ledger.match);
  assert.deepEqual(ledger.firstDifference,{market:1});
  assert.throws(()=>compareControls(base,study('elsewhere',{seed:11})),/Different seed/);
});
