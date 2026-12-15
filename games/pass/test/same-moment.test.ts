import { expect, it } from 'vitest';
import {
  acquaintPerson,
  glimpsePerson,
  perceive,
  promise,
  socialEvent,
  tick,
} from '../src/sim/hf4-person.ts';
import { copyKitchen, newGame, openKitchen, personOf, step } from '../src/sim/kitchen.ts';

/**
 * The framework refuses an event whose id it has seen, and the kitchen cannot go on after that. Ids are made from
 * the time of the last input, and every input moves that time on, so two events in one paused minute differ.
 */
it('takes the same event twice in one paused minute', () => {
  let s = newGame(42);
  for (const again of ['first', 'second', 'after a save']) {
    if (again === 'after a save') s = openKitchen(JSON.parse(JSON.stringify(copyKitchen(s))));
    const dilek = personOf(s, 'dilek');
    const at = s.minute;
    tick(dilek, at);
    for (let press = 0; press < 2; press += 1) {
      socialEvent(dilek, { at, kind: 'help', otherId: 'chef', byMe: false, magnitude: 0.6 });
      promise(dilek, {
        kind: 'promise',
        toId: 'self',
        label: 'going at nine',
        actions: ['home'],
        from: at + 200,
        until: at + 240,
        importance: 0.6,
      });
      perceive(dilek, [
        {
          at,
          channel: 'told',
          kind: 'advice',
          actorId: 'chef',
          targetId: 'dilek',
          salience: 0.9,
          valence: 0.2,
          summary: 'The chef said that the cold side is ready.',
        },
      ]);
      glimpsePerson(s.chef, dilek, at, 1);
      acquaintPerson(s.chef, dilek, 0.5, at);
    }
    expect(s.minute, again).toBe(at);
  }
  const before = s.minute;
  step(s);
  expect(personOf(s, 'dilek').now).toBeGreaterThanOrEqual(before);
}, 60_000);
