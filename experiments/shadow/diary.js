// Shade's diary: a paper in most house rooms that only she can pick up. Pure: no page, no storage.
// PAGES says where it lies: the id of a room (hash of its text) and a square. The words are in words.js, one list for each chapter.
// A room has no page of its own: the first page found in a chapter is always the first one of that chapter, so the story reads in order.
import { ACTS, code, happy, solve, start, step } from './sim.js';
import { PAGES } from './pages.js';

export const EXTRA = [2, 5];                 // a way out with the paper costs this many moves more than the shortest
export const pageIn = (id, had = {}) => (id in PAGES && !had[id] ? PAGES[id] : -1);
// She has it when she stood on it in this run. From the trail, so Undo and Restart put it back.
export const hasPage = (trail, cell) => cell >= 0 && trail.some(s => s.s === cell);
// chapters: lists of { id }. For each: how many papers lie there, how many are found, and the places still to look (from 0).
export const shelf = (chapters, had) => chapters.map(list => {
  const all = list.map((r, i) => [r.id, i]).filter(([id]) => id in PAGES), open = all.filter(([id]) => !had[id]);
  return { all: all.length, got: all.length - open.length, left: open.map(([, i]) => i) };
});

// The shortest way out that takes her over a square. The search knows one thing more than solve(): does she have it.
export function pagePath(room, cell, cap = 400000) {
  const free = { ...room, limit: 0, cache: room.cache }, from = start(room), key = (s, got) => code(room, s) * 2 + got;
  const seen = new Map([[key(from, 0), null]]), q = [[from, 0]];
  for (let n = 0; n < q.length && n < cap; n++) for (const act of ACTS) {
    const nx = step(free, q[n][0], act), got = +(q[n][1] || nx.s === cell), k = key(nx, got);
    if (seen.has(k)) continue;
    seen.set(k, [key(...q[n]), act]);
    if (nx.out === 'won' && got) { const path = []; for (let at = k; seen.get(at); at = seen.get(at)[0]) path.unshift(seen.get(at)[1]); return path; }
    if (!nx.out) q.push([nx, got]);
  }
  return null;
}
// Why a square is no place for the paper, or '' when it is good.
export function pageFault(room, cell) {
  if (room.g[cell] !== '.') return 'not plain floor';
  const { path } = solve(room, start(room), step, 80000, s => happy(room, s));
  let s = start(room); const free = { ...room, limit: 0 };
  for (const a of path || []) { s = step(free, s, a); if (s.s === cell) return 'on the way that keeps her happy'; }
  const way = pagePath(room, cell);
  if (!way) return 'no way out over it';
  const more = way.length - (room.par - 1);
  return more < EXTRA[0] ? 'no detour' : more > EXTRA[1] ? 'too far' : way.length > room.limit - 1 ? 'too long for the limit' : '';
}
