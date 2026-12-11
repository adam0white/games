// All marks read the recording the judge scored. No time-of-day animation.
import { clamp, picture, pictureEnd, LIMIT, sourceTick } from './lesson.js';
import { oval, line, star, cut } from '../../cast/paper.js';
import { words as W } from '../../text.js';

const tau = Math.PI * 2;
const teal = '#13544f', rust = '#9e2c19', ivory = '#ffefb3', ink = '#381422';
function label(c, text, x, y, size, color, align = 'center') {
  c.fillStyle = color;
  c.font = 'bold ' + size + 'px Georgia, serif';
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillText(text, x, y);
}
function arc(c, x, y, r, color, width, progress = 1) {
  c.beginPath();
  if (progress >= 1) c.arc(x, y, r, 0, tau);
  else c.arc(x, y, r, -tau / 4, tau * (progress - 0.25));
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

export function chalk(c, p, r) {
  const { marker: x, height: y, drift } = p;
  const good = Math.abs(drift) <= LIMIT, color = good ? teal : rust;
  const reach = r * 1.56;
  c.save();
  c.lineCap = 'round';
  arc(c, x, y, reach, '#70322191', 5);
  arc(c, x, y, reach, ivory, 3);
  arc(c, x, y, reach, color, 4, p.progress);
  arc(c, x + 1, y - 1, r * 1.34, '#fffce4e8', 2);
  // The two short bars mark the allowed range for the moon's centre.
  for (const s of [-1, 1]) {
    const u = x + r * LIMIT * s;
    line(c, u, y - r * 0.38, u, y + r * 0.38, color, 3);
  }
  c.restore();
}

// The count stays legible even when the shadow swells over the chalk.
export function marks(c, p, r, g) {
  const { marker: x, height: y, review } = p;
  const path = g.copy?.path ?? g.path;
  const reach = r * 1.56, d = Math.max(6, r * 0.225);
  c.save();
  c.lineCap = 'round';
  const gusts = g.set.gusts;
  for (const [i, gust] of gusts.entries()) {
    // Index spacing keeps the two overlapping pushes distinct.
    const a = tau * ((i + 0.5) / gusts.length - 0.25);
    const u = x + reach * Math.cos(a), v = y + reach * Math.sin(a);
    const won = picture(gust, path, review ? path.length - 1 : g.t);
    const missed = !won && (review || g.t >= pictureEnd(gust));
    const active = !missed && !won && g.t >= gust.at;
    const size = active ? d * 1.25 : d;
    oval(c, u, v, size + 1.5, size + 1.5, ivory);
    oval(c, u, v, size, size, won ? teal : missed ? rust : ink);
    if (won) {
      line(c, u - 0.55*d, v, u - 0.14*d, v + 0.4*d, ivory, 2);
      line(c, u - 0.14*d, v + 0.4*d, u + 0.53*d, v - 0.46*d, ivory, 2);
    } else if (missed) {
      for (const s of [-1, 1]) line(c, u - d*0.43, v + d*s*0.43, u + d*0.43, v - d*s*0.43, ivory, 2);
    } else {
      oval(c, u, v, size * 0.69, size * 0.69, active ? '#ffa123' : '#ffdf94');
      if (active) star(c, u, v, size * 0.73, ink);
    }
  }
  c.restore();
}

// Three swings only. The fingers hit wood at phase zero, sweep down
// over the first half-beat and return in the second half.
export function swing(set, t) {
  const interval = set.knocks[1] - set.first;
  if (!set.step || t < set.first - interval || t > set.third + interval / 2) return null;
  const delta = Math.min(...set.knocks.map(k => Math.abs(t - k)));
  const travel = t < set.first - interval / 2 ? 1 :
    Math.sin(Math.PI * delta / interval) ** 2;
  return { travel, impact: clamp(1 - delta / 10), interval };
}

export function fist(c, p, w, h, r, reduced) {
  const { travel, impact, interval } = p.swing;
  const d = Math.max(16, 0.72 * r);
  const enter = clamp((p.since + interval) / (interval * 0.5));
  const lift = reduced ? 1 - impact : travel;
  const x = Math.min(w * 0.81, w - 67 - d) + lift * d * 0.74;
  const y = h * 0.058 + d * 0.73 + (reduced ? lift * d * 0.45 : lift * h * 0.15 + (1 - enter) * h * 0.23);
  c.save();
  c.lineCap = 'round';
  line(c, w + d * 0.5, h * 0.69, x + d * 1.1, y + 1.84 * d, ink, 1.21 * d);
  line(c, w + d * 0.32, h * 0.69, x + d * 0.94, y + 1.84 * d, '#64232a', 0.64 * d);
  c.translate(x, y);
  c.rotate(-0.31 - 0.23 * lift);
  c.scale(d / 100, d / 100);
  cut(c, 'M-55 40 Q-83 9 -71 -28 Q-63 -48 -42 -42 Q-29 -73 -3 -58 Q17 -75 35 -56 Q65 -67 76 -42 L86 36 69 80 66 113 -43 111 -39 75Z', '#221420', ink, 5);
  for (let j = 0; j < 3; j++) {
    const a = j * 38 - 41;
    line(c, a, -44, a + 4, -11, '#a45b38', 5);
  }
  cut(c, 'M-72 6 Q-76 -14 -52 -14 L0 -6 Q19 8 -4 23 L-26 25 -23 45 -48 39Z', '#53242a');
  cut(c, 'M-62 86 L83 86 100 231 -48 241Z', ink);
  cut(c, 'M-65 89 L87 79 99 142 -61 151Z', '#aa3920', ink, 5);
  line(c, -51, 135, 85, 128, '#f6b85d', 5);
  star(c, 15, 109, 20, ivory);
  if (impact > 0) {
    c.globalAlpha = impact;
    for (const a of [-2.97, -2.54, -2.19, -0.7, -0.25]) {
      const u = Math.cos(a), v = Math.sin(a);
      line(c, 104 * u, 98 * v, 183 * u, 169 * v, '#fffce0', 11);
    }
  }
  c.restore();
}

export function count(c, w, h, r, set, frame, reduced) {
  const d = Math.max(18, r * 0.65);
  const y = 0.193 * h, beat = set.knocks[1] - set.first;
  for (const [i, k] of set.knocks.entries()) {
    const x = w * 0.5 + (i - 1) * 2.66 * d;
    const dt = frame - k, light = dt >= 0;
    const hot = light && dt < 16;
    oval(c, x, y, d + 2, d + 2, ink);
    oval(c, x, y, d, d, light ? (i === 2 ? teal : rust) : '#ffe3a3');
    arc(c, x, y, d - 3, light ? ivory : '#93412c', 1.5);
    if (!light && dt > -beat) arc(c, x, y, d + 2, teal, 4, 1 + dt / beat);
    if (hot && !reduced) arc(c, x, y, d * (1.12 + dt / 34), '#fffedb', 3);
    label(c, W.numbers[i], x, y + 1, d * 1.39, light ? '#fffbd6' : ink);
  }
}

// Read top to bottom. The corridor is exactly as wide as the catch
// window. Horizontal positions use the very same scale as the moon.
export function review(c, p, w, h, r, take, set) {
  const x = p.marker, start = Math.max(h * 0.132, h * 0.106 + 15), end = p.height;
  const font = clamp(r * 0.49, 13, 21);
  label(c, W.path, x, start - font * 0.9, font, ink);
  c.fillStyle = '#fffacaab';
  c.fillRect(x - r * LIMIT, start, r * LIMIT * 2, end - start);
  for (const s of [-1, 1]) {
    const u = x + s * r * LIMIT;
    line(c, u, start, u, end, '#215647b0', 1.5);
  }
  const n = take.path.length - 1;
  c.beginPath();
  for (let i = 0; i <= n; i++) {
    const u = x + r * clamp(take.path[i][3], -4.55, 4.55);
    const v = start + (end - start) * i / n;
    if (i) c.lineTo(u, v);
    else c.moveTo(u, v);
  }
  c.strokeStyle = ink;
  c.lineWidth = 2;
  c.stroke();
  // The diamond marks three. The dot marks the player's actual lift.
  const mid = w / 2, y = Math.min(h * 0.934, h - 24), span = Math.min(w * 0.37, h * 0.31);
  const off = take.lift / Math.max(set.tolerance * 2.5, Math.abs(take.lift));
  const pos = mid + span * off;
  const size = clamp(h * 0.021, 11, 17);
  const band = span * set.tolerance / Math.max(set.tolerance * 2.5, Math.abs(take.lift));
  line(c, mid - span, y, mid + span, y, '#c68e65', 2);
  line(c, mid - band, y, mid + band, y, '#529d8c', 6);
  star(c, mid, y, size, ivory);
  label(c, W.knocked, mid, y - size * 1.09, size, ivory);
  oval(c, pos, y, size * 0.48, size * 0.48, take.caught ? '#a3ffdb' : '#ff9162');
  label(c, W.released, pos, y + size * 1.16, size, '#ffce89');
}

const colors = ['#ffcf87', '#8dedce'];
export function compare(c, w, h, g) {
  const left = clamp(w * 0.1, 56, 112);
  const right = w - clamp(w * 0.25, 104, 154) - 18;
  const font = clamp(h * 0.023, 13, 18);
  const playing = g.phase === 'copy';
  const cursor = playing ? [sourceTick(g.current, g.set, g.t), g.t] : [0, 0];
  const scale = clamp(h * 0.014, 6, 13);
  c.fillStyle = '#22131ef5';
  c.fillRect(0, h * 0.865, w, h * 0.135);
  for (const [i, take] of [g.current, g.copy].entries()) {
    const y = h * (0.902 + i * 0.058), n = take.path.length - 1;
    label(c, i ? W.nell : W.you, left - 9, y, font, colors[i], 'right');
    line(c, left, y, right, y, '#ffedc05e', 1);
    const xAt = t => left + t / n * (right - left);
    const yAt = t => y + scale * clamp(take.path[t][3], -1.9, 1.9);
    c.beginPath();
    c.moveTo(left, yAt(0));
    for (let j = 1; j <= n; j++) c.lineTo(xAt(j), yAt(j));
    c.lineWidth = 1.65;
    c.strokeStyle = colors[i];
    c.stroke();
    const t = Math.round(cursor[i]);
    oval(c, xAt(t), yAt(t), 4, 4, colors[i]);
  }
}

export function ghost(c, p, r, g, dx, dy) {
  const raw = g.current.path;
  const t = sourceTick(g.current, g.set, g.t);
  const x = p.marker + dx + r * clamp(raw[Math.round(t)][3], -4.55, 4.55);
  const y = p.height + dy;
  arc(c, x, y, r, ink, 4);
  c.save();
  c.setLineDash([7, 4]);
  arc(c, x, y, r, colors[0], 2.5);
  c.restore();
  // A short trail survives quick changes of direction.
  for (let i = 0; i < 12 && t > i * 2; i++) {
    c.globalAlpha = 1 - i / 12;
    const u = p.marker + r * clamp(raw[Math.floor(t - i * 2)][3], -4.55, 4.55);
    oval(c, u, y + r * (1.1 + i * 0.053), 2, 2, ink);
  }
  c.globalAlpha = 1;
}
