// Does a seat or a side of the map win more between two equal rivals? Every seed is played twice, the seats changing sides,
// so the two effects come apart. Run: node experiments/cinderhill/war/seats.mjs [seeds] [missions, e.g. larder,stones] [mood] [first seed]
import { Host } from './host.js';
import { CG } from './sim.js';

const seeds = Number(process.argv[2]) || 40, missions = (process.argv[3] || 'crossing,larder,stones,frost').split(','), mood = Number(process.argv[4] ?? 1), from = Number(process.argv[5]) || 1;
const ci = (w, n) => { const z = 1.96, p = w / n, d = 1 + z * z / n, m = p + z * z / (2 * n), r = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)); return `${Math.round(100 * (m - r) / d)} to ${Math.round(100 * (m + r) / d)}`; }; // Wilson
const rows = [];
for (const mission of missions) {
  let n = 0, seat = 0, side = 0, queen = 0, bySeat = 0, bySide = 0, ticks = 0, open = 0;
  for (let seed = from; seed < from + seeds; seed++) {
    const r = [false, true].map(swap => {
      const h = new Host({ seed, swap, mission, ai: { 0: mood, 1: mood } }), s = h.sim;
      h.run(s.cfg.duskTick || 20000);
      if (s.result !== 1 && s.result !== 2) { open++; return 0; } // a draw or no end
      n++; ticks += s.tick; if (s.result === 1) seat++; if ((s.result === 1) !== swap) side++;
      if (s.g(0, CG.QUEEN_HP) <= 0 || s.g(1, CG.QUEEN_HP) <= 0) queen++;
      return s.result;
    });
    if (r[0] && r[1]) { if (r[0] === r[1]) bySeat++; else bySide++; } // the same seat won from both sides, or the same side won with either seat
  }
  rows.push({ mission, games: n, 'seat 0 wins %': Math.round(100 * seat / n), '95% range': ci(seat, n), 'first side wins %': Math.round(100 * side / n), 'side 95% range': ci(side, n), 'pairs: same seat': bySeat, 'pairs: same side': bySide, 'by queen %': Math.round(100 * queen / n), 'mean end (s)': Math.round(ticks / n / 20), open });
}
console.table(rows);
