import assert from 'node:assert/strict';
import './rules.test.mjs';
import './night.test.mjs';
import { start, play, save, replay, reply, why, lines, left, stars } from './sim.js';
import { choose, BOTS } from './bots.js';
import { suggest } from './suggest.js';
import { version } from './hf/crew-hf.js';
import { memory, terms } from './people.js';
import { readFileSync, writeFileSync } from 'node:fs';
// node check.mjs [runs] [--line=meadow,river] [--mutant=bonus]
// Split by line to run it in parallel. A mutant must make this fail:
//   bonus  coin always works: unpaid, tired or not.
//   kind   a crew never tires of work.
//   loose  the works are as short as under rules 1.
const option = name => process.argv.find(a => a.startsWith(`--${name}=`))?.split('=')[1];
const mutant = option('mutant'), chosen = option('line')?.split(',');
const mutants = {
  bonus: { again: 99, tired: 99, spent: -1, bonus: 1, wage: { esteem: .6, leisure: .5 } },
  kind: { leisure: Array(6).fill(.42) },
  loose: {},
};
if (mutant) { Object.assign(terms, mutants[mutant] || assert.fail('No such mutant')); memory.answers.clear(); }
if (mutant === 'loose') for (const line of lines) delete line.two;
assert.ok(!chosen || chosen.every(id => lines.some(l => l.id === id)), 'No such line');
// NT_CACHE=<file> keeps HF answers between runs while tuning rules that do not touch people.js.
const file = !mutant && process.env.NT_CACHE;
if (file) try { const d = JSON.parse(readFileSync(file, 'utf8')); for (const [k, v] of d.a) memory.answers.set(k, v); for (const [k, v] of d.s) memory.standings.set(k, v); } catch {}
process.on('exit', () => { if (file) writeFileSync(file, JSON.stringify({ a: [...memory.answers], s: [...memory.standings] })); });

assert.equal(version, '4.18.0');
const n = +process.argv[2] || 20;
// Careful, but it never promises a night off: what looking after people is worth.
const cold = s => { const m = choose(s, 'careful'); return { ...m, orders: m.orders.map(({ job, promise, insist }) => ({ job, ...(promise === 'pay' && { promise }), ...(insist && { insist }) })) }; };
function run(root, bot, swap = Infinity, then = 'careless') {
  let s = root, quiet = 0, worst = 0, changed = 0;
  while (!s.outcome) {
    const move = bot === 'cold' ? cold(s) : choose(s, s.night < swap ? bot : then);
    s = play(s, move);
    const talk = s.last.said.filter(r => r.verdict !== 'assented' && r.verdict !== 'hurt' ).length
      + s.last.events.filter(e => ['kept', 'broke', 'promised', 'hurt'].includes(e[0])).length;
    changed += talk; quiet = talk ? 0 : quiet + 1; worst = Math.max(worst, quiet);
  }
  return { s, worst, changed };
}
console.log('HF', version, '· wins out of', n, 'per line');
const t0 = performance.now();
// Of the plain noes the habit meets (tired, shaken or wary; not danger, debt or injury), how many would coin turn?
function coin(root) {
  let s = root, met = 0, turned = 0;
  while (!s.outcome) {
    suggest(s, s.moves.at(-1)?.orders).forEach((order, i) => {
      if (order.job === 'camp' || !['tired', 'trust', 'shaken'].includes(why(s, i, order))) return;
      met++; if (reply(s, i, { ...order, promise: 'pay' }).verdict === 'assented') turned++;
    });
    s = play(s, choose(s, 'habit'));
  }
  return [met, turned];
}
const misses = [];
// Every line reports before the gate fails, so one table shows all that is wrong.
const must = (ok, message) => { if (!ok) misses.push(message); };
for (const [level, line] of lines.entries()) {
  if (chosen && !chosen.includes(line.id)) continue;
  const wins = Object.fromEntries([...BOTS, 'cold'].map(b => [b, 0])), before = { habit: 0 }, gold = { habit: 0, thrift: 0, careful: 0 }, spare = [], gaps = [], talk = [], broke = [];
  const swaps = {}, plain = [0, 0];
  for (let seed = 1; seed <= n; seed++) {
    const root = start({ level, seed });
    coin(root).forEach((k, i) => { plain[i] += k; });
    // The same habit under the rules it won by, on the lines as they were.
    if (run(start({ level, seed, rules: 1 }), 'habit').s.outcome === 'won') before.habit++;
    for (const bot of [...BOTS, 'cold']) {
      const { s, worst, changed } = run(root, bot);
      if (s.outcome === 'won') wins[bot]++;
      if (bot in gold && stars(s) === 3) gold[bot]++;
      if (bot === 'careful') {
        spare.push(s.outcome === 'won' ? s.nights - s.night : -left(s)); gaps.push(worst); talk.push(changed / s.night); broke.push(s.tally.broken);
        if (seed <= 5) assert.equal(JSON.stringify(replay(JSON.parse(JSON.stringify(save(s))))), JSON.stringify(s), 'replay differs');
      }
    }
    if (!process.env.NT_FAST && seed <= 30) for (const k of [2, 4, 6, 8]) if (k < line.nights) for (const then of ['careless', 'driver']) {
      const key = then + '@' + k; swaps[key] = (swaps[key] || 0) + (run(root, 'careful', k, then).s.outcome === 'won' ? 1 : 0);
    }
  }
  const avg = a => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(2);
  console.log(line.id.padEnd(7), JSON.stringify(wins), 'spare', avg(spare), 'quiet run max', Math.max(...gaps), 'talk/night', avg(talk), 'broken', avg(broke));
  console.log('        three stars', JSON.stringify(gold), '· habit under rules 1:', before.habit, '· coin turns', plain[1], 'of', plain[0], 'plain noes');
  console.log('        careful then… (of ' + Math.min(n, 30) + ')', JSON.stringify(swaps));
  // The gate. Fewer than 20 runs a line is a tuning look, not a verdict.
  if (n < 20) continue;
  const share = bot => wins[bot] / n, tried = Math.min(n, 30);
  // Careless bots mostly lose; so does a fixed rota, and so does knowing the works and ignoring the people.
  for (const bot of ['careless', 'rota', 'driver']) must(share(bot) <= .3, `${line.id}: ${bot} wins ${wins[bot]} of ${n}`);
  // Careful play mostly wins. The last line is meant to need the wagon gear and carried trust.
  must(share('careful') >= (level === 5 ? .4 : .7), `${line.id}: careful wins ${wins.careful} of ${n}`);
  must(share('careful') - share('driver') >= .4, `${line.id}: ignoring the people is not clearly worse`);
  // The first player's habit: the plan on the page, a bonus on every first no, otherwise take the no.
  // It wins the first line about half the time, never with three stars, and mostly loses after that.
  for (const bot of ['habit', 'thrift']) {
    must(share(bot) <= (level ? .3 : .5), `${line.id}: ${bot} wins ${wins[bot]} of ${n}`);
    must(share('careful') - share(bot) >= .4, `${line.id}: careful ${wins.careful} is not clearly better than ${bot} ${wins[bot]}`);
    if (!level) must(!gold[bot], `${line.id}: ${bot} gets three stars ${gold[bot]} times`);
  }
  // Leaning on coin wears it out.
  must(plain[1] / plain[0] <= .75, `${line.id}: coin turns ${plain[1]} of ${plain[0]} plain noes`);
  // The bot is the player: under rules 1 it won the early lines as easily as the player did.
  if (level < 4) must(before.habit / n >= .7, `${line.id}: habit won only ${before.habit} under rules 1, so it proves nothing`);
  // The same careful engineer who never promises a night off does clearly worse.
  must(share('careful') - share('cold') >= .2, `${line.id}: a night off is worth nothing, ${wins.cold} without`);
  // Promising and then breaking is no shortcut.
  must(share('breaker') <= .35 && share('careful') - share('breaker') >= .3, `${line.id}: breaker wins ${wins.breaker} of ${n}`);
  // The middle of the line matters: a careful opening does not carry careless play home.
  if (!process.env.NT_FAST) for (const k of [2, 4]) {
    must(swaps['careless@' + k] / tried <= .15, `${line.id}: careless from night ${k} still wins ${swaps['careless@' + k]}`);
    must(swaps['driver@' + k] / tried <= share('careful') - .2, `${line.id}: driver from night ${k} wins ${swaps['driver@' + k]}`);
  }
  // Something is said or settled most nights.
  must(Math.max(...gaps) <= 8 && talk.reduce((a, b) => a + b, 0) / talk.length >= 1, `${line.id}: too quiet`);
}
for (const miss of misses) console.log('FAIL', miss);
console.log(((performance.now() - t0) / 1000).toFixed(1) + 's');
assert.equal(misses.length, 0, misses.length + ' gate rules missed');
