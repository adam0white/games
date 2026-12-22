// The daily run: days in a row the day's bench was exposed. Pure; runs in Node (logic.test.mjs) and in the page.
// The record is { last: 'YYYY-MM-DD', run, best }. Rules:
// - a credit is given only when a bench is exposed on its own UTC day (`benchDay === today`); a bench finished on a
//   later day never credits, in whichever order benches are finished;
// - at most one credit a day: the day in `last` gives no second one;
// - `best` never goes down, whatever the clock does;
// - anything malformed in storage is ignored, never thrown on;
// - in doubt there is no credit: a run write that failed leaves storage as it was, so the next credit starts a run of
//   one unless the stored record itself holds yesterday.
export const validDay = day => {
  if (typeof day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(day)) return false;
  const at = Date.parse(day + 'T00:00:00Z');
  return Number.isFinite(at) && new Date(at).toISOString().slice(0, 10) === day; // 2026-11-40 does not round-trip
};
export const dayBefore = day => new Date(Date.parse(day + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10);
const whole = n => (Number.isFinite(n) && n >= 1 ? Math.min(100000, Math.trunc(n)) : 0);
// What storage holds, or null. Only this record counts: the daily's own one-day record never stands in for it,
// because that record cannot say on which day its bench was finished or whether a run write was lost after it.
export function readRun(raw) {
  if (raw && typeof raw === 'object' && validDay(raw.last) && Number.isFinite(raw.run) && raw.run >= 0) return { last: raw.last, run: whole(raw.run), best: Math.max(whole(raw.best), whole(raw.run)) };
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
// A finished daily is saved in two writes, in this order: the daily's own record exactly as before this record existed
// (so a full storage never costs a player more than it did), then the run. Both are tried. store: { run(): the raw
// run record, putDaily(keep), putRun(run) }, the puts answering true when the write held. Returns whether everything
// was saved, and the run record storage now holds.
export function saveDaily(store, keep, benchDay, today) {
  const had = readRun(store.run());
  const daily = store.putDaily(keep);
  const next = credit(had, benchDay, today);
  const kept = next === had || store.putRun(next);
  return { saved: !!daily && !!kept, run: kept ? next : had };
}
