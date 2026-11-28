import { botOrders, createHaul, HZ, orderCrew, stepHaul } from './public/crumbwar/haul/sim.js';

import { loserStart } from './public/crumbwar/haul/rules.js';

const referenceSeeds = [1, 7, 42, 73, 101, 211, 2, 3, 4, 5, 6, 8];
const jobs = {
  haul: ['haul', 'haul'],
  sugar: ['sugar', 'sugar'],
  split: ['haul', 'sugar'],
  'one-sugar-order': ['sugar'],
  idle: [],
};
const print = row => console.log(JSON.stringify(row));

function assign(s, seat, plan, emit) {
  for (const [crew, job] of jobs[plan].entries()) orderCrew(s, seat, crew, job, emit);
}

function play(seed, seat, layout, plan, { round = 1, off = false, disabledSeat = seat, opponent = 'split', takeoverTick = 0, trace = false, previousLoser = null } = {}) {
  const foe = 1 - seat;
  const s = createHaul(seed, { round, layout, disableCrewForce: off ? [disabledSeat, 1] : null });
  if (previousLoser !== null) s.cracker.x = loserStart(previousLoser);
  const firstBankSeconds = [null, null], events = [];
  let checkpoint, inherited, stalled = 0;
  function observe(e) {
    if (trace) events.push(e);
    if (e.type === 'bank') firstBankSeconds[e.seat] ??= e.tick / HZ;
  }
  if (opponent === 'split') assign(s, foe, 'split', observe);
  while (!s.result) {
    if (opponent === 'bot') botOrders(s, foe, observe);
    if (s.tick < takeoverTick) botOrders(s, seat, observe);
    if (s.tick === takeoverTick) {
      if (takeoverTick) inherited = {
        banks: [...s.banks], grips: [...s.grips], crews: structuredClone(s.crews[seat]),
      };
      assign(s, seat, plan, observe);
    }
    stepHaul(s, observe);
    if (s.grips[0] > 0 && s.grips[0] === s.grips[1]) stalled++;
    if (s.tick === 15 * HZ) checkpoint = {
      banks: [...s.banks], deliveries: structuredClone(s.deliveries), grips: [...s.grips],
      crackerX: s.cracker.x, stalledSeconds: stalled / HZ, firstBankSeconds: [...firstBankSeconds],
    };
  }
  return { seed, seat, layout, round, plan, opponent, off, takeoverTick, inherited,
    checkpoint, banks: s.banks, deliveries: s.deliveries, decisive: s.decisive,
    winner: s.result.winner, margin: s.banks[seat] - s.banks[foe], ...(trace ? { events } : {}) };
}

function summary(rows, idle) {
  const mean = fn => rows.reduce((sum, r, i) => sum + fn(r, i), 0) / rows.length;
  return {
    wins: rows.filter(r => r.margin > 0).length, losses: rows.filter(r => r.margin < 0).length,
    draws: rows.filter(r => r.margin === 0).length, meanMargin: mean(r => r.margin),
    meanMarginOverIdle: mean((r, i) => r.margin - idle[i].margin),
    meanBank: mean(r => r.banks[r.seat]), meanSugarTrips: mean(r => r.deliveries[r.seat].sugar),
  };
}

// The rival plays the real first-round bot until the branch. Both players
// select a single continuation order; every other crew keeps doing its job.
function openingAt(seed, tick) {
  const s = createHaul(seed, { layout: 'short-haul' });
  while (s.tick < tick) {
    botOrders(s, 1);
    if (s.tick === 5 * HZ) assign(s, 0, 'split');
    stepHaul(s);
  }
  return s;
}

function fork(opening, lag, off) {
  const cells = [];
  for (const action of ['haul', 'sugar']) {
    const row = [];
    for (const reply of ['haul', 'sugar']) {
      const s = structuredClone(opening);
      if (off) s.disableCrewForce = [0, 1];
      orderCrew(s, 1, 0, reply);
      while (s.tick < opening.tick + lag) stepHaul(s);
      orderCrew(s, 0, 1, action);
      while (!s.result) stepHaul(s);
      row.push({ banks: s.banks, margin: s.banks[0] - s.banks[1] });
    }
    cells.push(row);
  }
  const [[a,b],[c,d]] = cells;
  const crossover = a.margin * b.margin < 0 && c.margin * d.margin < 0 &&
    a.margin * c.margin < 0 && b.margin * d.margin < 0;
  return { cells, crossover };
}

function walk(seed, jitter, { reinforce = true, recall = true } = {}) {
  const s = createHaul(seed, { layout: 'short-haul' });
  let firstSugar, flip, release, regrip, previousDirection = 0;
  const observe = e => {
    if (e.type === 'bank' && e.seat === 0 && e.kind === 'sugar') firstSugar ??= e.tick;
    if (e.type !== 'majority' || !e.dir) return;
    if (e.dir < 0 && e.grips.every(Boolean)) {
      if (previousDirection > 0) flip ??= e.tick;
      if (release != null) regrip ??= e.tick;
    }
    previousDirection = e.dir;
  };
  while (!s.result) {
    botOrders(s, 1, observe);
    if (s.tick === jitter) orderCrew(s, 0, 1, 'sugar', observe);
    if (s.tick === 5 * HZ + jitter) orderCrew(s, 0, 0, 'haul', observe);
    if (reinforce && s.tick === 11 * HZ + jitter) orderCrew(s, 0, 1, 'haul', observe);
    if (recall && flip != null && s.tick === flip + 5) {
      orderCrew(s, 0, 1, 'sugar', observe);
      release = s.tick;
    }
    if (release != null && s.tick === release + HZ) orderCrew(s, 0, 1, 'haul', observe);
    stepHaul(s, observe);
  }
  return { seed, jitter, firstSugar, flip, release, regrip, banks: s.banks, winner: s.result.winner };
}

export function measureHaul(args) {
  const positional = args.filter(x => !['--off', '--trace', '--check'].includes(x));
  if (positional.length > 1 || (positional.length && !/^\d+(,\d+)*$/.test(positional[0])))
    throw new Error('Usage: haul [1,7,42] [--check] [--off] [--trace]');
  const seeds = positional.length ? positional[0].split(',').map(Number) : referenceSeeds;
  if (seeds.some(x => x > 0xffffffff) || new Set(seeds).size !== seeds.length)
    throw new Error('Use distinct unsigned 32-bit seeds.');
  const off = args.includes('--off'), trace = args.includes('--trace');
  function check(name, pass, value) {
    print({ check: name, pass, value });
    if (args.includes('--check') && !pass) process.exitCode = 1;
  }

  for (const round of [1, 8]) for (const layout of ['short-haul', 'short-sugar']) {
    print({ round, layout, difficulty: createHaul(seeds[0], { layout, round }).difficulty });
    for (const opponent of ['split', 'bot']) {
      const outcomes = {};
      for (const plan of Object.keys(jobs)) {
        outcomes[plan] = seeds.flatMap(seed => [0, 1].map(seat => play(seed, seat, layout, plan,
          { round, opponent, off, trace: trace && seed === seeds[0] && seat === 0 })));
        outcomes[plan].forEach(print);
      }
      const summaries = Object.fromEntries(Object.entries(outcomes).map(([plan, rows]) => [plan, summary(rows, outcomes.idle)]));
      const total = outcomes.idle.length;
      print({ round, summary: layout, opponent, off, matchesPerPlan: total, plans: summaries });
      const label = 'round ' + round + ' ' + layout + ' ' + opponent;
      const preferred = layout === 'short-haul' ? 'haul' : 'sugar';
      check(label + ' opening wins at least two thirds', summaries[preferred].wins >= total * 2/3, summaries[preferred].wins);
      check(label + ' opening gains at least two over idle', summaries[preferred].meanMarginOverIdle >= 2, summaries[preferred].meanMarginOverIdle);
      check(label + ' idle loses at least three quarters', summaries.idle.losses >= total * 3/4, summaries.idle.losses);
      // Both openings can beat a fixed split on short sugar once all haulers
      // harvest after a bank. For the public bot require actual paired wins/losses.
      if (opponent === 'bot' || layout === 'short-haul' || round === 8) {
        const other = preferred === 'haul' ? 'sugar' : 'haul';
        const flips = outcomes[preferred].filter((r,i) => r.margin > 0 && outcomes[other][i].margin < 0).length;
        check(label + ' paired loss-to-win on at least one third', flips >= total / 3, flips);
      }
    }
  }
  for (const layout of ['short-haul', 'short-sugar']) for (const plan of Object.keys(jobs)) {
    const rows = seeds.map(seed => play(seed, 1, layout, plan, { off, takeoverTick: 100 }));
    print({ publicTakeover: layout, plan, tick: 100, rows });
  }

  // Fixed twelve seeds, both real table layouts and all opening plans. Using the
  // actual first two rounds catches a seat bias even when the CLI sample is small.
  // Pin the disabled crew to the left seat in these --off comparisons: moving
  // the fault with the scripted player would preserve the very symmetry we test.
  for (const [round, layout] of [[1, 'short-haul'], [2, 'short-sugar']]) {
    for (const plan of Object.keys(jobs)) {
      const wins = [0, 1].map(seat => referenceSeeds.filter(seed =>
        play(seed, seat, layout, plan, { round, opponent: 'bot', off, disabledSeat: 0 }).margin > 0).length);
      check('seat fairness over 12 seeds: ' + layout + ' ' + plan, Math.abs(wins[0] - wins[1]) <= 1, wins);
    }
    const mirrors = referenceSeeds.map(seed => {
      const s = createHaul(seed, { round, layout, disableCrewForce: off ? [0, 1] : null });
      for (const seat of [0, 1]) assign(s, seat, 'haul');
      while (!s.result) stepHaul(s);
      return s.result.winner;
    });
    check('double-haul seat mirrors over 12 seeds: ' + layout, mirrors.every(w => w === null), mirrors);
  }

  // The optional second round starts on the same cloth. Compare like-for-like
  // history: the actor lost the previous game in both seats, or won it in both.
  for (const [round, layout] of [[2, 'short-haul'], [3, 'short-sugar']]) for (const actorLost of [true, false]) {
    const winsByPlan = {};
    for (const plan of Object.keys(jobs)) {
      winsByPlan[plan] = [0, 1].map(seat => referenceSeeds.filter(seed =>
        play(seed, seat, layout, plan, { round, opponent: 'bot',
          previousLoser: actorLost ? seat : 1 - seat, off, disabledSeat: 0 }).margin > 0).length);
    }
    check('series seat fairness over 12 seeds, ' + layout + ', actor previously ' + (actorLost ? 'lost' : 'won'),
      Object.values(winsByPlan).every(([left,right]) => Math.abs(left - right) <= 1), winsByPlan);
  }

  const tick = 310, representative = openingAt(1, tick);
  const matrix = fork(representative, 0, off);
  const windows = referenceSeeds.map(seed => {
    const opening = openingAt(seed, tick);
    return [seed, fork(opening, 0, off).crossover, fork(opening, HZ, off).crossover];
  });
  print({ lateDecision: { tick, seed: representative.seed, layout: representative.layout,
    banks: representative.banks, grips: representative.grips, crews: representative.crews,
    actions: ['crew 2 pull', 'crew 2 sugar'], replies: ['crew 1 pull', 'crew 1 sugar'], ...matrix, windows } });
  check('late-decision crossover after 10 s', representative.tick > 10 * HZ && matrix.crossover,
    matrix.cells.map(row => row.map(c => c.margin)));
  const robust = windows.filter(([,now,delayed]) => now && delayed).length;
  check('late crossover survives one second of response time on at least half of 12 seeds', robust >= 6, robust);
  // Isolate the new payoff as a second intervention. No premium was paid
  // before this opening. Everything else, including both crews' force, is identical.
  const ordinarySugar = structuredClone(representative);
  ordinarySugar.difficulty.sugarEnd = ordinarySugar.difficulty.sugarStart;
  const flat = fork(ordinarySugar, 0, false);
  check('removing only the sugar premium removes the crossover', !flat.crossover,
    flat.cells.map(row => row.map(c => c.margin)));
  const interval = [];
  for (let t = 295; t <= 325; t += 5) interval.push(fork(openingAt(1,t), HZ, off).crossover);
  check('seed 1 has a 1.5 s decision window at public frame cadence', interval.every(Boolean), interval);

  if (!off) {
    const publicFlips = referenceSeeds.filter(seed => {
      const hold = walk(seed, 0, { reinforce: false });
      const change = walk(seed, 0, { recall: false });
      return hold.winner === 1 && change.winner === 0;
    });
    check('late reinforcement at 11 s converts a loss against the continuing public bot',
      publicFlips.length >= referenceSeeds.length * 2 / 3, publicFlips);
    const walks = referenceSeeds.flatMap(seed => [0, 5, 10].map(delay => walk(seed, delay)));
    walks.forEach(w => print({ walk: w }));
    const active = walks.filter(w => w.flip > w.firstSugar && w.regrip > w.release);
    check('late reinforcement, release and regrip after banking sugar', active.length === walks.length, active.length);
  }
}
