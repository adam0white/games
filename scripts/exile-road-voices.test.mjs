import test from 'node:test';
import assert from 'node:assert/strict';
import { roadVoice } from '../experiments/exile/frontier/road-voices.js';
import { addPlayer, command, createWorld, tick } from '../experiments/exile/frontier/simulation.js';
import { carrierSpot, openRoads, schedule } from '../experiments/exile/frontier/wayfarers.js';
import { stops } from '../experiments/exile/frontier/road-stops.js';
import { roadTalk } from '../experiments/exile/frontier/road-talk.js';
import { clearPath } from '../experiments/exile/frontier/combat.js';
import { interactions } from '../experiments/exile/frontier/life.js';
import { openValley, forSeat, snapshot, reopen } from '../experiments/exile/hf/host.js';
import { bearing, distance, siteAt } from '../experiments/exile/frontier/valley.js';
import { itinerary } from '../experiments/exile/frontier/roadbook.js';
import { quote, lotQuote } from '../experiments/exile/frontier/economy.js';
import { GOODS } from '../experiments/exile/frontier/progress.js';
import { project } from '../experiments/exile/frontier/protocol.js';

function advance(w, until) {
  while (w.tick < until) tick(w);
}
function visit(w, c, p, range = 1, yaw = 0) {
  const at = carrierSpot(w, c);
  Object.assign(p, { x: at.x - Math.sin(yaw) * range, z: at.z + Math.cos(yaw) * range, yaw });
}
function passing() {
  const w = createWorld({ seed: 1, difficulty: 'hearth' }), p = addPlayer(w, 'p1');
  const c = w.carriers.find(q => q.trade === 'joiner');
  advance(w, c.trip.depart + 4);
  return { w, c, p };
}

test('a rider hears the greeting at 16 m and can only start the advertised walk within 6 m', () => {
  const { w, c, p } = passing();
  visit(w, c, p, 16.1, Math.PI / 3);
  Object.assign(p.horse, { x: p.x, z: p.z });
  assert.ok(command(w, p.id, { kind: 'mount' }).ok && p.mounted);
  assert.equal(roadVoice(w, p), null);
  visit(w, c, p, 15.9, Math.PI / 3);
  const before = JSON.stringify(w), greeting = roadVoice(w, p);
  assert.equal(greeting.name, 'Tamsin');
  assert.match(greeting.text, /Timber.*hinge/);
  const wire = JSON.parse(JSON.stringify(project(w, p.id)));
  assert.deepEqual(roadVoice(wire, wire.players.p1), greeting);
  assert.equal(JSON.stringify(w), before);
  const walk = { kind: 'road', action: 'learn', id: greeting.id, day: w.day };
  const talk = () => interactions(w, p).some(a => a.kind === 'workshop' && a.id === greeting.id);
  assert.ok(!talk() && !command(w, p.id, walk).ok);
  visit(w, c, p, 5);
  assert.ok(talk() && command(w, p.id, walk).ok);
  assert.equal(p.trek.trade, 'joiner');
  assert.equal(roadVoice(w, p), null, 'road lessons already have their own conversation');
});

test('all six makers speak briefly about goods and a lesson they can actually offer', () => {
  const w = createWorld({ seed: 1, difficulty: 'hearth' }), p = addPlayer(w, 'p1');
  const voices = new Set();
  for (const c of [...w.carriers].sort((a, b) => a.trip.depart - b.trip.depart)) {
    advance(w, c.trip.depart + 5);
    visit(w, c, p);
    const { name, id, text } = roadVoice(w, p);
    const q = schedule(w, c, p);
    assert.equal(id, c.trade);
    assert.equal(name, q.who.name);
    assert.ok(q.canLearn && q.price > 0 && text.includes(GOODS[c.key].name));
    assert.ok((name + ' · “' + text + '”').length <= 66);
    voices.add(text.split('. ')[1]);
  }
  assert.equal(voices.size, 6);
});

test('near the end of the walk the live price replaces the lesson. Selling out silences the offer', () => {
  const { w, c, p } = passing();
  advance(w, c.trip.end - 35);
  visit(w, c, p);
  assert.ok(!schedule(w, c, p).canLearn);
  p.bag.coin = 100;
  while (c.count) {
    const { id, text } = roadVoice(w, p), { price } = schedule(w, c, p);
    assert.ok(text.includes(price + ' crowns'));
    const result = command(w, p.id, { kind: 'road', id, day: w.day, action: 'buy', price, left: c.count, key: c.key });
    assert.ok(result.ok, result.message);
  }
  assert.equal(roadVoice(w, p), null);
});

test('a crossing gives the nearest visible speaker priority and respects closed or sleeping posts', () => {
  const { w, c, p } = passing();
  assert.equal(roadVoice(w, p).id, 'bowyer');
  assert.equal(roadVoice({ ...w, sleeping: ['bowyer'] }, p).id, 'joiner');
  for (const state of [
    { deceased: ['carrier-bowyer', 'carrier-joiner'] },
    { unavailable: ['carrier-bowyer', 'carrier-joiner'] },
    { sleeping: ['bowyer', 'joiner'] },
  ]) assert.equal(roadVoice({ ...w, ...state }, p), null);
  visit(w, c, p, 11);
  assert.ok(!clearPath(w, p, carrierSpot(w, c)), 'the camp wall cuts this line of sight');
  assert.equal(roadVoice(w, p), null);
  visit(w, c, p, 4);
  assert.equal(roadVoice(w, p).id, 'joiner');
  assert.equal(roadVoice(w, { ...p, yaw: Math.PI }), null);
});

test('a loaded workshop is silent before departure and through its scheduled roadside break', () => {
  const w = createWorld({ seed: 1, difficulty: 'hearth' }), p = addPlayer(w, 'p1');
  const smith = w.carriers.find(c => c.trade === 'smith');
  smith.trip.rests = true;
  const [pause] = stops(smith.trip);
  for (const [at, speaking] of [[smith.trip.depart - 1, false], [pause.from - 2, true],
    [pause.from + 1, false], [pause.until + 2, true]]) {
    advance(w, at);
    visit(w, smith, p);
    assert.equal(roadVoice(w, p)?.id, speaking ? 'smith' : undefined);
  }
});

test('combat, danger, rest, busy hands, interiors and sea keep the road quiet', () => {
  const { w, p } = passing();
  assert.ok(roadVoice(w, p));
  for (const state of [
    { attack: {} }, { block: true }, { duel: 'p2' }, { hitAt: w.tick }, { health: 0 },
    { sleepUntil: w.tick + 1 }, { until: w.tick + 1 }, { work: {} }, { swimming: true },
    { aboard: 'ship' }, { x: 1024 }, { x: 4096 },
  ]) assert.equal(roadVoice(w, { ...p, ...state }), null);
  const wolf = { id: 'wolf', health: 1, x: p.x + 8, z: p.z };
  assert.equal(roadVoice({ ...w, enemies: [wolf] }, p), null);
});

// Set up a cash-poor tailor at Reed Marsh. The ordinary planner chooses the
// walk and the normal clock settles it, including competition at the patch.
function marsh(paid) {
  const w = createWorld({ seed: 7, difficulty: 'hearth' }), p = addPlayer(w, 'p1');
  assert.ok(command(w, p.id, { kind: 'rest' }).ok);
  const c = w.carriers.find(q => q.trade === 'tailor'), { marsh, camp } = w.market;
  if (paid) {
    Object.assign(marsh, { grain: 7, fish: 0, bread: 0, meal: 0, herb: 6 });
    Object.assign(camp, { grain: 0, fish: 0, bread: 0, meal: 0 });
    for (const record of Object.values(w.consumption)) record.food = 'grain';
    w.consumption.camp.food = null;
    delete w.consumption.camp.local;
  } else Object.assign(marsh, { grain: 0, fish: 0, bread: 0, meal: 3, herb: 14 });
  Object.assign(c, { day: w.day - 1, site: 'marsh', trip: null, receipt: null, count: 0,
    coin: paid ? 0 : quote(w, null, 'marsh', 'meal').buy, cost: 0, key: null, from: null, missed: 0 });
  openRoads(w);
  advance(w, c.trip.depart + 2);
  visit(w, c, p);
  const cargo = () => roadTalk({ w, p, panel: { trade: c.trade, topic: 'goods' } });
  return { w, c, p, cargo };
}

test('a paid kitchen delivery never sounds like a sale', () => {
  const { w, c, p, cargo } = marsh(true);
  assert.ok(c.trip.hire);
  const { text } = roadVoice(w, p);
  assert.match(text, /Barley for a kitchen/);
  assert.doesNotMatch(text, /sale|crowns/);
  assert.match(cargo(), /Greywood Camp.*paid/);
});

test('the same gatherer reports success or a lost race only after the patch is settled', () => {
  for (const rival of [false, true]) {
    const { w, c, p, cargo } = marsh(false);
    const f = c.trip.forage;
    assert.match(roadVoice(w, p).text, /after wild yarrow/);
    advance(w, f.at + 2);
    visit(w, c, p);
    assert.equal(roadVoice(w, p), null, 'busy gathering');
    if (rival) {
      const other = addPlayer(w, 'p2');
      visit(w, c, other, 0);
      assert.ok(command(w, other.id, { kind: 'gather', key: f.node }).ok);
    }
    advance(w, f.finish);
    assert.equal(f.found, rival ? 0 : 2);
    assert.match(roadVoice(w, p).text, rival ? /No yarrow/ : /found wild yarrow/);
    assert.match(cargo(), rival ? /Someone got to the yarrow/ : /2 bundles of yarrow/);
    assert.doesNotMatch(cargo(), /Buy 1/);
  }
});

test('a booked workshop sets its own price. Another traveller can change the eventual resale bid', () => {
  const w = openValley({seed:1,difficulty:'hearth',lived:true});
  const p = addPlayer(w,'p1'), q = addPlayer(w,'p2');
  const send = (world,id,order) => {
    const res = command(world,id,order);
    assert.ok(res.ok,res.message);
  };
  function move(world,rider,target) {
    const yaw = bearing(rider,target);
    tick(world,{[rider.id]:{yaw,x:Math.sin(yaw),z:-Math.cos(yaw),run:true}});
  }
  function ferry(world,rider) {
    const until = world.tick + 900;
    while (siteAt(rider)!=='crossing' && world.tick<until) {
      move(world,rider,itinerary(world,rider,'crossing').step);
    }
    assert.equal(siteAt(rider),'crossing');
  }
  send(w,q.id,{kind:'mount'});
  ferry(w,q);
  advance(w,521);
  const shop = world => world.carriers.find(c=>c.trade==='joiner');
  const at = () => carrierSpot(w,shop(w));
  while (distance(p,at())>5 && w.tick<620) move(w,p,at());
  const ask = world => {
    const v = forSeat(world,'p1'), panel = {trade:'joiner',topic:'goods'};
    const page = roadTalk({w:v,p:v.players.p1,panel,room:true});
    const button = page.match(/data-do="act" data-value="([^"]+)"/);
    assert.ok(button);
    return JSON.parse(button[1].replaceAll('&quot;','"'));
  };
  assert.deepEqual(p.visited,['camp']);
  const offered = ask(w), other = reopen(snapshot(w));
  send(other,q.id,lotQuote(other,other.players.p2,'crossing','wood','sell',4));
  assert.deepEqual(ask(other),offered);
  assert.deepEqual([shop(w).cost,offered.price],[4,5]);
  assert.equal(command(w,q.id,offered).ok,false,'the other buyer is too far away');
  for (const [world,bid] of [[w,6],[other,5]]) {
    const buyer = world.players.p1, seller = shop(world), start = seller.coin;
    send(world,buyer.id,offered);
    assert.equal(seller.coin,start+5);
    assert.equal(buyer.bag.coin,10);
    assert.equal(command(world,buyer.id,offered).ok,false);
    ferry(world,buyer);
    const lot = lotQuote(world,buyer,'crossing','wood','sell',1);
    assert.equal(lot.price,bid);
    send(world,buyer.id,lot);
    assert.equal(buyer.bag.coin,10+bid);
    assert.equal(buyer.bag.wood,4);
    assert.equal(reopen(snapshot(world)).players.p1.bag.coin,10+bid);
  }
});

test('a fresh field load goes to the stall first. A later seller prices gathered goods above zero', () => {
  const { w, c, p } = marsh(false);
  advance(w,c.trip.forage.finish);
  assert.equal(c.count,2);
  assert.equal(c.cost,0);
  // Exercise the two projections without supplying any remote boards.
  const seen = {...project(w,p.id),lived:1,market:{}};
  assert.equal(schedule(seen,c,p).price,0);
  const { trip } = passing().c;
  const later = {...c,trip};
  assert.equal(schedule(seen,later,p).price,7);
});
