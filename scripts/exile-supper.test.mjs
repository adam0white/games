import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorld, addPlayer, restore, REVISION } from '../experiments/exile/frontier/simulation.js';
import { fieldTrip, pickField, validFieldRoute } from '../experiments/exile/frontier/fieldwork.js';
import { cargoLine } from '../experiments/exile/frontier/road-talk.js';
import { bind } from '../experiments/exile/hf/roles.js';
import { joinRoad, schedule, marker, moveCarriers, validRoads, standing, timetable, stallLimit } from '../experiments/exile/frontier/wayfarers.js';
import { quote } from '../experiments/exile/frontier/economy.js';
import { kitchenFee } from '../experiments/exile/frontier/marsh-bell.js';
import { attach, checkpoint } from '../experiments/exile/hf/kernel.js';
import { scheduled, stops, validStops } from '../experiments/exile/frontier/road-stops.js';
import { arriving, gathering, applyRoad, refreshRoad, roadEligible } from '../experiments/exile/hf/people-roads.js';
import { time, HOUR } from '../experiments/exile/hf/people-cast.js';

// Set up an arriving smith with the minimum balance for a bed, a repair
// or a pre-paid delivery. Settle through the ordinary travel code. Only
// the host-side supper receipt is under test here, not the HF choice.
function stop(kind, coal = 1, tick = 2500) {
  const w = createWorld({ seed: 11, difficulty: 'hearth', full: true });
  addPlayer(w, 'p1');
  attach(w);
  const { h } = checkpoint(w);
  const c = w.carriers.find(row => row.trade === 'smith');
  const shop = w.market.harbour;
  Object.assign(shop, { coal, grain: 12, meal: 0, bread: 0, fish: 0, coin: 700, iron: 13 });
  w.tick = w.dayTime = tick;
  const bid = quote(w, null, 'harbour', 'coal').sell;
  const price = quote(w, null, 'harbour', 'iron').buy;
  const repair = kind === 'repair';
  Object.assign(c, { site: 'mine', from: 'mine', key: 'coal', count: 1, cost: 1,
    coin: (repair ? 110 + price : 109) - bid, trips: repair ? 2 : 0 });
  if (kind === 'delivery') {
    w.day++;
    w.tick += w.dayLength;
    for (const row of w.carriers) row.day = w.day;
    w.consumption.harbour = { food: null };
    Object.assign(c, { key: 'grain', count: 2, cost: 3, coin: kitchenFee(2) });
  }
  c.trip = { depart: w.tick - w.dayTime + 1000, end: w.tick, to: 'harbour' };
  if (kind === 'delivery') c.trip.hire = { price: 6, fee: c.coin };
  const person = marker(c.trade), row = h.posts[person];
  row.loaded = { to: 'harbour' };
  const purse = c.coin;
  // This fixture isolates settlement from the journey. Reuse the real
  // stock and carrier without the private clock's pending-finish guard.
  moveCarriers({ ...w });
  assert(validRoads(w));
  const arrival = {};
  assert(applyRoad(w, h, person, { action: 'road' }, arrival));
  assert.equal(arrival.material, c.coin - purse);
  const retry = {};
  applyRoad(w, h, person, { action: 'road' }, retry);
  assert(!('material' in retry));
  assert.equal(row.arrival.net, c.coin - purse);
  assert.equal(c.receipt.earned, kind === 'delivery' ? kitchenFee(2) : bid);
  row.meals = 1;
  refreshRoad(w, h, person, time(w));
  const supper = row.recipes.find(q => q.action === 'eat');
  assert(supper.supper);
  assert.equal(c.receipt.supper, undefined, 'a price check cannot create a meal receipt');
  const before = c.coin, stock = shop.grain, till = shop.coin, actual = {};
  assert(applyRoad(w, h, person, supper, actual));
  assert(!applyRoad(w, h, person, supper, {}), 'no second charge on a repeated supper');
  const paid = before - c.coin;
  assert.deepEqual(c.receipt.supper, { key: 'grain', price: paid });
  assert.equal(actual.material, -paid);
  assert.equal(shop.coin, till + paid);
  assert.equal(shop.grain, stock - 1);
  assert(validRoads(w));
  return { w, c, before, net: arrival.material };
}

test('a paid supper can take the purse below the earlier lodging and repair thresholds', () => {
  for (const kind of ['bed', 'repair']) {
    const { w, c, before } = stop(kind);
    assert.equal(before, kind === 'bed' ? 107 : 108);
    assert.equal(!!c.receipt.repair, kind === 'repair');
    const text = JSON.stringify(w);
    assert.equal(JSON.stringify(restore(text)), text);
    const copy = JSON.parse(text);
    copy.version = REVISION;
    assert.throws(() => restore(JSON.stringify(copy)));
    for (const change of [
      q => { q.coin--; },
      q => { delete q.receipt.supper; },
      q => { q.receipt.supper.key = 'coal'; },
      q => { q.receipt.supper.price = 10; },
      q => { q.receipt.supper.price = 0; },
    ]) {
      const bad = JSON.parse(text);
      change(bad.carriers.find(row => row.trade === 'smith'));
      assert.throws(() => restore(JSON.stringify(bad)));
    }
  }
});

test('sale proceeds can be positive, zero or negative after the bed and the smith’s repair', () => {
  for (const [coal, expected] of [[1, 2], [3, 0], [4, -1]]) {
    const { w, c, net } = stop('repair', coal);
    assert.equal(net, expected);
    const restored = restore(JSON.stringify(w)).carriers.find(row => row.trade === 'smith');
    assert.deepEqual(restored.receipt, c.receipt);
    assert.equal(restored.coin, c.coin);
  }
});

test('a drink cannot occupy the last instant of an actual delivery or a field shift', () => {
  const w = createWorld({ seed: 11, difficulty: 'hearth', full: true });
  attach(w);
  const { h } = checkpoint(w), c = w.carriers[0], person = marker(c.trade);
  const drink = { action: 'flask', duration: HOUR / 4 };
  w.tick = w.dayTime = 1500;
  c.trip = { depart: 1000, end: 1620 };
  const admits = until => {
    const latest = time(w, until) - drink.duration;
    assert(roadEligible(w, h, person, drink, latest - 2));
    // The next action can start only after the receipt's millisecond.
    assert(!roadEligible(w, h, person, drink, latest - 1));
    assert(!roadEligible(w, h, person, drink, latest));
    assert(!roadEligible(w, h, person, drink, latest + 1));
  };
  admits(1620);
  c.trip.forage = { at: 1580, finish: 1620 };
  admits(1580);
});

test('a cash-poor workshop can spend its kitchen fee at the destination', () => {
  const { w, c, before } = stop('delivery');
  assert.equal(before, c.receipt.earned);
  assert(c.coin < c.receipt.earned);
  delete c.receipt.supper;
  assert(!validRoads(w));
});

test('a long road reserves real breaks, never a second opportunity to eat from the same till', () => {
  const w = createWorld({ seed: 11, difficulty: 'hearth', full: true });
  attach(w);
  const { h } = checkpoint(w), c = w.carriers.find(q => q.trade === 'smith');
  const id = marker(c.trade), r = h.posts[id], shop = w.market[c.site];
  c.trip = { to: 'harbour', depart: 1540, end: 5840, rests: true };
  r.loaded = { to: c.trip.to };
  assert(scheduled(c.trip));
  assert(validStops(c.trip));
  assert(!validStops(c.trip, false));
  assert(!validStops({ ...c.trip, rests: undefined }));
  assert(!validStops({ ...c.trip, forage: {} }));
  assert.deepEqual(stops(c.trip), [
    { from: 2200, until: 2450 }, { from: 3110, until: 3360 },
    { from: 4020, until: 4270 }, { from: 4930, until: 5180 },
  ]);
  refreshRoad(w, h, id, time(w));
  const breakfast = r.recipes.find(a => a.breakfast), paid = {};
  assert(breakfast);
  const { price, key } = breakfast;
  const till = shop.coin, purse = c.coin, stock = shop[key];
  c.trip.hire = { fee: purse - price + 1 };
  assert(!applyRoad(w, h, id, breakfast, paid));
  delete c.trip.hire;
  assert(applyRoad(w, h, id, breakfast, paid));
  assert(!applyRoad(w, h, id, breakfast, {}));
  assert.equal(c.coin, purse - price);
  assert.equal(shop.coin, till + price);
  assert.equal(shop[key], stock - 1);
  assert.equal(c.meal, null, 'the quote uses the original load capacity');
  assert.deepEqual(r.breakfast, { key, price });
  assert.deepEqual(paid, { material: -price, consumed: { food: .76 } });
  assert.equal(r.meals, 1);

  w.tick = w.dayTime = 3110;
  Object.assign(r, { thirsty: true, urge: true });
  refreshRoad(w, h, id, time(w));
  const nap = r.recipes.find(a => a.action === 'nap');
  assert.equal(nap.duration, HOUR);
  assert(roadEligible(w, h, id, nap, time(w)));
  assert(!roadEligible(w, h, id, nap, time(w) + 1));
  for (const action of ['relief', 'drink']) {
    const a = r.recipes.find(rec => rec.action === action);
    assert(a);
    assert(applyRoad(w, h, id, a, {}));
    assert(!roadEligible(w, h, id, a, time(w) + a.duration), 'a stale break cannot repeat after relief');
  }
  refreshRoad(w, h, id, time(w) + HOUR / 2);
  assert.deepEqual(r.recipes.map(q => q.action), ['rest', 'nap']);
  w.tick = w.dayTime = 3360;
  refreshRoad(w, h, id, time(w));
  assert.deepEqual(r.recipes.map(q => q.action), ['road']);
});

test('a delayed sale needs a real finish request for the same worker, activity and tick', () => {
  const w = createWorld({ seed: 11, difficulty: 'hearth', full: true });
  attach(w);
  const { h } = checkpoint(w), c = w.carriers[0], person = marker(c.trade);
  const r = h.posts[person];
  w.tick = w.dayTime = 2400;
  c.trip = { to: 'mine', depart: 1500, end: w.tick, late: w.tick + 80 };
  refreshRoad(w, h, person, time(w) + 1);
  assert.deepEqual(r.recipes.map(q => q.action), ['handover']);
  const action = r.recipes[0];
  assert(roadEligible(w, h, person, action, time(w) + 1));
  assert(!roadEligible(w, h, person, action, time(w) + 2));
  const activityId = 'seated-sale';
  r.active = { ...action, start: time(w) + 1, activityId };
  h.at = time(w, c.trip.late);
  h.requests = [{ person, kind: 'action', stage: 'finish', activityId, boundaryAt: h.at }];
  assert(!arriving(w, h, c.trade));
  w.tick = w.dayTime = c.trip.late;
  assert(arriving(w, h, c.trade));
  for (const change of [{ person: 'someone-else' }, { stage: 'interrupt' }, { activityId: 'old' }]) {
    assert(!arriving(w, { ...h, requests: [{ ...h.requests[0], ...change }] }, c.trade));
  }
  assert(!gathering(w, h, c.trade));
  r.active.action = 'basket';
  assert(gathering(w, h, c.trade));
  assert(!arriving(w, h, c.trade));
  r.active.action = 'drink';
  assert(!arriving(w, h, c.trade));
});

test('missing the basket shift leaves the barley, the purse and the regrowth clock alone', () => {
  for (const completed of [false, true]) {
    const w = createWorld({ seed: 11, full: true, difficulty: 'hearth' });
    const c = w.carriers.find(row => row.trade === 'tailor');
    w.day = c.day = 2;
    w.tick = w.dayLength;
    c.coin = 1;
    bind(w, { workshops: true, gathering: trade => trade === c.trade && completed });
    const offers = fieldTrip(w, c, standing(w, c, c.site), null, timetable, stallLimit, null, true);
    const trip = c.trip = offers.find(q => q.key === 'grain').trip;
    const f = trip.forage;
    const times = timetable(w, c, trip.meters);
    w.tick = f.finish;
    w.dayTime = w.tick - w.dayLength;
    pickField(w, c);
    pickField(w, c);
    assert.equal(c.coin, 1);
    assert.equal(c.count, completed ? 2 : 0);
    assert.equal(f.ate, Number(completed));
    assert.equal(!!w.regrow[f.node], completed);
    assert(validFieldRoute(w, c, times, new Set(), true));
    if (completed) continue;
    assert(!validFieldRoute(w, c, times, new Set(), false));
    assert.equal(f.reason, 'missed');
    const report = cargoLine(c);
    assert.match(report, /finish/);
    w.tick = trip.end;
    w.dayTime = w.tick - w.dayLength;
    moveCarriers(w);
    assert.equal(c.receipt.forage.reason, 'missed');
    assert.equal(cargoLine(c), report);
    assert.equal(c.coin, 1);
  }
});

test('a paid supper stays available after midnight and must finish before the 08:00 reset', () => {
  for (const tick of [4000, 5000, 5840]) {
    const { w, c } = stop('bed', 1, tick);
    assert(c.receipt.supper);
    assert.equal(JSON.stringify(restore(JSON.stringify(w))), JSON.stringify(w));
  }
  const w = createWorld({ seed: 11, full: true, difficulty: 'hearth' });
  attach(w);
  const { h } = checkpoint(w), c = w.carriers[0], person = marker(c.trade), r = h.posts[person];
  r.loaded = { to: c.site };
  r.meals = 1;
  w.tick = w.dayTime = w.dayLength - 63;
  refreshRoad(w, h, person, time(w));
  const meal = r.recipes.find(a => a.action === 'eat');
  assert(meal.supper);
  assert(roadEligible(w, h, person, meal, time(w)));
  const dawn = time(w, w.dayLength);
  assert(!roadEligible(w, h, person, meal, dawn - meal.duration));
  w.tick++;
  w.dayTime++;
  refreshRoad(w, h, person, time(w));
  assert(!r.recipes.some(a => a.action === 'eat'));
});

function atMarsh(coin = 4, meal = null, live = true, rules = {}) {
  const w = createWorld({ seed: 87201, difficulty: 'hearth', full: true, lived: rules.lived });
  if (rules.hf) w.hf = rules.hf;
  addPlayer(w, 'p1');
  w.day = 2;
  for (const c of w.carriers) c.day = w.day;
  const at = tick => {
    w.tick = tick;
    w.dayTime = tick - w.dayLength;
  };
  at(w.dayLength);
  const c = w.carriers.find(row => row.trade === 'sailor'), id = marker(c.trade);
  Object.assign(c, { site: 'marsh', coin, meal });
  const row = { version: 0, meals: Number(!!meal), active: null, refused: [] };
  const h = { live, posts: { [id]: row } };
  bind(w, { workshops: live });
  refreshRoad(w, h, id, time(w));
  const field = row.recipes.find(q => q.action === 'patch');
  const shop = w.market.marsh;
  assert.equal(quote(w, null, 'marsh', 'grain').buy, 7);
  at(w.tick + 63);
  const book = () => applyRoad(w, h, id, field, {});
  return { w, c, id, h, row, at, shop, field, book };
}

test('a workshop with four crowns can gather when the cheapest spare meal costs seven', () => {
  assert(!atMarsh(7).field, 'a meal within reach does not add another field offer');
  assert(!atMarsh(4, 'grain').field, 'already fed');
  assert(!atMarsh(4, null, false).field, 'older scenario controls');
  const stale = atMarsh();
  assert(stale.field);
  stale.shop.grain = 26;
  assert.equal(quote(stale.w, null, 'marsh', 'grain').buy, 4);
  assert(!stale.book(), 'the stall restocked before the carrier committed');
  assert.equal(stale.c.trip, null);
  assert.equal(stale.c.coin, 4);

  const { w, c, book, shop, at, row, h, id } = atMarsh();
  const total = c.coin + shop.coin, yarrow = shop.herb, barley = shop.grain;
  assert(book());
  const t = c.trip, f = t.forage;
  assert.deepEqual(f.mealAsk, { key: 'grain', price: 7 });
  assert.equal(f.key, 'herb');
  assert(validRoads(w));
  assert(!validFieldRoute(w, c, timetable(w, c, t.meters), new Set(), false));
  shop.grain = 26;
  assert(validRoads(JSON.parse(JSON.stringify(w)), true), 'later prices do not invalidate a saved trip');
  assert.match(cargoLine(c), /wanted 7 crowns for barley at Reed Marsh.*4 crowns.*yarrow/);
  shop.grain = barley;
  const quoted = f.mealAsk;
  for (const bad of [null, undefined, { key: 'coal', price: 7 }, { key: 'grain', price: 4 },
    { key: 'grain', price: 7.5 }, { key: 'grain', price: 999 }]) {
    f.mealAsk = bad;
    assert(!validRoads(w));
  }
  f.mealAsk = quoted;
  at(f.finish);
  moveCarriers(w);
  assert.equal(c.coin, 4);
  assert.equal(c.count, 2);
  assert(validRoads(w));
  at(t.end);
  moveCarriers(w);
  assert.equal(shop.herb, yarrow + 2);
  assert.equal(c.coin, 4 + c.receipt.earned);
  assert(c.coin >= quoted.price);
  assert(!c.receipt.forage.mealAsk);
  at(w.dayLength + w.dayLength / 3);
  refreshRoad(w, h, id, time(w));
  const supper = row.recipes.find(q => q.action === 'eat');
  assert(supper.supper);
  assert(applyRoad(w, h, id, supper, {}));
  assert(!applyRoad(w, h, id, supper, {}));
  assert.equal(shop.grain, barley - 1);
  assert.equal(c.coin, 4 + c.receipt.earned - quoted.price);
  assert.equal(c.coin + shop.coin, total);
  assert(validRoads(w));
});

test('a meal shortfall cannot take a patch out from under a player', () => {
  const { w, c, at, book } = atMarsh();
  assert(book());
  const f = c.trip.forage;
  w.players.p1.work = { key: f.node };
  at(f.finish);
  moveCarriers(w);
  assert.equal(f.reason, 'taken');
  assert(!w.regrow[f.node]);
  assert.equal(c.count, 0);
  assert.equal(c.coin, 4);
});

test('buying yarrow puts supper within reach and leaves the choice to the forager', () => {
  const { w, c, book, at, shop, h, row, id } = atMarsh(4, null, true, { lived: true, hf: '5.2.0' });
  assert(book());
  const t = c.trip, p = w.players.p1;
  at(t.forage.finish);
  moveCarriers(w);
  w.market.camp.coin += shop.coin;
  shop.coin = 0;
  at(t.end);
  moveCarriers(w);
  Object.assign(p, standing(w, c, c.site));
  at(w.dayLength + w.dayLength / 3);
  const supper = () => {
    refreshRoad(w, h, id, time(w));
    return row.recipes.find(q => q.action === 'eat');
  };
  assert(!supper());
  const { price } = schedule(w, c, p), before = shop.grain;
  const sale = { action: 'buy', id: c.trade, day: w.day, key: c.key, price, left: c.count, sales: c.sales };
  const earlier = structuredClone(w), restocked = structuredClone(w);
  delete earlier.hf;
  restocked.market.marsh.grain = 26;
  for (const copy of [earlier, restocked])
    assert.equal(joinRoad(copy, copy.players.p1, sale).message, 'Bought one yarrow from Jori.');

  assert.equal(joinRoad(w, p, sale).message, 'Bought one yarrow. Jori can now afford barley here.');
  assert(!joinRoad(w, p, sale).ok);
  assert.deepEqual([c.coin, c.count, shop.grain, shop.coin, c.receipt.supper], [8, 1, before, 0, undefined]);
  const meal = supper();
  assert(meal.supper);
  assert(applyRoad(w, h, id, meal, {}));
  assert.deepEqual([c.coin, shop.grain, shop.coin], [1, before - 1, 7]);
  assert(validRoads(w));
});
