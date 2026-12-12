// Mutating, JSON-serializable rules. Jobs are numbered 1..9 throughout.
// Work is measured in company seconds. Only the host knows about wall time.
import { quality as takeQuality, learn } from './take.js';
import { cost, bulkCost, maxBuy, share } from '../kit/econ.js';
import { grade, relief, toward } from '../kit/curve.js';
import {
  BEAT,
  jobs,
  rehearsal,
  practice,
  publish,
  helper,
  recordBoost,
  milestones,
  measured,
} from './econ.js';

export const VERSION = '0.10.0';
const gear = {
  wicks: { base: 300, ratio: 2.4, power: 0.45 },
  cloth: { base: 620, ratio: 2.6, power: 0.7 },
  seats: { base: 1080, ratio: 2.8, power: 1 },
};
const items = Object.keys(gear);
export const prizes = [0, 3, 6, 10];
const licenses = { wicks: 2, cloth: 2, seats: 2, encore: 4, tour: 5 };
const layers = ['encore', 'tour', 'school'];
export const venues = ['loft', 'square'];
const limits = [5760, 26000, 68000];
// A first run can have only a few points. Recognise the first
// sustained sequence once, even across opening nights and reloads.
export function firstStreak(s, job, streak, banked) {
  return job === 1 && banked > 0 && streak >= 3 && s.jobs[0].rehearsal.bestStreak < 3;
}
const later = [31000, 260000, 126000];
const scale = [1.5, 1.6, 5.6];
const OPEN = 6;
// Allow frame accumulation error at spending, level and order boundaries.
const budget = (amount) => amount * (1 + 1e-10);
// Intervals must be representable to a microsecond. Never truncate away earnings.
const validSeconds = (seconds) =>
  Number.isFinite(seconds) && seconds > 0 && Number.isSafeInteger(Math.ceil(seconds * 1e6));
const cycle = () => ({ gross: 0, age: 0, peak: 0 });
const levels = () => ({ wicks: 0, cloth: 0, seats: 0 });
const unit = (n) => Number.isFinite(n) && n >= 0 && n <= 1;
const isJob = (n) => Number.isInteger(n) && n >= 1 && n <= jobs.length;

export function create(seed = 1, solo = false) {
  return {
    version: VERSION,
    solo,
    venue: 'kitchen',
    classes: [],
    seed: seed >>> 0,
    work: 0,
    pulse: 0,
    lifetime: 0,
    echoes: 0,
    gear: levels(),
    lasting: levels(),
    stars: 0,
    bands: jobs.map(() => 0),
    auto: {},
    paused: {},
    orders: {},
    encore: cycle(),
    tour: cycle(),
    school: cycle(),
    applause: 0,
    bookings: 0,
    encores: 0,
    tours: 0,
    schools: 0,
    apprentices: 0,
    places: levels(),
    variations: 0,
    spread: 1,
    familiarity: 1,
    guest: 0,
    job: 1,
    completed: 0,
    reveals: [],
    seen: 0,
    focus: 1,
    jobs: jobs.map(({ job }) => ({
      job,
      take: null,
      best: 0,
      takes: [],
      attempts: 0,
      last: null,
      rehearsal: rehearsal(job),
    })),
  };
}

function effective(level) {
  return Math.min(early, level) + Math.max(0, level - early) * 0.4;
}
// The Moon's displayed 40/40/20 score is the target on the retake tag.
// Two-part economy estimates have no Moon score. Keep their quality scale.
export function moonScore(parts) {
  const [steady, release, quiet] = parts;
  return Math.round(40 * steady + 40 * release + 20 * quiet);
}
export function moonFactor(score) {
  return 2 ** (score / 100) + 0.14 * (Math.max(0, score - 90) / 10) ** 2;
}
export function takeFactor(job, take) {
  if (!take) return 1;
  return job === 1 && take.parts.length === 3
    ? moonFactor(moonScore(take.parts)) : 2 ** take.quality;
}
export const hardPay = 1.35;
export const mastered = s => s.jobs[0].takes.some(t => t.parts.length === 3 && moonScore(t.parts) >= 90);
// Until a performer takes the part, bare take quotes are estimates only.
export function earningFactor(j) {
  if (!j.student) return takeFactor(j.job, j.take);
  const q = j.student.quality;
  return 2 ** q + (j.job === 1 ? .14 * (Math.max(0, q - .9) * 10) ** 2 : 0);
}
export function examples(j) {
  return j.takes.map(t=>j.job===1 && t.parts.length===3 ? {...t,quality:moonScore(t.parts)/100} : t);
}
export function enrol(j, returning = false) {
  const h = j.student = learn({ efficiency: jobs[j.job - 1].efficiency, phrase: 0 }, examples(j));
  if (returning) learn(h, [], 118);
  return h;
}
export const gifts = [1, 3, 6, 11, 19];
export function telling(s) {
  receive(s, 1, true);
}
function factors(s) {
  let equipment = 1,
    takes = 1,
    records = 1;
  for (const item of items) {
    equipment += power(s,item) * (effective(s.gear[item]) + s.lasting[item]) * (1 + 0.28 * s.places[item]);
  }
  for (const j of s.jobs) {
    if (!j.take) break;
    takes *= earningFactor(j);
    records += recordBoost(j.rehearsal.record);
  }
  return {
    equipment,
    takes: s.completed ? takes : 0,
    records,
    applause: 1 + 2 * share(s.applause, 3),
    bookings: 1 + 4 * share(s.bookings, 5),
    spread: s.spread,
    familiarity: s.familiarity,
    guest: 1 + 0.1 * s.guest,
  };
}
const product = (f) => Object.values(f).reduce((a, b) => a * b, 1);
function tempo(s) {
  if (!s.kitchen) return 1;
  if (!s.jobs[0].student) return 0;
  // Individual retellings give way to a continuous audience.
  if (s.lifetime < 19) return 1 / Math.max(1.1, 8 - .4 * Math.floor(s.lifetime));
  return !s.schools ? 1.46 : 1;
}
const rate = (s) => tempo(s) * product(factors(s));

function audience(s) {
  // Twenty towns after the answer. At forty, a larger audience also knows
  // the old variation. Sample at company beats so frame splits never matter.
  if (s.completed >= 7) s.spread = toward(1, 2.5, grade(s.lifetime, 1e12));
  if (s.job >= 8)
    s.familiarity = toward(1, 0.16, relief(grade(s.lifetime, 1e10), { over: 1 + s.variations }));
}
const priceVariation = (s) => cost(1e6, 4, s.variations);
const priceLasting = (s, item) => 2 + 2 * s.lasting[item];

// First four increases are small. Split bulk orders at that same
// boundary so clicks, max buys and automatic purchases cost the same.
const early = 4;
// A small version of each prop, once per level, for the first kitchen.
const starter = { wicks:[1,2,5], cloth:[1,3,8], seats:[] };
function priceOf(s,item,n=1) {
  return listPrice(s,item,n) - (s.paid?.[item] ?? 0);
}
function listPrice(s,item,n=1) {
  const l=s.gear[item];
  if (!s.kitchen || s.encores) return bill(item,l,n);
  const first=starter[item].slice(l,l+n);
  return first.reduce((a,b)=>a+b,0)+bill(item,Math.max(0,l-starter[item].length),n-first.length);
}
function power(s,item) {
  return gear[item].power * (s.kitchen && !s.encores ? .25 : 1);
}
function bill(item, level, count) {
  const { base, ratio } = gear[item];
  const cheap = Math.min(count, Math.max(0, early - level));
  return (
    bulkCost(base, 1.5, level, cheap) +
    bulkCost(cost(base, 1.5, early), ratio, Math.max(0, level - early), count - cheap)
  );
}
function affordable(s, item) {
  if (s.kitchen && !s.encores) {
    let n=0;
    while (n<100 && priceOf(s,item,n+1)<=budget(s.echoes)) n++;
    return n;
  }
  const level = s.gear[item],
    wallet = budget(s.echoes) + (s.paid?.[item] ?? 0);
  const { base, ratio } = gear[item];
  const cheap = Math.min(Math.max(0, early - level), maxBuy(base, 1.5, level, wallet));
  if (level + cheap < early) return cheap;
  return (
    cheap +
    maxBuy(cost(base, 1.5, early), ratio, Math.max(0, level - early), wallet - bill(item, level, cheap))
  );
}
function buy(s, item, count) {
  if (!items.includes(item)) return false;
  const n = count === 'max' ? affordable(s, item) : count;
  if (!Number.isSafeInteger(n) || n < 1) return false;
  const price = priceOf(s,item,n);
  if (budget(s.echoes) < price) return false;
  s.echoes = Math.max(0, s.echoes - price);
  if (s.paid) delete s.paid[item];
  s.gear[item] += n;
  return true;
}

// The price of the nth award and its cumulative payout are inverse to the
// integer level search. Spending cannot reduce gross receipts for a reset.
function base(s, target) {
  const i = layers.indexOf(target);
  if (!s.apprentices && s.pair && target === 'school') return 62000;
  if (!s.apprentices) return s.solo ? [limits[0], 13860, 25500][i] : limits[i];
  if (target !== 'school') return later[i] * scale[i] ** (s.apprentices - 4);
  // Measured Call and Street shows cost more active time than the old estimates.
  const fee = s.apprentices >= 13 ? 75000 : [10, 11].includes(s.apprentices) ? 80000 : later[i];
  const adjustment = s.apprentices < 10 ? 1 : s.apprentices === 10 ? .56 : 2 ** (-.052 * Math.min(8, s.apprentices - 5));
  return fee * (!s.jobs[0].student ? 1 : s.apprentices===10 ? (s.kitchen ? .30 : .38) : s.apprentices===11 ? .45 : .87 ** s.completed) * (s.kitchen && s.apprentices === 11 ? 1.03 : 1) * adjustment * scale[i] ** (s.apprentices - 5);
}
function threshold(target, b, n) {
  switch (target) {
    case 'encore':
      return b * n ** 2;
    case 'tour':
      return b * n ** 3;
    case 'school':
      return b * scale[2] ** (n - 1);
    case 'open':
      return b * (2 ** n - 1);
  }
}
function level(target, b, amount) {
  amount = budget(amount);
  const x = amount / b;
  let n =
    target === 'encore'
      ? Math.floor(Math.sqrt(x))
      : target === 'tour'
        ? Math.floor(Math.cbrt(x))
        : target === 'school'
          ? x < 1
            ? 0
            : Math.floor(Math.log(x) / Math.log(scale[2])) + 1
          : Math.floor(Math.log2(1 + x));
  if (n && threshold(target, b, n) > amount) n--;
  if (threshold(target, b, n + 1) <= amount) n++;
  return n;
}
function award(s, target, n) {
  if (!n) return 0;
  if (target === 'tour') return (n * (n + 1)) / 2;
  if (target === 'school' && !s.apprentices) return 5;
  return n;
}
function ready(s, target, job) {
  switch (target) {
    case 'encore':
      return s.completed >= 1;
    case 'tour':
      return s.completed >= (s.solo ? 1 : 2) && s.applause > 0;
    case 'school':
      return s.completed >= (s.solo ? 1 : s.pair ? 2 : 3) && s.bookings > 0;
    case 'open':
      return s.apprentices > 0 && job <= s.completed;
  }
}
const perMinute = (gain, age) => (age > 0 ? (60 * gain) / age : 0);

// Freeze the current production rate. Compare cashing out now with each
// future threshold, including elapsed time. Marginal cost per reward rises
// in all four schedules, so stop at the first decline.
function forecast(s, target, speed, job) {
  const open = target === 'open';
  const c = open ? s.jobs[job - 1].rehearsal : s[target];
  const gross = open ? c.points : c.gross,
    b = open ? OPEN : base(s, target);
  const n = level(target, b, gross);
  const at = (k) => {
    const gain = award(s, target, k);
    const amount = k === n ? gross : threshold(target, b, k);
    const seconds = k === n ? 0 : speed > 0 ? (amount - gross) / speed : null;
    return { amount, gain, seconds, perMinute: seconds === null ? null : perMinute(gain, c.age + seconds) };
  };
  const now = at(n),
    next = at(n + 1);
  let peak = now.gain && budget(now.perMinute) >= next.perMinute ? now : next;
  if (speed > 0 && peak === next) {
    for (let k = n + 2; ; k++) {
      const candidate = at(k);
      if (candidate.perMinute <= budget(peak.perMinute)) break;
      peak = candidate;
    }
  }
  const eligible = ready(s, target, job);
  return {
    ready: eligible,
    canReset: eligible && now.gain > 0,
    now,
    next,
    peak,
    bestPerMinute: Math.max(c.peak, now.perMinute),
  };
}

function reset(s, target, job, venue = s.venue === 'kitchen' ? 'loft' : s.venue, specialty = s.focus) {
  if (target === 'tour' && !venues.includes(venue)) return false;
  if (target === 'school' && (!isJob(specialty) || specialty > s.completed)) return false;
  if (!ready(s, target, job)) return false;
  if (target === 'open') {
    const j = s.jobs[job - 1],
      amount = level('open', OPEN, j.rehearsal.points);
    if (!amount) return false;
    publish(j, amount);
    return true;
  }
  const gain = award(s, target, level(target, base(s, target), s[target].gross));
  if (!gain) return false;
  s[target + 's']++;
  s.echoes = 0;
  delete s.paid;
  s.gear = levels();
  s.encore = cycle();
  if (target === 'encore') {
    s.applause += gain;
    s.job = Math.max(s.job, 2);
  } else {
    s.applause = 0;
    s.tour = cycle();
    if (target === 'tour') {
      if (s.solo || s.pair) s.auto.encore = s.auto.tour = true;
      s.venue = venue;
      s.bookings += gain;
      s.job = Math.max(s.job, 3);
    } else {
      s.bookings = 0;
      s.school = cycle();
      s.classes.push({ job: specialty, size: gain });
      s.apprentices += gain;
      for (const j of jobs) if (j.school && s.apprentices >= j.school) s.job = j.job;
      audience(s);
    }
  }
  return true;
}

function order(s, a) {
  const { target, job, when, value } = a;
  if (target === 'open') {
    if (!isJob(job) || !ready(s, target, job)) return false;
  } else if (target === 'school') {
    if (!s.schools) return false;
  } else if (!['encore', 'tour'].includes(target) || !s.auto[target]) return false;
  const key = target === 'open' ? 'open' + job : target;
  if (when === 'off') {
    delete s.orders[key];
    return true;
  }
  if (!['peak', 'gain', 'fall'].includes(when)) return false;
  if (when === 'gain' && (!Number.isSafeInteger(value) || value < 1)) return false;
  if (when === 'fall' && (!unit(value) || !value)) return false;
  s.orders[key] = { when, value: when === 'peak' ? 1 : value };
  return true;
}

function settle(s, target, c, speed, job) {
  const open = target === 'open',
    rule = s.orders[open ? 'open' + job : target];
  const gross = open ? c.points : c.gross;
  const gain = award(s, target, level(target, open ? OPEN : base(s, target), gross));
  if (!gain || !ready(s, target, job)) return false;
  const rpm = perMinute(gain, c.age);
  c.peak = Math.max(c.peak, rpm);
  if (!rule) return false;
  if (rule.when === 'gain' && gain < rule.value) return false;
  if (rule.when === 'fall' && rpm > budget(c.peak * rule.value)) return false;
  if (rule.when === 'peak' && forecast(s, target, speed, job).peak.gain > gain) return false;
  return reset(s, target, job);
}

function closeBeat(s, onPurchase) {
  audience(s);
  if (s.apprentices) {
    for (const j of s.jobs) {
      if (!j.take) break;
      const r = j.rehearsal;
      settle(s, 'open', r, measured(r.helper), j.job);
    }
  }
  const speed = rate(s);
  if (
    settle(s, 'school', s.school, speed) ||
    settle(s, 'tour', s.tour, speed) ||
    settle(s, 'encore', s.encore, speed)
  )
    return;
  for (const item of items)
    if (s.auto[item] && !s.paused[item] && buy(s, item, 'max')) onPurchase?.(item, s.gear[item]);
}

function receive(s, income, live = false) {
  if (live) s.personal = (s.personal ?? 0) + income;
  s.echoes += income;
  s.lifetime += income;
  for (const name of layers) s[name].gross += income;
}

function advance(s, seconds, onPurchase) {
  if (!validSeconds(seconds) || !s.completed || (s.kitchen && !s.jobs[0].student)) return s;
  const learners = s.jobs.filter(j => j.student && j.student.target - j.student.quality > 1e-8);
  while (seconds > 0) {
    const remaining = BEAT - s.pulse;
    const next = learners.length ? 6 - (s.pulse % 6) : remaining;
    const single = s.kitchen && s.lifetime < 19;
    const edge = single ? (Math.floor(s.lifetime) + 1 - s.lifetime) / rate(s) : Infinity;
    const dt = Math.min(seconds, remaining, next, edge);
    const closes = dt >= remaining - 1e-8;
    const speed = rate(s),
      income = dt * speed;
    s.work += dt;
    s.pulse += dt;
    receive(s, dt === edge ? Math.floor(s.lifetime) + 1 - s.lifetime : income);
    if (dt >= next - 1e-8 && learners.length) {
      s.pulse = Math.round(s.pulse / 6) * 6;
      for (const { student } of learners) {
        if (student.target - student.quality <= 1e-8) continue;
        learn(student, [], 6);
        student.phrase = (student.phrase + 1) % 101;
      }
    }
    for (const name of layers) s[name].age += dt;
    if (s.apprentices) {
      for (const j of s.jobs) {
        if (!j.take) break;
        practice(j, s.seed, dt, 0, s.places[jobs[j.job - 1].id] ?? 0);
      }
    }
    seconds -= dt;
    if (closes) {
      if (seconds < 1e-8) seconds = 0;
      s.pulse = 0;
      closeBeat(s, onPurchase);
    }
  }
  return s;
}
export const step = (s, seconds) => advance(s, seconds);
export const offline = (s, seconds, onPurchase) => advance(s, seconds, onPurchase);

function scored({ parts, style }) {
  return (
    Array.isArray(parts) &&
    [2, 3].includes(parts.length) &&
    Array.from(parts).every(unit) &&
    Array.isArray(style) &&
    style.length >= 1 &&
    style.length <= 4 &&
    Array.from(style).every((x) => Number.isFinite(x) && Math.abs(x) <= 1)
  );
}

function record(s, a) {
  const { job, parts, style } = a;
  if (!isJob(job) || job > Math.min(s.job, s.completed + 1) || !scored(a)) return false;
  const j = s.jobs[job - 1];
  const low = Math.min(...parts);
  const taught = !s.completed && job === 1 && a.taught === true;
  const quality = low || taught ? takeQuality(parts) : 0;
  const take = { id: ++j.attempts, parts: [...parts], style: [...style], quality };
  j.last = take;
  if (!quality && !taught) return true; // A valid scored miss. Never replace a take or start the next job.
  j.takes.push(take);
  j.best = Math.max(quality, j.best);
  if (!j.take) {
    j.take = take;
    s.completed = job;
    s.focus = job;
    s.reveals.push(job);
    audience(s);
  }
  // Keep the original, best, in-use and newest takes even after many retries.
  if (j.takes.length > 8) {
    const best = j.takes.find((t) => t.quality === j.best);
    const highest = job === 1 ? j.takes.reduce((a, b) => takeFactor(1, b) > takeFactor(1, a) ? b : a) : best;
    j.takes.splice(
      j.takes.findIndex((t) => t !== j.takes[0] && t !== best && t !== highest && t.id !== j.take.id),
      1
    );
  }
  return true;
}

function spend(s, item) {
  if (!Object.hasOwn(licenses, item) || s.auto[item] || s.stars < licenses[item]) return false;
  if (layers.includes(item) && !s.tours) return false;
  s.stars -= licenses[item];
  s.auto[item] = true;
  return true;
}

// Price the work, never a menu, a pause, a slow release or time away.
// Use the same quote for the prop and the receipt. The cheapest upgrade
// contributes at most one more second of income per scored second.
export function pay(s, mode, seconds, value, openingRate = 0, cheers = false) {
  if (!(value > 0) || !validSeconds(seconds)) return 0;
  const speed = Math.max(openingRate, rate(s));
  const price = Math.min(...items.map((key) => listPrice(s,key)));
  if (mode !== 'production') return speed * seconds * (2 + 2 * value);
  const multiple = 4.45 + 2.65 * share(value, 30) + share(price, speed * 300);
  // Until the first bow it is the child's live show that fills the room.
  const live = s.kitchen && !s.encores && s.lifetime >= 19 ? 1.51 : 1;
  return speed * live * (Math.min(300, seconds) * multiple + (cheers ? 48 : 0));
}

// Invalid actions return false and leave the previous show intact.
// The hand game supplies score parts. It must give a missed requirement zero.
export function productionQuote(s, job, seconds, work, streak, openingRate, hard = false) {
  const r = s.jobs[job - 1].rehearsal;
  const classes = s.classes.filter(c => c.job === job).length;
  // A Bird pass covers two windows. A Bite catch doubles the pot.
  const units = job === 2 ? 2 * work : job === 3 ? 4 * Math.log2(Math.max(1, work)) : work;
  const points = units * (1 + 0.15 * r.level) * (1 + 0.1 * classes);
  const cheers = firstStreak(s, job, streak, work);
  const bonus = pay(s, 'production', seconds, points, openingRate, cheers);
  return { points, bonus: bonus * (hard ? hardPay : 1) };
}

export function act(s, a) {
  if (!a || typeof a !== 'object') return false;
  const { job, item, trick, band } = a;
  const j = isJob(job) && s.jobs[job - 1];
  const type = a.type ?? (a.parts ? 'take' : a.banked != null ? 'production' : trick != null ? 'trick' : '');
  switch (type) {
    case 'take':
      return record(s, a);
    case 'assign': {
      const take = j && j.takes.find((t) => t.id === a.id);
      if (!take) return false;
      j.take = take;
      return true;
    }
    case 'reveal':
      if (!isJob(job) || job !== s.reveals[0]) return false;
      s.seen = s.reveals.shift();
      return true;
    case 'performance': {
      if (!j?.take || !unit(a.quality) || !validSeconds(a.seconds) || !['take', 'trick'].includes(a.mode))
        return false;
      receive(
        s,
        pay(s, a.mode, Math.min(a.seconds, a.mode === 'trick' ? 24 : job === 1 ? 29 : 180), a.quality), true
      );
      return true;
    }
    case 'production': {
      if (
        !j?.take ||
        !validSeconds(a.seconds) ||
        (a.creditedSeconds !== undefined &&
          (!Number.isFinite(a.creditedSeconds) || a.creditedSeconds < 0 || a.creditedSeconds > a.seconds)) ||
        (a.openingRate !== undefined &&
          (!Number.isFinite(a.openingRate) ||
            a.openingRate < 0 ||
            a.openingRate > Number.MAX_SAFE_INTEGER)) ||
        !Number.isFinite(a.banked) ||
        a.banked < 0 ||
        a.banked > 1e6 ||
        !Number.isSafeInteger(a.streak) ||
        a.streak < 0
      )
        return false;
      const r = j.rehearsal;
      if (a.hard && (job !== 1 || !mastered(s))) return false;
      const { points, bonus } = productionQuote(s, job, a.creditedSeconds ?? a.seconds,
        a.banked, a.streak, a.openingRate, a.hard);
      receive(s, bonus, true);
      r.points += points;
      r.level = milestones.filter((x) => r.points >= x).length;
      r.you.beats += a.seconds / BEAT;
      r.you.points += points;
      r.bestStreak = Math.max(r.bestStreak, a.streak);
      s.focus = job;
      return true;
    }
    case 'strategy':
      if (!j?.take || !s.schools || !jobs[job - 1].moves.includes(a.move)) return false;
      j.rehearsal.move = a.move;
      s.focus = job;
      return true;
    case 'fund': {
      if (!s.kitchen || !items.includes(item) || !s.gear.wicks && !s.encores ||
        !Number.isSafeInteger(a.amount) || a.amount < 1 || budget(s.echoes) < a.amount ||
        a.amount >= priceOf(s,item)) return false;
      s.echoes = Math.max(0,s.echoes-a.amount);
      s.paid ??= {};
      s.paid[item] = (s.paid[item] ?? 0) + a.amount;
      return true;
    }
    case 'buy':
      return buy(s, item, a.count ?? 1);
    case 'encore':
    case 'tour':
    case 'school':
      return reset(s, type, job, a.venue, a.specialty);
    case 'open':
      return isJob(job) && reset(s, type, job);
    case 'place': {
      if (!s.apprentices || !a.places) return false;
      const places = levels();
      let total = 0;
      for (const key of items) {
        const n = a.places[key] ?? 0;
        if (!Number.isSafeInteger(n) || n < 0) return false;
        places[key] = n;
        total += n;
      }
      for (const { id } of jobs.slice(0, s.completed)) {
        const n = a.places[id] ?? 0;
        if (!Number.isSafeInteger(n) || n < 0) return false;
        if (n) places[id] = n;
        total += n;
      }
      if (Object.keys(a.places).some(k => !items.includes(k) && !jobs.slice(0, s.completed).some(j => j.id === k))) return false;
      if (total > s.apprentices) return false;
      s.places = places;
      return true;
    }
    case 'trick': {
      if (
        (s.solo ? !s.encores : s.completed < 2) ||
        !isJob(trick) ||
        trick > s.completed ||
        !Number.isInteger(band) ||
        band < 1 ||
        band > 3
      )
        return false;
      const old = s.bands[trick - 1];
      if (band <= old) return false;
      s.stars += prizes[band] - prizes[old];
      s.bands[trick - 1] = band;
      return true;
    }
    case 'license':
      return spend(s, item);
    case 'buyer':
      if (!items.includes(item) || !s.auto[item] || typeof a.enabled !== 'boolean') return false;
      s.paused[item] = !a.enabled;
      return true;
    case 'lasting': {
      if (!items.includes(item) || s.stars < priceLasting(s, item)) return false;
      s.stars -= priceLasting(s, item);
      s.lasting[item]++;
      return true;
    }
    case 'order':
      return order(s, a);
    case 'variation':
      if (s.job < 8 || budget(s.echoes) < priceVariation(s)) return false;
      s.echoes = Math.max(0, s.echoes - priceVariation(s));
      s.variations++;
      audience(s);
      return true;
    case 'guest':
      if (!s.schools || !unit(a.strength)) return false;
      s.guest = a.strength;
      return true;
    default:
      return false;
  }
}

export function view(s) {
  const multipliers = factors(s),
    perSecond = rate(s);
  const forecasts = Object.fromEntries(layers.map((t) => [t, forecast(s, t, perSecond)]));
  const shop = {};
  for (const key of items) {
    shop[key] = {
      price: priceOf(s,key),
      paid: s.paid?.[key] ?? 0,
      max: affordable(s, key),
      lasting: priceLasting(s, key),
      power: power(s,key) * (1 + 0.28 * s.places[key]) * (s.gear[key] < early ? 1 : 0.4),
    };
  }
  const flags = {
    knock: s.completed > 0,
    copy: s.completed > 0,
    counter: s.lifetime > 0,
    forecast: budget(s.lifetime) >= limits[0] * 0.75,
    tricks: s.solo ? s.encores > 0 : s.completed >= 2,
    orders: s.tours > 0,
    rehearsals: s.schools > 0,
    ending: s.completed >= 7,
    dawn: s.completed === 9,
  };
  const snapshot = structuredClone(s);
  for (const j of snapshot.jobs) {
    const { id, audience, efficiency, school, moves } = jobs[j.job - 1];
    const r = j.rehearsal;
    Object.assign(j, {
      id,
      audience,
      efficiency,
      school,
      output: helper(j),
      unlocked: j.job <= s.job,
      playable: j.job <= Math.min(s.job, s.completed + 1),
      requires: j.job === 1 ? null : j.job === 2 ? 'encore' : j.job === 3 ? 'tour' : 'school',
    });
    Object.assign(r, {
      moves: [...moves],
      milestones: [...milestones],
      boost: recordBoost(r.record),
      playedRate: measured(r.you),
      helperRate: measured(r.helper),
      forecast: forecast(s, 'open', measured(r.helper), j.job),
    });
  }
  return {
    ...snapshot,
    flags,
    forecasts,
    shop,
    licenses: { ...licenses },
    perSecond,
    multipliers,
    nextVariation: priceVariation(s),
    beatSeconds: BEAT,
    unplaced: s.apprentices - Object.values(s.places).reduce((a, b) => a + b, 0),
  };
}

// The host owns storage. Accept a decoded JSON save, never the derived view.
// Use the initial state's shape for fixed counters and each stage's stocks.
function matches(value, example) {
  if (typeof example === 'boolean') return typeof value === 'boolean';
  if (typeof example === 'number')
    return Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;
  if (typeof example === 'string') return typeof value === 'string';
  if (example === null) return true;
  if (!value || typeof value !== 'object' || Array.isArray(example) !== Array.isArray(value)) return false;
  if (Array.isArray(example) && example.length && example.length !== value.length) return false;
  return Object.keys(example).every((key) => matches(value[key], example[key]));
}

export function restore(raw, seed = 1) {
  const fresh = create(seed, raw?.solo === true);
  if (
    !['0.1.0', '0.2.0', '0.3.0', '0.4.0', '0.5.0', '0.6.0', '0.7.0', '0.8.0', '0.9.0', VERSION].includes(raw?.version) ||
    !matches(raw, fresh) ||
    raw.flags ||
    !isJob(raw.job) ||
    !isJob(raw.focus) ||
    !Number.isInteger(raw.completed) ||
    raw.completed > raw.job ||
    !Number.isInteger(raw.seen) ||
    raw.seen > raw.completed ||
    raw.pulse >= BEAT ||
    raw.reveals.length !== raw.completed - raw.seen ||
    raw.reveals.some((n, i) => n !== raw.seen + i + 1) ||
    !['kitchen', ...venues].includes(raw.venue) ||
    raw.classes.length !== raw.schools ||
    raw.classes.some(
      (c) => !isJob(c?.job) || c.job > raw.completed || !Number.isInteger(c.size) || c.size < 1
    ) ||
    raw.classes.reduce((n, c) => n + c.size, 0) !== raw.apprentices ||
    raw.apprentices > 100 ||
    !Number.isInteger(raw.apprentices) ||
    items.some((key) => raw.gear[key] > 100 || raw.lasting[key] > 100) ||
    raw.variations > 100 ||
    raw.bands.some((n) => !Number.isInteger(n) || n > 3)
  )
    return fresh;
  for (const [i, j] of raw.jobs.entries()) {
    const r = j.rehearsal;
    if (
      j.job !== i + 1 ||
      !jobs[i].moves.includes(r.move) ||
      r.live >= BEAT ||
      r.idle >= BEAT ||
      !unit(j.best) ||
      j.takes.length > 8 ||
      Boolean(j.take) !== i < raw.completed ||
      (j.take && !j.takes.some((t) => t?.id === j.take.id))
    )
      return fresh;
    for (const t of [j.take, j.last, ...j.takes]) {
      if (t !== null && (!scored(t) || !unit(t.quality) || !Number.isSafeInteger(t.id))) return fresh;
    }
    if (j.takes.includes(null)) return fresh;
  }
  if (raw.paid !== undefined && (!raw.paid || typeof raw.paid !== 'object' || Array.isArray(raw.paid) ||
      Object.entries(raw.paid).some(([key,n]) => !items.includes(key) || !Number.isSafeInteger(n) ||
        n <= 0 || n >= listPrice(raw,key)))) return fresh;
  const state = structuredClone(raw);
  if (!act(state, { type: 'place', places: raw.places }) &&
      (state.apprentices || Object.values(raw.places).some(Boolean))) return fresh;
  for (const j of state.jobs) {
    if (!j.take) continue;
    if (!['0.7.0','0.8.0','0.9.0',VERSION].includes(raw.version)) enrol(j, true);
    const h = j.student;
    if (h?.stretch && (!Number.isInteger(h.stretch.start) ||
        !Array.isArray(h.stretch.hand) || h.stretch.hand.length>240 ||
        !h.stretch.hand.every(x=>Number.isFinite(x) && Math.abs(x)<=5))) return fresh;
    if (h && (!unit(h.quality) || !unit(h.best) || !unit(h.target) || h.target > h.best ||
      h.quality > h.target || h.efficiency !== jobs[j.job-1].efficiency ||
      !Number.isInteger(h.phrase) || !h.style || !h.habits ||
      ![...Object.values(h.style), ...Object.values(h.habits)].every(Number.isFinite))) return fresh;
  }
  for (const j of state.jobs) if (j.student && !['0.9.0',VERSION].includes(raw.version)) {
    const h = j.student;
    h.best = Math.max(...examples(j).map(t=>t.quality));
    learn(h,[],0);
  }
  state.version = VERSION;
  for (const [key, rule] of Object.entries(raw.orders)) {
    const open = key.startsWith('open');
    if (!rule || !order(state, { target: open ? 'open' : key, job: +key.slice(4), ...rule })) return fresh;
  }
  return state;
}
