import * as cast from '../../cast/index.js';
import { clamp, ease } from './helpers.js';
import { backstage, rig } from './c.js';
import {
  geometry,
  backdrop,
  beam,
  paper,
  glow,
  label,
  ring,
  origins,
  ink,
  mint,
  gold,
  cream,
} from './theatre.js';
import { captions, words as W } from './text.js';
export { captions };
export const tips = W.tips;

const { oval, line, star } = cast;
const red = '#902d28',
  green = '#006451';

// A second border counts in, then traces the time the picture must hold.
function frame(c, g, geom) {
  const { t, p, scene, light } = g;
  const hot = t >= p.open && t <= p.shut;
  const progress = hot ? (t - p.open) / (p.shut - p.open) : clamp(t / p.open);
  const frames = light.solo ? [scene.safeFrame] : scene.frames;
  const color = g.aligned ? green : light.gap < 0 ? red : ink;
  for (const [index, f] of frames.entries()) {
    if (index && p.kind === 'bite') continue;
    const fox = f.id === 'bite';
    const x = geom.px(f.x + (fox ? 1.14 * f.dir * f.r : 0));
    const y = geom.py(f.y);
    const r = f.r * geom.unit * (fox ? 1.99 : index ? 1.28 : 1) + 4;
    c.save();
    if(g.host){
      for(const a of [-1,1])for(const b of [-1,1]){
        line(c,x+a*r,y+b*r,x+a*r*.64,y+b*r,color,2);
        line(c,x+a*r,y+b*r,x+a*r,y+b*r*.64,color,2);
      }
      c.restore();continue;
    }
    if (!g.aligned) c.setLineDash([5, 4]);
    ring(c, x, y, r, cream, 4);
    ring(c, x, y, r, color, 2);
    c.restore();
    if (index) continue;
    const countdown = r + 5 + (hot || t > p.shut ? 0 : (1 - progress) * r * 0.42);
    ring(c, x, y, countdown, '#fffbe88c', 3.5);
    if (t <= p.shut) ring(c, x, y, countdown, hot ? color : '#93512f', 2.5, progress);
    star(c, x, y - countdown, 7.5, cream);
    star(c, x, y - countdown, 5, color);
  }
}

function guide(c, g, w, h, at, next, solo, size) {
  const x = w * at.x,
    y = h * at.y;
  const dx = next.x * w,
    dy = next.y * h;
  const color = solo ? mint : gold;
  const r = Math.max(22, Math.min(36, size * 1.85));
  const aim = !g.p.production || solo === g.light.solo;
  c.save();
  if (Math.hypot(dx - x, dy - y) > r * 0.32) {
    c.setLineDash([2, 5]);
    line(c, x, y, dx, dy, color, 2.6);
    c.setLineDash([]);
    star(c, dx, dy, 8, color);
  }
  if(!aim && g.host){
    star(c,x,y,r*.36,color);c.restore();return;
  }
  if (!aim) c.setLineDash([7, 4]);
  ring(c, x, y, r, ink, 6);
  ring(c, x, y, r, g.aligned && aim ? mint : color, 2.8);
  for (const dir of [-1, 1]) {
    line(c, x + r * 0.82 * dir, y, x + (r + 5) * dir, y, color, 2);
    line(c, x, y + r * 0.82 * dir, x, y + (r + 5) * dir, color, 2);
  }
  if (g.p.production && g.t > 52) {
    const side = x < 0.5 * w ? 1 : -1,
      u = x + side * (r + size * 1.75);
    c.fillStyle = ink;
    c.fillRect(u - size * 1.55, y - size * 0.7, 3.1 * size, 1.4 * size);
    label(c, solo ? W.one : W.both, u, y, size, color, 3 * size);
  }
  c.restore();
}

function audience(c, g, w, h, reduced) {
  const d = Math.min(0.015 * w, 0.019 * h);
  for (let i = 0; i < 2; i++) {
    const side = i ? 1 : -1;
    c.save();
    c.translate(i ? w : 0, 0);
    c.scale(-side, 1);
    for (let j = 0; j < 2; j++) {
      cast.crowd(c, d * (1.3 + 6 * j), 0.5 * h, d, 4, reduced ? 0 : g.t * 0.023 + j);
    }
    c.restore();
  }
}

function marks(c, w, h, g, geom, reduced) {
  const { p, scene, t } = g;
  const small = clamp(geom.unit * 0.034, 12, 18);
  const mid = clamp(geom.unit * 0.046, 15, 23);
  const text = captions(g);
  const x = g.hand.x * w,
    y = g.hand.y * h;
  const play = !g.copy && g.phase !== 'end';
  if (play && !p.learn) frame(c, g, geom);
  audience(c, g, w, h, reduced);
  if (!g.focus && text.origin) origins(c, w, h, g, reduced, g.thread?.age ?? g.intro, W.origins(g.crew));
  if (play) {
    if (!g.focus && t > p.shut && g.forecast) {
      const preview = (point, color) => {
        c.save();
        c.globalAlpha = reduced ? 0.84 : ease((t - p.shut) / 16);
        c.setLineDash([1, 6]);
        line(c, x, y, point.x * w, point.y * h, color, 2);
        star(c, point.x * w, point.y * h, 11, color);
        c.restore();
      };
      preview(g.forecast.target, gold);
      if (p.production) preview(g.forecast.safeTarget, mint);
    }
    if (p.production) guide(c, g, w, h, scene.safe, scene.nextSafe, true, small);
    guide(c, g, w, h, g.lead, scene.ahead, false, small);
    if (g.phase === 'ready' || g.wait || p.learn) {
      const to = g.light.solo && p.production && t ? scene.safe : g.lead;
      c.save();
      c.setLineDash([1, 6]);
      line(c, x, y, to.x * w, to.y * h, cream, 2.7);
      c.restore();
    }
    if (!g.focus) label(c, text.near, 0.026 * w, 0.544 * h, small, cream, 0.21 * w, 'left');
    if (!g.focus) label(c, text.far, 0.026 * w, 0.908 * h, small, cream, 0.21 * w, 'left');
    if (text.feedback) {
      const color = ['sharp', 'together', 'solo'].includes(g.feedback.word) ? green : red;
      const u = clamp(x, small * 3.45, w - small * 3.45),
        v = y - Math.max(40, 3 * small);
      c.fillStyle = color;
      c.fillRect(u - small * 3.2, v - 0.82 * small, 6.4 * small, small * 1.64);
      label(c, text.feedback, u, v, small, cream, 6.1 * small);
    }
  }
  if (!g.focus) label(c, text.tag, 0.026 * w, 0.034 * h, small, cream, w * 0.19, 'left');
  if(g.copy) label(c, text.cue, w * 0.461, 0.034 * h, mid, cream, 0.4 * w);
  if (!g.focus) label(c, text.status, 0.974 * w, 0.034 * h, small, gold, 0.285 * w, 'right');
  if (!g.focus && play && text.next && !text.origin) {
    const a = 0.23 * w;
    label(c, text.next, 0.975 * w, 0.546 * h, small, gold, a * 1.6, 'right');
  }
  const k = (g.i + t / p.span) / g.count;
  line(c, 0, 0.93 * h, w * k, 0.93 * h, gold, 3);
  star(c, w * k, 0.93 * h, 6, cream);
  if(!g.host)label(c, text.line, 0.5 * w, 0.964 * h, mid, cream, 0.95 * w);
}

function soundCues(sound) {
  let last;
  return (g) => {
    const s = g.signal;
    if (!s || s === last || g.phase === 'ready' || g.tickCount - s.tick > 8) return;
    last = s;
    if (s.kind === 'lead') sound.note?.(0);
    if (s.kind === 'knock') sound.knock?.(false);
    if (s.kind === 'meet') sound.knock?.(true);
    if (s.kind === 'miss') sound.paper?.();
    if (s.kind === 'note') sound.note?.(s.pitch);
    if (s.kind === 'echo') sound.echo?.();
  };
}

function painter({ motion, sound = {}, look }, background) {
  const reduced = motion === 'reduced',
    lit = look === 'b';
  const cues = soundCues(sound);
  return (c, g, t = 0, w, h, frame3d) => {
    const geom = geometry(w, h, g, reduced);
    const time = reduced ? 0 : t;
    c.save();
    c.lineCap = 'round';
    if (frame3d) rig(frame3d, g, time, geom, backdrop, !reduced);
    else {
      c.drawImage(background(), 0, 0, w, h);
      paper(c, w, h, g, geom, cast, lit);
      glow(c, w * g.hand.x, h * g.hand.y, geom.radius * 6, '#ffb35380');
      beam(c, w, h, g, time, reduced, geom, cast);
    }
    marks(c, w, h, g, geom, reduced);
    c.restore();
    cues(g);
  };
}

export function mountC(canvas, options = {}, renderer) {
  return backstage(canvas, painter(options), renderer);
}

export function mount(canvas, options = {}) {
  if (options.look === 'c') return mountC(canvas, options);
  const c = canvas.getContext('2d', { alpha: false });
  if (!c) throw Error('No lamp surface');
  let w, h, scale, bg;
  function resize() {
    w = Math.max(1, canvas.clientWidth);
    h = Math.max(1, canvas.clientHeight);
    scale = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(1500000 / (w * h)));
    bg = document.createElement('canvas');
    bg.width = canvas.width = Math.round(w * scale);
    bg.height = canvas.height = Math.round(h * scale);
    const b = bg.getContext('2d');
    b.scale(scale, scale);
    backdrop(b, w, h, options.look === 'b');
  }
  const draw = painter(options, () => bg);
  resize();
  return {
    resize,
    dispose() {
      bg = null;
    },
    draw(g, t) {
      if (!bg || c.isContextLost?.()) return false;
      c.setTransform(scale, 0, 0, scale, 0, 0);
      draw(c, g, t, w, h);
      return true;
    },
  };
}

export function thumb(c, { x, y, w, h, lit = false }, g, actors = cast) {
  c.save();
  c.translate(x, y);
  c.beginPath();
  c.rect(0, 0, w, h);
  c.clip();
  const geom = geometry(w, h, g, false);
  geom.radius = 0.063 * Math.min(w, h);
  paper(c, w, h, g, geom, actors, lit, true);
  beam(c, w, h, g, g.tickCount / 60, true, geom, actors, true);
  c.restore();
}
