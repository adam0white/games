// The daily run: days in a row the day's bench was exposed. Pure; runs in Node (logic.test.mjs) and in the page.
// The record is { last: 'YYYY-MM-DD', run, best }. Rules:
// - a credit is given only when a bench is exposed on its own UTC day (`benchDay === today`); a bench finished on a
//   later day never credits, in whichever order benches are finished;
// - at most one credit a day: the day in `last` gives no second one;
// - a stored day one day ahead of `today` (another device's clock) is left alone and gives no credit; one further ahead
//   counts as no run, with its best kept;
// - `best` never goes down, whatever the clock does;
// - anything malformed in storage counts as no run and is never thrown on; the best it holds goes into the next record;
// - in doubt there is no credit: a run write that failed leaves storage as it was, so the next credit starts a run of
//   one unless the stored record itself holds yesterday.
export const validDay = day => {
  if (typeof day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(day)) return false;
  const at = Date.parse(day + 'T00:00:00Z');
  return Number.isFinite(at) && new Date(at).toISOString().slice(0, 10) === day; // 2026-11-40 does not round-trip
};
const dayFrom = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const dayBefore = day => dayFrom(day, -1);
// The stored day is today, or one day ahead of it.
const reached = (run, today) => run.last === today || run.last === dayFrom(today, 1);
const whole = n => (Number.isFinite(n) && n >= 1 ? Math.min(100000, Math.trunc(n)) : 0);
// The best a stored record holds, also when its day or run cannot be read.
const bestOf = raw => (raw && typeof raw === 'object' ? Math.max(whole(raw.best), whole(raw.run)) : 0);
// What storage holds, or null. Only this record counts: the daily's own one-day record never stands in for it,
// because that record cannot say on which day its bench was finished or whether a run write was lost after it.
export function readRun(raw) {
  if (raw && typeof raw === 'object' && validDay(raw.last) && Number.isFinite(raw.run) && raw.run >= 0) return { last: raw.last, run: whole(raw.run), best: bestOf(raw) };
  return null;
}
// The record after a bench of `benchDay` is exposed while the real day is `today`. Returns the same object when
// nothing changes.
export function credit(run, benchDay, today) {
  if (!validDay(benchDay) || !validDay(today) || benchDay !== today) return run;
  if (run && reached(run, today)) return run;
  const next = run && run.last === dayBefore(today) ? run.run + 1 : 1;
  return { last: today, run: next, best: Math.max(run ? run.best : 0, next) };
}
// The run to show on `today`: alive when it reached yesterday, today or one day ahead, else 0 (nothing is shown; no loss is announced).
export const liveRun = (run, today) => (run && validDay(today) && (reached(run, today) || run.last === dayBefore(today)) ? run.run : 0);
// A finished daily is saved in two writes, in this order: the daily's own record exactly as before this record existed
// (so a full storage never costs a player more than it did), then the run. Both are tried. store: { run(): the raw
// run record, putDaily(keep), putRun(run) }, the puts answering true when the write held. The run is read back after its
// write. Returns whether everything was saved, and the run record storage now holds.
export function saveDaily(store, keep, benchDay, today) {
  const raw = store.run(), had = readRun(raw);
  const daily = store.putDaily(keep);
  const next = credit(had, benchDay, today);
  if (next === had) return { saved: !!daily, run: had };
  next.best = Math.max(next.best, bestOf(raw));
  const put = store.putRun(next), now = readRun(store.run());
  return { saved: !!daily && !!put && !!now && now.last === next.last && now.run === next.run && now.best === next.best, run: now };
}
