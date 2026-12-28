import assert from 'node:assert/strict';
import test from 'node:test';
import { addPlayer, command, restore, tick } from '../experiments/exile/frontier/simulation.js';
import { context, interactions } from '../experiments/exile/frontier/life.js';
import { carrierSpot, marker, schedule } from '../experiments/exile/frontier/wayfarers.js';
import { arrivalTick } from '../experiments/exile/frontier/workdays.js';
import { expirePacts } from '../experiments/exile/frontier/contracts.js';
import { outlook } from '../experiments/exile/frontier/valley-news.js';
import { roster } from '../experiments/exile/frontier/economy.js';
import { WORKERS } from '../experiments/exile/frontier/valley.js';
import { gone, unavailable } from '../experiments/exile/frontier/absence.js';
import { conversation } from '../experiments/exile/frontier/story/treaty.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { renderPanel } from '../experiments/exile/frontier/panels.js';
import { downlink, receiver } from '../experiments/exile/frontier/stream.js';
import { step, restoreRunCopy, exportRunCopy } from '../experiments/exile/hf/engine.js';
import { source, time } from '../experiments/exile/hf/people-cast.js';
import { attach, checkpoint } from '../experiments/exile/hf/kernel.js';
import { endings } from '../experiments/exile/hf/people-care.js';
import { refreshRoad, applyRoad } from '../experiments/exile/hf/people-roads.js';
import { openValley, snapshot, reopen, forSeat } from '../experiments/exile/hf/host.js';

const id = marker('joiner');
const place = (p, { x, z }) => Object.assign(p, { x, z });
function must(result) {
  assert(result.ok, JSON.stringify(result.error));
  return result.value;
}

// Put a real lot on the road and both edges of an absence in one HF
// step. None of these private events should appear in a room packet.
function opening(onRoad = false, span = onRoad ? 40 : 14, crossing = false) {
  const person = crossing ? marker('smith') : id;
  const w = openValley({ difficulty: crossing ? 'road' : 'hearth', seed: 11 });
  const p = addPlayer(w, 'p1'), other = addPlayer(w, 'p2');
  const image = snapshot(w), h = image.post.h, run = must(restoreRunCopy(image.post.copy));
  refreshRoad(w, h, person, time(w));
  const load = h.posts[person].recipes.find(q => q.action === 'lot' && (!crossing || q.id.includes('harbour')));
  assert(applyRoad(w, h, person, load, {}));
  place(p, carrierSpot(w, w.carriers[0]));
  place(other, WORKERS.find(q => q.id === 'ivo'));
  p.bag.coin = 40;
  // Skip setup ticks in the rest of the valley. The lesson starts at
  // departure. The optional long journey starts near the harbour.
  const start = crossing ? 5600 : onRoad ? load.depart : 0;
  w.tick = w.dayTime = image.post.tick = start;
  image.world = JSON.stringify(w);
  const from = crossing ? 5679 : onRoad ? start + 30 : 6, until = from + span;
  const through = time(w, start + 125);
  const result = must(step(run, { until: through, inputs: (crossing ? [person] : ['ivo', person]).map(person => ({
    id: 'fall-' + person, source, at: time(w, from), kind: 'body.received',
    payload: { person, evidenceId: 'field-' + person,
      receipt: { type: 'fallen', cause: 'footing', observedUntil: time(w, until) } },
  })) }));
  assert.equal(result.at, through);
  assert.equal(result.boundary.type, 'until');
  endings(h, result.events);
  image.post.copy = exportRunCopy(run, { recent: true });
  h.at = h.until = through;
  h.heard = w.day;
  if (!onRoad) return reopen(image);
  const core = restore(image.world);
  attach(core, image.post);
  return core;
}

function panels(t) {
  const node = { dataset: {}, querySelectorAll: () => [], querySelector: q => q === '.scroll' ? { scrollTop: 0 } : null };
  const old = globalThis.document;
  globalThis.document = { getElementById: () => node };
  t.after(() => { if (old) globalThis.document = old; else delete globalThis.document; });
  return (w, seat, panel) => {
    renderPanel({ w, p: w.players[seat], room: {}, panel: { page: 'talk', ...panel },
      settings: { get: () => 'tree' } }, true);
    return node.innerHTML;
  };
}

test('A temporary absence pauses a live quote, a lesson and an adult proposal across reload and room updates', t => {
  const show = panels(t), link = downlink('p1', forSeat), receive = receiver();
  let w = opening(), buy, yes;
  for (const at of [5, 6, 12, 20]) {
    while (w.tick < at) tick(w);
    if (at === 12) w = reopen(snapshot(w));
    const waiting = at >= 6 && at < 20;
    const view = receive(structuredClone(link.state(w)));
    assert.doesNotMatch(JSON.stringify(view), /footing|observedUntil|downed|stood|fall-carrier|field-ivo/);
    for (const actor of ['ivo', id]) {
      assert.equal(unavailable(w, actor), waiting);
      assert.equal(unavailable(view, actor), waiting);
      assert.equal(gone(view, actor), false);
    }
    const listed = panelStateKey(view, view.players.p1, 'workshops');
    const readyKey = panelStateKey({ ...view, unavailable: [] }, view.players.p1, 'workshops');
    assert.equal(listed !== readyKey, waiting);
    const branch = reopen(snapshot(w)), p = branch.players.p1, c = branch.carriers[0];
    const q = schedule(view, view.carriers[0], view.players.p1);
    assert.equal(q.canLearn, !waiting);
    assert.equal(view.carriers[0].trip.stoppedAt, waiting ? 6 : undefined);
    assert.equal(view.carriers[0].trip.delay, undefined);
    assert.equal(q.price === 0, waiting);
    const road = { kind: 'road', day: branch.day, id: c.trade };
    buy ??= { ...road, action: 'buy', price: q.price, left: c.count, key: c.key, sales: c.sales };
    const cash = p.bag.coin, stock = c.count;
    assert.equal(command(branch, p.id, buy).ok, !waiting);
    assert.equal(command(branch, p.id, { ...road, action: 'learn' }).ok, !waiting);
    assert.equal(c.count, waiting ? stock : stock - 1);
    assert.equal(p.bag.coin, waiting ? cash : cash - buy.price);

    // A separate, controlled third-day household at the point of a
    // mutual proposal. Replay the very same answer after the pause.
    const other = branch.players.p2, s = other.story;
    branch.day = s.day = 3;
    s.opening = 'grain';
    s.ties.ivo = { state: 'courting', day: 2, first: 0, answer: 0 };
    s.court = 'ivo';
    const d = conversation(branch, other, 'ivo', context(branch, other), 'personal');
    assert.equal(!!d, !waiting);
    if (!yes) yes = d.choices.find(a => a.key === 'yes').id;
    if (waiting) {
      const iv = forSeat(branch, other.id);
      for (const text of [show(view, 'p1', { trade: c.trade, topic: 'goods' }),
        show(iv, other.id, { npc: 'ivo', topic: 'personal' })]) {
        assert.match(text, /is resting/);
        assert.doesNotMatch(text, /class="speech"|data-do="act"|marry|died|in memory/i);
      }
      assert.match(interactions(iv, iv.players.p2).find(a => a.npc === 'ivo').label, /resting/);
    }
    assert.equal(command(branch, other.id, { kind: 'choice', npc: 'ivo', choice: yes }).ok, !waiting);
    assert.equal(s.court, waiting ? 'ivo' : null);
    assert.equal(s.partner, waiting ? null : 'ivo');
  }
  assert(!snapshot(w).post.h.pauses);
});

test('A lesson keeps only the distance learned together and the player remains free to leave', () => {
  const w = opening(true), p = w.players.p1, start = w.tick;
  const road = { kind: 'road', day: w.day, id: 'joiner' };
  assert(command(w, p.id, { ...road, action: 'learn' }).ok);
  function walk(to) {
    while (w.tick < start + to) {
      place(p, carrierSpot(w, w.carriers[0], w.tick + 1));
      tick(w);
    }
    return p.trek.walked;
  }
  const expected = arrivalTick(w.carriers[0].trip);
  const learned = walk(20);
  assert(learned > 0);
  walk(30);
  const halted = carrierSpot(w, w.carriers[0]);
  assert.equal(halted.speed, 0);
  assert.equal(arrivalTick(w.carriers[0].trip), Infinity);
  assert.equal(walk(40), learned);
  const leaving = restore(JSON.stringify(w));
  attach(leaving, checkpoint(w));
  assert(unavailable(leaving, id));
  assert.deepEqual(carrierSpot(leaving, leaving.carriers[0]), halted);
  assert(command(leaving, p.id, { ...road, action: 'leave' }).ok);
  assert.equal(leaving.players.p1.trek, null);
  assert.equal(walk(60), learned);
  assert.deepEqual(carrierSpot(w, w.carriers[0]), halted);
  walk(70);
  assert.equal(carrierSpot(w, w.carriers[0]).meters, halted.meters);
  assert.equal(arrivalTick(w.carriers[0].trip), expected + 40);
  assert.equal(walk(80), learned);
  assert(!unavailable(w, id));
  assert(walk(100) > learned);
  while (leaving.tick < w.tick) tick(leaving);
  assert.deepEqual(leaving.carriers[0], w.carriers[0]);
});

test('An absence entirely between two lesson samples earns no distance for that interval', () => {
  const w = opening(true, 4), p = w.players.p1;
  assert(command(w, p.id, { kind: 'road', day: w.day, id: 'joiner', action: 'learn' }).ok);
  const distance = [];
  for (let n = 1; n <= 60; n++) {
    place(p, carrierSpot(w, w.carriers[0], w.tick + 1));
    tick(w);
    if (n % 20 === 0) distance.push(p.trek.walked);
  }
  assert(distance[0] > 0);
  assert.equal(distance[1], distance[0]);
  assert(distance[2] > distance[1]);
});

test('A held contract still accepts notice. Delivery requires the other person', t => {
  const show = panels(t);
  const w = opening(), p = w.players.p2;
  w.residents.ivo.task = roster.ivo[2];
  const work = { kind: 'contract', day: w.day, npc: 'ivo' };
  assert(command(w, p.id, { ...work, action: 'read' }).ok);
  const job = { ...work, id: p.pact.serial };
  assert(command(w, p.id, { ...job, action: 'sign', price: p.pact.wage }).ok);
  const { key, units, held, site } = p.pact;
  p.bag[key] = units;
  const cash = w.market[site].coin;
  const reminder = () => {
    const v = forSeat(w, p.id);
    return outlook(v, v.players[p.id]).find(q => q.when === 'Before dawn · Day ' + p.pact.due);
  };
  assert.match(reminder().title, /expecting you/);
  while (w.tick < 6) tick(w);
  const note = reminder();
  assert.match(note.title, /Ivo is resting/);
  assert.match(note.text, new RegExp(held + ' crowns'));
  assert.deepEqual(note.target, { do: 'panel', id: 'journal', label: 'Day work' });
  const journal = () => show(forSeat(w, p.id), p.id, { page: 'journal' });
  assert.match(journal(), /Give notice/);
  assert.doesNotMatch(journal(), /Hand over goods/);
  // Check the very same journal out of earshot of the post.
  const home = { x: p.x, z: p.z };
  place(p, { x: 80, z: 80 });
  assert.match(journal(), /Ivo is resting/);
  assert.doesNotMatch(journal(), /Track delivery/);
  place(p, home);
  const deliver = command(w, p.id, { ...job, action: 'deliver' });
  assert(!deliver.ok);
  assert.match(deliver.message, /resting/);
  assert.equal(p.bag[key], units);
  assert.equal(p.pact.held, held);

  // Probe the deadline rule with the committed HF pause. A deadline
  // reached while the buyer is unavailable cannot count as a no-show.
  const due = reopen(snapshot(w)), buyer = due.residents.ivo, seat = due.players[p.id];
  const life = structuredClone(buyer.life);
  due.day = seat.pact.due;
  expirePacts(due);
  expirePacts(due);
  assert.equal(seat.lastPact.kind, 'interrupted');
  assert.equal(seat.pact, null);
  assert.equal(seat.bag[key], units);
  assert.equal(due.market[site].coin, cash + held);
  assert.deepEqual(buyer.life, life);

  const healed = reopen(snapshot(w));
  while (healed.tick < 20) tick(healed);
  const v = forSeat(healed, p.id);
  assert.match(outlook(v, v.players[p.id]).find(n => n.target?.id === 'agreement').title, /expecting you/);
  assert(command(healed, p.id, { ...job, action: 'deliver' }).ok);
  assert.equal(healed.players[p.id].lastPact.kind, 'kept');
  assert(command(w, p.id, { ...job, action: 'release' }).ok);
  assert.equal(p.pact, null);
  assert.equal(w.market[site].coin, cash + held);
});

if (process.argv.includes('--crossing')) test('An incapacitated buyer at the second dawn releases a signed job without a breach', () => {
  let w = opening(false, 12000);
  const seat = 'p2', p = w.players[seat];
  w.residents.ivo.task = roster.ivo[2];
  const work = { kind: 'contract', day: w.day, npc: 'ivo' };
  assert(command(w, seat, { ...work, action: 'read' }).ok);
  assert(command(w, seat, { ...work, action: 'sign', id: p.pact.serial, price: p.pact.wage }).ok);
  const { units, key, held, due } = p.pact;
  p.bag[key] = units;
  for (const id of ['p1', seat]) place(w.players[id], WORKERS.find(q => q.id === 'mara'));
  while (w.day < due) {
    assert(command(w, 'p1', { kind: 'rest' }).ok);
    assert(command(w, seat, { kind: 'rest' }).ok);
    assert(unavailable(w, 'ivo'));
    w = reopen(snapshot(w));
    if (w.day < due) assert.equal(w.players[seat].pact.held, held);
  }
  assert.equal(w.players[seat].pact, null);
  assert.equal(w.players[seat].lastPact.kind, 'interrupted');
  assert.equal(w.players[seat].lastPact.amount, held);
  assert.equal(w.players[seat].bag[key], units);
  assert.equal(forSeat(w, 'p1').players[seat].lastPact, undefined);
  for (let i = 0; i < 7; i++) tick(w);
  assert(!unavailable(w, 'ivo'));
  assert.equal(w.players[seat].pact, null);
});

if (process.argv.includes('--crossing')) test('The smith carries one real lot across dawn and waits out the entire confirmed rest', () => {
  const smith = marker('smith');
  const find = w => w.carriers.find(c => c.trade === 'smith');
  let w = opening(true, 353, true);
  assert.equal(arrivalTick(find(w).trip), 5840);
  const position = carrierSpot(w, find(w), 5679);
  const purse = find(w).coin;
  let due;
  for (const at of [5679, 6000, 6032, 6040, 6140]) {
    while (w.tick < at) tick(w);
    const next = restore(JSON.stringify(w)), copy = checkpoint(w);
    attach(next, copy);
    w = next;
    const c = find(w), spot = carrierSpot(w, c);
    assert.equal(unavailable(w, smith), at < 6032);
    if (at < 6032) assert.equal(arrivalTick(c.trip), Infinity);
    else {
      due ??= arrivalTick(c.trip);
      assert.equal(arrivalTick(c.trip), due);
    }
    assert.equal(c.count, 2);
    assert.equal(c.coin, purse);
    if (at <= 6040) {
      assert.equal(spot.meters, position.meters);
      assert.equal(spot.speed, 0);
      if (at === 6040) assert.equal(copy.h.posts[smith].active.action, 'rest');
    } else {
      assert.equal(copy.h.posts[smith].active.action, 'road');
      assert.equal(spot.speed, position.speed);
    }
  }
  assert.equal(due, 6280);
  while (w.tick < due) tick(w);
  assert.deepEqual(find(w).receipt, { day: 2, site: 'harbour', key: 'coal', units: 2, earned: 31 });
  assert.equal(find(w).coin, purse + 31);
  const next = restore(JSON.stringify(w));
  attach(next, checkpoint(w));
  tick(next);
  assert.deepEqual(find(next), find(w));
});
