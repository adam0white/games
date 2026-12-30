// Run through lab/scripts/suite-lock.ts. Mac CPU time, not a server capacity estimate.
// node scripts/bench-exile-kernel.mjs [--current|--learning] [days] [seats] [seed] [difficulty] [tick|rest] [prime|direct]
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { prime } from '../experiments/exile/hf/kernel.js';
import { roomWake } from './exile-kernel-memory.mjs';
import { studyLives } from './exile-kernel-lives.mjs';
import { watchFood } from './exile-food-flow.mjs';
import { marketMonth } from './exile-market-month.mjs';
import { resumeControl, saveControl } from './exile-market-copy.mjs';
import { addPlayer, command, restInSteps, tick } from '../experiments/exile/frontier/simulation.js';
import { openValley, forSeat, snapshot, reopen, fresh, learning } from '../experiments/exile/hf/host.js';

const profile=process.argv[2]==='--current'?fresh:process.argv[2]==='--learning'?learning:undefined;
const edition=profile?.hf;
const [days = '1', seats = '1', seed = '11', difficulty = 'road', mode = 'tick', opening = 'prime', ...extra] = process.argv.slice(profile?3:2);
assert(!extra.length,'Put --current or --learning before the six benchmark arguments');
assert(Number.isSafeInteger(+days) && +days > 0);
assert(Number.isSafeInteger(+seats) && +seats >= 1 && +seats <= 6);
assert(Number.isSafeInteger(+seed) && +seed >= 0);
assert(['hearth', 'road', 'iron', 'winter'].includes(difficulty));
assert(['tick', 'rest'].includes(mode));
assert(['prime', 'direct'].includes(opening));
const people = Array.from({ length: +seats }, (_, i) => 'p' + (i + 1));
const now = () => performance.now();
const ms = n => Math.round(10 * n) / 10;
const digest = text => createHash('sha256').update(text).digest('hex');
const { EXILE_MARKET_INPUT: input, EXILE_MARKET_PREVIOUS: previous, EXILE_MARKET_COPY: output } = process.env;
if (output) assert.equal(mode, 'tick', 'The market study uses ordinary ticks');
const weatherFronts = true;
const lives = process.env.EXILE_STUDY_LIVES === '1';
const lived = !!profile||process.env.EXILE_STUDY_TRAVELLERS === '1';
const project = process.env.EXILE_STUDY_PROJECT;
if (project !== undefined) {
  assert(['cancel', 'granary'].includes(project));
  assert(lived && +seats === 6 && mode === 'tick' && opening === 'prime' && difficulty === 'road',
    'The building study needs six travellers on the Road with a primed clock and ordinary ticks');
}
const prior = resumeControl(input, previous, { seed: +seed, seats: +seats, difficulty, mode, opening, weatherFronts, lived, project, edition });
const first = prior?.first ?? 1;
const start = now();
let w = prior ? reopen(prior.saved) : openValley({ seed: +seed, difficulty, lived, ...profile });
assert.equal(w.rules,profile?.rules,'A continuation must use the original camp rules');
assert.equal(w.hf,edition,'A continuation must use the original resident clock');
assert.equal(!!w.lived,lived,'A continuation must use the original traveller rules');
if (!prior) for (const id of people) addPlayer(w, id);
const seated = now();
if (!prior && opening === 'prime') assert(prime(w));
const ready = now();
assert.equal(w.tick, (first - 1) * w.dayLength);
if (prior) {
  delete prior.saved;
  assert.equal(w.seed, +seed);
  assert.equal(w.difficulty, difficulty);
  assert(digest(JSON.stringify(snapshot(w))) === prior.previous, 'Dawn changed on reopen');
  assert.deepEqual(Object.keys(w.players), people);
}
console.log(JSON.stringify({
  node: process.version, version: w.version, days: +days, seats: +seats, seed: w.seed,
  difficulty, mode, opening, weatherFronts, lived, project, edition, ticksPerDay: w.dayLength,
  ...(prior ? { first, previous: prior.previous } : {}),
  openMs: ms(seated - start), planMs: ms(ready - seated), readyMs: ms(ready - start),
}));

// Check the entire paired image outside the timed simulation. Print only
// counts, lengths and digests. The next day actually uses the restored clocks.
function verify() {
  const start = now();
  const saved = snapshot(w);
  const text = JSON.stringify(saved);
  const written = now();
  const other = reopen(JSON.parse(text));
  const opened = now();
  assert.equal(JSON.stringify(snapshot(other)) === text, true, 'actor or world changed on reload');
  const sizes = people.map(id => {
    const view = JSON.stringify(forSeat(w, id));
    assert.equal(JSON.stringify(forSeat(other, id)) === view, true, 'seat changed on reload');
    assert.doesNotMatch(view, /hf-run-copy|requestHash|sleepPressure|bladder|offerRevision/);
    return Buffer.byteLength(view);
  });
  // Compare one compressed document with the cabinet's separate run bodies.
  // Use real numeric references in the header. Exclude replay and DB overhead.
  let slot = 0;
  const header = JSON.stringify(snapshot(w, () => slot++));
  const groups = [saved.post, saved.extra.civilians, saved.extra.road, saved.extra.raid,
    ...Object.values(saved.travellers ?? {})].filter(Boolean);
  assert.equal(groups.length, slot);
  const counts = groups.map(row => row.h.id ? 1 : Object.keys(row.h.posts ?? row.h.rows).length);
  const runBytes = groups.map(row => Buffer.byteLength(row.copy.body));
  const runGzip = groups.map(row => gzipSync(row.copy.body).byteLength);
  const arrivals = w.carriers.filter(c => c.receipt?.day === w.day - 1);
  const fields = arrivals.filter(c => c.receipt.forage).map(({ trade, receipt }) => {
    const { site, units, earned, forage: { key, found, ate } } = receipt;
    return { trade, site, key, found, ate, units, earned };
  });
  const paired = digest(text);
  const room = roomWake(w, paired);
  const census = lives ? studyLives(other, saved) : null;
  if (output && w.day === first + +days) saveControl(output, text, paired);
  w = other;
  return {
    counts, hf: saved.post.copy.engine.package, build: saved.post.copy.engine.build.slice(0, 12),
    saveMs: ms(written - start), reopenMs: ms(opened - written),
    bytes: Buffer.byteLength(text), gzip: gzipSync(text).byteLength,
    headerBytes: Buffer.byteLength(header), runBytes, runGzip, largestGzip: Math.max(...runGzip),
    seatBytes: sizes[0], allSeatBytes: sizes.reduce((a, b) => a + b),
    arrivals: arrivals.length, fields, world: digest(saved.world), paired, room,
    ...(lives ? { lives: census } : {}),
  };
}

// Match the transfers and the start of both jobs. In the control both
// builders stop before fitting the first part. The jobs run once per world.
function firstMorning(i) {
  function act(id, action) {
    const result = command(w, id, action);
    assert(result.ok, result.message);
  }
  if (i === 0 || i === 8) act('p3', {
    kind: 'post', key: i === 0 ? 'wood' : 'stone', count: i === 0 ? 1 : 2, want: 'coin', amount: 1,
  });
  if (i === 4 || i === 12) act(i === 4 ? 'p1' : 'p2', { kind: 'accept', id: w.offers[0].id });
  if (i === 22 || i === 26) act(i === 22 ? 'p1' : 'p2', {
    kind: 'build', id: 'granary', rank: 0, material: i === 22 ? 'wood' : 'stone', amount: i === 22 ? 5 : 4,
  });
  if (project === 'cancel' && (i === 31 || i === 33)) act(i === 31 ? 'p1' : 'p2', { kind: 'cancel' });
  if (i === 125) assert.equal(w.built.granary, Number(project === 'granary'));
}

const market = marketMonth(w, people);
const food = process.env.EXILE_STUDY_FOOD === '1' && mode === 'tick' ? watchFood(w) : null;
for (let day = first; day < first + +days; day++) {
  const durations = [];
  const cpu = process.threadCpuUsage();
  const begin = now();
  if (mode === 'rest') {
    let mark = begin;
    // The production browser or room may also wait between 125-tick slices.
    for (const id of people) {
      const result = await restInSteps(w, id, () => {
        const t = now();
        durations.push(t - mark);
        mark = t;
      });
      assert(result.ok, result.message);
    }
    durations.push(now() - mark);
  } else {
    for (let i = 0; i < w.dayLength; i++) {
      if (i === w.dayLength - 1) {
        market.close(w);
        food?.close(w);
      }
      if (project && w.tick <= 125) firstMorning(w.tick);
      const t = now();
      tick(w);
      durations.push(now() - t);
    }
  }
  const elapsed = now() - begin;
  const { user, system } = process.threadCpuUsage(cpu);
  assert.equal(w.tick, day * w.dayLength);
  durations.sort((a, b) => a - b);
  console.log(JSON.stringify({
    day, elapsedMs: ms(elapsed), threadMs: ms((user + system) / 1000),
    unit: mode === 'rest' ? '125 ticks' : 'tick', samples: durations.length,
    p999Ms: ms(durations[Math.ceil(0.999 * durations.length) - 1]), maxMs: ms(durations.at(-1)),
    over50Ms: durations.filter(value => value > 50).length, ...verify(), market: market.dawn(w),
    ...(food ? { food: food.dawn(w) } : {}),
    ...(project ? { granary: { rank: w.built.granary, grain: w.stores.grain, sent: w.kitchens?.fromGranary ?? 0 } } : {}),
  }));
}
