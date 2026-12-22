// Three ways to play a room, for the gate in check.mjs and the generator.
import { mulberry32 } from '../kit/seed.js';
import { ACTS, GO, start, step, blindStep, solve, code } from './sim.js';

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
const plans = new WeakMap();
export function blind(room) {
  let st = start(room);
  const path = [];
  let memo = plans.get(room);
  if (!memo) plans.set(room, memo = new Map());
  while (!st.out) {
    const c = code(room, st);
    if (!memo.has(c)) memo.set(c, solve(room, { ...st, last: undefined }, blindStep, 20000).path);
    const plan = memo.get(c);
    const act = plan ? plan[0] : 4;
    st = step(room, st, act);
    path.push(act);
    if (!room.limit && st.t > 200) break;
  }
  return { won: st.out === 'won', moves: st.t, st, path };
}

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
export { GO };
