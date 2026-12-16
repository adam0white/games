/** A cook asked during a bathroom visit or a prayer answers, and the visit does not start again. */
import { expect, it } from 'vitest';
import { advance } from '../src/sim/host-policy.ts';
import { cookOf, type GameState, hints, newGame, personOf, queueInput, step } from '../src/sim/kitchen.ts';

function untilVisit(id: 'selim' | 'dilek', visit: 'toilet' | 'pray'): GameState {
  if (visit === 'toilet') {
    // Nobody needs the bathroom on the first nights, so Dilek is given the need here.
    const s = newGame(42);
    while (s.phase !== 'service') advance(s, 'none');
    cookOf(s, id).detour = { why: 'bathroom', at: s.minute };
    step(s);
    return s;
  }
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
  ['dilek', 'toilet', 'cold', false],
  ['selim', 'pray', 'grill', false],
  ['dilek', 'toilet', 'grill', true],
  ['selim', 'pray', 'cold', true],
] as const)(
  'lets %s finish (%s) when asked to work at %s, also when the chef insists (%s)',
  (id, visit, station, insist) => {
    const s = untilVisit(id, visit);
    const { startedAt, endsAt } = personOf(s, id).activity ?? {};
    const heard = s.said.length;
    expect(hints(s, id, insist, station)[0]?.verdict).toBe('deferred');
    queueInput(s, { kind: 'ask', cook: id, verb: station, insist });
    step(s);
    expect(s.said.slice(heard).some((line) => line.who === id)).toBe(true);
    const now = personOf(s, id).activity;
    if (now?.affordanceId === visit) expect(now).toMatchObject({ startedAt, endsAt });
    expect(now?.affordanceId).toBe(visit);
    // Afterwards the request is answered, and nobody had to ask again.
    for (let i = 0; i < 14 && personOf(s, id).activity?.affordanceId !== station; i++) step(s);
    expect(personOf(s, id).activity?.affordanceId).toBe(station);
  },
  60_000,
);
