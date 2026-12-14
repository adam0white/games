import { guide, stroke } from './score.js';

// Read the falling light, wait the reaction time, then draw a 400 ms
// stroke. Aim error is in CSS pixels and the hand never sees the score.
export function hand(delay, noise, diamond = false, w = 414, h = 670) {
  const state = new WeakMap();
  return (s) => {
    const g = s.view(),
      v = guide(g);
    if (g.phase === 'ready') return {x: v.x, y: v.y, down:true};
    let p = state.get(s);
    if (g.bank) return { key: 'continue' };
    if (!v) return {};
    if (!p || p.f !== g.f || p.phase !== g.phase) {
      p = { f: g.f, phase: g.phase, start: null };
      state.set(s, p);
    }
    if (p.start === null && (diamond ? v.light >= v.diamond : v.sweep)) p.start = g.tickCount + delay;
    if (p.start === null) return {};
    const t = g.tickCount - p.start;
    if (t < 0 || t > 24) return {};
    const x = Math.round(v.x * w + noise * Math.sin(9.7 * g.i + t * 0.1));
    const y = Math.round(
      (v.y + (g.f.depth * t) / 24) * h + (14 * t) / 24 + noise * Math.cos(7.3 * g.i + t * 0.08)
    );
    return { x: x / w, y: y / h, down: true };
  };
}

// Targeted timing and stroke-length controls for comparisons.
export function playAt({ offset = 0, span = 23, aim = 0, strategy = 'safe' } = {}) {
  return (s) => {
    const g = s.view();
    if (g.bank) return { key: 'continue' };
    if (g.phase === 'ready') return {x:g.f.x,y:g.f.y-g.f.depth,down:true};
    if (!guide(g)) return {};
    const f = g.f,
      i = f.i;
    const value = (v) => (typeof v === 'function' ? v(i) : v);
    const fast = g.mode === 'production' && (strategy === 'fast' || (strategy === 'shape' && !g.warning));
    const frames = fast ? 10 : value(span);
    const drill = g.phase === 'learn' || g.phase === 'reminder';
    const t = (drill ? (g.practice % 135) - 55 : g.t + 1 - f.at) - value(offset);
    if (s.waiting && !g.hand && t < -frames) return {x:f.x,y:f.y-f.depth,down:true};
    return t < -frames || t > 2 ? {} : { x: f.x + value(aim), y: f.y + (f.depth * t) / frames, down: true };
  };
}
const clean = playAt();
const expert = playAt({ offset: (i) => Math.round(3 * Math.sin(2.2 * i)), strategy: 'shape' });
export const bots = {
  expert,
  careful: expert,
  human250: hand(15, 6),
  slow600: hand(36, 10),
  slowRetry: hand(36, 10, true),
  retry: playAt({ offset: (i) => Math.round(11 * Math.sin(2.2 * i)), strategy: 'shape' }),
  sloppy: playAt({
    offset: (i) => Math.round(32 + 17 * Math.sin(5.1 * i)),
    aim: (i) => 0.12 * Math.cos(5 * i),
  }),
  safe: clean,
  fast: playAt({ strategy: 'fast' }),
  still: () => ({ x: 0.38, y: 0.53, down: true }),
  repeat: (s) => {
    const t = s.view().tickCount % 185;
    return { x: 0.14, y: 0.35 + t / 70, down: t <= 35 };
  },
  primary: (s) => {
    const g = s.view();
    return g.bank ? { key: 'bank' } : { x: g.f.x, y: g.f.y - stroke, down: g.tickCount % 60 < 6 };
  },
  styles: [playAt({ offset: -4, span: 17 }), playAt({ offset: 6, span: 30 })],
  isolate: {
    timing: [playAt({ offset: 10 }), clean],
    landed: [playAt({ offset: 32, aim: 0.15 }), playAt({ offset: 32 })],
  },
};
