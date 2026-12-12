import { peckPhase } from './flight.js';
import { words as all } from '../../text.js';
export const words = all.bird;

// Use the same short prompts in the demo, on the cloth and for speech.
export function prompt(g) {
  const w = words,
    { f, t } = g;
  if (g.phase === 'end') return g.copy && g.hits ? w.home : w.finish;
  if (g.copy) return w.helper;
  if(g.set.sky){
    const direction=delta=>delta>0?w.right:w.left;
    if(g.retry)return g.releaseFirst?w.releaseFirst:w.slide(direction(f.sign));
    if(g.wait==='push' || g.phase==='ready' || !g.wait && !g.seated && t<f.land*.25)
      return w.slide(direction(f.sign));
    if(g.wait==='backPull')return w.slow(direction(-f.sign));
    if(g.wait==='rest'||g.wait==='catch')return w.land(direction(f.to-(g.preview??g.rod)));
    if(g.wait==='lift')return g.grip?w.lift:w.grip;
    if(!g.wait && !g.seated && (!f.peck || g.struck || t<f.beat-76) && t>f.land*.55)
      return w.slow(direction(-f.sign));
  }
  if (g.retry) return g.releaseFirst ? w.releaseFirst : w.retry;
  if (g.retryLesson) return w.fix[g.feedback.word] ?? w.retry;
  if (g.wait === 'lift' && !g.grip) return w.grip;
  if (g.wait) return g.wait === 'bank' ? w.bankOrFly : w[g.wait];
  if (g.phase === 'ready') return t ? w.resume : g.mode === 'trick' ? w.trick : w.start;
  if (g.bank) return w.bankOrFly;
  if (g.seated) return g.feedback?.word === 'miss' ? w.miss : w.soft;
  if (f.peck && !g.struck && t >= f.beat - 76 && t <= f.beat + g.limits.ticks)
    return {wait:w.soon,lift:w.lift,past:w.past}[peckPhase(f,t)];
  if (g.struck && !g.grip && t <= f.land) return w.catch;
  if (g.keep && t > f.land * 0.78) return w.store;
  if (f.gate && t < f.beat - 76) return g.stored ? w.loaded : w.gap;
  if(t<f.land*.32)return g.i%2 || g.pumps>2?w.economyCue:w.push;
  if (t < f.land * 0.76) return w.backPull;
  return w.rest;
}

export function captions(g) {
  const w = words;
  const tag = g.mode === 'trick' ? w.pumps(g.pumps) : w.count(g.i + 1, g.count);
  const status = g.bank
    ? w.workNow(g.work)
    : g.mode === 'production'
      ? g.stored || (g.keep && g.swing >= 0.5 && g.t > g.f.land)
        ? w.carry
        : w.noSwing
      : g.copy
        ? w.helper
        : w.mode[g.mode];
  const feedback = g.feedback && g.tickCount - g.feedback.tick < 61 ? w[g.feedback.word] : '';
  let measure = '';
  if (g.mark && !g.copy) {
    const m = g.mark;
    const distance = m.error ?? Math.hypot(m.bird - m.x, m.top - m.y);
    measure =
      m.velocity >= g.limits.speed && distance < m.radius
        ? w.speed(Math.round((100 * m.velocity) / g.limits.speed))
        : w.distance(Math.round((100 * distance) / m.radius));
  }
  return { line: prompt(g), tag, status, feedback, measure, correction: g.retry ? w.fix[g.retry] : '' };
}
