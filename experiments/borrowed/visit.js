// Replay a visit with the same walking, abilities and puzzle actions as a player.
import { walkTo, step, tileOf, use, ready, solvePuzzle, pickLie, later, showMe } from './sim.js';

export function ticks(s, n) { for (let i = 0; i < n && s.status === 'play' && !s.open; i++) step(s); }
export function boulderNear(s, spot) {
  for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    const x = spot.x + dx, y = spot.y + dy;
    if (s.grid[y * s.w + x] === 'B') return { x, y };
  }
  return null;
}

function deduce(s, wanted) {
  const index = solvePuzzle(s.faces, s.known, s.open.puzzle, s.exposed);
  if (index >= 0) pickLie(s, index);
  else if (s.open === wanted) showMe(s);
  else later(s);
}
export function visitMemory(s, spot, { slow = false, onPuzzle = deduce, onApproach } = {}) {
  function resolve() { if (s.open) onPuzzle(s, spot); }
  function walk(to, until = () => false) {
    // Each passing memory can interrupt the walk once. Choosing Later or solving it resumes the trip.
    for (let tries = 0; tries < 8 && s.status === 'play'; tries++) {
      walkTo(s, to.x, to.y);
      let frames = 0;
      while (s.status === 'play' && !s.open && (s.path.length || s.anim) && !until()) {
        if (slow && frames % 2) {
          const path = s.path; s.path = []; step(s); s.path = path;
        } else step(s);
        if (++frames > 60 * 60 * 15) throw new Error('walk never ended');
      }
      if (!s.open) return;
      const reached = s.open === spot;
      resolve();
      if (reached || until()) return;
    }
  }

  const lock = spot.lock;
  if (lock === 'push') {
    const rock = boulderNear(s, spot);
    if (rock) { walk(rock); if (s.status !== 'play') return; use(s, 'push'); }
  } else if (lock === 'leap' && !s.bridge) {
    const here = tileOf(s);
    if (here.x !== s.landing.x || here.y !== s.landing.y) {
      walk(s.pad);
      if (s.status !== 'play') return;
      use(s, 'leap'); ticks(s, 40);
    }
  }
  if (s.status !== 'play') return;
  if (lock === 'rewind') {
    walk(spot, () => ready(s, 'rewind'));
    if (!spot.taken && s.status === 'play') { use(s, 'rewind'); resolve(); }
  } else if (lock === 'dark') {
    walk(spot);
    if (!spot.open && s.status === 'play') use(s, 'glow');
    ticks(s, 2); resolve();
  } else walk(spot, onApproach);
  ticks(s, 1); resolve();
}
