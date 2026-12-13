import { words as host } from '../../text.js';
export const words = host.partsText.street;
const W = words;
export function prompt(g) {
  if (g.phase === 'end') return g.lost ? W.lost : g.answer ? W.knock : W.end;
  if (g.copy) return W.helper;
  if (g.phase === 'place') return W.place;
  if (g.bank) return W.move;
  if (g.retry) return g.blocked ? W.lose : W.againHere;
  if (g.phase === 'ready' && g.resetHand) return W.free;
  if (g.phase === 'ready') return !g.tickCount ? W.first : g.grip ? W.regrip : W.ready;
  if (g.up !== null) return g.up < g.f.seam - 5 ? W.early : g.dark ? W.missed : g.double ? W.double : W.clean;
  if (g.grip) return g.t < g.f.seam - 2 ? W.steady : W.release;
  if (g.resetHand) return W.free;
  return g.t >= g.f.press - 2 ? W.start : W.wait;
}
function handLabel(g) {
  if (g.phase === 'place' || g.phase === 'end' || g.bank || g.retry || g.copy) return '';
  if (g.phase === 'ready') return g.grip ? W.hold : W.run;
  if (g.up !== null) return '';
  if (g.grip) return g.t >= g.f.seam - 2 ? W.lift : W.hold;
  if (g.resetHand) return W.lift;
  return g.t >= g.f.press - 2 ? W.press : W.next;
}
export function captions(g) {
  const place = g.phase === 'place',
    ended = g.phase === 'end';
  const here = place ? W.run : g.bank ? W.square : W.kind[g.f.kind];
  const ahead = place
    ? g.longest > 1.01
      ? W.risk
      : W.safe
    : !ended && g.next
      ? W.ahead(W.kind[g.next.kind])
      : '';
  const count = place ? '' : W.count(ended && g.mode === 'production' && !g.lost ? g.hits : g.i + 1, g.count);
  const status =
    g.mode === 'production'
      ? ended
        ? W.paid(g.work)
        : place
          ? W.pay(g.maxPay)
          : W.stake(g.work)
      : g.phase === 'ready' && !g.tickCount
        ? W.audience
        : W.mode[g.mode];
  const hand = handLabel(g);
  const feedback =
    !ended && !g.bank && g.feedback && (g.retry || g.tickCount - g.feedback.tick < 65)
      ? W[g.feedback.word]
      : '';
  const intro =
    !g.copy && !ended && g.intro < 180
      ? Object.keys(W.source)
          .filter((k) => k !== 'delay' || g.air.hasCall)
          .map((k) => W.source[k] + ' ' + W.value(k, g.air[k]))
      : [];
  return {
    line: prompt(g),
    offer: g.bank ? status + ' · ' + W.pay(g.f.pay) : '',
    tip: ended ? W.tip[g.tip] : '',
    here,
    ahead,
    count,
    status,
    hand,
    feedback,
    intro: intro.join(' · '),
    pay: g.mode === 'production' && !place && !ended ? W.pay(g.f.pay) : '',
    correction: g.retry ? W.tip[g.retry] : '',
    ...(place
      ? {
          left: W.pay(g.pays[0]),
          mid: W.pay(g.pays[1]),
          right: W.pay(g.pays[2]),
        }
      : {}),
  };
}
