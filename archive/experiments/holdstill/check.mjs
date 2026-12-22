import assert from 'node:assert/strict';
import { version } from './hf/family-hf.js';
import { ids, poses, start, brief, expose, keep, finished, replay, saveRoll, relative, earned, evaluate, arrange } from './sim.js';
import { reasons, caption } from './lines.js';
import { utcDay } from '../kit/daily.js';

assert.equal(version, '4.17.0');
const counts = {}, why = {}, rolls = [];
const count = (table, key) => table[key] = (table[key] ?? 0) + 1;
let asks = 0, early = 0, perfect = 0, changedCompany = 0;
function runBot(run, n) {
  while (!finished(run)) {
    const { lead, ask, seed, lens } = brief(run), index = run.shots.length;
    const id = index && run.mode === 'free' ? ids[(n + index) % 5] : lead;
    const invited = ids.filter(x => x !== id)[(n + index) % 4];
    const pose = index ? poses[(Math.floor(n / 4) + index) % 3] : ask;
    const ms = 2300 + seed % 900 + [0, 180, -290, 890, -600][n % 5];
    const shot = expose(run, { request: [id, invited, pose], lens, ms, film: 'honey' });
    const { plan, result } = shot;
    assert.equal(Object.keys(plan.back).length, 3);
    for (const language of ['en','tr']) assert.ok(caption(shot,language));
    asks++;
    count(counts, plan.verdict);
    if (plan.verdict !== 'assented') {
      assert.equal(reasons[plan.reason]?.length, 2, plan.reason);
      assert.ok(plan.pose !== pose || plan.withId !== invited);
    }
    if (plan.verdict === 'refused') count(why, plan.reason);
    if (plan.withId !== invited) changedCompany++;
    if (!index) {
      assert.equal(plan.verdict, 'refused');
      early++;
    }
    if (result.perfect) perfect++;
    run = keep(run, shot);
  }
  const copy = replay(JSON.parse(JSON.stringify(saveRoll(run))));
  assert.deepEqual(copy, run);
  rolls.push(run);
}
for (const mode of ['job','free']) for (let venue = 0; venue < 4; venue++) {
  for (let i = 0; i < 12; i++) runBot(start(mode, venue), i);
}
for (let i = 0; i < 28; i++) runBot(start('daily', 0, utcDay(Date.UTC(2026,11,20+i))), i);
console.log(rolls.length, 'finished and replayed identically;', early, 'first asks refused;', asks, 'asks', counts);
console.log((100 * counts.refused / asks).toFixed(1) + '% refused;', changedCompany, 'changed company;', perfect, 'perfect prints');
for (const [reason, n] of Object.entries(why)) console.log(n, reason, reasons[reason][0]);
assert.ok(changedCompany > 0);
assert.equal(earned(rolls).length, 4);
assert.throws(() => replay({ mode: 'job', venue: 0, choices: [{ request: ['cem','cem','formal'] }] }));
// Negative control: same seed, offers and suggestion. Remove the conviction.
const nene = relative('nene');
try {
  nene.conviction = 0;
  const shot = expose(start(), { request: ['nene','can','formal'], lens: 1, ms: 0, film: 'honey' });
  console.log('Without conviction:', shot.plan.verdict);
  assert.equal(shot.plan.verdict, 'assented');
} finally { delete nene.conviction; }

// An independent shot list based on the four hints. Look through the
// viewfinder in 40 ms steps, including wrong lens and wrong time controls.
const lists = [
  [['ece','formal'],['cem','secret'],['can','formal']],
  [['nene','secret'],['can','formal'],['ece','formal']],
  [['cem','joke'],['leyla','formal'],['ece','secret']],
  [['leyla','formal'],['ece','joke'],['nene','joke']],
];
function fulfill(run, list) {
  for (const [guest, pose] of list) {
    const {lead,lens}=brief(run);
    const request=[lead,guest,pose], plan=arrange(run,request);
    const ms=Array.from({length:140},(_,i)=>i*40).find(t=>evaluate(run,plan,t,lens).perfect);
    assert.ok(ms, JSON.stringify({run,request}));
    assert.ok(!evaluate(run,plan,ms,1-lens).perfect);
    assert.ok(!evaluate(run,plan,0,lens).perfect);
    if(run.shots.length===2)assert.ok(ms>4500);
    run=keep(run,expose(run,{request,ms,lens,film:'silver'},plan));
  }
  assert.ok(finished(run));
  assert.deepEqual(replay(saveRoll(run)),run);
}
lists.forEach((list,i)=>fulfill(start('job',i),list));
for(const {day} of rolls.filter(r=>r.day)){
  const run=start('daily',0,day);
  const {aim,ask}=brief(run);
  fulfill(run,[[aim,ask]]);
}
console.log('All 12 commission shots and 28 UTC dailies also completed on brief and replayed.');
