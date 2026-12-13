// One tick is 1/60 second. All positions are fractions of the playing surface.
import { grade, toward } from '../../../kit/curve.js';
import { mulberry32 } from '../../../kit/seed.js';
import { airFrom, summary } from '../../take.js';

export const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
export const round = (x) => Math.round(x * 10000) / 10000 || 0;
const bound = (x, lo, hi, fallback) => round(clamp(Number.isFinite(x) ? x : fallback, lo, hi));
const eight = (fn) => Array.from({ length: 8 }, (_, i) => fn(i));
function read(t, id) {
  if (!t || (t.job && t.job !== id)) return {};
  try {
    return t.v === undefined ? t : summary(t);
  } catch {
    return {};
  }
}

export function sources(inherit, prior = {}) {
  const moon = read(inherit?.moon, 'moon');
  const call = read(inherit?.call, 'call');
  const street = read(inherit?.street, 'street');
  return {
    knocks: inherit?.moon ? airFrom(moon).offsets : (prior.knocks ?? [0, 0, 0, 0]),
    lead: bound(call.lead, 0, 120, prior.lead ?? 64),
    arrival: bound(street.arrival, -36, 36, prior.arrival ?? 0),
    corner: bound(street.corner, -36, 36, prior.corner ?? 0),
    spread: bound(street.spread, 0, 36, prior.spread ?? 0),
  };
}

// The first two taps set the spacing. The third carries the hand's
// impact offset from the Moon recording, stripped of its 26 ticks of fall.
export function voices(a) {
  const [one, two, three, impact] = a.knocks;
  const gap = clamp(17 + two - one, 10, 28);
  const echoes = [0, gap, gap + clamp(20 + three - two + impact, 10, 38)];
  const stagger = [-1, 0.7, -0.4, 0.9, 0.3, -0.8, 1, -0.2];
  const delays = eight((i) => {
    const corner = [2, 3, 4, 7].includes(i);
    const seen = (corner ? a.corner : a.arrival) + a.spread * stagger[i];
    const distance = [14, 42, 26, 56, 35, 19, 49, 30][i];
    return clamp(Math.round(distance + seen * 0.55 + (64 - a.lead) * (0.18 + 0.04 * i) + impact / 2), 7, 78);
  });
  return { delays, echoes };
}

export function sets(seed = 12, n = 1, venue = 'kitchen') {
  const tier = n < 7 ? 0 : n < 25 ? 1 : 2;
  return {
    seed,
    n,
    venue,
    motion: ['fall', 'swing', 'weave'][tier],
    crossing: ['rows', 'diagonals', 'switchbacks'][tier],
    cue: ['even', 'long-short', 'offbeat'][tier],
    songs: 6,
    interval: Math.round(toward(207, 173, grade(n - 1, 14))),
  };
}
const phrases = [
  [0, 1, 2, 3, 7, 6, 5, 4],
  [1, 4, 6, 3, 0, 5, 2, 7],
  [3, 6, 1, 4, 7, 2, 5, 0],
  [5, 3, 4, 2, 7, 1, 6, 0],
];
export const seat = (id) => ({ id, x: round(0.14 + (id % 4) * 0.24), y: id < 4 ? 0.574 : 0.817 });
export const stroke = 0.21;
export const half = 0.102;
export const bigSpeed = 0.78;
export function music({ mode, seed, set, pace, air }) {
  const prod = mode === 'production',
    trick = mode === 'trick';
  const count = prod ? 8 * set.songs : trick ? 3 : mode === 'learn' ? 2 : set.short ? 24 : 32;
  const rng = mulberry32(seed ^ Math.imul(set.n, 7919));
  const room = pace === 'gentler' ? 4 / 3 : 1;
  const { delays, echoes } = voices(air);
  const calls = [];
  const swing = [0, 0.14, -0.15, 0.08, -0.12, 0.2, -0.19, 0.04];
  for (let i = 0; i < count; i++) {
    const song = Math.floor(i / 8),
      j = i % 8;
    let id = phrases[song % 4][j];
    if (prod || set.crossing !== 'rows') {
      const order = {
        rows: [0, 1, 2, 3, 4, 5, 6, 7],
        diagonals: [1, 6, 0, 7, 2, 5, 3, 4],
        switchbacks: [3, 4, 2, 1, 7, 0, 6, 5],
      }[set.crossing];
      // Mirror both axes between songs, preserving all eight sections.
      id = order[j] ^ ((seed + song) % 2 ? 3 : 0) ^ (song % 3 === 1 ? 4 : 0);
    }
    if (mode === 'learn') id = [1, 7][i];
    if (trick) id = [0, 7, 2][i];
    const pulse =
      set.cue === 'even'
        ? 0
        : set.cue === 'long-short'
          ? j % 2
            ? -19
            : 19
          : [-32, 15, -9, 28, -23, -14, 18, 0][j];
    const change = swing[(i + song) % 8];
    const base = prod
      ? set.interval * (1 + change * (0.28 + song * 0.1))
      : trick
        ? 155 + [0, 18, -16][i]
        : [189, 214, 169, 202][song] * (1 + (change * (song + 0.3)) / 3);
    const venue = set.venue === 'square' ? 9 : set.venue === 'loft' ? -7 : 0;
    const length = Math.round(base + pulse + (rng() - 0.5) * 10 + venue);
    const travel = Math.round(24.9 + 3.3 * Math.cos(i * 2.4 + song));
    const width = Math.round((trick ? 22 : toward(56.4, 39.6, grade(song))) * room);
    calls.push({
      ...seat(id),
      depth:set.varied?[.21,.30,.15,.27][(song+j)%4]:stroke,
      i,
      song,
      delay: delays[id],
      width,
      travel,
      length,
      limit: (trick ? 18 : 29.4) * room,
      centre: 1.8 * room,
      bend: set.motion === 'fall' ? 0 : set.motion === 'swing' ? 1 : 2,
    });
  }
  return { calls, echoes, delays };
}

export function cue(f, prev, start) {
  const span = prev?.speed ? clamp(1 + 0.26 * (0.62 - prev.speed), 0.82, 1.18) : 1;
  const beat = (prev?.beat ?? start) + Math.round(f.length * span);
  const at = Math.max(start + 126, beat - f.delay, (prev?.at ?? start) + 126);
  return { ...f, start, at, beat: at + f.delay };
}

// The diamond comes 350 ms before Sweep. The last leg is always vertical.
export function guide(g) {
  const f = g.f;
  if (!f || g.phase === 'end' || g.bank || g.phase === 'reply') return null;
  const practice = g.phase === 'learn' || g.phase === 'reminder';
  const span = practice ? 93 : f.at - f.start;
  const left = practice ? 93 - (g.practice % 135) : f.at - g.t;
  const top = 0.112,
    y = f.y - f.depth;
  const diamond = y - ((y - top) * 21) / (span - f.travel);
  const approach = clamp(1 - (left - f.travel - 21) / (span - f.travel - 21));
  const offset = (u) => (f.x < 0.5 ? 1 : -1) * 0.087 * Math.sin(Math.PI * f.bend * u);
  const light =
    left > f.travel
      ? y - (y - top) * clamp((left - f.travel) / (span - f.travel))
      : y + f.depth * clamp(1 - left / f.travel);
  return {
    x: f.x,
    y,
    end: f.y,
    diamond,
    top,
    light,
    lightX: f.x + offset(approach),
    sweep: left <= f.travel,
    bend: f.bend,
    next: g.next,
  };
}

// Manhattan distance in the two rows. Each new voice recruits the
// adjoining seats on the next beat of the wave. Both the drawing and
// collisions use these same onset and end ticks, including the last echo.
export function front(f, time, big, music, production) {
  const { delays, echoes } = music;
  const sections = [];
  for (let id = 0; id < 8; id++) {
    const d = Math.abs((id % 4) - (f.id % 4)) + Number(id < 4 !== f.id < 4);
    if (production && !big && d > 1) continue;
    const hop = production ? 36 : 17;
    const at = time + f.delay + d * hop + Math.round((delays[id] - f.delay) * 0.17);
    sections.push({ id, d, at, end: at + echoes[2] + (production ? 39 : 15) });
  }
  return sections;
}
export function collision(a, b) {
  let first = null;
  for (const p of a) {
    const q = b.find((v) => v.id === p.id);
    if (!q || p.at >= q.end || q.at >= p.end) continue;
    const tick = Math.max(p.at, q.at);
    if (!first || tick < first.tick) first = { id: p.id, tick };
  }
  return first;
}
