// Beds past the tenth. Beds 1 to 10 are fixed in sim.js (BEDS) and never change. Everything after them is made here
// from a seed: the far beds (bed 11, 12, 13 ... without end) and the day's bed (one for each UTC day, the same on
// every phone). Each is a descriptor that sim.js create() takes as `bed`: one of the ten beds' kinds with its own
// numbers, sometimes with wind.
//
// FROZEN once shipped (AGENTS.md, "Consistency for players"): the same n and the same day must always give the same
// bed. To change how beds are made, keep these functions for earlier days and add the new rule behind a dated switch
// at least two days ahead; bots.mjs pins far beds 11 and 27, the day 2026-12-24, and one hash over far beds 11 to 210 and 400 days, and plays them.
// Pure: bots and checks load it in Node.
import { fnv1a, mulberry32 } from '../../kit/seed.js';

export const FAR_FROM = 11;
// The last far bed. A stored number past it (a broken or edited save) is read as this one.
export const FAR_MAX = 100000;
export const KINDS = ['pile', 'seed', 'lamp', 'layers', 'sieve', 'hand', 'stop', 'hopper'];
const WINDY = new Set(['pile', 'seed', 'layers', 'hand', 'sieve']);
const pick = (r, a, b) => a + Math.floor(r() * (b - a + 1));

// tier: 0 the gentlest, nearing 1 the hardest. `words` names the texts the page shows (goalN, actN, doneN).
function shape(kind, r, tier) {
  if (kind === 'lamp') {
    const peak = Math.round(9 + 13 * tier + 3 * r());
    return { kind: 'lamp', x: pick(r, 40, 80), y: pick(r, 104, 118), peak, words: peak > 16 ? 5 : 1 };
  }
  if (kind === 'hopper') return { kind: 'lamp', x: 60, y: pick(r, 118, 124), peak: pick(r, 8, 11), hopper: true, gateX: r() < 0.5 ? 28 : 92, words: 10 };
  if (kind === 'seed') {
    const min = pick(r, 5, 9), room = Math.round(7 - 3 * tier);
    return { kind: 'seed', seedX: r() < 0.5 ? pick(r, 76, 96) : pick(r, 24, 44), min, max: min + room, words: 2 };
  }
  if (kind === 'pile') return { kind: 'pile', x: pick(r, 46, 74), base: 122, markY: 108 - Math.round(5 * tier + r()), words: 7 };
  if (kind === 'layers') { const flip = r() < 0.5; return { kind: 'layers', flip, words: flip ? 'Flip' : 8 }; }
  if (kind === 'sieve') return { kind: 'sieve', fineShare: +(0.32 + 0.28 * r()).toFixed(2), target: 100 + 20 * Math.round(4 * tier * r()), words: 4 };
  if (kind === 'hand') return { kind: 'glass', neckX: 60, throat: 2, bowlDx: 0, top: 113, lineY: 137 - Math.round(4 * tier + r()), rim: 44, byHand: true, words: 9 };
  return { kind: 'glass', neckX: 60, throat: 3, bowlDx: 0, top: 103, lineY: 140, topLine: 129 + Math.round(3 * tier * r()), gateX: 60, stop: true, words: 3 };
}
function blow(bed, kind, r, tier, chance) {
  if (WINDY.has(kind) && r() < chance) { bed.wind = r() < 0.5 ? -1 : 1; bed.windEvery = tier > 0.5 && r() < 0.5 ? 2 : 3; }
  return bed;
}
// The order of kinds in a round of far beds. Round 0 is KINDS as written; a later round is shuffled by its own seed.
// A round never opens with the kind that closed the one before: when its shuffle would, its first two kinds change
// places. A round's last kind is therefore always its shuffle's last, so only two shuffles are made, however far the
// round is.
function shuffled(round) {
  if (round <= 0) return KINDS;
  const r = mulberry32(fnv1a('night-sand:far-round:1:' + round)), order = [...KINDS];
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  return order;
}
function orderOf(round) {
  const order = shuffled(round);
  if (round <= 0 || order[0] !== shuffled(round - 1).at(-1)) return order;
  return [order[1], order[0], ...order.slice(2)];
}

// Far bed n (11 and up). Eight beds make a round with each kind once; the first round keeps the order of KINDS and
// its first two beds are calm. The numbers harden along the kit's gradient shape and never pass their limits.
export function farBed(n) {
  n = Math.min(FAR_MAX, Math.max(FAR_FROM, Math.floor(n) || FAR_FROM));
  const k = n - FAR_FROM, round = Math.floor(k / KINDS.length);
  const kind = orderOf(round)[k % KINDS.length];
  const id = 'far:' + n, r = mulberry32(fnv1a('night-sand:1:' + id));
  // k / (k + 12) is the kit's gradient toward(0, 1, grade(k, 12)) written without exp and log, which can differ in
  // the last bit between browsers; kept to two decimals so every engine makes the same bed.
  const tier = Math.round(100 * k / (k + 12)) / 100;
  return { ...blow(shape(kind, r, tier), kind, r, tier, k < 2 ? 0 : 0.6), id, far: n, level: n, seed: fnv1a(id) || 1 };
}

// The bed of a UTC day ('YYYY-MM-DD'). Two days in a row are never the same kind.
export function dailyBed(day) {
  const dn = Math.floor(Date.parse(day + 'T00:00:00Z') / 864e5);
  if (!Number.isFinite(dn)) throw new RangeError('dailyBed: not a day: ' + day);
  // Within a block of eight days 3n mod 8 visits every kind once. Where a new block would open with the kind that
  // closed the last one, that day takes the kind four places on.
  const raw = n => (((3 * n + fnv1a('night-sand:day-round:1:' + Math.floor(n / 8)) % 8) % 8) + 8) % 8;
  const kind = KINDS[raw(dn) === raw(dn - 1) ? (raw(dn) + 4) % 8 : raw(dn)];
  const id = 'daily:' + day, r = mulberry32(fnv1a('night-sand:1:' + id));
  const tier = Math.round(100 * (0.25 + 0.5 * r())) / 100;
  return { ...blow(shape(kind, r, tier), kind, r, tier, 0.5), id, daily: day, level: 100, seed: fnv1a(id) || 1 };
}
