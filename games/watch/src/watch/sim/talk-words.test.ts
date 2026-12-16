import { expect, it } from 'vitest';
import { actorRuntime } from './actor.ts';
import { flushActors } from './actor-world.ts';
import { publicFixture } from './public-fixture.ts';
import { talk } from './talk.ts';

it('keeps Kian’s authored home dialogue and the daylight talk budget', () => {
  const s = publicFixture(),
    left = s.talks.left;
  expect(talk(s, 'kian', 'home')).toBe(true);
  expect(s.talks.left).toBe(left - 1);
  expect(s.talks.said.at(-1)?.text).toContain('Ada');
  expect(s.talks.said.at(-1)?.text).not.toContain('children are grown');
  flushActors(s, s.minute);
  actorRuntime(s).verify();
});

it('uses the recorded incident and post when asked about the night', () => {
  const s = publicFixture();
  s.posts.tamar = 'gate-1';
  s.notes.push({ minute: s.minute - 25, who: 'tamar', kind: 'downed', section: 'mill' });
  expect(talk(s, 'tamar', 'night')).toBe(true);
  expect(s.talks.said.at(-1)?.text).toMatch(/looking at the stars/);
  expect(s.talks.said.at(-1)?.text).toContain('the mill wall');
  expect(s.talks.said.at(-1)?.text).not.toMatch(/quiet|Gate/);
});

it('records the Gate answer as an actual public decision before ranking a successor', () => {
  const s = publicFixture();
  expect(talk(s, 'samira', 'gate')).toBe(true);
  const choice = s.actorEvents.findLast((event) => event.personId === 'samira' && event.record)?.record;
  expect(choice).toBeDefined();
  expect(s.gateWilling.samira).toBe(
    choice?.chosenAction === 'accept-gate-role'
      ? true
      : choice?.chosenAction === 'decline-gate-role'
        ? false
        : undefined,
  );
  const text = s.talks.said.at(-1)?.text ?? '';
  expect(text.includes('said yes')).toBe(choice?.chosenAction === 'accept-gate-role');
  expect(text.includes('said no')).toBe(choice?.chosenAction === 'decline-gate-role');
  actorRuntime(s).verify();
});
