import { follow, trail } from '../kit/feel.js';
import { grade, toward } from '../kit/curve.js';

export const version = '0.2.0';
export const Hz = 60,
  promotion = 5,
  finale = 4;
const dt = 1 / Hz,
  turn = 2 * Math.PI;
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(x, b));
const wrap = (x) => x - Math.floor(x);
const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
const mean = (a) => a.reduce((s, n) => s + n, 0) / a.length;
const pct = (n) => Math.round(100 * clamp(n));
const windowOf = (s) => (s.pace === 'gentler' ? 4 / 3 : 1);

// Ratios and beat offsets relative to named events. No wall or playback timestamps.
// Each interval's wobble samples go from one knock to the next, in moon radii.
export const hands = {
  steady: {
    moon: {
      betweenKnocks: [
        [-0.32, 0.2],
        [-0.12, -0.35],
        [0.3, -0.13],
        [0.45, 0.2],
        [0.05, 0.38],
        [-0.23, 0.06]
      ],
      releaseFromThird: 0.14,
      knock: [0, 0.96, 2.18]
    },
    bird: { peckGaps: [1, 1.18, 0.94, 1.1], swing: 0.72 },
    fox: { stridesPerBeat: 0.92 },
    lamp: { driftAtPass: 0.07 },
    street: { fromHandoff: [0.42, 0.87, 0.24, 1.05, 0.58, 0.11, 0.72, 0.29] }
  },
  quick: {
    moon: {
      betweenKnocks: [
        [0.9, -0.2],
        [0.14, 0.74],
        [-0.86, 0.45],
        [-0.5, -0.52],
        [0.47, -0.68],
        [0.81, 0.19]
      ],
      releaseFromThird: -0.12,
      knock: [0, 0.72, 1.54]
    },
    bird: { peckGaps: [0.72, 0.94, 0.64, 1], swing: 1.22 },
    fox: { stridesPerBeat: 1.13 },
    lamp: { driftAtPass: 0.24 },
    street: { fromHandoff: [0.06, 0.35, 0.92, 0.18, 0.83, 0.67, 0.14, 0.98] }
  }
};

export function wobble(hand, beat) {
  const a = hands[hand].moon.betweenKnocks;
  const u = wrap(beat) * a.length,
    i = Math.floor(u),
    f = u - i;
  return a[i].map((x, j) => x + (a[(i + 1) % a.length][j] - x) * f);
}

export function create(hand = 'steady', pace = 'standard') {
  const s = { hand, pace, stage: 7, mode: 'play', scores: [], calls: [], cuts: [], events: [] };
  begin(s);
  return s;
}
function begin(s) {
  s.tick = s.age = 0;
  s.mode = 'play';
  s.drag = null;
  s.space = false;
  s.feedback = null;
  s.hits = s.misses = s.idle = 0;
  s.rehearsing = false;
  s.lesson = ['sweep', 'slide', 'lead'][s.stage - 7];
  s.practice = 0;
  s.preview = null;
  if (s.stage === 7) {
    s.calls = [];
    s.beat = 0;
    s.span = 1;
    s.cue = nextCue(s);
  } else if (s.stage === 8) {
    s.live = { town: 0, shift: 0 };
    s.practiceIndex = 0;
    s.cuts = [];
    s.towns = Array.from({ length: 40 }, (_, i) => town(s, i));
  } else {
    const start = s.cuts.at(-1).exit;
    s.head = { x: start.x, y: start.y };
    s.target = { ...s.head };
    s.speed = start.speed;
    s.layers = Array.from({ length: 20 }, () => ({ ...s.head }));
    s.route = route(s);
    s.mark = 1;
    s.litAt = 0;
    s.aimAt = null;
    s.lead = 0;
    s.strain = s.peak = 0;
    s.progress = 0;
    s.shape = s.calm = 0;
    s.still = 0;
    s.held = false;
    s.drift = 1;
    s.knockAt = null;
    s.knocks = 0;
    s.release = null;
  }
}
export const time = (s) => s.tick / Hz;
export const now = (s) => time(s) + s.age / Hz;
function signal(s, kind, value = 0) {
  s.events.push([kind, value]);
}
// Freeze scored time during a lesson. The practice clock can animate a
// demonstration and count three knocks without ever advancing the take.
function teach(s, lesson) {
  cancel(s);
  if (s.stage === 9) {
    s.lead = 0;
    s.target = { ...s.head };
    s.aimAt = null;
  }
  s.lesson = lesson;
  s.practice = 0;
  s.rehearsing = true;
  signal(s, 'teach');
}
function judge(s, hit, offset, kind, lesson) {
  s.feedback = { kind, hit, offset, at: time(s) };
  s.idle = 0;
  if (hit) {
    s.hits++;
    s.misses = 0;
  } else if (++s.misses >= 2) teach(s, lesson);
}
function learned(s) {
  if (s.stage === 8 && s.cuts.length === clues.length) {
    s.lesson = null;
    s.rehearsing = false;
    cancel(s);
    checkFilm(s);
    return;
  }
  if (s.stage === 9) s.litAt = time(s);
  if (s.stage === 7) {
    s.preview = { id: s.cue.id, reply: time(s), joined: 1, apart: 1 };
    // Practising after every pair of expiries still isn't a scored call.
    if (s.calls.length === 32 && !s.calls.some((c) => c.speed > 0)) {
      s.calls.pop();
      s.cue.swept = false;
      s.cue.start = time(s);
      s.cue.at = time(s) + 2;
      s.cue.beat = s.beat = s.cue.at + s.cue.delay;
    }
  }
  s.lesson = null;
  s.idle = s.misses = 0;
  s.feedback = { kind: 'ready', at: time(s) };
  cancel(s);
  signal(s, 'ready');
  s.rehearsing = false;
}
export function aim(s) {
  const target = s.route[Math.min(s.mark + 1, s.route.length - 1)];
  if (s.lesson && distance(target, s.head) < 0.12)
    return { x: s.head.x + (s.head.x > 0.5 ? -0.18 : 0.18), y: s.head.y };
  return target;
}
export const drillKnocks = (s) => (s.rehearsing ? beats(s).map((t) => t * 1.25) : [0.35, 1, 1.65]);
function rehearse(s) {
  s.practice++;
  if (s.lesson !== 'lead' || !s.drag) return;
  const d = s.drag;
  if (d.started && distance(d, aim(s)) <= 0.07 && distance(d, { x: d.x0, y: d.y0 }) >= 0.025) {
    s.still++;
    if (s.still >= 15) {
      s.lesson = 'release';
      s.knocks = s.practice = 0;
    }
  } else s.still = 0;
}
function practiceInput(s, d, up) {
  if (s.lesson === 'sweep') {
    if (d.started && d.y >= s.cue.y && Math.abs(d.x - s.cue.x) <= 0.085 && d.y - d.y0 >= 0.105) d.sent = true;
    if (up && d.sent) learned(s);
  } else if (s.lesson === 'slide') {
    d.shift = clamp((d.x - d.x0) / slideWidth, -1, 1);
    if (up && Math.abs(d.shift + 0.32) < 0.052) learned(s);
  } else if (s.lesson === 'release' && (up || distance(d, aim(s)) > 0.09)) {
    if (up && s.knocks === 3 && distance(d, aim(s)) <= 0.09) learned(s);
    else {
      s.still = 0;
      s.knocks = 0;
      s.lesson = 'lead';
    }
  }
  if (up && s.lesson) {
    s.drag = null;
    s.still = 0;
    s.feedback = { kind: 'again', at: time(s) };
  }
}

function finish(s, parts, complete) {
  const n = s.stage - 7;
  // The weakest component limits the house. A missed release still earns path credit.
  const [a, b, c] = parts.map((v) => v / 100);
  const score = pct(
    s.stage === 8
      ? a * b * (0.35 + 0.65 * c)
      : s.stage === 9
        ? Math.sqrt(a * b) * (0.32 + 0.68 * c)
        : (a * b * c) ** 0.65
  );
  s.scores[n] = { parts, score, passed: complete && score >= 60, pace: s.pace };
  s.mode = s.stage === 9 ? 'hatch' : 'result';
  s.age = 0;
  cancel(s);
  signal(s, 'take', s.stage);
}

export function action(s, key) {
  if (key === 'retry' && ['result', 'hatch', 'end'].includes(s.mode)) {
    s.scores.length = s.stage - 7;
    begin(s);
    signal(s, 'retry', s.stage);
  } else if (key === 'next' && s.mode === 'result') {
    s.mode = 'promote';
    s.age = 0;
    signal(s, 'promotion', s.stage + 1);
  } else if (key === 'next' && s.mode === 'promote') {
    s.stage++;
    begin(s);
  } else if (key === 'next' && s.mode === 'hatch') {
    s.mode = 'end';
    signal(s, 'end');
  }
}

// 7. The troupe leaves a hole between two beats. Meet the falling bead early
// enough for the crowd's delayed reply to fit. The stroke sets the next interval.
const phrases = [
  [0, 1, 2, 3, 7, 6, 5, 4],
  [4, 1, 6, 3, 0, 5, 2, 7],
  [3, 6, 1, 4, 7, 2, 5, 0],
  [5, 3, 4, 2, 7, 1, 6, 0]
];
export function bank(i) {
  return { x: 0.14 + (i % 4) * 0.24, y: i < 4 ? 0.61 : 0.875 };
}
export function setPace(s, pace) {
  if (s.stage === 7 && s.mode === 'play' && pace !== s.pace) {
    s.cue.width *= pace === 'gentler' ? 4 / 3 : 3 / 4;
  }
  s.pace = pace;
}
function nextCue(s) {
  const i = s.calls.length,
    phrase = Math.floor(i / 8);
  const id = phrases[phrase][i % 8],
    h = hands[s.hand];
  const delay = 0.13 + h.street.fromHandoff[id];
  const swing = [0, 0.14, -0.15, 0.08, -0.12, 0.2, -0.19, 0.04][(i + phrase) % 8];
  const length = 3.15 * s.span * (1 + (swing * (phrase + 0.3)) / 3);
  s.beat = Math.max(s.beat + length, time(s) + delay + 1.48);
  const stroke = (0.49 + 0.18 * Math.cos(i * 2.4 + phrase) + 0.08 * phrase) * h.fox.stridesPerBeat;
  const width = toward(0.92, 0.46, grade(phrase)) * windowOf(s);
  return {
    id,
    ...bank(id),
    phrase,
    delay,
    beat: s.beat,
    at: s.beat - delay,
    stroke,
    width,
    start: time(s),
    swept: false
  };
}
export const sweepLength = 0.21;
function callAt(s, x, speed, t) {
  const q = s.cue;
  const offset = t - q.at;
  const joined = clamp(1 - Math.max(0, Math.abs(x - q.x) - 0.056) / 0.082);
  const apart = clamp(1 - Math.abs(offset) / q.width);
  const flow = clamp(1 - Math.abs(Math.log(speed / q.stroke)) / (0.98 * windowOf(s)));
  const gap = q.beat - (s.calls.at(-1)?.reply ?? -2);
  // Two answers sounding together mask a knock, even in a very short phrase.
  const separate = Math.min(apart, clamp((gap + offset - 0.48) / 0.72));
  s.calls.push({ id: q.id, reply: t + q.delay, offset, speed, joined, apart: separate, flow, x });
  q.swept = true;
  s.span = clamp(1 + 0.26 * (0.62 - speed), 0.82, 1.18);
  const hit = joined > 0.5 && separate > 0;
  const kind = joined <= 0.5 ? 'aim' : !hit ? 'miss' : flow < 0.55 ? (speed > q.stroke ? 'slower' : 'faster') : 'clear';
  s.calls.at(-1).hit = hit;
  judge(s, hit, offset, kind, 'sweep');
  signal(s, 'sweep', hit ? joined : 0);
}
export function echoes(s) {
  return hands[s.hand].moon.knock.map((b) => b * 0.29);
}
function street(s) {
  const t = time(s),
    q = s.cue;
  const prev = (s.tick - 1) / Hz;
  if (!q.swept && t > q.at + q.width) {
    s.calls.push({ id: q.id, reply: q.beat, offset: q.width, joined: 0, apart: 0, flow: 0, speed: 0, x: q.x });
    q.swept = true;
    s.span = 1;
    s.calls.at(-1).hit = false;
    if (s.drag && !s.drag.sent) {
      s.drag.sent = true;
      s.drag.missed = q;
    }
    judge(s, false, null, 'miss', 'sweep');
  }
  if (s.calls.length) {
    const beats = echoes(s);
    for (let j = s.calls.length - 1; j >= Math.max(0, s.calls.length - 3); j--) {
      const c = s.calls[j];
      if (c.joined > 0)
        beats.forEach((v, i) => {
          if (prev < c.reply + v && t >= c.reply + v) {
            signal(s, 'knock', i);
            signal(s, c.apart >= 0.55 ? 'chorus' : 'scatter', c.id * 3 + i);
          }
        });
    }
  }
  if (s.lesson) return;
  if (q.swept && s.calls.length < 32) s.cue = nextCue(s);
  if (s.calls.length === 32 && t > s.calls.at(-1).reply + echoes(s).at(-1) + 0.12) {
    if (!s.calls.some((c) => c.speed > 0)) {
      teach(s, 'sweep');
      return;
    }
    const count = s.hits;
    const parts = ['apart', 'flow', 'joined'].map((k) => pct(mean(s.calls.map((c) => c[k]))));
    finish(s, parts, count >= 20);
  }
}

// 8. Each projection is a re-timing of the same closed flight. The underlying
// beat never resets on a cut. Release shifts only the selected projection.
function town(s, i) {
  const h = hands[s.hand],
    j = i % 8;
  const visits = s.calls.filter((c) => c.id === j);
  const handoff = h.street.fromHandoff[j];
  const pace = mean(visits.map((c) => clamp(c.speed || 0.56, 0.25, 1.1)));
  const pause = mean(visits.map((c) => clamp(c.offset, -0.6, 0.6)));
  return {
    tempo: (0.96 + 0.32 * (pace - 0.55) + 0.13 * (0.5 - handoff) + 0.045 * Math.sin(i * 4.8)) * h.fox.stridesPerBeat,
    pause: clamp(0.15 + 0.42 * handoff + 0.32 * pause, 0.08, 0.72),
    offset: wrap(i * 0.38197 + handoff * 0.31 + pause * 0.22)
  };
}
export const clues = [0.8, 0.57, 0.34, 0.11, 0.88, 0.65, 0.42, 0.19, 0.96];
export const filmHeight = 0.7;
export const slideWidth = 0.48;

export function choices(s, count = 3) {
  const i = s.lesson ? s.practiceIndex : s.cuts.length;
  // The two relay towns are always within reach. The other crews travel.
  return [1 + (i % 2), 3 + i * 2, 4 + i * 2].slice(0, count);
}
export function position(hand, u) {
  const a = turn * (u - 0.15),
    h = hands[hand];
  return { x: 0.5 + 0.34 * Math.sin(a), y: 0.5 - 0.2 * Math.cos(a) + 0.022 * h.bird.swing * Math.sin(2 * a) };
}
// A town's projection is monotone. Invert it for the visible slider and
// for an error in real seconds, including each town's varying speed.
function phase(s, town, raw) {
  return raw + (town.pause * Math.sin(turn * raw)) / turn + hands[s.hand].moon.releaseFromThird * 0.06;
}
function rawAt(s, town, beat) {
  let u = beat;
  for (let i = 0; i < 6; i++) u -= (phase(s, town, u) - beat) / (1 + town.pause * Math.cos(turn * u));
  return u;
}
function frameAt(s, film, t) {
  const town = s.towns[film.town];
  const raw =
    s.lesson === 'slide'
      ? rawAt(s, town, clues[s.practiceIndex]) + (film === s.live ? 0 : 0.32 + film.shift)
      : (t * town.tempo) / 15.05 + town.offset + film.shift;
  const beat = phase(s, town, raw);
  return { ...position(s.hand, beat), beat, raw };
}
export function alignX(s, d) {
  if (s.lesson) return d.x0 - 0.32 * slideWidth;
  const a = frameAt(s, s.live, time(s)),
    b = frameAt(s, d, time(s));
  const shift = rawAt(s, s.towns[d.town], a.beat) - b.raw + d.shift;
  const nearest = d.x0 + slideWidth * (shift - Math.round(shift - d.shift));
  return nearest < 0.035 ? nearest + slideWidth : nearest > 0.965 ? nearest - slideWidth : nearest;
}
export function frame(s, film, t = time(s)) {
  const a = frameAt(s, film, t);
  const town = s.towns[film.town];
  const b = position(s.hand, phase(s, town, a.raw + (0.03 * town.tempo) / 15.05));
  const vx = (b.x - a.x) / 0.03,
    vy = (b.y - a.y) / 0.03;
  return { ...a, vx, vy, speed: Math.hypot(vx, vy) };
}
export function match(s, film, t = time(s)) {
  const a = frame(s, s.live, t),
    b = frame(s, film, t);
  const direction = clamp((1 + (a.vx * b.vx + a.vy * b.vy) / (a.speed * b.speed)) / 2);
  const motion = Math.min(a.speed, b.speed) / Math.max(a.speed, b.speed);
  const closeness = clamp(1 - distance(a, b) / (0.195 * windowOf(s)));
  const flow = closeness * direction * (0.55 + 0.45 * motion);
  const delta = wrap(b.beat - clues[s.lesson ? s.practiceIndex : s.cuts.length] + 0.5) - 0.5;
  const clue = Math.abs(delta) <= 0.081 * windowOf(s);
  return { flow, clue, delta, exit: b };
}
function missedPicture(s) {
  s.practiceIndex = s.cuts.length;
  judge(s, false, null, 'noClue', 'slide');
}
function project(s) {
  if (!s.drag?.moved && ++s.idle >= 4 * Hz) return missedPicture(s);
  if (!s.drag) return;
  const end = clues[s.cuts.length] + 0.081 * windowOf(s);
  const passed = (t) => Math.floor(frameAt(s, s.live, t).beat - end);
  if (passed(time(s)) > passed(time(s) - dt)) missedPicture(s);
}
function cut(s, d, t) {
  if (!d.moved) return missedPicture(s);
  const film = { town: d.town, shift: d.shift };
  const m = match(s, film, t);
  const town = s.towns[d.town];
  const offset = ((m.exit.raw - rawAt(s, town, m.exit.beat - m.delta)) * 15.05) / town.tempo;
  const hit = m.flow >= 0.5 && m.clue;
  s.practiceIndex = s.cuts.length;
  s.live = film;
  s.cuts.push({ ...film, ...m, hit, offset, at: t });
  judge(s, hit, offset, m.flow < 0.5 ? 'glass' : hit ? 'seam' : 'noClue', 'slide');
  signal(s, hit ? 'cut' : 'glass');
  if (!s.lesson) checkFilm(s);
}
function checkFilm(s) {
  if (s.cuts.length !== clues.length) return;
  const towns = new Set(s.cuts.map((c) => c.town)).size;
  const found = s.cuts.filter((c) => c.clue).length;
  const parts = [pct(mean(s.cuts.map((c) => c.flow))), pct(found / clues.length), pct(towns / clues.length)];
  finish(s, parts, found >= 6 && towns >= 5);
}

// 9. The route is resampled by distance. Only forward progress to the next
// lantern earns credit. The shape and drift integrals have no idle-time term.
function route(s) {
  const r = [{ ...s.head }];
  const a = r[0];
  const side = a.x > 0.55 ? -1 : 1;
  const across = side === 1 ? 0.86 : 0.14;
  const cx = side === 1 ? 0.59 : 0.41;
  const cy = 0.388;
  s.centre = { x: cx, y: cy };
  for (let i = 1; i <= 60; i++) {
    const u = i / 60;
    r.push({
      x: a.x + (across - a.x) * u,
      y: a.y + (0.49 - a.y) * u + 0.19 * Math.sin(Math.PI * u) + 0.034 * Math.sin(turn * 2 * u)
    });
  }
  for (let i = 1; i <= 150; i++) {
    const u = i / 150,
      angle = 0.36 - (1.5 * Math.PI + 0.36) * u;
    const radius = 0.29 - 0.15 * u * u;
    r.push({ x: cx + side * radius * Math.cos(angle), y: cy + radius * Math.sin(angle) });
  }
  const points = [r[0]];
  let left = 0.068;
  for (let i = 1; i < r.length; i++) {
    const p = r[i - 1],
      q = r[i],
      d = distance(p, q);
    if (d >= left) {
      points.push({ x: p.x + ((q.x - p.x) * left) / d, y: p.y + ((q.y - p.y) * left) / d });
      left += 0.068;
    }
    left -= d;
  }
  if (distance(points.at(-1), r.at(-1)) < 0.032) points.pop();
  points.push(r.at(-1));
  return points;
}
export function moon(s) {
  const h = hands[s.hand];
  const [dx, dy] = wobble(s.hand, (time(s) * h.fox.stridesPerBeat) / 4 + h.moon.releaseFromThird);
  return { x: s.centre.x + 0.115 * dx * s.drift, y: s.centre.y + 0.094 * dy * s.drift };
}
export const releaseWindow = (s) => 0.64 * windowOf(s);
export function beats(s) {
  return hands[s.hand].moon.knock.map((v) => 0.7 + v * 1.24);
}
export const reach = 0.042;
function walk(s) {
  const d = s.drag,
    h = hands[s.hand],
    t = time(s);
  if (d) {
    if (distance(d, d.rest) > 0.012) {
      d.rest = { x: d.x, y: d.y };
      s.still = 0;
    } else s.still += dt;
  } else s.still = 0;
  s.held = s.space || (!!d && s.still >= 0.24);
  s.drift = follow(s.drift, s.held ? 0.02 : 1, dt, s.held ? 4.6 : 1.85);
  if (s.mark !== s.route.length && s.lead && s.aimAt === null && distance(s.target, aim(s)) <= reach) s.aimAt = t;
  if (s.mark === s.route.length) {
    if (s.knockAt === null && (d || s.space)) s.knockAt = t;
    if (s.knockAt !== null) {
      const k = beats(s);
      if (s.knocks < 3 && t - s.knockAt >= k[s.knocks]) signal(s, 'knock', s.knocks++);
      if (t - s.knockAt > k[2] + 1.4) {
        s.knocks = 0;
        s.knockAt = t;
        judge(s, false, null, 'missLift', 'lead');
      }
    }
  } else if (s.lead) {
    const dest = s.route[s.mark],
      gap = distance(s.head, s.target);
    const stride = h.bird.peckGaps[Math.floor(t) % 4];
    const pace = clamp(gap * 0.215, 0.0145, 0.124) * (1 + 0.08 * Math.sin((turn * t) / stride));
    s.speed = follow(s.speed, pace, dt, 3.6);
    if (gap > 0) {
      const f = Math.min(1, (s.speed * dt) / gap);
      for (const k of ['x', 'y']) s.head[k] += (s.target[k] - s.head[k]) * f;
    }
    const len = distance(s.route[s.mark - 1], dest);
    const progress = clamp(1 - (distance(s.head, dest) - reach) / len);
    const gain = Math.max(0, progress - s.progress) / (s.route.length - 1);
    if (gain > 0) s.idle = 0;
    s.progress = Math.max(s.progress, progress);
    const [dx, dy] = wobble(s.hand, (t * h.fox.stridesPerBeat) / 4 + h.moon.releaseFromThird);
    const error = Math.hypot(dx, dy) * s.drift;
    s.peak = Math.max(s.peak, s.strain);
    s.calm += gain * clamp(1 - error * 1.75);
    if (progress >= 1) {
      s.shape += clamp(1 - Math.max(0, s.peak - 0.043) / 0.066) / (s.route.length - 1);
      s.peak = 0;
      const offset = s.aimAt === null ? null : s.aimAt - s.litAt - 0.4;
      judge(s, true, offset, 'lit', 'lead');
      s.litAt = t;
      s.aimAt = null;
      s.mark++;
      s.progress = 0;
      signal(s, 'light', s.mark);
      if (s.mark === s.route.length) s.target = { ...s.head };
    }
  }
  if (s.knockAt === null && ++s.idle >= 4 * Hz) {
    judge(s, false, null, s.mark === s.route.length ? 'missLift' : 'reach', 'lead');
  }
  for (let i = 0; i < s.layers.length; i++) {
    const p = s.layers[i];
    for (const k of ['x', 'y']) p[k] = trail(p[k], s.head[k], dt, 0.065 + i * 0.082);
  }
  s.strain = Math.max(...s.layers.map((p) => distance(s.head, p)));
}
function drop(s, t = time(s)) {
  if (s.mark !== s.route.length || s.knockAt === null) return;
  // Lifting to reposition before the first knock only restarts the count.
  if (!s.knocks) {
    s.knockAt = null;
    judge(s, false, null, 'missLift', 'lead');
    return;
  }
  const offset = t - s.knockAt - beats(s)[2];
  const hit = Math.abs(offset) < releaseWindow(s);
  judge(s, hit, offset, hit ? 'released' : 'missLift', 'lead');
  if (s.lesson) return;
  s.release = { offset, moon: moon(s) };
  finish(s, [pct(s.shape), pct(s.calm), pct(1 - Math.abs(offset) / releaseWindow(s))], true);
}

export function cancel(s) {
  if (s.lesson === 'release') s.lesson = 'lead';
  s.drag = null;
  s.space = false;
  s.still = 0;
  if (s.stage === 9) {
    s.knockAt = null;
    s.knocks = 0;
    s.held = false;
  }
}

// Same normalized pointer events on cloth and in Node. One captured pointer.
// count is the number of visible incoming pictures when the press began.
export function input(s, type, x = 0, y = 0, count = 3, fraction = 0) {
  const t = time(s) + fraction;
  if (s.mode !== 'play') return;
  if (type === 'cancel') {
    cancel(s);
    return;
  }
  if (type === 'hold' || type === 'free') {
    if (s.stage === 9 && !s.lesson) {
      if (s.space && type === 'free') drop(s, t);
      s.space = type === 'hold';
    }
    return;
  }
  if (!Number.isFinite(x + y)) return;
  x = clamp(x);
  y = clamp(y);
  if (type === 'down') {
    if (s.drag) return;
    if (s.stage === 8 && y < filmHeight) return;
    if (s.stage === 7 && !s.lesson && s.cue.swept) return;
    const d = (s.drag = { x, y, x0: x, y0: y, t, last: t, rest: { x, y } });
    if (s.stage === 7) d.started = Math.abs(x - s.cue.x) <= 0.09 && Math.abs(y - s.cue.y + sweepLength) <= 0.095;
    if (s.lesson === 'sweep' && !d.started) s.drag = null;
    if (s.stage === 8) {
      d.town = choices(s, count)[Math.min(count - 1, Math.floor(x * count))];
      d.shift = 0;
      if (s.lesson && d.town !== choices(s, count)[1]) s.drag = null;
    }
    if (s.stage === 9) {
      if (s.lesson) {
        d.started = distance(d, s.head) < 0.09;
        if (!d.started) s.drag = null;
        return;
      }
      s.lead = 1;
      s.target = { x, y };
    }
    return;
  }
  const d = s.drag;
  if (!d) return;
  if (s.lesson) {
    d.x = x;
    d.y = y;
    practiceInput(s, d, type === 'up');
    return;
  }
  // A stroke crossing after expiry belongs to the old crowd. Show how
  // late it was, but do not spend the next cue or award a second reply.
  if (d.missed && d.y < d.missed.y && y >= d.missed.y && y - d.y0 >= 0.105) {
    const f = (d.missed.y - d.y) / (y - d.y);
    if (s.feedback) s.feedback.offset = Math.max(d.missed.width, d.last + f * (t - d.last) - d.missed.at);
    d.missed = null;
  }
  if (s.stage === 7 && !d.sent && !s.cue.swept) {
    if (y < d.y0) {
      d.y0 = y;
      d.t = t;
    }
    // A press can wait for the light. Measure speed from actual movement.
    if (!d.moved && y - d.y0 <= 0.012) d.t = t;
    if (!d.moved && y - d.y0 > 0.012) {
      if (t - d.last > 0.09 && y - d.y0 < 0.08) d.t = t - dt;
      else if (y > d.y && t - d.last <= 0.09) d.t = d.last - ((d.y - d.y0) * (t - d.last)) / (y - d.y);
      d.moved = true;
    }
    if (y >= s.cue.y && d.y < s.cue.y && y - d.y0 >= 0.105) {
      const f = (s.cue.y - d.y) / (y - d.y);
      const at = d.last + f * (t - d.last);
      d.sent = true;
      callAt(s, d.x + f * (x - d.x), (s.cue.y - d.y0) / Math.max(0.05, at - d.t), at);
    }
  }
  d.last = t;
  if (s.stage === 8) {
    d.shift = clamp((x - d.x0) / slideWidth, -1, 1);
    // Small corrections keep a grip active even before the slide is
    // wide enough to count as a deliberate switch.
    if (Math.abs(x - d.rest.x) > 0.002) {
      d.rest.x = x;
      s.idle = 0;
    }
    if (Math.abs(x - d.x0) > 0.008) d.moved = true;
  }
  if (s.stage === 9 && s.mark < s.route.length && !s.space) s.target = { x, y };
  d.x = x;
  d.y = y;
  if (type === 'up') {
    if (s.stage === 8) cut(s, d, t);
    if (s.stage === 9 && !s.space) drop(s, t);
    s.drag = null;
    s.still = 0;
  }
}

export function step(s) {
  if (s.mode === 'play') {
    if (s.lesson) {
      rehearse(s);
      if (s.lesson === 'release' && s.knocks < 3 && s.practice >= Hz * drillKnocks(s)[s.knocks]) {
        signal(s, 'practiceKnock', s.knocks++);
      }
      return;
    }
    s.tick++;
    if (s.stage === 7) street(s);
    if (s.stage === 8) {
      if (s.cuts.length === clues.length) checkFilm(s);
      else project(s);
    }
    if (s.stage === 9) walk(s);
  } else if (s.mode === 'promote' || s.mode === 'hatch') {
    s.age++;
    if (s.mode === 'hatch') {
      echoes(s).forEach((beat, i) => {
        if (s.age === Math.round((2.1 + beat) * Hz)) signal(s, 'chick', i);
      });
    }
    if (s.age >= Hz * (s.mode === 'promote' ? promotion : finale)) action(s, 'next');
  }
}

// Store only a completed input boundary. A clipped write or changed format
// fails closed to a fresh ticket. This checksum detects damage, not cheating.
function checksum(value) {
  const data = JSON.stringify(value);
  let n = 0;
  for (let i = 0; i < data.length; i++) n = (Math.imul(n, 31) + data.charCodeAt(i)) >>> 0;
  return n;
}
export function saveState(s, best) {
  const run = { ...s, drag: null, space: false, events: [] };
  cancel(run);
  const body = { version, run, best };
  return { ...body, check: checksum(body) };
}
export function restore(data) {
  if (!data || ![version, '0.1.0'].includes(data.version)) return null;
  const { run: s, best, check } = data;
  if (
    !s ||
    !best ||
    check !== checksum({ version: data.version, run: s, best }) ||
    !Object.hasOwn(hands, s.hand) ||
    ![7, 8, 9].includes(s.stage) ||
    !['play', 'result', 'promote', 'hatch', 'end'].includes(s.mode) ||
    ![s.scores, s.calls, s.cuts].every(Array.isArray)
  )
    return null;
  if (s.stage >= 8 && (s.calls.length !== 32 || s.towns?.length !== 40)) return null;
  if (s.stage === 9 && (s.cuts.length !== 9 || !s.route?.length || s.layers?.length !== 20)) return null;
  if (data.version === '0.1.0') {
    // Preserve old takes, downstream inheritance, progress and all personal bests.
    s.calls.forEach((c) => (c.hit = c.joined > 0.5 && c.apart > 0));
    s.cuts.forEach((c) => (c.hit = c.flow >= 0.5 && c.clue));
    s.hits = s.stage === 9 ? s.mark - 1 : (s.stage === 7 ? s.calls : s.cuts).filter((c) => c.hit).length;
    s.misses = s.idle = s.practice = 0;
    s.rehearsing = false;
    s.lesson = s.mode === 'play' ? ['sweep', 'slide', 'lead'][s.stage - 7] : null;
    s.preview = s.feedback = s.aimAt = null;
    s.practiceIndex = Math.min(8, s.cuts.length);
    s.litAt = time(s);
    if (s.stage === 7) {
      Object.assign(s.cue, bank(s.cue.id));
      const extra = Math.max(0, time(s) + 2 - s.cue.at);
      s.cue.at += extra;
      s.cue.beat = s.beat += extra;
    }
  }
  return { run: s, best };
}
