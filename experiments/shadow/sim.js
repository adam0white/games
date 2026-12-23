// My Shadow Has Plans: the rules. Pure, runs in Node and in the page.
// A room is a grid. You move; your shadow is asked to copy. She is a person:
// people.js puts each ask to Human Framework and she does what it answers.
import { answer } from './people.js';

export const N = 0, E = 1, S = 2, W = 3, WAIT = 4, GO = 5;
export const ACTS = [N, E, S, W, WAIT, GO];
const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];

// Room text: rows joined by '/'. '#' wall '.' floor 'K' you 'S' shadow
// 'D' your door 'd' her door 'w' 'v' her plans '*' lamp light
// 'a' 'b' light of lamp A/B (on at first) 'A' 'B' its switch (you step on it)
// 'g' gate (shut at first, stops you only) 'p' plate (she steps on it)
// 'm' mirror (she flips left and right) '1' '2' '3' lighthouse beam by turn.
// After ';' come options: b<bond> p<patience> l<move limit> r<best count for a star>
// h0 (no happy ending exists here, so the room has two stars).
export function parse(text, extra = {}) {
  const [grid, opts = ''] = text.split(';');
  const rows = grid.split('/');
  const w = Math.max(...rows.map(r => r.length)), h = rows.length;
  const g = rows.map(r => r.padEnd(w, '#')).join('');
  const room = { text, w, h, g, bond: 2, pat: 3, limit: 0, wishes: [], ...extra };
  for (const [, k, v] of opts.matchAll(/([bplrh])(\d+)/g)) room[{ b: 'bond', p: 'pat', l: 'limit', r: 'par', h: 'hap' }[k]] = +v;
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === 'K') room.kid = i; else if (c === 'S') room.shade = i;
    else if (c === 'D') room.door = i; else if (c === 'd') room.sdoor = i;
    else if (c === 'w' || c === 'v') room.wishes.push(i);
  }
  for (const k of ['kid', 'shade', 'door', 'sdoor']) if (room[k] === undefined) throw new Error('Room needs ' + k);
  room.dist = room.wishes.map(at => flood(room, [at], () => true));
  room.dynamic = /[ab123]/.test(g);
  room.cache = [];
  return room;
}

export const open = (room, i) => room.g[i] !== '#';
export function toward(room, i, d) {
  const x = i % room.w + DX[d], y = (i / room.w | 0) + DY[d];
  if (x < 0 || y < 0 || x >= room.w || y >= room.h) return -1;
  const j = y * room.w + x;
  return open(room, j) ? j : -1;
}
export function lit(room, i, lamps, t) {
  const c = room.g[i];
  if (c === '*') return true;
  if (c === 'a') return !!(lamps & 1);
  if (c === 'b') return !!(lamps & 2);
  if (c === '1' || c === '2' || c === '3') return t % 3 === +c - 1;
  return false;
}
function flood(room, from, ok) {
  const d = new Int16Array(room.g.length).fill(-1), q = [...from];
  for (const i of from) d[i] = 0;
  for (let n = 0; n < q.length; n++) for (let dir = 0; dir < 4; dir++) {
    const j = toward(room, q[n], dir);
    if (j >= 0 && d[j] < 0 && ok(j)) { d[j] = d[q[n]] + 1; q.push(j); }
  }
  return d;
}
function first(room, s, d) {         // the neighbour of s one step down the distance map
  let best = -1, at = d[s] < 0 ? Infinity : d[s];
  for (let dir = 0; dir < 4; dir++) {
    const j = toward(room, s, dir);
    if (j >= 0 && d[j] >= 0 && d[j] < at) { at = d[j]; best = j; }
  }
  return best;
}

export const start = room => ({ k: room.kid, s: room.shade, bond: room.bond, pat: room.wishes.length ? room.pat : 4,
  done: 0, lamps: 3, gate: 0, mir: 0, t: 0 });
export const left = (room, st) => room.wishes.filter((_, i) => !(st.done >> i & 1));
export function longing(room, st) {   // steps from her to her nearest plan, walls only
  let best = -1;
  room.wishes.forEach((_, i) => { if (!(st.done >> i & 1)) { const d = room.dist[i][st.s]; if (d >= 0 && (best < 0 || d < best)) best = d; } });
  return best;
}

// Where she would step to follow her plan, and to get out of the light.
function ways(room, st, lamps, t) {
  const brave = st.bond >= 3, dark = i => !lit(room, i, lamps, t);
  const key = ((((lamps * 3 + t % 3) * 2 + +brave) * 4 + st.done) * room.g.length) + st.s;
  let hit = room.cache[key];
  if (!hit) {
    const goals = room.wishes.filter((_, i) => !(st.done >> i & 1));
    const wish = goals.length ? first(room, st.s, flood(room, goals, i => brave || dark(i) || i === st.s)) : -1;
    let shade = -1;
    if (!dark(st.s) && !brave) {
      const darks = []; for (let i = 0; i < room.g.length; i++) if (open(room, i) && dark(i)) darks.push(i);
      shade = first(room, st.s, flood(room, darks, () => true));
    }
    room.cache[key] = hit = { wish, shade };
  }
  return hit;
}

// What she does when you do `act`. Returns the HF answer and where she ends.
export function reply(room, st, act, k, lamps, t) {
  const dir = act < 4 ? (st.mir && (act === E || act === W) ? 4 - act : act) : -1;
  const copyTo = dir >= 0 ? toward(room, st.s, dir) : -1;
  const { wish, shade } = ways(room, st, lamps, t);
  const sit = {
    bond: st.bond, pat: st.pat, copy: copyTo >= 0, glare: copyTo >= 0 && lit(room, copyTo, lamps, t),
    wish: wish >= 0, shade: shade >= 0, lit: lit(room, st.s, lamps, t),
    plan: copyTo >= 0 ? 'copy' : act === GO && wish >= 0 ? 'wish' : 'stay',
  };
  const a = answer(sit);
  const to = a.action === 'copy' ? copyTo : a.action === 'wish' ? wish : a.action === 'shade' ? shade : st.s;
  return { action: a.action, verdict: a.verdict, reason: a.reason, asked: sit.plan, to, glare: sit.glare && a.action === 'copy' };
}

export function step(room, st, act) {
  if (st.out) throw new Error('The room is over');
  if (!ACTS.includes(act)) throw new Error('Unknown move');
  let { k, s, bond, pat, done, lamps, gate, mir } = st;
  const t = st.t + 1;
  // You move first. A switch you land on changes the light before she answers.
  let kidMoved = false;
  if (act < 4) {
    const j = toward(room, k, act);
    if (j >= 0 && !(room.g[j] === 'g' && !gate)) { k = j; kidMoved = true; }
    if (kidMoved && room.g[k] === 'A') lamps ^= 1;
    if (kidMoved && room.g[k] === 'B') lamps ^= 2;
  }
  const r = reply(room, st, act, k, lamps, t);
  const before = longing(room, st);
  const pushed = r.verdict === 'refused' && r.reason === 'norm:glare';
  if (pushed) bond = Math.max(0, bond - 1);
  let got = -1;
  if (r.to !== s) {
    s = r.to;
    if (room.g[s] === 'p') gate ^= 1;
    if (room.g[s] === 'm') mir ^= 1;
    const i = room.wishes.indexOf(s);
    if (i >= 0 && !(done >> i & 1)) { done |= 1 << i; got = i; bond = Math.min(3, bond + 1); }
  }
  const next = { k, s, bond, pat, done, lamps, gate, mir, t };
  if (pat < 4) {
    const after = longing(room, next);
    if (after < 0) next.pat = 4;                       // nothing left that she wants
    else if (got >= 0) next.pat = 3;
    else if (after < before) next.pat = Math.min(3, pat + 1);
    else if (after > before && r.action === 'copy') next.pat = Math.max(0, pat - 1);
  }
  if (k === room.door && s === room.sdoor) next.out = 'won';
  else if (room.limit && t >= room.limit) next.out = 'lost';
  r.act = act; r.kidMoved = kidMoved; r.pushed = pushed; r.got = got; r.from = st.s;
  next.last = r;
  return next;
}

// The whole state as one number, for search and for "have I been here".
export const code = (room, st) => {
  const n = room.g.length;
  return ((((((st.k * n + st.s) * 4 + st.bond) * 5 + st.pat) * 4 + st.done) * 4 + st.lamps) * 2 + st.gate) * 2 + st.mir
    + (room.dynamic && /[123]/.test(room.g) ? (st.t % 3) * 2 ** 40 : 0);
};

// A model where the shadow is only a shadow: she copies when a wall allows.
export function blindStep(room, st, act) {
  let { k, s, lamps, gate, mir } = st;
  if (act < 4) {
    const j = toward(room, k, act);
    if (j >= 0 && !(room.g[j] === 'g' && !gate)) { k = j; if (room.g[k] === 'A') lamps ^= 1; if (room.g[k] === 'B') lamps ^= 2; }
    const c = toward(room, s, mir && (act === E || act === W) ? 4 - act : act);
    if (c >= 0) { s = c; if (room.g[s] === 'p') gate ^= 1; if (room.g[s] === 'm') mir ^= 1; }
  }
  const next = { ...st, k, s, lamps, gate, mir, t: st.t + 1, last: undefined };
  if (k === room.door && s === room.sdoor) next.out = 'won';
  return next;
}

// Steps from every square to your door and to her door, walls only. Nobody is ever nearer than this.
export const far = room => room.far ??= [flood(room, [room.door], () => true), flood(room, [room.sdoor], () => true)];

// Shortest way out by breadth-first search. `move` is step or blindStep. `most` is the moves left: with it,
// a state is dropped when either of the two is too far from the door to make it, which keeps the search small.
export function solve(room, from = start(room), move = step, cap = 400000, goal = null, most = Infinity) {
  const [toDoor, toHers] = far(room), end = from.t + most;
  const late = st => { const a = toDoor[st.k], b = toHers[st.s]; return a < 0 || b < 0 || st.t + Math.max(a, b) > end; };
  if (most < Infinity && late(from)) return { path: null, seen: 0, capped: false };
  const free = { ...room, limit: 0, cache: room.cache };
  const seen = new Map([[code(room, from), null]]), q = [from];
  for (let n = 0; n < q.length && n < cap; n++) {
    const st = q[n];
    for (const act of ACTS) {
      if (move === blindStep && act === GO) continue;
      const nx = move(free, st, act), c = code(room, nx);
      if (seen.has(c) || (most < Infinity && late(nx))) continue;
      seen.set(c, [code(room, st), act]);
      if (nx.out === 'won' && goal && !goal(nx)) continue;
      if (nx.out === 'won') {
        const path = [];
        for (let at = c; seen.get(at); at = seen.get(at)[0]) path.unshift(seen.get(at)[1]);
        return { path, seen: seen.size };
      }
      q.push(nx);
    }
  }
  // capped: the search gave up, so "no way out" is not known.
  return { path: null, seen: seen.size, capped: q.length > cap };
}

export function run(room, acts) {
  let st = start(room);
  const trail = [st];
  for (const a of acts) { if (st.out) break; st = step(room, st, a); trail.push(st); }
  return { st, trail };
}

// Stars: out; within par; her plans all done.
// The third needs every plan of hers done and her trust no lower than it began.
export const happy = (room, st) => st.done === (1 << room.wishes.length) - 1 && st.bond >= room.bond;
export function stars(room, st) {
  if (st.out !== 'won') return 0;
  return 1 + (st.t <= room.par ? 1 : 0) + (room.hap !== 0 && happy(room, st) ? 1 : 0);
}
