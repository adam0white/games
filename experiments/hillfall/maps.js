// Hillfall maps: seeded, point-symmetric, so both hills get the same ground. Pure; no page.
export const CELL = 2;
export const MAPS = {
  garden: { W: 72, H: 96, biome: 'meadow' },
  creek:  { W: 76, H: 100, biome: 'creek' },
  picnic: { W: 80, H: 96, biome: 'picnic' },
  dunes:  { W: 88, H: 104, biome: 'dunes' },
  frost:  { W: 76, H: 100, biome: 'frost' },
};
export const MAP_IDS = Object.keys(MAPS);

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// block: 0 open, 1 rock, 2 water. Team 0 starts at the bottom (large y), team 1 at the top.
export function makeMap(id, seed = 1) {
  if (id === 'random') id = MAP_IDS[(seed >>> 0) % MAP_IDS.length];
  const def = MAPS[id] ?? MAPS.garden;
  for (let attempt = 0; attempt < 24; attempt++) {
    const m = build(id, def, (seed * 31 + attempt * 977 + 5) >>> 0, attempt);
    if (connected(m)) return m;
  }
  return build(id, def, 1, 99);
}

function build(id, def, seed, attempt) {
  const r = rng(seed), { W, H } = def, gw = W / CELL, gh = H / CELL, block = new Uint8Array(gw * gh);
  const mirror = p => ({ ...p, x: W - p.x, y: H - p.y });
  const both = list => list.flatMap(p => (Math.abs(p.x - W / 2) < 0.01 && Math.abs(p.y - H / 2) < 0.01) ? [p] : [p, mirror(p)]);
  const hx = W * (0.5 + (id === 'dunes' ? 0.22 : id === 'picnic' ? 0 : 0.12 * (r() < 0.5 ? -1 : 1)));
  const hills = [{ x: hx, y: H - 11 }, { x: W - hx, y: 11 }];
  const side = hx < W / 2 ? 1 : -1; // which way the open ground lies from our hill
  let stumps, piles, windfall;
  const mid = { x: W / 2, y: H / 2 };
  if (id === 'garden') {
    stumps = both([mid, { x: W * 0.2, y: H * 0.62 }, { x: W * 0.8, y: H * 0.7 }]);
    piles = both([{ x: hx + 7 * side, y: H - 8, amount: 500, kind: 'crumb' }, { x: hx - 6 * side, y: H - 19, amount: 500, kind: 'crumb' }, { x: W * 0.78, y: H * 0.58, amount: 800, kind: 'sugar' }, { x: W * 0.35, y: H * 0.6, amount: 600, kind: 'berry' }]);
    windfall = [mid, { x: W * 0.25, y: H * 0.5 }, { x: W * 0.75, y: H * 0.5 }];
  } else if (id === 'creek' || id === 'frost') {
    stumps = both([{ x: W * 0.5, y: H * 0.64 }, { x: W * 0.14, y: H * 0.6 }, { x: W * 0.86, y: H * 0.62 }]);
    piles = both([{ x: hx + 7 * side, y: H - 8, amount: 500, kind: 'crumb' }, { x: hx - 7 * side, y: H - 16, amount: 500, kind: 'crumb' }, { x: W * 0.5, y: H * 0.76, amount: 700, kind: 'berry' }, { x: W * 0.9, y: H * 0.74, amount: 700, kind: 'sugar' }]);
    windfall = [{ x: W * 0.2, y: H / 2 }, { x: W * 0.8, y: H / 2 }, { x: W * 0.5, y: H / 2 }];
  } else if (id === 'picnic') {
    stumps = both([{ x: W * 0.16, y: H * 0.5 }, { x: W * 0.5, y: H * 0.7 }, { x: W * 0.84, y: H * 0.78 }]);
    piles = both([{ x: hx + 8, y: H - 9, amount: 450, kind: 'crumb' }, { x: hx - 8, y: H - 9, amount: 450, kind: 'crumb' }, { x: W * 0.42, y: H * 0.54, amount: 1100, kind: 'sugar' }, { x: W * 0.12, y: H * 0.72, amount: 600, kind: 'berry' }]);
    windfall = [mid, mid, { x: W * 0.5, y: H * 0.42 }, { x: W * 0.5, y: H * 0.58 }];
  } else {
    stumps = both([mid, { x: W * 0.5, y: H * 0.72 }, { x: W * 0.12, y: H * 0.56 }, { x: W * 0.88, y: H * 0.66 }]);
    piles = both([{ x: hx + 6 * side, y: H - 7, amount: 400, kind: 'crumb' }, { x: hx - 8 * side, y: H - 15, amount: 400, kind: 'crumb' }, { x: W * 0.3, y: H * 0.7, amount: 600, kind: 'berry' }, { x: W * 0.7, y: H * 0.56, amount: 900, kind: 'sugar' }]);
    windfall = [mid, { x: W * 0.3, y: H * 0.5 }, { x: W * 0.7, y: H * 0.5 }];
  }
  const keep = [...hills.map(h => ({ ...h, r: 8 })), ...stumps.map(s => ({ ...s, r: 5 })), ...piles.map(p => ({ ...p, r: 3.5 })), ...windfall.map(p => ({ ...p, r: 3.5 }))];
  const free = (x, y) => keep.every(k => (k.x - x) * (k.x - x) + (k.y - y) * (k.y - y) > k.r * k.r);
  const set = (cx, cy, v) => {
    for (const [x, y] of [[cx, cy], [gw - 1 - cx, gh - 1 - cy]]) {
      if (x < 0 || y < 0 || x >= gw || y >= gh) continue;
      if (free((x + 0.5) * CELL, (y + 0.5) * CELL)) block[y * gw + x] = v;
    }
  };
  const blob = (cx, cy, rad, v) => { for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) if (x * x + y * y <= rad * rad + 0.5) set(cx + x, cy + y, v); };
  const few = attempt > 12 ? 0.4 : 1;
  if (id === 'creek' || id === 'frost') {
    // a river across the middle with three crossings
    const fords = [0.2, 0.5, 0.8].map(f => Math.round(gw * f + (r() - 0.5) * 3));
    let off = 0;
    for (let x = 0; x < gw / 2 + 1; x++) {
      off += (r() - 0.5) * 1.2; off = Math.max(-3, Math.min(3, off));
      const cy = Math.round(gh / 2 + off * (1 - Math.abs(x - gw / 2) / (gw / 2) * 0.3) * (x < gw / 2 ? 1 : 0));
      if (fords.some(f => Math.abs(f - x) <= 1 || Math.abs(gw - 1 - f - x) <= 1)) continue;
      for (let w = -1; w <= 1; w++) set(x, cy + w, 2);
    }
    for (let i = 0; i < 7 * few; i++) blob(Math.floor(r() * gw), Math.floor(gh * 0.55 + r() * gh * 0.4), r() < 0.3 ? 1 : 0, 1);
  } else if (id === 'picnic') {
    // a ring of plates and cups round the feast in the middle, four gaps
    const R = 9;
    for (let a = 0; a < 64; a++) {
      const gap = (a % 16) < 3; if (gap) continue;
      // points on a ring without trig: walk a square ring
      const t = a / 64, s = Math.floor(t * 4), f = (t * 4 - s) * 2 - 1;
      const px = s === 0 ? f : s === 1 ? 1 : s === 2 ? -f : -1, py = s === 0 ? -1 : s === 1 ? f : s === 2 ? 1 : -f;
      const l = Math.sqrt(px * px + py * py);
      set(Math.round(gw / 2 + px / l * R), Math.round(gh / 2 + py / l * R * 1.05), 1);
    }
    for (let i = 0; i < 8 * few; i++) blob(Math.floor(r() * gw), Math.floor(gh * 0.6 + r() * gh * 0.36), r() < 0.4 ? 1 : 0, 1);
  } else if (id === 'dunes') {
    // ridges that make lanes
    for (let i = 0; i < 5 * few; i++) {
      let x = Math.floor(r() * gw), y = Math.floor(gh * 0.52 + r() * gh * 0.36); const len = 4 + Math.floor(r() * 6), horiz = r() < 0.6;
      for (let k = 0; k < len; k++) { set(x, y, 1); if (r() < 0.4) set(x + (horiz ? 0 : 1), y + (horiz ? 1 : 0), 1); if (horiz) x++; else y++; if (r() < 0.25) { if (horiz) y += r() < 0.5 ? 1 : -1; else x += r() < 0.5 ? 1 : -1; } }
    }
    for (let i = 0; i < 2; i++) blob(Math.floor(gw * (0.2 + r() * 0.6)), Math.floor(gh * (0.56 + r() * 0.2)), 2, 2); // an oasis or two
  } else {
    for (let i = 0; i < 11 * few; i++) blob(Math.floor(r() * gw), Math.floor(gh * 0.5 + r() * gh * 0.46), r() < 0.35 ? 1 : 0, 1);
    blob(Math.floor(gw * (0.25 + r() * 0.5)), Math.floor(gh * 0.6 + r() * 4), 2, 2); // a pond
  }
  const norm = (x, y) => { const l = Math.sqrt(x * x + y * y) || 1; return { x: x / l, y: y / l }; };
  const front = hills.map(h => norm(W / 2 - h.x, H / 2 - h.y));
  const edges = [{ x: W * 0.2, y: 3 }, { x: W * 0.5, y: 3 }, { x: W * 0.8, y: 3 }, { x: 3, y: H * 0.3 }, { x: W - 3, y: H * 0.3 }];
  return { id, biome: def.biome, seed, W, H, gw, gh, block, hills, stumps, piles, windfall, front, edges };
}

function connected(m) {
  const { gw, gh, block } = m, seen = new Uint8Array(gw * gh), cell = p => Math.floor(p.y / CELL) * gw + Math.floor(p.x / CELL);
  const q = [cell(m.hills[0])]; seen[q[0]] = 1;
  while (q.length) {
    const c = q.pop(), cx = c % gw, cy = (c - cx) / gw;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue; const nc = ny * gw + nx; if (seen[nc] || block[nc]) continue; seen[nc] = 1; q.push(nc); }
  }
  return [m.hills[1], ...m.stumps, ...m.piles, ...m.windfall, ...m.edges].every(p => seen[cell(p)] && !block[cell(p)]);
}
