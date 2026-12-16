/**
 * What yesterday left behind, said on the next day's first card, and the other voice's lines on the mornings
 * it would otherwise repeat. These read the recorded facts. They change no choice, save or replay.
 */
import { DAY0 } from '../sim/dilan-content.ts';
import { completed, ringRoad } from '../sim/facts.ts';
import type { GameState } from '../sim/types.ts';

type Morning = Pick<GameState, 'facts' | 'log'> & { flags?: GameState['flags'] };
/** What has to be true for a line: a completed choice, or something the two of them had to do together. */
type Left = string | ((s: Morning) => boolean);
const outcome = (key: string, value: string) => (s: Morning) => s.flags?.outcomes?.[key] === value;

/** Yesterday's choices, the one that matters most first. Each line names something that choice caused. */
const MORNING_AFTER: Readonly<Record<number, readonly (readonly [left: Left, line: string])[]>> = {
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
  // The second week. Its Monday scene already starts from Saturday.
  9: [
    ['returns-8:let', 'Ece has sent a photo of an empty returns tray. “All of them.”'],
    ['returns-8:redo', 'Ece has sent a message: “The returns tray today. Yours or mine?”'],
  ],
  10: [
    [
      'word-9:tomorrow',
      'Ece has sent a message: “Today, twenty minutes. I have written down four questions.”',
    ],
    ['word-9:thursday', 'Ece has sent a message: “Thursday is in my phone twice, so I can’t lose it.”'],
    [
      'word-9:no',
      'Ece has sent a message: “Don’t worry about the practice. I’ll ask Murat what the red marks mean.”',
    ],
  ],
  11: [
    ['error-10:aside', 'The driver has sent a photo of the parcel they had to fetch back. “It likes you.”'],
    ['error-10:room', 'Ece has sent a message: “Next time say my name first, then the number.”'],
  ],
  12: [
    ['board-11:leave', 'Ece has sent a photo of her columns with an arrow on it. “You look here.”'],
    ['board-11:together', 'Ece has sent a photo of the new board. One of the route names is spelled wrong.'],
    ['board-11:restore', 'Ece has sent a photo of her columns on a sheet of paper. “Mine is portable now.”'],
  ],
  // The third week and the outcomes week. A day belongs to only one of them, so the lists can stand together.
  15: [
    ['ece-13:offer', 'Ece has sent a message: “It’s Monday. I’ll try it first, then you look.”'],
    ['ece-13:answer', 'Ece has sent a message: “It’s Monday. I’m here already.”'],
    ['ece-13:down', 'Ece has sent a second message, under the one from Saturday. It is a question mark.'],
  ],
  16: [
    [
      'floor-15:demonstrate',
      'Ece has sent a photo of the loading bay. “I checked the number again. Same as yesterday.”',
    ],
    [
      'floor-15:repeat',
      'The depot group has a photo of yesterday’s van at the wrong bay. Somebody has drawn a smile on it.',
    ],
    [
      outcome('grievance', 'boundary-agreed'),
      'Ece has sent a message: “Can you cover my two o’clock? I am asking plainly.”',
    ],
    [
      outcome('grievance', 'disputed'),
      'Ece has sent the delivery sheet for today. There is no message with it.',
    ],
    [() => true, 'The old delivery slip is still in Dilan’s folder. One corner sticks out.'],
  ],
  17: [
    ['photos-16:photos', 'Mum has sent a photo of the album, shut. “It closes now.”'],
    ['photos-16:shelf', 'Mum has sent a photo of her envelopes in a drawer. “They can wait.”'],
    [outcome('dance', 'attended'), 'Aylin has sent one word: “Ow.” There is nothing in the family chat.'],
    [
      outcome('dance', 'paid-work'),
      'The extra pay for last night’s route is on Dilan’s phone. Her legs remember it too.',
    ],
    [() => true, 'Aylin has sent today’s school lunch. “Soup. They will say it’s cold.”'],
  ],
  18: [
    ['route-17:family', 'Aylin has sent a message: “You were early. I told everyone.”'],
    ['route-17:route', 'Aylin has sent a photo of a plate with a lid on it. “Yours. It was hot at six.”'],
    [outcome('map', 'checked'), 'Ece has sent a photo of the garden gate. “Dawn to dusk. I looked again.”'],
    [() => true, 'Ece has sent a photo of an empty bench. She does not say where it is.'],
  ],
  19: [
    ['complaint-18:quiet', 'The driver has sent a message: “I carried that parcel round all afternoon.”'],
    ['complaint-18:call', 'The driver has sent a photo of his van. “Nothing extra in it today.”'],
    [
      outcome('publication', 'posted'),
      'Ece has sent a photo of the sheet by the bench. Somebody has written “at last” on it.',
    ],
    [
      outcome('publication', 'permitted'),
      'Ece has sent a message: “The sheet is still in your bag, isn’t it?”',
    ],
    [() => true, 'Murat has sent a photo of the depot bench in full sun. His tea is on it.'],
  ],
};
/** The same choice on Thursday means something else when Ece was apologising for Dilan’s mistake. */
const LET_HER_APOLOGISE = 'Ece has written to Murat again about Tuesday. It is her third apology.';

const dayAt = (minute: number) => Math.floor((minute - DAY0) / 1440) + 1;

/** Whether the scene at this minute is the day's first, at whatever hour the day begins. */
export const firstSceneOfDay = (s: Pick<GameState, 'log'>, at: number): boolean =>
  s.log.find((line) => line.who === 'scene' && dayAt(line.at) === dayAt(at))?.at === at;

export function morningAfter(s: Morning, at: number): string | undefined {
  const found = MORNING_AFTER[dayAt(at)]?.find(([left]) =>
    typeof left === 'string' ? completed(s, left) : left(s),
  );
  if (!found) return;
  const apologised = s.log.some((line) => line.who === 'scene' && /apologising to Murat/u.test(line.text));
  return found[0] === 'ece-4:let' && apologised ? LET_HER_APOLOGISE : found[1];
}

const RING_ROAD = 'Say the ring road delayed you. Everyone uses that excuse.';

/** On Tuesday the other voice knows what it had her say on Monday. */
export function pullWords(s: Pick<GameState, 'facts'>, text: string, at: number): string {
  if (text !== RING_ROAD || dayAt(at) !== 2) return text;
  const earlier = { facts: (s.facts ?? []).filter((fact) => fact.minute < at) };
  if (!ringRoad(earlier).told) return text;
  return ringRoad(earlier).stands
    ? 'Say it was the ring road again. Keep the story the same.'
    : 'Say the ring road delayed you. This time it could be true.';
}
