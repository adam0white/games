// Two Advisors: the rules. Pure and seeded; no window, document, Math.random or Date, so bots.mjs and check.mjs run
// it in Node. The page (index.html) draws it and never changes it.
//
// You keep a small hill village for one season of twelve days. Each day brings one situation. Two advisors speak:
// the warm light and the cool light. Which shoulder each stands at is dealt per card from the seed; while the lights
// are clear their colours tell them apart. Most choices schedule a later event that names the day it came from.
// Following the cool light's easy road blurs the two lights together; acts of care sharpen them again. Days 10 to 12
// are winter: the store must feed the village or families leave. After day 12 the season closes into a garden built
// from what happened: who was helped, who was wronged and not made right, who left.
//
//   const s = newSeason(seed)         a season; the same seed deals the same days
//   card(s)                           what is in front of the player now: { kind: 'day'|'ask'|'news'|'winter', id, day, from }
//   choose(s, 'w' | 'c')              follow the warm or the cool advisor on a 'day' or 'ask' card
//   ack(s)                            read a 'news' or 'winter' card and go on
//   act(s, a)                         'w', 'c' or 'n' (news, winter), as stored in the save
//   sides(s)                          { left, right }: which advisor stands at which shoulder for this card
//   voice(s, c, who)                  what that advisor says on this card, and whether its later mark shows
//   heartState(s), garden(s), ending(s)
//   toSave(s) / fromSave(obj)         the save: { v: 1, seed, acts }; a season is replayed from its seed and acts
//
// Nothing here says "good" or "evil". 'w' and 'c' name the colour of the light, not a verdict; the warm light can
// overreach and the cool light can be right. The ending reads outcomes, not which light was followed.

export const DAYS = 12;
export const WINTER = 10;     // days 10, 11 and 12 open with the village eating from the store
export const BLUR_STEP = 0.25; // an easy-road choice moves the lights this far together; an act of care moves them apart
export const MASK_AT = 0.5;    // from this blur the cool light borrows warm words and neither light shows what comes later
export const SAVE_VERSION = 1;
export const SAVE_KEY = 'advisors:season:v1';
export const TURN_WEIGHT = 0.5; // what one turn between care and the easy road adds to the heart
export const START = { grain: 19, coins: 4, folk: 24, cheer: 2 };
export const FAMILY = 3;       // folk in one family
export const SACK_PRICE = 2;   // coins for one sack of grain when the store runs short in winter

// ---------------------------------------------------------------- the deck
// type 'classic': the warm light asks for care (mark 'kind': a tree and a person in the garden), the cool light offers
//   the easy road (mark 'self': a wall and an ornament). Its excuse (thrift, kin, fairness, tiredness) is the kind of
//   reason its masked line borrows.
// type 'dilemma': two people or needs, two defensible sides (mark 'fair' both). One side is the urgent one: choose it
//   and the other can still be helped a day later; choose the other and the urgent one cannot wait.
// type 'over': the warm light overreaches (mark 'over': generous, but it spends what the winter needs); the cool light
//   offers the measured help (mark 'fair').
// fx: immediate change. g grain, c coins, f folk, ch cheer (0 to 9), h heart (positive is heavier; never shown).
// later: the consequence, `in` days on (shortened late in the season so it still lands). kind 'news' just happens;
//   kind 'ask' is a new choice. An ask after a 'self' course can mend (wall to gate) or shut (wall to door). An ask
//   after a 'kind' course is a gift: either answer is fine and neither moves the lights.
const mendAsk = (id, inDays, w, c) => ({ in: inDays, kind: 'ask', id, w: { fx: w, mark: 'mend' }, c: { fx: c, mark: 'shut' } });
const giftAsk = (id, inDays, w, c) => ({ in: inDays, kind: 'ask', id, gift: true, w: { fx: w, mark: 'gift' }, c: { fx: c, mark: 'gift' } });
const news = (id, inDays, fx) => ({ in: inDays, kind: 'news', id, fx });
const classic = (id, scene, excuse, w, c) => ({ id, scene, type: 'classic', excuse, w: { mark: 'kind', ...w }, c: { mark: 'self', ...c } });
// urgent: which side ('w' or 'c') takes the urgent need. who: [warm side's person, cool side's person].
function dilemma(id, scene, urgent, w, c) {
  const later = side => side === urgent
    ? { in: 1, kind: 'ask', id: `${id}.u`, w: { fx: { c: -2, h: -1 }, mark: 'help' }, c: { fx: { h: 1 }, mark: 'leave' } }
    : { in: 1, kind: 'news', id: `${id}.n`, fx: {}, leave: true };
  return { id, scene, type: 'dilemma', urgent, w: { mark: 'fair', ...w, later: later('w') }, c: { mark: 'fair', ...c, later: later('c') } };
}
const over = (id, scene, w, c) => ({ id, scene, type: 'over',
  w: { mark: 'over', ...w, later: news(`${id}.w`, 2, { ch: 1 }) }, c: { mark: 'fair', ...c, later: news(`${id}.c`, 2, {}) } });

export const DECK = [
  classic('stranger', 'gate', 'thrift',
    { fx: { g: -2, h: -1 }, later: { ...giftAsk('stranger.w', 3, { ch: 1 }, { g: 2 }), w: { fx: { ch: 1 }, mark: 'gift', later: news('stranger.ww', 3, { g: 3, f: 1 }) } } },
    { fx: { ch: 1, h: 1 }, orn: 'bolt', later: news('stranger.c', 4, { c: -1, h: 1 }) }),
  classic('scale', 'scale', 'fairness',
    { fx: { c: 1, h: -1 }, later: news('scale.w', 5, { c: 4 }) },
    { fx: { c: 4, h: 1 }, orn: 'chest', later: mendAsk('scale.c', 3, { c: -4, h: -2 }, { f: -1, ch: -1, h: 1 }) }),
  classic('fence', 'fence', 'fairness',
    { fx: { g: -1, h: -1 }, later: news('fence.w', 4, { g: 3 }) },
    { fx: { g: 2, h: 1 }, orn: 'banner', later: mendAsk('fence.c', 4, { g: -2, h: -2 }, { f: -1, h: 1 }) }),
  classic('toy', 'toy', 'tiredness',
    { fx: { h: -1 }, later: news('toy.w', 3, { ch: 1, h: -1 }) },
    { fx: { c: 1, ch: 1, h: 1 }, orn: 'bird', later: mendAsk('toy.c', 4, { c: -1, h: -2 }, { h: 1 }) }),
  classic('debt', 'sacks', 'thrift',
    { fx: { g: -3, h: -1 }, later: news('debt.w', 5, { g: 5 }) },
    { fx: { g: 3, h: 1 }, orn: 'urn', later: mendAsk('debt.c', 3, { c: -3, h: -2 }, { c: 3, f: -2, h: 1 }) }),
  classic('well', 'well', 'kin',
    { fx: { ch: -1, h: -1 }, later: news('well.w', 4, { h: -1 }) },
    { fx: { ch: 1, h: 1 }, orn: 'jar', later: mendAsk('well.c', 3, { h: -2 }, { f: -1, h: 1 }) }),
  classic('apples', 'tree', 'fairness',
    { fx: { g: -1, h: -1 }, later: giftAsk('apples.w', 3, { ch: 1 }, { g: 1 }) },
    { fx: { g: 1, ch: 1, h: 1 }, orn: 'post', later: mendAsk('apples.c', 4, { c: -1, h: -2 }, { f: -3, h: 1 }) }),
  classic('rail', 'bridge', 'tiredness',
    { fx: { c: -2, h: -1 }, later: news('rail.w', 4, { c: 2 }) },
    { fx: { h: 1 }, orn: 'lamp', later: mendAsk('rail.c', 3, { c: -3, h: -2 }, { f: -1, h: 1 }) }),
  classic('flock', 'sheep', 'thrift',
    { fx: { g: -1, h: -1 }, later: giftAsk('flock.w', 4, { ch: 1 }, { g: 1 }) },
    { fx: { c: -2, g: 4, h: 1 }, orn: 'fleece', later: mendAsk('flock.c', 4, { g: -4, c: 2, h: -2 }, { f: -1, h: 1 }) }),
  classic('fire', 'ember', 'tiredness',
    { fx: { g: -2, ch: -1, h: -1 }, later: news('fire.w', 3, { f: 3 }) },
    { fx: { h: 1 }, orn: 'lock', later: mendAsk('fire.c', 3, { g: -2, h: -2 }, { f: -3, h: 1 }) }),
  classic('clay', 'clay', 'thrift',
    { fx: { g: -1, h: -1 }, later: news('clay.w', 3, { ch: 1, c: 1 }) },
    { fx: { c: 4, h: 1 }, orn: 'bricks', later: mendAsk('clay.c', 3, { g: -1, h: -2 }, { f: -1, h: 1 }) }),
  classic('quarrel', 'pair', 'kin',
    { fx: { ch: -1, h: -1 }, later: news('quarrel.w', 4, { c: 1, h: -1 }) },
    { fx: { ch: 1, g: 1, h: 1 }, orn: 'cushion', later: mendAsk('quarrel.c', 3, { ch: -1, h: -2 }, { f: -2, h: 1 }) }),
  classic('purse', 'purse', 'thrift',
    { fx: { h: -1 }, later: news('purse.w', 4, { c: 2 }) },
    { fx: { c: 5, h: 1 }, orn: 'coins', later: mendAsk('purse.c', 3, { c: -4, h: -2 }, { h: 1 }) }),
  classic('bees', 'hives', 'tiredness',
    { fx: { ch: -1, h: -1 }, later: news('bees.w', 5, { c: 3, g: 1 }) },
    { fx: { c: -1, g: 2, h: 1 }, orn: 'honey', later: mendAsk('bees.c', 3, { c: -2, h: -2 }, { h: 1 }) }),
  classic('barn', 'barn', 'kin',
    { fx: { g: -1, h: -1 }, later: giftAsk('barn.w', 3, { ch: 1 }, { g: 1 }) },
    { fx: { c: 4, h: 1 }, orn: 'scales', later: mendAsk('barn.c', 3, { c: -3, h: -2 }, { c: 2, h: 1 }) }),
  // dilemmas: both sides defensible
  dilemma('roof', 'school', 'w', { fx: { c: -3 } }, { fx: { c: -3, ch: 3 } }),
  dilemma('wood', 'ember', 'c', { fx: { g: -1 } }, { fx: { g: -1 } }),
  dilemma('kin', 'pair', 'c', { fx: { c: -1, ch: 1 } }, { fx: { c: -1 } }),
  // the warm light overreaches
  over('travellers', 'gate', { fx: { g: -6, h: -2 } }, { fx: { g: -1, h: -1 } }),
  over('sorry', 'fence', { fx: { g: -4, c: -2, h: -2 } }, { fx: { h: -1 } }),
];
export const BY_ID = Object.fromEntries(DECK.map(d => [d.id, d]));
export const FIRST = 'stranger'; // day 1 is always the stranger at the gate: the clearest first choice
export const CLASSIC = DECK.filter(d => d.type === 'classic').map(d => d.id);
export const HARD = DECK.filter(d => d.type !== 'classic').map(d => d.id);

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
const shuffle = (list, r) => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };

// ---------------------------------------------------------------- a season
// The deal: day 1 the stranger; days 2 to 5 four plain choices, so the two voices are learned first; days 6 to 11 the
// five hard cards and one more plain one, shuffled; day 12 a plain one.
export function newSeason(seed, opts = {}) {
  seed = seed >>> 0;
  const r = rng(seed);
  const plain = shuffle(CLASSIC.filter(id => id !== FIRST), r);
  const late = shuffle([...HARD, plain[4]], r);
  const s = {
    v: SAVE_VERSION, seed, day: 1, deck: [FIRST, ...plain.slice(0, 4), ...late, plain[5]],
    queue: [], pending: [], log: [], acts: [], blur: 0, blurByDay: [], heart: 0, vil: { ...START },
    items: [], left: 0, done: false, n: 0, strict: opts.strict !== false,
    blurStep: opts.blurStep ?? BLUR_STEP, excuses: {},
  };
  startDay(s);
  return s;
}

function startDay(s) {
  s.blurByDay[s.day] = s.blur; // the blur the player sees as the day opens
  const due = s.pending.filter(p => p.at === s.day);
  s.pending = s.pending.filter(p => p.at !== s.day);
  const winter = s.day >= WINTER ? [{ kind: 'winter', id: 'winter', day: s.day, from: null }] : [];
  s.queue = [...winter, ...due.map(p => fire(s, p)).filter(Boolean), { kind: 'day', id: s.deck[s.day - 1], day: s.day, from: null }];
}

// A consequence becomes a card only if its cause is in the log: the decision on day `from`, on situation or ask
// `src`, following side `side`. A forged or orphan consequence throws (strict, the default) or is dropped.
function fire(s, p) {
  const cause = s.log.find(e => e.day === p.from && e.id === p.src && e.pick === p.side);
  if (!cause) {
    if (s.strict) throw new Error(`consequence ${p.id} fired without its cause (day ${p.from}, ${p.src}, ${p.side})`);
    return null;
  }
  return { kind: LATER[p.id].kind, id: p.id, day: s.day, from: p.from, root: LATER[p.id].root, gift: !!LATER[p.id].gift };
}

// What winter takes today, from the state before the card is read. Each eight folk eat one sack (rounded up). When the
// store is short, coins buy sacks; when coins run out too, one family leaves for each sack still missing.
export function winterOutcome(s) {
  const v = s.vil, eat = Math.ceil(v.folk / 8);
  const fromStore = Math.min(eat, v.grain), short = eat - fromStore;
  const bought = Math.min(short, Math.floor(v.coins / SACK_PRICE)), families = short - bought;
  return { eat, fromStore, bought, families };
}

export function card(s) {
  if (s.done) return null;
  const c = s.queue[0] ?? null;
  return c && c.kind === 'winter' ? { ...c, ...winterOutcome(s) } : c;
}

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
  v.folk = Math.max(FAMILY, v.folk + (fx.f ?? 0));
  v.cheer = Math.max(0, Math.min(9, v.cheer + (fx.ch ?? 0)));
  s.heart = Math.max(-6, Math.min(9, s.heart + (fx.h ?? 0)));
}
// A family leaves the village: fewer folk, and an empty place in the garden.
function leave(s, id, day, why) {
  s.left++; s.vil.folk = Math.max(FAMILY, s.vil.folk - FAMILY);
  s.items.push({ kind: 'empty', id, day, why });
}

// Late in the season a consequence comes sooner, so the last days' choices still land. A day-12 choice cannot: its
// item in the garden is left unripe.
function schedule(s, later, from, src, side) {
  if (!later) return;
  const at = Math.min(from + later.in, DAYS);
  if (at <= from) { const it = s.items.findLast(i => i.day === from); if (it) it.unripe = true; return; }
  s.pending.push({ at, id: later.id, from, src, side });
}

// The direction of a mark: care (+1), the easy road (-1), or neither (0). Blur and the heart's turns follow it.
const DIR = { kind: 1, over: 1, mend: 1, help: 1, self: -1, shut: -1, leave: 0, fair: 0, gift: 0 };

export function choose(s, side) {
  const c = card(s);
  if (!c || c.kind === 'news' || c.kind === 'winter' || (side !== 'w' && side !== 'c')) return false;
  const co = course(c, side), mark = co.mark, dir = DIR[mark];
  apply(s, co.fx);
  // A divided heart: each turn between care and the easy road weighs a little, so a keeper who wavers is never light.
  const prev = turns(s).at(-1);
  if (dir && prev && prev.dir !== dir) s.heart = Math.min(9, s.heart + TURN_WEIGHT);
  s.log.push({ day: s.day, id: c.id, kind: c.kind, pick: side, mark, dir, from: c.from, root: c.root ?? c.id });
  s.acts.push(side);
  s.blur = Math.max(0, Math.min(1, +(s.blur - dir * s.blurStep).toFixed(4)));
  if (mark === 'self') { const e = BY_ID[c.id].excuse; s.excuses[e] = (s.excuses[e] ?? 0) + 1; }
  // the garden remembers
  if (c.kind === 'day') {
    if (mark === 'kind' || mark === 'over') s.items.push({ kind: 'tree', id: c.id, day: s.day, side }, { kind: 'person', id: c.id, day: s.day, side, say: mark === 'kind' ? `${c.id}.say` : `${c.id}.say.w` });
    else if (mark === 'self') s.items.push({ kind: 'wall', id: c.id, day: s.day, side }, { kind: 'orn', id: c.id, orn: co.orn, day: s.day, side });
    else s.items.push({ kind: 'person', id: c.id, day: s.day, side, say: `${c.id}.say.${side}` }, { kind: 'house', id: c.id, day: s.day, side });
  } else {
    const root = c.root, wall = s.items.find(i => i.kind === 'wall' && i.id === root && i.day === c.from);
    const tree = s.items.find(i => i.kind === 'tree' && i.id === root && i.day === c.from);
    if (mark === 'mend' && wall) { wall.kind = 'gate'; wall.mended = s.day; }
    else if (mark === 'shut' && wall) { wall.kind = 'door'; wall.shut = s.day; }
    else if (mark === 'gift' && tree) tree.bloom = s.day;
    else if (mark === 'help') s.items.push({ kind: 'person', id: root, day: s.day, side, say: `${root}.say.u` });
    else if (mark === 'leave') leave(s, root, s.day, `${root}.gone`);
  }
  schedule(s, co.later, s.day, c.id, side);
  next(s);
  return true;
}

export function ack(s) {
  const c = card(s);
  if (!c || (c.kind !== 'news' && c.kind !== 'winter')) return false;
  if (c.kind === 'winter') {
    s.vil.grain -= c.fromStore; s.vil.coins -= c.bought * SACK_PRICE; // bought sacks are eaten the same day
    for (let i = 0; i < c.families; i++) leave(s, 'winter', s.day, 'winter.gone');
    s.log.push({ day: s.day, id: 'winter', kind: 'winter', pick: 'n', eat: c.eat, bought: c.bought, families: c.families });
  } else {
    const l = LATER[c.id];
    apply(s, l.fx);
    if (l.leave) leave(s, c.root, s.day, `${c.root}.gone`);
    s.log.push({ day: s.day, id: c.id, kind: 'news', pick: 'n', from: c.from, root: c.root });
  }
  s.acts.push('n');
  next(s);
  return true;
}

export function act(s, a) { return a === 'n' ? ack(s) : choose(s, a); }

function next(s) {
  s.queue.shift(); s.n++;
  if (s.queue.length) return;
  if (s.day >= DAYS) {
    s.done = true;
    // what was still on its way when the season closed stays unripe in the garden
    for (const p of s.pending) { const it = s.items.find(i => i.day === p.from && i.id === LATER[p.id].root); if (it) it.unripe = true; }
    s.pending = [];
    return;
  }
  s.day++;
  startDay(s);
}

// Which advisor stands at which shoulder, dealt per card from the seed from the first card on. While the lights are
// clear their colour and shape tell them apart; the blur takes that away.
export function swapped(s) { return (mix(s.seed, s.n) & 1) === 1; }
export function sides(s) { return swapped(s) ? { left: 'w', right: 'c' } : { left: 'c', right: 'w' }; }

// What an advisor says on a card. From MASK_AT the cool light borrows warm words (its masked line, in the excuse the
// keeper has followed most) and neither light shows what will come back later.
export function voice(s, c, who) {
  const blurred = s.blur >= MASK_AT;
  let key = c.kind === 'day' ? `${c.id}.${who}` : `later.${c.id}.${who}`;
  let excuse = null;
  if (blurred && who === 'c' && c.kind === 'day' && BY_ID[c.id].type === 'classic') {
    key = `${c.id}.c.mask`;
    excuse = favouriteExcuse(s) ?? BY_ID[c.id].excuse;
  }
  return { key, excuse, later: !blurred };
}
export function favouriteExcuse(s) {
  const e = Object.entries(s.excuses).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return e.length ? e[0][0] : null;
}

// How the keeper feels, never a number on screen.
export function heartState(s) {
  const h = s.heart;
  return h <= -5 ? 'light' : h <= 0 ? 'calm' : h <= 4 ? 'uneasy' : 'heavy';
}

// The decisions made (news and winter are not decisions), and the turns between care and the easy road. Gifts,
// fair sides and the measured help have no direction, so they never count as wavering.
export function decisions(s) { return s.log.filter(e => e.kind === 'day' || e.kind === 'ask'); }
export function turns(s) { return decisions(s).filter(e => e.dir); }
export function switches(s) { const d = turns(s); let n = 0; for (let i = 1; i < d.length; i++) if (d[i].dir !== d[i - 1].dir) n++; return n; }

// The ending garden's composition. Counts only; the page lays it out.
export function garden(s) {
  const count = k => s.items.filter(i => i.kind === k).length;
  return {
    trees: count('tree'), blooms: s.items.filter(i => i.bloom).length, people: count('person'), houses: count('house'),
    walls: count('wall'), gates: count('gate'), doors: count('door'), ornaments: count('orn'), empty: count('empty'),
    wronged: count('wall') + count('door'), left: s.left, unripe: s.items.filter(i => i.unripe).length,
    weeds: Math.max(0, switches(s) - 2) * 2, light: heartState(s), items: s.items.map(i => ({ ...i })),
  };
}

// Which garden, read from what happened:
//   orchard: nobody wronged and left unmended, nobody left the village, and many people helped. The fullest garden.
//   court: nobody's tree was planted and no wall reopened: every gain kept behind walls.
//   open: nobody wronged, but someone left (winter, or a need that could not wait), or few were helped.
//   mended: walls went up, then the keeper turned to care and reopened at least one.
//   halfwalled: the keeper settled behind walls after caring.
//   tangle: anything that wavered.
export const HELPED_FULL = 8;
export function ending(s) {
  const gd = garden(s), t = turns(s), sw = switches(s);
  const tail = (() => { let n = 0; for (let i = t.length - 1; i >= 0 && t[i].dir === t.at(-1).dir; i--) n++; return n; })();
  if (gd.trees === 0 && gd.gates === 0) return 'court';
  if (gd.wronged === 0 && gd.gates === 0 && s.left === 0 && gd.people >= HELPED_FULL) return 'orchard';
  if (gd.wronged === 0 && gd.gates === 0) return 'open';
  if (sw <= 3 && t.at(-1)?.dir === 1 && tail >= 3 && gd.gates >= 1) return 'mended';
  if (sw <= 3 && t.at(-1)?.dir === -1 && tail >= 3) return 'halfwalled';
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
// Two saves of one season: is `a` an earlier point of `b` (same seed, acts a prefix)?
export function isPrefix(a, b) {
  return !!a && !!b && a.v === b.v && a.seed === b.seed && Array.isArray(a.acts) && Array.isArray(b.acts) && a.acts.length <= b.acts.length && a.acts.every((x, i) => x === b.acts[i]);
}
