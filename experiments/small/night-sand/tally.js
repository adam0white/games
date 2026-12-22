// What the "fewest" number on a bed counts (2026-12-23): handfuls, and takes of the board. A handful is counted when
// the hand takes sand while holding none, and again when it takes sand after pouring some of what it held (POURED
// grains or more since it last took any). So a second handful taken within one long press counts as a second one,
// whether or not the first had run out, and one unbroken press cannot clear a bed "in one". A handful that only grows
// as the hand drags through sand is one handful. Pure: bots.mjs loads it in Node.
export const POURED = 8;
export function counter() {
  let n = 0, board = false, load = 0, peak = 0;
  return {
    // Call after every press, move, release and sim tick with the sim's hand.
    see(hand) {
      const hasBoard = !!hand.down && !!hand.board, now = hand.down && !hand.board ? Math.max(0, hand.load || 0) : 0;
      if (hasBoard && !board) n++;
      if (now > load && (load === 0 || peak - load >= POURED)) { n++; peak = now; }
      else if (now > peak) peak = now;
      if (now === 0) peak = 0;
      board = hasBoard; load = now;
      return n;
    },
    reset() { n = 0; board = false; load = 0; peak = 0; },
    get n() { return n; }
  };
}
// A day as the address gives it: a real calendar day 'YYYY-MM-DD', else ''.
export function realDay(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text || '')) return '';
  const at = Date.parse(text + 'T00:00:00Z');
  return Number.isFinite(at) && new Date(at).toISOString().slice(0, 10) === text ? text : '';
}
