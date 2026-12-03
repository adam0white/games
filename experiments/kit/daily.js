// Stable dailies (owner, 2026-12-03: "not changing the daily selection and data when adding new games"). A daily that
// draws from a content list draws only from the entries that list had on that day, so new content never moves a day
// already played, and a day's result keeps meaning the same puzzle.
//
//   steps     [[from, count], ...] in date order. The first step's from is '' (every day before the next step).
//   upTo(steps, day)          how many entries (or how large a range) the daily uses on day
//   onDay(list, steps, day)   list.slice(0, upTo(steps, day)): the entries the daily may draw from on day
//
// To add content: append it at the end of the list, then add a step [from, newLength] whose from is at least two days
// after the change ships (a local-date daily reaches a date up to 14 hours before UTC does; Thankful shows tomorrow).
// Content appended without a step is not drawn by the daily at all. Never insert, reorder or remove inside the counted
// part. scripts/stable-picks.test.mjs checks every daily that uses this (AGENTS.md, "Consistency for players").
// Pure: sims, bots and checks load it in Node.
export function upTo(steps, day) {
  let n = steps[0][1];
  for (const [from, count] of steps) if (from <= day) n = count;
  return n;
}
export const onDay = (list, steps, day) => list.slice(0, upTo(steps, day));
