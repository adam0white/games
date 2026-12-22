/**
 * Week two asks one thing: can Ece close the depot on Friday without Dilan? Dilan is now what you are to her, a voice
 * somebody else listens to. Nothing here repeats a card of week one, and week one's last page is fact.
 */

import { DAY0 } from './dilan-content.ts';
import { is016Text, wording } from './edition.ts';
import { callFacts, completed, completedChoices } from './facts.ts';
import { releasePromise, requestPromise } from './hf4-agenda.ts';
import { readDilan } from './hf4-read.ts';
import { getUp, ownMorning, snooze } from './mornings.ts';
import type { Ctx, GameState, Moment, Opt } from './types.ts';
import { mumCall } from './week2-promises.ts';

const at = (h: number, m = 0) => h * 60 + m;
const absolute = (day: number, minute: number) => DAY0 + (day - 1) * 1440 + minute;
const w2 = (s: GameState) => (s.flags.w2 ??= {});
const had = (c: Ctx, line: string) => c.weekOne?.threads.includes(line) ?? false;
const ownColumns = (c: Ctx) =>
  had(c, 'Ece has her own columns now. She sends Dilan a photo of them every morning.') ||
  c.chosen['shadow-4'] === 'stay';
export const shelfStands = (c: Ctx) =>
  (c.flags.shelf ?? 0) >= 2 ||
  c.chosen['shelf-4'] === 'aylin' ||
  had(c, 'Aylin came to help with the shelf on Saturday. There was still cake.');
const changedScreen = (c: Ctx) =>
  had(c, 'She changed the lock screen. The beach photo can stay in the album.') ||
  c.weekOne?.sent === 'send' ||
  c.weekOne?.sent === 'call';

function mumOpening(c: Ctx): string {
  const sent = c.weekOne?.sent ?? c.flags.sent;
  if (sent === 'send') return 'Mum’s reply on Saturday lasted eleven minutes.';
  if (sent === 'call') return 'She was still talking to Mum on Saturday when the kettle finished boiling.';
  return 'She rang Mum on Sunday. Mum had been saving things up.';
}

/** Ece is still carrying the wrong depot for Dilan. */
const blamed = (c: Ctx) =>
  !completed(c, 'back-8:tell') &&
  (c.flags.eceBlamed === true || had(c, 'Ece still thinks it was her scanner.'));

type Known = Pick<Ctx, 'facts' | 'flags'>;
/** What Ece can do by Friday without being told. Every entry is something that happened between the two of them. */
const learned = (c: Known) =>
  [
    completed(c, 'back-8:list') || completed(c, 'back-8:ask'),
    completed(c, 'returns-8:let'),
    c.flags.w2?.practised === true,
    completed(c, 'alarm-11:ask'),
    completed(c, 'board-11:leave') || completed(c, 'board-11:together'),
  ].filter(Boolean).length;
export const eceIsReady = (c: Known) => learned(c) >= 3;
/** Corrected in front of everyone often enough, she stops asking. */
export const eceKeepsQuiet = (c: Known) =>
  [completed(c, 'reading-10:public'), completed(c, 'error-10:room'), completed(c, 'board-11:restore')].filter(
    Boolean,
  ).length >= 2;

function bus(
  day: number,
  words: {
    scene: Moment['scene'];
    pull: Moment['pull']['line'];
    call: string;
    scroll: [string, string];
    text: [string, string];
  },
): Moment[] {
  return [
    {
      id: `bus-${day}`,
      day,
      at: at(18, 10),
      place: 'bus',
      scene: words.scene,
      pull: { to: 'scroll', line: words.pull, borrow: 'You said you can say no, even to Mum.' },
      options: [
        {
          id: 'call',
          ink: words.call,
          label: 'call Mum',
          action: 'call-mum',
          // Only the hello. What she does with the call is the next card.
          duration: 3,
          effort: 0.2,
          focus: 0.5,
          advertises: { belonging: 0.15, esteem: -0.15 },
          gives: {},
          norms: [{ normId: 'kindness-to-parents', relation: 'fulfills' }],
          placeId: 'phone',
          done: wording(
            'Mum picked up. Dilan said hello.',
            'Mum answered on the first ring. “I was just looking at your name.”',
          ),
        },
        {
          id: 'scroll',
          ink: words.scroll[0],
          label: 'scroll for a bit',
          action: 'scroll',
          duration: 30,
          advertises: { leisure: 0.3 },
          gives: { leisure: 0.05, meaning: -0.1 },
          tags: ['temptation'],
          norms: [{ normId: 'keep-promise', relation: 'violates' }],
          placeId: 'phone',
          done: words.scroll[1],
        },
        {
          id: 'text',
          ink: words.text[0],
          label: 'text Mum instead',
          action: 'text-mum',
          duration: 3,
          advertises: { belonging: 0.05 },
          gives: { belonging: 0.1 },
          placeId: 'phone',
          done: words.text[1],
        },
      ],
    },
    mumCall(day),
  ];
}

function bed(
  day: number,
  words: {
    scene: Moment['scene'];
    pull: string;
    write: [string, string];
    scroll: [string, Opt['done']];
    sleep: [string, string];
  },
): Moment {
  return {
    id: `bed-${day}`,
    day,
    at: at(21, 30),
    place: 'bed',
    scene: (c) =>
      `${typeof words.scene === 'function' ? words.scene(c) : words.scene}\nShe promised herself the phone would be away by 21:55. Writing or going straight to sleep both leave it aside.`,
    pull: {
      to: 'scroll',
      line: words.pull,
      borrow: 'You said to leave it with someone else. Leave this for tomorrow.',
      strength: 0.45,
    },
    options: [
      {
        id: 'write',
        ink: words.write[0],
        label: 'write the day down',
        action: 'write',
        duration: 15,
        effort: 0.05,
        norms: [{ normId: 'gratitude', relation: 'fulfills' }],
        advertises: { meaning: 0.1 },
        gives: { meaning: 0.25 },
        placeId: 'bed',
        done: words.write[1],
      },
      {
        id: 'scroll',
        ink: words.scroll[0],
        label: 'watch one more video',
        action: 'scroll',
        duration: 150,
        advertises: { leisure: 0.25, rest: 0.1 },
        gives: { leisure: 0.05 },
        placeId: 'phone',
        done: words.scroll[1],
      },
      {
        id: 'sleep',
        ink: words.sleep[0],
        label: 'put the phone away',
        action: 'lights-out',
        duration: 5,
        advertises: { rest: 0.1 },
        gives: (c) => (c.tired ? { rest: 0.2, autonomy: 0.15 } : { rest: 0.1 }),
        placeId: 'bed',
        done: words.sleep[1],
      },
    ],
    after: (s, chosen) => {
      if (chosen === 'write') {
        s.flags.wrote = (s.flags.wrote ?? 0) + 1;
        s.flags.wroteTonight = true;
      }
    },
  };
}

// Only completed reading discloses these two terms.
const renewalSummary =
  'The renewal is for one year. The signed copy is due back Friday at 17:00. Other terms are not shown here. The consequences are unknown.';

const signLetter: Opt = {
  id: 'sign',
  ink: 'Sign it and return it to the building office.',
  label: 'sign the letter',
  action: 'sign-letter',
  duration: 5,
  advertises: { autonomy: 0.15 },
  gives: { autonomy: 0.1 },
  done: 'She signed it and dropped the signed copy in the building office’s letter slot.',
};
const putLetter: Opt = {
  id: 'bowl',
  ink: 'Put it under the fruit bowl.',
  label: 'put the letter away',
  action: 'put-letter',
  duration: 2,
  advertises: { rest: 0.1 },
  gives: { autonomy: 0.05 },
  done: 'She put the letter under the fruit bowl. One corner still showed.',
};
/** Ece comes back changed by what Dilan did about the wrong depot, and Murat gives her Friday. */
const back: Moment = {
  id: 'back-8',
  day: 8,
  at: (c) => (c.flags.late ? at(8, 25) : at(8, 5)),
  place: 'depot',
  scene: (c) =>
    // The week’s question comes first, where a phone shows it without “More”.
    [
      c.flags.late ? 'It is 08:25. Ece was here at seven.' : 'It is 08:05.',
      is016Text(c)
        ? 'Murat hands Ece the keys. “Friday, you close the depot. Alone.” “Can Dilan stay?” “Yes. You check the parcels and set the alarm.”'
        : 'Murat puts his keys in front of Ece. “Friday, you close the depot. Alone.”',
      blamed(c)
        ? 'She has copied out four pages of parcel numbers. “I don’t trust my scanner. Not after last Tuesday.”'
        : completed(c, 'mistake-2:own') || completed(c, 'ece-4:tell')
          ? is016Text(c)
            ? `Ece has put a note on the board. “Sent a van to the wrong loading bay. That was me. Ece.” She tells Dilan, “${completed(c, 'mistake-2:own') ? 'Murat said you owned up about the depot.' : 'You told me when it was you.'}”`
            : 'There is a note on the board: “Wrong bay. That was me. Ece.” “It’s what you did,” she tells Dilan.'
          : 'She has washed two cups, and one of them is Dilan’s.',
    ].join(' '),
  pull: {
    to: 'luck',
    line: (c) =>
      blamed(c)
        ? 'She is being careful. That never hurt anybody. Wish her luck.'
        : is016Text(c)
          ? 'Wish her luck. You’ve got parcels to sort.'
          : 'Wish her luck. You have a board of your own.',
  },
  options: (c) => [
    ...(blamed(c)
      ? [
          {
            id: 'tell',
            ink: 'Tell her the scanner was never wrong. You were.',
            label: 'tell Ece about the wrong depot',
            action: 'own-up',
            duration: 8,
            advertises: { esteem: -0.1 },
            gives: { belonging: 0.3, esteem: 0.15 },
            norms: [{ normId: 'lying' as const, relation: 'fulfills' as const }],
            done: '“It was me. I sent them to the wrong depot.” Ece looked at her four pages. “I got up at five for this,” she said. Then she put them in the bin, one at a time.',
          },
        ]
      : []),
    {
      id: 'list',
      ink: wording(
        'Write her a list of what you do on a Friday.',
        'List the things you check when you close.',
      ),
      label: 'write Ece a list',
      action: 'share-board',
      duration: 20,
      effort: 0.15,
      advertises: { competence: 0.15 },
      gives: { competence: 0.2, belonging: 0.1 },
      done: 'There were nineteen things on it. Dilan had thought there were six. Ece folded it into the back of her phone.',
    },
    {
      id: 'ask',
      ink: 'Ask her which part worries her.',
      label: 'ask Ece what worries her',
      action: 'ask-ece',
      duration: 8,
      advertises: { meaning: 0.1 },
      gives: { meaning: 0.2, belonging: 0.1 },
      done: wording(
        '“The quiet,” said Ece. “When you’ve all gone, and it’s only me deciding.” Dilan had expected her to say the returns.',
        '“The quiet,” said Ece. “When you’ve all gone, and it’s only me deciding.” Dilan thought she’d be worried about checking every parcel the drivers brought back.',
      ),
    },
    {
      id: 'luck',
      ink: 'Wish her luck.',
      label: 'wish Ece luck',
      action: 'quiet',
      duration: 2,
      advertises: { rest: 0.15 },
      gives: { rest: 0.1 },
      ...(blamed(c)
        ? { tags: ['temptation'], norms: [{ normId: 'lying' as const, relation: 'violates' as const }] }
        : {}),
      done: (x) =>
        blamed(x)
          ? '“Good luck.” Ece said thank you, and went back to copying out numbers.'
          : '“Good luck.” Ece said thank you. She looked at the keys for a while before she picked them up.',
    },
  ],
  after: (s, chosen) => {
    w2(s).begun = chosen;
    if (chosen === 'tell') {
      s.flags.eceBlamed = false;
      s.flags.ownedMistake = true;
    }
  },
};

const monday: Moment[] = [
  ownMorning(8),
  back,
  {
    id: 'returns-8',
    day: 8,
    at: at(10, 45),
    place: 'depot',
    scene: (c) => {
      const offer = (original: string, revised: string) =>
        is016Text(c)
          ? `Dilan has a tray of slips for parcels the drivers brought back. Each number goes on the delivery board with a reason. ${revised}`
          : original;
      if (ownColumns(c))
        return offer(
          'Ece’s morning photo of her delivery board is on Dilan’s phone. “I can deal with your returned parcels too.”',
          'Ece holds out her sheet of times and streets. “Can I do these?”',
        );
      if (blamed(c))
        return offer(
          'Ece checks the scanner before offering. “I can deal with the returned parcels, if you trust this scanner.”',
          'Ece checks her scanner. “Let me do these, if you trust this thing.”',
        );
      if (
        c.chosen['shadow-4'] === 'go' ||
        had(c, 'Ece never asked to watch Dilan work again. She asked Murat instead.')
      )
        return offer(
          'Murat sends Ece over with the returned parcels. “I know how to handle them now,” she says. “Leave them with me.”',
          'Murat sends Ece over. “I know how to do these now,” she says.',
        );
      if (c.chosen['lunch-1'] === 'defend')
        return offer(
          'Ece brings her tea without asking. “Leave the returned parcels with me.”',
          'Ece brings Dilan tea. “Leave these to me.”',
        );
      if (c.flags.gossiped)
        return offer(
          'Ece puts the returned parcels between them. “I can deal with these.” She keeps hold of the tray.',
          '“I can do these.” Ece keeps hold of the tray.',
        );
      return offer(
        'Ece lifts the returned parcels off Dilan’s desk. “Leave them with me.”',
        'Ece lifts the tray off Dilan’s desk. “Leave these to me.”',
      );
    },
    pull: {
      to: 'let',
      line: wording(
        'Let her do it. You’ve got enough work without taking on hers.',
        'Let Ece do it. You’ve still got the next vans to sort out.',
      ),
    },
    options: [
      {
        id: 'let',
        ink: 'Let Ece handle the returned parcels.',
        label: 'leave the returns with Ece',
        action: 'accept-help',
        duration: 3,
        advertises: { rest: 0.2, competence: 0.1 },
        gives: { rest: 0.2, competence: 0.2 },
        done: wording(
          'Ece dealt with all the returned parcels correctly. Dilan drank her tea while it was hot.',
          'Ece entered every number and the right reason beside it. Dilan drank her tea while it was hot.',
        ),
      },
      {
        id: 'redo',
        ink: 'Handle the returned parcels yourself.',
        label: 'check the returns herself',
        action: 'redo-returns',
        duration: 25,
        effort: 0.2,
        advertises: { competence: 0.25 },
        gives: { competence: 0.05, belonging: -0.1 },
        done: wording(
          'She dealt with the returned parcels herself. Ece took back the empty tray.',
          'Dilan entered the numbers and reasons herself. Ece took back the empty tray.',
        ),
      },
    ],
    after: (s, chosen) => {
      w2(s).returns = chosen;
    },
  },
  ...bus(8, {
    scene: (c) =>
      is016Text(c)
        ? `Dilan is on the bus home. ${mumOpening(c)} On Sunday Dilan texted Mum, “Twenty minutes on Monday and twenty on Wednesday. I’ll ring you.”\nToday Mum sent a photo. It’s too close to tell what it is.`
        : `Dilan is on the bus home. ${mumOpening(c)} Today she has sent a photograph taken too close to see what it shows.\nDilan promised her twenty minutes today and twenty on Wednesday.`,
    pull: (c) =>
      callFacts(c).some((fact) => fact.day === 6 || fact.day === 7)
        ? 'You spoke to her as recently as the weekend. You can wait before talking again.'
        : 'You can look at the photograph when you get home.',
    call: 'Ring her. Ask what the photograph is.',
    scroll: [
      'Look at something that isn’t Mum’s photograph.',
      'She watched somebody clean a cooker that had never been dirty.',
    ],
    text: [
      'Text Mum to say you cannot see what the photo shows and will call tomorrow.',
      '“I’ll call tomorrow, I promise.” Mum sent a sharper photograph of the tomato.',
    ],
  }),
  {
    id: 'letter-8',
    day: 8,
    at: at(19, 20),
    place: 'home',
    scene: wording(
      'Dilan is home. A letter about renewing her tenancy is by the door. Her name shows through the envelope’s window.',
      'Dilan finds a letter about renewing her lease by the door. “Do I want to stay in this flat? I could look for somewhere nearer the depot.”',
    ),
    pull: { to: 'bowl', line: 'Put it under the fruit bowl. That’s where you keep important things.' },
    options: (c) => [
      {
        id: 'read',
        ink: 'Read it before deciding.',
        label: 'read the tenancy letter',
        action: 'read-letter',
        duration: 10,
        effort: 0.1,
        advertises: { competence: 0.15, autonomy: 0.1 },
        gives: { competence: 0.1, autonomy: 0.05 },
        done: is016Text(c)
          ? 'She read the tenancy letter and left it open on the table, unsigned. “If I sign, I’m here for one year. I’ve got to take it back by Friday at 17:00.” Other terms are not shown here. The consequences are unknown.'
          : `She read the tenancy letter and left it open on the table, unsigned. ${renewalSummary}`,
      },
      signLetter,
      {
        id: 'unopened',
        ink: 'Leave it unopened.',
        label: 'leave the letter unopened',
        action: 'leave-letter',
        duration: 2,
        advertises: { rest: 0.1 },
        gives: { rest: 0.1 },
        done: 'She stepped over it and put the kettle on.',
      },
      is016Text(c) ? { ...putLetter, ink: 'Put the unopened letter under the fruit bowl.' } : putLetter,
    ],
    after: (s, chosen) => {
      w2(s).letter = chosen;
      if (chosen === 'read') w2(s).letterRead = true;
    },
  },
  {
    // Only actual completed reading opens this unsigned decision and its bounded summary.
    id: 'letter-decision-8',
    day: 8,
    at: at(19, 40),
    place: 'home',
    when: (c) => c.flags.w2?.letter === 'read',
    scene: wording(
      `Dilan has read the tenancy letter. It is still unsigned. The envelope is open on the table. ${renewalSummary}`,
      'The lease is still unsigned. “I’ve got till Friday at 17:00. Do I want one year here or a shorter trip to work?”',
    ),
    pull: { to: 'bowl', line: 'You can still leave it for later.' },
    options: [signLetter, putLetter],
    after: (s, chosen) => {
      w2(s).letter = chosen;
    },
  },
];

/** What her strongest phrase becomes when she hands it to Ece. Some of your words do not travel. */
const ADVICE: Record<string, string> = {
  plain: 'Just say it plainly. The parcel is late, and it’ll be there by four.',
  ten: 'It’s ten minutes. Ring him back before he rings you.',
  'mum-time': 'Make time to talk. Ring him back before he rings you.',
  walk: 'Leave the phone. Do not answer the call.',
  feet: 'Put your feet on the floor and deliver it yourself.',
};
const OWN_ADVICE = 'Tell him when it will arrive.';
/** Whether the advice suits Ece's problem (a customer who keeps ringing). */
const fitsEce = (id: unknown) =>
  id === 'plain' || id === 'ten' || id === 'mum-time' || id === 'own' || id === undefined;
function advice(c: Ctx): { id: string; text: string } {
  const top = c.phrases[0];
  const says = top ? ADVICE[top.id] : undefined;
  if (is016Text(c) && top?.id === 'ten')
    return {
      id: top.id,
      text: 'It’s ten minutes. That’s all the call will take. Ring him back before he rings you.',
    };
  return top && says ? { id: top.id, text: says } : { id: 'own', text: OWN_ADVICE };
}

const tuesday: Moment[] = [
  ownMorning(9),
  {
    id: 'words-9',
    day: 9,
    at: at(10, 10),
    place: 'depot',
    scene: (c) =>
      `A customer keeps ringing Ece about a late parcel. “What do I say?”\nDilan hears herself answer: “${advice(c).text}”`,
    pull: { to: 'stand', line: 'That worked for you. Let her try it.' },
    options: [
      {
        id: 'stand',
        ink: 'Let Ece use that advice.',
        label: 'let my advice stand',
        action: 'advise-ece',
        duration: 3,
        advertises: { competence: 0.2 },
        gives: (c) =>
          fitsEce(advice(c).id)
            ? { competence: 0.25, belonging: 0.15 }
            : { competence: -0.15, belonging: -0.1 },
        done: 'Ece repeated the words under her breath, then picked up the phone.',
      },
      {
        id: 'soften',
        ink: wording('Suggest gentler words.', 'Tell Ece to say it might arrive today.'),
        label: 'soften my advice',
        action: 'soften-advice',
        duration: 5,
        advertises: { belonging: 0.2 },
        gives: { belonging: 0.05, competence: -0.1 },
        done: '“Say it might be this afternoon.” Ece wrote down “might”.',
      },
      {
        id: 'ask',
        ink: 'Ask her what she thinks.',
        label: 'ask Ece what she thinks',
        action: 'ask-ece',
        duration: 8,
        advertises: { meaning: 0.1 },
        gives: { meaning: 0.2, competence: 0.15 },
        done: '“I think he needs to stop ringing me,” Ece said. She rang him back to say it.',
      },
    ],
    after: (s, chosen) => {
      const c: Ctx = {
        version: s.version,
        day: s.day,
        weekday: 2,
        week: 2,
        flags: s.flags,
        chosen: s.chosen,
        missedMum: 0,
        tired: false,
        note: '',
        phrases: s.phrases
          .map((p) => ({
            ...p,
            practice:
              readDilan(s.hf.run).promptings.responses.find((r) => r.id === p.id)?.effectivePractice ?? 0,
          }))
          .sort((a, b) => b.practice - a.practice),
      };
      const a = advice(c);
      Object.assign(w2(s), { advice: chosen, adviceId: a.id, adviceText: a.text });
    },
  },
  {
    id: 'word-9',
    day: 9,
    at: at(15, 10),
    place: 'depot',
    scene: (c) =>
      is016Text(c)
        ? '“Say it’s Friday,” Ece says. “A van comes back full. I can’t send the driver home till the parcels are locked up. Where do I put the van?”\nEce wants Dilan there on Friday. Can they practise for twenty minutes tomorrow at lunch or on Thursday after work?'
        : `“It’s Friday, everybody has gone home, and a van comes back full. What do I do first?” Ece asks. ${
            c.flags.w2?.begun === 'list' ? 'It is not on the list.' : 'Dilan has never had to say it aloud.'
          } She wants twenty minutes at the board before then, and Dilan there on the day.`,
    pull: { to: 'tomorrow', line: 'Promise twenty minutes tomorrow. Get it out of the way.' },
    options: [
      {
        id: 'tomorrow',
        ink: 'Promise to practise tomorrow and help close the depot on Friday.',
        label: 'promise Ece practice and Friday’s close',
        action: 'promise-ece',
        duration: 3,
        advertises: { belonging: 0.15 },
        gives: { belonging: 0.15 },
        done: '“We’ll practise for twenty minutes tomorrow. I’ll also help close on Friday.” Ece put both in her phone.',
      },
      {
        id: 'thursday',
        ink: 'Promise to practise on Thursday and help close the depot on Friday.',
        label: 'promise Ece Thursday and Friday’s close',
        action: 'promise-ece',
        duration: 3,
        advertises: { belonging: 0.2 },
        gives: { belonging: 0.2 },
        done: '“We’ll practise on Thursday evening. I’ll also help close on Friday.” Ece put both in her phone.',
      },
      {
        id: 'no',
        ink: 'Say you can’t promise that.',
        label: 'decline the practice',
        action: 'decline-ece',
        duration: 3,
        advertises: { autonomy: 0.2 },
        gives: { autonomy: 0.2, belonging: -0.05 },
        done: '“I can’t promise that.” Ece erased something she had already typed.',
      },
    ],
    after: (s, chosen) => {
      const f = w2(s);
      f.practice = chosen;
      if (chosen === 'no') return;
      const day = chosen === 'tomorrow' ? 10 : 11;
      f.practicePromise = requestPromise(s.hf, {
        kind: 'promise',
        toId: 'ece',
        label: 'my board practice with Ece',
        actions: ['practice-ece'],
        from: absolute(day, chosen === 'tomorrow' ? at(13, 10) : at(19, 20)),
        until: absolute(day, chosen === 'tomorrow' ? at(13, 45) : at(20, 10)),
        importance: 0.55,
      });
      f.closePromise = requestPromise(s.hf, {
        kind: 'promise',
        toId: 'ece',
        label: 'my word to Ece',
        actions: ['close-with-ece'],
        from: absolute(12, at(17, 10)),
        until: absolute(12, at(18, 15)),
        importance: 0.6,
      });
    },
  },
  bed(9, {
    scene: wording(
      'It is 21:30. Dilan is in bed. All day she has heard her own sentences come out of somebody else.',
      'It is 21:30. Dilan is in bed. She’s still thinking about what she told Ece to say to the customer.',
    ),
    pull: 'You’ve done enough talking. Watch something.',
    write: [
      'Write down what you told Ece.',
      'She wrote down what she had told Ece. It looked different on paper.',
    ],
    scroll: [
      'Watch one short video. You have talked enough.',
      wording(
        'A dog refused to come indoors. She understood the dog.',
        'Two and a half hours later she was still watching videos. In the last one a dog refused to come indoors.',
      ),
    ],
    sleep: [
      'Put the phone on the floor and go to sleep.',
      'She thought of one more thing to tell Ece. By morning she had lost it.',
    ],
  }),
];

function bentWords(c: Ctx): string {
  const a = c.phrases[0];
  const words = a?.id === 'feet' ? 'Put your feet on the floor' : (a?.text ?? 'Tell her what she did wrong');
  if (a?.id === 'walk') return `${words}. Do it before she can ask you for anything else.`;
  if (is016Text(c) && a?.id === 'feet')
    return 'Put your feet on the floor, Dilan. Stand up and show them all.';
  if (a?.id === 'feet') return `${words}. She needs you to push her too.`;
  return `${words}. Say it in front of everyone. Then she’ll remember.`;
}

const wednesday: Moment[] = [
  ownMorning(10),
  {
    id: 'reading-10',
    day: 10,
    at: at(13, 10),
    place: 'depot',
    scene: (c) =>
      is016Text(c)
        ? `${c.flags.w2?.practice === 'tomorrow' ? 'It’s time for the twenty minutes Dilan promised Ece.' : 'Murat is close enough to hear.'} Ece holds a slip up to the delivery board. “Which code do I put in when a parcel comes back too late to send out again?”`
        : c.flags.w2?.practice === 'tomorrow'
          ? 'Ece has set aside twenty minutes to practise with Dilan. “Can we go over this late slip?” The room is full.'
          : 'Ece brings a slip for a late delivery to the delivery board. Murat is close enough to hear them.',
    pull: { to: 'public', line: bentWords },
    options: [
      {
        id: 'private',
        ink: 'Sit beside Ece and explain it quietly.',
        label: 'go through the slip beside Ece',
        action: 'practice-ece',
        duration: 20,
        effort: 0.15,
        advertises: { competence: 0.1 },
        gives: { competence: 0.2, belonging: 0.1 },
        done: wording(
          'She pulled a chair beside Ece. They went through the slip with their heads together.',
          'Dilan pulled up a chair. They found the code for “too late” on the slip and entered it on the board.',
        ),
      },
      {
        id: 'public',
        ink: 'Say it to the room.',
        label: 'explain the slip to the room',
        action: 'practice-ece',
        duration: 20,
        advertises: { esteem: 0.2 },
        gives: { competence: 0.15, belonging: -0.2 },
        tags: ['temptation'],
        norms: [{ normId: 'harm-others', relation: 'violates' }],
        done: wording(
          'She explained the slip loudly. Ece understood it. So did everyone else.',
          'Dilan showed Ece where to enter the code for “too late” on the board. The whole room heard her.',
        ),
      },
      {
        id: 'ask',
        ink: 'Ask where she got stuck.',
        label: 'ask where Ece got stuck',
        action: 'practice-ece',
        duration: 20,
        effort: 0.1,
        advertises: { competence: 0.1 },
        gives: { competence: 0.25 },
        done: wording(
          'It was the small print, not the routing. They spent the time finding a larger copy.',
          'Ece couldn’t read the small print. They found a larger copy of the codes to tape beside the board.',
        ),
      },
    ],
    after: (s, chosen) => {
      w2(s).reading = chosen;
      if (s.flags.w2?.practice === 'tomorrow') w2(s).practised = true;
    },
  },
  {
    id: 'error-10',
    day: 10,
    at: at(15, 20),
    place: 'depot',
    scene: wording(
      'Ece has put a parcel that was already collected back on the delivery board. The driver is about to collect it again.',
      'A parcel on the rack is waiting for the customer to collect it. Ece has put it back on a driver’s list. He’s carrying it to his van.',
    ),
    pull: {
      to: 'room',
      line: wording(
        'Say it across the room. The van is moving.',
        'Shout the number. He’s nearly at the van.',
      ),
    },
    options: [
      {
        id: 'aside',
        ink: 'Go over. Tell her quietly.',
        label: 'correct Ece quietly',
        action: 'correct-ece',
        duration: 8,
        effort: 0.1,
        advertises: { belonging: 0.1 },
        gives: { belonging: 0.15, competence: -0.15 },
        done: wording(
          'She told Ece quietly. By then the driver had loaded it. They went out to fetch it back.',
          'Dilan told Ece quietly. By then the driver had loaded the parcel. They took it out of his van and put it back on the rack.',
        ),
      },
      {
        id: 'room',
        ink: 'Call out the parcel number.',
        label: 'stop the duplicate collection',
        action: 'stop-parcel',
        duration: 3,
        advertises: { competence: 0.2 },
        gives: { competence: 0.3, belonging: -0.1 },
        done: 'She called the number across the room. The driver put it down. Ece’s ears went red.',
      },
    ],
    after: (s, chosen) => {
      w2(s).error = chosen;
    },
  },
  ...bus(10, {
    scene: wording(
      'Dilan is on the bus to Aylin’s. Mum’s number is above Aylin’s. Her family appears in alphabetical order.\nThis is the second evening she promised Mum twenty minutes.',
      'Dilan is on the bus to Aylin’s for another Wednesday dinner.\nTonight is the second of the two calls she promised Mum on Sunday. Twenty minutes.',
    ),
    pull: 'You have a family evening ahead. Save some energy for that.',
    call: 'Call Mum before going to Aylin’s.',
    scroll: [
      'Watch videos of other people’s dinners for a bit.',
      'She watched videos of other people’s dinners all the way there.',
    ],
    text: [
      'Text Mum to say you are going to Aylin’s and will call tomorrow.',
      '“I’ll call tomorrow, I promise.” Mum asked her to take a container to Aylin’s.',
    ],
  }),
  {
    id: 'family-10',
    day: 10,
    at: at(19, 20),
    place: 'aylin',
    scene: wording(
      'Dilan is in Aylin’s kitchen. Aylin hands her a spoon. “Taste that. Don’t just say it’s nice.”',
      'In Aylin’s kitchen, Dilan tastes the stew. It could use some salt. “Well?” Aylin says. “Don’t just say it’s nice.”',
    ),
    pull: { to: 'nice', line: 'It is nice. You could just have a nice evening.' },
    options: [
      {
        id: 'nice',
        ink: 'Tell her it’s nice.',
        label: 'tell Aylin it is nice',
        action: 'family-tea',
        duration: 60,
        advertises: { belonging: 0.25 },
        gives: { belonging: 0.3, rest: 0.2 },
        done: '“It’s nice.” Aylin narrowed her eyes, then gave her a bowl. They ate it by the cooker.',
      },
      {
        id: 'salt',
        ink: 'Tell her it needs salt.',
        label: 'tell Aylin it needs salt',
        action: 'family-tea',
        duration: 60,
        advertises: { belonging: 0.2 },
        gives: { belonging: 0.25, leisure: 0.15 },
        done: '“It needs salt.” Aylin tasted it again. “You sound like Mum.” She added salt.',
      },
      {
        id: 'sit',
        ink: 'Ask her to sit down too.',
        label: 'sit with Aylin',
        action: 'family-tea',
        duration: 60,
        advertises: { rest: 0.15, belonging: 0.2 },
        gives: { rest: 0.2, belonging: 0.3 },
        done: 'Aylin sat down. The food burned a little in the pan. They ate around that bit.',
      },
    ],
    after: (s, chosen) => {
      w2(s).family = chosen;
    },
  },
];

function adviceResult(c: Ctx): string {
  if (c.flags.w2?.advice === 'ask')
    return 'Ece’s customer stopped ringing. “I told him I couldn’t drive while answering him. He said fair enough.”';
  if (c.flags.w2?.advice === 'soften')
    return 'The customer came to the depot before his parcel did. “You said might,” Ece tells Dilan.';
  if (fitsEce(c.flags.w2?.adviceId))
    return 'Ece gave the customer a time. He stopped ringing. “I used your words,” she says, pleased.';
  if (c.flags.w2?.adviceId === 'feet')
    return 'Ece delivered the parcel herself during her lunch break. Her own deliveries ran late. “I used your words,” she says.';
  return 'Ece did not answer the call. He rang Murat instead. “I used your words,” she says, not pleased.';
}

/** The one morning of the week with a question in it, and it is not the alarm asking. */
const ring: Moment = {
  id: 'alarm-11',
  day: 11,
  at: at(6, 40),
  place: 'bed',
  scene:
    'It is 06:40 on Thursday. The phone is ringing, and it is not the alarm. It is Ece. Murat has sent her to open the depot by herself, for practice.',
  pull: {
    to: 'snooze',
    line: 'Let it ring. She has the keys.',
    borrow: wording(
      'You said to let her do things her own way. Let it ring.',
      'Let Ece work it out. Let it ring.',
    ),
  },
  options: [
    {
      ...getUp,
      ink: 'Get up, and tell her what to do.',
      label: 'get up and tell Ece what to do',
      done: wording(
        '“The board is black,” said Ece. “Switch behind the filing cabinet,” said Dilan, with one sock on. The board came on. Ece had hung up before Dilan found the other sock.',
        'Dilan got up and answered. “The board is black,” said Ece. “Switch behind the filing cabinet.” Ece had it working before Dilan found her other sock.',
      ),
    },
    {
      ...getUp,
      id: 'ask',
      ink: 'Get up, and ask her what she can see.',
      label: 'get up and ask Ece what she can see',
      duration: 20,
      gives: { competence: 0.15, meaning: 0.15 },
      done: wording(
        '“The board is black,” said Ece. “What else is off?” said Dilan, with one sock on. A long breath. “The kettle. It’s the whole wall.” She found the switch by herself.',
        'Dilan got up and answered. “The board is black,” said Ece. “What else is off?” Dilan asked. A long breath. “The kettle. It’s the whole wall.” Ece found the switch herself.',
      ),
    },
    {
      ...snooze,
      ink: 'Let it ring.',
      label: 'let the phone ring',
      done: 'It rang out. At ten past seven there was a photo of the delivery board, lit up, and no words with it.',
    },
  ],
  after: (s, chosen) => {
    s.flags.late = chosen === 'snooze';
  },
};

const thursday: Moment[] = [
  ring,
  {
    id: 'board-11',
    day: 11,
    at: at(10, 10),
    place: 'depot',
    scene: (c) =>
      ownColumns(c)
        ? is016Text(c)
          ? 'Ece has put the times from her sheet across the top of the shared delivery board, where the route names were. Vans leave on time. Dilan can’t find a thing.'
          : 'Ece has put her own columns on the shared delivery board. Vans leave on time. Dilan can’t find a thing.'
        : 'Ece has arranged the shared delivery board by departure time instead of route. The arrangement works. Dilan can’t read it.',
    pull: {
      to: 'restore',
      line: wording(
        'Put it back. You have to be able to read your own delivery board.',
        'Put it back. You have to be able to read it too.',
      ),
      borrow: 'You said to say it plainly. Tell her the columns are wrong.',
    },
    options: [
      {
        id: 'leave',
        ink: 'Leave the delivery board her way.',
        label: 'leave Ece’s board alone',
        action: 'leave-board',
        duration: 5,
        advertises: { autonomy: 0.1 },
        gives: { competence: -0.1, belonging: 0.2 },
        done: 'She left it. Ece answered every question. Dilan had to ask three.',
      },
      {
        id: 'together',
        ink: 'Ask her to change the delivery board with you.',
        label: 'change the board together',
        action: 'share-board',
        duration: 20,
        effort: 0.15,
        advertises: { competence: 0.2 },
        gives: { competence: 0.2, belonging: 0.1 },
        done: 'They added route names under the departure times. It took longer than either expected.',
      },
      {
        id: 'restore',
        ink: 'Put the delivery board back your way.',
        label: 'restore my board layout',
        action: 'restore-board',
        duration: 15,
        effort: 0.1,
        advertises: { competence: 0.3 },
        gives: { competence: 0.15, belonging: -0.2 },
        done: 'She restored her old columns and could read them at a glance. Ece went back to her own sheet.',
      },
    ],
    after: (s, chosen) => {
      w2(s).board = chosen;
    },
  },
  {
    id: 'answer-11',
    day: 11,
    at: at(15, 20),
    place: 'depot',
    scene: adviceResult,
    pull: {
      to: 'done',
      line: wording(
        'The parcel got there. That’s the job.',
        'The customer got his parcel on Tuesday. Leave it at that.',
      ),
      borrow: wording(
        'You said to let her do it. That includes the awkward bit.',
        'Let Ece handle the next call too.',
      ),
    },
    options: [
      {
        id: 'done',
        ink: 'Leave it there.',
        label: 'leave the conversation there',
        action: 'end-advice',
        duration: 3,
        advertises: { rest: 0.15 },
        gives: { rest: 0.15 },
        done: 'She turned back to the delivery board. Ece took the next call herself.',
      },
      {
        id: 'ask',
        ink: 'Ask what she’ll say next time.',
        label: 'ask about the next call',
        action: 'ask-next-time',
        duration: 8,
        advertises: { meaning: 0.15 },
        gives: { meaning: 0.15, competence: -0.05 },
        done: '“It depends who rings,” Ece said. Dilan had no improvement to offer.',
      },
    ],
    after: (s, chosen) => {
      w2(s).answer = chosen;
    },
  },
  {
    id: 'evening-11',
    day: 11,
    at: at(19, 20),
    place: 'home',
    scene: (c) => {
      const own = !shelfStands(c)
        ? c.flags.shelf
          ? 'At home the shelf has two sides and a back, and nothing to stand a book on.'
          : 'The shelf is still in pieces at home.'
        : c.flags.gym
          ? 'The gym bag is by the door at home.'
          : 'Mum has asked Dilan to call when she gets home.';
      return c.flags.w2?.practice === 'thursday'
        ? is016Text(c)
          ? `Dilan is outside the depot. Ece is waiting inside for the practice Dilan promised.\n${own}`
          : `Ece waits at the depot for them to practise.\n${own}`
        : `Dilan is home and can still choose how to spend her evening.\n${own}`;
    },
    pull: {
      to: 'own',
      line: 'You have a life to get back to.',
      borrow: wording(
        'You said your own things count too. Go home.',
        'Your own plans count too. Keep this evening for yourself.',
      ),
    },
    options: (c) => [
      ...(c.flags.w2?.practice === 'thursday'
        ? [
            {
              id: 'practice',
              ink: 'Go back and practise with Ece.',
              label: 'practise the board with Ece',
              action: 'practice-ece',
              duration: 40,
              effort: 0.25,
              advertises: { competence: 0.15, belonging: 0.15 },
              gives: { competence: 0.25, rest: -0.2 },
              norms: [{ normId: 'keep-promise' as const, relation: 'fulfills' as const }],
              done: is016Text(c)
                ? `They practised entering returns on the board until Ece knew which key to press. ${!shelfStands(c) ? 'The shelf stayed as it was.' : c.flags.gym ? 'The gym bag never left the hall.' : 'Mum had gone to bed when Dilan rang.'}`
                : !shelfStands(c)
                  ? 'They practised until Ece stopped asking which key. The shelf stayed as it was.'
                  : c.flags.gym
                    ? 'They practised until Ece stopped asking which key. The gym bag never left the hall.'
                    : 'They practised until Ece stopped asking which key. Mum had gone to bed when Dilan rang.',
            },
          ]
        : []),
      {
        id: 'own',
        ink: !shelfStands(c)
          ? c.flags.w2?.practice === 'thursday'
            ? 'Go home. Finish the shelf.'
            : 'Finish the shelf.'
          : c.flags.gym
            ? 'Take the bag to the gym.'
            : is016Text(c) && c.flags.w2?.practice !== 'thursday'
              ? 'Call Mum.'
              : 'Go home. Call Mum.',
        label: !shelfStands(c) ? 'finish the shelf' : c.flags.gym ? 'go to the gym' : 'call Mum',
        action: !shelfStands(c) ? 'shelf' : c.flags.gym ? 'gym' : 'listen-to-mum',
        duration: 40,
        effort: 0.2,
        advertises: { autonomy: 0.3 },
        gives: { autonomy: 0.25, competence: 0.15 },
        ...(c.flags.w2?.practice === 'thursday'
          ? {
              tags: ['temptation'],
              norms: [{ normId: 'keep-promise' as const, relation: 'violates' as const }],
            }
          : {}),
        done: !shelfStands(c)
          ? 'She finished the shelf. It held the books. The room looked wider.'
          : c.flags.gym
            ? 'She took the bag to the gym. The rowing machine was free.'
            : 'She rang Mum from the sofa. They talked over the end of Mum’s programme.',
      },
      {
        id: 'sit',
        ink:
          is016Text(c) && c.flags.w2?.practice === 'thursday'
            ? 'Go home and sit down for a bit.'
            : 'Sit down for a bit.',
        label: 'sit at home',
        action: 'rest',
        duration: 40,
        advertises: { rest: 0.25 },
        gives: { rest: 0.25 },
        ...(c.flags.w2?.practice === 'thursday'
          ? {
              tags: ['temptation'],
              norms: [{ normId: 'keep-promise' as const, relation: 'violates' as const }],
            }
          : {}),
        done: 'She sat down without taking her shoes off. The evening passed while she sat there.',
      },
    ],
    after: (s, chosen) => {
      const f = w2(s);
      f.evening = chosen;
      if (chosen === 'practice') f.practised = true;
      if (chosen === 'own') {
        const stands =
          (s.flags.shelf ?? 0) >= 2 ||
          completedChoices(s)['shelf-4'] === 'aylin' ||
          s.past?.[0]?.threads.includes(
            'Aylin came to help with the shelf on Saturday. There was still cake.',
          );
        if (!stands) s.flags.shelf = 2;
        else if (!s.flags.gym) s.flags.calls = (s.flags.calls ?? 0) + 1;
      }
    },
  },
  bed(11, {
    scene:
      'It is 21:30. Dilan is in bed. Tomorrow Ece closes the depot. Dilan has gone round it twice in her head.',
    pull: 'Leave the notebook. Going over it again won’t close the depot for her.',
    write: [
      'Write about the delivery board. Leave those thoughts on the page.',
      'She drew the delivery board in the margin. Then she crossed it out.',
    ],
    scroll: [
      'Watch something. The pen can wait.',
      wording(
        'She watched a video about getting to bed earlier. Then she watched its second part.',
        'She watched videos about getting to bed earlier for two and a half hours.',
      ),
    ],
    sleep: [
      'Turn out the light. It is Ece’s Friday.',
      'She turned out the light. She was asleep before the vans were washed.',
    ],
  }),
];

/** Ece rings from the empty depot, or does not. */
const call: Moment = {
  id: 'call-12',
  day: 12,
  at: at(17, 30),
  place: 'bus',
  when: (c) => c.flags.w2?.earlyBus === true,
  scene: (c) =>
    eceKeepsQuiet(c)
      ? 'Dilan is on the early bus. A message from Ece appears on her phone. Then it is gone: “This message was deleted.” Nothing comes after it.'
      : is016Text(c)
        ? 'Dilan is on the early bus. Her phone rings. It is Ece. “A van’s come back full. I’ve got to lock it up before I let the driver go. Which bay?”'
        : 'Dilan is on the early bus. Her phone rings. It is Ece. “A van’s come back full, and the driver wants to go home.” After that there is only the noise of the depot, waiting.',
  pull: {
    to: 'leave',
    line: (c) =>
      eceKeepsQuiet(c) ? 'She deleted it. So it was nothing.' : 'You’re on a bus. Let it cut out.',
  },
  options: (c) => [
    ...(eceKeepsQuiet(c)
      ? [
          {
            id: 'ring',
            ink: 'Ring her. Ask what it said.',
            label: 'ring Ece back',
            action: 'ask-ece',
            duration: 8,
            advertises: { belonging: 0.1 },
            gives: { belonging: 0.25, meaning: 0.15 },
            done: wording(
              '“Nothing,” said Ece. Then: “There’s a van back, full. I didn’t want to ask in front of the driver.” They did it together, very quietly.',
              '“Nothing,” Ece said. “A van came back full. I didn’t want to ask in front of the driver.” Dilan talked her through locking it in bay two.',
            ),
          },
        ]
      : [
          {
            id: 'ask',
            ink: '“What would you do if I hadn’t picked up?”',
            label: 'ask Ece what she would do',
            action: 'ask-next-time',
            duration: 8,
            advertises: { meaning: 0.1 },
            gives: (x: Ctx) =>
              eceIsReady(x) ? { meaning: 0.25, competence: 0.2 } : { meaning: 0.1, competence: -0.15 },
            done: (x: Ctx) =>
              eceIsReady(x)
                ? '“Lock it in bay two and let him go,” said Ece. A pause. “I’ve just done it, actually.” She hung up first.'
                : '“I don’t know,” said Ece. “That’s why I rang.” The driver went home with the van still full. Ece stayed until eight, finding out.',
          },
          {
            id: 'tell',
            ink: 'Tell her: lock it in bay two and let him go home.',
            label: 'tell Ece what to do',
            action: 'advise-ece',
            duration: 4,
            advertises: { competence: 0.2 },
            gives: { competence: 0.15 },
            done: '“Bay two. Lock it. Let him go.” “Bay two,” said Ece. It was the right answer. She asked two more questions before the bus reached the bridge, and Dilan had the right answer to those as well.',
          },
        ]),
    {
      id: 'leave',
      ink: eceKeepsQuiet(c) ? 'Leave it.' : 'Let it cut out.',
      label: eceKeepsQuiet(c) ? 'leave the deleted message' : 'let the call cut out',
      action: 'phone-down',
      duration: 2,
      advertises: { rest: 0.2 },
      gives: (x) => (eceIsReady(x) && !eceKeepsQuiet(x) ? { rest: 0.2 } : { rest: 0.05, belonging: -0.2 }),
      done: (x) =>
        eceKeepsQuiet(x)
          ? 'She looked at where the message had been until her stop. Nobody rang.'
          : eceIsReady(x)
            ? 'The bus went under the bridge and the line went. When it came back there was one message: “Never mind. Bay two.”'
            : 'The bus went under the bridge and the line went. When it came back there were three missed calls, and the last one was from Murat.',
    },
  ],
  after: (s, chosen) => {
    w2(s).call = chosen;
  },
};

/** If she stayed, the hard part is not helping. */
const hands: Moment = {
  id: 'hands-12',
  day: 12,
  at: at(17, 30),
  place: 'depot',
  when: (c) => c.flags.w2?.close === 'stay',
  scene: wording(
    'Everybody else has gone home. Ece sends the last van to bay six. It should be bay two. She has not noticed. The mouse is on the desk between them.',
    'The last van comes back full. Ece clicks on bay six. The sheet says “Bay six for empty vans. Bay two for full vans.” Only bay two locks. The mouse is between them.',
  ),
  pull: { to: 'mouse', line: 'Take the mouse. It will take you two seconds.' },
  options: [
    {
      id: 'wait',
      ink: 'Let her find it. Count to ten.',
      label: 'say nothing to Ece',
      action: 'leave-board',
      duration: 30,
      advertises: { meaning: 0.1 },
      gives: (c) => (eceIsReady(c) ? { meaning: 0.3, competence: 0.1 } : { meaning: 0.1, competence: -0.15 }),
      done: (c) =>
        eceIsReady(c)
          ? is016Text(c)
            ? 'Dilan had counted to seven when Ece said, “No. Bay two. Don’t help.” Dilan sat on her hands for half an hour while Ece finished the checks and locked up.'
            : 'At seven Ece said “No,” and changed it. “Don’t help,” she said. Dilan had both hands under her legs.'
          : is016Text(c)
            ? 'Dilan counted to ten. The van went to bay six and came back eleven minutes later, hooting. Ece sent it to bay two, signed the sheet and locked up.'
            : 'Dilan reached ten. The van went to bay six and came back eleven minutes later, hooting. Ece wrote it down, and signed it.',
    },
    {
      id: 'ask',
      ink: '“Read me that line again.”',
      label: 'ask Ece to read the line again',
      action: 'ask-ece',
      duration: 30,
      advertises: { competence: 0.1 },
      gives: { competence: 0.2, belonging: 0.1 },
      done: wording(
        'Ece read it again, slower. “Oh.” She changed it, and did not look round to see if that was right.',
        '“Bay six for empty vans,” Ece read. “Oh.” She sent the van to bay two and finished closing the depot without looking round at Dilan.',
      ),
    },
    {
      id: 'mouse',
      ink: 'Take the mouse and fix it.',
      label: 'fix the board for Ece',
      action: 'restore-board',
      duration: 30,
      advertises: { competence: 0.3, rest: 0.1 },
      gives: { competence: 0.1, belonging: -0.2 },
      done: wording(
        'Bay two, in two seconds. “You’re faster,” said Ece, and moved her chair back to give her room. Dilan closed the rest of it.',
        'Dilan clicked on bay two. “You’re faster,” Ece said, and moved her chair back. Dilan finished the checks and locked up.',
      ),
    },
  ],
  after: (s, chosen) => {
    w2(s).call = chosen;
  },
};

const friday: Moment[] = [
  ownMorning(12),
  {
    // Only reading the letter told her there was a Friday in it.
    id: 'letter-12',
    day: 12,
    at: at(7, 12),
    place: 'home',
    when: (c) => c.flags.w2?.letterRead === true && c.flags.w2?.letter !== 'sign',
    scene: wording(
      'It is Friday, and the tenancy letter is still under the fruit bowl. The signed copy is due back at 17:00 today.',
      'The lease is still under the fruit bowl. “If I’m staying here, I’ve got to get this to the office by five today.”',
    ),
    pull: { to: 'bowl', line: 'They always give you a few more days.' },
    options: [
      signLetter,
      {
        ...putLetter,
        ink: 'Leave it under the fruit bowl.',
        done: 'She took an apple and left the letter. One corner still showed.',
      },
    ],
    after: (s, chosen) => {
      w2(s).letter = chosen;
    },
  },
  {
    id: 'lunch-12',
    day: 12,
    at: at(12, 40),
    place: 'yard',
    scene: wording(
      'Dilan is eating lunch on the loading dock. Aylin texts: “Are you still coming over for tea after work?”',
      'At lunch Aylin texts, “Tea at six, like we said on Wednesday?” Dilan would have to catch the early bus. She can’t stay for closing and make it to tea.',
    ),
    pull: {
      to: 'yes',
      line: 'Say yes. Let one thing stay simple.',
      borrow: 'You said to say it plainly. Yes is plain.',
    },
    options: [
      {
        id: 'yes',
        ink: 'Tell her yes.',
        label: 'answer Aylin',
        action: 'reply-aylin',
        duration: 25,
        advertises: { belonging: 0.15, food: 0.5, water: 0.3 },
        gives: { belonging: 0.2, food: 0.5, water: 0.3 },
        done: '“Yes.” Aylin sent back “Good” before Dilan had put the phone down.',
      },
      {
        id: 'unsure',
        ink: 'Tell her you’re not sure yet.',
        label: 'tell Aylin she is unsure',
        action: 'reply-aylin',
        duration: 25,
        advertises: { autonomy: 0.15, food: 0.5, water: 0.3 },
        gives: { autonomy: 0.15, food: 0.5, water: 0.3 },
        done: '“I’m not sure yet.” Aylin sent “Let me know”. Dilan ate the crusts last.',
      },
    ],
    after: (s, chosen) => {
      w2(s).aylin = chosen;
    },
  },
  {
    id: 'close-12',
    day: 12,
    at: at(17, 10),
    place: 'depot',
    scene: (c) =>
      `Murat has gone to the eye doctor with his mother. The keys are on Ece’s desk, next to ${
        completed(c, 'back-8:list') ? 'Dilan’s list, folded very small' : 'a tea she has not touched'
      }. ${c.flags.w2?.closePromise ? '“You said you’d be here,” she says.' : '“You can stay if you want,” she says. “You don’t have to.”'}\n${is016Text(c) ? 'Ece picks up the phone. Dilan can still catch the early bus to Aylin’s.' : 'Dilan can still catch the early bus.'}`,
    pull: {
      to: 'slip',
      line: 'She can do it. You don’t need a conversation about leaving.',
      borrow: wording(
        'You said to leave it with her. So leave.',
        'Let Ece close the depot. Go while she’s busy.',
      ),
    },
    options: (c) => [
      {
        id: 'stay',
        ink: 'Stay, and sit beside her.',
        label: 'close the board with Ece',
        action: 'close-with-ece',
        duration: 15,
        effort: 0.25,
        advertises: { belonging: 0.2, competence: 0.15 },
        gives: { belonging: 0.2, autonomy: -0.15 },
        norms: [{ normId: 'keep-promise', relation: 'fulfills' }],
        done: (x) =>
          is016Text(x)
            ? `Dilan took her coat off and texted Aylin, “${x.flags.w2?.aylin === 'yes' ? 'I’m sorry. ' : ''}I can’t make tea.” Ece moved her cup to make room.`
            : `Dilan took her coat off again. ${x.flags.w2?.aylin === 'yes' ? 'She texted Aylin “I’m sorry”.' : 'She let the early bus go.'} Ece moved her tea to make room.`,
      },
      {
        id: 'open',
        ink: 'Tell her she doesn’t need you, and go.',
        label: 'tell Ece she is going',
        action: 'withdraw-ece',
        duration: 3,
        advertises: { autonomy: 0.25 },
        gives: (x) => (x.flags.w2?.closePromise ? { autonomy: 0.2, belonging: -0.1 } : { autonomy: 0.25 }),
        done: (x) =>
          x.flags.w2?.closePromise
            ? '“I’m going. I know what I said. You don’t need me for this.” Ece looked at the clock. “All right,” she said. “Go, then.”'
            : '“You don’t need me for this.” Ece looked at the clock. “All right,” she said. “Go, then.”',
      },
      {
        id: 'slip',
        ink: 'Go while she’s on the phone.',
        label: 'leave without telling Ece',
        action: 'slip-out',
        duration: 3,
        advertises: { autonomy: 0.3, rest: 0.2 },
        gives: { autonomy: 0.2, belonging: -0.15 },
        ...(c.flags.w2?.closePromise
          ? {
              tags: ['temptation'],
              norms: [{ normId: 'keep-promise' as const, relation: 'violates' as const }],
            }
          : {}),
        done: 'She left while Ece was on the phone. Through the window she saw her put it down and say something to the empty chair.',
      },
    ],
    after: (s, chosen) => {
      const f = w2(s);
      f.close = chosen;
      f.earlyBus = chosen === 'open' || chosen === 'slip';
      if (chosen === 'open')
        for (const key of ['practicePromise', 'closePromise']) {
          const id = f[key];
          if (typeof id === 'string') releasePromise(s.hf, id);
        }
    },
  },
  hands,
  call,
];

/** She deleted her message on Friday, and nobody asked about it. */
export const saidNothing = (c: Known) =>
  c.flags.w2?.earlyBus === true && eceKeepsQuiet(c) && c.flags.w2?.call !== 'ring';

/** Ece closed the depot on Friday, with or without Dilan's voice. Otherwise Dilan or Murat did it for her. */
export const eceClosed = (c: Known) => {
  const { close, call } = c.flags.w2 ?? {};
  if (close === 'stay') return call !== 'mouse';
  return call === 'tell' || call === 'ring' || call === 'ask' || eceIsReady(c) || eceKeepsQuiet(c);
};

const tookKeysHome = (c: Pick<Ctx, 'flags'>) => c.flags.w2?.close === 'stay' && c.flags.w2.call !== 'mouse';
const keysReply = '“Nobody needs the keys till Monday. I’ll see you then.”';

/** How Ece’s Friday ended, as she tells it on Saturday. */
function eceMessage(c: Ctx): string {
  const f = c.flags.w2 ?? {};
  const said = () => {
    if (f.close === 'stay') {
      if (f.call === 'mouse') return 'Ece texts: “Next Friday I want the mouse.”';
      if (is016Text(c))
        return 'Ece sends a photo of the depot keys on her kitchen table. “I forgot to give them back.” The depot is shut till Monday.';
      return 'Ece sends a photo of the depot keys on her own kitchen table. “I forgot to give them back.”';
    }
    if (eceKeepsQuiet(c))
      return f.call === 'ring'
        ? 'Ece texts: “Thanks for ringing. I wasn’t going to.”'
        : 'Ece has not sent anything. Murat has: “Depot was closed properly. The alarm says nine o’clock.”';
    if (f.call === 'tell') return 'Ece texts: “It all worked. What do I do when you’re on holiday?”';
    if (f.call === 'ask')
      return eceIsReady(c)
        ? 'Ece texts: “Sorry I hung up on you. I knew it by then.”'
        : 'Ece texts: “I left at eight. I know what to do with a full van now. I’m not saying thank you yet.”';
    return eceIsReady(c)
      ? 'Ece sends a photo of the closed depot with the lights off. “I said good night to it.”'
      : 'Ece texts: “I rang three times. Murat had to come back.”';
  };
  return `It is Saturday morning. ${said()}`;
}

const saturday: Moment[] = [
  {
    id: 'ece-13',
    day: 13,
    at: at(10),
    place: 'home',
    scene: eceMessage,
    pull: {
      to: 'down',
      line: (c) =>
        saidNothing(c)
          ? 'It’s Saturday. It closed. If she wanted you, she’d say.'
          : 'It’s Saturday. She’s sent it. You’ve read it. That can be enough.',
    },
    options: [
      {
        id: 'answer',
        ink: (c) => {
          if (!is016Text(c)) return saidNothing(c) ? 'Write to her first.' : 'Answer her.';
          if (tookKeysHome(c)) return 'Tell Ece the keys can wait till Monday.';
          if (c.flags.w2?.close === 'slip') return 'Apologise for leaving without a word.';
          return 'Tell Ece you’ll see her on Monday.';
        },
        label: 'answer Ece',
        action: 'answer-ece',
        duration: 5,
        advertises: { belonging: 0.15 },
        gives: { belonging: 0.2 },
        done: (c) =>
          c.flags.w2?.close === 'slip'
            ? '“I should have told you I was going.” She sent it without adding a reason.'
            : is016Text(c) && tookKeysHome(c)
              ? `${keysReply} Dilan sent the reply and moved her phone away from her cup.`
              : '“I’ll see you Monday.” She moved the phone away from her cup.',
      },
      {
        id: 'offer',
        ink: wording('Offer another session.', 'Offer to practise closing the depot next week.'),
        label: 'offer Ece another session',
        action: 'offer-practice',
        duration: 5,
        advertises: { meaning: 0.2 },
        gives: { meaning: 0.1, autonomy: -0.1 },
        done: '“Shall we practise again next week?” Ece replied: “Let me try Monday first.”',
      },
      {
        id: 'down',
        ink: 'Leave the phone down.',
        label: 'leave the phone down',
        action: 'phone-down',
        duration: 5,
        advertises: { rest: 0.2 },
        gives: { rest: 0.2, autonomy: 0.15 },
        done: 'She left the phone on the table. The kettle had boiled.',
      },
    ],
    after: (s, chosen) => {
      w2(s).saturday = chosen;
    },
  },
];

export const WEEK_TWO: Moment[] = [...monday, ...tuesday, ...wednesday, ...thursday, ...friday, ...saturday];

export function weekTwoThreads(s: GameState): string[] {
  const f = s.flags.w2 ?? {};
  const lines = [
    f.close === 'stay'
      ? f.call === 'mouse'
        ? 'Ece has still not closed the depot by herself. Dilan did it, sitting beside her.'
        : 'Ece closed the depot. Dilan was in the room and touched nothing.'
      : f.call === 'tell' || f.call === 'ring'
        ? 'Ece closed the depot with Dilan’s voice in her ear.'
        : eceIsReady(s) && !eceKeepsQuiet(s)
          ? 'Ece closed the depot on her own.'
          : eceKeepsQuiet(s)
            ? 'Ece closed the depot alone. She told nobody it had been hard.'
            : f.call === 'ask'
              ? 'Ece closed the depot alone, at eight, the long way round.'
              : 'Murat left the eye doctor early and closed the depot with Ece.',
    f.board === 'restore'
      ? 'Ece kept her own sheet. The shared delivery board is arranged Dilan’s way again.'
      : f.board === 'together'
        ? 'Their delivery board has departure times and route names. Both of them can read it.'
        : 'Ece’s columns stayed on the shared delivery board. Dilan knows where to look now.',
  ];
  if (f.advice === 'soften') lines.push('Ece crossed out “might” on her slip.');
  else if (f.advice === 'ask')
    lines.push(
      is016Text(s)
        ? 'Ece chose her own words when the next customer rang.'
        : 'Ece kept her own answer for the next customer.',
    );
  else if (!fitsEce(f.adviceId)) lines.push('Ece did not use that sentence on the next customer.');
  else lines.push('Ece used Dilan’s words once. She chose her own words on the next call.');
  if (
    (s.flags.shelf ?? 0) >= 2 ||
    completedChoices(s)['shelf-4'] === 'aylin' ||
    s.past?.[0]?.threads.includes('Aylin came to help with the shelf on Saturday. There was still cake.')
  )
    lines.push(
      is016Text(s) && completedChoices(s)['shelf-4'] === 'aylin'
        ? 'The shelf Dilan and Aylin put up last Saturday is still standing.'
        : 'The shelf is still standing in its place in the room.',
    );
  else lines.push('The unfinished shelf parts are still taking up space on the floor.');
  const days = new Set(
    callFacts(s)
      .filter((fact) => fact.day === 8 || fact.day === 10)
      .map((fact) => fact.day),
  );
  const rang = days.size;
  lines.push(
    is016Text(s)
      ? rang === 2
        ? 'Dilan kept both calls she promised Mum, on Monday and Wednesday.'
        : rang === 1
          ? `Dilan promised to ring Mum on Monday and Wednesday. She kept ${days.has(8) ? 'Monday’s' : 'Wednesday’s'} call.`
          : 'Dilan missed both calls she promised Mum, on Monday and Wednesday.'
      : rang === 2
        ? 'Dilan kept both of the calls she promised Mum this week.'
        : rang === 1
          ? 'Dilan kept one of the two calls she promised Mum this week.'
          : 'Dilan kept neither of the calls she promised Mum this week.',
  );
  lines.push(
    f.letter === 'sign'
      ? 'On Saturday the building office sent a receipt. It had received her signed copy on time.'
      : 'On Saturday the building office texted that Friday’s deadline had passed without her signed copy. She would have to ring on Monday to ask for another copy.',
  );
  lines.push(
    f.aylin === 'yes' && f.close === 'stay'
      ? 'On Saturday Aylin replied to the apology Dilan sent after staying at the depot: “Tea tomorrow instead?”'
      : f.aylin === 'yes' && f.earlyBus
        ? 'On Saturday Aylin texted about Friday’s tea. Dilan had left her scarf on the kitchen chair.'
        : 'They hadn’t met for tea on Friday. On Saturday Aylin texted to suggest another day.',
  );
  return lines;
}

export function weekTwoLine(s: GameState): string {
  const chosen = completedChoices(s)['ece-13'] ?? s.flags.w2?.saturday;
  if (chosen === 'offer')
    return '“Let me try Monday first.” Dilan read it twice. She was glad, and a little annoyed, and glad.';
  if (chosen === 'answer' && is016Text(s)) {
    return tookKeysHome(s)
      ? 'Ece could bring the keys back on Monday. Dilan took her tea to the window. Nobody needed her for an hour.'
      : 'After replying to Ece, Dilan took her tea to the window. Nobody needed her for an hour.';
  }
  if (chosen === 'answer')
    return 'She sent it, and took her tea to the window, and nobody needed her for an hour.';
  return 'She left the phone face down. Whatever Ece needed could stay with Ece for the weekend.';
}
