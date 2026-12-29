// A household chooses where its own seven sacks go. Run through the real
// conversation, host command, public stock and each seat’s view of the room.
import assert from 'node:assert/strict';
import test from 'node:test';
import { addPlayer, command, createWorld, restore, tick } from '../experiments/exile/frontier/simulation.js';
import { context, nearby } from '../experiments/exile/frontier/life.js';
import { recipeQuote } from '../experiments/exile/frontier/progress.js';
import { conversation, entries, notchPractice } from '../experiments/exile/frontier/story/notch.js';
import { validHousehold } from '../experiments/exile/frontier/story/index.js';
import { quote, residentSpot } from '../experiments/exile/frontier/economy.js';
import { homeFor } from '../experiments/exile/frontier/valley.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { downlink, receiver } from '../experiments/exile/frontier/stream.js';
import { emptyPantry } from '../experiments/exile/frontier/road-kitchens.js';
import { openValley, forSeat, snapshot, reopen } from '../experiments/exile/hf/host.js';
import { relief } from '../experiments/exile/hf/relief.js';

const view = (w, p, npc = 'home', topic = 'notch') => conversation(w, p, npc, context(w, p), topic);
const row = (w, p, id = 'notch') => entries(w, p, context(w, p)).find(q => q.id === id && (!q.done || id === 'notch'));
function stand(w, p, npc) {
  const { x, z } = npc === 'home' ? homeFor('home') : residentSpot(w, npc);
  Object.assign(p, { x, z });
  assert.ok(nearby(w, p, npc));
}
function offer(w, p, key, npc = 'home', topic = 'notch') {
  const scene = view(w, p, npc, topic);
  assert.equal(scene?.topic, topic);
  const choice = scene.choices.find(c => c.key === key);
  assert.ok(choice, topic + ' · ' + key);
  assert.ok(!choice.disabled, choice.disabled);
  return { kind: 'choice', npc, choice: choice.id };
}
function act(w, p, action) {
  const result = command(w, p.id, action);
  assert.ok(result.ok, result.message);
  return result;
}
function reject(w, p, action) {
  const before = JSON.stringify(w);
  assert.equal(command(w, p.id, action).ok, false);
  assert.equal(JSON.stringify(w), before);
}
function finish(w, p, topic, keys) {
  for (const key of keys.split(' ')) {
    const npc = topic === 'home' ? 'home' : row(w, p, topic).npc;
    stand(w, p, npc);
    act(w, p, offer(w, p, key, npc, topic));
  }
}
function founder(w, p, claim = 'grain') {
  Object.assign(p.bag, { grain: 45, wood: 50, coin: 40, herb: 8, iron: 4, fish: 4, rope: 3, stone: 4 });
  finish(w, p, 'opening', claim);
  finish(w, p, 'bread', 'seed loft names wheels commons');
  finish(w, p, 'river', 'light wood three lease mix ferries');
  finish(w, p, 'crown', 'grain scrap ring petition hour assembly');
}
function household(full = true, claim = 'grain', seats = 1) {
  const w = (full ? openValley : createWorld)({ seed: 4, difficulty: 'hearth' });
  for (let i = 1; i <= seats; i++) addPlayer(w, 'p' + i);
  const p = w.players.p1;
  founder(w, p, claim);
  assert.equal(row(w, p), undefined);
  finish(w, p, 'home', 'tenant plan sign');
  assert.equal(p.story.generation, 2);
  p.bag.grain = 11;
  return { w, p };
}

test('The Last Notch is optional after transfer. Reading it changes no household or goal.', () => {
  const old = household(false);
  assert.equal(row(old.w, old.p), undefined);
  assert.ok(!view(old.w, old.p).topics.some(t => t.id === 'notch'));
  assert.deepEqual(restore(JSON.stringify(old.w)), old.w);
  for (const claim of ['grain', 'cart', 'case']) {
    const { w, p } = household(true, claim);
    const original = JSON.stringify(w);
    const q = row(w, p);
    assert.ok(q?.optional && !q.done);
    assert.equal(q.npc, 'home');
    assert.equal(conversation(w, p, 'home', context(w, p)).topic, 'home');
    const scene = view(w, p);
    assert.equal(scene.topic, 'notch');
    assert.match(scene.text, { grain: /three/i, cart: /cart/i, case: /order/i }[claim]);
    assert.match(scene.text, /once/i);
    assert.deepEqual(scene.choices.map(c => c.cost), [{ grain: 7 }, { grain: 7 }]);
    assert.ok(scene.choices.every(c => c.xp === 0 && !c.disabled && c.id.length <= 256));
    const live = forSeat(w, 'p1');
    assert.deepEqual(view(live, live.players.p1), scene);
    assert.equal(JSON.stringify(w), original);
    reject(old.w, old.p, offer(w, p, 'kitchens'));
  }
});

test('The stall choice quotes this village and leaves a private receipt across a six-seat save', () => {
  const { w, p } = household(true, 'grain', 6);
  stand(w, p, 'ren');
  w.market.marsh.grain = 0;
  const seats = Object.keys(w.players).map(id => ({ id, send: downlink(id, forSeat), read: receiver() }));
  function verify(force) {
    for (const { id, send, read } of seats) {
      const wire = JSON.stringify(send.state(w, force));
      if (id !== 'p1') assert.doesNotMatch(wire, /notch|seven sacks|held my hand/i);
      const state = read(JSON.parse(wire));
      assert.equal(state.market.marsh.grain, w.market.marsh.grain);
      assert.deepEqual(state.players.p1.story, id === 'p1' ? p.story : { age: p.story.age, generation: 2 });
    }
  }
  verify(true);
  const scene = view(w, p, 'ren');
  const sale = scene.choices.find(c => c.key === 'stall');
  assert.match(sale.label, /Reed Marsh/);
  assert.match(sale.detail, /0.*7.*9.*6.*crowns/);
  assert.equal(quote(w, p, 'marsh', 'grain').buy, 9);
  const xp = p.xp, money = p.bag.coin, till = w.market.marsh.coin, serial = w.inquest.serial;
  const other = structuredClone(w.players.p2);
  const gift = offer(w, p, 'stall', 'ren');
  const report = act(w, p, gift);
  assert.equal(report.xp, 0);
  assert.equal(p.xp, xp);
  assert.equal(p.bag.coin, money);
  assert.equal(w.market.marsh.coin, till);
  assert.equal(p.bag.grain, 4);
  assert.equal(w.market.marsh.grain, 7);
  assert.equal(quote(w, p, 'marsh', 'grain').buy, 6);
  assert.equal(w.inquest.serial, serial + 7);
  assert.equal(w.inquest.records.at(-1).kind, 'aid');
  assert.deepEqual(w.players.p2, other);
  assert.ok(row(w, p).done);
  assert.match(row(w, p).text, /Reed Marsh.*7 barley.*9.*6/);
  verify(false);
  verify(true);
  reject(w, p, gift);
  const restored = reopen(snapshot(w)), heir = restored.players.p1;
  assert.deepEqual(heir.story.notch, p.story.notch);
  reject(restored, heir, gift);
  stand(restored, heir, 'home');
  restored.market.marsh.grain = 30;
  assert.match(view(restored, heir).text, /Reed Marsh.*9.*6/);
  assert.deepEqual(view(restored, heir).choices, []);
});

test('The kitchens hold exactly seven real portions. Service changes the count without identifying anyone.', () => {
  const { w, p } = household();
  const room = { topic: 'notch' };
  const key = () => panelStateKey(w, p, 'talk', room);
  const old = key(), stale = offer(w, p, 'kitchens');
  w.kitchens = { ...emptyPantry(), stock: 12, gifts: 12 };
  assert.notEqual(key(), old);
  reject(w, p, stale);
  assert.match(view(w, p).choices.find(c => c.key === 'kitchens').disabled, /6.*7/);
  w.kitchens.stock = w.kitchens.gifts = 11;
  const before = structuredClone(w.market);
  const gift = offer(w, p, 'kitchens');
  assert.match(view(w, p).choices.find(c => c.key === 'kitchens').detail, /11.*18/);
  act(w, p, gift);
  assert.deepEqual(w.market, before);
  assert.equal(p.bag.grain, 4);
  assert.deepEqual(w.kitchens, { ...emptyPantry(), stock: 18, gifts: 18 });
  reject(w, p, gift);
  const receipt = row(w, p).text;
  assert.match(receipt, /road kitchens/i);
  assert.equal(relief(w, 'ren', 'marsh', { alive: true, health: .39, satiety: .05, hydration: .8 }).food, .76);
  assert.equal(w.kitchens.stock, 17);
  assert.match(row(w, p).text, /served 1 portion/);
  assert.doesNotMatch(row(w, p).text, /Ren|healer|marsh/i);
  for (let i = 0; i < 8; i++) tick(w);
  assert.deepEqual(reopen(snapshot(w)).players.p1.story.notch, p.story.notch);
});

test('The host rejects stale offers, another seat, a closed post and barley already committed', () => {
  const { w, p } = household(true, 'grain', 2);
  const other = w.players.p2;
  const gift = offer(w, p, 'stall');
  assert.match(view(w, p).choices[0].detail, /stays|each/);
  reject(w, p, { ...gift, choice: gift.choice + '.7' });
  reject(w, other, gift);
  stand(w, p, 'ren');
  reject(w, p, gift);
  const local = offer(w, p, 'stall', 'ren');
  w.deceased = ['ren'];
  reject(w, p, local);
  delete w.deceased;
  w.unavailable = ['ren'];
  reject(w, p, local);
  delete w.unavailable;
  w.market.marsh.grain++;
  reject(w, p, local);
  stand(w, p, 'home');
  p.bag.grain = 9;
  p.pact = { key: 'grain', units: 3, site: 'camp', held: true };
  assert.ok(view(w, p).choices.every(c => c.disabled));
  reject(w, p, gift);
  p.pact = null;
  p.tradeSlip = { key: 'grain', amount: 3, sold: 0, to: 'camp' };
  assert.ok(view(w, p).choices.every(c => c.disabled));
  delete p.tradeSlip;
  p.bag.grain = 6;
  assert.ok(view(w, p).choices.every(c => c.disabled));
  reject(w, p, gift);
});

test('The household keeps one record after later transfers. Invalid receipts never restore.', () => {
  const { w, p } = household();
  act(w, p, offer(w, p, 'kitchens'));
  const original = structuredClone(p.story.notch);
  Object.assign(p.bag, { grain: 45, wood: 50, coin: 40, herb: 8, iron: 4, fish: 4, rope: 3, stone: 4 });
  finish(w, p, 'bread', 'pool benches late commons');
  finish(w, p, 'river', 'high crew clerk ferries');
  finish(w, p, 'crown', 'family vote assembly');
  finish(w, p, 'home', 'apprentice plan sign');
  assert.equal(p.story.generation, 3);
  assert.deepEqual(p.story.notch, original);
  assert.deepEqual(view(w, p).choices, []);
  assert.ok(row(w, p).done);
  assert.deepEqual(restore(JSON.stringify(w)), w);
  for (const edit of [{ generation: 1 }, { day: w.day + 1 }, { site: 'harbour' }, { spare: true }, { served: -1 }]) {
    const bad = structuredClone(w), a = bad.players.p1;
    Object.assign(a.story.notch, edit);
    assert.ok(!validHousehold(a.story, a));
    assert.throws(() => restore(JSON.stringify(bad)));
  }
  const short = structuredClone(w);
  short.kitchens.stock = short.kitchens.gifts = 6;
  assert.throws(() => restore(JSON.stringify(short)));
});

// Advance just the story calendar in focused tests. The browser check takes
// a real overnight rest and reloads paired world and resident checkpoints.
function morning(kind = 'stall', seats = 1) {
  const { w, p } = household(true, 'grain', seats);
  stand(w, p, 'ren');
  w.market.marsh.grain = 0;
  const gift = act(w, p, offer(w, p, kind, 'ren'));
  assert.equal(notchPractice(gift), null);
  assert.ok(row(w, p).done);
  assert.ok(!view(w, p, 'ren').topics.some(t => t.id === 'notch'));
  w.day++;
  return { w, p };
}

test('After dark stays optional, local and true to the count even when no one ate', () => {
  const { w, p } = morning('kitchens');
  const q = row(w, p);
  assert.ok(q.optional && !q.done && q.npc === 'ren' && q.site === 'marsh');
  const original = JSON.stringify(w);
  const scene = view(w, p, 'ren');
  assert.match(scene.text, /no portions|no one|none yet/i);
  assert.match(scene.text, /Mum.*after dark/);
  assert.deepEqual(scene.choices.map(c => c.key), ['bake', 'tally']);
  assert.equal(JSON.stringify(w), original);
  assert.notEqual(conversation(w, p, 'ren', context(w, p)).topic, 'notch');
  const stale = offer(w, p, 'tally', 'ren');
  relief(w, 'mara', 'camp', { alive: true, health: .39, satiety: .05, hydration: .8 });
  assert.match(view(w, p, 'ren').text, /1 portion/);
  assert.doesNotMatch(view(w, p, 'ren').text, /Mara|camp|carter/i);
  reject(w, p, stale);
  const action = offer(w, p, 'tally', 'ren');
  stand(w, p, 'home');
  assert.deepEqual(view(w, p).choices, []);
  assert.ok(!view(w, p, 'mara').topics.some(t => t.id === 'notch'));
  reject(w, p, action);
  stand(w, p, 'ren');
  w.unavailable = ['ren'];
  reject(w, p, action);
  delete w.unavailable;
  w.deceased = ['ren'];
  assert.ok(row(w, p).done);
  reject(w, p, action);
  stand(w, p, 'home');
  assert.match(view(w, p).text, /road kitchens.*Mum/);
  assert.deepEqual(view(w, p).choices, []);
});

test('A bake divides a real recipe between pack and stall. Only accepted work can count as practice.', () => {
  const { w, p } = morning('stall', 6);
  w.market.marsh.grain = 0;
  const scene = view(w, p, 'ren'), bake = scene.choices[0];
  assert.match(scene.text, /6.*9.*crowns/);
  assert.match(bake.detail, /1.*stall|stall.*1/i);
  const recipe = recipeQuote(w, p, 'bread');
  assert.deepEqual(bake.cost, recipe.cost);
  assert.deepEqual(bake.reward, { bread: recipe.yield.bread - 1 });
  const offerA = offer(w, p, 'bake', 'ren');
  assert.equal(notchPractice(offerA), null);
  assert.match(offerA.choice, /^notch\..*\.bake$/);
  assert.ok(offerA.choice.length <= 256);
  reject(w, w.players.p2, offerA);
  w.market.marsh.bread++;
  reject(w, p, offerA);
  const action = offer(w, p, 'bake', 'ren');
  const before = structuredClone({ bag: p.bag, counter: w.market.marsh, xp: p.xp, id: w.inquest.serial });
  const report = act(w, p, action);
  assert.equal(notchPractice(report), 'bake');
  assert.ok(report.message.includes(scene.speaker));
  assert.equal(notchPractice({ ...report, ok: false }), null);
  assert.equal(notchPractice({ ...report, topic: 'treaty' }), null);
  assert.deepEqual(p.bag, { ...before.bag, grain: before.bag.grain - 2, bread: before.bag.bread + 1 });
  assert.deepEqual(w.market.marsh, { ...before.counter, bread: before.counter.bread + 1 });
  assert.equal(w.inquest.serial, before.id + 1);
  assert.equal(w.inquest.records.at(-1).kind, 'aid');
  assert.equal(w.inquest.records.at(-1).key, 'bread');
  assert.equal(p.xp, before.xp);
  assert.ok(row(w, p).done && validHousehold(p.story, p));
  for (const id of Object.keys(w.players).slice(1)) {
    assert.doesNotMatch(JSON.stringify(forSeat(w, id)), /notch|after dark|warm loaf/i);
  }
  reject(w, p, action);
});

test('Held goods, a day change, a stale price and impossible market totals all fail without charging', () => {
  const { w, p } = morning();
  for (const [key, item] of [['bake', 'grain'], ['tally', 'wood']]) {
    const action = offer(w, p, key, 'ren');
    p.pact = { held: true, key: item, units: p.bag[item], site: 'marsh' };
    reject(w, p, action);
    p.pact = null;
    p.tradeSlip = { key: item, amount: p.bag[item], sold: 0, to: 'marsh' };
    reject(w, p, action);
    delete p.tradeSlip;
    w.day++;
    reject(w, p, action);
  }
  const stale = offer(w, p, 'tally', 'ren');
  w.market.marsh.grain = 0;
  reject(w, p, stale);
  const a = offer(w, p, 'bake', 'ren');
  w.inquest.serial = Number.MAX_SAFE_INTEGER;
  reject(w, p, a);
  w.inquest.serial = 14;
  w.market.marsh.bread = Number.MAX_SAFE_INTEGER;
  reject(w, p, a);
  assert.equal(p.story.notch.practice, undefined);
});

function review(w, p) {
  finish(w, p, 'bread', 'pool benches late commons');
  finish(w, p, 'river', 'high crew clerk ferries');
  finish(w, p, 'crown', 'family vote assembly');
  finish(w, p, 'home', 'apprentice plan');
}

test('A price stays with the reader. The next person may receive one note or none.', () => {
  for (const note of ['words', 'figures', null]) {
    const { w, p } = morning('kitchens');
    const before = structuredClone({ shops: w.market, purchases: p.purchases, bag: p.bag });
    const action = offer(w, p, 'tally', 'ren');
    assert.match(action.choice, /^notch\..*\.tally$/);
    const name = view(w, p, 'ren').speaker;
    const report = act(w, p, action);
    assert.equal(notchPractice(report), 'tally');
    assert.ok(report.message.includes(name));
    const price = quote(w, p, 'marsh', 'grain').buy;
    assert.equal(p.story.notch.practice.price, price);
    assert.match(row(w, p).text, new RegExp('Day 2.*' + price + ' crowns'));
    assert.deepEqual(w.market, before.shops);
    assert.deepEqual(p.bag, { ...before.bag, wood: before.bag.wood - 1 });
    assert.deepEqual(p.purchases, before.purchases);
    reject(w, p, action);
    review(w, p);
    const scene = view(w, p, 'home', 'home');
    assert.ok(scene.text.includes('You remember the mill. What should ' + p.story.heir.name + ' know?'));
    assert.match(scene.text, /Leave one note or sign without one\./);
    assert.doesNotMatch(scene.text, /play both lives/i);
    assert.deepEqual(scene.choices.map(c => c.key), ['sign', 'wait', 'words', 'figures']);
    if (note) {
      const old = offer(w, p, 'sign', 'home', 'home');
      finish(w, p, 'home', note);
      assert.equal(p.story.generation, 2);
      assert.ok(p.story.handover);
      assert.deepEqual(view(w, p, 'home', 'home').choices.map(c => c.key), ['sign', 'wait']);
      reject(w, p, old);
    }
    finish(w, p, 'home', 'sign');
    assert.equal(p.story.generation, 3);
    assert.equal(p.story.notch.note, note || undefined);
    assert.equal(p.story.notch.practice.price, undefined);
    assert.doesNotMatch(view(w, p).text, /crowns/);
    assert.equal(/Mum/.test(view(w, p).text), note === 'words');
    assert.equal(/7 barley/.test(view(w, p).text), note === 'figures');
    stand(w, p, 'nell');
    const reserve = view(w, p, 'nell', 'bread').choices.find(c => c.key === 'pool');
    assert.equal(/note/.test(reserve.detail), !!note);
    assert.deepEqual(p.purchases, before.purchases);
    assert.ok(validHousehold(p.story, p));
    finish(w, p, 'bread', 'pool');
    stand(w, p, 'oda');
    const scene2 = view(w, p, 'oda', 'bread');
    assert.equal(scene2.title, 'Thirty places');
    assert.equal(scene2.choices.length, note ? 3 : 2);
    if (!note) continue;
    const item = note === 'words' ? 'bread' : 'wood';
    const key = note === 'words' ? 'lateBread' : 'tallyDoor';
    p.bag[item] = 3;
    const signed = offer(w, p, key, 'oda', 'bread');
    p.tradeSlip = { key: item, amount: 3, sold: 0, to: 'hill' };
    reject(w, p, signed);
    delete p.tradeSlip;
    w.deceased = ['oda'];
    assert.equal(view(w, p, 'oda', 'bread').choices.length, 2);
    reject(w, p, signed);
    delete w.deceased;
    const ledger = act(w, p, signed);
    assert.equal(notchPractice(ledger), null);
    assert.equal(p.bag[item], item === 'bread' ? 1 : 2);
    assert.equal(p.story.decisions.hands, key);
    assert.ok(validHousehold(p.story, p));
    assert.match(row(w, p).text, /ten|10/i);
    reject(w, p, signed);
  }
});

test('The next cook can disagree. Edited practice, note and reply records fail household validation.', () => {
  const { w, p } = morning();
  act(w, p, offer(w, p, 'bake', 'ren'));
  review(w, p);
  finish(w, p, 'home', 'words sign');
  finish(w, p, 'bread', 'pool benches');
  assert.equal(p.story.decisions.hands, 'benches');
  assert.ok(validHousehold(p.story, p));
  for (const edit of [
    { practice: { kind: 'bake', day: 1 } }, { practice: { kind: 'bake', day: 3 } },
    { practice: { kind: 'tally', day: 2, price: 4 } }, { practice: null },
    { note: 'both' }, { used: true }, { used: false },
  ]) {
    const s = structuredClone(p.story);
    Object.assign(s.notch, edit);
    assert.equal(validHousehold(s, p), false);
  }
});

test('Putting the papers away withdraws an unsigned note. No choice attaches to a different heir.', () => {
  const { w, p } = morning();
  act(w, p, offer(w, p, 'tally', 'ren'));
  review(w, p);
  const chosen = p.story.heir.name;
  finish(w, p, 'home', 'words wait change tenant plan');
  assert.notEqual(p.story.heir.name, chosen);
  assert.equal(p.story.notch.note, undefined);
  assert.ok(p.story.notch.practice.price);
  finish(w, p, 'home', 'figures sign');
  assert.equal(p.story.notch.note, 'figures');
  assert.equal(p.story.notch.practice.price, undefined);
  assert.ok(validHousehold(p.story, p));
});

test('A pre-visit gift and the original transfer commands still load without creating a note', () => {
  // Captured in a separate run of the gift-only version.
  const { w, p } = household();
  const old = { kind: 'choice', npc: 'home', choice: 'notch.4.0.2.21.1.home.camp.grain.11.19.3.3.0.0.stall' };
  const receipt = { kind: 'stall', generation: 2, day: 1, site: 'camp', before: 19, ask: 3, after: 3 };
  act(w, p, old);
  assert.deepEqual(p.story.notch, receipt);
  const again = reopen(snapshot(w)), a = again.players.p1;
  reject(again, a, old);
  for (const choice of [
    '22.nell.mill.pool', '23.oda.hands.benches.wood1', '24.mara.price.late', '25.nell.breadLaw.commons',
    '26.ivo.fleet.high', '27.oda.pass.crew', '28.tam.safety.clerk.coin1', '29.ivo.riverLaw.ferries',
    '30.sefa.deeds.family', '31.mara.tenure.vote', '32.varric.crownLaw.assembly',
    '33.home.nominate.apprentice', '34.home.transfer.plan', '35.home.confirm.sign',
  ]) {
    const npc = choice.split('.')[1];
    stand(again, a, npc);
    act(again, a, { kind: 'choice', npc, choice });
  }
  assert.equal(a.story.generation, 3);
  assert.deepEqual(a.story.notch, receipt);
  assert.deepEqual(reopen(snapshot(again)).players.p1.story.notch, receipt);
});
