// Three ways to play a room, for the gate in check.mjs and the generator.
import { mulberry32 } from '../kit/seed.js';
import { ACTS, GO, WAIT, lit, start, step, blindStep, solve, code } from './sim.js';
import { newWalk, offer, enter, burn, settle, way, canUndo, canHint, canSit, sit, RULES } from './walk.js';
import { cleanSave } from './play.js';

// Careful: knows her. Plays the shortest way out that the real rules allow.
export function careful(room) {
  const { path } = solve(room);
  if (!path) return { won: false, moves: 0 };
  let st = start(room);
  for (const a of path) st = step(room, st, a);
  return { won: st.out === 'won', moves: st.t, st, path };
}

// Blind: treats her as an ordinary shadow. Plans the shortest way out for a
// shadow that always copies, takes one step, looks, and plans again.
const plans = new Map([[blindStep, new WeakMap()], [lightStep, new WeakMap()]]);
export function blind(room, model = blindStep) {
  let st = start(room);
  const path = [];
  let memo = plans.get(model).get(room);
  if (!memo) plans.get(model).set(room, memo = new Map());
  while (!st.out) {
    const c = code(room, st);
    if (!memo.has(c)) memo.set(c, solve(room, { ...st, last: undefined }, model, 20000).path);
    const plan = memo.get(c);
    const act = plan ? plan[0] : 4;
    st = step(room, st, act);
    path.push(act);
    if (!room.limit && st.t > 200) break;
  }
  return { won: st.out === 'won', moves: st.t, st, path };
}

// Knows one more thing: light stops her like a wall. Nothing of trust, patience, her plans or "Your turn".
function lightStep(room, st, act) {
  const nx = blindStep(room, st, act);
  if (nx.s === st.s || !lit(room, nx.s, nx.lamps, nx.t)) return nx;
  return { ...nx, s: st.s, gate: st.gate, mir: st.mir, out: nx.k === room.door && st.s === room.sdoor ? 'won' : undefined };
}
export const lightOnly = room => blind(room, lightStep);

// The shortest way out for a player who never presses "Your turn". capped: not known.
export const noTurn = room => solve(room, start(room), (r, st, act) => step(r, st, act === GO ? WAIT : act));

// Careless: any button.
export function careless(room, seed) {
  const rand = mulberry32(seed);
  let st = start(room);
  while (!st.out) { st = step(room, st, ACTS[rand() * ACTS.length | 0]); if (!room.limit && st.t > 200) break; }
  return { won: st.out === 'won', moves: st.t, st };
}

// How much of the room is a trap: the share of reachable states with no way out.
export function traps(room, cap = 25000) {
  const free = { ...room, limit: 0 };
  const ids = new Map([[code(room, start(room)), 0]]), q = [start(room)], back = [[]], wins = [];
  for (let n = 0; n < q.length; n++) {
    if (q.length > cap) return { total: q.length, dead: -1 };
    if (q[n].dead) continue;
    for (const act of ACTS) {
      const nx = step(free, q[n], act), c = code(room, nx);
      let id = ids.get(c);
      if (id === undefined) {
        id = q.length; ids.set(c, id); back.push([]);
        if (nx.out === 'won') { wins.push(id); q.push({ ...nx, out: undefined, dead: true }); } else q.push(nx);
      }
      back[id].push(n);
    }
  }
  const alive = new Uint8Array(q.length), stack = [...wins];
  for (const w of wins) alive[w] = 1;
  while (stack.length) for (const p of back[stack.pop()]) if (!alive[p]) { alive[p] = 1; stack.push(p); }
  let live = 0; for (let i = 0; i < q.length; i++) if (alive[i]) live++;
  return { total: q.length, dead: 1 - live / q.length };
}
// A whole Night walk with real moves. slip: how often a wrong button is pressed; a trapped player takes moves back.
// plans: goes for moths and trust, and picks the door by what it leaves. Without it: any door, the shortest way.
// rests: sits together when her trust is low.
// hints: shows the button before every move (two presses). kind 'random' presses anything, 'blind' plans for a plain shadow.
export function walker(seed, { slip = 0, plans = true, hints = false, kind = '', rules = RULES, most = 60, rests = true } = {}) {
  const walk = newWalk(seed, 0, rules), data = cleanSave(null), rand = mulberry32(seed + 5000), trust = plans ? 2 : null;
  const tell = why => ({ n: walk.n, candle: walk.candle, why, saved: data.walk, sits, undos });
  let sits = 0, undos = 0;
  // What a room is worth if all goes well, less what the slips on its way will burn.
  const value = (w, k) => { const x = { ...w, used: new Set(w.used) }, { room } = enter(x, k), out = way(room, start(room), x, { trust }); return out.path ? out.worth - slip * 2 * out.path.length : -99; };
  while (walk.n < most) {
    let doors = offer(walk);
    if (!doors.length) return tell('door');
    let k = doors[rand() * doors.length | 0].k;
    if (rests && canSit(walk) && walk.candle > 7) { sit(walk); sits++; }
    if (plans) {
      k = doors.map(d => [value(walk, d.k), d.k]).sort((a, b) => b[0] - a[0])[0][1];
    }
    const { room } = enter(walk, k), trail = [start(room)];
    let plan = null;
    for (;;) {
      const st = trail.at(-1);
      let act;
      if (kind === 'random') act = ACTS[rand() * ACTS.length | 0];
      else if (kind === 'blind') act = solve(room, { ...st, last: undefined }, blindStep, 20000).path?.[0] ?? 4;
      else {
        plan ??= way(room, st, walk, { trust }).path;
        if (!plan) {
          if (trail.length > 1 && canUndo(walk)) { trail.pop(); walk.candle -= walk.rules.undo; undos++; continue; }
          act = 4;                                   // nothing helps: the candle burns down
        } else act = plan[0];
        if (rand() < slip) act = ACTS[rand() * ACTS.length | 0];
        for (let i = 0; hints && i < 2; i++) if (canHint(walk)) { walk.candle -= walk.rules.hint; plan = null; }
      }
      const nx = step(room, { ...st, last: undefined }, act);
      burn(walk, nx); trail.push(nx);
      plan = plan && act === plan[0] ? plan.slice(1) : null;
      if (nx.out === 'lost') return tell('candle');
      if (nx.out) { settle(data, walk, nx); break; }
    }
  }
  return tell('cap');
}
export { GO };
