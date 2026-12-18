/** The holiday in words: five scenes, each begun by him, begun because you said so, or not today.
 * What he says to Selin at two o'clock depends on the morning, so those lines read `s.eid`. */
import type { EidHow, Thread } from './rules.ts';
import { done, type Story } from './view.ts';

type Raw = readonly (string | false | null | undefined)[];
export interface EidText {
  /** Before it is known how the scene goes. */
  lead(s: Story): Raw;
  own(s: Story): Raw;
  said(s: Story): Raw;
  not(s: Story): Raw;
}
const did = (s: Story, id: string) => done(s, id) === true;
/** He laid two places this morning. */
export const laid = (s: Story) => s.eid.table === 'own' || s.eid.table === 'said';
/** People came in, and Hacer took over the kitchen. */
export const received = (s: Story) => s.eid.door === 'own' || s.eid.door === 'said';

const greeting = [
  'She kisses his hand and touches it to her forehead, the way you greet an elder on Eid.',
  'SELIN: Bayramın mübarek olsun, baba. (Have a blessed Eid, Dad.)',
];
const condolences = 'VISITOR: Başınız sağ olsun. (I’m sorry for your loss.)';

export const EID_TEXT: Record<Thread, EidText> = {
  walk: {
    lead: () => [
      'Twenty to eight. The Eid prayer is over. In the courtyard everyone is shaking hands.',
      'Home is round the corner. Past the tree is the long way.',
    ],
    own: () => [
      'He walks home slowly, round by the tree.',
      'RIZA: This isn’t the way.',
      'HALIL: It’s a way.',
      'It has buds on it, if you stand close enough. They stand close enough.',
    ],
    said: () => [
      'He has started for the corner, the short way. He stops. He turns round and goes back to the tree.',
      'It has buds on it, if you stand close enough. He stands close enough.',
      'He is the last one home.',
    ],
    not: () => [
      'He takes the short way. Rıza catches him up at the corner, out of breath.',
      'RIZA: Is somebody after you?',
      'HALIL: Breakfast.',
    ],
  },
  table: {
    // Everyone eats something sweet before this prayer (claim 11).
    lead: () => [
      'Half past eight. Breakfast, with the sun on it. He had a date before the prayer, to mark the end of the fast.',
      'He has boiled two eggs. He didn’t count them until they were boiled.',
    ],
    own: () => [
      'He lays two places, and sits down at his own.',
      'The other plate has the egg on it. It looks all right there.',
      'He has a second glass of tea, because he can.',
    ],
    said: () => [
      'He stands there with the plate. Then he puts it down, opposite, and sits behind his own.',
      'HALIL: There. Sitting.',
      'He eats one egg. The other one has company.',
    ],
    not: () => [
      'He eats them both at the counter, one after the other.',
      'The chair is pulled out. He pulled it out himself. He walks round it to get to the tea.',
    ],
  },
  door: {
    lead: () => ['Ten o’clock. Feet on the stairs, a lot of them, trying to be quiet.'],
    own: (s) => [
      did(s, 'hl-5-door')
        ? 'The iron has held the street door since last night. His own door has been open since eight.'
        : 'He went down at eight and opened the street door. He opened his own on the way back.',
      'There are nine shoes on the mat. Somebody has come up in one.',
      'An old man takes his hand in both of his.',
      condolences,
      'They each say it, and each of them looks once at the other chair. He nods. He moves up, so that there is room to sit.',
      'Hacer is in the kitchen. Nobody asked her. Nobody has stopped her, either.',
    ],
    said: () => [
      'The bell rings twice. Then he opens it, and steps back, and goes on stepping back until they are all in.',
      'An old man takes his hand in both of his.',
      condolences,
      'They each say it, and each of them looks once at the other chair. He nods.',
      'HACER: Sit. I’ll do the tea. Where do you keep the tea?',
      'She knows where he keeps the tea.',
    ],
    not: () => [
      'The bell rings. He stands in the hall until it stops.',
      'Hacer uses her own key.',
      'HACER: They’re on the stairs, Halil. I’ve told them you’re slow.',
      'They tell him from the landing, over her shoulder, how sorry they are. He nods.',
    ],
  },
  plain: {
    lead: () => [
      'Half past eleven. He goes down for some air. The whole street is out, in its good coat.',
      'Rıza is telling Hacer about the room at Lale Apartmanı, the Istanbul block where he used to be caretaker. It is dry, he says. Mind the third step.',
      'NEIGHBOUR: Halil Usta! How are you?',
    ],
    own: () => [
      'HALIL: Some days. Today, so far, yes.',
      'The neighbour thinks about it.',
      'NEIGHBOUR: So far is good.',
      'Rıza offers them both a sweet.',
    ],
    said: () => [
      'HALIL: I’m f—',
      'He stops.',
      'HALIL: It’s a long day. I’m glad you asked.',
      'NEIGHBOUR: Mine was the second year. The second was worse. Nobody tells you.',
      'RIZA: Have a sweet.',
    ],
    not: () => [
      'HALIL: Fine, thank God.',
      'NEIGHBOUR: Thank God.',
      'Rıza looks at him. He goes on looking until the neighbour has gone.',
      'RIZA: I’ve got all day, you know.',
    ],
  },
  call: {
    lead: () => ['Two o’clock. He has been listening for the street door since noon.'],
    own: (s) => [
      'He has heard it. He is on the stairs before the bell.',
      carrying(s),
      ...(laid(s) && received(s)
        ? ['HALIL: I laid two this morning. I’m going to lay three.', 'SELIN: Who’s the third?', ...hacer()]
        : laid(s)
          ? ['HALIL: I laid two this morning.', 'SELIN: Who was the other one?', 'HALIL: You. You’re late.']
          : received(s)
            ? [
                'HALIL: I ate standing up this morning. I’m telling you before somebody else does.',
                'SELIN: Who’d tell me?',
                ...hacer(),
              ]
            : [
                'HALIL: I ate standing up this morning. And I hid from the bell.',
                'SELIN: Dad. I’ve only just got here.',
                'HALIL: I wanted to say it first.',
              ]),
      ...greeting,
    ],
    said: (s) => [
      carrying(s),
      ...greeting,
      'She doesn’t come in. She waits.',
      'HALIL: It was a long month.',
      'SELIN: You could have said.',
      'HALIL: I’m saying.',
    ],
    not: (s) => [
      carrying(s),
      ...greeting,
      'HALIL: How was the bus?',
      'SELIN: You’re not all right.',
      'He looks at the mat.',
      'SELIN: Me neither. There. That’s both of us.',
    ],
  },
};
function carrying(s: Story): string {
  return did(s, 'hl-4-call')
    ? 'Selin has the blue tablecloth under her arm, in a supermarket bag.'
    : 'Selin has brought baklava, sweet pastry in syrup. She says it was the bus station’s idea.';
}
function hacer(): string[] {
  return [
    'HALIL: Hacer. She’s already in the kitchen. I couldn’t stop her.',
    'SELIN: Did you try?',
    'HALIL: No.',
  ];
}

export const eidText = (t: Thread): EidText => EID_TEXT[t];
export const eidVersion = (s: Story, t: Thread, how: EidHow): Raw => EID_TEXT[t][how](s);

/** The last picture, in words. */
export function lastLines(s: Story): Raw {
  const cloth = did(s, 'hl-4-call');
  return [
    'Five o’clock.',
    // She never heard about day 3 from him, so she finds it.
    !did(s, 'hl-3-call') &&
      'Selin has been looking for string. She found the paper from the clinic, read it, and put it back. She has asked him for the string.',
    cloth &&
      (laid(s)
        ? 'Selin shakes out the blue cloth. It still has the folds her mother put in it.'
        : 'The blue cloth is still folded in its bag.'),
    laid(s)
      ? received(s)
        ? 'There are three places. Hacer is halfway through a story. Halil moves his chair so Selin can hear.'
        : 'Selin sits across from him. He pours her tea before she asks, and takes his time with his own.'
      : 'Selin asks where the plates are. Halil says the right cupboard, and leaves her to open it.',
    s.eid.call === 'own'
      ? 'HALIL: Next time, I’ll ring you. I don’t mean when the bus gets in.'
      : 'SELIN: I’ll ring from home. You can let it ring a bit if you’re eating.',
    'Halil leaves the other chair where it is.',
  ];
}
