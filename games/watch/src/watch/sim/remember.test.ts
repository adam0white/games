/** A farewell and the thaw's reckoning tell only of things that happened. */
import { expect, it } from 'vitest';
import { die } from './actor-life.ts';
import { DAY } from './config.ts';
import { ageOf, living, readDeaths, starve } from './life.ts';
import { personOf } from './people.ts';
import { keepDeeds, keepWorks, reckoning } from './remember.ts';
import { WatchRun } from './run.ts';
import type { WatchState } from './state.ts';

const worked = (personId: string, action = 'gather stones', status = 'completed') => ({
  kind: 'finish',
  action,
  personId,
  status,
});
function village(): { run: WatchRun; s: WatchState; lose: (id: string) => void } {
  const run = new WatchRun(7);
  const s = run.state;
  run.input({ k: 'start' });
  return {
    run,
    s,
    lose: (id) => {
      const p = personOf(s, id);
      if (!p) throw new Error(`${id} is not here.`);
      die(p);
      s.actorEvents = [];
      readDeaths(s, []);
    },
  };
}

it('says who the dead were, what they did, and what a survivor shares with them', () => {
  const { s, lose } = village();
  s.winterNight = 2;
  s.notes = [
    { minute: s.minute, who: 'kian', kind: 'carrier', other: 'tamar', section: 'east' },
    { minute: s.minute, who: 'tamar', kind: 'carried', other: 'kian', section: 'east' },
    { minute: s.minute, who: 'tamar', kind: 'bitten', section: 'east' },
  ];
  keepDeeds(s);
  // Twice in one day is one day, and work that was broken off is not told.
  keepWorks(s, [worked('tamar'), worked('tamar'), worked('tamar', 'play', 'interrupted')]);
  lose('tamar');
  const [f] = s.farewells;
  expect(s.farewells).toHaveLength(1);
  expect(f?.text).toBe(s.chronicle.findLast((l) => l.kind === 'death')?.text);
  expect(f?.did).toEqual([
    'Was carried down from the wall by Kian on the second night.',
    'Was bitten by a wolf at the east wall on the second night.',
    'Gathered stones for the wall on one day.',
  ]);
  expect(f?.memory?.who).toBe('Kian');
  expect(f?.memory?.text).toMatch(/^I carried Tamar.* down from the wall on the second night\.$/);
  readDeaths(s, [{ kind: 'died', personId: 'tamar' }]);
  expect(s.farewells).toHaveLength(1);
});

it('shares a day’s work only with someone who did it on that day, and never with the dead', () => {
  const { s, lose } = village();
  s.minute += DAY;
  keepWorks(s, [worked('tamar'), worked('kian')]);
  s.minute += DAY;
  keepWorks(s, [worked('kian'), worked('samira')]);
  lose('kian');
  expect(s.farewells[0]?.memory).toEqual({
    who: 'Samira',
    text: 'Kian and I both gathered stones for the wall on his last day.',
  });
  lose('samira');
  // Kian is dead, and Tamar was not there that day.
  expect(s.farewells[1]?.memory?.who).not.toBe('Kian');
  expect(s.farewells[1]?.memory?.text ?? '').not.toContain('gathered stones');
});

it('counts at the thaw who lived, who died, who left and who came', () => {
  const { s, lose } = village();
  const here = living(s).map((p) => p.id);
  s.wintered = here.filter((id) => id !== 'kian');
  keepWorks(s, [worked('samira')]);
  lose('tamar');
  const r = reckoning(s);
  expect(r.died.map((f) => f.who)).toEqual(['tamar']);
  expect(r.came).toEqual(['Kian']);
  expect(r.lived.find((x) => x.who === 'Samira')?.text).toBe('“I gathered stones for the wall on one day.”');
  // Whoever did nothing that was kept is named, and not given words.
  expect(r.lived.length + r.also.length).toBe(here.length - 2);
  expect(r.also).not.toContain('Samira');
});

it('tells a ward of a guardian, not of a parent', () => {
  const { s, lose } = village();
  s.wintered = living(s).map((p) => p.id);
  lose('kian');
  expect(s.farewells[0]?.were.join(' ')).not.toContain('Parent of');
  expect(reckoning(s).lived.find((x) => x.who === 'Ada')?.text).toBe(
    '“I lost Kian, who looked after me, this winter.”',
  );
});

it('says that hunger took someone in the spring, not in the winter', () => {
  const { s } = village();
  s.wintered = living(s).map((p) => p.id);
  const samira = personOf(s, 'samira');
  if (!samira) throw new Error('Samira is not here.');
  starve(s, samira);
  expect(reckoning(s).lived.find((x) => x.who === 'Lena')?.text).toBe(
    '“I lost my mother, Samira, to hunger in the spring.”',
  );
  expect(
    reckoning(s)
      .lived.map((x) => x.text)
      .join(),
  ).not.toContain('this winter');
});

it('never gives two people the same sentence at the thaw', () => {
  const { s, lose } = village();
  s.wintered = living(s).map((p) => p.id);
  // Three who can speak and are kin to nobody lost here become Samira's children, with Lena.
  const others = living(s).filter((p) => ageOf(p, s.minute) >= 4 && !['samira', 'lena'].includes(p.id));
  lose('samira');
  const kin = s.farewells[0]?.kin;
  if (!kin) throw new Error('Samira had no kin.');
  kin.spouses = [];
  kin.parents = [];
  kin.wards = [];
  kin.children = ['lena', ...others.slice(0, 2).map((p) => p.id)];
  const r = reckoning(s);
  const of = r.lived.map((x) => x.text).filter((x) => x.includes('mother'));
  expect(of).toEqual(['“I lost my mother, Samira, this winter.”', '“Samira was my mother too.”']);
  // The third is named, and everyone is told of once.
  expect(new Set(r.lived.map((x) => x.text)).size).toBe(r.lived.length);
  expect(r.lived.length + r.also.length).toBe(living(s).length);
});

it('tells of the wall first, then of a loss, and counts the work of two people at most', () => {
  const { s, lose } = village();
  s.wintered = living(s).map((p) => p.id);
  s.winterNight = 2;
  s.notes = [
    { minute: s.minute, who: 'kian', kind: 'together', other: 'tamar', section: 'east' },
    { minute: s.minute, who: 'kian', kind: 'bitten', section: 'east' },
  ];
  keepDeeds(s);
  keepWorks(
    s,
    ['gather stones', 'chores', 'play', 'mend'].flatMap((a) => living(s).map((p) => worked(p.id, a))),
  );
  lose('samira');
  const r = reckoning(s);
  const of = (who: string) => r.lived.find((x) => x.who === who)?.text;
  expect(of('Kian')).toBe('“A wolf bit me at the east wall on the second night.”');
  expect(of('Lena')).toBe('“I lost my mother, Samira, this winter.”');
  // A page kept before kin were told has nothing to say of the loss.
  for (const f of s.farewells) delete f.kin;
  s.deeds = [];
  const flat = reckoning(s);
  expect(flat.lived.map((x) => x.text).join()).not.toContain('I lost');
  // Work on the wall is told before the chores, and play is not told.
  expect(flat.lived.map((x) => x.text)).toEqual([
    '“I gathered stones for the wall on one day.”',
    '“I mended the bell rope on one day.”',
  ]);
  expect(flat.also).toHaveLength(living(s).length - 2);
  expect(flat.also.length).toBeGreaterThan(0);
});

it('opens a page kept before the dead were remembered', () => {
  const { run } = village();
  const page = JSON.parse(run.snapshotText());
  for (const key of ['deeds', 'works', 'remembered', 'farewells', 'wintered']) delete page.state[key];
  const next = WatchRun.resume(page);
  expect(next.state.farewells).toEqual([]);
  expect(next.state.wintered).toContain('kian');
});
