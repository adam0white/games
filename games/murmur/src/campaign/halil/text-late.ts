/** Days 4 and 5 of Halil's month, in words. Until he reads her notebook (hl-4-table-b) the pencil borrows
 * Nuran's name. From then on, whatever he did with the notebook, it speaks as "I" and never names her. */
import type { CardText } from './lines.ts';
import { done, type Story } from './view.ts';

const did = (s: Story, id: string) => done(s, id) === true;
const freely = (s: Story, id: string) => {
  const o = s.did[id]?.outcome;
  return o === 'said' || o === 'alone';
};
/** He found the coin jar on day 2, sitting, and left it where he could see it. */
const knowsJar = (s: Story) => freely(s, 'hl-2-table');

const CHAIR_READY = 'His hand is on the back of the chair.';
const CHAIR_WAITING = 'He is looking at the counter.';
const PHONE_READY = 'He has taken the phone from his ear to think how to put it.';
const PHONE_WAITING = 'He is looking at the clock on the cooker.';

/** What is in the notebook. The two lines after "= " are Nuran's own. */
const GULLAC = 'For güllaç (a Ramadan pudding), thin sheets of pastry soften in sweet milk.';
const KADIR = 'Twenty to ten. It’s Kadir Gecesi (the night they remember the Qur’an first being revealed).';

const page = [
  '= Güllaç. Warm milk, not hot. One sheet at a time.',
  'And in the margin, smaller:',
  '= H. will say he is not hungry. Put it in front of him anyway.',
];

export const LATE: Record<string, CardText> = {
  // ---------- Ramadan 26, Saturday ----------

  'hl-4-table-a': {
    scene: () => [
      'Twenty-five to five. Bread, cheese, two olives. He drinks two glasses of water first, on the doctor’s orders.',
      'The newspaper is from Thursday. He reads it anyway, to see if it has changed its mind.',
    ],
    pencil: () => 'Nuran would say: one morning of standing hurts nobody.',
    yours: ['Sit down for it.'],
    ready: CHAIR_READY,
    waiting: CHAIR_WAITING,
    said: () => [
      'He takes the paper to the table and sits down with it.',
      'HALIL: It says rain.',
      'It is Saturday. It did rain.',
    ],
    insisted: () => [
      'He sits on the edge of the chair and holds the paper up in front of him with both hands.',
      'He is up again before the weather.',
    ],
    alone: () => [
      'He takes the paper to the table and sits down with it. The chair has stopped making its noise, or he has stopped hearing it.',
      'HALIL: It says rain.',
      'It is Saturday. It did rain.',
    ],
    undone: () => [
      'He reads it standing, with the plate on top of it. When he lifts the plate there is a ring round the football.',
      'HALIL: Rain.',
      'He says it to the tap.',
    ],
    brief: {
      alone: () => [
        'Twenty-five to five. Bread, cheese, two olives. He drinks two glasses of water first, on the doctor’s orders.',
        'He takes Thursday’s newspaper to the table and sits down with it. It says rain. It is Saturday. It did rain.',
      ],
      undone: () => [
        'Twenty-five to five. Bread, cheese, two olives. He drinks two glasses of water first, on the doctor’s orders.',
        'He reads Thursday’s newspaper standing, with the plate on top of it.',
      ],
    },
    look: {
      name: 'the crossword',
      text: 'The crossword is empty. Nuran did it in pen. Where she didn’t know the word she put in one she liked better.',
    },
  },

  'hl-4-call': {
    scene: (s) => [
      'One o’clock. Selin is ringing from the stairs at work. He can hear other people’s shoes.',
      ...(did(s, 'hl-3-call')
        ? ['SELIN: What did the doctor say?', 'HALIL: To come back. He likes me.']
        : ['SELIN: You sound better.', 'HALIL: Better than what?']),
      'SELIN: What shall I bring for the holiday?',
    ],
    pencil: () => 'Nuran would say: nothing, just come. Don’t make the girl carry things.',
    yours: ['Tell her the true thing.'],
    ready: PHONE_READY,
    waiting: PHONE_WAITING,
    said: () => ['HALIL: The blue tablecloth. You took it.', ...tablecloth()],
    alone: () => [
      'HALIL: Not food. Don’t bring food.',
      'SELIN: What, then?',
      'HALIL: The blue tablecloth. You took it.',
      ...tablecloth(),
    ],
    insisted: () => [
      'HALIL: Bring the tablecloth.',
      'SELIN: What tablecloth?',
      'HALIL: The blue one. The one you took.',
      'SELIN: I was going to tell you.',
      'HALIL: Well. Now I’ve told you.',
      'She says she has to go back in. He knows her hours. She has forty minutes.',
    ],
    refused: () => [
      'HALIL: Nothing. We have everything.',
      'SELIN: You have everything.',
      'HALIL: There’s a whole shop at the corner.',
      'He looks at the table. It is bare wood.',
      '*There. Now she can travel light.*',
    ],
    undone: () => [
      'HALIL: Nothing. Just come.',
      'SELIN: Just come.',
      'HALIL: And a coat. It’s cold in the mornings.',
      'The table is bare wood under his hand. It is easy to wipe. He has got used to wiping it.',
    ],
    brief: {
      alone: () => [
        'One o’clock. Selin asks what she should bring for the holiday.',
        'HALIL: The blue tablecloth. You took it.',
        'SELIN: I haven’t washed it.',
        'HALIL: No. Don’t.',
      ],
      undone: () => [
        'One o’clock. Selin asks what she should bring for the holiday.',
        'HALIL: Nothing. Just come.',
        'The table is bare wood under his hand. He has got used to wiping it.',
      ],
    },
    look: {
      name: 'the table',
      text: 'There is a burn in the wood, the shape of an iron. Nuran put the blue cloth over it the same day. She told him a year later, in a good mood.',
    },
  },

  'hl-4-door': {
    // A neighbour's plate does not go back empty (claim 12). He lacks the walnuts (claim 13).
    scene: () => [
      'Twenty past five. Hacer’s plate is on the counter, washed. Here you send a neighbour’s plate back with food on it.',
      GULLAC,
      'He has the sheets, milk and the last of the sugar. No walnuts.',
      'A knock. Two short.',
      'HACER: I haven’t come for the plate.',
      'She looks past him at the plate.',
    ],
    pencil: () => 'Nuran never sent out a bad one. This will come out wrong. Leave it on her mat.',
    yours: ['Leave the door open.'],
    ready: 'His hand is on the edge of the door.',
    waiting: 'He is holding the door with his foot.',
    said: () => ['He leaves the door as it is and goes back to the milk.', ...packet()],
    alone: () => [
      'HALIL: It isn’t ready. Come and see how it isn’t ready.',
      'He goes back to the milk. The door stays open behind him.',
      ...packet(),
    ],
    insisted: () => [
      'He holds the door and she comes in past him.',
      'She reads the packet to herself. He breaks two sheets.',
      'HACER: I could just take the plate, Halil.',
      'HALIL: It’s not ready.',
      'HACER: No.',
      'They both watch the milk.',
    ],
    undone: () => [
      'HALIL: Tomorrow. I’ll bring it over.',
      'HACER: I said I haven’t come for it.',
      'He makes it alone. One sheet tears, then the next. He puts the torn ones at the bottom.',
      'He leaves the plate on her mat, covered. Her radio is on. He is back inside before the song ends.',
    ],
    brief: {
      alone: () => [
        'Twenty past five. Hacer’s plate is on the counter, washed. Here you send a neighbour’s plate back with food on it.',
        GULLAC,
        'He makes the güllaç with the door open behind him. Hacer comes in, reads him the packet, goes home and comes back with walnuts.',
      ],
      undone: () => [
        'Twenty past five. Hacer’s plate is on the counter, washed. Here you send a neighbour’s plate back with food on it.',
        GULLAC,
        'He makes the güllaç alone. Two sheets tear. He puts them at the bottom, and leaves the plate on her mat, covered.',
      ],
    },
    look: {
      name: 'the packet',
      text: 'There is a date on the packet, in pen. Nuran bought next year’s the day after the holiday, when the shop let it go for half.',
    },
  },

  'hl-4-table-b': {
    scene: (s) => [
      'Twenty past seven. The call to prayer has gone up. He has had his water and his tablet, standing.',
      did(s, 'hl-4-door')
        ? 'The güllaç is on the table, in the glass dish. Hacer has taken her plate home for after the call. She looked at it for a while and said nothing, which is a review.'
        : 'The güllaç is on the table, in the glass dish. The torn sheets don’t show.',
      'Nuran’s recipe notebook is open next to it. He got it down this morning to look up the milk, and used the packet instead.',
      'Her handwriting leans. Flour has made one corner of the page stiff.',
    ],
    pencil: () => 'Nuran would have said: rest.',
    yours: ['Sit down for it.'],
    ready: CHAIR_READY,
    waiting: CHAIR_WAITING,
    said: () => ['He sits. He reads it with his finger, the way she hated.', ...page, ...turning()],
    alone: () => [
      'He sits, and pulls the notebook towards him before he pulls the plate.',
      'He reads it with his finger, the way she hated.',
      ...page,
      ...turning(),
    ],
    insisted: () => [
      'He sits down hard enough to move the table. The notebook slides towards him.',
      ...page,
      'He shuts it. Then he opens it again.',
      'HALIL: She never said rest.',
      '*…*',
      'HALIL: Not once. That was me.',
    ],
    refused: () => midnight(),
    undone: () => midnight(),
    look: {
      name: 'the other margins',
      text: 'There is something in every margin. By the lentil soup: “S. has a cold, double it.” S. was Selin. By the stuffed peppers: “Never again.” Under that, in another pen: “Again.”',
    },
  },

  'hl-4-walk': {
    scene: () => [
      KADIR,
      'Nobody has gone to bed, not even the babies. The mosque is full. People are praying in the road.',
      'People have brought rugs from home. From the window, the plane tree has a ring of shoes round it.',
    ],
    pencil: () => 'Everyone there will be with someone. I don’t want to go.',
    yours: ['Go, and walk back slowly.'],
    ready: 'His jacket is over one arm.',
    waiting: 'He is holding the curtain.',
    said: () => ['He goes.', ...underTheTree()],
    alone: () => ['He puts the jacket on going down the stairs.', ...underTheTree()],
    insisted: () => [
      'He goes, and walks straight through. Nine people tell him “God accept it” (the prayer) before he reaches the corner.',
      'He says it back nine times.',
      'He has passed the tree without stopping. He notices that on the stairs.',
    ],
    refused: () => [...window(), '*I was going to go. I was nearly going.*'],
    undone: () => [
      ...window(),
      'When they start to come out he steps back from the window. Then he steps forward again.',
    ],
    brief: {
      alone: () => [
        KADIR,
        'He puts his jacket on going down the stairs, and stands under the plane tree until everyone has come out.',
        'Rıza stands in the way with him.',
      ],
      undone: () => [KADIR, 'He opens the window instead. Somebody down there has lost a left shoe.'],
    },
    look: {
      name: 'the tree',
      text: 'There is a nail in the trunk, at the height of Nuran’s shoulder. She hung her bag on it while he looked for his keys.',
    },
  },

  // ---------- Ramadan 30, Wednesday ----------

  'hl-5-table': {
    // The drummer passes long before this, and comes round by day for his money (claim 8).
    scene: (s) => [
      'Half past four. The last one. The drummer went by at three, and Halil heard all of it, lying down.',
      'He will come round for his money today.',
      knowsJar(s)
        ? 'Nuran’s jar is on the sill, where he left it. Bread, cheese, two glasses of water.'
        : 'Bread, cheese, two glasses of water.',
    ],
    pencil: () => 'I’m tired. It’s one morning. I could eat this lying down.',
    yours: ['Sit down for it.'],
    ready: CHAIR_READY,
    waiting: CHAIR_WAITING,
    said: (s) => ['He sits. It is the last one. He takes his time over the cheese.', ...jar(s)],
    alone: (s) => [
      'He sits. Nobody has to tell the chair anything.',
      'It is the last one. He takes his time over the cheese.',
      ...jar(s),
    ],
    insisted: () => [
      'He sits with his eyes shut, and chews.',
      'There is a jam jar of coins on the sill, behind the curtain. He puts it by the street door, so that it’s done, and goes back to bed.',
    ],
    undone: () => [
      'He eats half a slice on the way back to bed.',
      'Later, the drummer rings. He rings twice. Halil lies there and listens to him being polite about it on the step.',
    ],
    brief: {
      alone: (s) => [
        'Half past four. The last one. Bread, cheese, two glasses of water.',
        'He sits. Nobody has to tell the chair anything.',
        ...briefJar(s),
      ],
      undone: () => [
        'Half past four. The last one. Bread, cheese, two glasses of water.',
        'He eats half a slice on the way back to bed.',
        'Later the drummer rings for his money. He rings twice. Halil lies there and listens.',
      ],
    },
    look: {
      name: 'the label',
      text: 'There is an older label under QUINCE. Nuran never soaked one off. It says BUTTONS, from the year Selin swallowed one.',
    },
  },

  'hl-5-plain': {
    scene: (s) => [
      'Eleven. There is one month’s rent in an envelope in his pocket. He has counted it three times, and it is still one month.',
      did(s, 'hl-3-plain')
        ? 'OSMAN: Usta. I was only passing.'
        : 'OSMAN: Usta. You said soon. I was only passing, but you said soon.',
      'It is a short street, and it doesn’t lead anywhere.',
    ],
    pencil: () => 'He will bring it up. I don’t have to.',
    yours: ['Say it before they ask.'],
    ready: 'He has turned to face Osman.',
    waiting: 'He is looking at the bench.',
    said: () => ['HALIL: One month. It’s in there. The other after the holiday.', ...envelope()],
    alone: () => ['HALIL: Wait. Here. One month. The other after the holiday.', ...envelope()],
    insisted: () => [
      'HALIL: Here. One month. The other after the holiday. Don’t thank me.',
      'OSMAN: It’s my rent.',
      'HALIL: Then don’t thank me.',
      'Osman takes it. He holds it by one corner until he is round the corner.',
    ],
    refused: () => [...weather(), '*There. I said he would.*'],
    undone: () => weather(),
    brief: {
      alone: () => [
        'Eleven. Osman says that he was only passing.',
        'HALIL: Wait. Here. One month. The other after the holiday.',
        'Osman doesn’t open the envelope. He will count it at home.',
      ],
      undone: () => [
        'Eleven. Osman says that he was only passing.',
        'They agree that it is cold.',
        'OSMAN: Usta. The rent.',
        'The envelope comes out then. It has taken the shape of Halil’s leg.',
      ],
    },
    look: {
      name: 'the envelope',
      text: 'The envelope has been used before. Nuran slit them, turned them inside out and glued them again. There is a drawer of them, sorted by size.',
    },
  },

  'hl-5-walk': {
    // He pours water over the stone and wipes it; he does not wash it (claim 9). What he says there is his.
    scene: () => [
      'Half past two. The cemetery. People bring water to clean the stones before Eid. A boy is selling it by the gate for those who forgot.',
      'All over the hill people are bent down, each at their own place.',
    ],
    pencil: () => 'Go when it is empty. I don’t want to be looked at.',
    yours: ['Go, and walk back slowly.'],
    ready: 'His jacket is over one arm.',
    waiting: 'He is looking back at the gate.',
    said: () => ['He goes up.', ...stone()],
    alone: () => ['He goes up. He has brought his own water; the boy is sorry to see it.', ...stone()],
    insisted: () => [
      'He goes up and does it quickly: the water, his hand down the front of the stone, three weeds.',
      'WOMAN: Is the cloth any use to you? I brought two.',
      'HALIL: It dries by itself.',
      'It does. He is back at the gate by then.',
    ],
    refused: () => [...dusk(), '*That’s better. Nobody.*'],
    undone: () => dusk(),
    brief: {
      alone: () => [
        'Half past two. The cemetery. People bring water to clean the stones before Eid.',
        'He pours his over the stone from the top. It goes dark all the way down.',
        'The woman at the next grave has two cloths. She lends him one.',
      ],
      undone: () => [
        'Half past two. The cemetery. People bring water to clean the stones before Eid.',
        'He turns round at the gate. He will come back in the last light, when the gate is nearly shut.',
      ],
    },
    look: {
      name: 'the water can',
      text: 'For twenty years they came here for her mother. Nuran did the stone and he carried the can. He thought that was half the work.',
    },
  },

  'hl-5-door': {
    // On the first bayram after a death the street calls at that house first, and does not ask (claim 10).
    scene: (s) => [
      'A quarter to six. Hacer is washing the street door. It isn’t her turn.',
      did(s, 'hl-5-table') &&
        'The coin jar is on the step, with a few left in it. The drummer wouldn’t take them all.',
      'HACER: They’ll come to you first tomorrow. The whole street.',
      'On this street, the first Eid visit is to the house where someone has died.',
      'HALIL: I know.',
      'HACER: So is this door open, or do they stand here and ring?',
    ],
    pencil: () => 'Let them find it shut. They’ll understand. I would.',
    yours: ['Leave the door open.'],
    ready: 'His hand is on the street door.',
    waiting: 'He is looking at the step.',
    said: () => iron(),
    alone: () => iron(),
    insisted: () => [
      'HALIL: Open. Leave it open.',
      'He gets the old flat iron from the workshop and kicks it under the door. It marks the tiles.',
      'HACER: I only asked.',
    ],
    undone: () => [
      'HALIL: I don’t know.',
      'HACER: No.',
      'She does the last corner. Then she shuts the door, quietly, so that it isn’t an answer.',
    ],
    brief: {
      alone: () => [
        'A quarter to six. Hacer asks if the street door will be open tomorrow.',
        'He opens it as far as it goes, and stands an old flat iron against it.',
        'HACER: That’s never going to move again.',
        'HALIL: No.',
      ],
      undone: () => [
        'A quarter to six. Hacer asks if the street door will be open tomorrow.',
        'HALIL: I don’t know.',
        'She shuts the door, quietly, so that it isn’t an answer.',
      ],
    },
    look: {
      name: 'the iron',
      text: 'A customer left the iron to be mended and never came back. Nuran did one shirt with it, for a photograph, and said: so that’s why they never came back.',
    },
  },

  'hl-5-call': {
    scene: (s) => [
      'Half past nine. There is a zip behind her voice. It sticks, and she tries it again.',
      did(s, 'hl-4-call') && 'SELIN: It’s the cloth. It won’t go flat.',
      'SELIN: The bus is at nine. I’ll be there by two.',
      'HALIL: You should sleep.',
    ],
    pencil: () => 'Let her sleep. I can be fine until two.',
    yours: ['Tell her the true thing.'],
    ready: PHONE_READY,
    waiting: PHONE_WAITING,
    said: () => ['HALIL: Selin.', 'SELIN: Yes.', ...tomorrow()],
    alone: () => ['He doesn’t say goodnight.', 'HALIL: Selin.', 'SELIN: Yes.', ...tomorrow()],
    insisted: () => [
      'HALIL: I don’t know how to do tomorrow.',
      'SELIN: What?',
      'HALIL: Tomorrow. I don’t know how. That’s all.',
      'The zip stops.',
      'SELIN: Are you all right?',
      'HALIL: I’m telling you I’m not. Pack.',
    ],
    refused: () => [
      'HALIL: Sleep, my girl.',
      'SELIN: You too, Dad.',
      'He holds the phone until it goes dark.',
      '*There. Now she’ll sleep.*',
    ],
    undone: () => [
      'HALIL: Sleep, my girl.',
      'SELIN: You too, Dad.',
      'The zip starts again before she has hung up.',
    ],
    look: {
      name: 'the list of calls',
      text: 'The phone keeps a list. Today it is Selin, Selin, Selin. If he goes back far enough it is Nuran, ringing from the kitchen to say the tea is ready.',
    },
  },
};

function tablecloth(): string[] {
  return [
    'The shoes go past her, and down.',
    'SELIN: You saw.',
    'HALIL: You had both arms round the bag.',
    'SELIN: I haven’t washed it.',
    'HALIL: No. Don’t.',
  ];
}
function packet(): string[] {
  return [
    'Hacer reads the packet aloud from the middle of the kitchen.',
    'HACER: “Do not let the milk boil.”',
    'HALIL: I’m not.',
    'HACER: “Shiny side up.”',
    'HALIL: Which is the shiny side?',
    'They hold a sheet up to the window and disagree.',
    'HACER: It wants walnuts.',
    'HALIL: It’ll have to want.',
    'She goes home and comes back with a pocketful. Neither door is shut.',
  ];
}
function turning(): string[] {
  return [
    'He reads the margin again.',
    'HALIL: She never said rest.',
    '*…*',
    'HALIL: In thirty-five years. Not once. She said get up, your tea is going cold.',
    'The pencil has nothing on the page.',
    'HALIL: She never said rest. I did.',
    'He pulls the dish over, and puts some in front of himself.',
  ];
}
/** He reads it later the same evening, standing; the next scene is at twenty to ten. */
function midnight(): string[] {
  return [
    'He closes the notebook and eats at the counter.',
    'An hour later he comes back to wash the spoon. He opens it again, standing, in his wet hands.',
    ...page,
    'HALIL: She never said rest.',
    '*…*',
    'HALIL: Not once. I said that.',
    'He dries his hands. There is a thumbprint on the page now, next to the flour.',
  ];
}
function underTheTree(): string[] {
  return [
    'He stands under the tree, a little to the left. He has to move somebody’s shoes to do it.',
    'Then they start to come out. They come round him on both sides, doing up their coats.',
    'RIZA: You’re in the way.',
    'HALIL: I know.',
    'Rıza thinks about this, and stands in the way too.',
    'It takes a long time for everyone to find their shoes. They walk back behind the last of them.',
  ];
}
function window(): string[] {
  return [
    'He opens the window instead.',
    'The street comes in. Coughing. Children up too late. Somebody has lost a left shoe.',
  ];
}
function jar(s: Story): string[] {
  return knowsJar(s)
    ? [
        'Then he takes the jar down and stands it inside the street door, where he can’t forget it.',
        'HALIL: You’d already paid him.',
      ]
    : [
        'He moves the curtain to look for rain. There is a jam jar on the sill, a third full of coins. QUINCE, in her capitals.',
        'HALIL: You’d already paid him.',
        'He stands it inside the street door, where he can’t forget it.',
      ];
}
function briefJar(s: Story): string[] {
  return [
    knowsJar(s)
      ? 'He takes Nuran’s jar of coins down and stands it inside the street door, for the drummer.'
      : 'There is a jam jar of coins behind the curtain, with QUINCE on it in Nuran’s capitals. He stands it inside the street door, for the drummer.',
    'HALIL: You’d already paid him.',
  ];
}
function envelope(): string[] {
  return [
    'Osman doesn’t open it.',
    'OSMAN: I’ll count it at home.',
    'HALIL: Count it here.',
    'OSMAN: Usta. If it’s right I’ll be embarrassed, and if it’s wrong I’ll be embarrassed.',
    'He puts it inside his coat, and stays where he is.',
    'OSMAN: It’s a very good kettle, now.',
  ];
}
function weather(): string[] {
  return [
    'HALIL: Cold, for the time of year.',
    'OSMAN: Cold.',
    'HALIL: They say rain.',
    'They both look up. There isn’t a cloud in it.',
    'OSMAN: Usta. The rent.',
    'The envelope comes out then. It has taken the shape of his leg.',
  ];
}
function stone(): string[] {
  return [
    'He pours the water over the stone from the top. It goes dark all the way down.',
    'At the next grave a woman is doing the same. She is about Selin’s age.',
    'WOMAN: Is the cloth any use to you? I brought two.',
    'HALIL: People do.',
    'He takes it, and wipes the stone, and does the edges.',
    'He says something. The boy with the water is near enough to hear, and looks at his bottles.',
    'Walking back, he is slow enough for the boy to overtake him twice.',
  ];
}
/** Said ahead of time: the evening comes after the next scene. */
function dusk(): string[] {
  return [
    'He turns round at the gate.',
    'He will come back in the last light, when the gate is nearly shut. The boy will have gone home. There will be some water left in a bottle by the tap.',
    'He will do the stone by feel.',
    'HALIL: There was a crowd.',
  ];
}
function iron(): string[] {
  return [
    'He goes into the workshop and comes out with an old flat iron, the kind you filled with coals.',
    'He opens the door as far as it goes and stands the iron against it.',
    'HACER: That’s never going to move again.',
    'HALIL: No.',
    'By dark, a cat from further down has been up to look and come back.',
  ];
}
function tomorrow(): string[] {
  return [
    'HALIL: I don’t know how to do tomorrow.',
    'The zip stops.',
    'SELIN: Me neither. I was going to pretend.',
    'HALIL: So was I.',
  ];
}
