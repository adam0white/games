// Run directly for a positive New Game+ regression. Optional arguments
// are two new paths for the original and branched household exports.
// All movement, trading, conversations and decisions use the solo clock.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { settle, move, choose, newGamePlus, replay } from '../experiments/exile/hf/playback.js';
import { snapshot } from '../experiments/exile/hf/host.js';
import { exported, readJourney, agrees } from '../experiments/exile/frontier/record.js';
import { currentGoal, missionPin } from '../experiments/exile/frontier/wayfinding.js';
import { context, nearby, interactions } from '../experiments/exile/frontier/life.js';
import { entries, conversation } from '../experiments/exile/frontier/story/coat-scenes.js';
import { balance, customs } from '../experiments/exile/frontier/story/coat.js';
import { deposits } from '../experiments/exile/frontier/story/coat-post.js';
import { mends } from '../experiments/exile/frontier/story/coat-work.js';
import { distance, bearing, siteAt } from '../experiments/exile/frontier/valley.js';
import { commission, lotQuote } from '../experiments/exile/frontier/economy.js';
import { cartTicket } from '../experiments/exile/frontier/cart.js';
import { canStudy } from '../experiments/exile/frontier/progress.js';
import { roadStep } from '../experiments/exile/frontier/road-step.js';
import { presentFoe } from '../experiments/exile/frontier/aftermath.js';

const pause = async () => {};
const source = settle({ seed: 258, difficulty: 'hearth', lived: true });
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
async function visit(topic, key) {
  const id = topic === 'home' ? 'keys' : topic;
  const q = entries(w, p, context(w, p)).find(e => e.id === id && !e.done);
  assert.ok(q, topic + ' · ' + key);
  const { npc, site } = q, pin = missionPin(p, q);
  for (const id of ['wind', 'rider', 'guide']) {
    if (canStudy(p, id)) await command({ kind: 'study', id });
  }
  const ticket = cartTicket(w, p, site);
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
  const choice = scene?.choices.find(c => c.key === key);
  assert.ok(choice && !choice.disabled, choice?.disabled || key);
  assert.deepEqual(customs(w, p), []);
  if (key === 'sign') {
    assert.equal(p.stats.charters, p.story.generation * 3);
    assert.equal(Object.keys(p.story.endings).length, 3);
    assert.ok(p.story.heir.age >= 18);
  }
  await command({ kind: 'choice', npc, choice: choice.id });
  if (key === 'sign') console.log(w.tick, p.title, p.story.age, p.stats.charters, 'charters', balance(p.story.coat), 'wool owed');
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

await path('opening', 'cart');
await path('bread', 'loan owed names wheels');
await deliver(); // Barley at Toll Fort.
await path('crown', 'grain scrap ring');
await deliver(); // Timber at Bell Ferry.
await path('coat', 'open');
await path('river', 'riders');
await path('coat', 'borrow');
await path('river', 'path three plots ferries');
await path('bread', 'commons');
await path('crown', 'petition hour assembly');
await path('home', 'apprentice plan');
await stock('wood', 3);
await stock('stone', 2);
await command({ kind: 'craft', id: 'axe' });
await path('home', 'leave-axe unpinPage leave-axe sign');
assert.equal(balance(p.story.coat), 2);

await path('coat', 'ask hand');
await path('river', 'high');
await stock('fish', 2);
await path('river', 'crew');
await command(deposits(w, p)[0].action);
await path('river', 'crew');
await deliver(); // Trout at Cinder Mine.
await path('river', 'ferries');
await path('crown', 'family vote');
if (p.mounted) await command({ kind: 'mount' });
await command({ kind: 'rest' });
await path('crown', 'assembly');
await path('bread', 'pool benches late commons');
await path('home', 'tenant plan leave-wool sign');
await path('coat', 'wear seam');
assert.equal(balance(p.story.coat), 0);
assert.deepEqual(p.story.lineage.map(g => g.keepsake), ['wool', 'axe']);
assert.deepEqual(customs(w, p), ['seam', 'tell']);
const original = exported(w, record);
console.log(w.tick, record.moves.length, 'rows', p.bag.coin, 'crowns', money);

const start = { seed: 259, difficulty: 'road', lived: true };
assert.throws(() => newGamePlus(source, start, 'bundle'), /not earned/);
const next = newGamePlus(source, start, 'seam');
const q = next.w.players.p1;
assert.equal(q.story.generation, 1);
assert.deepEqual(q.story.lineage, []);
assert.deepEqual(customs(next.w, q), []);
assert.equal(next.w.custom, 'seam');
assert.equal(next.w.tick, 0);
const coat = () => q.gear.find(g => g.id === q.worn.body);
assert.equal(coat().wear, 100);
assert.deepEqual(mends(next.w, q), []);

// This known pasture northwest of camp has a wolf on the Road seed.
// Walk there and let it land one hit before using the inherited stitch.
const pasture = { x: -74, z: -20 };
for (let i = 0; i < 150 && coat().wear === 100; i++) {
  const wolf = next.w.enemies.find(e => e.kind === 'wolf' && distance(e, q) < 14 && presentFoe(next.w, e));
  const at = roadStep(next.w, q, wolf || pasture), d = distance(at, q) || 1;
  move(next, 6, wolf && distance(q, wolf) <= 1.5 ? {} :
    { x: (at.x-q.x)/d, z: (at.z-q.z)/d, yaw: bearing(q, at), sprint: true });
}
assert.equal(coat().wear, 98);
const before = { ...q.bag }, [offer] = mends(next.w, q);
assert.ok(!offer.disabled, offer.disabled);
const reply = await choose(next, offer.action, pause);
assert.ok(reply.ok, reply.message);
assert.deepEqual(q.bag, { ...before, wool: before.wool-1, herb: before.herb-1 });
assert.equal(coat().wear, 100);
assert.equal(exported(w, record), original);

const branch = exported(next.w, next.record);
const restored = await replay(readJourney(branch), pause);
assert.ok(agrees(snapshot(next.w), snapshot(restored.w)));
assert.equal(restored.w.custom, 'seam');
assert.deepEqual(customs(restored.w, restored.w.players.p1), []);
console.log(next.w.tick, next.record.moves.length, 'rows', reply.message, 'Both histories verified.');
if (process.argv[2]) writeFileSync(process.argv[2], original, { flag: 'wx' });
if (process.argv[3]) writeFileSync(process.argv[3], branch, { flag: 'wx' });
