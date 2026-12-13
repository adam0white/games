import { grade, toward } from '../../../kit/curve.js';
import { mulberry32 } from '../../../kit/seed.js';
import { summary, releaseFrom, airFrom } from '../../take.js';

export const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
export const round = (x) => Math.round(x * 10000) / 10000 || 0;
export const names = ['moon', 'bird', 'fox', 'drum'];
export const arrows = ['ArrowUp', 'ArrowLeft', 'ArrowRight', 'ArrowDown'];
export const axes = [
  [0, -1],
  [-1, 0],
  [1, 0],
  [0, 1],
];
export const pull = 7; // A long stroke brings the answer this many ticks closer.
export const tail = 46;
const finite = (x, fallback) => (Number.isFinite(x) ? x : fallback);
function read(t, id) {
  if (!t || (t.job && t.job !== id)) return {};
  try {
    return t.v === undefined ? t : summary(t);
  } catch {
    return {};
  }
}

export function carriedIn(takes = {}, fallback = {}) {
  const moon = read(takes?.moon, 'moon'),
    bird = read(takes?.bird, 'bird'),
    fox = read(takes?.bite, 'bite');
  return {
    release: takes?.moon ? releaseFrom(moon) : (fallback.release ?? 0),
    tempo: round(clamp(finite(bird.tempo, fallback.tempo ?? 0.16), 0, 1)),
    reach: round(clamp(finite(fox.reach, fallback.reach ?? -24), -60, 60)),
    knock: takes?.moon ? airFrom(moon).offsets[3] : (fallback.knock ?? 0),
  };
}

// Nominal lead is in ticks of real travel, independent of the drummer.
// Even a very late parent cannot make two adjacent calls simultaneous.
export function delays(a) {
  const bias = [a.release / 3, (0.16 - a.tempo) * 110, (a.reach + 24) / 3, a.knock / 2.8];
  return [106, 78, 50, 22].map((n, i) => n + Math.round(clamp(bias[i], -6, 6)));
}
export function sets(seed = 12, n = 1, venue = 'kitchen') {
  const kind = n < 8 ? 0 : n < 28 ? 1 : 2;
  return {
    n,
    seed,
    venue,
    motion: ['fall behind', 'opposing pairs', 'passing rush'][kind],
    crossing: ['solo then pair', 'answering pairs', 'three then four'][kind],
    cue: ['even', 'long-short', 'offbeat'][kind],
    spread: Math.round(toward(21, 9, grade(n - 1, 9))),
  };
}

const lesson = [[0], [1], [2], [3], [0], [0, 1], [2, 3], [0, 1, 2, 3]];
const all = [0, 1, 2, 3];
// Moon rises, Bird pecks, Fox runs, Moon falls, the knock answers.
// Digits identify players on one beat. A bar ends on a shared entrance.
const story = [
  ['0 3 0 03', '3 0 3 03', '0 3 0 01'],
  ['1 0 1 01', '1 13 0 01', '0 1 13 013'],
  ['2 1 2 12', '12 3 1 02', '2 01 3 012'],
  ['0 2 01 02', '1 02 3 023', '02 1 0 0123'],
  ['3 2 3 23', '03 12 3 023', '23 01 2 0123'],
];

export function barCount(mode) {
  return mode === 'learn' || mode === 'trick' ? 1 : 15;
}
export function takePace(set, i) {
  const bpm = [82, 92, 100, 94, 86][set.short ? Math.min(i,4) : Math.floor(i / 3)];
  const shift = ((set.seed + set.n * 5 + 10) % 11) - 5;
  return set.cue === 'even' ? bpm + shift : (set.cue === 'long-short' ? 99 : 102) + (i % 3);
}
function pattern(mode, set, i, slow, rng) {
  if (mode === 'learn') return lesson;
  if (mode === 'trick') return [all];
  if (mode === 'take' && set.crossing === 'solo then pair')
    return (set.short ? story[Math.min(i,4)][[0,0,1,2,0,2][i]] : story[Math.floor(i / 3)][i % 3]).split(' ').map((s) => [...s].map(Number));

  const a = Math.floor(rng() * 4);
  const b = (a + (i % 2 ? 3 : 1)) % 4;
  const c = (a + 2) % 4,
    d = 6 - a - b - c;
  const first = [mode === 'production' ? slow : d];
  const end = i % 3 === 2 ? all : [c, d];
  if (set.crossing === 'solo then pair') return [first, [a], [b], end];
  if (set.crossing === 'answering pairs') return [first, [a, c], [b, d], end];
  return [first, [d, a], [a, b, c], all];
}

// Construct one bar at a time. The next drummer speed is unknown until
// the last answer. The long first interval leaves room to hear it.
export function bar({ mode, set, pace, sources }, i, start, bpm, slow, drift) {
  const rng = mulberry32((set.seed ^ Math.imul(set.n, 8179) ^ Math.imul(i + 1, 3323)) >>> 0);
  const groups = pattern(mode, set, i, slow, rng);
  const pulse = (3600 / bpm) * (pace === 'gentler' ? 1.15 : 1);
  const rhythm =
    set.cue === 'even' ? [5, 4, 4, 4] : set.cue === 'long-short' ? [5.5, 3.5, 4.5, 3.5] : [5.5, 4.5, 3, 4];
  const base = delays(sources);
  let at = start;
  const beats = groups.map((group, j) => {
    at +=
      mode === 'trick'
        ? 205
        : mode === 'learn'
          ? 178
          : clamp(Math.round(pulse * rhythm[j]), j ? 130 : 191, j ? 340 : 319);
    const index = i * 4 + j;
    const calls = group.map((lane) => {
      const offset = base[lane] - [106, 78, 50, 22][lane];
      const wave =
        set.motion === 'fall behind'
          ? j
          : set.motion === 'opposing pairs'
            ? lane % 2
              ? 3 - 2 * j
              : 2 * j - 3
            : (lane + index) % 4 === 0
              ? 6
              : -2;
      const noise = Math.floor(rng() * (set.venue === 'square' ? 6 : 3)) - 1;
      const change = drift[lane] + wave + Math.round((offset * j) / 6) + noise;
      const delay = mode === 'learn' ? base[lane] + (j === 4 ? pull : 0) : base[lane] + clamp(change, -2, 6);
      return {
        lane,
        delay,
        at: at - delay,
        beat: at,
        index,
        joint: group.length > 1,
        attention: mode === 'production' && j === 0,
        force: mode === 'learn' && j === 4,
        guided: mode === 'learn' && j < 6,
        answer: null,
      };
    });
    return { index, at, calls, name: 'beat' + index, judged: false };
  });
  return { beats, pulse: Math.round(pulse), end: at + tail };
}
