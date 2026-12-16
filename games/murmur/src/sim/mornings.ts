/** The alarm: getting up, staying in bed, and the mornings she settles by herself. */
import { coffeeCount } from './facts.ts';
import type { Ctx, Moment, Opt } from './types.ts';

export const getUp: Opt = {
  id: 'up',
  ink: 'Get up and put your feet on the floor.',
  label: 'get up',
  action: 'get-up',
  duration: 15,
  effort: 0.15,
  advertises: { competence: 0.1 },
  gives: { competence: 0.15, autonomy: 0.1 },
  norms: [{ normId: 'punctuality', relation: 'fulfills' }],
  placeId: 'bed',
  phrase: { id: 'feet', kind: 'redirect', text: 'Put your feet on the floor' },
  done: 'She was up before the second alarm.',
};
export const snooze: Opt = {
  id: 'snooze',
  ink: 'Sleep for five more minutes.',
  label: 'sleep five more minutes',
  action: 'snooze',
  duration: 30,
  advertises: { sleep: 0.3, rest: 0.25 },
  tags: ['temptation'],
  norms: [{ normId: 'punctuality', relation: 'violates' }],
  placeId: 'bed',
  done: 'She slept through the second alarm, and the third.',
};

export const stayInBed: Moment['pull'] = {
  to: 'snooze',
  line: 'Sleep for five more minutes. You don’t have to obey the alarm.',
};
/** The other voice pushes less when nobody is arguing with it. A short night still adds to it. */
const UNOPPOSED = 0.5;

/** She put the phone away in good time, with no coffee to keep her up. In the second week not every night is asked about. */
export const goodNight = (c: Ctx) =>
  !c.tired &&
  coffeeCount(c, c.day - 1) === 0 &&
  /^(?:write|sleep)$/u.test(c.chosen[`bed-${c.day - 1}`] ?? (c.week === 2 ? 'sleep' : ''));
/** After a good night it has hardly anything to say. Then her habit and the alarm are close, and either can win. */
const AFTER_A_GOOD_NIGHT = 0.05;

/** Most mornings the alarm is hers: no card, and what she does follows from the night and from her habits. */
export function ownMorning(day: number): Moment {
  return {
    id: `alarm-${day}`,
    day,
    at: 6 * 60 + 40,
    place: 'bed',
    alone: '',
    scene: '',
    pull: { ...stayInBed, strength: (c) => (goodNight(c) ? AFTER_A_GOOD_NIGHT : UNOPPOSED) },
    options: [getUp, snooze],
    after: (s, chosen) => {
      s.flags.late = chosen === 'snooze';
      // From Wednesday on Murat no longer asks. He only writes the time down.
      if (s.flags.late && day > 2) s.flags.lateDays = (s.flags.lateDays ?? 0) + 1;
    },
  };
}
