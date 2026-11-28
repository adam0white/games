// Haul has two command seats and its own protocol. Legacy ant movement packets never enter this room.
import { haulDifficulty, encodeCoordinate as coordinate } from './rules.js';
import { fixedGripBankTicks } from './decision.js';
export const HAUL_VERSION = 4;
const jobs = ['idle', 'haul', 'sugar'];
const phases = ['ready', 'approach', 'grip', 'out', 'back', 'home'];
const packBank = b => b && [b.tick, b.seat, b.crew, b.kind === 'cracker' ? 1 : 0, b.value];
const unpackBank = b => b && ({ tick: b[0], seat: b[1], crew: b[2], kind: b[3] ? 'cracker' : 'sugar', value: b[4] });

// One small integer per frequent transition. Each tick of age reserves 128
// codes: 4 crews × 3 jobs × 3 previous jobs, 4 crews × 2 grip states,
// then 3 directions × 3 left counts × 3 right counts. Keep rare events verbatim.
const AGE_STRIDE = 128;
const GRIP = 36;
const MAJORITY = 44;
function packEvent(e, frameTick) {
  const base = (frameTick - e.tick) * AGE_STRIDE;
  const crew = 2 * e.seat + e.crew;
  switch (e.type) {
    case 'order': return base + crew * 9 + jobs.indexOf(e.job) * 3 + jobs.indexOf(e.previous);
    case 'grip': return base + GRIP + crew * 2 + Number(e.attached);
    case 'majority': return base + MAJORITY + (e.dir + 1) * 9 + e.grips[0] * 3 + e.grips[1];
    default: return e;
  }
}

function unpackEvent(e, frameTick) {
  if (typeof e !== 'number') return e;
  const tick = frameTick - Math.floor(e / AGE_STRIDE);
  const code = e % AGE_STRIDE;
  if (code < GRIP) {
    const crew = Math.floor(code / 9);
    return { type: 'order', tick, seat: crew >> 1, crew: crew % 2, job: jobs[Math.floor(code / 3) % 3], previous: jobs[code % 3] };
  }
  if (code < MAJORITY) {
    const grip = code - GRIP;
    const crew = grip >> 1;
    return { type: 'grip', tick, seat: crew >> 1, crew: crew % 2, attached: Boolean(grip % 2) };
  }
  const balance = code - MAJORITY;
  return { type: 'majority', tick, dir: Math.floor(balance / 9) - 1, grips: [Math.floor(balance / 3) % 3, balance % 3] };
}

// A self-contained frame initializes a late join and repairs all positions after a resume.
// Quantization is for transmission only. Orders, collisions and scoring use the original coordinates.
export function packFrame(s, round, humans, events) {
  const crews = s.crews.flat().map(c => [coordinate(c.x), coordinate(c.y), jobs.indexOf(c.job), phases.indexOf(c.phase)]);
  const frame = [round, s.tick, s.seed, s.layout, s.banks, s.grips,
    [coordinate(s.cracker.x), s.cracker.owner, s.cracker.dir, fixedGripBankTicks(s)], crews,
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
  return { state: { round, tick, seed, layout, difficulty: haulDifficulty(round, layout), banks, grips, cracker: { x: c[0] / 1000, owner: c[1], dir: c[2], bankTicks: c[3] },
    crews: [crews.slice(0, 2), crews.slice(2)], sugar: sugar.map(([x, y]) => ({ x: x / 1000, y: y / 1000 })),
    deliveries: deliveries.map(([sugar, cracker]) => ({ sugar, cracker })),
    ...(series && { series }), lastBank: unpackBank(last), decisive: unpackBank(decisive),
    result: result && { winner: result[0] } }, humans, events: events.map(e => unpackEvent(e, tick)) };
}
