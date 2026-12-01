// Run from workers/crumbwar with node calibration/fixed-openings.mjs [seed-start].
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { match, seedFor } from '../haul-calibration.mjs';
import { BOTS } from '../public/haul/play/bots.js';
import { HZ } from '../public/haul/play/rules.js';
import { cues } from './cues.mjs';

const pull = (second, count) => [second, 'pull', count];
const openings = [
  ...[2, 3, 4, 5, 6, 7].map(second => [pull(second, 20)]),
  [pull(1, 4), pull(5, 20)],
  ...[3, 4, 5].flatMap(first => [1, 2, 3].map(gap => [pull(first, 8), pull(first + gap, 20)])),
  [pull(7, 20), [7.5, 'spend', 'rush']],
  [pull(4, 17)],
  [pull(4, 15)],
  [pull(3, 4), pull(5, 17)],
  [pull(2.5, 11), pull(4.5, 15), pull(6.5, 19)],
  [pull(2, 7), pull(4, 11), pull(6, 15), pull(8, 20)],
  [pull(2.5, 8), pull(4.5, 12), pull(6.5, 16), pull(8.5, 20)],
];
const limits = { tug: 0.70, tempo: 0.60, marshal: 0.50 };
const layouts = ['short-haul', 'short-sugar'];
const seedStart = Number(process.argv[2] ?? 5_000_000);
if (process.argv.length > 3 || !Number.isSafeInteger(seedStart) || seedStart < 0 || seedStart + 512 > 2 ** 32) {
  throw new Error('Expected an optional unsigned seed index with room for 512 seeds.');
}
const seeds = Array.from({ length: 512 }, (_, i) => seedFor(seedStart + i));

function measure(bot, human, countWins) {
  const scores = {};
  for (const layout of layouts) {
    let points = 0;
    for (const seed of seeds) {
      for (const seat of [0, 1]) {
        const { score } = match(seed, 1, layout, seat, human, BOTS[bot].decide);
        points += countWins ? Number(score === 1) : score;
      }
    }
    scores[layout] = points / (2 * seeds.length);
  }
  return scores;
}

function measureBot(bot) {
  const rows = openings.map(moves => {
    const opening = moves.map(([second, kind, value]) =>
      `${kind === 'spend' ? 'Sprint' : value} at ${second}s`).join(', ');
    // Scheduled moves need only the clock. Cue policies also react to observations.
    const orders = new Map(moves.map(([second, kind, value]) => [second * HZ, [1, kind, value]]));
    const human = ({ state }) => ({ order: orders.get(state.tick) });
    return { opening, bot, ...measure(bot, human, false) };
  });
  if (bot in limits) rows.push({ opening: 'cue', bot, ...measure(bot, cues[bot], true) });
  return rows;
}

if (isMainThread) {
  // The matches share no state across opponents.
  const results = await Promise.all(Object.keys(BOTS).map(bot => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: bot, argv: [String(seedStart)] });
    worker.once('message', resolve);
    worker.once('error', reject);
    worker.once('exit', code => { if (code) reject(new Error(`${bot} worker exited ${code}`)); });
  })));
  const rows = results.flat();
  console.table(rows);
  for (const row of rows) {
    if (!(row.bot in limits)) continue;
    for (const layout of layouts) {
      const cue = row.opening === 'cue';
      const score = row[layout];
      if (cue ? score < 0.75 : score > limits[row.bot]) {
        const reason = cue ? 'below the 0.75 win minimum' : `above the ${limits[row.bot]} score cap`;
        console.error(`${row.opening} vs ${row.bot} on ${layout}: ${score} is ${reason}`);
        process.exitCode = 1;
      }
    }
  }
} else {
  parentPort.postMessage(measureBot(workerData));
}
