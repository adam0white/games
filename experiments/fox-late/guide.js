import {
  precision,
  filmTime,
  time,
  clamp,
  aim,
  beats,
  drillKnocks,
  sweepLength,
  filmHeight,
  Hz,
  upcoming,
  cutWindow,
  releaseWindow
} from './sim.js';
import { T } from './text.js';

// Only painted cues in CSS pixels. The newcomer has no other view of the show.
export function guide(s, w, h) {
  if (s.mode !== 'play') return null;
  const d = s.drag,
    t = time(s);
  if (s.stage === 7) {
    const q = s.cue;
    if (q.swept && !s.lesson) return null;
    const travel = sweepLength / q.stroke;
    const left = s.lesson ? 1.55 - ((s.practice / Hz) % 2.25) : q.at - t;
    const span = s.lesson ? 1.55 : q.at - q.start;
    const x = q.x * w,
      y = (q.y - sweepLength) * h,
      end = q.y * h;
    const top = h * 0.075;
    const start = y - ((y - top) * 0.35) / (span - travel);
    const light =
      left > travel
        ? y - (y - top) * clamp((left - travel) / (span - travel))
        : y + (end - y) * clamp(1 - left / travel);
    const next = upcoming(s);
    return {
      x,
      y,
      end,
      light,
      start,
      top,
      next: next && { x: next.x * w, y: next.y * h },
      word: left <= travel ? T.sweep : T.watch
    };
  }
  if (s.stage === 8) {
    const { side, at } = s.offer;
    const line = filmHeight * h;
    const left = at - filmTime(s);
    return {
      x: (0.25 + side * 0.5) * w,
      y: (line + h) / 2,
      line,
      word: left <= 0 && left >= -cutWindow(s) ? T.tap : T.watch
    };
  }
  if (s.lesson === 'release' || s.lesson === 'count' || (!s.lesson && s.mark === s.route.length)) {
    const times = s.lesson ? drillKnocks(s) : beats(s);
    const elapsed = s.lesson ? s.practice / Hz : s.knockAt === null ? 0 : t - s.knockAt;
    return {
      x: w / 2,
      y: h * 0.27,
      knocks: s.knocks,
      fill: times.map((at) => clamp(1 - (at - elapsed) / 0.6)),
      word: s.knocks === 3 && (s.lesson || elapsed - times[2] < releaseWindow(s)) ? T.lift : T.holdDown
    };
  }
  const to = !s.lesson && s.idle > Hz ? s.route[s.mark] : aim(s);
  const x = w * s.head.x,
    y = h * s.head.y,
    tx = w * to.x,
    ty = h * to.y;
  const close = d && Math.hypot(d.x - to.x, d.y - to.y) < 0.04;
  return {
    x,
    y,
    tx,
    ty,
    fill: s.lesson ? clamp(s.still / 15) : clamp((t - s.litAt) / 0.4),
    word: close ? T.holdDown : T.drag
  };
}

// Leave enough clearance for a fingertip. A silent miss has no hand mark.
export function timing(s, w, h) {
  const f = s.feedback;
  if (s.lesson || f?.offset === undefined || !['play', 'hatch'].includes(s.mode) || time(s) + s.age / Hz - f.at > 1.35)
    return null;
  const span = w < 660 ? 96 : 128;
  const edge = span / 2 + 17;
  const px = (f.x ?? 0.5) * w,
    py = (f.y ?? 0.5) * h;
  const v = guide(s, w, h);
  // Prefer above the hand. Try below and to each side if that would hide
  // the next light or the row of story pieces.
  const ox = edge + 27;
  const locations = [
    [0, -72],
    [0, 72],
    [ox, 0],
    [-ox, 0],
    [0, -145],
    [0, 145]
  ].map(([dx, dy]) => ({ x: clamp(px + dx, edge, w - edge), y: clamp(py + dy, 37, h - 28) }));
  const clear = ({ x, y }) => {
    if (Math.abs(px - x) < edge + 12 && Math.abs(py - y) < 53) return false;
    if (!v) return true;
    if (s.stage === 8) return y - 34 > v.line;
    if (s.stage === 7) return Math.abs(v.x - x) > edge + 19 || y < v.y - 52 || y > v.end + 52;
    return Math.abs((v.tx ?? v.x) - x) > edge + 24 || Math.abs((v.ty ?? v.y) - y) > 58;
  };
  const { x, y } = locations.find(clear) ?? locations[0];
  return {
    x,
    y,
    span,
    hit: f.hit,
    hand: f.offset === null ? null : x + span * clamp(Math.round(f.offset * 1000) / 1000, -0.5, 0.5),
    text: f.offset === null ? T.noMove : T.error(f.offset)
  };
}

// Take-specific evidence. Old takes keep their original scores and bests.
export function card(s) {
  const score = s.scores[s.stage - 7];
  if (!score.points) return { tip: T.oldTake, lines: [] };
  if (s.stage === 9) {
    return {
      tip: score.parts[2] < 85 ? T.threeTip : T.turnTip,
      lines: [
        s.closeLegs === null ? T.shape(score.parts[0]) : T.legs(s.closeLegs, s.route.length - 1),
        T.drift(score.parts[1]),
        T.letGo(T.error(s.release.offset))
      ]
    };
  }
  const calls = s.stage === 7;
  const all = calls ? s.calls : s.cuts;
  const hits = all.filter((item) => item.hit);
  const offsets = all.filter((c) => c.speed > 0 || c.chosen).map((c) => c.offset);
  const bias = offsets.reduce((total, v) => total + v, 0) / (offsets.length || 1);
  const error = hits.reduce((total, c) => total + Math.abs(c.offset), 0) / (hits.length || 1);
  const tip = calls
    ? bias > 0.1
      ? T.earlier
      : bias < -0.1
        ? T.later
        : T.follow
    : bias > 0.1
      ? T.tapEarlier
      : T.incoming;
  return {
    tip,
    lines: [
      calls ? T.landed(hits.length) : T.collected(hits.length),
      hits.length
        ? T.average(Math.round(1000 * error), Math.round(1000 * precision({ stage: s.stage, pace: score.pace })))
        : T.noTiming
    ]
  };
}
