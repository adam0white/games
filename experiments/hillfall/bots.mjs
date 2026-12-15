// AI against AI, many seeds: node experiments/hillfall/bots.mjs [games] [map] [--mut=a,b] [--v]
// Reports win rates by persona and seat, game length, and how games end. The sim must give the same digest twice.
import { Sim, HZ } from './sim.js';
import { AI, PERSONA_IDS } from './ai.js';
import { MAP_IDS } from './maps.js';
const args = process.argv.slice(2), n = +(args.find(a => /^\d+$/.test(a)) ?? 40), mapArg = args.find(a => MAP_IDS.includes(a)), mut = (args.find(a => a.startsWith('--mut='))?.slice(6) ?? '').split(',').filter(Boolean), verbose = args.includes('--v');
const lvl = args.find(a => a.startsWith('--lvl='))?.slice(6).split(',') ?? ['normal', 'normal'];
export function play(seed, map, a, b, levels = ['normal', 'normal'], muts = []) {
  const sim = new Sim({ seed, map, mut: muts }), ais = [new AI(sim, 0, a, levels[0]), new AI(sim, 1, b, levels[1])];
  while (!sim.over && sim.tick < 16 * 60 * HZ) { ais[0].step(); ais[1].step(); sim.step(); sim.events.length = 0; }
  return sim;
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const wins = {}, games = {}, seat = [0, 0], lens = []; let night = 0, t0 = Date.now(), unfinished = 0;
  for (let i = 0; i < n; i++) {
    const map = mapArg ?? MAP_IDS[i % MAP_IDS.length], a = PERSONA_IDS[i % PERSONA_IDS.length], b = PERSONA_IDS[(i * 3 + 1 + Math.floor(i / 4)) % PERSONA_IDS.length];
    const sim = play(i + 1, map, a, b, lvl, mut);
    if (i === 0) { const again = play(1, map, a, b, lvl, mut); if (again.digest() !== sim.digest()) { console.error('NOT DETERMINISTIC'); process.exit(1); } }
    if (!sim.over) { unfinished++; continue; }
    const w = sim.over.winner, secs = sim.tick / HZ; seat[w]++; lens.push(secs); if (secs >= 9 * 60) night++;
    for (const p of [a, b]) games[p] = (games[p] ?? 0) + 1; const wp = w === 0 ? a : b; if (a !== b) wins[wp] = (wins[wp] ?? 0) + 1; else games[a] -= 2;
    if (verbose) console.log(`${String(i + 1).padStart(3)} ${map.padEnd(7)} ${a.padEnd(8)} v ${b.padEnd(8)} winner ${w} ${wp.padEnd(8)} ${(secs / 60).toFixed(1)} min  stumps ${sim.stumpsOf(0)}:${sim.stumpsOf(1)} kills ${sim.teams[0].stats.killed}:${sim.teams[1].stats.killed}`);
  }
  lens.sort((x, y) => x - y);
  console.log(`games ${n}  seat wins ${seat[0]}:${seat[1]}  unfinished ${unfinished}  median ${(lens[lens.length >> 1] / 60).toFixed(1)} min  shortest ${(lens[0] / 60).toFixed(1)}  longest ${(lens.at(-1) / 60).toFixed(1)}  ended after nightfall ${night}`);
  for (const p of PERSONA_IDS) console.log(`  ${p.padEnd(8)} ${wins[p] ?? 0}/${games[p] ?? 0}`);
  console.log(`${((Date.now() - t0) / n).toFixed(0)} ms a game`);
}
