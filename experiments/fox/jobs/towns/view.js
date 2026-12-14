import * as cast from '../../cast/index.js';
import { mulberry32 } from '../../../kit/seed.js';
import { line } from './rules.js';
import { captions, pieceAt } from './text.js';
import { backstage } from './c.js';
export { captions };

const ink = '#1c1226',
  plum = '#462036',
  wine = '#802c39',
  gold = '#ffce79',
  ivory = '#fff2ca',
  mint = '#96f9d7',
  orange = '#ff9675',
  blue = '#24213b',
  tau = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const { line: rule, star, oval, cut } = cast;
function box(c, x, y, w, h, color) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}
function disc(c, x, y, r, color) {
  oval(c, x, y, r, r, color);
}
function ring(c, x, y, r, width, color) {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}
function label(c, s, x, y, size, width, color = ivory, align = 'center', book = false) {
  if (!s) return;
  c.fillStyle = color;
  c.font = (book ? 'bold ' : '600 ') + cast.typeSize(size) + 'px ' + (book ? 'Georgia, serif' : 'system-ui, sans-serif');
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillText(s, x, y, Math.max(1, width));
}
function glow(c, x, y, r, inside) {
  const light = c.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, inside);
  light.addColorStop(1, '#ffc66900');
  disc(c, x, y, r, light);
}

// Three cached cloth prints. A roof, shutter or window is cut only
// when a different town takes that part of the stage.
function town(c, p, lit) {
  const { x, y, w, h, id, main } = p;
  const random = mulberry32(id + 145);
  const edge = ['#632642', '#323059', '#383d55', '#713741', '#533058'][id % 5];
  c.save();
  c.translate(x, y);
  c.beginPath();
  c.rect(0, 0, w, h);
  c.clip();
  const dusk = c.createLinearGradient(0, 0, 0, h);
  for (const [u, v] of [
    [0, edge],
    [0.29, '#ec9043'],
    [0.54, '#ffce70'],
    [0.79, '#d65831'],
    [1, plum],
  ])
    dusk.addColorStop(u, v);
  box(c, 0, 0, w, h, dusk);
  c.save();
  c.scale(w, h);
  glow(c, 0.49, 0.42, 0.49, lit ? '#fff6baff' : '#ffefabbe');
  c.restore();
  for (let i = 0; i < w / 4; i++) {
    const bx = random() * w;
    rule(c, bx, 0, bx + (random() - 0.5) * 6, h, i % 3 ? '#fff6bf10' : '#6c202813', random() * 1.6 + 0.25);
  }
  for (let i = 0; i < w / 13; i++) {
    const sx = random() * w,
      sy = random() * 0.38 * h;
    star(c, sx, sy, random() * 3 + 0.8, ivory);
  }
  for (let layer = 0; layer < 2; layer++) {
    const unit = Math.min(w / (main ? 17 : 9), h * 0.16);
    const fill = layer ? ink : edge;
    for (let left = -unit; left < w;) {
      const dx = unit * (0.65 + random() * 0.75);
      const base = h * (0.86 + layer * 0.09 - random() * 0.14);
      const peak = base - unit * (0.19 + 0.73 * random());
      const ridge = left + dx * (0.36 + 0.24 * random());
      box(c, left, base, dx + 1, h - base, fill);
      c.beginPath();
      c.moveTo(left - 2, base + 1);
      c.lineTo(ridge, peak);
      c.lineTo(left + dx + 2, base + 1);
      c.fill();
      if (random() > 0.52) box(c, left + dx * 0.27, peak - 2, dx * 0.115, base - peak + 3, fill);
      for (let j = 0; j < 3; j++) {
        const sx = left + dx * (0.2 + 0.25 * j),
          sy = base + dx * 0.09;
        if (random() > 0.23) box(c, sx, sy, dx * 0.11, dx * 0.18, layer ? gold : '#db7942');
      }
      left += dx;
    }
  }
  if (main) {
    for (const side of [0, 1]) {
      c.save();
      c.translate(side * w, 0);
      c.scale(side ? -1 : 1, 1);
      const size = Math.min(w * 0.112, h * 0.44);
      c.save();
      c.scale(size, h);
      cut(c, 'M0 0H1.55Q1.28 .21 .38 .42Q.32 .55 .76 1H0Z', wine);
      cut(c, 'M0 0H1.13Q1 .18 .27 .42Q.16 .61 .54 1H0Z', plum);
      cut(c, 'M0 0H.67Q.67 .16 .14 .42Q.08 .65 .33 1H0Z', ink);
      cut(c, 'M0 .47L.36 .41 .43 .445 0 .505Z', gold);
      c.restore();
      const lx = size * 0.97,
        ly = h * (side ? 0.34 : 0.43);
      rule(c, lx, 0, lx, ly, ink, 1.2);
      glow(c, lx, ly, h * 0.13, '#ffd36ebd');
      cast.lamp(c, lx, ly, Math.min(11, h * 0.036), 0, 0, true);
      c.restore();
    }
    // Forty windows stay in place when the town changes.
    for (let i = 0; i < 40; i++) {
      const dx = w / 40;
      box(c, dx * (i + 0.26), h - 7, Math.max(2, dx * 0.48), 4, i === id ? mint : '#cd7743');
    }
  }
  c.restore();
}

// Nine tiny paper emblems. The current one rides with the incoming
// moon. The same cut fills its place on the strip after a clean tap.
const icons = [
  'M-6 8Q-7 -8 6 -9L6 -4 3 -1 6 -2Q4 5 -3 5L-6 9 -2 1Z',
  'M-9 -2L-2 -5 3 -1 -3 3ZM4 -3L7 -8 8 -6ZM5 -1L10 -1 9 1ZM4 1L9 5 6 6Z',
  '',
  'M-7 7L-1 -9 7 5 2 4 -1 -3 -3 7Z',
  'M-9 -3Q-1 4 9 -4Q6 6 2 6Q-5 8 -9 -3Z',
  'M-9 -3L1 1 9 -4 7 2 3 6 -3 6 -7 3ZM-8 -6L6 -1 -5 -2Z',
  'M-4 9L0 2 -5 2 0 -4 -2 -9 5 -3 0 -1 5 1Z',
  'M-8 6L-6 -6 8 -1 -2 1 9 3Z',
  'M0 7Q-13 -2 -6 -6Q-3 -9 0 -4Q5 -10 8 -5Q11 0 0 7Z',
];
function emblem(c, i, x, y, r) {
  c.save();
  c.translate(x, y);
  c.scale(r / 10, r / 10);
  if (i === 2) {
    disc(c, 0, 0, 2, ink);
    ring(c, 0, 0, 6, 1.8, ink);
  } else cut(c, icons[i], i === 8 ? wine : ink);
  c.restore();
}

function layout(w, h, g, reduced) {
  const small = w < 660;
  const strip = Math.min(small ? 56 : 46, h * 0.137);
  const split = h * line;
  const help = Math.min(h * 0.078, small ? 34 : 40);
  const top = split - strip - help;
  const frames = [{ x: 0, y: 0, w, h: top, main: true, id: g.live.id }];
  for (let j = 0; j < 2; j++)
    frames.push({ x: (j * w) / 2 + 4, y: split + 4, w: w / 2 - 8, h: h - split - 8, id: g.tiles[j].id });
  const time = reduced ? 0 : g.t / 60;
  return { w, h, strip, split, top, help, frames, small, reduced, time };
}
const project = (pane, p) => ({
  x: pane.x + pane.w * p.x,
  y: pane.y + pane.h * (0.43 + 0.69 * (p.y - 0.48)),
});
function actor(p, f, reduced) {
  const { w, h } = p;
  const nose = project(p, f);
  const r = Math.min(w * 0.087, h * 0.087);
  const edge = f.vx > 0 ? f.x : 1 - f.x;
  // The cast faces left. Turn its paper edge-on at a reversal,
  // keeping the nose fixed in the same coordinates as the light.
  const room = Math.min(1, (edge * w) / (4.66 * r));
  const flip = clamp(-f.vx / 0.055, -room, room);
  const open = reduced ? 0.11 : 0.14 + 0.1 * Math.sin(f.a * 8);
  const x = nose.x,
    y = nose.y + r * 0.93;
  // Keep her nose on the route as the feet cycle beneath the shared
  // cutout. Each foot plants for half a stride, then lifts on return.
  const step = reduced ? 0 : f.a * 16;
  const legs = [-1, 1].map((side) => {
    const hip = 1.83 + 0.48 * side;
    const toX = hip + side * 0.62 * Math.cos(step);
    const toY = 3.48 - (reduced ? 0 : 0.46 * Math.max(0, side * Math.sin(step)));
    const world = (u, v) => [x + flip * r * u, y + r * v];
    return [
      world(hip, 2.35),
      world(hip + 0.43 * (toX - hip) + side * 0.15, 2.89),
      world(toX, toY),
      world(toX - 0.26, toY),
    ];
  });
  const radius = Math.min(w * 0.073, h * 0.108);
  const mx = p.x + w * (0.5 + 0.124 * Math.sin(f.a + 0.85)),
    my = p.y + h * (0.206 + 0.028 * Math.cos(f.a * 2));
  const wing = reduced ? -0.25 : Math.sin(f.a * 10) * 0.6;
  return { x, y, r, flip, open, mx, my, radius, wing, legs, bx: mx + radius * 1.59, by: my + radius * 0.19 };
}
function puppets(c, p, a, lit) {
  const { x, y, r, flip, open, mx, my, radius, bx, by, wing } = a;
  c.save();
  c.beginPath();
  c.rect(p.x, p.y, p.w, p.h);
  c.clip();
  cast.rod(c, mx, my + radius * 0.78, mx + radius * 0.4, p.y + p.h, radius * 0.65);
  if (lit) glow(c, mx, my, radius * 2.55, '#fff0a7bc');
  cast.moon(c, mx, my, radius, 0, lit);
  cast.bird(c, bx, by, radius * 0.39, wing, lit);
  cast.rod(c, x + flip * 1.8 * r, y + r * 1.8, x + flip * r * 2.5, p.y + p.h, r * 0.77);
  c.lineCap = 'round';
  for (const leg of a.legs)
    for (let k = 1; k < 4; k++) rule(c, ...leg[k - 1], ...leg[k], ink, r * (k === 1 ? 0.29 : 0.18));
  c.translate(x, y);
  c.scale(flip, 1);
  if (lit) {
    c.globalAlpha = 0.16;
    for (let j = 0; j < 3; j++) {
      const a = (tau * j) / 3;
      cast.fox(c, r * 0.11 * (1 + Math.cos(a)), r * 0.08 * (1 + Math.sin(a)), r, open, true);
    }
    c.globalAlpha = 1;
  }
  cast.fox(c, 0, 0, r, open, lit);
  c.restore();
}
function trail(c, p, g, side) {
  const target = project(p, g.offer.goal);
  const at = project(p, g.tiles[side]);
  const far = g.offer.films[side].far;
  const color = g.open[side] ? mint : far ? '#ffbb94' : gold;
  const r = clamp(p.w * 0.051, 11, 18);
  const closing = clamp(g.left / 120);
  // On the first set a single ring closes. Later two lights approach
  // from opposite ends or pass the lead along three quarter-beats.
  const radius = r + 3 + closing * clamp(p.w * 0.071, 10, 22);
  c.save();
  c.beginPath();
  c.rect(p.x, p.y, p.w, p.h);
  c.clip();
  c.setLineDash([3, 5]);
  rule(c, at.x, at.y, target.x, target.y, '#3e223dbf', 2);
  c.setLineDash([]);
  ring(c, target.x, target.y, radius, 4, plum);
  ring(c, target.x, target.y, radius, 2, color);
  if (g.set.cue === 'two-lights') {
    for (const j of [-1, 1]) {
      const x = target.x + j * (r + closing * p.w * 0.31);
      disc(c, x, target.y, 5, ink);
      disc(c, x, target.y, 3.2, color);
    }
  } else if (g.set.cue === 'relay') {
    for (let j = 0; j < 3; j++) {
      const u = clamp((g.left - 24 * (2 - j)) / 24);
      const x = target.x - Math.sign(g.offer.goal.vx) * (r + 6 + p.w * 0.095 * (3 - j));
      disc(c, x, target.y, 4.7, ink);
      disc(c, x, target.y, 3.3, u === 0 ? mint : gold);
      if (u > 0 && u < 1) star(c, x, target.y - 11 * u, 6, plum);
    }
  }
  disc(c, target.x, target.y, r, ink);
  ring(c, target.x, target.y, r, 1.6, color);
  if (far) {
    star(c, target.x - r * 0.29, target.y + r * 0.08, 0.52 * r, color);
    star(c, target.x + r * 0.31, target.y - r * 0.14, 0.48 * r, color);
  } else star(c, target.x, target.y, 0.76 * r, color);
  c.restore();
}
function strip(c, p, g, a) {
  const { w, split, strip, top, help, small } = p;
  const y = split - strip;
  box(c, 0, top, w, help, plum);
  if(!g.host)label(c, a.line, w / 2, top + help * 0.5, small ? 14 : 18, w - 14, g.ready || g.bank ? mint : ivory);
  box(c, 0, y, w, strip, ink);
  const count = g.mode === 'trick' ? 3 : g.mode === 'learn' ? 2 : 9;
  const r = Math.min(16, (strip - (small ? 19 : 0)) * 0.39, w * 0.039);
  const dx = Math.min(w * 0.102, 2 * r + (small ? 6 : 10));
  const center = y + (strip + (small ? 17 : 0)) / 2;
  for (let i = 0; i < count; i++) {
    const x = w / 2 + (i - (count - 1) / 2) * dx;
    const shown = g.pieces[i];
    disc(c, x, center, r, shown ? ivory : '#392d44');
    if (shown) emblem(c, pieceAt(g, i), x, center, r * 0.82);
    else if (shown === false) rule(c, x - 0.53 * r, center, x + 0.53 * r, center, orange, 2.2);
    if (i === g.pieces.length) ring(c, x, center, r, 1.8, gold);
  }
  const space = small ? w / 2 - 12 : (w - count * dx) / 2 - 14;
  const ty = small ? y + 11 : center;
  if(!g.focus)label(c, a.count, 9, ty, small ? 12 : 15, space, gold, 'left');
  if(!g.focus)label(c, a.piece, w - 9, ty, small ? 13 : 16, space, ivory, 'right', true);
}
export function feedbackBox(g, w, h) {
  const f = g.feedback;
  if (!f || g.lesson || g.phase === 'end') return null;
  const span = Math.min(144, w * 0.42);
  const hand = { x: f.x * w, y: f.y * h };
  const x = clamp(hand.x, span / 2 + 5, w - span / 2 - 5);
  // Keep the badge between the town name and the tap cue.
  const top = line*h+4+(w<660?13:16)+11+25, bottom=h-34-25;
  if(bottom<top)return null;
  const frames = layout(w, h, g, true).frames;
  const marks = frames
    .slice(1)
    .flatMap((pane, i) => (g.offer.films[i].match ? [project(pane, g.offer.goal)] : []));
  const options = [hand.y - 65, hand.y + 65, top, bottom].map((y) => clamp(y, top, bottom));
  const clear = (y) =>
    Math.abs(hand.y - y) >= 50 &&
    marks.every((q) => Math.abs(q.x - x) > span * 0.5 + 23 || Math.abs(q.y - y) > 48);
  const y = options.find(clear);
  if(y==null)return null;
  return { x, y, span, hand };
}
function timing(c, p, g, a) {
  const b = feedbackBox(g, p.w, p.h);
  if (!b) return;
  const { x, y, span, hand } = b;
  const color = g.feedback.kind === 'hit' ? mint : orange;
  if (g.feedback.dt !== null) {
    ring(c, hand.x, hand.y, 10, 2, color);
    rule(c, hand.x, hand.y, x, y, ink, 1.6);
  }
  box(c, x - span / 2, y - 25, span, 50, ink);
  label(c, a.feedback, x, y - (a.timing ? 12 : 0), 12, span - 4, color);
  if (a.timing) {
    label(c, a.timing, x, y + 3, 13, span - 4);
    rule(c, x - 39, y + 16, x + 39, y + 16, '#926475', 1);
    rule(c, x, y + 11, x, y + 21, gold, 2);
    disc(c, x + 38 * clamp(g.feedback.dt / 36, -1, 1), y + 16, 3, color);
  }
}
function marks(c, p, g, actors) {
  const a = captions(g);
  const { w, h, frames, top, small } = p;
  const fs = small ? 13 : 16;
  for (let i = 0; i < 3; i++) {
    const b = frames[i],
      hand = actors[i],
      side = i - 1,
      live = !i;
    const f = g.offer.films[side];
    const bright = f?.match;
    const border = g.open[side] ? mint : f?.far ? orange : gold;
    const cue = i === 1 ? a.leftCue : a.rightCue;
    const n = live ? g.pieces.findLastIndex(Boolean) : g.piece;
    if ((live && n >= 0) || bright) {
      const r = hand.radius * 0.6;
      const y = hand.my + hand.radius * 0.86;
      disc(c, hand.mx, y, r, ivory);
      ring(c, hand.mx, y, r, 1, plum);
      emblem(c, pieceAt(g, n), hand.mx, y, r * 0.8);
    }
    if (live) {
      if (g.focus) continue;
      if (a.next && !a.intro) {
        box(c, w / 2 - 52, top - 29, 104, 21, ink);
        label(c, a.next, w / 2, top - 18, 12, 100, ivory);
      }
      box(c, 0, 0, w, fs + 12, '#170e21d9');
      label(c, a.live, 10, (fs + 12) / 2, fs, w * 0.49 - 10, ivory, 'left');
      label(c, a.status, w - 10, (fs + 12) / 2, fs, w * 0.49 - 10, gold, 'right');
      if (a.intro) {
        box(c, 0, top - 24, w, 24, ink);
        label(c, a.intro, w / 2, top - 12, fs - 1, w - 12, gold);
      }
      continue;
    }
    if (!bright && (g.mode === 'learn' || g.lesson)) box(c, b.x, b.y, b.w, b.h, '#130f2766');
    c.strokeStyle = bright ? border : '#654353';
    c.lineWidth = bright ? 3 : 1.5;
    c.strokeRect(b.x - 1, b.y - 1, b.w + 2, b.h + 2);
    if(!g.focus){
    const title = i === 1 ? a.left : a.right;
    const tw = Math.min(b.w * 0.72, title.length * fs * 0.65 + 17);
    box(c, b.x, b.y, tw, fs + 11, ink);
    label(c, title, b.x + 7, b.y + (fs + 11) / 2, fs, tw - 12, bright ? gold : ivory, 'left');
    }
    if (bright && g.phase !== 'end') trail(c, b, g, side);
    if (bright && g.mode==='learn' && g.phase!=='end') {
      // Mark the same panel the rules accept, even in the focused lesson.
      c.strokeStyle=g.ready && !g.demonstrating?mint:gold;
      c.lineWidth=5;
      c.strokeRect(b.x+3,b.y+3,b.w-6,b.h-6);
      star(c,b.x+b.w-21,b.y+21,14,c.strokeStyle);
    }
    if (cue && (!g.focus || g.mode==='learn' && g.ready && !g.demonstrating)) {
      box(c, b.x, b.y + b.h - 30, b.w, 30, ink);
      label(c, cue, b.x + b.w / 2, b.y + b.h - 15, fs + 1, b.w - 6, bright ? border : ivory);
    }
  }
  strip(c, p, g, a);
  timing(c, p, g, a);
}
function audio(sound) {
  let previous;
  return (g) => {
    const s = g.signal;
    if (!s || s === previous || g.tickCount - s.tick > 8) return;
    previous = s;
    if (s.kind === 'meet') sound.note?.(1);
    if (s.kind === 'start' || s.kind === 'return') sound.note?.(0);
    if (s.kind === 'break') sound.paper?.();
    if (['cut', 'piece', 'rare'].includes(s.kind)) {
      if (s.kind === 'piece' || s.kind === 'rare') sound.echo?.();
      else {
        sound.knock?.(true);
        sound.note?.(2 + (g.hits % 2));
      }
    }
  };
}
function painter(motion, sound) {
  const hear = audio(sound);
  return (w, h, g) => {
    const p = layout(w, h, g, motion === 'reduced');
    const actors = p.frames.map((b, i) => actor(b, i ? g.tiles[i - 1] : g.live, p.reduced));
    return {
      p,
      actors,
      finish(c) {
        marks(c, p, g, actors);
        hear(g);
      },
    };
  };
}
export function mountC(canvas, { motion = 'full', sound = {} } = {}, createRenderer) {
  return backstage(canvas, painter(motion, sound), town, createRenderer);
}
export function mount(canvas, { look = 'a', motion = 'full', sound = {} } = {}) {
  if (look === 'c') return mountC(canvas, { motion, sound });
  const c = canvas.getContext('2d', { alpha: false });
  if (!c) throw Error('Missing cloth');
  const lit = look === 'b',
    paint = painter(motion, sound);
  let w, h, cache;
  function resize() {
    w = Math.max(1, canvas.clientWidth);
    h = Math.max(1, canvas.clientHeight);
    const d = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(1600000 / (w * h)));
    canvas.width = Math.round(w * d);
    canvas.height = Math.round(h * d);
    cache = document.createElement('canvas');
    cache.width = canvas.width;
    cache.height = canvas.height;
    cache.ids = '';
  }
  resize();
  return {
    resize,
    dispose() {
      cache = null;
    },
    draw(g) {
      if (!cache || c.isContextLost?.()) return false;
      if (w < 44 || h < 144) return true;
      const { p, actors, finish } = paint(w, h, g);
      const key = p.frames.map((b) => b.id).join('/');
      if (key !== cache.ids) {
        const b = cache.getContext('2d');
        b.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
        box(b, 0, 0, w, h, ink);
        for (const frame of p.frames) town(b, frame, lit);
        cache.ids = key;
      }
      c.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
      c.drawImage(cache, 0, 0, w, h);
      for (const [i, b] of p.frames.entries()) puppets(c, b, actors[i], lit);
      finish(c);
      return true;
    },
  };
}

export function thumb(c, { x, y, w, h, lit = false }, g, puppets = cast) {
  c.save();
  c.translate(x, y);
  c.beginPath();
  c.rect(0, 0, w, h);
  c.clip();
  box(c, 0, 0, w, h, blue);
  const frames = [
    { x: 0, y: 0, w, h: h * 0.63 },
    ...[0, 1].map((i) => ({ x: (i * w) / 2, y: h * 0.66, w: w * 0.49, h: h * 0.34 })),
  ];
  for (const [i, b] of frames.entries()) {
    const f = i ? g.tiles[i - 1] : g.live;
    const a = actor(b, f, true);
    box(c, b.x, b.y, b.w, b.h, ['#dc8352', '#ffc571', '#efa467', '#ef9e5b'][f.id % 4]);
    puppets.moon(c, a.mx, a.my, a.radius, 0, lit);
    c.save();
    c.translate(a.x, a.y);
    c.scale(a.flip, 1);
    puppets.fox(c, 0, 0, a.r, a.open, lit);
    c.restore();
    if (i && g.offer.films[i - 1].match) {
      const q = project(b, g.offer.goal);
      puppets.star(c, q.x, q.y, h * 0.051, ink);
    }
  }
  if (g.feedback?.dt != null) {
    const f = g.feedback;
    const side = f.x < 0.5 ? 0.25 : 0.75;
    const cx = side * w,
      cy = 0.925 * h;
    rule(c, cx - 0.17 * w, cy, cx + 0.17 * w, cy, ink, 2);
    rule(c, cx, cy - 0.035 * h, cx, cy + 0.035 * h, ink, 1);
    disc(c, cx + clamp(f.dt / 30, -1, 1) * 0.16 * w, cy, h * 0.03, f.kind === 'hit' ? mint : orange);
  }
  c.restore();
}
