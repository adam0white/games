// What happens around a turn: the hint, the end of a room, the save, the room builder. The Night walk is in walk.js.
// Pure: no page, no clock, no storage, so check.mjs can run all of it in Node.
import { parse, start, solve, step, blindStep, happy, far, left, lit, toward, GO } from './sim.js';
import { DAILY } from './rooms.js';
import { level } from './daily.js';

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
// Would this move cost trust? The whole turn counts: a moth she reaches on the same turn gives the heart back, so then it does not.
export const costs = (room, st, act) => step({ ...room, limit: 0 }, { ...st, last: undefined }, act).bond < st.bond;
// The nearest thing she still wants: 'moth', 'gem', or '' when there is none.
export function wants(room, st) {
  const near = i => room.dist[room.wishes.indexOf(i)][st.s], [first] = left(room, st).filter(i => near(i) >= 0).sort((a, b) => near(a) - near(b));
  return first === undefined ? '' : room.g[first] === 'v' ? 'gem' : 'moth';
}
// The steps she can walk to her dark door at the trust she has now: around the light below trust 3, through it at trust 3. -1: light is in the way.
// The lighthouse beam moves on, so it blocks nothing.
export function herWay(room, st) {
  const d = new Map([[st.s, 0]]), q = [st.s];
  for (const i of q) { if (i === room.sdoor) return d.get(i); for (let dir = 0; dir < 4; dir++) { const j = toward(room, i, dir); if (j >= 0 && !d.has(j) && (st.bond > 2 || /[123]/.test(room.g[j]) || !lit(room, j, st.lamps, st.t))) { d.set(j, d.get(i) + 1); q.push(j); } } }
  return -1;
}
// A no that costs a heart and a moth or stone that gives it back in the same move: the sum is nothing, but both happen.
export const swaps = (room, st, act) => { const { last } = step({ ...room, limit: 0 }, { ...st, last: undefined }, act); return st.bond > 0 && last.pushed && last.got >= 0; };
// Out of moves: who still has the longer way, and how far. No count of the moves a way out needs. 'Light': she has no way around the light.
export function short(room, st) {
  const [you, her] = [far(room)[0][st.k], far(room)[1][st.s]];
  if (you < 1 && her < 1) return { who: 'Both', n: 0 };
  if (her < you) return { who: 'You', n: you };
  const n = herWay(room, st); return n < 0 ? { who: 'Light', n: her } : { who: 'Her', n };
}
// A lost room: how many moves to take back until there is a way out again, and what went wrong with the first of them.
// { n, at, why, need, left }. at: the number of that move. need: the shortest way out from there, when there is one with more moves.
export function takeBack(g, cap = 12000) {
  const { room, trail } = g;
  // A lost room stays lost, so the last good place is found by halving. When a search gives up on the way, look back one by one instead.
  const end = trail.length - 1, gone = i => isLost(room, trail[i], movesLeft(g, trail[i]), cap);
  let good = 0, bad = end, n;
  while (bad - good > 1) { const mid = good + bad >> 1, lost = gone(mid); if (lost === null) { good = -1; break; } if (lost) bad = mid; else good = mid; }
  if (good >= 0) n = Math.max(1, end - good); else for (n = 1; n < end && gone(end - n) === true;) n++;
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
// The shortest way out; when a way just as short also makes Shade happy, that one. aim: the player has the moves star, or cannot get it
// any more, and still misses the happy star: then the shortest way that earns it. happy says whether there was one.
export function hintWay(room, st, budget, cap = BUILD_CAP, aim = '') {
  const out = wayOut(room, st, budget, cap);
  if (!out.path || room.hap === 0) return out;
  if (aim === 'happy') { const hers = solve(room, { ...st, last: undefined }, step, 60000, nx => happy(room, nx), budget); if (hers.path) return { ...hers, happy: true }; }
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

// Can one way out earn both the moves star and the happy star? false only when the search is sure.
export function oneWay(room) {
  if (room.hap === 0) return true;
  const out = solve(room, start(room), step, BUILD_CAP, nx => happy(room, nx), room.par);
  return !!(out.path || out.capped);
}

// ---- how hard a daily is ----
// One letter for each room of DAILY, in its order: easy, medium, hard. From the tries a beginner bot loses, the length, and mirrors and beams.
// newcomer() of bots.js played each room six times (seeds s * 77 + place, s = 1 to 6). Hard: 10 or more lost tries on average, or a best count
// of 16, or 12 with a mirror. Easy: under one lost try, best count 10 or less, no mirror and no beam. Medium: the rest.
// It is a bot's measure, not a player's. The order of DAILY must not change. A room added later has no letter yet and goes by its length.
const HARD = 'hmmmmmmhemhmhehhhhmhmehmhmmhehmhmmhehmhehemhheemmeehheehhmhmemeemhmmehmmehmhmehhmmhmmhehhmhmemmhmhmhhmhhmmehhmmhmmehehmh';
// news: the room has a piece this player has not met, so it is not easy.
export function hardness(text, news = false) {
  const word = { e: 'easy', m: 'medium', h: 'hard' }[HARD[DAILY.indexOf(text)]] || level(parse(text));
  return news && word === 'easy' ? 'medium' : word;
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
// Why a built room has no way out, as a word key. The first that is true.
export function whyNone(text) {
  const room = parse(text), [you, her] = far(room);
  if (you[room.kid] < 0) return 'noneYou';
  if (her[room.shade] < 0) return 'noneHer';
  const shadow = r => !!solve(r, start(r), blindStep, CAP).path;      // she copies everything, light or not
  if (shadow(room)) return 'noneLight';
  return room.g.includes('g') && !room.g.includes('p') && shadow(parse(text.replaceAll('g', '.'))) ? 'nonePlate' : 'noneBoth';
}
export function resize(plot, dw, dh) {
  plot.w = Math.min(PLOT_W, Math.max(3, plot.w + dw)); plot.h = Math.min(PLOT_H, Math.max(3, plot.h + dh));
}
