import { pathToFileURL } from 'node:url';
import { quality } from '../../take.js';
import { bots, create, sets } from './rules.js';
export function play(fn, mode = 'take', n = 1, inherit = {}, seed = 12, pace = 'standard') {
  const s = create({ mode, seed, set: sets(seed, n), inherit, pace });
  for (let i = 0; !s.done() && i < 19000; i++) s.step(fn(s));
  const r = s.result();
  return { ...r, done: s.done(), score: Math.round(quality(r.parts) * 100) };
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
    const runs = ['learn', 'take', 'production', 'trick'].map((mode) => play(bots[name], mode));
    const [learn, take, prod, trick] = runs;
    const ok = ['still', 'repeat', 'primary'].includes(name)
      ? runs.every((r) => !r.passed && !r.take?.passed) && !prod.banked
      : name === 'careful'
        ? runs.every((r) => r.passed) && take.score >= 90 && trick.band === 3
        : name === 'sloppy'
          ? !take.passed
          : name === 'slow600'
            ? learn.passed && take.score >= 30
            : name === 'human250'
              ? learn.passed && take.passed && take.score >= 60 && take.score <= 80
              : take.passed;
    rows.push({
      bot: name,
      learn: learn.passed ? 'pass' : learn.done ? 'miss' : 'waiting',
      take: take.score,
      ...take.parts,
      hits: take.hits,
      pass: take.passed,
      banked: +prod.banked.toFixed(2),
      band: trick.band,
      check: ok ? 'PASS' : 'FAIL',
    });
  }
  console.table(rows);
  return rows.every((r) => r.check === 'PASS');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && !table())
  process.exitCode = 1;
