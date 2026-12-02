// Seeds for dailies and seeded play, the same numbers on every phone. Pure: no window, no document, so sims, bots and checks
// load it in Node.
//   mulberry32(seed)   a generator: () => a number in [0, 1). Seed 0 stays 0 (music.js rng() turns 0 into 1; a game that
//                      did the same keeps that in its own adapter, as Night Bells and Pour do)
//   fnv1a(text)        a 32-bit FNV-1a hash of the text, read by code point (for…of, first UTF-16 unit of each), as an unsigned integer
//   seeded(text)       mulberry32(fnv1a(text)): the small games' home and Splitlight seed their days this way
//   askedDay(asked, fallback)   asked when it looks like YYYY-MM-DD (a ?day= or ?date= override for checks and shared links),
//                      else fallback, which is today's UTC day unless given. Only the shape is checked, not the calendar.
// These replace copies that were the same bit for bit (2026-12-02); a game's existing seeds, days and saves do not change.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function fnv1a(text) {
  let h = 2166136261;
  for (const c of String(text)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

export const seeded = text => mulberry32(fnv1a(text));

export const askedDay = (asked, fallback = new Date().toISOString().slice(0, 10)) => /^\d{4}-\d{2}-\d{2}$/.test(asked || '') ? asked : fallback;
