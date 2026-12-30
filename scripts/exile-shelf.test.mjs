// Place travellers at the post for the branch and contention tests. The
// browser check reaches the same post with recorded movement and real dawns.
import assert from 'node:assert/strict';
import test from 'node:test';
import { addPlayer, restore, tick } from '../experiments/exile/frontier/simulation.js';
import { fresh, openValley, forSeat, snapshot, reopen } from '../experiments/exile/hf/host.js';
import { exportRunCopy, restoreRunCopy, step } from '../experiments/exile/hf/runtime.js';
import { endings } from '../experiments/exile/hf/people-care.js';
import { source, time } from '../experiments/exile/hf/people-cast.js';
import { downlink, receiver } from '../experiments/exile/frontier/stream.js';
import { dawnMarkets } from '../experiments/exile/frontier/economy.js';
import { weatherFor } from '../experiments/exile/frontier/survey.js';
import { WORKERS } from '../experiments/exile/frontier/valley.js';
import { validHousehold } from '../experiments/exile/frontier/story/index.js';
import { leadMission, missionPin } from '../experiments/exile/frontier/story/lead.js';
import { xpAt } from '../experiments/exile/frontier/progress.js';
import { act, ask, finish, founder, option, passOn, reject, row, stand, view } from './exile-coat-fixture.mjs';

const scene = (w, p) => view(w, p, 'oda', 'shelf');
const input = (w, p, key) => ask(w, p, 'oda', key, 'shelf');
const play = (w, p, key) => act(w, p, input(w, p, key));
function valley(rules = fresh) {
  const w = openValley({ seed: 34, difficulty: 'hearth', ...rules });
  return { w, p: addPlayer(w, 'p1') };
}
function day(w, n) {
  w.day = n;
  w.tick = (n - 1) * w.dayLength;
  Object.assign(w, weatherFor(w, n));
}

test('A household starts its own test at the hill. Opening the page never starts its clock.', () => {
  for (const rules of [{}, { lived: true }, fresh]) {
    const { w, p } = valley(rules);
    assert.equal(row(w, p, 'shelf'), undefined);
    finish(w, p, 'opening', 'case');
    stand(w, p, 'oda');
    const before = JSON.stringify(w);
    assert.ok(!scene(w, p).topics.some(t => t.id === 'shelf'));
    if (!rules.hf) {
      assert.notEqual(scene(w, p).topic, 'shelf');
      assert.equal(row(w, p, 'shelf'), undefined);
      continue;
    }
    assert.equal(scene(w, p).topic, 'shelf');
    const side = row(w, p, 'shelf');
    assert.equal(side.optional, true);
    assert.equal(leadMission(p, [side]), undefined);
    assert.equal(leadMission(p, [side], missionPin(p, side)), side);
    assert.doesNotMatch(scene(w, p).text, /nail|sprout|root/i);
    assert.equal(JSON.stringify(w), before);
    const start = input(w, p, 'thread');
    stand(w, p, 'home');
    reject(w, p, start);
    stand(w, p, 'oda');
    day(w, 6);
    reject(w, p, start);
    play(w, p, 'thread');
    assert.match(row(w, p, 'shelf').text, /day 7/i);
    assert.deepEqual(scene(w, p).choices, []);
    assert.equal(row(w, p, 'crown').done, false);
  }
});

test('Only spare timber changes hands, once. A cold return uses the free fleece once.', () => {
  const { w, p } = valley();
  finish(w, p, 'opening', 'cart');
  play(w, p, 'thread');
  day(w, 2);
  p.bag.wood = 2;
  const frame = input(w, p, 'frame');
  const lock = () => {
    assert.ok(option(w, p, 'oda', 'frame', 'shelf').disabled);
    reject(w, p, frame);
  };
  p.pact = { held: 1, key: 'wood', units: 2, site: 'mine' };
  lock();
  p.pact = null;
  p.tradeSlip = { key: 'wood', amount: 2, sold: 0, to: 'mine' };
  lock();
  delete p.tradeSlip;
  p.story.pledge = { key: 'spans', budget: 3, work: 0, goods: { wood: 2 } };
  lock();
  p.story.pledge = null;
  const before = { ...p.bag }, xp = p.xp;
  p.bag.wood = 0;
  lock();
  p.bag.wood = before.wood;
  const post = w.postTraffic.oda;
  for (const mock of [{ action: 'sleep', retryAt: w.tick + 100 }, { point: { x: p.x, z: p.z } }]) {
    w.postTraffic.oda = mock;
    reject(w, p, frame);
  }
  w.postTraffic.oda = post;
  w.unavailable = ['oda'];
  reject(w, p, frame);
  delete w.unavailable;
  act(w, p, frame);
  assert.deepEqual(p.bag, { ...before, wood: before.wood - 1 });
  assert.equal(p.xp, xp);
  reject(w, p, frame);
  assert.deepEqual(scene(w, p).choices, []);
  assert.equal(row(w, p, 'bread').done, false);
  assert.equal(w.treaty, undefined);
  day(w, 3);
  assert.match(scene(w, p).text, /roots/);
  const order = input(w, p, 'mill');
  w.built.levee = 1;
  reject(w, p, order);
  assert.match(row(w, p, 'shelf').text, /levee/);
  p.warmth = 100;
  assert.ok(option(w, p, 'oda', 'dry', 'shelf').disabled);
  p.warmth = 29;
  const dry = input(w, p, 'dry');
  p.warmth = 100;
  reject(w, p, dry);
  p.wetness = .81;
  act(w, p, dry);
  assert.deepEqual([p.wetness, p.warmth], [0, 100]);
  p.wetness = .8;
  reject(w, p, dry);
  assert.equal(p.wetness, .8);
  assert.ok(row(w, p, 'shelf').done && validHousehold(p.story, p, w));
});

test('Gleaner buys one dawn. Missing both leaves a free repair and every charter open.', () => {
  const { w, p } = valley();
  const other = addPlayer(w, 'p2');
  for (const q of [p, other]) {
    finish(w, q, 'opening', 'grain');
    play(w, q, 'thread');
  }
  day(w, 2);
  const stale = input(w, other, 'frame');
  day(w, 3);
  reject(w, other, stale);
  assert.deepEqual(scene(w, p).choices.map(c => c.key), ['fleece']);
  assert.match(row(w, p, 'shelf').text, /Only a Gleaner/);
  other.xp = xpAt(2, other);
  act(w, other, { kind: 'study', id: 'glean' });
  assert.match(scene(w, other).text, /Gleaner/);
  assert.match(row(w, other, 'shelf').text, /Last day/);
  play(w, other, 'frame');
  assert.ok(validHousehold(other.story, other, w));
  assert.equal(validHousehold(other.story, { ...other, skills: [] }, w), false);
  day(w, 4);
  p.xp = xpAt(2, p);
  act(w, p, { kind: 'study', id: 'glean' });
  p.bag.wood = 0;
  assert.deepEqual(scene(w, p).choices.map(c => c.key), ['fleece']);
  const bag = { ...p.bag };
  play(w, p, 'fleece');
  assert.deepEqual(scene(w, p).choices, []);
  day(w, 12);
  play(w, p, 'dry');
  assert.equal(p.warmth, 100);
  assert.deepEqual(p.bag, bag);
  for (const id of ['bread', 'river', 'crown']) assert.equal(row(w, p, id).done, false);
  assert.equal(w.treaty, undefined);
});

test('A levee changes the terms. The free board never pays twice.', () => {
  const { w, p } = valley();
  finish(w, p, 'opening', 'grain');
  play(w, p, 'thread');
  day(w, 2);
  const offer = input(w, p, 'frame');
  w.built.levee = 1;
  reject(w, p, offer);
  p.bag.wood = 0;
  const bag = { ...p.bag };
  assert.deepEqual(play(w, p, 'frame').cost, {});
  assert.deepEqual(p.bag, bag);
  day(w, 3);
  assert.deepEqual(scene(w, p).choices.map(q => q.key), ['dry']);
  play(w, p, 'dry');
  assert.deepEqual(p.bag, bag);
  assert.ok(validHousehold(p.story, p, w));
});

test('The book at a closed post keeps the clue. A stale spoken agreement cannot sign it.', () => {
  const first = valley();
  finish(first.w, first.p, 'opening', 'case');
  const spoken = input(first.w, first.p, 'thread');
  // As in the absence tests, publish a real loss six ticks into the first HF window.
  const save = snapshot(first.w), h = save.post.h, run = restoreRunCopy(first.w, save.post.copy).value;
  const until = time(first.w, 125);
  const batch = step(run, { until, inputs: [{ id: 'loss', source, at: time(first.w, 6), kind: 'lifecycle.received',
    payload: { type: 'death', person: {kind: 'actor', id: 'oda'},
      basis: { worldRevision: 0, evidence: { kind: 'evidence', id: 'loss-oda' } } } }] });
  assert.ok(batch.ok);
  endings(h, batch.value.events);
  save.post.copy = exportRunCopy(run, { recent: true });
  h.at = h.until = until;
  h.heard = first.w.day;
  const live = reopen(save);
  while (live.tick < 6) tick(live);
  const w = reopen(snapshot(live)), p = w.players.p1;
  const { x, z } = WORKERS.find(q => q.id === 'oda');
  Object.assign(p, { x, z });
  reject(w, p, spoken);
  assert.equal(row(w, p, 'shelf').record, true);
  assert.equal(scene(w, p).speaker, 'Barn book');
  const choose = key => act(w, p, { kind: 'choice', npc: 'oda', choice: option(w, p, 'oda', key, 'shelf').id });
  assert.ok(choose('thread').paper);
  day(w, 2);
  assert.ok(choose('frame').paper);
  day(w, 3);
  assert.ok(choose('marsh').paper);
  day(w, 4);
  w.market.marsh.grain = 5;
  dawnMarkets(w);
  assert.equal(row(w, p, 'shelf').record, undefined);
  assert.equal(p.story.shelf.saved, 2);
  assert.ok(validHousehold(p.story, p, w));
});

test('A successor can finish the test. Future turns never mint a second frame.', () => {
  const { w, p } = valley();
  founder(w, p);
  play(w, p, 'thread');
  finish(w, p, 'home', 'tenant plan sign');
  assert.doesNotMatch(row(w, p, 'shelf').text, /Oda/);
  day(w, 2);
  play(w, p, 'frame');
  passOn(w, p);
  day(w, 3);
  play(w, p, 'mill');
  day(w, 4);
  w.market.mill.grain = 11;
  dawnMarkets(w);
  assert.equal(p.story.shelf.saved, 2);
  const result = { ...p.story.shelf };
  for (let i = 0; i < 6; i++) passOn(w, p);
  stand(w, p, 'oda');
  assert.deepEqual(p.story.shelf, result);
  assert.deepEqual(scene(w, p).choices, []);
  assert.ok(validHousehold(p.story, p, w));
});

test('Two households, one loss. Only the stall balance reaches a late guest.', () => {
  const { w, p } = valley();
  const second = addPlayer(w, 'p2');
  for (const q of [p, second]) finish(w, q, 'opening', 'grain');
  const seats = [p, second].map(q => ({ q, send: downlink(q.id, forSeat), read: receiver() }));
  function check() {
    for (const { q, send, read } of seats) {
      const wire = JSON.stringify(send.state(w));
      const v = read(JSON.parse(wire));
      assert.deepEqual(v.players[q.id].story, q.story);
      for (const other of [p, second]) if (other !== q) assert.equal(v.players[other.id].story.shelf, undefined);
      if (q.id === 'p6') assert.doesNotMatch(wire, /dry shelf|frame to save|white thread|hill crew/i);
    }
  }
  check();
  for (const [when, key] of [[1, 'thread'], [2, 'frame'], [3, 'mill']]) {
    day(w, when);
    const own = input(w, p, key);
    stand(w, second, 'oda');
    reject(w, second, own);
    play(w, second, key);
    act(w, p, own);
    check();
  }
  const guest = addPlayer(w, 'p6');
  seats.push({ q: guest, send: downlink('p6', forSeat), read: receiver() });
  finish(w, guest, 'opening', 'cart');
  check();
  for (const [when, protectedPlayer] of [[4, p], [5, second], [10, undefined]]) {
    day(w, when);
    assert.equal(w.weather, 'storm');
    for (const place of ['mill', 'marsh']) Object.assign(w.market[place], { grain: 12, wood: 6 });
    const plain = reopenForMarket(w);
    dawnMarkets(plain);
    dawnMarkets(w);
    assert.equal(w.market.mill.grain, plain.market.mill.grain + (protectedPlayer ? 2 : 0));
    assert.equal(w.market.mill.wood, plain.market.mill.wood);
    assert.deepEqual(w.market.marsh, plain.market.marsh);
    if (protectedPlayer) assert.equal(protectedPlayer.story.shelf.used, when);
    if (when === 4) {
      assert.equal(second.story.shelf.used, undefined);
      assert.match(view(w, p, 'oda', 'personal').shelfLink, /flood mark/);
      assert.match(scene(w, p).text, /Two sacks above it. Bone dry/);
      assert.doesNotMatch(scene(w, second).text, /Two sacks/);
    }
    check();
  }
  assert.equal(view(w, p, 'oda', 'personal').shelfLink, undefined);
  play(w, guest, 'thread');
  assert.equal(guest.story.shelf.start, 10);
  function reopenForMarket(source) {
    // Remove only the orders. Preserve the host’s own dawn rules.
    const plain = openValley({ seed: source.seed, difficulty: source.difficulty, ...fresh });
    day(plain, source.day);
    plain.market = structuredClone(source.market);
    return plain;
  }
});

test('An empty stall waits, one sack uses the frame, and a recalled crew saves none', () => {
  for (const recall of [true, false]) {
    const { w, p } = valley();
    finish(w, p, 'opening', 'grain');
    play(w, p, 'thread');
    day(w, 2);
    play(w, p, 'frame');
    day(w, 3);
    play(w, p, 'marsh');
    day(w, 4);
    w.market.marsh.grain = 1; // breakfast takes the only sack
    dawnMarkets(w);
    assert.equal(w.market.marsh.grain, 0);
    assert.equal(p.story.shelf.used, undefined);
    if (recall) play(w, p, 'dry');
    day(w, 5);
    w.market.marsh.grain = 2;
    dawnMarkets(w);
    assert.equal(w.market.marsh.grain, recall ? 0 : 1);
    assert.equal(p.story.shelf.saved, recall ? undefined : 1);
    assert.equal(p.story.shelf.used, recall ? 4 : 5);
    assert.ok(validHousehold(p.story, p, w));
  }
});

test('Checkpoints reject invented dates, extra fields, an unearned result and an earlier edition', () => {
  const { w, p } = valley();
  finish(w, p, 'opening', 'grain');
  play(w, p, 'thread');
  const live = reopen(snapshot(w));
  assert.deepEqual(live.players.p1.story, p.story);
  for (const damaged of [null, {}, [], { generation: 0 }, { start: 0 }, { start: 2 }, { held: 'grain' }, { used: 1 }]) {
    const bad = structuredClone(w);
    bad.players.p1.story.shelf = damaged && Object.keys(damaged).length ? { ...p.story.shelf, ...damaged } : damaged;
    assert.throws(() => restore(JSON.stringify(bad)));
  }
  day(w, 2);
  play(w, p, 'frame');
  day(w, 3);
  play(w, p, 'mill');
  day(w, 4);
  w.market.mill.grain = 5;
  dawnMarkets(w);
  assert.ok(validHousehold(p.story, p, w));
  const bad = (change, world = w) => assert.equal(validHousehold({
    ...p.story, shelf: { ...p.story.shelf, ...change },
  }, p, world), false);
  for (const change of [{ start: 2 }, { hung: 1.5 }, { frame: false }, { used: 3 }, { site: 'hill' },
    { sent: 2 }, { saved: 0 }, { saved: 3 }, { owner: 'p2' }]) bad(change);
  bad({}, { ...w, hf: undefined });
  bad({}, { ...w, seed: 1 }); // clear on day four
  bad({}, { ...w, players: { ...w.players, p2: { story: { ...p.story, household: 1 } } } });
});
