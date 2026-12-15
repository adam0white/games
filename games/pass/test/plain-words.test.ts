/** What a player can read never comes from the framework's own sentences, codes or ids. */
import { readFileSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { partyOf, STAMPS } from '../src/sim/campaign.ts';
import { actedUnasked, doingWords, spokenAnswer, weekNote } from '../src/sim/cook-words.ts';
import { hireTemplate } from '../src/sim/cooks.ts';
import { narration } from '../src/sim/hf4-person.ts';
import type { Person, SuggestionResolution } from '../src/sim/historical-display.ts';
import {
  boardDefaults,
  hints,
  newGame,
  onShift,
  partyCard,
  queueInput,
  step,
  type Verb,
} from '../src/sim/kitchen.ts';
import { lapseLine } from '../src/sim/lines.ts';
import { liveReadingWords } from '../src/ui/live-readings.ts';
import { agreementStatus } from '../src/ui/request-context.ts';
import { journalWords, serviceStatus } from '../src/ui/status.ts';
import { gloss } from '../src/ui/words.ts';

/** Codes, ids, unfinished values, numbers nobody explained, and words only the framework uses. */
const ENGINE = [
  /\b(undefined|null|NaN|true|false|Infinity)\b|\[object/u,
  /\b[a-z]+:[a-z]/u,
  /\b[a-z]+[A-Z]\w*/u,
  /\b\w+_\w+|\b(not-started|notNow|willNot|self|salah|maghrib)\b/u,
  /\d\.\d/u,
  /\b(engine|framework|HF|affordance|commitment|verdict|episode|norm|prompted|urge|skim)\b/iu,
  /acting on the advice|the following|personal rule|a rule I (hold|set)|That option is|because you insist now/u,
  /^(For now|Chef), I |\. The order is unchanged|In plain words/u,
];
const faults = (text: string) => ENGINE.filter((rule) => rule.test(text)).map(String);

it('shows no framework text, and no line again and again, over the first week and its Sunday', () => {
  const s = newGame(42, 'pass@20');
  const shown = new Map<string, Set<string>>();
  const nightly = new Map<string, number>();
  const show = (route: string, text: string | undefined) => {
    if (!text) return;
    const words = gloss(text);
    shown.set(words, (shown.get(words) ?? new Set()).add(route));
  };
  const verbs: Verb[] = ['grill', 'cold', 'dish', 'break', 'eat', 'home'];
  let asked = 0;
  let sundays = 0;
  let read: (typeof s.said)[number] | undefined;
  const listen = () => {
    for (const line of s.said.slice(read ? s.said.lastIndexOf(read) + 1 : 0)) {
      show(`said: ${line.kind}`, journalWords(s, line));
      const key = `night ${s.night}: ${line.text}`;
      // The log reports each served table. Those are separate events, not one thought again and again.
      if (line.who !== 'chef' && !/^Table \d+ served/u.test(line.text))
        nightly.set(key, (nightly.get(key) ?? 0) + 1);
    }
    read = s.said.at(-1);
  };
  while (s.night <= 7) {
    if (s.phase === 'service') {
      step(s);
      if (s.phase === 'service' && s.night <= 3 && s.minute % 20 === 0) {
        const cooks = onShift(s);
        const cook = cooks[asked % cooks.length];
        if (cook) {
          for (const hint of hints(s, cook)) {
            show('reply guess', hint.short);
            show('reply', hint.says);
          }
          queueInput(s, { kind: 'ask', cook, verb: verbs[asked % 6] as Verb, insist: asked % 4 === 0 });
          asked++;
        }
      }
      show('status', serviceStatus(s).text);
      if (s.minute % 60 === 0)
        for (const line of liveReadingWords(s.chef, s.chef)) show('my condition', line);
      for (const p of s.people) show('now', doingWords(p.activity?.affordance.label));
      for (const decision of s.staffing ?? []) show('staffing', decision.reason);
    } else {
      if (s.phase === 'board') {
        queueInput(s, { kind: 'board', rows: boardDefaults(s) });
        for (const row of s.board?.rows ?? []) {
          show('plan answer', row.answer);
          show('plan status', agreementStatus(s, row, false));
        }
      }
      for (const review of s.reports.at(-1)?.reviews ?? []) {
        show('evening', review.line);
        show('evening about you', review.aboutYou);
      }
      if (s.phase === 'sunday' && s.sunday) {
        sundays++;
        for (const change of s.sunday.changes) show('Sunday note', change.line);
        for (const quit of s.sunday.quits) show('Sunday goodbye', quit.words);
        for (const id of s.sunday.candidates) {
          const person = hireTemplate(id);
          show('Sunday hire', person?.looks);
          show('Sunday hire', person?.says);
        }
        for (const id of s.sunday.parties ?? []) {
          const party = partyCard(s, id);
          show('party', partyOf(id)?.booked);
          for (const words of [party?.host, party?.night, party?.order, party?.signature, party?.cook?.text])
            show('party', words);
        }
        for (const id of s.sunday.stamps) show('stamp', STAMPS[id]);
      }
      // A kitchen that cannot pay closes before its first Sunday.
      if (s.phase === 'evening') s.till = Math.max(s.till, 20_000);
      queueInput(s, { kind: 'open' });
    }
    listen();
  }
  expect(sundays).toBeGreaterThan(0);
  expect([...new Set([...shown.values()].flatMap((routes) => [...routes]))].length).toBeGreaterThan(8);
  if (process.env.PASS_WORDS)
    writeFileSync(
      process.env.PASS_WORDS,
      [...shown]
        .map(([x, r]) => `${[...r]} | ${x}`)
        .sort()
        .join('\n'),
    );
  const bad = [...shown].flatMap(([text, routes]) =>
    faults(text).length ? [{ text, routes: [...routes], faults: faults(text) }] : [],
  );
  expect(bad).toEqual([]);
  // The strict half: the framework writes its own sentence for each of these records. None is on the page.
  const kinds = ['suggestion-resolved', 'prompting', 'review', 'day-closed'] as const;
  const rendered = new Set(s.people.flatMap((p) => kinds.flatMap((kind) => narration(p, kind))));
  expect(rendered.size).toBeGreaterThan(20);
  expect([...shown.keys()].filter((text) => [...rendered].some((line) => text.includes(line)))).toEqual([]);
  expect([...nightly].filter(([, times]) => times > 3)).toEqual([]);
}, 600_000);

it('has a plain answer for every choice and reason a cook can give', () => {
  const verdicts = ['assented', 'complied', 'deferred', 'modified', 'refused'];
  const reasons = [
    'need:bladder',
    'need:food',
    'norm:salah',
    'norm:theft',
    'material',
    'habit',
    'effort',
    'autonomy',
    'distrust',
    'capacity',
    'unavailable',
    'curiosity:unknown',
    'suggestion:chef',
    'forecast:body',
    'rule:my rule about the plates',
    'something:new',
  ];
  const labels = [
    undefined,
    'use the bathroom',
    'pray maghrib',
    'maghrib',
    'work the grill',
    'wash plates',
    'go home',
    'have a cigarette in the yard',
    'take a few notes from the jar',
    'a label nobody wrote yet',
  ];
  for (const verb of ['grill', 'cold', 'dish', 'oven', 'break', 'eat', 'home', 'conversation'])
    for (const verdict of verdicts)
      for (const reason of reasons)
        for (const label of labels)
          for (const kind of ['cannot', 'willNot', 'notNow']) {
            const p = { id: 'selim', now: 1100 } as Person;
            const r = {
              verdict,
              reason,
              kind,
              says: 'engine',
              ...(label ? { counterOffer: { label } } : {}),
            };
            const answer = spokenAnswer(p, r as SuggestionResolution, verb);
            expect(faults(answer.text), answer.text).toEqual([]);
            expect(faults(answer.short), answer.short).toEqual([]);
            expect(answer.text).toMatch(/^[A-Z].*\.$/u);
            expect(answer.text).not.toMatch(/jar|nobody wrote/u);
          }
});

it('names a lapse plainly, and a plan to do better only when the cook made one', () => {
  expect(lapseLine('selim', ['maghrib'], [])).toBe('I missed the sunset prayer tonight.');
  expect(lapseLine('selim', ['maghrib'], ['maghrib'])).toBe(
    'I missed the sunset prayer tonight. Tomorrow I’ll step away before the rush.',
  );
  expect(lapseLine('dilek', ['a rule nobody wrote yet'])).toBe('');
});

it('writes Sunday notes from the week and says nothing when nothing changed', () => {
  expect(weekNote('Rafi', [{ trust: [], habits: [], actions: [] }])).toBeNull();
  expect(
    weekNote('Rafi', [
      {
        trust: [{ voiceId: 'chef', delta: 0.1 }],
        habits: [{ action: 'dish', direction: 'up' }],
        actions: [],
      },
      {
        trust: [{ voiceId: 'selim', delta: -0.5 }],
        habits: [{ action: 'sleep', direction: 'up' }],
        actions: [],
      },
    ]),
  ).toBe('Rafi trusts me more than last week. Rafi is getting used to washing the dishes.');
});

it('gives the stamp for unasked work only when a cook did that work unasked', () => {
  const week = (prompted: number, action = 'dish') => [
    {
      trust: [],
      habits: [{ action: 'dish', direction: 'up' as const }],
      actions: [{ action, done: 2, prompted }],
    },
  ];
  expect(actedUnasked(week(1))).toBe(true);
  expect(actedUnasked(week(2))).toBe(false);
  expect(actedUnasked(week(0, 'rest'))).toBe(false);
});

it('has words for every stamp the kitchen can give', () => {
  const kitchen = readFileSync(new URL('../src/sim/kitchen.ts', import.meta.url), 'utf8');
  const given = [...kitchen.matchAll(/stamp\(s, '([^']+)'\)/gu)].map((match) => match[1] as string);
  expect(given.length).toBeGreaterThan(5);
  for (const id of given) expect(STAMPS[id], id).toBeTruthy();
  for (const words of Object.values(STAMPS)) expect(faults(words), words).toEqual([]);
});
