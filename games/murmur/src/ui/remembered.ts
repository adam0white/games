/**
 * What yesterday left behind, said on the next day's first card, and the other voice's lines on the mornings
 * it would otherwise repeat. These read the recorded facts. They change no choice, save or replay.
 */
import { DAY0 } from '../sim/dilan-content.ts';
import { completed, ringRoad } from '../sim/facts.ts';
import type { GameState } from '../sim/types.ts';

/** Yesterday's choices, the one that matters most first. Each line names something that choice caused. */
const MORNING_AFTER: Readonly<Record<number, readonly (readonly [fact: string, line: string])[]>> = {
  2: [
    ['ece-1:talk', 'Ece has sent a photo of a street sign in the new estate. “I know this one now.”'],
    ['ece-1:pin', 'There is a message from Ece, sent yesterday: “Found it. The pin was on the wrong side.”'],
  ],
  3: [
    ['mistake-2:own', 'Murat has sent the corrected delivery sheet. He put both their names on it.'],
    [
      'mistake-2:system',
      'The depot group has a new message: “Nobody use Ece’s scanner until it is checked.”',
    ],
    ['mistake-2:quiet', 'The depot group has a new message: “Has anybody asked Ece about the wrong depot?”'],
  ],
  4: [
    ['dinner-3:truth', 'Mum has sent a photo of a pan of soup. “Come and get it. It freezes.”'],
    ['dinner-3:yes', 'Mum has sent a message: “You finished the big slice. I saw.”'],
    ['dinner-3:home', 'Aylin has sent a message: “We kept your slice until ten.”'],
    ['dinner-3:reveal-aylin', 'Aylin has sent a message: “You stayed to the end. You never do.”'],
  ],
  5: [
    ['shadow-4:stay', 'Ece has sent a photo of her columns. There is a new one for the late bus.'],
    ['shadow-4:go', 'Ece has sent a photo of two cold teas. “Another day, then.”'],
    ['ece-4:tell', 'Ece has sent a photo of her scanner with a plaster on it. “Not guilty.”'],
    ['ece-4:let', 'Ece has sent a message: “Next week, then. Any day is fine.”'],
  ],
};
/** The same choice on Thursday means something else when Ece was apologising for Dilan’s mistake. */
const LET_HER_APOLOGISE = 'Ece has written to Murat again about Tuesday. It is her third apology.';

const dayAt = (minute: number) => Math.floor((minute - DAY0) / 1440) + 1;

/** Whether the scene at this minute is the day's first, at whatever hour the day begins. */
export const firstSceneOfDay = (s: Pick<GameState, 'log'>, at: number): boolean =>
  s.log.find((line) => line.who === 'scene' && dayAt(line.at) === dayAt(at))?.at === at;

export function morningAfter(s: Pick<GameState, 'facts' | 'log'>, at: number): string | undefined {
  const day = dayAt(at);
  const found = MORNING_AFTER[day]?.find(([fact]) => completed(s, fact));
  if (!found) return;
  const apologised = s.log.some((line) => line.who === 'scene' && /apologising to Murat/u.test(line.text));
  return found[0] === 'ece-4:let' && apologised ? LET_HER_APOLOGISE : found[1];
}

const STAY_IN_BED = 'Sleep for five more minutes. You don’t have to obey the alarm.';
const STAYED_UP = 'Sleep for five more minutes. You stayed up very late.';
const RING_ROAD = 'Say the ring road delayed you. Everyone uses that excuse.';

/** The other voice has three lines it would say on most mornings. After the first time it knows it has said them. */
export function pullWords(s: Pick<GameState, 'facts'>, text: string, at: number): string {
  const day = dayAt(at);
  if (text === STAY_IN_BED)
    return (
      {
        3: 'Sleep for five more minutes. It’s Aylin’s birthday, not yours.',
        4: 'Sleep for five more minutes. Nothing good happens on a Thursday.',
        5: 'Sleep for five more minutes. It’s Friday. Nobody will check.',
      }[day] ?? text
    );
  if (text === STAYED_UP)
    return (
      {
        3: 'Sleep for five more minutes. The party isn’t until tonight.',
        4: 'Sleep for five more minutes. You can’t route deliveries asleep.',
        5: 'Sleep for five more minutes. You have had a long week.',
      }[day] ?? text
    );
  const earlier = { facts: (s.facts ?? []).filter((fact) => fact.minute < at) };
  if (text === RING_ROAD && day <= 5)
    return ringRoad(earlier).stands
      ? ([
          'Say it was the ring road again. Keep the story the same.',
          'Say it was the ring road. It is too late to change the story.',
          'Say it was the ring road. He has nearly stopped listening.',
          'Say it was the ring road. One more day, and it’s the weekend.',
        ][day - 2] ?? text)
      : ringRoad(earlier).told
        ? 'Say the ring road delayed you. This time it could be true.'
        : text;
  return text;
}
