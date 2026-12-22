// Paper Pitch, 2026-12-22: small pure helpers for the page (and for bots.mjs, which checks them in Node).

// Pitch sizes a match can be played on. Classic is the ladder's pitch; the others are friendlies.
export const SIZES = { classic: [8, 10], small: [6, 8], wide: [10, 8], long: [6, 12] };

// How long the bot takes to draw the i-th line of one turn (ms). Steady is the pace the game always had. Quick starts
// faster and speeds up along a chain, so a 23-line bot turn takes 3.1 s in place of 6.7 s (bots.mjs measures it).
export const botMs = (pace, i) => (pace === 'quick' ? Math.max(90, Math.round(150 * 0.88 ** i)) : 250);
export const humanMs = pace => (pace === 'quick' ? 100 : 150);
export const botWait = pace => (pace === 'quick' ? 220 : 380);

// The trail: the log indices of the last turn by the player who is not drawing now, so a player can see where the
// ball just came from. `turn` is the player to move; lines the mover has drawn this turn are skipped. When the sheet
// is over, the trail is the last turn drawn (the scoring chain).
export function trailOf(log, turn, over = false) {
  let i = log.length - 1;
  if (!over) while (i >= 0 && log[i][2] === turn) i--;
  if (i < 0) return [];
  const who = log[i][2], out = [];
  while (i >= 0 && log[i][2] === who) out.unshift(i--);
  return out;
}

// A screen direction as a words.js key: dx, dy are screen deltas (y grows downward).
export function dirName(dx, dy) {
  const h = Math.abs(dx) < 1 ? '' : dx > 0 ? 'R' : 'L', v = Math.abs(dy) < 1 ? '' : dy > 0 ? 'D' : 'U';
  return 'dir' + v + h;
}

// Records under their own key (pitch:stats), so the old saves keep their formats: the longest bounce chain in a ladder
// match, the highest level beaten (1 to 8), and a star per puzzle solved in the fewest lines. Values only grow, and
// what another tab wrote is merged before a write.
export function records(readJson, writeJson, KEY = 'pitch:stats') {
  const clean = o => ({ chain: Math.max(0, Number(o?.chain) || 0), top: Math.max(0, Math.min(8, Number(o?.top) || 0)), stars: o?.stars && typeof o.stars === 'object' ? { ...o.stars } : {} });
  const mine = clean(readJson(KEY, null));
  const sync = () => {
    const disk = clean(readJson(KEY, null));
    mine.chain = Math.max(mine.chain, disk.chain); mine.top = Math.max(mine.top, disk.top);
    for (const id of Object.keys(disk.stars)) if (disk.stars[id]) mine.stars[id] = 1;
  };
  const store = () => { sync(); return writeJson(KEY, mine); };
  return {
    // What another tab wrote is read before every comparison and every read: a tab opened earlier used to announce a
    // "new best" below the saved one, and showed old records until it wrote.
    get: () => { sync(); return { chain: mine.chain, top: mine.top, stars: Object.keys(mine.stars).filter(id => mine.stars[id]).length }; },
    chain(n) { sync(); if (n <= mine.chain) return false; mine.chain = n; store(); return true; },
    top(level) { sync(); if (level <= mine.top) return false; mine.top = level; store(); return true; },
    star(id) { sync(); if (mine.stars[id]) return false; mine.stars[id] = 1; store(); return true; },
    starred: id => { sync(); return !!mine.stars[id]; },
  };
}

// A book of tries ({ id: { tries, solved, at } }) takes in what another tab saved: the larger count of tries, and a
// page solved anywhere stays solved with its FIRST recorded completion (the smaller `at`). Call it before counting a
// new try, or a try made in another tab is lost.
export function mergeBook(mine, disk) {
  if (!disk || typeof disk !== 'object') return mine;
  for (const [id, r] of Object.entries(disk)) {
    if (!r || typeof r !== 'object') continue;
    const m = mine[id] ??= { tries: 0, solved: false };
    m.tries = Math.max(Number(m.tries) || 0, Number(r.tries) || 0);
    if (r.solved) { const at = Number(r.at) || Number(r.tries) || 1; m.at = m.solved ? Math.min(Number(m.at) || at, at) : at; m.solved = true; }
  }
  return mine;
}

// What drawing to direction d does, found by playing it on a copy: 'goal', 'own', 'stuck' (the ball has nowhere to go
// and the mover loses the sheet), 'bounce' (the mover draws again) or 'ends'. `sim` is { clone, apply }.
export function pickKind(s, d, { clone, apply }) {
  const u = clone(s), p = s.turn;
  apply(u, d);
  if (u.winner >= 0) return u.how === 'stuck' ? 'stuck' : u.winner === p ? 'goal' : 'own';
  return u.turn === p ? 'bounce' : 'ends';
}
