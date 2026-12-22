import assert from 'node:assert/strict';
import { campaign, earned } from './campaign.js';
import { start, save, score, works, sites } from './sim.js';
import { run } from './measure-check.mjs';
import { consume, spend, villageState, prepared, returnHome, report } from './community.js';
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
if(import.meta.main) compare();
