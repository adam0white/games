// Observations for the kernel benchmark and its paired, faster revision 9
// control. Both use 20 Hz, identical geography, weather and idle seats.
// Measurements belong to synthetic worlds. Never publish the seats or runs.
import assert from 'node:assert/strict';
import { compareControls, readControls } from './exile-market-copy.mjs';
import { foodYear } from './exile-food-flow.mjs';
import { goods } from '../experiments/exile/frontier/progress.js';
import { merchantRoutes } from '../experiments/exile/frontier/price-book.js';
import { quote } from '../experiments/exile/frontier/economy.js';
import { onDuty } from '../experiments/exile/frontier/attendance.js';
import { travellingWorkshops } from '../experiments/exile/frontier/wayfarers.js';
import { roadPay } from '../experiments/exile/frontier/market-needs.js';

const sum=(rows,f)=>rows.reduce((n,r)=>n+f(r),0);
const round=n=>Math.round(n*100)/100;
const coin=m=>m.coin;
const food=['grain','bread','fish','meal'];
const cash=w=>sum(Object.values(w.market),coin)+sum(w.carriers,coin)+sum(Object.values(w.players),p=>p.bag.coin)+
  (w.residents.mara?.purse??0);
const maxEntry=rows=>rows.reduce((best,row)=>row.units>best.units?row:best);
// On the first projected morning the market has already loaded its
// cargo. Undo only the advance in this observation. The opening home
// meal cost nothing. On every later day compare one close to the next.
const balances=(w,initial=false)=>Object.fromEntries(w.carriers.map(c=>[c.trade,
  initial&&w.version===9&&w.day===1?{coin:c.coin-c.earnings,earned:0}:
    {coin:c.coin,earned:c.earnings,carrying:w.version===10&&!!c.trip,fee:c.trip?.hire?.fee??0}]));

// The projected rules preload cargo and workshop breakfasts at dawn.
// Full lives decide later. Inspect the same shelves just before the next
// opening, while both models still have today's report. Only the new
// dawn can tell us whether each household actually served breakfast.
function beforeDawn(w,prior){
  const stalls=Object.entries(w.market);
  const cells=stalls.flatMap(([site,m])=>goods.map(key=>({site,key,units:m[key]})));
  const reports=w.carriers.flatMap(c=>c.receipt?.day===w.day?[c.receipt]:[]);
  const posts=Object.values(w.residents);
  const till=stalls.map(([,m])=>m.coin),purse=w.carriers.map(coin);
  const useful=id=>onDuty(w,id)?.finished;
  const shelves=Object.fromEntries(stalls.map(([site,m])=>[site,{
    coin:m.coin,stock:sum(goods,k=>m[k]),food:sum(food,k=>m[k]),
    barley:m.grain?quote(w,null,site,'grain').buy:null,
  }]));
  const made=Object.fromEntries(Object.entries(w.residents).map(([id,r])=>[id,r.contribution]));
  const trades=Object.fromEntries(w.carriers.map(c=>{
    const r=c.receipt?.day===w.day?c.receipt:null;
    const start=prior[c.trade],net=c.earnings-start.earned;
    // A kitchen pays at loading. A delayed receipt closes the journey,
    // without paying a second time. A lost trip refunds just its fee.
    const advance=start.carrying?0:c.trip?.hire?.fee??0;
    const refund=start.fee&&!c.trip&&!r?start.fee:0;
    const roadWage=w.consumption.camp?.road?.hand===c.trade?roadPay:0;
    const earned=advance+(r?.hire?.ordered?0:r?.earned??0)+roadWage;
    return [c.trade,{site:c.site,coin:c.coin,units:r?.units??0,earned,
      ...roadWage?{roadWage}:{},
      ...advance?{advance}:{},...refund?{refund}:{},...r?.hire?.ordered?{ordered:r.hire.ordered}:{},
      net,personal:net-(c.coin-start.coin),
      meal:start.carrying?null:c.meal,supper:r?.supper?{key:r.supper.key,price:r.supper.price}:null,
      held:c.count,...c.count?{heldKey:c.key}:{},...c.trip?{road:c.trip.to}:{},
      ...r?{job:r.forage?'field':r.hire?'kitchen':r.key?'market':'walk',key:r.key}:{},
      ...r?.handoff?{handoff:r.handoff}:{} }];
  }));
  const refunds=sum(Object.values(trades),q=>q.refund??0);
  return {
    day:w.day,season:w.season,weather:w.weather,
    shelves,trades,made,
    stock:sum(cells,q=>q.units),excess:sum(cells,q=>Math.max(0,q.units-24)),
    empty:cells.filter(q=>!q.units).length,largest:maxEntry(cells),
    food:sum(stalls,([,m])=>sum(food,k=>m[k])),
    dry:stalls.filter(([,m])=>!food.some(k=>m[k])).map(([site])=>site),
    stallCrowns:sum(stalls,([,m])=>m.coin),lowestTill:Math.min(...till),thinTills:till.filter(n=>n<24).length,
    workshopCrowns:sum(w.carriers,coin),highestPurse:Math.max(...purse),lowestPurse:Math.min(...purse),
    cargo:sum(w.carriers,c=>c.count),workshopMeals:Object.values(trades).filter(c=>c.meal).length,
    net:sum(Object.values(trades),d=>d.net),personal:sum(Object.values(trades),d=>d.personal),
    posts:posts.filter(r=>r.contribution>0).length,produced:sum(posts,r=>r.contribution),
    journeys:reports.length,paid:reports.filter(r=>r.units).length,
    units:sum(reports,r=>r.hire?0:r.units),receipts:sum(Object.values(trades),q=>q.earned),...refunds?{refunds}:{},
    kitchens:sum(reports,r=>r.hire?r.units:0),gathered:sum(reports,r=>r.forage?.found??0),
    lodging:sum(reports,r=>r.lodging??0),repairs:sum(reports,r=>r.repair?.price??0),
    suppers:reports.filter(r=>r.supper).length,supperCost:sum(reports,r=>r.supper?.price??0),
    recalls:Number(w.caravan.recalled),arrived:Number(w.caravan.arrived),
    rope:Number(!!useful('dena')),bread:Number(!!useful('lev')),
  };
}

// A prosperous valley can still have one workshop without a buyer for
// weeks. A streak includes days without a journey. Measure a paid stop
// from the delivery receipt rather than a change in the purse balance.
function distribution(rows){
  const range=values=>({min:Math.min(...values),max:Math.max(...values),end:values.at(-1)});
  const by=(key,f)=>Object.fromEntries(Object.keys(rows[0][key]).map(id=>
    [id,f(rows.map(r=>r[key][id]),id)]));
  function quiet(values){
    let gap=0,longest=0;
    for(const n of values){
      gap=n?0:gap+1;
      longest=Math.max(longest,gap);
    }
    return longest;
  }
  const listed=rows.flatMap(r=>Object.values(r.shelves).map(s=>s.barley));
  const asks=listed.filter(Number.isInteger);
  return {
    barley:{out:listed.filter(x=>x===null).length,offers:asks.length,
      ...asks.length?{low:Math.min(...asks),high:Math.max(...asks),mean:round(sum(asks,n=>n)/asks.length)}:{}},
    stalls:by('shelves',(days,site)=>({
      cash:range(days.map(coin)),food:range(days.map(d=>d.food)),
      stock:range(days.map(d=>d.stock)),misses:rows.filter(r=>r.missed.includes(site)).length,
    })),
    trades:by('trades',days=>({cash:range(days.map(coin)),paid:days.filter(d=>d.units).length,
      longestUnpaid:quiet(days.map(d=>d.units)),sites:new Set(days.map(d=>d.site)).size,
      ...days[0].net===undefined?{}:{
        gross:sum(days,d=>d.earned),net:sum(days,d=>d.net),personal:sum(days,d=>d.personal),
        mealMarks:days.filter(d=>d.meal).length,
        suppers:days.filter(d=>d.supper).length,supperCost:sum(days,d=>d.supper?.price??0),
        daysWithCargo:days.filter(d=>d.held).length,daysOnRoad:days.filter(d=>d.road).length,
      }})),
    posts:by('made',days=>({productive:days.filter(n=>n>0).length,longestIdle:quiet(days)})),
  };
}

export function marketMonth(w,people){
  let opening=cash(w),day=w.day,evening;
  let prior=balances(w,true),settled;
  const ticks=w.dayLength;
  return {
    close(world){
      assert.equal(world.dayTime,ticks-1);
      assert.equal(world.day,day);
      evening=beforeDawn(world,prior);
      settled=balances(world);
    },
    dawn(world){
      assert.equal(world.dayTime,0);
      assert.equal(world.day,day+1);
      const needs=Object.entries(world.consumption);
      assert.equal(needs.length,Object.keys(world.market).length);
      const gain=sum(needs,([,q])=>Math.max(0,q.local??0));
      // Camp pays the road crew separately from the household settlement.
      // A shift paid into a tracked purse is a transfer, like a sale.
      const repair=world.consumption.camp?.road;
      const roadWages=roadPay*((repair?.used??0)-Number(!!repair?.hand));
      const wages=sum(needs,([,q])=>Math.max(0,-(q.local??0)))+roadWages;
      const crowns=cash(world);
      const gap=crowns-opening-gain+wages;
      assert.equal(gap,0,'Unexplained crowns on day '+day);
      const bids=merchantRoutes(world,world.players[people[0]]);
      const row={
        ...(evening??{day}),crowns,gain,wages,gap,
        missed:needs.filter(([,q])=>!q.food).map(([id])=>id),
        unfilled:sum(needs,([,q])=>q.wanted-q.used-Number(!!q.second)),
        bids:bids.length,margin:bids[0]?.profit??0,down:people.filter(id=>world.players[id].health<=0).length,
      };
      day++;
      opening=crowns;
      prior=settled??balances(world);
      settled=undefined;
      evening=undefined;
      return row;
    },
  };
}

// All sales count actual units at settlement. Gross workshop receipts
// include fees for hired kitchen jobs. A meal mark describes capacity at
// loading. A later breakfast, picked grain or supper need no such mark.
export function summarize(rows){
  assert(rows.length>0);
  const total=k=>sum(rows,r=>r[k]);
  const refunds=sum(rows,r=>r.refunds??0);
  const average=k=>round(total(k)/rows.length);
  const last=rows.at(-1),first=rows[0];
  const tally=key=>{
    const bySite={};
    for(const r of rows)for(const site of r[key])bySite[site]=(bySite[site]??0)+1;
    return bySite;
  };
  const initial=first.crowns-first.gain+first.wages;
  assert.equal(initial+total('gain')-total('wages'),last.crowns);
  return {
    first:first.day,last:last.day,days:rows.length,
    shelves:{mean:average('stock'),food:average('food'),empty:average('empty'),above24:average('excess'),
      peak:maxEntry(rows.map(r=>({...r.largest,day:r.day}))),dry:tally('dry')},
    households:{missed:tally('missed'),unfilled:total('unfilled'),productivePosts:total('posts'),
      units:total('produced'),ropeShifts:total('rope'),breadShifts:total('bread')},
    workshops:{journeys:total('journeys'),paid:total('paid'),marketUnits:total('units'),
      kitchenUnits:total('kitchens'),gross:total('receipts'),fieldUnits:total('gathered'),
      ...first.suppers===undefined?{}:{lodging:total('lodging'),repairs:total('repairs'),
        suppers:total('suppers'),supperCost:total('supperCost')},
      ...first.net===undefined?{}:{net:total('net'),...refunds?{refunds}:{},stockCost:total('receipts')-refunds-total('net'),
        personal:total('personal'),mealCost:total('personal')-total('lodging')-total('repairs')},
      mealMarks:total('workshopMeals'),meanCargo:average('cargo')},
    money:{initial,householdReceipts:total('gain'),wages:total('wages'),closing:last.crowns,gap:total('gap'),
      meanTillTotal:average('stallCrowns'),minTill:Math.min(...rows.map(q=>q.lowestTill)),
      tillDaysBelow24:total('thinTills'),meanPurseTotal:average('workshopCrowns'),
      richest:Math.max(...rows.map(q=>q.highestPurse)),poorest:Math.min(...rows.map(q=>q.lowestPurse)),
      topShare:total('workshopCrowns')?round(100*total('highestPurse')/total('workshopCrowns')):null},
    travel:{recalls:total('recalls'),arrived:total('arrived'),
      offers:total('bids'),daysWithOffer:rows.filter(q=>q.bids).length,bestDailyMargin:average('margin'),
      dawnsWithFallenSeats:rows.filter(q=>q.down>0).length},
    ...first.made?{distribution:distribution(rows)}:{},
  };
}

// The row for day 1 closes at dawn on day 2. Synthetic HF clocks can
// lead the player clock. A sampled loss does not tell us its exact tick.
function census(batch,losses){
  const seen=batch.filter(r=>r.lives);
  if(!seen.length)return {};
  const last=seen.at(-1);
  const out={observations:seen.length,lastDawn:last.day+1,total:0,alive:0,downed:0,
    maxLeadMinutes:0,firstLossDawn:null,roles:{}};
  const count=n=>Number.isSafeInteger(n)&&n>=0;
  for(const role of ['posts','workshops','civilians','road','raid']){
    const samples=[];
    for(const {day,lives} of seen){
      const q=lives[role];
      if(!q&&['road','raid'].includes(role))continue;
      assert(q&&count(q.total)&&count(q.alive)&&q.alive<=q.total&&
        [q.downed,q.hungry,q.critical].every(n=>count(n)&&n<=q.alive)&&
        (!q.alive||Number.isFinite(q.minHealth)&&q.minHealth>=0&&q.minHealth<=1&&
          Number.isFinite(q.maxDebtHours)&&q.maxDebtHours>=0)&&
        Number.isFinite(q.leadMinutes)&&q.leadMinutes>=0,'Day '+day+' · '+role+' census');
      if(q.alive<q.total&&!losses.has(role))losses.set(role,day+1);
      out.maxLeadMinutes=Math.max(out.maxLeadMinutes,q.leadMinutes);
      samples.push(q);
    }
    if(!samples.length)continue;
    const end=last.lives[role],living=samples.filter(q=>q.alive);
    for(const k of ['total','alive','downed'])out[k]+=end?.[k]??0;
    out.roles[role]={
      total:end?.total??0,alive:end?.alive??0,downed:end?.downed??0,
      liveReadings:sum(samples,q=>q.alive),hungryReadings:sum(samples,q=>q.hungry),
      criticalReadings:sum(samples,q=>q.critical),firstLossDawn:losses.get(role)??null,
      minHealth:living.length?Math.min(...living.map(q=>q.minHealth)):null,
      maxDebtHours:living.length?Math.max(...living.map(q=>q.maxDebtHours)):null,
    };
  }
  if(losses.size)out.firstLossDawn=Math.min(...losses.values());
  for(const {day,lives} of seen){
    if(!lives.kitchens)continue;
    // These are cumulative, except for the remaining stock. "short"
    // means the last date someone needed food while the pot was empty.
    const {stock,served,short,fromStalls,fromGranary,gifts}=lives.kitchens;
    assert([stock,served,short,fromStalls,fromGranary,gifts].every(count)&&
      stock+served===fromStalls+fromGranary+gifts&&short<=day+1,'Day '+day+' · road kitchen ledger');
    if(day===last.day)out.kitchens={stock,served,lastShortDay:short||null,fromStalls,fromGranary,gifts};
  }
  return {lives:out};
}

// Reuse complete kernel reports. Count a person with no paid stop even
// if other workshops were busy. Carry each purse across batch boundaries.
export function years(rows){
  const purses=new Map(travellingWorkshops().map(c=>[c.trade,c.coin]));
  for(const [index,{day,market:m}] of rows.entries()){
    assert.equal(day,index+1);
    if(index)assert.equal(m.crowns,rows[index-1].market.crowns+m.gain-m.wages,'Day '+day+' crowns');
    assert.equal(Object.keys(m.trades).length,purses.size);
    for(const [trade,start] of purses){
      const q=m.trades[trade],label='Day '+day+' · '+trade;
      assert.ok(q&&q.personal>=0&&q.earned-(q.refund??0)>=q.net,label+' costs');
      assert.equal(q.coin,start+q.net-q.personal,label+' purse');
      purses.set(trade,q.coin);
    }
    const trades=Object.values(m.trades);
    assert.equal(sum(trades,coin),m.workshopCrowns);
    assert.equal(sum(trades,c=>c.personal),m.personal);
    assert.equal(sum(trades,c=>c.net),m.net);
    assert.equal(sum(trades,c=>c.earned),m.receipts);
    assert.equal(sum(trades,c=>c.refund??0),m.refunds??0);
    assert.ok(m.personal>=m.supperCost+m.lodging+m.repairs);
    const stalls=Object.values(m.shelves);
    assert.equal(sum(stalls,coin),m.stallCrowns);
    assert.equal(sum(stalls,s=>s.food),m.food);
    assert.equal(sum(stalls,s=>s.stock),m.stock);
  }
  const report=[],losses=new Map();
  for(let from=0;from<rows.length;from+=16){
    const batch=rows.slice(from,from+16),last=batch.at(-1),m=last.market;
    const {first,days,workshops,households,money,shelves,distribution}=summarize(batch.map(r=>r.market));
    const total=k=>round(sum(batch,r=>r[k]));
    const unpaid=Object.keys(distribution.trades).filter(id=>!distribution.trades[id].paid);
    report.push({
      year:from/16+1,first,days,
      close:{stock:m.stock,food:m.food,stalls:m.stallCrowns,purses:m.workshopCrowns,cargo:m.cargo},
      ...census(batch,losses),
      ...foodYear(batch),
      shelves,households,workshops:{...workshops,unpaid},money,
      ticks:{samples:total('samples'),elapsedMs:total('elapsedMs'),threadMs:total('threadMs'),
        over50Ms:total('over50Ms'),peakMs:Math.max(...batch.map(r=>r.maxMs))},
      room:{rowBytes:last.room.rowBytes,peakBytes:Math.max(...batch.map(r=>r.room.rowBytes)),
        observedHeapPeak:Math.max(...batch.map(r=>r.room.observedHeapPeak))},
    });
  }
  return report;
}

async function control({seed,difficulty,days,seats,weatherFronts}){
  const {createWorld,addPlayer,tick,restore}=await import('../experiments/exile/frontier/simulation.js');
  const people=Array.from({length:seats},(_,i)=>'p'+(i+1));
  let w=createWorld({seed,difficulty});
  // The published revision 9 examples keep their historical weather.
  // A matched projection must follow the sky used by the actual room.
  if(weatherFronts)w.weatherFronts=true;
  for(const id of people)addPlayer(w,id);
  assert.equal(w.version,9);
  const history=[],market=marketMonth(w,people);
  for(let i=1;i<=days;i++){
    while(w.dayTime<w.dayLength-1)tick(w);
    market.close(w);
    tick(w);
    const text=JSON.stringify(w);
    w=restore(text);
    assert(JSON.stringify(w)===text,'Projected world changed on reload.');
    history.push(market.dawn(w));
  }
  return history;
}

// Run on output from bench-exile-kernel.mjs. No second full-life run.
// One game year has sixteen days. A partial span is fine for smoke tests.
if(import.meta.main&&process.argv[2]==='--compare'){
  const args=process.argv.slice(3),boundary=args.indexOf('--with');
  assert(boundary>0,'Separate the two synthetic studies with --with');
  const result=compareControls(args.slice(0,boundary),args.slice(boundary+1));
  console.log(JSON.stringify(result,null,2));
  if(!result.match)process.exitCode=1;
}else if(import.meta.main&&process.argv[2]==='--years'){
  const files=process.argv.slice(3);
  assert(files.length,'Provide kernel reports starting on day one.');
  const {options,rows,trace}=readControls(files);
  console.log(JSON.stringify({options,trace,years:years(rows)},null,2));
}else if(import.meta.main){
  const [src,...args]=process.argv.slice(2);
  assert(src,'Supply the kernel JSONL file, or --control days seats seed difficulty.');
  const only=src==='--control';
  const {options,rows,trace}=only?{options:{days:+args[0],seats:+args[1],seed:+args[2],difficulty:args[3]},rows:[]}:
    readControls([src,...args]);
  const {days,seats,seed,difficulty}=options;
  assert(Number.isSafeInteger(days)&&days>0&&days<=2000);
  assert(Number.isSafeInteger(seats)&&seats>0&&seats<=6);
  assert(Number.isSafeInteger(seed)&&seed>=0&&seed<=0xffffffff);
  assert(['hearth','road','winter','iron'].includes(difficulty));
  const after=rows.map(r=>r.market);
  const before=await control(options);
  const history=before.map((r,i)=>{
    const q=after[i];
    if(q){
      for(const key of ['day','weather','season'])assert.equal(q[key],r[key],key+' differs on day '+r.day);
    }
    return {day:r.day,earlier:r,...q?{current:q}:{}};
  });
  console.log(JSON.stringify({seed,seats,difficulty,days,earlier:summarize(before),
    ...only?{}:{trace,current:summarize(after)},history},null,2));
}
