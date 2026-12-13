// Intern to CEO, round 2 rules. The caller supplies a seed, actions and elapsed seconds; nothing here reads a clock.
// Time is whole milliseconds and every price and factor is a whole number from a table, so a phone, a closed tab
// and the scripted players settle the same work at the same instant. Chapters 4 to 7 run on the frozen round 1
// rules (sim-v1.js), carried inside this state as `late`. Chapter 4 has its own rules (company.js, `co`), and so
// has chapter 5 (network.js, `nw`) unless the player keeps the round 1 rules for it (Options, `round1`).
import * as v1 from './sim-v1.js';
import * as company from './company.js';
import * as network from './network.js';
export { company, network };   // the checks read the chapters' rules through the same (possibly edited) modules the run uses

export const BUILD = '2.5.1';
export const NEED = 2;            // demonstrations of each shape before Mina tries
export const LESSONS = 6;         // lessons on a wrinkle before a lead does it alone
export const HOLD = 2000;         // a tested unit proves itself for this long before the next
export const LOCK = 2000;         // a miss costs this long
export const INSPECT = 2000;      // a worker looks at a unit she cannot do, then flags it
export const WALK = 6000;         // a crew changes district (Jo halves the usual twelve seconds)
export const COACH_STEP = 3000;
export const CART = 3;            // flawed units a crew carries before it stops to put one right itself
export const QUEUE = 12;          // four crews, three each
export const LARGE = 1;            // coins a large order pays over the plain fee, a unit
export const BULK = 88;           // a large order's units sit side by side: this per cent of the time each
export const WEAR = 300;          // jig-units of work for each point of wear
export const SHOP_PRACTICE = 3;
export const SUGGEST_PRACTICE = 3;
export const SEND_PRACTICE = 2;
// The street, then four town districts: houses, share with each wrinkle (per cent), pay, and the trust that opens it early.
export const SITES = [
  { n: 60, springy: 18, fine: 0, fee: 2, trust: 0 },
  { n: 140, springy: 12, fine: 0, fee: 2, trust: 0 },
  { n: 160, springy: 25, fine: 0, fee: 3, trust: 0 },
  { n: 160, springy: 0, fine: 18, fee: 2, trust: 150 },
  { n: 180, springy: 10, fine: 10, fee: 3, trust: 260 },
  { n: 180, springy: 0, fine: 25, fee: 4, trust: 400 },
  { n: 200, springy: 20, fine: 0, fee: 2, trust: 560 },
  { n: 200, springy: 10, fine: 15, fee: 3, trust: 740 },
  { n: 220, springy: 15, fine: 15, fee: 4, trust: 940 },
];
export const TOWN = [1, 2, 3, 4, 5, 6, 7, 8];
export const SHARE = 2;           // crews that can work one district at a time
export const PRICE = {
  // Coins, by crew. A hand is hired, then trained: even steps hire, odd steps train the newest hand.
  hands: [[6, 8, 12, 16, 20, 24, 60, 75, 260, 320], [20, 25, 30, 36, 42, 50, 90, 110, 300, 360], [45, 55, 65, 75, 90, 105, 150, 175, 340, 400], [80, 95, 110, 125, 145, 165, 200, 230, 380, 440]],
  crew: [40, 85, 160],                                                      // coins
  jig: [3, 6, 10, 15, 21, 45, 70, 100, 140],                                                  // recovered parts
  gauge: [12, 36],                                                           // recovered parts
};
const JIG = [100, 92, 85, 78, 72, 66, 62, 58, 54, 50];
const NEW_HAND = 160;             // a hand who is not trained yet takes this per cent of the time
const HABIT = { none: [100, 0], confident: [92, -10], careful: [100, 5], wary: [110, 8] };   // time per cent, quality
const HASTE = { none: 0, confident: 6, careful: 0, wary: 0 };   // units in a hundred that come back because the test was hurried
const ms = seconds => Math.round(seconds * 1000);
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

function hash(...parts) {
  let h = 0x9e3779b9;
  for (const p of parts) {
    h = Math.imul(h ^ (p >>> 0), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    h ^= h >>> 16;
  }
  return h >>> 0;
}

// Which wrinkle a house has: 0 none, 1 springy (it settles back), 2 fine (half the band). The first four houses of
// the street are plain, so a new workshop shows its ordinary rhythm before its first flag.
export function trait(seed, site, i) {
  const def = SITES[site];
  if (site === 0 && i < 4) return 0;
  const h = hash(seed, 7 + site, i) % 100;
  return h < def.springy ? 1 : h < def.springy + def.fine ? 2 : 0;
}
const kindOf = (seed, site, i) => (seed + site + i) % 2;

function unit(s, src, kind, tr) {
  const n = s.benchN, h = hash(s.seed, 101, n);
  const target = (kind ? 55 : 20) + h % 26;
  const springy = tr === 1 || tr === 3, fine = tr === 2 || tr === 3;
  const spring = springy ? 8 + (h >>> 8) % 13 : 0;
  const need = target + spring;
  const gauge = need >= 50 ? 5 + (h >>> 16) % 10 : 95 - (h >>> 16) % 10;
  return { phase: 'closed', src, kind, trait: tr, site: -1, target, spring, band: fine ? 6 : 12, gauge, rest: gauge,
    moved: false, failed: false, quality: 0, until: 0, crew: -1, cause: 0 };
}

export function create(seed = 1) {
  seed = Number(seed) >>> 0;
  const s = {
    v: 3, seed, t: 0, stage: 0, done: false, benchN: 0, bench: null,
    shown: [0, 0], std: [0, 0], habit: 'none', coach: null, coachDone: false,
    coached: { corrected: 0, trusted: 0, missed: 0 }, solo: null,
    hand: { n: 0, sum: 0, misses: 0, blind: 0, piled: 0 },
    lit: 0, coins: 0, salvage: 0, trust: 0, trustAcc: 0, recovered: 0, bought: 0, large: 0, flagged: 0,
    method: 'a', policy: 'a', jig: 0, gauge: 0, learn: [0, 0, 0],
    crews: [], sites: SITES.map(() => ({ next: 0, done: 0, flag: [0, 0, 0], hand: 0 })),
    marks: [0, 0, 0, 0, 0, 0, 0], said: { k: 'start', a: 0, at: 0 }, late: null, co: null, coT: 0, nw: null, nwT: 0,
    journey: newJourney('opening', 0, 0),
    // Build 2.1: units a crew made that do not work wait in `back` to be put right; `made` counts crew units,
    // `flawed` those that came back, `worn` the wear on the jig.
    back: [], made: 0, flawed: 0, worn: 0,
    // Build 2.2: the last tolerance lesson (which crew, where it stands, comebacks in a hundred before and after), and
    // the crew that has just learned a wrinkle and can be sent where that wrinkle waits. -1 is none.
    lesson: { crew: -1, site: -1, was: 0, now: 0, at: 0 }, fresh: { crew: -1, tr: 0 },
    helpers: { manualBuys: 0, suggestedBuys: 0, manualSends: 0, legacySuggestion: false, legacyDispatch: false, autoBuyActive: false },
  };
  s.bench = unit(s, 'lesson', seed % 2, 0);
  return s;
}

// A crew knows the wrinkles it was taught (`learn`, by lessons) and works to a tolerance (`tol`, 0 to 100): the fit
// it was last shown at the bench on one of its own returned units.
const crew = (tol = 0) => ({ site: -1, to: -1, walk: 0, hands: 0, tol, learn: [0, 0, 0], w: [worker(1)] });
const worker = (skill = 0) => ({ task: 0, end: 0, trait: 0, kind: 0, skill, flag: false, buy: false, via: false, site: -1 });
const FIRST = 20;   // seconds into the Company before Jo names the first decision
const say = (s, k, a = 0) => { s.said = { k, a, at: s.t }; };
// Chapter 5 is played on the trucks (network.js) when the run has them switched on; otherwise on the round 1 orders.
export const trucks = s => Boolean(s.nw && s.nw.on && s.late && s.stage === 4 && !s.done);
const NW_FIRST = 15;   // seconds into chapter 5 before Jo points at the first road, if no truck has gone
// Chapter 5's rules are stamped when the run first stands in it: the trucks, unless the player keeps round 1 rules
// (`prefs.round1`) or this run already finished or started a round 1 order there (a save from before build 2.5.0).
function stamp(s, prefs) {
  if (s.stage !== 4 || s.done || !s.late || s.nw) return;
  s.nw = network.create(s.seed);
  s.nw.on = prefs?.round1 !== true && s.late.completed[4] === 0 && !s.late.order;
  s.nwT = s.t;
}

const CHAPTER_CARDS = { opening: 1, catchup: 1, handoff: 3, finish: 3 };
export const EXACT_JOBS = ['lesson', 'street', 'pile', 'back', 'rush'];
const blankChapter = () => ({ fits: 0, best: 0, flaws: 0, ms: 0, orders: 0, delivered: 0, reads: 0, bestRead: 101, partial: 0 });
function newJourney(kind, stage, since) {
  return { card: { kind, stage, page: 0 }, chapters: Array(7).fill(null), current: { ...blankChapter(), partial: kind === 'catchup' ? 1 : 0 }, since,
    firsts: {}, notices: {}, streak: 0, bestStreak: 0, exact: [] };
}
function turnStory(state, action) {
  const card = state.journey?.card;
  if (!card) return state;
  const s = structuredClone(state);
  s.journey.card = action === 'story-next' && card.page + 1 < CHAPTER_CARDS[card.kind] ? { ...card, page: card.page + 1 } : null;
  return s;
}
function first(s, key) {
  if (s.journey) s.journey.firsts[key] ??= s.stage;
}
function trackFit(s, quality) {
  const journey = s.journey;
  if (!journey) return;
  journey.streak = quality === 100 ? journey.streak + 1 : 0;
  if (quality === null) return;
  const row = journey.current;
  row.fits++;
  row.best = Math.max(row.best, quality);
  if (s.bench.src === 'back' || s.bench.src === 'pile') row.flaws++;
  if (quality === 100) {
    first(s, 'perfect');
    journey.bestStreak = Math.max(journey.bestStreak, journey.streak);
    if (EXACT_JOBS.includes(s.bench.src) && !journey.exact.includes(s.bench.src)) journey.exact.push(s.bench.src);
  }
}
function chapterEnd(s, stage, kind = 'handoff') {
  const j = s.journey;
  if (!j) return;
  const row = j.current;
  row.ms = Math.max(0, s.t - j.since);
  if (stage === 3 && s.co) {
    row.delivered = Math.floor(s.co.count / 1000);
    row.flaws += Math.floor(s.co.shops.reduce((n, shop) => n + shop.made - shop.good - shop.back, 0) / 1000);
  } else if (stage === 4 && s.nw?.on) {
    row.delivered = s.nw.count;
  } else if (stage > 2 && s.late) row.orders = s.late.completed[stage];
  else if (stage === 1) row.delivered = s.sites[0].done;
  else if (stage === 2) row.delivered = TOWN.reduce((n, site) => n + s.sites[site].done, 0);
  j.chapters[stage] = row;
  j.current = blankChapter();
  j.since = s.t;
  j.streak = 0;
  j.card = { kind, stage: s.stage, page: 0 };
}

const knows = (c, tr) => c.learn[tr] >= LESSONS;
const canDo = (s, c, tr) => knows(c, tr) || s.gauge >= tr;
const wearOf = s => Math.min(10, Math.floor(s.worn / WEAR));
// Units in a hundred that a crew makes and that do not work, and why: 1 the crew's own tolerance, 2 a worn jig,
// 3 a hurried test (Mina's habit from her first day, passed to everyone she trains).
export function flawRate(s, c) {
  const parts = [0, Math.round((100 - c.tol) / 4), wearOf(s), HASTE[s.habit]];
  return { total: parts[1] + parts[2] + parts[3], parts };
}
// Trust makes hiring cheaper: one per cent for every fifty, up to thirty.
const discount = s => Math.min(30, Math.floor(s.trust / 50));
const reduced = (s, cost) => (cost === undefined ? null : Math.ceil(cost * (100 - discount(s)) / 100));
function priceOf(s, what, index = 0) {
  if (what === 'hands') return s.crews[index] ? reduced(s, PRICE.hands[index][s.crews[index].hands]) : null;
  if (what === 'crew') return s.stage === 2 ? reduced(s, PRICE.crew[s.crews.length - 1]) : null;
  return PRICE[what]?.[s[what]] ?? null;
}

function cycleMs(s, kind, via, buy = s.method === 'b', skill = 1) {
  const rough = s.std[kind] >= 80 ? 100 : 115;
  const bulk = s.stage >= 2 && s.policy === 'b' ? BULK : 100;
  return Math.round((buy ? 6000 : 9000) * JIG[s.jig] * HABIT[s.habit][0] * rough * (via ? 150 : 100) * (skill ? 100 : NEW_HAND) * bulk / 1e12);
}
function workQuality(s, kind, via, buy) {
  return clamp(s.std[kind] - s.jig + (buy ? 6 : 0) + HABIT[s.habit][1] + 5 * s.gauge - (via ? 15 : 0), 40, 100);
}
function earnTrust(s, quality, weight = 1) {
  s.trustAcc += (quality - 30) * weight * (s.stage >= 2 && s.policy === 'a' ? 2 : 1);
  s.trust += Math.floor(s.trustAcc / 100);
  s.trustAcc %= 100;
}
// A new part costs one coin less than the district's plain fee: buying new always leaves one coin a unit, two on
// large orders. Reusing costs nothing and recovers a part.
export const partCost = site => SITES[site].fee - 1;
const feeOf = (s, site) => SITES[site].fee + (s.stage >= 2 && s.policy === 'b' ? LARGE : 0);

export const complete = (s, site) => s.sites[site].done >= SITES[site].n;
// A district opens when trust reaches its mark, or when every district before it is finished: word gets around.
export function isOpen(s, site) {
  if (site === 0) return s.stage === 1;
  if (s.stage !== 2) return false;
  if (s.trust >= SITES[site].trust) return true;
  for (let i = 1; i < site; i++) if (!complete(s, i)) return false;
  return true;
}

function pick(s, c, w) {
  w.task = 0; w.flag = false; w.via = false;
  if (c.site < 0 || c.to >= 0 || c.walk > s.t) return;
  const site = s.sites[c.site], def = SITES[c.site];
  const start = (tr, kind, flag) => {
    w.task = 1; w.trait = tr; w.kind = kind; w.flag = flag;
    w.via = tr > 0 && !knows(c, tr);
    w.buy = s.method === 'b';
    w.end = s.t + cycleMs(s, kind, w.via, w.buy, w.skill);
  };
  // Putting a returned unit right takes a cycle and a half: it is taken apart first. A crew does it when its cart
  // is full, or when nothing new is left where it stands (its own returns, then any left in this district).
  const me = s.crews.indexOf(c);
  const redo = i => {
    const [unit] = s.back.splice(i, 1);
    start(0, unit.kind, false);
    w.task = 3; w.site = unit.site;
    w.end = s.t + Math.round((w.end - s.t) * 1.5);
  };
  if (s.back.filter(unit => unit.crew === me).length >= CART) return redo(s.back.findIndex(unit => unit.crew === me));
  for (const tr of [1, 2]) if (site.flag[tr] > 0 && canDo(s, c, tr)) { site.flag[tr]--; return start(tr, (site.done + tr) % 2, true); }
  if (site.next >= def.n) {
    const i = s.back.findIndex(unit => unit.crew === me), j = s.back.findIndex(unit => unit.site === c.site);
    if (i >= 0 || j >= 0) redo(i >= 0 ? i : j);
    return;
  }
  const i = site.next++, tr = trait(s.seed, c.site, i), kind = kindOf(s.seed, c.site, i);
  if (tr && !canDo(s, c, tr)) { w.task = 2; w.trait = tr; w.kind = kind; w.end = s.t + INSPECT; return; }
  start(tr, kind, false);
}

function wake(s, prefs) {
  for (const c of s.crews) {
    if (c.to >= 0 && c.walk === 0 && c.w.every(w => w.task === 0)) c.walk = s.t + (c.site < 0 ? 0 : WALK);
    if (c.to >= 0 && c.walk && c.walk <= s.t) { c.site = c.to; c.to = -1; c.walk = 0; }
    for (const w of c.w) if (w.task === 0) pick(s, c, w);
  }
  if (s.stage === 2 && helperAccess(s).dispatcher && prefs?.dispatcher !== false) for (const c of s.crews) autoRoute(s, c);
}

function helperAccess(s) {
  const h = s.helpers;
  return {
    suggestion: h.legacySuggestion || h.manualBuys >= SHOP_PRACTICE || h.suggestedBuys > 0,
    autoBuy: s.stage >= 2 && h.suggestedBuys >= SUGGEST_PRACTICE,
    dispatcher: h.legacyDispatch || h.manualSends >= SEND_PRACTICE,
  };
}

const autoBuyEnabled = (s, preferences) => s.stage === 2 && helperAccess(s).autoBuy && preferences?.autoBuy === true;

const standing = (s, site, but = null) => s.crews.filter(o => o !== but && (o.to === site || (o.to < 0 && o.site === site))).length;
// A crew with no district, or whose district is finished, walks to the nearest district with work and room (fewest
// crews first, then nearest, then lowest). A crew stopped by units it cannot do stays: those wait for the bench.
function autoRoute(s, c) {
  if (c.to >= 0 || (c.site >= 0 && !complete(s, c.site)) || c.w.some(w => w.task !== 0)) return;
  const from = c.site < 0 ? 0 : c.site;
  const open = TOWN.filter(site => site !== c.site && isOpen(s, site) && !complete(s, site) && standing(s, site, c) < SHARE)
    .sort((x, y) => standing(s, x, c) - standing(s, y, c) || Math.abs(x - from) - Math.abs(y - from) || x - y);
  // Once every district is open and none has room, a crew whose own district is finished joins the district with
  // the most houses left: the last houses of the town are worked by every crew, not by two while the others stand.
  // (Before that, a standing crew is what a locked district costs, and trust is what opens it.)
  if (!open.length && TOWN.every(site => isOpen(s, site))) open.push(...TOWN.filter(site => site !== c.site && isOpen(s, site) && !complete(s, site) && SITES[site].n > s.sites[site].next)
    .sort((x, y) => (SITES[y].n - s.sites[y].next) - (SITES[x].n - s.sites[x].next) || x - y));
  if (!open.length) return;
  c.to = open[0];
  if (c.site >= 0) say(s, 'autoSent', (s.crews.indexOf(c) + 1) * 100 + open[0]);
  c.walk = s.t + (c.site < 0 ? 0 : WALK);
  if (c.walk <= s.t) { c.site = c.to; c.to = -1; c.walk = 0; for (const w of c.w) if (w.task === 0) pick(s, c, w); }
}

function settle(s, c, w) {
  const where = w.task === 3 ? w.site : c.site, site = s.sites[where];
  if (w.task === 2) {
    site.flag[w.trait]++;
    s.flagged++;
    if (s.flagged === 1) say(s, 'firstFlag', w.trait);
  } else if (w.task === 1 && comesBack(s, c, w)) {
    // It does not work. Nothing is paid and nothing counted until it is put right, by hand or by the crew.
  } else {
    const quality = workQuality(s, w.kind, w.via, w.buy);
    site.done++;
    s.lit++;
    s.coins += feeOf(s, where) - (w.buy ? partCost(where) : 0);
    if (w.buy) s.bought++; else { s.salvage++; s.recovered++; }
    if (s.stage >= 2 && s.policy === 'b') s.large++;
    earnTrust(s, quality);
    if (complete(s, where)) {
      if (where > 0) first(s, 'district');
      say(s, where === 0 ? 'streetDone' : 'districtDone', where);
    }
  }
  w.task = 0;
}

function comesBack(s, c, w) {
  s.made++;
  s.worn += s.jig;
  const rate = flawRate(s, c);
  if (!rate.total || hash(s.seed, 313, s.made) % 100 >= rate.total) return false;
  let roll = hash(s.seed, 317, s.made) % rate.total, cause = 1;
  while (roll >= rate.parts[cause]) roll -= rate.parts[cause++];
  s.back.push({ site: c.site, crew: s.crews.indexOf(c), cause, kind: w.kind });
  s.flawed++;
  if (s.flawed === 1) say(s, 'firstBack', s.crews.indexOf(c) + 1);
  return true;
}

// The next instant at which anything in the new chapters changes by itself, or Infinity.
function nextEvent(s) {
  let at = Infinity;
  const b = s.bench;
  if (b.until > s.t) at = Math.min(at, b.until);
  if (s.coach && s.coach.until > s.t) at = Math.min(at, s.coach.until);
  if (s.solo) at = Math.min(at, s.solo.start + (s.solo.phase + 1) * s.solo.step);
  for (const c of s.crews) {
    if (c.walk > s.t) at = Math.min(at, c.walk);
    for (const w of c.w) if (w.task) at = Math.min(at, w.end);
  }
  return at;
}

function fire(s, prefs) {
  const b = s.bench;
  if (b.until && b.until <= s.t) {
    b.until = 0;
    if (b.phase === 'hold') {
      b.phase = 'lit';
      if (s.coach && s.coach.step === 3) coachNext(s);
    }
  }
  if (s.coach && s.coach.step < 3 && s.coach.until <= s.t) {
    s.coach.step++;
    if (s.coach.step < 3) s.coach.until = s.t + COACH_STEP;
    else {
      // Her own setting. The first try is over the mark by more than the band: nerves. The second lands inside it,
      // as far off as the shape was shown.
      s.coach.until = 0;
      const first = s.coach.unit === 0;
      const off = first ? 17 : clamp(Math.round((100 - s.std[b.kind]) / 5) + 5, 5, 11);
      b.gauge = clamp(b.target + (b.target >= 50 ? -off : off), 0, 100);
      b.phase = 'open';
      b.moved = false;
      say(s, first ? 'coachAsk0' : 'coachAsk1');
    }
  }
  if (s.solo && s.solo.start + (s.solo.phase + 1) * s.solo.step <= s.t) {
    s.solo.phase++;
    if (s.solo.phase === 3) {
      s.solo = null;
      s.stage = 1;
      s.marks[1] = s.t;
      s.lit++;
      s.sites[0].next = 1; s.sites[0].done = 1;
      s.coins += SITES[0].fee;
      s.bench = unit(s, 'street', 0, 0);
      // Mina's crew works to half of what she was shown at the bench; the rest she learns from her own returns.
      const c = crew(Math.round(Math.min(s.std[0], s.std[1]) / 2));
      c.site = 0;
      s.crews.push(c);
      first(s, 'crew');
      chapterEnd(s, 0);
      say(s, 'opened');
    }
  }
  const coins = s.coins, parts = s.salvage;
  for (const c of s.crews) {
    for (const w of c.w) if (w.task && w.end <= s.t) settle(s, c, w);
  }
  // Buy at most once per settlement instant, independent of display or timer refreshes.
  if (s.helpers.autoBuyActive && (coins !== s.coins || parts !== s.salvage)) buyAffordable(s);
  wake(s, prefs);
}

function coachUnit(s, n) {
  s.benchN++;
  s.bench = unit(s, 'guide', (s.seed + n) % 2, 0);
  s.coach = { unit: n, step: 0, until: s.t + COACH_STEP };
}
function coachNext(s) {
  if (s.coach.unit === 0) { coachUnit(s, 1); return; }
  const moved = s.coach.moved1;
  s.habit = s.coached.missed ? 'wary' : moved ? 'careful' : 'confident';
  s.coach = null;
  s.coachDone = true;
  say(s, 'habit_' + s.habit);
}

function lateFrom(s) {
  const L = v1.create(s.seed);
  const grade = k => (s.std[k] >= 80 ? 2 : 1);
  Object.assign(L, {
    elapsed: s.t / 1000, stage: 3, manual: Math.max(1, s.hand.n), jobs: s.lit, skill: [grade(0), grade(1)],
    first: { kind: s.seed % 2, quality: grade(s.seed % 2) }, completed: [2, 3, 3, 0, 0, 0, 0],
    cash: clamp(Math.round(s.coins / 40), 6, 30), trust: clamp(Math.round(s.trust / 25), 3, 30),
    crews: Math.max(1, s.crews.length), reused: Math.min(12, Math.round(s.recovered / 100)),
    newParts: Math.min(12, Math.round(s.bought / 100)), kits: Math.min(4, Math.round(s.large / 250)),
  });
  for (let stage = 0; stage < 3; stage++) {
    const row = { stage, at: s.marks[stage + 1] / 1000, choice: stage === 1 ? s.method : stage === 2 ? s.policy : null,
      kind: L.first.kind, quality: L.first.quality, manual: L.manual, jobs: L.jobs, carried: [0, 0, 0, 0, 0, 0, 0] };
    for (const key of v1Resources) row[key] = L[key];
    L.ledger.push(row);
  }
  return L;
}
const v1Resources = ['cash', 'parts', 'reused', 'newParts', 'trust', 'crews', 'branches', 'stores',
  'freight', 'depots', 'kits', 'relays', 'worlds', 'ready'];

export const TAUGHT = 90;          // a crew working this close has little left to learn from its returns
// A returned unit worth the player's hand: one that can still teach its crew, or one from the worn jig (putting it
// right at the bench trues the jig).
const teaches = (s, u) => (u.cause === 1 && Boolean(s.crews[u.crew]) && s.crews[u.crew].tol < TAUGHT) || (u.cause === 2 && wearOf(s) > 0);
function benchSource(s) {
  // What the bench would take next: a flagged house first, then the next house of the place being worked.
  if (s.stage === 0) return s.coach ? null : { src: 'lesson' };
  if (trucks(s)) return null;
  if (s.late) return s.late.order && s.late.stage < 6 && !s.late.done ? { src: 'rush' } : null;
  const places = s.stage === 1 ? [0] : TOWN;
  for (const site of places) for (const tr of [1, 2]) if (s.sites[site].flag[tr] > 0) return { src: 'pile', site, tr };
  if (s.back.length) {
    // A return that can still teach its crew comes first; the others the crews will redo themselves in time.
    let i = s.back.findIndex(u => u.cause === 1 && teaches(s, u));
    if (i < 0) i = s.back.findIndex(u => teaches(s, u));
    const u = s.back[Math.max(0, i)];
    return { src: 'back', index: Math.max(0, i), site: u.site, crew: u.crew, cause: u.cause, teach: i >= 0 };
  }
  for (const site of places) if (isOpen(s, site) && s.sites[site].next < SITES[site].n) return { src: 'street', site };
  return null;
}

function openBench(s) {
  const b = s.bench;
  if (b.phase !== 'closed' || s.coach) return;
  const from = benchSource(s);
  if (!from) return;
  s.benchN++;
  if (from.src === 'lesson') {
    s.bench = unit(s, 'lesson', (s.seed + s.shown[0] + s.shown[1]) % 2, 0);
  } else if (from.src === 'rush') {
    s.bench = unit(s, 'rush', s.benchN % 2, 3);
  } else if (from.src === 'back') {
    // A unit a crew made that does not work. Where the gauge stands is the symptom: just outside the band (the crew's
    // tolerance), high by the same amount every time (the worn jig), or never set (a hurried test).
    const [unitBack] = s.back.splice(from.index, 1);
    const b = unit(s, 'back', unitBack.kind, 0), side = hash(s.seed, 331, s.benchN) % 2 ? 1 : -1;
    const c = s.crews[unitBack.crew];
    if (unitBack.cause === 1) b.gauge = clamp(b.target + side * (b.band + 2 + Math.round((100 - (c ? c.tol : 0)) / 10)), 0, 100);
    else if (unitBack.cause === 2) b.gauge = clamp(b.target + b.band + 10, 0, 100);
    b.rest = b.gauge;
    b.site = unitBack.site; b.crew = unitBack.crew; b.cause = unitBack.cause;
    s.bench = b;
  } else {
    const site = s.sites[from.site];
    let tr, kind;
    if (from.src === 'pile') { tr = from.tr; site.flag[tr]--; kind = (site.done + tr) % 2; }
    else { const i = site.next++; tr = trait(s.seed, from.site, i); kind = kindOf(s.seed, from.site, i); }
    s.bench = unit(s, tr ? 'pile' : 'street', kind, tr);
    s.bench.site = from.site;
  }
  s.bench.phase = 'open';
}

function test(s) {
  const b = s.bench;
  if (b.phase !== 'open' || b.until > s.t) return;
  // Where the piece settles. The error is taken before the stored value is held at the end of the gauge.
  const settles = b.gauge - b.spring;
  b.rest = Math.max(0, settles);
  const error = Math.abs(settles - b.target);
  if (error > b.band) {
    b.failed = true;
    b.until = s.t + LOCK;
    s.hand.misses++;
    trackFit(s, null);
    if (!b.moved) s.hand.blind++;
    if (b.src === 'guide') { s.coached.missed++; say(s, 'coachMiss'); }
    return;
  }
  b.failed = false;
  b.quality = 100 - error * (b.band === 6 ? 10 : 5);
  b.phase = 'hold';
  b.until = s.t + HOLD;
  const precise = b.quality >= 80;
  if (b.src === 'guide') {
    if (b.moved) {
      s.coached.corrected++;
      if (s.journey) s.journey.current.flaws++;
      s.std[b.kind] = Math.max(s.std[b.kind], b.quality);
    }
    else s.coached.trusted++;
    if (s.coach.unit === 1) s.coach.moved1 = b.moved;
    say(s, b.moved ? 'coachFixed' : 'coachTrusted', b.quality);
    return;
  }
  s.hand.n++;
  s.hand.sum += b.quality;
  trackFit(s, b.quality);
  const before = s.std[b.kind];
  s.std[b.kind] = Math.max(before, b.quality);
  if (b.src === 'lesson') {
    s.shown[b.kind]++;
    say(s, b.quality === 100 ? 'lessonExact' : precise ? 'lessonFine' : 'lessonRough', b.quality);
    return;
  }
  if (b.src === 'rush') {
    const o = s.late.order;
    if (o && s.late.stage < 6) {
      const now = Math.round(s.late.elapsed * 1000);
      o.end = Math.max(now + 1, o.end - (precise ? 8000 : 4000));
      if (o.launch > o.end) o.launch = o.end;
    }
    say(s, 'rushDone', precise ? 8 : 4);
    return;
  }
  const site = s.sites[b.site];
  site.done++;
  s.lit++;
  // A unit done by hand pays no coins: the crews earn those. It earns trust three times over, and it teaches.
  s.salvage++; s.recovered++;
  earnTrust(s, b.quality, 3);
  if (b.src === 'back') {
    s.hand.piled++;
    const c = s.crews[b.crew];
    if (b.cause === 1 && c) {
      // The crew that made it now works halfway nearer to this fit, and never looser than before.
      const was = flawRate(s, c).total;
      c.tol = Math.max(c.tol, Math.round((c.tol + b.quality) / 2));
      const at = c.to >= 0 ? c.to : c.site >= 0 ? c.site : b.site;
      s.lesson = { crew: b.crew, site: at, was, now: flawRate(s, c).total, at: s.t };
      s.sites[at].hand++;
      say(s, 'backCrew', (b.crew + 1) * 1000 + c.tol);
    } else if (b.cause === 2) {
      // The player's hand trues the jig: its wear is gone, and the units it spoiled stop.
      s.worn = 0;
      say(s, 'trued', b.crew + 1);
    } else say(s, 'backHaste', b.crew + 1);
  } else if (b.trait) {
    s.hand.piled++;
    // Every crew standing in that district watches the lesson; with nobody there, Mina's own crew takes it.
    let pupils = s.crews.filter(c => c.to < 0 && c.site === b.site);
    if (!pupils.length) pupils = [s.crews[0]];
    let fresh = false, mask = 0;
    for (const c of pupils) {
      const had = c.learn[b.trait];
      c.learn[b.trait] = Math.min(LESSONS, had + (precise ? 2 : 1));
      mask |= 1 << s.crews.indexOf(c);
      if (had < LESSONS && knows(c, b.trait)) { fresh = true; if (s.stage === 2) s.fresh = { crew: s.crews.indexOf(c), tr: b.trait }; }
    }
    s.learn[b.trait] = Math.max(...s.crews.map(c => c.learn[b.trait]));
    site.hand++;
    // Which crews watched is part of the line: trait + 10 × (one bit a crew).
    say(s, fresh ? 'learned' : 'lessonOdd', b.trait + 10 * mask);
  } else if (s.std[b.kind] > before) say(s, 'retaught', b.quality);
  if (complete(s, b.site)) {
    if (b.site > 0) first(s, 'district');
    say(s, b.site === 0 ? 'streetDone' : 'districtDone', b.site);
  }
}

export function canHandoff(s) {
  if (s.done || s.solo || s.coach) return false;
  if (trucks(s)) return network.view(s.nw).canHandoff;
  if (s.late) return v1.view(s.late).canHandoff;
  if (s.co) return company.view(s.co).canHandoff;
  if (s.stage === 0) return s.shown[0] >= NEED && s.shown[1] >= NEED && s.bench.phase !== 'open' && s.bench.phase !== 'hold';
  if (s.bench.phase === 'open' || s.bench.phase === 'hold') return false;
  if (s.stage === 1) return complete(s, 0);
  return TOWN.every(site => complete(s, site));
}

// Chapter 5 on the trucks hands on to the frozen chapters as the Company does: the round 1 chapter 5 is entered as
// done and handed over by its own rules. A round 1 order still on its way (a run that switched rules mid-chapter)
// lands first. The orders the trucks stand for are the round 1 ones a player of that chapter could have run:
// pooled freight for trips that kept to one road, coordinated stores for trips that mixed roads.
function trucksHandoff(s, prefs) {
  const L = s.late;
  if (L.order) {
    for (const [key, n] of Object.entries(L.order.gain)) L[key] += n;
    for (let role = 0; role < L.stage; role++) if (L.order.support[role]) L.carried[role]++;
    L.completed[4]++;
    L.lastChoice = L.order.choice;
    L.order = null;
  }
  const left = Math.max(0, 3 - L.completed[4]), nw = s.nw;
  const pooled = nw.trips > 0 && nw.roadsRun * 5 <= nw.trips * 6 ? Math.ceil(left * 2 / 3) : Math.floor(left / 3);
  L.freight += 3 * pooled;
  L.stores += 2 * (left - pooled);
  L.completed[4] = Math.max(L.completed[4], 3);
  if (left) L.lastChoice = pooled * 2 >= left ? 'b' : 'a';
  s.late = v1.act(L, 'handoff');
  s.stage = s.late.stage; s.marks[s.stage] = s.t;
  chapterEnd(s, 4);
  say(s, 'promoted', s.stage);
}

function handoff(s, prefs) {
  if (!canHandoff(s)) return;
  if (trucks(s)) { trucksHandoff(s); return; }
  if (s.late) {
    s.late = v1.act(s.late, 'handoff');
    if (s.late.stage !== s.stage) {
      const old = s.stage;
      s.stage = s.late.stage;
      s.marks[s.stage] = s.t;
      chapterEnd(s, old);
      stamp(s, prefs);
      say(s, 'promoted', s.stage);
    }
    return;
  }
  if (s.co) {
    // The first press puts the chapter's account on the table (the line stands while it is read); the second hands over.
    if (!s.co.closing) { s.co.closing = true; return; }
    // The Company hands on to the frozen chapters: the old chapter 4 is entered as done and handed over by its own
    // rules, so the state it leaves is one those rules made. Workshops with a standard count as its branches.
    const L = lateFrom(s);
    L.completed[3] = 3;
    L.branches = s.co.shops.filter(shop => shop.held).length;
    L.trust = clamp(L.trust + Math.round(10 * s.co.shops.reduce((sum, shop) => sum + shop.good, 0) / Math.max(1, s.co.shops.reduce((sum, shop) => sum + shop.good + shop.back, 0))), 3, 40);
    L.lastChoice = s.co.sets > 6 ? 'a' : 'b';
    s.late = v1.act(L, 'handoff');
    s.stage = s.late.stage; s.marks[s.stage] = s.t;
    chapterEnd(s, 3);
    stamp(s, prefs);
    say(s, 'promoted', s.stage);
    return;
  }
  if (s.stage === 0) {
    if (!s.coachDone) { coachUnit(s, 0); say(s, 'coachStart'); return; }
    const step = s.std[0] >= 80 && s.std[1] >= 80 ? 3000 : 3300;
    s.solo = { kind: s.seed % 2, phase: 0, start: s.t, step, end: s.t + 3 * step };
    return;
  }
  s.stage++;
  s.marks[s.stage] = s.t;
  chapterEnd(s, s.stage - 1);
  s.bench = unit(s, 'street', 0, 0);
  if (s.stage === 2) {
    // Mina's crew is ready for the town, and waits to be sent.
    for (const c of s.crews) { c.site = -1; c.to = -1; c.walk = 0; for (const w of c.w) w.task = 0; }
    say(s, 'town');
  } else {
    s.crews = s.crews.map(c => ({ ...c, site: -1, to: -1, walk: 0, w: c.w.map(w => worker(w.skill)) }));
    // Chapter 4 is the Company: the line of workshops, on its own rules (company.js), from this second on.
    s.co = company.create(s.seed, 3, prefs?.lateComebacks === true);
    s.coT = s.t;
    say(s, 'promoted', 3);
  }
}

function buy(s, what, index = 0) {
  if (s.stage < 1 || s.late) return;
  if (what === 'hands') {
    const c = s.crews[index];
    const cost = priceOf(s, 'hands', index);
    if (!c || cost === null || s.coins < cost) return;
    s.coins -= cost;
    if (c.hands % 2 === 0) { c.w.push(worker()); say(s, 'hired', c.w.length); }
    else { c.w[c.w.length - 1].skill = 1; say(s, 'trained', c.w.length); }
    c.hands++;
  } else if (what === 'crew') {
    const cost = priceOf(s, 'crew');
    if (cost === null || s.coins < cost) return;
    // A new crew is trained by Mina's: it starts at half their tolerance and knows no wrinkle yet.
    s.coins -= cost; s.crews.push(crew(Math.floor(s.crews[0].tol / 2)));
    say(s, 'newCrew', s.crews.length);
  } else if (what === 'jig' || what === 'gauge') {
    const cost = PRICE[what][s[what]];
    if (cost === undefined || s.salvage < cost) return;
    s.salvage -= cost; s[what]++;
    say(s, what === 'jig' ? 'jigBuilt' : 'gaugeBuilt', s[what]);
  } else return false;
  return true;
}

function send(s, index, site) {
  const c = s.crews[index];
  if (s.stage !== 2 || !c || !TOWN.includes(site) || !isOpen(s, site) || complete(s, site)) return;
  if (s.crews.filter(o => o !== c && (o.to === site || (o.to < 0 && o.site === site))).length >= SHARE) return;
  if ((c.to < 0 && c.site === site) || c.to === site) return;
  c.to = site;
  if (s.fresh.crew === index) s.fresh = { crew: -1, tr: 0 };
  say(s, 'sent', site);
  return true;
}

export function act(state, action, value, extra, prefs) {
  if (action === 'story-next' || action === 'story-skip') return turnStory(state, action);
  if (action === 'notice') {
    if (!state.journey || typeof value !== 'string' || !/^(?:pointer|helper)[A-Za-z0-9]{1,40}$/.test(value)) return state;
    const s = structuredClone(state);
    s.journey.notices[value] = true;
    return s;
  }
  if (state.done || (state.solo && action !== 'skip')) return state;
  const s = structuredClone(state);
  const b = s.bench;
  stamp(s, prefs);
  if (action === 'rules5') {
    // Options: which rules chapter 5 is played on. Both keep what was done under them; the switch loses nothing.
    if (s.stage !== 4 || !s.nw || s.done || (value !== 'round1' && value !== 'roads')) return state;
    const on = value === 'roads';
    if (s.nw.on !== on) { s.nw.on = on; s.nwT = s.t; say(s, on ? 'nwRoads' : 'nwRound1'); }
    return s;
  }
  if (trucks(s)) {
    // The trucks: pick the branches whose orders ride together, send the truck, or hand over.
    if (action === 'handoff') handoff(s, prefs);
    else if (['pick', 'road', 'go', 'clear'].includes(action)) {
      const said = network.act(s.nw, action, value);
      if (said) say(s, said[0], said[1]);
    }
    return s;
  }
  if (s.co && !s.late) {
    // The line: pull a sample, take it to the gauge (or put it back), read it, reset a workshop's centre from its readings, set its door check.
    if (action === 'handoff') handoff(s, prefs);
    else if (['pull', 'take', 'back', 'adjust', 'read', 'set', 'band', 'more', 'leave'].includes(action)) {
      const said = company.act(s.co, action, action === 'adjust' && Number.isFinite(value) ? clamp(Math.round(value), 0, 100) : value, extra);
      const sample = state.co.at;
      if (action === 'read' && s.journey && s.co.readsN > state.co.readsN && sample.epoch === state.co.shops[sample.shop].epoch) {
        const row = s.journey.current;
        row.reads++;
        row.bestRead = Math.min(row.bestRead, Math.abs(sample.gauge - company.MARK - sample.off));
      }
      if (said) say(s, said[0], said[1]);
      // A silent press gives Jo's speaking slot back to the current action list.
      else if (action !== 'adjust' && !s.co.closing) say(s, 'start');
    }
    if (Number.isInteger(s.co.firstSteady)) first(s, 'steady');
    return s;
  }
  switch (action) {
    case 'open': openBench(s); break;
    case 'adjust':
      if (b.phase === 'open' && Number.isFinite(value)) {
        const next = clamp(Math.round(value), 0, 100);
        if (next !== b.gauge) { b.gauge = next; b.moved = true; b.failed = false; }
      }
      break;
    case 'test':
      test(s);
      if (s.salvage > state.salvage && autoBuyEnabled(s, prefs)) {
        const said = s.said;
        buyAffordable(s);
        s.said = said;
      }
      break;
    case 'next':
      if (b.phase === 'lit' && !s.coach) s.bench = unit(s, s.stage === 0 ? 'lesson' : 'street', b.kind, 0);
      break;
    case 'handoff': handoff(s, prefs); break;
    case 'skip':
      // Watching Mina can always be cut short; her question cannot. Her solo can be left to her too.
      if (s.coach && s.coach.step < 3) { s.coach.step = 2; s.coach.until = s.t + 1; }
      else if (s.solo) { s.solo.phase = 2; s.solo.start = s.t + 1 - 3 * s.solo.step; s.solo.end = s.t + 1; }
      break;
    case 'stay':
      // The crew that has just learned a wrinkle stays where it is.
      if (s.fresh.crew >= 0) s.fresh = { crew: -1, tr: 0 };
      break;
    case 'method':
      if (s.stage >= 1 && !s.late && (value === 'a' || value === 'b') && s.method !== value) { s.method = value; say(s, 'method_' + value); }
      break;
    case 'policy':
      if (s.stage === 2 && (value === 'a' || value === 'b') && s.policy !== value) { s.policy = value; say(s, 'policy_' + value); }
      break;
    case 'buy':
      if (buy(s, value, extra)) s.helpers.manualBuys++;
      break;
    case 'suggest':
      // Use the offer the player pressed. A settlement can change which offer ranks first.
      if (helperAccess(s).suggestion && prefs?.suggestion !== false && buy(s, value, extra)) s.helpers.suggestedBuys++;
      break;
    case 'send':
      if (send(s, value, extra)) s.helpers.manualSends++;
      break;
    case 'a':
    case 'b':
      if (s.late) s.late = v1.act(s.late, action);
      break;
  }
  wake(s, prefs);
  return s;
}

// `away`: the time passed with nobody at the page. It matters to the Company only (company.js says how).
export function advance(state, seconds, away = false, preferences = {}) {
  if (state.done || !Number.isFinite(seconds) || seconds <= 0) return state;
  const s = structuredClone(state);
  const until = Math.min(Number.MAX_SAFE_INTEGER, s.t + ms(seconds));
  // Check once when Inez is enabled, then only when a settlement changes the purse.
  const autoBuy = autoBuyEnabled(s, preferences);
  if (autoBuy && !s.helpers.autoBuyActive) buyAffordable(s);
  s.helpers.autoBuyActive = autoBuy;
  // An idle crew has no event to wake it when the dispatcher is switched on.
  if (s.stage >= 1 && !s.late && !s.co) wake(s, preferences);
  for (;;) {
    const at = nextEvent(s);
    if (at > until) break;
    s.t = at;
    fire(s, preferences);
  }
  s.t = until;
  if (s.co && !s.late) {
    let ticks = Math.floor((until - s.coT) / 1000);
    while (ticks > 0) {
      // Jo names the first decision once: with the player at the page, twenty seconds in or later, if no sample
      // has been pulled, she points at the workshop that sends the most back. It follows the state, not the length
      // of the step: a player who was away hears it in the first second back.
      const due = !away && !s.co.told && s.co.pulls === 0 && s.co.changes === 0;
      const first = Math.max(0, FIRST - (s.coT - s.marks[3]) / 1000);
      if (due && first <= ticks) {
        if (first > 0) { company.advance(s.co, first, false); s.coT += first * 1000; ticks -= first; }
        s.co.told = true;
        if (s.co.changes === 0 && s.co.count < company.GOAL) { const v = company.view(s.co); say(s, 'coFirst', v.suggest ? v.suggest.shop + 1 : 1); s.said.at = s.coT; }
        continue;
      }
      const before = s.co.changes, heard = [], used = company.advance(s.co, ticks, away, heard, preferences.foreman === true);
      s.coT += used * 1000; ticks -= used;
      // What the line itself says: a reset's verdict from its next 40, the count met, a change of method (the last wins the slot).
      for (const [k, a] of heard) { say(s, k, a); s.said.at = s.coT; }
      if (s.co.changes > before) { say(s, 'coMethod', company.METHODS[s.co.changes - 1].shop + 1); s.said.at = s.coT; }
    }
    if (Number.isInteger(s.co.firstSteady)) first(s, 'steady');
  }
  stamp(s, preferences);
  if (trucks(s)) {
    let ticks = Math.floor((until - s.nwT) / 1000);
    while (ticks > 0) {
      // Jo points at the first road once, with the player at the page, fifteen seconds in, if no truck has gone.
      const first = Math.max(0, NW_FIRST - (s.nwT - s.marks[4]) / 1000);
      if (!away && !s.nw.told && s.nw.trips === 0 && first <= ticks) {
        if (first > 0) { network.advance(s.nw, first); s.nwT += first * 1000; ticks -= first; }
        s.nw.told = true;
        const best = network.view(s.nw).best;
        say(s, 'nwFirst', best ? best.road + 1 : 1); s.said.at = s.nwT;
        continue;
      }
      // The third road, the bigger truck and the goal are said at the second they come.
      const [roads, room, done] = network.phase(s.nw);
      const used = network.advance(s.nw, ticks);
      s.nwT += used * 1000; ticks -= used;
      const [roads2, room2, done2] = network.phase(s.nw);
      if (roads2 > roads) { say(s, 'nwRoad', roads2); s.said.at = s.nwT; }
      if (room2 > room) { say(s, 'nwBigger', room2); s.said.at = s.nwT; }
      if (done2 && !done) { say(s, 'nwDone'); s.said.at = s.nwT; }
    }
  } else if (s.nw && s.stage === 4) s.nwT = until;
  if (s.late) {
    const stage = s.late.stage;
    s.late = v1.advance(s.late, seconds);
    if (s.late.stage !== stage) s.stage = s.late.stage;
    if (s.late.done) {
      s.done = true;
      s.t = Math.round(s.late.elapsed * 1000);
      s.marks[6] = s.marks[6] || s.t;
      chapterEnd(s, 6, 'finish');
    }
  }
  return s;
}

// What one crew makes in a minute at its present speed, less what comes back. It does not follow one bench starting
// or stopping, and it does not count the player's own hands.
const crewPace = (s, c) => c.w.reduce((sum, w) => sum + 60000 / cycleMs(s, 0, false, s.method === 'b', w.skill), 0) * (100 - flawRate(s, c).total) / 100;
const round1 = n => Math.round(n * 10) / 10;
// A purchase seen before it is made: lamps a minute and comebacks in a hundred, now and after, for the crew it is for
// (a hire) or for every crew (a tool, a new crew). Worked from the rules on a copy; nothing is spent.
function preview(s, what, index = 0) {
  const after = structuredClone(s);
  after.coins = after.salvage = Number.MAX_SAFE_INTEGER;
  buy(after, what, index);
  const one = what === 'hands';
  const pace = (x, crews) => round1(crews.reduce((sum, c) => sum + crewPace(x, c), 0));
  const back = (x, crews) => Math.round(crews.reduce((sum, c) => sum + flawRate(x, c).total, 0) / Math.max(1, crews.length));
  const pick = x => (one ? [x.crews[index]] : x.crews);
  return { rate: [pace(s, pick(s)), pace(after, pick(after))], back: [back(s, pick(s)), back(after, pick(after))] };
}

function offersFor(s) {
  if (s.stage < 1 || s.late) return [];
  const offers = [];
  const offer = (what, index, cost, have, cur) => {
    if (cost !== null) offers.push({ what, index, cost, have, cur, ...preview(s, what, index) });
  };
  s.crews.forEach((c, i) => offer('hands', i, priceOf(s, 'hands', i), s.coins, 'coins'));
  offer('crew', 0, priceOf(s, 'crew'), s.coins, 'coins');
  offer('jig', 0, priceOf(s, 'jig'), s.salvage, 'parts');
  offer('gauge', 0, priceOf(s, 'gauge'), s.salvage, 'parts');
  return offers;
}

const gain = o => (o.rate[1] - o.rate[0]) / o.cost;
function bestAffordable(offers) {
  return offers.filter(o => o.have >= o.cost && gain(o) > 0).sort((x, y) => gain(y) - gain(x))[0];
}

function buyAffordable(s) {
  const o = bestAffordable(offersFor(s));
  if (o) buy(s, o.what, o.index);
}

// Everything the page and the scripted players read that is not stored: prices, what can be done now, rates.
export function view(s, preferences = {}) {
  const late = s.late ? v1.view(s.late) : null;
  const places = s.stage === 1 ? [0] : s.stage === 2 ? TOWN : [];
  const pile = [0, 0, 0];
  for (const site of places) for (const tr of [1, 2]) pile[tr] += s.sites[site].flag[tr];
  // The pace is what the placed crews make in a minute at their present speed, less what comes back: it does not
  // follow one bench starting or stopping, and it does not count the player's own hands.
  let rate = 0, busy = 0, benches = 0;
  for (const c of s.crews) {
    benches += c.w.length;
    const placed = c.to < 0 && c.site >= 0 && !complete(s, c.site);
    for (const w of c.w) {
      if (w.task === 1 || w.task === 3) busy++;
    }
    if (placed) rate += crewPace(s, c);
  }
  const total = places.reduce((sum, site) => sum + SITES[site].n, 0);
  const done = places.reduce((sum, site) => sum + s.sites[site].done, 0);
  const source = benchSource(s);
  // A crew with nothing it can do where it stands is idle: not sent yet, its district finished, or only units it
  // cannot do left there. (Every bench is offered work before this is read, so an empty bench means none.)
  const idleCrews = s.crews.map((c, i) => (s.stage === 2 && c.to < 0 && c.w.every(w => w.task === 0) ? i : -1)).filter(i => i >= 0);
  const crewsAt = TOWN.map(site => s.crews.filter(c => c.to === site || (c.to < 0 && c.site === site)).length);
  const free = TOWN.filter(site => s.stage === 2 && isOpen(s, site) && !complete(s, site) && crewsAt[site - 1] < SHARE)
    .sort((x, y) => crewsAt[x - 1] - crewsAt[y - 1] || x - y);
  // An idle crew that has somewhere else to go: its own district does not count.
  const sendable = idleCrews.filter(i => free.some(site => site !== s.crews[i].site));
  // A crew without a district can have work available while waiting for a manual assignment.
  const crewState = s.crews.map((c, i) => (c.to >= 0 ? 'walking' : !idleCrews.includes(i) ? 'working' :
    c.site >= 0 && !complete(s, c.site) ? 'stuck' : sendable.includes(i) ? 'idle' : 'done'));
  // The one routing decision: a crew that has just learned a wrinkle, and the districts where that wrinkle waits.
  let route = null;
  if (s.stage === 2 && s.fresh.crew >= 0 && s.crews[s.fresh.crew]) {
    const c = s.crews[s.fresh.crew], here = c.to >= 0 ? c.to : c.site;
    const sites = TOWN.filter(site => site !== here && isOpen(s, site) && !complete(s, site) && s.sites[site].flag[s.fresh.tr] > 0 &&
      standing(s, site, c) < SHARE).sort((x, y) => s.sites[y].flag[s.fresh.tr] - s.sites[x].flag[s.fresh.tr] || x - y);
    if (sites.length) route = { crew: s.fresh.crew, tr: s.fresh.tr, here, sites, waiting: sites.map(site => s.sites[site].flag[s.fresh.tr]) };
  }
  // Purchases on offer, each with what it changes, and the one to suggest: the best pace for its price among those
  // that can be paid for now, else the one nearest to being paid for.
  const offers = offersFor(s);
  // What the two settings on Grow change, in numbers: the crews' pace as set now and as it would be switched.
  const paceAll = x => round1(x.crews.reduce((sum, c) => sum + crewPace(x, c), 0));
  const flip = { a: 'b', b: 'a' };
  const turn = s.stage >= 1 && s.stage <= 2 ? { method: [paceAll(s), paceAll({ ...s, method: flip[s.method] })], policy: [paceAll(s), paceAll({ ...s, policy: flip[s.policy] })] } : null;
  const suggest = bestAffordable(offers) ?? offers.filter(o => gain(o) > 0).sort((x, y) => y.have / y.cost - x.have / x.cost)[0] ?? null;
  // The next thing that opens: a district on trust, and the next tool on parts.
  const nextSite = s.stage === 2 ? TOWN.find(site => !isOpen(s, site)) ?? null : null;
  const unlock = {
    district: nextSite === null ? null : { site: nextSite, have: s.trust, need: SITES[nextSite].trust },
    tool: s.stage >= 1 && !s.late && priceOf(s, 'jig') !== null ? { what: 'jig', have: s.salvage, need: priceOf(s, 'jig') } : null,
  };
  const waiting = [];
  if (!s.done) {
    if (canHandoff(s)) waiting.push('handoff');
    if (pile[1] + pile[2] > 0) waiting.push('pile');
    if (s.back.some(u => teaches(s, u))) waiting.push('back');
    if (route) waiting.push('route');
    else if (crewState.includes('idle')) waiting.push('send');
    if (s.coach?.step === 3 && s.bench.phase === 'open') waiting.push('coach');
    if (trucks(s)) { if (network.view(s.nw).home && !network.view(s.nw).done) waiting.push('truck'); }
    else if (late && !s.late.order && !late.canHandoff) waiting.push('order');
  }
  return {
    late, places, pile, piled: pile[1] + pile[2] + s.back.filter(u => teaches(s, u)).length, back: s.back.length, wear: wearOf(s), discount: discount(s),
    flaw: s.crews.map(c => flawRate(s, c)), rate: Math.round(rate * 10) / 10, busy, benches, total, done,
    co: s.co && !s.late ? company.view(s.co, preferences.foreman === true) : null,
    // Chapter 5: the trucks' view when they are the rules in play; `rules5` says which rules chapter 5 runs on.
    nw: trucks(s) ? network.view(s.nw) : null, rules5: s.stage === 4 && s.nw ? (s.nw.on ? 'roads' : 'round1') : null,
    canHandoff: canHandoff(s), source, idleCrews, sendable, free, crewsAt, waiting, crewState, route, offers, turn, suggest, unlock, helpers: helperAccess(s),
    crewRate: s.crews.map(c => round1(crewPace(s, c))),
    // How far along each bench is, 0 to 1, for the bars on the page.
    work: s.crews.map(c => c.w.map(w => (w.task === 0 ? 0 :
      clamp(1 - (w.end - s.t) / (w.task === 2 ? INSPECT : cycleMs(s, w.kind, w.via, w.buy, w.skill) * (w.task === 3 ? 1.5 : 1)), 0, 1)))),
    cycle: [cycleMs(s, 0, false), cycleMs(s, 1, false)],
    quality: [0, 1].map(k => workQuality(s, k, false, s.method === 'b')),
    price: {
      hands: s.crews.map((c, i) => priceOf(s, 'hands', i)), crew: priceOf(s, 'crew'),
      jig: priceOf(s, 'jig'), gauge: priceOf(s, 'gauge'),
      // The step after the one on offer, so a jump in price is seen before it is met.
      then: { hands: s.crews.map((c, i) => reduced(s, PRICE.hands[i][c.hands + 1])), jig: PRICE.jig[s.jig + 1] ?? null, gauge: PRICE.gauge[s.gauge + 1] ?? null },
    },
    soloEta: s.solo ? (s.solo.end - s.t) / 1000 : 0,
    coachEta: s.coach && s.coach.step < 3 ? (s.coach.until - s.t + (2 - s.coach.step) * COACH_STEP) / 1000 : 0,
    canSkip: Boolean((s.coach && s.coach.step < 3) || s.solo),
    lockEta: s.bench.until > s.t ? (s.bench.until - s.t) / 1000 : 0,
    benchWait: benchWait(s),
  };
}

function benchWait(s) {
  const b = s.bench;
  if (b.until <= s.t) return null;
  return { fill: clamp(1 - (b.until - s.t) / (b.phase === 'hold' ? HOLD : LOCK), 0, 1),
    queue: b.phase === 'hold' && b.src !== 'guide' };
}

// What changed while nobody was looking, for the note a returning player reads. Counters only; nothing is decided here.
export function summary(before, after) {
  const v = view(after);
  // Chapters 4 to 7: what each resource moved by, and whether an order is still on its way.
  const late = {};
  if (after.late && before.late && !trucks(after)) for (const key of v1Resources) if (after.late[key] !== before.late[key]) late[key] = after.late[key] - before.late[key];
  return {
    seconds: Math.round((after.t - before.t) / 1000), lit: after.lit - before.lit, coins: after.coins - before.coins,
    salvage: after.salvage - before.salvage, trust: after.trust - before.trust, flagged: after.flagged - before.flagged,
    back: after.back.length,
    orders: after.late && before.late ? after.late.completed.reduce((a, b) => a + b, 0) - before.late.completed.reduce((a, b) => a + b, 0) : 0,
    late, running: Boolean(after.late?.order) && !trucks(after), waiting: v.waiting,
    // The Company: the workshop Jo held the line at during this absence (-1: none), and what the line delivered before that.
    hold: after.co && !after.late && before.co ? after.co.shops.findIndex((shop, i) => company.need(shop) && !company.need(before.co.shops[i])) : -1,
    made: after.co && !after.late && before.co ? Math.floor(after.co.count / 1000) - Math.floor(before.co.count / 1000) : 0,
    // Chapter 5 on the trucks: crates delivered while away (the truck that was out comes home; none leaves).
    crates: trucks(after) && before.nw ? after.nw.count - before.nw.count : 0,
  };
}

// A round 1 save, continued here. The old key is only read. Chapter and people carry over; the new counters start
// where a player of that chapter would plausibly stand.
export function migrate(old) {
  const o = v1.restore(old);
  if (!o) return null;
  if (o.order && (o.stage === 1 || o.stage === 2)) {
    // An order on its way has no place in the new street or town: it lands now, and the lamps it took go back
    // on the shelf. (The old order records the packing seconds they saved, not their number; the largest count
    // that saves that much is returned.)
    for (const [key, n] of Object.entries(o.order.gain)) o[key] += n;
    o.completed[o.stage]++;
    const packed = lamps => Math.round(lamps * (2 + o.skill[0] + o.skill[1]) / 4);
    o.ready += [3, 2, 1, 0].find(lamps => packed(lamps) === o.order.support[0]) ?? 0;
    o.order = null;
  }
  const s = create(o.seed);
  s.t = Math.round(o.elapsed * 1000);
  s.journey = newJourney('catchup', o.stage, s.t);
  s.std = o.skill.map(n => (n === 2 ? 90 : n === 1 ? 60 : 0));
  s.shown = o.skill.map(n => (n ? NEED : 0));
  s.hand.n = o.manual;
  s.hand.sum = o.manual * 75;
  s.recovered = s.salvage = o.parts;
  if (o.stage === 0) {
    if (o.solo) s.coachDone = true, s.habit = 'confident';
    s.bench = unit(s, 'lesson', (s.seed + s.shown[0] + s.shown[1]) % 2, 0);
    return s;
  }
  s.coachDone = true;
  s.habit = 'confident';
  for (const k of [0, 1]) s.std[k] = Math.max(s.std[k], 60);
  s.stage = Math.min(o.stage, 3);
  s.bench = unit(s, 'street', 0, 0);
  s.crews.push(crew());
  s.marks[1] = s.t;
  s.coins = o.cash; s.trust = o.trust;
  const fill = (site, n) => { s.sites[site].next = s.sites[site].done = n; s.lit += n; };
  if (o.stage === 1) {
    fill(0, Math.min(45, 1 + 15 * o.completed[1]) + o.ready);      // a lamp on the shelf lights a house
    s.crews[0].site = 0;
  } else {
    fill(0, SITES[0].n);
    s.learn[1] = LESSONS; s.jig = 2; s.crews[0].hands = 2; s.crews[0].w.push(worker(1));
    s.marks[2] = s.t; s.trust += 35; s.coins += 40;
    if (o.stage === 2) fill(1, Math.min(130, 45 * o.completed[2]) + o.ready);
    else {
      for (const site of TOWN) fill(site, SITES[site].n);
      s.learn[2] = LESSONS; s.stage = o.stage; s.done = o.done;
      for (let i = 3; i <= o.stage; i++) s.marks[i] = s.t;
      s.late = structuredClone(o);
    }
  }
  if (s.crews.length) { s.crews[0].learn = [...s.learn]; s.crews[0].tol = 45; }
  if (s.stage >= 2) { s.helpers.legacyDispatch = true; s.helpers.legacySuggestion = true; }
  wake(s);
  return s;
}

const natural = n => Number.isSafeInteger(n) && n >= 0;
function restoreJourney(s) {
  const j = s.journey;
  const record = row => row && typeof row === 'object' && Object.keys(blankChapter()).every(key => natural(row[key])) && row.best <= 100;
  if (!j || !Array.isArray(j.chapters) || j.chapters.length !== 7 ||
      !j.chapters.every(row => row === null || record(row)) || !record(j.current) ||
      !natural(j.since) || j.since > s.t || !natural(j.streak) || !natural(j.bestStreak) ||
      !Array.isArray(j.exact) || !j.exact.every(job => EXACT_JOBS.includes(job)) ||
      !j.firsts || !j.notices || [j.firsts, j.notices].some(o => typeof o !== 'object' || Array.isArray(o))) return newJourney('catchup', s.stage, s.t);
  const card = j.card;
  return { ...j, card: card && Object.hasOwn(CHAPTER_CARDS, card.kind) && card.stage === s.stage &&
    natural(card.page) && card.page < CHAPTER_CARDS[card.kind] ? card : null };
}
// Every key of a new run with the same kind of value, all the way down, then the ranges that matter. A key this
// build does not know (a later 2.x build wrote it) is left alone and kept.
function shaped(data, like) {
  if (like === null) return true;
  if (Array.isArray(like)) return Array.isArray(data) && data.length === like.length && data.every((d, i) => shaped(d, like[i]));
  if (typeof like === 'object') {
    return data && typeof data === 'object' && !Array.isArray(data) &&
      Object.keys(like).every(key => key in data && shaped(data[key], like[key]));
  }
  return typeof like === 'number' ? Number.isSafeInteger(data) && data >= -1 : typeof data === typeof like;
}
const WORKER = worker(), CREW = { site: 0, to: 0, walk: 0, hands: 0, tol: 0, learn: [0, 0, 0], w: null };
// A save written by build 2.0.0 has no returned units, no wear and no crew tolerances: it gets the values a run of
// that build would plausibly hold. Nothing it had is changed.
function upgrade(data) {
  const d = { back: [], made: 0, flawed: 0, worn: 0, lesson: { crew: -1, site: -1, was: 0, now: 0, at: 0 }, fresh: { crew: -1, tr: 0 }, ...data };
  d.helpers = restoreHelpers(d);
  if (Array.isArray(d.sites)) d.sites = d.sites.map(site => (site && typeof site === 'object' ? { hand: 0, ...site } : site));
  if (d.bench && typeof d.bench === 'object') d.bench = { crew: -1, cause: 0, ...d.bench };
  if (Array.isArray(d.crews)) {
    d.crews = d.crews.map((c, i) => (c && typeof c === 'object' ?
      { tol: i === 0 ? 45 : 22, learn: Array.isArray(d.learn) ? [...d.learn] : [0, 0, 0], ...c,
        w: Array.isArray(c.w) ? c.w.map(w => (w && typeof w === 'object' ? { site: -1, ...w } : w)) : c.w } : c));
  }
  return d;
}

function restoreHelpers(data) {
  const h = data.helpers;
  const steps = Array.isArray(data.crews) ? data.crews : [];
  // Previous saves did not record whether a purchase came from Grow or the suggestion button. One
  // spent upgrade is enough evidence to keep the old button, without crediting manual or helper counts.
  const purchases = [data.jig, data.gauge, steps.length - 1, ...steps.map(c => c?.hands)]
    .filter(n => natural(n) && n > 0).length;
  const legacy = !h || typeof h !== 'object' || Array.isArray(h);
  return {
    ...(legacy ? {} : h),
    manualBuys: natural(h?.manualBuys) ? h.manualBuys : 0,
    suggestedBuys: natural(h?.suggestedBuys) ? h.suggestedBuys : 0,
    manualSends: natural(h?.manualSends) ? h.manualSends : 0,
    // A save from before helpers that already reached the town keeps the button even with nothing bought.
    legacySuggestion: (purchases > 0 || natural(data.stage) && data.stage >= 2) && legacy || h?.legacySuggestion === true,
    legacyDispatch: natural(data.stage) && data.stage >= 2 && legacy || h?.legacyDispatch === true,
    autoBuyActive: h?.autoBuyActive === true,
  };
}
export function restore(data) {
  if (!data || typeof data !== 'object' || (data.v !== 2 && data.v !== 3)) return null;
  // A save from builds 2.0 to 2.2 (v 2) is this build's state without a Company: one already in the old chapter 4
  // or later keeps `late` and finishes on the frozen rules.
  data = { co: null, coT: 0, nw: null, nwT: 0, ...upgrade(data), v: 3 };
  const like = create(1);
  const { bench, crews, coach, solo, late, said, back, ...rest } = data;
  const base = { ...like }; for (const key of ['bench', 'crews', 'coach', 'solo', 'late', 'said', 'back']) delete base[key];
  delete base.journey; // optional and restored independently
  if (!shaped(rest, base) || data.stage > 6 || data.jig > 9 || data.gauge > 2 || !(data.habit in HABIT)) return null;
  if (!['a', 'b'].includes(data.method) || !['a', 'b'].includes(data.policy) || data.learn.some(n => n > LESSONS)) return null;
  if (!said || typeof said.k !== 'string' || !/^\w+$/.test(said.k) || !Number.isFinite(said.a) || !natural(said.at)) return null;
  // `rest` is only where the piece is drawn: any whole number loads (build 2.1.0 could store one below zero).
  if (!Number.isSafeInteger(bench?.rest) || !shaped({ ...bench, rest: 0 }, like.bench) || !['closed', 'open', 'hold', 'lit'].includes(bench.phase) || bench.gauge > 100 ||
      !['lesson', 'guide', 'street', 'pile', 'rush', 'back'].includes(bench.src) || ![6, 12].includes(bench.band) || bench.kind > 1 ||
      bench.cause > 3 || bench.crew > 3) return null;
  if (!Array.isArray(back) || back.length > 64 || !back.every(u => u && [u.site, u.crew, u.cause, u.kind].every(natural) &&
      u.site < SITES.length && u.crew < 4 && u.cause >= 1 && u.cause <= 3 && u.kind <= 1)) return null;
  if (!Array.isArray(crews) || crews.length > 4 || (data.stage > 0) !== (crews.length > 0)) return null;
  for (const c of crews) {
    if (!c || !Array.isArray(c.w) || c.w.length !== Math.ceil(c.hands / 2) + 1 || c.hands > PRICE.hands[0].length || !shaped({ ...c, w: null, site: 0, to: 0 }, CREW)) return null;
    if (c.tol > 100 || c.tol < 0 || c.learn.some(n => n > LESSONS || n < 0)) return null;
    if (![c.site, c.to].every(n => Number.isInteger(n) && n >= -1 && n < SITES.length)) return null;
    if (!c.w.every(w => shaped(w, WORKER) && w.task <= 3 && w.trait <= 2 && w.skill <= 1 && (!w.task || w.end > data.t))) return null;
  }
  if (data.sites.some((site, i) => site.next > SITES[i].n || site.done > site.next)) return null;
  if (data.fresh.crew >= crews.length || data.fresh.tr > 2 || data.fresh.tr < 0 || data.lesson.crew > 3 || data.lesson.site >= SITES.length) return null;
  if (coach !== null && (!coach || data.stage !== 0 || ![0, 1].includes(coach.unit) || !natural(coach.step) || coach.step > 3 || !natural(coach.until))) return null;
  if (solo !== null && (!solo || data.stage !== 0 || !Number.isSafeInteger(solo.start) || !natural(solo.step) || !solo.step ||
      solo.end !== solo.start + 3 * solo.step || solo.end <= data.t || !natural(solo.phase) || solo.phase > 2)) return null;
  const co = data.co;
  if (co !== null && (!company.restore(co) || data.stage < 3 || !natural(data.coT) || data.coT > data.t || (late === null && data.t - data.coT >= 1000))) return null;
  // Chapters 1 to 3 have neither. Chapter 4 is the Company (co) or, for a save from before it, the frozen rules (late):
  // one of them, never both. From chapter 5 on the frozen rules run, and a Company that was played stays as a record.
  if (data.stage < 3 ? late !== null || co !== null : data.stage === 3 ? (late === null) === (co === null) : late === null) return null;
  if (late !== null && (!v1.restore(late) || late.stage !== data.stage || late.done !== data.done)) return null;
  if (late === null && data.done) return null;
  // Chapter 5's trucks (build 2.5.0): only beside the frozen rules, from chapter 5 on; while they are the rules in
  // play their clock stands within a second of the run's once loaded.
  const nw = data.nw;
  if (!natural(data.nwT) || data.nwT > data.t) return null;
  if (nw !== null && (!network.restore(nw) || data.stage < 4 || late === null)) return null;
  // Time the trucks did not see (the save was played on by an older build, which runs chapter 5 on the round 1
  // rules) stays with those rules: the network takes up from now.
  if (nw !== null && nw.on && data.stage === 4 && !data.done && data.t - data.nwT >= 1000) data.nwT = data.t;
  data.journey = restoreJourney(data);
  return structuredClone(data);
}
