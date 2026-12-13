// All channels are numeric and sampled at 60 Hz. Anchors are scene events.
// A missed requirement is a separate verdict, independent of the mean.
export function quality(parts) {
  const values = Object.values(parts);
  return (Math.min(...values) + values.reduce((s, n) => s + n, 0)) / (values.length + 1);
}
const id = (s) => typeof s === 'string' && /^[a-z][a-z0-9_-]{0,47}$/i.test(s);
const dict = (x) => x && typeof x === 'object' && Object.getPrototypeOf(x) === Object.prototype;
const uint = (x) => Number.isSafeInteger(x) && x >= 0;
const fields = (o, list) =>
  dict(o) && Object.keys(o).length === list.length && list.every((k) => Object.hasOwn(o, k));
const numbers = (x) =>
  dict(x) && Object.keys(x).length > 0 && Object.entries(x).every(([k, v]) => id(k) && Number.isFinite(v));
function plain(x, depth = 0) {
  if (depth > 10) return false;
  if (Array.isArray(x)) return Array.from(x).every((v) => plain(v, depth + 1));
  if (dict(x)) return Object.values(x).every((v) => plain(v, depth + 1));
  return x === null || typeof x === 'boolean' || typeof x === 'string' || Number.isFinite(x);
}
function anchors(a) {
  return (
    Array.isArray(a) &&
    a.length &&
    Array.from(a).every(
      (p, i) =>
        fields(p, ['name', 'tick']) && id(p.name) && uint(p.tick) && (i ? p.tick > a[i - 1].tick : p.tick === 0)
    ) &&
    new Set(a.map((p) => p.name)).size === a.length
  );
}
// Replay validation compares a reconstructed recording to the original.
// Compare the plain data in place, keeping the old field order check.
// Serialising both paths here can copy megabytes on a thumbnail rewind.
export function sameRecording(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!sameRecording(a[i], b[i])) return false;
    return true;
  }
  if (!dict(a) || !dict(b)) return false;
  const keys = Object.keys(a), other = Object.keys(b);
  if (keys.length !== other.length) return false;
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (k !== other[i] || !sameRecording(a[k], b[k])) return false;
  }
  return true;
}
export function validate(t) {
  if (
    !fields(t, [
      'v',
      'job',
      'seed',
      'set',
      'hz',
      'ticks',
      'anchors',
      'path',
      'events',
      'parts',
      'style',
      'passed',
    ]) ||
    t.v !== 1 ||
    !id(t.job) ||
    !uint(t.seed) ||
    !dict(t.set) ||
    !plain(t.set) ||
    t.hz !== 60 ||
    !uint(t.ticks) ||
    t.ticks > 36000 ||
    !anchors(t.anchors) ||
    typeof t.passed !== 'boolean' ||
    !numbers(t.style) ||
    !numbers(t.parts) ||
    ![2, 3].includes(Object.keys(t.parts).length) ||
    Object.values(t.parts).some((n) => n < 0 || n > 1) ||
    !Array.isArray(t.path) ||
    t.path.length !== t.ticks + 1 ||
    !Array.isArray(t.events)
  )
    return false;
  for (const [tick, p] of t.path.entries()) {
    if (
      !Array.isArray(p) ||
      p.length < 3 ||
      p.length !== t.path[0].length ||
      !uint(p[0]) ||
      !uint(p[1]) ||
      t.anchors[p[0]]?.tick + p[1] !== tick ||
      t.anchors[p[0] + 1]?.tick <= tick ||
      !Array.from(p).every(Number.isFinite)
    )
      return false;
  }
  return Array.from(t.events).every(
    (e) =>
      fields(e, ['name', 'anchor', 'dt']) &&
      id(e.name) &&
      Number.isSafeInteger(e.dt) &&
      t.anchors.some((a) => a.name === e.anchor && a.tick + e.dt >= 0)
  );
}
function segment(from, to, t) {
  let i = from.length - 1;
  while (i && from[i].tick > t) i--;
  const scale = i + 1 < from.length ? (to[i + 1].tick - to[i].tick) / (from[i + 1].tick - from[i].tick) : 1;
  return [i, to[i].tick + (t - from[i].tick) * scale];
}
export function retime(t, next) {
  if (
    !validate(t) ||
    !anchors(next) ||
    next.length !== t.anchors.length ||
    next.some((p, i) => p.name !== t.anchors[i].name)
  )
    throw new TypeError('Incompatible anchors');
  const ticks = Math.round(segment(t.anchors, next, t.ticks)[1]);
  if (ticks > 36000) throw new RangeError('Take too long');
  const path = Array.from({ length: ticks + 1 }, (_, k) => {
    const [i, source] = segment(next, t.anchors, k);
    const at = k === ticks ? t.ticks : Math.min(t.ticks, source);
    const l = t.path[Math.floor(at)],
      r = t.path[Math.ceil(at)];
    return [i, k - next[i].tick, ...l.slice(2).map((v, j) => v + (r[j + 2] - v) * (at % 1))];
  });
  const events = t.events.map((e) => {
    const i = next.findIndex((a) => a.name === e.anchor);
    const at = segment(t.anchors, next, t.anchors[i].tick + e.dt)[1];
    return { ...e, dt: Math.round(at) - next[i].tick };
  });
  return { ...t, anchors: next, ticks, path, events };
}
export function summary(t, takeId) {
  if (!validate(t)) throw new TypeError('Invalid take');
  // Pin a representative instant for each whole-take measure. This
  // metadata is derived on demand and never added to the stored tape.
  const moment = (tick) => ({ anchor: t.anchors[t.path[tick][0]].name, tick });
  const strongest = (distance) => {
    let peak = 0;
    for (let i = 1; i < t.path.length; i++)
      if (distance(t.path[i]) > distance(t.path[peak])) peak = i;
    return moment(peak);
  };
  const last = (prefix) => moment(t.anchors.findLast(a => a.tick <= t.ticks && a.name.startsWith(prefix))?.tick ?? 0);
  const marks = { end: moment(t.ticks) };
  if (t.job === 'moon') marks.drift = strongest(p => Math.abs(p[3]));
  if (t.job === 'bird') {
    marks.swing = strongest(p => Math.abs(p[2] - p[3]));
    marks.beat = last('beat');
  }
  if (t.job === 'bite') marks.catch = last('catch');
  return {
    ...t.style,
    job: t.job,
    ...(Number.isSafeInteger(takeId) ? { takeId } : {}),
    marks,
    quality: quality(t.parts),
    release: t.events.find((e) => e.name === 'release')?.dt ?? 0,
    knocks: t.events.filter((e) => e.name === 'knock').map((e) => e.dt),
  };
}

// The labels and the receiving physics must use the same clamps.
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
export function airFrom(m) {
  const safe = (x, fallback) => (Number.isFinite(x) ? x : fallback);
  return {
    bias: clamp(safe(m.bias, 0), -1, 1),
    amplitude: clamp(safe(m.amplitude, 0)),
    hz: clamp(safe(m.hz, 0.33), 0.08, 1.4),
    offsets: Array.from({ length: 4 }, (_, i) => {
      const delay = i === 3 ? 26 : 0;
      return clamp(Math.round(safe(m.knocks?.[i], delay)) - delay, -18, 18);
    }),
  };
}
export const releaseFrom = (m) => clamp(Math.round(Number.isFinite(m.release) ? m.release : 0), -24, 24) || 0;
export function swingFrom(bird) {
  const width = bird.width ?? bird.swingWidth ?? bird.swing;
  return Math.round(clamp(0.58 + (Number.isFinite(width) ? width : 0.42), 0.6, 1.55) * 10000) / 10000;
}

// A small memory, never another film. Most practice happens between visits.
// Geometric convergence makes a single long interval equivalent to many short ones.
export function learn(helperState, takes, seconds = 0, watched = false) {
  const h = helperState;
  if (!Number.isFinite(seconds) || seconds < 0) throw RangeError('Invalid practice time');
  // A weak demonstration cannot teach even when older examples are good.
  const last = takes.at(-1);
  if (watched && watched!=='stretch' && (!last || last.passed === false || (last.quality ?? quality(last.parts)) < .5)) return h;
  if (takes.length) {
    const habits = {};
    let total = 0, best = h.best ?? 0;
    for (const [i,t] of takes.entries()) {
      const q = t.quality ?? quality(t.parts);
      best = Math.max(best, q);
      const weight = (.08 + q * q) * .78 ** (takes.length - 1 - i);
      total += weight;
      for (const [key, value] of Object.entries(t.style))
        habits[key] = (habits[key] ?? 0) + weight * value;
    }
    h.best = best;
    h.target = .70 * best;
    h.habits = Object.fromEntries(Object.entries(habits).map(([k,v]) => [k,v / total]));
    h.examples = Math.max(h.examples ?? 0, takes.length);
    h.style ??= {};
    h.quality ??= best * .30;
  }
  if (!h.habits) return h;
  const idle = 1 - Math.exp(-seconds / 183.52);
  const lesson = watched === 'stretch' ? .45 : watched ? .26 : 0;
  const share = 1 - (1-idle)*(1-lesson);
  const aim=h.practiceTo??(.70*h.best);
  const upper=Math.max(h.quality,aim,.90*h.best);
  h.quality += idle * Math.max(0, aim - h.quality);
  h.quality += lesson * Math.max(0, upper - h.quality);
  h.quality = Math.min(upper,h.quality);
  h.target = Math.max(h.quality,aim);
  for (const [k, aim] of Object.entries(h.habits)) {
    const old = h.style[k] ?? aim * .35;
    h.style[k] = old + (aim - old) * share;
  }
  return h;
}

// A kept passage is intentional. Forgive its share of the seven
// passages, then apply the audience premium separately from quality.
export function credited(h) {
  const n=h.flourishes?.length??0;
  if (!n) return h.quality;
  const cap=.92*h.best;
  const normal=Math.max(h.quality,Math.min(cap,h.quality+(cap-h.quality)*n/7));
  if(h.creditStart==null)return normal;
  // Retain the earned fraction, without revaluing it on assignment.
  const old=h.start+(.92*h.best-h.start)*n/7;
  const left=clamp((h.target-h.quality)/Math.max(1e-9,h.target-h.start));
  return normal-(old-h.creditStart)*left;
}
export const styleFactor=h=>1+.03*(h?.flourishes?.length??0);
export const soundFlourish=f=>Number.isInteger(f?.n) && f.n>=1 && f.n<=7 &&
  ['left','right'].includes(f.side) && Array.isArray(f.offsets) &&
  f.offsets.length>=12 && f.offsets.length<=240 && f.offsets.every(x=>Number.isFinite(x) && Math.abs(x)<=10);
export function keepFlourish(h,f) {
  if (!soundFlourish(f) || h.flourishes?.length>=3 || h.flourishes?.some(g=>g.n===f.n)) return false;
  (h.flourishes??=[]).push({n:f.n,side:f.side,offsets:f.offsets.slice()});
  return true;
}

// A performance has its own motor error. The job applies it in its native
// units after checking the source recording. No sample in the book changes.
export function perform(h, set = {}) {
  const gap = 1 - credited(h) / Math.max(h.best, .001);
  const bias = Object.values(h.style)[0] ?? 0;
  const phase = (set?.seed ?? 0) * .37 + (h.phrase ?? 0) * 1.7;
  const lag = Math.round(gap * (13 + 6 * Math.sin(phase) + 3 * Math.tanh(bias)));
  const offset = tick => gap * (.12 * Math.sin(phase + tick / 24) +
    .06 * Math.sin(tick / 11) + .05 * Math.tanh(bias));
  const stretch = h.stretch && h.stretch.ticks===set.ticks && h.stretch.seed===set.seed &&
    h.stretch.tale===set.set?.spec?.tale ? h.stretch : undefined;
  return { quality: credited(h), flourishes:h.flourishes, style: { ...h.style }, lag, offset, stretch };
}

// Dense numeric paths still serialize as plain rows. Reserve rows a block
// at a time. A committed row belongs to its path forever, even after a retry.
const buffers=new WeakMap();
export function nextRow(path,width){
  let batch=buffers.get(path);
  if(!batch?.length){
    batch=Array.from({length:256},()=>new Array(width).fill(0));
    buffers.set(path,batch);
  }
  return batch.pop();
}
export function sample3(path,x,y,buttons){
  const row=nextRow(path,3);
  row[0]=x;row[1]=y;row[2]=buttons;
  return row;
}
