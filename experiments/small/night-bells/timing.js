// The timing of a whole night (2026-12-24, lab-c8ly): which way the mistimed taps leaned, for the result card. Pure.
// A tap is { x, miss }: x is its distance from the top of the swing in half-widths of the glow, so -1 to 1 is the glow,
// below -1 early and above 1 late. Only taps whose timing was the fault are misses here (main.js tapSide).
export const LEAST = 3, REACH = 2.6; // fewer misses than this say nothing; the strip shows this many half-widths a side
export function lean(taps) {
  const early = taps.filter(t => t.miss && t.x < 0).length, late = taps.filter(t => t.miss && t.x > 0).length, of = early + late;
  if (of < LEAST) return null;
  // Three in four or more to one side is a habit worth naming; less is said as it is.
  return { early, late, of, key: early * 4 >= of * 3 ? 'leanEarly' : late * 4 >= of * 3 ? 'leanLate' : 'leanBoth' };
}
// The strip as marks from 0 to 100 across; a tap further out than the strip stays on its edge.
export const mark = x => Math.round((50 + 50 * Math.max(-1, Math.min(1, x / REACH))) * 10) / 10;
export const GLOW = [mark(-1), mark(1)];
