// In-process games. Contestants see the same 4 Hz observations and apply orders
// through the same simulation input validation as the room. No player data.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { BOTS } from './public/haul/play/bots.js';
import { applyHaulInput, botFrame } from './src/haul-bot-scheduler.mjs';
import { ANTS, FRAME_EVERY, HZ, SUGAR_BATCH, createHaul, stepHaul } from './public/haul/play/sim.js';
import { BOT_ANCHORS } from './public/haul/bot-anchors.js';

const ids = ['practice', 'pollen', 'tug', 'tempo', 'rival', 'marshal'];
const layouts = ['short-haul', 'short-sugar'];
const version = 'haul-bots-4';
const practiceElo = 1200;
const ruleset = 'haul:opening-v2';
const evidenceUrl = new URL(`./calibration/${version}.json`, import.meta.url);
const manifestUrl = new URL('./public/haul/bot-anchors.js', import.meta.url);
const pairs = ids.flatMap((id, i) => ids.slice(i + 1).map(other => [id, other]));
const mean = xs => xs.reduce((a,b) => a + b, 0) / xs.length;
const rounded = n => Math.round(n * 1e8) / 1e8;
const count = (xs, predicate) => xs.filter(predicate).length;

// A bijection of the uint32 domain keeps the two samples disjoint. Pair a seed
// across seats, layouts and contestants; a bootstrap draw is a whole seed.
export function seedFor(index) {
  let n = Math.imul(index + 1, 0x9e3779b1) >>> 0;
  n = Math.imul(n ^ (n >>> 16), 0x85ebca6b) >>> 0;
  return (n ^ (n >>> 13)) >>> 0;
}

function rng() {
  let n = 0x9e37;
  return () => {
    n = (Math.imul(1664525, n) + 1013904223) >>> 0;
    return n / 0x100000000;
  };
}

function bootstrap(rows, statistic) {
  const random = rng();
  const N = 400, results = [];
  for (let i = 0; i < N; i++) {
    const sample = Array.from({length: rows.length}, () => rows[Math.floor(random() * rows.length)]);
    results.push(statistic(sample));
  }
  return results[0].map((_, j) => {
    const xs = results.map(row => row[j]).sort((a,b) => a-b);
    return [xs[Math.floor(N * .025)], xs[Math.ceil(N * .975) - 1]].map(rounded);
  });
}

function proxy(id, counter = true) {
  return ({state:s}, memory, seat) => {
    const m = {...memory};
    const {tick:t, difficulty:d} = s, foe = 1-seat;
    const pull = n => [s.round, 'pull', n], buy = effect => [s.round, 'spend', effect];
    let order = null;
    switch (id) {
      case 'novice':
        if (counter && t === 4*HZ) order = pull(10);
        break;
      case 'early-bank':
        if (t === HZ) order = pull(4);
        if (counter && t === 5*HZ) order = pull(20);
        break;
      case 'minimum-defense': {
        if (t === HZ) order = pull(16);
        // Leave the rest for sugar. The horn can arrive before the cracker
        // travels the remaining distance even with fewer attached defenders.
        if (counter && t >= 14*HZ && t % HZ === 0) {
          const room = 1 + s.cracker.x * (seat === 0 ? -1 : 1);
          const deficit = Math.floor(room / (d.pullPerTick * Math.max(1, d.roundTicks-t)));
          order = pull(Math.max(0, Math.min(ANTS, s.pull[foe] - deficit)));
        }
        break;
      }
      case 'answer-tug':
        if (t === HZ) order = pull(12);
        if (counter && t === 7.5*HZ) order = pull(s.pull[foe] <= 12 ? 20 : 16);
        break;
      case 'brace-expiry':
        if (t === HZ) order = pull(18);
        if (s.effects[foe].grip > t) m.bracedUntil = s.effects[foe].grip;
        if (counter && m.bracedUntil && t >= m.bracedUntil && !m.pushed) {
          order = pull(20); m.pushed = true;
        }
        break;
      case 'horn-bait':
        if (t === 3*HZ) order = pull(20);
        if (t === 16*HZ) order = pull(10);
        if (counter && t === 26*HZ) order = pull(20);
        break;
      case 'draw-brace':
        if (t === 3*HZ) order = pull(18);
        if (counter && !m.recalled && s.effects[foe].grip > t) {
          order = pull(14); m.recalled = true; m.until = s.effects[foe].grip;
        }
        if (counter && m.recalled && t >= m.until - 2*HZ && !m.renewed) {
          order = pull(20); m.renewed = true;
        }
        break;
      case 'sugar-timing':
        if (t === 5*HZ) order = pull(16);
        if (t >= d.sugarStart && !m.harvested) {order = pull(14); m.harvested = true;}
        if (t >= d.sugarEnd && !m.reinforced) {order = pull(16); m.reinforced = true;}
        break;
      case 'staged-spends':
        if (t === 2*HZ) order = pull(4);
        if (!m.ordered && s.banks[seat] >= 20) {order = pull(18); m.ordered = t;}
        else if (m.ordered && t >= m.ordered + HZ/2 && s.grips[seat] >= 10 && !m.braced) {
          order = buy('grip'); m.braced = true;
        }
        break;
      case 'rush-from-bank':
        if (!m.ordered && t % (HZ/2) === 0 && s.banks[seat] >= 20) {order = pull(20); m.ordered = t;}
        else if (m.ordered && t === m.ordered + HZ/2) order = buy('rush');
        break;
      case 'one-fewer':
        if (t === 4*HZ) order = pull(14);
        if (s.pull[foe] > 0 && t > 4*HZ) order = pull(s.pull[foe]-1);
        break;
      case 'match-commitment':
        if (t === HZ) order = pull(16);
        if (s.pull[foe] >= 10 && !m.reinforced) {order = pull(20); m.reinforced = true;}
        break;
      // Two families reserved from strategy selection. Both use simple rules
      // a player can repeat without knowing either bot identity or match seed.
      case 'scoreboard':
        if (t >= 3*HZ && t % (2*HZ) === 0) {
          const adjustment = s.banks[seat] >= s.banks[foe] ? -1 : 3;
          order = pull(Math.max(0,Math.min(ANTS,s.pull[foe]+adjustment)));
        }
        break;
      case 'single-brace':
        if (t === 3*HZ) order = pull(15);
        if (!m.braced && s.grips[seat] >= 12 && s.banks[seat] >= 20) {
          order = buy('grip'); m.braced = true;
        }
        break;
      case 'layout-farmer':
        return (s.layout === 'short-haul' ? rushProxy : sugarProxy)({state:s}, memory, seat);
      default: throw new Error('Unknown proxy '+id);
    }
    return {order, memory:m};
  };
}

const rushProxy = proxy('rush-from-bank'), sugarProxy = proxy('sugar-timing');
const counters = ['novice','early-bank','answer-tug','brace-expiry','horn-bait','draw-brace'];
const heldOutFamilies = ['scoreboard','single-brace'];
const farmFamilies = [...counters, 'minimum-defense','sugar-timing','staged-spends','layout-farmer','match-commitment','one-fewer', ...heldOutFamilies];

export function match(seed, round, layout, firstSeat, first, second) {
  const sim = createHaul(seed, {round, layout});
  const policies = firstSeat === 0 ? [first, second] : [second, first];
  const memory = [];
  let events = [];
  const emit = e => events.push(e);
  while (!sim.result) {
    if (sim.tick % FRAME_EVERY === 0 && sim.cracker.owner === null) {
      const view = botFrame(sim, round, events);
      events = [];
      const actions = policies.map((policy, seat) => {
        const result = policy(view, memory[seat], seat, seed);
        memory[seat] = result.memory;
        return result.order;
      });
      for (const [seat, input] of actions.entries()) {
        if (input) applyHaulInput(sim, round, seat, input, emit);
      }
    }
    stepHaul(sim, sim.cracker.owner === null ? emit : undefined);
  }
  const winner = sim.result.winner;
  return {score: winner === null ? .5 : Number(winner === firstSeat),
    margin: sim.banks[firstSeat] - sim.banks[1-firstSeat],
    stalemate: sim.cracker.owner === null && sim.deliveries.every(d => d.sugar <= 2*SUGAR_BATCH)};
}

function series(seed, round, first, second) {
  return layouts.map(layout => [0,1].map(seat => match(seed,round,layout,seat,first,second)));
}

function games(seeds, round) {
  return seeds.map(seed => pairs.map(([a,b]) => series(seed,round,BOTS[a].decide,BOTS[b].decide)));
}

// Bradley–Terry fit, with one pseudo-draw per pair. It keeps estimates finite
// for a bot that sweeps every observed match. Practice fixes the additive origin.
// Solve the positive-definite information system by elimination. Practice is
// the fixed first coefficient, so only the other five coefficients enter here.
function solve(matrix, rhs) {
  const n = rhs.length;
  for (let k=0; k<n; k++) {
    for (let i=k+1; i<n; i++) {
      const multiple = matrix[i][k] / matrix[k][k];
      for (let j=k+1; j<n; j++) matrix[i][j] -= multiple * matrix[k][j];
      rhs[i] -= multiple * rhs[k];
    }
  }
  const result = Array(n).fill(0);
  for (let i=n-1; i>=0; i--) {
    let value = rhs[i];
    for (let j=i+1; j<n; j++) value -= matrix[i][j] * result[j];
    result[i] = value / matrix[i][i];
  }
  return result;
}

export function fitRatings(rows) {
  const n = ids.length, strength = Array(n).fill(0);
  const gamesPerPair = 1 + 4 * rows.length;
  const observed = pairs.map((_,k) => .5 + rows.reduce((sum,row) => sum + row[k],0));
  // The gradient is measured in games. Terminate on the score equations,
  // including a bounded Newton step when an opening sample is a sweep.
  for (let iteration=0; iteration<50; iteration++) {
    const gradient = Array(n).fill(0);
    const information = Array.from({length:n},() => Array(n).fill(0));
    for (const [k,[a,b]] of pairs.entries()) {
      const i = ids.indexOf(a), j = ids.indexOf(b);
      const p = 1 / (1+Math.exp(strength[j]-strength[i]));
      const error = observed[k] - gamesPerPair * p;
      const weight = gamesPerPair * p * (1-p);
      gradient[i] += error;
      gradient[j] -= error;
      information[i][i] += weight;
      information[j][j] += weight;
      information[i][j] -= weight;
      information[j][i] -= weight;
    }
    if (Math.max(...gradient.map(Math.abs)) < 1e-8) {
      return strength.map(s => practiceElo + 400*s/Math.LN10);
    }
    const step = solve(information.slice(1).map(row => row.slice(1)),gradient.slice(1));
    const scale = Math.min(1,2/Math.max(...step.map(Math.abs)));
    for (let k=1; k<n; k++) strength[k] += scale * step[k-1];
  }
  throw new Error('The Bradley–Terry fit did not converge.');
}

function points(rows) {
  return rows.map(row => row.map(layouts => layouts.flat().reduce((s,r) => s+r.score,0)));
}

function matchup(rows, index) {
  const left = rows.flatMap(row => row[index].flat());
  const scores = rows.map(row => 1 - mean(row[index].flat().map(r => r.score)));
  const layoutScores = layouts.map((_,i) => rounded(1 - mean(rows.flatMap(row => row[index][i].map(r => r.score)))));
  return {wins:count(left,r=>r.score===0),draws:count(left,r=>r.score===.5),losses:count(left,r=>r.score===1),
    score:rounded(mean(scores)),interval:bootstrap(scores,v=>[mean(v)])[0],layoutScores,
    reversal:(layoutScores[0]-.5)*(layoutScores[1]-.5)<0,lowSugarStalemates:count(left,r=>r.stalemate)};
}

function proxyScore(rows) {
  const wins = count(rows,r=>r.score===1), draws = count(rows,r=>r.score===.5);
  return {wins,draws,losses:rows.length-wins-draws,score:rounded((wins+.5*draws)/rows.length)};
}

function evaluateProxies(seeds) {
  // A player may choose a different repeatable opening on each visible layout.
  // Select each opening on training seeds and evaluate that frozen selection
  // on independent seeds. Exclude the reserved families from selection.
  const selectionSeeds = Array.from({length:16},(_,i)=>seedFor(5000+i));
  return ids.map((id,i) => {
    const scores = {}, byFamily = {}, selected = [null,null], best = [-1,-1];
    let counterResult;
    for (const family of farmFamilies) {
      const policy = proxy(family), target = BOTS[id].decide;
      if (!heldOutFamilies.includes(family)) {
        const training = selectionSeeds.map(seed=>series(seed,1,policy,target));
        layouts.forEach((_,layout) => {
          const score = mean(training.flatMap(pair=>pair[layout].map(r=>r.score)));
          if (score > best[layout]) {best[layout] = score; selected[layout] = family;}
        });
      }
      const cases = seeds.map(seed => series(seed,1,policy,target));
      byFamily[family] = cases;
      scores[family] = proxyScore(cases.flat(2));
      if (family === counters[i]) {
        const omitted = proxy(family,false);
        const differences = seeds.map((seed,j) => {
          const base = series(seed,1,omitted,target).flat(), intervention = cases[j].flat();
          return [mean(base.map((r,k) => intervention[k].score-r.score)),
            mean(base.map((r,k) => intervention[k].margin-r.margin))];
        });
        const intervals = bootstrap(differences,sample => [0,1].map(k=>mean(sample.map(r=>r[k]))));
        counterResult = {family,scoreGain:rounded(mean(differences.map(r=>r[0]))), interval:intervals[0],
          meanMarginGain:rounded(mean(differences.map(r=>r[1]))),marginInterval:intervals[1],
          passed:intervals[0][0]>0};
      }
    }
    const mixed = seeds.flatMap((_,j) => selected.flatMap((family,k) => byFamily[family][j][k]));
    scores['selected-by-layout'] = {...proxyScore(mixed), openings:Object.fromEntries(
      layouts.map((layout,j)=>[layout,selected[j]]))};
    return {scores,counter:counterResult};
  });
}

const digestFiles = ['public/haul/play/bots.js','src/haul-bot-scheduler.mjs','public/haul/play/rules.js',
  'public/haul/play/sim.js','public/haul/play/practice.js','public/haul/play/rival.js','public/haul/play/decision.js','public/kit/curve.js'];
function fingerprint() {
  const hash = createHash('sha256');
  for (const name of digestFiles) hash.update(readFileSync(new URL(name,import.meta.url)));
  return hash.digest('hex');
}

export function calibrate({training=1024,evaluation=2048,otherGrades=16,proxySeeds=128}={}) {
  const train = Array.from({length:training},(_,i)=>seedFor(i));
  const test = Array.from({length:evaluation},(_,i)=>seedFor(i+2000000));
  const trainPoints = points(games(train,1)), heldOut = games(test,1);
  const elo = fitRatings(trainPoints), intervals = bootstrap(trainPoints, fitRatings);
  const ranked = pairs.map((pair,i) => ({pair,...matchup(heldOut,i)}));
  const adjacent = ids.slice(1).map((id,i) => {
    const direct = ranked.find(row=>row.pair[0]===ids[i] && row.pair[1]===id);
    const gap = rounded(elo[i+1]-elo[i]);
    return {pair:direct.pair,gap,interval:direct.interval,
      passed: gap>=80 && gap<=120 && direct.interval[0]>=.6 && direct.interval[1]<=.7};
  });
  const robustness = [4,8].map(round => {
    const data = games(test.slice(0,otherGrades),round);
    return {round,matchups:pairs.map((pair,i)=>({pair,...matchup(data,i)}))};
  });
  const proxies = evaluateProxies(test.slice(0,proxySeeds));
  return {version,ruleset,policyDigest:fingerprint(),anchor:'practice',humanValidated:false,
    sample:{training,evaluation,otherGrades,proxySeeds,layouts,heldOutFamilies,seedVersion:1,evaluationStart:2000000},
    bots:ids.map((id,i)=>({id,elo:Math.round(elo[i]),interval:intervals[i].map(Math.round),
      rated:id!=='practice'})),
    adjacent,counters:proxies.map(p=>p.counter),farming:proxies.map(p=>p.scores),ranked,robustness};
}

// Fast in-process regression oracle. Seeds are separate from both fit and
// evaluation. Pin the actual scores and the sign of each paired counter.
function quickDigest() {
  const seeds = [1,7,42,73];
  const outcomes = points(games(seeds,1));
  const probes = evaluateProxies(seeds);
  return createHash('sha256').update(JSON.stringify({outcomes,probes})).digest('hex');
}

export function releaseChecks(report) {
  return [
    ...report.adjacent.map(({pair, gap, interval}) => {
      const [weaker, stronger] = pair;
      const matchup = report.ranked.find(row => row.pair[0] === weaker && row.pair[1] === stronger);
      const perLayout = matchup.layoutScores.map((score, i) => ({
        layout: report.sample.layouts[i], bot: stronger, score,
        ...(score < .45 || score > .85 ? {level: 'WARNING'} : {}),
      }));
      return {check: `80–120 Elo gap and held-out 60–70% interval: ${pair.join('/')}`,
        pass: gap >= 80 && gap <= 120 && interval[0] >= .6 && interval[1] <= .7, perLayout};
    }),
    ...report.counters.map((c,i)=>({check:`positive paired counter score: ${ids[i]}/${c.family}`,pass:c.interval[0]>0})),
  ];
}

// releaseChecks judges only the rows it is given, and every() of no rows is true. The gate first requires each
// adjacent pair and each bot's counter family exactly once, with finite numbers (F21).
export function evidenceComplete(report) {
  const finite = interval => Array.isArray(interval) && interval.length === 2 && interval.every(Number.isFinite);
  const adjacent = report.adjacent ?? [], counters = report.counters ?? [];
  return adjacent.length === ids.length - 1 && adjacent.every((row, i) => row.pair?.length === 2 &&
      row.pair[0] === ids[i] && row.pair[1] === ids[i + 1] && Number.isFinite(row.gap) && finite(row.interval)) &&
    counters.length === ids.length && new Set(counters.map(c => c.family)).size === ids.length &&
    counters.every(c => typeof c.family === 'string' && finite(c.interval));
}

function toManifest(report, quickDigest) {
  return {version:report.version, ruleset:report.ruleset, policyDigest:report.policyDigest,quickDigest,
    anchor:report.anchor,humanValidated:report.humanValidated,bots:report.bots};
}

export function runCalibration(args) {
  const options = args.filter(a=>!['--calibrate','--check','--write-anchors'].includes(a));
  if (options.length) throw new Error('Usage: measure.mjs haul --calibrate [--check] [--write-anchors]');
  const report = calibrate();
  const manifest = toManifest(report,quickDigest());
  const manifestSource = '// Generated by node measure.mjs haul --calibrate --write-anchors.\nexport const BOT_ANCHORS = ' +
    JSON.stringify(manifest,null,2)+';\n';
  const evidence = JSON.stringify(report,null,2)+'\n';
  if (args.includes('--write-anchors')) {
    const failed = [...releaseChecks(report), {check: 'complete evidence', pass: evidenceComplete(report)}].filter(check => !check.pass);
    if (failed.length) throw new Error('Calibration failed: ' + failed.map(check => check.check).join(', '));
    // Each artifact is immutable once it exists. Change the policy version and
    // evidence filename together for a refit; keep outstanding claims pinned.
    if (BOT_ANCHORS.version === version && BOT_ANCHORS.policyDigest &&
        JSON.stringify(BOT_ANCHORS)!==JSON.stringify(manifest)) {
      throw new Error('Choose a new version before changing frozen anchors.');
    }
    if (existsSync(evidenceUrl) && readFileSync(evidenceUrl, 'utf8') !== evidence) {
      throw new Error('Keep the original evidence. Use a new version for changed results.');
    }
    writeFileSync(evidenceUrl,evidence);
    writeFileSync(manifestUrl,manifestSource);
  }
  console.log(JSON.stringify(report));
  if (args.includes('--check')) {
    const checks = releaseChecks(report);
    checks.push({check:'complete evidence', pass:evidenceComplete(report)});
    checks.push({check:'frozen anchor measurements and policy digest match',
      pass:readFileSync(manifestUrl,'utf8')===manifestSource && readFileSync(evidenceUrl,'utf8')===evidence});
    for (const c of checks) console.log(JSON.stringify(c));
    if (checks.some(c=>!c.pass)) process.exitCode=1;
  }
}

export function ladderRegressions(check) {
  const digest = quickDigest();
  const evidence = JSON.parse(readFileSync(evidenceUrl, 'utf8'));
  const checks = releaseChecks(evidence);
  check('frozen evidence has every adjacent band and paired counter once', evidenceComplete(evidence));
  check('all frozen adjacent bands and paired counters passed', checks.every(c => c.pass),
    checks.flatMap(c => c.perLayout ?? []));
  check('lobby ratings, intervals and version match frozen measurements',
    JSON.stringify(BOT_ANCHORS) === JSON.stringify(toManifest(evidence,digest)));
  check('frozen policy and rules match calibration inputs', BOT_ANCHORS.policyDigest===fingerprint());
  check('seat-swapped ranked scores, paired counters and farming probes match their frozen results',
    digest===BOT_ANCHORS.quickDigest,digest);
}
