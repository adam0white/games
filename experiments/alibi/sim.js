import { gradient } from '../kit/curve.js';

export const SPECIES = ['rabbit', 'fox', 'bear', 'owl', 'frog', 'cat', 'mouse', 'hedgehog'];
export const PLACES = ['house', 'bakery', 'ship', 'greenhouse'];
// Crimes 0–2 belong to the house, 3 and 6 to the bakery, 4 and 7 to the ship,
// 5 and 8 to the greenhouse. Each site loses a second item from another room.
export const CRIME_ROOM = [0, 2, 1, 0, 4, 2, 4, 1, 3];
export const CLOCK_START = 7 * 60;
export const CLOCK_STEP = 5;
export const CHAPTER_TWO_END = 14;
// The case that retires the claimed-room outline, and the carrier lesson.
export const OUTLINE_LESSON = 7;
export const CARRIER_LESSON = 29;

function chapter(chapter, site, count, beats, variants) {
  return variants.map(([crime, features]) => ({
    chapter, site, count, beats, crime, rooms: 5, ...features,
  }));
}

export const CASES = [
  ...chapter(1, 0, 6, 6, [
    [0, { tutorial: 'basics', rooms: 3 }], [1, { rooms: 3 }],
    [2, { tutorial: 'compare' }], [0], [1], [2], [0, { beats: 7, tutorial: 'outline' }],
  ]),
  ...chapter(2, 1, 6, 8, [
    [3, { staggered: true, tutorial: 'times' }], [3, { staggered: true }],
    [6, { staggered: true, beats: 9 }], [3, { staggered: true, count: 7 }],
    [3, { twoMarks: true, count: 7, rooms: 6 }], [6, { staggered: true, beats: 10 }],
    [3, { twoMarks: true, count: 8 }],
  ]),
  ...chapter(3, 2, 6, 9, [
    [4, { masks: true, tutorial: 'masks' }], [4, { masks: true }],
    [7, { masks: true, count: 7 }], [4, { masks: true, staggered: true }],
    [4, { masks: true, staggered: true, rooms: 6 }],
    [7, { masks: true, staggered: true, count: 8 }],
    [4, { masks: true, staggered: true, count: 8, beats: 10 }],
  ]),
  ...chapter(4, 3, 7, 9, [
    [5, { blackout: true, tutorial: 'blackout' }], [5, { blackout: true, floors: true, tutorial: 'floors' }],
    [8, { blackout: true, count: 8 }], [5, { blackout: true, staggered: true }],
    [8, { blackout: true, floors: true, rooms: 6 }],
    [5, { blackout: true, masks: true }], [5, { blackout: true, masks: true, staggered: true, beats: 11 }],
  ]),
  ...chapter(5, 0, 8, 10, [
    [0, { carrier: true, tutorial: 'carrier' }], [3, { carrier: true, twoMarks: true, site: 1 }],
    [7, { carrier: true, staggered: true, site: 2 }], [5, { carrier: true, masks: true, site: 3 }],
    [1, { carrier: true, blackout: true, staggered: true }],
    [6, { carrier: true, masks: true, staggered: true, site: 1, rooms: 6 }],
    [4, { carrier: true, masks: true, blackout: true, staggered: true, site: 2, beats: 11, rooms: 6 }],
    [8, { carrier: true, masks: true, blackout: true, staggered: true, site: 3, beats: 12, rooms: 6 }],
  ]),
];

// Rooms fill rows of two (four rooms or fewer) or three, top floor first.
export const roomColumns = count => count <= 4 ? 2 : 3;
export const floorOf = (count, room) => Math.floor(room / roomColumns(count));

export function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let n = Math.imul(state ^ state >>> 15, state | 1);
    n ^= n + Math.imul(n ^ n >>> 7, n | 61);
    return ((n ^ n >>> 14) >>> 0) / 0x100000000;
  };
}

function shuffle(items, draw) {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(draw() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// Recast two portraits in the fixed opening. Keep the actor ids, evidence
// and random draws identical when revisiting a previously completed case.
const campaignSeed = 32342;
const openingCastSwaps = { 4: ['owl', 'rabbit'], 6: ['owl', 'bear'] };

const range = size => Array.from({ length: size }, (_, i) => i);
const pick = (list, draw) => list[Math.floor(draw() * list.length)];

export function createCase({ seed = campaignSeed, level = 1, culpritOverride, flipRooms = [], hard = false, spec: custom = null } = {}) {
  // A generated case (the night shift) brings its own spec; `level` then only salts the draws.
  const base = custom ?? CASES[level - 1];
  if (!base) throw new RangeError('Unknown case');
  const spec = hard ? {
    ...base, count: 8, rooms: 6, beats: 12, masks: true, blackout: true, staggered: true, carrier: true,
    twoMarks: false, floors: false,
  } : base;
  const tutorial = level < 3 && !hard && !custom;
  const draw = random((seed >>> 0) ^ Math.imul(level, 0x85ebca6b));
  // Streams for the later mechanics. Their draws never shift the main stream.
  const salted = salt => random((seed >>> 0) ^ Math.imul(level, 0x165667b1) ^ salt);
  const markDraw = salted(0x2f6b3c1d);
  const trailDraw = salted(0x5bd1e995);
  const { crime } = spec;
  const rooms = range(spec.rooms);
  const ids = range(spec.count);
  const crimeRoom = CRIME_ROOM[crime];
  let otherRooms = shuffle(rooms.filter(room => room !== crimeRoom), draw);
  if (spec.floors) {
    // Each suspect's two possible rooms sit on different floors, so a sound
    // that only places a suspect on a floor still exposes the lie.
    const [top, bottom] = [0, 1].map(floor => otherRooms.filter(room => floorOf(spec.rooms, room) === floor));
    otherRooms = [top[0], bottom[0], top[1], bottom[1]];
  }
  const species = shuffle(SPECIES, draw);
  const swap = !custom && seed === campaignSeed && openingCastSwaps[level];
  if (swap) {
    const [a, b] = swap.map(face => species.indexOf(face));
    [species[a], species[b]] = [species[b], species[a]];
  }
  const signatures = shuffle(range(SPECIES.length), draw);
  const incident = tutorial ? 2 : 1;
  const shutterBeat = tutorial ? null : incident;
  const exchangeBeat = spec.masks ? 5 : null;
  const carryBeat = spec.carrier ? 3 : null;
  const blackoutBeat = spec.blackout ? 6 : null;
  const firstClaim = tutorial ? incident : spec.blackout ? blackoutBeat : spec.masks ? 6 : 3;
  const choices = range(spec.beats - firstClaim - 1).map(i => firstClaim + i);
  const beats = spec.staggered ? shuffle(ids.map(id => choices[id % choices.length]), draw) : [];
  const commonBeat = pick(choices, draw);
  const groups = shuffle(ids, draw);
  // A two-mark case asks every suspect about two clock marks, the same two for all.
  const secondBeat = spec.twoMarks ? pick(choices.filter(beat => beat !== commonBeat), markDraw) : null;
  const [beatA, beatB] = spec.twoMarks ? [commonBeat, secondBeat].sort((a, b) => a - b) : [commonBeat, null];
  // The mark each suspect would lie about. It is fixed per suspect, so the same
  // dossiers still admit every culprit when the proof flips that mark's room.
  const lieMark = ids.map(() => spec.twoMarks ? Number(markDraw() >= .5) : 0);

  // Draw each observed room independently of the culprit. Each suspect has
  // two possible alibi rooms. Flipping one fair room bit changes a truthful
  // statement into a lie without changing the distribution of the dossiers.
  const statements = ids.map(id => {
    const group = groups.indexOf(id) % 2 * 2;
    const pair = tutorial ? otherRooms : otherRooms.slice(group, group + 2);
    const flip = Number(flipRooms.includes(id));
    const bit = (tutorial ? groups.indexOf(id) % 2 : Number(draw() >= .5)) ^ (lieMark[id] === 0 ? flip : 0);
    const marks = [{ beat: spec.staggered ? beats[id] : spec.blackout || tutorial ? firstClaim : beatA, bit }];
    if (spec.twoMarks) marks.push({ beat: beatB, bit: Number(markDraw() >= .5) ^ (lieMark[id] === 1 ? flip : 0) });
    return { pair, marks };
  });
  // A separate stream prevents changes in the replay generator or evidence
  // choices from advancing the draw that selects the culprit. Mask and carrier
  // cases pick the liar after the tape exists.
  const culpritDraw = random((seed >>> 0) ^ Math.imul(level, 0x27d4eb2d) ^ 0x94d049bb);
  const maskRule = spec.masks && spec.tutorial !== 'masks' && !hard;
  const late = maskRule || spec.carrier;
  let culprit = culpritOverride ?? (late ? null : pick(ids, culpritDraw));
  const order = shuffle(ids, draw);
  const exchanged = spec.masks ? order.slice(0, 2) : [];
  const masks = Array(spec.count).fill(null);
  if (spec.masks) {
    const shapes = shuffle(range(8), draw);
    const wearers = hard ? order : order.slice(0, spec.staggered ? 4 : 2);
    for (const [index, id] of wearers.entries()) masks[id] = shapes[index];
  }
  const maskKinds = exchanged.map(id => masks[id]);
  const frames = [];
  let carrier = null;
  let trail = null;

  for (let beat = 0; beat < spec.beats; beat++) {
    const positions = Array(spec.count).fill(null);
    const slots = Array(spec.count).fill(null);
    for (const id of ids) {
      const { pair, marks } = statements[id];
      for (const { beat: statementBeat, bit } of marks) {
        if (statementBeat === beat) positions[id] = tutorial && id === culprit ? crimeRoom : pair[bit];
      }
    }
    if (spec.masks && (beat === 3 || beat === exchangeBeat)) {
      for (const id of ids) ({ room: positions[id], slot: slots[id] } = frames[beat - 1][id]);
    }
    if (spec.masks && beat === 4) {
      const meeting = pick(otherRooms, draw);
      for (const id of exchanged) positions[id] = meeting;
    }
    const occupancy = rooms.map(room => positions.filter(position => position === room).length);
    for (const id of ids) {
      if (positions[id] !== null) continue;
      const open = rooms.filter(room => occupancy[room] < 3);
      const previous = frames.at(-1)?.[id].room;
      const away = open.filter(room => room !== previous);
      const room = pick(away.length && (beat === 2 || draw() < .7) ? away : open, draw);
      positions[id] = room;
      occupancy[room]++;
    }
    if (spec.carrier && beat === carryBeat - 1) {
      // The carrier is handed the item at the next mark by someone who stands
      // with them now. Choose the busiest room from the tape alone and fill it
      // to four, so the trail leaves three suspects and still names nobody.
      const counts = rooms.map(room => positions.filter(position => position === room).length);
      const most = Math.max(...counts);
      const room = pick(rooms.filter(candidate => counts[candidate] === most), trailDraw);
      for (let n = most; n < 4; n++) positions[pick(ids.filter(id => positions[id] !== room), trailDraw)] = room;
      carrier = pick(ids.filter(id => positions[id] === room), trailDraw);
      trail = { beat, room };
    }
    frames.push(positions.map((room, id) => {
      if (slots[id] === null) {
        const used = slots.filter((_, other) => positions[other] === room);
        slots[id] = range(4).find(slot => !used.includes(slot));
      }
      const partner = exchanged.includes(id) ? exchanged[1 - exchanged.indexOf(id)] : id;
      const mask = spec.masks && beat >= 3 ? masks[beat >= exchangeBeat ? partner : id] : null;
      return { room, mask, slot: slots[id] };
    }));
  }

  const lie = id => {
    const { pair, marks } = statements[id];
    return { ...marks[lieMark[id]], room: pair[marks[lieMark[id]].bit ^ 1] };
  };
  // A suspect whose false room holds another mask at the lie mark needs the
  // mask tracked to be caught.
  const covered = id => {
    const { beat, room } = lie(id);
    return beat !== blackoutBeat && frames[beat].some((actor, other) => other !== id && actor.room === room && actor.mask !== null);
  };
  if (culprit === null) {
    // Carrier cases: the giver stood with the carrier just before the hand-off.
    let pool = spec.carrier ? ids.filter(id => id !== carrier && frames[trail.beat][id].room === trail.room) : ids;
    if (maskRule) {
      // Half the cases hide the liar under a mask and half do not, so neither
      // group of suspects can be skipped. A masked liar prefers a false room
      // that holds another mask.
      const masked = culpritDraw() < .5;
      const side = pool.filter(id => (masks[id] !== null) === masked);
      if (side.length) pool = side;
      if (masked && pool.some(covered)) pool = pool.filter(covered);
    }
    culprit = pick(pool, culpritDraw);
  }
  const cast = statements.map(({ pair, marks }, id) => {
    const [claim, claim2] = marks.map(({ beat, bit }, index) => ({
      beat, room: pair[bit ^ Number(!tutorial && id === culprit && index === lieMark[id])],
    }));
    return { id, species: species[id], sound: signatures[id], claim, ...(claim2 ? { claim2 } : {}) };
  });

  // The closed shutter is the one private mark. Establish the reveal there
  // after scheduling the public tape, so every suspect has identical cover.
  if (shutterBeat !== null) {
    const hidden = frames[shutterBeat];
    const occupied = hidden.filter((actor, id) => id !== culprit && actor.room === crimeRoom).map(actor => actor.slot);
    hidden[culprit] = { room: crimeRoom, mask: null, slot: range(4).find(slot => !occupied.includes(slot)) };
  }

  return { spec, level, seed, cast, culprit, crime, crimeRoom, incident, shutterBeat, blackoutBeat,
    carryBeat, carrier, trail, exchangeBeat, maskKinds, frames, beatCount: spec.beats };
}

// After a lost campaign case the loss card shows the liar, so Retry deals a
// fresh draw of the same case: same rules and size, another seed. Variant 0 is
// the case itself. Variants 1..RETRY_VARIANTS repeat in a cycle, and each one's
// liar differs in id and portrait from the variant before it (variant 1 also
// from the last, where the cycle wraps) and from the original.
export const RETRY_VARIANTS = 8;
const variantSeeds = new Map();
const liarOf = c => [c.culprit, c.cast[c.culprit].species];
export function caseVariant(level, variant = 0, seed = campaignSeed) {
  if (!variant) return createCase({ seed, level });
  const key = `${seed}/${level}`;
  if (!variantSeeds.has(key)) {
    const original = liarOf(createCase({ seed, level }));
    const seeds = [];
    const liars = [];
    for (let k = 1; seeds.length < RETRY_VARIANTS; k++) {
      const candidate = (seed ^ Math.imul(k, 0x632be5ab)) >>> 0;
      if (candidate === seed) continue;
      const liar = liarOf(createCase({ seed: candidate, level }));
      const avoid = [original, liars.at(-1), seeds.length === RETRY_VARIANTS - 1 ? liars[0] : null].filter(Boolean);
      if (avoid.some(([id, species]) => id === liar[0] || species === liar[1])) continue;
      seeds.push(candidate);
      liars.push(liar);
    }
    variantSeeds.set(key, seeds);
  }
  return createCase({ seed: variantSeeds.get(key)[(variant - 1) % RETRY_VARIANTS], level });
}

// Every clock mark a suspect's alibi names: one, or two in a two-mark case.
export const claims = person => person.claim2 ? [person.claim, person.claim2] : [person.claim];

export function dossiers(caseData) {
  return caseData.cast.map(({ id, species, sound, claim, claim2 }) => ({
    id, species, sound, claim: { ...claim }, ...(claim2 ? { claim2: { ...claim2 } } : {}),
  }));
}

export function observe(c, beat) {
  const blackout = beat === c.blackoutBeat;
  const shutter = beat === c.shutterBeat;
  const frame = c.frames[beat];
  const actors = blackout || shutter ? [] : frame.map(({ room, slot, mask }, id) => ({
    room, slot, portrait: mask === null ? id : null, mask,
    carry: beat === c.carryBeat && id === c.carrier,
  }));
  const spatial = (a, b) => a.room - b.room || a.slot - b.slot;
  // A floor case hears each sound on a floor, not in a room.
  const floors = blackout && c.spec.floors;
  const sounds = blackout && !floors ? frame.map(({ room, slot }, id) => ({
    room, slot, sound: c.cast[id].sound,
  })).sort(spatial) : [];
  const heard = floors ? frame.map(({ room }, id) => ({
    floor: floorOf(c.spec.rooms, room), sound: c.cast[id].sound,
  })).sort((a, b) => a.floor - b.floor || a.sound - b.sound) : [];
  return { beat, actors: actors.sort(spatial), sounds, heard, blackout, shutter,
    exchange: beat === c.exchangeBeat ? [...c.maskKinds] : null,
    incident: beat >= c.incident, evidence: beat > c.incident || (beat === c.incident && !shutter)
      ? [{ room: c.crimeRoom, kind: EVIDENCE[c.crime] }]
      : [],
  };
}

// The guided practice case: three suspects, one mark to compare, nothing hidden.
// It is fixed and is not a campaign level, so no save refers to it. The cake is
// in room 0. Suspect 1 lies: it says room 2 and the replay shows room 0.
export function practiceCase() {
  const at = [[1, 2, 1], [1, 2, 1], [1, 0, 2], [1, 2, 2], [2, 1, 2]];
  const incident = 2;
  return {
    spec: { chapter: 1, site: 0, count: 3, beats: 5, crime: 0, rooms: 3, tutorial: 'practice' },
    practice: true, level: 1, seed: 0, culprit: 1, crime: 0, crimeRoom: 0, incident,
    cast: [['fox', 1], ['rabbit', 2], ['bear', 2]].map(([species, room], id) => ({
      id, species, sound: id, claim: { beat: incident, room },
    })),
    shutterBeat: null, blackoutBeat: null, carryBeat: null, carrier: null, trail: null, exchangeBeat: null, maskKinds: [],
    frames: at.map(row => row.map((room, id) => ({ room, mask: null, slot: id }))),
    beatCount: 5,
  };
}

export const EVIDENCE = ['crumbs', 'splash', 'feather', 'crumbs', 'feather', 'petals', 'honey', 'prints', 'leaves'];

export const freshRun = () => ({ stars: 3, rejected: [], outcome: null });

export function accuse(c, run, suspect) {
  if (run.outcome || !Number.isInteger(suspect) || !c.cast[suspect] || run.rejected.includes(suspect)) return run;
  if (suspect === c.culprit) return { ...run, outcome: 'solved' };
  const stars = run.stars - 1;
  return { stars, rejected: [...run.rejected, suspect], outcome: stars ? null : 'wrong' };
}

export const dayKey = (now = new Date()) => now.toISOString().slice(0, 10);
const dayNumber = day => Math.floor(Date.parse(day + 'T00:00:00Z') / 86400000);
export const offsetDay = (day, delta) => dayKey(new Date((dayNumber(day) + delta) * 86400000));
const mod = (n, divisor) => ((n % divisor) + divisor) % divisor;

export function dailyCase(day, hard = false) {
  const date = dayNumber(day);
  const seed = Math.imul(date, 0x9e3779b1) >>> 0;
  const level = hard ? 29 + mod(date, 8) : 16 + mod(date, 6);
  return createCase({ seed, level, hard });
}

export function dailyWin(last, day, streak) {
  if (last && day <= last) return { last, streak };
  const next = last && dayNumber(day) - dayNumber(last) === 1 ? streak + 1 : 1;
  return { last: day, streak: next };
}

// Training aids the renderer may draw, given who is playing. bots.mjs reads the
// same table, so a strategy that relies on an aid stops where the aid stops.
// `progress` is the player's next unsolved campaign case.
export function aids(c, { daily = false, hard = false, progress = 1 } = {}) {
  const fresh = daily && !hard;
  const lesson = daily ? null : c.spec.tutorial;
  return {
    // The claimed-room outline teaches the comparison in chapter I. The outline
    // lesson shows it for the first comparison only, shrinking onto the sign.
    outline: daily ? fresh && progress <= OUTLINE_LESSON && 'full'
      : lesson === 'outline' ? 'lesson' : c.spec.chapter === 1 && 'full',
    circle: daily ? fresh && progress <= OUTLINE_LESSON : c.spec.chapter === 1,
    // 'all': head tags where masks go on and on the exchange (the lesson, and a
    // new player's Daily). 'on': tags only where masks go on. Nobody moves on
    // that mark, so the tags save bookkeeping; the exchange stays a puzzle.
    maskTags: !c.spec.masks ? false
      : (daily ? fresh && progress < 15 : lesson === 'masks') ? 'all' : 'on',
    soundBracket: lesson === 'blackout' || lesson === 'floors',
    trail: daily ? hard && progress <= CARRIER_LESSON : lesson === 'carrier',
  };
}

// ---- The solver (2026-11-29). It reads only what the player can see: the
// replay frames, the lineup and the alibis. Each mark it rebuilds who stood
// where: a portrait names itself, a sound names its owner, a mask keeps the
// identity of whoever sat in that seat a mark earlier, and an exchange swaps
// two masks' owners. It returns the suspects whose alibi the replay
// contradicts, and `open` lists alibis it could not check. A fair case has
// exactly one liar and nothing open. bots.mjs proves the same thing with
// assertions; this copy never throws, so the game can check a generated case.
export function solve(c) {
  const cards = dossiers(c);
  const voices = new Map(cards.map(card => [card.sound, card.id]));
  const identities = new Map();
  const at = [];
  let previous = new Map();
  for (let beat = 0; beat < c.beatCount; beat++) {
    const frame = observe(c, beat);
    const here = new Map();
    const seats = new Map();
    if (frame.exchange) {
      const [left, right] = frame.exchange;
      const owner = identities.get(left);
      identities.set(left, identities.get(right));
      identities.set(right, owner);
    }
    for (const actor of frame.blackout ? frame.sounds : frame.actors) {
      const seat = `${actor.room}/${actor.slot}`;
      if (actor.mask != null && !identities.has(actor.mask) && previous.has(seat)) identities.set(actor.mask, previous.get(seat));
      const id = frame.blackout ? voices.get(actor.sound) : actor.portrait ?? identities.get(actor.mask);
      if (id == null) continue;
      here.set(id, actor.room);
      seats.set(seat, id);
    }
    for (const { floor, sound } of frame.heard ?? []) here.set(voices.get(sound), { floor });
    at.push(here);
    previous = seats;
  }
  const liars = [];
  const open = [];
  for (const card of cards) {
    let lied = false;
    for (const claim of claims(card)) {
      const seen = at[claim.beat].get(card.id);
      if (seen === undefined) { open.push(card.id); continue; }
      if (typeof seen === 'object' ? floorOf(c.spec.rooms, claim.room) !== seen.floor : seen !== claim.room) lied = true;
    }
    if (lied) liars.push(card.id);
  }
  return { liars, open };
}
export const fair = c => { const { liars, open } = solve(c); return liars.length === 1 && liars[0] === c.culprit && !open.length; };

// ---- The night shift (2026-11-29): generated cases, one after another, on
// one difficulty gradient (kit/curve.js). Progress is the number of cases the
// shift has solved. Each scalar starts easy and nears a limit it never passes
// (the promise, in suspects, clock marks and rooms). A new kind of
// contradiction joins every few cases; once all have joined, more of them mix
// into each case. Three lives: a wrong accusation costs one, and four clean
// solves in a row give one back. Every case is checked by solve() before it is
// dealt, so each has exactly one answer.
export const SHIFT_LIVES = 3;
export const SHIFT_REFILL = 4;
export const SHIFT = gradient({ half: 5 }, {
  count: { start: 5, limit: 8, hard: [5, 8] },
  beats: { start: 7, limit: 12, rate: .9, hard: [7, 12] },
  rooms: { start: 5, limit: 6, rate: .8, hard: [5, 6] },
  mix: { start: .25, limit: .85, hard: [0, .85] },
});
// The kinds of contradiction, in the order they join, and the case that brings each.
export const SHIFT_KINDS = [
  ['staggered', 2], ['twoMarks', 4], ['masks', 6], ['blackout', 9], ['floors', 12], ['carrier', 15],
];
const SHIFT_LESSONS = { masks: 'masks', blackout: 'blackout', floors: 'floors', carrier: 'carrier' };
const crimesAt = site => CRIME_ROOM.map((_, crime) => crime).filter(crime => [[0, 1, 2], [3, 6], [4, 7], [5, 8]][site].includes(crime));
// `times: 'spread'` (a Stakeout setting, 2026-12-22): every suspect is asked about a time of their own. The
// default path draws and returns exactly what it did before.
export function shiftSpec(n, seed, { pace = 1, times = 'dealt' } = {}) {
  const g = SHIFT.at(n, { pace });
  const draw = random((seed >>> 0) ^ Math.imul(n + 1, 0x2c1b3c6d));
  const open = SHIFT_KINDS.filter(([, from]) => n * pace >= from).map(([kind]) => kind);
  const fresh = SHIFT_KINDS.find(([, from]) => Math.floor(n * pace) === from || (n * pace >= from && (n - 1) * pace < from))?.[0];
  const on = new Set(open.filter(kind => kind === fresh || draw() < g.mix));
  if (on.has('floors')) on.add('blackout');
  // Two marks do not mix with a staggered clock or the dark; the newest kind wins.
  if (on.has('twoMarks') && (on.has('staggered') || on.has('blackout'))) {
    if (fresh === 'twoMarks') { on.delete('staggered'); on.delete('blackout'); on.delete('floors'); } else on.delete('twoMarks');
  }
  const site = n % PLACES.length;
  const crimes = crimesAt(site);
  // Masks and the dark need marks before the claims start, two marks need two to choose from.
  const need = on.has('masks') || on.has('blackout') ? 9 : 7;
  const spec = {
    chapter: 6, site, crime: crimes[Math.floor(draw() * crimes.length)],
    count: Math.round(g.count), beats: Math.max(need, Math.round(g.beats)), rooms: Math.round(g.rooms),
    staggered: on.has('staggered'), twoMarks: on.has('twoMarks'), masks: on.has('masks'),
    blackout: on.has('blackout'), floors: on.has('floors'), carrier: on.has('carrier'),
    // The case that brings a kind teaches it the way the campaign's lesson does
    // (the same aids), for a player who has not reached that chapter yet.
    ...(fresh ? { fresh } : {}), ...(SHIFT_LESSONS[fresh] && on.has(fresh) ? { tutorial: SHIFT_LESSONS[fresh] } : {}),
  };
  return times === 'spread' ? { ...spec, staggered: true, twoMarks: false } : spec;
}
// Does catching this liar need a mask followed? The liar wears a mask at the mark they lie about, and the room
// they name holds another mask then, so "nobody with my face is there" does not settle it.
export function maskFollowed(c) {
  const lie = claims(c.cast[c.culprit]).find(mark => c.frames[mark.beat][c.culprit].room !== mark.room);
  if (!lie || lie.beat === c.blackoutBeat) return false;
  const frame = c.frames[lie.beat];
  return frame[c.culprit].mask !== null && frame.some((actor, id) => id !== c.culprit && actor.room === lie.room && actor.mask !== null);
}
// The tracks clue (a Stakeout setting): the room where the thief stands at the first mark after the shutter,
// when at least two suspects stand there (alone, the tracks would name the thief). Read from the dealt case; it
// draws nothing, so no case changes. `pool` is who the camera shows in that room then.
export function tracksClue(c) {
  if (c.shutterBeat === null || c.shutterBeat + 1 >= c.beatCount) return null;
  const beat = c.shutterBeat + 1;
  if (beat === c.blackoutBeat || c.frames[beat].some(actor => actor.mask !== null)) return null;
  const room = c.frames[beat][c.culprit].room;
  const pool = c.frames[beat].flatMap((actor, id) => actor.room === room ? [id] : []);
  return pool.length >= 2 ? { beat, room, pool } : null;
}
// The n-th case of a shift. Draws that fail the solver are replaced by the next salt.
// `masks: 'followed'` (a Stakeout setting, 2026-12-22) keeps drawing until the liar's mask must be followed
// (maskFollowed); a case whose alibis all sit on the dark mark can never need that, so its times are spread
// first. If no draw of the 64 needs it, the first fair draw is dealt. The default path is as before.
export function shiftCase(n, seed, opts = {}) {
  let spec = shiftSpec(n, seed, opts);
  const followed = opts.masks === 'followed' && spec.masks;
  if (followed && spec.blackout && !spec.staggered) spec = { ...spec, staggered: true, twoMarks: false };
  let first = null;
  for (let k = 0; k < 64; k++) {
    const c = createCase({ seed: (seed ^ Math.imul(k + 1, 0x7feb352d)) >>> 0, level: 100 + n, spec });
    if (!fair(c)) continue;
    const dealt = { ...c, shift: n, salt: k };
    if (!followed || maskFollowed(c)) return dealt;
    first ??= dealt;
  }
  if (first) return first;
  throw new Error(`shift case ${n} has no fair draw`);
}
// A shift step: a solved case moves on and may refill a life; a miss costs one.
// `missed`: this case already cost a lamp, so its solve is not a clean one.
export function shiftStep(state, solved, missed = false) {
  if (solved) {
    const clean = missed ? 0 : state.clean + 1;
    const refill = clean > 0 && clean % SHIFT_REFILL === 0 && state.lives < SHIFT_LIVES;
    return { ...state, n: state.n + 1, clean, lives: state.lives + Number(refill) };
  }
  return { ...state, lives: state.lives - 1, clean: 0 };
}

// ---- The campaign's star rules (2026-11-29). A wrong accusation costs a star
// and a lost case costs more: the first solve after a loss scores one star. A
// chapter opens the next only with two and a half stars a case on average (18
// of 21 in a chapter of seven), so guessing through a chapter stops at its end; replaying a case for stars deals a fresh
// draw of it, so a remembered answer does not help.
export const chapterCases = n => CASES.flatMap((spec, i) => spec.chapter === n ? [i + 1] : []);
export const chapterNeed = n => Math.ceil(2.5 * chapterCases(n).length);
export const chapterStars = (stars, n) => chapterCases(n).reduce((sum, level) => sum + (stars[level] ?? 0), 0);
// The stars a solve scores: the run's stars, or one when the case was lost and is not yet solved.
export const solveStars = (runStars, { lost = false, solvedBefore = false } = {}) => lost && !solvedBefore ? Math.min(1, runStars) : runStars;
// May the campaign move from `level` to the next case? Only a chapter's last case is gated.
export function opens(level, stars) {
  const spec = CASES[level - 1];
  const next = CASES[level];
  if (!spec || !next) return false;
  return next.chapter === spec.chapter || chapterStars(stars, spec.chapter) >= chapterNeed(spec.chapter);
}

// One solved campaign case, applied to a profile { level, stars, retries } in
// place; game.js and the bots both use it. Returns the stars the solve scored.
// `rules` exists for the bots' mutation check: { cap: false, gate: false } is
// the economy before 2026-11-29, under which guessing cleared the campaign.
export function recordSolve(profile, level, variant, runStars, rules = {}) {
  const { cap = true, gate = true } = rules;
  const solvedBefore = Boolean(profile.stars[level]);
  const stars = cap ? solveStars(runStars, { lost: (profile.retries[level] ?? 0) > 0, solvedBefore }) : runStars;
  profile.stars[level] = Math.max(profile.stars[level] ?? 0, stars);
  if (cap && stars < 3) profile.retries[level] = Math.max(profile.retries[level] ?? 0, variant) + 1;
  const at = profile.level;
  if (profile.stars[at] && at < CASES.length && (!gate || opens(at, profile.stars))) profile.level = at + 1;
  return stars;
}
// One lost campaign case: the next run deals a fresh variant.
export function recordLoss(profile, level, variant) {
  profile.retries[level] = Math.max(profile.retries[level] ?? 0, variant) + 1;
}

// Ranks from the campaign's stars and the best shift. Each rank needs about
// half again what the last needed (people judge steps by ratio).
export const RANKS = [0, 12, 30, 55, 90, 140, 200];
export const rankPoints = (stars, shiftBest = 0) => Object.values(stars).reduce((a, b) => a + b, 0) + 3 * shiftBest;
export const rankOf = points => RANKS.reduce((rank, need, i) => points >= need ? i : rank, 0);
