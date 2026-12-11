import { grade, toward } from '../kit/curve.js';

export const version = '0.1.0';
export const HZ = 60;
export const IMPACT = 26, DROP = 72, HANDOFF = 132, REVEAL = 333;
export const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const int = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
const ease = v => (1 - Math.cos(Math.PI * clamp(v))) / 2;
const precise = v => Math.round(1000 * v) / 1000;
const normal = 'standard';
const lastTick = set => set.step ? set.third + 60 * HZ : set.first;

// Distances are moon radii. The tip of the flame points where the air will
// displace the paper 18 ticks later. Each pulse has a distinct crest.
export function script(step, pace = normal, seed = 12, copy = false) {
  const gentle = pace === 'gentler';
  const first = [20, 18, 25][step] * HZ;
  const interval = gentle ? 72 : step === 1 ? 63 : 54;
  const knocks = step ? [first, first + interval, first + 2 * interval] : [];
  const onsets = [
    [1, 5.3, 10, 14.9],
    [0.8, 4.9, 8.8, 12.5, 15.7],
    [0.8, 4.2, 8.3, 11.8, 13.25, 17.6, 21.8]
  ][step];
  const strength = toward(1.26, 2.55, grade(step)) * (gentle ? 0.82 : 1);
  const sign = seed % 2 ? -1 : 1;
  const gusts = onsets.map((sec, i) => {
    const phase = (seed * 17 + i * 11) % 7;
    const at = Math.round(sec * HZ) + phase - 3 + (copy ? [7, -16, 14, -9, 6, -11, 18][i] : 0);
    const cross = step === 2 && i === 4;
    const direction = [1, -1, -1, 1, -1, 1, -1][i] * sign;
    const size = strength * direction * (0.83 + phase * 0.05) * (copy ? [1.24, 0.78, 1.22, 0.87, 1.12, 0.81, 1][i] : 1);
    const rise = cross ? 39 : gentle ? 68 : step === 2 ? 51 : 64;
    return { at, size, rise, peak: at + rise, cross };
  });
  for (const [i, g] of gusts.entries()) {
    const next = gusts[i + 1];
    g.fall = next ? next.at + (next.cross ? next.rise : -3) : step ? Infinity : first - 6;
    g.fade = next?.cross ? next.at : g.fall - Math.min(68, (g.fall - g.peak) * 0.69);
  }
  const anchors = [0, ...gusts.map(g => g.at), ...knocks];
  return { step, seed, pace, gusts, first, knocks, third: knocks[2], anchors,
    tolerance: gentle ? 26 : step === 1 ? 22 : 17 };
}

export function wind(set, t) {
  let x = 0;
  for (const g of set.gusts) {
    if (t <= g.at || t >= g.fall) continue;
    x += g.size * (t < g.peak ? ease((t - g.at) / g.rise)
      : t > g.fade ? ease((g.fall - t) / (g.fall - g.fade)) : 1);
  }
  return x;
}
export const flame = (set, t) => wind(set, t + 18);

function anchorAt(set, t) {
  let i = set.anchors.length - 1;
  while (i > 0 && t < set.anchors[i]) i--;
  return i;
}
function sample(set, t, hand) {
  const i = anchorAt(set, t);
  hand = precise(clamp(hand, -3.5, 3.5));
  return [i, t - set.anchors[i], hand, precise(hand + wind(set, t))];
}

// Piecewise-linear clock between matching events. After knock one the
// spacing is identical. An early lift inside the gusts keeps its own anchor.
function remap(from, to, t) {
  const i = anchorAt(from, t), a = from.anchors, b = to.anchors;
  const ratio = i + 1 < a.length ? (b[i + 1] - b[i]) / (a[i + 1] - a[i]) : 1;
  return b[i] + (t - a[i]) * ratio;
}
function copyPath(take, set) {
  const src = script(2, take.pace, take.seed), raw = take.path;
  const last = Math.round(remap(src, set, raw.length - 1));
  return Array.from({ length: last + 1 }, (_, t) => {
    const time = t === last ? raw.length - 1 : Math.min(raw.length - 1, remap(set, src, t));
    const i = Math.floor(time), a = raw[i][2], b = raw[Math.min(i + 1, raw.length - 1)][2];
    return sample(set, t, a + (b - a) * (time - i));
  });
}

// Residual on the cloth, including any lasting lean. Report the strongest
// Fourier bin from one cycle per take through 6 Hz, after removing the mean.
function wobble(path) {
  const n = path.length, mean = path.reduce((s, p) => s + p[3], 0) / n;
  const residual = path.map(p => p[3] - mean);
  const amplitude = Math.sqrt(residual.reduce((sum, x) => sum + x * x, 0) / n);
  let power = 0, rhythm = 0;
  for (let k = 1; amplitude > 0.001 && k <= 6 * n / HZ; k++) {
    const a = 2 * Math.PI * k / n, c = Math.cos(a), s = Math.sin(a);
    let re = 0, im = 0;
    for (const v of residual) [re, im] = [v + re * c - im * s, re * s + im * c];
    if (re * re + im * im > power) {
      power = re * re + im * im;
      rhythm = k * HZ / n;
    }
  }
  return { bias: precise(mean), amplitude: precise(amplitude), hz: precise(rhythm) };
}

export function picture(gust, path) {
  // Every crest asks for a picture lasting 0.4 s. At least half of it
  // must show both a counter-movement and a centred moon.
  let frames = 0;
  for (let i = gust.peak - 12; i < gust.peak + 12 && i < path.length; i++) {
    if (Math.abs(path[i][3]) <= 0.85 && path[i][2] * Math.sign(gust.size) < -0.28) frames++;
  }
  return frames >= 12;
}

export function judge(set, path) {
  const offset = path.length - 1 - set.third;
  const caught = Math.abs(offset) <= set.tolerance && Math.abs(path.at(-1)[3]) <= 0.9;
  const pictures = set.gusts.filter(g => picture(g, path)).length;
  const shown = pictures / set.gusts.length;
  // Keep both denominators fixed even if the moon drops early. Compare
  // velocities over several spans so a periodic shake can't alias to rest.
  let control = 0, smooth = 0;
  const stop = set.third - set.tolerance;
  for (let i = 0; i < stop && i < path.length; i++) {
    const x = path[i][3];
    control += clamp(1 - Math.abs(x) / 1.35);
    if (i >= 12) {
      let jerk = 0;
      for (const d of [2, 3, 6]) {
        jerk = Math.max(jerk, Math.abs(path[i][2] - 2 * path[i - d][2] + path[i - 2 * d][2]));
      }
      smooth += 1 / (1 + (Math.max(0, jerk - 0.05) / 0.24) ** 2);
    }
  }
  const steady = Math.round(40 * shown * control / stop);
  const quiet = Math.round(20 * shown * smooth / (stop - 12));
  const release = caught ? Math.round(40 * shown * (1 - 0.8 * Math.abs(offset) / set.tolerance)) : 0;
  const score = steady + release + quiet;
  const passed = caught && pictures >= Math.ceil(set.gusts.length * 0.7) && score >= 60;
  return { steady, release, quiet, score, pictures, caught, passed };
}

function record(set, path) {
  const lift = path.length - 1 - set.third;
  return { step: set.step, pace: set.pace, seed: set.seed, anchors: set.anchors, path, wobble: wobble(path),
    lift, answer: lift + IMPACT, ...judge(set, path) };
}
export function teach(take) {
  const set = script(2, take.pace, take.seed, true);
  return { set, take: record(set, copyPath(take, set)) };
}

function lesson(g, step, pace) {
  g.current = null;
  g.step = step;
  g.set = script(step, pace, g.seed);
  g.phase = 'ready';
  g.t = 0;
  g.path = [];
  g.copy = null;
}
export function create(pace = normal, seed = 12) {
  const g = { seed, current: null, best: null, chosen: null, previous: null, attempts: 0, improved: false };
  lesson(g, 0, pace);
  return g;
}
export function grip(g, pace = g.set.pace) {
  if (g.phase !== 'ready') return;
  if (!g.path.length) {
    g.set = script(g.step, pace, g.seed);
    g.path.push(sample(g.set, 0, 0));
  }
  g.phase = 'hold';
}
export function pause(g) {
  if (g.phase === 'hold') g.phase = 'ready';
}
function enter(g, phase) {
  g.phase = phase;
  g.t = 0;
}
function better(candidate, kept) {
  return !kept || candidate.score > kept.score ||
    (candidate.score === kept.score && candidate.caught && !kept.caught);
}
export function lift(g, hand = g.path.at(-1)?.[2] ?? 0) {
  if (g.phase !== 'hold') return;
  if (g.step === 0 || g.t < 12) return pause(g);
  g.path[g.t] = sample(g.set, g.t, hand);
  g.current = record(g.set, g.path);
  if (g.step === 2) {
    g.attempts++;
    g.improved = !!g.best && g.current.score > g.best.score;
    if (better(g.current, g.best)) g.best = g.current;
  }
  enter(g, 'drop');
}
export function retry(g, pace = g.set.pace) {
  if (['score', 'end', 'practice'].includes(g.phase)) lesson(g, g.step, pace);
}
export function primary(g, pace = g.set.pace) {
  switch (g.phase) {
    case 'ready': grip(g, pace); break;
    case 'hold': lift(g); break;
    case 'practice': lesson(g, 2, pace); break;
    case 'score': {
      const copy = teach(g.current);
      g.set = copy.set;
      g.copy = copy.take;
      enter(g, 'handoff');
      break;
    }
    case 'copy':
      g.t = Math.max(g.t, g.t < g.set.first - HZ ? Math.min(g.set.first - HZ, g.copy.path.length - HZ) : g.copy.path.length - HZ);
      break;
    case 'end': retry(g, pace); break;
  }
}
// The moon echoes the player's impact at the same phase of a later beat.
export function echoedAt(g) {
  const beat = g.set.knocks[1] - g.set.first;
  return beat + IMPACT + (g.copy.answer - IMPACT) % beat;
}
export function tick(g, hand = 0) {
  switch (g.phase) {
    case 'hold':
      if (g.t < lastTick(g.set)) {
        g.t++;
        g.path.push(sample(g.set, g.t, hand));
      }
      if (!g.step && g.t === g.set.first) {
        // Learn at least one correction before practising the lift. Repeat
        // only the last puff if the pointer hasn't fought the air yet.
        if (g.path.some(([, , h, x]) => Math.abs(h) > 0.28 && Math.abs(x) < Math.abs(x - h))) {
          lesson(g, 1, g.set.pace);
        } else {
          g.t = g.set.gusts.at(-1).at - 24;
          g.path.length = g.t + 1;
        }
      }
      break;
    case 'drop':
      if (++g.t === DROP) enter(g, g.copy ? 'echo' : g.step === 1 ? 'practice' : 'score');
      break;
    case 'handoff':
      if (++g.t === HANDOFF) enter(g, 'copy');
      break;
    case 'copy':
      if (++g.t >= g.copy.path.length - 1) enter(g, 'drop');
      break;
    case 'echo':
      if (++g.t >= echoedAt(g) + 96) enter(g, 'window');
      break;
    case 'window':
      if (++g.t >= REVEAL) {
        if (better(g.current, g.chosen)) {
          g.previous = g.chosen;
          g.chosen = g.current;
        }
        enter(g, 'end');
      }
      break;
  }
}

// Store inputs once per distinct take. Re-derive the score, anchors, copy
// and physics on read. The checkpoint never contains a live pointer.
export function save(g) {
  const takes = [...new Set([g.chosen, g.current, g.best, g.previous].filter(Boolean))];
  return { v: 1, seed: g.seed, phase: g.phase === 'hold' ? 'ready' : g.phase, step: g.step,
    pace: g.set.pace, replaying: !!g.copy, t: g.t, attempts: g.attempts, improved: g.improved, takes,
    chosen: takes.indexOf(g.chosen), current: takes.indexOf(g.current), best: takes.indexOf(g.best),
    previous: takes.indexOf(g.previous), path: ['hold', 'ready'].includes(g.phase) ? g.path : [] };
}

function recoverPath(path, set) {
  if (!Array.isArray(path) || path.length > lastTick(set) + 1) throw Error();
  return path.map((p, t) => {
    if (!Array.isArray(p) || p.length !== 4 || !Number.isFinite(p[2]) || Math.abs(p[2]) > 3.5) throw Error();
    const actual = sample(set, t, p[2]);
    if (actual.some((x, i) => x !== p[i])) throw Error();
    return actual;
  });
}
export function restore(data) {
  const paceOK = v => v === normal || v === 'gentler';
  try {
    if (data?.v !== 1 || typeof data.phase !== 'string' || !int(data.step, 2) || !paceOK(data.pace) || !int(data.seed, 0xffffffff) ||
        !int(data.attempts, 1e7) || !int(data.t, 5300) || !Array.isArray(data.takes) || data.takes.length > 4) return null;
    const g = create(data.pace, data.seed);
    lesson(g, data.step, data.pace);
    g.attempts = data.attempts;
    g.improved = data.improved === true;
    const takes = data.takes.map(raw => {
      if (!paceOK(raw.pace) || raw.seed !== data.seed || raw.path.length < 13) throw Error();
      if (![1, 2].includes(raw.step)) throw Error();
      const set = script(raw.step, raw.pace, raw.seed);
      if (!Array.isArray(raw.anchors) || raw.anchors.length !== set.anchors.length ||
          raw.anchors.some((x, i) => x !== set.anchors[i])) throw Error();
      return record(set, recoverPath(raw.path, set));
    });
    for (const k of ['current', 'best', 'chosen', 'previous']) {
      if (!Number.isInteger(data[k]) || !int(data[k] + 1, takes.length)) return null;
      g[k] = takes[data[k]] ?? null;
      if (g[k] && g[k].step !== (k === 'current' ? g.step : 2)) return null;
    }
    g.t = data.t;
    const p = data.phase;
    if (p === 'ready') {
      g.path = recoverPath(data.path, g.set);
      if (g.t !== Math.max(0, g.path.length - 1) || (!g.step && g.t >= g.set.first)) return null;
      return g;
    }
    if (!g.step || !g.current || g.current.anchors.length !== g.set.anchors.length ||
        g.current.pace !== g.set.pace || (g.step === 2 && !g.best)) return null;
    g.path = g.current.path;
    g.phase = p;
    if (p === 'practice') return g.step === 1 && !g.t ? g : null;
    if (p === 'score') return g.step === 2 && !g.t ? g : null;
    if (p === 'drop' && !data.replaying) return g.t < DROP ? g : null;
    if (g.step !== 2) return null;
    const replay = teach(g.current);
    g.set = replay.set;
    g.copy = replay.take;
    const lengths = { handoff: HANDOFF, copy: g.copy.path.length - 1, drop: DROP,
      echo: echoedAt(g) + 96, window: REVEAL, end: g.chosen ? 1 : 0 };
    return Object.hasOwn(lengths, p) && g.t < lengths[p] ? g : null;
  } catch {
    return null;
  }
}
