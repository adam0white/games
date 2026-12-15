// What the leader can tell the party is true of the mountain they stand on, and never stops the game.
import { expect, it } from 'vitest';
import { FACTS, type FactId, MOUNTAINS, queueInput, startClimb, step } from '../src/sim/climb.ts';

it('tells the party everything it knows at every place of every mountain, and the climb goes on', {
  timeout: 120_000,
}, () => {
  for (const [id, m] of Object.entries(MOUNTAINS)) {
    const c = startClimb(5, 3, undefined, id, 1);
    for (const place of m.places) {
      c.leader.pos = { place: place.id, leg: null, t: 0 };
      for (const member of c.members) member.pos = { place: place.id, leg: null, t: 0 };
      step(c);
      // Whoever set off walks back: everybody hears this.
      for (const member of c.members) {
        member.pos = { place: place.id, leg: null, t: 0 };
        member.move = null;
      }
      for (const fact of [...c.known]) queueInput(c, { t: 'tell', fact });
      expect(() => step(c), `${id}, ${place.id}`).not.toThrow();
    }
    const told = Object.keys(c.told) as FactId[];
    // The ridge, the tower and the rock channel are places of the first mountain only.
    if (id !== 'hollin')
      for (const fact of told) expect(FACTS[fact].words, id).not.toMatch(/tower|rock channel|The ridge/);
    else expect(told).toContain('ridge-solid');
  }
});
