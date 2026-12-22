// Records a player can chase (2026-12-22 polish). Pure: the page stores what these return, check.mjs asserts them in Node.
//   bests   { evening: seconds }   key night-flock-2:bests    the fastest campaign win with every sheep home
//   streak  { last, n, best }      key night-flock-2:streak   daily evenings won on consecutive UTC days
export const dayBefore = date => new Date(Date.parse(date) - 86400000).toISOString().slice(0, 10);

// A win beats the best when every sheep is home, the pace is not the eased one (calm), and it is faster (or the first).
export function beats(before, took, { allHome, pace }) {
  return allHome && pace !== 'calm' && Number.isFinite(took) && (!(before > 0) || took < before);
}

// The bests to store after an all-home win of `level` in `took` seconds, merged into what storage holds now: the
// faster time stays (null: nothing to write).
export function mergeBest(stored, level, took, how) {
  const map = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
  const before = Number.isFinite(map[level]) && map[level] > 0 ? map[level] : null;
  return beats(before, took, how) ? { ...map, [level]: took } : null;
}
// The time as the cards show it and as the best stores it: one rounding for both.
export const shown = seconds => Number(seconds.toFixed(1));

// The streak after a daily dated `date` is won. Each day counts once, by the date of the daily that was won, and the
// streak never goes back to an earlier day (null: nothing to write).
export function nextStreak(streak, date) {
  if (streak?.last >= date) return null;
  const n = streak?.last === dayBefore(date) && Number.isInteger(streak.n) && streak.n > 0 ? streak.n + 1 : 1;
  return { last: date, n, best: Math.max(n, Number.isInteger(streak?.best) ? streak.best : 0) };
}

// The streak to show today: alive if the last win was today or yesterday.
export function streakOn(streak, today) {
  return streak && Number.isInteger(streak.n) && streak.n > 0 && (streak.last === today || streak.last === dayBefore(today)) ? streak.n : 0;
}

// A name for the star total (0 to 60): five ranks, the last for every star.
export const rankOf = stars => stars >= 60 ? 4 : Math.max(0, Math.min(3, Math.floor(stars / 15)));
