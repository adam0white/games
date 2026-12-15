// node experiments/hillfall/measure.mjs 60
// Same seed / seat / persona schedule as bots.mjs. Count both scores and reversals.
import assert from 'node:assert/strict';
import { HZ, Sim } from './sim.js';
import { AI, PERSONA_IDS as P } from './ai.js';
import { MAP_IDS } from './maps.js';

const games = Number(process.argv[2] ?? 60);
const hits = [], ends = [];
let firstWon = 0, both = 0, steals = 0;
for (let i = 0; i < games; i++) {
  const s = new Sim({ seed: i + 1, map: MAP_IDS[i % MAP_IDS.length] });
  const a = new AI(s, 0, P[i % P.length]);
  const b = new AI(s, 1, P[(i * 3 + 1 + Math.floor(i / 4)) % P.length]);
  let first, hit;
  while (!s.over && s.tick < 16 * 60 * HZ) {
    a.step(); b.step(); s.step();
    for (const e of s.events) {
      if (e.type === 'deliver') first ??= e.team;
      if (e.type === 'hit') hit ??= s.tick / HZ;
      if (e.type === 'lift' && e.steal) steals++;
    }
    s.events.length = 0;
  }
  assert.ok(s.over, 'unfinished seed ' + (i + 1));
  if (s.teams.every(t => t.stats.honey)) both++;
  if (first === s.over.winner) firstWon++;
  if (hit) hits.push(hit);
  ends.push(s.tick / HZ);
}
function range(xs) {
  xs.sort((a, b) => a - b);
  return { min: xs[0], median: xs[xs.length >> 1], max: xs.at(-1) };
}
console.log({ games, firstWon, both, steals, firstHitSeconds: range(hits), durationSeconds: range(ends) });

// Matched rivals and maps. Compare doing nothing after picking, alternating
// two hatches, and the same build plus casting powers at the drop.
if (process.argv.includes('--openings')) {
  for (const opener of ['raid', 'harvest', 'wings']) for (const orders of ['idle', 'hatch', 'hatch+powers']) {
    let wins = 0, delivered = 0, first = 0, live = 0;
    for (let i = 0; i < games; i++) {
      const s = new Sim({ seed: 1 + i, map: MAP_IDS[i % MAP_IDS.length] });
      const rival = new AI(s, 1, P[i % P.length]);
      s.cmd({ t: 'opener', team: 0, kind: opener });
      while (!s.over && s.tick < 16 * 60 * HZ) {
        if (orders !== 'idle' && s.tick % (3 * HZ) === 0) {
          s.cmd({ t: 'train', team: 0, kind: s.tick % (6 * HZ) === 0 ? 'soldier' : 'spitter' });
        }
        if (orders === 'hatch+powers' && s.tick % HZ === 0) {
          const d = s.honey;
          const near = s.units.filter(u => u.team === 0 && (u.x - d.x) ** 2 + (u.y - d.y) ** 2 < 64);
          const cast = { frenzy: near.length, mend: near.some(u => u.hp < u.maxHp * 0.65), gnats: d.lastTeam === 1 };
          for (const kind in cast) if (cast[kind] && !s.teams[0].power[kind]) {
            s.cmd({ t: 'power', team: 0, kind, x: d.x, y: d.y });
          }
        }
        rival.step(); s.step();
        if (s.tick === 30 * HZ) {
          first += s.teams[0].stats.honey;
          live += s.units.filter(u => u.team === 0 && !['worker', 'gnat'].includes(u.kind)).length;
        }
        s.events.length = 0;
      }
      assert.ok(s.over);
      if (s.over.winner === 0) wins++;
      delivered += s.teams[0].stats.honey;
    }
    console.log({ opener, orders, wins, delivered, dropsAt30: first, fightersAt30: live });
  }
}
