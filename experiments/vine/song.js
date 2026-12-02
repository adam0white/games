// What Night Vine's music hears (kit/music.js, 2026-11-24). It reads the bed; it never changes it, and sim.js never
// calls it. The page and bots.mjs both use it, so the bots check the same mapping the player hears.
// The 'flute' preset (a garden at night): minor chords while the vine climbs, turning major near the window.
// Volume from measuring the rendered mix (NOTES.md, 2026-11-24).
export const SONG = { preset: 'flute', volume: 0.8 };
const clamp = n => Math.max(0, Math.min(1, n));
const worst = s => s.flowers.reduce((m, f) => (f.dead ? m : Math.max(m, f.stress)), 0);   // a wilted flower is past danger
// Each frame: progress is the bed's own count of steps (tendrils caught, bunches ripe, the window) out of all of them;
// danger is the most stressed flower under shade or the last part of the night running out; light is what is left of either.
// Once every bunch is ripe, the window's own step fills in as the vine closes on it, so the chords turn major on the
// final approach on every bed (sweep 2026-12-02: beds with two trellis eyes or fewer never got there).
export function mood(s) {
  const steps = 2 * s.arms.length + 1;
  const late = clamp((s.time / s.night - 0.6) / 0.4), danger = Math.max(worst(s), late * 0.8);
  return { progress: clamp((walk(s) + approach(s)) / steps), danger, light: clamp(1 - danger) };
}
const POT = { x: 158, y: 330 }, EDGE = 22;   // the trunk's top (sim.js plant) and the window's reach (sim.js tend)
function approach(s) {
  if (s.window.reached || !s.arms.every(a => a.ripe)) return 0;
  const from = s.arms.reduce((top, a) => (a.y < top.y ? a : top), POT), far = Math.hypot(from.x - s.window.x, from.y - s.window.y) - EDGE;
  const near = Math.min(...s.tips.filter(t => !t.weed).map(t => Math.hypot(t.x - s.window.x, t.y - s.window.y) - EDGE));
  return far > 0 && Number.isFinite(near) ? 0.999 * clamp(1 - near / far) : 0;
}
const walk = s => s.arms.filter(a => a.grip >= 0).length + s.arms.filter(a => a.ripe).length + (s.window.reached ? 1 : 0);
// Counters to compare across a frame (ticks and the player's cuts between two frames). `cuts`: the page's count of cuts
// that took wood (prune() returned more than 0); the bed itself does not count them.
export const look = (s, cuts = 0) => ({ cuts, grips: s.arms.filter(a => a.grip >= 0).length, ripe: s.arms.filter(a => a.ripe).length,
  window: s.window.reached ? 1 : 0, wilted: s.flowers.filter(f => f.dead).length + (s.status === 'dawn' || s.status === 'choked' ? 1 : 0) });
// What the player did since: a tendril catching an eye, a bunch ripening, the window reached and a cut each play the next
// note of the bed's tune. A cut that drops a held tendril (and its bunch) is a note not played. A wilted flower is a blow, and so is a bed lost to dawn or bindweed.
export function heard(before, s, cuts = 0) {
  const now = look(s, cuts), lost = Math.max(0, before.grips - now.grips), cut = now.cuts - before.cuts;
  return {
    notes: Math.max(0, now.grips - before.grips) + Math.max(0, now.ripe - before.ripe) + Math.max(0, now.window - before.window) + (lost ? 0 : cut),
    misses: lost,
    blows: now.wilted - before.wilted,
  };
}
