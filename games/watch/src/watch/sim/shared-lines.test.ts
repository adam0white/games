/** Nobody in the village says a sentence that another has said in the same winter. */
import { expect, it } from 'vitest';
import { SECTION_IDS, WATCHERS } from './config.ts';
import { ANY_LINES, fill, NIGHT_WORDS, OWN_LINES, ownWords } from './own-words.ts';
import { publicFixture } from './public-fixture.ts';
import { emptyTally, type NightNote, type WatchState } from './state.ts';
import { TOPICS, talk } from './talk.ts';
import { dawnVoices } from './voices.ts';

const KINDS: NightNote['kind'][] = [
  'fled',
  'home',
  'slept',
  'dozed',
  'froze',
  'bitten',
  'downed',
  'carried',
  'carrier',
  'commanded',
  'shaken',
  'together',
  'woken',
  'refused',
];
const NAMES = /Tamar of the Wall|Tamar|Kian|Samira|Idris|Danyal|Meryem|Ada|Lena|Pell/g;

/** Sentences with the names, the walls and the raider taken out, so a swapped name does not hide a shared line. */
function sentences(text: string): string[] {
  return text
    .replace(NAMES, '*')
    .replace(/the (west|mill|east) wall|the Gate/gi, '#')
    .replace(/a (wolf|thief)\b/gi, '~')
    .split(/(?<=[.!?])[”"]?\s+[“"]?/)
    .map((x) => x.replace(/[“”"]/g, '').trim().toLowerCase())
    .filter((x) => x.split(/\s+/).length > 2);
}

/** A night made of notes: what each person did, drawn from the seed. */
function aNight(s: WatchState, next: () => number): void {
  s.notes = [];
  s.tally = emptyTally(s.grain);
  s.tokens = [];
  const at = (xs: readonly string[]) => xs[Math.floor(next() * xs.length)] as string;
  for (const { id } of WATCHERS) {
    const section = at(SECTION_IDS) as (typeof SECTION_IDS)[number];
    s.place[id] = next() < 0.7 ? `${section}-1` : 'home';
    const n = Math.floor(next() * 3);
    for (let i = 0; i < n; i++) {
      const kind = at(KINDS) as NightNote['kind'];
      const other = WATCHERS.filter((w) => w.id !== id)[Math.floor(next() * 5)]?.id;
      s.notes.push({
        minute: s.minute - 60 - i,
        who: id,
        kind,
        section,
        ...(other && ['carried', 'carrier', 'together'].includes(kind) ? { other } : {}),
        ...(kind === 'home' && next() < 0.7 ? { beast: next() < 0.5 ? 'wolf' : 'thief' } : {}),
      });
    }
    if (next() < 0.3) s.tally.heroes[section].push(id);
    if (next() < 0.2) s.tally.got[section] = { wolf: 1 };
  }
}

it('uses no line for two people in one winter, over 60 winters', () => {
  const shared: string[] = [];
  let heard = 0;
  const base = publicFixture();
  for (let seed = 1; seed <= 60; seed++) {
    const s = base;
    s.seed = seed;
    // A new winter.
    s.spoken = [];
    let x = seed * 7919;
    const next = () => {
      x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff;
      return (x >>> 8) / 0x7fffff;
    };
    const by = new Map<string, string>();
    const hear = (who: string, text: string) => {
      for (const line of sentences(text)) {
        heard += 1;
        const first = by.get(line);
        if (first !== undefined && first !== who) shared.push(`${first} and ${who}: ${line}`);
        by.set(line, who);
      }
    };
    for (let night = 1; night <= 6; night++) {
      s.night = night;
      aNight(s, next);
      for (const v of dawnVoices(s).voices) hear(v.who, v.text);
      s.talks = { left: 12, said: [], asked: [], discovered: WATCHERS.map((w) => w.id) };
      for (const { id } of WATCHERS)
        for (const topic of TOPICS.filter((t) => t !== 'gate'))
          if (next() < 0.5 && talk(s, id, topic)) hear(id, s.talks.said.at(-1)?.text ?? '');
    }
  }
  expect(heard).toBeGreaterThan(5000);
  expect([...new Set(shared)]).toEqual([]);
});

it('has no sentence that two founders own, by day or by night', () => {
  const owners = new Map<string, string>();
  const shared: string[] = [];
  const claim = (who: string, line: string) => {
    const plain = line
      .replace(/\{(at|home)\}/gi, 'the west wall')
      .replace(/\{x\}/gi, 'Kian')
      .replace(/\{kids\}/gi, 'my children Lena and Pell')
      .replace(/\{beast\}/gi, 'a wolf')
      .replace(/\{are\}/g, 'are')
      .replace(/\{(he|him|his)\}/gi, 'he');
    for (const x of sentences(plain)) {
      const first = owners.get(x);
      if (first !== undefined && first !== who) shared.push(`${first} and ${who}: ${x}`);
      owners.set(x, who);
    }
  };
  for (const [who, lines] of Object.entries(OWN_LINES))
    for (const line of Object.values(lines).flat()) claim(who, line);
  for (const [who, words] of Object.entries(NIGHT_WORDS))
    for (const line of Object.values(words)) claim(who, line);
  // Each line for the later arrivals goes to one speaker, so each must stand apart from all others.
  for (const line of Object.values(ANY_LINES).flat()) claim(`the line “${line}”`, line);
  expect(shared).toEqual([]);
});

it('gives a shared line to the first who says it, and silence to whoever comes after the last one', () => {
  const s = publicFixture();
  const said = ['one', 'two', 'three', 'four', 'five', 'six'].map((who) => ownWords(s, who, 'long'));
  const words = said.filter((x) => x !== null);
  expect(new Set(words).size).toBe(words.length);
  expect(words).toHaveLength(ANY_LINES.long?.length ?? 0);
  expect(said.at(-1)).toBeNull();
  // The first speaker still has a line, and it is the same person's again.
  expect(ownWords(s, 'one', 'long')).toBe(said[0]);
});

it('says that they were sent when the Keeper sent them to bed, and not that they left', () => {
  const s = publicFixture();
  const note: NightNote = { minute: s.minute - 60, who: 'samira', kind: 'slept', section: 'west' };
  s.notes = [note];
  s.nightRecords = [
    {
      nightStart: s.nightStart,
      by: 'samira',
      who: 'samira',
      kind: 'down',
      answer: 'begun',
    } as NonNullable<WatchState['nightRecords']>[number],
  ];
  const own = (situation: 'sent' | 'slept') =>
    (OWN_LINES.samira?.[situation] ?? []).map((line) => fill(line, { at: 'the west wall' }));
  const heard = () => dawnVoices(s).voices.find((v) => v.who === 'samira')?.text ?? '';
  expect(own('sent').some((line) => heard().includes(line))).toBe(true);
  s.nightRecords = [];
  s.spoken = [];
  const unsent = heard();
  expect(own('sent').some((line) => unsent.includes(line))).toBe(false);
  expect(own('slept').some((line) => unsent.includes(line))).toBe(true);
});
