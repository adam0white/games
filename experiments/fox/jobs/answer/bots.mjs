import { pathToFileURL } from 'node:url';
import { quality } from '../../take.js';
import { bots, create, sets } from './rules.js';

export function play(bot, mode = 'take', n = 1, inherit = {}, seed = 12, pace = 'standard') {
  const s = create({ mode, seed, set: sets(seed, n), inherit, pace });
  for (let i = 0; !s.done() && i < 19000; i++) s.step(bot(s));
  const r = s.result();
  return { ...r, done: s.done(), score: Math.round(quality(r.parts) * 100) };
}

export function table() {
  const rows = [];
  for (const id of [
    'expert',
    'retry',
    'human250',
    'slow600',
    'slowRetry',
    'sloppy',
    'still',
    'repeat',
    'primary',
  ]) {
    const runs = ['learn', 'take', 'production', 'trick'].map((mode) => play(bots[id], mode));
    const [learn, take, prod, trick] = runs;
    const ok = ['still', 'repeat', 'primary'].includes(id)
      ? runs.every((r) => !r.passed && !r.take?.passed) && !prod.banked
      : id === 'expert'
        ? runs.every((r) => r.passed) && take.score >= 90 && trick.band === 3
        : id === 'sloppy'
          ? take.done && !take.passed
          : id === 'slow600'
            ? learn.passed && take.score >= 30
            : id === 'human250'
              ? learn.passed && take.passed && take.score >= 60 && take.score <= 80
              : take.passed;
    rows.push({
      hand: id,
      learn: learn.passed ? 'pass' : 'waiting',
      calls: take.hits,
      timing: Math.round(100 * take.parts.timing),
      take: take.score,
      passed: take.passed,
      bank: +prod.banked.toFixed(2),
      band: trick.band,
      check: ok ? 'PASS' : 'FAIL',
    });
  }
  console.table(rows);
  return rows.every((r) => r.check === 'PASS');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && !table())
  process.exitCode = 1;
