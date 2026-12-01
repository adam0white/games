import test from 'node:test';
import assert from 'node:assert/strict';
import { cues } from '../calibration/cues.mjs';
import { match, seedFor } from '../haul-calibration.mjs';
import { BOTS } from '../public/haul/play/bots.js';
import { tables } from '../public/haul/lobby-words.js';

// Pin the instructions beside the replay. A wording change needs a check
// that the player would still make the same moves from the published frames.
const instruction = {
  tug: 'Send fourteen at three seconds. At ten seconds, check Tug’s slider. Set yours three higher, up to nineteen.',
  tempo: 'Send sixteen at three seconds. Whenever Tempo sets its slider to ten or more, set yours one higher, up to twenty.',
  marshal: 'Send eighteen at three seconds. Whenever Marshal sets its slider to ten or more, match that count.',
};
for (const [id, play] of Object.entries(cues)) {
  test(id + ' loss cue wins on both layouts when followed literally', () => {
    assert.equal(tables.en['cue-' + id], instruction[id]);
    for (const layout of ['short-haul', 'short-sugar']) {
      let wins = 0;
      for (let i = 0; i < 32; i++) {
        const seed = seedFor(6_000_000 + i);
        for (const seat of [0, 1]) {
          wins += match(seed, 1, layout, seat, play, BOTS[id].decide).score === 1;
        }
      }
      assert.ok(wins >= .75 * 64, id + ' on ' + layout + ' won ' + wins + '/64');
    }
  });
}
