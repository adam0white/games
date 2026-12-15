import { expect, it } from 'vitest';
import { newGame, openMoment, optionsOf, queueInput, runToCard, step } from '../src/sim/game.ts';
import type { GameState } from '../src/sim/types.ts';
import { momentRecords, recordsCache } from '../src/ui/journal.ts';

function firstOption(s: GameState): string {
  const m = openMoment(s);
  return m ? (optionsOf(s, m)[0]?.id ?? '') : '';
}

// The app used to replay the whole week from Monday on every journal change (seconds by midweek). The resumable
// replay must give exactly the records of a full replay at every point, without starting over.
it('resumes the journal records and matches a full replay at every card of a played week', () => {
  const s = newGame(17);
  const cache = recordsCache();
  let cards = 0;
  // Monday to Wednesday covers taps, holds, silence, timeouts and two evening page turns.
  for (let i = 0; i < 80 && s.phase !== 'end' && s.day <= 3; i++) {
    if (s.phase === 'evening') queueInput(s, { kind: 'next' });
    runToCard(s);
    expect(cache.get(s)).toEqual(momentRecords(s));
    if (!s.card) continue;
    cards += 1;
    if (i % 4 === 0) queueInput(s, { kind: 'quiet' });
    else if (i % 4 === 3) {
      const closes = s.card.closesAt;
      while (s.card && s.minute <= closes) step(s);
    } else queueInput(s, { kind: 'say', option: firstOption(s), insist: i % 4 === 2 });
    expect(cache.get(s)).toEqual(momentRecords(s));
    for (let k = 0; k < 7 && s.phase === 'day'; k++) step(s);
  }
  expect(cards).toBeGreaterThan(15);
  expect(cache.rebuilds()).toBe(1);
  // A different game starts over.
  const other = newGame(18);
  runToCard(other);
  expect(cache.get(other)).toEqual(momentRecords(other));
  expect(cache.rebuilds()).toBe(2);
}, 300_000);
