import assert from 'node:assert/strict';
import { campaign, earned } from './campaign.js';
import { start, save, score, works, sites } from './sim.js';
import { run } from './measure-check.mjs';
import { spend, villageState, prepared, returnHome, report } from './community.js';
import { dryBoard, season, replaySeason } from './season.js';

// Each policy tries its priorities in order until the budget is spent.
// The same fire bot and seeds play all policies, including both controls.
const policies={
  none:[],
  thanks:['thanks'],
  well:['thanks','well','tower','bell','drill','rebuild'],
  tower:['thanks','tower','bell','well','drill','rebuild'],
  bell:['thanks','rebuild','bell','well','tower','drill','sit'],
  friends:['thanks','rebuild','sit','drill'],
  host:['thanks','well','tower','bell','rebuild','sit','drill'],
  visits:['thanks','well','tower','bell','drill','sit','rebuild'],
};
const patterns=Object.keys(policies);
function evening(v,pattern) {
  const choices=[];
  const order=sites.toSorted((a,b)=>v.people[a].standing-v.people[b].standing);
  for (const id of policies[pattern]) {
    if (works.includes(id) || id==='drill') {
      if (spend(v,id)) choices.push([id]);
    } else for (const i of order) if (spend(v,id,i)) choices.push([id,i]);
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
  for (const [i,rows] of results.entries()) {
    const keys=['points','wins','goals'];
    console.log(patterns[i],...keys.map(key=>key+' '+mean(rows.map(r=>r[key])).toFixed(2)),
      'outright leads',rows.filter((r,j)=>results.every(a=>a===rows || a[j].points<r.points)).length);
  }
  const byWork=works.map(w=>results[patterns.indexOf(w)]);
  const scores=byWork.map(rows=>mean(rows.map(r=>r.points)));
  assert.ok(Math.max(...scores)-Math.min(...scores)<5);
  assert.ok(Math.min(...scores)>mean(results[0].map(r=>r.points))+40);
  for (const rows of byWork) assert.ok(rows.some((r,j)=>results.every(a=>a===rows || a[j].points<r.points)));
  const dry=['careful','fire'].map(bot=>mean(seeds.map(seed=>survive(seed,bot))));
  console.log('Dry season',dry);
  assert.ok(dry[0]>dry[1]+5);
}
if(import.meta.main) compare();
