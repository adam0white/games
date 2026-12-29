import assert from 'node:assert/strict';
import test from 'node:test';
import { settle, move, choose, replay } from '../experiments/exile/hf/playback.js';
import { applyRoad, refreshRoad } from '../experiments/exile/hf/people-roads.js';
import { checkpoint } from '../experiments/exile/hf/kernel.js';
import { forSeat } from '../experiments/exile/hf/host.js';
import { exported, readJourney } from '../experiments/exile/frontier/record.js';
import { lotQuote } from '../experiments/exile/frontier/economy.js';

const old = 'lot-hill-salve-2-36-0', fresh = 'lot-hill-salve-2-35-0';
const post = ({ w }) => checkpoint(w, () => null).h.posts['carrier-joiner'];
const joiner = ({ w }) => w.carriers.find(c => c.trade === 'joiner');
const until = (s, tick) => move(s, tick - s.w.tick, { yaw: 1.107 });
async function deal(s, side, price) {
  const v = forSeat(s.w, 'p1');
  const q = lotQuote(v, v.players.p1, 'camp', 'salve', side, 1);
  assert.equal(q.price, price);
  assert((await choose(s, q)).ok);
}
async function opening(lived) {
  const s = settle({ seed: 135, difficulty: 'hearth', lived });
  move(s, 25, { x: 1, z: -.5, yaw: 1.107 });
  assert.equal(post(s).active.id, old);
  await deal(s, 'sell', 11);
  until(s, 63);
  assert.deepEqual(post(s).refused, [old]);
  assert.equal(joiner(s).coin, 54);
  assert.equal(joiner(s).trip, null);
  assert.equal(s.w.market.camp.salve, 11);
  return s;
}

test('Senna can reconsider cheaper medicine, paying once after a second booking', async () => {
  const s = await opening(true);
  assert.equal(post(s).active.id, fresh);
  until(s, 125);
  assert.equal(joiner(s).coin, 54);
  assert.equal(joiner(s).trip, null);
  const till = s.w.market.camp.coin;
  until(s, 126);
  assert.equal(s.w.market.camp.coin, till + 35);
  assert.equal(s.w.market.camp.salve, 9);
  assert.deepEqual(post(s).loaded, { id: fresh, to: 'hill', depart: 1200, action: 'lot' });
  const c = joiner(s);
  assert.deepEqual([c.coin, c.key, c.count], [19, 'salve', 2]);
  const copy = await replay(readJourney(exported(s.w, s.record)), async () => {});
  assert.deepEqual(post(copy), post(s));
});

test('A second price change cannot send Senna back to a refused offer', async () => {
  const s = await opening(true);
  await deal(s, 'buy', 17);
  until(s, 126);
  assert.deepEqual(post(s).refused, [old, fresh]);
  assert.equal(joiner(s).coin, 54);
  assert.equal(joiner(s).trip, null);
  assert(!post(s).recipes.some(q => [old, fresh].includes(q.id)));
  until(s, 188);
  assert.equal(joiner(s).trip.to, 'crossing');
  assert.equal(s.w.market.camp.salve, 10);
});

test('Legacy households still replay the old timber decision', async () => {
  const s = await opening(false);
  until(s, 126);
  const c = joiner(s);
  assert.deepEqual([c.coin, c.key, c.count, c.trip.to], [46, 'wood', 2, 'crossing']);
  const copy = await replay(readJourney(exported(s.w, s.record)), async () => {});
  assert.deepEqual(post(copy), post(s));
});

const id = 'carrier-joiner';
// Copy the authority immediately before loading. A remote buyer has spent
// its entire till. The authority must still reject a purchase, but the
// refusal itself must not expose any distant market data to the workshop.
async function fixture() {
  const s = settle({ seed: 135, difficulty: 'hearth', lived: true });
  move(s, 25, { x: 1, z: -.5, yaw: 1.107 });
  await deal(s, 'sell', 11);
  until(s, 62);
  const h = checkpoint(s.w, () => null).h;
  const r = h.posts[id], a = r.active;
  const market = structuredClone(s.w.market);
  const w = { ...s.w, carriers: structuredClone(s.w.carriers), market: { ...market, hill: { ...market.hill, coin: 0 } } };
  return { w, h, r, a };
}

test('Repricing a private lot reads only the current stall and cannot bypass the actual board', async () => {
  const { w, h, r, a } = await fixture();
  const before = structuredClone(r.offers), first = before.find(o => o.id === old);
  assert.equal(first.expected, 10);
  const blocked = { ...w, market: new Proxy(w.market, {
    get(target, key) {
      if (r.refused.length && key !== 'camp') assert.fail('Read remote market after refusal: ' + String(key));
      return target[key];
    }
  }) };
  const goods = structuredClone(w.market);
  assert.equal(applyRoad(blocked, h, id, a, {}), false);
  const update = refreshRoad(blocked, h, id, a.start + a.duration + 1);
  assert.deepEqual(r.offers, before.map(o => o.id === old ? { ...o, id: fresh, price: 35, expected: 11 } : o));
  assert.equal(update.offers.find(o => o.id === fresh).expected.material, 11);
  const retry = r.recipes.find(q => q.id === fresh);
  assert.equal(retry.duration, a.duration);
  assert.equal(applyRoad(w, h, id, retry, {}), false);
  assert.deepEqual(r.refused, [old, fresh]);
  assert.deepEqual(w.market, goods);
  assert.equal(joiner({ w }).trip, null);
});

test('A withdrawn hire, field job or scouting offer cannot refresh the whole board', async () => {
  const { w, h, r, a } = await fixture();
  const before = structuredClone(r.offers);
  for (const action of ['provision', 'patch', 'scout']) {
    const lost = { ...a, action, id: action + '-withdrawn' };
    assert.equal(applyRoad(w, h, id, lost, {}), false);
    assert.deepEqual(r.offers, before);
    assert(r.refused.includes(lost.id));
  }
});

test('No smaller lot, loan, unfunded meal, unprofitable load or duplicate quote after a refusal', async () => {
  const base = await fixture();
  for (const [stock, coin, terms, expected] of [
    [7, 54, {}, null], // only one surplus unit remains
    [11, 34, {}, null], // cannot buy two
    [9, 54, { expected: 1 }, null], // buying for 37 erases the prior margin
    [9, 40, { prospect: { food: 4, wage: 3 } }, null],
    [10, 54, {}, null], // local ask unchanged
    [9, 54, {}, 37],
  ]) {
    const h = structuredClone(base.h), r = h.posts[id];
    const offers = r.offers.map(q => q.id === old ? { ...q, ...terms } : q);
    const draft = { ...r, offers }, state = { ...h, posts: { ...h.posts, [id]: draft } };
    const market = { ...base.w.market, camp: { ...base.w.market.camp, salve: stock } };
    const carriers = base.w.carriers.map(c => c.trade === 'joiner' ? { ...c, coin } : c);
    const w = { ...base.w, market, carriers };
    assert.equal(applyRoad(w, state, id, base.a, {}), false);
    const option = draft.offers.find(o => o.item === 'salve');
    assert.equal(option.price, expected ?? 36);
    if (expected) assert.equal(option.expected, 9);
    else assert.equal(option.id, old);
  }
});
