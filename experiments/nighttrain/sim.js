import { mulberry32, fnv1a } from '../kit/seed.js';
import { answer, standing } from './people.js';

// The Night Train. Pure rules: the same setup and the same orders always give
// the same line. Four foremen decide for themselves through Human Framework
// (people.js); this file only says what the works, the weather and the money do.
export const JOBS = ['track', 'bridge', 'tunnel', 'haul', 'shore', 'camp'];
export const SKILL = ['track', 'bridge', 'tunnel', 'haul'];
export const GEAR = ['none', 'cook', 'lamps', 'timber', 'wire'];
export const PRICE = { rails: 2, lamps: 3, timber: 3, feast: 3, settle: 3 };
export const BONUS = 2, PAYDAY = 3, ENERGY = 5, RAILS = 4;
const P = (kind, need) => ({ kind, need });

// Each line adds one thing to read. Weather weights: clear, rain, frost, storm.
export const lines = [
  { id: 'meadow', nights: 7, coin: 5, rails: 9, sky: [8, 0, 0, 0],
    plan: [P('plain', 10), P('plain', 10), P('plain', 10)] },
  { id: 'river', nights: 8, coin: 6, rails: 6, sky: [5, 4, 0, 0],
    plan: [P('plain', 10), P('bridge', 13), P('plain', 10), P('plain', 8)] },
  { id: 'hill', nights: 9, coin: 6, rails: 6, sky: [6, 2, 1, 0],
    plan: [P('plain', 9), P('tunnel', 14), P('plain', 9), P('bridge', 9), P('plain', 8)] },
  { id: 'frost', nights: 10, coin: 6, rails: 5, sky: [4, 1, 5, 0],
    plan: [P('plain', 10), P('bridge', 11), P('plain', 9), P('tunnel', 11), P('plain', 9)] },
  { id: 'gorge', nights: 11, coin: 7, rails: 5, sky: [4, 3, 1, 2],
    plan: [P('plain', 8), P('bridge', 12), P('tunnel', 11), P('plain', 9), P('bridge', 8), P('plain', 8)] },
  { id: 'coast', nights: 12, coin: 7, rails: 5, sky: [3, 3, 2, 4],
    plan: [P('plain', 8), P('tunnel', 8), P('plain', 7), P('bridge', 9), P('plain', 7), P('tunnel', 7), P('plain', 7)] },
];
export const SKY = ['clear', 'rain', 'frost', 'storm'];

// Fixed short shifts. A puzzle uses the same crew, orders and payday as a line.
export const puzzles = [
  { id: 'delivery', level: 0, seed: 2, coin: 0, rails: 4, sky: ['clear'],
    plan: [P('plain', 7)] },
  { id: 'downpour', level: 1, seed: 1, coin: 0, rails: 7, sky: ['clear', 'rain'],
    plan: [P('plain', 7), P('bridge', 8)] },
  { id: 'rock', level: 2, seed: 3, coin: 3, rails: 7, sky: ['frost', 'storm'],
    plan: [P('plain', 7), P('tunnel', 9)] },
  { id: 'crossing', level: 4, seed: 1, coin: 3, rails: 3, sky: ['clear', 'rain', 'storm'],
    plan: [P('plain', 7), P('bridge', 8), P('tunnel', 7)] },
];

export function start({ level = 0, seed = 1, day = '', gear = 'none', trust = [.5, .5, .5, .5], puzzle } = {}) {
  if (!day && puzzle !== undefined) {
    const p = puzzles.find(p => p.id === puzzle);
    if (!p) throw new Error('Unknown puzzle');
    const s = start({ level: p.level, seed: p.seed });
    s.setup.puzzle = puzzle;
    s.works = sites(p.plan);
    s.sky = [...p.sky];
    s.nights = p.sky.length;
    s.rails = p.rails;
    s.coin = p.coin;
    return s;
  }
  if (day) { seed = fnv1a('nighttrain:' + day); level = 1 + seed % 4; gear = 'none'; trust = [.5, .5, .5, .5]; }
  const line = lines[level];
  if (!line || !GEAR.includes(gear) || (seed >>> 0) !== seed || trust.length !== 4
    || trust.some(t => !(t >= .2 && t <= .8))) throw new Error('Bad setup');
  const random = mulberry32(fnv1a(`sky:${level}:${seed}`));
  const total = line.sky.reduce((a, b) => a + b);
  const sky = Array.from({ length: line.nights }, (_, night) => {
    let roll = random() * total, kind = 0;
    while ((roll -= line.sky[kind]) >= 0) kind++;
    return night ? SKY[kind] : 'clear';
  });
  const works = sites(line.plan);
  if (gear === 'timber') { const first = works.find(w => w.kind === 'tunnel'); if (first) first.shored = true; }
  return {
    setup: { level, seed, day, gear, trust: [...trust] }, night: 0, nights: line.nights, sky, works,
    rails: line.rails, coin: line.coin, lamps: gear === 'lamps',
    // Two gangs arrive straight off their last job, so the first evening already has a no in it.
    crews: trust.map((base, i) => ({ base, energy: ENERGY, streak: i === seed % 4 ? 3 : i === (seed + 1) % 4 ? 2 : 0,
      pushed: 0, hurt: 0, scare: 0, rest: false, pay: 0, owed: '', ledger: [] })),
    tally: { kept: 0, broken: 0, pushed: 0, hurt: 0, refused: 0 }, moves: [], last: null, outcome: '',
  };
}

function sites(plan) {
  return plan.map(({ kind, need }) => ({ kind, need, done: 0, shored: kind !== 'tunnel' }));
}
export const done = w => w.done >= w.need;
export const finished = s => s.works.every(done);
// Where a gang would work tonight: the first unfinished stretch of its kind.
export function site(s, job) {
  if (job === 'track') return s.works.findIndex(w => w.kind === 'plain' && !done(w));
  if (job === 'bridge') return s.works.findIndex(w => w.kind === 'bridge' && !done(w));
  if (job === 'tunnel') return s.works.findIndex(w => w.kind === 'tunnel' && !done(w) && w.shored);
  if (job === 'shore') return s.works.findIndex(w => w.kind === 'tunnel' && !done(w) && !w.shored);
  return -2;
}
export const open = (s, job) => site(s, job) !== -1;
export const payday = night => (night + 1) % PAYDAY === 0;
// Danger tonight for this job: a wet or stormy bridge without lamps, track in
// a storm, and rock that nobody has timbered.
export function danger(s, job) {
  const sky = s.sky[s.night];
  if (job === 'bridge') return sky === 'storm' || (sky === 'rain' && !s.lamps);
  if (job === 'track') return sky === 'storm';
  if (job === 'tunnel') return site(s, 'tunnel') < 0 && site(s, 'shore') >= 0;
  return false;
}
const outdoors = job => job !== 'tunnel' && job !== 'camp';

// What one foreman says to one order tonight. Camp is never argued with.
export function reply(s, i, order) {
  const c = s.crews[i], job = order.job;
  if (c.hurt) return { action: 'camp', verdict: 'hurt', reason: 'hurt' };
  if (job === 'camp') return { action: 'camp', verdict: 'assented', reason: '' };
  const result = answer(i, {
    job, skilled: SKILL[i] === job, energy: c.energy, streak: c.streak, pushed: c.pushed, scare: c.scare,
    owed: !!c.owed, danger: danger(s, job), promise: order.promise || '', insist: !!order.insist,
    canShore: job === 'tunnel' && danger(s, job), base: c.base, ledger: c.ledger,
  });
  // Equivalent offers share an answer. Only the offered job changes name.
  // Keep the foreman's alternative (camp or shore) and verdict intact.
  if (result.plan === job) return result;
  return { ...result, plan: job, action: result.action === result.plan ? job : result.action };
}
export const replies = (s, orders) => orders.map((order, i) => reply(s, i, order));
export const trust = (s, i) => standing(i, s.crews[i].base, s.crews[i].ledger);

// A broken word is heard in every tent.
function witness(n, i) { n.crews.forEach((c, j) => { if (j !== i) c.ledger.push('-0.3'); }); }

function check(s, move) {
  if (s.outcome) throw new Error('The line is closed');
  const { orders, buy = [], settle = [], fire } = move || {};
  if (fire !== undefined && !(Number.isInteger(fire) && fire >= 0 && fire < 4)) throw new Error('Nobody there');
  if (!Array.isArray(orders) || orders.length !== 4) throw new Error('Four orders');
  for (const o of orders) {
    if (!o || !JOBS.includes(o.job) || !['', 'rest', 'pay', undefined].includes(o.promise)) throw new Error('Bad order');
    if (o.job !== 'camp' && !open(s, o.job) && !(o.job === 'tunnel' && site(s, 'shore') >= 0)) throw new Error('No such work: ' + o.job);
    if (o.job === 'camp' && (o.promise || o.insist)) throw new Error('Camp needs no promise');
  }
  if (new Set(buy).size !== buy.length || buy.some(b => !['rails', 'lamps', 'timber', 'feast'].includes(b))) throw new Error('Bad purchase');
  if (buy.includes('lamps') && s.lamps) throw new Error('Lamps are lit');
  if (buy.includes('timber') && site(s, 'shore') < 0) throw new Error('Nothing to timber');
  if (new Set(settle).size !== settle.length || settle.some(i => !Number.isInteger(i) || !s.crews[i])) throw new Error('Bad settlement');
  if (settle.some(i => s.crews[i].owed !== 'pay')) throw new Error('Nothing to settle');
  const cost = buy.reduce((sum, b) => sum + PRICE[b], 0) + settle.length * PRICE.settle;
  if (cost > s.coin) throw new Error('Not enough coin');
  return { orders, buy, settle, cost, fire };
}
export function affordable(s, move) { try { check(s, move); return true; } catch { return false; } }

// The evening after purchases and settlements, before anybody is sent: the
// state every foreman answers from. The page asks with this; play() works from it.
export function evening(s, move, events = []) {
  const { buy, settle, cost, fire } = check(s, move);
  const n = structuredClone({ ...s, last: null });
  n.coin -= cost;
  // An evening at one gang's fire: free, one gang a night, and they remember it.
  if (fire !== undefined) { n.crews[fire].ledger.push('+0.3'); events.push(['fire', fire]); }
  for (const i of settle) { n.crews[i].owed = ''; n.crews[i].ledger.push('+0.3'); events.push(['settled', i]); }
  if (buy.includes('rails')) n.rails += RAILS;
  if (buy.includes('lamps')) n.lamps = true;
  if (buy.includes('timber')) n.works[site(n, 'shore')].shored = true;
  if (buy.includes('feast')) for (const c of n.crews) {
    c.energy = Math.min(ENERGY, c.energy + 1); c.pushed = Math.max(0, c.pushed - 1); c.ledger.push('+0.4');
  }
  return n;
}

// One night. Purchases land first, then every foreman answers the same evening
// state, then the work, the weather, the promises and the pay.
export function play(s, move) {
  const { orders, buy = [], settle = [], fire } = move;
  const said = [], events = [], sky = s.sky[s.night];
  const n = evening(s, move, events);
  // Answers use the state after purchases and settlements, before any work.
  const heard = replies(n, orders);
  // Each gang works one site tonight, fixed at dusk. Rock nobody has timbered
  // can still be cut by a foreman willing to risk it.
  const dusk = Object.fromEntries(['track', 'bridge', 'tunnel', 'shore'].map(job => [job, site(n, job)]));
  const unsafe = heard.map(r => danger(n, r.action));
  if (dusk.tunnel < 0) dusk.tunnel = dusk.shore;
  const made = [];
  heard.forEach((r, i) => {
    const c = n.crews[i], order = orders[i];
    const obeyed = r.verdict === 'assented' || r.verdict === 'complied';
    let job = r.action, out = 0, hurt = false;
    if (r.verdict !== 'hurt' && !obeyed) n.tally.refused++;
    if (c.hurt) { c.hurt--; job = 'camp'; }
    if (obeyed && order.promise && job !== 'camp') made.push([i, order.promise]);
    if (r.verdict === 'complied') { c.pushed++; c.ledger.push('-0.5'); n.tally.pushed++; }
    // Danger is real: bad footing, and tired hands pushed past their word.
    const risky = job !== 'camp' && (unsafe[i] || (r.verdict === 'complied' && (c.streak >= 3 || c.energy <= 1)));
    if (risky && mulberry32(fnv1a(`slip:${s.setup.seed}:${s.night}:${i}`))() < .34) hurt = true;
    if (hurt) {
      c.hurt = 2; c.scare = 3; n.tally.hurt++; events.push(['hurt', i, job]);
      n.crews.forEach((d, j) => { d.ledger.push(j === i ? '-0.8' : '-0.4'); d.scare = Math.max(d.scare, 2); });
    } else if (job === 'haul') { out = RAILS - 1 + (SKILL[i] === 'haul' ? 2 : 0); n.rails += out; }
    else if (job === 'shore') { const w = dusk.shore; if (w >= 0 && !n.works[w].shored) { n.works[w].shored = true; out = 1; } }
    else if (job !== 'camp') {
      const w = dusk[job];
      if (w >= 0 && !done(n.works[w])) {
        out = 2 + (SKILL[i] === job ? 1 : 0) - (r.verdict === 'complied' ? 1 : 0) - (job === 'track' && sky === 'storm' ? 1 : 0);
        out = Math.max(0, Math.min(Math.max(1, out), n.works[w].need - n.works[w].done, job === 'track' ? n.rails : 99));
        if (job === 'track') n.rails -= out;
        n.works[w].done += out;
        if (done(n.works[w])) {
          n.coin += 2; events.push(['built', w]);
          if (n.works[w].kind !== 'plain') c.ledger.push('+0.3');
        }
      }
    }
    // Rest promised last night comes due tonight.
    if (c.rest) {
      c.rest = false;
      if (job === 'camp') { c.ledger.push('k:rest'); n.tally.kept++; events.push(['kept', i, 'rest']); }
      else { c.ledger.push('b'); c.owed = 'rest'; n.tally.broken++; events.push(['broke', i, 'rest']); witness(n, i); }
    } else if (job === 'camp' && c.owed === 'rest' && !hurt) { c.owed = ''; events.push(['settled', i]); }
    if (job === 'camp') {
      c.energy = Math.min(ENERGY, c.energy + (s.setup.gear === 'cook' ? 3 : 2)); c.streak = 0;
      c.pushed = Math.max(0, c.pushed - 1);
    } else {
      c.energy = Math.max(0, c.energy - 1 - (sky === 'frost' && outdoors(job) ? 1 : 0)); c.streak++;
    }
    if (c.scare) c.scare--;
    said.push({ ...r, asked: order.job, promise: order.promise || '', job, out, hurt });
  });
  for (const [i, promise] of made) {
    if (promise === 'rest') n.crews[i].rest = true; else n.crews[i].pay++;
    events.push(['promised', i, promise]);
  }
  if (payday(s.night)) n.crews.forEach((c, i) => {
    // A bonus promised tonight waits for the next payday.
    const due = c.pay - (made.some(([j, p]) => j === i && p === 'pay') ? 1 : 0);
    if (!due) return;
    c.pay -= due;
    if (n.coin >= due * BONUS) {
      n.coin -= due * BONUS; c.ledger.push('k:pay'); c.pushed = Math.max(0, c.pushed - 1);
      n.tally.kept += due; events.push(['kept', i, 'pay']);
    } else { c.ledger.push('b'); c.owed = 'pay'; n.tally.broken += due; events.push(['broke', i, 'pay']); witness(n, i); }
  });
  n.night++;
  n.moves.push({ orders: orders.map(({ job, promise, insist }) => ({ job, ...(promise && { promise }), ...(insist && { insist: true }) })),
    ...(buy.length && { buy: [...buy] }), ...(settle.length && { settle: [...settle] }), ...(fire !== undefined && { fire }) });
  n.last = { said, events, sky };
  if (finished(n)) n.outcome = 'won';
  else if (n.night >= n.nights) n.outcome = 'lost';
  // When the works close, every bonus still promised is paid or it is broken.
  if (n.outcome) n.crews.forEach((c, i) => {
    while (c.pay) {
      c.pay--;
      if (n.coin >= BONUS) { n.coin -= BONUS; c.ledger.push('k:pay'); n.tally.kept++; events.push(['kept', i, 'pay']); }
      else { c.ledger.push('b'); n.tally.broken++; events.push(['broke', i, 'pay']); witness(n, i); }
    }
  });
  return n;
}

export const left = s => s.works.reduce((sum, w) => sum + Math.max(0, w.need - w.done), 0);
export function score(s) {
  if (s.outcome !== 'won') return Math.max(0, 300 - left(s) * 10);
  const faith = s.crews.reduce((sum, _, i) => sum + trust(s, i), 0);
  return Math.round(1000 + (s.nights - s.night) * 150 + s.tally.kept * 40 - s.tally.broken * 120
    - s.tally.pushed * 30 - s.tally.hurt * 150 + faith * 100 + s.coin * 10);
}
export function stars(s) {
  if (s.outcome !== 'won') return 0;
  return 1 + (s.tally.broken === 0 && s.tally.hurt === 0 ? 1 : 0) + (s.tally.pushed === 0 && s.night < s.nights ? 1 : 0);
}
// Trust carries to the next line, pulled halfway back toward a fair start.
export const carry = s => s.crews.map((_, i) => Math.round(Math.min(.7, Math.max(.3, (trust(s, i) + .5) / 2)) * 100) / 100);

export const save = s => ({ v: 1, setup: s.setup, moves: s.moves });
export function replay(saved) {
  if (saved?.v !== 1 || !Array.isArray(saved.moves)) throw new Error('Unknown save');
  let s = start(saved.setup);
  for (const move of saved.moves) s = play(s, move);
  return s;
}
