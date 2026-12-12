import { linedUp } from './drops.js';
// Job and demo copy. The host can use instruction(view) and words.tips[result.tip].
import { words as all } from '../../text.js';
export const words = all.bite;

// Feedback follows the hand even when a frame straddles a change of cue.
export function signal(g) {
  const { hit, d, lift, head, cue } = g;
  if (lift !== null && lift < d.hit) return 'early';
  if (hit?.cause) return ['wide', 'high', 'low', 'early'].includes(hit.cause) ? hit.cause : 'torn';
  if (lift !== null) {
    if (g.miss) return g.miss;
    return 'caught';
  }
  if (g.miss) return g.miss;
  if (g.phase === 'ready') return g.requireUp ? 'lift' : g.t ? 'ready' : 'aim';
  if (cue === 'aim' && aligned(g)) return 'align';
  return cue;
}

export function instruction(g) {
  const label = signal(g),
    text = words.teach;
  if (g.copy) return text.helper;
  if (g.requireUp) return text.loose;
  if (g.bank) return text.bank;
  if (g.phase === 'ready' && g.t) return text.paused;
  if (label==='aim' && text[g.d.figure]) return text[g.d.figure];
  if (g.phase === 'ready' && g.last) return g.d.final ? text.final : text.again;
  if (g.miss && words.tips[g.miss]) return words.tips[g.miss];
  if (label === 'aim') {
    if (g.wait) {
      if (Math.abs(g.hand.x - g.d.x) > 0.07) return g.hand.x > g.d.x ? text.left : text.right;
      return g.hand.y > g.d.y ? text.higher : text.lower;
    }
    if (g.t && g.d.cue === 'fragments') return text.fragments;
    if (g.t && g.d.motion === 'slide') return text.moving;
    return text.ready;
  }
  if (label === 'caught') return text.good;
  if (label === 'align') return g.d.rail < 0.7 ? text.rail : text.lined;
  return text[label] ?? words.tips[label];
}

export function aligned(g) {
  if (g.mode === 'learn' && !g.index && g.t < g.d.release) return linedUp(g.d, g.hand);
  return Math.abs(g.head.x - g.target.x) <= g.d.width && Math.abs(g.head.y - g.target.y) < 0.075;
}

export function captions(g, standalone = false) {
  const { d } = g,
    w = words;
  const line = g.copy
    ? w.helper
    : g.bank
      ? w.result(w.pot(g.pot), standalone ? w.risk(g.pot) : w.double(g.pot * 2))
      : d.final && !g.t
        ? w.bite
        : instruction(g);
  return {
    line,
    flag: w[signal(g)],
    tag: w.count(g.index + 1, g.count),
    forecast: w.forecast(w.height[d.high], w.direction[1 + Math.sign(d.x - d.from)], w.weight[d.weight]),
  };
}
