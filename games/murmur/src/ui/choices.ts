/** Names the player's own choices where a page used to speak only of the week: at night, and on Saturday. */
import { callFacts, completed, ringRoad } from '../sim/facts.ts';
import { DAY_NAMES, weekOf } from '../sim/game.ts';
import { momentById } from '../sim/moments.ts';
import { asksAboutPeople, PEOPLE, type Person, peopleKept } from '../sim/standing.ts';
import type { GameState, Page } from '../sim/types.ts';
import type { MomentRecord } from './journal.ts';
import { conversationWords, quotedWords, spokenAction } from './presentation.ts';
import { otherChoiceWords } from './reply.ts';

export interface LedHere {
  /** One of the four people, or the thing the choice was about. */
  person: string;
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

function yourPart(record: MomentRecord): string {
  if (!record.said) return `You said nothing. She chose ${quotedWords(record.chosen.ink)}`;
  const yours = `You ${record.insisted ? 'insisted on' : 'suggested'} ${quotedWords(record.said.ink)}`;
  return record.said.id === record.chosen.id ? yours : `${yours}${otherChoiceWords(record)}`;
}

/**
 * The choices the later Saturdays turn on. Those weeks have no list of people kept, so each entry is simply the last
 * thing she did about one person. The tenancy letter stands for itself.
 */
const LATER: Readonly<Record<2 | 3, readonly (readonly [about: string, words: RegExp])[]>> = {
  2: [
    ['The letter', /^letter(?:-decision)?-8:/u],
    ['Ece', /^close-12:/u],
    ['Aylin', /^lunch-12:/u],
    ['Murat', /^late-(?:8|9|1[0-2]):/u],
  ],
  3: [
    ['Ece', /^(?:close-19|map-(?:check-17|permission-18|place-18)):/u],
    ['Aylin', /^(?:route-17|dance-outing-16):/u],
    ['Murat', /^allocation-(?:open|correct)-19:/u],
    ['The depot', /^complaint-18:/u],
  ],
};
/** Whether she gave Mum her time: a kept call, or the last evening she did not call. */
function aboutMum(s: GameState, week: 2 | 3): string | undefined {
  const from = week === 2 ? 8 : 15;
  const here = s.facts.filter((fact) => fact.day >= from && fact.day <= from + 4);
  if (week === 3) {
    const photos = here.find((fact) => fact.id.startsWith('photos-16:'));
    if (photos) return photos.id;
  }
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
    return [{ person, day, yours: yourPart(record), outcome, after }];
  });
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
      r.said?.id === r.chosen.id &&
      r.chosenLabel &&
      momentById(r.moment, version).pull.to !== r.chosen.id,
  );
  const gain = (r: MomentRecord) => (r.trustAfter ?? 0) - (r.trustBefore ?? 0);
  const best = followed.reduce<MomentRecord | undefined>(
    (top, r) => (!top || gain(r) > gain(top) ? r : top),
    undefined,
  );
  if (!best?.chosenLabel) return page.aboutYou;
  if (page.aboutYou === RIGHT) return `You told me to ${spokenAction(best.chosenLabel)}. It helped.`;
  return before ? `You talked all day again. I remember ${quotedWords(best.said?.ink ?? '')}` : page.aboutYou;
}
