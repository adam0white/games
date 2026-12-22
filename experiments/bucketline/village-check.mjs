import { workerData, parentPort } from 'node:worker_threads';
import assert from 'node:assert/strict';
import { names } from './people.js';
import { campaign, earned } from './campaign.js';
import { start, save, score, works, sites } from './sim.js';
import { run } from './measure-check.mjs';
import { MAX, consume, spend, villageState, prepared, returnHome, report } from './community.js';
import { dryBoard, season, replaySeason } from './season.js';

// Each policy tries its priorities in order until the budget is spent.
// The same fire bot and seeds play all policies, including both controls.
const policies={
  none:[],
  thanks:['thanks'],
  visit:['sit'],
  repair:['rebuild'],
  drill:['drill'],
  well:['well'],
  tower:['tower'],
  bell:['bell'],
  company:['thanks','rebuild','sit','drill'],
  practice:['thanks','drill','rebuild','sit'],
  building:['thanks','well','tower','bell','drill','rebuild'],
};
const patterns=Object.keys(policies);
function evening(v,pattern) {
  const choices=[];
  const order=sites.toSorted((a,b)=>v.people[a].standing-v.people[b].standing);
  for (const id of policies[pattern]) {
    if (works.includes(id) || id==='drill') {
      if (spend(v,id)) choices.push([id]);
    } else {
      const candidates=id==='thanks' ? order.toSorted((a,b)=>Number(v.debt.includes(b))-Number(v.debt.includes(a))) : order;
      for (const i of candidates) if (spend(v,id,i)) choices.push([id,i]);
    }
  }
  return choices;
}

function sample(seed,pattern,cache) {
  const v=villageState();
  let points=0, wins=0, goals=0;
  for (const m of campaign) {
    const root=start({fireId:m.id,seed,prep:prepared(v,seed)});
    const key=JSON.stringify(save(root));
    if (!cache.has(key)) cache.set(key,run(root));
    const s=cache.get(key);
    points+=score(s);
    wins+=Number(s.outcome==='won');
    goals+=earned(s).length;
    consume(v);
    returnHome(v,report(s));
    evening(v,pattern);
    seed++;
  }
  return {points:points/15,wins:wins/15*100,goals};
}
function survive(seed,bot) {
  const log=season(seed), v=villageState();
  for(let n=0;n<200;n++) {
    const s=run(dryBoard(seed,n,v),bot);
    consume(v);
    returnHome(v,report(s));
    const choices=s.outcome==='won'?evening(v,'bell'):[];
    log.fires.push({moves:s.moves,choices});
    if (s.outcome==='lost') {
      assert.deepEqual(replaySeason(JSON.parse(JSON.stringify(log))),{current:s,village:v,survived:n,over:true});
      return n;
    }
  }
  throw Error('Survived 200 fires');
}
export function compare(n=60) {
  const seeds=Array.from({length:n},(_,i)=>1+i*15);
  const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
  const results=patterns.map(()=>[]);
  for (const seed of seeds) {
    const cache=new Map();
    patterns.forEach((p,i)=>results[i].push(sample(seed,p,cache)));
  }
  const leads=[];
  const keys=['wins','points','goals'];
  const delta=(rows,key)=>mean(rows.map((r,j)=>r[key]-results[0][j][key])).toFixed(2);
  for (const [i,rows] of results.entries()) {
    leads[i]=rows.filter((r,j)=>results.every(a=>a===rows || a[j].points<r.points)).length;
    console.log(patterns[i],...keys.map(key=>key+' '+mean(rows.map(r=>r[key])).toFixed(2)),
      'outright leads',leads[i], 'deltas',...keys.map(key=>delta(rows,key)));
  }
  for (const id of ['visit','repair','drill']) assert.ok(leads[patterns.indexOf(id)],id+' wins a set outright');
  assert.ok(works.some(id=>leads[patterns.indexOf(id)]));
  const rates=results.map(rows=>mean(rows.map(r=>r.wins)));
  for (const i of [2,3]) assert.ok(rates[i]-rates[0]>=1.5,patterns[i]+' effect');
  const group=rates.slice(-3);
  assert.ok(Math.max(...group)-Math.min(...group)<=2);
  assert.ok(Math.min(...group)-rates[0]>=2);
  const dry=['careful','fire'].map(bot=>mean(seeds.map(seed=>survive(seed,bot))));
  console.log('Dry season',dry);
  assert.ok(dry[0]>dry[1]+5);
}
// Also spend both evenings on people, or split them with a drill. The
// rotating works are inactive here. Check the same 200 late boards.
function carefulRates(plan,fires) {
  const town=villageState(plan);
  for (const p of town.people) p.standing=MAX;
  return fires.map(m=>{
    let wins=0;
    for (let seed=1;seed<=200;seed++) {
      const s=run(start({fireId:m.id,seed,prep:prepared(town,seed)}));
      if (s.outcome==='won') wins++;
    }
    return wins/2;
  });
}
const cape=campaign.slice(-3);
// Repair plus drill may change the order. Check fires 7–12 as one block
// and each Cape fire separately, always for one repair target at a time.
function repairCeiling(name,rates) {
  const middle=rates.slice(0,6).reduce((a,b)=>a+b,0)/6;
  assert.ok(middle<=97,name+' fires 7–12 '+middle+'%');
  cape.forEach((m,i)=>assert.ok(rates[6+i]<=88,name+' '+m.id+' '+rates[6+i]+'%'));
}
function checkPreparations() {
  for (const plan of [{favours:[0],drill:true},{covers:[0,1]},{favours:[0],covers:[1]}]) {
    const rates=carefulRates(plan,cape);
    rates.forEach((rate,i)=>assert.ok(rate<=80,cape[i].id+' '+JSON.stringify(plan)+' mastery'));
    console.log(plan,rates);
  }
  const limit=[97,97,97,97,97,97,88,88,88];
  repairCeiling('boundary',limit);
  assert.throws(()=>repairCeiling('high',limit.with(0,97.5)),/fires 7–12/);
  assert.throws(()=>repairCeiling('high',limit.with(8,88.5)),/squall/);
  for (const [i,name] of names.entries()) {
    const rates=carefulRates({covers:[i],drill:true},campaign.slice(6));
    console.log(name,'repair + drill',rates.join(' | '));
    repairCeiling(name,rates);
  }
}
if (workerData==='checkPreparations') {
  checkPreparations();
  compare();
  parentPort.postMessage('passed');
} else if (import.meta.main) compare();
