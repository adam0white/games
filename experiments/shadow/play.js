// What happens around a turn: the hint, the end of a room, the save, the room builder. The Night walk is in walk.js.
// Pure: no page, no clock, no storage, so check.mjs can run all of it in Node.
import { parse, start, solve, step, happy, GO } from './sim.js';

// ---- a room ready to play ----
// A room with no limit of its own (a friend's, a built one, a walk room) gets one from the solver.
// capped: the search gave up, so "no way out" is not known. A built room and its link use the same cap.
export const CAP = 60000, BUILD_CAP = 200000;
export function ready(text, { bond, cap = CAP } = {}) {
  const room = parse(text);
  if (bond !== undefined) room.bond = bond;
  if (!room.limit || !room.par || bond !== undefined) {
    const { path, capped } = solve(room, start(room), step, cap);
    if (!path) return { room: null, capped: !!capped };
    room.best = path.length; room.par = path.length + 1; room.limit = path.length + Math.max(3, Math.ceil(path.length * .35));
  }
  return { room, capped: false };
}

// ---- during a room ----
export const movesLeft = (g, st) => g.mode === 'walk' ? g.walk.candle : g.room.limit - st.t;
export const wayOut = (room, st, budget, cap = CAP) => solve(room, { ...st, last: undefined }, step, cap, null, budget);
// true: no way out in the moves left. false: there is one. null: too big to be sure, so say nothing.
export function isLost(room, st, budget, cap = 12000) {
  const out = wayOut(room, st, budget, cap);
  return out.path ? false : out.capped ? null : true;
}
// Would this move cost trust? Only when she says no to the light and still has a heart to lose.
export const costs = (room, st, act) => st.bond > 0 && !!step({ ...room, limit: 0 }, { ...st, last: undefined }, act).last.pushed;
// A lost room: how many moves to take back until there is a way out again, and what went wrong with the first of them.
// { n, at, why, need, left }. at: the number of that move. need: the shortest way out from there, when there is one with more moves.
export function takeBack(g, cap = 12000) {
  const { room, trail } = g;
  let n = 1;
  while (n < trail.length - 1 && isLost(room, trail[trail.length - 1 - n], movesLeft(g, trail[trail.length - 1 - n]), cap) === true) n++;
  const st = trail[trail.length - n], was = trail[trail.length - 1 - n];
  return { n, at: st.t, ...blame(room, was, st, movesLeft(g, st)) };
}
function blame(room, was, st, left) {
  const { action, asked, pushed } = st.last, say = why => ({ why });
  if (pushed && st.bond < was.bond) return say(st.bond ? 'Push' : 'Sulk');
  if (action === 'wish' && asked !== 'wish') return say('Own');
  if (action === 'shade') return say('Flee');
  if (st.lamps !== was.lamps) return say('Lamp');
  if (st.gate !== was.gate) return say('Gate');
  const { path, capped } = solve(room, { ...st, out: undefined, last: undefined }, step, 20000);
  return path ? { why: 'Long', need: path.length, left } : say(capped ? 'Far' : 'Apart');
}
export const pushes = trail => trail.filter(s => s.last?.pushed).length;   // from the trail, so Undo takes a push back
// The end card belongs to one game and one last move. Undo, Restart or a new room since then: no card.
export const mayEnd = (now, g, st, ended = false) => !!now && now === g && g.trail.at(-1) === st && (!!st.out || ended);
export const missed = (room, st) => (happy(room, st) ? null : st.done !== (1 << room.wishes.length) - 1 ? 'missPlan' : 'missTrust');
// What she will do for a button, as [sign, colour class, word key].
export function foresee(last) {
  if (last.action === 'shade') return ['!', 'no', 'seeFlee'];
  if (last.action === 'wish') return ['➜', 'own', 'seePlan'];
  if (last.action === 'copy') return ['', '', 'seeCopy'];
  return last.asked === 'copy' || last.act === GO ? ['✕', 'no', 'seeStay'] : ['', '', 'seeStay'];
}

// ---- Hint ----
// The shortest way out; when a way just as short also makes Shade happy, that one.
export function hintWay(room, st, budget, cap = BUILD_CAP) {
  const out = wayOut(room, st, budget, cap);
  if (!out.path || room.hap === 0) return out;
  const kind = solve(room, { ...st, last: undefined }, step, 60000, nx => happy(room, nx), out.path.length);
  return kind.path ? kind : out;
}
// What the way out needs first, for the first press of Hint: { kind, cells, turns }. When two things fall on one turn the first in this
// order is named. cells: the squares to light up. For a push that is the square she stands on when you ask her into
// the light. A sulking Shade has no trust left to lose, so there a push is not worth naming.
export function nextGoal(room, path, st) {
  let was = { ...st, last: undefined };
  for (const [i, act] of path.entries()) {
    const now = step({ ...room, limit: 0, cache: room.cache }, was, act), l = now.last;
    const hit = l.got >= 0 ? [room.g[now.s] === 'v' ? 'gem' : 'moth', now.s] : now.lamps !== was.lamps ? ['lamp', now.k] : now.gate !== was.gate ? ['gate', now.s]
      : now.mir !== was.mir ? ['mirror', now.s] : l.pushed && was.bond ? ['push', was.s] : l.asked !== 'wish' && l.action === 'wish' ? ['own', now.s] : l.action === 'shade' ? ['flee', was.s] : null;
    if (hit) return { kind: hit[0], cells: [hit[1]], turns: i + 1 };
    was = now;
  }
  return { kind: 'doors', cells: [room.door, room.sdoor], turns: path.length };
}

// ---- the save ----
export function cleanSave(raw) {
  const data = { v: 1, rooms: {}, days: {}, pages: {}, told: 0, walk: 0, made: 0, stickers: [], medals: [], draft: '', ...(raw?.v === 1 ? raw : {}) };
  for (const k of ['rooms', 'days', 'pages']) if (!data[k] || typeof data[k] !== 'object' || Array.isArray(data[k])) data[k] = {};
  for (const k of ['stickers', 'medals']) if (!Array.isArray(data[k])) data[k] = [];
  return data;
}
export const starsOf = (r, max) => 1 + (r.p ? 1 : 0) + (r.h && max > 2 ? 1 : 0);
// Two tabs, one save: what is stored now and what this tab knows. maxOf(id) is a room's star count, 0 when unknown.
export function mergeSave(stored, mine, maxOf, myDraft = false) {
  const rooms = { ...stored.rooms, ...mine.rooms };
  for (const id in mine.rooms) {
    const a = stored.rooms[id], b = mine.rooms[id], max = maxOf(id);
    if (!a) continue;
    const r = { m: Math.min(a.m || 999, b.m || 999), p: !!(a.p || b.p), h: !!(a.h || b.h), k: !!(a.k || b.k) };
    rooms[id] = { s: max ? starsOf(r, max) : Math.max(a.s || 0, b.s || 0), ...r };
  }
  const both = k => [...new Set([...stored[k], ...mine[k]])];
  return { ...stored, ...mine, rooms, days: { ...mine.days, ...stored.days },     // the first win of a day counts
    pages: { ...stored.pages, ...mine.pages }, walk: Math.max(stored.walk || 0, mine.walk || 0), made: stored.made || mine.made ? 1 : 0, told: stored.told || mine.told ? 1 : 0,
    stickers: both('stickers'), medals: both('medals'), draft: myDraft ? mine.draft : stored.draft };
}

// ---- the room builder ----
// The plot is always 7 by 8 underneath; w and h say how much of it shows, so a smaller size hides squares and a bigger one brings them back.
export const PLOT_W = 7, PLOT_H = 8, SAMPLE = 'K..../.#.*./..w../.*.#./S..dD;b2';
const ONE = 'KSDdwAp';                     // at most one of each
const at = (plot, i) => (i / plot.w | 0) * PLOT_W + i % plot.w;
export function plotFrom(text) {           // a draft may lack a door or a player: only Test asks for all four
  const rows = String(text).split(';')[0].split('/'), w = Math.max(...rows.map(r => r.length)), h = rows.length;
  if (!w || w > PLOT_W || h > PLOT_H || !/^[#.KSDdw*aAgpm123/]+$/.test(rows.join('/'))) return null;
  const all = Array(PLOT_W * PLOT_H).fill('.');
  rows.forEach((r, y) => [...r.padEnd(w, '#')].forEach((c, x) => { all[y * PLOT_W + x] = c; }));
  return { w, h, all };
}
export const cells = plot => Array.from({ length: plot.w * plot.h }, (_, i) => plot.all[at(plot, i)]);
export const plotText = plot => Array.from({ length: plot.h }, (_, y) => plot.all.slice(y * PLOT_W, y * PLOT_W + plot.w).join('')).join('/') + ';b2';
export function paint(plot, i, piece) {
  const j = at(plot, i), was = plot.all[j];
  if (ONE.includes(piece)) plot.all = plot.all.map(c => (c === piece ? '.' : c));
  plot.all[j] = was === piece ? '.' : piece;
}
export function resize(plot, dw, dh) {
  plot.w = Math.min(PLOT_W, Math.max(3, plot.w + dw)); plot.h = Math.min(PLOT_H, Math.max(3, plot.h + dh));
}
