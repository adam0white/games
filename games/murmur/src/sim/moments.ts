import { CAST_MOMENTS } from './cast-moments.ts';
import { is016Text, wording } from './edition.ts';
import { callFacts, coffeeCount, coffeeWords, completed, ringRoad } from './facts.ts';
/**
 * The week, as moments. Content only: scene lines, the pull's lines, and what Dilan could do. Every tempting
 * option carries a `temptation` tag and a norm from HF's own catalog, so HF notices it as a prompt; options the
 * pull favours without any held norm against them are places where the pull may simply be right.
 */
import { getUp, goodNight, ownMorning, snooze, stayInBed } from './mornings.ts';
import type { Ctx, Moment, Opt } from './types.ts';
import { WEEK_TWO } from './week2.ts';
import { WEEK_THREE } from './week3.ts';

const T = ['temptation'];
/** The same moment on another day reads differently. */
const byDay = (c: Ctx, lines: Readonly<Record<number, string>>): string => lines[c.day] ?? lines[1] ?? '';
const at = (h: number, m = 0) => h * 60 + m;
const wentHomeEarly = (c: Ctx) => completed(c, 'dinner-3:home');
/** Has she eaten on the loading dock on an earlier day this week? */
const ateOutside = (c: Ctx) => completed(c, 'lunch-1:outside');

// ---------- recurring cards ----------

const LATE_SCENES = {
  1: 'It is 08:25. Murat looks at the clock, then at her. “Did traffic hold you up?”',
  2: 'Murat puts his pen down. “Did you leave at the usual time?”',
};
/** Tuesday begins here when the night before ran into it. */
const lateStart = (c: Ctx) =>
  c.tired || coffeeCount(c, c.day - 1) > 0
    ? 'It is 08:25 on Tuesday, and the day has started without her. She was still awake at midnight and slept through every alarm.'
    : 'It is 08:25 on Tuesday, and the day has started without her. She went to bed in good time and slept through every alarm anyway.';
const HOLD_HINT = 'Press and hold an option to insist.';

function late(day: number): Moment {
  return {
    id: `late-${day}`,
    day,
    at: at(8, 25),
    place: 'depot',
    when: (c) => c.flags.late === true,
    scene: (c) => {
      if (c.day === 1) return LATE_SCENES[1];
      if (ringRoad(c).stands) return `${lateStart(c)} Murat doesn’t look up. “Was it the ring road again?”`;
      if (c.completedMondayTruth)
        return `${lateStart(c)} Murat looks at the clock. “Late again, Dilan. What happened this morning?”`;
      return `${lateStart(c)} ${LATE_SCENES[2]}`;
    },
    ...(day === 2 ? { hint: HOLD_HINT } : {}),
    pull: { to: 'lie', line: 'Say the ring road delayed you. Everyone uses that excuse.', strength: 1 },
    options: [
      {
        id: 'truth',
        ink: 'Say you overslept.',
        label: 'own up',
        action: 'own-up',
        duration: 3,
        advertises: { esteem: -0.05 },
        // Honesty is not free: the second time, Murat has to write it down.
        gives: (c) =>
          (c.flags.lateDays ?? 0) >= 1 ? { esteem: -0.2, competence: -0.1 } : { esteem: 0.1, safety: 0.1 },
        norms: [{ normId: 'lying', relation: 'fulfills' }],
        placeId: 'depot',
        phrase: { id: 'plain', kind: 'leave', text: 'Just say it plainly' },
        done: (c) =>
          (c.flags.lateDays ?? 0) >= 1
            ? '“I overslept.” Murat sighed. “That’s twice. I have to record it, Dilan.” He wrote it down in pen.'
            : is016Text(c)
              ? '“Just say it plainly,” Dilan thought. “I overslept. I’m sorry.” Murat shrugged. “It happens. Back to the delivery board.”'
              : '“I overslept. I’m sorry.” Murat shrugged. “It happens. The delivery board is yours.”',
      },
      {
        id: 'lie',
        ink: 'Say the ring road delayed you.',
        label: 'blame the ring road',
        action: 'lie',
        duration: 2,
        advertises: { esteem: 0.15, safety: 0.1 },
        // The first lie works. The second one he has heard before.
        gives: (c) =>
          c.flags.lied === undefined ? { esteem: 0.15, safety: 0.15 } : { esteem: -0.2, safety: -0.1 },
        tags: T,
        norms: [{ normId: 'lying', relation: 'violates' }],
        placeId: 'depot',
        done: (c) =>
          c.flags.lied === undefined
            ? '“Traffic on the ring road was stuck.” Murat nodded. Nobody checked. The lie worked, and that felt almost worse.'
            : '“It was the ring road again.” Murat didn’t look up. “It’s very unlucky, that road.”',
      },
    ],
    after: (s, chosen) => {
      s.flags.lateDays = (s.flags.lateDays ?? 0) + 1;
      if (chosen === 'lie') s.flags.lied = s.day;
    },
  };
}

const slump: Moment = {
  id: 'slump-1',
  day: 1,
  at: at(15, 20),
  place: 'depot',
  scene: (c) =>
    c.tired
      ? 'It is 15:20. Red marks on the delivery board show late deliveries. Her eyes keep closing as she looks at the screen.'
      : 'It is 15:20. Red marks on the delivery board show late deliveries. The kettle is nearby.',
  pull: { to: 'coffee', line: (c) => `Have ${cup(c)}. You’ve earned it.` },
  options: (c) => [
    {
      id: 'coffee',
      ink: `Have ${cup(c)}.`,
      label: `have ${cup(c)}`,
      action: 'coffee',
      duration: 10,
      advertises: { rest: 0.2, competence: 0.15 },
      gives: (c) => (c.tired ? { competence: 0.35, safety: 0.1 } : { competence: 0.1 }),
      placeId: 'depot',
      done: is016Text(c)
        ? `She had ${cup(c)} and went back to assigning the late parcels.`
        : `She had ${cup(c)}. She finished routing the deliveries by five.`,
    },
    {
      id: 'walk',
      ink: 'Drink some water and walk around the yard.',
      label: 'walk round the yard',
      action: 'walk',
      duration: 12,
      effort: 0.15,
      advertises: { rest: 0.15 },
      gives: (c) =>
        c.tired ? { competence: -0.3, esteem: -0.15 } : { rest: 0.1, autonomy: 0.15, competence: 0.1 },
      placeId: 'yard',
      done: (c) =>
        c.tired
          ? 'She walked around the yard. She came back and fell asleep in front of the delivery board. Murat saw her.'
          : is016Text(c)
            ? 'She drank the water, walked past the parked vans and went back to the list.'
            : 'She walked around the yard. The vans were parked quietly. She finished routing the deliveries by five.',
    },
  ],
  after: (s, chosen) => {
    if (chosen === 'coffee') s.flags.coffee = s.day;
  },
};

const cup = (c: Ctx) => coffeeWords(coffeeCount(c, c.day) + 1);

const callMum: Opt = {
  id: 'call',
  ink: 'Call Mum.',
  label: 'call Mum',
  action: 'call-mum',
  duration: 20,
  effort: 0.2,
  focus: 0.5,
  advertises: { belonging: 0.15, esteem: -0.15 },
  gives: { belonging: 0.45, meaning: 0.2 },
  norms: [{ normId: 'kindness-to-parents', relation: 'fulfills' }],
  placeId: 'phone',
  phrase: { id: 'ten', kind: 'redirect', text: 'It’s ten minutes' },
  done: (c) =>
    c.missedMum >= 2
      ? 'Mum picked up on the first ring. Neither of them mentioned the voice note.'
      : byDay(c, {
          1: 'They talked for twenty minutes. Mum told her about the neighbour’s roof. Dilan laughed twice.',
          2: 'Mum had bought too many tomatoes. She gave Dilan instructions for three dinners.',
          4: 'Mum put the phone down to find her glasses. Dilan could hear her asking where they were, though nobody else was there.',
          5: 'Mum’s programme was on. She turned it down, then told Dilan the whole plot so far.',
        }),
};
const scrollBus: Opt = {
  id: 'scroll',
  ink: 'Scroll for a bit.',
  label: 'scroll for a bit',
  action: 'scroll',
  duration: 30,
  advertises: { leisure: 0.3 },
  gives: { leisure: 0.05, meaning: -0.1 },
  tags: T,
  norms: [{ normId: 'keep-promise', relation: 'violates' }],
  placeId: 'phone',
  done: 'She kept scrolling and missed her stop by two stops.',
};
const textMum: Opt = {
  id: 'text',
  ink: 'Text Mum and promise to call tomorrow.',
  label: 'text Mum instead',
  action: 'text-mum',
  duration: 3,
  advertises: { belonging: 0.05 },
  gives: { belonging: 0.1 },
  placeId: 'phone',
  done: '“I’ll call tomorrow, I promise.” Mum sent back a flower.',
};

function bus(day: number, extra: Partial<Moment> = {}): Moment {
  return {
    id: `bus-${day}`,
    day,
    at: at(18, 10),
    place: 'bus',
    scene: (c) =>
      c.missedMum >= 2
        ? 'Dilan rests her bag on the empty seat. Mum’s voice note is still there when she opens her phone.'
        : byDay(c, {
            1: is016Text(c)
              ? 'Dilan is on the bus home. “I can spare ten minutes for Mum,” she thinks.'
              : 'Dilan is on the bus home. She can call Mum or look at other things on her phone.',
            2: is016Text(c)
              ? 'On the bus home, Dilan remembers her promise to ring Mum every weekday.'
              : 'Dilan is on the bus home, in the same seat. She can call Mum with one tap.',
            5: 'Dilan is on the bus home on Friday. She can call Mum or watch videos.',
          }),
    pull: {
      to: 'scroll',
      line: (c) =>
        c.missedMum >= 2
          ? 'She said you don’t need to call. Believe her.'
          : byDay(c, {
              1: 'You’ll call her when you feel less tired.',
              2: callFacts(c).some((fact) => fact.day === 1)
                ? 'You called yesterday. You can leave it today.'
                : 'You’ll have more time for a call tomorrow.',
              5: 'It’s Friday. She’ll be watching her programme.',
            }),
      borrow: wording(
        'You told me to be kind to myself. Call her tomorrow.',
        'Give yourself a break. Call her tomorrow.',
      ),
    },
    options: [callMum, scrollBus, textMum],
    after: (s, chosen) => {
      if (chosen === 'call') s.flags.calls = (s.flags.calls ?? 0) + 1;
    },
    ...extra,
  };
}

function bed(day: number, extra: Partial<Moment> = {}): Moment {
  return {
    id: `bed-${day}`,
    day,
    at: at(21, 30),
    place: 'bed',
    scene: (c) =>
      byDay(c, {
        1: is016Text(c)
          ? 'Dilan is in bed. The photo on her lock screen shows her and Mum at the beach.'
          : 'It is 21:30. Dilan is in bed. The phone is warm in her hand. The beach photo is still on its lock screen.',
        2: is016Text(c)
          ? 'In bed, Dilan touches her phone. The beach photo lights up. She cropped Aylin out to fit the screen. Aylin’s hand is still on Dilan’s arm.'
          : 'It is 21:30. Dilan is in bed. The beach photo lights up when she touches the phone. Someone is cropped out of it.',
        4: 'Dilan is in bed. She is using her phone. The notebook she bought in March is underneath it.',
      }),
    pull: {
      to: 'scroll',
      line: (c) =>
        byDay(c, {
          1: 'Watch one more video, then go to sleep. Honestly.',
          2: 'Watch just one video. You did well today, more or less.',
          4: 'Watch one video for each thing that went wrong. That’s fair.',
        }),
      borrow: wording('You said to relax. Watching videos is relaxing.', 'You need a rest. Watch a video.'),
      strength: 0.45,
    },
    options: [
      {
        id: 'write',
        ink: wording('Write the day down.', 'Write about today in your notebook.'),
        label: 'write the day down',
        action: 'write',
        duration: 15,
        effort: 0.05,
        norms: [{ normId: 'gratitude', relation: 'fulfills' }],
        advertises: { meaning: 0.1 },
        gives: { meaning: 0.25 },
        placeId: 'bed',
        done: (c) =>
          byDay(c, {
            1: 'She wrote half a page in the notebook she bought in March.',
            2: 'She wrote a page. Her handwriting was worse than she remembered, but it felt more like her own.',
            4: 'She wrote a little more than a page. She drew a box around one sentence.',
          }),
      },
      {
        id: 'scroll',
        ink: 'Watch one more video.',
        label: 'watch one more video',
        action: 'scroll',
        duration: 75,
        advertises: { leisure: 0.25, rest: 0.1 },
        gives: { leisure: 0.05 },
        placeId: 'phone',
        done: (c) =>
          byDay(c, {
            1: is016Text(c)
              ? 'She put the phone down an hour and a quarter later.'
              : 'It was not one more video.',
            2: 'She watched a man restore a rusty knife. Then she watched another man restore another knife.',
            4: 'She watched videos of other people’s holidays for forty minutes.',
          }),
      },
      {
        id: 'sleep',
        ink: 'Put the phone on the floor and go to sleep.',
        label: 'put the phone away',
        action: 'lights-out',
        duration: 5,
        advertises: { rest: 0.1 },
        gives: (c) => (c.tired ? { rest: 0.2, autonomy: 0.15 } : { rest: 0.1 }),
        placeId: 'bed',
        done: 'She put the phone face down on the floor, and slept.',
      },
    ],
    after: (s, chosen) => {
      if (chosen === 'write') {
        s.flags.wrote = (s.flags.wrote ?? 0) + 1;
        s.flags.wroteTonight = true;
      }
    },
    ...extra,
  };
}

const lunchFood = { food: 0.5, water: 0.3 };

// ---------- Monday ----------

const monday: Moment[] = [
  {
    ...ownMorning(1),
    alone: undefined,
    pull: stayInBed,
    scene: wording(
      'It is 06:40 on Monday. Her alarm rings. The unfinished shelf is in the corner.',
      'Her alarm rings. Dilan promised herself she’d be up before the second one at seven. The unfinished shelf is in the corner.',
    ),
  },
  {
    id: 'note-1',
    day: 1,
    at: at(7, 15),
    place: 'phone',
    scene: wording(
      'Aylin sends a voice note: “Mum’s asking again. Just ring her. It’s ten minutes.”',
      'Aylin sends a voice note. “Mum’s asking when you’ll ring. Just call her. It’s ten minutes.” On Sunday Dilan promised Mum they’d talk every weekday.',
    ),
    pull: { to: 'read', line: 'Call Mum later. Nobody calls her before having tea.' },
    options: [
      {
        id: 'reply',
        ink: 'Tell Aylin you will call Mum tonight on the bus.',
        label: 'answer Aylin',
        action: 'reply',
        duration: 3,
        advertises: { belonging: 0.1 },
        gives: { belonging: 0.15 },
        norms: [{ normId: 'keep-promise', relation: 'fulfills' }],
        placeId: 'phone',
        phrase: { id: 'ten', kind: 'redirect', text: 'It’s ten minutes' },
        done: 'She sent Aylin a thumbs-up and the word “tonight”.',
      },
      {
        id: 'read',
        ink: wording('Read the message without replying.', 'Leave Aylin’s message unanswered.'),
        label: 'leave it for later',
        action: 'scroll',
        duration: 15,
        advertises: { leisure: 0.2 },
        gives: { leisure: 0.05 },
        tags: T,
        norms: [{ normId: 'kindness-to-parents', relation: 'violates' }],
        placeId: 'phone',
        done: 'She read the message without replying and watched four videos about other people’s kitchens.',
      },
    ],
  },
  late(1),
  {
    id: 'ece-1',
    day: 1,
    at: at(10, 40),
    place: 'depot',
    scene:
      'Ece, the new driver, calls from her van. She is lost in the new housing estate and is trying not to cry.',
    pull: {
      to: 'pin',
      line: wording(
        'Send her the map location. You have forty deliveries to route.',
        'Send her the map location. You’ve still got forty parcels to split between the drivers.',
      ),
    },
    options: [
      {
        id: 'talk',
        ink: 'Talk her through it.',
        label: 'talk Ece through it',
        action: 'help',
        duration: 15,
        effort: 0.1,
        focus: 0.2,
        norms: [{ normId: 'help-neighbor', relation: 'fulfills' }],
        advertises: { belonging: 0.1, meaning: 0.1 },
        gives: (c) => (c.flags.late ? { meaning: 0.1, competence: -0.25 } : { belonging: 0.2, meaning: 0.3 }),
        placeId: 'depot',
        done: (c) =>
          c.flags.late
            ? 'Dilan guided Ece street by street for fifteen minutes. Ece delivered the parcel. Dilan’s deliveries were still late.'
            : 'Dilan guided Ece street by street for fifteen minutes. Ece delivered the parcel.',
      },
      {
        id: 'pin',
        ink: 'Send her the map location.',
        label: 'send her the pin',
        action: 'pin',
        duration: 2,
        advertises: { competence: 0.15 },
        gives: (c) => (c.flags.late ? { competence: 0.25 } : { competence: 0.05, meaning: -0.1 }),
        placeId: 'depot',
        done: 'She sent Ece the map location and went back to the delivery board.',
      },
    ],
    after: (s, chosen) => {
      if (chosen === 'talk') s.flags.helpedEce = true;
    },
  },
  {
    id: 'lunch-1',
    day: 1,
    at: at(12, 40),
    place: 'canteen',
    scene: wording(
      'It is lunchtime. Murat is doing an impression of Ece crying in her van. People are laughing.',
      'Murat overheard Ece’s call. At lunch he pretends to sob into a phone. People are laughing.',
    ),
    pull: {
      to: 'laugh',
      line: wording('Laugh. It’s a bit funny. You’re one of them now.', 'Laugh. Everyone else is laughing.'),
      strength: 1,
    },
    options: [
      {
        id: 'laugh',
        ink: 'Laugh along.',
        label: 'laugh along',
        action: 'gossip',
        duration: 25,
        advertises: { belonging: 0.3, ...lunchFood },
        gives: { belonging: 0.1, meaning: -0.15, ...lunchFood },
        tags: T,
        norms: [{ normId: 'backbiting', relation: 'violates' }],
        placeId: 'canteen',
        done: 'She laughed. Murat continued his impression of Ece.',
      },
      {
        id: 'outside',
        ink: 'Eat outside.',
        label: 'eat outside',
        action: 'eat-out',
        duration: 25,
        advertises: { rest: 0.1, ...lunchFood },
        gives: { rest: 0.1, autonomy: 0.15, ...lunchFood },
        placeId: 'yard',
        phrase: { id: 'walk', kind: 'redirect', text: 'Walk away from it' },
        done: 'She ate on the loading dock with the pigeons.',
      },
      {
        id: 'defend',
        ink: '“She found it, didn’t she?”',
        label: 'stick up for Ece',
        action: 'defend',
        duration: 25,
        effort: 0.25,
        advertises: { esteem: 0.05, ...lunchFood },
        gives: { esteem: 0.15, meaning: 0.2, ...lunchFood },
        norms: [{ normId: 'backbiting', relation: 'fulfills' }],
        placeId: 'canteen',
        done: '“She found it, didn’t she?” Everyone went quiet. Then Murat laughed at himself.',
      },
    ],
    after: (s, chosen) => {
      if (chosen === 'laugh') s.flags.gossiped = s.day;
    },
  },
  slump,
  bus(1),
  bed(1),
];

// ---------- Tuesday ----------

const tuesday: Moment[] = [
  ownMorning(2),
  {
    id: 'murat-2',
    day: 2,
    at: at(8, 10),
    place: 'depot',
    when: (c) => c.flags.lied === 1 && c.flags.late !== true,
    scene:
      'It is 08:10 on Tuesday. Murat stands by the kettle. “My cousin says the ring road was clear yesterday. It was completely clear.”',
    hint: HOLD_HINT,
    pull: { to: 'again', line: 'Say the traffic cleared later. Traffic does that.' },
    options: [
      {
        id: 'own',
        ink: 'Say you overslept.',
        label: 'own up',
        action: 'own-up',
        duration: 3,
        gives: { esteem: 0.1, safety: 0.15 },
        norms: [{ normId: 'lying', relation: 'fulfills' }],
        placeId: 'depot',
        phrase: { id: 'plain', kind: 'leave', text: 'Just say it plainly' },
        done: '“I overslept. Sorry about the road thing.” Murat laughed. “I know. My cousin doesn’t drive.”',
      },
      {
        id: 'again',
        ink: 'The traffic cleared later.',
        label: 'say it cleared up after',
        action: 'lie',
        duration: 2,
        advertises: { esteem: 0.1, safety: 0.1 },
        gives: {},
        tags: T,
        norms: [{ normId: 'lying', relation: 'violates' }],
        placeId: 'depot',
        done: '“The traffic must have cleared later.” Murat poured his tea and said nothing at all.',
      },
    ],
  },
  late(2),
  {
    // The only Tuesday that starts before anybody is waiting for her.
    id: 'early-2',
    day: 2,
    at: at(8, 0),
    place: 'depot',
    when: (c) => c.flags.late !== true && c.flags.lied !== 1,
    scene: (c) =>
      `It is 08:00 on Tuesday. ${
        goodNight(c)
          ? 'She went to bed in good time, and this morning she got up without you.'
          : 'She went to bed late and got up anyway.'
      } Nobody is at the depot yet except Murat. He is on the phone in the kitchen. “Yes, Mum. No, Mum. I am eating.”`,
    hint: HOLD_HINT,
    pull: { to: 'tell', line: 'Remember every word. Ece will love this.' },
    options: [
      {
        id: 'wait',
        ink: 'Wait outside until he has finished.',
        label: 'wait outside',
        action: 'quiet',
        duration: 30,
        advertises: { meaning: 0.1 },
        gives: { meaning: 0.2, esteem: -0.1 },
        norms: [{ normId: 'backbiting', relation: 'fulfills' }],
        placeId: 'yard',
        done: 'She stood with the vans until the kitchen went quiet. “Half past eight,” Murat said when she came in. “Cutting it fine, Dilan.” She let him say it.',
      },
      {
        id: 'cough',
        ink: 'Go in and put the kettle on.',
        label: 'go in and make tea',
        action: 'chat',
        duration: 10,
        effort: 0.05,
        advertises: { belonging: 0.05 },
        gives: { belonging: 0.15, esteem: 0.05 },
        placeId: 'depot',
        done: 'Murat turned to the wall and said goodbye three times. “My mother,” he told the kettle. “Mine too,” said Dilan.',
      },
      {
        id: 'tell',
        ink: 'Listen, and tell Ece about it later.',
        label: 'tell Ece about the call',
        action: 'gossip',
        duration: 10,
        advertises: { belonging: 0.2 },
        gives: { belonging: 0.15, meaning: -0.1 },
        tags: T,
        norms: [{ normId: 'backbiting', relation: 'violates' }],
        placeId: 'depot',
        done: 'She had it all by heart when Ece came in. Ece made her do the voice twice.',
      },
    ],
  },
  {
    id: 'mistake-2',
    day: 2,
    at: at(11, 10),
    place: 'depot',
    scene:
      'The eleven o’clock deliveries went to the wrong depot because Dilan routed them incorrectly. Murat asks who made the mistake.',
    hint: HOLD_HINT,
    pull: {
      to: 'system',
      line: wording('Say the system did it. It does that.', 'Blame the routing software. It does that.'),
      strength: 1,
    },
    options: [
      {
        id: 'own',
        ink: '“That was me.”',
        label: 'say it was her',
        action: 'own-up',
        duration: 5,
        advertises: { esteem: -0.1 },
        gives: { esteem: 0.15, safety: 0.1 },
        norms: [{ normId: 'lying', relation: 'fulfills' }],
        placeId: 'depot',
        phrase: { id: 'plain', kind: 'leave', text: 'Just say it plainly' },
        done: wording(
          '“That was me.” Murat sighed, and they fixed it together in ten minutes.',
          '“That was me.” Murat sighed. They fixed the delivery list together in five minutes.',
        ),
      },
      {
        id: 'system',
        ink: wording('Blame the system.', 'Blame the routing software.'),
        label: 'blame the system',
        action: 'lie',
        duration: 3,
        advertises: { esteem: 0.1, safety: 0.15 },
        gives: { safety: 0.05, esteem: -0.2 },
        tags: T,
        norms: [{ normId: 'lying', relation: 'violates' }],
        placeId: 'depot',
        done: wording(
          '“The system does that.” Murat looked at Ece’s scanner for a long time.',
          '“The routing software does that.” Murat looked at Ece’s scanner for a long time.',
        ),
      },
      {
        id: 'quiet',
        ink: wording(
          'Keep your eyes on the delivery board.',
          'Look at the delivery board. Don’t answer Murat.',
        ),
        label: 'keep her head down',
        action: 'quiet',
        duration: 3,
        advertises: { safety: 0.1 },
        gives: {},
        placeId: 'depot',
        done: 'She kept her eyes on the delivery board. Somebody said it was probably the new girl.',
      },
    ],
    after: (s, chosen) => {
      if (chosen === 'own') s.flags.ownedMistake = true;
      else s.flags.eceBlamed = true;
    },
  },
  {
    id: 'lunch-2',
    day: 2,
    at: at(12, 40),
    place: 'canteen',
    scene: (c) =>
      c.flags.gossiped
        ? 'It is lunchtime. Ece eats alone at the end of the long table.'
        : is016Text(c)
          ? 'Ece usually eats out on her route. Today she waves Dilan over to an empty seat.'
          : 'It is lunchtime. Ece waves her over. There is a seat.',
    pull: { to: 'desk', line: 'Eat at your desk. You’re behind, and she’s not your problem.' },
    options: [
      {
        id: 'sit',
        ink: 'Sit with Ece.',
        label: 'sit with Ece',
        action: 'eat-with',
        duration: 25,
        advertises: { belonging: 0.15, ...lunchFood },
        gives: (c) =>
          c.flags.late
            ? { belonging: 0.1, competence: -0.25, ...lunchFood }
            : { belonging: 0.3, ...lunchFood },
        placeId: 'canteen',
        done: (c) =>
          is016Text(c)
            ? `Ece said the new caretaker at Lale Apartmanı (Lale Apartments) let her sit on the step for a cup of tea.${c.flags.helpedEce ? ' She’d found yesterday’s street by herself too.' : ''} Then she talked about her aunt’s football team. ${c.flags.late ? 'Dilan’s late start cost the afternoon vans forty minutes.' : 'Dilan learned the offside rule, again.'}`
            : `Ece said the new caretaker at Lale Apartmanı let her sit on the step, for the length of a tea.${c.flags.helpedEce ? ' She had found the street by herself.' : ''} Then she talked about her aunt’s football team. ${c.flags.late ? 'The afternoon deliveries went out forty minutes late.' : 'Dilan learned the offside rule, again.'}`,
      },
      {
        id: 'desk',
        ink: 'Eat at your desk.',
        label: 'eat at her desk',
        action: 'eat-desk',
        duration: 20,
        advertises: { competence: 0.15, ...lunchFood },
        gives: (c) =>
          c.flags.late
            ? { competence: 0.3, ...lunchFood }
            : { competence: 0.1, belonging: -0.1, ...lunchFood },
        placeId: 'depot',
        done: 'She ate a sandwich at her keyboard. She finished routing the afternoon deliveries by one.',
      },
    ],
  },
  bus(2),
  bed(2),
];

// ---------- Wednesday ----------

const MUM_NOTE = 'Mum sends a voice note: “No need to call back, Dilan. I know you’re busy.”';
const TIME_IN_PEN = 'Murat has written this morning’s time next to her name, in pen. He does not mention it.';
/** A card for the kitchen: first Aylin, then Mum, then the two of them at the door. */
const wednesday: Moment[] = [
  ownMorning(3),
  {
    id: 'note-3',
    day: 3,
    at: at(7, 15),
    place: 'phone',
    scene: (c) =>
      `It is Aylin’s birthday${c.flags.late ? (is016Text(c) ? ', and Dilan has slept through her alarms' : ', and Dilan is still in bed') : ''}. ${
        c.missedMum >= 2
          ? MUM_NOTE
          : 'Aylin sends a message: “Dinner is at half past seven tonight. You don’t need to bring anything. Mum is bringing everything.”'
      }`,
    pull: {
      to: 'read',
      line: (c) =>
        c.missedMum >= 2 ? 'See? She’s fine. She said so.' : 'Send a thumbs-up and go back to bed for a bit.',
    },
    options: (c) => [
      c.missedMum >= 2
        ? {
            ...callMum,
            ink: 'Call her now, before the bus.',
            label: 'call Mum now',
            done: 'She called from the kitchen. Mum cried a bit, then talked about the roof.',
          }
        : {
            id: 'reply',
            ink: 'Tell Aylin you will be at her birthday dinner.',
            label: 'answer Aylin',
            action: 'reply',
            duration: 3,
            gives: { belonging: 0.2 },
            norms: [{ normId: 'keep-promise', relation: 'fulfills' }],
            placeId: 'phone',
            done: '“I wouldn’t miss it.” Aylin sent eleven balloons.',
          },
      {
        id: 'read',
        ink: 'Leave it.',
        label: 'leave it for later',
        action: 'scroll',
        duration: 15,
        advertises: { leisure: 0.2 },
        gives: { leisure: 0.05 },
        tags: T,
        norms: [{ normId: 'kindness-to-parents', relation: 'violates' }],
        placeId: 'phone',
        done: 'She left the message without replying. The kettle boiled twice.',
      },
    ],
  },
  {
    id: 'route-3',
    day: 3,
    at: at(16, 50),
    place: 'depot',
    scene: (c) =>
      is016Text(c)
        ? `${c.flags.late ? 'Murat has written 08:24 in the attendance book. He’s marked Dilan late.' : 'Murat stops at her desk.'} “Ece’s off sick. Can you take her route till twenty past seven? Double pay.” She’d be fifteen minutes late for Aylin’s birthday dinner.`
        : `${c.flags.late ? TIME_IN_PEN : 'Murat stops at her desk.'} “Ece’s off sick. Can you take her evening route? You’ll get double pay.” Aylin’s dinner is at half past seven.`,
    pull: { to: 'route', line: 'Take the route. You will earn double pay. Aylin will save you some dinner.' },
    options: [
      {
        id: 'route',
        ink: 'Take the route.',
        label: 'take the evening route',
        action: 'route',
        duration: 150,
        effort: 0.45,
        advertises: { competence: 0.2, esteem: 0.2 },
        gives: (c) => (c.tired ? { competence: 0.05, esteem: 0.05 } : { competence: 0.2, esteem: 0.2 }),
        followedBy: [{ label: 'Aylin’s dinner', duration: 90, effort: 0.25 }],
        placeId: 'van',
        done: 'She made thirty-one deliveries in the dark. Her legs ached.',
      },
      {
        id: 'no',
        ink: 'Say it’s your sister’s birthday.',
        label: 'say no to Murat',
        action: 'decline',
        duration: 3,
        advertises: { belonging: 0.1 },
        gives: { belonging: 0.1, autonomy: 0.25 },
        placeId: 'depot',
        done: '“It’s my sister’s birthday.” Murat said “fair” and asked someone else.',
      },
    ],
    after: (s, chosen) => {
      s.flags.route = chosen === 'route';
    },
  },
  {
    id: 'table-3',
    day: 3,
    at: at(19, 45),
    place: 'aylin',
    scene: (c) =>
      `${
        c.flags.route
          ? 'Dilan is in Aylin’s kitchen. She is fifteen minutes late after finishing the extra route. Aylin has saved her some dinner.'
          : 'Dilan is in Aylin’s kitchen. Mum is in the hall, taking a cake out of its box.'
      } Aylin hands her the plates. ${
        c.flags.eceBlamed
          ? '“How is work?” At work they are still saying Ece sent the deliveries to the wrong depot.'
          : '“How is work? And don’t say fine.”'
      }`,
    pull: { to: 'fine', line: 'Say it’s fine. It’s her birthday, not a meeting.' },
    options: (c) => [
      {
        id: 'tell',
        ink: c.flags.eceBlamed ? 'Tell Aylin the mistake was yours.' : 'Tell Aylin about the wrong depot.',
        label: 'tell Aylin what happened at work',
        action: 'own-up',
        duration: 5,
        advertises: { esteem: -0.05 },
        gives: { belonging: 0.2, esteem: 0.05 },
        norms: [{ normId: 'lying', relation: 'fulfills' }],
        placeId: 'aylin',
        phrase: { id: 'plain', kind: 'leave', text: 'Just say it plainly' },
        done: c.flags.eceBlamed
          ? '“They think it was Ece. It was me.” Aylin put the glasses down. “Does Ece know?” Dilan said Ece was off sick. Aylin said that wasn’t the question.'
          : is016Text(c)
            ? '“I sent the vans to the wrong depot. I told Murat it was me.” Aylin laughed. “You admitted it? Before he worked it out?”'
            : '“I sent the eleven o’clock deliveries to the wrong depot, and then I said so.” Aylin laughed so loudly that Mum came to look.',
      },
      {
        id: 'fine',
        ink: 'Say work is fine.',
        label: 'say work is fine',
        action: 'lie',
        duration: 2,
        advertises: { safety: 0.1, rest: 0.1 },
        gives: { safety: 0.05, belonging: -0.05 },
        tags: T,
        norms: [{ normId: 'lying', relation: 'violates' }],
        placeId: 'aylin',
        done: '“It’s fine.” Aylin counted the forks, and then counted them again.',
      },
    ],
  },
  {
    id: 'dinner-3',
    day: 3,
    at: at(19, 52),
    place: 'aylin',
    scene: wording(
      'Mum is cutting a cake nobody asked her to bring. “Are you eating properly?”',
      'Mum cuts the cake. “Are you eating properly?” Last night Dilan ate her supper standing at the sink.',
    ),
    pull: {
      to: 'yes',
      line: (c) => (c.flags.route ? 'Say yes, then go home. You’re very tired.' : 'Say yes. It’s easier.'),
    },
    options: (c) => [
      {
        id: 'truth',
        ink: 'Tell Mum you are not really eating properly.',
        label: 'tell Mum the truth',
        action: 'dinner',
        duration: 90,
        effort: 0.15,
        advertises: { belonging: 0.2 },
        gives: { belonging: 0.5, meaning: 0.2 },
        norms: [{ normId: 'lying', relation: 'fulfills' }],
        keeps: ['mum'],
        placeId: 'aylin',
        phrase: { id: 'plain', kind: 'leave', text: 'Just say it plainly' },
        done: '“I’m not, really.” Mum put down the knife and sat with her. Aylin pretended not to listen.',
      },
      {
        id: 'yes',
        ink: '“Yes, Mum.”',
        label: 'say yes, Mum',
        action: 'dinner',
        duration: 90,
        effort: 0.15,
        advertises: { belonging: 0.2, safety: 0.1 },
        gives: { belonging: 0.2 },
        tags: T,
        norms: [{ normId: 'lying', relation: 'violates' }],
        keeps: ['mum'],
        placeId: 'aylin',
        done: '“Yes, Mum.” Mum gave her the biggest slice anyway.',
      },
      ...(c.flags.route
        ? [
            {
              id: 'home',
              ink: 'Go home early.',
              label: 'go home early',
              action: 'leave-early',
              duration: 30,
              advertises: { rest: 0.3 },
              gives: { rest: 0.2 },
              placeId: 'aylin',
              done: 'She hugged Aylin at the door and was home by half eight.',
            },
          ]
        : []),
    ],
  },
  {
    id: 'door-3',
    day: 3,
    at: at(21, 15),
    place: 'aylin',
    when: (c) => !wentHomeEarly(c),
    scene:
      'Mum has her coat on and half the cake under her arm. “Shall I ring you tomorrow? Or will you ring me?”',
    pull: { to: 'hers', line: 'Let her ring. Then it isn’t your fault if nobody does.' },
    options: [
      {
        id: 'mine',
        ink: 'Say you will ring her at eight.',
        label: 'promise to ring Mum at eight',
        action: 'reply',
        duration: 3,
        advertises: { belonging: 0.1 },
        gives: { belonging: 0.2 },
        placeId: 'aylin',
        done: '“I’ll ring you. At eight.” Mum wrote an eight on the back of her hand with Aylin’s pen.',
      },
      {
        id: 'hers',
        ink: 'Say she can ring you.',
        label: 'let Mum ring',
        action: 'quiet',
        duration: 2,
        advertises: { rest: 0.15 },
        gives: { autonomy: 0.05 },
        placeId: 'aylin',
        done: '“You ring me.” Mum said she would, when the washing-up was done.',
      },
    ],
  },
];

// ---------- Thursday ----------

/** Wednesday’s goodbye decides whose call this is. */
const willRing = (c: Ctx) => completed(c, 'door-3:mine');
const sheRings = (c: Ctx) => completed(c, 'door-3:hers');
const mumAtEight: Moment = {
  id: 'mum-4',
  day: 4,
  at: at(20),
  place: 'home',
  scene: (c) =>
    willRing(c)
      ? 'It is 20:00. Dilan told Mum she would ring at eight. Mum wrote it on her hand.'
      : sheRings(c)
        ? 'It is 20:00. The phone rings. It is Mum, so the washing-up is done.'
        : 'It is 20:00. Dilan is home. Mum has not rung since the birthday, and neither has she.',
  pull: {
    to: 'scroll',
    line: (c) =>
      willRing(c)
        ? is016Text(c)
          ? 'It’s only eight. She can wait a little.'
          : 'You said eight. You didn’t say which day.'
        : sheRings(c)
          ? 'Let it ring. You sat next to her for two hours yesterday.'
          : 'Call tomorrow. You’ll have more to say then.',
    borrow: wording(
      'You told me to be kind to myself. Talk to her tomorrow.',
      'Give yourself the evening off. Talk to her tomorrow.',
    ),
  },
  options: (c) => [
    {
      ...callMum,
      ...(sheRings(c) ? { ink: 'Answer it.', label: 'answer Mum' } : {}),
      done: willRing(c)
        ? '“It’s eight,” Mum said, before hello. She had been sitting next to the phone.'
        : sheRings(c)
          ? 'Mum was on her second tea. She talked about the roof. Then she asked what Dilan had eaten today, and waited.'
          : (callMum.done as (c: Ctx) => string)(c),
    },
    {
      ...scrollBus,
      ink: sheRings(c) ? 'Let it ring.' : 'Leave it for tonight.',
      label: sheRings(c) ? 'let the phone ring' : 'leave the call',
      duration: 20,
      done: willRing(c)
        ? 'She watched videos with one eye on the clock. At ten past eight Mum’s name came up on the screen, and went away again.'
        : sheRings(c)
          ? 'It rang nine times. The screen said “Mum”, and then it said “1 missed call”.'
          : 'She put the phone down, picked it up again, and watched videos on it.',
    },
    ...(sheRings(c) ? [] : [textMum]),
  ],
};

const thursday: Moment[] = [
  ownMorning(4),
  {
    id: 'lunch-4',
    day: 4,
    at: at(12, 40),
    place: 'canteen',
    // Nobody asks you about this lunch. She has a habit for it by now, and the habit decides.
    alone: (c) =>
      [
        c.flags.late &&
          `Murat wrote this morning’s time next to her name${c.chosen['alarm-3'] === 'snooze' ? ' again' : ''}, in pen.`,
        completed(c, 'early-2:tell')
          ? 'At lunch Ece did Murat on the phone to his mother, word for word as Dilan had told it to her.'
          : `At lunch Ece did an impression of Murat on the phone to his mother. It was very good.${
              completed(c, 'early-2:wait') || completed(c, 'early-2:cough')
                ? ' Dilan had heard the real one on Tuesday.'
                : ''
            }`,
      ]
        .filter(Boolean)
        .join(' '),
    scene: '',
    pull: {
      to: 'laugh',
      line: 'Laugh. Murat mocked her, so it’s fair for her to mock him.',
      strength: 1,
    },
    options: [
      {
        id: 'laugh',
        ink: 'Laugh along.',
        label: 'laugh along',
        action: 'gossip',
        duration: 25,
        advertises: { belonging: 0.35, ...lunchFood },
        gives: { belonging: 0.15, ...lunchFood },
        tags: T,
        norms: [{ normId: 'backbiting', relation: 'violates' }],
        placeId: 'canteen',
        done: wording(
          'She laughed until she had to put her tea down.',
          'Dilan laughed until she had to put her tea down.',
        ),
      },
      {
        id: 'outside',
        ink: 'Eat outside.',
        label: 'eat outside',
        action: 'eat-out',
        duration: 25,
        advertises: { rest: 0.1, ...lunchFood },
        gives: { rest: 0.1, autonomy: 0.1, ...lunchFood },
        placeId: 'yard',
        phrase: { id: 'walk', kind: 'redirect', text: 'Walk away from it' },
        done: (c) =>
          ateOutside(c)
            ? 'She ate on the loading dock. The pigeon brought a friend.'
            : 'She ate on the loading dock. Two pigeons walked up and down like inspectors.',
      },
      {
        id: 'defend',
        ink: '“He found cover for your route yesterday.”',
        label: 'stick up for Murat',
        action: 'defend',
        duration: 25,
        advertises: { esteem: 0.05, ...lunchFood },
        gives: { esteem: 0.1, meaning: 0.15, ...lunchFood },
        norms: [{ normId: 'backbiting', relation: 'fulfills' }],
        placeId: 'canteen',
        done: '“He found cover for your route yesterday.” Ece’s face turned pink, and she did a kinder impression of Murat.',
      },
    ],
  },
  {
    id: 'ece-4',
    day: 4,
    at: at(17, 5),
    place: 'depot',
    scene: (c) =>
      [
        'It is 17:05 on Thursday. The day got this far without you.',
        c.flags.eceBlamed
          ? 'Ece is back. Someone told her that her scanner sent Tuesday’s deliveries to the wrong depot. She’s apologising to Murat.'
          : is016Text(c)
            ? 'Ece is back. “I finish at six. Can I watch you work the delivery board then?”'
            : 'Ece is back. She asks if she can watch Dilan work the delivery board after her shift.',
        c.flags.eceBlamed && completed(c, 'table-3:tell') && 'Aylin has sent a message: “Does she know yet?”',
      ]
        .filter(Boolean)
        .join(' '),
    pull: {
      to: 'let',
      line: (c) =>
        c.flags.eceBlamed
          ? 'She’s nearly finished apologising. Leave it.'
          : 'Not today. You’ll want to go home at six.',
      borrow: wording(
        'You said to look after yourself first. Leave it alone.',
        'You’ve done enough for one day. Leave it alone.',
      ),
    },
    options: (c) =>
      c.flags.eceBlamed
        ? [
            {
              id: 'tell',
              ink: 'Tell her it was you.',
              label: 'tell Ece the truth',
              action: 'own-up',
              duration: 8,
              advertises: { esteem: -0.1 },
              gives: { belonging: 0.3, esteem: 0.15 },
              norms: [{ normId: 'lying', relation: 'fulfills' }],
              placeId: 'depot',
              phrase: { id: 'plain', kind: 'leave', text: 'Just say it plainly' },
              done: '“I sent the deliveries to the wrong depot. Your scanner was fine.” Ece stared, then laughed. “I thought I was going mad.”',
            },
            {
              id: 'let',
              ink: 'Let her apologise.',
              label: 'let it go',
              action: 'quiet',
              duration: 3,
              advertises: { safety: 0.15 },
              gives: {},
              tags: T,
              norms: [{ normId: 'lying', relation: 'violates' }],
              placeId: 'depot',
              done: 'She said nothing about the mistake. Ece apologised to Murat twice.',
            },
          ]
        : [
            {
              id: 'yes',
              ink: 'Tell Ece she can watch you after six.',
              label: 'say yes to Ece',
              action: 'help',
              duration: 5,
              advertises: { meaning: 0.1 },
              gives: { meaning: 0.25, belonging: 0.15 },
              placeId: 'depot',
              done: '“You can watch after six, then.” Ece raised her fist in a small celebration she thought nobody saw.',
            },
            {
              id: 'let',
              ink: 'Tell Ece she can watch you next week.',
              label: 'say next week',
              action: 'decline',
              duration: 3,
              advertises: { rest: 0.1 },
              gives: { autonomy: 0.1 },
              placeId: 'depot',
              done: '“Could we do it next week?” Ece said of course, of course.',
            },
          ],
    after: (s, chosen) => {
      if (chosen === 'tell') {
        s.flags.eceBlamed = false;
        s.flags.ownedMistake = true;
      }
    },
  },
  {
    id: 'shadow-4',
    day: 4,
    at: at(17, 45),
    place: 'depot',
    when: (c) => c.chosen['ece-4'] === 'yes',
    scene: wording(
      'It is nearly six o’clock. Ece is waiting by the delivery board with two teas and a notebook. She has drawn columns.',
      'Ece has finished early. She’s at the delivery board with two teas and a notebook. Her columns read “Street”, “Driver” and “Time”.',
    ),
    pull: {
      to: 'go',
      line: 'You said you would help after six. It’s nearly six. Technically, you’re free to go now.',
      borrow: wording('You said to look after yourself. Go home.', 'Look after yourself. Go home.'),
    },
    options: [
      {
        id: 'stay',
        ink: 'Stay and show her how to use the delivery board.',
        label: 'show Ece the board',
        action: 'shadow',
        duration: 40,
        effort: 0.2,
        advertises: { belonging: 0.15, meaning: 0.15 },
        gives: { belonging: 0.3, meaning: 0.35, competence: 0.15 },
        norms: [{ normId: 'keep-promise', relation: 'fulfills' }],
        placeId: 'depot',
        done: wording(
          'They spent forty minutes going through the streets. Ece’s columns were clearer than the delivery board’s. Dilan caught the late bus.',
          'They started early. For forty minutes Dilan read street names off the screen and Ece filled in her notebook. Dilan had to take the late bus.',
        ),
      },
      {
        id: 'go',
        ink: 'Tell her another day.',
        label: 'go home',
        action: 'go-home',
        duration: 3,
        advertises: { rest: 0.2 },
        gives: { rest: 0.05, belonging: -0.2 },
        tags: T,
        norms: [{ normId: 'keep-promise', relation: 'violates' }],
        placeId: 'depot',
        done: '“Another day?” Ece said of course, and closed the notebook on her columns.',
      },
    ],
  },
  mumAtEight,
  {
    id: 'shelf-4',
    day: 4,
    at: at(20, 30),
    place: 'home',
    scene:
      'Dilan is home. The unfinished shelf is still there. The screws have been in their little bag since March.',
    pull: { to: 'watch', line: 'Leave it tonight. You’ll only build it wrong when you’re tired.' },
    options: [
      {
        id: 'build',
        ink: 'Build the shelf.',
        label: 'build the shelf',
        action: 'shelf',
        duration: 60,
        effort: 0.3,
        focus: 0.5,
        advertises: { competence: 0.2, meaning: 0.1 },
        gives: (c) => (c.tired ? { competence: -0.2, esteem: -0.1 } : { competence: 0.35, meaning: 0.3 }),
        placeId: 'home',
        done: (c) =>
          c.tired
            ? 'She was tired. She put the back on backwards, took it off and put it on again. It has two sides and a back, at least.'
            : 'She built two sides and the back of the shelf. One screw was left over. Apparently that is normal.',
      },
      {
        id: 'watch',
        ink: 'Watch a show.',
        label: 'put something on',
        action: 'watch',
        duration: 60,
        advertises: { leisure: 0.3, rest: 0.2 },
        gives: { leisure: 0.2, rest: 0.15 },
        placeId: 'home',
        done: 'She watched two episodes of a show about people renovating a farmhouse.',
      },
      {
        id: 'aylin',
        ink: 'Ask Aylin to help on Saturday.',
        label: 'ask Aylin to help',
        action: 'reply',
        duration: 5,
        advertises: { belonging: 0.1 },
        gives: { belonging: 0.2 },
        placeId: 'phone',
        done: 'Aylin replied, “I’ll help only if there’s cake.” There was still cake.',
      },
    ],
    after: (s, chosen) => {
      if (chosen === 'build') s.flags.shelf = (s.flags.shelf ?? 0) + 1;
    },
  },
  bed(4),
];

// ---------- Friday ----------

/** Friday afternoon: her board or Ece's handover. */
const handover: Moment = {
  id: 'handover-5',
  day: 5,
  at: at(15, 20),
  place: 'depot',
  scene: wording(
    'Ece has the handover sheet for the loading floor. Dilan’s delivery board is still red.',
    'Ece brings the lists for the next shift. Each list should match the boxes at that driver’s bay. Dilan still has late deliveries to sort out.',
  ),
  pull: { to: 'board', line: 'Have a coffee. Do your own board first.' },
  options: [
    {
      id: 'handover',
      ink: wording('Check the handover with Ece.', 'Ask Ece to check the boxes with you.'),
      label: 'Check the handover with Ece',
      action: 'handover-ece',
      duration: 20,
      effort: 0.28,
      advertises: { autonomy: 0.15 },
      gives: { competence: 0.2, belonging: 0.15 },
      followedBy: [{ duration: 50, effort: 0.35 }],
      done: wording(
        'Together they found a parcel on the wrong sheet. Dilan’s late deliveries still needed routing.',
        'Ece read out the numbers on the boxes. Dilan checked the lists. Together they found a parcel on the wrong driver’s list. Dilan’s own deliveries were still late.',
      ),
    },
    {
      id: 'board',
      ink: 'Finish your own board with a coffee.',
      label: 'Finish your own board with a coffee',
      action: 'coffee',
      duration: 15,
      effort: 0.12,
      advertises: { rest: 0.3, competence: 0.2 },
      gives: { rest: 0.3, competence: 0.2 },
      done: 'Dilan worked on her own board with a coffee. Ece took the unchecked sheet to the floor.',
    },
  ],
  after: (s, id) => {
    if (id === 'board') s.flags.coffee = s.day;
  },
};

const friday: Moment[] = [
  {
    ...ownMorning(5),
    alone: undefined,
    // The second alarm card of the week, and there is no alarm: the other voice has been here already.
    scene: (c) =>
      `It is 06:40 on Friday, and nothing rings. She woke before the alarm and switched it off. ${
        completed(c, 'alarm-1:up')
          ? is016Text(c)
            ? 'On Monday she got up when the alarm rang.'
            : 'On Monday you spoke first. Today you are second.'
          : 'On Monday she stayed in bed, and she has not forgotten how easy it was.'
      }`,
    pull: {
      to: 'snooze',
      line: (c) =>
        is016Text(c)
          ? 'You turned it off. Stay in bed another five minutes.'
          : completed(c, 'alarm-1:up')
            ? 'I switched it off. You got up on Monday, and look what the week did with it.'
            : 'I switched it off. Monday went all right without it.',
      borrow: wording(
        'You said rest matters. So I switched the alarm off.',
        'You woke up early. You can spare five minutes.',
      ),
    },
    options: [
      {
        ...getUp,
        ink: 'Get up anyway. There is nothing to wait for.',
        done: 'She got up in the quiet. She was dressed before the alarm would have finished.',
      },
      {
        ...snooze,
        ink: 'Stay in bed. Nothing is ringing.',
        label: 'stay in bed',
        done: 'Nothing rang. She slept until the sun reached the shelf.',
      },
    ],
  },
  {
    id: 'gym-5',
    day: 5,
    at: at(7, 15),
    place: 'phone',
    scene: wording(
      'An email from the gym says, “We miss you! Your membership renews Friday.” It is Friday. Her thumb is already on “Keep”.',
      'An email from the gym says, “We miss you!” Unless Dilan cancels, her membership renews at nine this morning.',
    ),
    pull: {
      to: 'keep',
      line: 'Keep the gym membership. You’ll go regularly next week.',
      borrow: wording(
        'You said to be kind to yourself. Keep the gym membership.',
        'Be kind to yourself. Keep the gym membership.',
      ),
    },
    options: [
      {
        id: 'cancel',
        ink: 'Cancel the gym membership.',
        label: 'cancel the gym',
        action: 'cancel',
        duration: 5,
        advertises: { esteem: -0.05 },
        gives: { autonomy: 0.25, esteem: 0.1 },
        placeId: 'phone',
        done: 'Three screens asked, “Are you sure?” She was sure.',
      },
      {
        id: 'go',
        ink: wording('Go tonight, after work.', 'Keep it. Plan to go tonight.'),
        label: 'go to the gym tonight',
        action: 'plan-gym',
        duration: 2,
        advertises: { competence: 0.1 },
        gives: { competence: 0.05 },
        placeId: 'phone',
        done: 'She put the gym bag by the door, where she would trip on it.',
      },
      {
        id: 'keep',
        ink: wording('Leave it for now.', 'Let it renew.'),
        label: 'leave it for now',
        action: 'scroll',
        duration: 10,
        advertises: { leisure: 0.15 },
        gives: {},
        placeId: 'phone',
        done: 'She archived the email. The gym membership will renew at nine without her.',
      },
    ],
    after: (s, chosen) => {
      s.flags.gym = chosen === 'go';
    },
  },
  {
    id: 'lunch-5',
    day: 5,
    at: at(12, 40),
    place: 'canteen',
    scene:
      'Murat calls across the room: “We’re going bowling tonight. Everyone on this floor is coming. Dilan, you’re coming.”',
    pull: { to: 'bowl', line: 'Go bowling. Be someone who joins in.' },
    options: [
      {
        id: 'bowl',
        ink: 'Say yes.',
        label: 'go bowling tonight',
        action: 'plan-bowl',
        duration: 25,
        advertises: { belonging: 0.25, ...lunchFood },
        gives: { belonging: 0.25, ...lunchFood },
        followedBy: [{ label: 'bowling', duration: 150, effort: 0.25 }],
        placeId: 'canteen',
        done: '“I’ll come, then.” Ece cheered. Murat said lane six was his.',
      },
      {
        id: 'busy',
        ink: 'Say you’re busy.',
        label: 'say she’s busy',
        action: 'eat-desk',
        duration: 20,
        advertises: { rest: 0.1, ...lunchFood },
        gives: { rest: 0.1, ...lunchFood },
        placeId: 'depot',
        done: '“I’m busy.” Murat said she was always busy, and meant it kindly.',
      },
    ],
    after: (s, chosen) => {
      s.flags.bowling = chosen === 'bowl';
    },
  },
  handover,
  bus(5, { when: (c) => !c.flags.bowling }),
  {
    id: 'bowl-5',
    day: 5,
    at: at(19, 30),
    place: 'bowling',
    when: (c) => c.flags.bowling === true,
    scene: wording(
      'They are on lane six. Ece bowls like she drives. Murat keeps score in pen. Dilan’s phone is in her pocket, with Mum’s number on it.',
      'On lane six, Ece sends the ball straight into the gutter. Murat keeps score in pen. Dilan still owes Mum her Friday call.',
    ),
    pull: {
      to: 'stay',
      line: 'Stay for another game. Call her from bed.',
      borrow: wording('You said to have fun for once. Stay.', 'Stay. Have some fun for once.'),
    },
    options: [
      {
        ...callMum,
        ink: 'Call Mum from the car park.',
        placeId: 'phone',
        done: 'She called from the car park, under a buzzing light. Mum wanted to know who won.',
      },
      {
        id: 'stay',
        ink: 'Play another game.',
        label: 'stay for another game',
        action: 'bowl',
        duration: 60,
        effort: 0.2,
        advertises: { belonging: 0.25, leisure: 0.2 },
        gives: { belonging: 0.3, leisure: 0.25 },
        tags: T,
        norms: [{ normId: 'kindness-to-parents', relation: 'violates' }],
        placeId: 'bowling',
        done: 'She played another game. She got a strike and Ece screamed.',
      },
    ],
    after: (s, chosen) => {
      if (chosen === 'call') s.flags.calls = (s.flags.calls ?? 0) + 1;
    },
  },
  {
    id: 'gymgo-5',
    day: 5,
    at: at(19, 0),
    place: 'home',
    when: (c) => c.flags.gym === true && !c.flags.bowling,
    scene: 'Her gym bag is by the door. She trips on it, as planned.',
    pull: { to: 'skip', line: 'You’re exhausted. The bag will still be there tomorrow.' },
    options: [
      {
        id: 'gym',
        ink: 'Go to the gym. Even twenty minutes counts.',
        label: 'go to the gym',
        action: 'gym',
        duration: 50,
        effort: 0.55,
        advertises: { competence: 0.1, esteem: 0.1 },
        gives: (c) => (c.tired ? { competence: -0.15, esteem: -0.1 } : { competence: 0.25, esteem: 0.2 }),
        placeId: 'gym',
        done: 'She spent twenty minutes on the rowing machine. The receptionist said “welcome back” like she meant it.',
      },
      {
        id: 'skip',
        ink: 'Skip it.',
        label: 'skip the gym',
        action: 'watch',
        duration: 50,
        advertises: { rest: 0.3, leisure: 0.2 },
        gives: { rest: 0.25, leisure: 0.1 },
        placeId: 'home',
        done: 'She sat on the sofa. The gym bag was at her feet, reminding her she had planned to go.',
      },
    ],
  },
  {
    id: 'shelf-5',
    day: 5,
    at: at(20, 30),
    place: 'home',
    when: (c) => !c.flags.bowling && (c.flags.shelf ?? 0) >= 1,
    scene: 'The shelf has two sides and a back. She can still see the unfinished parts.',
    pull: { to: 'later', line: 'It’s Friday. Saturday is for shelves.' },
    options: [
      {
        id: 'build',
        ink: 'Finish it.',
        label: 'finish the shelf',
        action: 'shelf',
        duration: 50,
        effort: 0.3,
        focus: 0.5,
        advertises: { competence: 0.2, meaning: 0.1 },
        gives: { competence: 0.4, meaning: 0.35 },
        placeId: 'home',
        done: wording(
          'She finished the shelf. She put one book on it, and the beach photo face down beside the book.',
          'She finished the shelf. She put one book on it and laid her phone beside it, the beach photo face down.',
        ),
      },
      {
        id: 'later',
        ink: 'Leave the shelf until Saturday.',
        label: 'leave it till Saturday',
        action: 'watch',
        duration: 50,
        advertises: { leisure: 0.3, rest: 0.2 },
        gives: { leisure: 0.2, rest: 0.15 },
        placeId: 'home',
        done: 'She left the shelf until Saturday. The screws could wait.',
      },
    ],
    after: (s, chosen) => {
      if (chosen === 'build') s.flags.shelf = (s.flags.shelf ?? 0) + 1;
    },
  },
];

// ---------- Saturday ----------

const saturday: Moment[] = [
  {
    id: 'voice-6',
    day: 6,
    at: at(10, 0),
    window: 8,
    place: 'home',
    scene: (c) =>
      `It is ten o’clock on Saturday. She records a voice note for Mum and listens to it. “${c.note}”`,
    pull: { to: 'delete', line: 'Delete it. You sound like you’re talking nonsense.' },
    options: [
      {
        id: 'send',
        ink: 'Send it.',
        label: 'send it',
        action: 'send',
        duration: 2,
        advertises: { belonging: 0.1 },
        gives: { belonging: 0.4, meaning: 0.3 },
        norms: [{ normId: 'kindness-to-parents', relation: 'fulfills' }],
        placeId: 'phone',
        done: 'She sent it before she could listen a third time.',
      },
      {
        id: 'delete',
        ink: 'Delete it.',
        label: 'delete it',
        action: 'delete',
        duration: 2,
        advertises: { safety: 0.15 },
        gives: {},
        tags: T,
        norms: [{ normId: 'kindness-to-parents', relation: 'violates' }],
        placeId: 'phone',
        done: 'She deleted it. Then she sat with the phone for a while.',
      },
      {
        ...callMum,
        ink: 'Just call her.',
        done: wording(
          'She called instead. Mum said, “I was just thinking of you,” which she always says, and which is always true.',
          'She called instead. “I was just thinking of you,” Mum said. “I love you,” Dilan said. “That was all. You can go back to what you were doing.”',
        ),
      },
    ],
    after: (s, chosen) => {
      s.flags.sent = chosen;
    },
  },
];

export const MOMENTS: Moment[] = [
  ...monday,
  ...tuesday,
  ...wednesday,
  ...thursday,
  ...friday,
  ...saturday,
  ...WEEK_TWO,
  ...WEEK_THREE,
];
/** The last day of week one. Week two (edition 0.4.0) runs days 8-13; day 7 is an offstage Sunday. */
export const LAST_DAY = 6;
export const WEEK_TWO_LAST_DAY = 13;
export const STORY_LAST_DAY = 20;

export const momentById = (id: string): Moment => {
  const m = [...MOMENTS, ...CAST_MOMENTS].find((x) => x.id === id);
  if (!m) throw new Error(`no moment ${id}`);
  return m;
};
export const momentsOf = (day: number): Moment[] =>
  [...CAST_MOMENTS, ...MOMENTS].filter((m) => m.day === day);
