import { names, pull } from './score.js';
import { words as host } from '../../text.js';
export const words = host.partsText.call;
const { crew, arrow, ms } = words;
const W = words;
export function prompt(g) {
  if (g.phase === 'end') return g.scene === 4 && g.hits ? W.heard : W.end;
  if (g.copy) return W.helper;
  if (g.bank) return W.bankOrPlay(g.stake);
  if (g.phase === 'ready') return g.tickCount ? W.resume : W.start;
  const n = g.next;
  if (n?.force) return W.long(n.lane);
  if (n?.attention) return W.spend(n.lane);
  if (g.wait !== null) return W.now(g.wait);
  if (!n) return W[g.choice] ?? (g.mode === 'trick' ? W.trick : W.pair);
  if (n.at < g.tickCount - 3 && n.at + pull >= g.tickCount - 6) return W.long(n.lane);
  if (g.mode === 'learn' && n.joint && n.when - g.tickCount > 85) return W.pair;
  return W.guide(n.lane);
}

// All visible labels have an equivalent in this object for the host's
// live region. Avoid a running millisecond countdown in that region.
export function captions(g) {
  const intro = !g.copy && (g.thread?.age ?? g.age) < 180 && !g.bank;
  const n = g.next,
    t = g.tickCount;
  const next = g.calls.filter((c) => !c.answer && n && c.at > n.when).sort((a, b) => a.at - b.at)[0];
  const prod = g.mode === 'production';
  const active = g.phase !== 'end';
  const f = g.feedback;
  const feedback =
    f && t - f.tick < 49 && active && !g.copy
      ? [crew[f.lane], W.feedback[f.word], Math.abs(f.error) > 4 ? ms(f.error) : '']
          .filter(Boolean)
          .join(' · ')
      : '';
  const joint = g.joint && t - g.joint.tick < 68 && g.joint.spread !== null;
  const change = prod && g.change && t - g.change.tick < 95;
  const tip = g.bank
    ? W.work(g.work)
    : g.mode === 'trick'
      ? W.trick
      : prod
        ? W.paceAt(g.bpm, g.slow)
        : g.mode === 'take'
          ? W.scenes[g.scene]
          : W.mode[g.mode];
  const result = {
    tag: tip,
    count: W.count(Math.min(g.total, g.beats[0].index + 1 + g.beats.filter((b) => b.judged).length), g.total),
    line: prompt(g),
    feedback,
    status:
      g.bank || g.copy
        ? W.scenes[g.scene]
        : change
          ? W.change(g, g.change)
          : prod
            ? W.buffer(g.safety)
            : joint
              ? W.spread(g.joint.spread)
              : g.phase === 'ready'
                ? W.hall
                : next
                  ? W.after(next.lane)
                  : W.lateHint,
    cue: n
      ? W.cue(
          n.lane,
          n.delay - (n.force || (g.holding && Math.hypot(g.hand[2], g.hand[3]) >= 132) ? pull : 0)
        )
      : W.beat,
  };
  for (const [k, name] of names.entries()) {
    result[name] = arrow[k] + ' ' + crew[k];
    if (intro) {
      result['source' + k] = W.intro(g.sources, k, g.delays[k]);
      result['helper' + k] = W.helpers[k];
    }
  }
  return result;
}
