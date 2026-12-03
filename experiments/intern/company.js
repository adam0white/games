// Chapter 4, the Company: the rules of the line. Pure and in whole numbers, so one long step equals many short ones.
// Three workshops ship units. Each unit lands at an offset from the mark, drawn from the workshop's centre and spread.
// The player pulls samples, reads them at the bench, corrects a workshop's centre from its readings and sets the
// band it checks its own work to. Units: counts in thousandths of a unit, offsets in thousandths of a gauge unit.
export const GOAL = 1_860_000;          // good units delivered (thousandths)
export const CUSTOMER = 12;             // the customer's band, the same as the player's bench
export const BANDS = [0, 4, 8, 12, 16]; // 0: the workshop checks nothing
export const TRAY = 3;
export const MARK = 50;                 // where a true unit rests on the bench gauge
export const CAP = 40_000;              // a centre moves no further than this: there a workshop ships nothing good
export const CHART = 12;                // readings kept for the chart
export const COST = 4;                  // a unit that comes back costs the workshop this many units' time again
export const REDO = 2;                  // a unit the workshop catches itself costs it this many units' time again
export const LOOK = 150;                 // a door check takes this much of a unit's time (thousandths) for every unit made
export const STOP = 5;                  // seconds a workshop stands still while its centre is reset
export const BATCH = 40_000;            // the line's numbers are counted over the last finished batch of this many made
export const RUN = 5;                   // this many readings in a row on one side of the mark is a sign
export const HARD = 4;                  // a unit redone or sent back wears the tool like one unit and this many more
export const SURE = 2;                  // readings since a sign began before the strip offers the reset (one, when it is far out)
// rate: thousandths of a unit attempted a second. spread: of the work. eye: the error of the workshop's own check.
// Between events a centre stands still. An event moves it in one step: a tool wears out after `every` units of work
// (a unit redone or sent back counts as 1 + HARD) and the centre steps by `wear`; a new method steps it by `jump`. A step always goes further from the mark, on the side
// the centre already sits (`lean` when it sits exactly on the mark): neglect never walks a centre back.
const SHOPS = [
  { rate: 2200, spread: 5000, eye: 1500, wear: 15000, every: 730_000, lean: 1, start: 0 },
  { rate: 1760, spread: 5500, eye: 2500, wear: 16000, every: 640_000, lean: -1, start: 15000 },
  { rate: 1320, spread: 6000, eye: 1500, wear: 17000, every: 560_000, lean: 1, start: 0 },
];
// A new method arrives twice: which workshop, and what it changes. The centre steps: the new way is not yet set.
export const METHODS = [
  { at: GOAL / 3, shop: 2, spread: 4500, eye: 2000, wear: 14000, every: 620_000, jump: 11000 },
  { at: 2 * GOAL / 3, shop: 0, spread: 6000, eye: 1500, wear: 17000, every: 680_000, jump: 16000 },
];

const natural = n => Number.isSafeInteger(n) && n >= 0;
const whole = n => Number.isSafeInteger(n);
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

export const scatter = shop => Math.round(2 * shop.spread / 1000);   // the chart's band: where nearly all of a settled workshop's units land
const side = shop => (shop.centre > 0 ? 1 : shop.centre < 0 ? -1 : shop.lean);
const step = (shop, by) => { shop.centre = clamp(shop.centre + side(shop) * by, -CAP, CAP); };

export function create(seed, shops = 3) {
  return {
    count: 0, changes: 0, pulls: 0, seed: seed >>> 0, tray: [], at: null, sets: 0, readsN: 0, told: false, signs: false,
    shops: SHOPS.slice(0, shops).map(d => {
      const shop = { rate: d.rate, spread: d.spread, eye: d.eye, wear: d.wear, every: d.every, lean: d.lean, worn: 0, centre: d.start,
        band: 0, good: 0, back: 0, made: 0, reads: [], fresh: 0, seen: 0, epoch: 0, judge: null, held: false, stop: 0, bm: 0, bg: 0, bb: 0, bs: 0, lg: 0, lb: 0, ls: 1 };
      // The batch "before the handoff": what this workshop was doing when the line was handed over.
      const [made, good, back] = second(shop);
      shop.ls = Math.ceil(BATCH / made); shop.lg = good * shop.ls; shop.lb = back * shop.ls;
      return shop;
    }),
  };
}

// The normal curve, by a fixed polynomial (no engine's own exp is trusted to the last digit; results are rounded).
function phi(z) {
  const x = Math.abs(z) / Math.SQRT2, t = 1 / (1 + 0.3275911 * x);
  const erf = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}
const memo = new Map();
// Of 1000 units attempted: how many are shipped good, and how many are shipped and come back. The rest the workshop
// caught at its own check and did again. The check reads each unit with the workshop's own error.
export function shares(centre, spread, eye, band) {
  const key = centre + '|' + spread + '|' + eye + '|' + band;
  let got = memo.get(key);
  if (got) return got;
  const N = 96, c = centre / 1000, sd = spread / 1000, e = eye / 1000;
  let good = 0, bad = 0, total = 0;
  for (let i = 0; i < N; i++) {
    const z = -4 + 8 * (i + 0.5) / N, x = c + sd * z, w = Math.exp(-z * z / 2);
    const pass = band ? phi((band - x) / e) - phi((-band - x) / e) : 1;
    total += w;
    if (Math.abs(x) <= CUSTOMER) good += w * pass; else bad += w * pass;
  }
  got = [Math.round(1000 * good / total), Math.round(1000 * bad / total)];
  if (memo.size > 20000) memo.clear();
  memo.set(key, got);
  return got;
}
// What one second makes at a workshop: [attempted, good, came back] in thousandths of a unit.
export function second(shop, band = shop.band, centre = shop.centre) {
  const [g, q] = shares(centre, shop.spread, shop.eye, band);
  const made = Math.floor(shop.rate * 1000 / (1000 + (band ? LOOK : 0) + COST * q + REDO * (1000 - g - q)));
  return [made, Math.floor(made * g / 1000), Math.floor(made * q / 1000)];
}

// A tool wears only under the player's eye, and not once the centre is at the end of its travel (nothing is left to move).
const wears = (shop, away) => !away && Math.abs(shop.centre) < CAP;
const limit = co => (co.changes < METHODS.length ? METHODS[co.changes].at : GOAL);
function methodChange(co) {
  while (co.changes < METHODS.length && co.count >= METHODS[co.changes].at) {
    const m = METHODS[co.changes++], shop = co.shops[m.shop];
    if (!shop) continue;
    step(shop, m.jump);
    Object.assign(shop, { spread: m.spread, eye: m.eye, wear: m.wear, every: m.every, worn: 0, fresh: 0, held: false, judge: null, epoch: shop.epoch + 1 });
  }
}
// Seconds of the line. While the player is away no centre moves, and only a workshop the player has read or reset
// (since its last change of method) keeps shipping: leaving never costs, and never plays the chapter either.
// Returns the seconds used: all of them, or fewer when a method changed (the caller calls again with the rest).
export function advance(co, ticks, away = false) {
  let left = ticks;
  while (left > 0 && co.count < GOAL) {
    const working = co.shops.filter(shop => !away || shop.held);
    const each = working.map(shop => (shop.stop > 0 ? [0, 0, 0] : second(shop)));
    const gain = each.reduce((sum, one) => sum + one[1], 0);
    // Away, the count stops one second short of the next change of method and of the goal: those are the player's.
    if (away && gain > 0 && co.count + gain >= limit(co)) return ticks;
    // A stretch in which nothing changes is taken at once: up to the second before a threshold of the count, a
    // workshop's next wear, the end of its batch, or the end of a reset. Those seconds are taken singly.
    let n = left;
    if (gain > 0) n = Math.min(n, Math.floor((limit(co) - 1 - co.count) / gain));
    working.forEach((shop, i) => {
      if (shop.stop > 0) n = 0;
      else if (wears(shop, away)) n = Math.min(n, Math.floor((shop.every - 1 - shop.worn) / (each[i][0] + HARD * (each[i][0] - each[i][1]))));
    });
    n = Math.max(1, n);
    working.forEach((shop, i) => {
      const [made, good, back] = each[i];
      shop.made += n * made; shop.good += n * good; shop.back += n * back;
      if (shop.stop > 0) shop.stop--;
      // The numbers the line shows are counted, not foreseen: they change when a batch is finished. A stretch may
      // finish several: the open one after `first` seconds, then whole ones of `whole` seconds each.
      const first = made > 0 ? Math.ceil((BATCH - shop.bm) / made) : Infinity;
      if (n < first) { shop.bm += n * made; shop.bg += n * good; shop.bb += n * back; shop.bs += n; }
      else {
        const whole = Math.ceil(BATCH / made), full = Math.floor((n - first) / whole), rest = n - first - full * whole;
        if (full > 0) { shop.lg = good * whole; shop.lb = back * whole; shop.ls = whole; }
        else { shop.lg = shop.bg + first * good; shop.lb = shop.bb + first * back; shop.ls = shop.bs + first; }
        shop.bm = rest * made; shop.bg = rest * good; shop.bb = rest * back; shop.bs = rest;
      }
      // Wear is work done under the player's eye: while away the centre stays where it was left.
      if (wears(shop, away)) {
        shop.worn += n * (made + HARD * (made - good));
        if (shop.worn >= shop.every) { shop.worn = 0; step(shop, shop.wear); }
      }
    });
    co.count = Math.min(GOAL, co.count + n * gain);
    const before = co.changes;
    methodChange(co);
    left -= n;
    if (co.changes > before) return ticks - left;   // the caller says so at this second, then carries on
  }
  return ticks;
}

// A unit's offset, drawn from the workshop as it stands: a fixed draw for the run's seed and the pull's number.
function draw(seed, n) {
  let a = (seed ^ Math.imul(n + 1, 0x9E3779B1)) >>> 0, sum = 0;
  for (let i = 0; i < 6; i++) {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    sum += ((t ^ (t >>> 14)) >>> 0) % 2001;
  }
  return Math.round((sum - 6000) * 1000 / 1414);   // about a standard normal, in thousandths
}

// The readings that count: those taken since the workshop's last reset or change of method (at most the chart's).
const freshOf = shop => shop.reads.slice(shop.reads.length - Math.min(shop.fresh, shop.reads.length));
// A sign that something changed, read from the dots alone. The newest dots that sit on one side of the mark are one
// run. `out`: a dot of that run lies outside the workshop's ordinary scatter; the readings from that dot on are the
// estimate. `run`: the run is RUN dots long; the whole run is the estimate. Else there is no sign, and a dot on the
// other side ends one.
export function sign(shop) {
  const reads = freshOf(shop), band = scatter(shop);
  if (!reads.length || reads[reads.length - 1] === 0) return null;
  const way = Math.sign(reads[reads.length - 1]);
  let from = reads.length - 1;
  while (from > 0 && Math.sign(reads[from - 1]) === way) from--;
  const far = reads.findIndex((r, i) => i >= from && Math.abs(r) > band);
  if (far < 0 && reads.length - from < RUN) return null;
  const used = reads.slice(far >= 0 ? far : from);
  // A dot half as far again as the band is no accident: one such reading is enough to act on.
  const wide = used.some(r => Math.abs(r) * 2 > band * 3);
  return { kind: far >= 0 ? 'out' : 'run', n: used.length, shift: Math.round(used.reduce((sum, r) => sum + r, 0) / used.length), far: wide, sure: wide || used.length >= SURE };
}
const giveOf = (shop, n) => Math.max(1, Math.round(shop.spread / 1000 / Math.sqrt(n)));
// What a reset would do now: from the sign's readings, or with no sign from every reading that counts.
function proposal(shop) {
  const got = sign(shop);
  if (got) return { ...got, give: giveOf(shop, got.n) };
  const reads = freshOf(shop);
  return reads.length ? { kind: 'none', n: reads.length, shift: Math.round(reads.reduce((sum, r) => sum + r, 0) / reads.length), give: giveOf(shop, reads.length) } : null;
}
const stale = (co, unit) => unit.epoch !== co.shops[unit.shop].epoch;

// The player's moves. Returns what was said (a key and a number) or null.
export function act(co, key, a, b) {
  const shop = co.shops[a];
  switch (key) {
    case 'pull': {
      if (!shop || co.count >= GOAL) return null;
      if (co.tray.length + (co.at ? 1 : 0) >= TRAY) {
        // A full tray never stops a pull while it holds a unit that can no longer tell anything: that one goes back.
        const old = co.tray.findIndex(unit => stale(co, unit));
        if (old < 0) return null;
        co.tray.splice(old, 1);
      }
      co.tray.push({ shop: a, epoch: shop.epoch, off: clamp(Math.round((shop.centre + Math.round(shop.spread * draw(co.seed, co.pulls++) / 1000)) / 1000), -MARK, MARK) + 0 });   // + 0: never a negative zero, which a save would not give back
      return null;
    }
    case 'take': {
      // The unit asked for by workshop, else the first that can still tell something.
      if (co.at || !co.tray.length) return null;
      const live = unit => !stale(co, unit);
      let i = natural(a) ? co.tray.findIndex(unit => unit.shop === a && live(unit)) : -1;
      if (i < 0) i = co.tray.findIndex(live);
      if (i < 0) return null;
      co.at = { ...co.tray.splice(i, 1)[0], gauge: 0, moved: false };   // the gauge starts at the end: a reading is always the player's
      return null;
    }
    case 'back':
      // Put a unit back on the line: the one on the gauge (-1) or one on the tray. It costs nothing.
      if (a === -1) { if (!co.at) return null; co.at = null; return null; }
      if (!natural(a) || a >= co.tray.length) return null;
      co.tray.splice(a, 1);
      return null;
    case 'adjust':
      if (!co.at || !natural(a) || a > 100) return null;
      co.at.gauge = a; co.at.moved = true;
      return null;
    case 'read': {
      if (!co.at || !co.at.moved) return null;
      const i = co.at.shop, from = co.shops[i], value = co.at.gauge - MARK, old = stale(co, co.at), miss = Math.abs(value - co.at.off);
      co.at = null;
      co.readsN++;
      // A unit pulled before the workshop was reset or changed its method tells nothing about it now.
      if (old) return ['coStale', (i + 1) * 1000];
      const before = sign(from);
      from.reads = [...from.reads, value].slice(-CHART); from.fresh++; from.seen = co.readsN; from.held = true;
      // Jo judges a reset by what the workshop does after it: two readings on, she says whether its centre was off.
      if (from.judge && --from.judge.left === 0) {
        const { was, now } = from.judge;
        from.judge = null;
        return [now + 2000 <= was ? 'coHelped' : now >= was + 2000 ? 'coHurt' : 'coSame', (i + 1) * 1000 + Math.min(999, Math.round(now / 1000))];
      }
      const after = sign(from);
      if (after && !before && !co.signs) { co.signs = true; return [after.kind === 'out' ? 'coSignOut' : 'coSignRun', (i + 1) * 1000]; }
      // While the chart still shows a sign, a dot inside the band is not a reason to leave the workshop alone.
      if (after && !miss) return ['coReadSign', (i + 1) * 1000];
      return [miss ? 'coReadOff' : 'coRead', (i + 1) * 1000 + miss];
    }
    case 'set': {
      const plan = shop && proposal(shop);
      if (!plan) return null;
      const was = Math.abs(shop.centre);
      shop.centre = clamp(shop.centre - plan.shift * 1000, -CAP, CAP);
      shop.judge = { was, now: Math.abs(shop.centre), left: 2 };
      shop.fresh = 0; shop.held = true; shop.stop = STOP; shop.epoch++; co.sets++;   // the chart keeps its dots
      return ['coSet', (a + 1) * 1000 + Math.min(999, Math.abs(plan.shift))];
    }
    case 'band':
      if (!shop || !BANDS.includes(b) || shop.band === b) return null;
      shop.band = b;
      return [b ? 'coBand' : 'coNoCheck', (a + 1) * 1000 + b];
  }
  return null;
}

const per100 = (good, back) => (good + back > 0 ? Math.round(100 * back / (good + back)) : 100);
// Everything the line shows is counted from the last finished batch or worked from the player's own readings. No
// number here follows a centre the player has not measured: a step shows in the dots first, in the counts a batch later.
export function view(co) {
  const done = co.count >= GOAL;
  const shops = co.shops.map((shop, i) => {
    const plan = proposal(shop), run = Math.floor(shop.lg / shop.ls);
    // Where the player's readings put the centre; on the mark when there are none.
    const guess = plan ? clamp(plan.shift * 1000, -CAP, CAP) : 0;
    return {
      // rate: what it shipped a second over its last batch (nothing while its centre is being reset).
      rate: shop.stop > 0 ? 0 : run, run, back: per100(shop.lg, shop.lb), batch: [Math.round((shop.lg + shop.lb) / 1000), Math.round(shop.lb / 1000)],
      stop: shop.stop, band: shop.band, held: shop.held, reads: shop.reads, fresh: Math.min(shop.fresh, shop.reads.length), scatter: scatter(shop), seen: shop.seen,
      sign: plan && plan.kind !== 'none' ? plan.kind : null, proposal: plan, tool: Math.round(shop.every / 1000),
      // What each door check would do if the centre is where the readings put it.
      bands: BANDS.map(band => { const [, g, q] = second(shop, band, guess); return { band, rate: g, back: per100(g, q) }; }),
      waiting: co.tray.filter(unit => unit.shop === i && !stale(co, unit)).length + (co.at?.shop === i && !stale(co, co.at) ? 1 : 0),
    };
  });
  const tray = co.tray.map(unit => ({ shop: unit.shop, stale: stale(co, unit) }));
  const room = TRAY - co.tray.length - (co.at ? 1 : 0) + (tray.some(unit => unit.stale) ? 1 : 0);
  // The one thing worth doing now. A reading waits: take it. A chart shows a sign: sample that workshop until the
  // reset is sure enough, then reset. A workshop nobody has read sends many back: sample it. A door check would
  // help: set it. Otherwise nothing needs the player, and a routine sample of the workshop read longest ago is offered.
  let suggest = null;
  if (!done) {
    const ids = shops.map((shop, i) => i);
    const alarm = ids.filter(i => shops[i].sign).sort((x, y) => Math.abs(shops[y].proposal.shift) - Math.abs(shops[x].proposal.shift) || x - y)[0] ?? -1;
    const ready = ids.find(i => shops[i].sign && shops[i].proposal.sure) ?? -1;
    const blind = ids.filter(i => !shops[i].fresh && shops[i].back >= 6).sort((x, y) => shops[y].back - shops[x].back || x - y)[0] ?? -1;
    const here = shop => shop.bands.find(o => o.band === shop.band).rate;
    const better = ids.find(i => shops[i].held && !shops[i].sign && shops[i].bands.some(o => o.rate > here(shops[i]) * 1.05)) ?? -1;
    const live = tray.some(unit => !unit.stale);
    if (co.at) suggest = { what: 'read', shop: co.at.shop };
    else if (ready >= 0) suggest = { what: 'set', shop: ready };
    else if (alarm >= 0) suggest = shops[alarm].waiting ? { what: 'take', shop: alarm } : room > 0 ? { what: 'pull', shop: alarm, why: 'sign' } : { what: 'take', shop: tray.find(unit => !unit.stale).shop };
    else if (live) suggest = { what: 'take', shop: tray.find(unit => !unit.stale).shop };
    else if (blind >= 0) suggest = { what: 'pull', shop: blind, why: 'back' };
    else if (better >= 0) suggest = { what: 'band', shop: better, band: shops[better].bands.slice().sort((x, y) => y.rate - x.rate)[0].band };
    else suggest = { what: 'pull', shop: ids.sort((x, y) => shops[x].seen - shops[y].seen || x - y)[0], why: 'calm' };
  }
  return { goal: GOAL, count: co.count, done, shops, tray, room, at: co.at ? { ...co.at, stale: stale(co, co.at) } : null,
    rate: shops.reduce((sum, shop) => sum + shop.rate, 0), suggest, canHandoff: done };
}

export function restore(co) {
  if (!co || typeof co !== 'object' || !natural(co.count) || co.count > GOAL || !natural(co.changes) || co.changes > METHODS.length ||
      !natural(co.pulls) || !natural(co.seed) || !natural(co.sets) || !natural(co.readsN) || typeof co.told !== 'boolean' || typeof co.signs !== 'boolean') return false;
  const unit = u => u && natural(u.shop) && u.shop < co.shops.length && natural(u.epoch) && whole(u.off) && Math.abs(u.off) <= MARK;
  if (!Array.isArray(co.shops) || co.shops.length < 2 || co.shops.length > SHOPS.length) return false;
  if (!Array.isArray(co.tray) || co.tray.length > TRAY || !co.tray.every(unit)) return false;
  if (co.at !== null && !(unit(co.at) && natural(co.at.gauge) && co.at.gauge <= 100 && typeof co.at.moved === 'boolean' && co.tray.length < TRAY)) return false;
  const judged = j => j === null || (j && natural(j.was) && j.was <= CAP && natural(j.now) && j.now <= CAP && (j.left === 1 || j.left === 2));
  return co.shops.every(s => s && natural(s.rate) && s.rate > 0 && s.rate <= 5000 && natural(s.spread) && s.spread >= 500 && s.spread <= 12000 &&
    natural(s.eye) && s.eye >= 200 && s.eye <= 8000 && natural(s.wear) && s.wear <= CAP && natural(s.every) && s.every >= 1000 && natural(s.worn) && whole(s.centre) && Math.abs(s.centre) <= CAP &&
    (s.lean === 1 || s.lean === -1) && BANDS.includes(s.band) && natural(s.good) && natural(s.back) && natural(s.made) && natural(s.fresh) && natural(s.seen) && natural(s.epoch) && judged(s.judge) &&
    [s.bm, s.bg, s.bb, s.bs, s.lg, s.lb].every(natural) && natural(s.ls) && s.ls >= 1 &&
    typeof s.held === 'boolean' && natural(s.stop) && s.stop <= STOP && Array.isArray(s.reads) && s.reads.length <= CHART && s.reads.every(r => whole(r) && Math.abs(r) <= MARK));
}
