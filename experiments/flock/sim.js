import { upTo } from '../kit/daily.js';
import { gradient } from '../kit/curve.js';

export const WORLD = Object.freeze({ width: 360, height: 520 });
export const LIMIT_LEVEL = 20;
// The daily evening for a UTC date: one of evenings 2 to 20 by the day's number, and the date as its seed. The range is
// kept by date (kit/daily.js), so more campaign evenings never move a daily: add a step [from, n] to use evenings 2..n+1.
export const DAILY_EVENINGS = [['', 19]];
export function dailyEvening(date) {
  const day = Math.floor(Date.parse(date) / 86400000);
  return { level: 2 + day % upTo(DAILY_EVENINGS, date), seed: Number(date.replaceAll('-', '')) };
}
export const GATE = Object.freeze({ x: 180, y: 118, width: 86 });
export const PEN = Object.freeze({ left: 106, right: 254, top: 38, bottom: GATE.y });
export const FIELD_BOTTOM = 500;
// How far below a closed cross-gate sheep still wait at it, and how far a dog lying near settles them. Until 2026-12-23 these were 30
// and 45: a flock of eight stands three rows deep, its back rows settled just outside the 30, and the gate never opened (playtest).
// The same playtest had a flock refused that stood just left of the panel, so the waiting ground is a little wider than the opening too.
export const GATE_REACH = 80, GATE_SIDE = 30;
export const atGate = (gate, s) => s.y >= gate.y && s.y < gate.y + GATE_REACH && Math.abs(s.x - gate.x) < gate.width / 2 + GATE_SIDE;
export const HOME_POINTS = 25;
export const RESCUE_POINTS = 2500;
export const HAZARD_TIME = 1.15;

const TICK = 1 / 60;

// One gradient for every scalar the evenings harden (kit/curve.js, docs/design/principles.md). Progress is the evening
// index from 0 (endless wave w sits at 19 + w), times the pace setting. Each bound is a promise in human units:
//   wolfSpeed  world units/s while it runs; a panicked ewe tops out at 67, so a running wolf gains on a lone sheep; the dog runs 188, so a dog sent at it always catches it (hard 90).
//   wolfGap    seconds of quiet after a wolf leaves before the next eyes show (never under 7).
//   keep       the share of the flock the fold must hold to win the evening (never under 60%, never over all).
//   grab       how close (world units) the running wolf must get to a separated sheep to take it.
//   alone      a sheep with fewer than this many flock-mates within 24 units is separated and can be taken.
export const CURVE = gradient({ half: 3 }, {
  wolfSpeed: { start: 58, limit: 78, hard: [52, 90] },
  wolfGap: { start: 22, limit: 8, hard: [7, 30] },
  keep: { start: 0.72, limit: 0.97, hard: [0.6, 1] },
  grab: { start: 10, limit: 14, hard: [6, 16] },
  alone: { start: 3, limit: 5, hard: [2, 6] },
});
export const PACES = Object.freeze({ calm: 0.5, standard: 1, brisk: 1.6 });
export function progressOf(level) { return Math.max(0, level - 1); }
export function knobs(level, pace = 'standard') { return CURVE.at(progressOf(level), { pace: PACES[pace] ?? 1 }); }
const TAU = Math.PI * 2;
const DOG_SPEED = 188;
const FIRST_DRIVE_SPEED = 42;
const DOG_BANK_REACH = 25;

const TYPES = {
  ewe: { speed: 43, radius: 82, pressure: 83, response: 5.6, drift: 3, size: 1 },
  lamb: { speed: 31, radius: 73, pressure: 59, response: 3.8, drift: 4, size: 0.74 },
  ram: { speed: 41, radius: 57, pressure: 110, response: 4.6, drift: 2, size: 1.15 }
};

// Each pair after the head counts is a flock centre. The left and right
// groups require a different approach even with the same animals.
const LEVELS = [
  { flock: [[12, 180, 347, 28]], lambs: 0, limit: 50 },
  { flock: [[13, 155, 357, 40], [3, 236, 420, 15]], lambs: 4, limit: 62, eyes: 16 },
  { flock: [[15, 197, 350, 43], [5, 111, 375, 19]], lambs: 4, limit: 65 },
  { flock: [[16, 180, 349, 44], [8, 251, 400, 27]], lambs: 5, limit: 71, eyes: 8 },
  { flock: [[13, 121, 313, 33], [14, 234, 374, 34], [1, 95, 442, 0]], lambs: 6, limit: 77, eyes: 11 },
  { flock: [[12, 267, 313, 24], [18, 158, 377, 43], [4, 91, 426, 20]], lambs: 7, limit: 83, eyes: 9 },
  { flock: [[17, 122, 294, 38], [18, 233, 363, 39], [5, 178, 448, 23]], lambs: 8, limit: 89, eyes: 9 },
  { flock: [[18, 124, 278, 41], [20, 221, 351, 46], [8, 264, 424, 25]], lambs: 10, limit: 94, eyes: 7 },
  { flock: [[25, 135, 317, 46], [19, 241, 352, 42], [8, 111, 434, 25]], lambs: 12, limit: 100, eyes: 7 },
  { flock: [[25, 130, 286, 48], [25, 231, 365, 49], [10, 167, 451, 27]], lambs: 14, limit: 105, eyes: 7 }
];

export function leftEdge(y) {
  return 53 + 7 * Math.sin(y * 0.023) + 6 * Math.sin(y * 0.044 + 1.3);
}

export function rightEdge(y) {
  return 307 + 10 * Math.sin(y * 0.018 + 1.5) + 5 * Math.sin(y * 0.039);
}

function clamp(n, lo, hi) {
  return Math.min(hi, Math.max(lo, n));
}

function randomFrom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6D2B79F5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

const holds = new Set([2, 7, 11, 14, 17, 20]);
const outruns = new Set([3, 8, 12, 15, 18, 20]);
const parTimes = [15, 22, 22, 19, 23, 28, 31, 27, 39, 29, 34, 41, 29, 40, 30, 30, 39, 29, 42, 45];

function course(level) {
  const campaign = level <= LIMIT_LEVEL;
  const bridge = campaign && [4, 7, 10, 12, 14, 16, 19, 20].includes(level);
  const lane = campaign && [6, 8, 10, 11, 13, 15, 17, 19, 20].includes(level);
  return {
    bridge: bridge ? { x: level % 2 ? 171 : 188, y: 242, width: 102 - Math.min(20, level), height: 18 } : null,
    lane: lane ? { x: level % 2 ? 191 : 171, y: 162, width: 89 - level, height: 48 } : null,
    gate: holds.has(level) ? { x: 180, y: 218, width: 86, height: 5, progress: 0, open: false } : null,
    bog: campaign && level >= 5 ? { x: level % 2 ? 110 : 246, y: 327, rx: 44, ry: 58 } : null,
    outrun: outruns.has(level) ? { x: level % 2 ? 273 : 88, y: 326, gathered: false } : null
  };
}

// Evenings 11 to 20: each has its own layout and one thing the valley has not shown before (NEWS, below).
const LATER = {
  11: [[0.5, 170, 300, 46], [0.25, 120, 420, 30], [0.25, 240, 420, 30]],
  12: [[0.68, 171, 295, 51], [0.32, 215, 364, 44]],
  13: [[0.55, 175, 300, 50], [0.45, 175, 430, 40]],
  14: [[0.5, 120, 300, 40], [0.5, 245, 425, 38]],
  15: [[0.36, 171, 295, 51], [0.32, 215, 364, 44], [0.32, 137, 430, 37]],
  16: [[0.4, 120, 300, 40], [0.3, 245, 330, 34], [0.3, 175, 450, 34]],
  17: [[0.6, 180, 330, 52], [0.2, 100, 455, 22], [0.2, 260, 455, 22]],
  18: [[0.5, 250, 290, 40], [0.5, 110, 440, 40]],
  19: [[0.4, 171, 295, 46], [0.3, 230, 380, 40], [0.3, 120, 440, 34]],
  20: [[0.36, 171, 295, 51], [0.32, 215, 364, 44], [0.32, 137, 430, 37]],
};
function laterEvening(level) {
  const count = 60 + 2 * (level - 10);
  const bands = LATER[level] ?? LATER[20];
  let left = count;
  const flock = bands.map(([share, x, y, spread], i) => {
    const n = i === bands.length - 1 ? left : Math.round(count * share);
    left -= n;
    return [n, x, y, spread];
  });
  return {
    flock, lambs: Math.floor(count * (level === 13 ? .4 : .24)), limit: 110 + 2 * (level - 10), eyes: 8,
    rams: level >= 17 ? 3 : 1
  };
}

// What is new on each evening, by its key in words.js. The page shows it as the evening opens.
export const NEWS = {
  1: 'newDrive', 2: 'newWolf', 3: 'newBell', 4: 'newBridge', 5: 'newBog', 6: 'newMist', 7: 'newTwo', 8: 'newWind',
  9: 'newBig', 10: 'newBoth', 11: 'newStream', 12: 'newPack', 13: 'newLambs', 14: 'newSplit', 15: 'newLate',
  16: 'newThree', 17: 'newRams', 18: 'newFar', 19: 'newAll', 20: 'newLast'
};
// The wolf also comes out of the stream side from evening 11 (every other wolf); from 12 two can hunt at once.
const streamWolf = level => level >= 11;
const pack = level => level >= 12 && level !== 13 && level !== 17 ? 2 : 1;

function endless(wave, random) {
  const count = Math.min(60, 32 + (wave - 1) * 4);
  const left = Math.floor(count * 0.38);
  const right = Math.floor(count * 0.40);
  return {
    flock: [
      [left, 109 + random() * 44, 272 + random() * 48, 37],
      [right, 207 + random() * 46, 324 + random() * 52, 40],
      [count - left - right, 98 + random() * 165, 414 + random() * 31, 27]
    ],
    lambs: Math.floor(count / 4),
    limit: Math.min(106, 84 + wave * 3),
    eyes: Math.max(5, 11 - wave)
  };
}

export function createGame(level = 1, seed = 1, { pace = 'standard' } = {}) {
  level = Number.isFinite(level) ? Math.max(1, Math.trunc(level)) : 1;
  const knob = knobs(level, pace);
  seed = Number(seed) >>> 0;
  const random = randomFrom(seed ^ Math.imul(level, 0x9E3779B1));
  const wave = Math.max(0, level - LIMIT_LEVEL);
  const rules = wave ? endless(wave, random) : LEVELS[level - 1] ?? laterEvening(level);
  const terrain = course(level);
  const barriers = [terrain.bridge, terrain.lane, terrain.gate].filter(Boolean);
  const sheep = [];
  const rotation = random() * TAU;

  for (const [count, x, y, spread] of rules.flock) {
    for (let i = 0; i < count; i++) {
      const phase = i * 2.399963 + rotation + (random() - 0.5) * 0.25;
      const radius = Math.sqrt((i + 0.3) / count) * spread;
      let sy = y + Math.sin(phase) * radius;
      const sx = clamp(x + Math.cos(phase) * radius, leftEdge(sy) + 15, rightEdge(sy) - 15);
      for (const b of barriers) {
        if (sy > b.y && sy < b.y + b.height && (b.open === false || Math.abs(sx - b.x) >= b.width / 2 - 4)) {
          // Start on pasture below this bank, preserving each animal's spread.
          sy += b.height + 3;
        }
      }
      sheep.push({
        id: sheep.length, x: sx, y: sy, vx: 0, vy: 0, angle: -Math.PI / 2,
        kind: 'ewe', status: 'field', stray: count === 1, lone: count === 1, rescued: false,
        phase: random() * TAU, isolatedFor: 0, hazardFor: 0, panic: 0
      });
    }
  }

  // Give the rearmost animals a slight bias toward lambs so they visibly lag.
  const byAge = sheep.map(animal => ({ animal, position: animal.y + random() * 105 }));
  byAge.sort((a, b) => b.position - a.position);
  for (const { animal } of byAge.slice(0, rules.lambs)) animal.kind = 'lamb';
  if (level >= 3) {
    for (let r = 0; r < (rules.rams ?? 1); r++) {
      const ramIndex = Math.floor((byAge.length + rules.lambs) / 2) + r * 7;
      byAge[Math.min(byAge.length - 1, ramIndex)].animal.kind = 'ram';
    }
  }

  const adults = sheep.filter(s => s.kind === 'ewe');
  // Each lamb stays with the nearest ewe from its original band.
  for (const animal of sheep) {
    animal.eweId = animal.kind === 'lamb' ? nearest(adults, animal).id : -1;
    animal.grazing = true;
    animal.bellwether = false;
  }
  const lead = nearest(adults, terrain.outrun ?? {x: 180, y: 320});
  lead.bellwether = true;
  if (terrain.outrun) {
    const patch = terrain.outrun;
    const family = sheep.filter(s => s.eweId === lead.id);
    lead.x = patch.x;
    lead.y = patch.y;
    family.forEach((s, i) => { s.x = lead.x; s.y = lead.y + 9 + i * 6; });
  }
  const mist = !wave && [6, 9, 12, 17, 19, 20].includes(level);
  const wind = !wave && level >= 8 ? (level % 2 ? -1 : 1) * (0.35 + level / 40) : 0;
  return {
    terrain, weather: {mist, wind}, leadId: lead.id, calm: 1, minCalm: 1,
    lesson: terrain.outrun ? 'outrun' : terrain.gate ? 'hold' : level === 1 ? 'drag' : null,
    par: parTimes[level - 1] ?? 45,
    level, wave, seed, pace: PACES[pace] ? pace : 'standard', knob, status: 'play', started: false, time: 0, limit: rules.limit,
    need: Math.min(sheep.length, Math.ceil(sheep.length * knob.keep - 1e-9)), taken: 0, wolves: [],
    dog: { mode: 'run', route: [], x: 180, y: 414, vx: 0, vy: 0, angle: -Math.PI / 2 },
    gate: GATE, pen: PEN, sheep, wolf: null, home: 0, lost: 0, rescued: 0, score: 0,
    required: sheep.length, accumulator: 0,
    nextWolf: rules.eyes ? rules.eyes + random() * 2 : Infinity,
    wolfCount: 0, wolfOffset: random() * TAU, streamWolf: !wave && streamWolf(level), pack: wave ? (wave >= 3 ? 2 : 1) : pack(level)
  };
}

function nearest(animals, point) {
  return animals.reduce((best, s) => Math.hypot(s.x - point.x, s.y - point.y) <
    Math.hypot(best.x - point.x, best.y - point.y) ? s : best);
}

function inBog(bog, x, y) {
  return bog && ((x - bog.x) / bog.rx) ** 2 + ((y - bog.y) / bog.ry) ** 2 < 1;
}

export function command(game, kind, direction = 1) {
  if (game.status !== 'play' || !['hold', 'outrun'].includes(kind)) return;
  game.started = true;
  const dog = game.dog;
  dog.mode = kind;
  dog.vx = dog.vy = 0;
  dog.route = [];
  if (kind === 'hold') return;
  const field = game.sheep.filter(s => s.status === 'field');
  const lead = game.sheep[game.leadId];
  const mark = game.terrain.outrun && !game.terrain.outrun.gathered && !game.terrain.outrun.lost ? lead :
    field.reduce((sum, s) => ({x: sum.x + s.x / field.length, y: sum.y + s.y / field.length}), {x: 0, y: 0});
  const sign = direction < 0 ? -1 : 1;
  const outside = sign < 0 ? leftEdge(mark.y) - 7 : rightEdge(mark.y) + 7;
  // Sample the flank as a Bezier arc. Its shoulder stays outside the flock.
  const startX = dog.x, startY = dog.y;
  const endX = clamp(mark.x + sign * 32, leftEdge(mark.y) - 14, rightEdge(mark.y) + 14);
  const endY = mark.y + 8;
  const elbowY = Math.max(startY, mark.y + 70);
  for (let i = 1; i <= 10; i++) {
    const t = i / 10, a = 1 - t;
    dog.route.push({x: a * a * startX + 2 * a * t * outside + t * t * endX,
      y: a * a * startY + 2 * a * t * elbowY + t * t * endY});
  }
}

function moveDog(game, target) {
  const { dog } = game;
  if (target) { dog.mode = 'run'; dog.route.length = 0; }
  if (dog.mode === 'outrun') {
    while (dog.route.length && Math.hypot(dog.x - dog.route[0].x, dog.y - dog.route[0].y) < 3)
      dog.route.shift();
    target = dog.route[0];
    if (!target) dog.mode = 'run';
  }
  const dx = (target?.x ?? dog.x) - dog.x;
  const dy = (target?.y ?? dog.y) - dog.y;
  const distance = Math.hypot(dx, dy);
  // On the first evening the dog approaches slowly when driving uphill.
  // It can still run around the flock and cross the field.
  const driving = game.level === 1 && dy < 0 && Math.abs(dx) < Math.min(44, -dy * 0.7) &&
    game.sheep.some(animal => animal.status === 'field' && animal.y < dog.y && Math.abs(animal.x - dog.x) < 75);
  const speed = (driving ? FIRST_DRIVE_SPEED : dog.mode === 'outrun' ? 265 : DOG_SPEED) *
    (inBog(game.terrain.bog, dog.x, dog.y) ? .58 : 1);
  const part = distance > 0 ? Math.min(1, speed * TICK / distance) : 0;
  const y = clamp(dog.y + dy * part, GATE.y + 8, FIELD_BOTTOM + 2);
  const x = clamp(dog.x + dx * part, leftEdge(y) - DOG_BANK_REACH, rightEdge(y) + DOG_BANK_REACH);
  dog.vx = (x - dog.x) / TICK;
  dog.vy = (y - dog.y) / TICK;
  dog.x = x;
  dog.y = y;
  if (Math.abs(dog.vx) + Math.abs(dog.vy) > 1) dog.angle = Math.atan2(dog.vy, dog.vx);
}

// A wolf shows its eyes at a bank, then runs at the most separated sheep. If it reaches a sheep that is apart from the
// flock (fewer than `alone` flock-mates within 24 units) it takes it and leaves. The dog within 43 units sends it off.
// game.wolf is the first wolf (the page, the pictures and the music read it); game.wolves holds every wolf out.
function spawnWolf(game) {
  const right = game.streamWolf && game.wolfCount % 2 === 1;
  const y = 290 + Math.sin(game.wolfOffset + game.wolfCount * 2.4) * 67;
  const wolf = { x: right ? rightEdge(y) + 12 : leftEdge(y) - 12, y, side: right ? 1 : -1, phase: 'eyes', active: false,
    age: 0, angle: right ? Math.PI : 0, pathY: y, prey: -1, carry: -1 };
  game.wolves.push(wolf);
  game.wolfCount++;
}
function separated(game, field, animal) {
  let mates = 0;
  for (const other of field) if (other !== animal && Math.hypot(other.x - animal.x, other.y - animal.y) < 24) mates++;
  return mates < game.knob.alone;
}
function moveWolf(game, field) {
  const { dog, time } = game;
  // Evening 2 teaches the lie-down at the cross gate: its wolf waits until that gate is open, so the two lessons do not
  // land in the same seconds. It still comes inside the evening's first minute.
  const gate = game.terrain.gate;
  if (game.level === 2 && !game.wave && gate && !gate.open) game.nextWolf = Math.max(game.nextWolf, time + 3);
  if (!game.wolves.length && time >= game.nextWolf) {
    spawnWolf(game);
    if (game.pack > 1) spawnWolf(game);
  }
  for (const wolf of [...game.wolves]) {
    wolf.age += TICK;
    if (wolf.phase === 'eyes') {
      if (wolf.age >= 2.3) { wolf.phase = 'run'; wolf.active = true; wolf.age = 0; }
      continue;
    }
    if (wolf.phase === 'run') {
      if (Math.hypot(dog.x - wolf.x, dog.y - wolf.y) < 43 || wolf.age >= 6 || !field.length) {
        wolf.phase = 'leave'; wolf.active = false; wolf.age = 0; wolf.angle = wolf.side < 0 ? Math.PI : 0;
        continue;
      }
      // The hunt: the lowest of 60 units per flock-mate within 24 units plus the distance, so a mate weighs like 60 units
      // of ground: a near sheep with one more mate can still be picked over a far, lonelier one (NOTES, the wolf takes).
      let prey = game.sheep[wolf.prey];
      if (!prey || prey.status !== 'field' || wolf.age % 1 < TICK) {
        let best = Infinity;
        for (const s of field) {
          let mates = 0;
          for (const o of field) if (o !== s && Math.abs(o.x - s.x) < 24 && Math.hypot(o.x - s.x, o.y - s.y) < 24) mates++;
          const score = mates * 60 + Math.hypot(s.x - wolf.x, s.y - wolf.y);
          if (score < best) { best = score; prey = s; }
        }
        wolf.prey = prey.id;
      }
      const dx = prey.x - wolf.x, dy = prey.y - wolf.y, gap = Math.hypot(dx, dy) || 1;
      const speed = game.knob.wolfSpeed;
      wolf.x += dx / gap * speed * TICK;
      wolf.y += dy / gap * speed * TICK;
      wolf.angle = Math.atan2(dy, dx);
      if (gap < game.knob.grab && separated(game, field, prey)) {
        prey.status = 'lost'; prey.lostTo = 'wolf'; prey.lostAt = time; prey.vx = prey.vy = 0;
        game.lost++; game.taken++; leadLost(game, prey);
        wolf.carry = prey.id; wolf.phase = 'leave'; wolf.active = false; wolf.age = 0;
        field.splice(field.indexOf(prey), 1); // a second wolf in the same step cannot take (or count) it again
        wolf.angle = wolf.side < 0 ? Math.PI : 0;
      }
      continue;
    }
    // Leaving: back to its own bank, carrying what it took.
    const home = wolf.side < 0 ? leftEdge(wolf.y) - 19 : rightEdge(wolf.y) + 19;
    wolf.x += Math.sign(home - wolf.x) * 94 * TICK;
    const carried = game.sheep[wolf.carry];
    if (carried) { carried.x = wolf.x - wolf.side * 8; carried.y = wolf.y + 3; }
    if (wolf.side < 0 ? wolf.x <= home : wolf.x >= home) {
      if (carried) carried.gone = true;
      game.wolves.splice(game.wolves.indexOf(wolf), 1);
      if (!game.wolves.length) game.nextWolf = time + game.knob.wolfGap;
    }
  }
  // The wolf the page, the pictures and the music follow: the one running, if any.
  game.wolf = game.wolves.find(w => w.active) ?? game.wolves[0] ?? null;
}

function enterPen(game, animal) {
  const row = Math.floor(game.home / 12);
  const column = game.home % 12;
  animal.x = PEN.left + 13 + column * 11 + (row % 2) * 3;
  animal.y = PEN.bottom - 15 - row * (game.required > 72 ? 10 : 12);
  animal.angle = -Math.PI / 2;
  animal.status = 'home';
  animal.homeAt = game.time;
  animal.vx = 0;
  animal.vy = 0;
  game.home++;
  game.score += HOME_POINTS;
  // Only a sheep the evening put out on its own (evening 5's far bank) pays the rescue. A sheep the dog split off
  // keeps its stray mark (a missed note) but pays like any other: a detour must not outscore a clean drive (2026-12-02).
  if (animal.lone) {
    animal.rescued = true;
    game.rescued++;
    game.score += RESCUE_POINTS;
  }
}

function loseSheep(game, animal) {
  animal.status = 'lost';
  animal.lostTo = animal.x < leftEdge(animal.y) ? 'woods' : 'stream';
  animal.lostAt = game.time;
  animal.vx = 0;
  animal.vy = 0;
  game.lost++;
  leadLost(game, animal);
}
// A bellwether lost before she is gathered can no longer be called: the flank lesson, its cue and the outrun's mark
// move on to the flock that is left (2026-12-02: the cue stayed and the whistle circled the lost ewe).
function leadLost(game, animal) {
  const patch = game.terrain.outrun;
  if (patch && !patch.gathered && animal.id === game.leadId) patch.lost = true;
}

function guideSheep(game, field, index, barriers, out) {
  const animal = field[index];
  const { x, y, kind, phase } = animal;
  const type = TYPES[kind];
  let vx = Math.sin(game.time * 0.57 + phase) * type.drift;
  let vy = Math.cos(game.time * 0.72 + phase) * type.drift;
  let groupX = 0;
  let groupY = 0;
  let alignX = 0;
  let alignY = 0;
  let neighbours = 0;
  let near = false;
  let alarm = 0;

  const sight = game.weather.mist ? 42 : 67;
  const spacing = 8 + type.size * 5;
  for (let j = 0; j < field.length; j++) {
    if (j === index) continue;
    const other = field[j];
    const dx = other.x - x;
    const dy = other.y - y;
    const distanceSquared = dx * dx + dy * dy;
    if (distanceSquared >= sight * sight) continue;
    if (other.panic > animal.panic + .12 && distanceSquared < 35 * 35)
      alarm = Math.max(alarm, other.panic - .14);
    groupX += dx;
    groupY += dy;
    alignX += other.vx;
    alignY += other.vy;
    neighbours++;
    if (distanceSquared < 50 * 50) near = true;
    if (distanceSquared < spacing * spacing) {
      const distance = Math.sqrt(distanceSquared);
      if (distance > 0.001) {
        const force = (spacing - distance) * 4 / distance;
        vx -= dx * force;
        vy -= dy * force;
      } else {
        vx += animal.id < other.id ? -12 : 12;
      }
    }
  }

  const { dog } = game;
  const dogX = x - dog.x;
  const dogY = y - dog.y;
  const dogDistance = Math.hypot(dogX, dogY);
  const underPressure = dog.mode !== 'hold' && dogDistance < type.radius * (game.weather.mist ? .86 : 1);
  const rushing = game.level > 1 && dog.mode === 'run' && Math.hypot(dog.vx, dog.vy) > 110;
  if (rushing && dogDistance < 39) alarm = Math.max(alarm, .9 * (1 - dogDistance / 48));
  if (underPressure && dogDistance > 0.001) {
    const force = type.pressure * (1 - dogDistance / type.radius) / dogDistance;
    // The first flock follows the straight drive with less lateral spread.
    vx += dogX * force * (game.level === 1 && dogY < 0 ? 0.15 : 1);
    vy += dogY * force;
  }

  for (const hunter of game.wolves) {
    if (!hunter.active) continue;
    const dx = x - hunter.x;
    const dy = y - hunter.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 87 && distance > 0.001) {
      const force = 160 * (1 - distance / 87) / distance;
      vx += dx * force;
      vy += dy * force;
      animal.panic = Math.max(animal.panic, 1 - distance / 87);
    }
  }
  animal.panic = Math.max(0, animal.panic - TICK * .7,
    Math.min(alarm, animal.panic + TICK * 2.8));

  const patch = game.terrain.outrun;
  const leader = game.sheep[game.leadId];
  const mother = game.sheep[animal.eweId];
  const bond = mother?.status === 'field' ? mother : leader;
  if (game.level > 1 && bond && bond !== animal && bond.status === 'field') {
    const bx = bond.x - x, by = bond.y - y, gap = Math.hypot(bx, by);
    const range = game.weather.mist ? 46 : 76;
    if (gap > 18 && gap < range) {
      const pull = (mother === bond ? .23 : .07) * (gap - 18) / gap;
      vx += bx * pull;
      vy += by * pull;
    }
  }
  if (patch && animal === leader && !patch.gathered) {
    const side = patch.x < 180 ? -1 : 1;
    // The exposed leader keeps cropping the verge until the dog covers that flank.
    // Hearing the flank whistle turns it from the verge back toward its band.
    const hearing = 78 + game.weather.wind * (x - dog.x) * .48;
    const flank = (dog.x - x) * side;
    if (flank > 5 && dog.mode === 'outrun' && dogDistance < hearing)
      patch.gathered = true;
    else {
      // Close pressure can move the uncalled leader locally. She returns to
      // this strip of grass after displacement until the flank whistle lifts her.
      vy += clamp((patch.y - y) * 2.5, -95, 95);
      if (game.time > 2.5) vx += side * 46;
    }
  }
  const watch = game.terrain.gate;
  if (watch && !watch.open && y >= watch.y && y < watch.y + GATE_REACH && dog.mode === 'hold' &&
      dogDistance < 120) {
    vx *= .13; vy *= .13;
    animal.panic = Math.max(0, animal.panic - TICK * 1.1);
  }
  animal.grazing = !underPressure && animal.panic < .08 && Math.hypot(animal.vx, animal.vy) < 3.8;


  if (neighbours) {
    const cohesion = game.level === 1 ? 0.95 : animal.panic > 0 ? 0.10 : underPressure ? 0.29 : 0.35;
    vx += (groupX * cohesion + alignX * 0.16) / neighbours;
    vy += (groupY * cohesion + alignY * 0.16) / neighbours;
  }

  if (dog.mode === 'hold' && dogDistance < 104 && !game.wolves.some(w => w.active)) {
    // Dropping the dog's eye releases the nearest sheep from flight.
    vx *= .48;
    vy *= .48;
    animal.panic = Math.max(0, animal.panic - TICK * .85);
  }
  if (dog.mode === 'outrun') {
    // Sheep turn together away from the flanking dog. Wind carries the cue
    // towards listeners downwind. Solid banks still limit their movement.
    const reach = (game.weather.mist ? 78 : 98) + game.weather.wind * dogX * .45;
    if (dogDistance < reach && dogDistance > 1) {
      const lift = 17 * (1 - dogDistance / reach) / dogDistance;
      vx += dogX * lift;
      vy += dogY * lift;
    }
  }
  for (const b of barriers) {
    const approach = y - b.y - b.height;
    const offset = b.x - x;
    if (approach >= -.01 && approach < 22 && Math.abs(offset) > b.width / 2 - 10 && underPressure) {
      // When blocked on the face, sheep follow the bank to the opening.
      vx += Math.sign(offset) * 28 * (1 - approach / 22);
    }
  }

  const left = leftEdge(y);
  const right = rightEdge(y);
  const edgeDistance = Math.min(x - left, right - x);
  if (game.level >= 2 && edgeDistance < 25 && !(patch && animal === leader && !patch.gathered)) {
    const foothold = Math.min(48, (25 - edgeDistance) * 1.7);
    vx += x < 180 ? foothold : -foothold;
  }
  if (edgeDistance < 15) {
    const bank = Math.min(12, (15 - edgeDistance) * 0.65);
    vx += x < WORLD.width / 2 ? bank : -bank;
  }
  if (y > FIELD_BOTTOM - 16) vy -= Math.min(12, (y - FIELD_BOTTOM + 16) * 0.85);

  const gateDx = game.gate.x - x;
  const gateDy = y - game.gate.y;
  const gateHalf = game.gate.width / 2;
  if (gateDy < 34 && Math.abs(gateDx) < gateHalf + 20) {
    vx += gateDx * (1 - gateDy / 34) * 0.60;
    if (Math.abs(gateDx) < gateHalf - 5) vy -= 22 * (1 - gateDy / 34);
  }

  // Mark an animal that has spent time separated from the flock or is
  // already on a bank. The mark stays with it until it comes home.
  animal.isolatedFor = near ? 0 : animal.isolatedFor + TICK;
  if ((animal.isolatedFor > 2.5 && y > GATE.y + 90) || edgeDistance < 2) animal.stray = true;

  const speed = Math.hypot(vx, vy);
  const topSpeed = (type.speed + animal.panic * 24) * (inBog(game.terrain.bog, x, y) ? .55 : 1);
  if (speed > topSpeed) {
    vx *= topSpeed / speed;
    vy *= topSpeed / speed;
  }
  out.vx = animal.vx + (vx - animal.vx) * TICK * type.response;
  out.vy = animal.vy + (vy - animal.vy) * TICK * type.response;
}

function advanceSheep(game) {
  const field = game.sheep.filter(animal => animal.status === 'field');
  const barriers = [game.terrain.bridge, game.terrain.lane, game.terrain.gate].filter(Boolean);
  const velocities = field.map((_, index) => {
    const out = {};
    guideSheep(game, field, index, barriers, out);
    return out;
  });

  for (let i = 0; i < field.length; i++) {
    const animal = field[i];
    const { vx, vy } = velocities[i];
    animal.vx = vx;
    animal.vy = vy;
    const previousY = animal.y;
    const previousX = animal.x;
    animal.x += vx * TICK;
    animal.y = clamp(animal.y + vy * TICK, game.gate.y, FIELD_BOTTOM);
    for (const barrier of barriers) {
      if (animal.y > barrier.y + barrier.height || animal.y < barrier.y) continue;
      const half = barrier.width / 2 - 4;
      const outside = Math.abs(animal.x - barrier.x) > half;
      if (!outside && barrier.open !== false) continue;
      if (previousY >= barrier.y + barrier.height) {
        animal.y = barrier.y + barrier.height;
        animal.vy = 0;
      } else if (previousY <= barrier.y) {
        animal.y = barrier.y;
        animal.vy = 0;
      } else {
        animal.x = clamp(previousX, barrier.x - half, barrier.x + half);
        animal.vx = 0;
      }
    }
    if (Math.abs(vx) + Math.abs(vy) > 2) animal.angle = Math.atan2(vy, vx);

    if (animal.y <= game.gate.y) {
      if (Math.abs(animal.x - game.gate.x) < game.gate.width / 2 - 4) {
        enterPen(game, animal);
        continue;
      }
      animal.vy = Math.max(0, animal.vy);
    }
    const left = leftEdge(animal.y);
    const right = rightEdge(animal.y);
    if (animal.x < left || animal.x > right) {
      animal.hazardFor += TICK;
      if (animal.hazardFor >= HAZARD_TIME) loseSheep(game, animal);
      animal.x = clamp(animal.x, left - 21, right + 21);
    } else {
      animal.hazardFor = 0;
    }
  }
}

// The shepherd may shut the fold once it holds the evening's need: a win now, without the sheep still out (they cost the
// "every sheep home" star). A choice with a cost: the par star and safety from the next wolf, or the last sheep.
// The clock adds sixtieths, so a fold shut on the par tick can read 19.000000000000203 against a 19 s par: the par star
// takes the same tolerance as the deadline. The calm star's reason rounds down, so a missed star never shows the need.
export const underPar = game => game.time <= game.par + 1e-9;
export const calmPercent = calm => Math.floor(calm * 100 + 1e-9);
// Too few left to fill the fold: the evening was lost to its casualties, and the last one lost decided it. Any other
// defeat is dark, even after an earlier loss (2026-12-02: the card named the first lost sheep in the list, and a dark
// evening with an early loss was recorded as lost).
export const tooFew = game => game.sheep.length - game.lost < Math.min(game.need, game.sheep.length);
export const decisive = game => game.sheep.reduce((last, s) => s.status === 'lost' && (!last || s.lostAt >= last.lostAt) ? s : last, null);
export function canClose(game) {
  return game.status === 'play' && game.started && game.home >= Math.min(game.need, game.sheep.length) && game.home < game.sheep.length;
}
export function closeFold(game) {
  if (!canClose(game)) return false;
  game.status = 'won';
  game.closed = true;
  return true;
}

export function step(game, dt, target = null) {
  if (game.status !== 'play' || !Number.isFinite(dt) || dt <= 0) return game;
  if (target && (!Number.isFinite(target.x) || !Number.isFinite(target.y))) target = null;
  if (!game.started) {
    if (!target) return game;
    game.started = true;
  }

  game.accumulator += dt;
  while (game.accumulator + 1e-9 >= TICK && game.status === 'play') {
    game.accumulator -= TICK;
    game.time = Math.min(game.limit, game.time + TICK);
    moveDog(game, target);
    moveWolf(game, game.sheep.filter(s => s.status === 'field'));
    advanceSheep(game);
    const field = game.sheep.filter(s => s.status === 'field');
    const panic = field.reduce((sum, s) => sum + s.panic, 0);
    // The flock meter tracks sustained alarm. A single startled sheep can
    // recover before its reaction becomes the character of the whole drive.
    const quiet = 1 - panic / game.sheep.length;
    game.calm += (quiet - game.calm) * TICK / 2.5;
    game.minCalm = Math.min(game.minCalm, game.calm);
    const gate = game.terrain.gate;
    if (gate && !gate.open) {
      const waiting = field.filter(s => atGate(gate, s));
      // Settled: the front row grazes, as before 2026-12-23, or half of all that wait do (one restless ewe at the back is no veto).
      const front = waiting.filter(s => s.y < gate.y + 30), calm = waiting.filter(s => s.grazing).length;
      const settled = waiting.length && ((front.length && front.every(s => s.grazing)) || calm * 2 >= waiting.length);
      // The gate hand needs both settled stock and a stationed dog before
      // stepping into the opening. A dog finishing a flank stays on its feet.
      const watching = game.dog.mode === 'hold' && Math.hypot(game.dog.x - gate.x, game.dog.y - gate.y) < 125;
      gate.progress = clamp(gate.progress + TICK * (settled && watching ? .52 : -.25), 0, 1);
      gate.open = gate.progress >= 1;
    }
    // A lost sheep no longer ends the evening: the fold must hold `need` by dark. Once every sheep is home or lost,
    // or too many are lost to reach `need`, the evening ends at once.
    const total = game.sheep.length, need = Math.min(game.need, total);
    if (game.home === total) game.status = 'won';
    else if (total - game.lost < need) game.status = 'lost';
    else if (game.home + game.lost === total) game.status = game.home >= need ? 'won' : 'lost';
    else if (game.time + 1e-9 >= game.limit) {
      game.time = game.limit;
      game.status = game.home >= need ? 'won' : 'lost';
    }
  }
  return game;
}
