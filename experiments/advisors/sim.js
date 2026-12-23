// Two Advisors: the rules. Pure and seeded; no window, document, Math.random or Date, so bots.mjs and check.mjs run
// it in Node. The page (index.html) draws it and never changes it.
//
// You keep a small hill village through the seasons. Each day brings one situation. Two advisors speak: the sun (the
// warm light, 'w') and the moon (the cool light, 'c'). While the lights are clear the moon stands at the left shoulder
// and the sun at the right; once they blur together, which shoulder each takes is dealt per card from the seed, and
// the page shows them changing places. Most choices schedule a later event that names the day it came from. Following
// the moon's easy road blurs the two lights together; acts of care sharpen them again. The last three days of a
// season are winter: the store must feed the village or families leave. Then the season closes into a garden built
// from what happened: who was helped, who was wronged and not made right, who left.
//
//   const s = newSeason(seed)         a season; the same seed deals the same days
//   card(s)                           what is in front of the player: { kind: 'day'|'ask'|'return'|'news'|'winter'|'story', id, day, from }
//   options(s)                        for a decision card: { w, c, t? }: can each course be taken, and what it lacks
//   choose(s, 'w' | 'c' | 't')        follow the sun, the moon, or the rare third course ('t': wait, or someone's idea)
//   ack(s)                            read a single-option card (news, winter, the story's telling) and go on
//   act(s, a)                         'w', 'c', 't' or 'n', as stored in the save
//   sides(s)                          { left, right }: which advisor stands at which shoulder for this card
//   voice(s, c, who), laterMark(co)   what an advisor says, and the honest mark of what its course brings later
//   preview(s, side)                  the exact change a course makes today, from the same transition choose() runs
//   forecast(s), aim(s)               winter ahead, news already certain, and this season's aim
//   newSeason(seed, { dawnFrom })     the first season whose dawn aim asks only for what is dealt (see aim())
//   heartState(s), garden(s), ending(s), yearEnding(s), closing(s)
//   nextSeason(s)                     the next season of the same village, once `s` is done (up to SEASONS)
//   toSave(s) / fromSave(obj)         { v: 3, seasons: [{ seed, acts, r }, ...] }; replayed season by season
//
// Rules versions. Every season records the rules it was played under (`r`). Seasons from round-1 and round-2 saves
// (v1, v2) replay under rules 2: twelve days, forgiving costs, the old deal. Every new season uses rules 3: sixteen
// days, costs that must be paid, a deal of two or three hard cards, news read before the winter meal, one family
// leaving for every two sacks missing. Storage keys and formats never change: the v1 and v2 keys stay where they are
// and are read once; v3 is a new key.
//
// Nothing here says "good" or "evil". 'w' and 'c' name the light, not a verdict; the sun can overreach and the moon
// can be right. The ending reads outcomes, not which light was followed.

export const RULES = {
  2: { r: 2, days: 12, winter: 10, late: 9, payable: false, sacksPerFamily: 1, newsFirst: false, coins: 4 },
  3: { r: 3, days: 16, winter: 14, late: 13, payable: true, sacksPerFamily: 2, newsFirst: true, coins: 6 },
};
export const RULES_NOW = 3;
export const rules = s => RULES[s?.r ?? RULES_NOW];
export const DAYS = RULES[RULES_NOW].days;     // days in a season now; daysOf(s) for a season in hand
export const WINTER = RULES[RULES_NOW].winter; // from this day each morning the village eats from the store
export const daysOf = s => rules(s).days;
export const winterOf = s => rules(s).winter;
export const BLUR_STEP = 0.25; // an easy-road choice moves the lights this far together; an act of care moves them apart
export const MASK_AT = 0.5;    // from this blur the moon borrows warm words, neither light shows what comes later, and the shoulders are dealt
export const SAVE_VERSION = 3;
export const SAVE_KEY = 'advisors:season:v3';
export const OLD_KEYS = ['advisors:season:v2', 'advisors:season:v1']; // read once for migration, never written or removed
export const LEGACY_KEY = 'advisors:season:v1';
export const YEAR = 4;         // seasons in a year: spring, summer, autumn, winter
export const YEARS = 2;        // a village lives two years; the second continues the first
export const SEASONS = YEAR * YEARS;
export const SEASON_NAMES = ['spring', 'summer', 'autumn', 'winter'];
export const seasonName = s => SEASON_NAMES[(s.season - 1) % YEAR];
export const yearOf = s => Math.ceil(s.season / YEAR);
// A new season's harvest adds to what the store kept: more hands bring in more (8, and 4 for each eight folk).
export const harvest = folk => 8 + 4 * Math.ceil(folk / 8);
export const HEART_MAX = 40; // the heart runs -40 (light) to 40 (heavy), wide enough that no season reaches the end before its last day
export const LATE_WEIGHT = 1.5; // from rules(s).late, each turn of the heart weighs one step more
export const LATE_FROM = RULES[RULES_NOW].late;
export const TURN_WEIGHT = 0.5; // what one turn between care and the easy road adds to the heart
export const START = { grain: 19, coins: 4, folk: 24, cheer: 2 };
export const FAMILY = 3;       // folk in one family
export const SACK_PRICE = 2;   // coins for one sack of grain when the store runs short in winter

// ---------------------------------------------------------------- the deck
// type 'classic': the sun asks for care (mark 'kind': a tree and a person in the garden), the moon offers the easy
//   road (mark 'self': a wall and an ornament). Its excuse (thrift, kin, fairness, tiredness) is the kind of reason
//   its masked line borrows.
// type 'dilemma': two people or needs, two defensible sides (mark 'fair' both). One side is the urgent one: choose it
//   and the other can still be helped a day later; choose the other and the urgent one cannot wait.
// type 'over': the sun overreaches (mark 'over': generous, but it spends what the winter needs); the moon offers the
//   measured help (mark 'fair').
// type 'better': both lights give; they differ in timing and in who benefits. `better` names the side that helps
//   most. Both plant a tree; only the better side counts towards the dawn.
// fx: immediate change. g grain, c coins, f folk, ch cheer (0 to 9), h heart (positive is heavier; never shown).
//   Under rules 3 a course whose grain or coins the village lacks cannot be chosen.
// later: the consequence, `in` days on (shortened late in the season so it still lands). kind 'news' just happens;
//   kind 'ask' is a new choice. An ask after a 'self' course can mend (wall to gate) or shut (wall to door). An ask
//   after a 'kind' course is a gift: either answer is fine and neither moves the lights.
//   leave: true on a course or news: one family leaves (depart()).
const mendAsk = (id, inDays, w, c) => ({ in: inDays, kind: 'ask', id, w: { fx: w, mark: 'mend' }, c: { fx: c, mark: 'shut' } });
const giftAsk = (id, inDays, w, c) => ({ in: inDays, kind: 'ask', id, gift: true, w: { fx: w, mark: 'gift' }, c: { fx: c, mark: 'gift' } });
const news = (id, inDays, fx, more = {}) => ({ in: inDays, kind: 'news', id, fx, ...more });
const classic = (id, scene, excuse, w, c) => ({ id, scene, type: 'classic', excuse, w: { mark: 'kind', ...w }, c: { mark: 'self', ...c } });
function dilemma(id, scene, urgent, w, c) {
  const later = side => side === urgent
    ? { in: 1, kind: 'ask', id: `${id}.u`, w: { fx: { c: -2, h: -1 }, mark: 'help' }, c: { fx: { h: 1 }, mark: 'leave' } }
    : { in: 1, kind: 'news', id: `${id}.n`, fx: {}, leave: true };
  return { id, scene, type: 'dilemma', urgent, w: { mark: 'fair', ...w, later: later('w') }, c: { mark: 'fair', ...c, later: later('c') } };
}
// Overreach is generous and empties the seed store: no step towards care, a small weight on the heart, and with no
// seed left a family goes down the valley to find work.
const over = (id, scene, w, c) => ({ id, scene, type: 'over',
  w: { mark: 'over', ...w, later: news(`${id}.w`, 2, {}, { leave: true }) }, c: { mark: 'fair', ...c, later: news(`${id}.c`, 2, {}) } });
const better = (id, scene, best, w, c) => ({ id, scene, type: 'better', better: best, w: { mark: 'kind', ...w }, c: { mark: 'kind', ...c } });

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
  // forgiving the widow's debt costs nothing today: the three sacks were never in the store
  classic('debt', 'sacks', 'thrift',
    { fx: { h: -1 }, later: news('debt.w', 5, { g: 5 }) },
    { fx: { g: 3, h: 1 }, orn: 'urn', later: mendAsk('debt.c', 3, { c: -3, h: -2 }, { c: 3, f: -2, h: 1 }) }),
  classic('well', 'well', 'kin',
    { fx: { ch: -1, h: -1 }, later: news('well.w', 4, { h: -1 }) },
    { fx: { ch: 1, h: 1 }, orn: 'jar', later: mendAsk('well.c', 3, { h: -2 }, { f: -1, h: 1 }) }),
  classic('apples', 'tree', 'fairness',
    { fx: { g: -1, h: -1 }, later: giftAsk('apples.w', 3, { ch: 1 }, { g: 1 }) },
    { fx: { g: 1, ch: 1, h: 1 }, orn: 'post', later: { ...mendAsk('apples.c', 4, { c: -1, h: -2 }, { h: 1 }), c: { fx: { h: 1 }, mark: 'shut', leave: true } } }),
  classic('rail', 'bridge', 'tiredness',
    { fx: { c: -2, h: -1 }, later: news('rail.w', 4, { c: 2 }) },
    { fx: { h: 1 }, orn: 'lamp', later: mendAsk('rail.c', 3, { c: -3, h: -2 }, { f: -1, h: 1 }) }),
  classic('flock', 'sheep', 'thrift',
    { fx: { g: -1, h: -1 }, later: giftAsk('flock.w', 4, { ch: 1 }, { g: 1 }) },
    { fx: { c: -2, g: 4, h: 1 }, orn: 'fleece', later: mendAsk('flock.c', 4, { g: -4, c: 2, h: -2 }, { f: -1, h: 1 }) }),
  classic('fire', 'ember', 'tiredness',
    { fx: { g: -2, ch: -1, h: -1 }, later: news('fire.w', 3, { f: 3 }) },
    { fx: { h: 1 }, orn: 'lock', later: { ...mendAsk('fire.c', 3, { g: -2, h: -2 }, { h: 1 }), c: { fx: { h: 1 }, mark: 'shut', leave: true } } }),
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
  dilemma('roof', 'school', 'w', { fx: { c: -2 } }, { fx: { c: -2, ch: 3 } }),
  dilemma('wood', 'ember', 'c', { fx: { g: -1 } }, { fx: { g: -1 } }),
  dilemma('kin', 'pair', 'c', { fx: { c: -1, ch: 1 } }, { fx: { c: -1 } }),
  // the sun overreaches
  over('travellers', 'gate', { fx: { g: -6, h: 1 } }, { fx: { g: -1, h: -1 } }),
  over('sorry', 'fence', { fx: { g: -4, c: -2, h: 1 } }, { fx: { h: -1 } }),
  // good and better: both lights give (rules 3 deals these)
  better('fallow', 'sacks', 'c', { fx: { g: -1, h: -1 }, later: news('fallow.w', 4, { ch: 1 }) }, { fx: { h: -1 }, later: news('fallow.c', 4, { g: 3 }) }),
  better('beams', 'ember', 'w', { fx: { ch: -1, h: -1 }, later: news('beams.w', 4, { f: 3 }) }, { fx: { c: -2, h: -1 }, later: news('beams.c', 3, { ch: 1 }) }),
];
export const BY_ID = Object.fromEntries(DECK.map(d => [d.id, d]));
export const FIRST = 'stranger'; // day 1 is always the stranger at the gate: the clearest first choice
export const CLASSIC = DECK.filter(d => d.type === 'classic').map(d => d.id);
export const HARD_OLD = ['roof', 'wood', 'kin', 'travellers', 'sorry']; // rules 2 deals all five every season
export const BETTER = DECK.filter(d => d.type === 'better').map(d => d.id);
export const HARD = [...HARD_OLD, ...BETTER];
// Rules 2 keeps the round-2 costs, so old saves replay as they were played.
const LEGACY_FX = { 'roof.w': { c: -3 }, 'roof.c': { c: -3, ch: 3 }, 'debt.w': { g: -3, h: -1 }, 'travellers.w': { g: -6, h: -2 }, 'sorry.w': { g: -4, c: -2, h: -2 } };
const LEGACY_NEWS = { 'travellers.w': { ch: 1 }, 'sorry.w': { ch: 1 } }; // and no family leaves
const LEGACY_STAY = new Set(['travellers.w', 'sorry.w']);

// Every consequence by id, with the situation it belongs to.
export const LATER = {};
(function index(list) {
  for (const sit of list) for (const side of ['w', 'c']) {
    const walk = (course, root) => { const l = course.later; if (!l) return; LATER[l.id] = { ...l, root }; for (const s2 of ['w', 'c']) if (l[s2]) walk(l[s2], root); };
    walk(sit[side], sit.id);
  }
})(DECK);

// The third course, used sparingly. 'wait': neither side can be paid, so the keeper waits; on a dilemma the urgent
// need cannot wait and that family leaves. 'idea': on the two dilemmas, someone the keeper helped earlier offers a
// way to meet both needs. Until such a person is in the garden the idea shows, locked.
export const IDEAS = { wood: ['stranger'], kin: ['rail', 'purse'] };
const THIRD = { wait: { fx: { ch: -1 }, mark: 'wait' }, idea: { fx: { h: -1 }, mark: 'idea' } };

// ---------------------------------------------------------------- people who come back
// People can come back in a later season, changed by what the keeper did. 'kind' if they were helped (or their wall
// was mended), 'hurt' if their wall or door still stands. kind: the sun offers more care (a second tree, and the
// person among the trees), the moon offers to use the bond (a wall). hurt: mend the old wall into a gate, or shut it
// into a door. Two more kinds of return: a family who left may come back ('home'), and an old wall whose person does
// not come back can still be mended ('wall').
export const RETURNERS = ['stranger', 'apples', 'toy', 'fire', 'debt', 'flock'];
export const RETURNERS_NOW = ['stranger', 'apples', 'bees', 'toy', 'fire', 'debt', 'flock'];
const RET_FX = {
  stranger: { kw: { g: -2, h: -1 }, kc: { g: 3, h: 1 }, orn: 'bolt' },
  apples: { kw: { g: -1, h: -1 }, kc: { g: 2, h: 1 }, orn: 'post' },
  bees: { kw: { c: -1, h: -1 }, kc: { c: 2, h: 1 }, orn: 'honey' },
  toy: { kw: { c: -2, h: -1 }, kc: { c: 3, h: 1 }, orn: 'bird' },
  fire: { kw: { g: -1, h: -1 }, kc: { c: 3, h: 1 }, orn: 'lock' },
  debt: { kw: { ch: -1, h: -1 }, kc: { c: 3, h: 1 }, orn: 'fleece' },
  flock: { kw: { ch: -1, h: -1 }, kc: { c: 2, h: 1 }, orn: 'fleece' },
};
export function returnCourse(c, side) {
  if (c.id === 'ret.home') return side === 'w' ? { fx: { g: -3 }, mark: 'help' } : { fx: {}, mark: 'leave' };
  if (c.id === 'ret.wall' || c.variant === 'hurt') return side === 'w' ? { fx: { c: -2, h: -2 }, mark: 'mend' } : { fx: { h: 1 }, mark: 'shut' };
  const f = RET_FX[c.root];
  return side === 'w' ? { fx: f.kw, mark: 'kind' } : { fx: f.kc, mark: 'self', orn: f.orn };
}

// ---------------------------------------------------------------- random
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const mix = (a, b) => (Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35)) >>> 0;
const shuffle = (list, r) => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };

// ---------------------------------------------------------------- a season
export function newSeason(seed, opts = {}) {
  seed = seed >>> 0;
  const r = opts.r ?? RULES_NOW;
  const s = {
    v: SAVE_VERSION, r, seed, season: 1, day: 1, deck: deal(seed, 1, {}, r),
    queue: [], pending: [], carry: [], log: [], acts: [], blur: 0, blurByDay: [], heartByDay: [], heart: 0, vil: { ...START, coins: RULES[r].coins },
    items: [], left: 0, done: false, n: 0, strict: opts.strict !== false, lenient: !!opts.lenient,
    blurStep: opts.blurStep ?? BLUR_STEP, dawnFrom: opts.dawnFrom ?? 1, excuses: {}, dawn: 0, dawnSeason: 0,
    chain: [], history: [], endings: [], past: [], returned: [], returns: {},
  };
  startDay(s);
  return s;
}
// Rules 2 deals as rounds 1 and 2 did, so their saves replay: the stranger, four plain days, the five hard cards and
// one plain one shuffled, a plain last day. Rules 3, sixteen days: day 1 the stranger (season 1) or a plain card,
// days 2 to 5 plain, days 6 to 15 two or three hard cards (one good-or-better card, the least seen first) among
// plain ones, day 16 plain. Plain cards this village has seen least come first.
function deal(seed, season, seen, r = RULES_NOW) {
  const rand = rng(seed);
  const plain = shuffle(CLASSIC.filter(id => id !== FIRST), rand);
  if (r === 2) {
    if (season === 1) { const late = shuffle([...HARD_OLD, plain[4]], rand); return [FIRST, ...plain.slice(0, 4), ...late, plain[5]]; }
    plain.sort((a, b) => (seen[a] > 0) - (seen[b] > 0));
    const late = shuffle([...HARD_OLD, plain[5]], rand);
    return [...plain.slice(0, 5), ...late, plain[6]];
  }
  const least = (a, b) => (seen[a] ?? 0) - (seen[b] ?? 0); // stable: each group keeps its shuffled order
  plain.sort(least);
  // at least one card where following the sun blindly costs a family (an overreach, or a dilemma whose urgent need
  // the moon names), so neither light is always right
  const trap = id => BY_ID[id].type === 'over' || BY_ID[id].urgent === 'c';
  const hard = shuffle([...HARD_OLD], rand).sort(least), good = shuffle([...BETTER], rand).sort(least);
  if (!trap(hard[0])) { const t = hard.findIndex(trap); hard.unshift(...hard.splice(t, 1)); }
  const k = season === 1 ? 3 : 2 + (rand() < 0.5 ? 1 : 0);
  const picked = [...hard.slice(0, k - 1), good[0]];
  const head = season === 1 ? [FIRST, ...plain.slice(0, 4)] : plain.slice(0, 5);
  const used = season === 1 ? 4 : 5, fill = 10 - picked.length;
  const late = shuffle([...picked, ...plain.slice(used, used + fill)], rand);
  // the trap comes by day 10, so the family it costs leaves within this season
  const t = late.findIndex(trap), to = Math.floor(rand() * 5);
  if (t > 4) [late[t], late[to]] = [late[to], late[t]];
  return [...head, ...late, plain[used + fill]];
}

// A lively or a rich village draws newcomers between seasons: one family for a loud village (cheer 5 or more), and one
// for every 6 coins in the purse, up to three. They are new faces, not the families who left.
export const newcomers = v => (v.cheer >= 5 ? 1 : 0) + Math.min(3, Math.floor(v.coins / 6));
// The next season of the same village. What carries: the garden, the store (plus a new harvest), the coins, the folk,
// the lights' blur, a quarter of the heart, the dawn, the people who already came back, and any consequence still on
// its way. What resets: the day, the deck, this season's own counts for its ending.
export function nextSeason(prev, seed, opts = {}) {
  if (!prev?.done || prev.season >= SEASONS) return null;
  seed = (seed ?? mix(prev.seed, prev.season)) >>> 0;
  const r = opts.r ?? RULES_NOW;
  const past = [...prev.past, ...prev.items].map(i => ({ ...i }));
  const seen = {};
  for (const e of [...prev.history, prev.log].flat()) if (e.kind === 'day') seen[e.id] = (seen[e.id] ?? 0) + 1;
  const s = {
    v: SAVE_VERSION, r, seed, season: prev.season + 1, day: 1, deck: deal(seed, prev.season + 1, seen, r),
    queue: [], pending: prev.carry.map(p => ({ ...p, at: Math.max(1, Math.min(3, p.at - daysOf(prev))) })), carry: [],
    log: [], acts: [], blur: prev.blur, blurByDay: [], heartByDay: [], heart: Math.max(-3, Math.min(3, Math.round(prev.heart / 4))),
    vil: { grain: prev.vil.grain + harvest(prev.vil.folk), coins: prev.vil.coins, folk: prev.vil.folk + FAMILY * newcomers(prev.vil), cheer: Math.max(START.cheer, prev.vil.cheer - 2) },
    items: [], left: 0, done: false, n: 0, strict: opts.strict ?? prev.strict, lenient: opts.lenient ?? prev.lenient, blurStep: opts.blurStep ?? prev.blurStep, dawnFrom: opts.dawnFrom ?? prev.dawnFrom ?? 1,
    excuses: { ...prev.excuses }, dawn: prev.dawn, dawnSeason: 0, chain: [...prev.chain, { seed: prev.seed, acts: prev.acts.slice(), r: prev.r }],
    history: [...prev.history, prev.log], endings: [...prev.endings, ending(prev)], past, returned: prev.returned.slice(), returns: {},
  };
  s.returns = planReturns(s);
  startDay(s);
  return s;
}

// Who comes back this season, and on which morning. Rules 2: day 1 the person most worth meeting again (the stranger
// first, then the boy from the apple tree, then whoever was met earliest), day 3 the next, day 6 a family who left or
// an old wall. Rules 3 adds an eleventh-day visit and the beekeeper, who keeps the third morning of an autumn.
const RETURN_DAYS = { 2: [1, 3, 6], 3: [1, 3, 7, 11] };
function planReturns(s) {
  const at = it => it.season * 100 + it.day;
  const who = s.r === 2 ? RETURNERS : RETURNERS_NOW;
  const chars = who.filter(id => !s.returned.includes(id))
    .map(id => s.past.filter(i => i.id === id && !i.ret && ['tree', 'person', 'wall', 'gate', 'door'].includes(i.kind)).sort((a, b) => at(a) - at(b))[0])
    .filter(Boolean).sort((a, b) => (b.id === 'stranger') - (a.id === 'stranger') || (b.id === 'apples') - (a.id === 'apples') || at(a) - at(b))
    .map(i => ({ id: `ret.${i.id}`, root: i.id, from: i.day, fromSeason: i.season }));
  const home = s.past.filter(i => i.kind === 'empty').sort((a, b) => at(a) - at(b)).slice(0, 1).map(i => ({ id: 'ret.home', root: i.id, from: i.day, fromSeason: i.season }));
  const walls = s.past.filter(i => (i.kind === 'wall' || i.kind === 'door') && !chars.some(c => c.root === i.id)).sort((a, b) => at(a) - at(b)).slice(0, 1)
    .map(i => ({ id: 'ret.wall', root: i.id, from: i.day, fromSeason: i.season, ...(i.ret ? { ret: true } : {}) }));
  let order;
  if (s.r === 2) order = [chars[0], chars[1] ?? home[0] ?? walls[0], home[0] ?? walls[0] ?? chars[2]];
  else {
    const bees = seasonName(s) === 'autumn' ? chars.find(c => c.root === 'bees') : null, rest = chars.filter(c => c !== bees);
    order = bees
      ? [rest[0], bees, home[0] ?? walls[0] ?? rest[1], rest[1] ?? rest[2]]
      : [chars[0], chars[1] ?? home[0] ?? walls[0], home[0] ?? walls[0] ?? chars[2], chars[2] ?? chars[3]];
  }
  const out = {}, used = new Set();
  RETURN_DAYS[s.r].forEach((d, k) => { const r = order[k]; if (r && !used.has(r)) { used.add(r); out[d] = r; } });
  return out;
}
// The thing in the garden a return is about, as it stands now.
function pastItem(s, c) {
  // a wall a returning person left is its own thing, apart from the ordinary wall of the same name and morning
  const pool = s.past.filter(i => i.season === c.fromSeason && i.day === c.from && i.id === c.root && !!i.ret === !!c.ret);
  if (c.id === 'ret.home') return pool.find(i => i.kind === 'empty');
  if (c.id === 'ret.wall') return pool.find(i => i.kind === 'wall' || i.kind === 'door') ?? pool.find(i => i.kind === 'gate');
  return pool.find(i => ['wall', 'door'].includes(i.kind)) ?? pool.find(i => ['tree', 'gate', 'person'].includes(i.kind));
}

function startDay(s) {
  const R = rules(s);
  s.blurByDay[s.day] = s.blur; // the blur the player sees as the day opens
  s.heartByDay[s.day] = s.heart; // and the heart
  const due = s.pending.filter(p => p.at === s.day);
  s.pending = s.pending.filter(p => p.at !== s.day);
  const winter = s.day >= R.winter ? [{ kind: 'winter', id: 'winter', day: s.day, from: null }] : [];
  const fired = due.map(p => fire(s, p)).filter(Boolean);
  const r = s.returns[s.day], back = r ? [{ kind: 'return', ...r, day: s.day }] : [];
  const story = R.r === 3 && s.day === R.days && s.season % YEAR === 0 ? [{ kind: 'story', id: s.season === SEASONS ? 'lamp' : 'tell', day: s.day, from: null }] : [];
  const today = { kind: 'day', id: s.deck[s.day - 1], day: s.day, from: null };
  s.queue = R.newsFirst ? [...fired, ...winter, ...back, today, ...story] : [...winter, ...fired, ...back, today, ...story];
  settleHead(s);
}
// A return is resolved when it reaches the front of the queue, not when the morning is planned: a consequence read
// first may already have mended the wall or brought the family home. Such a visit does not come; a person's words
// follow their thing as it stands now; a wall visit carries that wall's own description.
function settleHead(s) {
  while (s.queue[0]?.kind === 'return') {
    const c = s.queue[0], it = pastItem(s, c);
    const settled = !it || (c.id === 'ret.wall' && !['wall', 'door'].includes(it.kind)) || (c.id === 'ret.home' && it.kind !== 'empty');
    if (!settled) {
      if (RETURNERS_NOW.includes(c.root) && c.id !== 'ret.home' && c.id !== 'ret.wall') c.variant = ['wall', 'door'].includes(it.kind) ? 'hurt' : 'kind';
      if (c.id === 'ret.wall') c.text = it.text ?? `${c.root}.wall`;
      return;
    }
    s.queue.shift();
  }
}

// A consequence becomes a card only if its cause is in the log: the decision on day `from`, on situation or ask
// `src`, following side `side`. A forged or orphan consequence throws (strict, the default) or is dropped.
function fire(s, p) {
  const log = p.fromSeason && p.fromSeason !== s.season ? s.history[p.fromSeason - 1] ?? [] : s.log;
  const cause = log.find(e => e.day === p.from && e.id === p.src && e.pick === p.side);
  if (!cause) {
    if (s.strict) throw new Error(`consequence ${p.id} fired without its cause (day ${p.from}, ${p.src}, ${p.side})`);
    return null;
  }
  const c = { kind: LATER[p.id].kind, id: p.id, day: s.day, from: p.from, root: LATER[p.id].root, gift: !!LATER[p.id].gift, src: p.src, side: p.side };
  if (p.fromSeason && p.fromSeason !== s.season) c.fromSeason = p.fromSeason;
  return c;
}

// The families that can still leave: the keeper's own household never does.
const canLeave = v => Math.max(0, Math.floor((v.folk - FAMILY) / FAMILY));
// What winter takes today, from the state before the card is read. Each eight folk eat one sack (rounded up). When the
// store is short, coins buy sacks. Sacks still missing: under rules 3 one family leaves for every two, and a sack no
// family's leaving covers (one missing, or only the keeper's household left) is a hungry day: cheer falls. Under
// rules 2 one family per missing sack. `line` names the words that match what actually happened.
export function winterOutcome(s) {
  const v = s.vil, eat = Math.ceil(v.folk / 8), per = rules(s).sacksPerFamily;
  const fromStore = Math.min(eat, v.grain), short = eat - fromStore;
  const bought = Math.min(short, Math.floor(v.coins / SACK_PRICE)), missing = short - bought;
  const families = Math.min(Math.floor(missing / per), canLeave(v));
  const hungry = missing > families * per ? 1 : 0;
  const line = missing === 0 ? (bought ? 'winter_buy' : 'winter_ok') : families ? 'winter_short' : 'winter_hungry';
  return { eat, fromStore, bought, missing, families, hungry, ate: fromStore + bought, folk: v.folk, line };
}

export function card(s) {
  if (s.done) return null;
  const c = s.queue[0] ?? null;
  return c && c.kind === 'winter' ? { ...c, ...winterOutcome(s) } : c;
}
export const DECIDE = new Set(['day', 'ask', 'return']);

// The course object behind a card's side ('t' is the third course).
export function course(c, side, s) {
  if (side === 't') { const th = third(s, c); return th ? { ...THIRD[th.kind], third: th.kind } : null; }
  let co = null;
  if (c.kind === 'day') co = BY_ID[c.id][side];
  else if (c.kind === 'ask') co = LATER[c.id][side];
  else if (c.kind === 'return') co = returnCourse(c, side);
  if (co && s?.r === 2 && c.kind === 'day' && LEGACY_FX[`${c.id}.${side}`]) co = { ...co, fx: LEGACY_FX[`${c.id}.${side}`] };
  return co;
}
// What a course lacks today: { g: { need, have }, c: { need, have } } or null.
export function shortfall(s, fx = {}) {
  const out = {};
  if ((fx.g ?? 0) < 0 && s.vil.grain < -fx.g) out.g = { need: -fx.g, have: s.vil.grain };
  if ((fx.c ?? 0) < 0 && s.vil.coins < -fx.c) out.c = { need: -fx.c, have: s.vil.coins };
  return Object.keys(out).length ? out : null;
}
const payable = s => rules(s).payable && !s.lenient;
function third(s, c) {
  if (!s || !c || !DECIDE.has(c.kind) || !payable(s)) return null;
  const blocked = ['w', 'c'].every(side => shortfall(s, course(c, side, s).fx));
  if (blocked) return { kind: 'wait', ok: true };
  if (c.kind === 'day' && IDEAS[c.id]) {
    const helper = IDEAS[c.id].find(id => [...s.past, ...s.items].some(i => i.id === id && (i.kind === 'person' || i.kind === 'tree')));
    return { kind: 'idea', ok: !!helper, locked: !helper, helper: helper ?? IDEAS[c.id][0] };
  }
  return null;
}
// For a decision card: can each course be taken, and what it lacks. Under rules 2 every course can be taken (its
// costs stop at an empty store, as they always did).
export function options(s) {
  const c = card(s);
  if (!c || !DECIDE.has(c.kind)) return null;
  const out = {};
  for (const side of ['w', 'c']) { const short = shortfall(s, course(c, side, s).fx); out[side] = { ok: !short || !payable(s), short }; }
  const th = third(s, c); if (th) out.t = th;
  return out;
}

function apply(s, fx = {}) {
  const v = s.vil;
  v.grain = Math.max(0, v.grain + (fx.g ?? 0));
  v.coins = Math.max(0, v.coins + (fx.c ?? 0));
  v.folk = Math.max(FAMILY, v.folk + (fx.f ?? 0));
  v.cheer = Math.max(0, Math.min(9, v.cheer + (fx.ch ?? 0)));
  s.heart = Math.max(-HEART_MAX, Math.min(HEART_MAX, s.heart + (fx.h ?? 0)));
}
// A family leaves the village. The one operation for every departure: it records how many people actually left (none
// when only the keeper's household remains), and only a real departure leaves an empty place to come back to.
function depart(s, id, day, why) {
  const n = Math.min(FAMILY, s.vil.folk - FAMILY);
  if (n <= 0) return 0;
  s.left++; s.vil.folk -= n;
  s.items.push({ kind: 'empty', id, day, why, season: s.season, gone: n });
  return n;
}

// Late in the season a consequence comes sooner, so the last days' choices still land. A last-day choice cannot: its
// tree or wall waits, unripe. Before the village's last season such a consequence is carried into the next season,
// and ripens its tree or wall there.
function schedule(s, later, from, src, side, fromSeason) {
  if (!later) return;
  const at = Math.min(from + later.in, daysOf(s));
  if (at <= from) {
    const it = s.items.findLast(i => i.day === from && (i.kind === 'tree' || i.kind === 'wall')) ?? s.items.findLast(i => i.day === from);
    if (it) it.unripe = true;
    if (s.season < SEASONS) s.carry.push({ at: from + later.in, id: later.id, from, src, side, fromSeason: fromSeason ?? s.season });
    return;
  }
  s.pending.push({ at, id: later.id, from, src, side, ...(fromSeason && fromSeason !== s.season ? { fromSeason } : {}) });
}
// Will what a course brings later arrive? This season, or carried into the next; never after the village's last day.
export function laterArrives(s, co) {
  if (!co?.later) return false;
  return s.day < daysOf(s) || s.season < SEASONS;
}
function ripen(s, c) {
  if (!c.fromSeason || c.fromSeason === s.season) return;
  for (const i of s.past) if (i.season === c.fromSeason && i.day === c.from && i.id === c.root && i.unripe) { i.unripe = false; i.ripe = s.season; }
}

// The honest mark of what a course brings later, from the consequence itself, never from which light offers it:
// 'gain' or 'cost' (small, or large at 3 or more), 'leave' (a family will go), 'ask' (it comes back as a choice),
// 'gift' (thanks will come), 'quiet' (word comes, nothing changes). null: nothing comes back.
export function laterMark(co) {
  const l = co?.later; if (!l) return null;
  if (l.kind === 'ask') return { kind: l.gift ? 'gift' : 'ask' };
  if (l.leave) return { kind: 'leave', size: 'large' };
  const fx = l.fx ?? {}, net = (fx.g ?? 0) + (fx.c ?? 0) + (fx.f ?? 0) + (fx.ch ?? 0);
  if (!net) return { kind: 'quiet' };
  return { kind: net > 0 ? 'gain' : 'cost', size: Math.abs(net) >= 3 ? 'large' : 'small' };
}

// The direction of a mark: care (+1), the easy road (-1), or neither (0). Blur and the heart's turns follow it.
// Overreach is generous but spends the winter's seed: under rules 3 it is no step towards care.
const DIR = { kind: 1, over: 0, mend: 1, help: 1, idea: 1, self: -1, shut: -1, leave: 0, fair: 0, gift: 0, wait: 0 };
const dirOf = (s, mark) => (mark === 'over' && s.r === 2 ? 1 : DIR[mark]);
// The dawn: choices that saw past the easy kindness. Declining an overreach, meeting the urgent need first, the
// better of two gifts, an idea that helps both. It only grows.
export function isDawn(c, side) {
  if (c.kind !== 'day') return false;
  if (side === 't') return !!IDEAS[c.id];
  const d = BY_ID[c.id];
  return (d.type === 'over' && side === 'c') || (d.type === 'dilemma' && side === d.urgent) || (d.type === 'better' && side === d.better);
}

export function choose(s, side) {
  const c = card(s);
  if (!c || !DECIDE.has(c.kind) || !['w', 'c', 't'].includes(side)) return false;
  if (c.kind === 'return' && !pastItem(s, c)) {
    if (s.strict) throw new Error(`return ${c.id} fired without its cause: no past on day ${c.from} of season ${c.fromSeason}`);
    s.queue.shift(); return false;
  }
  const opt = options(s);
  if (side === 't' ? !opt.t?.ok : !opt[side].ok) return false; // a course the village cannot pay, or a locked idea
  const co = course(c, side, s), mark = co.mark, dir = dirOf(s, mark);
  apply(s, co.fx);
  const prev = turns(s).at(-1);
  if (dir && prev && prev.dir !== dir) s.heart = Math.min(HEART_MAX, s.heart + TURN_WEIGHT);
  if (dir && s.day >= rules(s).late) s.heart = Math.max(-HEART_MAX, Math.min(HEART_MAX, s.heart - dir * LATE_WEIGHT));
  if (isDawn(c, side)) { s.dawn++; s.dawnSeason++; }
  s.log.push({ day: s.day, id: c.id, kind: c.kind, pick: side, mark, dir, from: c.from, root: c.root ?? c.id, ...(c.fromSeason ? { fromSeason: c.fromSeason } : {}), ...(c.variant ? { variant: c.variant } : {}) });
  s.acts.push(side);
  s.blur = Math.max(0, Math.min(1, +(s.blur - dir * s.blurStep).toFixed(4)));
  if (mark === 'self') { const e = BY_ID[c.kind === 'return' ? c.root : c.id].excuse; s.excuses[e] = (s.excuses[e] ?? 0) + 1; }
  // the garden remembers
  const season = s.season;
  if (c.kind === 'day') {
    const d = BY_ID[c.id];
    if (mark === 'idea') s.items.push({ kind: 'tree', id: c.id, day: s.day, side, season }, { kind: 'person', id: c.id, day: s.day, side, say: `${c.id}.say.t`, season });
    else if (mark === 'wait') { if (d.type === 'dilemma') depart(s, c.id, s.day, `${c.id}.gone`); }
    else if (d.type === 'better') s.items.push({ kind: 'tree', id: c.id, day: s.day, side, season }, { kind: 'person', id: c.id, day: s.day, side, say: `${c.id}.say.${side}`, season });
    else if (mark === 'kind' || mark === 'over') s.items.push({ kind: 'tree', id: c.id, day: s.day, side, season }, { kind: 'person', id: c.id, day: s.day, side, say: mark === 'kind' ? `${c.id}.say` : `${c.id}.say.w`, season });
    else if (mark === 'self') s.items.push({ kind: 'wall', id: c.id, day: s.day, side, season }, { kind: 'orn', id: c.id, orn: co.orn, day: s.day, side, season });
    else s.items.push({ kind: 'person', id: c.id, day: s.day, side, say: `${c.id}.say.${side}`, season }, { kind: 'house', id: c.id, day: s.day, side, season });
  } else if (c.kind === 'return') {
    const it = pastItem(s, c), who = c.root;
    if (c.id !== 'ret.home' && c.id !== 'ret.wall' && !s.returned.includes(who)) s.returned.push(who);
    if (mark === 'help') { it.kind = 'home'; it.back = season; s.vil.folk += it.gone ?? FAMILY; }
    else if (mark === 'mend') { it.kind = 'gate'; it.mended = s.day; it.mendedSeason = season; if (c.id !== 'ret.wall') s.items.push({ kind: 'person', id: who, day: s.day, side, ret: true, say: `ret.${who}.mend`, after: `ret.${who}.after`, season, from: c.fromSeason }); }
    else if (mark === 'shut') { it.kind = 'door'; it.shut = s.day; it.shutSeason = season; }
    else if (mark === 'kind') s.items.push({ kind: 'tree', id: who, day: s.day, side, ret: true, season }, { kind: 'person', id: who, day: s.day, side, ret: true, say: `ret.${who}.say`, after: `ret.${who}.after`, season, from: c.fromSeason });
    else if (mark === 'self') s.items.push({ kind: 'wall', id: who, day: s.day, side, ret: true, text: `ret.${who}.wall`, season }, { kind: 'orn', id: who, orn: co.orn, day: s.day, side, ret: true, season });
  } else {
    // a follow-up belongs to the ordinary situation it came from, never to a wall a returning person left that morning
    const root = c.root, pool = (c.fromSeason ? s.past.filter(i => i.season === c.fromSeason) : s.items).filter(i => !i.ret);
    const wall = pool.find(i => i.kind === 'wall' && i.id === root && i.day === c.from);
    const tree = pool.find(i => i.kind === 'tree' && i.id === root && i.day === c.from);
    if (mark === 'mend' && wall) { wall.kind = 'gate'; wall.mended = s.day; if (c.fromSeason) wall.mendedSeason = season; }
    else if (mark === 'shut' && wall) { wall.kind = 'door'; wall.shut = s.day; if (c.fromSeason) wall.shutSeason = season; }
    else if (mark === 'gift' && tree) {
      tree.bloom = s.day; tree.gift = side; if (c.fromSeason) tree.bloomSeason = season;
      const person = pool.find(i => i.kind === 'person' && i.id === root && i.day === c.from);
      if (person && root === 'stranger' && side === 'c') person.after = 'stranger.after.kept';
    }
    else if (mark === 'help') s.items.push({ kind: 'person', id: root, day: s.day, side, say: `${root}.say.u`, season });
    else if (mark === 'leave') depart(s, root, s.day, `${root}.u.gone`);
    if (co.leave) depart(s, root, s.day, `${root}.gone`);
    ripen(s, c);
  }
  if (side !== 't') schedule(s, co.later, s.day, c.id, side, c.fromSeason);
  next(s);
  return true;
}

export function ack(s) {
  const c = card(s);
  if (!c || !['news', 'winter', 'story'].includes(c.kind)) return false;
  if (c.kind === 'winter') {
    s.vil.grain -= c.fromStore; s.vil.coins -= c.bought * SACK_PRICE; // bought sacks are eaten the same day
    let families = 0;
    for (let i = 0; i < c.families; i++) if (depart(s, 'winter', s.day, 'winter.gone')) families++;
    if (c.hungry && s.r !== 2) s.vil.cheer = Math.max(0, s.vil.cheer - 1); // rules 2 had no hungry day
    s.log.push({ day: s.day, id: 'winter', kind: 'winter', pick: 'n', eat: c.eat, bought: c.bought, families, hungry: c.hungry });
  } else if (c.kind === 'story') {
    s.log.push({ day: s.day, id: c.id, kind: 'story', pick: 'n' });
  } else {
    const l = LATER[c.id];
    apply(s, s.r === 2 && LEGACY_NEWS[c.id] ? LEGACY_NEWS[c.id] : l.fx);
    if (l.leave && !(s.r === 2 && LEGACY_STAY.has(c.id))) depart(s, c.root, s.day, BY_ID[c.root].type === 'over' ? `${c.id}.gone` : `${c.root}.gone`);
    ripen(s, c);
    s.log.push({ day: s.day, id: c.id, kind: 'news', pick: 'n', from: c.from, root: c.root, ...(c.fromSeason ? { fromSeason: c.fromSeason } : {}) });
  }
  s.acts.push('n');
  next(s);
  return true;
}

export function act(s, a) { return a === 'n' ? ack(s) : choose(s, a); }

function next(s) {
  s.queue.shift(); s.n++;
  settleHead(s);
  if (s.queue.length) return;
  const days = daysOf(s);
  if (s.day >= days) {
    s.done = true; s.heartByDay[days + 1] = s.heart;
    // what was still on its way when the season closed: its tree or wall stays unripe
    for (const p of s.pending) {
      const mine = i => i.day === p.from && i.id === LATER[p.id].root;
      const it = s.items.find(i => mine(i) && (i.kind === 'tree' || i.kind === 'wall')) ?? s.items.find(mine);
      if (it) it.unripe = true;
    }
    s.pending = [];
    return;
  }
  s.day++;
  startDay(s);
}

// The exact change a course makes on the card in hand: the same transition choose() and ack() run, on a copy, read
// before the next morning opens. { g, c, f, ch, left }. null if the course cannot be taken.
export function preview(s, side) {
  const copy = structuredClone(s), before = { ...copy.vil }, left = copy.left;
  if (!act(copy, side)) return null; // the next morning opens, but nothing on it is applied until it is read
  const v = copy.vil;
  return { g: v.grain - before.grain, c: v.coins - before.coins, f: v.folk - before.folk, ch: v.cheer - before.cheer, left: copy.left - left };
}

// Which advisor stands at which shoulder. While the lights are clear (blur under MASK_AT) the moon stands left and
// the sun right, every card. In the blur each card deals the shoulders from a well-mixed draw of the seed and the
// card count: they stay or swap with no pattern a player could track.
const deals = (seed, n) => rng(mix(seed, n) ^ 0x2545f491)() < 0.5;
export function swapped(s) { return s.blur >= MASK_AT && deals(s.seed, s.n); }
export function sides(s) { return swapped(s) ? { left: 'w', right: 'c' } : { left: 'c', right: 'w' }; }

// What an advisor says on a card. From MASK_AT the moon borrows warm words (its masked line, in the excuse the
// keeper has followed most) and neither light shows what will come back later.
export function voice(s, c, who) {
  const blurred = s.blur >= MASK_AT;
  if (who === 't') { const th = third(s, c); return { key: th?.kind === 'idea' ? `${c.id}.t` : 'third.wait', excuse: null, later: false }; }
  let key = c.kind === 'day' ? `${c.id}.${who}` : c.kind === 'return' ? `${returnKey(c)}.${who}` : `later.${c.id}.${who}`;
  let excuse = null;
  if (blurred && who === 'c' && c.kind === 'day' && BY_ID[c.id].type === 'classic') {
    key = `${c.id}.c.mask`;
    excuse = favouriteExcuse(s) ?? BY_ID[c.id].excuse;
  }
  return { key, excuse, later: !blurred };
}
export function returnKey(c) { return c.variant ? `${c.id}.${c.variant}` : c.id; }
export function favouriteExcuse(s) {
  const e = Object.entries(s.excuses).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return e.length ? e[0][0] : null;
}

// ---------------------------------------------------------------- what lies ahead
// Winter ahead: the days until the first winter morning, the sacks the village will eat in what is left of winter,
// what the store and the purse cover, what is still missing, and the families that would leave. `due`: news already
// certain to come (a debt repaid, a family arriving), with its exact change. `warn`: tomorrow is winter and the store
// will not last.
export function forecast(s) {
  const R = rules(s), v = s.vil, ateToday = s.log.some(e => e.kind === 'winter' && e.day === s.day);
  const first = Math.max(s.day, R.winter), meals = Math.max(0, R.days - first + 1 - (s.day >= R.winter && ateToday ? 1 : 0));
  const per = Math.ceil(v.folk / 8), needs = meals * per, cover = Math.floor(v.coins / SACK_PRICE);
  const missing = Math.max(0, needs - v.grain - cover);
  const families = Math.min(Math.floor(missing / R.sacksPerFamily), canLeave(v));
  const due = s.pending.filter(p => LATER[p.id].kind === 'news').sort((a, b) => a.at - b.at)
    .map(p => ({ at: p.at, id: p.id, root: LATER[p.id].root, fx: { ...(s.r === 2 && LEGACY_NEWS[p.id] ? LEGACY_NEWS[p.id] : LATER[p.id].fx) }, leave: !!LATER[p.id].leave }));
  return { inDays: Math.max(0, R.winter - s.day), winter: s.day >= R.winter, meals, per, needs, store: v.grain, cover, missing, families, warn: s.day === R.winter - 1 && families > 0, due };
}

// This season's aim, shown with the forecast and read in the garden. Spring: no family leaves. Summer: plant five
// trees. Autumn: help six people. Winter: three choices at dawn. Seasons played under rules 2 had no aim.
// The dawn aim asks for no more than the season deals (2026-12-22): only a hard card can be a choice at dawn, and a
// season after the first deals two or three, so "three" could not be met in half the villages. `possible` is the
// number of hard cards dealt; the goal is the smaller of three and that. `dawnFrom` (a season number, 1 unless the
// page says otherwise) keeps the old goal of three for the seasons a village had already been dealt before this
// change, so no closed season's aim reads differently than it did. It is read here only: no act plays differently.
export const AIMS = ['stay', 'trees', 'help', 'dawn'];
export const AIM_GOAL = { stay: 0, trees: 5, help: 6, dawn: 3 };
export function aim(s) {
  if (s.r === 2) return null;
  const key = AIMS[(s.season - 1) % YEAR];
  const have = key === 'stay' ? s.left : key === 'trees' ? s.items.filter(i => i.kind === 'tree').length
    : key === 'help' ? s.items.filter(i => i.kind === 'person').length : s.dawnSeason;
  const possible = key === 'dawn' ? s.deck.filter(id => HARD.includes(id)).length : null;
  const goal = key === 'dawn' && s.season >= (s.dawnFrom ?? 1) ? Math.min(AIM_GOAL.dawn, possible) : AIM_GOAL[key];
  const met = key === 'stay' ? have === 0 : have >= goal;
  return { key, goal, have, met, final: s.done, failed: key === 'stay' ? have > 0 : s.done && !met, ...(possible === null ? {} : { possible }) };
}

// ---------------------------------------------------------------- the keeper's heart
// The lantern's drawn level, 0.1 (heavy) to 1.36 (light), straight from the heart with no plateau.
export function lanternLevel(h) { return 0.73 - 0.63 / HEART_MAX * Math.max(-HEART_MAX, Math.min(HEART_MAX, h)); }
export function heartState(s) {
  const h = s.heart;
  return h <= -9 ? 'light' : h <= 0 ? 'calm' : h <= 6 ? 'uneasy' : 'heavy';
}

export function decisions(s) { return s.log.filter(e => DECIDE.has(e.kind)); }
export function turns(s) { return decisions(s).filter(e => e.dir); }
export function switches(s) { const d = turns(s); let n = 0; for (let i = 1; i < d.length; i++) if (d[i].dir !== d[i - 1].dir) n++; return n; }

// The ending garden's composition. Counts read this season's own doings; `items` is the whole garden.
export function garden(s) {
  const count = k => s.items.filter(i => i.kind === k).length;
  const old = k => s.past.filter(i => i.kind === k && i[k === 'gate' ? 'mendedSeason' : 'shutSeason'] === s.season).length;
  return {
    trees: count('tree'), agreed: s.items.filter(i => i.kind === 'tree' && BETTER.includes(i.id)).length, blooms: s.items.filter(i => i.bloom).length, people: count('person'), houses: count('house'),
    walls: count('wall'), gates: count('gate') + old('gate'), doors: count('door') + old('door'), ornaments: count('orn'), empty: count('empty'),
    wronged: count('wall') + count('door') + old('door'), left: s.left, unripe: s.items.filter(i => i.unripe).length,
    weeds: Math.max(0, switches(s) - 2) * 2, light: heartState(s), items: [...s.past, ...s.items].map(i => ({ ...i })), season: s.season,
    dawn: s.dawn, aim: aim(s),
  };
}

// Which garden, read from what happened:
//   orchard: nobody wronged and left unmended, nobody left the village, and many people helped. The fullest garden.
//   court: no tree planted against the easy road (a gift both lights offered does not count) and no wall reopened.
//   open: nobody wronged, but someone left (winter, or a need that could not wait), or few were helped.
//   mended: walls went up, then the keeper turned to care and reopened at least one.
//   halfwalled: the keeper settled behind walls after caring.
//   tangle: anything that wavered.
export const HELPED_FULL = 8;
export function ending(s) {
  const gd = garden(s), t = turns(s), sw = switches(s);
  const tail = (() => { let n = 0; for (let i = t.length - 1; i >= 0 && t[i].dir === t.at(-1).dir; i--) n++; return n; })();
  if (gd.trees - gd.agreed === 0 && gd.gates === 0) return 'court';
  if (gd.wronged === 0 && gd.gates === 0 && s.left === 0 && gd.people >= HELPED_FULL) return 'orchard';
  if (gd.wronged === 0 && gd.gates === 0) return 'open';
  if (sw <= 3 && t.at(-1)?.dir === 1 && tail >= 3 && gd.gates >= 1) return 'mended';
  if (sw <= 3 && t.at(-1)?.dir === -1 && tail >= 3) return 'halfwalled';
  return 'tangle';
}
export const COMPLETE = ['orchard', 'court'];

// The year's garden, once a year's fourth season closes (null otherwise). Read from the whole garden and that year's
// four endings:
//   orchard: at least three orchard seasons and no wall or door left standing. court: no tree and no gate at all.
//   open: no wall ever went up, but not the orchard. mended: walls went up, and every one became a gate.
//   walled: walls still stand and the last season settled behind them. tangle: anything else.
export const COMPLETE_YEAR = ['orchard', 'court'];
export const YEAR_ENDINGS = ['orchard', 'court', 'open', 'mended', 'walled', 'tangle'];
export function yearEnding(s) {
  if (!s?.done || s.season % YEAR !== 0) return null;
  const all = [...s.past, ...s.items], ends = [...s.endings, ending(s)].slice(-YEAR), n = k => all.filter(i => i.kind === k).length;
  const standing = n('wall') + n('door');
  if (n('tree') === all.filter(i => i.kind === 'tree' && BETTER.includes(i.id)).length && n('gate') === 0) return 'court';
  if (standing === 0 && ends.filter(e => e === 'orchard').length >= 3) return 'orchard';
  if (standing === 0 && n('gate') === 0) return 'open';
  if (n('gate') > 0 && (standing === 0 || ends.slice(-2).every(e => ['mended', 'open', 'orchard'].includes(e)))) return 'mended';
  if (['court', 'halfwalled'].includes(ends.at(-1))) return 'walled';
  return 'tangle';
}
// The garden a season closes into: the year's at a year's end, the season's otherwise. The garden's title and its
// centrepiece both read this one outcome.
export function closing(s) { return yearEnding(s) ?? ending(s); }
// The village's last season, closed: there is no next season to continue into.
export const finished = s => !!s?.done && s.season >= SEASONS;

// ---------------------------------------------------------------- save
export const toSave = s => ({ v: SAVE_VERSION, seasons: [...s.chain, { seed: s.seed, acts: s.acts.slice(), r: s.r }] });
// v1 (one season) and v2 (up to four) are rules-2 seasons; v3 records each season's rules.
export function seasonsOf(o) {
  if (!o || typeof o !== 'object') return null;
  if (o.v === 1 && Number.isFinite(o.seed) && Array.isArray(o.acts)) return [{ seed: o.seed, acts: o.acts, r: 2 }];
  const ok = x => x && Number.isFinite(x.seed) && Array.isArray(x.acts);
  if (o.v === 2 && Array.isArray(o.seasons) && o.seasons.length && o.seasons.length <= YEAR && o.seasons.every(ok)) return o.seasons.map(x => ({ seed: x.seed, acts: x.acts, r: 2 }));
  if (o.v !== SAVE_VERSION || !Array.isArray(o.seasons) || !o.seasons.length || o.seasons.length > SEASONS) return null;
  if (!o.seasons.every(x => ok(x) && RULES[x.r])) return null;
  return o.seasons.map(x => ({ seed: x.seed, acts: x.acts, r: x.r }));
}
// Replays a save. A v3 save must replay exactly, or it is refused. An old (v1, v2) save always loads: if a fixed bug
// changes its path (a visit that can no longer come, a family that can no longer leave), it loads up to that point.
export function fromSave(o, opts = {}) {
  const list = seasonsOf(o); if (!list) return null;
  const old = o.v !== SAVE_VERSION;
  let s = null;
  for (const [k, x] of list.entries()) {
    const nx = k === 0 ? newSeason(x.seed, { ...opts, r: x.r }) : nextSeason(s, x.seed, { ...opts, r: x.r });
    if (!nx) return old ? s : null;
    const keep = structuredClone(nx);
    s = nx;
    let n = 0;
    try { for (const a of x.acts) { if (s.done || !act(s, a)) throw new Error('refused'); n++; } }
    catch {
      if (!old) return null;
      // replay the acts that went through on a clean copy (a throw may have left the season half-changed)
      s = keep; for (const a of x.acts.slice(0, n)) act(s, a);
      return s;
    }
    if (k < list.length - 1 && !s.done) return old ? s : null;
  }
  return s;
}
// Two saves of one village: is `a` an earlier point of `b` (same seasons so far, the last one's acts a prefix)?
export function isPrefix(a, b) {
  const x = seasonsOf(a), y = seasonsOf(b);
  if (!x || !y || x.length > y.length) return false;
  return x.every((p, i) => p.seed === y[i].seed && p.r === y[i].r && (i < x.length - 1 ? p.acts.length === y[i].acts.length : p.acts.length <= y[i].acts.length) && p.acts.every((v, j) => v === y[i].acts[j]));
}
// Are two saves the same point of the same village?
export function sameSave(a, b) { return isPrefix(a, b) && isPrefix(b, a); }
