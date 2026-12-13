import { follow, trail } from '../kit/feel.js';
import { grade, toward } from '../kit/curve.js';

export const version = '0.3.0';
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
function begin(s, reminders = 0) {
  s.reminders = reminders;
  s.reason = null;
  s.tick = s.age = 0;
  s.mode = 'play';
  s.drag = null;
  s.space = false;
  s.feedback = null;
  s.hits = s.misses = s.idle = 0;
  s.rehearsing = false;
  s.lesson = ['sweep', 'town', 'lead'][s.stage - 7];
  s.practice = 0;
  s.preview = null;
  if (s.stage === 7) {
    s.calls = [];
    s.beat = 0;
    s.span = 1;
    s.cue = nextCue(s);
  } else if (s.stage === 8) {
    s.cuts = [];
    s.towns = Array.from({ length: 40 }, (_, i) => town(s, i));
    s.live = filmAt(s, 0, 0.15, 0);
    prepareCut(s, true);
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
    s.closeLegs = 0;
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
function teach(s, lesson, kind) {
  cancel(s);
  if (s.stage === 9) {
    s.lead = 0;
    s.target = { ...s.head };
    s.aimAt = null;
  }
  s.reason = kind;
  s.reminders++;
  s.lesson = lesson;
  s.practice = 0;
  s.rehearsing = true;
  signal(s, 'teach');
}
function judge(s, hit, offset, kind, lesson, point = s.drag) {
  s.feedback = { kind, hit, offset, at: time(s), x: point?.x, y: point?.y };
  s.idle = 0;
  if (hit) {
    s.hits++;
    s.misses = 0;
  } else {
    s.misses++;
    if (s.misses === 2 && s.reminders < 2 && lesson) teach(s, lesson, kind);
  }
}
function learned(s) {
  if (s.stage === 9) s.litAt = time(s);
  if (s.stage === 8 && !s.rehearsing) {
    // Begin the live run at the pose the player actually selected.
    const picked = s.offer.films[s.offer.side];
    s.live = filmAt(s, picked.town, frame(s, picked, filmTime(s)).beat, time(s));
    prepareCut(s);
  }
  if (s.stage === 7 && s.rehearsing) s.cue = nextCue(s);
  if (s.stage === 7 && !s.rehearsing) {
    s.preview = { id: s.cue.id, reply: time(s), joined: 1, apart: 1 };
  }
  s.lesson = s.reason = null;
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
export const drillKnocks = () => [0.35, 1, 1.65];
function rehearse(s) {
  s.practice++;
  // Reminders show one example. No further input is required to return.
  if (s.rehearsing && s.practice >= 2.5 * Hz) return learned(s);
  if (s.lesson !== 'lead' || !s.drag) return;
  const d = s.drag;
  if (d.started && distance(d, aim(s)) <= 0.07 && distance(d, { x: d.x0, y: d.y0 }) >= 0.025) {
    s.still++;
    if (s.still >= 15) {
      if (s.rehearsing) return learned(s);
      s.lesson = 'release';
      s.knocks = s.practice = 0;
    }
  } else s.still = 0;
}
function practiceInput(s, d, up) {
  if (s.lesson === 'sweep') {
    if (d.started && d.y >= s.cue.y && Math.abs(d.x - s.cue.x) <= 0.102 && d.y - d.y0 >= 0.105) d.sent = true;
    if (up && d.sent) learned(s);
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

// Each part is shown as points earned out of its budget. A miss never
// scales down the value of another cue. The total is exactly the printed sum.
export const precision = (s) => (s.stage === 7 ? 0.49 : 0.62) * windowOf(s);
// Treat samples within 30 ms of centre as simultaneous.
function accuracy(s, offset) {
  const limit = precision(s);
  return clamp((limit - Math.abs(offset)) / (limit - 0.03 * windowOf(s)));
}
export const budgets = { 7: [45, 55], 8: [45, 55], 9: [20, 20, 60] };
function finish(s, parts, complete) {
  const n = s.stage - 7;
  const points = parts.map((v, j) => Math.round((v * budgets[s.stage][j]) / 100));
  const score = points.reduce((sum, v) => sum + v, 0);
  s.scores[n] = { parts, points, score, passed: complete && score >= 60, pace: s.pace };
  s.mode = s.stage === 9 ? 'hatch' : 'result';
  s.age = 0;
  cancel(s);
  signal(s, 'take', s.stage);
}

export function action(s, key) {
  if (key === 'retry' && ['result', 'hatch', 'end'].includes(s.mode)) {
    s.scores.length = s.stage - 7;
    begin(s, s.reminders);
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
  [1, 4, 6, 3, 0, 5, 2, 7],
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
function section(s, i) {
  // A 0.2 save can already have called bank 4 first in round two.
  if (i === 9 && s.calls[8]?.id === 4) return 1;
  return phrases[Math.floor(i / 8)]?.[i % 8];
}
export function upcoming(s) {
  const id = section(s, s.calls.length + (s.cue.swept ? 0 : 1));
  return id === undefined ? null : bank(id);
}
function nextCue(s) {
  const i = s.calls.length,
    phrase = Math.floor(i / 8);
  const id = section(s, i),
    h = hands[s.hand];
  const delay = 0.13 + h.street.fromHandoff[id];
  const swing = [0, 0.14, -0.15, 0.08, -0.12, 0.2, -0.19, 0.04][(i + phrase) % 8];
  const length = [3.15, 3.56, 2.82, 3.37][phrase] * s.span * (1 + (swing * (phrase + 0.3)) / 3);
  s.beat = Math.max(s.beat + length, time(s) + delay + 2.1);
  const travel = 0.415 + 0.055 * Math.cos(i * 2.4 + phrase);
  const width = toward(0.94, 0.66, grade(phrase)) * windowOf(s);
  return {
    id,
    ...bank(id),
    phrase,
    delay,
    beat: s.beat,
    at: s.beat - delay,
    stroke: sweepLength / travel,
    width,
    start: time(s),
    swept: false
  };
}
export const sweepLength = 0.21;
function callAt(s, x, speed, t, duration) {
  const q = s.cue;
  const offset = t - q.at;
  const hit = duration >= dt && Math.abs(x - q.x) <= 0.102 && Math.abs(offset) <= q.width;
  const joined = hit ? clamp(1 - Math.max(0, Math.abs(x - q.x) - 0.056) / 0.1) : 0;
  const apart = hit ? accuracy(s, offset) : 0;
  s.calls.push({ id: q.id, reply: t + q.delay, offset, speed, joined, apart, hit, x });
  q.swept = true;
  s.span = clamp(1 + 0.26 * (0.62 - speed), 0.82, 1.18);
  const kind = hit ? 'clear' : Math.abs(x - q.x) > 0.102 ? 'aim' : 'miss';
  judge(s, hit, offset, kind, s.calls.length < 32 ? 'sweep' : null, { x, y: q.y });
  signal(s, 'sweep', joined);
}
export function echoes(s) {
  return hands[s.hand].moon.knock.map((b) => b * 0.29);
}
function street(s) {
  const t = time(s),
    q = s.cue;
  const prev = (s.tick - 1) / Hz;
  const sweepAt = q.at - sweepLength / q.stroke;
  if (!q.swept && prev < sweepAt && t >= sweepAt) signal(s, 'fall');
  if (!q.swept && t > q.at + q.width) {
    s.calls.push({ id: q.id, reply: q.beat, offset: q.width, joined: 0, apart: 0, flow: 0, speed: 0, x: q.x });
    q.swept = true;
    s.span = 1;
    s.calls.at(-1).hit = false;
    if (s.drag && !s.drag.sent) {
      s.drag.sent = true;
      s.drag.missed = q;
    }
    judge(s, false, null, 'miss', s.calls.length < 32 ? 'sweep' : null, q);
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
    finish(s, [pct(s.hits / 32), pct(mean(s.calls.map((c) => (c.hit ? c.apart : 0))))], s.hits >= 20);
  }
}

// 8. Schedule the next town to meet the live fox on the same path.
// The other fox runs the opposite way. A cut keeps the actual moving film.
function town(s, i) {
  const h = hands[s.hand],
    j = i % 8;
  const visits = s.calls.filter((c) => c.id === j);
  const handoff = h.street.fromHandoff[j];
  const pace = mean(visits.map((c) => clamp(c.speed || 0.56, 0.25, 1.1)));
  const pause = mean(visits.map((c) => clamp(c.offset, -0.6, 0.6)));
  const tempo =
    (0.96 + 0.32 * (pace - 0.55) + 0.13 * (0.5 - handoff) + 0.045 * Math.sin(i * 4.8)) * h.fox.stridesPerBeat;
  return {
    tempo: 1.06 + 0.22 * Math.tanh((tempo - 1) * 2),
    pause: clamp(0.15 + 0.42 * handoff + 0.32 * pause, 0.08, 0.72),
    offset: wrap(i * 0.38197 + handoff * 0.31 + pause * 0.22)
  };
}
export const filmHeight = 0.56;
export const pieces = 9;
export const cutWindow = (s) => 0.9 * windowOf(s);
// Show the final approach once, then hold the matching picture until chosen.
export const filmTime = (s) => (s.lesson ? s.offer.at - Math.max(0, 0.85 - s.practice / Hz) : time(s));
const cycle = 14.2;
export function choices(s) {
  return s.offer.films.map((f) => f.town);
}
export function position(hand, u) {
  const a = turn * (u - 0.15),
    h = hands[hand];
  return { x: 0.5 + 0.34 * Math.sin(a), y: 0.5 - 0.2 * Math.cos(a) + 0.022 * h.bird.swing * Math.sin(2 * a) };
}
// Invert each monotone projection so both foxes reach the star together.
function phase(s, town, raw) {
  return raw + (town.pause * Math.sin(turn * (raw - 0.15))) / turn + hands[s.hand].moon.releaseFromThird * 0.06;
}
function rawAt(s, town, beat) {
  let u = beat;
  for (let i = 0; i < 6; i++) u -= (phase(s, town, u) - beat) / (1 + town.pause * Math.cos(turn * (u - 0.15)));
  return u;
}
function filmAt(s, id, beat, t) {
  const town = s.towns[id];
  return { town: id, shift: rawAt(s, town, beat) - (t * town.tempo) / cycle - town.offset };
}
function prepareCut(s, practice = false) {
  const i = s.cuts.length;
  const town = s.towns[s.live.town];
  const a = frame(s, s.live);
  // The two centre crossings are half an orbit apart. Leave room to
  // read the new pictures even if the last switch was very early.
  const beat = Math.ceil((a.beat + 0.17 - 0.15) * 2) / 2 + 0.15;
  const at = time(s) + ((rawAt(s, town, beat) - a.raw) * cycle) / town.tempo;
  const side = [1, 0, 1, 1, 0, 0, 1, 0, 1][i] ^ (s.hand === 'quick' ? 1 : 0);
  const first = practice ? 19 : 1 + i * 2;
  const films = [0, 1].map((j) => filmAt(s, first + j, beat + (j === side ? 0 : 0.5), at));
  s.offer = { side, at, beat, films };
}
function frameAt(s, film, t) {
  const town = s.towns[film.town];
  const raw = (t * town.tempo) / cycle + town.offset + film.shift;
  const beat = phase(s, town, raw);
  return { ...position(s.hand, beat), beat, raw };
}
export function frame(s, film, t = time(s)) {
  const a = frameAt(s, film, t);
  const town = s.towns[film.town];
  const b = position(s.hand, phase(s, town, a.raw + (0.03 * town.tempo) / cycle));
  const vx = (b.x - a.x) / 0.03,
    vy = (b.y - a.y) / 0.03;
  return { ...a, vx, vy, speed: Math.hypot(vx, vy) };
}
export function match(s, film, t = time(s)) {
  const a = frame(s, s.live, t),
    b = frame(s, film, t);
  const direction = clamp((1 + (a.vx * b.vx + a.vy * b.vy) / (a.speed * b.speed)) / 2);
  const motion = Math.min(a.speed, b.speed) / Math.max(a.speed, b.speed);
  const offset = t - s.offer.at;
  const close = clamp(1 - distance(a, b) / 0.19);
  const timing = accuracy(s, offset);
  const flow = timing * direction * (0.6 + 0.2 * motion + 0.2 * close);
  return { flow, offset, exit: b };
}
function cut(s, side, t, point) {
  const film = s.offer.films[side];
  const chosen = side === s.offer.side;
  const m = match(s, film ?? s.live, t);
  const hit = chosen && Math.abs(m.offset) <= cutWindow(s);
  const offset = film ? m.offset : null;
  if (film) s.live = film;
  s.cuts.push({ ...s.live, exit: m.exit, flow: hit ? m.flow : 0, hit, offset, at: t, chosen });
  const more = s.cuts.length < pieces;
  const kind = hit ? 'seam' : film && !chosen ? 'wrongTown' : 'missPiece';
  if (more) prepareCut(s);
  judge(s, hit, offset, kind, more ? 'town' : null, point);
  signal(s, hit ? 'cut' : 'glass');
  if (!more) finishFilm(s);
}
function finishFilm(s) {
  finish(s, [pct(s.hits / pieces), pct(mean(s.cuts.map((c) => (c.hit ? c.flow : 0))))], s.hits >= 6);
}
function project(s) {
  if (time(s) - dt < s.offer.at && time(s) >= s.offer.at) signal(s, 'meet');
  if (time(s) > s.offer.at + cutWindow(s)) cut(s, -1, time(s), { x: 0.25 + 0.5 * s.offer.side, y: 0.78 });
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
        judge(s, false, null, 'missLift', 'count');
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
      if (s.peak <= 0.043 && s.closeLegs !== null) s.closeLegs++;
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
    judge(
      s,
      false,
      null,
      s.mark === s.route.length ? 'missLift' : 'reach',
      s.mark === s.route.length ? 'count' : 'lead'
    );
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
    judge(s, false, null, 'missLift', 'count');
    return;
  }
  const offset = t - s.knockAt - beats(s)[2];
  const hit = Math.abs(offset) < releaseWindow(s);
  judge(s, hit, offset, hit ? 'released' : 'missLift', null, s.drag ?? s.head);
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
    if (s.lesson !== 'count') s.knocks = 0;
    s.held = false;
  }
}

// Same normalized pointer events on cloth and in Node. One captured pointer.
// The fifth argument remains for tapes from the old variable town layout.
export function input(s, type, x = 0, y = 0, _count = 2, fraction = 0) {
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
    if (s.stage === 8) {
      if (y < filmHeight) return;
      const side = x < 0.5 ? 0 : 1;
      if (!s.lesson && t < s.offer.at - 1.8) {
        // A finger arriving after a missed picture cannot spend the next one.
        s.feedback = { kind: 'earlyTown', hit: false, offset: t - s.offer.at, at: time(s), x, y };
      } else if (!s.lesson) cut(s, side, t, { x, y });
      else if (side === s.offer.side) learned(s);
      else s.feedback = { kind: 'wrongTown', at: time(s) };
      return;
    }
    if (s.stage === 7 && !s.lesson && s.cue.swept) return;
    const d = (s.drag = { x, y, x0: x, y0: y, t, last: t, rest: { x, y } });
    if (s.stage === 7) d.started = y < s.cue.y;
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
    // Measure actual movement, including a sparse down/up pair.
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
      callAt(s, d.x + f * (x - d.x), (s.cue.y - d.y0) / Math.max(0.05, at - d.t), at, at - d.t);
    }
  }
  d.last = t;
  if (s.stage === 9 && s.mark < s.route.length && !s.space) s.target = { x, y };
  d.x = x;
  d.y = y;
  if (type === 'up') {
    if (s.stage === 9 && !s.space) drop(s, t);
    s.drag = null;
    s.still = 0;
  }
}

export function step(s) {
  if (s.mode === 'play') {
    if (s.lesson) {
      rehearse(s);
      if (
        (s.lesson === 'release' || s.lesson === 'count') &&
        s.knocks < 3 &&
        s.practice >= Hz * drillKnocks(s)[s.knocks]
      ) {
        signal(s, 'practiceKnock', s.knocks++);
      }
      return;
    }
    s.tick++;
    if (s.stage === 7) street(s);
    if (s.stage === 8) project(s);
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
  if (!data || ![version, '0.2.0', '0.1.0'].includes(data.version)) return null;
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
  if (!Number.isInteger(s.tick) || s.tick < 0 || !Array.isArray(s.events) || typeof best !== 'object') return null;
  if (s.calls.length > 32 || s.cuts.length > pieces || s.scores.length !== s.stage - 7 + Number(s.mode !== 'play'))
    return null;
  if (s.stage === 7 && !s.cue) return null;
  if (s.stage === 8 && (!s.live || (s.mode === 'play' && data.version === version && s.offer?.films?.length !== 2)))
    return null;
  if (s.stage >= 8 && (s.calls.length !== 32 || s.towns?.length !== 40)) return null;
  if (s.stage === 9 && (s.cuts.length !== 9 || !s.route?.length || s.layers?.length !== 20)) return null;
  if (data.version === '0.1.0') {
    // Preserve old takes, downstream inheritance, progress and all personal bests.
    s.calls.forEach((c) => (c.hit = c.joined > 0.5 && c.apart > 0));
    s.cuts.forEach((c) => (c.hit = c.flow >= 0.5 && c.clue));
    s.hits = s.stage === 9 ? s.mark - 1 : (s.stage === 7 ? s.calls : s.cuts).filter((c) => c.hit).length;
    s.preview = s.feedback = s.aimAt = null;
    s.litAt = time(s);
  }
  if (data.version !== version) {
    s.reminders = 0;
    s.reason = null;
    s.closeLegs = s.stage === 9 && s.mark > 1 ? null : 0;
    if (s.mode === 'play') {
      s.rehearsing = false;
      s.lesson = ['sweep', 'town', 'lead'][s.stage - 7];
      s.practice = s.misses = s.idle = 0;
      s.feedback = null;
      if (s.stage === 7 && s.calls.length < 32) {
        s.beat = s.calls.at(-1)?.reply ?? time(s);
        s.cue = nextCue(s);
      } else if (s.stage === 7) {
        s.lesson = null;
      } else if (s.stage === 8 && s.cuts.length < pieces) {
        prepareCut(s, true);
      } else if (s.stage === 8) {
        finishFilm(s);
        s.lesson = null;
      }
    }
  }
  return { run: s, best };
}
