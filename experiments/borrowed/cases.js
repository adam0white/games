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
// What a case introduces, for the case card: 'lie', 'torn', 'signed', 'never', or null.
export const newIn = n => ({ 1: 'lie', 2: 'torn', 3: 'signed', [NEVER_FROM]: 'never' })[n] ?? null;

// Stars. Solved (one star) needs every self named right AND proven: the memories found left only that face. A lucky
// right name does not solve a case, so guessing never moves the book on. Two and three stars: years left at the end,
// as a share of the case's candle.
export const PAR = [0.3, 0.5];
export function solvedRun(s) {
  return s.status === 'remembered' && s.chapters.length === s.last + 1 && s.chapters.every(c => c.right && c.proven);
}
export function starsOf(s) {
  if (!solvedRun(s)) return 0;
  const share = Math.max(0, s.life) / (s.plan?.life ?? 135);
  return 1 + (share >= PAR[0]) + (share >= PAR[1]);
}
// The next case Play deals: the first unsolved one; when all are solved, the lowest with fewer than three stars,
// else the last.
export function nextCase(book) {
  const stars = book?.stars ?? {};
  for (let n = 1; n <= CASES; n++) if (!stars[n]) return n;
  for (let n = 1; n <= CASES; n++) if (stars[n] < 3) return n;
  return CASES;
}
