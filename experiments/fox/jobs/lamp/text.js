import { words as host } from '../../text.js';
export const words = host.partsText.lamp;

export function captions(g) {
  const w = words,
    { p, t } = g;
  const feedback = g.feedback && g.tickCount - g.feedback.tick < 53 ? w[g.feedback.word] : '';
  let line;
  if (g.phase === 'end') line = g.failed ? w.lostStake : w.done;
  else if (g.copy) line = w.copied;
  else if (g.bank) line = w.bankNow;
  else if (p.learn) line = w.lessonAim;
  else if (g.phase === 'ready') line = g.tickCount ? w.resume : p.production ? w.safe : w.grip;
  else if (g.light.gap < 0) line = w.tips.muddle;
  else if (p.production) line = w.safe;
  else if (g.wait || p.learn)
    line =
      p.kind === 'moon' && g.hand.y > g.lead.y + 0.04
        ? w.up
        : p.kind === 'bite' && g.hand.y < g.lead.y - 0.04
          ? w.down
          : p.kind === 'bird'
            ? w.crossing
            : w.track;
  else if (g.mode === 'trick') line = w.trick;
  else line = t < p.open ? w.move : p.kind === 'bird' ? w.crossing : w.track;
  return {
    line,
    feedback,
    cue: w.cue[p.kind],
    tag: w.number(g.i + 1, g.count),
    status: p.production
      ? g.phase === 'end'
        ? w.banked(g.work)
        : w.stake(g.work)
      : p.learn && !g.i
        ? w.lamp
        : g.mode === 'take' && g.i >= g.count - 3
          ? w.rent
          : w.room,
    near: w.near,
    far: w.far,
    next: g.next ? w.next(w[g.next.kind]) : '',
    choice: p.production ? w.both + ' · ' + w.one : '',
    origin: (g.thread?.age ?? g.intro) < 180 && !g.copy ? w.origins(g.crew).join(' · ') : '',
  };
}
