// Stable dailies (owner, 2026-12-03: "not changing the daily selection and data when adding new games"). A daily that
// draws from a content list draws only from the entries that list had on that day, so new content never moves a day
// already played, and a day's result keeps meaning the same puzzle.
//
//   steps     [[from, count], ...] in date order. The first step's from is '' (every day before the next step).
//   upTo(steps, day)          how many entries (or how large a range) the daily uses on day
//   onDay(list, steps, day)   list.slice(0, upTo(steps, day)): the entries the daily may draw from on day
//
// To add content: append it at the end of the list, then add a step [from, newLength] whose from is at least two days
// after the change ships (before SHARED_DAY_FROM a phone-date daily reached a date up to 14 hours before UTC did; Thankful
// still follows the phone's date and shows tomorrow).
// Content appended without a step is not drawn by the daily at all. Never insert, reorder or remove inside the counted
// part. scripts/stable-picks.test.mjs checks every daily that uses this (AGENTS.md, "Consistency for players").
// Pure: sims, bots and checks load it in Node.
export function upTo(steps, day) {
  let n = steps[0][1];
  for (const [from, count] of steps) if (from <= day) n = count;
  return n;
}
export const onDay = (list, steps, day) => list.slice(0, upTo(steps, day));

// ---------- one day for every daily (owner, 2026-12-15: "Shared day is a must") ----------
// Most dailies have always changed at 00:00 UTC. Grapevine, Night Vine, Borrowed Time and Night Channels changed at the
// phone's own midnight, so two players could hold different "today" puzzles. From SHARED_DAY_FROM (a UTC date) they
// follow UTC too. Before it they keep the phone's date, so every day already played keeps its key, seed and puzzle.
// A date string still means the same puzzle as before: only the moment a phone moves on to the next date changes.
// At the switch a phone east of UTC keeps its date a few hours longer, and a phone west of UTC moves on a few hours
// early; the day never goes back and none is skipped (scripts/shared-day.test.mjs walks every offset).
// Thankful Garden stays on the phone's date: it is a diary of the player's own days, not a puzzle shared by date.
export const SHARED_DAY_FROM = '2026-12-18';
const pad2 = n => String(n).padStart(2, '0');
export const utcDay = (now = new Date()) => new Date(now).toISOString().slice(0, 10);
export const phoneDay = (now = new Date()) => { const d = new Date(now); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
// 'utc' once the shared day is in force, 'local' before (the zones of kit/tomorrow.js and today/dailies.js).
export const sharedZone = (now = new Date(), from = SHARED_DAY_FROM) => (utcDay(now) >= from ? 'utc' : 'local');
// The day of a daily that used to follow the phone's date.
export const sharedDay = (now = new Date(), from = SHARED_DAY_FROM) => (sharedZone(now, from) === 'utc' ? utcDay(now) : phoneDay(now));
// That day as a Date at the phone's noon, for code that reads getFullYear/getMonth/getDate or steps days with setDate.
export function sharedDate(now = new Date(), from = SHARED_DAY_FROM) {
  const [y, m, d] = sharedDay(now, from).split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}
// The zone for the "next daily" line (kit/tomorrow.js) and for /today/'s note on a phone-date daily: which midnight ends
// its current day. On the last UTC day before the switch, a phone whose own date equals the UTC date sees the day end
// at 00:00 UTC (the switch), so it counts to that. A phone east of UTC that is already on the switch date keeps that
// day until the UTC midnight after next; the line there still counts to the phone's midnight, wrong by hours for that
// one day only (accepted, 2026-12-15).
export function lineZone(now = new Date(), from = SHARED_DAY_FROM) {
  if (sharedZone(now, from) === 'utc') return 'utc';
  const eve = new Date(Date.parse(from + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10);
  return utcDay(now) === eve && phoneDay(now) === eve ? 'utc' : 'local';
}
