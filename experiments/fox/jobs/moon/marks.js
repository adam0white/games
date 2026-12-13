// All marks read the recording the judge scored. No time-of-day animation.
import { clamp, picture, pictureEnd, LIMIT, sourceTick, HZ, markedSlip, habit } from './lesson.js';
import { oval, line, star, cut } from '../../cast/paper.js';
import { words as W } from '../../text.js';

const tau = Math.PI * 2;
const teal = '#13544f', rust = '#9e2c19', ivory = '#ffefb3', ink = '#381422';
function label(c, text, x, y, size, color, align = 'center') {
  c.fillStyle = color;
  c.font = 'bold ' + Math.max(13, size) + 'px Georgia, serif';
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

// Teal pennants by the flame stay separate from the round knock seals.
export function marks(c, p, r, g) {
  const path = g.copy?.path ?? g.path;
  const through = p.review ? path.length - 1 : g.t;
  const d = Math.max(6, Math.min(12, r * 0.24));
  const y = p.candleY - 2.35 * r - d;
  const gusts = g.set.gusts, span = (gusts.length - 1) * d * 2.16;
  c.save();
  const x = clamp(p.candleX, span / 2 + d + 4, p.width - span / 2 - d - 4);
  label(c, W.gusts, x, y - d * 2.4, clamp(r * 0.45, 13, 20), ink);
  line(c, x - span / 2 - d, y - d, x + span / 2 + d, y - d, teal, 2);
  for (const [i, gust] of gusts.entries()) {
    const u = x - span / 2 + i * d * 2.16;
    const won = picture(gust, path, through);
    const missed = !won && (p.review || through >= pictureEnd(gust));
    const active = !missed && !won && through + 18 >= gust.at;
    c.save();
    c.translate(u, y - d);
    c.scale(d, d * (active ? 1.34 : 1));
    cut(c, 'M-.9 0H.9V1.55L0 2.42 -.9 1.55Z', won ? teal : missed ? '#322f43' : active ? '#34dbba' : '#a3c9b7', teal, 0.18);
    if (won) {
      line(c, -0.55, 1, -0.14, 1.4, ivory, 0.28);
      line(c, -0.14, 1.4, 0.59, 0.47, ivory, 0.28);
    } else if (missed) {
      for (const s of [-1, 1]) line(c, -0.45, 1 + s * 0.5, 0.45, 1 - s * 0.5, ivory, 0.27);
    } else if (active) star(c, 0, 1, 0.7, ink);
    c.restore();
  }
  c.restore();
}

// Air moves the paper while the player's hand moves the foot of the rod.
export function stream(c, p, r) {
  const direction = Math.sign(p.lean);
  if (!direction) return;
  const length = Math.min(Math.abs(p.lean), 1.25);
  const y = p.height + 1.94 * r, x = p.marker;
  for (const i of [-1, 0, 1]) {
    const dx = direction * (2.1 - Math.abs(i) * 0.5) * length * r;
    const a = x - dx / 2, b = x + dx / 2, v = y + i * r * 0.14;
    line(c, a, v, b, v, '#156260b5', Math.max(1.5, r * 0.05));
    if (i === 0) for (const s of [-1, 1]) line(c, b - 0.18 * dx, v + s * 0.13 * r, b, v, teal, 2);
  }
}

// Three swings only. The fingers hit wood at phase zero, sweep down
// over the first half-beat and return in the second half.
export function swing(set, t, out = {}) {
  const interval = set.knocks[1] - set.first;
  if (!set.step) return null;
  const delta = Math.min(Math.abs(t - set.first), Math.abs(t - set.knocks[1]), Math.abs(t - set.third));
  const travel = t < set.first - interval / 2 || t > set.third + interval / 2 ? 1 :
    Math.sin(Math.PI * delta / interval) ** 2;
  out.travel = travel;
  out.impact = clamp(1 - delta / 10);
  out.interval = interval;
  return out;
}

export function fist(c, p, w, h, r, reduced, raise) {
  const { travel, impact } = p.swing;
  const d = Math.max(16, 0.72 * r);
  const lift = reduced ? 1 - impact : travel;
  const x = Math.min(w * 0.81, w - 62 - d) + lift * d * 0.74;
  const y = h * 0.058 + d * 0.73 + (reduced ? lift * d * 0.45 : lift * h * 0.119);
  c.save();
  c.lineCap = 'round';
  if (raise) raise(x, y, d, -0.31 - 0.23 * lift);
  else {
    line(c, w + d * 0.5, h * 0.69, x + d * 1.1, y + 1.84 * d, ink, 1.21 * d);
    line(c, w + d * 0.32, h * 0.69, x + d * 0.94, y + 1.84 * d, '#64232a', 0.64 * d);
  }
  c.translate(x, y);
  c.rotate(-0.31 - 0.23 * lift);
  c.scale(d / 100, d / 100);
  if (!raise) knuckles(c);
  if (impact > 0) {
    c.globalAlpha = impact;
    for (const a of [-2.97, -2.54, -2.19, -0.7, -0.25]) {
      const u = Math.cos(a), v = Math.sin(a);
      line(c, 104 * u, 98 * v, 183 * u, 169 * v, '#fffce0', 11);
    }
  }
  c.restore();
}

export function knuckles(c) {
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
}

// One stamp on the frame. The numeral persists for the whole beat,
// including the interval between repeated cues on the first telling.
// Three brass door knockers keep the count even with the sound muted.
export function knockers(c,g,p,w,h,r,reduced) {
  const t=g.phase==='drop'?g.current.path.length-1+g.t:g.t;
  const d=clamp(Math.min(w*.055,h*.041),15,28);
  const cx=clamp(p.marker,4*d,w-4*d);
  const y=p.height+Math.max(2*r+1.52*d,2.85*d);
  c.save();
  for(const [i,beat] of g.set.knocks.entries()){
    const x=cx+(i-1)*2.65*d, age=t-beat;
    const lit=age>=0, u=lit?clamp(1-age/32):0;
    const bounce=reduced?0:u*Math.sin(age/4);
    oval(c,x,y-d*.93,d*.46,d*.42,ink);
    oval(c,x,y-d*.96,d*.25,d*.22,lit?ivory:'#bd8157');
    oval(c,x,y,d*1.15,d*1.15,ink);
    oval(c,x,y,d*.94,d*.94,lit?'#ffda75':'#4e2330');
    arc(c,x,y-bounce*4,d*1.02,lit?ivory:'#dda565',3);
    label(c,W.numbers[i],x,y+1,1.32*d,lit?ink:ivory);
    if(u){
      arc(c,x,y,d*(reduced?1.23:1.7-.5*u),ivory,4*u);
      arc(c,p.marker,p.height,1.84*r,'#fff9c6',6*u);
    }
  }
  c.restore();
}
export function strike(c,g,w,h,r,reduced) {
  const n=g.set.knocks.filter(k=>g.t>=k).length;
  if (!n) return;
  const age=g.wait ? g.wait%90 : g.t-g.set.knocks[n-1];
  const u=clamp(1-age/24);
  c.save();
  if (u>0) {
    c.fillStyle=reduced?'#ffefa616':'rgba(255,249,189,'+(.32*u*u)+')';
    c.fillRect(0,0,w,h);
    c.strokeStyle='#ffeaa2'; c.lineWidth=reduced?5:4+14*u;
    c.strokeRect(0,0,w,h);
  }
  c.restore();
}

export function count(c, w, h, r, set, frame, reduced, running) {
  const d = Math.max(18, r * 0.65);
  const y = 0.208 * h, beat = set.knocks[1] - set.first;
  if (running && frame > 0 && frame < set.first && set.first-frame<=600) label(c, W.countdown(Math.ceil((set.first - frame) / HZ)), w * 0.48, h * 0.144,
    clamp(h * 0.023, 13, 20), ink);
  for (const [i, k] of set.knocks.entries()) {
    const x = w * 0.48 + (i - 1) * 2.66 * d;
    const dt = frame - k, light = dt >= 0;
    const hot = light && dt < 16;
    oval(c, x, y, d + 2, d + 2, ink);
    oval(c, x, y, d, d, light ? rust : '#ffedbd');
    arc(c, x, y, d - 3, light ? ivory : '#93412c', 1.5);
    if (!light && dt > -beat) arc(c, x, y, d + 2, rust, 4, 1 + dt / beat);
    if (hot && !reduced) arc(c, x, y, d * (1.12 + dt / 34), '#fffedb', 3);
    label(c, W.numbers[i], x, y + 1, d * 1.39, light ? '#fffbd6' : ink);
  }
}

// Three equally spaced knocks. A long early hold gets a separate lead-in
// from grip to knock 1, with a break in the scale and the exact gap in words.
export function timeline(set, frame) {
  const beat = set.knocks[1] - set.first;
  const early = frame < set.first, late = frame > set.third + beat;
  const first = early ? 0.42 : 0.18, unit = early ? 0.17 : 0.25;
  const pos = early ? 0.04 + 0.32 * frame / set.first :
    late ? 0.94 : first + unit * (frame - set.first) / beat;
  const gap = t => (Math.abs(t) / HZ).toFixed(Math.abs(t) < 3 ? 2 : 1);
  return { first, unit, pos, early, late, caption: early ? W.before(gap(set.first - frame)) :
    late ? W.after(gap(frame - set.third)) : W.released };
}

export function review(c, p, w, h, r, take, set) {
  const x = p.marker, n = take.path.length - 1;
  const font = clamp(r * 0.5, 13, 21);
  const scale = timeline(set, n);
  if (take.held) scale.caption=W.gripping;
  const span = Math.min(w * 0.84, 530), left = x - span / 2;
  const y = Math.max(78, h * 0.185), pos = left + scale.pos * span;
  const first = left + scale.first * span, beat = scale.unit * span;
  const k3 = first + beat * 2;
  c.save();
  c.lineCap = 'round';
  c.fillStyle = '#fff0c5a8';
  c.fillRect(left - 7, y - 2.96 * font, span + 14, 5.02 * font);
  line(c, left, y, left + span, y, ink, 2);
  if (scale.early || scale.late) {
    const at = scale.early ? first - 0.034 * span : k3 + 0.15 * span;
    for (const i of [-3, 3]) line(c, at + i - 2, y + 4, at + i + 2, y - 4, ink, 2);
  }
  const interval = set.knocks[1] - set.first;
  line(c, k3 - beat * set.tolerance / interval, y, k3 + beat * set.late / interval, y, teal, 7);
  label(c, W.knocks, first + beat, y - 2.15 * font, font, ink);
  for (let i = 0; i < 3; i++) {
    const u = first + beat * i;
    line(c, u, y - 4, u, y + 4, ink, 2);
    oval(c, u, y - font, font * 0.62, font * 0.62, ink);
    label(c, W.numbers[i], u, y - font, font, ivory);
  }
  const color = take.caught ? teal : rust;
  line(c, pos, y, pos, y + font * 0.67, color, 3);
  oval(c, pos, y, font * 0.46, font * 0.46, ivory);
  oval(c, pos, y, font * 0.33, font * 0.33, color);
  const padding = font * scale.caption.length * 0.24;
  label(c, scale.caption, clamp(pos, left + padding, left + span - padding), y + font * 1.32, font, ink);
  const start = y + font * 2.38, end = p.height - r * 1.05;
  c.fillStyle = '#fffacaab';
  c.fillRect(x - r * LIMIT, start, r * LIMIT * 2, end - start);
  for (const s of [-1, 1]) {
    const u = x + s * r * LIMIT;
    line(c, u, start, u, end, '#215647b0', 1.5);
  }
  pathLine(c, take.path, n, x, start, end, r, ink);
  c.restore();
}

// Time runs down the cloth. Every sample, even one lasting just one
// tick, contributes a vertex. Fit the whole path with one linear scale.
function pathLine(c, path, through, x, start, end, scale, color) {
  c.beginPath();
  for (let i = 0; i <= through; i++) {
    const u = x + scale * path[i][3], v = start + (end - start) * i / Math.max(1, path.length - 1);
    if (i === 0) c.moveTo(u, v);
    else c.lineTo(u, v);
  }
  c.strokeStyle = color;
  c.lineWidth = 2;
  c.stroke();
}

export function signature(c, x, y, d) {
  oval(c, x, y, d, d, ink);
  star(c, x, y, d * 0.91, '#ffb047');
  star(c, x, y, d * 0.54, '#fffad9');
}

export function compare(c, w, h, g) {
  const { path, peak } = g.current;
  const font = clamp(h * 0.028, 15, 24);
  const x = w * 0.265, start = h * 0.297, end = h * 0.715;
  const scale = w * 0.18 / Math.max(1.4, Math.abs(path[peak][3]));
  const i = Math.floor((path.length - 1) * clamp(g.t / (2 * HZ)));
  const last = Math.max(1, path.length - 1);
  const u = x + scale * path[i][3], v = start + (end - start) * i / last;
  c.save();
  c.fillStyle = '#ffedbce8';
  c.fillRect(w * 0.06, start - 2.1 * font, w * 0.41, end - start + 3.2 * font);
  label(c, W.you, x, start - font * 1.1, font, ink);
  c.fillStyle = ink;
  c.fillRect(w * 0.77 - 1.45 * font, h * 0.74 - 0.7 * font, font * 2.9, font * 1.4);
  label(c, W.nell, w * 0.77, h * 0.74, font, ivory);
  line(c, x, start, x, end, '#b88159', 1);
  pathLine(c, path, i, x, start, end, scale, ink);
  oval(c, u, v, font * 0.48, font * 0.48, ivory);
  oval(c, u, v, font * 0.35, font * 0.35, rust);
  if (i >= peak && path[peak][3]) {
    signature(c, x + scale * path[peak][3], start + (end - start) * peak / last, font * 0.61);
  }
  if (i === path.length - 1 && ['early', 'late'].includes(habit(g.current))) signature(c, u, v, font * 0.61);
  c.restore();
}

// The dashed moon runs on the player's clock, one moon-width to
// the left. Two stars stay pinned long enough to see a one-frame slip.
export function ghost(c, p, r, g, w, h, ghostFace) {
  const { path, peak } = g.current;
  const slip = path[peak][3], marked = markedSlip(g);
  const font = clamp(h * 0.025, 14, 21);
  const origin = p.marker - 2.65 * r;
  const y = p.height;
  c.save();
  if (p.falling && !marked && ['early', 'late'].includes(habit(g.current))) {
    signature(c, origin + r * path.at(-1)[3], y, Math.max(9, r * 0.35));
    signature(c, p.marker + r * g.copy.path.at(-1)[3], y, Math.max(9, r * 0.35));
  }
  if (!p.falling || marked) {
    const t = p.falling ? peak : Math.round(sourceTick(g.current, g.set, g.t));
    const x = origin + r * path[t][3];
    if (ghostFace) ghostFace(x, y, r, path[t][3]);
    else oval(c, x, y, r, r, '#fffcda83');
    arc(c, x, y, r, ink, 4);
    c.setLineDash([7, 4]);
    arc(c, x, y, r, '#ffedba', 2.5);
    c.setLineDash([]);
    if (!marked) {
      label(c, W.you, x, ghostFace ? y - 1.38 * r : y, Math.min(font, r * 0.72), ink);
      const v = y - r * 1.42;
      c.fillStyle = ink;
      c.fillRect(p.mx - 1.3 * font, v - font * 0.68, font * 2.6, font * 1.36);
      label(c, W.nell, p.mx, v, font * 0.91, ivory);
    }
  }
  if (marked) {
    const side = Number(slip > 0);
    for (const x of [origin + slip * r, p.marker + g.copy.path[peak][3] * r]) {
      arc(c, x, y, r, '#8c361e', 2);
      signature(c, x, y, Math.max(9, r * 0.35));
    }
    c.fillStyle = '#22121bde';
    c.fillRect(0, h * 0.873, w, h * 0.127);
    label(c, W.yours[side], w / 2, 0.899 * h, font, '#ffd698');
    label(c, W.hers[side], w / 2, 0.95 * h, font, '#fff3c9');
  }
  c.restore();
}

export function introduce(c, edge, y, w, h, r, g) {
  const first = g.step === 0 && g.t < 6 * HZ;
  const font = clamp(h * 0.024, 13, 20);
  const side = edge < w / 2 ? -1 : 1;
  const x = edge - side * Math.max(2.6 * r, font * 2.3);
  const width = (first ? 9.2 : 3.5) * font;
  const u = clamp(x, width / 2 + 6, w - width / 2 - 6);
  const v = y + r * 1.17;
  c.save();
  line(c, u, v, edge - side * r * 0.78, y + r, ivory, 2);
  c.fillStyle = ink;
  c.fillRect(u - width / 2, v - font * 0.77, width, font * 1.54);
  label(c, first ? W.watching : W.nell, u, v, font, ivory);
  c.restore();
}
