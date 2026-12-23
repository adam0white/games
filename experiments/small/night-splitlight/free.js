// The free bench (2026-12-22, a tester's idea): lamps, prisms, mirrors and receivers the player places and turns as they
// like. No par, no turns, no exposure, no record: a receiver only shows whether its light reaches it now. The bench is
// traced by bench.js's `trace` as it is; nothing here changes a plate or the daily. The layout is kept in its own key
// (night-splitlight:free); no other key of the game is read or written here.
import { CENTER, RAIL, denseLights, distanceAngle, fed, trace } from './bench.js';
import { readJson, writeJson } from '../../kit/save.js';

export const FREE_KEY = 'night-splitlight:free';
export const LIMIT = { lamp: 3, prism: 3, mirror: 3, receiver: 6 };
const KINDS = Object.keys(LIMIT);
const EQ = [0, 120, 240], PRISM_R = 44, MIRROR_LEN = 44, WIDTH = .08;
// How far a part's centre may sit from the bench's centre: every edge stays inside the rail, so every beam ends on it.
const REACH = { lamp: 138, prism: 96, mirror: 120 };
// The dial's whole travel, in degrees, for each kind (a receiver travels round the rail).
const TRAVEL = { lamp: 360, prism: 360, mirror: 180, receiver: 360 };
const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
const wrap = (a, by) => ((a % by) + by) % by;
const START = () => [
  { k: 'lamp', x: 44, y: 196, a: 0, band: -1 },
  { k: 'prism', x: 180, y: 196, a: 20 },
  { k: 'receiver', a: 35, band: 0 },
  { k: 'receiver', a: 46, band: 5 },
];
// Where a new part goes: the first free spot of its kind.
const SPOTS = {
  lamp: [[44, 196], [74, 114], [74, 278]],
  prism: [[180, 196], [140, 140], [220, 252]],
  mirror: [[262, 150], [262, 244], [110, 270]],
};
const RECEIVER_SPOTS = [-40, 40, 0, 140, 180, 220], RECEIVER_BANDS = [0, 5, 3, -1, 1, 4];

// A saved layout made safe: unknown kinds dropped, each kind within its limit, every number brought into the bench's
// own range (a coordinate of 1e308 is finite and still overflows the arithmetic that follows).
export function clean(list) {
  if (!Array.isArray(list)) return null;
  const out = [], count = {};
  for (const it of list.slice(0, 40)) {
    if (!it || typeof it !== 'object' || !KINDS.includes(it.k) || !Number.isFinite(it.a)) continue;
    if ((count[it.k] = (count[it.k] || 0) + 1) > LIMIT[it.k]) continue;
    const item = { k: it.k, a: it.a >= 0 && it.a <= TRAVEL[it.k] ? it.a : wrap(it.a, TRAVEL[it.k]) };
    if (it.k !== 'receiver') {
      if (!Number.isFinite(it.x) || !Number.isFinite(it.y)) continue;
      [item.x, item.y] = within(it.k, Math.max(0, Math.min(360, it.x)), Math.max(0, Math.min(400, it.y)));
    }
    if (it.k === 'lamp' || it.k === 'receiver') item.band = Number.isInteger(it.band) && it.band >= 0 && it.band <= 5 ? it.band : -1;
    out.push(item);
  }
  return out;
}
function within(kind, x, y) {
  const dx = x - CENTER.x, dy = y - CENTER.y, d = Math.hypot(dx, dy), max = REACH[kind];
  return d > max ? [CENTER.x + dx * max / d, CENTER.y + dy * max / d] : [x, y];
}

// strict(): true when a coloured receiver wants its colour alone (the Receivers setting: Exact colour).
export function freeBench({ strict = () => false } = {}) {
  const saved = () => { const kept = readJson(FREE_KEY, null); return clean(kept && typeof kept === 'object' ? kept.items : null) || START(); };
  let items = saved();
  let sel = Math.max(0, items.findIndex(it => it.k === 'prism'));
  // Shaped like a plate's state so art.js draws it; it never starts, charges or wins.
  const state = { id: 'free', targets: [], values: [], start: [], selected: 0, started: false, elapsed: 0, charge: 0, won: false, turns: 0 };
  let level, rules, dense, lit = new Set(), fresh = [];

  const place = it => it.k === 'receiver' ? [CENTER.x + RAIL * Math.cos(rad(it.a)), CENTER.y + RAIL * Math.sin(rad(it.a))] : [it.x, it.y];
  const inWindow = (ray, target) => ray.angle !== null && distanceAngle(ray.angle, target.angle) <= target.width;
  function tidy(field) {
    // A beam with no end on the rail (it cannot happen while every part is inside the rail) is drawn as far as it got.
    for (const ray of field.rays) if (ray.angle !== null && !Number.isFinite(ray.angle)) { ray.angle = null; ray.points.pop(); }
    return field;
  }
  function rebuild() {
    level = {
      id: 'free', idea: 'free', width: WIDTH, receivers: [], answer: [], start: [],
      sources: items.filter(it => it.k === 'lamp').map(it => ({ at: [it.x, it.y], dir: it.a, band: it.band })),
      parts: items.filter(it => it.k === 'prism' || it.k === 'mirror').map(it => it.k === 'prism'
        ? { kind: 'prism', cut: EQ, r: PRISM_R, at: [it.x, it.y], angle: it.a }
        : { kind: 'mirror', len: MIRROR_LEN, at: [it.x, it.y], angle: it.a }),
    };
    rules = tidy(trace(level, []));
    dense = tidy(trace(level, [], denseLights(26), 240));
    const exact = strict(), now = new Set();
    fresh = [];
    state.targets = items.filter(it => it.k === 'receiver').map(it => {
      const a = rad(it.a), target = { of: it, band: it.band, angle: Math.atan2(Math.sin(a), Math.cos(a)), width: WIDTH, charge: 0 };
      let on = fed(target, rules.rays);
      // Exact colour: its own colour, and no other colour in the same window. A white receiver wants all six as before.
      if (on && exact && it.band >= 0) on = !rules.rays.some(ray => ray.band !== it.band && inWindow(ray, target));
      target.fed = target.lit = on;
      if (on) { now.add(it); if (!lit.has(it)) fresh.push(it.band); }
      return target;
    });
    lit = now;
  }
  // stored: whether the last write held. While it did not, the layout lives in memory for the session.
  let stored = true;
  const save = () => (stored = writeJson(FREE_KEY, { v: 1, items }));
  const count = kind => items.filter(it => it.k === kind).length;
  rebuild(); fresh = [];

  return {
    view: () => ({ level, state, rules, dense }),
    items: () => items.map(it => ({ ...it })),
    selected: () => items[sel] || null,
    index: () => sel,
    // Read the saved layout again. The page does this each time the free bench is entered, so a tab that was open on
    // a plate does not write its older copy over a layout another tab has saved since. When the last write failed
    // storage is behind this page, so the layout in memory stays.
    load() { if (!stored) return; items = saved(); sel = Math.max(0, items.findIndex(it => it.k === 'prism')); lit = new Set(); rebuild(); fresh = []; },
    // The receivers that got their light in the last change (their colours), for the page's notes. Read once: choosing
    // a part or asking again gives nothing.
    fresh() { const list = fresh; fresh = []; return list; },
    lit: () => state.targets.filter(target => target.lit).length,
    full: kind => count(kind) >= LIMIT[kind],
    value: () => { const it = items[sel]; return it ? Math.max(0, Math.min(1, it.a / TRAVEL[it.k])) : 0; },
    // The dial: a lamp, prism or mirror turns; a receiver travels round the rail.
    dial(position) {
      const it = items[sel];
      if (!it || !Number.isFinite(position)) return false;
      const a = Math.max(0, Math.min(1, position)) * TRAVEL[it.k];
      if (a === it.a) return false;
      it.a = a; rebuild(); save();
      return true;
    },
    add(kind) {
      if (!KINDS.includes(kind) || count(kind) >= LIMIT[kind]) return false;
      let item;
      if (kind === 'receiver') {
        const others = items.filter(it => it.k === 'receiver');
        const a = RECEIVER_SPOTS.find(s => !others.some(o => distanceAngle(rad(o.a), rad(s)) < .3)) ?? 90;
        item = { k: kind, a: wrap(a, 360), band: RECEIVER_BANDS.find(b => !others.some(o => o.band === b)) ?? -1 };
      } else {
        const [x, y] = within(kind, ...(SPOTS[kind].find(([sx, sy]) => !items.some(it => it.k !== 'receiver' && Math.hypot(it.x - sx, it.y - sy) < 24)) || SPOTS[kind][0]));
        // A new lamp points at the middle of the bench.
        item = { k: kind, x, y, a: kind === 'lamp' ? wrap(deg(Math.atan2(CENTER.y - y, CENTER.x - x)), 360) : kind === 'mirror' ? 45 : 20 };
        if (kind === 'lamp') item.band = -1;
      }
      items.push(item); sel = items.length - 1;
      rebuild(); save();
      return true;
    },
    remove() {
      if (!items[sel]) return false;
      items.splice(sel, 1); sel = Math.max(0, Math.min(sel, items.length - 1));
      rebuild(); save();
      return true;
    },
    next() { if (items.length) sel = (sel + 1) % items.length; },
    // White, then the six colours in turn (lamps and receivers).
    colour() {
      const it = items[sel];
      if (!it || !('band' in it)) return false;
      it.band = it.band >= 5 ? -1 : it.band + 1;
      rebuild(); save();
      return true;
    },
    // The part under a point of the bench (bench units), nearest first; selects it.
    grab(x, y) {
      let found = -1, near = Infinity;
      items.forEach((it, i) => {
        const [px, py] = place(it), d = Math.hypot(px - x, py - y) - (it.k === 'prism' ? PRISM_R * .75 : 26);
        if (d < 0 && d < near) { near = d; found = i; }
      });
      if (found < 0) return false;
      sel = found;
      return true;
    },
    // Carry the selected part to a point: a receiver runs along the rail, the others stay inside it.
    moveTo(x, y) {
      const it = items[sel];
      if (!it) return;
      if (it.k === 'receiver') it.a = wrap(deg(Math.atan2(y - CENTER.y, x - CENTER.x)), 360);
      else [it.x, it.y] = within(it.k, x, y);
      rebuild();
    },
    step(dx, dy) {
      const it = items[sel];
      if (!it) return;
      if (it.k === 'receiver') it.a = wrap(it.a + (dx + dy) * 2, 360);
      else [it.x, it.y] = within(it.k, it.x + dx * 4, it.y + dy * 4);
      rebuild(); save();
    },
    drop: save,
    retrace: rebuild,
    reset() { items = START(); sel = 1; lit = new Set(); rebuild(); fresh = []; save(); },
    // A dashed ring round the selected part, and a filled dot of its colour on a selected lamp or receiver.
    overlay(ctx) {
      const it = items[sel];
      if (!it) return;
      const [x, y] = place(it);
      ctx.save();
      ctx.strokeStyle = 'rgba(232,196,147,.8)'; ctx.lineWidth = 1.2; ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.arc(x, y, it.k === 'prism' ? PRISM_R + 8 : it.k === 'mirror' ? MIRROR_LEN / 2 + 8 : 18, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    },
  };
}
