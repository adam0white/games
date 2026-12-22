// The keeper's pages: rules for the defence puzzles (2026-12-22). Pure; used by the page, keeper-make.mjs and bots.mjs.
// A page is a position with Blue to move and Red threatening. Blue cannot score this turn. Blue must finish the turn
// on a point from which Red has NO scoring chain in the reply turn. Both questions are answered by a full search of
// the turn (every bounce chain), not by a depth limit, so "safe" means safe.
import { legal, apply, undo, clone, DY } from './sim.js';

const CAP = 200000;
// A chain that scores for the mover this turn, shortest-first within `deep` segments, then any; null when there is
// none; undefined when the search ran out of nodes (never on the committed pages: bots.mjs checks).
export function scoringChain(s, cap = CAP) {
  const t = clone(s), p = t.turn, path = [];
  if (t.winner >= 0) return null;
  let nodes = 0, out = false;
  const order = ds => ds.slice().sort((a, b) => (p === 0 ? DY[a] - DY[b] : DY[b] - DY[a]) || a - b);
  for (let limit = 1; limit <= 60; limit++) {
    let cut = false;
    const go = depth => {
      for (const d of order(legal(t))) {
        if (++nodes > cap) { out = true; return false; }
        const u = apply(t, d); path.push(d);
        if (t.winner === p && t.how === 'goal') return true;
        if (t.winner < 0 && t.turn === p) { if (depth + 1 < limit) { if (go(depth + 1)) return true; if (out) return false; } else cut = true; }
        path.pop(); undo(t, u);
      }
      return false;
    };
    if (go(0)) return path.slice();
    if (out) return undefined;
    if (!cut) return null;
  }
  return undefined;
}
// Every distinct position in which Blue's turn can end, each once with the first chain found that reaches it:
// { chain, safe, end } where end is 'pass' (turn handed over), 'goal', 'own' or 'stuck'. Two chains that leave the
// same ball point and the same ink are one position, whether the turn passed or the sheet ended. safe: the turn
// passed and Red has no scoring chain. Gives null when there are more than `max` positions.
export function turnEnds(s, max = 600) {
  const t = clone(s), p = t.turn, path = [], out = [], seen = new Set();
  let over = false;
  (function go() {
    for (const d of legal(t)) {
      if (over) return;
      const u = apply(t, d); path.push(d);
      const key = t.ball + ':' + t.mask.join('');
      if (t.winner >= 0) { if (!seen.has(key)) { seen.add(key); out.push({ chain: path.slice(), safe: false, end: t.winner === p ? (t.how === 'goal' ? 'goal' : 'stuck-them') : t.how }); } }
      else if (t.turn !== p) {
        if (!seen.has(key)) { seen.add(key); const reply = scoringChain(t); if (reply === undefined) over = true; out.push({ chain: path.slice(), safe: reply === null, end: 'pass' }); }
      } else go();
      path.pop(); undo(t, u);
      if (out.length > max) over = true;
    }
  })();
  return over ? null : out;
}
// The shortest safe way to finish the turn, or null.
export function safeChain(s) {
  const ends = turnEnds(s);
  if (!ends) return null;
  const safe = ends.filter(e => e.safe).sort((a, b) => a.chain.length - b.chain.length);
  return safe.length ? safe[0].chain : null;
}
