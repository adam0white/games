// Ways to play a room, for the gate in check.mjs and the generator.
import { mulberry32 } from '../kit/seed.js';
import { ACTS, GO, WAIT, lit, parse, start, step, blindStep, solve, code } from './sim.js';
import { newWalk, offer, enter, burn, settle, way, canUndo, canHint, choices, sit, RULES } from './walk.js';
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

// Knows one more thing: light stops her like a wall. Nothing of trust, patience, her plans or "Shade goes".
function lightStep(room, st, act) {
  const nx = blindStep(room, st, act);
  if (nx.s === st.s || !lit(room, nx.s, nx.lamps, nx.t)) return nx;
  return { ...nx, s: st.s, gate: st.gate, mir: st.mir, out: nx.k === room.door && st.s === room.sdoor ? 'won' : undefined };
}
export const lightOnly = room => blind(room, lightStep);

// The shortest way out for a player who never presses "Shade goes". capped: not known.
export const noTurn = room => solve(room, start(room), (r, st, act) => step(r, st, act === GO ? WAIT : act));

// Careless: any button.
export function careless(room, seed) {
  const rand = mulberry32(seed);
  let st = start(room);
  while (!st.out) { st = step(room, st, ACTS[rand() * ACTS.length | 0]); if (!room.limit && st.t > 200) break; }
  return { won: st.out === 'won', moves: st.t, st };
}

// A careful newcomer: sees what one press does (the preview), but plans as if a no were free and her patience had no end. One press in ten
// is another one, and half the time the player does not dare a press that costs trust. A lost room is a slip: the last move is taken back.
const naive = (room, st, act) => { const nx = step(room, st, act); nx.bond = Math.max(nx.bond, st.bond); if (nx.pat < 4) nx.pat = st.pat; return nx; };
export function newcomer(room, seed, { slip = .1, shy = .5, most = 12 } = {}) {
  const rand = mulberry32(seed), free = { ...room, limit: 0, cache: room.cache }, { plan, dead } = room.newcomer ??= { plan: new Map(), dead: new Map() }, trail = [start(room)];
  const ask = (map, key, work) => { if (!map.has(key)) map.set(key, work()); return map.get(key); };
  for (let lost = 0, n = 0; lost < most && n < 400; n++) {
    const st = { ...trail.at(-1), last: undefined }, c = code(room, st), costs = a => st.bond > 0 && step(free, st, a).last.pushed;
    let act = ask(plan, c, () => solve(free, st, naive, 30000).path?.[0]);
    if (act === undefined || rand() < slip || (costs(act) && rand() < shy)) { const calm = ACTS.filter(a => a !== WAIT && !costs(a)); act = calm[rand() * calm.length | 0] ?? WAIT; }
    const nx = step(room, st, act);
    if (nx.out === 'won') return lost;
    if (nx.out || ask(dead, code(room, nx) + '/' + nx.t, () => !solve(room, { ...nx, last: undefined }, step, 60000, null, room.limit - nx.t).path)) lost++; else trail.push(nx);
  }
  return most;
}

// What can happen in one move. A room needs an idea when no way out inside its limit does without it.
export const IDEAS = {
  no: (a, b) => b.last.pushed && a.bond > 0,                                        // she says no to the light and a heart goes
  youStop: (a, b, act) => act < 4 && !b.last.kidMoved && b.s !== a.s,                // a block stops you, she walks
  sheStops: (a, b, act) => act < 4 && b.last.kidMoved && b.last.asked === 'stay' && b.s === a.s,
  turn: (a, b, act) => act === GO && b.last.action === 'wish',
  own: (a, b, act) => act !== GO && b.last.action === 'wish' && !b.last.pushed,      // she wanders to her plan
  out: (a, b, act) => IDEAS.own(a, b, act) && a.pat === 0,                             // her patience has run out, so she goes there herself
  early: (a, b, act) => IDEAS.own(a, b, act) && a.pat === 1 && a.bond === 1,        // stubborn: she goes one step sooner than a careful one
  flee: (a, b) => b.last.action === 'shade', plan: (a, b) => b.done !== a.done, sulk: (a, b) => b.bond === 0,
  lamp: (a, b) => b.lamps !== a.lamps, gate: (a, b) => b.gate !== a.gate, mirror: (a, b) => b.mir !== a.mir,
};
// The shortest way out that never does it, 0 when there is none inside the limit.
export function without(room, idea) {
  const free = { ...room, limit: 0, cache: room.cache }, seen = new Set([code(room, start(room))]);
  let row = [start(room)];
  for (let n = 1; n <= room.limit; n++) { const next = []; for (const st of row) for (const act of ACTS) {
    const nx = step(free, st, act), c = code(room, nx); if (IDEAS[idea](st, nx, act) || seen.has(c)) continue;
    if (nx.out) return n; seen.add(c); next.push(nx); } row = next; }
  return 0;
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
// moths: goes for moths and trust on the way; without it, the shortest way. doors: picks the door by what it leaves; without it, any door.
// Doors the candle cannot pay for are marked on the page, so nobody takes them.
// rests: 'smart' sits together when that leaves more, true always, false never.
// hints: shows the button before every move (two presses). kind 'random' presses anything, 'blind' plans for a plain shadow.
export function walker(seed, { slip = 0, moths = true, doors: choose = true, hints = false, kind = '', rules = RULES, most = 60, rests = 'smart', offers = null } = {}) {
  const walk = newWalk(seed, 0, rules), data = cleanSave(null), rand = mulberry32(seed + 5000), trust = moths ? 2 : null;
  const tell = why => ({ n: walk.n, candle: walk.candle, why, saved: data.walk, sits: walk.sits, undos });
  let undos = 0;
  // What a room is worth if all goes well, less what the slips on its way will burn.
  const value = (w, k) => { const x = { ...w, used: new Set(w.used) }, { room } = enter(x, k), out = way(room, start(room), x, { trust }); return out.path ? out.worth - slip * 2 * out.path.length : -99; };
  const ranked = w => offer(w).map(d => [value(w, d.k), d.k]).sort((a, b) => b[0] - a[0]);
  while (walk.n < most) {
    if (!offer(walk).length) return tell('door');
    let { doors: open, sit: may } = choices(walk);
    if (rests && may) {
      const then = { ...walk, used: new Set(walk.used) }; sit(then);
      // The planner compares what the walk is worth. The other reads the two numbers on the doors.
      const short = key => Math.min(...open.filter(d => d.pays && d[key]).map(d => d[key]), 99);
      const good = choose ? ranked(then)[0][0] > ranked(walk)[0][0] : short('best') - short('after') > rules.sit;
      offers?.push(good);
      if (rests === true || good) { sit(walk); ({ doors: open } = choices(walk)); }
    }
    open = open.filter(d => d.pays);
    if (!open.length) return tell('short');
    const k = choose ? ranked(walk)[0][1] : open[rand() * open.length | 0].k;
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
// How hard a room of the house is, for the order inside a chapter: the moves of the best way, a quarter of its squares, the ideas its door
// needs, and up to ten for the plays of a careful newcomer that lose the way twice or more.
export function difficulty(text) {
  const room = parse(text); let slips = 0; for (let seed = 1; seed <= 100; seed++) slips += newcomer(room, seed) > 1;
  return room.par - 1 + room.g.length / 4 + Object.keys(IDEAS).filter(x => !without(room, x)).length + slips / 10;
}
export { GO };
