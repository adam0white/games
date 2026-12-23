// The Night walk: a run of rooms on one candle. Pure: no page, no clock, no storage, so check.mjs plays whole walks in Node.
// The candle is a counter of its own. It is not "candle minus moves", because an Undo gives the move back and not the candle.
import { ACTS, code, far, parse, start, step } from './sim.js';
import { mulberry32 } from '../kit/seed.js';
import { WALK } from './rooms.js';
import { BEST } from './best.js';

// Each room adds what its shortest way costs at trust 2 (base), less 4% for every room behind you. So her trust pays: at trust 3
// most rooms are shorter than the candle they bring, at trust 1 longer. A move burns 1, a moth or gem gives 3 once.
// Sitting together is offered only at trust 1: at 2 it loses rooms for every bot, so it would be a bad deal.
export const RULES = { candle: 18, bond: 2, floor: 1, base: 2, shrink: .04, moth: 3, undo: 1, hint: 2, sit: 3, sitBelow: 2, window: 18, grow: 6 };
// A rest lifts a sulk: at trust 0 most rooms have no way out.
export const rested = (bond, rules = RULES) => Math.max(rules.floor, bond);
// record: the best walk so far, to say at the end whether this one beat it.
export const newWalk = (seed, record = 0, rules = RULES) =>
  ({ rules, record, n: 0, candle: rules.candle, bond: rules.bond, rand: mulberry32(seed), used: new Set(), paid: 0, doors: null, news: [] });
export const added = (walk, best) => Math.max(1, Math.round(best * (1 - walk.rules.shrink * walk.n)));

// ---- between rooms ----
const PIECES = [['ab', 'lamp'], ['g', 'gate'], ['123', 'beam'], ['m', 'mirror']];
// What is behind a door. Each moth and gem is named, because each brings candle; the rest once.
export const inside = text => {
  const g = text.split(';')[0];
  return [...[...g].filter(c => c === 'w' || c === 'v').map(c => (c === 'v' ? 'gem' : 'moth')), ...PIECES.filter(([cs]) => [...cs].some(c => g.includes(c))).map(p => p[1])];
};
// What a door shows. It is worked out again after "Sit together", because her trust changes the shortest way.
export function door(walk, k, list = WALK, best = BEST) {
  const n = best[k][rested(walk.bond, walk.rules)];
  return { k, best: n, add: added(walk, best[k][walk.rules.base] || n), has: inside(list[k]) };
}
// Two rooms to choose from, near the right place in the list and new to this walk. A door must stay open at every higher trust,
// so sitting together never shuts one. The second differs from the first in its pieces or its length when it can.
export function offer(walk, list = WALK, best = BEST) {
  if (walk.doors) return walk.doors.map(k => door(walk, k, list, best));
  const fits = k => best[k].slice(rested(walk.bond, walk.rules)).every(Boolean);
  const { window, grow } = walk.rules, top = Math.min(list.length, 12 + walk.n * grow);
  let found = [];
  for (const again of [false, true]) for (let wide = 0; wide <= list.length && found.length < 2; wide++) {
    found = [];
    for (let k = Math.max(0, top - window - wide); k < Math.min(list.length, top + wide); k++) if (fits(k) && (again || !walk.used.has(k))) found.push(k);
  }
  if (!found.length) return [];
  const take = from => from.splice(walk.rand() * from.length | 0, 1)[0];
  const one = take(found), a = door(walk, one, list, best);
  const other = found.filter(k => { const b = door(walk, k, list, best); return b.has.join() !== a.has.join() || Math.abs(b.best - a.best) > 1; });
  walk.doors = [one, ...(found.length ? [take(other.length ? other : found)] : [])].sort((x, y) => x - y);
  return offer(walk, list, best);
}
export const canSit = walk => walk.bond < walk.rules.sitBelow && walk.candle > walk.rules.sit;
export function sit(walk) { if (!canSit(walk)) return false; walk.candle -= walk.rules.sit; walk.bond++; return true; }
export function enter(walk, k, list = WALK, best = BEST) {
  const { add, best: n } = door(walk, k, list, best), room = parse(list[k]);
  room.bond = rested(walk.bond, walk.rules); room.best = n; room.limit = 0;
  walk.candle += add; walk.used.add(k); walk.paid = 0; walk.doors = null;
  return { room, add };
}

// ---- in a room ----
// After every move: one off the candle, then what she reached. Returns the candle she brought.
export function burn(walk, st) {
  const i = st.last.got, gain = i >= 0 && !(walk.paid >> i & 1) ? walk.rules.moth : 0;
  if (gain) walk.paid |= 1 << i;
  walk.candle += gain - 1;
  if (walk.candle <= 0 && !st.out) st.out = 'lost';
  return gain;
}
// Undo and Hint never put the candle out: they are off when they would.
export const canUndo = walk => walk.candle > walk.rules.undo;
export const canHint = walk => walk.candle > walk.rules.hint;
// A won room is banked at once.
export function settle(data, walk, st) {
  walk.n++; walk.bond = rested(st.bond, walk.rules); walk.calmed = walk.bond > st.bond;
  data.walk = Math.max(data.walk, walk.n);
}

// A way out that this candle pays for, counting the moths on the way. trust null: the shortest. A number: the one that leaves the most
// candle, with each step of her trust worth that much. A state is met first with the most candle, so one visit is enough.
// { path, end } or { path: null, capped }. capped: the search gave up, so "no way out" is not known.
export function way(room, st, walk, { trust = null, cap = 60000 } = {}) {
  const [mine, hers] = far(room), free = { ...room, limit: 0, cache: room.cache }, { moth } = walk.rules, bits = m => (m & 1) + (m >> 1 & 1);
  const owed = done => moth * bits(done & ~(walk.paid | st.done)), all = moth * bits((1 << room.wishes.length) - 1 & ~(walk.paid | st.done));
  const left = s => walk.candle - (s.t - st.t) + owed(s.done);
  const from = { ...st, last: undefined }, seen = new Map([[code(room, from), null]]), q = [from];
  let hit = null, most = -Infinity;
  for (let i = 0; i < q.length && i < cap; i++) {
    const s = q[i];
    if (hit && walk.candle - (s.t + 1 - st.t) + all + trust * 3 <= most) break;      // no later way can be worth more
    for (const act of ACTS) {
      const nx = step(free, s, act), c = code(room, nx), won = nx.out === 'won';
      if (seen.has(c) || (!won && left(nx) <= 0) || left(nx) < 0) continue;
      if (Math.max(mine[nx.k], hers[nx.s]) > left(nx) + all - owed(nx.done) || mine[nx.k] < 0 || hers[nx.s] < 0) continue;
      seen.set(c, [code(room, s), act]);
      if (!won) { q.push(nx); continue; }
      const worth = left(nx) + (trust || 0) * nx.bond;
      if (worth > most) { hit = c; most = worth; }
      if (trust === null) { i = q.length; break; }
    }
  }
  if (hit === null) return { path: null, capped: q.length > cap };
  const path = [];
  for (let at = hit; seen.get(at); at = seen.get(at)[0]) path.unshift(seen.get(at)[1]);
  return { path, worth: most, capped: false };
}
// How many Undos lead back to a way out that the candle still pays for. 0: none do.
export function rescue(room, trail, walk, cap = 12000) {
  for (let n = 1; n < trail.length; n++) {
    const candle = walk.candle - n * walk.rules.undo;
    if (candle <= 0) return 0;
    const out = way(room, trail[trail.length - 1 - n], { ...walk, candle }, { cap });
    if (out.path || out.capped) return n;
  }
  return 0;
}
