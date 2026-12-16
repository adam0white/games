import { expect, it } from 'vitest';
import { boardDefaults, newGame, openAt, queueInput, step } from '../src/sim/kitchen.ts';
import { handoverHands, handoverNotice, skippedAccount, takeOverAt } from '../src/ui/first-party.ts';

it('a save without the hand-over record does not describe the current kitchen as inherited', () => {
  expect(handoverHands(undefined)).toBe('An experienced helper ran the service until you took over.');
  expect(
    handoverHands('An experienced helper ran the service until now. You are not cooking anything.'),
  ).toBe('An experienced helper ran the service until now. You are not cooking anything.');
});

it('names the time the player takes over before the doors open', () => {
  expect(handoverNotice(17 * 60 + 30, 20 * 60)).toBe(
    'The doors open at 17:30. An experienced helper runs your plan until 19:40, 20 minutes before the party. Then you run the pass.',
  );
});

it('says what the plan did in the time the player skipped', () => {
  const s = newGame(42, 'pass@21');
  queueInput(s, { kind: 'board', rows: boardDefaults(s) });
  const opened = s.till;
  queueInput(s, { kind: 'open' });
  const party = { at: openAt(1) + 110 };
  while (s.minute < takeOverAt(party)) step(s);
  const served = s.tickets.filter((t) => t.status === 'served').length;
  const left = s.tickets.filter((t) => t.status === 'walked').length;
  expect(served + left).toBeGreaterThan(0);
  const words = skippedAccount(s, opened, party.at);
  expect(words).toMatch(/^An experienced helper ran your plan until \d\d:\d\d\./u);
  expect(words).toContain(`${served || 'No'} table${served === 1 ? '' : 's'} ate, ${left || 'none'} left`);
  expect(words).toContain(`the till took ₺${(s.till - opened).toLocaleString('en')}.`);
  expect(words).toMatch(/ (is|are) at the (grill|cold side|dishes)|Nobody is at/u);
}, 300_000);
