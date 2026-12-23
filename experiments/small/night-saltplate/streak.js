// Days in a row with the daily figure printed. Pure rules, shared by the page and bots.mjs.
// One rule (2026-12-22 review): a print is credited to day D, the UTC day its daily figure was started for. Against the
// stored { last, run }: D equal to `last` or earlier leaves the record untouched (an older figure finished late, a second
// print, a clock set back); D the day after `last` gives run + 1; anything else starts at 1. A record whose `last` is
// more than one day ahead of the clock counts as absent (its best is kept). The clock is the real UTC day, never a ?date=.
// A print for a day more than one ahead of the clock (a ?date= in the future) is not credited: it would be read back as
// absent, and it would have cost the streak that was there.
const whole = value => Number.isInteger(value) && value > 0 ? value : 0;
// A real calendar day written YYYY-MM-DD: 2026-13-01 and 2026-02-30 are not.
export const realDay = day => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day)
  && !Number.isNaN(Date.parse(day + 'T00:00:00Z')) && new Date(Date.parse(day + 'T00:00:00Z')).toISOString().slice(0, 10) === day;
export const dayAfter = (day, n = 1) => new Date(Date.parse(day + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
// What is stored, made safe: anything unreadable, or dated more than a day ahead of the clock, is no streak.
export function streakRead(saved, clock) {
  const record = { v: 1, last: '', run: 0, best: whole(saved?.best), days: whole(saved?.days) };
  if (!realDay(saved?.last) || !whole(saved?.run) || (realDay(clock) && saved.last > dayAfter(clock))) return record;
  return { ...record, last: saved.last, run: whole(saved.run), best: Math.max(record.best, whole(saved.run)) };
}
// The record after a print credited to `day`, or null when it stays as it is.
export function streakAfter(saved, day, clock) {
  const record = streakRead(saved, clock);
  if (!realDay(day) || (realDay(clock) && day > dayAfter(clock)) || (record.last && day <= record.last)) return null;
  const run = record.last && day === dayAfter(record.last) ? record.run + 1 : 1;
  return { v: 1, last: day, run, best: Math.max(record.best, run), days: record.days + 1 };
}
// The daily's own record { day, best, tries } after a print of `day` in `seconds`, or null when it stays as it is. There is
// one slot, so a print never replaces the record of a day that is still to be believed (a real day, at most one ahead of
// the clock) when that day is newer, or when `day` itself is more than one day ahead of the clock (a ?date= in the future).
export function dailyAfter(saved, day, seconds, clock) {
  const same = saved?.day === day;
  if (!same && realDay(saved?.day) && saved.day <= dayAfter(clock) && (saved.day > day || day > dayAfter(clock))) return null;
  const best = same && Number.isFinite(saved.best) ? Math.min(saved.best, seconds) : seconds;
  return { v: 1, day, best, tries: (same ? whole(saved.tries) : 0) + 1 };
}
// Days in a row as of `clock`: alive until a day has passed with no print.
export function streakAlive(saved, clock) {
  const record = streakRead(saved, clock);
  return record.last && realDay(clock) && record.last >= dayAfter(clock, -1) ? record.run : 0;
}
