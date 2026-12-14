// Sample real 60 Hz hands once per seed and venue. The economy can then
// replay a year's worth of visits without running the same scene 365 times.
import { player } from './jobs/street/players.js';
import { roster } from './test-roster.mjs';
import { quality } from './take.js';
import assert from 'node:assert/strict';

const cache = new Map();
export function performances(skill, seed, venue) {
  const key = [skill, seed, venue].join('/');
  if (cache.has(key)) return cache.get(key);
  const inherit = {}, results = {};
  for (let n = 1; n <= 6; n++) {
    const job = roster.get(n);
    const play = (mode, hand, number = 1) => {
      const sim = job.create({ mode, seed, inherit, set: job.sets(seed, number, venue) });
      let frames = 0;
      while (!sim.done() && frames++ < 24000) sim.step((typeof hand === 'function' ? hand : job.bots[hand])(sim));
      assert.ok(sim.done(), [job.meta.id, mode, hand, number].join('/'));
      const r = sim.result();
      return { ...r, hand, elapsed: frames / 60, score: quality(r.parts) };
    };
    // Supply actual moving puppets to Lamp, then pass all prior recordings
    // forward. Jobs 1–3 keep their original scalar week model.
    if (n < 4) {
      const early = play('take', skill === 0.95 ? 'careful' : 'retry');
      inherit[job.meta.id] = early.passed ? early.take : play('take', 'careful').take;
      continue;
    }
    const hand = skill < 0.8 ? 'slow600' : skill < 0.95 ? 'human250' : 'careful';
    const lesson = play('learn', hand);
    const first = play('take', hand);
    const take = first.passed ? first : play('take', 'slowRetry');
    assert.ok(lesson.passed && take.passed, job.meta.id + ' did not learn');
    const trick = play('trick', take.hand);
    const shows = [1, 10, 40].map(i => play('production', take.hand, i));
    // A delayed hand misses some crossings but now earns partial pay. Try anticipating the
    // visible seam on the second visit. Count the loss and its time too.
    const retry = n === 6 && shows[0].hits < shows[0].attempts ?
      [1, 10, 40].map(i => play('production', player(3, 2, 3, false, 5), i)) : shows;
    inherit[job.meta.id] = take.take;
    results[n] = {
      study: lesson.elapsed + first.elapsed + (first.passed ? 0 : take.elapsed),
      first: first.score, take, trick, shows, retry,
    };
  }
  cache.set(key, results);
  return results;
}
