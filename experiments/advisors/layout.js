// Where each thing in the garden stands, laid out by what grew rather than by day. Pure: the same items give the same
// places, in Node as in the page.
//
//   north  the grove: every tree, and the person the tree is for standing beside it
//   east   the stranger's corner: everything the stranger brought or met
//   west   the village: houses, homes that came back, empty houses, and the people who live there
//   south  the court: ornaments inside a ring of walls; a gate stands where its wall stood, a door where it was shut;
//          the person a wall shut out stands outside it, the person who came back through a gate just inside
//   centre the path hub, where the season's ending stands and the keeper starts
//
// World units match the page's garden (a tree is about 70 high). Clusters grow with what is in them, so a year's
// garden is larger than a season's; the keeper walks it.

const SOLID = ['tree', 'house', 'home', 'empty', 'wall', 'gate', 'door', 'orn'];
const key = i => `${i.season ?? 1}:${i.day}:${i.id}`;
const GOLD = Math.PI * (3 - Math.sqrt(5));

// a sunflower spiral of n spots, about `gap` apart, squashed a little in depth
function spiral(n, gap) {
  const out = [];
  for (let i = 0; i < n; i++) { const r = gap * 0.62 * Math.sqrt(i + 0.5), a = i * GOLD; out.push({ x: Math.cos(a) * r, y: Math.sin(a) * r * 0.8 }); }
  return out;
}
const extent = pts => pts.reduce((m, p) => Math.max(m, Math.hypot(p.x, p.y / 0.8)), 0);

export function layout(items) {
  const at = it => (it.season ?? 1) * 100 + it.day;
  const sorted = items.map((item, i) => ({ item, i })).sort((a, b) => at(a.item) - at(b.item) || a.i - b.i);
  const place = new Map(); // item -> { x, y, region }
  const set = (it, x, y, region, extra = {}) => place.set(it, { x, y, region, ...extra });
  const of = pred => sorted.map(e => e.item).filter(pred);
  const isStranger = i => i.id === 'stranger';

  // the grove
  const trees = of(i => i.kind === 'tree' && !isStranger(i));
  const gp = spiral(trees.length, 92), gr = extent(gp) + 70;
  const grove = { x: 0, y: -(gr * 0.8 + 90) };
  trees.forEach((t, k) => set(t, grove.x + gp[k].x, grove.y + gp[k].y, 'grove'));

  // the village: rows of houses, west
  const homes = of(i => ['house', 'home', 'empty'].includes(i.kind) && !isStranger(i));
  const cols = Math.max(2, Math.ceil(Math.sqrt(homes.length * 0.8)));
  const vw = (cols - 1) * 84, vh = (Math.ceil(homes.length / cols) - 1) * 76;
  const village = { x: -(vw / 2 + 150 + Math.max(0, gr * 0.4)), y: 10 };
  homes.forEach((h, k) => set(h, village.x - vw / 2 + (k % cols) * 84 + (Math.floor(k / cols) % 2) * 20, village.y - vh / 2 + Math.floor(k / cols) * 76, 'village'));

  // the court: ornaments in the middle, walls, gates and doors on a ring round them
  const orns = of(i => i.kind === 'orn' && !isStranger(i));
  const walls = of(i => ['wall', 'gate', 'door'].includes(i.kind) && !isStranger(i));
  const op = spiral(orns.length, 70), oe = orns.length ? extent(op) + 40 : 0;
  const ringR = walls.length ? Math.max(oe + 40, walls.length * 82 / (2 * Math.PI), 90) : oe;
  const court = { x: 0, y: ringR * 0.8 + 150 };
  orns.forEach((o, k) => set(o, court.x + op[k].x, court.y + op[k].y, 'court'));
  walls.forEach((w, k) => {
    // the first wall faces the hub; later ones go round the ring
    const a = -Math.PI / 2 + (k + 0.5) * 2 * Math.PI / walls.length;
    set(w, court.x + Math.cos(a) * ringR, court.y + Math.sin(a) * ringR * 0.8, 'court', { angle: a, ringR });
  });

  // the stranger's corner, east
  const st = of(isStranger).filter(i => SOLID.includes(i.kind));
  const sp = spiral(st.length, 96), se = extent(sp) + 60;
  const corner = { x: Math.max(gr, ringR, 160) + se * 0.6 + 120, y: -40 };
  st.forEach((t, k) => set(t, corner.x + sp[k].x, corner.y + sp[k].y, 'stranger'));

  // people: beside what they are about (their tree, their house, their gate), else in the village square
  const solids = [...place.keys()];
  const find = (p, kinds, sameDay) => solids.find(i => kinds.includes(i.kind) && i.id === p.id && (!sameDay || key(i) === key(p)));
  const square = { x: village.x + vw / 2 + 90, y: village.y + vh / 2 + 40 };
  let sq = 0;
  const people = of(i => i.kind === 'person');
  const beside = new Map(); // solid -> how many people stand by it
  for (const p of people) {
    const by = (p.ret && p.say?.endsWith('.mend') ? find(p, ['gate']) : null)
      ?? find(p, ['tree'], true) ?? find(p, ['house', 'home'], true) ?? find(p, ['tree']) ?? find(p, ['gate', 'house', 'home']);
    if (by) {
      const b = place.get(by), n = beside.get(by) ?? 0; beside.set(by, n + 1);
      // just inside a gate (a short step toward the court's middle, however wide the ring), else beside the thing, a
      // step further for each extra person
      const d = Math.hypot(b.x - court.x, b.y - court.y) || 1, ins = by.kind === 'gate' ? 1 - Math.min(70, d * 0.28) / d : 1;
      const cx = b.region === 'court' ? court.x + (b.x - court.x) * ins : b.x, cy = b.region === 'court' ? court.y + (b.y - court.y) * ins : b.y;
      set(p, cx + (b.region === 'court' ? 0 : 34 + n * 22), cy + 14 + n * 6, b.region, { by: key(by) + ':' + by.kind });
    } else {
      const a = sq++ * GOLD, r = 26 * Math.sqrt(sq);
      set(p, square.x + Math.cos(a) * r, square.y + Math.sin(a) * r * 0.8, 'village');
    }
  }

  // anyone a wall or door shuts out stands outside it
  const outsiders = walls.filter(w => w.kind !== 'gate').map(w => { const b = place.get(w); return { of: w, x: court.x + (b.x - court.x) * 1.32, y: court.y + (b.y - court.y) * 1.32 + 6 }; });

  // pairs: neighbouring people in one region meet halfway now and then
  const pairs = [];
  for (const region of ['grove', 'village', 'stranger', 'court']) {
    const ps = people.filter(p => place.get(p).region === region);
    for (let k = 0; k + 1 < ps.length; k += 2) { const a = place.get(ps[k]), b = place.get(ps[k + 1]); pairs.push([ps[k], ps[k + 1], { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }]); }
  }

  const hub = { x: 0, y: 0 };
  const regions = { grove: trees.length ? grove : null, village: homes.length ? village : null, court: walls.length || orns.length ? court : null, stranger: st.length ? corner : null };
  const paths = Object.values(regions).filter(Boolean).map(c => ({ from: hub, to: c }));
  let rx = 260, ry = 220;
  for (const v of [...place.values(), ...outsiders]) { rx = Math.max(rx, Math.abs(v.x) + 90); ry = Math.max(ry, Math.abs(v.y) + 90); }
  return { place, outsiders, pairs, paths, regions, hub, bounds: { rx, ry } };
}

// The smallest distance between any two solid things (trees, houses, walls, ornaments): a check that nothing overlaps.
export function crowding(lay) {
  const pts = [...lay.place.entries()].filter(([i]) => SOLID.includes(i.kind)).map(([, p]) => p);
  let min = Infinity;
  for (let a = 0; a < pts.length; a++) for (let b = a + 1; b < pts.length; b++) min = Math.min(min, Math.hypot(pts[a].x - pts[b].x, (pts[a].y - pts[b].y) / 0.8));
  return min;
}
