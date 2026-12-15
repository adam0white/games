/** The words of the call, in the line forms of src/campaign/halil/lines.ts. */
import { type Call, type CallId, did, OFTEN, over } from './rules.ts';

type Raw = readonly (string | false)[];
interface CallText {
  clock(c: Call): string;
  scene(c: Call): Raw;
  pencil: string;
  yours: string;
  ready: string;
  waiting: string;
  said(c: Call): Raw;
  alone(c: Call): Raw;
  undone(c: Call): Raw;
}

export const OPEN: Raw = [
  'October. Ten to five.',
  'Dilan routes parcels at a depot in the city. Halil mends things in a town five hours away. Nuran, his wife, died last winter.',
  'You have been a voice in both their heads. They have never met. You have two things to say on this call.',
];

const ringBack = 'DILAN: Ring me back with it. Ask for Dilan. I’m here till six.';
const askedHer: Raw = [
  'DILAN, on the phone: Can you ask your wife?',
  'HALIL: No.',
  'HALIL: It’s a radio. You were going to ask.',
  'DILAN: I wasn’t.',
  'HALIL: Then I’ve said it for nothing.',
  ringBack,
];
const radio: Raw = [
  'HALIL: I’ve sent you the kitchen radio. A woman called Dilan has it.',
  'SELIN, on the phone: The kitchen radio.',
  'HALIL: It works.',
  'SELIN: Seventeen. Third floor, on the left.',
  'He writes it on a repair ticket. Nuran always wrote those.',
];
const street: Raw = [
  'HALIL: What is it like? The street.',
  'DILAN: Steep. Seventeen has a street door you have to lift.',
  'HALIL: She never said it was steep.',
  'DILAN: People don’t.',
  'HALIL: If the radio hums, it’s a wire. Tap it at the back.',
  'DILAN: It’s on my bus. Two stops before mine.',
];

export const CALL_TEXT: Record<CallId, CallText> = {
  ring: {
    clock: () => '16:50',
    scene: (c) => [
      'A box has sat by Dilan’s desk since Monday. The label says SELIN (HOME), a street, and a space where the door number goes.',
      'ECE: I’ve been up that street twice. There are four Selins.',
      c.before.blamed && 'She has scanned it again, in case it was her scanner.',
      'The only phone number on it is the sender’s. The returns van goes at six.',
    ],
    pencil: 'It isn’t your mistake this time. Put it in the returns cage.',
    yours: 'Ring the number on the label.',
    ready: 'She has the phone in her hand and is reading the number off the label.',
    waiting: 'She is looking at the returns cage.',
    said: () => ['She rings it. It rings for a long time.'],
    alone: () => ['She has dialled before she has sat down. It rings for a long time.'],
    undone: () => [
      'She puts it in the cage, label up.',
      'At twenty past five the desk phone rings. A man’s parcel could not be delivered.',
      'DILAN: Which parcel?',
      'HALIL, on the phone: To Selin. It has string on it.',
      'She gets it out of the cage.',
    ],
  },
  plain: {
    clock: (c) => (did(c, 'ring') ? '16:55' : '17:20'),
    scene: (c) => [
      did(c, 'ring')
        ? 'Halil’s kitchen. The phone turns a little on the table with each ring.'
        : 'Halil’s kitchen. He has the receipt in one hand and the phone in the other.',
      'DILAN, on the phone: It’s Dilan, at the depot. Your parcel for Selin has no door number.',
      'Selin is his daughter. He left the space on purpose. Nuran wrote the addresses.',
    ],
    pencil: 'I wrote a number. They have lost it. Say so.',
    yours: 'Say it before they ask.',
    ready: 'He has taken a breath to say it.',
    waiting: 'He is looking at the shelf where the radio was.',
    said: (c) => [
      over(c, 'plain') && 'He was about to. Now he says it like a man reading a meter.',
      'HALIL: There isn’t one. I didn’t know it. My wife wrote the addresses.',
      ...askedHer,
    ],
    alone: () => [
      'HALIL: Before you ask. There isn’t one. I left a space. My wife wrote the addresses.',
      ...askedHer,
    ],
    undone: () => [
      'HALIL: It was on there.',
      'DILAN, on the phone: It isn’t now. There’s a space where it goes. It’s a neat space.',
      ringBack,
    ],
  },
  true: {
    clock: () => '17:40',
    scene: () => [
      'He rings Selin. The radio is the one from this kitchen. He mended it, sent it, and told nobody.',
      'SELIN, on the phone: Dad? What’s happened?',
      'HALIL: Nothing. What number is your door?',
      'SELIN: Why?',
    ],
    pencil: 'Say it is for a form. The electricity. She likes a form.',
    yours: 'Tell her the true thing.',
    ready: 'He has taken the phone from his ear to think how to put it.',
    waiting: 'He is looking at the space on the receipt.',
    said: (c) => [over(c, 'true') && 'He had it ready. He says it faster than he meant to.', ...radio],
    alone: () => ['HALIL: Because I’ve done something. Don’t be angry until the end.', ...radio],
    undone: () => [
      'HALIL: A form. The electricity people.',
      'SELIN, on the phone: Seventeen. Third floor, on the left. What form asks which side?',
      'HALIL: A thorough one.',
      'He writes it on the receipt.',
      'SELIN: I’m going to ring you at nine.',
    ],
  },
  stay: {
    clock: () => '17:55',
    scene: () => [
      'The depot. He asks for Dilan, and reads out the number. She writes it in the space. It fits.',
      'DILAN: It’ll go tomorrow. First drop.',
      'The pencil says the same thing in both heads.',
    ],
    pencil: 'That’s everything. Ring off.',
    yours: 'Stay on a minute.',
    ready: 'Neither of them has moved the phone.',
    waiting: 'One of them has started to say goodbye.',
    said: () => ['DILAN: Was there anything else?', 'HALIL, on the phone: There might be.', ...street],
    alone: () => ['HALIL, on the phone: While you’re there.', ...street],
    undone: () => [
      'DILAN: That’s everything, then.',
      'HALIL, on the phone: Thank you, Dilan.',
      'DILAN: It’s the job.',
      'She puts it on tomorrow’s sheet for Ece.',
    ],
  },
};

/** Four endings: whether Selin was told, and whether the call lasted. */
export function lastLines(c: Call): Raw {
  const told = did(c, 'true');
  if (did(c, 'stay'))
    return [
      'Twenty to seven. On the third floor the left-hand door opens before Dilan has found the bell.',
      'Halil’s phone turns on the table.',
      ...(told
        ? [
            'SELIN, on the phone: It’s here. She says to tap it at the back.',
            'HALIL: Does it hum?',
            'SELIN: No.',
            'HALIL: Then leave it alone.',
          ]
        : [
            'SELIN, on the phone: Dad. There’s a woman on my stairs with a box.',
            'HALIL: That’ll be the form.',
          ]),
      'Dilan is one floor down when the radio comes on, in the middle of a song.',
      c.before.calls >= OFTEN
        ? 'Walking down the hill, she rings Mum.'
        : 'Walking down the hill, she finds Mum’s number. Then the bus comes.',
    ];
  return [
    'Twenty to seven. Dilan gets off the bus at her own stop.',
    told
      ? 'On Halil’s table there is a ticket in his own writing. SELIN. 17.'
      : 'The receipt is in Halil’s shirt pocket, with a seventeen on it.',
    'At nine his phone rings.',
    ...(told
      ? [
          'SELIN, on the phone: When does it come?',
          'HALIL: Tomorrow. First drop.',
          'SELIN: Who says?',
          'HALIL: Dilan. At the depot.',
        ]
      : [
          'SELIN, on the phone: What form, Dad?',
          'HALIL: It comes tomorrow. First drop.',
          'SELIN: Forms don’t come first drop.',
          'HALIL: This one does.',
        ]),
  ];
}
