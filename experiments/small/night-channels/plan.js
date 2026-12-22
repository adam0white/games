// Route planning over visible terrain. Used by the page (par), the bots and the browser check.
export function neighbours(s, n) {
  const x = n % s.cols, out = [];
  if (x > 0) out.push(n - 1);
  if (x + 1 < s.cols) out.push(n + 1);
  if (n - s.cols >= 0) out.push(n - s.cols);
  if (n + s.cols < s.cells.length) out.push(n + s.cols);
  return out;
}
const open = c => c.dug || c.kind === 'spring' || c.kind === 'bed';
// Cells joined to a spring through open ground.
export function wetNetwork(s) {
  const seen = new Set(s.cells.flatMap((c, i) => c.kind === 'spring' ? [i] : []));
  for (const i of seen) for (const n of neighbours(s, i)) if (open(s.cells[n])) seen.add(n);
  return seen;
}
// Fewest new cuts that could still join every bed: the largest, over the beds, of the cheapest path from the wet
// network (a shared trench is counted once, so this is a lower bound). Infinity when stone walls a bed off.
export function cutsNeeded(s) {
  const cost = Array(s.cells.length).fill(Infinity), queue = [];
  for (const i of wetNetwork(s)) { cost[i] = 0; queue.push(i); }
  while (queue.length) {
    const i = queue.shift();
    for (const m of neighbours(s, i)) {
      const c = s.cells[m];
      if (c.kind === 'rock') continue;
      const step = open(c) ? 0 : 1;
      if (cost[i] + step >= cost[m]) continue;
      cost[m] = cost[i] + step;
      if (step) queue.push(m); else queue.unshift(m);
    }
  }
  return Math.max(0, ...s.beds.map(b => cost[b]));
}
// Water stored on the hillside, in the channels and in the soil.
export const stored = s => s.cells.reduce((v, c) => v + c.water + c.moisture, 0);
// "Too little water reaches a bed" only once that is shown: every bed is joined, 25 s passed since the last cut, a bed
// has not started, and the hillside has settled (it gained under 0.1 of water in the last 3 s). Water still running
// down a long channel keeps the store growing, so a slow route that will flower is not told to replant (review
// 2026-12-07 F3: garden 22's par route and the 2026-12-07 daily were told to replant and then flowered).
export function thirstWatch() {
  let log = [];
  return {
    reset() { log = []; },
    check(s, connected, lastCutTick) {
      const m = stored(s);
      if (!log.length || log.at(-1).t !== s.ticks) log.push({ t: s.ticks, m });
      while (log.length > 1 && s.ticks - log[1].t >= 90) log.shift();
      const settled = s.ticks - log[0].t >= 90 && m - log[0].m < .1;
      return connected && !s.won && s.ticks - lastCutTick > 30 * 25 && settled && s.beds.some(i => s.cells[i].growth === 0);
    },
  };
}
// Cheapest path (in new cuts) from the spring network to each unserved bed, nearest first.
// climb: extra cost for a step uphill. Returns drags: each starts on the network and ends on a bed.
export function routes(s, { climb = 2 } = {}) {
  const dug = new Set(), drags = [], served = new Set();
  const isOpen = i => open(s.cells[i]) || dug.has(i);
  for (let guard = 0; guard < s.beds.length; guard++) {
    const n = s.cells.length, cost = Array(n).fill(Infinity), prev = Array(n).fill(-1);
    const net = new Set(s.cells.flatMap((c, i) => c.kind === 'spring' ? [i] : []));
    for (const i of net) for (const m of neighbours(s, i)) if (isOpen(m)) net.add(m);
    const todo = new Set(net);
    for (const i of net) cost[i] = 0;
    while (todo.size) {
      let best;
      for (const i of todo) if (best === undefined || cost[i] < cost[best]) best = i;
      todo.delete(best);
      for (const m of neighbours(s, best)) {
        const c = s.cells[m];
        if (c.kind === 'rock') continue;
        const d = cost[best] + (isOpen(m) ? 0 : 1) + (m === best - s.cols ? climb : 0) + (c.kind === 'sand' ? .007 : 0) + .0001;
        if (d >= cost[m]) continue;
        cost[m] = d; prev[m] = best; todo.add(m);
      }
    }
    const target = s.beds.filter(i => !net.has(i) && !served.has(i)).sort((a, b) => cost[a] - cost[b])[0];
    if (target === undefined || !Number.isFinite(cost[target])) break;
    const path = [];
    for (let i = target; i !== -1; i = prev[i]) path.unshift(i);
    served.add(target);
    for (const i of path) if (!isOpen(i)) dug.add(i);
    drags.push(path);
  }
  return { drags, cuts: [...dug] };
}

// Par: the fewest cuts of a planned route that the rules confirm flowers every bed within 90 seconds.
// The cheapest connected route can starve a far bed, so each candidate is played out before it counts.
// Returns { cuts, drags } or null when no candidate flowers.
export function par({ create, dig, tick }, level, day = null, { verify = true } = {}) {
  let best = null;
  for (const climb of [2, 0, 1, 4, 8]) {
    const plan = routes(create(level, day), { climb });
    if (best && plan.cuts.length >= best.cuts) continue;
    if (verify && !flowers({ create, dig, tick }, level, day, plan.drags)) continue;
    best = { cuts: plan.cuts.length, drags: plan.drags };
  }
  if (!best && verify) {
    // A terrace route: the trunk straight down to a high cross-channel, then down to each bed.
    for (let row = 1; row < 6 && !best; row++) {
      const s = create(level, day), drags = terrace(s, row);
      if (!drags) continue;
      const cuts = new Set(drags.flat().filter(i => !s.cells[i].dug && (s.cells[i].kind === 'soil' || s.cells[i].kind === 'sand'))).size;
      if (cuts <= s.budget && flowers({ create, dig, tick }, level, day, drags)) best = { cuts, drags };
    }
  }
  return best;
}
export function flowers({ create, dig, tick }, level, day, drags) {
  const s = create(level, day);
  for (const d of drags) for (const i of d) if (dig(s, i)) for (let k = 0; k < 3 && !s.won; k++) tick(s);
  for (let k = 0; k < 2700 && !s.won; k++) tick(s);
  return s.won;
}
function terrace(s, row) {
  const x0 = s.source % s.cols, y0 = Math.floor(s.source / s.cols), drags = [];
  for (const bed of s.beds) {
    const bx = bed % s.cols, by = Math.floor(bed / s.cols), d = [];
    for (let y = y0; y <= row; y++) d.push(y * s.cols + x0);
    for (let x = x0; x !== bx; x += Math.sign(bx - x0)) d.push(row * s.cols + x + Math.sign(bx - x0));
    for (let y = row; y !== by; y += Math.sign(by - row)) d.push((y + Math.sign(by - row)) * s.cols + bx);
    if (d.some(i => s.cells[i].kind === 'rock')) return null;
    drags.push(d);
  }
  return drags;
}

// The fewest cuts any route can use: every bed must be joined to a spring through open ground, so this is the cheapest
// tree that joins them (an exact Steiner tree over the cells, cost one per new cut; Dreyfus-Wagner over the beds and
// one root that stands for every spring). Par comes from a planner and can be beaten on 12 of the 30 gardens; this cannot
// be. It counts only when the rules confirm the tree flowers: otherwise null, and the page claims nothing.
export function fewest({ create, dig, tick }, level, day = null, { verify = true } = {}) {
  const s = create(level, day), n = s.cells.length, root = n;
  const w = i => i === root || open(s.cells[i]) ? 0 : 1;
  const near = i => i === root ? s.sources : s.cells[i].kind === 'spring' ? [...neighbours(s, i), root] : neighbours(s, i);
  const ends = [root, ...s.beds], all = (1 << ends.length) - 1;
  const cost = Array.from({ length: all + 1 }, () => new Float64Array(n + 1).fill(Infinity));
  const back = Array.from({ length: all + 1 }, () => Array(n + 1).fill(null));
  ends.forEach((e, k) => { cost[1 << k][e] = 0; });
  for (let mask = 1; mask <= all; mask++) {
    const d = cost[mask];
    for (let sub = (mask - 1) & mask; sub > 0; sub = (sub - 1) & mask) {
      const a = cost[sub], b = cost[mask ^ sub];
      for (let v = 0; v <= n; v++) { const c = a[v] + b[v] - w(v); if (c < d[v]) { d[v] = c; back[mask][v] = [sub]; } }
    }
    const todo = new Set();
    for (let v = 0; v <= n; v++) if (d[v] < Infinity) todo.add(v);
    while (todo.size) {
      let best;
      for (const i of todo) if (best === undefined || d[i] < d[best]) best = i;
      todo.delete(best);
      for (const m of near(best)) {
        if (m !== root && s.cells[m].kind === 'rock') continue;
        const c = d[best] + w(m);
        if (c < d[m]) { d[m] = c; back[mask][m] = best; todo.add(m); }
      }
    }
  }
  if (!Number.isFinite(cost[all][root])) return null;
  const tree = new Set();
  const walk = (mask, v) => {
    tree.add(v);
    const b = back[mask][v];
    if (b === null) return;
    if (Array.isArray(b)) { walk(b[0], v); walk(mask ^ b[0], v); } else walk(mask, b);
  };
  walk(all, root);
  // Dig outwards from the water, as a player would, so the trial matches a played route.
  const cuts = [...tree].filter(i => i !== root && w(i)), order = [], left = new Set(cuts);
  while (left.size) {
    const net = new Set(s.sources);
    for (const i of net) for (const m of neighbours(s, i)) if (open(s.cells[m]) || order.includes(m)) net.add(m);
    const next = [...left].find(i => neighbours(s, i).some(m => net.has(m))) ?? [...left][0];
    left.delete(next); order.push(next);
  }
  if (verify && !flowers({ create, dig, tick }, level, day, [order])) return null;
  return { cuts: cuts.length, order };
}
// Fewest cuts of gardens 1 to 30, from fewest() above; bots.mjs claims the two agree and that each tree flowers.
export const FEWEST = [3, 6, 7, 6, 10, 9, 12, 10, 11, 10, 4, 4, 3, 5, 6, 6, 7, 7, 10, 4, 8, 16, 10, 11, 11, 11, 7, 9, 13, 10];

// Par of gardens 1 to 30, from par() above. bots.mjs claims the two agree.
export const PARS = [3, 6, 8, 7, 10, 9, 12, 12, 13, 11, 4, 4, 3, 5, 6, 6, 7, 7, 11, 5, 9, 16, 13, 11, 11, 13, 9, 9, 13, 11];
