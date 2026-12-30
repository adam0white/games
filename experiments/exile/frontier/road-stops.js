// A full trading day includes real breaks at known points on the road.
// Each complete four-hour stretch funds one hour away from the load.
// Split the walking evenly between breaks. The announced arrival holds.
import { hourTicks as ordinaryHour, workday } from './workdays.js';

const breaks = (span, hour) => Math.min(4, Math.floor(span / (4 * hour)));
const count = (t, w) => t && !t.forage ? breaks(t.end - t.depart, workday(w).hourTicks) : 0;

// The original timetable already includes rests. Preserve the time on
// foot, then allow one new local hour off per three local hours walked.
export function roadDuration(w, ticks) {
  const { hourTicks } = workday(w);
  if (hourTicks === ordinaryHour) return ticks;
  const walking = ticks - breaks(ticks, ordinaryHour) * ordinaryHour;
  return walking + Math.min(4, Math.floor(walking / (3 * hourTicks))) * hourTicks;
}

export const scheduled = (t, w) => count(t, w) > 0;
export const validStops = (t, full = true, w) => t?.rests === (full && scheduled(t, w) ? true : undefined);

export function stops(t, w) {
  if (!t?.rests) return [];
  const { hourTicks } = workday(w);
  const n = count(t, w), walking = t.end - t.depart - n * hourTicks;
  const list = [];
  for (let i = 0; i < n; i++) {
    const from = t.depart + Math.round(walking * (i + 1) / (n + 1)) + i * hourTicks;
    list.push({ from, until: from + hourTicks });
  }
  return list;
}
