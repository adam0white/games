import { describe, expect, it } from 'vitest';
import { clock, offersFor, queueInput, step } from '../src/sim/climb.ts';
import { factsOf } from '../src/sim/debrief.ts';
import { aftermath, newSeason, nextClimbFrames, valleyHours } from '../src/sim/season.ts';
import { playScripted } from './script.ts';

describe('the nights between two climbs', () => {
  it('offers sleep at night only, and an hour to get ready', () => {
    const day = 7 * 1440;
    const leave = day + 270;
    for (const from of [3 * 1440 + 1016, 3 * 1440 + 1380, 3 * 1440 + 1560]) {
      const hours = valleyHours(from, leave);
      expect(hours.at(-1)).toEqual({ until: leave, hours: 'morning' });
      expect(hours.at(-2)?.until).toBe(leave - 60);
      let at = from;
      for (const stage of hours) {
        expect(stage.until).toBeGreaterThan(at);
        const mod = at % 1440;
        if (stage.hours === 'night') expect(mod >= 19 * 60 || mod <= 4 * 60).toBe(true);
        at = stage.until;
      }
      // A rescue can end at 02:00. There is still time to get to bed.
      if (from % 1440 < 240) expect(hours[0]).toEqual({ until: from + 120, hours: 'night' });
    }
  });

  it('brings five rested people to the second climb, who answer at once', () => {
    const { season, climb } = newSeason(7);
    playScripted(climb, { turnAt: 720 });
    const slept: Record<string, number[]> = {};
    const was = new Set<string>();
    const frames = nextClimbFrames(season, climb, null);
    let next = frames.next();
    while (!next.done) {
      for (const p of climb.people) {
        if (p.body.asleep && !was.has(p.id)) slept[p.id] = [...(slept[p.id] ?? []), climb.minute % 1440];
        if (p.body.asleep) was.add(p.id);
        else was.delete(p.id);
      }
      next = frames.next();
    }
    const second = next.value;
    if (!second) throw Error('no second climb');
    for (const p of second.people) {
      // Four nights, each begun in the evening.
      expect(slept[p.id]?.length).toBe(4);
      for (const mod of slept[p.id] ?? []) expect(mod >= 19 * 60 || mod < 4 * 60).toBe(true);
      expect(p.body.asleep).toBe(false);
      expect(p.body.sleepPressure).toBeLessThan(0.4);
      expect(p.body.satiety).toBeGreaterThan(0.6);
    }
    queueInput(second, { t: 'say', to: 'all', act: 'climb', force: 'ask' });
    for (let i = 0; i < 10; i++) step(second);
    const answers = second.lines.filter((line) => line.input === 0);
    expect(answers.filter((line) => line.verdict === 'refused').map((line) => line.says)).toEqual([]);
    expect(new Set(answers.filter((line) => line.verdict === 'assented').map((line) => line.who)).size).toBe(
      5,
    );
    expect(clock(second.minute)).toBe('04:40');
  }, 120_000);
});

it('says that somebody stayed out overnight only when they never came back', () => {
  const c = newSeason(7).climb;
  for (const m of c.members) m.homeAt = c.minute;
  const facts = factsOf(c);
  // Back at 23:30, long after dark, is back.
  facts.oskar = { ...facts.oskar!, home: false, homeAt: c.day * 1440 + 1410 };
  aftermath(c, facts);
  expect(c.journal.some((j) => j.text.includes('overnight'))).toBe(false);
  facts.nell = { ...facts.nell!, home: false, homeAt: null };
  aftermath(c, facts);
  const line = c.journal.find((j) => j.text.includes('overnight'))?.text;
  expect(line).toContain('Nell stayed on the mountain overnight.');
  expect(line).not.toContain('Oskar');
});

it('does not let somebody who turned for home climb again late in the day, unless asked', () => {
  const c = newSeason(7).climb;
  const wren = c.members.find((m) => m.id === 'wren')!;
  wren.pos = { place: 'col', leg: null, t: 0 };
  wren.path = [];
  const up = (asking?: string) => offersFor(c, 'wren', asking).some((o) => o.id.startsWith('up:'));
  // The way is chosen, so nobody waits for that.
  c.leader.route = 'ridge';
  c.minute = c.day * 1440 + 17 * 60;
  expect(up()).toBe(true);
  wren.turnedAt = c.day * 1440 + 13 * 60;
  expect(up()).toBe(false);
  expect(up('up:ridge')).toBe(true);
  c.minute = c.day * 1440 + 13 * 60 + 30;
  expect(up()).toBe(true);
});
