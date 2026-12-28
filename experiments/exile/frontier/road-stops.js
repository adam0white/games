// A full trading day includes real breaks at known points on the road.
// Each complete four-hour stretch funds one hour away from the load.
// Split the walking evenly between breaks. The announced arrival holds.
import { hourTicks } from './workdays.js';

function count(t) {
  return t && !t.forage ? Math.min(4, Math.floor((t.end - t.depart) / (4 * hourTicks))) : 0;
}

export const scheduled = t => count(t) > 0;
export const validStops = (t, full = true) => t?.rests === (full && scheduled(t) ? true : undefined);

export function stops(t) {
  if (!t?.rests) return [];
  const n = count(t), walking = t.end - t.depart - n * hourTicks;
  const list = [];
  for (let i = 0; i < n; i++) {
    const from = t.depart + Math.round(walking * (i + 1) / (n + 1)) + i * hourTicks;
    list.push({ from, until: from + hourTicks });
  }
  return list;
}
