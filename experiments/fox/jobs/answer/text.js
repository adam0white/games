import { words as host } from '../../text.js';
export const words = host.partsText.answer;
const W = words;
export function captions(g) {
  const prod = g.mode === 'production',
    end = g.phase === 'end';
  const learn = g.phase === 'learn',
    practice = learn || g.phase === 'reminder';
  const f = g.f;
  const active = !end && g.phase !== 'reply' && !g.bank;
  const due = practice ? g.practice % 135 >= 93 - f.travel : g.t >= f.at - f.travel;
  const feedback = g.feedback && !end && !g.bank && g.tickCount - g.feedback.tick <= 81 ? g.feedback : null;
  const hand = !active ? '' : g.hand?.sent ? W.lift : due ? W.sweep : W.watch;
  const left = g.copy
    ? W.helper
    : practice
      ? W.practice
      : prod
        ? W.song(f.song + 1, g.set.songs)
        : W.calls(g.i, g.count);
  const right = prod
    ? end
      ? W.paid(g.work)
      : W.pot(g.work)
    : g.mode === 'take'
      ? W.round(f.song + 1, g.songHits)
      : W.count(g.hits, g.count);
  let line = W.line,
    sub = '';
  if (end) {
    line = g.lost ? W[g.lost] : g.crack ? W.crack : g.mode === 'learn' ? W.ready : W.end;
    sub = g.lost ? W.lost : g.crack ? W.story : '';
  } else if (g.bank) {
    line = W.keep;
    sub = W.voices(g.recruited);
  } else if (g.phase === 'reminder') {
    line = g.reason === 'off' ? W.offTarget : W.missed;
    sub = W.exampleOnly;
  } else if (g.phase === 'reply') line = W.last;
  else if (g.hand?.sent) line = W.hold;
  else if (active && g.hand) line = g.hand.y0>f.y-f.depth/2 ? W.raise : W.pull;
  else if (feedback?.word === 'again') line = W.aimHigher;
  else if (learn) sub = W.wait;
  else if (prod) {
    line = g.warning ? W.risk : W.grow;
    sub = g.warning ? W.stake : W.voices(g.recruited);
  } else if (g.mode === 'trick') line = W.trick;
  else sub = g.i === 0 ? W.audience : W.count(g.hits, g.i);
  return {
    line,
    sub,
    left,
    right,
    hand,
    next: active && g.next ? W.next : '',
    feedback: feedback ? (feedback.word === 'again' ? W.retry : W[feedback.word]) : '',
    timing: !feedback
      ? ''
      : feedback.error === null
        ? feedback.word === 'miss'
          ? W.silent
          : ''
        : W.error(feedback.error),
  };
}
