import { expect, it } from 'vitest';
import { parseBatch } from '../../../lab/apps/site/src/lab/core.ts';
import { CALL_IDS, callScreen } from '../src/campaign/call/rules.ts';
import { CARDS, EID_SCENES, PARTS_OF_MONTH } from '../src/campaign/halil/cards.ts';
import { monthScreen } from '../src/campaign/halil/record.ts';
import { weekOf } from '../src/sim/game.ts';
import { STORY_LAST_DAY, WEEK_TWO_LAST_DAY } from '../src/sim/moments.ts';
import { playScreenName } from '../src/ui/presentation.ts';

function parses(kind: 'scr' | 'ms', names: readonly string[]) {
  for (const name of names) {
    const e = [[kind, 100, name]];
    const result = parseBatch(JSON.stringify({ v: 1, g: 'murmur', s: 'session1', vp: 'phone', e }));
    expect(result.ok && result.batch.e, name).toEqual(e);
  }
}

it('keeps the title, menu, day, evening and ending labels of all three weeks', () => {
  const days = Array.from({ length: STORY_LAST_DAY }, (_, i) => i + 1);
  parses('scr', [
    'title',
    'back page',
    'ending',
    ...[WEEK_TWO_LAST_DAY, STORY_LAST_DAY].map((day) => `week ${weekOf(day)}: ending`),
    ...days.flatMap((day) => [playScreenName(day), playScreenName(day, true)]),
  ]);
  parses('ms', ['ending reached', 'week kept', 'week slipped', ...days.map((day) => `day ${day} done`)]);
});

it('keeps every month and phone call page label', () => {
  parses('scr', [
    'halil: menu',
    'halil: saved month unavailable',
    monthScreen({ kind: 'eid-open' }),
    monthScreen({ kind: 'last' }),
    ...PARTS_OF_MONTH.filter(({ ramadan }) => ramadan > 0).flatMap(({ part }) => [
      monthScreen({ kind: 'open', part }),
      monthScreen({ kind: 'evening', part }),
    ]),
    ...CARDS.flatMap((card) => [
      monthScreen({ kind: 'card', card }),
      monthScreen({ kind: 'after', card }),
      monthScreen({ kind: 'own', part: card.part, cards: [card] }),
    ]),
    ...EID_SCENES.flatMap((scene) => [
      monthScreen({ kind: 'eid-ask', ...scene }),
      monthScreen({ kind: 'eid', ...scene }),
    ]),
    ...(['delivery', 'collection'] as const).flatMap((variant) => [
      callScreen(variant, { kind: 'open' }),
      callScreen(variant, { kind: 'last' }),
      ...CALL_IDS.flatMap((id) => [
        callScreen(variant, { kind: 'card', id }),
        callScreen(variant, { kind: 'after', id }),
      ]),
    ]),
  ]);
});

it('drops undeclared names without dropping the event', () => {
  const result = parseBatch(
    JSON.stringify({ v: 1, g: 'murmur', s: 'session1', e: [['scr', 100, 'week 3 day 1: A player note']] }),
  );
  expect(result.ok && result.batch.e).toEqual([['scr', 100]]);
});
