import { pathToFileURL } from 'node:url';
import { quality } from '../../take.js';
import { bots, create, sets } from './rules.js';

export function play(bot, mode = 'take', n = 1, inherit = {}, seed = 12, pace = 'standard') {
  const sim = create({ mode, seed, set: sets(seed, n), pace, inherit });
  for (let i = 0; i < 19000 && !sim.done(); i++) sim.step(bot(sim));
  const r = sim.result();
  return { ...r, done: sim.done(), score: Math.round(100 * quality(r.parts)) };
}

export function table() {
  const rows = [];
  for (const name of [
    'careful',
    'retry',
    'human250',
    'slow600',
    'slowRetry',
    'sloppy',
    'still',
    'repeat',
    'primary',
  ]) {
    const scores = ['learn', 'take', 'production', 'trick'].map((mode) => play(bots[name], mode));
    const [learn, take, production, trick] = scores;
    const ok = ['still', 'repeat', 'primary'].includes(name)
      ? scores.every((r) => !r.passed && !r.take?.passed && !r.banked) && !production.work
      : name === 'careful'
        ? scores.every((r) => r.passed) && take.score >= 90 && trick.band === 3
        : name === 'human250'
          ? learn.passed && take.passed && take.score >= 60 && take.score <= 80
          : name === 'slow600'
            ? learn.passed && take.score >= 30
            : name === 'sloppy'
              ? !take.passed
              : take.passed;
    rows.push({
      bot: name,
      learn: learn.passed ? 'pass' : learn.done ? 'miss' : 'waiting',
      take: take.score,
      ...take.parts,
      passed: take.passed,
      work: +production.work.toFixed(2),
      band: trick.band,
      check: ok ? 'PASS' : 'FAIL',
    });
  }
  console.table(rows);
  for (const n of [1, 10, 40]) {
    const r = play(bots.careful, 'production', n);
    console.log(JSON.stringify(sets(12, n)), r.seconds.toFixed(2), 's', r.banked, 'work');
  }
  return rows.every((r) => r.check === 'PASS');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && !table())
  process.exitCode = 1;
