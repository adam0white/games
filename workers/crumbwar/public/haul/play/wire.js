// Haul frames are self-contained. Seats can join or resume between broadcasts.
import { ANTS, haulDifficulty, sugarValue, encodeCoordinate as coordinate } from './rules.js';
import { fixedGripBankTicks } from './decision.js';
import { forecastNextAnt, forecastSentAnt } from './forecast.js';

export const HAUL_VERSION = 7;
export const HAUL_ADDRESS_LIMIT_CODE = 4029;
export const MAX_REMATCHES = 20;
export const rematchesUsedUp = round => round - 1 >= MAX_REMATCHES;
export const PRACTICE_MODE = 'haul-practice';
export const isHaulMode = mode => mode === 'haul' || mode === PRACTICE_MODE;
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const phases = ['approach', 'grip', 'out', 'back'];
const jobs = ['haul', 'haul', 'sugar', 'sugar'];
const packBank = b => b && [b.tick, b.seat, Number(b.kind === 'cracker'), b.value];
const unpackBank = b => b && ({ tick: b[0], seat: b[1], crew: null, kind: b[2] ? 'cracker' : 'sugar', value: b[3] });

// Four printable characters hold x (11 bits), y (10) and phase (3). Ants
// standing on the same grip or walking together often have identical rows.
function packAnts(teams) {
  let rows = '', last = -1, repeats = 0;
  for (const team of teams) for (const ant of team) {
    const row = ((1000 + coordinate(ant.x)) << 13) | (coordinate(ant.y) << 3) | phases.indexOf(ant.phase);
    if (row === last) { repeats++; continue; }
    if (repeats) rows += '~' + alphabet[repeats];
    repeats = 0;
    rows += alphabet[row >> 18] + alphabet[(row >> 12) & 63] + alphabet[(row >> 6) & 63] + alphabet[row & 63];
    last = row;
  }
  if (repeats) rows += '~' + alphabet[repeats];
  return rows;
}

function unpackAnts(rows) {
  const ants = [];
  for (let i = 0; i < rows.length;) {
    if (rows[i] === '~') {
      const count = alphabet.indexOf(rows[i + 1]);
      for (let n = 0; n < count; n++) ants.push({ ...ants.at(-1) });
      i += 2;
    } else {
      let row = 0;
      for (let n = 0; n < 4; n++) row = (row << 6) | alphabet.indexOf(rows[i++]);
      ants.push({ x: ((row >> 13) - 1000) / 1000, y: ((row >> 3) & 1023) / 1000,
        phase: phases[row & 7], job: jobs[row & 7] });
    }
  }
  return [ants.slice(0, ANTS), ants.slice(ANTS)];
}

// A 5-bit varint uses only URL-safe characters, so JSON needs no escaping.
// Every accepted command keeps its tick and ordering, even during a burst.
const eventTypes = ['slider', 'grip', 'majority', 'spend', 'bank', 'horn'];
function packEvents(events, frameTick) {
  let packed = '';
  function write(number) {
    while (number >= 32) {
      packed += alphabet[32 + number % 32];
      number = Math.floor(number / 32);
    }
    packed += alphabet[number];
  }
  for (const e of events) {
    const kind = eventTypes.indexOf(e.type);
    if (kind < 0) throw new Error('Unknown Haul event ' + e.type);
    write((frameTick - e.tick) * eventTypes.length + kind);
    switch (e.type) {
      case 'slider': write(e.pull * 2 + e.seat); break;
      case 'grip': write(e.count * 2 + e.seat); break;
      case 'majority': write(e.dir + 1); write(e.grips[0]); write(e.grips[1]); break;
      case 'spend': write(Number(e.effect === 'grip') * 2 + e.seat); write(e.cost); break;
      case 'bank':
        write(Number(e.kind === 'cracker') * 2 + e.seat);
        write(e.value); write(e.banks[0]); write(e.banks[1]);
        break;
      case 'horn': write(e.winner ?? 2); write(e.banks[0]); write(e.banks[1]); break;
    }
  }
  return packed;
}

function unpackEvents(packed, frameTick) {
  const events = [];
  let i = 0;
  function read() {
    let n = 0, place = 1, v;
    do {
      v = alphabet.indexOf(packed[i++]);
      n += (v & 31) * place;
      place *= 32;
    } while (v >= 32);
    return n;
  }
  while (i < packed.length) {
    const header = read();
    const tick = frameTick - Math.floor(header / eventTypes.length), type = eventTypes[header % eventTypes.length];
    const arg = read(), seat = arg % 2;
    let fields;
    switch (type) {
      case 'slider': fields = { seat, pull: arg >> 1 }; break;
      case 'grip': fields = { seat, count: arg >> 1 }; break;
      case 'majority': fields = { dir: arg - 1, grips: [read(), read()] }; break;
      case 'spend': fields = { seat, effect: arg >= 2 ? 'grip' : 'rush', cost: read() }; break;
      case 'bank':
        fields = { seat, crew: null, kind: arg >= 2 ? 'cracker' : 'sugar', value: read(), banks: [read(), read()] };
        break;
      case 'horn': fields = { winner: arg === 2 ? null : arg, banks: [read(), read()] }; break;
    }
    events.push({ tick, type, ...fields });
  }
  return events;
}

// A hundredth of a walking step lost to coordinate rounding can decide a
// pickup or a grip at the nest. Send forecasts made before packing positions.
const loadKinds = ['none', 'empty', 'grain', 'hauling'];
const packArrival = a => a.ropeTicks ?? (a.blockedBy === 'bank' ? -1 : -2);
const unpackArrival = n => ({ ropeTicks: n >= 0 ? n : null, blockedBy: n >= 0 ? null : n === -1 ? 'bank' : 'horn' });

function packForecast(s, seat) {
  if (s.result || s.cracker.owner !== null) return [];
  const row = [packArrival(forecastSentAnt(s, seat))];
  const next = forecastNextAnt(s, seat);
  if (next) {
    row.push(packArrival(next), loadKinds.indexOf(next.load));
    if (next.load === 'grain' || next.keptGrain) row.push(next.deliveryTicks);
    if (next.keptGrain) row.push(next.keptGrain.deliveryTicks);
  }
  return row;
}

function unpackNext(row, index, tick, difficulty) {
  if (row.length < 2) return null;
  const [, rope, kind, deliveryTicks = null, keptTicks] = row;
  const points = ticks => ticks === null ? 0 : sugarValue({ difficulty }, tick + ticks);
  return { index, ...unpackArrival(rope), load: loadKinds[kind], deliveryTicks, points: points(deliveryTicks),
    keptGrain: keptTicks === undefined ? null : { deliveryTicks: keptTicks, points: points(keptTicks) } };
}

export function packFrame(s, round, humans, events) {
  const c = s.cracker;
  const frame = [round, s.tick, s.seed, Number(s.layout === 'short-haul'), s.banks, s.grips,
    [coordinate(c.x), c.owner, c.dir, fixedGripBankTicks(s)], packAnts(s.crews),
    s.sugar.map(p => [coordinate(p.x), coordinate(p.y)]),
    s.deliveries.map(d => [d.sugar, d.cracker]), packBank(s.lastBank), packBank(s.decisive),
    s.result && [s.result.winner], Number(humans[0]) + Number(humans[1]) * 2 + Number(s.mode === 'practice') * 4,
    packEvents(events, s.tick), [...s.pull, s.effects[0].rush, s.effects[0].grip, s.effects[1].rush, s.effects[1].grip,
      packForecast(s, 0), packForecast(s, 1)]];
  if (s.series) {
    const { game, wins, draws, groove } = s.series;
    frame.push([game, ...wins, draws, coordinate(groove[0]), coordinate(groove[1])]);
  }
  return JSON.stringify(frame);
}

export function unpackFrame(frame) {
  const [round, tick, seed, short, banks, grips, c, rows, sugar, deliveries, last, decisive, result, occupied, events, orders, cloth] = frame;
  const layout = short ? 'short-haul' : 'short-sugar';
  const difficulty = haulDifficulty(round, layout);
  const forecasts = orders.slice(6);
  const series = cloth && { game: cloth[0], wins: cloth.slice(1, 3), draws: cloth[3], groove: [cloth[4] / 1000, cloth[5] / 1000],
    finished: Boolean(result && (cloth[0] === 5 || cloth[1] === 3 || cloth[2] === 3)) };
  return { state: { round, tick, seed, layout, mode: occupied & 4 ? 'practice' : 'rival',
    difficulty, banks, grips,
    cracker: { x: c[0] / 1000, owner: c[1], dir: c[2], bankTicks: c[3] },
    crews: unpackAnts(rows), pull: orders.slice(0, 2),
    sentAnt: forecasts.map(row => row.length ? unpackArrival(row[0]) : null),
    nextAnt: forecasts.map((row, seat) => unpackNext(row, orders[seat], tick, difficulty)),
    effects: [{ rush: orders[2], grip: orders[3] }, { rush: orders[4], grip: orders[5] }],
    sugar: sugar.map(([x, y]) => ({ x: x / 1000, y: y / 1000 })),
    deliveries: deliveries.map(([sugar, cracker]) => ({ sugar, cracker })),
    ...(series && { series }), lastBank: unpackBank(last), decisive: unpackBank(decisive), result: result && { winner: result[0] } },
    humans: [Boolean(occupied & 1), Boolean(occupied & 2)], events: unpackEvents(events, tick) };
}
