// Seed Sling, page-only notes on a flight (2026-12-22). Nothing here changes a rule or an outcome: sim.js flies the
// seed, and these functions only read where it went, so the page can say why it did not take. The Worker that replays
// today's garden does not import this file.
import { RADIUS, step, select, choose, launch } from './sim.js';

export const NEAR = 30;   // world units: a seed that falls past a patch this close to its edge "just missed"

// One tick of a flight. b is the seed after the tick, (px, py) where it was before. note keeps the first open patch
// the seed ROSE through (patches are crossed from above only, so that reads as a hit and is not one) and the closest
// open patch it fell past.
export function watch(note, l, isOpen, px, py, b) {
  for (let i = 0; i < l.platforms.length; i++) {
    const p = l.platforms[i];
    if (!p.target || !isOpen(i)) continue;
    if (py > p.y && b.y <= p.y && !note.under) {
      const u = (py - p.y) / (py - b.y || 1), x = px + (b.x - px) * u;   // where it crossed the patch's height
      if (x >= p.x - RADIUS && x <= p.x + p.w + RADIUS) note.under = { i, x, y: p.y };
    }
    const top = p.y - RADIUS;
    if (py <= top && b.y >= top) {
      const u = (top - py) / (b.y - py || 1), x = px + (b.x - px) * u;
      const gap = x < p.x - RADIUS ? p.x - RADIUS - x : x > p.x + p.w + RADIUS ? x - (p.x + p.w + RADIUS) : 0;
      if (gap > 0 && gap <= NEAR && (!note.near || gap < note.near.gap)) note.near = { i, gap, x: x < p.x ? p.x : p.x + p.w, y: p.y };
    }
  }
  return note;
}

// Why a lost seed did not take, as one word: the rules' own reason, except that a seed which flew out is "near" when it
// fell just past a patch and "under" when it had risen through one.
export function why(note, reason) {
  if (reason !== 'away') return reason;
  return note?.near ? 'near' : note?.under ? 'under' : 'away';
}

// The practice garden: the same garden with every patch half as wide again about its centre, kept inside the garden.
// Pod rings and the thistle's reach are measured from patch centres, so they stay as they were.
export function widen(l, by = 1.5) {
  for (const p of l.platforms) {
    if (!p.target) continue;
    const w = Math.round(p.w * by), x = Math.max(0, Math.min(360 - w, Math.round(p.x - (w - p.w) / 2)));
    p.x = x; p.w = w;
  }
  l.practice = true;
  return l;
}

// A finish as [seeds, seconds]: fewer seeds first, then the shorter time.
export const betterRun = (a, b) => !b || a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);

// What a lost run mostly lost its seeds to, from a tally of causes: the commonest, ties to the one listed first.
export const CAUSES = ['under', 'bird', 'weed', 'water', 'thorn', 'rest', 'again', 'away'];
export function mainCause(tally) {
  let best = '', n = 0;
  for (const c of CAUSES) { const k = (tally?.[c] || 0) + (c === 'away' ? tally?.near || 0 : 0); if (k > n) { best = c; n = k; } }
  return best ? { cause: best, n } : null;
}

// The replay's next throw: q is one recorded throw [tick, flower, kind, dx, dy] (the list today's board is sent). The
// garden is stepped to the tick the player let go at, which skips the aiming, and the same throw is made. False when the
// rules refuse it. Called only while nothing is in the air, as the player's throw was.
export function replayThrow(s, q) {
  while (s.tick < q[0] && s.status === 'play') step(s);
  select(s, q[1]); choose(s, q[2]);
  return launch(s, q[3], q[4]) !== false;
}

// Which patches a seed in the air could still take: bare ones, and for an acorn also a patch the thistle holds (the
// acorn clears it). Used by the notes only.
export const openTo = (s, b) => i => !s.flowers.some(f => f.platform === i) && (b?.kind === 'a' || !s.weeds.includes(i));
