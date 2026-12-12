import { pathToFileURL } from 'node:url';
import { quality } from '../../take.js';
import { bots, create, sets } from './rules.js';

export function play(bot, mode = 'take', n = 1, inherit = {}, seed = 12, pace = 'standard') {
  const sim = create({ seed, mode, pace, set: sets(seed, n), inherit });
  for (let t = 0; t < 19000 && !sim.done(); t++) sim.step(bot(sim));
  const r = sim.result();
  return { ...r, done: sim.done(), score: Math.round(100 * quality(r.parts)) };
}
export function table() {
  const rows = [
    'expert',
    'loop',
    'retry',
    'human250',
    'humanLoop',
    'slow600',
    'sloppy',
    'still',
    'repeat',
    'primary',
  ].map((bot) => {
    const runs = ['learn', 'take', 'production', 'trick'].map((mode) => play(bots[bot], mode));
    const [learn, take, prod, trick] = runs;
    let ok = learn.passed && take.passed;
    if (['still', 'repeat', 'primary'].includes(bot))
      ok = runs.every((r) => !r.passed && !r.take?.passed) && prod.banked === 0;
    if (bot === 'expert' || bot === 'loop') ok &&= take.score >= 90 && prod.passed && trick.band === 3;
    if (bot.startsWith('human')) ok &&= take.score >= 60 && take.score <= 80;
    if (bot === 'humanLoop') ok &&= prod.banked > 0;
    if (bot === 'slow600') ok = learn.passed && take.score >= 30;
    if (bot === 'sloppy') ok = !take.passed && !prod.passed;
    return {
      bot,
      learn: learn.passed ? 'pass' : 'waiting',
      take: take.score,
      hits: take.hits,
      pass: take.passed,
      banked: +prod.banked.toFixed(2),
      band: trick.band,
      check: ok ? 'PASS' : 'FAIL',
    };
  });
  console.table(rows);
  return rows.every((r) => r.check === 'PASS');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && !table())
  process.exitCode = 1;
