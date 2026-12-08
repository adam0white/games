import assert from 'node:assert/strict';
import { dailyPour, dailyBest, validBest, TARGETS, TARGETS_FROM, RULES_FROM } from './daily.js';
import { create, step, MAX_TILT } from './sim.js';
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
console.log('daily: 22 checks passed (UTC rollover, seed, ranking, failure, stale and malformed saves)');
