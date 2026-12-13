import { words as host } from '../../text.js';
export const words = host.partsText.night;

export function captions(g) {
  const w = words;
  const shown = g.feedback && g.tickCount - g.feedback.tick < 81 && !g.reason ? g.feedback : null;
  const counting = g.reason === 'count' || (g.phase === 'count' && !g.reason);
  const n = g.reason === 'count' ? [21, 60, 99].filter((t) => t <= g.demo).length : g.knocks;
  const prod = g.mode === 'production';
  const groups = prod ? g.groups.map((a, i) => w.group(i, a)) : [];
  const cap = {
    title: g.reason
      ? w.reason[g.reason]
      : g.copy
        ? w.copy
        : g.mode === 'learn'
          ? w.practice
          : prod
            ? w.show(Math.min(g.set.turns, g.turn + (g.bank ? 0 : 1)), g.set.turns, g.work)
            : w.lights(g.i, g.count),
    hint: '',
    state: '',
    feedback: shown ? w.feedback[shown.word] : '',
    time: shown ? w.error(shown.dt) : '',
  };
  if (g.bank)
    return {
      ...cap,
      crowd: w.join,
      hint: w.turn,
      state: w.correct,
      split: w.split,
      risk: w.risk,
      drift: w.drift,
      ...Object.fromEntries(groups.map((line, i) => ['group' + i, line])),
    };
  if (g.phase === 'end') return { ...cap, hint: g.hatch ? w.chick : g.lost ? w.broken : w.ended };
  if (counting) {
    const lift = n === 3 && (g.reason || g.mode === 'learn' || g.t - g.flashes[2] < g.width);
    cap.hint = lift ? w.lift : g.waiting && !g.reason ? w.againHold : w.hold;
    cap.state = w.count(n);
    cap.rings = w.flash;
  } else if (g.phase === 'ready' || g.resume) {
    cap.state = g.mode === 'learn' ? w.wait : prod && g.turn ? (g.split ? w.two : w.one) : w.join;
    cap.hint = w.reach;
  } else {
    cap.state = g.strain > 0.113 ? w.slow : g.held && g.onStar ? w.holding : w.join;
    cap.hint =
      g.mode !== 'learn' && (g.i === g.count - 1 || (prod && g.i % 4 === 3))
        ? w.final
        : g.t >= g.leg.meet
          ? g.onStar
            ? w.steady
            : w.find
          : w.lead;
  }
  if (prod && !counting) {
    cap.drift = w.drift;
    cap.groups = groups.join('   ');
    if (g.groups[g.worst] > 0.83) cap.state = w.danger;
  }
  if (g.resume && !g.reason) cap.hint = w.grip;
  if(g.findGrip && !g.blocked)cap.hint=w.startFox;
  if (g.blocked) cap.hint = w.release;
  return cap;
}
