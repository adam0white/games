// Haul has two command seats and its own protocol. Legacy ant movement packets never enter this room.
import { haulDifficulty } from './sim.js';
export const HAUL_VERSION = 2;
const jobs = ['idle', 'haul', 'sugar'];
const phases = ['ready', 'approach', 'grip', 'out', 'back', 'home'];
const coordinate = n => Math.round(n * 1000);
const packBank = b => b && [b.tick, b.seat, b.crew, b.kind === 'cracker' ? 1 : 0, b.value];
const unpackBank = b => b && ({ tick: b[0], seat: b[1], crew: b[2], kind: b[3] ? 'cracker' : 'sugar', value: b[4] });

// A self-contained frame initializes a late join and repairs all positions after a resume.
// Quantization is for transmission only. Orders, collisions and scoring use the original coordinates.
export function packFrame(s, round, humans, events) {
  const crews = s.crews.flat().map(c => [coordinate(c.x), coordinate(c.y), jobs.indexOf(c.job), phases.indexOf(c.phase)]);
  return JSON.stringify([round, s.tick, s.seed, s.layout, s.banks, s.grips,
    [coordinate(s.cracker.x), s.cracker.owner, s.cracker.dir], crews,
    s.sugar.map(p => [coordinate(p.x), coordinate(p.y)]),
    s.deliveries.map(d => [d.sugar, d.cracker]), packBank(s.lastBank), packBank(s.decisive),
    s.result && [s.result.winner], humans, events]);
}

export function unpackFrame(frame) {
  const [round, tick, seed, layout, banks, grips, c, rows, sugar, deliveries, last, decisive, result, humans, events] = frame;
  const crews = rows.map(([x, y, job, phase]) => ({ x: x / 1000, y: y / 1000, job: jobs[job], phase: phases[phase] }));
  return { state: { round, tick, seed, layout, difficulty: haulDifficulty(round, layout), banks, grips, cracker: { x: c[0] / 1000, owner: c[1], dir: c[2] },
    crews: [crews.slice(0, 2), crews.slice(2)], sugar: sugar.map(([x, y]) => ({ x: x / 1000, y: y / 1000 })),
    deliveries: deliveries.map(([sugar, cracker]) => ({ sugar, cracker })),
    lastBank: unpackBank(last), decisive: unpackBank(decisive), result: result && { winner: result[0] } }, humans, events };
}
