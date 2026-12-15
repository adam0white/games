import { beforeAll, expect, it } from 'vitest';
import { type GameState, newGame, queueInput, type Said, step, watchFrom } from '../src/sim/dam.ts';
import { exportCurrent, importCurrent } from '../src/sim/run.ts';

/** Three nights. Bilal shows his lamp on the second and covers gauge rounds on the third. */
let s: GameState;
const heard: (Said & { night: number })[] = [];
const of = (who: Said['who'], text: string) => heard.filter((x) => x.who === who && x.text.includes(text));
let arrived: number | undefined;
beforeAll(() => {
  s = newGame(3, undefined, { edition: 'extended-2', dam: 'valley', outcomes: 'private-scenes-1' });
  const input = (value: Record<string, unknown>) => queueInput(s, value as never);
  while (s.night < 4 && s.phase !== 'end') {
    if (s.phase === 'dawn') {
      if (s.night === 3) break;
      input({ kind: 'next' });
      continue;
    }
    const m = s.minute - watchFrom(s.night);
    if (s.night === 2 && (m === 1 || m === 23)) input({ kind: 'talk', person: 'bilal' });
    if (s.night === 2 && m === 25) input({ kind: 'private', action: 'lamp' });
    if (s.night === 2 && m === 28)
      input({ kind: 'private', action: 'adjust-lamp', shape: 'boat', lamp: 'low' });
    if (s.night === 3 && m === 30) input({ kind: 'recruit' });
    if (m % 40 === 10) input({ kind: 'ask', keeper: 'dai', job: 'level' });
    if (s.board.level && s.board.level.value > 4.3 && m % 40 === 30)
      input({ kind: 'ask', keeper: 'dai', job: 'gate', target: 5, insist: true });
    const before = new Set(s.said);
    step(s);
    for (const x of s.said) if (!before.has(x)) heard.push({ ...x, night: s.night });
    if (s.night === 3 && s.keepers.some((k) => k.id === 'bilal' && k.on)) arrived ??= m;
  }
}, 240_000);

it('lets Bilal finish the walk and the briefing once he has agreed to come', () => {
  expect(of('bilal', 'I can come after my lamp repairs')).toHaveLength(1);
  expect(arrived).toBeGreaterThanOrEqual(78);
  expect(arrived).toBeLessThan(82);
  expect(of('bilal', 'I have arrived')).toHaveLength(1);
});

it('has each visitor’s line once, on the night it belongs to', () => {
  expect(of('nerys', 'turned down tea twice').map((x) => x.night)).toEqual([3]);
  expect(of('callum', 'tin of tea').map((x) => x.night)).toEqual([3]);
  expect(of('bilal', 'Hold it low').map((x) => x.night)).toEqual([2]);
  expect(s.privateScenes?.lamp.completedAt).toBeDefined();
});

it('opens a saved run that holds these lines', () => {
  const run = exportCurrent(s);
  expect(exportCurrent(importCurrent(structuredClone(run)))).toEqual(run);
}, 240_000);
