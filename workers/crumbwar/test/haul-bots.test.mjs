import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { BOTS } from '../public/haul/play/bots.js';
import { botOrders, createHaul, setPull, spend, stepHaul } from '../public/haul/play/sim.js';
import { packFrame, unpackFrame } from '../public/haul/play/wire.js';
import { BotScheduler, applyHaulInput, botFrame } from '../src/haul-bot-scheduler.mjs';

function trace(seed, layout, round, seat, publicBot) {
  const s = createHaul(seed, { layout, round });
  const ids = [null, null];
  ids[seat] = 'rival';
  const scheduler = new BotScheduler(ids, s, round);
  const orders = [];
  const emit = e => {
    scheduler.events.push(e);
    if (e.seat === seat && ['slider', 'spend'].includes(e.type)) orders.push([e.tick, e.pull ?? e.effect]);
  };
  // The other thumb moves on and between published frames and spends around the premium window.
  while (!s.result) {
    const foe = 1 - seat;
    if (s.tick === 62 || s.tick === 349 || s.tick === 501) setPull(s, foe, 16, emit);
    if (s.tick === 197 || s.tick === 377) setPull(s, foe, 5, emit);
    if (s.tick === 100 || s.tick === 207) spend(s, foe, 'rush', emit);
    if (s.tick === 305 || s.tick === 459) spend(s, foe, 'grip', emit);
    if (publicBot) scheduler.act([false, false], (side, order) => applyHaulInput(s, round, side, order, emit));
    else botOrders(s, seat, emit);
    stepHaul(s, emit);
    scheduler.observe(s, round);
  }
  return orders;
}

test('public Rival matches the original accepted order trace in both seats across clocks and layouts', () => {
  const digest = createHash('sha256');
  for (const seed of [1, 7, 42, 211]) for (const layout of ['short-haul', 'short-sugar']) {
    for (const round of [1, 4, 8]) for (const seat of [0, 1]) {
      const original = trace(seed, layout, round, seat, false);
      assert.deepEqual(trace(seed, layout, round, seat, true), original);
      digest.update(JSON.stringify(original) + '\n');
    }
  }
  assert.equal(digest.digest('hex'), '0a79c2a783dc5c81f505bf1b795d4d27967664af491fea233f4ce553fd55a3b9');
});

test('every policy repeats the same order and memory from the same decoded public history', () => {
  const round = 4, seed = 73, s = createHaul(seed, { round, layout: 'short-sugar' });
  const memory = {}, events = [];
  while (!s.result) {
    if (s.tick % 5 === 0) {
      const decoded = unpackFrame(JSON.parse(packFrame(s, round, [true, false], events)));
      const projected = botFrame(s, round, events.splice(0));
      for (const [id, bot] of Object.entries(BOTS)) {
        const before = structuredClone(memory[id]);
        const one = bot.decide(decoded, memory[id], 1, seed);
        const two = bot.decide(projected, before, 1, seed);
        assert.deepEqual(memory[id], before, id + ' mutated its memory');
        assert.deepEqual(one, two, id + ' differs from the wire');
        memory[id] = one.memory;
      }
      if (s.cracker.owner === null && !s.result && memory.rival.banks) assert.deepEqual(memory.rival.banks, s.ledger);
    }
    if (s.tick === 60) setPull(s, 0, 15, e => events.push(e));
    if (s.tick === 180) spend(s, 0, 'grip', e => events.push(e));
    stepHaul(s, e => events.push(e));
  }
});

test('the arena runs each reserved policy through the same orders as a wire-frame contestant', async () => {
  const { haulAdapter } = await import('../src/haul-adapter.mjs');
  const { POOL } = await import('../src/arena-config.mjs');
  const seed = 42, round = 1, layout = 'short-sugar';
  for (const [id, bot] of Object.entries(BOTS)) {
    const arena = haulAdapter.create(seed, { pool: POOL, kind: 'bot', layout, bot: { id } });
    assert.deepEqual(arena.humans, [true, false]);
    const reference = createHaul(seed, { round, layout });
    const orders = [], accepted = [];
    let memory, events = [];
    const record = e => {
      events.push(e);
      if (e.seat === 1 && ['slider', 'spend'].includes(e.type)) orders.push(e);
    };
    while (!reference.result) {
      if (reference.tick % 5 === 0 && reference.cracker.owner === null) {
        const view = unpackFrame(JSON.parse(packFrame(reference, round, [true, false], events)));
        events = [];
        const next = bot.decide(view, memory, 1, seed);
        memory = next.memory;
        if (next.order) applyHaulInput(reference, round, 1, next.order, record);
      }
      stepHaul(reference, record);
    }
    while (!arena.sim.result) {
      if (!haulAdapter.tick(arena)) continue;
      const frame = unpackFrame(JSON.parse(haulAdapter.view(arena, 0)));
      accepted.push(...frame.events.filter(e => e.seat === 1 && ['slider', 'spend'].includes(e.type)));
    }
    assert.deepEqual(accepted, orders, id);
    assert.deepEqual(arena.sim.banks, reference.banks, id);
    assert.deepEqual(haulAdapter.outcome(arena), { reason: 'horn', winner: reference.result.winner });
  }
});
