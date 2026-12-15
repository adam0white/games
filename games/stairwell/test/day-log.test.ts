import { expect, test } from 'vitest';
import type { Said } from '../src/sim/building-types.ts';
import { openBuilding } from '../src/sim/hf-game.ts';
import { activeContestedSituation } from '../src/sim/hf-situations.ts';
import { rOf } from '../src/sim/hf-view.ts';
import { eveningLine, freshWords, shownLines } from '../src/ui/day-log.ts';
import { dayJournalRows } from '../src/ui/plain-guidance.ts';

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
    line(600, 'Sevim and Hacer talked on the step for a while.'),
    line(620, 'Tarık and Sevim were talking in flat 2. You could hear them.'),
    line(620, 'Sevim: Tarık is kind.', 'heard'),
    line(640, 'Hacer and Sevim were talking on the stairs. You could hear them.'),
    line(640, 'Hacer: Tarık is kind.', 'heard'),
    line(640, 'Hacer: A man comes to Derya’s door late at night.', 'heard'),
    line(660, 'Burak and Sevim were talking on the stairs. You could hear them.'),
    line(660, 'They repeated the same stories.', 'heard'),
    line(661, 'Sevim repeated your comments about Derya to her.', 'event'),
    line(662, 'Burak had gone out. He will find the work done on coming home.'),
  ];
};

test('the log shows a meeting only for words the player has not heard from anybody', () => {
  expect(shownLines(day()).map(({ text }) => text)).toEqual([
    'Tarık is kind.',
    'Hacer and Sevim were talking on the stairs. You could hear them.',
    'Hacer: A man comes to Derya’s door late at night.',
    'Sevim repeated your comments about Derya to her.',
    'Burak had gone out. He will find the work done on coming home.',
  ]);
});

test('Skip has nothing to stop for when everything was heard before', () => {
  const said = day();
  expect(freshWords(said, 2).map(({ n: at }) => at)).toEqual([6, 9]);
  expect(freshWords(said.slice(0, 6), 2)).toEqual([]);
});

test('the rest of the talk is one line, in the evening', () => {
  const said = day();
  expect(eveningLine(said, 1139)).toBeUndefined();
  expect(eveningLine(said, 1140)?.text).toBe(
    'The neighbours stopped to talk 4 times today. Hacer and Sevim talked most often.',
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
