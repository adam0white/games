// Haul has two command seats and its own protocol. Legacy ant movement packets never enter this room.
import { haulDifficulty, encodeCoordinate as coordinate } from './rules.js';
export const HAUL_VERSION = 3;
const jobs = ['idle', 'haul', 'sugar'];
const phases = ['ready', 'approach', 'grip', 'out', 'back', 'home'];
const packBank = b => b && [b.tick, b.seat, b.crew, b.kind === 'cracker' ? 1 : 0, b.value];
const unpackBank = b => b && ({ tick: b[0], seat: b[1], crew: b[2], kind: b[3] ? 'cracker' : 'sugar', value: b[4] });

// An accepted switch at the cracker can generate an order, grip and majority
// in the same tick. Encode these frequent events as tuples, preserving their order.
function packEvent(e, frameTick) {
  const age = frameTick - e.tick;
  switch (e.type) {
    case 'order': return [0, age, 2 * e.seat + e.crew, jobs.indexOf(e.job), jobs.indexOf(e.previous)];
    case 'grip': return [1, age, 2 * e.seat + e.crew, Number(e.attached)];
    case 'majority': return [2, age, e.dir, ...e.grips];
    default: return e;
  }
}

function unpackEvent(e, frameTick) {
  if (!Array.isArray(e)) return e;
  const [code, age, a, b, c] = e;
  const tick = frameTick - age;
  if (code === 0) return { type: 'order', tick, seat: a >> 1, crew: a % 2, job: jobs[b], previous: jobs[c] };
  if (code === 1) return { type: 'grip', tick, seat: a >> 1, crew: a % 2, attached: Boolean(b) };
  return { type: 'majority', tick, dir: a, grips: [b, c] };
}

// A self-contained frame initializes a late join and repairs all positions after a resume.
// Quantization is for transmission only. Orders, collisions and scoring use the original coordinates.
export function packFrame(s, round, humans, events) {
  const crews = s.crews.flat().map(c => [coordinate(c.x), coordinate(c.y), jobs.indexOf(c.job), phases.indexOf(c.phase)]);
  const frame = [round, s.tick, s.seed, s.layout, s.banks, s.grips,
    [coordinate(s.cracker.x), s.cracker.owner, s.cracker.dir], crews,
    s.sugar.map(p => [coordinate(p.x), coordinate(p.y)]),
    s.deliveries.map(d => [d.sugar, d.cracker]), packBank(s.lastBank), packBank(s.decisive),
    s.result && [s.result.winner], humans, events.map(e => packEvent(e, s.tick))];
  if (s.series) {
    const { game, wins, draws, groove } = s.series;
    frame.push([game, ...wins, draws, coordinate(groove[0]), coordinate(groove[1])]);
  }
  return JSON.stringify(frame);
}

export function unpackFrame(frame) {
  const [round, tick, seed, layout, banks, grips, c, rows, sugar, deliveries, last, decisive, result, humans, events, cloth] = frame;
  const crews = rows.map(([x, y, job, phase]) => ({ x: x / 1000, y: y / 1000, job: jobs[job], phase: phases[phase] }));
  const series = cloth && { game: cloth[0], wins: cloth.slice(1, 3), draws: cloth[3], groove: [cloth[4] / 1000, cloth[5] / 1000],
    finished: Boolean(result && (cloth[0] === 5 || cloth[1] === 3 || cloth[2] === 3)) };
  return { state: { round, tick, seed, layout, difficulty: haulDifficulty(round, layout), banks, grips, cracker: { x: c[0] / 1000, owner: c[1], dir: c[2] },
    crews: [crews.slice(0, 2), crews.slice(2)], sugar: sugar.map(([x, y]) => ({ x: x / 1000, y: y / 1000 })),
    deliveries: deliveries.map(([sugar, cracker]) => ({ sugar, cracker })),
    ...(series && { series }), lastBank: unpackBank(last), decisive: unpackBank(decisive),
    result: result && { winner: result[0] } }, humans, events: events.map(e => unpackEvent(e, tick)) };
}
