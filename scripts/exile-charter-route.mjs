// Reach each conversation through ordinary movement and accepted actions.
// Supply the same seed and travel policy when comparing two decisions.
import assert from 'node:assert/strict';
import { settle, move, choose } from '../experiments/exile/hf/playback.js';
import { fresh } from '../experiments/exile/hf/host.js';
import { currentGoal, missionPin } from '../experiments/exile/frontier/wayfinding.js';
import { context, nearby, interactions } from '../experiments/exile/frontier/life.js';
import { entries, conversation } from '../experiments/exile/frontier/story/coat-scenes.js';
import { balance, customs } from '../experiments/exile/frontier/story/coat.js';
import { distance, bearing, siteAt } from '../experiments/exile/frontier/valley.js';
import { commission, lotQuote } from '../experiments/exile/frontier/economy.js';
import { cartTicket } from '../experiments/exile/frontier/cart.js';
import { canStudy } from '../experiments/exile/frontier/progress.js';

const pause = async () => {};

export function charterRoute({ current = true, rules = current ? fresh : { lived: true }, seed = 258, difficulty = 'hearth', carts = true } = {}) {
  const source = settle({ seed, difficulty, ...rules });
  const { w, record } = source, p = w.players.p1;
  const money = { fares: 0, purchases: 0, orders: 0 };
  async function command(action) {
    const before = p.bag.coin;
    const r = await choose(source, action, pause);
    assert.ok(r.ok, r.message);
    if (action.kind === 'travel') money.fares += before - p.bag.coin;
    if (action.kind === 'deal') money.purchases += before - p.bag.coin;
    if (action.kind === 'order') money.orders += p.bag.coin - before;
    return r;
  }

  // Follow the journal to an actual interaction. Only board a quoted cart
  // to a discovered town. Let its entire journey run on the ordinary clock.
  async function reach(topic, key = 'visit') {
    const id = topic === 'home' ? 'keys' : topic;
    const q = entries(w, p, context(w, p)).find(e => e.id === id && !e.done);
    assert.ok(q, topic + ' · ' + key);
    const { npc, site } = q, pin = missionPin(p, q);
    for (const id of ['wind', 'rider', 'guide']) {
      if (canStudy(p, id)) await command({ kind: 'study', id });
    }
    const ticket = carts && cartTicket(w, p, site);
    if (ticket && ticket.fare <= p.bag.coin) {
      await command(ticket);
      move(source, ticket.ticks, {});
      assert.ok(!p.cart && siteAt(p) === site, 'Arrival at ' + site);
    }
    let run = true;
    for (let i = 0; !nearby(w, p, npc); i++) {
      const goal = currentGoal(w, p, pin);
      assert.ok(i < 450 && goal?.npc === npc, 'Reach ' + npc);
      if (goal.stop && p.mounted) {
        await command({ kind: 'mount' });
        continue;
      }
      if (!i && !p.mounted && goal.meters > 35 && interactions(w, p).some(c => c.kind === 'mount'))
        await command({ kind: 'mount' });
      const at = goal.point, d = distance(p, at) || 1;
      if (p.stamina < 25) run = false;
      if (p.stamina > 75) run = true;
      const n = Math.max(1, Math.min(8, Math.floor(d * (p.mounted ? .9 : 2))));
      move(source, n, { x: (at.x-p.x)/d, z: (at.z-p.z)/d, yaw: bearing(p, at), sprint: run });
    }
    assert.ok(interactions(w, p).some(a => a.kind === 'talk' && a.npc === npc), 'Talk to ' + npc);
    const scene = conversation(w, p, npc, context(w, p), topic);
    assert.equal(scene?.topic, topic);
    return { npc, choices: scene.choices };
  }
  async function visit(topic, key) {
    const { npc, choices } = await reach(topic, key);
    const choice = choices.find(c => c.key === key);
    assert.ok(choice && !choice.disabled, choice?.disabled || key);
    assert.deepEqual(customs(w, p), []);
    if (topic === 'home' && key === 'sign') {
      assert.equal(p.stats.charters, p.story.generation * 3);
      assert.equal(Object.keys(p.story.endings).length, 3);
      assert.ok(p.story.heir.age >= 18);
    }
    await command({ kind: 'choice', npc, choice: choice.id });
    if (topic === 'home' && key === 'sign') console.log(w.tick, p.title, p.story.age, p.stats.charters, 'charters', balance(p.story.coat), 'wool owed');
  }
  async function path(topic, keys) {
    for (const key of keys.split(' ')) await visit(topic, key);
  }
  async function deliver() {
    const { id, key, amount, reward, done } = commission(w, p, siteAt(p));
    assert.ok(!done && p.bag[key] >= amount);
    const coins = p.bag.coin;
    await command({ kind: 'order', id });
    assert.equal(p.bag.coin, coins + reward);
  }
  async function stock(key, amount) {
    const n = amount - p.bag[key];
    if (n > 0) await command(lotQuote(w, p, siteAt(p), key, 'buy', n));
  }
  return { source, w, p, record, money, command, reach, path, deliver, stock };
}
