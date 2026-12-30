import assert from 'node:assert/strict';
import { crossingTrip } from './exile-timetable.mjs';
import test from 'node:test';
import { addPlayer, command, connect, createWorld, tick } from '../experiments/exile/frontier/simulation.js';
import { HZ } from '../experiments/exile/frontier/mechanics.js';
import { project } from '../experiments/exile/frontier/protocol.js';
import { downlink, receiver } from '../experiments/exile/frontier/stream.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { renderPanel } from '../experiments/exile/frontier/panels.js';
import { currentGoal, dashboard } from '../experiments/exile/frontier/wayfinding.js';
import { distance, siteAt, PLACES } from '../experiments/exile/frontier/valley.js';
import { ISLANDS } from '../experiments/exile/frontier/tidewater.js';
import { pathToQuay } from '../workers/exile/path-to-quay.mjs';

// Drive a full snapshot followed by actual projected deltas. Only the panel
// container is a stand-in. No actor can read another player's bag or journal.
function party(t) {
  const w = createWorld({ seed: 4, difficulty: 'hearth' });
  const a = addPlayer(w, 'p1'), b = addPlayer(w, 'p2');
  const original = globalThis.document, pane = { dataset: {}, querySelectorAll: () => [], querySelector: () => ({ scrollTop: 0 }) };
  globalThis.document = { getElementById: () => pane };
  t.after(() => {
    if (original) globalThis.document = original;
    else delete globalThis.document;
  });
  function view(p) {
    const link = downlink(p.id), receive = receiver();
    return () => receive(JSON.parse(JSON.stringify(link.state(w))));
  }
  function panel(world, p, page, pin = null, detail) {
    const me = world.players[p.id];
    renderPanel({ w: world, p: me, panel: { page, detail }, room: { code: '' }, pin }, true);
    return { html: pane.innerHTML, key: panelStateKey(world, me, page) };
  }
  function hud(world, p, pin = null) {
    const nodes = {}, host = globalThis.document;
    globalThis.document = { getElementById: id => nodes[id] ??= { style: {}, dataset: {} } };
    try {
      dashboard({
        w: world, p: world.players[p.id], room: {}, pin, control: { yaw: 0 },
        settings: { get: () => '0' }, view: { project: () => ({ x: 1, y: 1, visible: true }) },
      }).draw(0, true);
      return Object.fromEntries(Object.entries(nodes).map(([id, node]) => [id, node.innerHTML]));
    } finally {
      globalThis.document = host;
    }
  }
  function send(p, kind, fields = {}) {
    const result = command(w, p.id, { kind, ...fields });
    assert.ok(result.ok, kind + ' · ' + result.message);
  }
  return { w, a, b, panel, hud, send, view };
}

test('a completed exchange refreshes open spending controls for the seller', t => {
  const { w, a, b, view, panel, send } = party(t);
  const read = view(a);
  const inspect = () => {
    const v = read(), me = v.players[a.id];
    const house = panel(v, a, 'camp', null, 'house').html.match(/<button[^>]+build[^>]+house[^>]*>/)?.[0];
    const keys = ['camp', 'craft', 'tech', 'talk'].map(page => panelStateKey(v, me, page));
    return { house, keys };
  };
  send(a, 'post', { key: 'grain', count: 1, want: 'wood', amount: 2 });
  const before = inspect();
  assert.match(before.house, / disabled/);
  send(b, 'accept', { id: w.offers[0].id });
  const after = inspect();
  assert.doesNotMatch(after.house, / disabled/);
  assert.ok(before.keys.every((key, i) => key !== after.keys[i]), 'each spending page sees the bag change');
  send(a, 'build', { id: 'house', rank: 0 });
  assert.equal(w.built.house, 1);
});

test('an active rest request alone is public and both open panels count down until expiry', t => {
  const { w, a, b, view, panel, hud, send } = party(t);
  const read = view(b), before = read();
  const pages = ['camp', 'party'];
  const idle = pages.map(page => panel(before, b, page));
  const peer = structuredClone(before.players[a.id]);
  send(a, 'rest');
  const after = read(), { sleepUntil, ...samePeer } = after.players[a.id];
  assert.deepEqual(samePeer, peer);
  assert.equal(sleepUntil, w.tick + HZ * 30);
  assert.match(hud(after, b).location, /data-value="party".*Rest 1\/2 · 30s/);
  const live = pages.map(page => panel(after, b, page));
  for (const [i, state] of live.entries()) {
    assert.notEqual(state.key, idle[i].key);
    assert.match(state.html, /Agree to rest/);
    assert.match(state.html, /1\/2 · 30s/);
    assert.ok(state.html.includes(a.title+' · Yes'));
    assert.match(state.html, /You · Waiting/);
  }
  tick(w);
  assert.equal(panel(read(), b, 'party').key, live[1].key, 'no redraw every movement tick');
  for (let i = 1; i < HZ; i++) tick(w);
  const later = panel(read(), b, 'party');
  assert.notEqual(later.key, live[1].key);
  assert.match(later.html, /1\/2 · 29s/);
  while (w.tick < sleepUntil) tick(w);
  const expired = read();
  assert.equal('sleepUntil' in expired.players[a.id], false);
  for (const page of pages) assert.doesNotMatch(panel(expired, b, page).html, /Agree to rest/);
  assert.doesNotMatch(hud(expired, b).location, /Rest/);
  assert.equal(w.day, 1);
});

test('leaving does not silently advance the day or carry consent through a reconnect', t => {
  const { w, a, b, view, panel, send } = party(t);
  const read = view(a);
  send(a, 'rest');
  connect(w, b.id, false);
  assert.equal(w.day, 1);
  const last = panel(read(), a, 'party').html;
  assert.match(last, /Rest until dawn/);
  assert.match(last, /Withdraw/);
  connect(w, a.id, false);
  connect(w, b.id, true);
  connect(w, a.id, true);
  send(b, 'rest');
  assert.equal(w.day, 1);
  assert.match(panel(read(), a, 'party').html, /Agree to rest/);
  send(a, 'rest');
  assert.equal(w.day, 2);
});

test('only the requester can withdraw and a second vote still needs fresh consent', t => {
  const { w, a, b, view, panel, send } = party(t);
  const read = view(a), other = view(b);
  send(a, 'rest');
  assert.equal(command(w, b.id, { kind: 'rest', cancel: true, id: a.id }).ok, false);
  assert.equal(w.day, 1);
  assert.ok(other().players[a.id].sleepUntil > w.tick);
  for (const page of ['camp', 'party']) assert.match(panel(read(), a, page).html, /Withdraw/);
  send(a, 'rest', { cancel: true });
  assert.equal('sleepUntil' in other().players[a.id], false);
  send(b, 'rest');
  assert.equal(w.day, 1);
  send(a, 'rest');
  assert.equal(w.day, 2);
  assert.equal(a.sleepUntil + b.sleepUntil, 0);
});

test('opting into the ferry and agreeing to rest replace each other only on success', t => {
  const { w, a, b, send } = party(t);
  send(a, 'rest');
  assert.equal(command(w, a.id, { kind: 'trial', id: 'raid' }).ok, false);
  assert.ok(a.sleepUntil > w.tick);
  send(a, 'trial', { id: 'ferry' });
  assert.equal(a.ready.id, 'ferry');
  assert.equal(a.sleepUntil, 0);
  send(b, 'rest');
  assert.equal(w.day, 1);
  send(b, 'rest', { cancel: true });
  send(a, 'rest');
  assert.equal(a.ready, null);
  send(b, 'trial', { id: 'ferry' });
  assert.equal(w.trial, null);
  send(a, 'trial', { id: 'ferry' });
  assert.equal(w.trial.id, 'ferry');
  assert.equal(a.sleepUntil + b.sleepUntil, 0);
});

function walkToPacket(w, p) {
  const path = pathToQuay(w, p);
  for (let n = 0; n < 1000; n++) {
    if (siteAt(p) === 'harbour' && !p.swimming) return;
    while (path.length > 1 && distance(p, path[0]) < 1.15) path.shift();
    const q = path[0], r = distance(p, q), scale = 1 / Math.max(1.6, r);
    tick(w, { [p.id]: { x: (q.x - p.x) * scale, z: (q.z - p.z) * scale, sprint: r > 1.3 } });
  }
  assert.fail('could not reach Long Quay');
}

test('Find locates the other household on either side of the packet and follows its boat without changing course', t => {
  const { w, a, b, send, view, panel, hud } = party(t);
  const read = view(b);
  walkToPacket(w, a);
  crossingTrip(w, a, { kind: 'passage' });
  const valley = read();
  assert.equal(currentGoal(valley, valley.players[b.id], a.id).point, PLACES.harbour);
  const coast = project(w, a.id);
  assert.equal(currentGoal(coast, coast.players[a.id], b.id).point, ISLANDS.roads.dock);
  walkToPacket(w, b);
  crossingTrip(w, b, { kind: 'passage' });
  const shore = read();
  assert.equal(currentGoal(shore, shore.players[b.id], a.id).point, shore.players[a.id]);
  send(a, 'sail', { id: 'roads' });
  send(b, 'join', { id: a.id });
  const together = read(), passenger = together.players[b.id];
  assert.deepEqual(currentGoal(together, passenger, a.id), currentGoal(together, passenger));
  send(b, 'land', { id: 'roads' });
  for (let i = 0; i < 55; i++) tick(w, { [a.id]: { z: -1 } });
  const sea = read(), me = sea.players[b.id], friend = sea.players[a.id];
  assert.match(panel(sea, b, 'party').html, /data-do="track"/);
  assert.ok(distance(me, friend) > 15);
  const goal = currentGoal(sea, me, a.id);
  assert.equal(goal.point, friend);
  assert.equal(goal.title, friend.title);
  assert.equal(goal.sea, true);
  const scene = hud(sea, b, a.id);
  assert.match(scene.objective, /data-value="party"/);
  assert.ok(scene.pinOverlay.includes('◆ ' + friend.title));
  assert.doesNotMatch(scene.pinOverlay, /marker waypoint/);
  assert.match(panel(sea, b, 'party', a.id).html, /Stop tracking/);
  send(b, 'sail', { id: 'roads' });
  const underway = read(), crew = underway.players[b.id];
  const course = crew.course, usual = currentGoal(underway, crew);
  assert.equal(currentGoal(underway, crew, a.id).point, underway.players[a.id]);
  assert.equal(crew.course, course);
  connect(w, a.id, false);
  const alone = read();
  assert.deepEqual(currentGoal(alone, alone.players[b.id], a.id), usual);
});

test('rest votes, their receipts and all countdowns expire at dawn on either calendar', t => {
  const { w, a, b, view, panel, hud } = party(t);
  for(let i=3;i<=6;i++)addPlayer(w,'p'+i);
  const read = view(b);
  for (const length of [6000, 12000]) {
    // Drive just the last second of the public clock. Dawn clears every vote.
    w.dayLength = length;
    w.tick = w.day * length - HZ - 1;
    w.dayTime = length - HZ - 1;
    const first = command(w, a.id, {kind:'rest'});
    assert.ok(first.ok);
    const start = read();
    assert.match(hud(start, b).location, /Rest 1\/6 · 2s/);
    assert.match(first.message, /2s/);
    tick(w);
    const last = read();
    for (const page of ['camp', 'party']) assert.match(panel(last, b, page).html, /Rest · 1\/6 · 1s/);
    for (let n=0;n<HZ;n++) tick(w);
    const next = read();
    assert.equal(next.dayTime, 0);
    assert.doesNotMatch(hud(next,b).location, /Rest/);
    assert.doesNotMatch(panel(next, b, 'party').html, /Agree to rest/);
  }
});
