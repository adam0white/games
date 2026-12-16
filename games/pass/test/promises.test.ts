/**
 * A promise holds. A cook who says “until 22:00” is at that station in every minute until 22:00, or away for something
 * the player was told about first or allowed. Read from what the cooks say and where they are, not from the rules.
 */
import { expect, it } from 'vitest';
import { nightStart } from '../src/sim/campaign.ts';
import { advance } from '../src/sim/host-policy.ts';
import {
  boardDefaults,
  cookOf,
  coverLine,
  FEW_PLATES,
  type GameState,
  newGame,
  offersFor,
  personOf,
  queueInput,
  step,
} from '../src/sim/kitchen.ts';

const MEAL = 20;
const NAMED = /bathroom|prayer|eat|meal|supper|food|toilet|go in five/iu;

/** Plays one night without help. Returns each minute in which a cook broke a promise without a word. */
function broken(s: GameState): string[] {
  queueInput(s, { kind: 'board', rows: boardDefaults(s) });
  queueInput(s, { kind: 'open' });
  const faults: string[] = [];
  const left = new Map<string, number>();
  const agreed = (s.board?.rows ?? []).filter((r) => r.accepted);
  const close = nightStart(s.night) + 22 * 60;
  while (s.phase === 'service' && s.minute < close - 1) {
    step(s);
    // The player lets everybody go who asks, and answers nothing else.
    if (s.request?.state === 'asking') queueInput(s, { kind: 'answer', choice: 'yes' });
    for (const row of agreed) {
      const doing = personOf(s, row.cook).activity?.affordanceId ?? 'nothing';
      const clock = s.minute - nightStart(s.night);
      if (doing === row.station || cookOf(s, row.cook).gone) {
        left.delete(row.cook);
        continue;
      }
      if (clock >= row.breakAt && clock <= row.breakAt + MEAL) continue;
      // The call that the player allowed, and the minute in which it starts.
      if (s.request?.state === 'yes' && s.request.who === row.cook && s.minute - s.request.at <= 8) continue;
      const since = left.get(row.cook) ?? s.minute;
      left.set(row.cook, since);
      // Told some minutes before, by the cook, in words that name the reason.
      const told = s.said.some(
        (x) => x.who === row.cook && x.at < since - 2 && x.at >= since - 12 && NAMED.test(x.text),
      );
      if (!told || s.minute - since > 14)
        faults.push(
          `${row.cook} ${Math.floor(clock / 60)}:${String(Math.round(clock % 60)).padStart(2, '0')} ${doing}`,
        );
    }
  }
  return faults;
}

it('holds every promise of the first night, on six kitchens', { timeout: 240_000 }, () => {
  let promises = 0;
  for (const seed of [1, 7, 42, 1000, 1004, 1009]) {
    const s = newGame(seed);
    expect(broken(s), `kitchen ${seed}`).toEqual([]);
    promises += s.board?.rows?.filter((r) => r.accepted).length ?? 0;
  }
  // Most cooks agree to the plan, so there is something to hold.
  expect(promises).toBeGreaterThan(8);
});

it('sends nobody to wash beside a full stack of plates, unless the chef asks', { timeout: 120_000 }, () => {
  const s = newGame(42);
  while (s.night < 2) advance(s, 'none');
  queueInput(s, { kind: 'board', rows: boardDefaults(s) });
  queueInput(s, { kind: 'open' });
  let looked = 0;
  while (s.phase === 'service') {
    for (const id of ['selim', 'dilek']) {
      const washing = personOf(s, id).activity?.affordanceId === 'dish';
      if (cookOf(s, id).gone || cookOf(s, id).promise?.station === 'dish' || washing) continue;
      const offered = offersFor(s, id).some((offer) => offer.id === 'dish');
      if (s.plates.clean > FEW_PLATES) {
        looked += 1;
        expect(offered, `${id} at ${s.minute % 1440}, ${s.plates.clean} clean`).toBe(false);
      }
    }
    step(s);
  }
  expect(looked).toBeGreaterThan(100);
});

it('names the same hour before and after a cook is asked to stay at their own station', {
  timeout: 30_000,
}, () => {
  const s = newGame(7);
  queueInput(s, { kind: 'board', rows: boardDefaults(s).map((row) => ({ ...row, breakAt: 1260 })) });
  queueInput(s, { kind: 'open' });
  step(s);
  step(s);
  expect(coverLine(s, 'dilek')).toContain('until 22:00');
  queueInput(s, { kind: 'ask', cook: 'dilek', verb: 'cold' });
  step(s);
  expect(coverLine(s, 'dilek')).toContain('until 22:00');
});
