// Chapter 5, the network: the rules of the truck. Pure and in whole numbers, so one long step equals many short ones.
// The depot sits where the roads meet. Branches along each road ask for crates; an order waits at its branch until a
// truck brings it, and a branch with a full order book asks for nothing more until it is served. The player loads the
// truck by picking branches (each pick takes everything that branch is waiting for, as far as the truck has room) and
// sends it. A trip runs out to the farthest branch picked on each road and back, and stops a moment at each branch:
// so branches on one road ride together almost for free, and every extra road costs its whole length again.
// Waiting fills the next truck better, and leaves branches standing with full books, asking for nothing.
// Units: time in whole seconds; crates are whole.
export const GOAL = 240;                // crates delivered
export const STOP = 1;                  // seconds the truck stands at each branch it serves
// Roads in the order they open. Each branch: how far down the road (seconds one way), how big its orders run
// (crates), and how often it orders (seconds, before the seeded spread).
export const ROADS = [
  { opens: 0, branches: [{ at: 3, size: 1, every: 9 }, { at: 6, size: 2, every: 11 }, { at: 9, size: 2, every: 10 }] },
  { opens: 0, branches: [{ at: 4, size: 1, every: 8 }, { at: 8, size: 3, every: 13 }] },
  { opens: 80, branches: [{ at: 5, size: 2, every: 9 }, { at: 10, size: 3, every: 12 }] },
];
export const BOOK = 6;                  // a branch with this many crates waiting orders nothing more
export const TRUCKS = [12, 18];         // the truck's room, and the bigger truck's
export const BIGGER = 160;              // crates delivered when the bigger truck arrives
const SPREAD = 5;                       // an order comes up to this many seconds early or late, from the seed

const natural = n => Number.isSafeInteger(n) && n >= 0;
const LIST = ROADS.flatMap((road, r) => road.branches.map((b, k) => ({ ...b, road: r, k })));
export const BRANCHES = LIST.length;
const mix = (seed, b, k) => { let h = (seed * 2654435761 + b * 40503 + k * 9973) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; return h >>> 0; };
// Seconds until branch b's n-th order, after the one before it.
const gap = (seed, b, n) => Math.max(2, LIST[b].every - SPREAD + (mix(seed, b, n) % (2 * SPREAD + 1)));

export function create(seed) {
  seed = seed >>> 0;
  return {
    seed, count: 0, on: true, closing: false, told: false, trips: 0, carried: 0, roadsRun: 0,
    branches: LIST.map((b, i) => ({ wait: i < 2 ? b.size : 0, next: gap(seed, i, 0), n: 0, got: 0, full: 0 })),
    pick: [],                            // branches picked for the next trip, in the order picked
    truck: { out: 0, drops: [], road: 0 }, // out: seconds until it is back at the depot; drops: [seconds from now, branch, crates]; road: the last road it runs
  };
}

export const room = nw => TRUCKS[nw.count >= BIGGER ? 1 : 0];
// What the page says when it changes: roads open, the truck's room, the goal met.
export const phase = nw => [ROADS.filter(road => nw.count >= road.opens).length, room(nw), nw.count >= GOAL];
export const isOpen = (nw, b) => nw.count >= ROADS[LIST[b].road].opens;
const sameRoad = b => LIST[b].road;
// What a pick list would carry: each branch in turn, as far as the room goes.
export function loadOf(nw, pick = nw.pick) {
  let left = room(nw);
  return pick.map(b => { const n = Math.min(left, nw.branches[b].wait); left -= n; return n; });
}
// The trip a pick list makes: out to the farthest pick on each road and back, a stop at each branch served.
export function tripOf(nw, pick = nw.pick) {
  const load = loadOf(nw, pick), roads = new Map();
  pick.forEach((b, i) => { if (load[i] > 0) roads.set(sameRoad(b), Math.max(roads.get(sameRoad(b)) ?? 0, LIST[b].at)); });
  let seconds = 0;
  for (const far of roads.values()) seconds += 2 * far;
  seconds += load.filter(n => n > 0).length * STOP;
  return { seconds, crates: load.reduce((a, n) => a + n, 0), roads: roads.size, load };
}

function tick(nw) {
  const t = nw.truck;
  if (t.out > 0) {
    t.out--;
    for (const d of t.drops) d[0]--;
    while (t.drops.length && t.drops[0][0] <= 0) {
      const [, b, n] = t.drops.shift();
      const add = Math.min(n, GOAL - nw.count);
      nw.count += add; nw.branches[b].got += add;
    }
  }
  if (nw.count >= GOAL) return;
  nw.branches.forEach((br, b) => {
    if (!isOpen(nw, b)) return;
    if (br.wait + LIST[b].size > BOOK) { br.full++; return; }       // a full book: it asks for nothing (the order it would have placed is gone)
    if (--br.next > 0) return;
    br.wait += LIST[b].size; br.n++; br.next = gap(nw.seed, b, br.n);
  });
}

// Seconds of the network. The truck leaves only when the player sends it, so time away (or at the page with no
// press) brings the truck home and fills the order books, and then the network stands: nothing is lost that was
// ordered, and nothing is charged. Once the goal is met nothing more is ordered. Returns the seconds used: all of
// them, or fewer when `phase` changed (a road opened, the bigger truck came, the goal was met), so the caller can say
// so at that second and call again. A network that stands uses every second at once: ten years away is one step.
const still = nw => nw.truck.out === 0 && (nw.count >= GOAL || nw.branches.every((br, b) => !isOpen(nw, b) || br.wait + LIST[b].size > BOOK));
export function advance(nw, ticks) {
  const was = phase(nw).join();
  for (let k = 0; k < ticks; k++) {
    if (still(nw)) return ticks;
    tick(nw);
    if (phase(nw).join() !== was) return k + 1;
  }
  return ticks;
}

export function act(nw, key, b) {
  if (nw.closing) return null;
  const t = nw.truck;
  if (key === 'pick') {
    if (!Number.isInteger(b) || b < 0 || b >= BRANCHES || !isOpen(nw, b)) return null;
    const i = nw.pick.indexOf(b);
    if (i >= 0) { nw.pick.splice(i, 1); return null; }
    if (nw.branches[b].wait === 0 || tripOf(nw).crates >= room(nw)) return null;
    nw.pick.push(b);
    return null;
  }
  if (key === 'go') {
    if (t.out > 0) return null;
    const trip = tripOf(nw);
    if (trip.crates === 0) return null;
    // Roads are run in the order their first branch was picked; on each road the nearer branch first.
    const order = [];
    for (const b of nw.pick) if (!order.includes(sameRoad(b))) order.push(sameRoad(b));
    let clock = 0;
    const drops = [];
    for (const r of order) {
      const stops = nw.pick.map((b, i) => [b, trip.load[i]]).filter(([b, n]) => n > 0 && sameRoad(b) === r).sort((x, y) => LIST[x[0]].at - LIST[y[0]].at);
      if (!stops.length) continue;
      let at = 0;
      for (const [b, n] of stops) { clock += LIST[b].at - at + STOP; at = LIST[b].at; drops.push([clock, b, n]); nw.branches[b].wait -= n; }
      clock += at;
    }
    t.out = trip.seconds; t.drops = drops; t.road = order[order.length - 1];
    nw.trips++; nw.carried += trip.crates; nw.roadsRun += trip.roads;
    nw.pick = [];
    return ['nwGo', trip.crates];
  }
  if (key === 'road') {
    // The whole road at once: every branch on it with an order, nearest first, as far as the truck has room.
    if (!Number.isInteger(b) || b < 0 || b >= ROADS.length || nw.count < ROADS[b].opens) return null;
    const pick = roadPick(nw, b);
    if (!pick.length) return null;
    nw.pick = pick;
    return null;
  }
  if (key === 'clear') { nw.pick = []; return null; }
  return null;
}

// A road's branches with an order, nearest first, as many as the truck has room for.
export function roadPick(nw, road) {
  const all = LIST.map((x, i) => i).filter(i => LIST[i].road === road && isOpen(nw, i) && nw.branches[i].wait > 0).sort((x, y) => LIST[x].at - LIST[y].at);
  const pick = [];
  let left = room(nw);
  for (const i of all) { if (left <= 0) break; pick.push(i); left -= nw.branches[i].wait; }
  return pick;
}

export function view(nw) {
  const done = nw.count >= GOAL, trip = tripOf(nw), r = room(nw);
  const branches = LIST.map((b, i) => {
    const br = nw.branches[i];
    return { road: b.road, at: b.at, size: b.size, open: isOpen(nw, i), wait: br.wait, full: br.wait + b.size > BOOK, picked: nw.pick.includes(i), got: br.got };
  });
  const home = nw.truck.out === 0;
  // The one suggestion: the road whose waiting crates come home fastest a second (a whole road taken at once).
  let best = null;
  if (home && !done) {
    for (let road = 0; road < ROADS.length; road++) {
      const pick = roadPick(nw, road);
      if (!pick.length) continue;
      const tr = tripOf(nw, pick);
      if (!best || tr.crates * best.seconds > best.crates * tr.seconds) best = { road, pick, ...tr };
    }
  }
  const fullBooks = branches.filter(b => b.open && b.full).length;
  return {
    count: nw.count, goal: GOAL, done, canHandoff: done, closing: nw.closing, room: r, home, out: nw.truck.out,
    trip, branches, best, fullBooks, trips: nw.trips, carried: nw.carried, roadsRun: nw.roadsRun,
    drops: nw.truck.drops.map(d => ({ in: d[0], branch: d[1], crates: d[2] })), road: nw.truck.road,
    roadsOpen: ROADS.filter(road => nw.count >= road.opens).length,
  };
}

export function restore(nw) {
  if (!nw || typeof nw !== 'object') return false;
  const tally = n => natural(n) && n <= 1e15;
  if (!natural(nw.seed) || !natural(nw.count) || nw.count > GOAL || typeof nw.on !== 'boolean' || typeof nw.closing !== 'boolean' || typeof nw.told !== 'boolean' ||
      ![nw.trips, nw.carried, nw.roadsRun].every(tally)) return false;
  if (!Array.isArray(nw.branches) || nw.branches.length !== BRANCHES || !nw.branches.every(br => br && typeof br === 'object' &&
      natural(br.wait) && br.wait <= BOOK && natural(br.next) && br.next <= 64 && [br.n, br.got, br.full].every(tally))) return false;
  if (!Array.isArray(nw.pick) || nw.pick.length > BRANCHES || !nw.pick.every((b, i) => natural(b) && b < BRANCHES && nw.pick.indexOf(b) === i)) return false;
  const t = nw.truck;
  if (!t || typeof t !== 'object' || !natural(t.out) || t.out > 200 || !natural(t.road) || t.road >= ROADS.length || !Array.isArray(t.drops) || t.drops.length > BRANCHES ||
      !t.drops.every(d => Array.isArray(d) && d.length === 3 && natural(d[0]) && d[0] <= t.out && natural(d[1]) && d[1] < BRANCHES && natural(d[2]) && d[2] <= TRUCKS[1]) ||
      (t.out === 0 && t.drops.length > 0)) return false;
  if (nw.closing && nw.count < GOAL) nw.closing = false;
  return true;
}
