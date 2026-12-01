// Two Advisors: the rules. Pure and seeded; no window, document, Math.random or Date, so bots.mjs and check.mjs run
// it in Node. The page (index.html) draws it and never changes it.
//
// You keep a small hill village for one season of twelve days. Each day brings one situation. Two advisors speak:
// the warm light (shown at the right shoulder) and the cool light (shown at the left). You follow one. Most choices
// schedule a later event that names the day it came from. Following the cool light blurs the two together; following
// the warm light sharpens them again. After day 12 the season closes into a garden built from what you did.
//
//   const s = newSeason(seed)         a season; the same seed deals the same days
//   card(s)                           what is in front of the player now: { kind: 'day'|'ask'|'news', id, day, from }
//   choose(s, 'w' | 'c')              follow the warm or the cool advisor on a 'day' or 'ask' card
//   ack(s)                            read a 'news' card and go on
//   act(s, a)                         'w', 'c' or 'n' (news), as stored in the save
//   sides(s)                          { left, right }: which advisor stands at which shoulder for this card
//   heartState(s), garden(s), ending(s)
//   toSave(s) / fromSave(obj)         the save: { v: 1, seed, acts }; a season is replayed from its seed and acts
//
// Nothing here says "good" or "evil". 'w' and 'c' name the colour of the light, not a verdict.

export const DAYS = 12;
export const BLUR_STEP = 0.2; // one cool choice moves the advisors this far together; one warm choice moves them apart
export const SAVE_VERSION = 1;
export const SAVE_KEY = 'advisors:season:v1';
export const TURN_WEIGHT = 0.5; // what one turn between the lights adds to the heart
export const START = { grain: 10, coins: 4, folk: 24, cheer: 2 };

// ---------------------------------------------------------------- the deck
// Each situation: who it is about (for the garden), the scene the page draws, and the two courses.
// fx: immediate change. g grain, c coins, f folk (people in the village), ch cheer (how loud and fat the village is),
//     h heart (positive is heavier). The heart is never shown as a number.
// orn: the pleasure a cool course leaves in the garden (an ornament beside its wall).
// later: the consequence it schedules, `in` days on. kind 'news' just happens; kind 'ask' is a new choice.
//   An ask that follows a cool course is a chance to go back: its warm course turns that wall into a gate (mend), its
//   cool course shuts it into a door.
export const DECK = [
  { id: 'stranger', scene: 'gate',
    w: { fx: { g: -2, h: -1 }, later: { in: 3, kind: 'ask', id: 'stranger.w',
      w: { fx: { g: -1, h: -1 }, bloom: true, later: { in: 3, kind: 'news', id: 'stranger.ww', fx: { g: 5, f: 1 } } },
      c: { fx: { c: -1, g: 3 } } } },
    c: { fx: { ch: 1, h: 1 }, orn: 'bolt', later: { in: 4, kind: 'news', id: 'stranger.c', fx: { c: -1, h: 1 } } } },
  { id: 'scale', scene: 'scale',
    w: { fx: { c: 1, h: -1 }, later: { in: 5, kind: 'news', id: 'scale.w', fx: { c: 4 } } },
    c: { fx: { c: 4, h: 1 }, orn: 'chest', later: { in: 3, kind: 'ask', id: 'scale.c',
      w: { fx: { c: -4, h: -2 }, mend: true }, c: { fx: { f: -1, ch: -1, h: 1 } } } } },
  { id: 'fence', scene: 'fence',
    w: { fx: { g: -1, h: -1 }, later: { in: 4, kind: 'news', id: 'fence.w', fx: { g: 3 } } },
    c: { fx: { g: 2, h: 1 }, orn: 'banner', later: { in: 4, kind: 'ask', id: 'fence.c',
      w: { fx: { g: -2, h: -2 }, mend: true }, c: { fx: { f: -1, h: 1 } } } } },
  { id: 'toy', scene: 'toy',
    w: { fx: { h: -1 }, later: { in: 3, kind: 'news', id: 'toy.w', fx: { ch: 1, h: -1 } } },
    c: { fx: { c: 1, ch: 1, h: 1 }, orn: 'bird', later: { in: 4, kind: 'ask', id: 'toy.c',
      w: { fx: { c: -1, h: -2 }, mend: true }, c: { fx: { h: 1 } } } } },
  { id: 'debt', scene: 'sacks',
    w: { fx: { g: -3, h: -1 }, later: { in: 5, kind: 'news', id: 'debt.w', fx: { g: 5 } } },
    c: { fx: { g: 3, h: 1 }, orn: 'urn', later: { in: 3, kind: 'ask', id: 'debt.c',
      w: { fx: { c: -3, h: -2 }, mend: true }, c: { fx: { c: 3, f: -2, h: 1 } } } } },
  { id: 'well', scene: 'well',
    w: { fx: { ch: -1, h: -1 }, later: { in: 4, kind: 'news', id: 'well.w', fx: { h: -1 } } },
    c: { fx: { ch: 1, h: 1 }, orn: 'jar', later: { in: 3, kind: 'ask', id: 'well.c',
      w: { fx: { h: -2 }, mend: true }, c: { fx: { f: -1, h: 1 } } } } },
  { id: 'roof', scene: 'school',
    w: { fx: { c: -3, h: -1 }, later: { in: 4, kind: 'news', id: 'roof.w', fx: { ch: 1, f: 1 } } },
    c: { fx: { c: -3, ch: 3 }, orn: 'table', later: { in: 3, kind: 'ask', id: 'roof.c',
      w: { fx: { c: -3, h: -2 }, mend: true }, c: { fx: { ch: -1, h: 1 } } } } },
  { id: 'apples', scene: 'tree',
    w: { fx: { g: -1, h: -1 }, later: { in: 3, kind: 'ask', id: 'apples.w',
      w: { fx: { g: -1, f: 1, h: -1 }, bloom: true }, c: { fx: { c: -1 } } } },
    c: { fx: { g: 1, ch: 1, h: 1 }, orn: 'post', later: { in: 4, kind: 'ask', id: 'apples.c',
      w: { fx: { c: -1, h: -2 }, mend: true }, c: { fx: { f: -3, h: 1 } } } } },
  { id: 'rail', scene: 'bridge',
    w: { fx: { c: -2, h: -1 }, later: { in: 4, kind: 'news', id: 'rail.w', fx: { c: 2 } } },
    c: { fx: { h: 1 }, orn: 'lamp', later: { in: 3, kind: 'ask', id: 'rail.c',
      w: { fx: { c: -3, h: -2 }, mend: true }, c: { fx: { f: -1, h: 1 } } } } },
  { id: 'flock', scene: 'sheep',
    w: { fx: { g: -1, h: -1 }, later: { in: 4, kind: 'ask', id: 'flock.w',
      w: { fx: { h: -1 }, bloom: true }, c: { fx: { g: 2 } } } },
    c: { fx: { c: -2, g: 4, h: 1 }, orn: 'fleece', later: { in: 4, kind: 'ask', id: 'flock.c',
      w: { fx: { g: -4, c: 2, h: -2 }, mend: true }, c: { fx: { f: -1, h: 1 } } } } },
  { id: 'fire', scene: 'ember',
    w: { fx: { g: -2, ch: -1, h: -1 }, later: { in: 3, kind: 'news', id: 'fire.w', fx: { f: 3 } } },
    c: { fx: { h: 1 }, orn: 'lock', later: { in: 3, kind: 'ask', id: 'fire.c',
      w: { fx: { g: -2, h: -2 }, mend: true }, c: { fx: { f: -3, h: 1 } } } } },
  { id: 'clay', scene: 'clay',
    w: { fx: { g: -1, h: -1 }, later: { in: 3, kind: 'news', id: 'clay.w', fx: { ch: 1, c: 1 } } },
    c: { fx: { c: 4, h: 1 }, orn: 'bricks', later: { in: 3, kind: 'ask', id: 'clay.c',
      w: { fx: { g: -1, h: -2 }, mend: true }, c: { fx: { f: -1, h: 1 } } } } },
  { id: 'quarrel', scene: 'pair',
    w: { fx: { ch: -1, h: -1 }, later: { in: 4, kind: 'news', id: 'quarrel.w', fx: { c: 1, h: -1 } } },
    c: { fx: { ch: 1, g: 1, h: 1 }, orn: 'cushion', later: { in: 3, kind: 'ask', id: 'quarrel.c',
      w: { fx: { ch: -1, h: -2 }, mend: true }, c: { fx: { f: -2, h: 1 } } } } },
  { id: 'purse', scene: 'purse',
    w: { fx: { h: -1 }, later: { in: 4, kind: 'news', id: 'purse.w', fx: { c: 2 } } },
    c: { fx: { c: 5, h: 1 }, orn: 'coins', later: { in: 3, kind: 'ask', id: 'purse.c',
      w: { fx: { c: -4, h: -2 }, mend: true }, c: { fx: { h: 1 } } } } },
  { id: 'bees', scene: 'hives',
    w: { fx: { ch: -1, h: -1 }, later: { in: 5, kind: 'news', id: 'bees.w', fx: { c: 3, g: 1 } } },
    c: { fx: { c: -1, g: 2, h: 1 }, orn: 'honey', later: { in: 4, kind: 'news', id: 'bees.c', fx: { h: 1 } } } },
  { id: 'barn', scene: 'barn',
    w: { fx: { g: -1, h: -1 }, later: { in: 3, kind: 'ask', id: 'barn.w',
      w: { fx: { h: -1 }, bloom: true }, c: { fx: { g: 3 } } } },
    c: { fx: { c: 4, h: 1 }, orn: 'scales', later: { in: 4, kind: 'news', id: 'barn.c', fx: { c: -2 } } } },
];
export const BY_ID = Object.fromEntries(DECK.map(d => [d.id, d]));
export const FIRST = 'stranger'; // day 1 is always the stranger at the gate: the clearest first choice

// Every consequence by id, with the situation it belongs to.
export const LATER = {};
(function index(list) {
  for (const sit of list) for (const side of ['w', 'c']) {
    const walk = (course, root) => { const l = course.later; if (!l) return; LATER[l.id] = { ...l, root }; for (const s2 of ['w', 'c']) if (l[s2]) walk(l[s2], root); };
    walk(sit[side], sit.id);
  }
})(DECK);

// ---------------------------------------------------------------- random
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const mix = (a, b) => (Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35)) >>> 0;

// ---------------------------------------------------------------- a season
export function newSeason(seed, opts = {}) {
  seed = seed >>> 0;
  const r = rng(seed);
  const rest = DECK.map(d => d.id).filter(id => id !== FIRST);
  for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
  const s = {
    v: SAVE_VERSION, seed, day: 1, deck: [FIRST, ...rest.slice(0, DAYS - 1)],
    queue: [], pending: [], log: [], acts: [], blur: 0, blurByDay: [], heart: 0, vil: { ...START },
    items: [], done: false, n: 0, strict: opts.strict !== false,
    blurStep: opts.blurStep ?? BLUR_STEP,
  };
  startDay(s);
  return s;
}

function startDay(s) {
  s.blurByDay[s.day] = s.blur; // the blur the player sees as the day opens
  const due = s.pending.filter(p => p.at === s.day);
  s.pending = s.pending.filter(p => p.at !== s.day);
  s.queue = [...due.map(p => fire(s, p)), { kind: 'day', id: s.deck[s.day - 1], day: s.day, from: null }];
}

// A consequence becomes a card only if its cause is in the log: the decision on day `from`, on situation or ask
// `src`, following side `side`. A forged or orphan consequence throws (strict, the default) or is dropped.
function fire(s, p) {
  const cause = s.log.find(e => e.day === p.from && e.id === p.src && e.pick === p.side);
  if (!cause) {
    if (s.strict) throw new Error(`consequence ${p.id} fired without its cause (day ${p.from}, ${p.src}, ${p.side})`);
    return null;
  }
  return { kind: LATER[p.id].kind, id: p.id, day: s.day, from: p.from, root: LATER[p.id].root };
}

export const card = s => s.done ? null : s.queue[0] ?? null;

// The course object behind a card's side.
export function course(c, side) {
  if (c.kind === 'day') return BY_ID[c.id][side];
  if (c.kind === 'ask') return LATER[c.id][side];
  return null;
}

function apply(s, fx = {}) {
  const v = s.vil;
  v.grain = Math.max(0, v.grain + (fx.g ?? 0));
  v.coins = Math.max(0, v.coins + (fx.c ?? 0));
  v.folk = Math.max(4, v.folk + (fx.f ?? 0));
  v.cheer = Math.max(0, Math.min(9, v.cheer + (fx.ch ?? 0)));
  s.heart = Math.max(-6, Math.min(9, s.heart + (fx.h ?? 0)));
}

function schedule(s, later, from, src, side) {
  if (!later) return;
  const at = from + later.in;
  if (at > DAYS) return; // beyond the season: it never arrives
  s.pending.push({ at, id: later.id, from, src, side });
}

export function choose(s, side) {
  const c = card(s);
  if (!c || c.kind === 'news' || (side !== 'w' && side !== 'c')) return false;
  const co = course(c, side);
  apply(s, co.fx);
  // A divided heart: each turn from one light to the other weighs a little, so a keeper who wavers is never light.
  const prev = decisions(s).at(-1);
  if (prev && prev.pick !== side) s.heart = Math.min(9, s.heart + TURN_WEIGHT);
  s.log.push({ day: s.day, id: c.id, kind: c.kind, pick: side, from: c.from, root: c.root ?? c.id });
  s.acts.push(side);
  s.blur = Math.max(0, Math.min(1, +(s.blur + (side === 'c' ? s.blurStep : -s.blurStep)).toFixed(4)));
  // the garden remembers
  if (c.kind === 'day') {
    if (side === 'w') s.items.push({ kind: 'tree', id: c.id, day: s.day }, { kind: 'person', id: c.id, day: s.day });
    else s.items.push({ kind: 'wall', id: c.id, day: s.day }, { kind: 'orn', id: c.id, orn: co.orn, day: s.day });
  } else {
    const root = c.root, wall = s.items.find(i => i.kind === 'wall' && i.id === root && i.day === c.from);
    const tree = s.items.find(i => i.kind === 'tree' && i.id === root && i.day === c.from);
    if (co.mend && wall) { wall.kind = 'gate'; wall.mended = s.day; }
    else if (side === 'c' && wall) { wall.kind = 'door'; wall.shut = s.day; }
    if (co.bloom && tree) tree.bloom = s.day;
  }
  schedule(s, co.later, s.day, c.id, side);
  next(s);
  return true;
}

export function ack(s) {
  const c = card(s);
  if (!c || c.kind !== 'news') return false;
  apply(s, LATER[c.id].fx);
  s.log.push({ day: s.day, id: c.id, kind: 'news', pick: 'n', from: c.from, root: c.root });
  s.acts.push('n');
  next(s);
  return true;
}

export function act(s, a) { return a === 'n' ? ack(s) : choose(s, a); }

function next(s) {
  s.queue.shift(); s.n++;
  if (s.queue.length) return;
  if (s.day >= DAYS) { s.done = true; s.pending = []; return; }
  s.day++;
  startDay(s);
}

// Which advisor stands at which shoulder. Clear (blur below 1): warm at the right, cool at the left. At full blur
// they look alike and, card by card, may trade places.
export function swapped(s) { return s.blur >= 1 && (mix(s.seed, s.n) & 1) === 1; }
export function sides(s) { return swapped(s) ? { left: 'w', right: 'c' } : { left: 'c', right: 'w' }; }

// How the keeper feels, never a number on screen.
export function heartState(s) {
  const h = s.heart;
  return h <= -5 ? 'light' : h <= 0 ? 'calm' : h <= 4 ? 'uneasy' : 'heavy';
}

// The decisions made (news is not a decision), and how often the keeper turned from one light to the other.
export function decisions(s) { return s.log.filter(e => e.kind !== 'news'); }
export function switches(s) { const d = decisions(s); let n = 0; for (let i = 1; i < d.length; i++) if (d[i].pick !== d[i - 1].pick) n++; return n; }

// The ending garden's composition. Counts only; the page lays it out.
export function garden(s) {
  const count = k => s.items.filter(i => i.kind === k).length;
  return {
    trees: count('tree'), blooms: s.items.filter(i => i.bloom).length, people: count('person'),
    walls: count('wall'), gates: count('gate'), doors: count('door'), ornaments: count('orn'),
    weeds: Math.max(0, switches(s) - 2) * 2, light: heartState(s), items: s.items.map(i => ({ ...i })),
  };
}

// Which garden. orchard and court are the two complete ones: every decision followed one light.
// mended: the keeper turned once from the cool light to the warm one and went back through at least one gate.
// halfwalled: began warm and turned cool. tangle: anything that wavered (four or more turns), or did not settle.
export function ending(s) {
  const d = decisions(s), w = d.filter(e => e.pick === 'w').length, c = d.length - w, sw = switches(s);
  const tail = (() => { let n = 0; for (let i = d.length - 1; i >= 0 && d[i].pick === d.at(-1).pick; i--) n++; return n; })();
  if (c === 0) return 'orchard';
  if (w === 0) return 'court';
  if (sw <= 3 && d.at(-1).pick === 'w' && tail >= 3 && s.items.some(i => i.kind === 'gate')) return 'mended';
  if (sw <= 3 && d.at(-1).pick === 'c' && tail >= 3) return 'halfwalled';
  return 'tangle';
}
export const COMPLETE = ['orchard', 'court'];

// ---------------------------------------------------------------- save
export const toSave = s => ({ v: SAVE_VERSION, seed: s.seed, acts: s.acts.slice() });
export function fromSave(o, opts = {}) {
  if (!o || typeof o !== 'object' || o.v !== SAVE_VERSION || !Number.isFinite(o.seed) || !Array.isArray(o.acts)) return null;
  const s = newSeason(o.seed, opts);
  for (const a of o.acts) { if (s.done || !act(s, a)) return null; }
  return s;
}
