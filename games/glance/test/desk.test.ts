// @vitest-environment happy-dom
import { beforeEach, expect, it } from 'vitest';
import { type GameState, keeperOf, newGame, type Report, watchFrom } from '../src/sim/dam.ts';
import { doing, feedLines, innDoing, people, printed, tiles, treeRow } from '../src/ui/desk.ts';

let s: GameState;
beforeEach(() => {
  s = newGame(7);
});
const draw = (html: string) => {
  document.body.innerHTML = html;
  return document.body;
};
const report = (over: Partial<Report>): Report => ({
  at: s.minute,
  wrote: s.minute,
  who: 'dai',
  gauge: 'level',
  value: 4.2,
  truth: 4.2,
  conf: 0.8,
  clarity: 0.8,
  cause: 'fresh',
  skipped: false,
  ...over,
});

it.each([1, 2, 3, 4, 5])(
  'shows three tiles at most on night %s, each with a figure and a reader',
  (night) => {
    s.night = night;
    s.minute = watchFrom(night);
    s.board.level = report({});
    s.board.weir = report({ gauge: 'weir', value: 1.2 });
    s.board.bridge = report({ gauge: 'bridge', who: 'nerys', value: 3 });
    const all = [...draw(tiles(s, null)).querySelectorAll('.gauge')];
    expect(all.length).toBe(night === 1 ? 2 : 3);
    expect(all[0]?.textContent).toContain('4.2');
    expect(all[0]?.textContent).toContain('Dai 22:00');
    expect(document.querySelector('[data-g=weir]')).toBeNull();
  },
);

it('names the steps by what they mean', () => {
  expect([2, 4, 5, 6].map((value) => printed(report({ gauge: 'bridge', value }), 'bridge'))).toEqual([
    'step 2',
    'step 4',
    'lane',
    'square',
  ]);
});

it('says the phone is off the hook only after a call has found it so', () => {
  s.night = 3;
  s.nerys.phoneOff = true;
  expect(innDoing(s)).toBe('at the inn');
  s.nerys.calls = 1;
  expect(innDoing(s)).toBe('phone off the hook');
  expect(draw(people(s, null)).querySelectorAll('.chip')).toHaveLength(3);
});

it('offers to clear the tree on the desk itself, with the time it takes', () => {
  expect(treeRow(s)).toBe('');
  s.night = 4;
  s.treeKnown = true;
  s.water.blocked = true;
  const row = draw(treeRow(s));
  expect(row.textContent).toContain('25 minutes');
  expect([...row.querySelectorAll('[data-clear]')].map((b) => b.textContent)).toEqual([
    'Send Dai',
    'Send Callum',
  ]);
  keeperOf(s, 'callum').job = {
    job: 'clear',
    from: 'hut',
    to: 'gate',
    walk: 3,
    startedAt: s.minute,
    progress: 0,
    skip: false,
  };
  expect(draw(treeRow(s)).textContent).toContain('Callum is clearing the tree');
  expect(document.querySelector('button')).toBeNull();
});

it('shows tonight’s radio from its first line, oldest first', () => {
  s.said.unshift({ at: 100, who: 'dai', text: 'An old night.', kind: 'answer' });
  const lines = feedLines(s);
  expect(lines.some((x) => x.text === 'An old night.')).toBe(false);
  expect(lines.length).toBe(s.said.length - 1);
});

it('does not give away that a keeper is only copying the last figure', () => {
  s.minute = watchFrom(1) + 30;
  const job = {
    job: 'level' as const,
    from: 'hut' as const,
    to: 'staff' as const,
    walk: 0,
    startedAt: s.minute,
    progress: 0,
  };
  keeperOf(s, 'dai').job = { ...job, skip: false };
  const walking = doing(s, 'dai');
  keeperOf(s, 'dai').job = { ...job, to: 'hut', skip: true };
  expect(doing(s, 'dai')).toBe(walking);
  expect(walking).toMatch(/reading the level, back 22:3/);
});
