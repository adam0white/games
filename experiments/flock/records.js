// Records a player can chase (2026-12-22 polish). Pure: the page stores what these return, check.mjs asserts them in Node.
//   bests   { evening: seconds }   key night-flock-2:bests    the fastest campaign win with every sheep home
//   streak  { last, n, best }      key night-flock-2:streak   daily evenings won on consecutive UTC days
const dayPlus = (date, n) => new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10);
export const dayBefore = date => dayPlus(date, -1);
// A stored day counts only if it is a real date and at most one day ahead of the clock (`today`): a day written under a
// wrong clock must not block every daily until it comes. null: treat it as absent.
export function dayOf(value, today) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value) || !Number.isFinite(Date.parse(value)) || dayPlus(value, 0) !== value) return null;
  return value <= dayPlus(today, 1) ? value : null;
}
// The best stored for one evening, or null.
export const bestIn = (stored, level) => Number.isFinite(stored?.[level]) && stored[level] > 0 ? stored[level] : null;

// A win beats the best when every sheep is home, the pace is not the eased one (calm), and it is faster (or the first).
export function beats(before, took, { allHome, pace }) {
  return allHome && pace !== 'calm' && Number.isFinite(took) && (!(before > 0) || took < before);
}

// The bests to store after an all-home win of `level` in `took` seconds, merged into what storage holds now: the
// faster time stays (null: nothing to write).
export function mergeBest(stored, level, took, how) {
  const map = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
  return beats(bestIn(map, level), took, how) ? { ...map, [level]: took } : null;
}
// The time as the cards show it and as the best stores it: one rounding for both.
export const shown = seconds => Number(seconds.toFixed(1));

// The streak after a daily dated `date` is won. Each day counts once, by the date of the daily that was won, and the
// streak never goes back to an earlier day (null: nothing to write). A stored day that does not count (dayOf) starts
// the streak again and keeps its best.
export function nextStreak(streak, date, today) {
  const last = dayOf(streak?.last, today);
  if (last && last >= date) return null;
  const n = last === dayBefore(date) && Number.isInteger(streak.n) && streak.n > 0 ? streak.n + 1 : 1;
  return { last: date, n, best: Math.max(n, Number.isInteger(streak?.best) ? streak.best : 0) };
}

// The streak to show today: alive if the last win was yesterday or later (dayOf: at most one day ahead of the clock).
export function streakOn(streak, today) {
  return dayOf(streak?.last, today) >= dayBefore(today) && Number.isInteger(streak.n) && streak.n > 0 ? streak.n : 0;
}

// A name for the star total (0 to 60): five ranks, the last for every star.
export const rankOf = stars => stars >= 60 ? 4 : Math.max(0, Math.min(3, Math.floor(stars / 15)));
