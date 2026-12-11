import { pathToFileURL } from 'node:url';
import { quality } from '../../take.js';
import { bots, create, sets } from './rules.js';

export function run(bot, mode = 'take', options = {}) {
  const s = create({ mode, ...options });
  for (let i = 0; !s.done() && i < 19000; i++) s.step(bot(s));
  const result = s.result();
  return { ...result, done: s.done(), score: Math.round(quality(result.parts) * 100) };
}

export function report() {
  const rows = {};
  let pass = true;
  for (const name of ['careful', 'sloppy', 'retry', 'human250', 'slow600', 'tipped', 'still', 'repeat', 'primary']) {
    const bot = bots[name];
    const [take, learn, production, trick] = ['take', 'learn', 'production', 'trick'].map(mode => run(bot, mode));
    let ok = take.done && production.done;
    switch (name) {
      case 'careful':
        ok &&= take.passed && take.score >= 90 && production.passed && trick.band === 3;
        break;
      case 'human250':
        ok &&= take.passed && take.score >= 65 && take.score <= 80;
        break;
      case 'slow600':
        ok &&= take.score >= 35 && learn.done && learn.passed && take.tip === 'late';
        break;
      case 'tipped':
        ok &&= take.score > rows.slow600.score;
        break;
      case 'retry':
        ok &&= take.score < rows.careful.score;
        break;
      case 'sloppy':
        ok &&= take.score * 1.5 <= rows.careful.score && production.banked * 1.5 <= rows.careful.bank;
        break;
      default:
        ok &&= !take.passed && !production.passed && !learn.passed && !trick.band && !production.banked;
        if (name === 'still') ok &&= take.score === 0;
    }
    pass &&= ok;
    rows[name] = {
      test: ok ? 'PASS' : 'FAIL',
      learn: learn.passed ? 'pass' : learn.done ? 'miss' : 'waiting',
      score: take.score, caught: take.hits, take: take.passed ? 'pass' : 'miss',
      bank: production.banked, band: trick.band,
    };
  }
  console.table(rows);
  for (const n of [1, 10, 40]) {
    const set = sets(12, n);
    const r = run(bots.careful, 'production', { set });
    const ok = r.passed && r.seconds >= 120 && r.seconds <= 300 && r.hits === 19;
    console.log(ok ? 'PASS' : 'FAIL', 'set', n, set.motion, set.crossing, set.cue, 'rail', set.rail,
      r.seconds.toFixed(1) + 's', 'bank', r.banked);
    pass &&= ok;
  }
  return pass;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && !report()) process.exitCode = 1;
