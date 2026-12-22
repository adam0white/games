import assert from 'node:assert/strict';
import { dailyPour, dailyBest, validBest, validFirst, firstStart, firstFinish, FIRST_KEY, DAILY_KEY, TARGETS, TARGETS_FROM, RULES_FROM } from './daily.js';
import { create, step, starsFor, starsOff, starLimits, level, MAX_TILT } from './sim.js';
const a = dailyPour(new Date('2026-11-24T00:00:00Z'));
assert.deepEqual(a, dailyPour(new Date('2026-11-24T23:59:59Z')));
assert.notEqual(a.seed, dailyPour(new Date('2026-11-25T00:00:00Z')).seed);
const won = (off, spilled) => ({ won: true, inGlass: 34 + off, L: { target: 34 }, spilled });
const best = dailyBest(null, a.day, won(2, 4));
assert.equal(dailyBest(best, a.day, won(3, 0)), best);
assert.equal(dailyBest(best, a.day, won(2, 5)), best);
assert.equal(dailyBest(best, a.day, { ...won(0, 0), won: false }), best);
assert.equal(dailyBest(best, a.day, won(2, 3)).spilled, 3);
assert.equal(dailyBest(best, a.day, won(1, 8)).off, 1);
assert.equal(validBest(best, '2026-11-25'), null);
assert.equal(validBest({ ...best, off: NaN }, a.day), null);
assert.equal(dailyBest(best, '2026-11-25', won(4, 5)).off, 4);
assert.equal(dailyBest(best, '2026-11-23', won(0, 0)), best);
// The line changes by day from TARGETS_FROM (sweep 2026-12-02): before it every daily keeps level 1's line of 34, and
// the same 4.5 s full-tilt pour that took three stars on every 2026 date is perfect on only one target's days after it.
assert.equal(dailyPour(new Date('2026-12-02T23:59:59Z')).target, undefined);
assert.equal(create(1, 1, {}).L.target, 34);
const days = Array.from({ length: 90 }, (_, i) => dailyPour(new Date(Date.parse(TARGETS_FROM + 'T12:00:00Z') + i * 86400000)));
const fixed = d => { const s = create(d.level, d.seed, { target: d.target }); for (let i = 0; i < 3600 && !s.over; i++) step(s, i < 270 ? MAX_TILT : 0); return s; };
const runs = days.map(fixed), perfect = runs.filter(s => s.won && s.stars === 3).length;
assert.ok(TARGETS.every(t => days.some(d => d.target === t)), 'every target comes up');
assert.ok(runs.every((s, i) => s.L.target === days[i].target), 'the pour plays the day\'s line');
assert.ok(perfect < days.length * 0.6, `one fixed pour is perfect on ${perfect} of ${days.length} days`);
// settle rules from RULES_FROM (review 2026-12-07 F4, F14): drops already falling at the deadline land before the verdict,
// holding past the deadline adds nothing, and a dry jug held tipped no longer delays the end. Earlier dailies keep the old end.
assert.equal(dailyPour(new Date(RULES_FROM + 'T00:00:00Z')).settle, true);
assert.equal('settle' in dailyPour(new Date(Date.parse(RULES_FROM + 'T00:00:00Z') - 1)), false);
assert.equal('settle' in create(1, 1, {}), false, 'a state without settle hashes as before');
const iv = (a, b, settle, hold = false) => { const s = create(1, 1, settle ? { settle } : {}); for (let i = 1; i <= 4000 && !s.over; i++) step(s, (i >= a && i <= b) || (hold && i > 1801) ? MAX_TILT : 0); return s; };
assert.deepEqual([iv(1551, 1770, false).why, iv(1551, 1770, false).glass.n], ['under', 24], 'old rules: two drops in flight missed');
assert.deepEqual([iv(1551, 1770, true).why, iv(1551, 1770, true).glass.n], ['ok', 26], 'settle: the drops in flight land and count');
assert.equal(iv(1410, 1760, false).won, true, 'old rules: an overpour still in the air won');
assert.equal(iv(1410, 1760, true).why, 'over', 'settle: the overpour lands and loses');
{ const a = iv(1551, 1770, true), b = iv(1551, 1770, true, true); assert.equal(b.glass.n, a.glass.n, 'holding past the deadline adds nothing'); }
{ const s = create(1, 1, { settle: true }); for (let i = 0; i < 4000 && !s.over; i++) step(s, MAX_TILT); assert.ok(s.t < 15, `a dry jug held tipped ends at ${s.t.toFixed(1)} s`); }
// The first try (2026-12-22): a second record beside the best, in its own key. The best's record and rule are as above.
{
  assert.notEqual(FIRST_KEY, DAILY_KEY);
  const D = '2026-12-22', end = (wonIt, stars, inGlass, spilled = 0, why = wonIt ? 'ok' : 'over') => ({ won: wonIt, stars, inGlass, L: { target: 34 }, spilled, why });
  // try 1 starts and is counted at once; it ends as a two-star win; try 2 is better and changes nothing here
  const s1 = firstStart(null, D, null);
  assert.deepEqual(s1, { record: { v: 1, day: D, tries: 1, first: null }, n: 1 });
  const f1 = firstFinish(s1.record, D, 1, end(true, 2, 30, 3));
  assert.deepEqual(f1, { v: 1, day: D, tries: 1, first: { won: true, stars: 2, off: 4, spilled: 3, why: 'ok' } });
  const s2 = firstStart(f1, D, { v: 1, day: D, off: 4, spilled: 3 });
  assert.deepEqual([s2.n, s2.record.tries, s2.record.first], [2, 2, f1.first]);
  assert.equal(firstFinish(s2.record, D, 2, end(true, 3, 34)), null, 'a later try never replaces the first');
  assert.equal(firstFinish(f1, D, 1, end(true, 3, 34)), null, 'nor does a second end of try 1 (two tabs)');
  // a lost first try is kept as lost
  assert.deepEqual(firstFinish(s1.record, D, 1, end(false, 0, 45, 2)).first, { won: false, stars: 0, off: 11, spilled: 2, why: 'over' });
  // a first try that was left: the second start counts, the first stays open, and try 2's result does not fill it
  const left = firstStart(s1.record, D, null);
  assert.deepEqual([left.n, left.record.tries, left.record.first], [2, 2, null]);
  assert.equal(firstFinish(left.record, D, 2, end(true, 3, 34)), null, 'a left first try is not replaced by try 2');
  // won before this record existed: unknown for the whole day, never invented
  const old = firstStart(null, D, { v: 1, day: D, off: 1, spilled: 0 });
  assert.deepEqual(old.record, { v: 1, day: D, tries: 1, unknown: true });
  assert.equal(firstFinish(old.record, D, 1, end(true, 3, 34)), null, 'an unknown first try is never made up');
  assert.equal(firstStart(old.record, D, null).record.unknown, true);
  // days: yesterday's record gives way to today; a tab still on yesterday writes nothing over today
  assert.deepEqual(firstStart(f1, '2026-12-23', null).record, { v: 1, day: '2026-12-23', tries: 1, first: null });
  assert.deepEqual(firstStart(f1, '2026-12-21', null), { record: f1, n: 0 });
  assert.equal(firstFinish(f1, '2026-12-21', 1, end(true, 3, 34)), null);
  // malformed records read as none
  for (const bad of [null, 5, {}, { v: 2, day: D, tries: 1, first: null }, { v: 1, day: D, tries: 0, first: null }, { v: 1, day: D, tries: 1 },
    { v: 1, day: D, tries: 1, first: { won: true, stars: 0, off: 1, spilled: 0, why: 'ok' } }, { v: 1, day: D, tries: 1, first: { won: false, stars: 2, off: 1, spilled: 0, why: '' } },
    { v: 1, day: D, tries: 1, unknown: true, first: null }]) assert.equal(validFirst(bad, D), null, JSON.stringify(bad));
  assert.equal(validFirst(f1, '2026-12-23'), null);
  // the best's stars are worked out from its distance by the sim's own rule (every level's band, every distance)
  for (let n = 1; n <= 8; n++) { const L = level(n); for (let off = 0; off <= L.band; off++) assert.equal(starsOff(off, L.band), starsFor({ glasses: [{ n: L.target + off }, { n: L.target - Math.min(off, 1) }], L })); }
  assert.deepEqual(starLimits(9), [3, 6, 9]); assert.deepEqual(starLimits(5), [2, 3, 5]);
}
console.log('daily: 22 checks passed (UTC rollover, seed, ranking, failure, stale and malformed saves); first try: counted at start, set once, unknown never made up');
