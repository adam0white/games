import { grade, toward } from '../kit/curve.js';

export const version = '0.3.0';
export const HZ = 60;
export const IMPACT = 26, DROP = 72, HANDOFF = 132, REVEAL = 333;
const MARK_TICKS = 100;
export const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const int = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
const ease = v => (1 - Math.cos(Math.PI * clamp(v))) / 2;
const precise = v => Math.round(1000 * v) / 1000;
const normal = 'standard';
const lastTick = set => set.step ? set.third + 60 * HZ : set.first;

// Distances are moon radii. The tip of the flame points where the air will
// displace the paper 18 ticks later. Each pulse has a distinct crest.
export function script(step, pace = normal, seed = 12, copy = false, repeatAnchor = -1) {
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
    // Repeat the air surrounding the worst slip exactly. Its two
    // neighbouring onsets also determine the fade and the replay clock.
    const change = copy && (i < repeatAnchor - 2 || i > repeatAnchor);
    const at = Math.round(sec * HZ) + phase - 3 + (change ? [7, -16, 14, -9, 6, -11, 18][i] : 0);
    const cross = step === 2 && i === 4;
    const direction = [1, -1, -1, 1, -1, 1, -1][i] * sign;
    const size = strength * direction * (0.83 + phase * 0.05) * (change ? [1.24, 0.78, 1.22, 0.87, 1.12, 0.81, 1][i] : 1);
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
    tolerance: gentle ? 26 : step === 1 ? 23 : 20, late: gentle ? 48 : step === 1 ? 45 : 40 };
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
// Fractional source time for the outlined moon and the replay cursor.
export function sourceTick(take, set, t) {
  const from = { anchors: take.anchors };
  return Math.min(take.path.length - 1, remap(set, from, t));
}
function copyPath(take, set) {
  const src = script(2, take.pace, take.seed), raw = take.path;
  const last = Math.round(remap(src, set, raw.length - 1));
  return Array.from({ length: last + 1 }, (_, t) => {
    const time = t === last ? raw.length - 1 : sourceTick(take, set, t);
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

export const LIMIT = 0.9;
export const pictureEnd = gust => gust.peak + 46;

export function picture(gust, path, through = path.length - 1) {
  // Give the hand time to respond to the visible push. Ask for 200 ms
  // centred with a real correction, including the quick reversal.
  let frames = 0;
  for (let i = gust.peak - 6; i < pictureEnd(gust) && i <= through && i < path.length; i++) {
    if (Math.abs(path[i][3]) <= LIMIT && path[i][2] * Math.sign(gust.size) < -0.28) frames++;
  }
  return frames >= 12;
}

export function judge(set, path, regripped = false) {
  const offset = path.length - 1 - set.third;
  const outside = Math.abs(path.at(-1)[3]) > LIMIT;
  const verdict = offset < -set.tolerance ? 'early' : offset > set.late ? 'late' :
    outside ? 'wide' : 'caught';
  const caught = verdict === 'caught';
  const pictures = set.gusts.filter(g => picture(g, path)).length;
  const shown = pictures / set.gusts.length;
  // Keep both denominators fixed even if the moon drops early. Compare
  // velocities over several spans so a periodic shake can't alias to rest.
  let control = 0, smooth = 0, inside = 0;
  const stop = set.third - set.tolerance;
  for (let i = 0; i < stop && i < path.length; i++) {
    const x = path[i][3];
    control += clamp(1 - Math.abs(x) / 1.35);
    if (Math.abs(x) > LIMIT) continue;
    inside++;
    if (i >= 12) {
      let jerk = 0;
      for (const d of [2, 3, 6]) {
        jerk = Math.max(jerk, Math.abs(path[i][2] - 2 * path[i - d][2] + path[i - 2 * d][2]));
      }
      smooth += 1 / (1 + (Math.max(0, jerk - 0.05) / 0.24) ** 2);
    }
  }
  const accuracy = control / stop, fluidity = smooth / (stop - 12);
  const steady = Math.round(40 * shown * accuracy);
  const handPoints = Math.round(20 * shown * fluidity);
  const penalty = regripped ? Math.min(2, handPoints) : 0;
  const quiet = handPoints - penalty;
  // Preserve the original precision curve through a quarter second.
  // A late reaction costs half a point per tick. Taper more steeply
  // near the edge so the last possible catch is still worth eight.
  const points = t => 40 - 32 * (Math.abs(t) / set.tolerance) ** 3;
  const release = !caught ? 0 : Math.round(offset <= 15 ? points(offset) :
    Math.min(points(15) - (offset - 15) / 2, 8 + 2 * (set.late - offset)));
  const score = steady + release + quiet;
  // Sweeping through the ring on every push is not holding the moon.
  const problem = !caught ? verdict : shown < 0.7 ? 'pushes' : inside < 0.6 * stop ? 'hold' :
    score < 60 ? 'points' : null;
  return { steady, release, quiet, score, pictures, caught, passed: !problem, verdict, outside,
    problem, accuracy, fluidity, penalty, inside: inside / stop };
}

function peakOf(path) {
  const middle = (path.length - 1) / 2;
  return path.reduce((best, p, i) => {
    const delta = Math.abs(p[3]) - Math.abs(path[best][3]);
    return delta > 0 || (delta === 0 && Math.abs(i - middle) < Math.abs(best - middle)) ? i : best;
  }, 0);
}
function record(set, path, regripped = false) {
  const lift = path.length - 1 - set.third;
  const peak = peakOf(path);
  return { step: set.step, pace: set.pace, seed: set.seed, anchors: set.anchors, path, wobble: wobble(path),
    lift, peak, regripped, answer: lift + IMPACT, ...judge(set, path, regripped) };
}
export function teach(take) {
  const peak = take.path[take.peak ?? peakOf(take.path)];
  const set = script(2, take.pace, take.seed, true, peak[3] ? peak[0] : -1);
  return { set, take: record(set, copyPath(take, set)) };
}

// Describe the recorded result, never the new wind. A failed drop
// outranks a small bias. For an unbiased hand, point at its largest slip.
export function habit(take) {
  if (take.verdict === 'early' || take.verdict === 'late') return take.verdict;
  const last = take.path.at(-1)[3];
  if (take.outside) return last < 0 ? 'leftDrop' : 'rightDrop';
  const { bias, amplitude } = take.wobble;
  const far = take.path[take.peak ?? peakOf(take.path)][3];
  if (bias * far > 0 && Math.abs(bias) > Math.max(0.14, amplitude * 0.36)) return bias < 0 ? 'left' : 'right';
  if (Math.abs(far) < 0.32 && Math.abs(take.lift) >= 6) return take.lift < 0 ? 'early' : 'late';
  return !far ? 'centre' : far < 0 ? 'slipLeft' : 'slipRight';
}

function lesson(g, step, pace) {
  g.current = null;
  g.step = step;
  g.set = script(step, pace, g.seed);
  g.phase = 'ready';
  g.t = 0;
  g.path = [];
  g.copy = null;
  g.grace = 0;
  g.regripped = false;
}
export function create(pace = normal, seed = 12) {
  const g = { seed, current: null, best: null, chosen: null, previous: null, attempts: 0, improved: false };
  lesson(g, 0, pace);
  return g;
}
export function grip(g, pace = g.set.pace) {
  if (g.phase !== 'ready') return;
  if (g.grace) {
    g.grace = 0;
    g.regripped = true;
  }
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
  if (g.step === 0 || (g.step === 1 && g.t < g.set.third - g.set.tolerance)) return pause(g);
  g.path[g.t] = sample(g.set, g.t, hand);
  if (g.step === 2 && g.t < g.set.first && !g.regripped) {
    g.grace = HZ;
    return pause(g);
  }
  finish(g);
}
function finish(g) {
  g.current = record(g.set, g.path, g.regripped);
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
      g.t = skipTo(g);
      break;
    case 'end': retry(g, pace); break;
  }
}
export function markedSlip(g) {
  const { path, peak } = g.current;
  const age = (g.phase === 'drop' ? g.copy.path.length - 1 + g.t : g.t) - peak;
  return path[peak][3] !== 0 && age >= 0 && age < MARK_TICKS;
}
export function skipTo(g) {
  const t = g.current.peak;
  const beforeSlip = t - HZ;
  const target = Math.min(g.copy.path.length - HZ, g.t < g.set.first - HZ ? g.set.first - HZ : Infinity);
  if (g.current.path[t][3] && g.t < t + MARK_TICKS && target >= t) {
    return Math.max(g.t, beforeSlip);
  }
  return Math.max(g.t, target);
}
// The moon echoes the player's impact at the same phase of a later beat.
export function echoedAt(g) {
  const beat = g.set.knocks[1] - g.set.first;
  return beat + IMPACT + (g.copy.answer - IMPACT) % beat;
}
export function tick(g, hand = 0) {
  switch (g.phase) {
    case 'ready':
      if (g.grace && --g.grace === 0) finish(g);
      break;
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
        // Keep the highest numerical score separately. A failed retake
        // cannot replace a passing performance, even with more points.
        if (!g.chosen || (g.current.passed !== g.chosen.passed ? g.current.passed : better(g.current, g.chosen))) {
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
    pace: g.set.pace, replaying: !!g.copy, t: g.t, attempts: g.attempts, improved: g.improved,
    ...(g.grace && { grace: g.grace }), ...(g.regripped && { regripped: true }),
    takes: takes.map(({ step, seed, pace, anchors, path, lift, answer, wobble, steady, release, quiet, score, pictures, caught, passed, regripped }) =>
      ({ step, seed, pace, anchors, path, lift, answer, wobble, steady, release, quiet, score, pictures, caught, passed,
        ...(regripped && { regripped: true }) })),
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
      if (!paceOK(raw.pace) || raw.seed !== data.seed || raw.path.length < 1) throw Error();
      if (![1, 2].includes(raw.step)) throw Error();
      const set = script(raw.step, raw.pace, raw.seed);
      if (raw.step === 1 && raw.path.length <= set.third - set.tolerance) throw Error();
      if (!Array.isArray(raw.anchors) || raw.anchors.length !== set.anchors.length ||
          raw.anchors.some((x, i) => x !== set.anchors[i])) throw Error();
      return record(set, recoverPath(raw.path, set), raw.regripped === true);
    });
    for (const k of ['current', 'best', 'chosen', 'previous']) {
      if (!Number.isInteger(data[k]) || !int(data[k] + 1, takes.length)) return null;
      g[k] = takes[data[k]] ?? null;
      if (g[k] && g[k].step !== (k === 'current' ? g.step : 2)) return null;
    }
    // A v1 recording may have been judged under the earlier score
    // curve. Compare the retained recordings again on the same rules.
    if (g.best) for (const take of takes) {
      if (take.step === 2 && better(take, g.best)) g.best = take;
    }
    g.t = data.t;
    const p = data.phase;
    g.regripped = data.regripped === true;
    if (data.grace !== undefined) {
      if (!int(data.grace, HZ) || g.regripped || g.step !== 2 || p !== 'ready' || g.t >= g.set.first || !data.path.length) return null;
      g.grace = data.grace;
    }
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
    const lengths = { handoff: HANDOFF, copy: Math.max(1, g.copy.path.length - 1), drop: DROP,
      echo: echoedAt(g) + 96, window: REVEAL, end: g.chosen ? 1 : 0 };
    return Object.hasOwn(lengths, p) && g.t < lengths[p] ? g : null;
  } catch {
    return null;
  }
}
