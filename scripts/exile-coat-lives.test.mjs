import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, restore, tick } from '../experiments/exile/frontier/simulation.js';
import { openValley, snapshot, reopen } from '../experiments/exile/hf/host.js';
import { lotQuote } from '../experiments/exile/frontier/economy.js';
import { bearing } from '../experiments/exile/frontier/valley.js';
import { makeGear, RECIPES } from '../experiments/exile/frontier/progress.js';
import { balance, coatPractice, customs } from '../experiments/exile/frontier/story/coat.js';
import { deposits } from '../experiments/exile/frontier/story/coat-post.js';
import { mends } from '../experiments/exile/frontier/story/coat-work.js';
import { act, ask, atMill, finish, household, option, passOn, reject, row, stand, view } from './exile-coat-fixture.mjs';

test('The question survives 24 newer notes, an unpaid transfer and a later voluntary return', () => {
  const { w, p } = household();
  act(w, p, ask(w, p, 'ivo', 'open'));
  act(w, p, ask(w, p, 'dena', 'borrow'));
  finish(w, p, 'home', 'apprentice plan sign');
  assert.match(view(w, p, 'home').text, /your teacher/i);
  stand(w, p, 'dena');
  act(w, p, deposits(w, p)[0].action);
  assert.equal(balance(p.story.coat), 0);
  assert.equal(row(w, p, 'coatReturn'), undefined);
  const reply = act(w, p, ask(w, p, 'home', 'ask'));
  assert.match(reply.message, /still owed 2 wool/);
  assert.equal(coatPractice(reply), null);
  const hand = ask(w, p, 'ivo', 'hand');
  const watch = act(w, p, ask(w, p, 'ivo', 'watch'));
  assert.match(watch.message, /post.*twice/);
  assert.doesNotMatch(watch.message, /warm hand/i);
  reject(w, p, hand);
  passOn(w, p);
  assert.equal(row(w, p).npc, 'nell');
  stand(w, p, 'nell');
  assert.match(view(w, p, 'nell').text, /counted five/);
  const count = act(w, p, ask(w, p, 'nell', 'follow'));
  assert.match(count.message, /Six/);
  assert.match(view(w, p, 'nell').text, /palace.*torn pocket.*Ivo.*two fingers/i);
  assert.deepEqual(customs(w, p), []);
  const bag = structuredClone(p.bag);
  const tell = ask(w, p, 'nell', 'tell');
  act(w, p, tell);
  reject(w, p, tell);
  assert.deepEqual(p.bag, bag);
  assert.deepEqual(customs(w, p), ['tell']);
  assert.ok(row(w, p).done);
  passOn(w, p);
  assert.equal(p.story.generation, 4);
  assert.equal(p.story.history.length, 24);
  assert.ok(!p.story.history.some(q => /return 2 wool/i.test(q.text)));
  assert.match(row(w, p).text, /flour.*smoke/);
  assert.deepEqual(customs(w, p), ['tell']);
  assert.deepEqual(reopen(snapshot(w)).players.p1.story.coat, p.story.coat);
});

test('A tenant, an adult child and a late reader hear different accounts. The rail and mill can both close.', () => {
  const { w, p } = household();
  act(w, p, ask(w, p, 'ivo', 'open'));
  finish(w, p, 'home', 'tenant plan sign');
  assert.match(view(w, p, 'home').text, /rent book/);
  act(w, p, ask(w, p, 'home', 'ask'));
  const touch = ask(w, p, 'ivo', 'hand');
  w.unavailable = ['ivo'];
  assert.equal(row(w, p).npc, 'home');
  reject(w, p, touch);
  act(w, p, ask(w, p, 'home', 'peg'));
  delete w.unavailable;
  passOn(w, p);
  w.deceased = ['nell', 'ivo', 'dena'];
  assert.equal(row(w, p).npc, 'home');
  const paper = act(w, p, ask(w, p, 'home', 'peg'));
  assert.match(paper.message, /cook wrote/);
  assert.match(view(w, p, 'home').text, /palace.*torn pocket.*Ivo.*two fingers/i);
  assert.ok(!view(w, p, 'home').choices.some(q => q.key === 'seek'));
  act(w, p, ask(w, p, 'home', 'tell'));
  assert.ok(row(w, p).done);
  const family = household();
  act(family.w, family.p, ask(family.w, family.p, 'ivo', 'open'));
  // Only the private story calendar advances in this branch.
  for (const [day, key] of [[1, '0'], [2, '0'], [2, 'ask'], [3, 'yes']]) {
    family.w.day = day;
    act(family.w, family.p, ask(family.w, family.p, 'nell', key, 'personal'));
  }
  finish(family.w, family.p, 'home', 'family plan sign');
  assert.ok(family.p.story.legacy.family);
  assert.equal(family.p.story.age, 22);
  assert.match(view(family.w, family.p, 'home').text, /reach the latch/);
  const late = household();
  finish(late.w, late.p, 'home', 'tenant plan sign');
  passOn(late.w, late.p);
  const old = reopen(snapshot(late.w)), reader = old.players.p1;
  assert.equal(reader.story.coat, undefined);
  act(old, reader, ask(old, reader, 'home', 'open'));
  assert.equal(reader.story.coat.loan, undefined);
  assert.equal(row(old, reader).npc, 'ivo');
  stand(old, reader, 'ivo');
  assert.doesNotMatch(view(old, reader, 'ivo').text, /out of the mud/);
  act(old, reader, ask(old, reader, 'ivo', 'hand'));
  assert.equal(row(old, reader).npc, 'nell');
  assert.deepEqual(reopen(snapshot(old)).players.p1.story.coat, reader.story.coat);
});

test('Making the public line consumes the actual recipe. The crew supplies one wool only in good standing.', () => {
  for (const debt of ['never', 'owing', 'settled']) {
    const { w, p } = atMill({ loan: debt !== 'never', seats: 2 });
    if (debt === 'settled') {
      stand(w, p, 'dena');
      act(w, p, deposits(w, p)[0].action);
    }
    const q = ask(w, p, 'nell', 'seek');
    const { grain, wool } = p.bag, { xp } = p, before = structuredClone(w.market);
    act(w, p, q);
    assert.deepEqual(w.market, before);
    assert.equal(row(w, p).npc, 'dena');
    const m = w.market.hill;
    m.wool = 4;
    const old = ask(w, p, 'dena', 'bundle');
    assert.equal(option(w, p, 'dena', 'bundle').crew, debt !== 'owing');
    m.wool = 2;
    reject(w, p, old);
    assert.equal(option(w, p, 'dena', 'bundle').crew, false);
    m.wool = 4;
    const offer = ask(w, p, 'dena', 'bundle');
    const n = m.rope, pending = w.inquest.serial;
    p.tradeSlip = { key: 'grain', amount: grain, sold: 0, to: 'hill' };
    reject(w, p, offer);
    delete p.tradeSlip;
    w.inquest.serial = Number.MAX_SAFE_INTEGER - 2;
    reject(w, p, offer);
    w.inquest.serial = pending;
    w.unavailable = ['dena'];
    reject(w, p, offer);
    delete w.unavailable;
    const made = act(w, p, offer);
    reject(w, p, offer);
    assert.equal(coatPractice(made), 'bundle');
    assert.equal(p.xp, xp);
    assert.equal(grain - p.bag.grain, RECIPES.rope.cost.grain);
    assert.equal(wool - p.bag.wool + 4 - m.wool, RECIPES.rope.cost.wool);
    assert.equal(m.wool, debt === 'owing' ? 4 : 3);
    assert.equal(m.rope - n, RECIPES.rope.yield.rope);
    assert.equal(balance(p.story.coat), debt === 'owing' ? 2 : 0);
    assert.deepEqual(customs(w, p), ['bundle', 'tell']);
    assert.deepEqual(reopen(snapshot(w)).players.p1.story.coat, p.story.coat);
    if (debt === 'owing') {
      const bad = structuredClone(w);
      bad.players.p1.story.coat.end.crew = true;
      assert.throws(() => restore(JSON.stringify(bad)));
      act(w, p, deposits(w, p)[0].action);
      assert.equal(balance(p.story.coat), 0);
    }
  }
});

test('Starting a custom needs this seat, dated evidence and enough real market changes', () => {
  const { w, p } = atMill({ loan: true, seats: 2 });
  act(w, p, ask(w, p, 'dena', 'bundle'));
  const stranger = w.players.p2;
  assert.deepEqual(customs(w, stranger), []);
  assert.deepEqual(customs(w, { ...stranger, story: p.story }), []);
  assert.deepEqual(customs(w, p), ['bundle', 'tell']);
  const before = structuredClone(w);
  for (const edit of [
    x => { x.inquest.serial = 3; },
    x => { delete x.inquest; },
    x => { x.players.p1.story.coat.end.day = x.day + 1; },
    x => { x.players.p1.story.coat.end.crew = true; },
    x => { x.players.p1.story.coat.visits = { light: { generation: 3, day: x.day } }; },
  ]) {
    const copy = structuredClone(w);
    edit(copy);
    assert.deepEqual(customs(copy, copy.players.p1), []);
  }
  assert.deepEqual(w, before);
});

test('A local line needs Ropewalk. Three public rope can be bought normally. The maker cannot repeat the gift.', () => {
  const { w, p } = atMill({ seats: 2 });
  assert.ok(!view(w, p, 'nell').choices.some(q => q.key === 'bundle'));
  p.bag.wool = 3;
  act(w, p, { kind: 'research', id: 'weaving' });
  const mill = w.market.mill, b = w.players.p2;
  stand(w, b, 'nell');
  const q = ask(w, p, 'nell', 'bundle'), before = [mill.rope, p.bag.grain, p.bag.wool];
  act(w, p, q);
  assert.deepEqual([mill.rope, p.bag.grain, p.bag.wool], [before[0] + 3, before[1] - 2, before[2] - 1]);
  b.bag.coin = 100;
  act(w, b, lotQuote(w, b, 'mill', 'rope', 'buy', 3));
  assert.equal(mill.rope, before[0]);
  passOn(w, p);
  stand(w, p, 'nell');
  reject(w, p, q);
  assert.deepEqual(customs(w, p), ['bundle', 'tell']);
});

test('A mend spends real wool and yarrow. A fitted coat keeps its maker, grade and bills through a player sale.', () => {
  const { w, p } = atMill({ seats: 2 });
  const item = p.gear.find(g => g.id === p.worn.body);
  item.wear = 29;
  assert.deepEqual(mends(w, p), []);
  const freeLesson = option(w, p, 'nell', 'seam');
  assert.match(freeLesson.detail, /free.*Pack.*1 wool and 1 yarrow/i);
  const beforeLesson = structuredClone(p.bag);
  const lesson = act(w, p, ask(w, p, 'nell', 'seam'));
  assert.deepEqual(p.bag, beforeLesson);
  assert.equal(item.wear, 29);
  assert.equal(coatPractice(lesson), null);
  assert.deepEqual(customs(w, p), ['seam', 'tell']);
  const old = mends(w, p)[0].action;
  item.wear--;
  reject(w, p, old);
  stand(w, p, 'home');
  p.artifacts.push('ruins');
  p.bag.glass = 1;
  act(w, p, { kind: 'fit', id: item.id, key: 'ruins' });
  const before = structuredClone(item);
  const { wool, herb } = p.bag, xp = p.xp;
  const q = mends(w, p)[0];
  assert.match(q.detail, /28% → 100%/);
  p.pact = { held: true, key: 'herb', site: 'hill', units: herb };
  reject(w, p, q.action);
  p.pact = null;
  const repair = act(w, p, q.action);
  assert.equal(coatPractice(repair), 'seam');
  assert.equal(p.xp, xp);
  assert.deepEqual(item, { ...before, wear: 100 });
  assert.deepEqual([p.bag.wool, p.bag.herb], [wool - 1, herb - 1]);
  reject(w, p, q.action);
  p.bag.wool++;
  p.bag.herb++;
  item.wear = 28;
  reject(w, p, q.action);
  const stale = mends(w, p)[0].action;
  act(w, p, { kind: 'equip', id: item.id });
  act(w, p, { kind: 'list', id: item.id, amount: 7 });
  reject(w, p, stale);
  const b = w.players.p2;
  stand(w, b, 'home');
  act(w, b, { kind: 'accept', id: w.offers[0].id });
  assert.equal(b.gear.find(g => g.id === item.id), item);
  assert.equal(item.bills[0].coin, 7);
  assert.deepEqual(item.orb, before.orb);
  act(w, b, { kind: 'equip', id: item.id });
  reject(w, b, stale);
  assert.deepEqual(mends(w, b), []);
  assert.deepEqual(reopen(snapshot(w)).players.p2.gear, b.gear);
  const metal = makeGear(w, p, 'plate', 'mine', 2);
  act(w, p, { kind: 'equip', id: metal.id });
  metal.wear = 1;
  assert.deepEqual(mends(w, p), []);
});

test('A seam start repairs a broken travel coat before any charter. A fresh ordinary household has no lesson.', () => {
  const cases = [];
  for (const seam of [true, false]) {
    const w = openValley({ seed: 28, difficulty: 'hearth' }), p = addPlayer(w, 'p1');
    if (seam) w.custom = 'seam';
    const coat = p.gear.find(g => g.id === p.worn.body);
    coat.wear = 0;
    assert.equal(p.story.opening, null);
    assert.deepEqual(customs(w, p), []);
    if (seam) {
      const q = mends(w, p)[0];
      cases.push(q.action);
      act(w, p, q.action);
      assert.equal(coat.wear, 100);
      assert.equal(p.bag.wool, 0);
      assert.equal(p.bag.herb, 0);
      assert.equal(row(w, p), undefined);
      finish(w, p, 'opening', 'grain');
    } else {
      assert.deepEqual(mends(w, p), []);
      reject(w, p, cases[0]);
    }
  }
});

test('An ordinary wolf still drops one wool and the market still buys it', () => {
  const w = openValley({ seed: 28, difficulty: 'road' }), p = addPlayer(w, 'p1');
  const wolf = w.enemies.find(e => e.kind === 'wolf');
  // Hold the last hit constant. Let the existing melee contact and loot run.
  Object.assign(wolf, { x: p.x + 1.1, z: p.z, health: 1, until: 10 });
  const before = p.bag.wool, money = p.bag.coin;
  act(w, p, { kind: 'strike', yaw: bearing(p, wolf) });
  while (w.tick < 12) tick(w);
  assert.equal(wolf.health, 0);
  assert.equal(p.bag.wool, before + 1);
  assert.equal(p.stats.kills, 1);
  const sale = lotQuote(w, p, 'camp', 'wool', 'sell', 1);
  act(w, p, sale);
  assert.equal(p.bag.coin, money + sale.price);
  assert.equal(p.bag.wool, before);
});
