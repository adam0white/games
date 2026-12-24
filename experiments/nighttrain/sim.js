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
// The rules a line is played by; a line keeps the ones it began with. A save with
// no number is from rules 1 and replays under them, exactly.
// Rules 2: a yes follows trust and tiredness, idle crews rest and book no promise,
// the last night has no tomorrow, and a broken word is felt in every tent.
// A daily takes 2 from this day on, so no day has two sets. Never move the date.
export const RULES = 2, RULES_FROM = '2026-12-27';
export const rulesOf = s => s.setup.rules || 1;
const HEARD = '-0.9', FIRE = '+0.5';
const P = (kind, need) => ({ kind, need });

// Each line adds one thing to read. Weather weights: clear, rain, frost, storm.
// `two` is what rules 2 changes: the works are tighter now that crews can be won over.
export const lines = [
  { id: 'meadow', nights: 7, coin: 5, rails: 9, sky: [8, 0, 0, 0],
    plan: [P('plain', 10), P('plain', 10), P('plain', 10)],
    two: { coin: 6, plan: [P('plain', 11), P('plain', 11), P('plain', 11)] } },
  { id: 'river', nights: 8, coin: 6, rails: 6, sky: [5, 4, 0, 0],
    plan: [P('plain', 10), P('bridge', 13), P('plain', 10), P('plain', 8)],
    two: { plan: [P('plain', 11), P('bridge', 14), P('plain', 11), P('plain', 9)] } },
  { id: 'hill', nights: 9, coin: 6, rails: 6, sky: [6, 2, 1, 0],
    plan: [P('plain', 9), P('tunnel', 14), P('plain', 9), P('bridge', 9), P('plain', 8)],
    two: { plan: [P('plain', 10), P('tunnel', 15), P('plain', 10), P('bridge', 10), P('plain', 9)] } },
  { id: 'frost', nights: 10, coin: 6, rails: 5, sky: [4, 1, 5, 0],
    plan: [P('plain', 10), P('bridge', 11), P('plain', 9), P('tunnel', 11), P('plain', 9)],
    two: { plan: [P('plain', 11), P('bridge', 13), P('plain', 10), P('tunnel', 13), P('plain', 10)] } },
  { id: 'gorge', nights: 11, coin: 7, rails: 5, sky: [4, 3, 1, 2],
    plan: [P('plain', 8), P('bridge', 12), P('tunnel', 11), P('plain', 9), P('bridge', 8), P('plain', 8)],
    two: { plan: [P('plain', 9), P('bridge', 13), P('tunnel', 12), P('plain', 10), P('bridge', 9), P('plain', 9)] } },
  { id: 'coast', nights: 12, coin: 7, rails: 5, sky: [3, 3, 2, 4],
    plan: [P('plain', 8), P('tunnel', 8), P('plain', 7), P('bridge', 9), P('plain', 7), P('tunnel', 7), P('plain', 7)],
    two: { nights: 11, sky: [3, 3, 3, 3], plan: [P('plain', 8), P('tunnel', 8), P('plain', 7), P('bridge', 9), P('plain', 7), P('tunnel', 7), P('plain', 6)] } },
];
export const SKY = ['clear', 'rain', 'frost', 'storm'];

// Fixed short shifts. A puzzle uses the same crew, orders and payday as a line.
export const puzzles = [
  { id: 'delivery', level: 0, seed: 2, coin: 0, rails: 4, sky: ['clear'],
    plan: [P('plain', 7)], two: { coin: 2 } },
  { id: 'downpour', level: 1, seed: 1, coin: 0, rails: 7, sky: ['clear', 'rain'],
    plan: [P('plain', 7), P('bridge', 8)], two: { plan: [P('plain', 7), P('bridge', 7)] } },
  { id: 'rock', level: 2, seed: 3, coin: 3, rails: 7, sky: ['frost', 'storm'],
    plan: [P('plain', 7), P('tunnel', 9)], two: { plan: [P('plain', 7), P('tunnel', 8)] } },
  { id: 'crossing', level: 4, seed: 1, coin: 3, rails: 3, sky: ['clear', 'rain', 'storm'],
    plan: [P('plain', 7), P('bridge', 8), P('tunnel', 7)], two: { plan: [P('plain', 7), P('bridge', 7), P('tunnel', 7)] } },
];

export function start({ level = 0, seed = 1, day = '', gear = 'none', trust = [.5, .5, .5, .5], puzzle, rules } = {}) {
  if (rules !== undefined && rules !== 1 && rules !== 2) throw new Error('Bad rules');
  rules ??= day && day < RULES_FROM ? 1 : RULES;
  if (!day && puzzle !== undefined) {
    let p = puzzles.find(p => p.id === puzzle);
    if (!p) throw new Error('Unknown puzzle');
    if (rules > 1) p = { ...p, ...p.two };
    const s = start({ level: p.level, seed: p.seed, rules });
    s.setup.puzzle = puzzle;
    s.works = sites(p.plan);
    s.sky = [...p.sky];
    s.nights = p.sky.length;
    s.rails = p.rails;
    s.coin = p.coin;
    return s;
  }
  if (day) { seed = fnv1a('nighttrain:' + day); level = 1 + seed % 4; gear = 'none'; trust = [.5, .5, .5, .5]; }
  const line = rules > 1 && lines[level] ? { ...lines[level], ...lines[level].two } : lines[level];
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
    setup: { level, seed, day, gear, trust: [...trust], ...(rules > 1 && { rules }) }, night: 0, nights: line.nights, sky, works,
    rails: line.rails, coin: line.coin, lamps: gear === 'lamps',
    // Two gangs arrive straight off their last job, so the first evening already has a no in it.
    // Under rules 2 the first line opens with one no, not two.
    crews: trust.map((base, i) => ({ base, energy: ENERGY, streak: i === seed % 4 ? 3 : i === (seed + 1) % 4 ? (rules > 1 && !level ? 1 : 2) : 0,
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
// `what` replaces facts in the question, to ask what would have changed the answer.
export function reply(s, i, order, what) {
  const c = s.crews[i], job = order.job;
  if (c.hurt) return { action: 'camp', verdict: 'hurt', reason: 'hurt' };
  if (job === 'camp') return { action: 'camp', verdict: 'assented', reason: '' };
  const result = answer(i, {
    job, skilled: SKILL[i] === job, energy: c.energy, streak: c.streak, pushed: c.pushed, scare: c.scare,
    owed: !!c.owed, danger: danger(s, job), promise: order.promise || '', insist: !!order.insist,
    canShore: job === 'tunnel' && danger(s, job), base: c.base, ledger: c.ledger,
    rules: rulesOf(s), unpaid: c.pay, ...what,
  });
  // Equivalent offers share an answer. Only the offered job changes name.
  // Keep the foreman's alternative (camp or shore) and verdict intact.
  if (result.plan === job) return result;
  return { ...result, plan: job, action: result.action === result.plan ? job : result.action };
}
export const replies = (s, orders) => orders.map((order, i) => reply(s, i, order));
export const trust = (s, i) => standing(i, s.crews[i].base, s.crews[i].ledger, rulesOf(s));

// The one fact behind a no, for the page to say in a sentence. It only explains;
// the verdict is HF's. The first fact here whose removal turns the answer into a
// yes; if only several together would, the first that is true. '' means yes.
const FACTS = [
  ['owed', (s, i) => s.crews[i].owed, { owed: false }],                    // you broke your word to them
  ['risk', (s, i, o) => danger(s, o.job), { danger: false }],              // the job is dangerous tonight
  ['unpaid', (s, i, o) => o.promise === 'pay' && s.crews[i].pay, { unpaid: 0 }], // the last bonus is not paid yet
  ['trust', (s, i) => trust(s, i) < .5, { faith: .5 }],                    // a crew that thought fairly of you would go
  ['shaken', (s, i) => s.crews[i].scare, { scare: 0 }],                    // an accident is on their minds
  ['tired', (s, i) => s.crews[i].streak || s.crews[i].energy < 5, { streak: 0, energy: 5 }], // they need a night off
];
export function why(s, i, order) {
  const r = reply(s, i, order), yes = what => reply(s, i, order, what).verdict === 'assented';
  if (r.verdict === 'hurt') return 'hurt';
  if (r.verdict === 'assented') return '';
  const facts = FACTS.filter(([, holds]) => holds(s, i, order));
  return (facts.find(([, , without]) => yes(without)) || facts[0] || ['tired'])[0];
}

// A broken word is heard in every tent.
function witness(n, i) { n.crews.forEach((c, j) => { if (j !== i) c.ledger.push(rulesOf(n) > 1 ? HEARD : '-0.3'); }); }

// On the last night there is no tomorrow to rest and no later pay: a night off
// cannot be promised, and a bonus only with the coin for every bonus in hand.
// `s` is the evening state; `others` counts the other bonuses offered tonight.
export function promisable(s, promise, others = 0) {
  if (rulesOf(s) < 2 || s.night < s.nights - 1) return true;
  return promise === 'pay' ? s.coin >= (s.crews.reduce((sum, c) => sum + c.pay, 0) + others + 1) * BONUS : promise !== 'rest';
}

function check(s, move) {
  if (s.outcome) throw new Error('The line is closed');
  const { orders, buy = [], settle = [], fire } = move || {};
  if (fire !== undefined && !(Number.isInteger(fire) && fire >= 0 && fire < 4)) throw new Error('Nobody there');
  if (!Array.isArray(orders) || orders.length !== 4) throw new Error('Four orders');
  for (const o of orders) {
    if (!o || !JOBS.includes(o.job) || !['', 'rest', 'pay', undefined].includes(o.promise)) throw new Error('Bad order');
    if (o.job !== 'camp' && !open(s, o.job) && !(o.job === 'tunnel' && site(s, 'shore') >= 0)) throw new Error('No such work: ' + o.job);
    if (o.job === 'camp' && (o.promise || o.insist)) throw new Error('Camp needs no promise');
    if (o.promise === 'rest' && !promisable(s, 'rest')) throw new Error('No tomorrow to rest');
  }
  if (new Set(buy).size !== buy.length || buy.some(b => !['rails', 'lamps', 'timber', 'feast'].includes(b))) throw new Error('Bad purchase');
  if (buy.includes('lamps') && s.lamps) throw new Error('Lamps are lit');
  if (buy.includes('timber') && site(s, 'shore') < 0) throw new Error('Nothing to timber');
  if (new Set(settle).size !== settle.length || settle.some(i => !Number.isInteger(i) || !s.crews[i])) throw new Error('Bad settlement');
  if (settle.some(i => s.crews[i].owed !== 'pay')) throw new Error('Nothing to settle');
  const cost = buy.reduce((sum, b) => sum + PRICE[b], 0) + settle.length * PRICE.settle;
  if (cost > s.coin) throw new Error('Not enough coin');
  const bonuses = orders.filter(o => o.promise === 'pay').length;
  if (bonuses && !promisable({ ...s, coin: s.coin - cost }, 'pay', bonuses - 1)) throw new Error('No coin for a last bonus');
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
  if (fire !== undefined) { n.crews[fire].ledger.push(rulesOf(s) > 1 ? FIRE : '+0.3'); events.push(['fire', fire]); }
  for (const i of settle) { n.crews[i].owed = ''; n.crews[i].ledger.push('+0.3'); events.push(['settled', i]); }
  if (buy.includes('rails')) n.rails += RAILS;
  if (buy.includes('lamps')) n.lamps = true;
  if (buy.includes('timber')) n.works[site(n, 'shore')].shored = true;
  if (buy.includes('feast')) for (const c of n.crews) {
    c.energy = Math.min(ENERGY, c.energy + 1); c.pushed = Math.max(0, c.pushed - 1); c.ledger.push('+0.4');
  }
  return n;
}

// Each gang works one site tonight, fixed at dusk. Rock nobody has timbered
// can still be cut by a foreman willing to risk it.
function sitesAt(n) {
  const dusk = Object.fromEntries(['track', 'bridge', 'tunnel', 'shore'].map(job => [job, site(n, job)]));
  if (dusk.tunnel < 0) dusk.tunnel = dusk.shore;
  return dusk;
}
// What a gang would add at this point of the night, or why nothing: 'rails' (none
// left), 'full' (others finish that stretch first), 'braced' (already), 'none'.
function labour(n, dusk, i, job, forced = false) {
  if (job === 'camp') return { adds: 0, idle: '' };
  if (job === 'haul') return { adds: RAILS - 1 + (SKILL[i] === 'haul' ? 2 : 0), idle: '' };
  const w = n.works[dusk[job]];
  if (!w) return { adds: 0, idle: 'none' };
  if (job === 'shore') return w.shored ? { adds: 0, idle: 'braced' } : { adds: 1, idle: '' };
  if (done(w)) return { adds: 0, idle: 'full' };
  if (job === 'track' && !n.rails) return { adds: 0, idle: 'rails' };
  const out = 2 + (SKILL[i] === job ? 1 : 0) - (forced ? 1 : 0) - (job === 'track' && n.sky[n.night] === 'storm' ? 1 : 0);
  return { adds: Math.min(Math.max(1, out), w.need - w.done, job === 'track' ? n.rails : 99), idle: '' };
}
// Danger is real: bad footing, and tired hands pushed past their word.
const slips = (n, i, job, unsafe, forced) => job !== 'camp'
  && (unsafe || (forced && (n.crews[i].streak >= 3 || n.crews[i].energy <= 1)))
  && mulberry32(fnv1a(`slip:${n.setup.seed}:${n.night}:${i}`))() < .34;

// Before anything is offered: what each crew would really add tonight at each job
// ({ adds, idle }), with the crews ahead of it doing what they answered. `s` is
// the evening state. Pass `sure` to count every crew ahead as willing and no rails
// from a hauler who has not said yes.
export function yields(s, orders, sure = false) {
  const n = { ...s, works: s.works.map(w => ({ ...w })) }, dusk = sitesAt(s);
  return orders.map((order, i) => {
    const row = Object.fromEntries(JOBS.map(job => [job, s.crews[i].hurt ? { adds: 0, idle: 'hurt' } : labour(n, dusk, i, job, !!order.insist && reply(s, i, { ...order, job }).verdict === 'complied')]));
    const r = reply(s, i, order), forced = r.verdict === 'complied';
    const job = sure && order.job !== 'haul' && r.verdict !== 'hurt' ? order.job : r.action;
    const { adds } = labour(n, dusk, i, job, forced);
    if (adds && !slips(n, i, job, danger(s, job), forced)) {
      if (job === 'haul') n.rails += adds;
      else if (job === 'shore') n.works[dusk.shore].shored = true;
      else { n.works[dusk[job]].done += adds; if (job === 'track') n.rails -= adds; }
    }
    return row;
  });
}

// One night. Purchases land first, then every foreman answers the same evening
// state, then the work, the weather, the promises and the pay.
export function play(s, move) {
  const { orders, buy = [], settle = [], fire } = move;
  const said = [], events = [], sky = s.sky[s.night];
  const n = evening(s, move, events);
  // Answers use the state after purchases and settlements, before any work.
  const heard = replies(n, orders);
  const dusk = sitesAt(n), unsafe = heard.map(r => danger(n, r.action));
  const made = [];
  heard.forEach((r, i) => {
    const c = n.crews[i], order = orders[i];
    const obeyed = r.verdict === 'assented' || r.verdict === 'complied';
    const forced = r.verdict === 'complied';
    let job = r.action, out = 0;
    const { adds, idle } = labour(n, dusk, i, job, forced);
    if (r.verdict !== 'hurt' && !obeyed) n.tally.refused++;
    if (c.hurt) { c.hurt--; job = 'camp'; }
    // Nothing to do there tonight: they turn back and rest, and no promise is booked.
    const back = idle && rulesOf(s) > 1 && job !== 'camp';
    if (back) job = 'camp';
    if (obeyed && order.promise && job !== 'camp') made.push([i, order.promise]);
    if (forced && !back) { c.pushed++; c.ledger.push('-0.5'); n.tally.pushed++; }
    const hurt = slips(n, i, job, unsafe[i], forced);
    if (hurt) {
      c.hurt = 2; c.scare = 3; n.tally.hurt++; events.push(['hurt', i, job]);
      n.crews.forEach((d, j) => { d.ledger.push(j === i ? '-0.8' : '-0.4'); d.scare = Math.max(d.scare, 2); });
    } else if (job === 'haul') { out = adds; n.rails += out; }
    else if (job === 'shore') { if (adds) { n.works[dusk.shore].shored = true; out = 1; } }
    else if (adds && job !== 'camp') {
      const w = dusk[job];
      out = adds;
      if (job === 'track') n.rails -= out;
      n.works[w].done += out;
      if (done(n.works[w])) {
        n.coin += 2; events.push(['built', w]);
        if (n.works[w].kind !== 'plain') c.ledger.push('+0.3');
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
    said.push({ ...r, asked: order.job, promise: order.promise || '', job, out, hurt, ...(back && { idle }) });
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
  // A night off promised on the way out is given before the train runs, so it takes a spare night.
  if (n.outcome === 'won' && rulesOf(n) > 1) n.crews.forEach((c, i) => {
    if (!c.rest) return;
    c.rest = false; c.ledger.push('k:rest'); n.tally.kept++; n.waited = 1; events.push(['kept', i, 'rest']);
  });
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

// Nights in hand when the train runs, after any night off still owed then.
export const spare = s => s.nights - s.night - (s.waited || 0);
export const left = s => s.works.reduce((sum, w) => sum + Math.max(0, w.need - w.done), 0);
export function score(s) {
  if (s.outcome !== 'won') return Math.max(0, 300 - left(s) * 10);
  const faith = s.crews.reduce((sum, _, i) => sum + trust(s, i), 0);
  return Math.round(1000 + spare(s) * 150 + s.tally.kept * 40 - s.tally.broken * 120
    - s.tally.pushed * 30 - s.tally.hurt * 150 + faith * 100 + s.coin * 10);
}
export function stars(s) {
  if (s.outcome !== 'won') return 0;
  return marks(s).filter(Boolean).length;
}
// Which of the three were earned: finished; nobody hurt and no word broken; early, with nobody forced.
export const marks = s => s.outcome !== 'won' ? [false, false, false]
  : [true, s.tally.broken === 0 && s.tally.hurt === 0, s.tally.pushed === 0 && spare(s) > 0];
// Trust carries to the next line, pulled halfway back toward a fair start.
export const carry = s => s.crews.map((_, i) => Math.round(Math.min(.7, Math.max(.3, (trust(s, i) + .5) / 2)) * 100) / 100);

export const save = s => ({ v: 1, setup: s.setup, moves: s.moves });
export function replay(saved) {
  if (saved?.v !== 1 || !Array.isArray(saved.moves)) throw new Error('Unknown save');
  let s = start({ ...saved.setup, rules: saved.setup?.rules ?? 1 });
  for (const move of saved.moves) s = play(s, move);
  return s;
}
