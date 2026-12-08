// Chapter 4, the Company: the rules of the line. Pure and in whole numbers, so one long step equals many short ones.
// Three workshops ship units. Each unit lands at an offset from the mark, drawn from the workshop's centre and spread.
// The player pulls samples, reads them at the bench, corrects a workshop's centre from its readings and sets the
// band it checks its own work to. Units: counts in thousandths of a unit, offsets in thousandths of a gauge unit.
export const GOAL = 1_600_000;          // good units delivered (thousandths)
export const CUSTOMER = 12;             // the customer's band, the same as the player's bench
export const BANDS = [0, 4, 8, 12, 16]; // 0: the workshop checks nothing
export const TRAY = 3;
export const MARK = 50;                 // where a true unit rests on the bench gauge
export const CAP = 40_000;              // a centre moves no further than this: there a workshop ships nothing good
export const CHART = 12;                // readings kept for the chart
export const COST = 8;                  // a unit that comes back costs the workshop this many units' time again
export const REDO = 2;                  // a unit the workshop catches itself costs it this many units' time again
export const LOOK = 150;                 // a door check takes this much of a unit's time (thousandths) for every unit made
export const STOP = 5;                  // seconds a workshop stands still while its centre is reset
export const BATCH = 40_000;            // the line's numbers are counted over the last finished batch of this many made
export const RUN = 5;                   // this many readings in a row on one side of the mark is a sign
export const HARD = 4;                  // a unit redone or sent back wears the tool like one unit and this many more
export const LEVEL = 4;                 // a workshop is failing when this many of its last 40 made came back
export const FLOOR = 28;                // or when fewer than this many of its last 40 made went out good
export const SURE = 2;                  // dots after the one outside the band before the strip offers the reset
export const FOREMAN_READS = 3;          // accurate hand readings whose evidence the player has judged
const FOREMAN_INTERVAL = 4;             // active seconds between foreman samples anywhere on the line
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
const learned = shop => Boolean(shop.foreman?.rule);
const FOREMAN_RULES = ['leave', 'out', 'run', 'count'];
const confirmed = plan => plan && plan.kind !== 'none' && plan.sure && plan.shift !== 0;
const leftRunning = shop => shop.foreman?.leaveSeen === shop.seen;

function trainRead(shop) {
  const record = shop.foreman ??= { pending: 0, count: 0, rule: null, reads: 0, last: null };
  record.pending = Math.min(FOREMAN_READS, record.pending + 1);
}
function discardProof(shop) {
  if (shop.foreman) shop.foreman.pending = 0;
}
function teach(shop, rule) {
  const f = shop.foreman;
  if (!f?.pending) return;
  f.count = Math.min(FOREMAN_READS, f.count + f.pending);
  if (f.count === FOREMAN_READS && !f.rule) f.rule = rule;
  discardProof(shop);
}

export const scatter = shop => Math.round(2 * shop.spread / 1000);   // the chart's band: where nearly all of a settled workshop's units land
const side = shop => (shop.centre > 0 ? 1 : shop.centre < 0 ? -1 : shop.lean);
const step = (shop, by) => { shop.centre = clamp(shop.centre + side(shop) * by, -CAP, CAP); };

export function create(seed, shops = 3, lateComebacks = false) {
  return {
    count: 0, changes: 0, pulls: 0, seed: seed >>> 0, tray: [], at: null, sets: 0, spare: 0, readsN: 0, told: false, signs: false, closing: false,
    shops: SHOPS.slice(0, shops).map(d => {
      const shop = { rate: d.rate, spread: d.spread, eye: d.eye, wear: d.wear, every: d.every, lean: d.lean, worn: 0, centre: d.start,
        band: 0, good: 0, back: 0, made: 0, reads: [], fresh: 0, seen: 0, epoch: 0, judge: null, held: false, away: false, proved: true, stop: 0, bm: 0, bg: 0, bb: 0, bs: 0, lg: 0, lb: 0, ls: 1 };
      // The batch "before the handoff": what this workshop was doing when the line was handed over.
      const [made, good, back] = second(shop);
      shop.ls = Math.ceil(BATCH / made); shop.lg = good * shop.ls; shop.lb = back * shop.ls;
      if (lateComebacks) shop.returns = { pending: null, mixed: false, work: 0, credit: 0, lastMade: made * shop.ls };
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
export function second(shop, band = shop.band, centre = shop.centre, capacity = shop.rate, returnCost = COST) {
  const [g, q] = shares(centre, shop.spread, shop.eye, band);
  const made = Math.floor(capacity * 1000 / (1000 + (band ? LOOK : 0) + returnCost * q + REDO * (1000 - g - q)));
  return [made, Math.floor(made * g / 1000), Math.floor(made * q / 1000)];
}

// A tool wears while the order is open (the count is under the goal), and not once the centre is at the end of its
// travel (nothing is left to move).
const wears = (shop, open) => open && Math.abs(shop.centre) < CAP;
const limit = co => (co.changes < METHODS.length ? METHODS[co.changes].at : GOAL);
function judgeBatch(co, shop, i, batch, said) {
  // The first 40 since a reset are its verdict: how many of them went out good, against how many did before.
  // "Helped" is said only of a workshop these 40 show steady; one still failing is told so, better or not.
  // One unit either way in 40 is no change.
  if (!shop.proved && shop.judge) {
    const now = Math.round(40 * shop.lg / batch), was = shop.judge.was;      // the just-finished batch can run a little past 40
    const fine = Math.round(shop.lb / 1000) < LEVEL && Math.round(shop.lg / 1000) >= FLOOR;
    said.push([now <= was - 2 ? 'coHurt' : !fine ? 'coShort' : now >= was + 2 ? 'coHelped' : 'coSame', (i + 1) * 10000 + now * 100 + was]);
    shop.judge = null;
  }
  const firstProof = !shop.proved;
  shop.proved = true;
  if (firstProof && co.firstSteady === undefined && steady(shop)) co.firstSteady = i;
}

// A change invalidates evidence about the old standard. It cannot recall a shipment.
function newStandard(shop) {
  shop.proved = false;
  if (shop.returns) {
    shop.returns.mixed = shop.bm > 0;
    if (shop.returns.pending) shop.returns.pending.current = false;
  } else {
    shop.bm = shop.bg = shop.bb = shop.bs = 0;
  }
}

// Close a physical lot at the first second with at least 40 made. The customer reports
// the preceding lot. Only a whole lot made under the current standard can judge it.
function lateSecond(co, shop, i, made, good, back, said) {
  const r = shop.returns;
  const owed = r.work;
  if (!shop.stop) r.work = Math.max(0, owed - shop.rate);
  // Difference of whole totals keeps partial seconds of rework independent of tick size.
  const returnWear = owed ? Math.floor(owed * HARD / COST) - Math.floor(r.work * HARD / COST) : 0;
  const wear = made + HARD * (shop.band ? made - good - back : 0) + returnWear;
  shop.made += made;
  shop.bm += made; shop.bg += good; shop.bb += back; shop.bs++;
  if (shop.bm >= BATCH) {
    const p = r.pending;
    if (p) {
      shop.good += p.good; shop.back += p.back;
      r.work = COST * p.back;
      r.credit += p.good;
      if (p.current) {
        shop.lg = p.good; shop.lb = p.back; shop.ls = p.seconds; r.lastMade = p.made;
        judgeBatch(co, shop, i, p.made, said);
      }
    }
    r.pending = { made: shop.bm, good: shop.bg, back: shop.bb, seconds: shop.bs, current: !r.mixed };
    shop.bm = shop.bg = shop.bb = shop.bs = 0;
    r.mixed = false;
  }
  const delivered = r.work ? 0 : r.credit;
  r.credit -= delivered;
  return { delivered, wear };
}

function methodChange(co) {
  while (co.changes < METHODS.length && co.count >= METHODS[co.changes].at) {
    const m = METHODS[co.changes++], shop = co.shops[m.shop];
    if (!shop) continue;
    step(shop, m.jump);
    Object.assign(shop, { spread: m.spread, eye: m.eye, wear: m.wear, every: m.every, worn: 0, fresh: 0, held: false, judge: null, epoch: shop.epoch + 1 });
    newStandard(shop);
    discardProof(shop);
  }
}
// Seconds of the line. While the player is away the line runs as it does with nobody touching it, until the first
// thing that asks for the player: a tool's wear step (the workshop is marked `away`: Jo held the line at it), a
// change of method, or a count that flags a workshop. From that second the whole line holds: nothing is made, worn
// or counted, however long the absence. It also holds once the count is met. So leaving never costs, never lets
// comebacks pile up, and never skips a decision; ten years away is the moment of the hold.
// With the player there, the line runs on after the count is met (the count stays at the goal, and tools stop
// wearing): the handoff waits for a steady line, and a batch still has to be finished to show one.
// Returns the seconds used: all of them, or fewer when something was said (pushed to `said` as [key, number]; a
// change of method is seen by the caller in `co.changes`): the caller says so at that second and calls again.
export function advance(co, ticks, away = false, said = [], foremanEnabled = false) {
  let left = ticks;
  const late = Boolean(co.shops[0].returns);
  if (co.closing) return ticks;          // the account of the chapter is on the table: the line stands until it is read
  while (left > 0) {
    const open = co.count < GOAL;
    const working = co.shops;
    if (away && (!open || working.some(shop => need(shop)))) return ticks;
    const each = working.map(shop => {
      if (shop.stop > 0) return [0, 0, 0];
      if (late) return second(shop, shop.band, shop.centre, Math.max(0, shop.rate - shop.returns.work), 0);
      return second(shop);
    });
    if (away && working.every((shop, i) => shop.stop === 0 && !shop.returns?.work && each[i][0] === 0)) return ticks;   // nothing is being made: nothing can change
    const gain = each.reduce((sum, one) => sum + one[1], 0);
    // A stretch in which nothing changes is taken at once: up to the second before a threshold of the count, a
    // workshop's next wear, the end of its batch, or the end of a reset. Those seconds are taken singly.
    let n = left;
    let foremanDue = false;
    if (!away && foremanEnabled && working.some(learned)) {
      foremanDue = true;
      n = Math.min(n, FOREMAN_INTERVAL - (co.foremanTicks ?? 0));
    }
    if (open && gain > 0) n = Math.min(n, Math.floor((limit(co) - 1 - co.count) / gain));
    working.forEach((shop, i) => {
      if (shop.stop > 0) n = 0;
      else if (wears(shop, open)) n = Math.min(n, Math.floor((shop.every - 1 - shop.worn) / (each[i][0] + HARD * (each[i][0] - each[i][1]))));
      if (shop.stop === 0 && each[i][0] > 0 && !shop.proved) n = Math.min(n, Math.ceil((BATCH - shop.bm) / each[i][0]) - 1);
    });
    n = away || late ? 1 : Math.max(1, n);     // away, the hold is looked for every second
    let delivered = late ? 0 : n * gain;
    working.forEach((shop, i) => {
      const [made, good, back] = each[i];
      let wear = n * (made + HARD * (made - good));
      if (late) {
        const result = lateSecond(co, shop, i, made, good, back, said);
        delivered += result.delivered;
        wear = result.wear;
      } else {
        shop.made += n * made; shop.good += n * good; shop.back += n * back;
        // The numbers the line shows are counted, not foreseen: they change when a batch is finished. A stretch may
        // finish several: the open one after `first` seconds, then whole ones of `whole` seconds each.
        const first = made > 0 ? Math.ceil((BATCH - shop.bm) / made) : Infinity;
        if (n < first) { shop.bm += n * made; shop.bg += n * good; shop.bb += n * back; shop.bs += n; }
        else {
          const whole = Math.ceil(BATCH / made), full = Math.floor((n - first) / whole), rest = n - first - full * whole;
          const batch = full > 0 ? made * whole : shop.bm + first * made;      // what the finished batch made: 40, and up to a second's work more
          if (full > 0) { shop.lg = good * whole; shop.lb = back * whole; shop.ls = whole; }
          else { shop.lg = shop.bg + first * good; shop.lb = shop.bb + first * back; shop.ls = shop.bs + first; }
          shop.bm = rest * made; shop.bg = rest * good; shop.bb = rest * back; shop.bs = rest;
          judgeBatch(co, shop, i, batch, said);
        }
      }
      if (shop.stop > 0) shop.stop--;
      if (wears(shop, open)) {
        shop.worn += wear;
        if (shop.worn >= shop.every) { shop.worn = 0; step(shop, shop.wear); if (away) shop.away = true; }
      }
    });
    if (open) {
      co.count = Math.min(GOAL, co.count + delivered);
      if (co.count >= GOAL) {
        const next = view(co).todo[0];
        said.push(next?.shop >= 0 ? ['coCount', (next.shop + 1) * 1000] : ['coCountOk', 0]);
      }
    }
    // Delayed returns: once the met count first finds every workshop steady with no rework left, the handoff stays
    // offered. Reports keep arriving after the count, and each would otherwise take the offer away again for seconds.
    if (late && !co.cleared && co.count >= GOAL && co.shops.every(shop => !shop.returns.work && steady(shop))) co.cleared = true;
    const before = co.changes;
    methodChange(co);
    if (foremanDue) {
      co.foremanTicks = (co.foremanTicks ?? 0) + n;
      if (co.foremanTicks >= FOREMAN_INTERVAL) {
        co.foremanTicks = 0;
        foremanRead(co);
      }
    }
    left -= n;
    if (co.changes > before || said.length) return ticks - left;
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

const giveOf = (shop, n) => Math.max(1, Math.round(shop.spread / 1000 / Math.sqrt(n)));
// The readings that count: those taken since the workshop's last reset or change of method (at most the chart's).
const freshOf = shop => shop.reads.slice(shop.reads.length - Math.min(shop.fresh, shop.reads.length));
// A sign that something changed, read from the dots alone (those since the last reset or change of method).
// `out`: a dot lies outside the workshop's ordinary scatter. That dot was picked for being far out, so it overstates
// the change: the SURE dots after it say where the centre is. If those put it nearer the mark than twice what they
// may be off by, the dot was scatter and is no sign. Else the sign stands and every dot after it is the estimate.
// `run`: the newest RUN dots sit on one side of the mark, and put the centre at least twice as far as they may be
// off by. Before the SURE dots are in, the sign stands unsure (`sure: false`) on what there is.
export function sign(shop) {
  const reads = freshOf(shop), band = scatter(shop);
  const mean = list => Math.round(list.reduce((sum, r) => sum + r, 0) / list.length) + 0;
  for (let from = 0; ;) {
    const first = reads.findIndex((r, i) => i >= from && Math.abs(r) > band);
    if (first < 0) break;
    const after = reads.slice(first + 1);
    if (after.length < SURE) return { kind: 'out', n: Math.max(1, after.length), got: after.length, shift: mean(after.length ? after : [reads[first]]), sure: false };
    if (Math.abs(mean(after.slice(0, SURE))) >= 2 * giveOf(shop, SURE)) return { kind: 'out', n: after.length, shift: mean(after), sure: true };
    from = first + 1;
  }
  if (reads.length < RUN) return null;
  const run = reads.slice(-RUN), way = Math.sign(run[0]);
  if (!way || run.some(r => Math.sign(r) !== way) || Math.abs(mean(run)) < 2 * giveOf(shop, RUN)) return null;
  let start = reads.length - RUN;
  while (start > 0 && Math.sign(reads[start - 1]) === way) start--;
  return { kind: 'run', n: reads.length - start, shift: mean(reads.slice(start)), sure: true };
}
// Why a workshop needs the player, or null. The one place that decides it: Jo, the card, the tab's badge and the
// workshop's row all read this. sign: its chart shows one. new: its method changed, or Jo held the line at it while
// the player was away, and nobody has read it since.
// back: LEVEL or more of its last 40 made came back. thin: fewer than FLOOR of them went out good.
function countFailure(shop) {
  // On its first 40 since a reset or a change: failing as soon as LEVEL of them have come back (no later one can undo that).
  // (The counts are rounded as the row shows them, so the row and the flag beside it cannot disagree.)
  const n = thousandths => Math.round(thousandths / 1000);
  if (!shop.proved) return !shop.returns && n(shop.bb) >= LEVEL ? 'back' : null;
  return n(shop.lb) >= LEVEL ? 'back' : n(shop.lg) < FLOOR ? 'thin' : null;
}
export function need(shop) {
  if (sign(shop)) return 'sign';
  if (shop.away || (!shop.held && shop.epoch > 0)) return 'new';
  return countFailure(shop);
}
// Steady: nothing above, and a batch of 40 finished since its last reset or change of method says so.
export const steady = shop => shop.proved && need(shop) === null;
// A door check so tight that the workshop, set dead on the mark, still ships fewer than FLOOR good of 40 made: the
// door itself keeps it failing, and no reset can help. The best case is used, so no centre is foreseen.
const DOORS = [4, 8, 12, 16, 0];
const of40 = (shop, band) => { const [made, good] = second(shop, band, 0); return made > 0 ? Math.round(40 * good / made) : 0; };
export const capped = shop => shop.band !== 0 && of40(shop, shop.band) < FLOOR;
const looser = shop => DOORS.slice(DOORS.indexOf(shop.band) + 1).find(band => band === 0 || of40(shop, band) >= FLOOR + 2);
const ORDER = ['sign', 'new', 'back', 'thin'];
// What a reset would do now: from the sign's readings; with no sign, from every reading that counts. With no sign
// on the chart, a failing count is the sign once three readings say which way and how far (`count`).
function proposal(shop) {
  const got = sign(shop);
  if (got) return { ...got, give: giveOf(shop, got.n) };
  const reads = freshOf(shop);
  if (!reads.length) return null;
  const mean = list => Math.round(list.reduce((sum, r) => sum + r, 0) / list.length) + 0, failing = need(shop) === 'back' || need(shop) === 'thin';
  // The count says it is off; the newest three dots say which way and how far (older ones may be from before it moved).
  if (failing && reads.length >= 3 && Math.abs(mean(reads.slice(-3))) >= 2) return { kind: 'count', n: 3, shift: mean(reads.slice(-3)), give: giveOf(shop, 3), sure: true };
  return { kind: 'none', n: reads.length, shift: mean(reads), give: giveOf(shop, reads.length), sure: true };
}
const stale = (co, unit) => unit.epoch !== co.shops[unit.shop].epoch;
const waitingAt = (co, shop) => co.tray.findIndex(unit => unit.shop === shop && !stale(co, unit));
const shipment = (good, back) => [Math.round((good + back) / 1000), Math.round(back / 1000)];
const batchGood = shop => Math.round(shop.lg / 1000);

// The player's moves. Returns what was said (a key and a number) or null.
export function act(co, key, a, b, assisted = false) {
  const shop = co.shops[a];
  if (co.closing) return null;          // the account is on the table: nothing on the line moves
  switch (key) {
    case 'pull': {
      if (!shop) return null;
      if (co.tray.length + (co.at ? 1 : 0) >= TRAY) {
        // A full tray never stops a pull while it holds a unit that can no longer tell anything: that one goes back.
        const old = co.tray.findIndex(unit => stale(co, unit));
        if (old < 0) return null;
        co.tray.splice(old, 1);
      }
      co.tray.push({ shop: a, epoch: shop.epoch, off: clamp(Math.round((shop.centre + Math.round(shop.spread * draw(co.seed, co.pulls++) / 1000)) / 1000), -MARK, MARK) + 0 });   // + 0: never a negative zero, which a save would not give back
      return null;
    }
    case 'more': {
      if (!shop || co.at) return null;
      const waiting = waitingAt(co, a);
      if (waiting < 0) act(co, 'pull', a);
      const i = waiting < 0 ? waitingAt(co, a) : waiting;
      return i < 0 ? null : act(co, 'take', a, i);
    }
    case 'take': {
      // The unit asked for by workshop, else the first that can still tell something.
      if (co.at || !co.tray.length) return null;
      let i = waitingAt(co, a);
      if (b !== undefined) {
        const unit = natural(b) ? co.tray[b] : null;
        if (!unit || unit.shop !== a || stale(co, unit)) return null;
        i = b;
      } else if (i < 0) i = co.tray.findIndex(unit => !stale(co, unit));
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
      from.reads = [...from.reads, value].slice(-CHART); from.fresh++; from.seen = co.readsN; from.held = true; from.away = false;
      if (!assisted && miss === 0) trainRead(from);
      if (!assisted && miss !== 0) discardProof(from);
      if (!assisted && miss === 0 && co.firstSteady === undefined && steady(from)) co.firstSteady = i;
      const after = sign(from);
      if (after && !before && !co.signs) { co.signs = true; return [after.kind === 'out' ? 'coSignOut' : 'coSignRun', (i + 1) * 1000]; }
      // While the chart still shows a sign, a dot inside the band is not a reason to leave the workshop alone.
      if (after && before && !miss) return ['coReadSign', (i + 1) * 1000];
      if (after && !miss) return [after.kind === 'out' ? 'coSignOut' : 'coSignRun', (i + 1) * 1000];
      return [miss ? 'coReadOff' : 'coRead', (i + 1) * 1000 + miss];
    }
    case 'set': {
      const plan = shop && proposal(shop);
      if (!plan || plan.shift === 0) return null;   // on the mark by its own dots: there is nothing to reset
      // Jo compares the next 40 with the good count on the last completed batch. A reset of a workshop that was
      // running steady was not needed. A reset offered by the list is never counted against the player.
      const [made, good, back] = second(shop);
      const offered = plan.kind !== 'none' && plan.sure;
      if (offered && !capped(shop)) teach(shop, plan.kind);
      discardProof(shop);
      if (!offered && 40 * back < LEVEL * made && 40 * good >= FLOOR * made) co.spare++;
      shop.centre = clamp(shop.centre - plan.shift * 1000, -CAP, CAP);
      shop.judge = { was: Math.min(40, batchGood(shop)) };
      newStandard(shop);
      shop.fresh = 0; shop.held = true; shop.away = false; shop.stop = STOP; shop.epoch++; co.sets++;   // the chart keeps its dots
      if (shop.foreman) delete shop.foreman.leaveSeen;
      return ['coSet', (a + 1) * 1000 + 500 - plan.shift];      // the reset as applied, signed: 500 is none
    }
    case 'band':
      if (!shop || !BANDS.includes(b) || shop.band === b) return null;
      shop.band = b;
      discardProof(shop);
      if (shop.foreman) delete shop.foreman.leaveSeen;
      // Its counts so far were made under the old door check: the first 40 under the new one are counted afresh, and
      // until they are in nothing is forecast for it and the line is not called steady.
      newStandard(shop);
      return [b ? 'coBand' : 'coNoCheck', (a + 1) * 1000 + b];
    case 'leave':
      if (shop && steady(shop)) teach(shop, 'leave');
      if (shop && learned(shop) && confirmed(proposal(shop))) {
        // Keep the last decision until a new dot can say something the player has not already seen.
        shop.foreman.leaveSeen = shop.seen;
        shop.foreman.last = 'leave';
      }
      return null;
  }
  return null;
}

function foremanCanRead(shop, row) {
  if (!learned(shop) || shop.stop > 0 || (!shop.proved && !row.need)) return false;
  if ((row.failure === 'thin' && row.door !== undefined) || row.better !== undefined) return false;
  const plan = row.proposal;
  if (confirmed(plan) && !leftRunning(shop)) return false;
  return true;
}

function foremanWatches(shop, row) {
  if (row.need || leftRunning(shop)) return false;
  const f = shop.foreman;
  if (f.rule === 'count') return true;
  return f.rule === 'leave' && f.last === 'leave' && row.steady;
}

function oneSide(shop) {
  const recent = freshOf(shop).slice(-(RUN - 1));
  return recent.length === RUN - 1 && recent[0] !== 0 && recent.every(n => Math.sign(n) === Math.sign(recent[0]));
}

function foremanPriority(shop, row) {
  if (shop.foreman.rule === 'out' && row.proposal?.kind === 'out' && !row.proposal.sure) return 0;
  if (shop.foreman.rule === 'count' && row.failure) return 0;
  if (row.need) return 1;
  if (shop.foreman.rule === 'run' && oneSide(shop)) return 2;
  return 3;
}

function foremanRead(co) {
  if (co.at || co.tray.length >= TRAY) return;
  const line = view(co, true);
  if (line.canHandoff) return;
  const automatic = line.shops.map((row, i) => ({ row, i }))
    .filter(({ row }) => row.foreman?.status === 'sampling')
    .sort((a, b) => foremanPriority(co.shops[a.i], a.row) - foremanPriority(co.shops[b.i], b.row) || a.row.seen - b.row.seen || a.i - b.i);
  if (!automatic.length) return;
  const { i } = automatic[0], shop = co.shops[i], f = shop.foreman;
  // Use the line's real draw and gauge. The temporary unit occupies a free slot and cannot displace the player's.
  act(co, 'pull', i);
  act(co, 'take', i, co.tray.length - 1);
  act(co, 'adjust', MARK + co.at.off);
  act(co, 'read', undefined, undefined, true);
  f.reads++;
  f.last = f.rule === 'leave' && steady(shop) ? 'leave' : 'sample';
}

const per100 = (good, back) => (good + back > 0 ? Math.round(100 * back / (good + back)) : 100);
// Where the counts put a workshop's centre: the distance from the mark at which it would ship what its last batch
// shipped a second. Counted, not foreseen: it follows the batch, never the centre itself.
function counted(shop) {
  const run = Math.floor(shop.lg / shop.ls);
  let lo = 0, hi = CAP;
  while (lo < hi) {
    const mid = (lo + hi) >> 1, centre = Math.round(mid / 250) * 250;
    // A late report's duration can include rework from another lot. Infer this
    // lot's centre from the fraction accepted, independent of that other work.
    const atCount = shop.returns
      ? shares(centre, shop.spread, shop.eye, shop.band)[0] * shop.returns.lastMade <= shop.lg * 1000
      : second(shop, shop.band, centre)[1] <= run;
    if (atCount) hi = mid; else lo = mid + 1;
  }
  return Math.round(lo / 250) * 250;
}
// Everything the line shows is counted from finished batches or worked from the player's own readings. No number
// here follows a centre the player has not measured: a step shows in the dots first, in the counts a batch later.
export function view(co, foremanEnabled = false) {
  const done = co.count >= GOAL;
  const shops = co.shops.map((shop, i) => {
    const plan = proposal(shop), run = Math.floor(shop.lg / shop.ls), now = !shop.returns && shop.bs > 0 ? Math.floor(shop.bg / shop.bs) : 0;
    const guess = shop.proved ? counted(shop) : 0;
    // What each door check would do, from where the last batch's count puts the centre: per second good, and
    // how many of 40 made would come back. Nothing is foreseen for a workshop still on its first 40.
    const bands = shop.proved ? BANDS.map(band => { const [m, g, q] = second(shop, band, guess); return { band, rate: g, back: per100(g, q), of40: m > 0 ? Math.round(40 * q / m) : 0 }; }) : [];
    // A door check is worth offering when it would ship clearly more than the row shows now (and more than this
    // door's own forecast, which may sit a little off the row): the margin keeps the offer from coming and going.
    const top = bands.slice().sort((x, y) => y.rate - x.rate)[0], here = bands.find(o => o.band === shop.band);
    const better = shop.held && shop.proved && !need(shop) && top.band !== shop.band && top.rate * 100 >= Math.max(run, here.rate) * 108 ? top.band : undefined;
    const row = {
      // rate: what it shipped a second over its last batch; since a reset or a change of method, over what it has
      // made since (nothing while its centre is being reset).
      rate: shop.stop > 0 ? 0 : shop.proved ? run : now, run, back: per100(shop.lg, shop.lb), batch: shop.proved ? shipment(shop.lg, shop.lb) : shipment(shop.returns ? 0 : shop.bg, shop.returns ? 0 : shop.bb),
      good: shop.proved ? batchGood(shop) : shop.returns ? 0 : Math.round(shop.bg / 1000),
      proved: shop.proved, away: shop.away, since: [Math.round(shop.bm / 1000), shop.returns ? 0 : Math.round(shop.bb / 1000)], need: need(shop), steady: steady(shop), failure: countFailure(shop),
      rework: Math.ceil((shop.returns?.work ?? 0) / shop.rate), stop: shop.stop, band: shop.band, held: shop.held, reads: shop.reads, fresh: Math.min(shop.fresh, shop.reads.length), scatter: scatter(shop), seen: shop.seen,
      sign: plan && plan.kind !== 'none' ? plan.kind : null, proposal: plan, tool: Math.round(shop.every / 1000),
      bands, better,
      waiting: co.tray.filter(unit => unit.shop === i && !stale(co, unit)).length + (co.at?.shop === i && !stale(co, co.at) ? 1 : 0),
      // best: of 40 made, how many go out good under this door check at the very best (set dead on the mark).
      // door: the looser door check to go to when this one keeps the workshop under the floor however it is set.
      best: of40(shop, shop.band), door: capped(shop) ? looser(shop) : undefined,
    };
    if (shop.foreman) {
      const { count, rule, reads, last } = shop.foreman;
      const waiting = shop.stop || (!shop.proved && !row.need) || co.at || co.tray.length >= TRAY || row.waiting || co.closing;
      let status = null;
      if (rule) {
        status = 'sampling';
        if (!foremanEnabled) status = 'off';
        else if (waiting) status = 'waiting';
        else if (!foremanCanRead(shop, row)) status = 'decision';
        else if (foremanWatches(shop, row)) status = 'watching';
      }
      row.foreman = { count, rule, reads, last, status };
    }
    return row;
  });
  const tray = co.tray.map(unit => ({ shop: unit.shop, stale: stale(co, unit) }));
  const room = TRAY - co.tray.length - (co.at ? 1 : 0) + (tray.some(unit => unit.stale) ? 1 : 0);
  const line = shops.every(shop => shop.steady);
  const rework = !co.cleared && shops.some(shop => shop.rework > 0);
  const list = done && line && rework ? [] : todo(co, shops, tray, room, done, line);
  const awaitingForeman = i => ['sampling', 'watching'].includes(shops[i]?.foreman?.status);
  const available = list.filter(item => {
    if (!awaitingForeman(item.shop)) return true;
    return item.what !== 'pull' && !(item.what === 'set' && leftRunning(co.shops[item.shop]));
  });
  if (!available.length && list[0]?.why === 'routine') {
    const next = shops.map((row, i) => ({ row, i })).filter(({ i }) => !awaitingForeman(i)).sort((a, b) => a.row.seen - b.row.seen || a.i - b.i)[0];
    if (next) available.push({ ...list[0], shop: next.i });
  }
  shops.forEach((shop, i) => {
    const at = DOORS.indexOf(shop.band), doors = [DOORS[at - 1], DOORS[at + 1]];
    const offer = list.find(item => item.shop === i && item.what === 'band')?.band;
    if (offer !== undefined) doors[DOORS.indexOf(offer) < at ? 0 : 1] = offer;
    shop.doors = doors;
  });
  const good = co.shops.reduce((sum, shop) => sum + shop.good, 0), back = co.shops.reduce((sum, shop) => sum + shop.back, 0);
  return { lateComebacks: Boolean(co.shops[0].returns), rework, goal: GOAL, count: co.count, done, shops, tray, room, at: co.at ? { ...co.at, stale: stale(co, co.at) } : null,
    // Use each workshop's last finished batch throughout a pause or while its next batch is filling.
    rate: shops.reduce((sum, shop) => sum + shop.run, 0), todo: available, suggest: available[0] ?? { what: 'none', shop: -1, why: 'none' }, need: available.find(item => item.need)?.shop ?? -1, steady: line, canHandoff: done && line && !rework, closing: co.closing,
    account: { back: Math.round(back / 1000), per: good + back > 0 ? per100(good, back) : 0, sets: co.sets, spare: co.spare, reads: co.readsN, made: Math.round((co.shops[0].returns ? good + back : co.count) / 1000) } };
}

// The one list: everything worth doing on the line now, in order, each with its workshop and its reason. Jo, the
// card, the tabs' badges and the rows' flags are all read from it (`voices`), and so is the bench's table (`table`):
// none of them works anything out for itself.
//   handoff  the count is met and every workshop is steady (why 'account': the chapter's account is on the table)
//   read     a sample is on the gauge
// Workshops failing by count go before the others. Within each group:
//   set      a workshop's dots are sure of a reset
//   take     a sample that can still tell something waits on the tray (the list knows the tray: nothing is pulled first)
//   band     why 'door': the workshop's own door check keeps it failing, however well it is set: loosen it
//   pull     a workshop needs the player (`need`: sign, new, back, thin): sample it
// and, only when nothing above is left, what is optional:
//   band     why 'better': by its last 40 another door check would ship clearly more than the row shows
//   pull     why 'proving': the count is met and the workshop is on its first 40; why 'routine': a dot from the
//            workshop read longest ago tightens its next reading
// An empty list is the only state in which anything says "nothing needs you" (with the tray full of samples that
// can tell nothing, say; while the order is open and the tray has room there is always the routine sample).
function todo(co, shops, tray, room, done, line) {
  if (done && line) return [{ what: 'handoff', shop: -1, why: co.closing ? 'account' : 'ready' }];
  const ids = shops.map((shop, i) => i), by = (x, y) => ORDER.indexOf(shops[x].need) - ORDER.indexOf(shops[y].need) || co.shops[y].lb - co.shops[x].lb || x - y;
  const needy = ids.filter(i => shops[i].need).sort(by), list = [];
  const live = tray.filter(unit => !unit.stale).map(unit => unit.shop);
  const item = (what, i, why, more) => ({ what, shop: i, why, ...(shops[i].need ? { need: shops[i].need } : {}), ...more });
  if (co.at) list.push(item('read', co.at.shop, 'gauge'));
  const capped = i => shops[i].failure === 'thin' && shops[i].door !== undefined;
  const sure = i => shops[i].sign && shops[i].proposal.sure && shops[i].proposal.shift !== 0 && !capped(i);
  const addActions = (group, trayGroup = group) => {
    for (const i of group) if (sure(i)) list.push(item('set', i, shops[i].sign));
    for (const i of trayGroup) if (live.includes(i) && !sure(i)) list.push(item('take', i, 'tray'));
    for (const i of group) if (capped(i)) list.push(item('band', i, 'door', { band: shops[i].door }));
    for (const i of group) if (!list.some(one => one.shop === i)) list.push(item('pull', i, shops[i].failure ?? shops[i].need));
  };
  // When a full tray blocks a failing workshop's next pull, handle a sample that is already waiting first.
  const urgent = needy.filter(i => shops[i].failure && (room > 0 || sure(i) || capped(i) || live.includes(i)));
  const others = needy.filter(i => !urgent.includes(i));
  addActions(urgent);
  const clearing = room <= 0 && others.some(i => shops[i].failure) ? live.find(i => !urgent.includes(i)) : undefined;
  if (clearing !== undefined) list.push(item('take', clearing, 'tray'));
  addActions(others, [...others, ...ids.filter(i => !shops[i].need)].filter(i => i !== clearing));
  if (list.length) return list;
  const better = ids.find(i => shops[i].better !== undefined) ?? -1;
  if (better >= 0) list.push(item('band', better, 'better', { band: shops[better].better, optional: true }));
  // The count is met and a workshop is on its first 40 since a reset: a dot from it shows early where the reset left it.
  const on = done ? shops.findIndex(shop => !shop.proved) : -1;
  if (on >= 0 && room > 0) list.push(item('pull', on, 'proving', { optional: true }));
  // A routine sample, of the workshop read longest ago: with nothing else to do, a dot now tightens its next reading.
  if (on < 0 && room > 0) list.push(item('pull', ids.sort((x, y) => shops[x].seen - shops[y].seen || x - y)[0], 'routine', { optional: true }));
  return list;
}

// The voices of the line, as data, all read from the one list. rows: each workshop's flag (its need, from its item
// on the list). badge: the tab the first item lives on, and how many wait there; no other tab is lit. card: the first
// item. jo: the first item too, unless something just happened on the line.
// `said`: the last thing that happened ({ k, a }), while it is still fresh. Jo repeats it only when it is about the
// workshop on screen (`focus`: the one on the bench's table; the one on the gauge), or when none is on screen.
const VERDICTS = ['coHelped', 'coHurt', 'coSame', 'coShort'];
export const about = said => (said.k === 'coCountOk' ? -1 : said.k === 'coFirst' || said.k === 'coMethod' ? said.a - 1 : Math.floor(said.a / (VERDICTS.includes(said.k) ? 10000 : 1000)) - 1);
const NONE = { what: 'none', shop: -1, why: 'none' };
export const tabOf = item => (item.what === 'read' || item.what === 'take' ? 'bench' : item.what === 'pull' || item.what === 'set' || item.what === 'band' ? 'work' : null);
// A recorded reading can be repeated only while the bench still gives that verdict.
function readFits(v, said, shop) {
  if (!['coRead', 'coReadSign', 'coSignOut', 'coSignRun'].includes(said.k)) return true;
  const panel = table(v, shop);
  if (!panel) return false;
  if (said.k === 'coRead') return panel.verdict === 'none' || panel.verdict === 'zero';
  if (!['out', 'run', 'wait', 'zeroSign'].includes(panel.verdict)) return false;
  return said.k === 'coReadSign' || panel.plan.kind === (said.k === 'coSignOut' ? 'out' : 'run');
}
const adviceFits = (first, said, shop) =>
  (said.k !== 'coFirst' || (first.what === 'pull' && first.shop === shop)) &&
  (said.k !== 'coCount' || first.shop === shop);
export function voices(v, focus = -1, said = null) {
  const first = v.todo[0] ?? NONE;
  const rows = v.shops.map((shop, i) => v.todo.find(item => item.shop === i && item.need)?.need ?? null);
  const tab = tabOf(first);
  const badge = { tab, n: tab === 'bench' ? v.tray.length : tab === 'work' ? Math.max(1, rows.filter(Boolean).length) : 0 };
  const on = v.at ? v.at.shop : focus;
  const who = said ? about(said) : -1;
  const heard = said && said.k.startsWith('co') && (who < 0 || who >= v.shops.length || on < 0 || who === on) && adviceFits(first, said, who) && readFits(v, said, who);
  return { rows, badge, card: first, jo: heard ? { event: true, k: said.k, a: said.a, shop: who } : { event: false, item: first } };
}

// The words of the voices: which line each says, and with what numbers. The page passes its own `t` (key, values ->
// text) and `rate` (thousandths a second -> text) and prints what comes back; check.mjs passes the word tables.
// The kind of an item is its line: one for the card (name and note) and the same one for Jo.
export const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n);
export const kindOf = (v, item) => (item.what !== 'pull' ? (item.what === 'band' ? item.why : item.what === 'handoff' ? 'handoff' : item.what)
  : item.why === 'new' && v.shops[item.shop].away ? 'held' : item.why === 'back' && !v.shops[item.shop].proved ? 'backEarly' : item.why);
// One item worded: its kind, the line's values, and what Jo says first when the count is met.
function worded(v, item, t, rate) {
  const kind = kindOf(v, item), sh = v.shops[item.shop];
  const door = b => (b ? '±' + b : t('coDoorNone'));
  const vars = !sh ? { m: v.goal / 1000, level: LEVEL, floor: FLOOR } : {
    n: item.shop + 1, back: sh.batch[1], good: sh.good, made: sh.since[0], early: sh.since[1], level: LEVEL, floor: FLOOR,
    shift: sh.proposal ? signed(-sh.proposal.shift) : '', k: sh.proposal?.n ?? 0, give: sh.proposal?.give ?? 0, stop: STOP,
    from: door(sh.band), to: door(item.band ?? sh.band), best: sh.best, a: rate(sh.run), b: item.what === 'band' ? rate(sh.bands.find(o => o.band === item.band)?.rate ?? 0) : '',
  };
  // The count is met and something still stands between the line and the handoff: Jo says so first.
  const lead = v.done && !item.optional && item.what !== 'handoff' && kind !== 'none' ? t('joMet') + ' ' : '';
  const wording = kind === 'proving' && v.lateComebacks ? 'provingLate' : kind;
  return { kind, wording, vars, lead, note: kind === 'sign' ? 'coDoNote_sign_' + sh.sign : 'coDoNote_' + wording };
}
export function words(v, t, rate, focus = -1, said = null) {
  const got = voices(v, focus, said), item = got.card, card = worded(v, item, t, rate), jo = got.jo.event ? null : worded(v, got.jo.item, t, rate);
  return {
    rows: got.rows.map((need, i) => (need ? t('coFlag_' + (need === 'new' && v.shops[i].away ? 'held' : need), { level: LEVEL, floor: FLOOR }) : '')),
    badge: got.badge,
    card: { name: t('coDo_' + card.kind, card.vars), note: t(card.note, card.vars), act: item.what === 'none' ? '' : item.what === 'handoff' ? 'handoff' : [item.what, item.shop, item.band ?? ''].join('-'), why: item.why, optional: Boolean(item.optional) },
    jo: jo ? t('jo_' + jo.wording, { ...jo.vars, lead: jo.lead }) : null,
    event: got.jo.event ? got.jo : null, kind: jo ? jo.kind : card.kind, item: jo ? got.jo.item : item,
  };
}

export function handoffStatus(v, t) {
  const m = v.goal / 1000;
  if (v.steady && v.rework) return t('coGoalRework');
  if (v.steady) return t('coGoalSteady', { m, level: LEVEL, floor: FLOOR });
  const failing = v.todo.find(item => v.shops[item.shop]?.failure)?.shop;
  const planned = v.todo[0]?.shop;
  const i = failing ?? (v.shops[planned]?.steady === false ? planned : v.shops.findIndex(shop => !shop.steady));
  const sh = v.shops[i], failure = sh.failure;
  const vars = { m, n: i + 1, level: LEVEL, floor: FLOOR };
  if (failure) return t(failure === 'thin' ? 'coGoalThin' : 'coGoalBack', vars);
  return t(!sh.proved && !sh.need ? 'coGoalProving' : 'coGoalDone', vars);
}

// The bench's table for one workshop: what its dots say (a line and its numbers) and which of the table's buttons
// comes first. Read from the same list: 'set' when the list offers its reset, 'door' when it offers the looser door,
// 'more' when it asks for a sample, else 'leave'.
export function table(v, i) {
  const sh = v.shops[i], plan = sh?.proposal, item = v.todo.find(one => one.shop === i && !one.optional && one.what !== 'read');
  if (!plan) return null;
  const wait = plan.kind === 'out' && !plan.sure, failing = sh.failure;
  const first = item?.what === 'set' ? 'set' : item?.what === 'band' ? 'door' : item || wait || sh.need ? 'more' : 'leave';
  // A workshop its own count calls failing never reads "no sign": the count is the sign, whatever the dots say so far.
  const door = item?.what === 'band' ? item.band : undefined;
  const key = door !== undefined ? 'door' : wait ? 'wait' : plan.kind !== 'none' ? (plan.shift === 0 ? 'zeroSign' : plan.kind) : failing ? (failing === 'thin' ? 'thin' : 'failing') : sh.need === 'new' ? 'held' : plan.shift === 0 ? 'zero' : 'none';
  const story = plan.n === 1 && (key === 'none' || key === 'zero') ? key + 'One' : key;
  return { key: story, verdict: key, first, wait, plan, door, vars: { n: i + 1, k: wait ? plan.got : plan.n, at: signed(plan.shift), shift: signed(-plan.shift), give: plan.give, band: sh.scatter, back: sh.proved ? sh.batch[1] : sh.since[1], good: sh.good, level: LEVEL, floor: FLOOR, from: sh.band ? '±' + sh.band : '', to: door ? '±' + door : '', best: sh.best } };
}

// The chapter's account, read when the line is handed over: what came back, the resets, the readings, and which of
// Jo's sentences they earn. No marks are given: the sentence says what the numbers say.
export function account(v) {
  const a = v.account, per = a.per;
  const jo = a.spare > 0 ? 'spare' : per >= 6 ? 'back' : a.sets === 0 ? 'none' : 'signs';      // 'signs' says every reset answered a sign: only with none spare
  // The careful runs sent back 3.8–4.0 in 100. See the build 2.3.0 third fix round in NOTES.md.
  return { ...a, careful: 4, jo };
}

export function restore(co) {
  // A save made before the second fix round of 2.3.0 lacks three things, and one made before the third lacks one
  // (`closing`): they are filled in, and a verdict that was waiting on two readings is
  // dropped (verdicts are now told from the next 40 made).
  if (co && typeof co === 'object' && Array.isArray(co.shops)) {
    if (co.spare === undefined) { co.spare = 0; if (Number.isSafeInteger(co.count) && co.count > GOAL) co.count = GOAL; }   // the first build's order was longer
    if (typeof co.closing !== 'boolean') co.closing = false;      // the third fix round's one field: absent or spoiled, the account is not showing
    if (co.cleared !== undefined && (co.cleared !== true || co.shops[0]?.returns === undefined)) delete co.cleared;   // 2.5.1, delayed returns only
    for (const s of co.shops) if (s && typeof s === 'object') { if (s.proved === undefined) s.proved = true; if (s.away === undefined) s.away = false; if (s.judge && typeof s.judge === 'object' && 'left' in s.judge) s.judge = null; }
  }
  // A counter that only grows is refused near the largest whole number: one more unit would write a save no boot can read.
  const tally = n => natural(n) && n <= 1e15;
  if (!co || typeof co !== 'object' || !natural(co.count) || co.count > GOAL || !natural(co.changes) || co.changes > METHODS.length ||
      !tally(co.pulls) || !natural(co.seed) || !tally(co.sets) || !natural(co.spare) || co.spare > co.sets || !tally(co.readsN) || typeof co.told !== 'boolean' || typeof co.signs !== 'boolean' || typeof co.closing !== 'boolean') return false;
  const unit = u => u && natural(u.shop) && u.shop < co.shops.length && natural(u.epoch) && whole(u.off) && Math.abs(u.off) <= MARK;
  if (!Array.isArray(co.shops) || co.shops.length < 2 || co.shops.length > SHOPS.length) return false;
  const bounded = (n, max) => natural(n) && n <= max;
  const late = co.shops[0]?.returns !== undefined;
  const validReturns = shop => {
    const r = shop?.returns;
    if (!late) return r === undefined;
    if (!r || typeof r !== 'object' || typeof r.mixed !== 'boolean') return false;
    const maxLot = BATCH + shop.rate - 1;
    if (!bounded(shop.bm, BATCH - 1) || !bounded(shop.bb + shop.bg, shop.bm) ||
        !bounded(r.work, COST * maxLot) || !bounded(r.credit, maxLot) || (!r.work && r.credit !== 0) ||
        !bounded(r.lastMade, maxLot) || r.lastMade < BATCH) return false;
    const p = r.pending;
    return p === null || (p && bounded(p.made, maxLot) && p.made >= BATCH && bounded(p.good, p.made) &&
      bounded(p.back, p.made - p.good) && tally(p.seconds) && p.seconds > 0 && typeof p.current === 'boolean');
  };
  if (!bounded(co.foremanTicks, FOREMAN_INTERVAL - 1)) delete co.foremanTicks;
  if (!bounded(co.firstSteady, co.shops.length - 1)) delete co.firstSteady;
  for (const shop of co.shops) {
    if (!shop || typeof shop !== 'object' || shop.foreman === undefined) continue;
    const f = shop.foreman;
    if (!f || typeof f !== 'object' || Array.isArray(f)) { delete shop.foreman; continue; }
    if (!bounded(f.pending, FOREMAN_READS)) f.pending = 0;
    if (!bounded(f.count, FOREMAN_READS)) f.count = 0;
    if (FOREMAN_RULES.includes(f.rule)) f.count = FOREMAN_READS;
    else f.rule = f.count === FOREMAN_READS ? 'leave' : null;
    if (!tally(f.reads)) f.reads = 0;
    if (!tally(f.leaveSeen)) delete f.leaveSeen;
    if (!['sample', 'leave'].includes(f.last)) f.last = null;
  }
  if (!Array.isArray(co.tray) || co.tray.length > TRAY || !co.tray.every(unit)) return false;
  if (co.at !== null && !(unit(co.at) && natural(co.at.gauge) && co.at.gauge <= 100 && typeof co.at.moved === 'boolean' && co.tray.length < TRAY)) return false;
  const judged = j => j === null || (j && natural(j.was) && j.was <= 40 && Object.keys(j).length === 1);
  const sound = co.shops.every(s => s && typeof s === 'object' && natural(s.rate) && s.rate >= 200 && s.rate <= 5000 && natural(s.spread) && s.spread >= 500 && s.spread <= 12000 &&
    natural(s.eye) && s.eye >= 200 && s.eye <= 8000 && natural(s.wear) && s.wear <= CAP && natural(s.every) && s.every >= 1000 && tally(s.worn) && whole(s.centre) && Math.abs(s.centre) <= CAP &&
    (s.lean === 1 || s.lean === -1) && BANDS.includes(s.band) && tally(s.good) && tally(s.back) && tally(s.made) && tally(s.fresh) && tally(s.seen) && tally(s.epoch) && judged(s.judge) &&
    [s.bm, s.bg, s.bb, s.bs, s.lg, s.lb].every(tally) && tally(s.ls) && s.ls >= 1 &&
    typeof s.held === 'boolean' && typeof s.away === 'boolean' && typeof s.proved === 'boolean' && natural(s.stop) && s.stop <= STOP && Array.isArray(s.reads) && s.reads.length <= CHART && s.reads.every(r => whole(r) && Math.abs(r) <= MARK));
  // The account is on the table only over a line that can be handed over: on any other line the flag would stop
  // every press and the clock, so a save that carries it there loses the flag, not the run.
  if (!sound || !co.shops.every(validReturns)) return false;
  if (co.closing && !view(co).canHandoff) co.closing = false;
  return true;
}
