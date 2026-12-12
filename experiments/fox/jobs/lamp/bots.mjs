import { pathToFileURL } from 'node:url';
import { quality } from '../../take.js';
import { bots, create, sets } from './rules.js';

export function play(
  bot,
  mode = 'take',
  n = 1,
  inherit = {},
  seed = 12,
  venue = 'kitchen',
  pace = 'standard'
) {
  const sim = create({ mode, seed, set: sets(seed, n, venue), inherit, pace });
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
    const results = ['learn', 'take', 'production', 'trick'].map((mode) => play(bots[name], mode));
    const [learn, take, show, trick] = results;
    const failed = ['still', 'repeat', 'primary'].includes(name);
    const ok = failed
      ? results.every((r) => !r.passed) && !show.banked && !take.score
      : name === 'careful'
        ? results.every((r) => r.passed) && take.score >= 90 && trick.band === 3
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
      work: show.banked,
      band: trick.band,
      check: ok ? 'PASS' : 'FAIL',
    });
  }
  console.table(rows);
  for (const n of [1, 10, 40]) {
    const chase = play(bots.careful, 'production', n),
      safe = play(bots.safe, 'production', n);
    const ok = chase.passed && safe.passed && chase.banked > safe.banked && !safe.crossings;
    console.log(
      ok ? 'PASS' : 'FAIL',
      JSON.stringify(sets(12, n)),
      chase.seconds,
      's',
      chase.crossings,
      'crossings',
      chase.banked,
      'vs hold',
      safe.banked
    );
    if (!ok) return false;
  }
  return rows.every((r) => r.check === 'PASS');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && !table())
  process.exitCode = 1;
