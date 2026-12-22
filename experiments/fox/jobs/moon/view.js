import * as A from './a.js';
import * as B from './b.js';
import * as company from '../../cast/index.js';
import { timeline } from './marks.js';
import { words as W } from '../../text.js';
import { clamp, windowAt, markedSlip, habit, IMPACT } from './lesson.js';

// The title uses A until both the lighting and this renderer are ready.
let lit;
export async function warmC() {
  lit ??= await import('./c.js');
}
export function mountC(...args) {
  return lit.mountC(...args);
}

export function mount(canvas, { look = 'a', motion = 'full', handed } = {}) {
  if (look === 'c') return mountC(canvas, { motion, handed });
  const painter = look === 'b' ? B : A;
  try {
    if (painter.init(canvas) === false) throw Error('No projection');
    painter.resize();
  } catch (e) {
    painter.dispose();
    throw e;
  }
  return {
    draw(g, t, slip) {
      return painter.draw({ g, slip, title: !!g.title, leftHand: handed === 'leftHand', reduced: motion === 'reduced' }, t);
    },
    resize: painter.resize,
    dispose: painter.dispose,
  };
}

export function thumb(c, { x, y, w, h, lit = false }, g, cast = company) {
  const path = g.copy?.path ?? g.path;
  const falling = g.phase === 'drop' || g.phase === 'echo';
  const tick = falling ? path.length - 1 : Math.min(g.t, path.length - 1);
  const point = path[tick] ?? [0, 0, 0, 0];
  const r = Math.min(w / 9, h / 7.7);
  const down = falling ? clamp(g.t / 26) ** 2 : 0;
  const mx = x + w * 0.45 + r * clamp(point[3] + windowAt(g.set, tick), -3, 3) * (1 - down);
  const my = y + h * 0.26 + down * h * 0.25;
  const hx = x + w * 0.41 + r * point[2] * 0.6,
    hy = y + h * 0.91;
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  cast.fox(c, x + w * 0.45, y + 0.51 * h, r, 1 - down, lit);
  cast.rod(c, mx, my, hx, hy, r);
  if (!down || g.t < 36 || !g.copy?.caught) cast.moon(c, mx, my, r * (1 - 0.58 * down), point[3] * 0.1, lit);
  c.globalAlpha = 0.8;
  cast.hand(c, hx, hy, r * 1.55, -0.11, lit);
  cast.hand(c, x + w * 0.68, y + h * 0.81, r * 1.12, 0.16, lit);
  c.restore();
}

// The labels on the cloth also appear in the host's live region.
export function captions(g) {
  const { phase, t, current, set, copy } = g;
  const lines = [];
  const hold = ['ready', 'hold', 'copy'].includes(phase);
  if (!set.calm && !g.hideGusts && (hold || phase === 'practice' || phase === 'score')) lines.push(W.gusts);
  if (hold && !copy) lines.push(!g.step && t < 360 ? W.watching : W.nell);
  if ((hold || (phase === 'drop' && t < IMPACT)) && g.step) {
    const k = hold ? t : (copy ?? current).path.length - 1 + t;
    if (phase !== 'ready' && k > 0 && k < set.first && set.first-k<=600) lines.push(W.countdown(Math.ceil((set.first - k) / 60)));
    const n=set.knocks.filter(beat=>k>=beat).length;
    if(n)lines.push(W.count[n-1]);
  }
  if (phase === 'practice' || phase === 'score')
    lines.push(W.knocks, ...W.numbers, timeline(set, current.path.length - 1).caption);
  if (phase === 'window' && ['early', 'late'].includes(habit(current))) lines.push(...W.numbers);
  if (phase === 'handoff' || phase === 'copy') lines.push(W.you, W.nell);
  if (copy && ['copy', 'drop'].includes(phase) && markedSlip(g)) {
    const side = Number(current.path[current.peak][3] > 0);
    lines.push(W.yours[side], W.hers[side]);
  }
  return lines;
}
