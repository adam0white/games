import { expect, test } from 'vitest';
import type { Said } from '../src/sim/building-types.ts';
import { openBuilding } from '../src/sim/hf-game.ts';
import { activeContestedSituation } from '../src/sim/hf-situations.ts';
import { rOf } from '../src/sim/hf-view.ts';
import { NOTHING_NEW } from '../src/sim/news.ts';
import { PRIVATE_FACTS } from '../src/sim/stories.ts';
import { eveningLine, freshWords, shownLines } from '../src/ui/day-log.ts';
import { dayJournalRows } from '../src/ui/plain-guidance.ts';
import { wanted } from '../src/ui/playback.ts';

let n = 0;
const line = (at: number, text: string, kind: Said['kind'] = 'journal', who = 'narrator'): Said => ({
  at,
  who,
  kind,
  text,
  n: n++,
});
const day = () => {
  n = 0;
  return [
    line(450, 'Tarık is kind.', 'voice', 'hacer'),
    line(451, NOTHING_NEW.hacer, 'voice', 'hacer'),
    line(600, 'Sevim and Hacer talked on the step for a while.'),
    line(620, 'Tarık and Sevim were talking in flat 2. You could hear them.'),
    line(620, 'Sevim: Tarık is kind.', 'heard'),
    line(640, 'Hacer and Sevim were talking on the stairs. You could hear them.'),
    line(640, 'Hacer: Tarık is kind.', 'heard'),
    line(640, 'Hacer: A man comes to Derya’s door late at night.', 'heard'),
    line(660, 'Burak and Sevim were talking on the stairs. You could hear them.'),
    line(660, 'Sevim: Tarık is kind.', 'heard'),
    line(661, 'Sevim repeated your comments about Derya to her.', 'event'),
    line(661, 'Derya and Burak talked on the step for a while.'),
    line(661, 'Thank you. I could not have carried that order upstairs.', 'heard'),
    line(662, 'Burak had gone out. He will find the work done on coming home.'),
  ];
};

test('the log shows a meeting only for words the player has not heard from anybody', () => {
  expect(shownLines(day()).map(({ text }) => text)).toEqual([
    'Tarık is kind.',
    'Hacer and Sevim were talking on the stairs. You could hear them.',
    'Hacer: A man comes to Derya’s door late at night.',
    'Sevim repeated your comments about Derya to her.',
    'Thank you. I could not have carried that order upstairs.',
    'Burak had gone out. He will find the work done on coming home.',
  ]);
});

test('the plain morning line is shown once', () => {
  const morning = 'The bakery opens at seven. The building still needs its daily work.';
  const rows = [line(420, morning), line(1860, morning), line(1861, 'Water is off.')];
  expect(shownLines(rows).map(({ text }) => text)).toEqual([morning, 'Water is off.']);
});

test('Skip has nothing to stop for when everything was heard before', () => {
  const said = day();
  expect(freshWords(said, 3).map(({ n: at }) => at)).toEqual([7, 10, 12]);
  expect(freshWords(said.slice(0, 7), 3)).toEqual([]);
});

test('the rest of the talk is one line, in the evening', () => {
  const said = day();
  expect(eveningLine(said, 1139)).toBeUndefined();
  expect(eveningLine(said, 1140)?.text).toBe(
    'The neighbours stopped to talk 5 times today. Hacer and Sevim talked most often.',
  );
  const world = openBuilding(7);
  world.said = said;
  world.minute = 1200;
  expect(dayJournalRows(world).filter(({ said: row }) => /stopped to talk/.test(row.text))).toHaveLength(1);
});

test('a request says when one favour is not enough, in their own words', () => {
  const world = openBuilding(7);
  world.situations = [
    { kind: 'door', people: ['hacer', 'derya'], opensAt: world.minute - 200, variant: 0, result: 1 },
    { kind: 'loan', people: ['hacer', 'derya'], opensAt: world.minute, variant: 0 },
  ];
  const hacer = rOf(world, 'hacer');
  hacer.memories = [{ at: world.minute - 5, kind: 'crossed', of: world.minute - 200 }];
  const cost = () => activeContestedSituation(world)?.choices[0].cost ?? '';
  expect(cost()).not.toContain('for this alone');
  hacer.word = 'no';
  expect(cost()).toContain('Hacer will still not promise you a vote for this alone: “');
  for (let i = 0; i < 7; i++) hacer.memories.push({ at: world.minute, kind: 'sat' });
  expect(cost()).not.toContain('for this alone');
});

test('a note from Rıza stays for its own day and the next morning only', () => {
  const world = openBuilding(7);
  world.said = [line(673, 'About the parcel.', 'margin'), line(1260, 'Before you sleep.', 'margin')];
  const notes = (minute: number) => {
    world.minute = minute;
    return dayJournalRows(world).map(({ said }) => said.text);
  };
  expect(notes(700)).toEqual(['About the parcel.', 'Before you sleep.']);
  expect(notes(1440 + 420)).toEqual(['Before you sleep.']);
  expect(notes(2880 + 420)).toEqual([]);
});

test('Skip stops for a person coming home only while there is something to do with them', () => {
  const world = openBuilding(7);
  const hacer = rOf(world, 'hacer');
  const at = (day: number) => {
    world.minute = (day - 1) * 1440 + 600;
    hacer.newsDay = day;
  };
  for (const day of [1, 3, 8, 10, 22]) {
    at(day);
    expect(wanted(world, hacer)).toBe(false);
  }
  for (const day of [4, 6, 11, 27]) {
    at(day);
    expect(wanted(world, hacer)).toBe(true);
  }
  at(3);
  hacer.newsDay = 0;
  expect(wanted(world, hacer)).toBe(true);
  world.said = [line(world.minute - 60, 'Thank you.', 'voice', 'hacer')];
  expect(wanted(world, hacer)).toBe(false);
});

test('private help is offered by Skip only while the person is at home and seven o’clock has not come', () => {
  const world = openBuilding(7);
  const burak = rOf(world, 'burak');
  world.month = { helped: {} } as never;
  world.secrets[PRIVATE_FACTS.burak] = world.minute;
  burak.newsDay = 16;
  world.minute = 15 * 1440 + 1000;
  expect(wanted(world, burak)).toBe(true);
  world.minute = 15 * 1440 + 1130;
  expect(wanted(world, burak)).toBe(false);
});
