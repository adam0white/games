import { is016Text } from '../sim/edition.ts';
/** Names the player's own choices where a page used to speak only of the week: at night, and on Saturday. */
import { callFacts, completed, ringRoad } from '../sim/facts.ts';
import { DAY_NAMES, weekdayOf, weekOf } from '../sim/game.ts';
import { momentById } from '../sim/moments.ts';
import { asksAboutPeople, PEOPLE, type Person, peopleKept } from '../sim/standing.ts';
import type { GameState, Page } from '../sim/types.ts';
import type { MomentRecord } from './journal.ts';
import { choiceWords, conversationWords, quotedWords, sentenceWords, spokenAction } from './presentation.ts';
import { otherChoiceWords } from './reply.ts';

export interface LedHere {
  /** One of the four people, or the thing the choice was about. */
  person: string;
  heading: string;
  day: string;
  yours: string;
  outcome: string;
  /** The outcome, without her words when they are the ones you gave her. */
  after: string;
}

/** The choice that decided how things stand with one person: the last of these that happened. */
function decided(s: GameState, person: Person, kept: boolean): string | undefined {
  const facts = s.facts.filter((fact) => fact.day <= 6).map((fact) => fact.id);
  const last = (words: RegExp) => facts.findLast((id) => words.test(id));
  switch (person) {
    case 'Mum':
      if (!kept) return last(/^(?:bus-\d:(?!call)|mum-4:(?!call)|bowl-5:stay)/u);
      return completed(s, 'dinner-3:truth') ? 'dinner-3:truth' : callFacts(s).at(-1)?.id;
    case 'Aylin':
      return kept && completed(s, 'route-3:route')
        ? last(/^shelf-4:(?:aylin|reveal-dilan)$/u)
        : last(/^route-3:/u);
    case 'Ece':
      return kept
        ? (last(/^(?:mistake-2:own|ece-4:tell)$/u) ?? last(/^(?:ece-1:talk|shadow-4:stay)$/u))
        : (last(/^ece-4:let$/u) ?? last(/^(?:mistake-2:(?:system|quiet)|ece-1:pin|shadow-4:go)$/u));
    case 'Murat':
      return ringRoad(s).told || !kept
        ? last(/^(?:late-\d:(?:lie|truth)|murat-2:(?:own|again))$/u)
        : (last(/^late-\d:truth$/u) ?? last(/^alarm-[15]:up$/u));
  }
}

function yourPart(s: GameState, record: MomentRecord): string {
  if (!record.said)
    return `${record.quiet === 'timeout' ? 'Time ran out.' : 'You said nothing.'} She chose ${quotedWords(choiceWords(record.chosen.ink))}`;
  const verb = record.insisted ? 'insisted on' : record.answer.whispered ? 'whispered' : 'suggested';
  const words = record.answer.whispered
    ? is016Text(s)
      ? sentenceWords(record.answer.whispered)
      : record.answer.whispered
    : choiceWords(record.said.ink);
  const yours = `You ${verb} ${quotedWords(words)}`;
  return record.said.id === record.chosen.id ? yours : `${yours}${otherChoiceWords(record)}`;
}

/**
 * The choices the later Saturdays turn on. Those weeks have no list of people kept, so each entry is simply the last
 * thing she did about one person. The tenancy letter stands for itself.
 */
const LATER: Readonly<Record<2 | 3, readonly (readonly [about: string, words: RegExp])[]>> = {
  2: [
    ['The letter', /^letter(?:-decision)?-(?:8|12):/u],
    ['Ece', /^(?:hands|call)-12:/u],
    ['Aylin', /^lunch-12:/u],
  ],
  3: [
    ['Ece', /^close-19:/u],
    ['Aylin', /^route-17:/u],
    ['The depot', /^complaint-18:/u],
  ],
};
/** Whether she gave Mum her time: a kept call, or the last evening she did not call. */
function aboutMum(s: GameState, week: 2 | 3): string | undefined {
  const from = week === 2 ? 8 : 15;
  const here = s.facts.filter((fact) => fact.day >= from && fact.day <= from + 4);
  const photos = here.find((fact) => fact.id === 'photos-16:photos');
  if (photos) return photos.id;
  const called = callFacts({ facts: here }).at(-1);
  return (called ?? here.findLast((fact) => /^(?:bus-\d+|mum-attention-\d+):/u.test(fact.id)))?.id;
}

/** Saturday's list: one choice for each person. In the first week the ones that went badly come first. */
export function choicesThatLedHere(s: GameState, records: readonly MomentRecord[]): LedHere[] {
  if (s.phase !== 'end') return [];
  const week = weekOf(s.day);
  const kept = peopleKept(s);
  const turns: (readonly [about: string, id: string | undefined])[] = asksAboutPeople(s)
    ? [...PEOPLE]
        .sort((a, b) => Number(kept.includes(a)) - Number(kept.includes(b)))
        .map((person) => [person, decided(s, person, kept.includes(person))])
    : week === 2 || week === 3
      ? [
          ...LATER[week].map(
            ([about, words]) => [about, s.facts.findLast((fact) => words.test(fact.id))?.id] as const,
          ),
          ['Mum', aboutMum(s, week)] as const,
        ]
      : [];
  const when = (id: string | undefined) => s.facts.find((fact) => fact.id === id)?.minute ?? 0;
  if (week > 1) turns.sort((a, b) => when(a[1]) - when(b[1]));
  return turns.flatMap(([person, id]) => {
    const record = records.findLast((r) => `${r.moment}:${r.chosen.id}` === id && r.done);
    if (!record?.done) return [];
    const day = DAY_NAMES[s.facts.find((fact) => fact.id === id)?.day ?? 0] ?? '';
    const outcome = conversationWords(s, record.done.text, record.done.at);
    const hers = record.said?.id === record.chosen.id ? quotedWords(record.chosen.ink) : '';
    const after = hers && outcome.startsWith(hers) ? outcome.slice(hers.length).trim() : outcome;
    const heading = is016Text(s) && record.moment === 'mistake-2' ? 'Murat and the wrong depot' : person;
    return [{ person, heading, day, yours: yourPart(s, record), outcome, after }];
  });
}

const REFLECTIONS: Readonly<Record<string, string>> = {
  'mistake-2:own': 'I told Murat it was me. We fixed the list together.',
  'shadow-4:stay': 'I stayed and showed Ece the routes. Her notebook made more sense than the screen.',
  'returns-8:redo': 'I checked the returned parcels myself. Ece came back for an empty tray.',
  'floor-15:demonstrate':
    'I went down to the loading bay with Ece. She crossed out the wrong number herself.',
  'photos-16:photos':
    'I sat with Mum and sorted the photos. She asked before she put the beach one in the album.',
  'route-17:family': 'I got to Aylin’s before six. There was still food to get ready, so I helped.',
  'complaint-18:call': 'I called the parcel number out loud. The driver stopped before he left.',
};

/** One thing she can say about the player, from a remembered phrase or a completed choice. */
export function weekReflection(s: GameState, records: readonly MomentRecord[]): string {
  const pages = s.pages.filter((page) => weekOf(page.day) === weekOf(s.day));
  const own = pages.flatMap((page) => page.turnedAlone).at(-1);
  if (own && !is016Text(s))
    return `I heard myself say it this week. ${quotedWords(sentenceWords(own))} I knew where I got that.`;
  if (own && s.day === 6)
    return `I remembered your advice. ${quotedWords(sentenceWords(own))} I caught myself saying it.`;
  if (is016Text(s) && s.day === 13 && s.flags.w2?.close === 'stay')
    return s.flags.w2.call === 'mouse'
      ? 'I went to sit with Ece. I ended up doing the job myself.'
      : 'I sat beside Ece until she locked up. I never touched the mouse.';
  if (s.day === 20 && is016Text(s))
    return s.flags.w3?.photos === 'photos'
      ? 'I’d forgotten Aylin had her eyes shut in that picture.'
      : 'Mum asked for an hour. I had an hour.';
  const week = records.filter((record) => weekOf(Number(record.moment.split('-').at(-1))) === weekOf(s.day));
  // The last card has its own account on Saturday. Look for earlier advice she acted on.
  const accepted = week.filter(
    (record) =>
      weekdayOf(Number(record.moment.split('-').at(-1))) < 6 &&
      record.completed &&
      record.said?.id === record.chosen.id &&
      momentById(record.moment).pull.to !== record.chosen.id,
  );
  const description = (record: MomentRecord) => {
    const key = `${record.moment}:${record.chosen.id}`;
    if (!is016Text(s) && key === 'mistake-2:own')
      return 'I told Murat it was me. We fixed the deliveries in ten minutes.';
    return REFLECTIONS[key];
  };
  const followed = accepted.findLast(description) ?? accepted.at(-1);
  if (followed?.said) {
    const words = quotedWords(
      sentenceWords(followed.answer.whispered ?? choiceWords(followed.said.ink)),
      true,
    );
    const result = description(followed) ?? 'I tried it.';
    return followed.insisted
      ? `You insisted. ${words} ${result}`
      : `I remember what you said. ${words} ${result}`;
  }
  if (!week.some((record) => record.said))
    return week.length
      ? 'You were quiet this week. I still had to decide what to do.'
      : 'Saturday. I can put the phone down for a bit.';
  return 'I heard your advice this week. Sometimes I already knew what I wanted to do.';
}

const RIGHT = 'You were right more than you were wrong.';
const EVERYTHING = 'You had something to say about everything.';

const QUIET = 'You were quiet today. I managed, I think.';
const QUIET_AGAIN = [
  'You were quiet again. I noticed at lunch.',
  'I waited for you to say something. Then I stopped waiting.',
  'Another quiet day. I made every choice in it.',
  'You were quiet. I’m getting used to it.',
];

/**
 * What she thinks of you, with the advice she is thinking of. Only advice the other voice did not give as well: she
 * would not thank you for what it told her anyway.
 */
export function aboutYouWords(
  page: Page,
  pages: readonly Page[],
  records: readonly MomentRecord[],
  version?: string,
): string {
  const before = pages.filter(
    (p) => p.day < page.day && weekOf(p.day) === weekOf(page.day) && p.aboutYou === page.aboutYou,
  ).length;
  if (page.aboutYou === QUIET && before) return QUIET_AGAIN[before - 1] ?? QUIET;
  if (page.aboutYou !== RIGHT && page.aboutYou !== EVERYTHING) return page.aboutYou;
  const followed = records.filter(
    (r) =>
      Number(r.moment.split('-').at(-1)) === page.day &&
      r.completed &&
      r.said?.id === r.chosen.id &&
      r.chosenLabel &&
      momentById(r.moment).pull.to !== r.chosen.id,
  );
  const gain = (r: MomentRecord) => (r.trustAfter ?? 0) - (r.trustBefore ?? 0);
  const best = followed.reduce<MomentRecord | undefined>(
    (top, r) => (!top || gain(r) > gain(top) ? r : top),
    undefined,
  );
  if (!best?.chosenLabel) return page.aboutYou;
  if (
    is016Text({ version }) &&
    page.aboutYou === RIGHT &&
    best.moment === 'dinner-3' &&
    best.chosen.id === 'reveal-aylin'
  )
    return best.done?.text.includes('didn’t hear')
      ? 'Aylin missed my question. I’m glad I stayed for dinner.'
      : 'You told me to ask about Aylin’s nights off. I’m glad I did.';
  if (
    is016Text({ version }) &&
    page.aboutYou === RIGHT &&
    best.moment === 'lunch-1' &&
    best.chosen.id === 'defend'
  )
    return 'You told me to speak up for Ece at lunch. I’m glad I did.';
  if (page.aboutYou === RIGHT) return `You told me to ${spokenAction(best.chosenLabel)}. It helped.`;
  return before ? `You talked all day again. I remember ${quotedWords(best.said?.ink ?? '')}` : page.aboutYou;
}
