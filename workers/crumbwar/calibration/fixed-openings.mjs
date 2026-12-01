// Run from workers/crumbwar with node calibration/fixed-openings.mjs.
// Each score is the human's (wins + half the draws) / 256, in seat zero.
import { match, seedFor } from '../haul-calibration.mjs';
import { BOTS } from '../public/haul/play/bots.js';
import { HZ } from '../public/haul/play/rules.js';

const openings = [
  ...[2, 3, 4, 5, 6].map(second => [[second, 20]]),
  [[1, 4], [5, 20]],
];
const seeds = Array.from({ length: 256 }, (_, i) => seedFor(3_000_000 + i));
const limits = { tug: 0.65, tempo: 0.55, marshal: 0.45 };
const rows = [];

for (const moves of openings) {
  const opening = moves.map(([second, count]) => `${count} at ${second}s`).join(', ');
  const orders = new Map(moves.map(([second, count]) => [second * HZ, [1, 'pull', count]]));
  const human = ({ state }) => ({ order: orders.get(state.tick) });
  for (const [bot, { decide }] of Object.entries(BOTS)) {
    const row = { opening, bot };
    for (const layout of ['short-haul', 'short-sugar']) {
      let points = 0;
      for (const seed of seeds) points += match(seed, 1, layout, 0, human, decide).score;
      const score = points / seeds.length;
      row[layout] = score;
      if (bot in limits && score > limits[bot]) {
        console.error(`${opening} vs ${bot} on ${layout}: ${score} exceeds ${limits[bot]}`);
        process.exitCode = 1;
      }
    }
    rows.push(row);
  }
}
console.table(rows);
