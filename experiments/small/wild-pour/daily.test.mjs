import assert from 'node:assert/strict';
import { dailyPour, dailyBest, validBest, validFirst, firstStart, firstFinish, firstUnknown, streakNow, streakWin, STREAK_KEY, FIRST_KEY, DAILY_KEY, TARGETS, TARGETS_FROM, RULES_FROM, TOP_UP_FROM } from './daily.js';
import { create, step, starsFor, starsOff, starLimits, level, more, digest, forecast, LEVELS, MORE, MAX_TILT } from './sim.js';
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
// topUp from TOP_UP_FROM (2026-12-23 playtest): a pour resting low in the band can be topped up. Earlier dailies end as before.
assert.equal(dailyPour(new Date(TOP_UP_FROM + 'T00:00:00Z')).topUp, true);
assert.equal('topUp' in dailyPour(new Date(Date.parse(TOP_UP_FROM + 'T00:00:00Z') - 1)), false);
{
  // Pour until the glass is just in the band, stop, and pour again 1.5 s after it comes to rest.
  const play = topUp => {
    const s = create(1, 1, { settle: true, ...(topUp ? { topUp } : {}) }), lo = s.L.target - s.L.band; let rested = 0;
    for (let i = 0; i < 4000 && !s.over; i++) {
      if (s.calm > 1.5) rested = s.glass.n;
      step(s, forecast(s) < (rested ? s.L.target : lo + 1) ? MAX_TILT : 0);
    }
    return { stars: s.stars, rested, t: s.t };
  };
  const before = play(false), after = play(true);
  assert.equal(before.rested, 0, 'old rule: counted after one second');
  assert.ok(before.stars < 3 && after.rested > 0 && after.stars > before.stars, `topped up from ${before.stars} to ${after.stars} stars`);
}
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
  assert.deepEqual(firstFinish(f1, D, 1, end(true, 3, 34)), { ...f1, tries: 2, lost: true }, 'a second end of try 1 (two tabs) becomes a later try and leaves the first');
  // two tabs both read an empty record and both start try 1: the later write's mark stays; only that page sets the first
  {
    const a = firstStart(null, D, null, 'tab-a'), b = firstStart(null, D, null, 'tab-b');
    assert.deepEqual([a.n, b.n, b.record], [1, 1, { v: 1, day: D, tries: 1, first: null, by: 'tab-b' }]);
    const lost = firstFinish(b.record, D, 1, end(true, 3, 34), 'tab-a'); // b wrote last, a ends first
    assert.deepEqual(lost, { v: 1, day: D, tries: 2, first: null, by: 'tab-b', lost: true }, 'the page without the mark counts as a later try');
    const { lost: _, ...kept } = lost;
    assert.deepEqual(firstFinish(kept, D, 1, end(true, 1, 26), 'tab-b'), { v: 1, day: D, tries: 2, first: { won: true, stars: 1, off: 8, spilled: 0, why: 'ok' } }, 'the marked page sets the first try; the mark goes');
    assert.equal(validFirst({ v: 1, day: D, tries: 1, first: null, by: 5 }, D), null);
  }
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
  // The stars per distance, written out by hand for each band the levels use (not worked out by the code under test).
  const STARS = { 9: [3, 3, 3, 3, 2, 2, 2, 1, 1, 1], 7: [3, 3, 3, 2, 2, 2, 1, 1], 6: [3, 3, 3, 2, 2, 1, 1], 5: [3, 3, 3, 2, 1, 1] };
  for (let n = 1; n <= 8; n++) {
    const L = level(n), want = STARS[L.band]; assert.ok(want, `band ${L.band} has a table`);
    for (let off = 0; off <= L.band; off++) {
      assert.equal(starsOff(off, L.band), want[off], `band ${L.band}, ${off} off`);
      for (const sign of [1, -1]) assert.equal(starsFor({ glasses: [{ n: L.target + sign * off }], L }), want[off], `level ${n}, ${sign * off} off`);
    }
  }
  // two glasses (level 7: line 24, band 7): the glass further from the line decides, whichever it is
  { const L = level(7); assert.deepEqual([L.target, L.band], [24, 7]);
    for (const [a, b, want] of [[24, 24, 3], [23, 26, 3], [24, 19, 2], [19, 24, 2], [29, 22, 2], [24, 30, 1], [17, 24, 1], [26, 31, 1]]) assert.equal(starsFor({ glasses: [{ n: a }, { n: b }], L }), want, `glasses ${a} and ${b}`); }
  // not known for certain: the day's record becomes unknown and keeps its count; another day's record is never touched
  assert.deepEqual(firstUnknown(null, D), { v: 1, day: D, tries: 1, unknown: true });
  assert.deepEqual(firstUnknown({ v: 1, day: D, tries: 3, first: null, by: 'x' }, D), { v: 1, day: D, tries: 3, unknown: true });
  assert.deepEqual(firstUnknown(f1, D), { v: 1, day: D, tries: 1, unknown: true });
  assert.equal(firstUnknown(f1, '2026-12-21'), null); assert.equal(firstUnknown(f1, '2026-12-23'), null);
  assert.equal(firstFinish(firstUnknown(s1.record, D), D, 1, end(true, 3, 34)), null, 'an unknown day takes no first try');
  assert.deepEqual(starLimits(9), [3, 6, 9]); assert.deepEqual(starLimits(5), [2, 3, 5]);
}
// Days in a row (2026-12-22): its own key; a win counts once a day, a missed day starts again at 1, the longest is kept,
// and neither a broken record nor a tab still on an earlier day can write over a later one.
{
  assert.equal(STREAK_KEY, 'wild-pour:streak');
  const d1 = streakWin(null, '2026-12-30');
  assert.deepEqual(d1, { record: { v: 1, day: '2026-12-30', n: 1, best: 1 }, changed: true });
  assert.equal(streakWin(d1.record, '2026-12-30').changed, false, 'a second win the same day changes nothing');
  const d2 = streakWin(d1.record, '2026-12-31'), d3 = streakWin(d2.record, '2027-01-01'); // across a month and a year
  assert.deepEqual(d3.record, { v: 1, day: '2027-01-01', n: 3, best: 3 });
  assert.deepEqual(streakNow(d3.record, '2027-01-01'), { n: 3, best: 3, today: true });
  assert.deepEqual(streakNow(d3.record, '2027-01-02'), { n: 3, best: 3, today: false }, 'the day after: still alive, today not yet won');
  assert.deepEqual(streakNow(d3.record, '2027-01-03'), { n: 0, best: 3, today: false }, 'a missed day ends the run and keeps the longest');
  assert.deepEqual(streakWin(d3.record, '2027-01-03').record, { v: 1, day: '2027-01-03', n: 1, best: 3 });
  assert.equal(streakWin(d3.record, '2026-12-31').changed, false, 'a tab still on an earlier day writes nothing');
  // review 2026-12-22: an impossible or far-future stored date holds no run and blocks no win, but its longest is kept
  for (const day of ['9999-99-99', '2027-02-30', '2027-13-01', '2031-01-01', '2027-01-04', 'soon', undefined]) {
    const stuck = { v: 1, day, n: 7, best: 9 };
    assert.deepEqual(streakWin(stuck, '2027-01-02').record, { v: 1, day: '2027-01-02', n: 1, best: 9 }, `${day} does not block a win and keeps the longest`);
    assert.deepEqual(streakNow(stuck, '2027-01-02'), { n: 0, best: 9, today: false });
  }
  assert.equal(streakWin({ v: 1, day: '2027-01-03', n: 3, best: 3 }, '2027-01-02').changed, false, 'tomorrow by the clock (one day of grace) is left alone');
  // a pour that crossed midnight: won for 01-02 while the clock says 01-03
  assert.deepEqual(streakWin(d3.record, '2027-01-02', '2027-01-03').record, { v: 1, day: '2027-01-02', n: 4, best: 4 }, 'the day after the stored one adds one, credited to its own day');
  assert.equal(streakWin({ v: 1, day: '2027-01-03', n: 1, best: 3 }, '2027-01-02', '2027-01-03').changed, false, 'a stored later day is untouched');
  assert.deepEqual(streakNow({ v: 1, day: '2027-01-03', n: 1, best: 3 }, '2027-01-02', '2027-01-03'), { n: 0, best: 3, today: false }, 'and the card for the earlier day names no run');
  assert.deepEqual(streakNow(d3.record, '2026-12-31'), { n: 0, best: 3, today: false });
  for (const bad of [null, 7, 'x', {}, { v: 2, day: '2027-01-01', n: 3, best: 3 }, { v: 1, day: '2027-01-01', n: 0, best: 3 }, { v: 1, day: '2027-01-01', n: 4, best: 3 }, { v: 1, day: '2027-01-01', n: 1.5, best: 3 }]) {
    assert.deepEqual(streakNow(bad, '2027-01-01'), { n: 0, best: 0, today: false });
    assert.deepEqual(streakWin(bad, '2027-01-01').record, { v: 1, day: '2027-01-01', n: 1, best: 1 });
  }
}
// The second shelf leaves the first exactly as it was: the same table, the same pours (digests pinned on the commit
// before the shelf was added), and no level number of the first shelf reaches the second.
{
  const PINNED = ["25:0:55:true:true:1:3652451167", "24:0:56:true:false:0:1796129919", "36:0:44:true:true:2:1574314013", "29:10:41:true:true:1:4223909506", "52:0:28:true:false:0:1152725514", "19:8:53:true:false:0:4203813929", "20:0:40:true:true:2:1705297060", "19:0:51:true:true:2:195245359"];
  assert.equal(LEVELS, 8); assert.equal(MORE, 8);
  assert.deepEqual(level(9), level(8), 'level() still stops at 8');
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].map(n => more(LEVELS + n).n), [9, 10, 11, 12, 13, 14, 15, 16]);
  const run = (n, opts) => { const s = create(n, 3, opts); for (let i = 0; i < 60 * 70 && !s.over; i++) step(s, i % 200 < 110 ? 1.4 + (i % 37) / 60 : 0); return digest(s); };
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].map(n => run(n, { settle: true })), PINNED, 'first-shelf pours are unchanged');
  assert.equal(create(8, 3, {}).glasses[0].top, 108);
  assert.equal(create(10, 3, { shelf2: true }).glasses[0].top, 130, 'the short glass has a lower rim');
  assert.notEqual(run(16, { settle: true, shelf2: true }), run(8, { settle: true }));
}
console.log('daily: 22 checks passed (UTC rollover, seed, ranking, failure, stale and malformed saves); first try: counted at start, set once, unknown never made up; days in a row; second shelf leaves the first unchanged');

// ---------- the daily's records under a full disk and two tabs (second review of 2026-12-22). main.js's giveUp,
// countTry and finish's daily block must be origin/main's byte for byte (test/daily-main.txt was cut from it), and
// with the run of days in the way the records must end exactly as main's do without it. The page's own source is run
// here: the three pieces above, plus the retry wrapper and the streak write, cut from main.js by their markers.
{
  const { readFileSync } = await import('node:fs');
  const here = new URL('.', import.meta.url);
  const page = readFileSync(new URL('main.js', here), 'utf8'), fixture = readFileSync(new URL('test/daily-main.txt', here), 'utf8');
  const between = (src, from, to) => { const a = src.indexOf(from), b = src.indexOf(to, a); assert.ok(a >= 0 && b > a, `main.js holds ${from}`); return src.slice(a, b + to.length); };
  const A = between(page, 'function giveUp(day) {', '  if (!r.record.unknown) tryNo = r.n;\n}\n');
  const B = between(page, '  if (daily && !SLOW) {\n    // The best is written first', '    } else tryNo = 0;\n  }\n');
  const [mainA, mainB] = fixture.split("/*---- finish's daily block ----*/\n");
  assert.equal(A, mainA, 'giveUp and countTry are main\'s, byte for byte');
  assert.equal(B, mainB, 'the daily block of finish is main\'s, byte for byte');
  const retry = between(page, '// daily-retry:begin', '// daily-retry:end'), streak = between(page, '// streak-write:begin', '// streak-write:end');

  // An in-memory localStorage with a size limit (keys and values, in characters) and a hook called before every call.
  class Disk {
    constructor() { this.data = new Map(); this.cap = Infinity; this.peak = 0; this.hook = null; this.removed = 0; }
    get size() { let n = 0; for (const [k, v] of this.data) n += k.length + v.length; return n; }
    call(op, key) { const hook = this.hook; if (hook) { this.hook = null; const again = hook(op, key); if (again !== false) this.hook = hook; } } // the hook's own storage calls do not re-enter it
    getItem(key) { this.call('get', key); return this.data.has(key) ? this.data.get(key) : null; }
    setItem(key, value) {
      this.call('set', key);
      const grow = key.length + String(value).length - (this.data.has(key) ? key.length + this.data.get(key).length : 0);
      if (this.size + grow > this.cap) throw new Error('QuotaExceededError');
      this.data.set(key, String(value)); this.peak = Math.max(this.peak, this.size);
    }
    removeItem(key) { this.call('remove', key); if (key === STREAK_KEY) this.removed++; this.data.delete(key); }
    json(key) { return this.data.has(key) ? JSON.parse(this.data.get(key)) : null; }
  }
  const DAY = '2026-12-22', BEFORE = '2026-12-21';
  // One tab: main's functions around its own page state. `mine` adds this round's wrapper and streak write.
  function tab(disk, mark, mine) {
    const readJson = (key, fallback = null) => { try { return JSON.parse(disk.getItem(key)) ?? fallback; } catch { return fallback; } };
    const put = (key, value) => { try { disk.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };
    const body = `
      let tryNo = 0, tryCounted = false, firstPerfect = false, firstOff = '', s = null, daily = null;
      const SLOW = false, MARK = mark;
      ${mine ? retry + '\n' + streak : 'const writeJson = put, dailyWrite = fn => fn(), creditStreak = () => null;'}
      ${A}
      function finish() {
      ${B}
        if (s.won) creditStreak(daily.day);
      }
      return {
        start() { daily = { day: DAY }; tryNo = 0; tryCounted = false; firstPerfect = false; },
        drop() { if (!tryCounted && daily) dailyWrite(() => countTry(validBest(readJson(DAILY_KEY), daily.day))); },
        end(state) { s = state; dailyWrite(finish); },
      };`;
    const env = { put, readJson, localStorage: disk, dailyPour: () => ({ day: DAY }), validBest, dailyBest, validFirst, firstStart, firstFinish, firstUnknown, streakWin, streakNow, DAILY_KEY, FIRST_KEY, STREAK_KEY, DAY, mark };
    return new Function(...Object.keys(env), body)(...Object.values(env));
  }
  const pourWon = off => ({ won: true, stars: off <= 3 ? 3 : 1, inGlass: 34 + off, L: { target: 34 }, spilled: 0, why: 'ok' });
  const first9 = { v: 1, day: DAY, tries: 9, first: { won: true, stars: 2, off: 4, spilled: 1, why: 'ok' } };
  const run3 = { v: 1, day: BEFORE, n: 3, best: 5 };
  const pourLost = { won: false, stars: 0, inGlass: 29, L: { target: 34 }, spilled: 0, why: 'under' };
  // Each sequence: what is on the disk, then the steps. `full(room)` fixes the disk's size limit at that moment: in
  // this round's build to what the disk then holds plus `room`, on main to the very same number (main's disk has
  // no run of days, so it has that much more room). `let(step)` lets the other tab in at the review's moment: in this
  // round's build right after the run of days is removed, on main (which removes nothing) where `let` is called.
  const sequences = {
    'try 10 on a full disk (first review)': {
      seed: { [FIRST_KEY]: first9, [DAILY_KEY]: { v: 1, day: DAY, off: 4, spilled: 1 } },
      steps: ({ a, full }) => { a.start(); full(0); a.drop(); },
    },
    'a retry must not write over a better best': {
      seed: {},
      steps: ({ a, b, full, letIn }) => {
        a.start(); a.drop(); b.start(); b.drop();
        full(40); // the best fits or the run of days, not both
        letIn(() => b.end(pourWon(0)), 'before');
        a.end(pourWon(5));
      },
    },
    'a retry must not erase a first try finished meanwhile': {
      seed: {},
      steps: ({ a, b, disk, full, letIn }) => {
        a.start(); a.drop();
        disk.data.set(FIRST_KEY, JSON.stringify({ ...disk.json(FIRST_KEY), tries: 9 }));
        b.start(); full(0);
        letIn(() => a.end(pourLost), 'after');
        b.drop();
      },
    },
    'another tab takes the released room': {
      seed: { [FIRST_KEY]: first9, [DAILY_KEY]: { v: 1, day: BEFORE, off: 12, spilled: 10 } },
      steps: ({ a, b, full, letIn }) => {
        a.start(); full(0);
        letIn(() => { b.start(); b.drop(); b.end(pourWon(1)); }, 'after');
        a.drop();
      },
    },
    'another tab refills the released room (the second pass)': {
      seed: {},
      steps: ({ a, b, disk, full, letIn }) => {
        a.start(); a.drop(); b.start(); b.drop();
        disk.data.set(DAILY_KEY, JSON.stringify({ v: 1, day: DAY, off: 4, spilled: 1 }));
        full(0);
        letIn(() => b.end(pourWon(1)), 'after'); // its new run of days takes the room again
        a.end(pourLost);
      },
    },
    // A daily left to its deadline with nothing poured: countTry runs inside finish, so its count is on the disk before
    // the longer finished record is refused. The second pass must not count the same try again (third review).
    ...Object.fromEntries([0, 1, 2, 3].map(room => [`nothing poured until the deadline, ${room} characters free`, {
      seed: { [DAILY_KEY]: { v: 1, day: BEFORE, off: 2, spilled: 0 }, [FIRST_KEY]: { v: 1, day: BEFORE, tries: 1, first: { won: true, stars: 3, off: 1, spilled: 0, why: 'ok' } } },
      steps: ({ a, full }) => { a.start(); full(room); a.end({ ...pourLost, inGlass: 0 }); },
      first: { v: 1, day: DAY, tries: 1, first: { won: false, stars: 0, off: 34, spilled: 0, why: 'under' } },
    }])),
    'the streak key cannot be read once': {
      seed: { [FIRST_KEY]: first9, [DAILY_KEY]: { v: 1, day: DAY, off: 4, spilled: 1 } },
      steps: ({ a, disk, full }) => { disk.failStreakRead = true; a.start(); full(0); a.drop(); },
    },
  };
  const world = (name, mine, limit) => {
    const disk = new Disk(), { seed, steps } = sequences[name];
    for (const [key, value] of Object.entries(seed)) disk.data.set(key, JSON.stringify(value));
    if (mine) disk.data.set(STREAK_KEY, JSON.stringify(run3));
    const queue = [], raw = { get: disk.getItem.bind(disk), remove: disk.removeItem.bind(disk) };
    disk.getItem = key => { if (key === STREAK_KEY && disk.failStreakRead) { disk.failStreakRead = false; throw new Error('SecurityError'); } return raw.get(key); };
    disk.removeItem = key => { raw.remove(key); if (key === STREAK_KEY) while (queue.length) queue.shift()(); };
    const full = room => { disk.cap = mine ? disk.size + room : limit; disk.limit = disk.cap; };
    // on main the other tab's step runs before or after the step that follows, as the sequence says
    let afterMain = null;
    const letIn = (step, where) => { if (mine) queue.push(step); else if (where === 'before') step(); else afterMain = step; };
    steps({ a: tab(disk, 'aaaaaaaa', mine), b: tab(disk, 'bbbbbbbb', mine), disk, full, letIn });
    afterMain?.();
    assert.equal(queue.length, 0, `${name}: the other tab had its turn`);
    return disk;
  };
  for (const name of Object.keys(sequences)) {
    const mine = world(name, true);                 // this round: the run of days is on the disk too
    const main = world(name, false, mine.limit);    // main: the same size limit, no run of days
    assert.ok(mine.removed >= 1, `${name}: the run of days was in the way and gave its room`);
    assert.deepEqual(mine.json(DAILY_KEY), main.json(DAILY_KEY), `${name}: the best ends as on main`);
    assert.deepEqual(mine.json(FIRST_KEY), main.json(FIRST_KEY), `${name}: the first try ends as on main`);
    if (sequences[name].first) assert.deepEqual(mine.json(FIRST_KEY), sequences[name].first, `${name}: one try, with its result`);
    const kept = mine.json(STREAK_KEY);
    assert.ok(kept === null || kept.day === DAY, `${name}: yesterday's run is never put back (${JSON.stringify(kept)})`);
    console.log(`daily records, ${name}: best ${JSON.stringify(mine.json(DAILY_KEY))}, first ${JSON.stringify(mine.json(FIRST_KEY))}, run ${JSON.stringify(kept)}`);
  }

  // Bonus stars: this tab remembers [1, 0], another tab saved [3, 0]; two stars are won on level 10 and one read of
  // the shelf fails (n = 1 before the write, 2 the read-back). The other tab's stars stay, and nothing false is announced.
  const shelfCode = between(page, 'const shelf = {', '\n}\nstoreShelf();\n');
  for (const n of [1, 2]) {
    const disk = new Disk(), KEY = 'wild-pour:more', eight = (a, b) => ({ v: 1, stars: [a, b, 0, 0, 0, 0, 0, 0] });
    const readJson = (key, fallback = null) => { try { return JSON.parse(disk.getItem(key)) ?? fallback; } catch { return fallback; } };
    const writeJson = (key, value) => { try { disk.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };
    disk.data.set(KEY, JSON.stringify(eight(1, 0)));
    const own = new Function('localStorage', 'readJson', 'writeJson', 'MORE', 'MORE_KEY', `${shelfCode}\nreturn { shelf, owed, storeShelf };`)(disk, readJson, writeJson, 8, KEY);
    disk.data.set(KEY, JSON.stringify(eight(3, 0)));
    let reads = 0; disk.hook = op => { if (op === 'get' && ++reads === n) throw new Error('SecurityError'); return true; };
    own.owed[1] = 2;
    assert.equal(own.storeShelf(), false, 'a win not seen on the disk is not announced');
    disk.hook = null;
    assert.deepEqual(disk.json(KEY), n === 1 ? eight(3, 0) : eight(3, 2), `bonus stars: read ${n} fails and no star is lost`);
    assert.equal(own.storeShelf(), true); assert.deepEqual(disk.json(KEY), eight(3, 2), 'the win is saved on the next try');
  }
  console.log('bonus stars: a failed read or read-back loses no star');
}
