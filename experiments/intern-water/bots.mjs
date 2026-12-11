import assert from 'node:assert/strict';
import * as s from './sim.js';

const apply = (state, kind, value) => s.reduce(state, s.action(kind, value));
const branches = [
  { permit: 'cross', policy: 'main' },
  { permit: 'tank', policy: 'main' },
  { permit: 'cross', policy: 'local' },
];
const all = [...branches, { permit: 'tank', policy: 'local' }];

const buildIntent = plan => ({ from: plan.permit === 'tank' ? 'token' : 'ridge', to: plan.site ?? 'terrace' });
const sideChoices = brief => s.LATERALS.flatMap((key, at) => {
  const optionalShort = (brief.priority + 1) % s.LATERALS.length;
  return brief.turn === 2 && at === optionalShort ? [] : [{ at: key, units: brief.needs[at] }];
});
function liveShift(state, turn, plan, send) {
  send('valve', { at: 'main', units: plan.policy });
  for (const valve of sideChoices(s.shiftBrief(state, turn))) send('valve', valve);
  send('forecast');
  send('commit', turn);
}

function pending(s0) {
  const options = [s.primary(s0)];
  if (s0.stage === 'district') {
    if (!s0.traced) options.push(s.action('inspect', 'hub'));
    for (const key of s.DISTRICTS) {
      options.push(s.action('link', key), s.action('buffer', key));
    }
  }
  if (s0.stage === 'steward') {
    const { draft, committed } = s0.steward;
    for (const plan of branches) options.push(s.action('build', buildIntent(plan)));
    options.push(s.action('valve', { at: 'main', units: draft.policy === 'main' ? 'local' : 'main' }));
    options.push(s.action('resetShift'), s.action('commit', committed.length));
  }
  return options.some(input => s.reduce(s0, input) !== s0);
}

// Times are assumed think, read and gesture time in seconds. Paced play also watches both promotions.
const time = {
  start: 14, gate: 13, dispatch: 13, teach: 16, audition: 12, unseen: 14, handoff: 10, revise: 8,
  inspect: 12, link: 18, buffer: 15, districtTest: 12, checkpoint: 10, build: 5, valve: 3, resetShift: 2,
  forecast: 4, commit: 6, readCharter: 4,
};

function play({ seed = s.SEED, accuracy = 1, paced = true, index = 0, rule = 'bank', target = 'ridge', late = true } = {}) {
  let state = s.create(seed);
  let attempts = 0;
  let hits = 0;
  let blocked = 0;
  let last = 0;
  let windows = 0;
  const boardTouches = [];
  const draftTouches = new Map();
  let buildAt = null;
  let lastCommit = 0;
  const send = (kind, value, seconds = time[kind]) => {
    const duration = paced ? 1000 * seconds : 0;
    if (state.crewAt !== null && state.stage !== 'end') {
      windows++;
      last = pending(state) ? 0 : last + duration;
      blocked = Math.max(blocked, last);
    }
    const before = s.elapse(state, state.clock + duration);
    state = apply(before, kind, value);
    if (state !== before && before.stage === 'steward') {
      if (kind === 'build') buildAt = state.clock;
      if (kind === 'valve') draftTouches.set(value.at, state.clock);
      if (kind === 'resetShift') draftTouches.clear();
      if (kind === 'commit') {
        if (value === 0 && buildAt !== null) boardTouches.push(buildAt);
        boardTouches.push(...draftTouches.values());
        draftTouches.clear();
        lastCommit = state.clock;
      }
    }
    if (paced && ['handoff', 'checkpoint'].includes(kind) && state !== before) {
      state = s.elapse(state, state.clock + 2800);
    }
  };
  const correct = () => {
    const hit = ((attempts * 7 + index * 11) % 20) < accuracy * 20;
    attempts++;
    hits += Number(hit);
    return hit;
  };
  send('start');
  for (let i = 0; i < 3; i++) {
    const { need, supply } = s.order(state);
    const clinic = need + Number(rule === 'boost');
    const targets = [clinic, supply - clinic];
    targets.forEach((units, at) => send('gate', { at, units: correct() ? units : units - 1 }));
    const old = state.job;
    send('dispatch');
    if (state.stage === 'tender' && state.job === old) {
      targets.forEach((units, at) => {
        if (state.gates[at] !== units) send('gate', { at, units }, 4);
      });
      send('dispatch', undefined, 5);
    }
  }
  send('teach', correct() ? rule : 'fixed');
  send('audition');
  send('unseen');
  if (!state.audition.pass) {
    send('revise');
    send('teach', rule, 7);
    send('audition', undefined, 5);
    send('unseen', undefined, 5);
  }
  send('handoff');
  send('inspect', 'hub');
  send('link', 'ridge');
  send('link', 'terrace');
  send('buffer', correct() ? target : s.DISTRICTS.find(key => key !== target));
  send('districtTest');
  send('inspect', 'station');
  send('checkpoint');
  if (late) {
    const plan = [...branches].sort((a, b) => s.predict(state, b).total - s.predict(state, a).total)[0];
    if (!correct()) send('build', buildIntent(branches.find(candidate => candidate.permit !== plan.permit)));
    send('build', buildIntent(plan));
    for (let turn = 0; turn < 3; turn++) {
      const chosen = [{ at: 'main', units: plan.policy }, ...sideChoices(s.shiftBrief(state, turn))];
      let miss = false;
      for (const valve of chosen) {
        const hit = correct();
        const units = hit ? valve.units : valve.at === 'main' ? (valve.units === 'main' ? 'local' : 'main') : valve.units - 1;
        send('valve', { at: valve.at, units });
        miss ||= !hit;
      }
      if (miss) {
        send('resetShift');
        for (const valve of chosen) send('valve', valve, 1.5);
      }
      send('forecast');
      send('commit', turn);
    }
    send('readCharter');
  }
  const finalMinuteTouches = boardTouches.filter(at => at > lastCommit - 60_000 && at <= lastCommit).length;
  return { state, hits, attempts, blocked, windows, finalMinuteTouches };
}

const results = [];
function line(test, pass, evidence) { results.push({ check: test, result: pass ? 'PASS' : 'FAIL', evidence }); }
const timeLabel = ms => `${Math.floor(ms / 60000)}m ${(ms % 60000 / 1000).toFixed(0)}s`;
const scheme = result => result.turns.map(row => row.given.join('/')).join(' → ');
const describe = (state, plan) => `${plan.permit}/${plan.policy}: ${scheme(s.predict(state, plan))} `;

const idle = s.elapse(apply(s.create(), 'start'), 540_000);
line('Do nothing', idle.stage === 'tender' && idle.samples.length === 0, '9m · 0 orders');
let obvious = s.create();
for (let now = 1000; now <= 540_000; now += 1000) {
  obvious = s.elapse(obvious, now);
  obvious = s.reduce(obvious, s.primary(obvious));
}
line('Press prominent once per second', obvious.stage === 'tender' && obvious.crewAt === null, `540 presses · ${obvious.stage} · ${obvious.samples.length} orders`);

for (const [name, expected] of [['Sloppy', .60], ['Careful', .95]]) {
  const sample = Array.from({ length: 20 }, (_, index) => play({ accuracy: expected, index }));
  const observed = sample.reduce((sum, item) => sum + item.hits, 0) / sample.reduce((sum, item) => sum + item.attempts, 0);
  const finished = sample.filter(item => item.state.stage === 'end').length;
  line(`${name} accuracy`, Math.abs(observed - expected) <= .05, `${(100 * observed).toFixed(0)}% first choices · ${finished}/20 sign after corrections`);
}
const careful = play({ accuracy: .95 });
const immediate = play({ paced: false });
line('Careful board touches in final minute', careful.finalMinuteTouches >= 8, `${careful.finalMinuteTouches} retained build/valve changes · excludes discarded changes, forecast, confirmation and read`);
line('Careful through checkpoint and charter', careful.state.stage === 'end' && careful.state.clock >= 360_000 && careful.state.clock <= 540_000, `${timeLabel(careful.state.clock)} modelled deliberate input`);
line('Longest post-handoff decision gap', careful.windows > 0 && careful.blocked < 8000 && immediate.state.stage === 'end', `${careful.blocked / 1000}s blocked · immediate-input run signed`);

const ridge = rule => play({ paced: false, rule, late: false }).state;
const bank = ridge('bank');
const boost = ridge('boost');
let spectator = apply(bank, 'build', buildIntent(branches[1]));
for (let now = 1000; now <= 540_000; now += 1000) {
  spectator = s.elapse(spectator, now);
  spectator = s.reduce(spectator, s.primary(spectator));
}
line('Forecast-only at the steward board', spectator.stage === 'steward' && spectator.steward.committed.length === 0,
  '540 taps · no shift committed');

const bankTank = s.predict(bank, branches[1]);
const boostTank = s.predict(boost, branches[1]);
const bankCross = s.predict(bank, branches[0]);
const boostCross = s.predict(boost, branches[0]);
line('Lesson changes same-seed permit', bankTank.passed && !boostTank.passed && !bankCross.passed && boostCross.passed,
  `seed ${s.SEED}, Ridge buffer · Bank ${describe(bank, branches[1])}· Boost ${describe(boost, branches[1])}· Boost ${describe(boost, branches[0])}`);

const terrace = play({ paced: false, target: 'terrace', late: false }).state;
const ridgeWins = { ...bank, seed: 2 };
const terraceWins = { ...bank, seed: 23 };
const score = (state, plan) => s.predict(state, plan).total;
const orientations = [
  ['Taught bank vs boost', score(bank, branches[1]) > score(boost, branches[1]) && score(boost, branches[0]) > score(bank, branches[0]),
    `tank/main bank ${bankTank.total} > boost ${boostTank.total} · cross/main boost ${boostCross.total} > bank ${bankCross.total}`],
  ['Ridge vs Terrace buffer',
    score(ridgeWins, branches[1]) > score({ ...ridgeWins, buffer: 'terrace' }, branches[1]) &&
    score({ ...terrace, seed: terraceWins.seed }, branches[1]) > score(terraceWins, branches[1]),
    `seed 2 tank/main Ridge ${score(ridgeWins, branches[1])} > Terrace ${score({ ...ridgeWins, buffer: 'terrace' }, branches[1])} · seed 23 tank/main Terrace ${score({ ...terrace, seed: 23 }, branches[1])} > Ridge ${score(terraceWins, branches[1])}`],
  ['Cistern vs cross-feed permit', bankTank.total > bankCross.total && boostCross.total > boostTank.total,
    `seed ${s.SEED} bank tank ${bankTank.total} > cross ${bankCross.total} · boost cross ${boostCross.total} > tank ${boostTank.total}`],
  ['Main first vs Stock first',
    score(bank, branches[1]) > score(bank, all[3]) && score({ ...bank, seed: 7 }, branches[2]) > score({ ...bank, seed: 7 }, branches[0]),
    `seed ${s.SEED} tank main ${score(bank, branches[1])} > local ${score(bank, all[3])} · seed 7 cross local ${score({ ...bank, seed: 7 }, branches[2])} > main ${score({ ...bank, seed: 7 }, branches[0])}`],
];
for (const [name, pass, evidence] of orientations) line(name, pass, evidence);

const stocked = s.elapse(boost, 135_000);
const upgraded = apply(stocked, 'buy');
line('Backline vs keeping pipe',
  score(upgraded, branches[1]) > score(stocked, branches[1]) &&
  score(upgraded, branches[0]) === score(stocked, branches[0]) && s.pipeStock(stocked) > s.pipeStock(upgraded),
  `tank ${score(upgraded, branches[1])} vs ${score(stocked, branches[1])} delivered · cross ${score(stocked, branches[0])} either way, keep ${s.pipeStock(stocked) - s.pipeStock(upgraded)} pipe`);

// Fixed fixtures exercise four isolated builds, eight cases that need early local stock,
// ten routine cases and two intentionally infeasible gusts. They measure coverage, not prevalence.
const fixtures = [
  [s.SEED, 'bank','ridge'], [9,'bank','terrace'], [33,'bank','ridge'], [30,'bank','terrace'],
  [1,'bank','ridge'], [6,'bank','ridge'], [7,'bank','ridge'], [8,'boost','ridge'],
  [14,'bank','ridge'], [20,'bank','ridge'], [37,'bank','ridge'], [43,'bank','ridge'],
  [2,'boost','ridge'], [4,'bank','ridge'], [5,'boost','terrace'], [11,'boost','ridge'],
  [18,'bank','ridge'], [19,'boost','terrace'], [23,'bank','terrace'], [28,'bank','ridge'],
  [35,'boost','ridge'], [34,'boost','ridge'], [3,'boost','terrace'], [22,'boost','ridge'],
];

function simulateStrategy(state, plan) {
  state = apply(state, 'build', buildIntent(plan));
  const send = (kind, value) => { state = apply(state, kind, value); };
  for (let turn = 0; turn < 3; turn++) liveShift(state, turn, plan, send);
  assert.equal(state.forecasts, 0);
  return state;
}

// Independent stock accounting. Each entry is a tank or supply token; delivery consumes tokens
// using FIFO buckets of their sources rather than updating the simulator's aggregates.
function reference({ supply, closed }, rule, buffer, backline, plan) {
  const isCross = plan.permit === 'cross';
  const stationed = s.DISTRICTS.indexOf(buffer);
  const capacities = [0, isCross ? 0 : 4, isCross ? 2 : 0];
  capacities[stationed] += 2;
  const inventories = [[], [], []];
  const records = [];
  for (let turn = 0; turn < 3; turn++) {
    const main = Array(supply[turn]).fill('main');
    const recipients = [[], []];
    const breaker = turn === 2 ? closed : -1;
    const access = breaker === -1 ? [0, 1] : [1 - breaker, ...(isCross ? [breaker] : [])];
    if (turn > 0 && rule === 'boost') recipients[0].push('relief');
    if (turn === 2 && backline) recipients[1].push('backline');
    const deliver = (source, target, crossed = false) => {
      while (source.length && recipients[target].length < 3) {
        if (crossed && recipients[target].filter(token => token === 'cross').length === 3) break;
        recipients[target].push(crossed ? 'cross' : source[0]);
        source.shift();
      }
    };
    const leaveLocal = () => recipients.forEach((_, target) => deliver(inventories[target], target));
    if (plan.policy === 'local') leaveLocal();
    for (const target of access) deliver(main, target, target === breaker);
    if (plan.policy === 'main') leaveLocal();
    for (const target of access) deliver(inventories[2], target, target === breaker);
    if (turn === 0) {
      if (rule === 'bank') main.push('bank', 'bank');
      const fillOrder = [stationed, 2, 1 - stationed];
      for (const target of fillOrder) {
        while (main.length && inventories[target].length < capacities[target]) inventories[target].push(main.shift());
      }
    }
    records.push({ given: recipients.map(tokens => tokens.length), stock: inventories.map(tokens => tokens.length), spill: main.length });
  }
  return records;
}

let plannerWins = 0;
let repeatWins = 0;
let greedyWins = 0;
let referenceCases = 0;
const winningPermits = new Set();
for (const [seed, rule, target] of fixtures) {
  const state = play({ seed, rule, target, paced: false, late: false }).state;
  // Agents choose a build from the public incident sheet before its first irreversible commit.
  // All execute it on the board with one current-shift forecast per shift.
  const rank = evaluate => [...branches].sort((a, b) => evaluate(s.predict(state, b)) - evaluate(s.predict(state, a)))[0];
  const planned = simulateStrategy(state, rank(report => report.total));
  const repeat = simulateStrategy(state, branches[0]);
  const greedy = simulateStrategy(state, rank(report => {
    const { given, direct } = report.turns[1];
    return (given[0] + given[1]) * 100 - direct[0] - direct[1];
  }));
  if (planned.stage === 'end') {
    plannerWins++;
    winningPermits.add(planned.steward.permit);
  }
  repeatWins += Number(repeat.stage === 'end');
  greedyWins += Number(greedy.stage === 'end');
  for (const plan of all) for (const backline of [false, true]) {
    const active = simulateStrategy({ ...state, backline }, plan);
    const actual = active.steward.committed.map(({ row: { given, stock, spill } }) => ({ given, stock, spill }));
    assert.deepEqual(actual, reference(s.incident(seed), rule, target, backline, plan));
    const side = active.steward.committed.map(({ row }) => row.sideGiven);
    assert.deepEqual(side.slice(0, 2), [[1, 2, 1], [2, 1, 2]]);
    assert.equal(side[2].reduce((sum, units) => sum + units, 0), 4);
    assert.equal(side[2][seed % 3], 2);
    referenceCases += 3;
  }
}

const count = fixtures.length;
line('24 incidents, equal three-forecast budgets', plannerWins / count >= .8 && (plannerWins - repeatWins) / count >= .3 && (plannerWins - greedyWins) / count >= .3 && winningPermits.size === 2,
  `Planner ${plannerWins}/${count} · repeat-last ${repeatWins}/${count} · greedy ${greedyWins}/${count} · ${[...winningPermits].join(' and ')} win`);
line('Independent flow accounting', referenceCases === count * all.length * 2 * 3, `${referenceCases} turns agree`);

let same = true;
for (const delta of [45_500, 300_000, 3_600_000, 86_400_000]) {
  let foreground = bank;
  for (let t = 1000; t < delta; t += 1000) foreground = s.elapse(foreground, t);
  foreground = s.elapse(foreground, delta);
  const closed = s.elapse(JSON.parse(JSON.stringify(bank)), delta);
  same &&= s.pipeStock(foreground) === s.pipeStock(closed) && JSON.stringify(foreground) === JSON.stringify(closed);
}
const recovered = simulateStrategy(apply(s.elapse(bank, 86_400_000), 'buy'), branches[1]);
line('Closed/open stock and decisions', same && immediate.state.stage === 'end' && recovered.stage === 'end', '45.5s, 5m, 1h and 1d match · immediate and capped resumes sign');

console.log('| Check | Result | Evidence |');
console.log('| --- | --- | --- |');
for (const { check, result, evidence } of results) console.log(`| ${check} | ${result} | ${evidence.trim()} |`);
if (results.some(row => row.result === 'FAIL')) process.exitCode = 1;
