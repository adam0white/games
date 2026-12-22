// The daily run: days in a row the day's bench was exposed. Pure; runs in Node (logic.test.mjs) and in the page.
// The record is { last: 'YYYY-MM-DD', run, best }. Rules:
// - a credit is given only when a bench is exposed on its own UTC day (`benchDay === today`); a bench finished on a
//   later day never credits, in whichever order benches are finished;
// - at most one credit a day: the day in `last` gives no second one;
// - `best` never goes down, whatever the clock does;
// - anything malformed in storage is ignored, never thrown on.
export const validDay = day => {
  if (typeof day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(day)) return false;
  const at = Date.parse(day + 'T00:00:00Z');
  return Number.isFinite(at) && new Date(at).toISOString().slice(0, 10) === day; // 2026-11-40 does not round-trip
};
export const dayBefore = day => new Date(Date.parse(day + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10);
const whole = n => (Number.isFinite(n) && n >= 1 ? Math.min(100000, Math.trunc(n)) : 0);
// A day seen without a credit (a bench finished after its own day, with no run before it): a record with run 0, so
// the daily's own record is never read as a credit for that day later.
export const seen = day => ({ last: day, run: 0, best: 0 });
// What storage holds, or null. `daily` (the daily's own one-day record) stands in only while there is no run record
// at all: a day played before this record existed starts a run of one.
export function readRun(raw, daily = null) {
  if (raw && typeof raw === 'object' && validDay(raw.last) && Number.isFinite(raw.run) && raw.run >= 0) return { last: raw.last, run: whole(raw.run), best: Math.max(whole(raw.best), whole(raw.run)) };
  if (raw === null && daily && typeof daily === 'object' && validDay(daily.day)) return { last: daily.day, run: 1, best: 1 };
  return null;
}
// The record after a bench of `benchDay` is exposed while the real day is `today`. Returns the same object when
// nothing changes.
export function credit(run, benchDay, today) {
  if (!validDay(benchDay) || !validDay(today) || benchDay !== today) return run;
  if (run && run.last === today) return run;
  const next = run && run.last === dayBefore(today) ? run.run + 1 : 1;
  return { last: today, run: next, best: Math.max(run ? run.best : 0, next) };
}
// The run to show on `today`: alive when it reached today or yesterday, else 0 (nothing is shown; no loss is announced).
export const liveRun = (run, today) => (run && validDay(today) && (run.last === today || run.last === dayBefore(today)) ? run.run : 0);
