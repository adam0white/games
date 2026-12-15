/** A cook asked during a bathroom visit or a prayer answers, and the visit does not start again. */
import { expect, it } from 'vitest';
import { advance } from '../src/sim/host-policy.ts';
import { type GameState, newGame, personOf, queueInput, step } from '../src/sim/kitchen.ts';

function untilVisit(id: 'selim' | 'dilek', visit: 'toilet' | 'pray'): GameState {
  for (const seed of [42, 7, 99, 1, 2, 3, 4, 5]) {
    const s = newGame(seed);
    for (let i = 0; i < 4000 && s.night < 3; i++) {
      const activity = personOf(s, id).activity;
      if (s.phase === 'service' && activity?.affordanceId === visit && activity.endsAt - s.minute > 2)
        return s;
      advance(s, 'ask');
    }
  }
  throw new Error(`No ${visit} visit in the first two nights of eight stories`);
}

it.each([
  ['dilek', 'toilet', 'cold'],
  ['selim', 'pray', 'grill'],
] as const)(
  'lets %s finish (%s) when asked to work',
  (id, visit, station) => {
    const s = untilVisit(id, visit);
    const { startedAt, endsAt } = personOf(s, id).activity ?? {};
    const heard = s.said.length;
    queueInput(s, { kind: 'ask', cook: id, verb: station, insist: false });
    step(s);
    expect(s.said.slice(heard).some((line) => line.who === id)).toBe(true);
    const now = personOf(s, id).activity;
    if (now?.affordanceId === visit) expect(now).toMatchObject({ startedAt, endsAt });
    expect(now?.affordanceId).toBe(visit);
  },
  60_000,
);
