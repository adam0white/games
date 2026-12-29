// Synthetic households only. Position and stock are controlled inputs.
// Conversations, handovers, trades, the authority and the clocks run unchanged.
import assert from 'node:assert/strict';
import { addPlayer, command } from '../experiments/exile/frontier/simulation.js';
import { context, nearby } from '../experiments/exile/frontier/life.js';
import { homeFor } from '../experiments/exile/frontier/valley.js';
import { residentSpot } from '../experiments/exile/frontier/economy.js';
import { conversation, entries } from '../experiments/exile/frontier/story/coat-scenes.js';
import { openValley } from '../experiments/exile/hf/host.js';

export const view = (w, p, npc, topic = 'coat') => conversation(w, p, npc, context(w, p), topic);
export const row = (w, p, id = 'coat') => entries(w, p, context(w, p)).find(q => q.id === id);
export function stand(w, p, npc) {
  const { x, z } = npc === 'home' ? homeFor('home') : residentSpot(w, npc);
  Object.assign(p, { x, z });
  assert.ok(nearby(w, p, npc), 'Reach ' + npc);
}
export function option(w, p, npc, key, topic = 'coat') {
  const scene = view(w, p, npc, topic);
  assert.equal(scene?.topic, topic, npc + ' · ' + key);
  const item = scene.choices.find(c => c.key === key);
  assert.ok(item, topic + ' · ' + key);
  return item;
}
export function ask(w, p, npc, key, topic = 'coat') {
  stand(w, p, npc);
  const item = option(w, p, npc, key, topic);
  assert.ok(!item.disabled, item.disabled);
  return { kind: 'choice', npc, choice: item.id };
}
export function act(w, p, input) {
  const r = command(w, p.id, input);
  assert.ok(r.ok, r.message);
  return r;
}
export function reject(w, p, input) {
  const before = JSON.stringify(w);
  assert.equal(command(w, p.id, input).ok, false);
  assert.equal(JSON.stringify(w), before, 'Rejected command left a side effect');
}
export function finish(w, p, topic, keys) {
  for (const key of keys.split(' ')) {
    const npc = topic === 'home' ? 'home' : row(w, p, topic).npc;
    act(w, p, ask(w, p, npc, key, topic));
  }
}
export function founder(w, p) {
  Object.assign(p.bag, { grain: 45, wood: 50, coin: 40, herb: 8, iron: 4, fish: 4, rope: 3, stone: 4 });
  finish(w, p, 'opening', 'grain');
  finish(w, p, 'bread', 'seed loft names wheels commons');
  finish(w, p, 'river', 'light wood three lease mix ferries');
  finish(w, p, 'crown', 'grain scrap ring petition hour assembly');
}
export function household(seats = 1) {
  const w = openValley({ seed: 258, difficulty: 'hearth' });
  for (let i = 1; i <= seats; i++) addPlayer(w, 'p' + i);
  const p = w.players.p1;
  founder(w, p);
  return { w, p };
}

export function passOn(w, p, heir = 'tenant') {
  Object.assign(p.bag, { grain: 45, wood: 50, coin: 40, herb: 8, iron: 4, fish: 4, rope: 3, stone: 4 });
  finish(w, p, 'crown', 'family vote assembly');
  finish(w, p, 'river', 'high crew clerk ferries');
  finish(w, p, 'bread', 'pool benches late commons');
  finish(w, p, 'home', heir + ' plan sign');
}

export function atMill({ loan = false, seats = 1, method = 'hand', side = 'wear' } = {}) {
  const { w, p } = household(seats);
  act(w, p, ask(w, p, 'ivo', 'open'));
  if (loan) act(w, p, ask(w, p, 'dena', 'borrow'));
  finish(w, p, 'home', 'apprentice plan sign');
  act(w, p, ask(w, p, 'home', 'ask'));
  act(w, p, ask(w, p, 'ivo', method));
  passOn(w, p);
  act(w, p, ask(w, p, 'nell', side));
  return { w, p };
}
