import assert from 'node:assert/strict';
import test from 'node:test';
import { TRADE_SITES } from '../experiments/exile/frontier/economy.js';
import { HZ } from '../experiments/exile/frontier/mechanics.js';
import { createWorld, addPlayer } from '../experiments/exile/frontier/simulation.js';
import { marker, holdRoad, openRoads, moveCarriers, validRoads, carrierSpot, plan, standing, timetable, stallLimit } from '../experiments/exile/frontier/wayfarers.js';
import { geography, PLACES, distance, blocked, depth } from '../experiments/exile/frontier/valley.js';
import { fieldSchedule, fieldTrip, clearWalk, reachable } from '../experiments/exile/frontier/fieldwork.js';
import { applyRoad, refreshRoad, roadMorning } from '../experiments/exile/hf/people-roads.js';
import { prospects } from '../experiments/exile/hf/people-prospects.js';
import { time } from '../experiments/exile/hf/people-cast.js';
import { bind, stateRevision } from '../experiments/exile/hf/roles.js';

// Start just after the first dawn. These tests isolate the contracts
// between a posted HF choice, a physical trip and a confirmed meal.
function setup(site, cash, need, trade = 'joiner') {
  const mine = site === 'mine';
  const w = createWorld({ seed: mine ? 1 : 87201, difficulty: mine ? 'road' : 'hearth', full: true });
  addPlayer(w, 'p1');
  w.day = 2;
  w.tick = w.dayLength;
  for (const c of w.carriers) c.day = w.day;
  const c = w.carriers.find(c => c.trade === trade);
  c.site = site;
  c.coin = cash;
  if (mine) for (const key of ['grain','fish','bread','meal']) w.market.mine[key] = 0;
  const id = marker(c.trade), r = { version: 0, need, refused: [], meals: 0, active: null };
  const h = { live: true, posts: { [id]: r } };
  bind(w, { workshops: true });
  refreshRoad(w, h, id, time(w));
  const action = r.recipes.find(q => q.id.startsWith('patch-grain'));
  function move(tick) {
    w.tick = tick;
    w.dayTime = tick - w.dayLength;
    moveCarriers(w);
    assert(validRoads(w));
  }
  function book() {
    const actual = {};
    w.tick += 63;
    w.dayTime = 63;
    const ok = applyRoad(w, h, id, action, actual);
    assert.equal(c.coin, cash);
    assert.equal(c.count, 0);
    assert(validRoads(w));
    if (ok) assert.equal(actual.material, 0);
    return ok;
  }
  return { w, c, id, h, r, action, book, move };
}

function checkWalk(w, c) {
  const t = c.trip, n = geography(w.seed).nodes[t.forage.node];
  const start = carrierSpot(w, c, t.depart), target = fieldSchedule(w, t).point;
  const route = [w.seed, w.flood, c.site, c.trade, n.key].join('/');
  let previous = start, gathered = false;
  for (let tick = t.depart; tick <= t.end; tick++) {
    const q = carrierSpot(w, c, tick);
    if (blocked(w, q.x, q.z, .4) || depth(w, q.x, q.z) > .35 || distance(previous, q) * HZ >= 4)
      assert.fail('Unsafe field walk ' + route + ' at tick ' + tick);
    previous = q;
    if (q.gathering) {
      gathered = true;
      assert(Math.abs(distance(q, n) - 1) < 1e-8, route);
      assert(distance(target, q) < 1e-8, route);
    }
  }
  assert(gathered && distance(previous, start) < 1e-8, route);
}

test('A broke joiner can walk round a hedge without claiming either stand', () => {
  for (const reason of [undefined, 'taken', 'last']) {
    const { w, c, book, move } = setup('crossing', 0);
    assert(book());
    const t = c.trip, f = t.forage, n = geography(w.seed).nodes[f.node];
    assert.equal(f.node, 944);
    assert.equal(f.via, -4);
    assert(!reachable(w, t.points[0], n));
    assert.equal(t.points.length, 5);
    assert(!validRoads(w, false));
    for (const via of [2, 4, 0, 5, undefined, true]) {
      f.via = via;
      assert(!validRoads(w));
    }
    f.via = -4;
    checkWalk(w, c);
    if (reason) w.players.p1.work = { key: reason === 'taken' ? 944 : 1000 };
    const prior = stateRevision(w);
    move(f.finish);
    move(f.finish);
    assert.equal(stateRevision(w), prior + 1);
    assert.equal(f.reason, reason);
    assert(!w.regrow[1000]);
    assert.equal(!!w.regrow[944], !reason);
    assert.equal(c.count, reason ? 0 : 2);
    move(t.end);
    assert.equal(c.count, 0);
    assert.equal(c.receipt.units, reason ? 0 : 2);
    assert.equal(c.coin, reason ? 0 : 6);
  }
});

test('A turn at Camp cannot cut through a tent between two clear samples', () => {
  const w = createWorld({ seed: 461, full: true, difficulty: 'road' });
  w.tick = w.dayLength;
  w.day = 2;
  w.flood = .03;
  const c = w.carriers.find(c => c.trade === 'sailor');
  Object.assign(c, { day: 2, site: 'camp', coin: 0 });
  const a = standing(w, c, c.site), b = { x: -37.501678306300896, z: 13.595314577189148 };
  // The old turn to patch 963 put the sailor inside this corner on tick 7374.
  assert(blocked(w, a.x + (b.x - a.x) * .358, a.z + (b.z - a.z) * .358, .3));
  assert(!clearWalk(w, a, b));
  const options = fieldTrip(w, c, a, null, timetable, stallLimit, null, true, { bend: true, forFood: true });
  const { trip } = options.find(q => q.key === 'grain');
  assert.notEqual(trip.forage.node, 963);
  c.trip = trip;
  checkWalk(w, c);
});

test('A hungry workshop can look farther for barley where money cannot buy a meal', () => {
  for (const cash of [0, 10]) {
    assert(!setup('mine', cash, 0).action);
    const stale = setup('mine', cash, 1);
    stale.r.need = 0;
    assert(!stale.book());
    assert(!stale.c.trip);
    for (const { trade } of createWorld().carriers) {
      const { w, c, book, move, h, id, r } = setup('mine', cash, 1, trade);
      assert(book());
      const t = c.trip, f = t.forage, n = geography(w.seed).nodes[f.node];
      assert.equal(f.forFood, true);
      assert(distance(n, PLACES.mine) > 35 && distance(n, t.points[0]) <= 90);
      assert(!validRoads(w, false));
      delete f.forFood;
      assert(!validRoads(w));
      f.forFood = true;
      assert(!applyRoad(w, h, id, { action: 'basket' }, {}));
      assert.equal(r.meals, 0);
      move(f.finish);
      assert.deepEqual([f.found, f.ate, c.count], [3, 1, 2]);
      const meal = {}, repeat = {};
      assert(applyRoad(w, h, id, { action: 'basket' }, meal));
      assert.equal(meal.consumed.food, .76);
      applyRoad(w, h, id, { action: 'basket' }, repeat);
      assert(!repeat.consumed);
      assert.equal(r.meals, 1);
      const purse = w.market.mine.coin;
      move(t.end);
      assert.equal(c.receipt.units, 2);
      assert.equal(w.market.mine.grain, 2);
      assert.equal(c.coin - cash, purse - w.market.mine.coin);
      assert.equal(c.coin - cash, c.receipt.earned);
    }
  }
});

test('A funded kitchen and spare fish make a lead, without awarding a sale or holding a lot', () => {
  const { w, c } = setup('mine', 0);
  for (const stall of Object.values(w.market)) for (const key of ['grain','fish','bread','meal']) stall[key] = 0;
  w.market.harbour.fish = 24;
  w.consumption.mine = { food: null };
  const offers = () => {
    const lines = plan(w, c, null, true);
    return prospects(w, c, lines, lines.slice(0, 1));
  };
  const before = JSON.stringify(w);
  const [lead] = offers();
  assert.equal(lead.line.to, 'harbour');
  assert(lead.prospect.wage > 0);
  assert.equal(lead.prospect.food, 0);
  assert.equal(JSON.stringify(w), before);
  w.market.mine.coin = 0;
  assert(!offers().some(q => q.prospect));
  c.coin = 12;
  const [meal] = offers();
  assert.equal(meal.line.to, 'harbour');
  assert(meal.prospect.food > 0);
  assert.equal(meal.prospect.wage, 0);
  w.market.harbour.fish = 0;
  assert(!offers().some(q => q.prospect));
});

test('Only a live empty workshop competes for the same kitchen lead', () => {
  const { w, h, c, r, id } = setup('mine', 0);
  for (const a of w.carriers) if (a !== c) a.site = 'camp';
  for (const stall of Object.values(w.market)) for (const key of ['grain','fish','bread','meal']) stall[key] = 0;
  w.market.harbour.fish = 24;
  w.consumption.mine = { food: null };
  function wage() {
    r.offers = null;
    refreshRoad(w, h, id, time(w));
    return r.offers.find(q => q.action === 'scout' && q.to === 'harbour').prospect.wage;
  }
  const alone = wage(), rival = w.carriers.find(a => a !== c);
  rival.site = 'harbour';
  assert(wage() < alone);
  h.posts[marker(rival.trade)] = { deceased: true };
  assert.equal(wage(), alone);
});

// Optional physical coverage. No HF clocks or simulated player movement.
if (process.argv.includes('--paths')) test('All eligible field paths keep a safe pace and clearance', t => {
  let paths = 0, bends = 0, longer = 0;
  for (const seed of [1, 11, 258, 461, 87201]) {
    const w = createWorld({ seed, full: true, difficulty: 'road' });
    w.tick = w.dayLength;
    w.day = 2;
    for (const site of TRADE_SITES) Object.assign(w.market[site], { coin: 300, grain: 0, herb: 0 });
    for (const flood of [.03, .52, .96]) {
      w.flood = flood;
      for (const c of w.carriers) for (const site of TRADE_SITES) {
        Object.assign(c, { day: w.day, site, coin: 0 });
        const options = fieldTrip(w, c, standing(w, c, site), null, timetable, stallLimit, null, true,
          { bend: true, forFood: true });
        for (const { trip } of options) {
          c.trip = trip;
          checkWalk(w, c);
          c.trip = null;
          paths++;
          if (trip.forage.via) bends++;
          if (distance(geography(w.seed).nodes[trip.forage.node], PLACES[site]) > 35) longer++;
        }
      }
    }
  }
  assert(paths > 0 && bends > 0 && longer > 0);
  t.diagnostic(JSON.stringify({ paths, bends, longer }));
});

test('A pause before or after picking carries only real field goods into the next day', () => {
  for (const cause of ['before', 'after', 'taken']) {
    const { w, c, h, r, id, book, move } = setup('crossing', 0);
    assert(book());
    const t = c.trip, f = t.forage;
    const due = f.finish, node = f.node;
    if (cause === 'after') {
      move(due);
      const meal = {};
      assert(applyRoad(w, h, id, { action: 'basket' }, meal));
      assert.equal(meal.consumed.food, .76);
    }
    move(cause === 'after' ? due + 1 : due - 1);
    holdRoad(w, c, w.tick, true);
    const point = carrierSpot(w, c), stock = c.count;
    if (cause === 'taken') w.regrow[node] = 4 * w.dayLength;
    const cooldown = w.regrow[node];
    w.tick = 2 * w.dayLength; w.dayTime = 0; w.day = 3;
    openRoads(w);
    roadMorning({ carriers: [c] }, h);
    assert.equal(!!r.picked, cause === 'after');
    if (cooldown <= w.tick) delete w.regrow[node];
    assert(validRoads(w));
    assert.equal(c.count, stock);
    assert.deepEqual(carrierSpot(w, c), point);
    holdRoad(w, c, w.tick, false);
    assert(!t.closed);
    assert(validRoads(w));
    if (cause === 'after') {
      assert.equal(f.pickedAt, due);
      assert.equal(c.gathered.day, 2);
    } else {
      w.tick = f.finish; w.dayTime = w.tick % w.dayLength;
      moveCarriers(w);
      assert.equal(f.reason, cause === 'taken' ? 'taken' : undefined);
    }
    w.tick = t.end; w.dayTime = w.tick % w.dayLength;
    moveCarriers(w);
    assert.equal(c.receipt.units, cause === 'taken' ? 0 : 2);
    assert.equal(c.receipt.forage.picked, cause === 'after' ? 2 : undefined);
    assert(validRoads(w));
    const once = {};
    applyRoad(w, h, id, { action: 'road' }, once);
    assert.equal(r.meals, cause === 'before' ? 1 : 0);
    assert.equal(!!once.consumed, cause === 'before');
    if (cause === 'taken') assert.equal(w.regrow[node], cooldown);
    if (cause === 'after') assert.equal(w.regrow[node], cooldown <= 2 * w.dayLength ? undefined : cooldown);
  }
});
