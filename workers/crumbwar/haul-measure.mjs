import { botOrders, createHaul, haulDifficulty, HZ, orderCrew, ROUND_TICKS, stepHaul } from './public/crumbwar/haul/sim.js';

const layouts = ['short-haul', 'short-sugar'];
const plans = ['haul', 'sugar', 'haul-then-sugar', 'one-trip', 'idle'];
const defaultSeeds = '1,7,42,73,101,211';
const print = record => console.log(JSON.stringify(record));

function play(seed, seat, layout, plan, { round = 1, off = false, opponent = 'split', cueTick, nearSeat = 1 - seat, takeoverTick = 0, trace = false } = {}) {
  const foe = 1 - seat;
  const s = createHaul(seed, { round, layout, nearSeat, disableCrewForce: off ? [seat, 1] : null });
  const firstBank = [null, null];
  const events = [];
  let checkpoint, inherited, stalled = 0, direction = 0, reversalTick = null, cueSeen = null;
  function observe(e) {
    if (trace) events.push(e);
    if (e.type === 'bank') firstBank[e.seat] ??= e.tick / HZ;
    if (e.type === 'majority' && e.dir) {
      if (direction && e.dir !== direction && e.grips.every(n => n > 0)) reversalTick ??= e.tick;
      direction = e.dir;
    }
  }
  while (!s.result) {
    if (opponent === 'bot') botOrders(s, foe, observe);
    if (s.tick < takeoverTick) botOrders(s, seat, observe);
    if (takeoverTick && s.tick === takeoverTick) inherited = {
      tick: s.tick, banks: [...s.banks], grips: [...s.grips], crews: s.crews[seat].map(c => ({ ...c })),
    };
    if (s.tick % 5 === 0) {
      const assign = (side, crew, job) => orderCrew(s, side, crew, job, observe);
      if (opponent === 'split') {
        assign(foe, 0, 'haul');
        assign(foe, 1, 'sugar');
      }
      if (opponent === 'reinforce') {
        const spent = s.cracker.owner !== null;
        assign(foe, 0, spent ? 'sugar' : 'haul');
        assign(foe, 1, !spent && s.tick >= cueTick ? 'haul' : 'sugar');
      }
      if (opponent === 'reinforce' && s.crews[foe][1].job === 'haul') cueSeen ??= s.tick;
      if (plan === 'one-trip' && s.tick === takeoverTick) assign(seat, 0, 'sugar');
      if (s.tick >= takeoverTick && plan === 'cue') {
        // Keep our first file on the cracker. Finish a trip already ordered,
        // then join with the second file if we saw their second haul order.
        assign(seat, 0, s.cracker.owner === null ? 'haul' : 'sugar');
        const second = s.crews[seat][1];
        const reinforce = cueSeen !== null && second.job !== 'sugar' && s.cracker.owner === null;
        assign(seat, 1, reinforce ? 'haul' : 'sugar');
      }
      if (s.tick >= takeoverTick && ['haul', 'sugar', 'haul-then-sugar'].includes(plan)) for (const i of [0, 1]) {
        // In the reinforcement experiment every policy collects after a bank.
        const followUp = opponent === 'reinforce' || plan === 'haul-then-sugar';
        const collect = plan === 'sugar' || (followUp && s.cracker.owner !== null);
        assign(seat, i, collect ? 'sugar' : 'haul');
      }
    }
    stepHaul(s, observe);
    if (s.grips[0] > 0 && s.grips[1] > 0 && s.cracker.dir === 0) stalled++;
    if (s.tick === 15 * HZ) checkpoint = {
      banks: [...s.banks], deliveries: s.deliveries.map(d => ({ ...d })), grips: [...s.grips],
      crackerX: s.cracker.x, stalledSeconds: stalled / HZ, firstBankSeconds: [...firstBank],
    };
  }
  return {
    round, seed, seat, layout, nearSeat, takeoverTick, inherited, plan, opponent, off, cueTick, cueSeen, checkpoint,
    banks: s.banks, deliveries: s.deliveries, winner: s.result.winner,
    margin: s.banks[seat] - s.banks[foe], decisive: s.decisive, reversalTick,
    ...(trace ? { events } : {}),
  };
}

function summary(rows, idle) {
  const mean = get => rows.reduce((sum, r, i) => sum + get(r, i), 0) / rows.length;
  return {
    wins: rows.filter(r => r.margin > 0).length, losses: rows.filter(r => r.margin < 0).length,
    draws: rows.filter(r => r.margin === 0).length, meanMargin: mean(r => r.margin),
    meanMarginOverIdle: mean((r, i) => r.margin - idle[i].margin),
    meanBank: mean(r => r.banks[r.seat]), meanSugarTrips: mean(r => r.deliveries[r.seat].sugar),
  };
}

function lastGrain(seed, seat, finalTrip) {
  const foe = 1 - seat;
  const s = createHaul(seed, { layout: 'short-sugar', nearSeat: foe });
  let crackerTick, tieTick;
  while (!s.result) {
    if (s.tick % 5 === 0) {
      orderCrew(s, foe, 0, 'haul');
      orderCrew(s, foe, 1, 'haul');
      if (s.banks[seat] < 12 || (finalTrip && s.tick >= ROUND_TICKS - 65 && s.banks[seat] === 12))
        orderCrew(s, seat, 0, 'sugar');
    }
    stepHaul(s);
    if (s.cracker.owner !== null) crackerTick ??= s.tick;
    if (crackerTick && s.banks[0] === 12 && s.banks[1] === 12) tieTick ??= s.tick;
  }
  return { seed, seat, finalTrip, banks: s.banks, winner: s.result.winner, crackerTick, tieTick, decisive: s.decisive };
}

// Drive the public first-round walkthrough from observed state. Delay models
// late orders, including one full second after seeing each decision cue.
function firstWalk(seed, delay) {
  const s = createHaul(seed, { layout: 'short-haul', nearSeat: 1 });
  let firstSugar, firstReversal, release, regrip, crackerBank;
  let rivalMoved = false;
  const observe = e => {
    if (e.type === 'bank' && e.seat === 0) {
      if (e.kind === 'sugar') firstSugar ??= e.tick;
      if (e.kind === 'cracker') crackerBank = e.tick;
    }
    if (e.type === 'majority') {
      if (e.dir === 1) rivalMoved = true;
      if (rivalMoved && e.dir === -1 && e.grips.every(n => n > 0)) {
        firstReversal ??= e.tick;
        if (release != null) regrip ??= e.tick;
      }
    }
  };
  while (!s.result) {
    botOrders(s, 1, observe);
    if (s.tick === delay) {
      orderCrew(s, 0, 0, 'haul', observe);
      orderCrew(s, 0, 1, 'sugar', observe);
    }
    if (firstSugar != null && s.tick === firstSugar + delay) orderCrew(s, 0, 1, 'haul', observe);
    if (firstReversal != null && s.tick === firstReversal + delay + 1) {
      orderCrew(s, 0, 1, 'sugar', observe);
      release = s.tick;
    }
    if (release != null && s.tick === release + HZ) orderCrew(s, 0, 1, 'haul', observe);
    stepHaul(s, observe);
  }
  return { seed, delay, firstSugar, firstReversal, release, regrip, crackerBank, banks: s.banks, winner: s.result.winner };
}

export function measureHaul(args) {
  const flags = ['--check', '--off', '--trace'];
  const positional = args.filter(x => !flags.includes(x));
  if (positional.length > 1 || (positional.length && !/^\d+(,\d+)*$/.test(positional[0])))
    throw new Error('Usage: haul [1,7,42] [--check] [--off] [--trace]');
  const seeds = (positional[0] ?? defaultSeeds).split(',').map(Number);
  if (seeds.some(x => x > 0xffffffff) || new Set(seeds).size !== seeds.length)
    throw new Error('Use distinct unsigned 32-bit seeds.');
  const off = args.includes('--off'), trace = args.includes('--trace');
  const seats = seeds.flatMap(seed => [0, 1].map(seat => ({ seed, seat })));
  const total = seats.length;
  const checks = [];
  function check(name, pass, value) {
    checks.push(pass);
    print({ check: name, pass, value });
  }
  // Sample the same paired seats, policies and maps at the first and eighth round.
  for (const round of [1, 8]) for (const layout of layouts) {
    print({ round, layout, difficulty: haulDifficulty(round, layout) });
    const favoured = layout === 'short-haul' ? 'haul' : 'sugar';
    const other = favoured === 'haul' ? 'sugar' : 'haul';
    for (const opponent of ['split', 'bot']) {
      const outcomes = {};
      for (const plan of plans) {
        outcomes[plan] = seats.map(({ seed, seat }) => play(seed, seat, layout, plan, {
          round, opponent, off, trace: trace && seed === seeds[0] && seat === 0 && plan === favoured,
        }));
        outcomes[plan].forEach(print);
      }
      const summaries = {};
      for (const plan of plans) summaries[plan] = summary(outcomes[plan], outcomes.idle);
      const winners = summaries[favoured];
      const flips = outcomes[favoured].filter((r, i) => r.margin > 0 && outcomes[other][i].margin < 0).length;
      print({ round, summary: layout, opponent, off, matchesPerPlan: total, plans: summaries, pairedFlips: flips });
      if (round !== 1) continue; // The established opening thresholds describe the first step.
      check(layout + ' ' + opponent + ' preferred wins >= 8/12', winners.wins >= total * 2 / 3, winners.wins);
      check(layout + ' ' + opponent + ' preferred mean margin gain over idle >= 2', winners.meanMarginOverIdle >= 2, winners.meanMarginOverIdle);
      check(layout + ' ' + opponent + ' paired active loss to win >= 4/12', flips >= total / 3, flips);
      check(layout + ' ' + opponent + ' idle losses >= 9/12', summaries.idle.losses >= total * 0.75, summaries.idle.losses);
      if (opponent === 'bot') {
        const harvest = summaries['haul-then-sugar'];
        const winsOrLosses = favoured === 'haul' ? harvest.wins : harvest.losses;
        check(layout + ' bot opening result persists with post-cracker sugar', winsOrLosses >= total * 2 / 3, winsOrLosses);
      }
      if (opponent === 'split' && favoured === 'haul' && !off) {
        const losses = outcomes.haul.filter(r => r.margin > 0 && play(r.seed, r.seat, layout, 'haul', { off: true }).margin <= 0).length;
        check('second crew loses force: short-haul wins lost >= 4/12', losses >= total / 3, losses);
      }
    }
  }
  // Public geometry always favors seat 1's initial distance. An incoming seat
  // really takes over its bot's orders, including an already-earned grain.
  for (const layout of layouts) {
    const outcomes = {};
    for (const plan of ['haul', 'sugar', 'idle']) {
      outcomes[plan] = seeds.map(seed => play(seed, 1, layout, plan, { off, nearSeat: 1, takeoverTick: 100 }));
      outcomes[plan].forEach(print);
    }
    const plans = Object.fromEntries(Object.entries(outcomes).map(([plan, rows]) => [plan, summary(rows, outcomes.idle)]));
    print({ publicTakeover: layout, seat: 1, takeoverTick: 100, opponent: 'split', plans });
  }
  // The two cues differ only in the rival's reinforcement time. Every plan
  // and both seats use the same map and the same fallback after banking.
  const converted = { haul: 0, sugar: 0 };
  let reversals = 0;
  for (const cueTick of [80, 180]) for (const { seed, seat } of seats) {
    const rows = ['haul', 'sugar', 'cue'].map(plan => play(seed, seat, 'short-sugar', plan, {
      off, opponent: 'reinforce', cueTick, trace: trace && seed === seeds[0] && seat === 0,
    }));
    for (const r of rows) { print(r); reversals += Number(r.reversalTick !== null); }
    for (const [i, plan] of ['haul', 'sugar'].entries()) {
      if (rows[2].margin > 0 && rows[i].margin < 0) converted[plan]++;
    }
  }
  for (const plan of ['haul', 'sugar']) check('cue converts a fixed ' + plan + ' loss to win', converted[plan] > 0, converted[plan]);
  check('opposed cracker changes direction', reversals > 0, reversals);
  if (!off) {
    const walks = seeds.flatMap(seed => [0, 5, 10, 20].map(delay => firstWalk(seed, delay)));
    for (const walk of walks) print({ walk });
    const complete = walks.filter(w => w.firstReversal > w.firstSugar && w.regrip > w.release &&
      w.crackerBank > w.regrip && w.winner === 0).length;
    check('delayed first round: bank sugar, reverse, release, regrip, win', complete === walks.length, complete);
  }
  const grain = lastGrain(seeds[0], 0, true), skip = lastGrain(seeds[0], 0, false);
  print({ lastGrain: grain, skippedOrder: skip });
  check('late grain breaks a banked cracker tie', grain.winner === 0 && grain.decisive?.kind === 'sugar' &&
    grain.tieTick > grain.crackerTick && skip.winner === null, grain.decisive?.tick);
  if (args.includes('--check') && checks.includes(false)) process.exitCode = 1;
}
