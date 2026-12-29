import assert from 'node:assert/strict';
import test from 'node:test';
import { settle, move, choose } from '../experiments/exile/hf/playback.js';
import { interval } from '../experiments/exile/hf/ensemble-cast.js';
import { lotQuote, commission } from '../experiments/exile/frontier/economy.js';
import { practiceLock } from '../experiments/exile/frontier/training.js';

test('Identical sales and orders earn the same practice whether sold singly or together', async () => {
  async function run(size) {
    const s = settle({ seed: 1, difficulty: 'hearth', lived: true }), { w } = s, p = w.players.p1;
    const act = async a => assert.ok((await choose(s, a)).ok);
    await act({ kind: 'choice', npc: 'mara', choice: '0.mara.rope.grain' });
    const sell = () => lotQuote(w, p, 'camp', 'grain', 'sell', size);
    assert.equal((await choose(s, { ...sell(), amount: 7 })).ok, false);
    for (let i = 0; i < 6; i += size) await act(sell());
    await act({ kind: 'order', id: commission(w, p, 'camp').id });
    assert.deepEqual(p.training.skills, {});
    move(s, interval, {});
    assert.equal(practiceLock(p, 'caravan'), '');
    const { trade } = p.training.skills;
    move(s, interval, {});
    assert.deepEqual(p.training.skills.trade, trade);
    return { trade, stock: w.market.camp.grain, bag: p.bag, xp: p.xp };
  }
  assert.deepEqual(await run(1), await run(6));
});
