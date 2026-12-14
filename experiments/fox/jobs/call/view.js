import * as cast from '../../cast/index.js';
import { clamp, names, axes, pull, tail } from './score.js';
import { captions } from './text.js';
import { litCall, paintCall } from './c.js';
import { cloth, pose, flat, glow, ink, gold, cream } from './theatre.js';
export { captions };

const { line, oval, star } = cast;
const hues = ['#ffe49a', '#7be4c9', '#ff9d7f', '#adcaff'];
const tau = Math.PI * 2;
const height = (h) => Math.round(0.455 * h);
const ease = (n) => clamp(n) ** 2 * (3 - 2 * clamp(n));
function ring(c, x, y, r, color, width, fraction = 1) {
  c.beginPath();
  c.arc(x, y, r, -tau * 0.25, (fraction - 0.25) * tau);
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}
function label(c, text, x, y, size, width, color = cream, align = 'center', sans = false) {
  c.fillStyle = color;
  c.textBaseline = 'middle';
  c.textAlign = align;
  c.font = 'bold ' + cast.typeSize(size) + 'px ' + (sans ? 'system-ui,sans-serif' : 'Georgia,serif');
  c.fillText(text, x, y, width);
}
function arrow(c, x, y, lane, length, color) {
  const [u, v] = axes[lane];
  const a = x + u * length,
    b = y + v * length;
  line(c, x, y, a, b, color, 3.2);
  for (const sign of [-1, 1]) line(c, a, b, a - 7 * u + sign * 6 * v, b - 7 * v + sign * 6 * u, color, 3.2);
}
function accents(c, p, g, w, h, reduced) {
  const { r } = p;
  const tips = [
    [p.mx, p.my],
    [p.bx, p.by],
    [p.x + 1.35 * r, p.y],
    [p.drumX, p.drumY],
  ];
  if (p.listening) tips[3] = tips[0];
  for (const [k, [x, y]] of tips.entries()) {
    const f = p.accents[k];
    if (!f) continue;
    c.save();
    c.globalAlpha = f;
    const reach = r * (reduced ? 1 : 1.65 - 0.61 * f);
    if (k === 3 || p.listening) {
      for (const scale of [0.64, 0.94]) ring(c, x, y, reach * scale, cream, 1.8);
    }
    for (let j = 0; j < 7; j++) {
      const a = ((j + 0.3) * tau) / 7;
      star(c, x + reach * Math.cos(a), y + reach * Math.sin(a), r * 0.12, cream, a);
    }
    c.restore();
  }
  if (g.joint?.good && !reduced) {
    const dt = g.tickCount - g.joint.tick;
    for (let i = 0; i < 18; i++) {
      const q = clamp((dt - i * 1.5) / 34);
      if (q > 0 && q < 1)
        star(c, w * (0.1 + i * 0.047), h - r * (0.36 + q * 1.8), r * 0.15 * Math.sin(Math.PI * q), cream, i);
    }
  }
}

// The gold line means "arrive". The four rings are that many ticks to
// its right. The stars on one vertical thread share a single entrance.
function strings(c, g, w, h, top, reduced, text) {
  const t = g.tickCount,
    age = g.thread?.age ?? g.age;
  const row = (h - top) * 0.158,
    y0 = top + (h - top) * 0.205;
  const left = clamp(w * 0.235, 79, 168),
    end = w - w * 0.045;
  const unit = (end - left) / 245;
  const y = (k) => y0 + k * row;
  const size = clamp(row * 0.32, 12, 19),
    r = clamp(row * 0.25, 8, 16);
  const edge = y(3) + row * 0.51,
    bottom = h - edge;
  const n = g.next,
    first = g.beats.find((b) => b.at > t);
  const beat = 1 - clamp((t - (g.beatAt ?? -60)) / 18);
  const sky = c.createLinearGradient(0, top, 0, h);
  sky.addColorStop(0, '#411d30');
  sky.addColorStop(0.24, '#281827');
  sky.addColorStop(1, '#18111e');
  c.fillStyle = sky;
  c.fillRect(0, top, w, h - top);
  line(c, 0, top, w, top, gold, 1.6);
  if (!g.focus) label(c, text.tag, w * 0.036, top + row * 0.36, size, w * 0.62, gold, 'left');
  if (!g.focus) label(c, text.count, w * 0.964, top + row * 0.36, size, w * 0.25, cream, 'right', true);
  const rail = top + row * 0.697;
  line(c, 0, rail, w, rail, '#995748', 1);
  line(c, 0, rail, (w * g.hits) / g.total, rail, gold, 2);
  if (beat) glow(c, left, (y(0) + y(3)) / 2, row * 2.4, '#ff984028');
  line(c, left, rail, left, edge, beat ? cream : '#d59a62', 1.7 + beat * 2);

  // Show the following entrance in advance, even while the first is in flight.
  for (const b of g.beats) {
    const x = left + (b.at - t) * unit;
    if (x < left || x > end || b.calls.length === 1) continue;
    c.save();
    c.setLineDash([2, 5]);
    const lanes = b.calls.map((call) => call.lane);
    line(c, x, y(Math.min(...lanes)), x, y(Math.max(...lanes)), '#ffdeab8f', 1.7);
    c.restore();
  }
  for (let k = 0; k < 4; k++) {
    const tint = hues[k],
      v = y(k),
      active = n?.lane === k;
    if (g.focus && !active) continue;
    const c0 = g.calls.find((c) => c.lane === k && (c.answer ? c.answer.land > t : c.at + tail > t));
    const delay = c0?.delay ?? g.delays[k];
    const long = c0?.force || (active && g.holding && Math.hypot(g.hand[2], g.hand[3]) >= 132);
    const mark = left + unit * (delay - (long ? pull : 0));
    const hit = clamp(1 - (t - g.landed[k]) / 24);
    if (active || hit) {
      c.fillStyle = tint + (active ? '54' : '0e');
      c.fillRect(0, v - row * 0.47, w, row * 0.94);
    }
    if(active){
      c.fillStyle=tint;
      c.fillRect(0,v-row*.47,5,row*.94);
      line(c,left,v,end,v,tint,2);
      arrow(c,left-17,v,k,10,cream);
    }
    const helper = text['helper' + k];
    if(!g.focus)label(
      c,
      text[names[k]],
      left * 0.39,
      helper ? v - row * 0.13 : v,
      size + (active ? 2 : 0),
      left * 0.64,
      active ? cream : tint
    );
    if (!g.focus && helper) label(c, helper, left * 0.39, v + row * 0.21, size - 1, left * 0.64, tint);
    if(!active)line(c, left, v, end, v, '#a6776c', 1);
    for (let j = 1; j < 8; j++) {
      const x = left + unit * j * g.pulse;
      if (x < end) line(c, x, v - 3, x, v + 3, '#ac766c', 1);
    }
    line(c, left, v, mark, v, tint, active ? 3 : 1);
    oval(c, left, v, 4 + 4 * hit, 4 + 4 * hit, hit ? cream : gold);
    if (hit) star(c, left, v, r * 1.44, cream);
    const at = c0?.at + (long ? pull : 0);
    if (active && Math.abs(at - t) < 20) glow(c, mark, v, r * 3.5, tint + '78');
    oval(c, mark, v, r, r, ink);
    if(active || !g.host)ring(c, mark, v, r, active ? cream : tint + 'aa', active ? 2.8 : 1.4);
    if (active) ring(c, mark, v, r + 4, tint, 2, 1 - clamp((at - t) / 69));
    if (text['source' + k]) {
      const u = reduced ? 1 : ease((age - k * 10) / 70);
      if (u < 1) oval(c, left + (mark - left) * u, v, r * 0.32, r * 0.32, tint);
      if(!g.focus)label(c, text['source' + k], end, v + row * 0.31, size - 1, (end - left) * 0.8, tint, 'right', true);
    }
    for (const call of g.calls) {
      if (call.lane !== k) continue;
      if (call.answer) {
        const a = call.answer;
        if (t > a.land) continue;
        const len = a.land - a.tick;
        const x = left + (a.land - t) * unit;
        line(c, x, v, left + unit * len, v, tint, a.firm ? 4 : 2);
        oval(c, x, v, 6, 6, tint);
        oval(c, x, v, 2.4, 2.4, ink);
      } else {
        if (t >= call.at + tail) continue;
        const x = left + Math.max(0, call.beat - t) * unit;
        if (x > end) continue;
        const next = g.next?.index === call.index && active;
        if (g.focus && !next) continue;
        const scale = next ? 1.05 : call.index === first?.index ? 0.87 : 0.66;
        star(c, x, v, r * scale + 2, ink);
        star(c, x, v, r * scale, t > call.at + pull ? '#ff8066' : tint);
      }
    }
  }
  line(c, 0, edge, w, edge, '#754431', 1);
  if(!g.focus)label(c, text.cue, w * 0.035, edge + bottom * 0.244, size, w * 0.415, gold, 'left');
  if (!g.focus) label(c, text.status, w * 0.965, edge + bottom * 0.244, size, w * 0.5, cream, 'right');
  if(!g.host)label(c, text.line, w / 2, edge + bottom * 0.678, clamp(bottom * 0.267, 14, 24), w * 0.94);
}

function gesture(c, g, text, w, h, reduced) {
  const next = g.next;
  const size = clamp(w * 0.042, 14, 21);
  if (next && g.phase !== 'end' && !g.copy && !g.bank) {
    const y = height(h) * 0.835,
      x = w * 0.5;
    const k = next.lane;
    const u = reduced ? 1 : 1 - clamp((next.when - g.tickCount) / 68);
    const r = Math.max(22, Math.min(0.081 * height(h), 31));
    oval(c, x, y, r, r, ink);
    if(!g.host)ring(c, x, y, r + 3, cream, 2.8, u);
    arrow(c, x - axes[k][0] * 9, y - axes[k][1] * 9, k, next.force ? 26 : 19, hues[k]);
  }
  const [a, b, dx, dy] = g.hand;
  if (g.holding && next && (g.wait !== null || next.attention || next.force)) {
    const scale = Math.min(w, h) / 1000;
    const x = (w * a) / 1000 - scale * dx,
      y = (h * b) / 1000 - scale * dy;
    const [u, v] = axes[next.lane];
    const reach = (next.force || next.attention ? 147 : 82) * scale;
    c.save();
    c.setLineDash([3, 5]);
    line(c, x, y, x + reach * u, y + reach * v, cream, 2.2);
    c.restore();
    ring(c, x + reach * u, y + reach * v, 9, ink, 5);
    ring(c, x + reach * u, y + reach * v, 9, gold, 2.5);
  }
  if ((dx || dy) && g.phase !== 'end') {
    const x = (w * a) / 1000,
      y = (h * b) / 1000;
    const scale = Math.min(w, h) / 1000;
    line(c, x, y, x - dx * scale, y - dy * scale, ink, 6);
    line(c, x, y, x - dx * scale, y - dy * scale, cream, 3);
    star(c, x, y, Math.hypot(dx, dy) >= 132 ? 18 : 10, gold);
  }
  if (text.feedback) {
    const f = g.feedback;
    const half = Math.min(w * 0.32, size * 5.8);
    const x = clamp(f.x * w, half + 3, w - half - 3);
    const y = clamp(f.y * h + (f.y < 0.23 ? 54 : -54), size, h - size);
    const ok = ['good', 'firm'].includes(f.word);
    c.fillStyle = ok ? '#075653' : '#962d2a';
    c.fillRect(x - half, y - size * 0.87, half * 2, size * 1.74);
    label(c, text.feedback, x, y, size, 2 * half - 10);
  }
}

function sounds(sound) {
  let prior = null,
    at = -1;
  return (g) => {
    if (g.phase === 'ready') return;
    if (g.tickCount < at) prior = null;
    at = g.tickCount;
    for (const s of g.signals) {
      if ((prior && s.id <= prior.id) || at - s.tick > 8) continue;
      prior = s;
      if (s.kind === 'answer') sound.note?.(s.lane);
      if (s.kind === 'beat') sound.knock?.(false);
      if (s.kind === 'pulse') sound.prop?.('seats');
      if (s.kind === 'firm') sound.knock?.(true);
      if (s.kind === 'call') sound.paper?.();
      if (s.kind === 'miss') sound.gust?.();
      if (s.kind === 'together') sound.echo?.();
    }
  };
}
function painter({ motion, sound = {} }) {
  const reduced = motion === 'reduced',
    audio = sounds(sound);
  return (frame, g, time) => {
    const { c, w, h, bg, lit } = frame;
    const upper = height(h),
      p = pose(g, w, upper, reduced);
    const t = reduced ? 0 : time;
    c.save();
    c.lineCap = 'round';
    if (frame.set) paintCall(frame, upper, p, t, reduced);
    else {
      c.drawImage(bg, 0, 0, w, upper);
      flat(c, w, upper, p, lit, reduced, t);
    }
    accents(c, p, g, w, upper, reduced);
    const text = captions(g);
    strings(c, g, w, h, upper, reduced, text);
    gesture(c, g, text, w, h, reduced);
    c.restore();
    audio(g);
  };
}
export function mountC(canvas, options = {}, renderer) {
  return litCall(canvas, painter(options), renderer);
}
export function mount(canvas, options = {}) {
  if (options.look === 'c') return mountC(canvas, options);
  const c = canvas.getContext('2d', { alpha: false });
  if (!c) throw Error('Canvas unavailable');
  const draw = painter(options),
    lit = options.look === 'b';
  let frame, dpr;
  function resize() {
    const w = Math.max(1, canvas.clientWidth),
      h = Math.max(1, canvas.clientHeight);
    dpr = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(1800000 / (w * h)));
    canvas.width = Math.round(dpr * w);
    canvas.height = Math.round(dpr * h);
    const bg = document.createElement('canvas');
    bg.width = canvas.width;
    bg.height = Math.round(height(h) * dpr);
    const b = bg.getContext('2d');
    b.scale(dpr, dpr);
    cloth(b, w, height(h), lit);
    frame = { c, w, h, bg, lit };
  }
  resize();
  return {
    resize,
    draw(g, time = 0) {
      if (!frame || c.isContextLost?.()) return false;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(frame, g, time);
      return true;
    },
    dispose() {
      frame = null;
    },
  };
}
export function thumb(c, { x, y, w, h, lit = false }, g, actors = cast) {
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  c.translate(x, y);
  const p = pose(g, w, h, false);
  flat(c, w, h, p, lit, true, 0, actors, true);
  // The last gesture stays legible between beats, even at 15 frames/s.
  const last = g.last;
  if (last) {
    const u = w * 0.48,
      v = h * 0.76;
    const r = Math.min(w, h) * (last.firm ? 0.15 : 0.105);
    oval(c, u, v, 1.33 * r, 1.33 * r, ink);
    const [dx, dy] = axes[last.lane];
    line(c, u, v, u + dx * r, v + dy * r, hues[last.lane], last.firm ? 3 : 1.6);
    star(c, u + dx * r, v + dy * r, r * 0.42, cream);
  }
  c.restore();
}
