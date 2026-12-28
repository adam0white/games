import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createWorld, addPlayer, tick, command, restore, restInSteps, FULL_REVISION, REVISION,
} from '../experiments/exile/frontier/simulation.js';
import { context } from '../experiments/exile/frontier/life.js';
import { HZ } from '../experiments/exile/frontier/mechanics.js';
import { WORKERS, blocked, depth, distance, geography } from '../experiments/exile/frontier/valley.js';
import { reachable } from '../experiments/exile/frontier/fieldwork.js';
import { conversation } from '../experiments/exile/frontier/story/treaty.js';
import { protectTime } from '../experiments/exile/frontier/workdays.js';
import { lotQuote, residentSpot, response } from '../experiments/exile/frontier/economy.js';
import { roadTalk } from '../experiments/exile/frontier/road-talk.js';
import { exported, readJourney } from '../experiments/exile/frontier/record.js';
import { forSeat, snapshot } from '../experiments/exile/hf/host.js';
import { settle, move, choose, replay } from '../experiments/exile/hf/playback.js';
import { inspect, restoreRunCopy } from '../experiments/exile/hf/engine.js';
import { carrierSpot, schedule } from '../experiments/exile/frontier/wayfarers.js';
import { DAY, HOUR } from '../experiments/exile/hf/people-cast.js';
import { candidate, morning, resolve } from '../experiments/exile/hf/people-world.js';
import { locate } from '../experiments/exile/hf/people-posts.js';
import { activity, attach, attached, checkpoint, prime } from '../experiments/exile/hf/kernel.js';

const publicOnly = value => assert.doesNotMatch(JSON.stringify(value),
  /hf-run-copy|offerRevision|requestHash|sleepPressure|holds|bladder|calendar|inbox|invitations|beliefs/);
const advance = (w, end) => { while (w.tick < end) tick(w); };

function paired(w) {
  const current = checkpoint(w), text = JSON.stringify(current), world = JSON.stringify(w);
  const other = restore(world);
  assert.equal(attached(other), false);
  attach(other, JSON.parse(text));
  assert.equal(JSON.stringify(other) === world, true);
  assert.equal(JSON.stringify(checkpoint(other)) === text, true);
  return other;
}

test('detached full worlds cannot execute with the earlier economy', async () => {
  const w = createWorld({ seed: 11, full: true });
  addPlayer(w, 'p1');
  const before = JSON.stringify(w);
  assert.throws(() => prime(w), /resident clock/);
  assert.throws(() => tick(w), /resident clocks/);
  assert.throws(() => command(w, 'p1', { kind: 'rest' }), /resident clocks/);
  await assert.rejects(restInSteps(w, 'p1', () => {}), /resident clocks/);
  assert.equal(JSON.stringify(w) === before, true);
});

test('fresh actors are charged only for work they choose, across all difficulties', () => {
  const old = createWorld({ seed: 11 });
  assert.equal(old.version, REVISION);
  assert.throws(() => attach(old));
  for (const difficulty of ['road', 'iron', 'hearth', 'winter']) {
    const w = createWorld({ seed: 11, difficulty, full: true });
    assert.equal(w.version, FULL_REVISION);
    const market = structuredClone(w.market);
    attach(w);
    assert.deepEqual(w.market, market);
    assert(w.carriers.every(c => !c.trip && !c.count && c.day === 1));
    const first = checkpoint(w);
    assert.equal(Object.keys(first.h.posts).length, 14);
    assert.equal(first.h.crew.length, 6);
    assert.throws(() => attach(w, first));
    assert.equal(attached(w), true);
    assert.equal(Object.hasOwn(JSON.parse(JSON.stringify(w)), 'postTraffic'), false);
    publicOnly(activity(w));
    paired(w);
    const damaged = { ...first, copy: { ...first.copy, body: first.copy.body + ' ' } };
    const detached = restore(JSON.stringify(w));
    assert.throws(() => attach(detached, damaged));
    assert.equal(attached(detached), false);
    attach(detached, first);
  }
});

test('opening offers cost no stock or game time, survive reload and still require fresh stock', () => {
  const w = createWorld({ seed: 1, difficulty: 'road', full: true });
  attach(w);
  for (let i = 1; i <= 6; i++) addPlayer(w, 'p' + i, { name: i, face: i + 5, sex: i % 2 ? 'female' : 'male' });
  w.market.camp.grain = 1;
  const direct = paired(w);
  const before = JSON.stringify(w);
  assert.equal(prime(w), true);
  assert.equal(prime(w), false);
  assert.equal(w.tick, 0);
  assert.equal(JSON.stringify(w) === before, true);
  assert.deepEqual(activity(w, 'p6'), activity(direct, 'p6'));
  const pending = checkpoint(w).h;
  const job = pending.requests.find(row => row.person === 'mara');
  assert.equal(job.offerId, 'haul-grain-camp');
  assert(Object.values(pending.posts).every(row => !row.active));

  const resumed = paired(w), bought = paired(w);
  assert.equal(prime(resumed), false);
  const p = bought.players.p1;
  const quote = lotQuote(bought, p, 'camp', 'grain', 'buy', 1);
  assert(command(bought, p.id, { kind: 'deal', key: 'grain', side: 'buy', price: quote.price }).ok);
  for (const world of [w, resumed, direct, bought]) tick(world);
  assert.equal(prime(w), false);
  for (const other of [resumed, direct]) {
    assert.equal(JSON.stringify(other) === JSON.stringify(w), true);
    assert.equal(JSON.stringify(checkpoint(other)) === JSON.stringify(checkpoint(w)), true);
  }
  assert.equal(checkpoint(w).h.posts.mara.active.activityId, job.activityId);
  assert.notEqual(checkpoint(bought).h.posts.mara.active?.activityId, job.activityId);
  assert.equal(bought.market.camp.grain, 0);
  assert.equal(bought.residents.mara.contribution, 0);
});

test('one real delivery changes work after a voluntary visit, with protected morning hours', () => {
  const w = createWorld({ seed: 87201, difficulty: 'hearth', full: true });
  const p = addPlayer(w, 'p1'), other = addPlayer(w, 'p6');
  // A short kitchen and no surplus advertised at the mill.
  w.market.camp.grain = 0;
  w.market.mill.grain = 5;
  attach(w);
  const choice = conversation(w, p, 'mara', context(w, p), 'opening').choices[0].id;
  assert(command(w, p.id, { kind: 'choice', npc: 'mara', choice }).ok);
  w.market.camp.grain = 0;
  for (const [id, until] of [['tam',250], ['sefa',500], ['carrier-tailor',2000]]) {
    assert(protectTime(w, id, { from: 0, until }));
  }
  tick(w);
  const visit = w.visits.mara;
  assert.equal(visit?.to, p.id);
  assert.equal(activity(w, p.id).postTraffic.mara.action, 'call');
  assert.equal(response(w, other, 'sefa').retryAt, 500);
  assert.equal(response(w, other, 'tam').retryAt, 250);
  publicOnly(activity(w, other.id));
  advance(w, visit.at);
  const noAid = paired(w);
  const before = p.bag.grain;
  const gift = { kind: 'help', npc: 'mara', method: 'help', visit: visit.at };
  assert.equal(command(w, other.id, gift).ok, false);
  assert(command(w, p.id, gift).ok);
  assert.equal(command(w, p.id, gift).ok, false);
  assert.equal(p.bag.grain, before - 1);
  assert.equal(w.market.camp.grain, 1);
  assert(command(noAid, p.id, { ...gift, method: 'pass' }).ok);

  advance(w, 180);
  const held = activity(w, p.id).postTraffic;
  assert.equal(held.tam.action, 'appointment');
  assert.equal(held.sefa.action, 'appointment');
  assert.equal(w.residents.mara.contribution, 0);
  assert.equal(protectTime(w, 'mara', { from: w.tick, until: w.tick + 10 }), false);
  const saved = paired(w);
  advance(w, 300);
  assert.equal(w.residents.tam.task, 'smelt');
  assert.equal(w.residents.sefa.contribution, 0);
  advance(w, 510);
  assert.equal(w.residents.sefa.task, 'fletch');
  assert.equal(w.residents.mara.contribution, 0);
  for (const world of [w, saved, noAid]) advance(world, 980);
  assert.equal(w.residents.mara.contribution, 2);
  assert.equal(noAid.residents.mara.contribution, 0);
  assert.equal(w.market.camp.wood, noAid.market.camp.wood + 2);
  assert.equal(w.market.camp.grain, 0);
  assert.equal(w.carriers.find(c => c.trade === 'tailor').trip, null);
  assert.equal(JSON.stringify(w) === JSON.stringify(saved), true);
  assert.equal(JSON.stringify(checkpoint(w)) === JSON.stringify(checkpoint(saved)), true);
  const original = restore(JSON.stringify(w));
  assert.throws(() => attach(original));
  assert.throws(() => attach(original, checkpoint(createFresh())));
  function createFresh() {
    const fresh = createWorld({ seed: w.seed, difficulty: w.difficulty, full: true });
    attach(fresh);
    return fresh;
  }
});

test('a parcel carried past dawn is reported on delivery, independently of the new quota', () => {
  const w = createWorld({ seed: 11, difficulty: 'hearth', full: true });
  attach(w);
  // Exercise the host receipt on a detached copy. Ivo picked up a single
  // parcel yesterday. The turn of the day renews his quota while he walks.
  const h = checkpoint(w).h;
  const activityId = 'return-at-dawn';
  Object.assign(h.posts.ivo, {
    pickup: 'camp', collected: true, cargo: { key: 'wood', count: 1 },
    trip: { back: true, site: 'camp' },
    active: { action: 'bring', activityId, id: 'bring', start: h.at + DAY - HOUR, duration: HOUR },
  });
  w.day++;
  w.tick += w.dayLength;
  morning(w, h);
  assert.equal(h.posts.ivo.collected, false);
  assert.equal(h.posts.ivo.pickup, null);
  const before = w.market.crossing.wood;
  const draft = candidate(w, h);
  const request = { id: 'return', person: 'ivo', stage: 'finish', activityId, boundaryAt: h.at + DAY };
  assert.equal(resolve(draft.w, draft.h, request).disposition, 'completed');
  assert.equal(w.market.crossing.wood, before);
  draft.commit();
  locate({ w, h });
  assert.equal(w.market.crossing.wood, before + 1);
  assert.equal(w.postTraffic.ivo.supplied, 'camp');
  assert.equal(h.posts.ivo.collected, false);
  w.day++;
  w.tick += w.dayLength;
  morning(w, h);
  locate({ w, h });
  assert(!('supplied' in w.postTraffic.ivo));
});

test('Ren walks around a clinic, turns back, then competes fairly for the barley', () => {
  const w = createWorld({ seed: 6, difficulty: 'hearth', full: true });
  w.built.clinic = 1;
  Object.assign(w.market.marsh, { grain: 0, meal: 0, bread: 0, fish: 0, wool: 0 });
  w.market.hill.wool = 5;
  addPlayer(w, 'p1');
  attach(w);
  prime(w);
  const field = checkpoint(w).h.posts.ren.field;
  const patch = geography(w.seed).nodes[field.keys[0]];
  const home = WORKERS.find(q => q.id === 'ren');
  assert(!reachable(w, home, patch), 'the clinic occupies the straight path');
  let prior = home, turned = false, carried = false, rival;
  while (w.tick < 2500 && !w.market.marsh.grain) {
    tick(w);
    const r = w.postTraffic.ren;
    const p = r.point;
    if (!p) { prior = home; continue; }
    assert(!blocked(w, p.x, p.z, .4));
    assert(depth(w, p.x, p.z) <= .35);
    assert(distance(p, prior) < .12, 'no jump at an interrupted leg or corner');
    prior = p;
    if (r.report.includes('empty-handed')) turned = true;
    if (p.freight === 'grain') carried = true;
    if (turned && !rival && r.action === 'glean' && distance(p, patch) < 1.5) {
      // The player starts work on the same patch just before the pickup.
      rival = paired(w);
      const player = rival.players.p1;
      Object.assign(player, { x: p.x, z: p.z });
      const result = command(rival, player.id, { kind: 'gather', key: patch.key });
      assert(result.ok, result.message);
    }
  }
  assert(turned && carried && rival);
  assert.equal(w.market.marsh.grain, 2);
  assert.match(w.postTraffic.ren.report, /brought 2 barley/);
  assert(w.regrow[patch.key] > w.tick);
  advance(rival, w.tick + 125);
  assert.equal(rival.market.marsh.grain, 0);
  assert(rival.players.p1.bag.grain > w.players.p1.bag.grain);
  assert.match(rival.postTraffic.ren.report, /got to the barley first/);
  paired(rival);
});

test('a stale conversation cannot wake a sleeping post or settle a trade', () => {
  const w = createWorld({ seed: 11, difficulty: 'hearth', full: true });
  attach(w);
  const p = addPlayer(w, 'p1');
  let npc;
  while (!npc && w.tick < w.dayLength - 1) {
    tick(w);
    npc = Object.keys(w.postTraffic).find(id => w.postTraffic[id].action === 'sleep');
  }
  assert(npc);
  const point = residentSpot(w, npc);
  p.x = point.x;
  p.z = point.z;
  const before = JSON.stringify(w);
  for (const kind of ['choice', 'contract', 'help']) {
    const reply = command(w, p.id, { kind, npc, method: 'ask', action: 'read', day: w.day });
    assert(!reply.ok);
    assert.match(reply.message, /asleep.*\d\d:\d\d/u);
  }
  assert.equal(JSON.stringify(w) === before, true);
  const quiet = paired(w);
  const sleep = checkpoint(w).h.posts[npc].active;
  // Set up an already signed delivery on its final evening. The exact
  // action must still check stock before it can disturb the resident.
  const q = response(w, p, npc);
  p.pact = { serial: ++w.serial, npc, name: q.name, site: q.site, key: q.need, units: 2, held: 1, due: w.day + 1 };
  const action = { kind: 'contract', action: 'deliver', id: p.pact.serial, npc };
  p.bag[q.need] = 0;
  assert(!command(w, p.id, action).ok);
  assert.equal(checkpoint(w).h.posts[npc].knock, undefined);
  p.bag[q.need] = 2;
  const coin = p.bag.coin;
  const delivered = command(w, p.id, action);
  assert(delivered.ok, delivered.message);
  assert.equal(p.bag.coin, coin + 1);
  assert.equal(checkpoint(w).h.posts[npc].knock, sleep.activityId);
  const resumed = paired(w);
  const until = w.tick + 126;
  for (const world of [quiet, w, resumed]) advance(world, until);
  const active = world => checkpoint(world).h.posts[npc].active?.activityId;
  assert.equal(active(quiet), sleep.activityId);
  assert.notEqual(active(w), sleep.activityId);
  assert.equal(checkpoint(w).h.posts[npc].knock, undefined);
  assert.equal(JSON.stringify(checkpoint(w)) === JSON.stringify(checkpoint(resumed)), true);
});

test('a shared rest vote cannot advance time early or expose an intermediate save', async t => {
  const w = createWorld({ seed: 11, difficulty: 'hearth', full: true });
  let through = 0, yields = 0, sleepers = 0;
  attach(w, undefined, { onCommit: (current, at) => {
    assert.equal(current.tick, at);
    assert.equal(at, ++through);
  } });
  for (let i = 1; i <= 6; i++) addPlayer(w, 'p' + i);
  const rest = { kind: 'rest' };
  for (let i = 1; i <= 5; i++) {
    assert((await restInSteps(w, 'p' + i, () => assert.fail('early vote'))).ok);
    assert.equal(w.tick, 0);
  }
  const independent = paired(w);
  const result = await restInSteps(w, 'p6', async (at, end) => {
    assert.equal(at, ++yields * 125);
    assert.equal(end, w.dayLength);
    const { sleeping, workshopWake } = activity(w, 'p1');
    assert.deepEqual(Object.keys(workshopWake), sleeping);
    for (const trade of sleeping) {
      const wake = workshopWake[trade];
      assert(Number.isSafeInteger(wake) && wake > at && wake <= at + w.dayLength / 3);
      sleepers++;
    }
    assert.throws(() => checkpoint(w));
  });
  assert.equal(result.ok, true);
  assert.equal(yields, 47);
  assert(sleepers > 0);
  assert.equal(through, w.dayLength);
  assert.equal(w.day, 2);
  assert.equal(w.years.length, 1);
  assert.equal(w.years[0].mornings, 0, 'the first market opens at the second dawn');
  assert.deepEqual(restore(JSON.stringify(w)).years, w.years);
  assert.throws(() => restore(JSON.stringify({ ...w, years: [{ ...w.years[0], owner: 'p6' }] })));
  assert(w.carriers.every(c => !c.trip));
  assert(w.carriers.some(c => c.receipt?.day === 1 && c.receipt.units > 0));
  assert(command(independent, 'p6', rest).ok);
  assert.equal(JSON.stringify(independent) === JSON.stringify(w), true);
  assert.equal(JSON.stringify(checkpoint(independent)) === JSON.stringify(checkpoint(w)), true);
  const dawn = paired(w);

  await t.test('a one-crown workshop eats one measure and sells only its actual remainder', () => {
    // A controlled cash shortage, preserving everyone's real work, needs,
    // sites and available routes from the shared night above.
    for (const c of dawn.carriers) if (!c.count) c.coin = 1;
    const tailor = () => dawn.carriers.find(c => c.trade === 'tailor');
    assert.equal(tailor().site, 'hill');
    advance(dawn, dawn.tick + 200);
    const { forage } = tailor().trip;
    assert.equal(forage.key, 'grain');
    assert.equal(tailor().coin, 1);
    advance(dawn, forage.finish - 1);
    assert.equal(tailor().count, 0);
    tick(dawn);
    assert.equal(tailor().trip.forage.ate, 1);
    assert.equal(tailor().count, 2);
    assert.equal(tailor().coin, 1);
    assert(dawn.regrow[forage.node] > dawn.tick);
    const returnAt = Math.ceil(tailor().trip.end / HZ) * HZ;
    advance(dawn, returnAt);
    assert.equal(tailor().trip, null);
    assert.equal(tailor().receipt.units, 2);
    assert.equal(tailor().receipt.earned, 2);
    assert.equal(tailor().coin, 3);
    paired(dawn);
  });
});

test('a long shift leaves matching HF and purse receipts for the real traders', () => {
  const w = createWorld({ seed: 11, difficulty: 'hearth', full: true });
  addPlayer(w, 'p1');
  // On a third trip these balances can fund repairs after a sale.
  for (const c of w.carriers) Object.assign(c, { coin: 172, trips: 2 });
  attach(w);
  assert(prime(w));
  const paid = new Map(), sleepers = new Set();
  while (w.tick < w.dayLength - 1) {
    const old = (w.tick + 1) % HZ === 0 && w.carriers.map(c => ({ coin: c.coin, receipt: c.receipt }));
    tick(w);
    if (!old) continue;
    const { sleeping } = activity(w, 'p1');
    for (const [i, c] of w.carriers.entries()) {
      if (c.trip?.rests && w.tick >= c.trip.depart && sleeping.includes(c.trade)) sleepers.add(c.trade);
      if (!old[i].receipt && c.receipt) {
        assert(!paid.has(c.trade));
        paid.set(c.trade, c.coin - old[i].coin);
      }
    }
  }
  const { h } = checkpoint(w);
  // Previously four of these tills changed while HF had no finish request.
  // The smith was too tired to walk the final leg of the long route.
  assert(sleepers.has('smith'));
  assert(paid.get('smith') > 0);
  assert(paid.size >= 2);
  for (const c of w.carriers) {
    const r = h.posts['carrier-' + c.trade], sale = c.receipt;
    const portions = [c.meal, r.breakfast, r.supper, sale?.forage?.ate].filter(Boolean).length;
    assert.equal(r.meals, portions, c.trade);
    if (!sale) continue;
    const net = (sale.hire ? 0 : sale.earned) - (sale.lodging ?? 0) - (sale.repair?.price ?? 0);
    assert.equal(paid.get(c.trade), net, c.trade);
    if (sale.handoff === 'missed' || sale.handoff === 'collected') assert.equal(net, 0);
    else if (sale.units) assert.deepEqual(r.arrival, { units: sale.units, earned: sale.earned, net }, c.trade);
  }
  paired(w);
});

test('a walk-up sale changes the next loading decision exactly once and preserves an announced journey', () => {
  const w = createWorld({ seed: 11, difficulty: 'hearth', full: true });
  attach(w);
  addPlayer(w, 'p1');
  addPlayer(w, 'p2');
  const id = 'carrier-joiner', find = w => w.carriers.find(c => c.trade === 'joiner');
  const c = find(w);
  // A workshop with an unsold lot and one crown prices the pack first.
  Object.assign(c, { key: 'wood', count: 2, from: c.site, cost: 5, coin: 1, missed: 1 });
  const { x, z } = carrierSpot(w, c);
  for (const p of Object.values(w.players)) {
    Object.assign(p, { x, z });
    p.bag.coin = 45;
  }
  prime(w);
  advance(w, 4);
  const row = w => checkpoint(w).h.posts[id];
  assert.equal(row(w).active.action, 'lot');
  function buy(w, buyer) {
    const p = w.players[buyer], c = find(w), { price } = schedule(w, c, p);
    const a = { kind: 'road', action: 'buy', id: c.trade, day: w.day, key: c.key, price, left: c.count, sales: c.sales };
    const purse = p.bag.coin, before = c.coin, timber = p.bag.wood;
    assert(command(w, buyer, a).ok);
    assert.equal(command(w, buyer, a).ok, false);
    assert.equal(p.bag.coin, purse - price);
    assert.equal(p.bag.wood, timber + 1);
    assert.equal(c.coin, before + price);
    return a;
  }
  const first = buy(w, 'p1');
  buy(w, 'p2');
  assert.equal(find(w).count, 0);
  assert.equal(find(w).coin, 13);
  assert.equal(row(w).sale.count, 2);
  assert.doesNotMatch(JSON.stringify(row(w).sale), /p1|p2/);
  const next = paired(w);
  advance(next, 130);
  // The old job proposed two units at five crowns. The workshop
  // actually buys two new timber at four each using its own purse.
  const worker = find(next);
  assert.equal(worker.coin, 5);
  assert.equal(worker.cost, 4);
  assert.equal(worker.count, 2);
  assert.equal(worker.trip.to, 'crossing');
  assert.equal(row(next).sale, undefined);
  const trip = structuredClone(worker.trip);
  const purse = next.players.p1.bag.coin;
  assert.equal(command(next, 'p1', first).ok, false);
  assert.equal(next.players.p1.bag.coin, purse);
  assert.equal(row(next).sale, undefined);
  const fresh = buy(next, 'p1');
  assert.deepEqual(fresh, { ...first, sales: first.sales + 2 });
  buy(next, 'p2');
  assert.deepEqual(worker.trip, trip);
  const restored = paired(next);
  advance(restored, 255);
  assert.deepEqual(find(restored).trip, trip);
  assert.equal(find(restored).coin, 17);
  assert.equal(find(restored).count, 0);
  const copy = checkpoint(restored).copy;
  const run = restoreRunCopy(copy).value;
  const result = inspect(run, { perspective: { kind: 'host' }, people: [id], select: ['current'] });
  const memory = result.value.current.people[id].memory;
  assert.deepEqual(memory.episodes.filter(e => e.summary.startsWith('Sold ')).map(e => e.summary),
    ['Sold 2 timber for 12 crowns.', 'Sold 2 timber for 12 crowns.']);
  assert.doesNotMatch(JSON.stringify([restored, activity(restored, 'p2')]), /sale-carrier-|road-sale|Sold 2 timber/);
});

test('a household replays two real roadside purchases and the refused stale quotes', async () => {
  const game = settle({ seed: 11, difficulty: 'hearth' });
  // Walk from the campfire to the joiner and wait for the first load.
  move(game, 22, { x: .9, z: -.4 });
  move(game, 58, {});
  const quote = () => {
    const w = forSeat(game.w, 'p1'), p = w.players.p1;
    const page = roadTalk({ w, p, panel: { trade: 'joiner', topic: 'goods' } });
    const button = page.match(/data-do="act" data-value="([^"]+)"/);
    assert(button, 'Missing workshop quote');
    return JSON.parse(button[1].replaceAll('&quot;', '"'));
  };
  for (const expected of [0, 1]) {
    const price = quote();
    assert.equal(price.sales, expected);
    assert((await choose(game, price)).ok);
    assert.equal((await choose(game, price)).ok, false);
  }
  move(game, 60, {});
  const file = exported(game.w, game.record);
  assert.doesNotMatch(file, /hf-run-copy|sale-carrier-|road-sale|Sold 2 timber/);
  const other = await replay(readJourney(file), async () => {});
  assert.deepEqual(other.record, game.record);
  assert(JSON.stringify(snapshot(game.w)) === JSON.stringify(snapshot(other.w)));
});
