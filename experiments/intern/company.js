// Chapter 4, the Company: the rules of the line. Pure and in whole numbers, so one long step equals many short ones.
// Three workshops ship units. Each unit lands at an offset from the mark, drawn from the workshop's centre and spread.
// The player pulls samples, reads them at the bench, corrects a workshop's centre from its readings and sets the
// band it checks its own work to. Units: counts in thousandths of a unit, offsets in thousandths of a gauge unit.
export const GOAL = 2_100_000;          // good units delivered (thousandths)
export const CUSTOMER = 12;             // the customer's band, the same as the player's bench
export const BANDS = [0, 4, 8, 12, 16]; // 0: the workshop checks nothing
export const TRAY = 3;
export const MARK = 50;                 // where a true unit rests on the bench gauge
export const CAP = 24_000;              // a centre drifts no further than this
export const CHART = 12;                // readings kept for the chart
export const COST = 4;                  // a unit that comes back costs the workshop this many units' time again
export const REDO = 1;                  // a unit the workshop catches itself costs it this many units' time again
export const STOP = 15;                 // seconds a workshop stands still while its centre is reset
// rate: thousandths of a unit attempted a second. spread: of the work. eye: the error of the workshop's own check.
// wear: the centre moves by this much each time the workshop has made `every` more units (a tool wears, a stop
// slips): between those moments it stands still. start: where the centre stands at the handoff.
const SHOPS = [
  { rate: 2200, spread: 3500, eye: 1500, wear: 7000, every: 260_000, start: 0 },
  { rate: 1760, spread: 5000, eye: 3000, wear: -8000, every: 200_000, start: 7000 },
  { rate: 1320, spread: 6000, eye: 1000, wear: 7000, every: 170_000, start: -2000 },
];
// A new method arrives twice: which workshop, and what it changes. The centre jumps: the new way is not yet set.
export const METHODS = [
  { at: GOAL / 3, shop: 2, spread: 3000, eye: 2500, wear: 6000, every: 220_000, jump: 9000 },
  { at: 2 * GOAL / 3, shop: 0, spread: 5500, eye: 1000, wear: -7000, every: 200_000, jump: -8000 },
];

const natural = n => Number.isSafeInteger(n) && n >= 0;
const whole = n => Number.isSafeInteger(n);
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

export function create(seed, shops = 3) {
  return {
    count: 0, changes: 0, pulls: 0, seed: seed >>> 0, tray: [], at: null, sets: 0, readsN: 0, told: false,
    shops: SHOPS.slice(0, shops).map(d => ({ rate: d.rate, spread: d.spread, eye: d.eye, wear: d.wear, every: d.every, next: d.every, centre: d.start,
      band: 0, good: 0, back: 0, made: 0, reads: [], fresh: 0, sum: 0, held: false, stop: 0 })),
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
  const made = Math.floor(shop.rate * 1000 / (1000 + COST * q + REDO * (1000 - g - q)));
  return [made, Math.floor(made * g / 1000), Math.floor(made * q / 1000)];
}

const limit = co => (co.changes < METHODS.length ? METHODS[co.changes].at : GOAL);
function methodChange(co) {
  while (co.changes < METHODS.length && co.count >= METHODS[co.changes].at) {
    const m = METHODS[co.changes++], shop = co.shops[m.shop];
    if (!shop) continue;
    Object.assign(shop, { spread: m.spread, eye: m.eye, wear: m.wear, every: m.every, next: shop.made + m.every, centre: clamp(shop.centre + m.jump, -CAP, CAP),
      reads: [], fresh: 0, sum: 0, held: false });
  }
}
// Seconds of the line. While the player is away no centre moves, and only a workshop whose standard was set from
// readings (since its last change of method) keeps shipping: leaving never costs, and never plays the chapter either.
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
    // workshop's next wear, or the end of a reset. Those seconds are taken singly.
    let n = left;
    if (gain > 0) n = Math.min(n, Math.floor((limit(co) - 1 - co.count) / gain));
    working.forEach((shop, i) => {
      if (shop.stop > 0) n = 0;
      else if (!away && each[i][0] > 0 && Math.abs(shop.centre) < CAP) n = Math.min(n, Math.floor((shop.next - 1 - shop.made) / each[i][0]));
    });
    n = Math.max(1, n);
    working.forEach((shop, i) => {
      const [made, good, back] = each[i];
      shop.made += n * made; shop.good += n * good; shop.back += n * back;
      if (shop.stop > 0) shop.stop--;
      // Wear is work done under the player's eye: while away the centre stays where it was left.
      if (away) shop.next += n * made;
      else while (shop.made >= shop.next) { shop.next += shop.every; shop.centre = clamp(shop.centre + shop.wear, -CAP, CAP); }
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

// The player's moves. Returns what was said (a key and a number) or null.
export function act(co, key, a, b) {
  const shop = co.shops[a];
  switch (key) {
    case 'pull':
      if (!shop || co.count >= GOAL || co.tray.length + (co.at ? 1 : 0) >= TRAY) return null;
      co.tray.push({ shop: a, off: clamp(Math.round((shop.centre + Math.round(shop.spread * draw(co.seed, co.pulls++) / 1000)) / 1000), -MARK, MARK) + 0 });   // + 0: never a negative zero, which a save would not give back
      return null;
    case 'take':
      if (co.at || !co.tray.length) return null;
      co.at = { ...co.tray.shift(), gauge: 0, moved: false };   // the gauge starts at the end: a reading is always the player's
      return null;
    case 'adjust':
      if (!co.at || !natural(a) || a > 100) return null;
      co.at.gauge = a; co.at.moved = true;
      return null;
    case 'read': {
      if (!co.at || !co.at.moved) return null;
      const from = co.shops[co.at.shop], value = co.at.gauge - MARK;
      co.readsN++;
      // A reading taken before the workshop changed its method tells nothing about the new one.
      if (from) { from.reads = [...from.reads, value].slice(-CHART); from.fresh++; from.sum += value; }
      const said = ['coRead', (co.at.shop + 1) * 1000 + Math.abs(value - co.at.off)];
      co.at = null;
      return said;
    }
    case 'set': {
      if (!shop || !shop.fresh) return null;
      const shift = Math.round(shop.sum / shop.fresh);
      shop.centre = clamp(shop.centre - shift * 1000, -CAP, CAP);
      const one = shop.fresh === 1;
      shop.fresh = 0; shop.sum = 0; shop.held = true; shop.stop = STOP; co.sets++;   // the chart keeps its dots
      return [one ? 'coSetOne' : 'coSet', (a + 1) * 1000 + Math.min(999, Math.abs(shift))];
    }
    case 'band':
      if (!shop || !BANDS.includes(b) || shop.band === b) return null;
      shop.band = b;
      return [b ? 'coBand' : 'coNoCheck', (a + 1) * 1000 + b];
  }
  return null;
}

const per100 = (good, back) => (good + back > 0 ? Math.round(100 * back / (good + back)) : 100);
export function view(co) {
  const done = co.count >= GOAL;
  const shops = co.shops.map((shop, i) => {
    const [, good, back] = second(shop);
    const n = shop.fresh;
    return {
      // rate: what it ships now (nothing while its centre is being reset). run: what it ships when it is running.
      rate: shop.stop > 0 ? 0 : good, run: good, lost: 100 - Math.round(100 * good / shop.rate), back: per100(good, back), stop: shop.stop, band: shop.band, held: shop.held, reads: shop.reads, fresh: n,
      // What a correction from the readings so far would be, and how far off it may still be: one reading is the
      // unit, not the workshop.
      proposal: n ? { shift: Math.round(shop.sum / n), give: Math.max(1, Math.round(shop.spread / 1000 / Math.sqrt(n))), n } : null,
      bands: BANDS.map(band => { const [, g, q] = second(shop, band); return { band, rate: g, back: per100(g, q) }; }),
      waiting: co.tray.filter(unit => unit.shop === i).length + (co.at?.shop === i ? 1 : 0),
    };
  });
  // The one thing worth doing now: read what waits; else the workshop with the most coming back gets a sample, a
  // correction once three readings stand, or a better band.
  const worst = shops.map((shop, i) => i).sort((x, y) => shops[y].back - shops[x].back || shops[x].rate - shops[y].rate || x - y)[0];
  let suggest = null;
  if (!done) {
    const ready = shops.findIndex(shop => shop.fresh >= 3);
    const better = shops.findIndex(shop => shop.held && shop.bands.some(o => o.rate > shop.run * 1.05 && o.band !== shop.band));
    const started = shops.findIndex(shop => shop.fresh > 0);
    if (co.at) suggest = { what: 'read', shop: co.at.shop };
    else if (ready >= 0) suggest = { what: 'set', shop: ready };
    else if (co.tray.length) suggest = { what: 'take', shop: co.tray[0].shop };
    else if (started >= 0) suggest = { what: 'pull', shop: started };
    else if (shops[worst].back >= 3 || !shops[worst].held) suggest = { what: 'pull', shop: worst };
    else if (better >= 0) suggest = { what: 'band', shop: better, band: shops[better].bands.slice().sort((x, y) => y.rate - x.rate)[0].band };
    else suggest = { what: 'pull', shop: shops.map((shop, i) => i).sort((x, y) => shops[x].rate / co.shops[x].rate - shops[y].rate / co.shops[y].rate)[0] };
  }
  return { goal: GOAL, count: co.count, done, shops, tray: co.tray.length, room: TRAY - co.tray.length - (co.at ? 1 : 0), at: co.at,
    rate: shops.reduce((sum, shop) => sum + shop.rate, 0), suggest, canHandoff: done };
}

export function restore(co) {
  if (!co || typeof co !== 'object' || !natural(co.count) || co.count > GOAL || !natural(co.changes) || co.changes > METHODS.length ||
      !natural(co.pulls) || !natural(co.seed) || !natural(co.sets) || !natural(co.readsN) || typeof co.told !== 'boolean') return false;
  const unit = u => u && natural(u.shop) && u.shop < co.shops.length && whole(u.off) && Math.abs(u.off) <= MARK;
  if (!Array.isArray(co.shops) || co.shops.length < 2 || co.shops.length > SHOPS.length) return false;
  if (!Array.isArray(co.tray) || co.tray.length > TRAY || !co.tray.every(unit)) return false;
  if (co.at !== null && !(unit(co.at) && natural(co.at.gauge) && co.at.gauge <= 100 && typeof co.at.moved === 'boolean' && co.tray.length < TRAY)) return false;
  return co.shops.every(s => s && natural(s.rate) && s.rate > 0 && s.rate <= 5000 && natural(s.spread) && s.spread >= 500 && s.spread <= 12000 &&
    natural(s.eye) && s.eye >= 200 && s.eye <= 8000 && whole(s.wear) && Math.abs(s.wear) <= CAP && natural(s.every) && s.every >= 1000 && natural(s.next) && whole(s.centre) && Math.abs(s.centre) <= CAP &&
    BANDS.includes(s.band) && natural(s.good) && natural(s.back) && natural(s.made) && natural(s.fresh) && whole(s.sum) &&
    typeof s.held === 'boolean' && natural(s.stop) && s.stop <= STOP && Array.isArray(s.reads) && s.reads.length <= CHART && s.reads.every(r => whole(r) && Math.abs(r) <= MARK));
}
