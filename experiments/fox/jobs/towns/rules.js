import { section, showScore } from '../../sets.js';
import {nextRow} from '../../take.js';
import { scoredSet, timingError } from '../timing.js';
import { grade, toward } from '../../../kit/curve.js';
import { mulberry32 } from '../../../kit/seed.js';
import { quality, retime, summary, swingFrom, validate, sameRecording } from '../../take.js';
import { words as W } from './text.js';
export { bots } from './players.js';

export const meta = { id: 'towns', number: 8, parts: ['pieces', 'continuity'], controls: 'tap' };
export const line = 0.56;
export const tips = W.tip;
const tau = 2 * Math.PI;
const bound = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const round = (x) => Math.round(10000 * x) / 10000 || 0;
const uint = (n) => Number.isSafeInteger(n) && n >= 0;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const fail = () => {
  throw new TypeError('Invalid towns recording');
};
const rate = (x, fallback) => (Number.isFinite(x) ? x : fallback);
function read(x, id) {
  if (!x || (x.job && x.job !== id)) return {};
  if (x.v === undefined) return x;
  try {
    return summary(x);
  } catch {
    return {};
  }
}

// These are the inputs published by Bird, Call and Street. Keep the
// previous measurement when only one of the upstream tapes is replaced.
export function sources(inherit, prev = {}) {
  const bird = read(inherit?.bird, 'bird'),
    call = read(inherit?.call, 'call'),
    street = read(inherit?.street, 'street');
  const answer = read(inherit?.answer, 'answer');
  // Five nearby towns heard each of the eight crowds. Fall back to the
  // whole performance for summaries without a local measurement.
  const replies = (key, min, max, def) =>
    Array.from({ length: 8 }, (_, i) =>
      bound(rate(answer[key + i], rate(answer[key], prev[key + 's']?.[i] ?? def)), min, max)
    );
  return {
    tempos: replies('tempo', 0.82, 1.18, 1),
    pauses: replies('pause', 0, 90, 30),
    tempo: bound(rate(bird.tempo, prev.tempo ?? 0.16)),
    swing: inherit?.bird ? swingFrom(bird) : (prev.swing ?? 1),
    offset: Math.round(bound(rate(call.offset, prev.offset ?? 0), -12, 18)) || 0,
    arrival: bound(rate(street.arrival, prev.arrival ?? 0), -36, 36),
    corner: bound(rate(street.corner, prev.corner ?? 0), -36, 36),
    spread: bound(rate(street.spread, prev.spread ?? 0), 0, 36),
  };
}
export function carried(m) {
  const from =
    m.exitTick === undefined
      ? m.marks.end
      : { anchor: m.exitAnchor ? 'meet' + m.exitAnchor : 'start', tick: m.exitTick };
  const values = {
    exitX: bound(m.exitX, 0.13, 0.87),
    exitY: bound(m.exitY, 0.22, 0.65),
    exitSpeed: bound(m.exitSpeed, 0.02, 0.65),
  };
  return Object.entries(W.links).map(([key, label]) => ({
    to: 'night',
    label,
    value: values[key],
    from,
  }));
}
export const reads = (g) => (g.phase === 'end' ? [] : Object.values(W.source));
export function sets(seed = 12, n = 1, venue = 'kitchen') {
  const stage = n < 6 ? 0 : n < 25 ? 1 : 2;
  const d = grade(n - 1, 14);
  return {
    seed,
    n,
    venue,
    motion: ['glide', 'brake', 'two-bursts'][stage],
    crossing: ['oval', 'figure-eight', 'slant'][stage],
    cue: ['ring', 'two-lights', 'relay'][stage],
    stride: Math.round(toward(380, 302, d)),
    near: Math.round(toward(32, 20, d)),
    far: Math.round(toward(12, 6, d)),
  };
}
function check({ mode, seed, set, pace, air, used }) {
  if (
    !['learn', 'take', 'production', 'trick'].includes(mode) ||
    !uint(seed) ||
    !uint(set?.n) ||
    !set.n ||
    !['kitchen', 'square', 'loft'].includes(set.venue) ||
    !same(set, scoredSet(sets(seed, set.n, set.venue), set.timed === true ? mode : null)) ||
    !['standard', 'gentler'].includes(pace) ||
    !uint(used) ||
    used > 2 ||
    !air ||
    !same(air, sources({}, air)) ||
    !Object.values(air).flat().every(Number.isFinite) ||
    air.swing < 0.6 ||
    air.swing > 1.55
  )
    fail();
}

// Each town runs its own clock. An integer half-turn is a meeting.
// The entry offset changes the duration as well as the motion between
// meetings, so aligning the centres cannot cancel an inherited delay.
function town(id, set, air) {
  const edge = id % 4 < 2 ? air.arrival : air.corner;
  const entry = edge + air.spread * Math.sin(id * 2.37);
  const local = Math.floor(id / 5);
  const tempo =
    1 +
    0.42 * (air.tempos[local] - 1) +
    0.16 * Math.tanh((air.tempo - 0.16) * 6) -
    air.offset * (0.004 + 0.002 * Math.sin(1.13 * id)) +
    0.045 * Math.sin(id * 4.8);
  const venue = set.venue === 'square' ? 17 : set.venue === 'loft' ? -18 : 0;
  const stride = Math.round(bound((set.stride + venue) / tempo + entry, 284, 435));
  const drift = bound(
    0.13 +
      0.0025 * (air.pauses[local] - 30) +
      0.003 * entry +
      0.004 * air.offset +
      0.049 * Math.cos(id * 2.31),
    0.025,
    0.39
  );
  return { id, stride, entry, tempo, drift };
}
function point(f, t, set, swing, out={}) {
  const u = (t - f.at) / f.stride;
  let turn = u + (f.drift * Math.sin(tau * u)) / tau;
  if (set.motion === 'brake') turn -= (0.42 * Math.sin(tau * u)) / tau;
  if (set.motion === 'two-bursts') turn += (0.41 * Math.sin(2 * tau * u)) / (2 * tau);
  const a = Math.PI * (f.k + turn);
  const s = Math.sin(a),
    c = Math.cos(a);
  const x = 0.5 + 0.305 * s + (set.crossing === 'slant' ? 0.105 * c : 0);
  const y =
    0.48 +
    (set.crossing === 'figure-eight' ? 0.16 * Math.sin(2 * a) : -0.145 * c + 0.016 * swing * Math.sin(2 * a));
  out.x=x;out.y=y;out.a=a;return out;
}
function pose(f, t, o, out, ahead) {
  const a = point(f, t, o.set, o.air.swing, out),
    b = point(f, t + 0.25, o.set, o.air.swing, ahead);
  const vx = (b.x - a.x) * 240,
    vy = (b.y - a.y) * 240;
  a.id=f.id;a.vx=vx;a.vy=vy;a.speed=Math.hypot(vx,vy);return a;
}
const startFilm = (o) => ({ ...town(o.seed % 40, o.set, o.air), k: 0, at: 0 });
const nextFilm = (f) => ({ ...f, at: f.at + f.stride, k: f.k + 1 });
const name = (i) => 'meet' + (i + 1);

function offer(o, i, live) {
  const { set, seed, mode, air } = o,
    prod = mode === 'production',
    learn = mode === 'learn';
  const rng = mulberry32(seed ^ Math.imul(i + 1, 23497) ^ Math.imul(set.n, 137));
  const at = live.at + live.stride,
    k = live.k + 1;
  // One far alignment in each block of five, announced from the
  // beginning of the approach. The neighbour stays available throughout.
  const block = Math.floor(i / 5);
  const rare = prod && i % 5 === 1 + Math.floor(3 * mulberry32(seed ^ set.n ^ Math.imul(block + 1, 13787))());
  const loop = learn ? 1 - i : prod ? +(rng() < 0.5) : [1, 0, 1, 1, 0, 0, 1, 0, 1][i] ^ (seed & 1);
  const films = [0, 1].map((side) => {
    const near = side === loop;
    const id = prod
      ? near
        ? live.id ^ 1
        : (live.id + 14 + Math.floor(rng() * 13)) % 40
      : (seed + (learn ? 34 : 1) + 2 * i + side) % 40;
    const match = near || rare;
    return {
      ...town(id, set, air),
      at,
      k: k + Number(!match),
      match,
      far: prod && !near,
      factor: prod && match ? (near ? 1.06 : 1.85) : 0,
    };
  });
  const goal = pose(live, at, o);
  for (const f of films) {
    // A pair can have quite different native strides. Use the agreement
    // they can actually reach at the star as the reference for this cut.
    const baseline = judge(goal, pose(f, at, o), 0, 1);
    f.minSpeed = Math.min(0.72, 0.92 * baseline.speed);
  }
  return { i, at, loop, rare, films, goal };
}
function judge(a, b, dt, scale, set, out={}) {
  const direction = bound((1 + (a.vx * b.vx + a.vy * b.vy) / (a.speed * b.speed)) / 2);
  const speed = Math.min(a.speed, b.speed) / Math.max(a.speed, b.speed);
  const gap = Math.hypot(a.x - b.x, a.y - b.y);
  const timing = bound((37.2 * scale - timingError(dt, set)) / (35.4 * scale));
  // Ignore differences below a pixel on a phone and slight stride noise.
  const flow =
    timing *
    bound(direction + 0.002) *
    (0.6 + 0.2 * bound(speed + 0.055) + 0.2 * bound(1 - (gap - 0.003) / 0.19));
  out.flow=flow;out.direction=direction;out.speed=speed;out.gap=gap;return out;
}
export function primary(g) {
  return { x: 0.25 + 0.5 * g.offer.loop, y: 0.78 };
}
function advice(rows, lost) {
  const taps = rows.filter((r) => r.dt !== null);
  if (lost && rows.at(-1).far) return 'safe';
  if (!taps.length || rows.some((r) => r.wrong)) return 'star';
  const bias = taps.reduce((sum, r) => sum + r.dt, 0) / taps.length;
  return bias > 6 ? 'earlier' : bias < -6 ? 'later' : 'smooth';
}

function run(o, copy = false) {
  check(o);
  const { mode, set, seed, pace, air, used } = o;
  const learn = mode === 'learn',
    prod = mode === 'production',
    trick = mode === 'trick';
  const count = learn ? 2 : prod ? 27 : trick ? 3 : 9;
  const scale = pace === 'gentler' ? 4 / 3 : 1;
  const rows = [],
    events = [],
    taps = [],
    anchors = [{ name: 'start', tick: 0 }],
    path = [];
  let held = false,
    anchor = 0,
    live = startFilm(o);
  const g = {
    mode,
    set,
    seed,
    pace,
    air,
    copy,
    count,
    i: 0,
    t: 0,
    tickCount: 0,
    phase: learn || copy ? 'play' : 'ready',
    bank: false,
    chain: 1,
    streak: 0,
    work: 0,
    hits: 0,
    pieces: [],
    misses: 0,
    reminders: used,
    lesson: null,
    signal: null,
    feedback: null,
    lost: false,
    limit: Math.round(54 * scale),
    last: null,
  };
  function prepare() {
    g.offer = offer(o, g.i, live);
    anchors.push({ name: name(g.i), tick: g.offer.at });
    if (learn) {
      g.tickCount = g.offer.at - (g.i ? 136 : 51);
      g.feedback = null;
    }
  }
  function cue(kind) {
    g.signal = { kind, tick: g.tickCount };
  }
  function aligned(next, m, dt) {
    if (!next?.match) return false;
    if (!prod) return Math.abs(dt) <= g.limit;
    const span = Math.round((next.far ? set.far : set.near) * scale);
    return Math.abs(dt) <= span && m.direction >= 0.95 && m.speed >= next.minSpeed && m.gap <= 0.062;
  }
  const ahead={}, metric={}, actualPose={};
  g.live={};g.tiles=[];g.open=[];
  function drawState() {
    const f = g.offer;
    g.t = g.lesson ? f.at - Math.max(0, 51 - g.lesson.age) : g.tickCount;
    g.left = f.at - g.t;
    pose(live,g.t,o,g.live,ahead);
    g.ready = g.left <= 0 && g.phase !== 'end' && g.left >= -g.limit;
    g.open.length=g.tiles.length=f.films.length;
    for(let i=0;i<f.films.length;i++){
      const film=f.films[i], tile=g.tiles[i]??={};
      pose(film,g.t,o,tile,ahead);
      g.open[i]=g.ready && aligned(film,judge(g.live,tile,-g.left,scale,set,metric),-g.left);
    }
    g.piece = Math.min(learn ? 1 : trick ? 2 : 8, prod ? Math.floor(g.i / 3) : g.i);
  }
  // Tap channels are in ten-thousandths of the board. -1 is no press.
  function sample(p) {
    if (copy || learn || trick) return;
    while (anchors[anchor + 1]?.tick <= g.tickCount) anchor++;
    const actual = g.lesson ? pose(live,g.tickCount,o,actualPose,ahead) : g.live;
    {
      const point=nextRow(path,7);
      point[0]=anchor;
      point[1]=g.tickCount - anchors[anchor].tick;
      point[2]=p?.x ?? -1;
      point[3]=p?.y ?? -1;
      point[4]=live.id;
      point[5]=Math.round(10000 * actual.x);
      point[6]=Math.round(10000 * actual.y);
      path.push(point);
    }
  }
  prepare();
  drawState();
  sample(null);
  function parts(required = count) {
    return { pieces: round(g.hits / required), continuity: round(rows.reduce((n, r) => n + r.flow, 0) / required) };
  }
  let kept = 0;
  function finish(lost = false) {
    g.phase = 'end';
    g.lost = lost;
    g.bank = false;
    if (lost) {
      g.streak = g.work = 0;
      g.chain = 1;
    }
    g.tip = learn ? 'learned' : advice(rows, lost);
    g.passed = mode === 'take' && g.hits >= 6 && quality(parts()) >= 0.6;
  }
  function feedback(kind, p, dt) {
    g.feedback = {
      kind,
      x: p ? p.x / 10000 : 0.25 + 0.5 * g.offer.loop,
      y: p ? p.y / 10000 : 0.78,
      dt,
      tick: g.tickCount,
    };
  }
  function resolve(p) {
    const f = g.offer,
      t = g.tickCount,
      dt = t - f.at;
    const side = p ? Number(p.x >= 5000) : -1,
      next = f.films[side];
    const a = pose(live, t, o),
      b = next ? pose(next, t, o) : a;
    const m = judge(a, b, dt, scale, set);
    const hit = aligned(next, m, dt);
    const row = {
      hit,
      dt: p ? dt : null,
      wrong: !!next && !next.match,
      far: !!next?.far,
      flow: hit ? m.flow : 0,
      tick: t,
      id: b.id,
      x: b.x,
      y: b.y,
      speed: b.speed,
      side,
    };
    rows.push(row);
    if (next) {
      live = next;
      events.push({ name: side ? 'right' : 'left', anchor: name(g.i), dt });
    } else live = nextFilm(live);
    g.last = row;
    g.i++;
    if (hit) {
      g.hits++;
      g.streak++;
      g.misses = 0;
    } else {
      g.streak = 0;
      g.misses++;
    }
    g.bank = prod && !copy && g.i % 3 === 0 && g.i < count;
    if (prod || mode==='take') section(g, hit, {pieces: 1, continuity: row.flow}, row.wrong ? 'wrong' : 'miss');
    if (prod) {
      if (hit) {
        g.chain *= next.factor;
        g.work = round(kept + 8 * (g.chain - 1));
      } else {
        kept = g.work;
        g.chain = 1;
      }
    }
    if (!prod || g.i % 3 === 0) g.pieces = [...g.pieces, hit];
    feedback(
      hit ? 'hit' : row.wrong ? 'wrong' : !p ? 'miss' : prod && next.far ? 'lostFar' : 'outside',
      p,
      row.dt
    );
    cue(hit ? (g.bank ? 'piece' : row.far ? 'rare' : 'cut') : 'break');
    if (g.i === count) return finish();
    prepare();
    if (mode === 'take' && !copy && g.misses === 2 && g.reminders < 2) {
      g.reminders++;
      g.lesson = { age: 0, reason: row.wrong ? 'wrong' : 'miss' };
    }
  }
  function advance(p) {
    if (g.phase === 'end') fail();
    g.tickCount++;
    if (g.feedback && g.tickCount - g.feedback.tick > 81) g.feedback = null;
    if (p) taps.push([g.tickCount, p.x, p.y]);
    const dt = g.tickCount - g.offer.at;
    if (dt === 0) cue('meet');
    if (p && dt < -108) {
      events.push({ name: 'early', anchor: name(g.i), dt });
      feedback('early', p, dt);
    } else if (p && dt <= g.limit) resolve(p);
    else if (dt > g.limit) resolve(null);
    drawState();
    sample(p);
  }
  function endLesson() {
    g.lesson = null;
    g.misses = 0;
    g.feedback = null;
    cue('return');
    drawState();
  }
  function step(input = {}) {
    if (g.phase === 'end') return;
    if (input.key === 'bank' && g.bank) return finish();
    const sideKey = input.key === 'ArrowLeft' || input.key === 'ArrowRight';
    if (sideKey && !input.down) input = { x: input.key === 'ArrowLeft' ? 0.25 : 0.75, y: 0.78, down: true };
    const down = !!input.down,
      press = down && !held;
    held = down;
    if (g.phase === 'ready') {
      if (press) {
        g.phase = 'play';
        cue('start');
      }
      return;
    }
    const p =
      press &&
      Number.isFinite(input.x) &&
      Number.isFinite(input.y) &&
      input.x >= 0 &&
      input.x <= 1 &&
      input.y >= line &&
      input.y <= 1
        ? { x: Math.min(9999, Math.floor(input.x * 10000)), y: Math.round(input.y * 10000) }
        : null;
    if (g.lesson || learn) {
      const reminder = g.lesson;
      if (reminder) reminder.age++;
      else g.tickCount = Math.min(g.offer.at, g.tickCount + 1);
      const before = g.left;
      drawState();
      if (before > 0 && g.ready) {
        g.feedback = null;
        cue('meet');
      }
      if (p && Number(p.x >= 5000) !== g.offer.loop) feedback('wrong', p, null);
      else if (p && !g.ready) {
        const dt = -g.left;
        // In the second example a premature switch plays that short
        // approach again. At the star it waits as long as necessary.
        if (learn && g.i === 1 && g.left > 54) {
          g.tickCount = g.offer.at - 136;
          drawState();
        }
        feedback('early', p, dt);
      } else if (p && !reminder) {
        resolve(p);
        drawState();
      }
      if (reminder && ((p && g.ready && Number(p.x >= 5000) === g.offer.loop) || reminder.age >= 150))
        endLesson();
      return;
    }
    advance(p);
  }
  function result({showLength} = {}) {
    // The theatre closes its show at nine. A voluntary earlier bank
    // still owes all nine pictures. Standalone runs keep the full 27.
    const shortened = prod && showLength===9 && g.i<=showLength;
    const score = parts(shortened ? showLength : count),
      q = quality(score),
      done = g.phase === 'end';
    const band = trick && done && g.hits === count ? (q >= 0.95 ? 3 : q >= 0.83 ? 2 : q >= 0.68 ? 1 : 0) : 0;
    const passed =
      done && (prod ? g.hits >= .6 * g.i && g.work > 0 : trick ? band > 0 : learn ? g.hits === count : g.passed);
    let take = null;
    if (done && !copy && (mode === 'take' || (prod && passed && g.i === count))) {
      const end = rows.findLast((r) => r.side >= 0) ?? rows.at(-1);
      const style = {
        exitX: round(end.x),
        exitY: round(end.y),
        exitSpeed: round(end.speed),
        exitTick: end.tick,
        exitAnchor: path[end.tick][0],
        town: end.id,
        timing: round(rows.reduce((s, r) => s + (r.dt ?? 0), 0) / count),
      };
      take = {
        v: 1,
        job: meta.id,
        seed,
        set: { mode, spec: set, pace, air },
        hz: 60,
        ticks: g.tickCount,
        anchors,
        path,
        events,
        parts: score,
        style,
        passed,
      };
    }
    const seconds = (learn ? (g.i === count ? 187 : (g.i ? 187 : 51) - g.left) : g.tickCount) / 60;
    const meanMs = g.hits
      ? Math.round((rows.reduce((n, r) => (r.hit ? n + Math.abs(r.dt) : n), 0) * 1000) / (60 * g.hits))
      : 0;
    return {
      mode,
      passed,
      parts: score,
      take,
      band,
      seconds,
      hits: g.hits,
      attempts: g.i,
      ...showScore(g, meta.parts),
      meanMs,
      tip: g.tip ?? advice(rows, false),
      work: g.work,
      banked: prod && done && !copy && (g.hits >= .6 * g.i || rows.some(r=>r.hit && r.side===0) && rows.some(r=>r.hit && r.side===1)) ? g.work : 0,
      streak: g.streak,
      creditedSeconds: prod && done && !copy ? seconds * (g.hits / g.i) : 0,
      reminders: g.reminders,
    };
  }
  function checkpoint() {
    return {
      v: 1,
      ...o,
      ticks: g.tickCount,
      taps: taps.slice(),
      ready: g.phase === 'ready',
      banked: prod && g.phase === 'end' && !g.lost && g.i < count,
      lesson: g.lesson?.age ?? null,
      learned: learn ? g.i : 0,
    };
  }
  function restore(c) {
    if (
      c.v !== 1 ||
      !uint(c.ticks) ||
      c.ticks > 15000 ||
      !Array.isArray(c.taps) ||
      c.taps.length > c.ticks ||
      typeof c.ready !== 'boolean' ||
      typeof c.banked !== 'boolean' ||
      !uint(c.learned) ||
      c.learned > 2 ||
      (c.lesson !== null && (!uint(c.lesson) || c.lesson >= 150))
    )
      fail();
    if (c.ready && (c.ticks || learn)) fail();
    if (learn) {
      for (let i = 0; i < c.learned; i++) {
        g.tickCount = g.offer.at;
        step({ ...primary(g), down: true });
        held = false;
      }
      if (c.ticks < g.tickCount || c.ticks > g.offer.at) fail();
      g.tickCount = c.ticks;
    } else {
      if (!c.ready) g.phase = 'play';
      let i = 0;
      while (g.tickCount < c.ticks) {
        const entry = c.taps[i];
        if (g.lesson) endLesson();
        let p = null;
        if (entry?.[0] === g.tickCount + 1) {
          const [, x, y] = entry;
          if (!uint(x) || x >= 10000 || !uint(y) || y < 5600 || y > 10000) fail();
          p = { x, y };
          i++;
        }
        advance(p);
      }
      if (g.lesson && c.lesson === null) endLesson();
      if (c.lesson !== null) {
        if (!g.lesson) fail();
        g.lesson.age = c.lesson;
      }
      if (c.banked) step({ key: 'bank' });
    }
    drawState();
    if (!same(checkpoint(), c)) fail();
    g.signal = null;
  }
  return {
    api: {
      view: () => g,
      step,
      done: () => g.phase === 'end',
      result,
      checkpoint,
      releasePress(){ held=false; },
      pause() {
        held = false;
      },
    },
    advance,
    restore,
  };
}
export function create({
  mode = 'take',
  seed = 12,
  set = sets(seed),
  pace = 'standard',
  inherit,
  checkpoint,
  used = 0,
} = {}) {
  set = scoredSet(set ?? sets(seed, 1), mode);
  const sim = run({ mode, seed, set, pace, air: checkpoint?.air ?? sources(inherit), used });
  if (checkpoint) sim.restore(checkpoint);
  return sim.api;
}

// Run every tap again. Checking only the outer schema would let a
// corrupt pose, a swapped town or a forged score become the next entry.
function original(t) {
  if (
    !validate(t) ||
    t.job !== meta.id ||
    !['take', 'production'].includes(t.set.mode) ||
    t.path[0].length !== 7
  )
    fail();
  const { mode, spec: set, pace, air } = t.set;
  const opts = { mode, seed: t.seed, set, pace, air, used: 2 };
  const { api, advance } = run(opts);
  for (let k = 1; k <= t.ticks; k++) {
    const [, , x, y] = t.path[k];
    if (x !== -1 && (!uint(x) || x >= 10000 || !uint(y) || y < 5600 || y > 10000)) fail();
    advance(x === -1 ? null : { x, y });
  }
  if (!sameRecording(api.result().take, t)) fail();
  return opts;
}
export function unpack(t) {
  original(t);
  return { ...t, score: Math.round(quality(t.parts) * 100) };
}

export function replay(t, changed = t.set.spec, { motor, inherit, original: exact = false } = {}) {
  const old = original(t);
  const set = exact ? old.set : changed;
  const o = { ...old, set, seed: set.seed, air: exact ? old.air : sources(inherit, old.air) };
  const { api, advance } = run(o, true);
  // Plan the new meetings from the chosen films, including a deliberate
  // wrong cut and a missed cue. Taps are still relative to those meetings.
  const anchors = [{ name: 'start', tick: 0 }],
    choices = new Map(t.events.filter((e) => e.name !== 'early').map((e) => [e.anchor, e.name]));
  let live = startFilm(o);
  for (let i = 0; i < api.view().count; i++) {
    const f = offer(o, i, live),
      choice = choices.get(name(i));
    anchors.push({ name: name(i), tick: f.at });
    live = choice ? f.films[Number(choice === 'right')] : nextFilm(live);
  }
  const mapped = retime(t, anchors);
  // Resolve against the meeting actually on screen. A tap retimed past
  // its deadline must miss. That leaves the old film running, so the
  // following meeting may no longer be at the predicted absolute tick.
  const commands = anchors.map(() => new Map());
  for (const [i, event] of mapped.events.entries()) {
    const src = t.events[i],
      a = anchors.findIndex((b) => b.name === event.anchor);
    const [, , x, y] = t.path[t.anchors[a].tick + src.dt];
    const dt = event.name === 'early' ? Math.min(event.dt, -109) : event.dt;
    commands[a].set(dt + (motor?.lag ?? 0), { x, y });
  }
  return {
    view: api.view,
    done: api.done,
    result: api.result,
    step(p = {}) {
      do {
        if (api.done()) return;
        const g = api.view();
        advance(commands[g.i + 1].get(g.tickCount + 1 - g.offer.at) ?? null);
      } while (p.key === 'skip');
    },
  };
}

// Recreate a full recording from the compact input trace.
export function rebuild(seed,set,rows){
  const {mode,spec,pace,air}=set;
  const sim=run({mode,seed,set:spec,pace,air,used:2});
  for(const [x,y] of rows)sim.advance(x===-1?null:{x,y});
  return sim.api.result().take;
}
