/**
 * The week: five nights, what the weather does on each, and what people say without being asked.
 *
 * Each night shows the desk a new way to be wrong. Monday: a tired man misreads the gauge. Tuesday: a figure is
 * copied from the book instead of read, and the river answers the gate late. Wednesday: a frightened man reads
 * high. Thursday: the radio goes, and a tree makes a true gate figure mean less than it did. Friday: the wettest
 * night, with both men worn out and everything the week left behind still in the dam.
 */
import type { CastId } from './cast.ts';
import type { GameState } from './dam.ts';
import type { KeeperId } from './keepers.ts';
import type { Storm } from './water.ts';

/** One line at a fixed minute. A text that depends on the week can return null, and then nobody speaks. */
export interface Beat {
  /** Minutes after 22:00. */
  at: number;
  who: CastId | 'morgan' | 'radio';
  text: string | ((s: GameState) => string | null);
  /** Someone besides the speaker who must be free for the line to be true. */
  free?: CastId;
}

export interface NightPlan {
  title: string;
  keepers: KeeperId[];
  storm: Storm;
  intro: string[];
  /** The river can be seen from the Bridge Inn, and Mill Lane can be warned. */
  inn: boolean;
  weir: boolean;
  /** A flash at this minute whatever the rain does. */
  firstFlash?: number;
  /** Radio failures: [from, to] minutes after 22:00. */
  radio?: [number, number][];
  /** The minute a tree comes down on the debris screen. */
  tree?: number;
  beats: Beat[];
}

/** The minute on Friday when Morgan rings: one in the morning, as he always did. */
export const MORGAN_RINGS = 180;

const flooded = (s: GameState) => s.dawns.some((d) => d.mill === 'flooded');

/** What Morgan makes of the figure on the board. He worked with Dai for twelve years. */
function morganCalls(s: GameState): string {
  const r = s.board.level;
  const heard =
    r?.who === 'callum'
      ? 'That’s the young one? Then he’s frightened, and he’ll read it high. Get Dai to look as well.'
      : r
        ? 'If that’s Dai’s figure, the water is higher than he says. He reads low when he’s tired. He did it for twelve years.'
        : 'You have no reading? Get one now. Then get one from the other man.';
  const lane =
    s.warnedAt !== null
      ? 'The warden has been here.'
      : s.distrust >= 2
        ? 'You got this lane out of bed twice for nothing. I can move my own things. I can’t make the others move theirs.'
        : s.distrust === 1
          ? 'They didn’t like being got up for nothing. If you send the warden tonight, I’ll go round with him. They’ll move for me.'
          : flooded(s)
            ? 'I’ve had water in my kitchen this week, and nobody warned us. Tonight, send the warden.'
            : 'If it has to come down the lane, send the warden. I’ll help him knock on doors.';
  return `This is Morgan, in the last house in Mill Lane. It’s one o’clock. What’s the level? … ${heard} ${lane}`;
}

export const WEEK: NightPlan[] = [
  {
    title: 'Monday',
    keepers: ['dai'],
    storm: { peakAt: 300, peak: 9, width: 70, base: 2.5 },
    intro: [
      'This is my first week on the night desk. There is one dam in my valley, and one keeper works there. Rain is coming.',
      'Every reading on this board is what Dai saw. I can’t see the water from here.',
    ],
    weir: false,
    inn: false,
    firstFlash: 34,
    beats: [
      { at: 95, who: 'dai', text: 'The kettle is heating. Call me if you need me.' },
      { at: 140, who: 'dai', text: 'The rain is heavier up here now.' },
      {
        at: 190,
        who: 'dai',
        text: 'You’re the new person, then. Where has Morgan gone? Morgan had that desk for twelve years, and nobody has told me.',
      },
      { at: 250, who: 'radio', text: 'The weather service expects heavy rain over the hills until dawn.' },
    ],
  },
  {
    title: 'Tuesday',
    keepers: ['dai'],
    storm: { peakAt: 230, peak: 11, width: 75, base: 2.2 },
    intro: [
      'Someone wrote a note in pencil in the log’s margin years ago: “Dai’s readings are too low after three in the morning. —M.”',
      'The Bridge Inn has a phone, so I can ask how high the river is. Water let out of the dam reaches the inn about forty minutes later.',
    ],
    weir: true,
    inn: true,
    beats: [
      {
        at: 1,
        who: 'nerys',
        text: 'This is Nerys, at the Bridge Inn. You must be the new person at the river authority. Ring me when you want someone to look at the river.',
      },
      {
        at: 62,
        who: 'nerys',
        text: 'Nerys again. Dai has been asking everyone where Morgan went. Morgan retired. He lives in the last house in Mill Lane now. His eyes were failing, and he said a man who can’t read a gauge shouldn’t run the desk.',
      },
      {
        at: 120,
        who: 'dai',
        text: 'Mill Lane. Well. Morgan used to call at one in the morning for the level, whether I’d reported it or not. Every night.',
      },
      { at: 200, who: 'dai', text: 'The ground is full of water. Any more rain runs straight down.' },
    ],
  },
  {
    title: 'Wednesday',
    keepers: ['dai', 'callum'],
    storm: { peakAt: 330, peak: 8, width: 70, base: 2 },
    intro: [
      'The agency has sent a second keeper. Callum is twenty-four, and this is his second week at a dam. Dai has not said anything about him.',
      'Two men share one gate wheel. I decide who walks and who sleeps.',
    ],
    weir: true,
    inn: true,
    beats: [
      { at: 3, who: 'callum', text: 'This is Callum, sir. I’m ready for anything.' },
      { at: 6, who: 'dai', text: 'He’ll learn.' },
      {
        at: 45,
        who: 'nerys',
        text: 'This is the Bridge Inn. There’s a woman called Wren on my back step, surveying the river birds. She has turned down tea twice. I’m going to try a third time.',
        free: 'wren',
      },
      {
        at: 90,
        who: 'dai',
        text: 'Callum has mixed up which way to turn the wheel. I won’t say anything.',
        free: 'callum',
      },
      {
        at: 150,
        who: 'callum',
        text: 'I’m sorry if I sound tired, sir. The baby is teething. We live in Mill Lane, at number two. I keep thinking about the river.',
      },
      { at: 260, who: 'callum', text: 'Is it always like this, sir? Mr Pugh doesn’t say much.' },
    ],
  },
  {
    title: 'Thursday',
    keepers: ['dai', 'callum'],
    storm: { peakAt: 190, peak: 11, width: 60, base: 2.5 },
    intro: [
      'There are gales and rain tonight. The radio mast on the ridge loses its signal in strong gusts.',
      'While the radio is out, the keepers go on with the last thing I told them. I can leave a standing order before it fails.',
    ],
    weir: true,
    inn: true,
    radio: [
      [130, 152],
      [262, 280],
      [395, 410],
    ],
    tree: 175,
    beats: [
      {
        at: 60,
        who: 'callum',
        text: 'Bilal is here, sir, the man who mends our lamps. He made the tea. Mr Pugh asked where he learned to make tea in a wind. He said on a ledge.',
        free: 'bilal',
      },
      { at: 125, who: 'radio', text: 'The wind is getting stronger on the ridge. The radio crackles.' },
      { at: 300, who: 'dai', text: 'The radio is back. Did you hear any of that? Never mind.' },
    ],
  },
  {
    title: 'Friday',
    keepers: ['dai', 'callum'],
    storm: { peakAt: 270, peak: 11, width: 80, base: 2.5 },
    intro: [
      'This is the wettest night of the week, and the ground is already full. A painted mark high on the dam wall reads “’79”, meaning 1979.',
    ],
    weir: true,
    inn: true,
    beats: [
      {
        at: 60,
        who: 'dai',
        text: 'The water reached that mark in 1979. I was sixteen. My dad turned this wheel then.',
      },
      {
        at: 100,
        who: 'dai',
        text: (s) =>
          s.keepers.some((k) => k.id === 'callum' && k.strained)
            ? 'Callum is turning the wheel with one arm. He thinks I haven’t seen.'
            : null,
        free: 'callum',
      },
      { at: 150, who: 'nerys', text: 'The river is loud tonight. I’ve moved the chairs upstairs.' },
      { at: MORGAN_RINGS, who: 'morgan', text: morganCalls },
      {
        at: 240,
        who: 'callum',
        text: (s) =>
          s.firstMillAt !== null
            ? s.warnedAt !== null
              ? 'Sir, my partner called. There’s water in our kitchen. She and the baby were already upstairs.'
              : 'Sir, my partner called. There’s water in our kitchen. Nobody told her it was coming.'
            : s.warnedAt !== null
              ? s.distrust >= 2
                ? 'My partner called, sir. She heard the warden, and she went back to bed. She said it was the same on the other nights.'
                : 'My partner called, sir. She has carried the cot upstairs. She said to thank you.'
              : 'My partner called, sir. She can hear the river from the bedroom. She asked me if it’s all right. I said I’d ask you.',
      },
      {
        at: 330,
        who: 'dai',
        text: 'I’ve read that gauge twice, and I got two different numbers. Don’t trust me on my own now.',
      },
    ],
  },
];
