import { expect, it } from 'vitest';
import { THREATS } from './config.ts';
import { homesBehind } from './home-raid.ts';
import { catchLeaving } from './moments.ts';
import { applyInput, newGame, planNight, presentIds, stepMinute } from './night.ts';
import { offWatch, stakesOf } from './stakes.ts';
import type { WatchState } from './state.ts';

const could = (s: WatchState) => s.spawns.reduce((n, x) => n + THREATS[x.kind].takes, 0);

/** A dusk of the first winter with one wolf coming for the mill wall and nobody posted anywhere. */
function oneWolf(grain: number): WatchState {
  const s = newGame(5);
  applyInput(s, { k: 'start' });
  for (const id of presentIds(s)) applyInput(s, { k: 'post', watcher: id, post: null });
  s.grain = grain;
  s.spawns = [{ at: s.nightStart + 40, section: 'mill', kind: 'wolf', count: 1 }];
  return s;
}
function playNight(s: WatchState): void {
  applyInput(s, { k: 'begin' });
  while (s.phase === 'night') stepMinute(s);
}

it('sends the smallest raids on the first night and the largest on the last, where two kinds come', () => {
  const mean = [1, 2, 3, 4, 5, 6].map((night) => {
    let sacks = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s = newGame(seed);
      s.winterNight = night;
      planNight(s);
      sacks += could(s);
      if (night === s.winter.nights) {
        expect(new Set(s.spawns.map((x) => x.kind)).size).toBe(2);
        expect(s.warnedAlso).not.toBeNull();
        expect(s.warnedAlso).not.toBe(s.warned);
      }
    }
    return sacks / 20;
  });
  expect(mean[0]).toBeLessThan(6);
  for (const earlier of mean.slice(0, -1)) expect(earlier).toBeLessThan((mean[5] ?? 0) * 0.75);
});

it('a raider who finds grain takes it and leaves the homes alone', () => {
  const s = oneWolf(9);
  playNight(s);
  expect(s.grain).toBe(8);
  expect(s.dawn?.homes).toBeUndefined();
  expect(s.history.at(-1)?.result).toMatchObject({ crossed: 1, lost: 1, hurtAtHome: [] });
});

it('a raider who finds the granary empty hurts someone at home, and the dawn and the next dusk say so', () => {
  const s = oneWolf(0);
  const behind = homesBehind(s);
  const tonight = stakesOf(s, 4).tonight;
  expect(tonight).toContain('will find no grain and go for the homes');
  expect(tonight).toContain('Ada (west wall)');
  expect(Object.values(behind).flat()).toContain('lena');
  playNight(s);
  const result = s.history.at(-1)?.result;
  expect(result?.hurtAtHome).toHaveLength(1);
  const who = result?.hurtAtHome[0] ?? '';
  expect(s.community.people.find((p) => p.id === who)?.body.injuries.length).toBeGreaterThan(0);
  expect(s.yearGrain.hurtAtHome).toEqual([who]);
  expect(s.dawn?.homes?.[0]).toMatch(
    /^The granary was empty, so a wolf that crossed the mill wall got into .+ bit .+\.$/,
  );
  s.winterNight = 2;
  expect(stakesOf(s, 4).last).toMatch(
    /^Last night 1 raider got over the mill wall, where you posted nobody, and hurt .+ at home\.$/,
  );
});

it('a night breaks into two homes at most: by then the village is awake', () => {
  const s = oneWolf(0);
  s.spawns = [0, 1, 2, 3].map((i) => ({
    at: s.nightStart + 40 + i,
    section: 'mill',
    kind: 'wolf',
    count: 1,
  }));
  playNight(s);
  expect(s.history.at(-1)?.result).toMatchObject({ crossed: 4 });
  expect(new Set(s.history.at(-1)?.result?.hurtAtHome).size).toBe(2);
  // The reason is given once.
  expect(s.dawn?.homes?.map((x) => x.startsWith('The granary was empty'))).toEqual([true, false]);
});

it('says at dusk what the raid could take, and who is counted but does not stand watch', () => {
  const s = oneWolf(5);
  expect(stakesOf(s, 4)).toEqual({
    tonight: 'About 1 raider could take 1 sack of your 5.',
    last: null,
  });
  s.grain = 4;
  expect(stakesOf(s, 4).tonight).toContain('Spring needs 4.');
  s.grain = 1;
  expect(stakesOf(s, 4).tonight).toContain(
    'could take the last sack, then go for the homes. Spring already needs more: 4.',
  );
  expect(offWatch(s, presentIds(s))).toBe('Lena, Pell and Ada are children, so they do not stand watch.');
});

it('calls a leaving watcher back to the wall they are leaving, not to the one they were first asked to guard', () => {
  const s = oneWolf(9);
  applyInput(s, { k: 'post', watcher: 'samira', post: 'west-1' });
  applyInput(s, { k: 'begin' });
  for (const id of presentIds(s)) s.place[id] = 'village';
  s.place.samira = 'gate-1';
  catchLeaving(s, 'samira', 'flee', 'gate');
  expect(s.moment?.post).toBe('gate-1');
});
