import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { CARDS, CAST, type Card, dayName, PHRASE } from './cards.ts';
import { EID_TEXT, eidVersion, lastLines } from './eid.ts';
import { line, lines } from './lines.ts';
import { howItCame, leftBefore, lookBack, moments, monthOf } from './lookback.ts';
import { evening, opening } from './pages.ts';
import { lastPicture } from './pictures.ts';
import { canLearn, type EidHow, THREADS, type Thread } from './rules.ts';
import { textOf, WRITTEN } from './text.ts';
import { accepts, apply, begin, type Input, type Story } from './view.ts';

type Raw = readonly (string | false | null | undefined)[];
const text = (raw: Raw) => lines(raw).map((l) => l.text);

/** Walk months with a fixed shuffle until the steps repeat nothing new. */
function walk(visit: (s: Story) => void, count = 600) {
  for (let seed = 1; seed <= count; seed++) {
    let x = seed * 104729;
    let s = begin();
    visit(s);
    while (s.step.kind !== 'last') {
      const offered = accepts(s);
      x = (x * 1103515245 + 12345) % 2147483648;
      s = apply(s, offered[Math.floor(x / 65536) % offered.length] ?? 'go');
      visit(s);
    }
  }
}
const outcomeText = (s: Story): Raw => {
  if (s.step.kind !== 'after') return [];
  const t = textOf(s.step.card.id);
  const d = s.did[s.step.card.id];
  if (!d) return [];
  const version = t[d.outcome];
  expect(version, `${s.step.card.id} ${d.outcome}`).toBeTypeOf('function');
  return (version as (s: Story, w: 0 | 1) => Raw)(s, d.wording);
};

describe('the words', () => {
  it('exist for every card', () => {
    expect(WRITTEN).toEqual(CARDS.map((c) => c.id));
  });

  it('exist for every outcome a month can reach, and say something', () => {
    walk((s) => {
      if (s.step.kind === 'card') {
        const t = textOf(s.step.card.id);
        expect(text(t.scene(s)).length).toBeGreaterThan(0);
        expect(t.ready).not.toBe(t.waiting);
      }
      if (s.step.kind === 'after') expect(text(outcomeText(s)).length).toBeGreaterThan(1);
      if (s.step.kind === 'open') expect(opening(s, s.step.part).join('').length).toBeGreaterThan(5);
      if (s.step.kind === 'evening') expect(evening(s, s.step.part).length).toBeGreaterThan(5);
    });
  });

  it('stop borrowing Nuran’s name in pencil once he has read her notebook', () => {
    const from = CARDS.findIndex((c) => c.id === 'hl-4-table-b');
    walk((s) => {
      if (s.step.kind !== 'card' && s.step.kind !== 'after') return;
      const card = s.step.card;
      const at = CARDS.indexOf(card);
      const pencil = [
        ...(s.step.kind === 'card' ? [textOf(card.id).pencil(s)] : []),
        ...lines(outcomeText(s))
          .filter((l) => l.kind === 'pencil')
          .map((l) => l.text),
      ].join(' ');
      if (at > from || (at === from && s.step.kind === 'after')) expect(pencil, card.id).not.toMatch(/Nuran/);
      if (s.step.kind === 'card' && card.part >= 2 && at <= from)
        expect(pencil, card.id).toMatch(/Nuran|That woman/);
    }, 200);
  });

  it('name only people in the cast, never a year, and never call a thing a win', () => {
    const known = new Set([
      ...Object.values(CAST).map((c) => c.name.toLocaleUpperCase('en')),
      'DOCTOR',
      'NURSE',
      'WOMAN',
      'VISITOR',
      'NEIGHBOUR',
    ]);
    walk((s) => {
      const raw: Raw =
        s.step.kind === 'card'
          ? textOf(s.step.card.id).scene(s)
          : s.step.kind === 'after'
            ? outcomeText(s)
            : s.step.kind === 'eid'
              ? [
                  ...EID_TEXT[s.step.thread].lead(s),
                  ...eidVersion(s, s.step.thread, s.eid[s.step.thread] ?? 'not'),
                ]
              : [];
      for (const l of lines(raw)) {
        if (l.kind === 'speech') expect(known).toContain(l.who.replace(/,.*/, ''));
        expect(l.text).not.toMatch(/\b(19|20)\d\d\b|\b(win|won|score|points)\b(?!’)/i);
      }
    }, 150);
  });
});

describe('the holiday', () => {
  const HOWS: EidHow[] = ['own', 'said', 'not'];
  /** Each scene his own or not, with at most one spoken: 32 + 5 × 16. */
  function combinations(): Partial<Record<Thread, EidHow>>[] {
    const out: Partial<Record<Thread, EidHow>>[] = [];
    for (let n = 0; n < 3 ** 5; n++) {
      let rest = n;
      const eid: Partial<Record<Thread, EidHow>> = {};
      for (const t of THREADS) {
        eid[t] = HOWS[rest % 3] as EidHow;
        rest = Math.floor(rest / 3);
      }
      if (Object.values(eid).filter((h) => h === 'said').length <= 1) out.push(eid);
    }
    return out;
  }

  it('reads without a contradiction in all 112 combinations, with and without the cloth and the clinic call', () => {
    const all = combinations();
    expect(all).toHaveLength(112);
    for (const eid of all)
      for (const cloth of [true, false])
        for (const knows of [true, false])
          for (const ironed of [true, false]) {
            const base = begin();
            const set = (id: string, yes: boolean) =>
              ({
                [id]: {
                  outcome: yes ? 'said' : 'undone',
                  wording: 0,
                  move: yes ? 'say' : 'quiet',
                  ready: false,
                },
              }) as Story['did'];
            const s: Story = {
              ...base,
              did: { ...set('hl-4-call', cloth), ...set('hl-3-call', knows), ...set('hl-5-door', ironed) },
              eid,
            };
            const said = (t: Thread) =>
              text([...EID_TEXT[t].lead(s), ...eidVersion(s, t, eid[t] as EidHow)]).join('\n');
            const call = said('call');
            const last = text(lastLines(s)).join('\n');
            const laid = eid.table !== 'not';
            const guests = eid.door !== 'not';
            expect(/I laid two/.test(call)).toBe(eid.call === 'own' && laid);
            expect(/ate standing/.test(call)).toBe(eid.call === 'own' && !laid);
            expect(/in the kitchen/.test(call)).toBe(eid.call === 'own' && guests);
            expect(/tablecloth/.test(call)).toBe(cloth);
            expect(/blue cloth/.test(last)).toBe(cloth);
            expect(/string/.test(last)).toBe(!knows);
            expect(/The iron/.test(said('door'))).toBe(eid.door === 'own' && ironed);
            expect(call).toMatch(/Bayramın mübarek olsun/);
            const p = lastPicture(s).props ?? {};
            expect(p.places).toBe(laid ? (guests ? 3 : 2) : 0);
            expect(p.cloth).toBe(laid && cloth);
            if (!laid) expect(last).not.toMatch(/places\./);
          }
  });

  it('spends its word once', () => {
    walk((s) => {
      if (s.step.kind !== 'last') return;
      const said = Object.values(s.eid).filter((h) => h === 'said').length;
      expect(said).toBe(s.eidWordUsed ? 1 : 0);
      expect(Object.keys(s.eid)).toHaveLength(5);
      expect(lookBack(s)).not.toMatch(/undefined|NaN/);
    }, 300);
  });

  it('ends on five scenes of his own for a player who reads him and then leaves it to him', () => {
    let s = begin();
    const words: number[] = [];
    while (s.step.kind !== 'last') {
      let input: Input = 'go';
      if (s.step.kind === 'card') {
        const c = s.step.card;
        const own = apply(s, 'quiet').did[c.id]?.outcome === 'alone';
        const heard = accepts(s).includes('say') && apply(s, 'say').did[c.id]?.outcome === 'said';
        input = own || !heard || canLearn(s.head, c) ? 'quiet' : 'say';
        if (input === 'say') words[c.part - 1] = (words[c.part - 1] ?? 0) + 1;
      } else if (s.step.kind === 'eid-ask') input = 'quiet';
      s = apply(s, input);
    }
    expect(words).toEqual([2, 2, 1]);
    expect(Object.values(s.eid)).toEqual(['own', 'own', 'own', 'own', 'own']);
  });
});

describe('from Ramadan 15', () => {
  it('leaves every word of the clinic as it was, after any earlier morning and walk', () => {
    const t = textOf('hl-3-walk');
    const before = [undefined, 'said', 'insisted', 'alone', 'refused', 'undone'] as const;
    const words: unknown[] = [t.yours, t.ready, t.waiting, t.look];
    for (const walk of before)
      for (const table of before) {
        const s = begin();
        for (const [id, outcome] of [
          ['hl-2-walk', walk],
          ['hl-3-table', table],
        ] as const)
          if (outcome) s.did[id] = { outcome, wording: 0, move: 'quiet', ready: false };
        words.push(t.scene(s), t.pencil(s));
        for (const how of ['said', 'alone', 'insisted', 'refused', 'undone'] as const)
          words.push(t[how]?.(s, 0));
      }
    // Two readers are still to see these words. If this changes, they have not seen what is on the page.
    expect(createHash('sha256').update(JSON.stringify(words)).digest('hex')).toBe(
      'f2f9381da05fe6ef9d4bfda604ce3d0de9745169b74295dc7cdc44a0c2d4f529',
    );
    expect(t.brief).toBeUndefined();
  });

  it('asks only what he has not begun, always asks at the clinic, and joins the rest in order', () => {
    let joined = 0;
    walk((s) => {
      if (s.step.kind === 'card' && s.step.card.part >= 3 && s.step.card.id !== 'hl-3-walk')
        expect(accepts(s)).toContain('say');
      if (s.step.kind === 'own') {
        const { cards } = s.step;
        if (cards.length > 1) joined++;
        for (const c of cards) {
          expect(c.id).not.toBe('hl-3-walk');
          expect(s.did[c.id]).toMatchObject({ auto: true, move: 'quiet' });
          const { brief } = textOf(c.id);
          // Two or more on a page are short images. One that has no short form has the page to itself.
          if (cards.length > 1) expect(brief, c.id).toBeDefined();
          if (brief) {
            const alone = s.did[c.id]?.outcome === 'alone';
            const said = text((alone ? brief.alone : brief.undone)(s));
            expect(said.length).toBeLessThanOrEqual(4);
            expect(said.join(' ').split(' ').length).toBeLessThanOrEqual(60);
          }
        }
      }
      if (s.step.kind !== 'evening') return;
      const { part } = s.step;
      for (const c of CARDS.filter((x) => x.part === part)) expect(s.did[c.id], c.id).toBeDefined();
    });
    expect(joined).toBeGreaterThan(100);
  });

  it('keeps the doctor’s words about food and water whole on a short page', () => {
    for (const id of ['hl-4-table-a', 'hl-5-table']) {
      const t = textOf(id);
      const water = /[^.]*two (?:glasses of water|glasses)[^.]*\./u
        .exec(text(t.scene(begin())).join(' '))![0]
        .trim();
      for (const how of ['alone', 'undone'] as const)
        expect(text(t.brief![how](begin())).join(' ')).toContain(water);
    }
  });

  it('shows what leaving it to him came to', () => {
    const pages = month((s, id) => {
      const card = CARDS.find((c) => c.id === id) as Card;
      return canLearn(s.head, card) ? 'quiet' : eager(s);
    });
    const end = pages.at(-1) as Story;
    const left = CARDS.filter((c) => end.did[c.id]?.left);
    expect(left.length).toBeGreaterThan(0);
    for (const c of left) expect(end.did[c.id]?.outcome).toBe('undone');
    const came = CARDS.filter((c) => leftBefore(end, c));
    expect(came.length).toBeGreaterThan(0);
    for (const c of came) expect(end.did[c.id]).toMatchObject({ outcome: 'alone', auto: true });
    expect(lookBack(end)).toMatch(
      /You left it to him on Ramadan 15\. He began to do it himself on Ramadan /u,
    );
    // It was a choice that worked, so the last page does not offer it as something to do differently.
    expect(moments(end).join(' ')).not.toMatch(/Ramadan (?:15|26|30)\..*You stayed quiet too/u);
  });
});

describe('the look back', () => {
  it('marks every spoken turn, including refusals and the word on Eid', () => {
    let s = begin();
    let spoken = 0;
    while (s.step.kind !== 'last') {
      const offered = accepts(s);
      if (offered.includes('say')) spoken++;
      s = apply(s, offered.includes('say') ? 'say' : offered.includes('quiet') ? 'quiet' : 'go');
    }
    expect(THREADS.flatMap((t) => monthOf(s, t)).filter((m) => m === 'you')).toHaveLength(spoken);
    expect(monthOf(s, 'walk')).toEqual(['you', 'you', 'you', 'you', 'you']);
    expect(howItCame(s, 'walk')).toContain(
      'You said it on Ramadan 4, 15, 26, 30 and Eid. He refused on Ramadan 4.',
    );
    for (const t of ['door', 'call'] as const) {
      expect(monthOf(s, t)[0]).toBe('you');
      expect(howItCame(s, t)).toContain('He refused on Ramadan 1.');
    }
    expect(lookBack(s)).toContain('● you spoke, even if he refused');
  });

  it('says only what happened', () => {
    walk((s) => {
      if (s.step.kind !== 'last') return;
      const found = moments(s);
      expect(found.length).toBeLessThanOrEqual(2);
      const quietAndUndone = CARDS.filter(
        (c) => s.did[c.id]?.move === 'quiet' && s.did[c.id]?.outcome === 'undone',
      );
      const insists = CARDS.filter((c) => s.did[c.id]?.outcome === 'insisted').length;
      for (const m of found) {
        if (m.includes('You stayed quiet too'))
          expect(quietAndUndone.some((c) => m.includes(textOf(c.id).waiting))).toBe(true);
        if (m.includes('You insisted')) expect(m).toContain(`he gave in, ${insists} times`);
      }
    });
  });
});

/** Plays the month, choosing on each card by `choose`. Every other page goes on. */
function month(choose: (s: Story, id: string) => Input): Story[] {
  const pages = [begin()];
  for (let s = begin(); s.step.kind !== 'last'; pages.push(s))
    s = apply(
      s,
      s.step.kind === 'card' ? choose(s, s.step.card.id) : s.step.kind === 'eid-ask' ? 'quiet' : 'go',
    );
  return pages;
}
/** Says a line he would hear, holds one he would not, and otherwise waits. */
const eager = (s: Story): Input => {
  if (s.step.kind !== 'card') return 'go';
  const id = s.step.card.id;
  const would = (input: Input) => accepts(s).includes(input) && apply(s, input).did[id]?.outcome;
  if (would('quiet') === 'alone') return 'quiet';
  return would('say') === 'said' ? 'say' : would('insist') === 'insisted' ? 'insist' : 'quiet';
};

describe('what a choice leaves behind', () => {
  it.each([
    ['hl-1-plain', 2],
    ['hl-2-door', 3],
    ['hl-3-plain', 4],
    ['hl-4-door', 5],
  ])('opens a later day with what came of %s', (id, part) => {
    const openingAfter = (input: Input) =>
      month((s, card) => (card === id ? input : 'quiet'))
        .filter((s) => s.step.kind === 'open' && s.step.part === part)
        .map((s) => opening(s, part).join('\n'));
    const said = openingAfter('insist');
    expect(said).toHaveLength(1);
    expect(said).not.toEqual(openingAfter('quiet'));
  });

  it('tells on the last page how each line came to stand where it does', () => {
    const end = month(eager).at(-1) as Story;
    expect(howItCame(end, 'table')).toBe('You said it on Ramadan 1. He began to do it himself on Ramadan 1.');
    expect(howItCame(end, 'walk')).toBe(
      'You held it on Ramadan 4, 15, 26 and 30. It did not become his own.',
    );
    expect(lookBack(end)).toContain('You held it on Ramadan 4, 15, 26 and 30.');
    const silent = month(() => 'quiet').at(-1) as Story;
    for (const t of THREADS) expect(howItCame(silent, t)).toBe('You left it unsaid, and it did not happen.');
  });

  it('never points at a quiet moment when no word would have helped', () => {
    walk((s) => {
      if (s.step.kind !== 'last') return;
      for (const m of moments(s).filter((words) => words.includes('You stayed quiet too'))) {
        const card = CARDS.find((c) => m.startsWith(`${dayName(c.part)}. ${textOf(c.id).waiting}`)) as Card;
        const moves = Object.fromEntries(CARDS.map((c) => [c.id, s.did[c.id]?.move ?? 'quiet']));
        const helped = (['say', 'insist'] as const).some((input) =>
          month((at, id) => {
            // Another word here changes which later cards are asked at all.
            const wanted = (id === card.id ? input : moves[id]) as Input;
            return accepts(at).includes(wanted) ? wanted : 'quiet';
          }).some((at) => /^(?:said|insisted)$/u.test(at.did[card.id]?.outcome ?? '')),
        );
        expect(helped, m).toBe(true);
      }
    }, 120);
  });
});

describe('the parser', () => {
  it('tells speech, pencil, her own words and what happens apart', () => {
    expect(line('RIZA, in the doorway: No.')).toEqual({
      kind: 'speech',
      who: 'RIZA, in the doorway',
      text: 'No.',
    });
    expect(line('*Stand.*')).toEqual({ kind: 'pencil', text: 'Stand.' });
    expect(line('= Warm milk.')).toEqual({ kind: 'hers', text: 'Warm milk.' });
    expect(line('He sits.')).toEqual({ kind: 'tell', text: 'He sits.' });
    expect(PHRASE.table).toBe('Sit down for it.');
  });
});
