// The ground shader draws a fixed number of food piles. The Hunt starts with 19, so a limit of 16 hid three that ants
// could still be sent to (lab-584, item 3). Every mission's piles, and the one its beast leaves, must fit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_PILES, MISSIONS, Sim } from '../war/sim.js';
import { PILES_DRAWN, groundFS } from '../game/garden.js';

test('every food pile of every mission is drawn', () => {
  for (const mission of Object.keys(MISSIONS)) for (let seed = 1; seed <= 12; seed++) {
    const sim = new Sim({ seed, mission }), cells = new Set();
    for (let p = 0; p < MAX_PILES; p++) if (sim.pileAmount[p] > 0) cells.add(sim.pileCell[p]);
    const seen = [...cells].filter(c => !(sim.half(c) && cells.has(c - 1))).length; // two halves on the middle line are drawn as one
    const later = MISSIONS[mission].beast ? 1 : 0;
    assert.ok(seen + later <= PILES_DRAWN, `${mission}, seed ${seed}: ${seen} piles and ${later} later, ${PILES_DRAWN} drawn`);
  }
  assert.match(groundFS('', ''), new RegExp(`uPile\\[${PILES_DRAWN}\\]`));
});
