import {
  time,
  clamp,
  aim,
  beats,
  drillKnocks,
  sweepLength,
  filmHeight,
  Hz,
  match,
  alignX,
  releaseWindow
} from './sim.js';
import { T } from './text.js';

// Only visible handles, landmarks and captions in CSS pixels. The cold
// player reads this same drawing list, without the projection or cue data.
export function guide(s, w, h, count) {
  if (s.mode !== 'play') return null;
  const d = s.drag,
    t = time(s);
  if (s.stage === 7) {
    const q = s.cue;
    if (q.swept && !s.lesson) return null;
    const travel = sweepLength / q.stroke;
    const wait = q.at - travel - t;
    const x = q.x * w,
      y = (q.y - sweepLength) * h,
      end = q.y * h;
    const go = !!s.lesson || wait <= 0.25;
    return {
      x,
      y,
      end,
      light: s.lesson ? y : y + (end - y) * clamp(-wait / travel),
      notches: s.lesson ? 6 : Math.round(10 * travel),
      fill: go ? 1 : clamp(1 - (wait - 0.25) / Math.max(0.01, q.at - q.start - travel - 0.25)),
      word: d?.sent ? T.lift : go ? T.drag : d ? T.holdDown : T.press
    };
  }
  if (s.stage === 8) {
    const x = (d?.x ?? 1.5 / count) * w,
      y = h * 0.85;
    const line = filmHeight * h;
    if (!d) return { x, y, line, word: T.slide };
    const end = alignX(s, d) * w;
    const aligned = Math.abs(d.shift + 0.32) < 0.052;
    const m = match(s, d);
    const lift = s.lesson ? aligned : d.moved && m.flow >= 0.55 && Math.abs(m.delta) < 0.045;
    return {
      x,
      y,
      line,
      end,
      word: lift ? T.lift : Math.abs(x - end) <= 5 && (d.moved || s.lesson) ? T.holdDown : T.slide
    };
  }
  if (s.lesson === 'release' || (!s.lesson && s.mark === s.route.length)) {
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

// The hand sits on the early or late side of the light. No synthetic
// hand mark when there was no input. Exact times remain in the caption.
export function timing(s, w, h) {
  const f = s.feedback;
  if (!f || f.offset === undefined || s.mode === 'promote' || s.mode === 'end') return null;
  const span = Math.min(w < 660 ? 98 : 150, w * 0.22);
  const x = s.stage === 9 ? w / 2 : w - span / 2 - 22;
  const y = s.stage === 9 ? h * 0.855 : 40;
  return {
    x,
    y,
    span,
    hit: f.hit,
    hand: f.offset === null ? null : x + span * clamp(Math.round(f.offset * 1000) / 1000, -0.5, 0.5),
    text: f.offset === null ? T.noMove : T.error(f.offset)
  };
}
