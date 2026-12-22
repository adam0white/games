/** The third and last week: five workdays and Saturday, using actual carried choices and HF acts.
 * Time and effort compete; no cash ledger, invented private facts, extra maintained person or fourth week.
 * Completion hooks run only after a completed HF act. Source passports remain on their separate finite rules.
 */

import { dayStart, LABEL } from './dilan-content.ts';
import { is016Text, wording } from './edition.ts';
import { completedChoices } from './facts.ts';
import { requestPromise } from './hf4-agenda.ts';
import { readDilan } from './hf4-read.ts';
import type { Ctx, GameState, Moment, Opt } from './types.ts';
import { eceClosed, saidNothing, shelfStands } from './week2.ts';

// At 2 the frame stands, but the flat picture shows the first horizontal shelves at 3.
const canClearShelf = (c: Ctx) => (is016Text(c) ? (c.flags.shelf ?? 0) >= 3 : shelfStands(c));
const at = (h: number, m = 0) => h * 60 + m;
const f = (s: GameState) => (s.flags.w3 ??= {});
const opt = (
  id: string,
  ink: string,
  action: string,
  duration: number,
  done: Opt['done'],
  extra: Partial<Opt> = {},
): Opt => ({
  id,
  ink,
  label: ink.replace(/[.!]$/, ''),
  action,
  duration,
  effort: 0.12,
  advertises: { autonomy: 0.15 },
  done,
  ...extra,
});
const rest = opt(
  'leave',
  'Leave on time.',
  'home',
  5,
  'She left on time. The remaining work stayed at the depot.',
  { gives: { rest: 0.25, autonomy: 0.2 } },
);
const ALARM_SCENE = 'The alarm rings. Her bag is by the door. Her feet are still under the duvet.';
const ALARM_SCENES = [
  ALARM_SCENE,
  'The alarm rings. Dilan reaches past the glass of water for her phone.',
  'The room is still dark when the alarm sounds. Dilan pulls the duvet up to her shoulders.',
  'The alarm lights up the phone on the floor. Dilan turns towards the sound.',
  'Dilan has not found the edge of the duvet yet. The alarm is ringing beside her bed.',
];
const daily = (original: Words, ...lines: [Words, Words, Words, Words, Words]) =>
  wording(original, (c) => {
    const line = lines[c.weekday - 1] ?? lines[0];
    return typeof line === 'function' ? line(c) : line;
  });
type Words = Opt['done'];

export function thirdEvening(s: GameState): string {
  const w = s.flags.w3;
  switch (s.day) {
    case 15:
      return w?.floor === 'demonstrate'
        ? 'I went down to the bay with Ece. We counted three boxes.'
        : 'I told him six. I had to watch him back the van out again.';
    case 16:
      return w?.photos === 'photos'
        ? 'Mum held the photos up to the camera for an hour. My arm ached watching her.'
        : 'I spent the hour on the shelf. Mum put the photos away.';
    case 17:
      return w?.route === 'family'
        ? 'I got there before six. Aylin gave me the blunt knife.'
        : 'At six I was still out on the route. Aylin had to do without me.';
    case 18:
      return w?.complaint === 'call'
        ? 'I shouted the number. He stopped with one wheel over the line.'
        : 'I changed the list and let the driver go. He still had the box.';
    default:
      return w?.close === 'help'
        ? 'I stayed to close with Ece. Aylin had already made the tea.'
        : 'I went to Aylin’s. Ece locked up.';
  }
}

function routine(day: number, kind: 'alarm' | 'bus' | 'bed'): Moment {
  if (kind === 'alarm')
    return {
      id: `alarm-${day}`,
      day,
      at: at(6, 40),
      place: 'bed',
      scene: (c) => ALARM_SCENES[c.weekday - 1] ?? ALARM_SCENE,
      pull: {
        to: 'snooze',
        line: daily(
          'Five more minutes. The bag is ready.',
          'You packed last night. Take another five minutes.',
          'Leave the glass there. Shut your eyes.',
          'It’s still dark. Wait for the next alarm.',
          'You can reach the phone from here. Turn it off.',
          'One more lie-in. It’s Friday.',
        ),
      },
      options: [
        opt(
          'up',
          'Put your feet on the floor.',
          'get-up',
          15,
          daily(
            'She got up and took her bag.',
            'She got up. Her bag was packed. She had time for tea.',
            'Dilan stood up and drank the water in one go.',
            'She got up and opened the curtains. The street lights were still on.',
            'She got up and picked the phone off the floor.',
            'Dilan got up and stripped the bed for the wash.',
          ),
          {
            ink: daily(
              'Put your feet on the floor.',
              'Get up and make tea.',
              'Get up and drink the water.',
              'Get up and open the curtains.',
              'Get up to silence the phone.',
              'Get up and strip the bed.',
            ),
            norms: [{ normId: 'punctuality', relation: 'fulfills' }],
            phrase: { id: 'feet', kind: 'redirect', text: 'Put your feet on the floor' },
            placeId: 'bed',
          },
        ),
        opt(
          'snooze',
          'Sleep a little longer.',
          'snooze',
          30,
          daily(
            'She woke to a second alarm.',
            'She slept until the second alarm. She took her bag and ran.',
            'She woke up again at seven. The water was still there.',
            'By the time she woke up again it was light.',
            'She turned off the alarm and slept for another half hour.',
            'When the alarm rang again she kicked off the duvet.',
          ),
          {
            ink: daily(
              'Sleep a little longer.',
              'Stay under the duvet.',
              'Put the phone down and sleep.',
              'Sleep till it gets light.',
              'Turn over and sleep.',
              'Have a lie-in.',
            ),
            tags: ['temptation'],
            norms: [{ normId: 'punctuality', relation: 'violates' }],
            advertises: { sleep: 0.3, rest: 0.25 },
            placeId: 'bed',
          },
        ),
      ],
      after: (s, id) => {
        s.flags.late = id === 'snooze';
      },
    };
  if (kind === 'bus')
    return {
      id: `bus-${day}`,
      day,
      at: at(18, 15),
      place: 'bus',
      scene: daily(
        (c) =>
          c.day === 17 && c.flags.w3?.route === 'route'
            ? 'The extra route is over. Aylin’s requested arrival time has passed.'
            : ([
                'Ece has sent a sketch of the loading bays. The bus window rattles.',
                'Mum has sent a photograph of three almost identical envelopes. The bus is nearly home.',
                'Aylin has sent a photograph of the laid table. The bus is quiet.',
                'A delivery van passes the bus. Dilan recognizes the parcel number on the rear window.',
                c.flags.w3?.close === 'leave' &&
                typeof c.flags.w3.closeAt === 'number' &&
                c.flags.w3.closeAt <= dayStart(19) + at(17, 20)
                  ? 'She caught the early bus. The depot is behind her.'
                  : c.flags.w3?.close === 'help'
                    ? 'She has missed the early bus and her evening with Aylin.'
                    : 'The early bus has gone. The depot is behind her.',
              ][c.weekday - 1] ?? 'The bus is nearly home.'),
        'On the bus Dilan opens Ece’s sketch of the loading bays. She’s promised Mum a call every evening this week.',
        'Mum texts a photo of three envelopes on her kitchen table. Dilan’s bus is nearly home.',
        (c) =>
          c.flags.w3?.route === 'family'
            ? 'Aylin takes a photograph of the table. Dilan’s phone buzzes. “Why send it to me? I’m right here.”'
            : 'On the bus to Aylin’s, Dilan gets a photo of the salad. Someone else made it.',
        'A depot van overtakes the bus. Dilan recognises the driver who loaded the extra parcel.',
        (c) =>
          c.flags.w3?.close === 'help'
            ? 'Dilan is on the bus home. She stayed too late to see Aylin.'
            : c.flags.w3?.close === 'leave' && Number(c.flags.w3.closeAt) <= dayStart(19) + at(17, 20)
              ? 'Dilan caught the early bus to Aylin’s. She’ll be there in time for tea.'
              : 'The early bus has gone. This one still gets Dilan to Aylin’s in time for tea.',
      ),
      pull: {
        to: 'scroll',
        line: daily(
          'Look at something else for a minute.',
          'You’ve seen enough vans. Watch a video.',
          'Those envelopes can wait. See what else came in.',
          'Look through the photos. You can ring Mum later.',
          'Find something funny to watch on the way.',
          'It’s Friday. Have a few minutes to yourself.',
        ),
      },
      options: [
        opt(
          'call',
          'Call Mum.',
          'call-mum',
          10,
          daily(
            (c) =>
              [
                'Mum asked how the work with Ece had gone. Dilan told her what happened.',
                'Mum explained which photographs were in each envelope.',
                'Mum asked when Dilan would arrive. Dilan told her where she was.',
                'Mum listened while Dilan described the duplicate collection.',
                'Mum asked about the evening. Dilan told her what she had chosen.',
              ][c.weekday - 1] ?? 'She and Mum talked.',
            (c) =>
              c.flags.w3?.floor === 'demonstrate'
                ? '“Ece caught it,” Dilan told Mum. “We opened the van to make sure.”'
                : '“I sent a full van to the empty bay,” Dilan told Mum. “It had to go all the way round.”',
            '“Don’t laugh,” Mum said. “I wrote ‘beach’ on all three.”',
            (c) =>
              c.flags.w3?.route === 'family'
                ? '“I’m in Aylin’s kitchen,” Dilan said. “That’s her running the tap.”'
                : '“I took another route, Mum. I’m still on my way to Aylin’s.”',
            (c) =>
              c.flags.w3?.complaint === 'call'
                ? '“I shouted so loud he heard me over the engine,” Dilan told Mum.'
                : '“I fixed the list,” Dilan told Mum. “He’s still got the parcel, though.”',
            (c) =>
              c.flags.w3?.close === 'help'
                ? '“I stayed to lock up with Ece,” she told Mum. “I had to cancel tea.”'
                : '“I left Ece to lock up,” she told Mum. “I’m nearly at Aylin’s.”',
          ),
          {
            ink: daily(
              'Call Mum.',
              'Ring Mum about the van.',
              'Ask Mum what’s in the envelopes.',
              'Tell Mum where you are.',
              'Tell Mum about the driver.',
              'Ring Mum about tonight.',
            ),
            keeps: ['mum'],
            gives: { belonging: 0.25 },
            phrase: { id: 'mum', kind: 'redirect', text: 'Make time for the call' },
          },
        ),
        opt(
          'scroll',
          'Look at your phone.',
          'scroll',
          15,
          daily(
            'She looked up after her stop.',
            'She watched videos until the driver called out the next stop. Hers had gone by.',
            'She read the other messages. She had to walk back one stop.',
            (c) =>
              c.flags.w3?.route === 'family'
                ? 'She scrolled back through Aylin’s photos until Aylin tapped her on the shoulder.'
                : 'She went through the family photos and missed the stop for Aylin’s.',
            'She watched a man dance with a mop and missed her stop.',
            (c) =>
              c.flags.w3?.close === 'help'
                ? 'She missed her stop and walked home past the closed shops.'
                : 'She missed her stop. Aylin talked her back to the flat over the phone.',
          ),
          {
            ink: daily(
              'Look at your phone.',
              'Watch videos instead.',
              'Read your other messages.',
              'Look through the family photos.',
              'Watch a funny video.',
              'Scroll for a few minutes.',
            ),
            tags: ['temptation'],
            norms: [{ normId: 'kindness-to-parents', relation: 'violates' }],
            advertises: { leisure: 0.2 },
            placeId: 'phone',
          },
        ),
      ],
    };
  return {
    id: `bed-${day}`,
    day,
    at: at(22),
    place: 'bed',
    scene: daily(
      (c) =>
        c.day === 18
          ? 'She thinks of the duplicate collection while she takes her shoes off.'
          : ([
              'The sketch of the loading bays is beside her notebook.',
              'The photograph envelopes are by the chair. The notebook is open.',
              'Aylin’s message is still on her screen. The notebook is under her phone.',
              'The duplicate collection is still on her mind.',
              'She puts Monday’s clothes on the chair. Tomorrow is Saturday.',
            ][c.weekday - 1] ?? 'The notebook is open on the bed.'),
      'Ece’s sketch is open on Dilan’s phone beside the notebook.',
      (c) =>
        c.flags.w3?.photos === 'photos'
          ? 'Mum has sent the beach photo. Aylin has her eyes shut against the sun.'
          : 'Mum’s photo of the envelopes is still on the screen. Dilan opens her notebook.',
      (c) =>
        c.flags.w3?.route === 'family'
          ? 'At home Dilan finds a sprig of parsley in her sleeve.'
          : 'Aylin’s picture of the salad is still on Dilan’s phone.',
      'Dilan remembers the sound of the van starting. She has a pen in her hand.',
      (c) =>
        c.flags.w3?.close === 'help'
          ? 'Aylin has sent two words. “Next Friday?”'
          : 'Dilan gets home from Aylin’s. There’s a tea stain on her cuff.',
    ),
    pull: {
      to: 'sleep',
      line: daily(
        'Go to sleep. It was a long day.',
        'Leave the sketch on the phone. Get some sleep.',
        'You can look at the pictures tomorrow. Sleep.',
        'You’ve been out all evening. Go to bed.',
        'Put the pen down. The depot’s shut.',
        'No alarm tomorrow. Turn the light out.',
      ),
    },
    options: [
      opt(
        'write',
        'Write down what happened.',
        'write',
        10,
        daily(
          'She wrote down what she did, including the part she would rather leave out.',
          (c) =>
            c.flags.w3?.floor === 'demonstrate'
              ? 'She wrote, “Ece checked both numbers. I’d only looked at the screen.”'
              : 'She wrote, “I could see the sign too. I still said six.”',
          (c) =>
            c.flags.w3?.photos === 'photos'
              ? 'She wrote, “Aylin’s hand on my arm. I can see the whole of her now.”'
              : 'She wrote, “I spent the hour on the shelf. We didn’t sort a single photo.”',
          (c) =>
            c.flags.w3?.route === 'family'
              ? 'She wrote, “I got there before six. Aylin sent me a picture of a table I was standing next to.”'
              : 'She wrote, “I took the money. Someone else made the salad.”',
          (c) =>
            c.flags.w3?.complaint === 'call'
              ? 'She wrote, “Everyone turned round. For a second I wished I’d kept quiet. Then he stopped.”'
              : 'She wrote, “I had his number. I let him drive off with the box.”',
          (c) =>
            c.flags.w3?.close === 'help'
              ? 'She wrote, “I stayed. I had to ring Aylin with my coat already on.”'
              : 'She wrote, “I went to tea. I checked my phone under the table.”',
        ),
        {
          ink: daily(
            'Write down what happened.',
            'Write about the bay numbers.',
            'Write about the photos.',
            'Write about dinner.',
            'Write about the van.',
            'Write about closing.',
          ),
          gives: { meaning: 0.2 },
        },
      ),
      opt(
        'sleep',
        'Go to sleep.',
        'sleep',
        5,
        daily(
          'She closed the notebook and switched off the light.',
          'She put the phone on top of the notebook and fell asleep.',
          'She shut the notebook on a blank page and turned out the light.',
          'She was asleep before the next message from Aylin.',
          'She put the cap on the pen and went to sleep.',
          'She switched off the light. For once she left the alarm unset.',
        ),
        {
          ink: daily(
            'Go to sleep.',
            'Put the phone down and sleep.',
            'Close the notebook and sleep.',
            'Go straight to bed.',
            'Put the pen away and sleep.',
            'Turn out the light and sleep.',
          ),
        },
      ),
    ],
    after: (s, id) => {
      if (id === 'write') {
        s.flags.wrote = (s.flags.wrote ?? 0) + 1;
        s.flags.wroteTonight = true;
      }
    },
  };
}
const central: Moment[] = [
  {
    id: 'floor-15',
    day: 15,
    at: at(14),
    place: 'depot',
    scene: (c) =>
      is016Text(c)
        ? 'A van comes back with parcels still inside. The board says bay six. Ece points to the sign over bay six. “Empty vans only.” The lock is on bay two.'
        : `${c.flags.w2?.practised === true ? 'Ece points to the route she practised last week.' : 'Ece stops at a route she has not practised.'} Read off the board alone, the instruction would send a van to the wrong bay.`,
    pull: {
      to: 'repeat',
      line: wording('The instruction worked last week. Say it again.', 'The board says six. Tell him six.'),
    },
    options: [
      opt(
        'demonstrate',
        'Check the loading bay together.',
        'floor-ece',
        35,
        wording(
          'They checked the sheet against the actual van. Ece crossed out the old bay number.',
          'They opened the van. Three boxes. Ece changed six to two on the board and on the driver’s sheet.',
        ),
        {
          effort: 0.3,
          gives: { competence: 0.3 },
          phrase: { id: 'floor-check', kind: 'redirect', text: 'Check what is actually there' },
        },
      ),
      opt(
        'repeat',
        'Repeat the board instruction.',
        'repeat-board',
        5,
        wording(
          'The van reached the wrong bay. The sheet had been right about the parcel, not the bay.',
          'Dilan sent him to bay six. He had to reverse out and drive round to bay two to lock up.',
        ),
        {
          tags: ['temptation'],
          advertises: { competence: 0.1 },
          norms: [{ normId: 'help-neighbor', relation: 'violates' }],
        },
      ),
    ],
    after: (s, id) => {
      f(s).floor = id;
    },
  },
  {
    id: 'photos-16',
    day: 16,
    at: at(18, 40),
    place: 'home',
    scene: (c) =>
      is016Text(c)
        ? `Mum texts, “Can we sort photos by video for an hour?” She’s found the whole beach photo. Aylin’s hand is on Dilan’s arm. ${(c.flags.shelf ?? 0) >= 2 ? 'The shelf frame is up.' : 'The shelf still needs work.'}`
        : `${shelfStands(c) ? 'The shelf is standing.' : 'The shelf still needs work.'} Mum asks for an hour sorting photographs. One envelope contains the old beach photograph.`,
    pull: {
      to: 'shelf',
      line: wording('Do the shelf first. You have been meaning to.', (c) =>
        canClearShelf(c) ? 'Clear a space for the albums first.' : 'Fit a shelf for the albums first.',
      ),
    },
    options: (c) => [
      opt(
        'photos',
        'Sort the photographs with Mum.',
        'call-mum',
        60,
        wording(
          'They sorted the photographs together. Mum asked before putting the beach photograph in an album.',
          'Mum held each photo up to the camera. They filled an album in an hour. “Go back one,” Dilan said. “The one of us three.”',
        ),
        { keeps: ['mum'], gives: { belonging: 0.3 } },
      ),
      opt(
        'shelf',
        canClearShelf(c) ? 'Make room on the shelf.' : 'Work on the shelf.',
        'shelf',
        60,
        (x) =>
          canClearShelf(x)
            ? is016Text(x)
              ? 'Dilan cleared a shelf for Mum’s albums. An hour later the envelopes were still shut at Mum’s.'
              : 'She cleared a shelf for the albums. She had not sorted them with Mum.'
            : 'She fitted a support. Mum’s envelopes stayed closed.',
        { effort: 0.35, gives: { competence: 0.25 } },
      ),
    ],
    after: (s, id) => {
      f(s).photos = id;
      if (id === 'shelf') s.flags.shelf = (s.flags.shelf ?? 0) + 1;
    },
  },
  {
    id: 'arrival-17',
    day: 17,
    at: at(12, 40),
    place: 'yard',
    scene: wording(
      'Aylin asks for help at six, before the family meal. “Can you come before we eat this time?”',
      'Aylin rings about tonight’s dinner. “Can you get here by six? I need a hand in the kitchen.”',
    ),
    pull: { to: 'unsure', line: 'Do not give a time you might miss.' },
    options: [
      opt(
        'promise',
        'Promise to help at six.',
        'reply-aylin',
        5,
        wording(
          '“Six,” she told Aylin. That was a promise about arriving, not about eating later.',
          '“I’ll be there by six,” Dilan said. “Leave the salad to me.”',
        ),
        { gives: { belonging: 0.2 } },
      ),
      opt(
        'unsure',
        'Say you cannot promise six.',
        'reply-aylin',
        5,
        '“I can’t promise six.” Aylin said she would ask someone else.',
      ),
    ],
    after: (s, id) => {
      f(s).arrival = id;
      if (id === 'promise')
        requestPromise(s.hf, {
          kind: 'promise',
          toId: 'aylin',
          label: LABEL.six,
          actions: ['help-aylin'],
          from: dayStart(17) + at(17, 50),
          until: dayStart(17) + at(18, 10),
          importance: 0.6,
        });
    },
  },
  {
    id: 'route-17',
    day: 17,
    at: at(16, 50),
    place: 'depot',
    scene: 'Murat offers a paid extra route. It takes ninety minutes. Aylin needs help at six.',
    pull: { to: 'route', line: 'Take the paid work. You can still eat with them later.' },
    options: [
      opt(
        'route',
        'Take the extra route.',
        'extra-route',
        90,
        wording(
          'She finished the paid route after six. Eating with Aylin later would not keep an arrival promise.',
          (c) =>
            c.flags.w3?.arrival === 'promise'
              ? 'At six Dilan was still delivering parcels. She’d promised to be in Aylin’s kitchen by then.'
              : 'At six Dilan was still delivering parcels. Aylin had found someone else to help.',
        ),
        { effort: 0.65, gives: { competence: 0.2 }, followedBy: [{ duration: 25, effort: 0.15 }] },
      ),
      opt(
        'family',
        'Leave for Aylin’s.',
        'help-aylin',
        65,
        'She reached Aylin’s before six and helped prepare the meal.',
        { keeps: [LABEL.six], effort: 0.2, gives: { belonging: 0.3 } },
      ),
    ],
    after: (s, id) => {
      f(s).route = id;
    },
  },
  {
    id: 'complaint-18',
    day: 18,
    at: at(14, 10),
    place: 'depot',
    scene: (c) =>
      is016Text(c)
        ? 'Ece is running the board on her own. The same parcel is on two drivers’ lists. It belongs on the first van. The second driver has loaded it. Ece hears his engine start.'
        : `${c.flags.ownedMistake ? 'Dilan has already owned an earlier routing mistake.' : 'Dilan still has an earlier routing mistake to explain.'} ${c.flags.w2?.board === 'restore' ? 'The shared board is back in Dilan’s old layout.' : c.flags.w2?.board === 'together' ? 'The shared board has the route names they added together.' : 'The board still uses Ece’s departure times.'} A duplicate collection appears during the solo shift. Ece sees the van starting.`,
    pull: { to: 'quiet', line: 'Fix the sheet quietly. No need for everyone to hear.' },
    options: [
      opt(
        'quiet',
        'Correct the sheet quietly.',
        'repair-sheet',
        25,
        wording(
          'She corrected the sheet. The van had left; recalling it would take another call.',
          'Dilan took the parcel off the second list. The driver had already left with it. She didn’t ring him.',
        ),
        { effort: 0.25, gives: { competence: 0.15 } },
      ),
      opt(
        'call',
        'Call the parcel number across the room.',
        'stop-van',
        5,
        wording(
          'The driver stopped before leaving. Dilan named the duplicate in front of the room.',
          'The second driver heard Dilan and stopped. He carried the parcel over to the first van.',
        ),
        {
          gives: { competence: 0.25 },
          advertises: { competence: 0.15 },
          norms: [{ normId: 'lying', relation: 'fulfills' }],
          phrase: { id: 'stop-van', kind: 'redirect', text: 'Stop the van before fixing the sheet' },
        },
      ),
    ],
    after: (s, id) => {
      f(s).complaint = id;
    },
  },
  {
    id: 'close-19',
    day: 19,
    at: at(17, 10),
    place: 'depot',
    scene: (c) =>
      is016Text(c)
        ? `${eceClosed(c) ? 'Ece says she can close alone. “You can stay if you like.”' : 'Ece asks for another closing practice.'} ${c.flags.w2?.closePromise ? 'Dilan’s promise was for last Friday.' : ''} She and Aylin have set tonight aside for tea.`
        : `${eceClosed(c) ? 'Ece says she can close alone.' : 'Ece asks for another closing practice.'} ${c.flags.w2?.closePromise ? 'Dilan remembers the Friday she promised to help.' : 'Dilan made no earlier closing promise.'} Dilan has planned an evening with Aylin.`,
    pull: { to: 'leave', line: 'Leave on time. You have an evening of your own.' },
    options: [
      opt(
        'help',
        'Stay for closing practice.',
        'close-with-ece',
        70,
        'They closed the depot together. Dilan told Aylin she would miss their evening.',
        { effort: 0.4, gives: { competence: 0.25, belonging: 0.15 } },
      ),
      rest,
      opt(
        'ask',
        'Ask whether Ece wants help.',
        'ask-ece',
        10,
        (c) =>
          eceClosed(c)
            ? '“I can do it,” Ece said. Dilan left the closing to her.'
            : '“I need another practice,” Ece said. Dilan had asked, but had not stayed to do it.',
        {
          ink: wording('Ask whether Ece wants help.', 'Ask if she wants you to stay.'),
          gives: { autonomy: 0.15 },
        },
      ),
    ],
    after: (s, id) => {
      f(s).close = id;
      f(s).closeAt = Math.floor(readDilan(s.hf.run).at / 60_000);
    },
  },
  {
    id: 'voice-20',
    day: 20,
    at: at(10),
    window: 8,
    place: 'home',
    scene: (c) => `She records a note and listens. “${thirdWeekNote(c)}”`,
    pull: { to: 'keep', line: 'Keep it for yourself. You do not have to send every thought.' },
    options: [
      opt('send', 'Send the note to Mum.', 'send', 2, 'She sent the note as it was.', {
        gives: { belonging: 0.2 },
      }),
      opt(
        'revise',
        'Change the advice before sending.',
        'revise-note',
        10,
        wording(
          'She changed the advice about the board: check the loading floor too. Then she sent the revised note.',
          'She added a time and sent the note.',
        ),
        {
          ink: wording('Change the advice before sending.', 'Add a time and send it.'),
          gives: { meaning: 0.2 },
        },
      ),
      opt('keep', 'Keep the note for yourself.', 'keep-note', 2, 'She saved the note without sending it.'),
    ],
    after: (s, id) => {
      s.flags.sent = id;
      f(s).note =
        thirdWeekNote({ version: s.version, chosen: completedChoices(s), facts: s.facts, flags: s.flags }) +
        (id === 'revise'
          ? is016Text(s)
            ? ' I can be there at ten.'
            : ' I changed the advice: check the loading floor as well as the board.'
          : '');
    },
  },
];
export const WEEK_THREE: Moment[] = [
  ...Array.from({ length: 5 }, (_, i) =>
    [
      routine(i + 15, 'alarm'),
      ...central.filter((m) => m.day === i + 15),
      routine(i + 15, 'bus'),
      routine(i + 15, 'bed'),
    ].sort((a, b) => (a.at as number) - (b.at as number)),
  ).flat(),
  ...central.filter((m) => m.day === 20),
];
export function thirdWeekNote(c: Pick<Ctx, 'version' | 'chosen' | 'facts' | 'flags'>): string {
  if (is016Text(c)) {
    if (c.flags.w3?.photos === 'photos')
      return 'Mum, can I come over tomorrow? I want a copy of the beach photo for my room. All three of us this time. I’ll turn the frame sideways.';
    return 'Mum, you asked me for an hour and I spent it on the shelf. Can I come over tomorrow and do the photos with you? I want the whole beach photo this time. With Aylin in it.';
  }
  const lines = ['Mum, it’s me.'];
  const first = c.chosen['voice-6'];
  if (first)
    lines.push(
      first === 'send'
        ? 'In the first week I sent you that note.'
        : first === 'call'
          ? 'In the first week I called instead of sending the note.'
          : 'In the first week I deleted the note.',
    );
  const second = c.flags.w2?.saturday;
  if (second)
    lines.push(
      second === 'offer'
        ? 'Last Saturday I offered Ece another practice.'
        : second === 'answer'
          ? saidNothing(c)
            ? 'Last Saturday I wrote to Ece first.'
            : 'Last Saturday I answered Ece.'
          : saidNothing(c)
            ? 'Last Saturday I heard nothing from Ece, and I did not ask.'
            : 'Last Saturday I left Ece’s message unanswered.',
    );
  if (c.chosen['dinner-3'] === 'truth') lines.push('I told you I wasn’t eating properly.');
  if (c.flags.w2?.practised) lines.push('We practised the board together.');
  if (c.flags.w3?.floor === 'demonstrate') lines.push('This week we checked the loading bay too.');
  else if (c.flags.w3?.floor === 'repeat') lines.push('The same instruction sent the van to the wrong bay.');
  if (c.flags.w3?.photos === 'photos') lines.push('We sorted the photographs.');
  if (c.flags.w3?.route === 'route') lines.push('I took the extra route and missed six.');
  if (c.flags.w3?.close === 'help') lines.push('I stayed to practise closing and missed my evening.');
  return lines.join(' ');
}
export function thirdWeekThreads(s: GameState): string[] {
  if (is016Text(s)) {
    const week = s.flags.w3;
    return [
      week?.floor === 'demonstrate'
        ? 'Ece changed the bay number on the driver’s sheet.'
        : 'The driver had to move the van from bay six to bay two.',
      week?.photos === 'photos'
        ? 'Mum put the whole beach photo in the album.'
        : 'Mum put the envelopes back in the drawer.',
      week?.route === 'family'
        ? 'Dilan helped Aylin before dinner.'
        : 'Dilan was still out on the route when Aylin needed her at six.',
      week?.close === 'help'
        ? 'Ece and Dilan locked up together.'
        : 'Ece sent a picture of the keys on their hook. “All locked up.”',
    ];
  }
  return [
    s.flags.w3?.floor === 'demonstrate'
      ? 'Ece checked the loading bay with Dilan.'
      : 'The board instruction still needed checking against the loading floor.',
    s.flags.w3?.photos === 'photos'
      ? 'Mum’s photographs are sorted.'
      : 'The photographs still need sorting together.',
    s.flags.w3?.route === 'family' ? 'Dilan helped Aylin before the meal.' : 'Dilan did not help before six.',
    s.flags.w3?.close === 'help' ? 'Dilan stayed for closing practice.' : 'Ece’s closing was left to her.',
  ];
}
