// One UTC calendar day, one repeatable pour. No identity or network storage.
import { fnv1a } from '../../kit/seed.js';
import { onDay } from '../../kit/daily.js';
export const DAILY_KEY = 'wild-pour:daily';
// From TARGETS_FROM the day also picks the line from TARGETS, so no single pour is perfect every day (sweep 2026-12-02:
// a 4.5 s full tilt hit 34 on every date). The targets are 7 apart and three stars need the line +-3, so one pour can
// be perfect on one target's days at most. Each was measured on level 1 (careful bot 60/60 three stars, clumsy thumb
// 57-58/60 wins). Days before TARGETS_FROM keep level 1's own line, so pours already played stay the same.
// A new line goes at the end of TARGETS with a step in TARGET_STEPS (kit/daily.js), so days before it keep their line.
export const TARGETS = [27, 34, 41], TARGETS_FROM = '2026-12-03', TARGET_STEPS = [['', 3]];
// From RULES_FROM the daily plays sim.js's `settle` rules (review 2026-12-07 F4, F14): at the deadline the drops already
// falling land before the verdict, and an empty jug held tipped stops counting as pouring. Earlier days keep the old end.
export const RULES_FROM = '2026-12-10';
// From TOP_UP_FROM a glass that rests low in the band waits longer, so it can be topped up (sim.js `topUp`).
export const TOP_UP_FROM = '2026-12-27';
export function dailyPour(now = new Date()) {
  const day = now.toISOString().slice(0, 10), seed = fnv1a(day);
  const pour = { day, seed, level: 1 };
  if (day >= TARGETS_FROM) { const lines = onDay(TARGETS, TARGET_STEPS, day); pour.target = lines[fnv1a(day + ':line') % lines.length]; }
  if (day >= RULES_FROM) pour.settle = true;
  if (day >= TOP_UP_FROM) pour.topUp = true;
  return pour;
}
export function validBest(value, day) {
  return value?.v === 1 && value.day === day && Number.isInteger(value.off) && value.off >= 0 &&
    Number.isInteger(value.spilled) && value.spilled >= 0 ? value : null;
}
export function dailyBest(previous, day, state) {
  // A tab finishing yesterday's challenge must not erase today's result.
  if (typeof previous?.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(previous.day) &&
      previous.day > day && validBest(previous, previous.day)) return previous;
  const old = validBest(previous, day);
  if (!state.won) return old;
  const off = Math.abs(state.inGlass - state.L.target), spilled = state.spilled;
  return !old || off < old.off || (off === old.off && spilled < old.spilled)
    ? { v: 1, day, off, spilled } : old;
}

// ---------- the first try (2026-12-22, lab-r51v). Testers: unlimited retries make the daily a lookup. Which try the
// daily records is the owner's open question, so DAILY_KEY and dailyBest above are untouched; this is a second, separate
// record of today's tries, shown beside the best. Key wild-pour:daily-first, format v1:
//   { v: 1, day, tries, first, by? }       first: null until try 1 ends, then { won, stars, off, spilled, why };
//                                          by: while first is null, the random mark of the page that holds try 1
//   { v: 1, day, tries, unknown: true }    today's daily was already won before this record existed: the first try is
//                                          not known and is never made up; `tries` then counts only the later ones.
// A try counts from its first drop (the page calls firstStart then), so leaving a poor first pour does not keep the
// first try open for a better one: a first try that never ended reads "not finished" for the rest of the day. A daily
// opened and left before any drop counts nothing (a ?daily=1 link starts the daily by itself).
export const FIRST_KEY = 'wild-pour:daily-first';
const DAY = /^\d{4}-\d{2}-\d{2}$/, whole = n => Number.isInteger(n) && n >= 0;
const validResult = r => !!r && typeof r === 'object' && typeof r.won === 'boolean' && whole(r.stars) && r.stars <= 3 &&
  (r.won ? r.stars >= 1 : r.stars === 0) && whole(r.off) && whole(r.spilled) && typeof r.why === 'string';
export function validFirst(value, day) {
  if (value?.v !== 1 || value.day !== day || !Number.isInteger(value.tries) || value.tries < 1) return null;
  if (value.unknown === true) return value.first === undefined ? value : null;
  if (value.by !== undefined && typeof value.by !== 'string') return null;
  return value.first === null || validResult(value.first) ? value : null;
}
// A tab still on yesterday's daily must not write over today's record (as dailyBest).
const later = (previous, day) => typeof previous?.day === 'string' && DAY.test(previous.day) && previous.day > day && !!validFirst(previous, previous.day);
// A daily try begins to count (its first drop). `best` is today's valid best, read before this pour can change it. Returns the record to write
// and this pour's number (0: do not write, the record belongs to a later day).
// `by` marks whose try 1 this is: two tabs that both read an empty record both write try 1, the later write stays, and
// at the end only the page whose mark is stored may set the first try (firstFinish); the other becomes a later try.
export function firstStart(previous, day, best, by) {
  if (later(previous, day)) return { record: previous, n: 0 };
  const old = validFirst(previous, day);
  if (old) return { record: { ...old, tries: old.tries + 1 }, n: old.tries + 1 };
  if (best) return { record: { v: 1, day, tries: 1, unknown: true }, n: 1 };
  return { record: by ? { v: 1, day, tries: 1, first: null, by } : { v: 1, day, tries: 1, first: null }, n: 1 };
}
// A daily pour ends. Only pour number 1 of a day whose first try is known and still open writes; anything else returns
// null (write nothing), so a first try is set once and never replaced.
// A page that believed it held try 1 but finds another page's mark gets { ...record, tries + 1, lost: true } back: write it
// without `lost`; its pour was a later try.
export function firstFinish(previous, day, n, state, by) {
  const old = validFirst(previous, day);
  if (!old || old.unknown || n !== 1) return null;
  if (old.first !== null || old.by !== by) return { ...old, tries: old.tries + 1, lost: true };
  const won = !!state.won, { by: _mark, ...rest } = old;
  return { ...rest, first: { won, stars: won ? state.stars : 0, off: Math.abs(state.inGlass - state.L.target), spilled: state.spilled, why: String(state.why || '') } };
}
// The first try cannot be known for certain (a write failed, the best did not fit beside the record): the day's record
// as unknown, keeping its count. null when the stored record is another day's, which is never touched.
export function firstUnknown(previous, day) {
  if (previous && typeof previous === 'object' && typeof previous.day === 'string' && previous.day !== day) return null;
  return { v: 1, day, tries: validFirst(previous, day)?.tries ?? 1, unknown: true };
}

// ---------- days in a row (2026-12-22). A day counts when any try of its daily wins: the widest rule, so it says
// nothing on which try the daily records (lab-3byo). Key wild-pour:streak, format v1 { v: 1, day, n, best }:
// `day` the last day won, `n` the run ending that day, `best` the longest run on this device. Nothing else reads it.
export const STREAK_KEY = 'wild-pour:streak';
const dayBefore = day => new Date(Date.parse(day + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10);
const dayAfter = day => new Date(Date.parse(day + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);
const realDay = day => { const ms = Date.parse(day + 'T00:00:00Z'); return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === day; };
// A stored run counts only with a real calendar date no later than the day after `today` (one day of grace for a clock
// set forward and back). Any other date ("9999-99-99", far ahead) reads as no run, so it cannot block every win, but
// its longest run is kept (day '', which is before every day).
function validStreak(v, today) {
  if (v?.v !== 1 || !Number.isInteger(v.n) || v.n < 1 || !Number.isInteger(v.best) || v.best < v.n) return null;
  return typeof v.day === 'string' && DAY.test(v.day) && realDay(v.day) && v.day <= dayAfter(today) ? v : { v: 1, day: '', n: 0, best: v.best };
}
// The run as it stands on `day`: alive when the last win was that day or the day before; `today` says `day` is already won.
export function streakNow(value, day, today = day) {
  const v = validStreak(value, today);
  if (!v || v.day > day) return { n: 0, best: v ? v.best : 0, today: false };
  if (v.day === day) return { n: v.n, best: v.best, today: true };
  return { n: v.day === dayBefore(day) ? v.n : 0, best: v.best, today: false };
}
// A daily win credited to its own UTC day `day` (`today` is the clock's day; a pour may have crossed midnight).
// A stored day equal to `day` or later is left untouched (changed: false); the day before adds one; anything else starts at 1.
export function streakWin(value, day, today = day) {
  const v = validStreak(value, today);
  if (v && v.day >= day) return { record: v, changed: false };
  const n = v && v.day === dayBefore(day) ? v.n + 1 : 1;
  return { record: { v: 1, day, n, best: Math.max(n, v ? v.best : 0) }, changed: true };
}
