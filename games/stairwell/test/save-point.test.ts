import { expect, test } from 'vitest';
import type { Place } from '../src/sim/building-types.ts';
import { actBuilding, advanceBuildingMinute, openBuilding } from '../src/sim/hf-game.ts';
import { openTasks } from '../src/sim/hf-view.ts';
import { savePoint } from '../src/ui/save-point.ts';

test('a played day saves every finished job and tip, and only a few times an hour', () => {
  const s = openBuilding(453, 'stairwell@20');
  let saves = 0;
  let finished = 0;
  let tips = 0;
  let minutes = 0;
  while (s.phase === 'day') {
    const job = openTasks(s).find((task) => !task.custody && task.wrongDoor === undefined);
    const to: Place | undefined = job && !job.carried && job.pickup ? job.pickup : job?.place;
    if (to && !s.k.walk && s.k.busyTask === null && s.k.busyUntil <= s.minute && to !== s.k.at)
      actBuilding(s, { kind: 'go', to });
    const point = savePoint(s);
    const done = s.tasks.filter((task) => task.done !== undefined).length;
    const money = s.k.money;
    advanceBuildingMinute(s);
    minutes++;
    const saved = savePoint(s) !== point;
    if (saved) saves++;
    if (s.tasks.filter((task) => task.done !== undefined).length !== done) {
      finished++;
      expect(saved).toBe(true);
    }
    if (s.k.money !== money) {
      tips++;
      expect(saved).toBe(true);
    }
  }
  expect(finished).toBeGreaterThan(4);
  expect(tips).toBeGreaterThan(0);
  expect(saves / (minutes / 60)).toBeLessThan(6);
  console.info(`saves ${saves} in ${minutes} minutes, ${finished} jobs, ${tips} tips`);
});

test('an answered request, a promise and a learned secret are save points', () => {
  const s = openBuilding(453, 'stairwell@20');
  const changes: ((world: typeof s) => void)[] = [
    (world) => {
      const request = world.situations?.[0];
      if (!request) throw Error('This week has no request.');
      request.result = 1;
    },
    (world) => {
      (world.residents[0] as (typeof world.residents)[number]).word = 'yes';
    },
    (world) => {
      world.secrets['derya:visitor'] = 1;
    },
  ];
  // A contested request is planned on the second day.
  s.situations ??= [];
  if (!s.situations.length)
    s.situations.push({ kind: 'blame', people: ['derya', 'sevim'], opensAt: 2000, variant: 0 });
  for (const change of changes) {
    const point = savePoint(s);
    change(s);
    expect(savePoint(s)).not.toBe(point);
  }
});
