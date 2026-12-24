// Start with today/dailies.js's accepted dates and open tiles. The tiles can display a
// fallback score for missing fields. A badge needs the result the game actually writes.
import { today, localDay, utcDay } from '../today/dailies.js';

const score = n => Number.isSafeInteger(n) && n >= 0;
const stars = n => Number.isInteger(n) && n >= 1 && n <= 3;
const results = {
  lantern: ['lantern-daily', r => score(r?.s)],
  grapevine: ['grapevine-save', (r, day) => stars(r?.daily?.[day])],
  harvest: ['harvest-save', (r, day) => score(r?.daily?.[day])],
  flock: ['night-flock-2:daily', r => score(r?.stars) && r.stars <= 7], // a win can have no stars
  vine: ['night-vine:garden', r => stars(r?.daily?.stars)],
  sling: ['sling-save', (r, day) => score(r?.days?.[day]?.score)], // tile checks seeds and seconds
  'night-bells': ['night-bells:daily', r => score(r?.plays) && r.plays > 0 && score(r.best)],
  'wild2-face-shift': ['wild2-face-shift:daily', r => score(r?.best)],
  'wild-pour': ['wild-pour:daily', () => true], // tile already calls the game's validBest
};
// Playing earns the sticker (`results`); a plate also needs a result above nothing, as today/dailies.js has it (`done`).
const filled = {
  harvest: (r, day) => r.daily[day] > 0,
  'night-bells': r => r.won === true || !Number.isFinite(r.rings) || r.rings > 0,
  'wild2-face-shift': r => r.best > 0,
};
// Use the exact saves the tiles read, even if another tab finishes a daily during this refresh.
export function dailyCounts(store, now) {
  const saves = new Map();
  const tiles = today({ json(key) {
    const value = store.json(key);
    saves.set(key, value);
    return value;
  } }, new Date(now));
  const played = new Set(), byDay = new Map();
  let best = 0, open = 0, done = 0;
  for (const tile of tiles) {
    if (!tile.locked) open++;
    if (!tile.days.length || !Object.hasOwn(results, tile.slug)) continue;
    const [key, valid] = results[tile.slug];
    const save = saves.get(key);
    const current = tile.zone === 'local' ? localDay(now) : utcDay(now);
    for (const day of tile.days) {
      if (typeof day !== 'string' || !Number.isFinite(Date.parse(day)) || utcDay(day) !== day || !valid(save, day)) continue;
      played.add(tile.slug);
      if (tile.locked || filled[tile.slug]?.(save, day) === false) continue;
      if (tile.done && day === current) done++;
      const n = (byDay.get(day) ?? 0) + 1;
      byDay.set(day, n);
      best = Math.max(best, n);
    }
  }
  return { tiles, played, best, open, dishes: Math.max(best, done) };
}
