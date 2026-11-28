import test from 'node:test';
import assert from 'node:assert/strict';
import { fixedGripBankTicks } from '../public/crumbwar/haul/decision.js';
import { createHaul, setPull, spend, stepHaul } from '../public/crumbwar/haul/sim.js';

function atRope(own, rival) {
  const s = createHaul(1);
  setPull(s, 0, own);
  setPull(s, 1, rival);
  while (s.grips[0] < own || s.grips[1] < rival) stepHaul(s);
  return s;
}

for (const [own, rival, brace] of [[12,8,false], [14,3,true], [8,8,true], [3,17,false]]) {
  test(`fixed-grip forecast matches simulated bank or horn: ${own}/${rival}, brace ${brace}`, () => {
    const s = atRope(own, rival);
    if (brace) {
      s.banks[0] = 20;
      assert.equal(spend(s, 0, 'grip'), true);
    }
    const start = s.tick, forecast = fixedGripBankTicks(s);
    while (!s.result && s.cracker.owner === null) stepHaul(s);
    assert.equal(forecast, s.cracker.owner === null ? null : s.tick-start);
  });
}

test('a bank exactly on the horn counts; one tick less does not', () => {
  const s = atRope(12,0);
  s.cracker.x = -1 + s.difficulty.pullPerTick * 11;
  s.tick = s.difficulty.roundTicks - 1;
  assert.equal(fixedGripBankTicks(s), 1);
  const late = structuredClone(s);
  late.cracker.x += 2 * s.difficulty.pullPerTick;
  assert.equal(fixedGripBankTicks(late), null);
  stepHaul(s);
  stepHaul(late);
  assert.equal(s.cracker.owner, 0);
  assert.equal(late.cracker.owner, null);
});
