import assert from 'node:assert/strict';
import { start, play, save, replay, lines, replies, trust, score, left } from './sim.js';
import { choose, BOTS } from './bots.js';
import { version } from './hf/crew-hf.js';
import { memory } from './people.js';
import { readFileSync, writeFileSync } from 'node:fs';
// NT_CACHE=<file> keeps HF answers between runs while tuning rules that do not touch people.js.
const file = process.env.NT_CACHE;
if (file) try { const d = JSON.parse(readFileSync(file, 'utf8')); for (const [k, v] of d.a) memory.answers.set(k, v); for (const [k, v] of d.s) memory.standings.set(k, v); } catch {}
process.on('exit', () => { if (file) writeFileSync(file, JSON.stringify({ a: [...memory.answers], s: [...memory.standings] })); });

assert.equal(version, '4.17.0');
const n = +process.argv[2] || 60;
function run(root, bot, swap = Infinity, then = 'careless') {
  let s = root, quiet = 0, worst = 0, changed = 0;
  while (!s.outcome) {
    const move = choose(s, s.night < swap ? bot : then);
    s = play(s, move);
    const talk = s.last.said.filter(r => r.verdict !== 'assented' && r.verdict !== 'hurt' || r.asked === 'camp' && false).length
      + s.last.events.filter(e => ['kept', 'broke', 'promised', 'hurt'].includes(e[0])).length;
    changed += talk; quiet = talk ? 0 : quiet + 1; worst = Math.max(worst, quiet);
  }
  return { s, worst, changed };
}
console.log('HF', version, '· wins out of', n, 'per line');
const t0 = performance.now();
for (const [level, line] of lines.entries()) {
  const wins = Object.fromEntries(BOTS.map(b => [b, 0])), spare = [], gaps = [], talk = [], broke = [];
  const swaps = {};
  for (let seed = 1; seed <= n; seed++) {
    const root = start({ level, seed });
    for (const bot of BOTS) {
      const { s, worst, changed } = run(root, bot);
      if (s.outcome === 'won') wins[bot]++;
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
  console.log('        careful then… (of 30)', JSON.stringify(swaps));
}
console.log(((performance.now() - t0) / 1000).toFixed(1) + 's');
