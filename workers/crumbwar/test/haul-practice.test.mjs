import assert from 'node:assert/strict';
import test from 'node:test';
import { practiceOrders } from '../public/haul/play/practice.js';
import { connectPractice } from '../public/haul/play/practice-transport.js';
import { tables } from '../public/haul/lobby-words.js';
import { HZ, createHaul, setPull, stepHaul } from '../public/haul/play/sim.js';

test('Practice gathers sugar and demonstrates the same four orders as the round clock shortens', () => {
  for (const layout of ['short-haul', 'short-sugar']) for (const round of [1, 8]) {
    const s = createHaul(1, { layout, round });
    const orders = [];
    while (!s.result) {
      if (s.tick === 4 * HZ) setPull(s, 0, 8);
      practiceOrders(s, 1, e => orders.push([e.tick / HZ, e.pull ?? e.effect]));
      stepHaul(s);
    }
    assert.deepEqual(orders, [[3, 4], [8, 6], [9, 'rush'], [22, 'grip']]);
    assert.ok(s.deliveries[1].sugar > 0);
  }
});

test('Practice can miss a purchase and never borrows points or retries the tap', () => {
  const s = createHaul(1);
  s.tick = 9 * HZ;
  s.pull[1] = 5;
  const orders = [];
  practiceOrders(s, 1, e => orders.push(e));
  s.tick++;
  s.banks[1] = 100;
  practiceOrders(s, 1, e => orders.push(e));
  assert.deepEqual(orders, []);
  assert.equal(s.effects[1].rush, 0);
  assert.equal(s.banks[1], 100);
});

// Plays local matches to the end with one order at one second; returns each match's last state and Coach's largest order.
function visit(t, stored) {
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => stored?.[key] ?? null,
    setItem(key, value) { if (!stored) throw new Error('blocked'); stored[key] = value; } } });
  globalThis.document = { hidden: false };
  let tick, state, most;
  t.mock.method(globalThis, 'setInterval', fn => { tick = fn; return 1; });
  t.mock.method(globalThis, 'clearInterval', () => { tick = null; });
  const link = connectPractice({ onStatus() {}, onEvent() {}, onState(next) { state = next; most = Math.max(most, next.pull[1]); } });
  t.after(() => { link.close(); t.mock.restoreAll(); delete globalThis.document;
    if (saved) Object.defineProperty(globalThis, 'localStorage', saved); else delete globalThis.localStorage; });
  return async (ants, second = 4, cloth = false) => {
    if (state?.result) assert.equal(link.again(cloth), true);
    await Promise.resolve();
    most = 0;
    const lesson = state.lesson ?? 1;
    while (tick) { if (state.tick === second * HZ) link.allocate(ants); tick(); }
    return { lesson, winner: state.result.winner, most };
  };
}

test('Coach sends twelve only after a win, and remembers it on the next visit', async t => {
  const stored = {}, play = visit(t, stored);
  assert.deepEqual(await play(0), { lesson: 1, winner: 1, most: 6 });
  assert.deepEqual(stored, {}, 'a loss keeps the first lesson');
  assert.deepEqual(await play(12), { lesson: 1, winner: 0, most: 6 });
  assert.deepEqual(stored, { 'haul:coach-beaten': '1' });
  assert.deepEqual(await play(0), { lesson: 2, winner: 1, most: 12 });
  assert.equal((await play(12, 4, true)).most, 12, 'a loss does not bring the first lesson back');
});

test('a saved win starts the second lesson; its advice wins both opening tables, and a lazy pull loses', async t => {
  const play = visit(t, { 'haul:coach-beaten': '1' });
  for (const own of Object.values(tables)) assert.match(own['cue-practice-2'], /twelve ants at four|Dördüncü saniyede.*on iki/);
  for (let i = 0; i < 2; i++) assert.deepEqual(await play(12), { lesson: 2, winner: 0, most: 12 });
  assert.equal((await play(6)).winner, 1, 'six beat the first lesson and lose to the second');
});

test('Coach still moves on within a visit when storage is blocked', async t => {
  const play = visit(t, null);
  assert.equal((await play(12)).winner, 0);
  assert.equal((await play(12)).lesson, 2);
});
