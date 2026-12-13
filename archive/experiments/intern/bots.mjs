// Scripted players for Intern to CEO. They issue the same actions the page does and pay the seconds a person pays:
// one input every `pace` seconds (2 by default). Run: node experiments/intern/bots.mjs [--off=NAME]
//   --off=bench    flagged houses never wait for the bench (every wrinkle is known from the start, the jig never wears)
//   --off=prices   every price is multiplied by four
// Either switch must move the table; check.mjs holds the bands.
import { pathToFileURL } from 'node:url';
import * as rules from './sim.js';

// A bench input for a player who misses the mark by `aim` gauge units (0 is exact).
function benchStep(state, aim = 0) {
  const b = state.bench;
  if (b.phase === 'hold' || b.until > state.t) return null;
  if (b.phase === 'lit') return ['next'];
  if (b.phase === 'closed') return ['open'];
  const want = Math.max(0, Math.min(100, b.target + b.spring + (b.target >= 50 ? -aim : aim)));
  if (b.gauge !== want) return ['adjust', want];
  return ['test'];
}

// The policy table. Each entry is one kind of player; `sensible` is the reference and the others change one thing.
const BASE = {
  aim: 1, coach: 'fix', handoff: true, bench: 'pile', buy: ['hands', 'jig', 'crew'], method: 'auto', policy: 'auto',
  send: true, orders: true, rush: false, route: 'auto', skip: 'second', trueJig: true,
  // The Company's line. The bot sees what the page shows (the view), never a workshop's true centre.
  // sample: 'routine' (the workshop read longest ago, round and round) or 'never'. reset: 'sign' (only when a chart
  // shows a sign, once `need` readings stand since it began), 'every' (after every `need` readings, sign or not) or
  // 'never'. err: how far off every reading is taken. bands: set each workshop's door check to the best its
  // readings predict. fixed: one band everywhere. follow: do what the strip suggests, nothing else.
  line: { sample: 'routine', reset: 'sign', need: 'sure', err: 0, bands: true, fixed: null, byCount: false, follow: false, endTight: false },
  // Chapter 5's trucks. 'road': the road whose waiting crates come home fastest a second, sent once it fills `fill`
  // of the truck or a branch on it has a full book. 'all': every branch with an order, at once. 'one': the first
  // branch with an order, alone. 'full': branches in list order until the truck is full. 'near': the two nearest.
  // round1: keep the round 1 orders for chapter 5 (the Options switch).
  roads: { pick: 'road', fill: 0.75 }, round1: false,
};
export const BOTS = {
  idle: null,
  sensible: {},
  'bench-specialist': { bench: 'always', buy: [], method: 'a', policy: 'a', rush: true },
  'manager-no-bench': { bench: 'never', buy: ['hands', 'jig', 'gauge', 'crew'] },
  'no-bench-no-gauge': { bench: 'never', buy: ['hands', 'jig', 'crew'] },
  'never-prestige': { handoff: false, bench: 'always', buy: [] },
  rough: { aim: 9 },
  'coach-trust': { coach: 'trust' },
  'method-reuse': { method: 'a' },
  'method-buy': { method: 'b' },
  'fixture-both': { buy: ['hands', 'jig', 'gauge', 'crew'] },
  'fixture-gauge': { buy: ['hands', 'gauge', 'crew'] },
  'fixture-none': { buy: ['hands', 'crew'] },
  'no-hands': { buy: ['jig', 'crew'] },
  'no-crews': { buy: ['hands', 'jig'] },
  'policy-locals': { policy: 'a' },
  'policy-large': { policy: 'b' },
  'buys-nothing': { buy: [] },
  'jig-worn': { trueJig: false },
  'bench-flags': { bench: 'flags' },
  'bench-all': { bench: 'all' },
  'route-go': { route: 'go' },
  'large-buy': { policy: 'b', method: 'b' },
  'locals-buy': { policy: 'a', method: 'b' },
  'large-reuse': { policy: 'b', method: 'a' },
  'route-stay': { route: 'stay' },
  'skips-all': { skip: 'all' },
  // The stranger: buys the cheapest thing on offer, sends a crew when asked, goes to the bench when its badge shows,
  // and never touches a setting. Played at one input every five seconds. 'new-stock' also buys new parts from the start.
  cold: { buy: ['hands', 'jig', 'gauge', 'crew'], method: 'a', policy: 'a', route: 'go' },
  'new-stock': { buy: ['hands', 'jig', 'gauge', 'crew'], method: 'b', policy: 'a', route: 'go' },
  // The Company (chapter 4). Each changes one thing about how `sensible` runs the line.
  'all-tight': { line: { sample: 'never', fixed: 4 } },
  'all-loose': { line: { sample: 'never', fixed: 16 } },
  'never-sample': { line: { sample: 'never', byCount: true } },
  'no-bands': { line: { bands: false } },
  'reads-off-6': { line: { err: 6 } },
  'sign-one': { line: { need: 1 } },                          // resets on the first dot of a sign
  'sign-four': { line: { need: 4 } },                         // waits for four dots after the one outside the band
  tamper: { line: { reset: 'every', need: 1 } },              // resets on every single reading
  'tamper-12': { line: { reset: 'every', need: 1, fixed: 12, bands: false } },   // the same, with every door checking to the customer's band
  'tamper-16': { line: { reset: 'every', need: 1, fixed: 16, bands: false } },
  'sensible-12': { line: { fixed: 12, bands: false } },
  'timer-three': { line: { reset: 'every', need: 3 } },       // resets after every third reading, sign or not
  'never-reset': { line: { reset: 'never' } },
  'line-cold': { line: { follow: true } },                    // does what the strip suggests, nothing else
  'line-must': { line: { follow: true, must: true } },        // does what the card says must be done; never what it marks optional
  'line-idle': { line: { sample: 'never', bands: false } },
  'line-wait': { line: { sample: 'wait' } },                  // samples only a workshop the line says needs it: no routine sample
  'wait-bare': { line: { sample: 'wait', bands: false } },      // the same, and no door checks
  'end-tight': { line: { endTight: true } },                  // at the count, checks every door to 4
  // Chapter 5 (the trucks). Each changes how `sensible` loads the truck.
  'roads-now': { roads: { pick: 'road', fill: 0 } },          // the best road as soon as the truck is home
  'roads-all': { roads: { pick: 'all' } },
  'roads-full': { roads: { pick: 'full' } },
  'roads-near': { roads: { pick: 'near' } },
  'roads-one': { roads: { pick: 'one' } },
  'roads-cold': { roads: { pick: 'follow' } },                // does what the card says, nothing else
  'roads-idle': { roads: { pick: 'none' } },
  'round-one': { round1: true },                              // chapter 5 on the round 1 orders
};
// One control, pressed again and again from the start of a chapter. None of them may move the chapter on.
export const TAPS = {
  'tap-open': () => ['open'],
  'tap-test': s => [s.bench.phase === 'closed' ? 'open' : 'test'],
  'tap-next': () => ['next'],
  'tap-handoff': () => ['handoff'],
  'tap-hire': () => ['buy', 'hands', 0],
  'tap-jig': () => ['buy', 'jig'],
  'tap-method': s => ['method', s.method === 'a' ? 'b' : 'a'],
  'tap-policy': s => ['policy', s.policy === 'a' ? 'b' : 'a'],
  'tap-send': () => ['send', 0, 1],
  'tap-skip': () => ['skip'],
  'tap-stay': () => ['stay'],
  'tap-order': () => ['a'],
  'tap-pull': () => ['pull', 0],
  'tap-band': s => ['band', 0, s.co?.shops[0].band === 4 ? 8 : 4],
  'tap-go': () => ['go'],
  'tap-pick': () => ['pick', 0],
};

function benchOr(p, state, view) {
  const src = view.source?.src;
  return src === 'pile' || (src === 'back' && view.source.teach) ? benchStep(state, p.aim) : null;
}
// The line of workshops. `co` is the Company's state (read only for what is on the gauge), `v` its view.
export function line(q, co, v) {
  // A workshop on its first 40 since a reset shows no forecast: its door check stays as it is.
  const best = shop => shop.bands.slice().sort((x, y) => y.rate - x.rate)[0] ?? { band: shop.band, rate: 0 };
  const here = shop => shop.bands.find(o => o.band === shop.band)?.rate ?? 0;
  const reading = () => (!co.at.moved ? ['adjust', Math.max(0, Math.min(100, 50 + co.at.off + q.err))] : ['read']);
  if (q.follow) {
    const g = v.suggest;
    if (!g || (q.must && g.optional)) return null;
    return g.what === 'handoff' || g.what === 'none' ? null : g.what === 'read' ? reading() : g.what === 'take' ? ['take', g.shop] : g.what === 'band' ? ['band', g.shop, g.band] : [g.what, g.shop];
  }
  if (q.fixed !== null) { const i = co.shops.findIndex(shop => shop.band !== q.fixed); if (i >= 0) return ['band', i, q.fixed]; }
  // The count is met: check every door to 4, so nothing comes back (and nearly nothing ships).
  // A door check that keeps a workshop failing whatever its centre (closure review M1): a player who adapts door checks loosens it, as the card says.
  if (q.bands) { const i = v.shops.findIndex(shop => shop.need === 'thin' && shop.door !== undefined); if (i >= 0) return ['band', i, v.shops[i].door]; }
  if (q.endTight && v.done) { const i = co.shops.findIndex(shop => shop.band !== 4); if (i >= 0) return ['band', i, 4]; return null; }
  if (q.sample === 'never') {
    if (q.byCount) for (let i = 0; i < v.shops.length; i++) if (best(v.shops[i]).band !== v.shops[i].band && best(v.shops[i]).rate > here(v.shops[i]) * 1.05) return ['band', i, best(v.shops[i]).band];
    return null;
  }
  if (v.at) return v.at.stale ? ['back', -1] : reading();
  const ids = v.shops.map((shop, i) => i);
  const alarm = ids.find(i => v.shops[i].sign) ?? -1;
  const ready = q.reset === 'never' ? -1 : ids.find(i => v.shops[i].proposal && v.shops[i].proposal.shift !== 0 && (q.reset === 'every' ? v.shops[i].proposal.n >= q.need : v.shops[i].sign && (q.need === 'sure' ? v.shops[i].proposal.sure : v.shops[i].proposal.n >= q.need))) ?? -1;
  if (ready >= 0) return ['set', ready];
  const focus = q.reset === 'sign' ? alarm : q.reset === 'every' ? ids.find(i => v.shops[i].fresh > 0) ?? -1 : -1;
  if (v.tray.some(unit => !unit.stale)) return ['take', focus >= 0 ? focus : undefined];
  if (q.bands) for (const i of ids) if (v.shops[i].held && !v.shops[i].need && best(v.shops[i]).band !== v.shops[i].band && best(v.shops[i]).rate > here(v.shops[i]) * 1.03) return ['band', i, best(v.shops[i]).band];
  if (v.room <= 0) return null;
  // No sign: the workshop the line says needs the player (its method changed, or its last 40 say it is failing) is
  // looked at first. `wait`: no routine sample, only those.
  if (focus >= 0 || v.need >= 0) return ['pull', focus >= 0 ? focus : v.need];
  if (q.sample === 'wait' || (v.done && v.steady)) return null;
  return ['pull', ids.sort((x, y) => v.shops[x].seen - v.shops[y].seen || x - y)[0]];
}
// The trucks. `v` is the network's view. One input at a time: a pick (or an unpick) per input, then the send.
export function roads(q, v) {
  if (!v.home || v.done) return null;
  const open = v.branches.map((b, i) => i).filter(i => v.branches[i].open && v.branches[i].wait > 0);
  let want = null;
  if (q.pick === 'none') return null;
  if (q.pick === 'road' || q.pick === 'follow') {
    const b = v.best;
    if (!b) return null;
    if (q.pick === 'road' && b.crates < q.fill * v.room && !b.pick.some(i => v.branches[i].full)) return null;
    want = b.pick;
  } else if (q.pick === 'all') want = open;
  else if (q.pick === 'one') want = open.slice(0, 1);
  else if (q.pick === 'near') want = open.sort((x, y) => v.branches[x].at - v.branches[y].at).slice(0, 2);
  else if (q.pick === 'full') {
    let left = v.room; want = [];
    for (const i of open) { if (left <= 0) break; want.push(i); left -= v.branches[i].wait; }
    if (left > 0) return null;
  }
  if (!want.length) return null;
  // The card loads its road in one tap.
  if (q.pick === 'follow' && !want.every(i => v.branches[i].picked)) return ['road', v.best.road];
  const off = v.branches.findIndex((b, i) => b.picked && !want.includes(i));
  if (off >= 0) return ['pick', off];
  for (const i of want) if (!v.branches[i].picked && v.trip.crates < v.room) return ['pick', i];
  return ['go'];
}
function decide(p, state, view) {
  if (state.solo) return p.skip === 'all' && state.solo.phase < 2 ? ['skip'] : null;
  const b = state.bench;
  if (b.phase === 'open' || b.phase === 'hold') {
    // Mina's second coached try: let it stand, or nudge it exact.
    if (b.src === 'guide' && state.coach?.unit === 1 && p.coach === 'trust' && !b.failed) return b.until > state.t || b.phase === 'hold' ? null : ['test'];
    return benchStep(state, p.aim);
  }
  if (state.coach) return view.canSkip && (p.skip === 'all' || state.coach.unit === 1) ? ['skip'] : null;
  if (view.canHandoff && p.handoff) return ['handoff'];
  if (state.co && !state.late) return line({ ...BASE.line, ...p.line }, state.co, view.co);
  if (state.stage === 0) return benchStep(state, p.aim);
  if (p.round1 && view.rules5 === 'roads') return ['rules5', 'round1'];
  if (view.nw) return roads({ ...BASE.roads, ...p.roads }, view.nw);
  if (state.late) {
    if (p.rush && view.source) return benchStep(state, p.aim);
    if (!p.orders || state.late.order) return null;
    const L = view.late, stage = state.late.stage;
    const choice = stage === 6 ? (state.late.relays > 0 ? 'b' : 'a') : (state.late.completed[stage] % 2 === 0 ? 'a' : 'b');
    if (choice === 'b' && L.canB) return ['b'];
    return L.canA ? ['a'] : L.canB ? ['b'] : null;
  }
  // A flagged unit that waits comes before a move: a crew left idle by the pile gets its work back from the bench,
  // and sending it on instead can go round for ever.
  if (p.send && p.bench !== 'never' && view.source?.src === 'pile' && view.sendable.length) return benchStep(state, p.aim);
  // The one routing decision: a crew that has just learned a wrinkle goes where that wrinkle waits, or stays.
  // 'auto' goes when four or more wait there; 'go' always goes; 'stay' never does.
  if (view.route) {
    const go = p.route === 'go' || (p.route === 'auto' && view.route.waiting[0] >= 4);
    return go ? ['send', view.route.crew, view.route.sites[0]] : ['stay'];
  }
  if (p.send) {
    // A crew stopped where it stands (only units it cannot do are left) goes to the first district with room.
    for (const i of view.sendable) {
      const open = view.free.filter(site => site !== state.crews[i].site);
      if (open.length) return ['send', i, open[0]];
    }
  }
  // Cheapest thing that can be paid for now.
  const offers = [];
  if (p.buy.includes('hands')) view.price.hands.forEach((cost, i) => { if (cost !== null && state.coins >= cost) offers.push([cost, ['buy', 'hands', i]]); });
  if (p.buy.includes('crew') && view.price.crew !== null && state.coins >= view.price.crew) offers.push([view.price.crew, ['buy', 'crew']]);
  for (const what of ['jig', 'gauge']) {
    if (p.buy.includes(what) && view.price[what] !== null && state.salvage >= view.price[what]) offers.push([view.price[what], ['buy', what]]);
  }
  // 'first' names a purchase that is made before anything else is bought.
  if (p.first && view.price[p.first] !== null && state.stage >= 1) return state.salvage >= view.price[p.first] ? ['buy', p.first] : state.method !== 'a' ? ['method', 'a'] : benchOr(p, state, view);
  if (offers.length) return offers.sort((x, y) => x[0] - y[0])[0][1];
  // The bench: flagged units always; a returned unit while it can still teach its crew ('all': every returned unit).
  const src = view.source?.src;
  if (p.bench !== 'never' && (src === 'pile' || (src === 'back' && p.bench !== 'flags' && ((view.source.teach && (p.trueJig || view.source.cause !== 2)) || p.bench === 'all')))) return benchStep(state, p.aim);
  // Reuse while a fixture is still wanted, then buy new for pace.
  const wantsParts = ['jig', 'gauge'].some(what => p.buy.includes(what) && view.price[what] !== null);
  const method = p.method === 'auto' ? (wantsParts ? 'a' : 'b') : p.method;
  if (state.method !== method) return ['method', method];
  if (state.stage === 2) {
    const locked = rules.TOWN.some(site => !rules.isOpen(state, site));
    const policy = p.policy === 'auto' ? (locked ? 'a' : 'b') : p.policy;
    if (state.policy !== policy) return ['policy', policy];
  }
  if (p.bench === 'always' && view.source) return benchStep(state, p.aim);
  return null;
}

// What a named player would do now, for a driver that presses the page's own controls.
export function choose(name, state, view) {
  return BOTS[name] === null ? null : decide({ ...BASE, ...BOTS[name] }, state, view);
}

const DECISION = new Set(['handoff', 'buy', 'send', 'stay', 'method', 'policy', 'a', 'b', 'skip', 'pull', 'take', 'back', 'read', 'set', 'band', 'go']);

// Play one policy. `from` is a state to start from (a chapter's first moment); `off` breaks a rule on purpose.
export function play(name, { seed = 1, maxSeconds = 3600, sim = rules, from = null, until = () => false, pace = 2, off = null, tap = null, preferences = {} } = {}) {
  const p = tap ? null : BOTS[name] === null ? null : { ...BASE, ...BOTS[name] };
  if (!tap && !(name in BOTS)) throw new Error(`Unknown bot ${name}`);
  let state = from ?? sim.create(seed);
  // With the bench off, every crew is born knowing every wrinkle and working to a perfect tolerance.
  const benchOff = s => ({ ...s, worn: 0, crews: s.crews.map(c => ({ ...c, learn: [0, sim.LESSONS, sim.LESSONS], tol: 100 })) });
  const startT = state.t;
  const inputs = [], decisions = [], marks = [];
  let seen = state.stage;
  const prefs = p?.round1 ? { ...preferences, round1: true } : preferences;
  const wait = step => { state = sim.advance(state, step, false, prefs); };
  while ((state.t - startT) / 1000 < maxSeconds && !state.done && !until(state)) {
    if (off === 'bench' && (state.worn > 0 || state.crews.some(c => c.tol < 100))) state = benchOff(state);
    wait(pace);
    if (state.stage !== seen) { marks[state.stage] = state.t / 1000; seen = state.stage; }
    if (state.done || until(state)) break;
    const view = sim.view(state, prefs);
    let action = tap ? TAPS[tap](state, view) : p && decide(p, state, view);
    if (!action) continue;
    if (off === 'prices' && action[0] === 'buy') {
      // Four times the price: the purchase goes through only when four times the money is there.
      const cost = action[1] === 'hands' ? view.price.hands[action[2]] : view.price[action[1]];
      const purse = action[1] === 'jig' || action[1] === 'gauge' ? state.salvage : state.coins;
      if (purse < cost * 4) continue;
    }
    const before = state;
    state = sim.act(state, action[0], action[1], action[2], prefs);
    if (state.stage !== seen) { marks[state.stage] = state.t / 1000; seen = state.stage; }
    const at = state.t / 1000;
    inputs.push({ at, stage: before.stage, action });
    // A decision: a purchase, a route, a switch, a handoff or a commission, or starting a flagged or coached unit.
    const pileStart = action[0] === 'open' && state.bench.phase === 'open' && (state.bench.src === 'pile' || state.bench.src === 'back');
    const coachCall = action[0] === 'test' && before.bench.src === 'guide';
    if (state !== before && (DECISION.has(action[0]) || pileStart || coachCall) && JSON.stringify(state) !== JSON.stringify(before)) decisions.push(at);
  }
  return { state, inputs, decisions, marks };
}

// Longest wait between decisions in the window [from, from + span] seconds. The table uses first handoff to minute ten.
export function longestGap(decisions, from, span) {
  const inside = [from, ...decisions.filter(at => at > from && at < from + span), from + span];
  let gap = 0;
  for (let i = 1; i < inside.length; i++) gap = Math.max(gap, inside[i] - inside[i - 1]);
  return gap;
}

// The town as a first-time player meets it: the longest stretch with nothing the named player would do, the time
// crews stood with no work, and the most coins held (at all, and with nothing left to pay for).
export function town(name, { seed = 1, pace = 5, sim = rules, maxSeconds = 5400 } = {}) {
  let prev = 0, from = null, quiet = 0, idle = 0, peak = 0, spare = 0;
  const { state, marks } = play(name, { seed, pace, sim, maxSeconds, until: s => {
    if (s.stage !== 2 || s.t === prev) { prev = s.t; return false; }
    const dt = s.t - prev, v = sim.view(s);
    prev = s.t;
    idle += v.idleCrews.length * dt;
    peak = Math.max(peak, s.coins);
    if (![...v.price.hands, v.price.crew].some(cost => cost !== null)) spare = Math.max(spare, s.coins);
    if (decide({ ...BASE, ...BOTS[name] }, s, v)) from = null;
    else { from ??= s.t - dt; quiet = Math.max(quiet, s.t - from); }
    return false;
  } });
  return { state, marks, quiet: quiet / 1000, idle: idle / 1000, peak, spare };
}

export function row(name, options = {}) {
  const { state, inputs, decisions, marks } = play(name, options);
  const min = n => (n === undefined ? '' : (n / 60).toFixed(1));
  const h1 = marks[1];
  return {
    name, stage: state.stage, done: state.done, 'h1 s': h1 === undefined ? '' : Math.round(h1), 'h2 min': min(marks[2]), 'h3 min': min(marks[3]),
    'end min': state.done ? min(state.t / 1000) : '', lit: state.lit, coins: state.coins, parts: state.recovered, trust: state.trust,
    back: state.flawed, tol: state.crews.map(c => c.tol).join(' '), inputs: inputs.length,
    'gap10 s': h1 === undefined ? '' : Math.round(longestGap(decisions, h1, 600 - h1)), hand: state.hand.n, misses: state.hand.misses,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const off = process.argv.find(arg => arg.startsWith('--off='))?.slice(6) ?? null;
  console.log(`Intern to CEO, build ${rules.BUILD}, seed 1, one input every 2 s, up to 60 minutes${off ? `, with ${off} off` : ''}`);
  console.table(Object.keys(BOTS).map(name => row(name, { off })));
  const starts = [1, 2, 3].map(stage => play('sensible', { until: s => s.stage === stage }).state);
  console.log('One control pressed for five minutes from the first moment of each chapter (the chapter must not move on):');
  console.table(Object.keys(TAPS).flatMap(tap => [null, ...starts].map((from, chapter) => {
    const idle = play('idle', { from, maxSeconds: 300 }).state;
    const { state } = play('idle', { from, maxSeconds: 300, tap });
    return { tap, chapter, stage: state.stage, lit: state.lit - idle.lit, coins: state.coins - idle.coins, trust: state.trust - idle.trust, hand: state.hand.n };
  })));
  console.log('Sensible player by seed:');
  console.table([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(seed => row('sensible', { seed, off })));
}
