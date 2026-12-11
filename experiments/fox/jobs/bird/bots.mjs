import { pathToFileURL } from 'node:url';
import { quality } from '../../take.js';
import { bots, create, sets } from './rules.js';

export function play(fn, mode = 'take', n = 1, inherit = {}, seed = 12) {
  const sim = create({ seed, mode, set: sets(seed, n), inherit });
  for (let i = 0; i < 19000 && !sim.done(); i++) sim.step(fn(sim));
  const r = sim.result();
  return { ...r, done: sim.done(), score: Math.round(100 * quality(r.parts)) };
}

export function table() {
  const rows = [];
  const names = [
    'careful',
    'retry',
    'human250',
    'slow600',
    'slowRetry',
    'sloppy',
    'still',
    'repeat',
    'primary',
  ];
  for (const name of names) {
    const scores = ['learn', 'take', 'production', 'trick'].map((mode) => play(bots[name], mode));
    const [learn, take, production, trick] = scores;
    const negative = ['still', 'repeat', 'primary'].includes(name);
    const novice = name === 'slow600' || name === 'slowRetry';
    const ok = negative
      ? scores.every((r) => !r.passed && !r.take?.passed) && production.work === 0
      : name === 'careful'
        ? scores.every((r) => r.passed) && take.score >= 90 && trick.band === 3
        : name === 'human250'
          ? learn.passed && take.passed && take.score >= 65 && take.score <= 80
          : novice
            ? learn.passed && take.score >= 35 && (name === 'slow600' ? take.tip === 'earlier' : take.passed)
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
  return rows.every((row) => row.check === 'PASS');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && !table())
  process.exitCode = 1;
