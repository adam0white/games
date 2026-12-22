import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import './community-check.mjs';
import './social-check.mjs';
import './ledger-check.mjs';
import './season-check.mjs';
import { Worker } from 'node:worker_threads';
import { once } from 'node:events';
import { prepared, villageState } from './community.js';
import { start, valid, council, play, save, replay, gear, dispatch } from './sim.js';
import { execFileSync } from 'node:child_process';
import { campaign, earned } from './campaign.js';
import { measure, run, gate } from './measure-check.mjs';
import { restore, record, available, nextFire } from './progress.js';
import { tables, goalText } from './words.js';
import { briefing } from './people.js';
import { ask, version } from './hf/brigade-hf.js';

// Run the independent village trials alongside the campaign in one suite lock.
// An uncaught assertion in the worker fails this process too.
const trials=new Worker(new URL('./village-check.mjs',import.meta.url),{workerData:'checkPreparations'});
let completed=false;
trials.once('message',message=>{ completed=message==='passed'; });
const finished=once(trials,'exit');

// Keep the page's DOM and storage doubles out of the simulation checks.
execFileSync(process.execPath,['save-check.mjs'],{cwd:import.meta.dirname,stdio:'inherit'});
execFileSync(process.execPath,['regression-check.mjs',...process.argv.slice(2)],{cwd:import.meta.dirname,stdio:'inherit'});

assert.equal(version,'4.17.0');
const tired = briefing(0,1,3,false,false,false);
assert.equal(ask(tired).action,'pump');
tired.actor.conviction = 0;
assert.equal(ask(tired).action,'line');
assert.equal(ask(briefing(0,3,1,false,true,false)).action,'screen');
assert.equal(ask(briefing(0,3,2,false,true,false)).action,'line');
// Hand-worked shift. Flames spread before growth, once per source, never
// wrapping a row. A soaked roof blocks incoming embers until its last turn.
const cross = {...start(),heat:[6,0,6,0,5,0],wind:[1],wet:[0,0,0,0,0,0]};
assert.deepEqual(play(cross,[]).heat,[7,2,7,0,6,0]);
assert.deepEqual(play({...cross,level:4,turn:1,wind:[1,1],sparks:[[],[]]},[]).heat,[7,3,7,0,6,0]);
assert.deepEqual(play({...cross,wet:[0,1,0,0,0,0]},[]).heat,[7,0,7,0,6,0]);
assert.deepEqual(play({...cross,heat:[10,0,10,0,0,0]},[]).outcome,'lost');
assert.throws(() => play(start(),[0,1,1]));
assert.throws(() => replay({v:1,moves:[[6,1,2]]}));

// Ali offers his own barrel while Ece wets Su's roof. Using it stocks a
// spare for Ali alone and changes how far his next carry can reach.
const ridge = play(start({level:1,seed:1}), [0,0,1]);
assert.equal(council(ridge,4)[3].action,'home');
const stocked = play(ridge,[4,2,3]);
assert.deepEqual(stocked.spare,[0,0,0,2,0,0]);
const carry = [3,3,5];
const plan = dispatch(stocked,carry,council(stocked,3));
assert.deepEqual(plan.brought,[3]);
assert.equal(plan.cool[3],4);
assert.equal(play(stocked,carry).spare[3],0);
const dry = {...stocked,water:0};
assert.equal(dispatch(dry,carry,council(dry,3)).cool[3],2);
assert.equal(play(play(stocked,[]),[]).spare[3],0);

// Each special order still goes to HF. Check refusal, effect, cost and expiry.
const base = {...start({fireId:'squall'}),heat:[5,4,0,0,0,0],energy:[4,4,4,4,4,4],
  trust:[1,2,2,2,2,2],goat:0,sparks:Array.from({length:14},()=>[])};
assert.equal(council(base,0)[0].action,'rescue');
const out=play(base,[0,0,1]);
assert.ok(out.rescued && out.goat===-1 && out.spare[0]===2);
assert.equal(council(out,0)[0].action,'line');
const clear={...base,goat:-1};
assert.equal(council(clear,0,'shed')[0].reason,'norm:property');
assert.equal(play(clear,[0,0,1,'shed']).gap,-1);
assert.ok(play(clear,[]).axe);
const chop={...clear,heat:[7,6,0,0,0,0],wind:[1],sparks:[[[1,7]]]};
const cut=play(chop,[1,1,2,'shed']);
assert.deepEqual(cut.heat,[8,5,0,0,0,0]);
assert.equal(cut.gap,1);
assert.equal(cut.trust[1],1);
assert.ok(!valid(cut,[1,1,2,'shed']));
assert.equal(play({...cut,turn:0,heat:[7,6,0,0,0,0]},[]).heat[1],7);
assert.equal(council(clear,0)[1].action,'home');
const deal=play(clear,[0,1,2,'promise']);
assert.equal(deal.due,1);
assert.equal(play(deal,[]).trust[1],0);
assert.equal(play(deal,[]).broken,1);
const kept=play(deal,[1,3,4]);
assert.ok(kept.kept===1 && kept.trust[1]===3 && kept.due===-1);
const fallen=play({...clear,turn:9,wet:[0,1,0,0,0,0],heat:[5,10,0,0,0,0]},[0,1,2,'promise']);
assert.ok(fallen.outcome==='won' && fallen.broken===1 && fallen.due===-1 && fallen.trust[1]===0);
const ferry=[0,0,2,'river',3];
const trip=play({...clear,water:0},ferry);
assert.ok(trip.heat[0]===0 && trip.trips===1 && !trip.boat && trip.energy[3]===1);
const missed=play({...clear,energy:[4,4,4,1,4,4]},ferry);
assert.ok(!missed.trips && !missed.boat && missed.heat[0]>0);
for(const move of [[0,2,3,'shed'],[0,0,2,'promise'],[0,2,3,'river'],[0,2,3,'river',3],[0,0,1,'other']])
  assert.throws(()=>play(clear,move),/Invalid order/);

const defaults={tool:'plain'}, prefs={tool:gear};
const old={v:1,seed:45,unlocked:5,sound:'off',tool:'canvas',look:'dusk',motion:'still',
  best:{0:2100,4:2034,'2027-01-01':2167},current:save(ridge),last:save(run(start({level:4})))};
const migrated=restore(structuredClone(old),defaults,prefs);
const {fires,revision,town,ledger,drySeed,...prior}=migrated;
assert.deepEqual(prior,old);
assert.deepEqual(replay(migrated.current),ridge);
assert.ok(replay(migrated.last).outcome);
assert.equal(Object.keys(fires).length,5);
assert.equal(nextFire(migrated),campaign[1]);
assert.equal(campaign.filter(m=>available(migrated,m)).length,10);
assert.deepEqual(restore(JSON.parse(JSON.stringify(migrated)),defaults,prefs),migrated);
const fresh=restore(null,defaults,prefs);
assert.deepEqual(campaign.filter(m=>available(fresh,m)),[campaign[0]]);
const first=run(start({fireId:campaign[0].id}));
assert.equal(first.outcome,'won');
record(fresh,first,earned(first));
assert.deepEqual(fresh.fires.buckets,earned(first));
assert.equal(nextFire(fresh),campaign[1]);
for (const tool of gear) {
  const s=run(start({fireId:'squall',tool}));
  assert.deepEqual(replay(JSON.parse(JSON.stringify(save(s)))),s);
}
console.log('HF, shifts, special orders, old saves and gear passed.');
const rows=campaign.map(m=>measure(m,200,3));
gate(rows);
// Traverse a fresh save through every chapter. A replayed win cannot erase a goal.
for (const {m,witness} of rows) {
  const unlocked=restore(JSON.parse(JSON.stringify(fresh)),defaults,prefs);
  assert.ok(available(unlocked,m));
  const s=run(start({fireId:m.id,seed:witness}));
  assert.deepEqual(earned(s),m.goals);
  record(fresh,s,earned(s));
  const banked=structuredClone(fresh.fires[m.id]);
  record(fresh,s,[]);
  assert.deepEqual(fresh.fires[m.id],banked);
  assert.equal(fresh.unlocked,Math.floor((m.index+1)/3));
  assert.equal(nextFire(fresh),campaign[m.index+1]);
  for(const table of Object.values(tables)) {
    const t=key=>{assert.ok(table[key],key);return table[key];};
    t(m.id);
    if(m.lesson) t(m.lesson+'Tip');
    for(const g of m.goals) goalText(t,g);
  }
}
assert.throws(()=>gate([rows.at(-1),rows[0]]),/reversal/);
console.log('9,000 bot runs,',rows.reduce((n,r)=>n+r.repeats,0),'fixed orders. All gates passed.');

for (const standing of [0,4]) {
  const v=villageState();
  for (const p of v.people) p.standing=standing;
  console.log('Standing',standing);
  gate(campaign.map(m=>measure(m,200,0,prepared(v,1))));
}
// A permanent work fills the remaining slot on drill nights. Exercise
// the complete village as well as a player who keeps the well every time.
for (const works of [['well','tower','bell'],['well']]) {
  const town=villageState({works,drill:true});
  for (const p of town.people) p.standing=4;
  console.log('Drill and',works.join('/'));
  const ready=campaign.map(m=>measure(m,200,0,seed=>prepared(town,seed)));
  gate(ready,true);
  const last=ready.at(-1);
  assert.throws(()=>gate([{...last,wins:{...last.wins,careful:161}}],true),/mastery/);
}
test('all six repair targets and matched spending trials',async()=>{
  assert.equal((await finished)[0],0,'village checks');
  assert.ok(completed,'village trials did not finish');
});
after(()=>console.log('Bucket Line check elapsed',process.uptime().toFixed(1),'s'));
