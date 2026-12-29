import assert from 'node:assert/strict';
import test from 'node:test';
import { ride } from './exile-timetable.mjs';
import { addPlayer, command, connect, createWorld, restore, tick } from '../experiments/exile/frontier/simulation.js';
import { downlink, receiver } from '../experiments/exile/frontier/stream.js';
import { context, interactions, nearby, travelCost } from '../experiments/exile/frontier/life.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { residentSpot, response } from '../experiments/exile/frontier/economy.js';
import { openWork } from '../experiments/exile/frontier/contracts.js';
import { blocked, distance, homeFor } from '../experiments/exile/frontier/valley.js';
import { conversation, entries } from '../experiments/exile/frontier/story/treaty.js';

// Only steering and paid travel change a player's position. The route planner
// can see obstacles but cannot grant visits, supplies or a place in the vote.
function walk(w, p, npc) {
  const close = () => nearby(w, p, npc);
  if (close()) return;
  const goal = npc === 'home' ? homeFor('home') : residentSpot(w, npc);
  const queue = [{ x: p.x, z: p.z, steps: 0 }], seen = new Set();
  for (let tries = 0; queue.length && tries < 6000; tries++) {
    queue.sort((a, b) => b.rank - a.rank);
    const at = queue.pop();
    if (distance(at, goal) < 2.5) {
      const route = [];
      for (let q = at; q.prev; q = q.prev) route.push(q);
      for (const q of route.reverse()) {
        for (let i = 0; i < 80 && distance(p, q) > .27; i++) {
          if (close()) return;
          tick(w, { [p.id]: { x: q.x - p.x, z: q.z - p.z, sprint: true } });
        }
        assert.ok(distance(p, q) <= .27, 'blocked walking to ' + npc);
      }
      return assert.ok(close(), 'out of reach · ' + npc);
    }
    for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1]) {
      if (!dx && !dz) continue;
      const x = at.x + dx, z = at.z + dz, key = Math.round(x) + ':' + Math.round(z);
      if (seen.has(key) || blocked(w, x, z, .67) || blocked(w, x - dx / 2, z - dz / 2, .6)) continue;
      seen.add(key);
      const steps = at.steps + Math.hypot(dx, dz);
      queue.push({ x, z, steps, rank: steps + distance({ x, z }, goal) * 1.4, prev: at });
    }
  }
  assert.fail('no route to ' + npc);
}

const wire = value => JSON.parse(JSON.stringify(value));
test('six households can share a season, inherit one seat, disagree and receive their own letters', () => {
  let w = createWorld({ seed: 4, difficulty: 'hearth' });
  const ids = Array.from({ length: 6 }, (_, i) => addPlayer(w, 'p' + (i + 1), { name: 0 }).id);
  const [a, b, c, d, e, f] = ids;
  const links = {};
  const actor = id => w.players[id];
  function client(id) {
    const stream = links[id] ??= { send: downlink(id), read: receiver() };
    const v = stream.read(wire(stream.send.state(w)));
    assert.ok(v);
    for (const peer of ids) if (peer !== id) {
      const { generation, age } = actor(peer).story;
      assert.deepEqual(v.players[peer].story, { generation, age });
      assert.ok(!Object.hasOwn(v.players[peer], 'inquest'));
      const member = w.treaty?.members[peer];
      if (member) assert.deepEqual(v.treaty.members[peer], { plan: member.plan });
    }
    assert.deepEqual(v.players[id].story, actor(id).story);
    assert.deepEqual(v.players[id].inquest, actor(id).inquest);
    if (w.treaty) assert.deepEqual(v.treaty.members[id], w.treaty.members[id]);
    return v;
  }
  function change(id, online) {
    assert.ok(connect(w, id, online));
    delete links[id];
    if (online) client(id);
  }
  function talkKey(id) {
    const v = client(id);
    return panelStateKey(v, v.players[id], 'talk');
  }
  function send(id, kind, fields = {}) {
    const result = command(w, id, wire({ kind, ...fields }));
    assert.ok(result.ok, kind + ' · ' + result.message);
    return result;
  }
  function tomorrow(day) {
    const present = ids.filter(id => actor(id).online);
    for (const id of present) {
      assert.equal(w.day, day - 1);
      send(id, 'rest');
    }
    w = restore(JSON.stringify(w));
    assert.equal(w.day, day);
  }
  function journal(room, id) {
    const p = room.players[id];
    return entries(room, p, context(room, p));
  }
  function visit(id, npc, topic = 'treaty') {
    const p = actor(id);
    const site = npc === 'home' ? 'camp' : residentSpot(w, npc).site;
    const fare = travelCost(w, p, site);
    if (fare && p.bag.coin >= fare.coin) ride(w, p, site);
    walk(w, p, npc);
    const v = client(id), self = v.players[id];
    assert.ok(interactions(v, self).some(i => i.kind === 'talk' && i.npc === npc), 'missing talk · ' + npc);
    assert.deepEqual(journal(v, id), journal(w, id));
    assert.deepEqual(response(v, self, npc), response(w, p, npc));
    assert.deepEqual(openWork(v, self, npc), openWork(w, p, npc));
    const scene = conversation(v, self, npc, context(v, self), topic);
    assert.equal(scene?.topic, topic);
    assert.ok(scene.topics.some(row => row.id === topic));
    assert.deepEqual(scene, conversation(w, p, npc, context(w, p), topic));
    return scene;
  }
  function read(id, npc, key, topic) {
    const scene = visit(id, npc, topic);
    const offer = scene.choices.find(o => o.key === key);
    assert.ok(offer, scene.title + ' · ' + key);
    assert.ok(!offer.disabled, offer.disabled);
    return { id, action: { kind: 'choice', npc, choice: offer.id }, offer };
  }
  function accept({ id, action, offer }) {
    const { xp, cost, reward } = offer;
    const p = actor(id), total = p.xp + xp, bag = { ...p.bag };
    for (const [k, n] of Object.entries(cost)) bag[k] -= n;
    for (const [k, n] of Object.entries(reward)) bag[k] += n;
    const out = send(id, 'choice', action);
    assert.deepEqual({ xp: out.xp, cost: out.cost, reward: out.reward }, { xp, cost, reward });
    const paid = client(id).players[id];
    assert.deepEqual(paid.bag, bag);
    assert.equal(paid.xp, total);
    return out;
  }
  function stale({ id, action }) {
    const before = JSON.stringify(w);
    assert.equal(command(w, id, wire(action)).ok, false);
    assert.ok(JSON.stringify(w) === before, 'a stale choice changed the room');
  }
  const pick = (...args) => accept(read(...args));
  function follow(id, topic, route) {
    for (const key of route.split(' ')) {
      const q = journal(client(id), id).find(q => q.id === topic && !q.done);
      assert.ok(q?.npc, topic + ' · ' + key);
      pick(id, q.npc, key, topic);
    }
  }

  // The same cart gives each traveller one claim. Only the two barley
  // claims affect the public stall. The sixth traveller helps and leaves.
  const grain = w.market.camp.grain, founder = actor(a).title;
  const claims = ['cart', 'grain', 'case', 'grain', 'cart', 'case'];
  const opening = ids.map((id, i) => read(id, 'mara', claims[i], 'opening'));
  for (const claim of opening) assert.equal(accept(claim).xp, 8);
  stale(opening[0]);
  assert.equal(w.market.camp.grain, grain + 6);
  send(f, 'help', { npc: 'mara', method: 'help' });
  assert.equal(w.inquest.records.at(-1).kind, 'aid');
  follow(d, 'bread', 'seed');

  const crews = ['both', 'farm', 'quay', 'quay', 'farm', 'both'];
  const first = read(a, 'oda', crews[0]), alsoFirst = read(b, 'oda', crews[1]);
  accept(first);
  stale(alsoFirst);
  for (let i = 1; i < ids.length; i++) pick(ids[i], 'oda', crews[i]);
  const pot = read(a, 'oda', 'bread'), otherPot = read(b, 'oda', 'fish');
  assert.equal(accept(pot).xp, 12);
  stale(otherPot);
  for (const npc of ['dena', 'lev']) pick(a, npc, 'key');
  // Use the first afternoon for the mill errands while the other crews rest.
  follow(a, 'bread', 'loan owed names');
  change(f, false);
  tomorrow(2);

  // Different jobs quoted while the other crews are travelling stay valid.
  const shed = read(e, 'dena', 'sill'), seeds = read(d, 'lev', 'tray'), field = read(b, 'nell', 'rent');
  for (const job of [field, seeds, shed]) assert.equal(accept(job).xp, 12);
  pick(e, 'ivo', w.treaty.gale ? 'piles' : 'visit');
  follow(e, 'river', 'riders relay three road spans');
  ride(w, actor(e), 'hill');
  follow(b, 'bread', 'seed loft names pages seed');
  follow(a, 'bread', 'wheels');
  pick(a, 'sefa', 'oars');
  follow(a, 'bread', 'commons');
  for (const id of ['wind', 'rider', 'guide']) send(a, 'study', { id });
  for (const id of [b, d, e]) change(id, false);
  tomorrow(3);

  follow(c, 'crown', 'order ring pass order compact');
  change(c, false);
  follow(a, 'river', 'light wood three lease mix ferries');
  follow(a, 'crown', 'grain scrap ring petition hour assembly');
  // Another donation replaces the public aid mark while the clerk is
  // speaking. A private copy can be made only from the refreshed offer.
  change(b, true);
  assert.ok(visit(b, 'mara').text.includes(founder + ' provided supper.'));
  visit(a, 'mara', 'inquest');
  send(a, 'help', { npc: 'mara', method: 'help' });
  const copy = read(a, 'mara', 'take' + w.inquest.serial, 'inquest'), desk = talkKey(a);
  send(b, 'help', { npc: 'mara', method: 'help' });
  assert.ok(talkKey(a) !== desk, 'the open desk still offers the previous receipt');
  stale(copy);
  pick(a, 'mara', 'take' + w.inquest.serial, 'inquest');
  for (const key of ['tenant', 'plan']) pick(a, 'home', key, 'home');
  // A neighbour already reading the account needs the new signature as soon
  // as the transfer arrives, even when the job, day and market are unchanged.
  const transfer = read(a, 'home', 'sign', 'home'), before = talkKey(b);
  const records = wire({ treaty: w.treaty, inquest: actor(a).inquest });
  accept(transfer);
  assert.ok(talkKey(b) !== before, 'the open account still names the former head of household');
  w = restore(JSON.stringify(w));
  assert.equal(actor(a).story.generation, 2);
  assert.deepEqual({ treaty: w.treaty, inquest: actor(a).inquest }, records);
  assert.ok(visit(a, 'mara').text.includes(founder + ' provided supper.'));
  assert.ok(visit(b, 'mara').text.includes('An earlier household provided supper.'));
  for (const id of [a, b]) ride(w, actor(id), 'hill');
  tomorrow(4);

  for (const id of [c, d, e]) change(id, true);
  if (w.treaty.gale && w.treaty.jobs.berth.method === 'visit') pick(e, 'ivo', 'piles');
  const voters = [a, b, c, d, e], votes = ['both', 'farm', 'quay', 'both', 'road'];
  const ballots = voters.map((id, i) => read(id, 'oda', votes[i]));
  for (const ballot of ballots.reverse()) accept(ballot);
  for (const id of voters)
    assert.deepEqual(client(id).treaty.tally, { farm: 1, quay: 1, both: 2, road: 1 });
  const loft = read(d, 'oda', 'loft', 'bread');
  change(c, false);
  tomorrow(5);
  assert.equal(w.treaty.outcome, 'both');
  assert.equal(w.treaty.stock.grain, 1);
  stale(loft); // The barn is no longer occupied. Re-read the new arrangement.
  pick(d, 'oda', 'loft', 'bread');

  for (const id of [c, f]) change(id, true);
  for (const id of ids) {
    const letter = read(id, 'lev', 'letter');
    assert.equal(accept(letter).xp, id === f ? 8 : 28);
    stale(letter);
    assert.equal(actor(id).story.history[0].speaker, 'Lev');
  }
  // The tenant can still settle the founder's copy of the neighbour's gift.
  follow(a, 'inquest', 'copy copy');
  const answer = visit(a, 'mara', 'inquest').choices.find(o => o.label === 'Supplies donated · 1 in');
  assert.ok(answer);
  pick(a, 'mara', answer.key, 'inquest');
  const stock = w.market.camp.grain;
  assert.equal(pick(a, 'mara', 'reserve', 'inquest').xp, 25);
  assert.equal(client(b).market.camp.grain, stock + 1);
  w = restore(JSON.stringify(w));
  assert.equal(actor(a).inquest.solved, 1);
  assert.deepEqual(ids.map(id => actor(id).stats.charters), [3, 1, 1, 0, 1, 0]);
  assert.ok(ids.every(id => actor(id).stats.kills === 0 && actor(id).stats.duels === 0));
});
