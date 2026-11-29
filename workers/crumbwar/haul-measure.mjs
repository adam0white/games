// node measure.mjs haul [1,7,42] [--check] [--off] [--trace]
import { runCalibration, ladderRegressions } from './haul-calibration.mjs';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { ANTS, HZ, SPENDS, botOrders, createHaul, loserStart, setPull, spend, stepHaul } from './public/haul/play/sim.js';
import { practiceOrders } from './public/haul/play/practice.js';

const referenceSeeds = [1, 7, 42, 73, 101, 211, 2, 3, 4, 5, 6, 8];
const layouts = ['short-haul', 'short-sugar'];
const plans = ['untouched', 'premium-harvest', 'late-reinforcement', 'rush-from-bank', 'paid-grip'];
const print = value => console.log(JSON.stringify(value));
const margin = (s, seat) => s.banks[seat] - s.banks[1 - seat];

function script(plan, allowSpend) {
  let orderedAt = null, paid = false;
  return (s, seat, emit) => {
    if (plan === 'untouched') return;
    if (plan === 'premium-harvest') {
      if (s.tick === 5 * HZ) setPull(s, seat, 16, emit);
      if (s.tick === s.difficulty.sugarStart) setPull(s, seat, 14, emit);
      if (s.tick === s.difficulty.sugarEnd) setPull(s, seat, 16, emit);
    } else if (plan === 'late-reinforcement') {
      if (s.tick === 4 * HZ) setPull(s, seat, 16, emit);
      if (s.tick === s.difficulty.roundTicks - 7 * HZ) setPull(s, seat, 20, emit);
    } else if (s.tick % (HZ / 2) === 0) {
      const rush = plan === 'rush-from-bank';
      if (!rush && s.tick === 2 * HZ) setPull(s, seat, 4, emit);
      if (orderedAt === null && s.banks[seat] >= SPENDS.grip.cost && setPull(s, seat, rush ? 20 : 18, emit)) {
        orderedAt = s.tick;
      }
      if (orderedAt !== null && s.tick >= orderedAt + HZ/2 && allowSpend && !paid && (rush || s.grips[seat] >= 10)) {
        paid = spend(s, seat, rush ? 'rush' : 'grip', emit);
      }
    }
  };
}

function play(seed, seat, round, layout, drive, { off = false, trace = false, previousLoser = null, rival = botOrders } = {}) {
  const s = createHaul(seed, { round, layout, disableSpends: off });
  s.cracker.x = loserStart(previousLoser);
  const events = [];
  const emit = trace ? e => events.push(e) : undefined;
  while (!s.result) {
    drive(s, seat, emit);
    rival(s, 1 - seat, emit);
    stepHaul(s, emit);
  }
  return { seed, seat, margin: margin(s, seat), banks: s.banks, cracker: s.cracker.owner,
    ...(trace && { events }) };
}

function fixedPlan(at, pull, effects = []) {
  return (s, seat) => {
    if (s.tick === at * HZ) setPull(s, seat, pull);
    if (s.tick > at * HZ && s.tick % (HZ / 2) === 0) {
      for (const effect of effects) if (spend(s, seat, effect)) break;
    }
  };
}

function practiceTrial(makePlan, seeds, rival, off, round = 1) {
  let wins = 0, losses = 0, totalMargin = 0, winningSeeds = 0, losingSeeds = 0;
  for (const seed of seeds) {
    let seedWins = 0, seedLosses = 0;
    for (const layout of layouts) for (const seat of [0, 1]) {
      const result = play(seed, seat, round, layout, makePlan(), { off, rival });
      if (result.margin > 0) seedWins++;
      if (result.margin < 0) seedLosses++;
      totalMargin += result.margin;
    }
    wins += seedWins;
    losses += seedLosses;
    if (seedWins > 2) winningSeeds++;
    if (seedLosses > 2) losingSeeds++;
  }
  return { matches: seeds.length * 4, wins, losses, totalMargin, seeds: seeds.length, winningSeeds, losingSeeds };
}

function measurePractice(seeds, off, check) {
  const beginner = () => fixedPlan(4, ANTS / 2);
  for (const round of [1, 8]) {
    const beginnerPlay = practiceTrial(beginner, seeds, practiceOrders, off, round);
    check(`round ${round} a beginner can send ten at four seconds and beat Practice on most seeds`,
      beginnerPlay.winningSeeds > seeds.length / 2, beginnerPlay);
  }

  // Choose by Practice wins, then aggregate score margin. Hold out every
  // evaluation seed and never use Rival results to choose between plans.
  const trainingSeeds = [];
  for (let seed = 1000; trainingSeeds.length < 8; seed++) {
    if (!seeds.includes(seed)) trainingSeeds.push(seed);
  }
  let best, candidates = 0;
  function consider(plan, makePlan) {
    candidates++;
    const { wins, totalMargin } = practiceTrial(makePlan, trainingSeeds, practiceOrders, off);
    if (!best || wins > best.wins || (wins === best.wins && totalMargin > best.totalMargin)) {
      best = { plan, makePlan, wins, totalMargin };
    }
  }
  for (const plan of plans) consider(plan, () => script(plan, true));
  for (const at of [1, 4, 7]) for (let pull = 0; pull <= ANTS; pull++) {
    for (const effects of [[], ['rush'], ['grip'], ['grip', 'rush'], ['rush', 'grip']]) {
      consider({ at, pull, effects }, () => fixedPlan(at, pull, effects));
    }
  }
  const practice = practiceTrial(best.makePlan, seeds, practiceOrders, off);
  const competitive = practiceTrial(best.makePlan, seeds, botOrders, off);
  check('the strongest measured Practice plan wins in Practice and loses to Rival on most held-out seeds',
    practice.winningSeeds > seeds.length / 2 && competitive.losingSeeds > seeds.length / 2,
    { candidates, trainingSeeds, plan: best.plan, practice, competitive });
}

// Clone one ordinary bot match. Each contestant gets one continuation order.
// A one-second response means the rival visibly commits before the player acts.
function crossover(seed, off, delay) {
  const opening = createHaul(seed, { layout: 'short-sugar', disableSpends: off });
  while (opening.tick < 17 * HZ) {
    if (opening.tick === 4 * HZ) setPull(opening, 0, 16);
    botOrders(opening, 1);
    stepHaul(opening);
  }
  const matrix = [14, 18].map(own => [16, 20].map(rival => {
    const s = structuredClone(opening);
    setPull(s, 1, rival);
    while (s.tick < opening.tick + delay) stepHaul(s);
    setPull(s, 0, own);
    while (!s.result) stepHaul(s);
    return margin(s, 0);
  }));
  const [[a,b],[c,d]] = matrix;
  return { seed, delay, banks: opening.banks, grips: opening.grips, matrix,
    crosses: a*b < 0 && a*c < 0 && b*d < 0 && c*d < 0 };
}

export function measureHaul(args) {
  if (args.includes('--calibrate')) return runCalibration(args);
  const positional = args.filter(x => !['--off', '--trace', '--check'].includes(x));
  if (positional.length > 1 || (positional.length && !/^\d+(,\d+)*$/.test(positional[0])))
    throw new Error('Usage: haul [1,7,42] [--check] [--off] [--trace]');
  const seeds = positional.length ? positional[0].split(',').map(Number) : referenceSeeds;
  if (seeds.some(x => x > 0xffffffff) || new Set(seeds).size !== seeds.length)
    throw new Error('Use distinct unsigned 32-bit seeds.');
  const off = args.includes('--off');
  function check(name, pass, value) {
    print({ check: name, pass, value });
    if (!pass && args.includes('--check')) process.exitCode = 1;
  }

  if (args.includes('--check') && !off) ladderRegressions(check);
  const openingWins = Object.fromEntries(plans.map(p => [p, 0]));
  // Pinned after per-grain scoring. The rival's orders and every cracker owner
  // matched the ten-grain simulator in 720 compared matches; only sugar totals moved.
  const reference = !off && seeds === referenceSeeds ? createHash('sha256') : null;
  for (const round of [1, 8]) for (const layout of layouts) {
    const outcomes = {};
    for (const plan of plans) {
      const paired = seeds.map(seed => [0, 1].map(seat => play(seed, seat, round, layout, script(plan, true), {
        off, trace: args.includes('--trace') && seed === seeds[0] && seat === 0,
      })));
      const rows = paired.flat();
      if (reference) for (const { seed, seat, banks, cracker } of rows) {
        reference.update(JSON.stringify([round, layout, plan, seed, seat, ...banks, cracker]) + '\n');
      }
      const wins = rows.filter(r => r.margin > 0).length;
      const losses = rows.filter(r => r.margin < 0).length;
      if (round === 1) openingWins[plan] += wins;
      outcomes[plan] = { wins, draws: rows.length - wins - losses, losses,
        meanMargin: Number((rows.reduce((sum, r) => sum+r.margin, 0)/rows.length).toFixed(2)),
        crackerWins: rows.filter(r => r.cracker === r.seat).length };
      if (args.includes('--trace')) print({ round, layout, plan, ...rows[0] });
      check(`round ${round} ${layout} ${plan} mirrored scores`,
        paired.every(([l,r]) => l.banks[0] === r.banks[1] && l.banks[1] === r.banks[0]), paired.length);
    }
    print({ round, layout, off, matchesPerPlan: 2*seeds.length, plans: outcomes });
    check(`round ${round} ${layout} unattended sugar loses`, outcomes.untouched.losses === 2*seeds.length, outcomes.untouched);
    if (round === 1 && layout === 'short-haul') {
      check('rush after the first deposit wins on the long sugar run', outcomes['rush-from-bank'].wins >= seeds.length, outcomes['rush-from-bank']);
    }
    if (round === 1 && layout === 'short-sugar') {
      check('forage during triple sugar and hold the rope', outcomes['premium-harvest'].wins >= seeds.length, outcomes['premium-harvest']);
      check('a paid grip banks the cracker', outcomes['paid-grip'].crackerWins >= seeds.length, outcomes['paid-grip']);
    }
    // Under ten-grain loads this plan won on unbanked remainders. Scoring every
    // grain removed that rounding win; the plan now trails by a few points in round 1 and still banks the cracker in round 8.
    if (layout === 'short-haul') check('late reinforcement is never far behind on the long sugar run',
      outcomes['late-reinforcement'].meanMargin > -25, outcomes['late-reinforcement']);
  }

  if (reference) {
    const actual = reference.digest('hex');
    check('480 Rival final score pairs and cracker owners match the pinned per-grain reference',
      actual === '7e408f68d57792a23994d4ba996ea4f802e5c0a931cafe6c06f3fd066b592a23', actual);
  }
  check('every scripted first-round strategy can be beaten or held to a draw',
    Object.values(openingWins).every(wins => wins < 4 * seeds.length), openingWins);

  // Hold the opponent, layout, seed, seat and slider script fixed. Remove only
  // the player's spend. A causal win must turn a loss or draw into a win.
  for (const [layout, plan] of [['short-haul','rush-from-bank'], ['short-sugar','paid-grip']]) {
    let flips = 0;
    for (const seed of seeds) for (const seat of [0,1]) {
      const paid = play(seed, seat, 1, layout, script(plan, true), { off });
      const saved = play(seed, seat, 1, layout, script(plan, false), { off });
      if (paid.margin > 0 && saved.margin <= 0) flips++;
    }
    check(plan + ' changes the winner against an unrestricted bot', flips > 0, flips);
  }
  for (const [effect, start, pull, at] of [['rush',2,5,3], ['grip',6,16,44]]) {
    const margins = [false, true].map(use => play(1, 0, 1, 'short-sugar', (s, seat) => {
      if (s.tick === start * HZ) setPull(s, seat, pull);
      if (use && s.tick === at * HZ) spend(s, seat, effect);
    }, { off }).margin);
    check(effect + ' can cost more than it earns', margins[0] > margins[1], { saved: margins[0], paid: margins[1] });
  }

  const windows = seeds.map(seed => [crossover(seed, off, 0), crossover(seed, off, HZ)]);
  print({ crossover: windows[0], seconds: 17, own: [14,18], rival: [16,20] });
  check('opposite best replies survive a full second across seeds',
    windows.filter(pair => pair.every(x => x.crosses)).length >= seeds.length/2,
    windows.filter(pair => pair.every(x => x.crosses)).length);

  // Try every one-step opening in both seats, layouts and difficulties. A
  // fixed slider can be locally good; it must fail somewhere. On round one,
  // no such shortcut should beat the bot on a majority of the paired sample.
  for (const round of [1,8]) {
    const staticWins = [];
    for (let n = 0; n <= ANTS; n++) {
      const drive = (s, seat) => { if (s.tick === HZ) setPull(s, seat, n); };
      let wins = 0;
      for (const layout of layouts) for (const seed of seeds) for (const seat of [0,1])
        wins += Number(play(seed, seat, round, layout, drive, { off }).margin > 0);
      staticWins.push(wins);
    }
    const total = 4*seeds.length;
    check(`round ${round} one untouched setting cannot sweep the bot`, Math.max(...staticWins) <= total/2,
      { winsByTarget: staticWins, total });
    check(`round ${round} opening all pull does not win`, staticWins.at(-1) === 0, staticWins.at(-1));
  }

  // Buying as often as a button allows must not turn one fixed slider
  // position into a universal win. Try three openings and both spend orders.
  for (const at of [1, 4, 7]) {
    const best = { wins: -1 };
    for (const effects of [['grip'], ['rush'], ['grip','rush'], ['rush','grip']]) for (let n = 1; n <= ANTS; n++) {
      const drive = fixedPlan(at, n, effects);
      // Other gates test exact score reflection. Alternate the tested seat.
      let wins = 0;
      for (const [i,seed] of seeds.entries()) for (const layout of layouts)
        wins += Number(play(seed, i % 2, 1, layout, drive, { off }).margin > 0);
      if (wins > best.wins) Object.assign(best, { wins, pull: n, effects });
    }
    check(`constant allocation at ${at}s plus repeated spending cannot sweep both layouts`,
      best.wins < seeds.length*2, { best, matches: seeds.length*2 });
  }

  // A series gives the previous loser a head start. Reflect both the start
  // and the player when comparing seats, including the bot's paid responses.
  for (const [round, layout] of [[2,'short-haul'], [3,'short-sugar']]) for (const lost of [false,true]) {
    const mirrored = seeds.every(seed => plans.every(plan => {
      const [l,r] = [0,1].map(seat => play(seed, seat, round, layout, script(plan, true),
        { off, previousLoser: lost ? seat : 1-seat }));
      return l.banks[0] === r.banks[1] && l.banks[1] === r.banks[0];
    }));
    check(`series round ${round} mirrors scores after ${lost ? 'loss' : 'win'}`, mirrored, seeds.length);
  }
  measurePractice(seeds, off, check);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) measureHaul(process.argv.slice(2));
