// Positions and the founder's stock are fixtures. Take each offer and
// receipt through the normal authority, including both signatures.
import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, restore, tick } from '../experiments/exile/frontier/simulation.js';
import { openValley, snapshot, reopen, forSeat } from '../experiments/exile/hf/host.js';
import { host } from '../experiments/exile/hf/roles.js';
import { wayfarer } from '../experiments/exile/frontier/wayfarers.js';
import { PLACES } from '../experiments/exile/frontier/valley.js';
import { NEEDLE_BELL } from '../experiments/exile/frontier/needle.js';
import { deposits } from '../experiments/exile/frontier/story/coat-post.js';
import { act, ask, founder, finish, passOn, reject, stand, view } from './exile-coat-fixture.mjs';

function house(lived = true) {
  const w = openValley({ seed: 258, difficulty: 'hearth', lived });
  const p = addPlayer(w, 'p1');
  founder(w, p);
  return { w, p };
}
const review = (w, p) => view(w, p, 'home', 'home');
const keys = (w, p) => review(w, p).choices.map(c => c.key);
const home = (w, p, key) => act(w, p, ask(w, p, 'home', key, 'home'));

test('One free page can be changed, withdrawn, saved, signed and reread. The item itself may be dismantled.', () => {
  let { w, p } = house();
  addPlayer(w, 'p2');
  act(w, p, ask(w, p, 'ivo', 'open'));
  act(w, p, ask(w, p, 'dena', 'borrow'));
  act(w, p, { kind: 'craft', id: 'axe' });
  const axe = p.worn.hand;
  act(w, p, { kind: 'equip', id: axe });
  act(w, p, { kind: 'salvage', id: axe });
  assert.ok(!p.gear.some(g => g.id === axe));
  finish(w, p, 'home', 'apprentice plan');
  assert.ok(!keys(w, p).includes('leave-wool'));
  stand(w, p, 'dena');
  act(w, p, deposits(w, p)[0].action);
  stand(w, p, 'home');
  const bag = structuredClone(p.bag), xp = p.xp;
  const stale = ask(w, p, 'home', 'sign', 'home');
  assert.match(review(w, p).text, /Which work.*No cost/);
  home(w, p, 'leave-axe');
  reject(w, p, stale);
  assert.match(review(w, p).text, /For Aster · The hewing axe/);
  assert.ok(keys(w, p).includes('unpinPage'));
  home(w, p, 'leave-wool');
  assert.match(review(w, p).text, /For Aster · The last roll/);
  home(w, p, 'unpinPage');
  assert.equal(p.story.heir.keepsake, undefined);
  finish(w, p, 'home', 'leave-wool wait plan');
  assert.equal(p.story.heir.keepsake, undefined);
  home(w, p, 'leave-axe');
  const copy = structuredClone(w);
  copy.players.p1.story.heir.keepsake = 'bell';
  assert.throws(() => restore(JSON.stringify(copy)));
  w = reopen(snapshot(w)); p = w.players.p1;
  const signed = home(w, p, 'sign');
  assert.match(signed.message, /Rowan.*Cut it to fit your own hand/);
  assert.doesNotMatch(signed.message, /wool/);
  assert.equal(p.story.lineage[0].keepsake, 'axe');
  assert.equal(forSeat(w, 'p2').players.p1.story.lineage, undefined);
  assert.match(home(w, p, 'rereadPage').message, /Cut it to fit your own hand/);
  assert.equal(p.story.legacy.letter.open, false);
  assert.deepEqual(p.bag, bag);
  assert.equal(p.xp, xp);
  passOn(w, p);
  assert.equal(p.story.lineage[0].keepsake, undefined);
  assert.equal(p.story.lineage[1].keepsake, 'axe');
  assert.ok(!keys(w, p).includes('rereadPage'));
  assert.deepEqual(reopen(snapshot(w)).players.p1.story.lineage, p.story.lineage);
});

test('Knowing the pattern earns nothing until this holder finishes a storm cloak.', () => {
  const { w, p } = house();
  finish(w, p, 'home', 'tenant plan');
  p.patterns.tailor = { name: wayfarer(w.seed, 'tailor').name, day: 1, site: 'camp', meters: 25 };
  p.bag.wool = 0;
  reject(w, p, { kind: 'craft', id: 'stormCape' });
  assert.ok(!keys(w, p).includes('leave-cloak'));
  p.bag.wool = 4;
  act(w, p, { kind: 'craft', id: 'stormCape' });
  home(w, p, 'leave-cloak');
  assert.match(home(w, p, 'sign').message, /fastening slips shut/);
  assert.equal(reopen(snapshot(w)).players.p1.story.lineage[0].keepsake, 'cloak');
});

test('A second visit alone earns no page. The completed favour can be read after the post closes.', () => {
  const { w, p } = house();
  const visit = (key, topic = 'personal') => act(w, p, ask(w, p, 'tam', key, topic));
  visit('0');
  w.day = 2; // Only the story calendar is relevant to the two visits.
  visit('0');
  finish(w, p, 'home', 'tenant plan');
  assert.ok(!keys(w, p).includes('leave-tam'));
  act(w, p, { kind: 'craft', id: 'bread' });
  act(w, p, { kind: 'craft', id: 'bread' });
  visit('help', 'favour');
  home(w, p, 'leave-tam');
  host(w).deceased = id => id === 'tam'; // Fixture a closed post at signing.
  assert.match(home(w, p, 'sign').message, /Two holes in the sketch/);
  assert.match(home(w, p, 'rereadPage').message, /The old hinge/);
  assert.ok(p.story.memorial.tam);
});

test('A companion’s survey cannot earn the page. Only the traveller who reaches the bell may leave it.', () => {
  const { w, p } = house(), q = addPlayer(w, 'p2');
  function take(who, id, { x, z }) {
    Object.assign(who, { x, z });
    act(w, who, { kind: 'survey', id, measure: true });
    for (let n = 0; n < 70 && who.until > w.tick; n++) tick(w);
    assert.ok(who.until <= w.tick);
  }
  reject(w, p, { kind: 'survey', id: 'bell', measure: true });
  take(q, 'falls', PLACES.falls);
  take(q, 'summit', PLACES.summit);
  take(q, 'bell', NEEDLE_BELL);
  finish(w, p, 'home', 'apprentice plan');
  assert.ok(!keys(w, p).includes('leave-bell'));
  take(p, 'bell', NEEDLE_BELL);
  home(w, p, 'leave-bell');
  assert.match(home(w, p, 'sign').message, /steps run up the margin/);
  assert.equal(reopen(snapshot(w)).players.p1.story.lineage[0].keepsake, 'bell');
});

test('An old household can still review and sign without new choices or receipts', () => {
  const { w, p } = house(false);
  act(w, p, ask(w, p, 'ivo', 'open'));
  act(w, p, ask(w, p, 'dena', 'borrow'));
  act(w, p, deposits(w, p)[0].action);
  act(w, p, { kind: 'craft', id: 'axe' });
  finish(w, p, 'home', 'apprentice plan');
  assert.equal(p.story.decisions.hewed, undefined);
  assert.deepEqual(keys(w, p), ['sign', 'wait']);
  const reply = home(w, p, 'sign');
  assert.doesNotMatch(reply.message, /left you a page/);
  assert.equal(p.story.lineage[0].keepsake, undefined);
});
