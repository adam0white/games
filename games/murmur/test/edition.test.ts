import { expect, it } from 'vitest';
import {
  anotherWeek,
  cardView,
  newGame,
  openMoment,
  optionsOf,
  queueInput,
  runToCard,
} from '../src/sim/game.ts';
import { willingness } from '../src/ui/presentation.ts';
import { packWeek, unpackWeek, weekLog } from '../src/ui/week-save.ts';
import { resumeMonday, saturdayHash } from './edition-checkpoints.ts';

// The other two state pins run with their matching transcripts in edition-render.test.ts.
// This policy has no transcript. Keep its full Saturday snapshots from ade826b2.
it('keeps the 0.15.0 first run through all three Saturdays', async () => {
  const hashes = [
    '3a1fdd90ef40efac7dbc9f97614b2e54d53c81642c649db552862358d084cc47',
    'bbd3ab84e286c1f6514cfca8248751b96b7384a667c2fcb4d6667b393a6e3394',
    'be4363ff872ad5cbb07854e225fb93e414252cd5803dde161e259e81778bd368',
  ] as const;
  const s = newGame(1019, '0.15.0');
  for (const [index, hash] of hashes.entries()) {
    if (index) anotherWeek(s);
    while (s.phase !== 'end') {
      runToCard(s);
      if (s.phase === 'evening') {
        if (s.day === 1) await resumeMonday(s);
        queueInput(s, { kind: 'next' });
        continue;
      }
      const m = openMoment(s);
      if (!m) continue;
      const option = optionsOf(s, m)[0];
      if (!option) throw Error('Missing choice.');
      queueInput(s, { kind: 'say', option: option.id });
    }
    expect(await saturdayHash(s, index, 'first')).toBe(hash);
  }
}, 300_000);

it.each([
  ['0.15.0', 'tap', 'truth'],
  ['0.16.0', 'unlikely', 'lie'],
] as const)(
  'shows the %s forecast after a Monday arguing with the pencil',
  async (version, label, outcome) => {
    const s = newGame(1000, version);
    for (const option of ['up', 'reply', 'talk', 'outside', 'walk', 'call', 'write']) {
      runToCard(s);
      queueInput(s, { kind: 'say', option, insist: option === 'walk' || option === 'write' });
      expect(s.answer?.chosen).toBe(option);
    }
    runToCard(s);
    expect(s.phase).toBe('evening');
    const saved = await unpackWeek(await packWeek(s), weekLog(s, 'monday', 0));
    if (!saved) throw Error('Monday did not open.');
    queueInput(saved, { kind: 'next' });
    runToCard(saved);
    const view = cardView(saved);
    expect(view?.id).toBe('late-2');
    const truth = view?.options.find((o) => o.id === 'truth');
    if (!truth) throw Error('Missing choice.');
    expect(willingness(truth.lean, truth.pushed)).toBe(label);
    queueInput(saved, { kind: 'say', option: 'truth' });
    expect(saved.answer?.chosen).toBe(outcome);
  },
  90_000,
);
