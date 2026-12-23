// The case book: Play walks through numbered cases, each a short life with its own candle. Pure; the page and bots.mjs
// share it. The classic life (Daily, ?seed=) does not use it.
//
//  case 1   the child only: one face to name, plain lies                (a first accusation inside a minute)
//  case 2   child and grown-up: torn photographs join
//  case 3   the whole life: signed photographs join
//  case 4+  "never" photographs join (a crossed-out thing: "never had a cat"), more of them case by case
//  then     a shorter candle, a faster burn and less telling first memories, nearing their limits by case 12
//
// Every number difficulty touches reads one gradient (kit/curve.js) at progress = case - 1.
import { gradient } from '../kit/curve.js';
import { visitMemory } from './visit.js';
import { CHAPTERS, LIFE, years, newRun, nextChapter, guess, consistent, tileOf,
  SPEED, LOCK_ABILITY, COST, showCost, solvePuzzle } from './sim.js';

export const CASES = 12; // the book; after case 12 Play replays the case with the fewest stars
export const PER_CHAPTER = 45; // the classic candle is 135 years for three chapters
export const NEVER_FROM = 4;
export const CURVE = gradient({ half: 2 }, {
  // candle years per chapter, as a share of the classic 45: generous first, then tighter than the classic life
  slack: { start: 1.5, limit: 0.78, rate: 1.1, hard: [0.78, 1.5] },
  // burn while you walk, times the classic burn
  burn: { start: 1, limit: 1.5, rate: 0.9, hard: [1, 1.5] },
  // how little the first memory tells: 0 the most telling entry, 1 the least
  subtle: { start: 0, limit: 1, rate: 1, hard: [0, 1] },
  // the share of plain lies that may turn into "never" photos, once they have joined
  never: { start: 0.35, limit: 1, rate: 0.8, hard: [0.35, 1] },
});

export const chaptersOf = n => Math.min(3, Math.max(1, n));
// A case's deal: the same case and attempt always deal the same run; a retry deals a new one.
export function caseSeed(n, attempt = 0) {
  let h = (Math.imul(n + 1, 0x9e3779b1) ^ Math.imul(attempt + 7, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}
// opts.pace: 'relaxed' halves the burn (a setting; Daily ignores it).
export function planOf(n, { pace = 'normal' } = {}) {
  const v = CURVE.at(n - 1), chapters = chaptersOf(n);
  const life = Math.round(PER_CHAPTER * chapters * v.slack);
  return {
    case: n, chapters, life,
    burn: v.burn * (pace === 'relaxed' ? 0.5 : 1),
    // child, grown-up, old: the child starts at the most telling entry, the old one is always the least telling
    entry: [0.6 * v.subtle, 0.5 + 0.5 * v.subtle, 1],
    never: n >= NEVER_FROM ? v.never : 0,
  };
}

// Stars. Solved (one star) needs every self named right AND proven: the memories found left only that face. A lucky
// right name does not solve a case, so guessing never moves the book on. Two and three stars: years left at the end,
// as a share of the case's candle, capped at a proven remainder for the deal.
export const PAR = [0.3, 0.5];
// Order the locks by the cost of proving the face, including paid answers. Straight-line walking
// distance breaks close choices. The award uses the actual trip through the island below.
export function proofRoute(s) {
  let best = { cost: Infinity, locks: [] };
  function search(from, known, seals, left, cost, locks) {
    if (cost >= best.cost) return;
    if (consistent(s.faces, known).length === 1) { best = { cost, locks }; return; }
    for (const p of left) {
      const z = p.puzzle;
      const next = [...known];
      p.dims.forEach(d => { next[d] = s.faces[s.answer][d]; });
      // A Reveal is a legal expense, at the run's own price, if these photographs cannot yet be deduced.
      const reveal = z && solvePuzzle(s.faces, known, z, seals) < 0 ? showCost(s) : 0;
      const seal = z?.frags[z.liar].seal;
      const travel = Math.hypot(from.x - p.x, from.y - p.y) / SPEED * s.burn;
      const price = COST[LOCK_ABILITY[p.lock]] ?? 0;
      search(p, next, seal === undefined ? seals : [...seals, seal], left.filter(q => q !== p),
        cost + price + reveal + travel, [...locks, p.lock]);
    }
  }
  search(tileOf(s), s.known, [], s.spots, 0, []);
  return best;
}

// The reference route, replayed on the original deal with the run's own Reveal price: walking, abilities and any
// Reveal a proof needs are paid as a player pays them. Returns the finished copy; the player's run is not touched.
function replayRoute(s) {
  // Copies: the replay must not touch the player's run, whose order, lies and plan it shares otherwise.
  const fresh = newRun(s.seed, structuredClone({ ...s.opts, order: s.order, lies: s.lies, plan: s.plan ?? undefined, show: s.show }));
  do {
    for (const lock of proofRoute(fresh).locks) {
      const spot = fresh.spots.find(p => p.lock === lock);
      if (!spot.taken) visitMemory(fresh, spot);
    }
    const [face] = consistent(fresh.faces, fresh.known);
    guess(fresh, face);
  } while (nextChapter(fresh));
  return fresh;
}
// "Today's sure route": the years the reference route keeps on this deal, or null when it does not prove every self.
// For the Daily end card; it sets no star and no score.
const routeByRun = new WeakMap();
export function referenceYears(s) {
  if (routeByRun.has(s)) return routeByRun.get(s);
  let out = null;
  try { const fresh = replayRoute(s); if (solvedRun(fresh)) out = years(fresh); } catch { /* no number is shown */ }
  routeByRun.set(s, out);
  return out;
}
const targetsByRun = new WeakMap();
export function starTargets(s) {
  if (targetsByRun.has(s)) return targetsByRun.get(s);
  const full = s.plan?.life ?? LIFE;
  const standard = PAR.map(share => Math.ceil(share * full));
  if (!s.plan) return standard;
  // Regenerate from the original deal, including for checkpoints. What the player did never sets their par.
  let targets = standard;
  try {
    const fresh = replayRoute(s);
    // A reference route that fails to prove every self keeps the standard goals.
    if (solvedRun(fresh) && years(fresh) > 1) {
      const three = Math.min(standard[1], years(fresh));
      targets = [Math.min(standard[0], three - 1), three];
    }
  } catch { /* the standard goals stand */ }
  targetsByRun.set(s, targets);
  return targets;
}
export function solvedRun(s) {
  return s.status === 'remembered' && s.chapters.length === (s.last ?? CHAPTERS.length - 1) + 1 && s.chapters.every(c => c.right && c.proven);
}
export function starsOf(s) {
  if (!solvedRun(s)) return 0;
  return 1 + starTargets(s).filter(target => years(s) >= target).length;
}
// A clean proof: the case solved with no Reveal and no wrong photo tap. It earns a wax seal beside the stars; no
// price, star or score depends on it. Without the photograph puzzles (?lies=0) there is nothing to prove, so no seal.
export const cleanRun = s => solvedRun(s) && s.lies && s.puzzles.shown === 0 && s.puzzles.wrong === 0;
// The next case Play deals: the first unsolved one; when all are solved, the lowest with fewer than three stars;
// with three stars everywhere, the lowest without a seal (book.clean, absent in older saves); else the last.
export function nextCase(book) {
  const stars = book?.stars ?? {}, clean = book?.clean ?? {};
  for (let n = 1; n <= CASES; n++) if (!stars[n]) return n;
  for (let n = 1; n <= CASES; n++) if (stars[n] < 3) return n;
  for (let n = 1; n <= CASES; n++) if (!clean[n]) return n;
  return CASES;
}
// 'cases' while a case lacks three stars, 'seals' while only seals are left, 'done' when nothing is.
export function bookState(book) {
  const stars = book?.stars ?? {}, clean = book?.clean ?? {};
  for (let n = 1; n <= CASES; n++) if (!(stars[n] >= 3)) return 'cases';
  for (let n = 1; n <= CASES; n++) if (!clean[n]) return 'seals';
  return 'done';
}
