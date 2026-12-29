import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, restore, tick } from '../experiments/exile/frontier/simulation.js';
import { openValley, snapshot, reopen } from '../experiments/exile/hf/host.js';
import { benefits, family, validHousehold } from '../experiments/exile/frontier/story/index.js';
import { geography } from '../experiments/exile/frontier/valley.js';
import { act, ask, finish, founder, passOn, reject, stand, view } from './exile-coat-fixture.mjs';

function familyLetter(lived = true, heir = 'family') {
  const w = openValley({ seed: 258, difficulty: 'hearth', lived });
  const p = addPlayer(w, 'p1');
  founder(w, p);
  // Fixture the dates, travel and founder's supplies. All replies use the authority.
  for (const [day, key] of [[1, '0'], [2, '0'], [2, 'ask'], [3, 'yes']]) {
    w.day = day;
    act(w, p, ask(w, p, 'nell', key, 'personal'));
  }
  finish(w, p, 'home', heir + ' plan sign letter carry');
  stand(w, p, 'nell');
  return { w, p };
}

const learn = (w, p) => view(w, p, 'nell', 'letter').choices.find(a => a.key === 'learn');

function gather(w, p) {
  const { key, x, z } = geography(w.seed).nodes.find(n => n.kind === 'grain');
  Object.assign(p, { x, z });
  const start = p.bag.grain;
  act(w, p, { kind: 'gather', key });
  for (let i = 0; i < 40 && p.work; i++) tick(w);
  return p.bag.grain - start;
}

test('An adult child can learn at the mill in place of the guest room. Only that generation gathers more.', () => {
  const { w, p } = familyLetter();
  const offer = learn(w, p);
  assert.ok(offer);
  assert.match(offer.detail, /rest 1 → 0.*harvest 0 → 1.*max 3.*Gather 1 more/i);
  const accepted = ask(w, p, 'nell', 'learn', 'letter');
  const { w: copy, p: q } = familyLetter();
  q.story.endings = { bread: 'commons', river: 'ferries' };
  assert.match(learn(copy, q).detail, /rest 3 → 3/);
  q.story.endings = {};
  act(copy, q, ask(copy, q, 'nell', 'work', 'letter'));
  reject(copy, q, accepted);
  const bag = { ...p.bag };
  const result = act(w, p, accepted);
  assert.deepEqual(p.bag, bag);
  reject(w, p, accepted);
  assert.ok(validHousehold(p.story, p));
  assert.equal(p.story.age, 22);
  assert.equal(p.story.legacy.letter.answer, 'learn');
  assert.match(family(p.story).legacy, /\+1 harvest/);
  assert.equal(benefits(p.story).rest, 0);
  assert.equal(benefits(q.story).rest, 1);
  assert.equal(gather(copy, q), 3);
  assert.equal(gather(w, p), 4);
  finish(w, p, 'home', 'letter');
  assert.ok(view(w, p, 'home', 'home').text.includes(result.message));
  finish(w, p, 'home', 'close');
  passOn(w, p);
  assert.equal(benefits(p.story).harvest, 0);
  assert.equal(benefits(p.story).guard, 1);
});

test('A lesson cannot duplicate the inherited rank, exceed the cap or enter an earlier valley', () => {
  const { w, p } = familyLetter(true, 'tenant');
  assert.equal(learn(w, p), undefined);
  assert.ok(validHousehold(p.story, p));
  const altered = structuredClone(p);
  Object.assign(altered.story.legacy.letter, { carry: false, answer: 'learn' });
  assert.equal(validHousehold(altered.story, altered), false);
  const old = familyLetter(false);
  assert.equal(learn(old.w, old.p), undefined);
  assert.ok(validHousehold(old.p.story, old.p));
  Object.assign(old.p.story.legacy.letter, { carry: false, answer: 'learn' });
  assert.equal(validHousehold(old.p.story, old.p), false);
  const a = familyLetter(true, 'apprentice');
  const offer = ask(a.w, a.p, 'nell', 'learn', 'letter');
  a.p.story.endings = { bread: 'seed' };
  assert.match(learn(a.w, a.p).detail, /harvest 2 → 3/);
  reject(a.w, a.p, offer);
  a.p.story.endings.river = 'reeds';
  assert.equal(learn(a.w, a.p), undefined);
  reject(a.w, a.p, offer);
});

test('An apprentice can learn from a witness. A cold restore keeps the lesson and the original nomination.', () => {
  const w = openValley({ seed: 258, difficulty: 'hearth', lived: true });
  const p = addPlayer(w, 'p1');
  founder(w, p);
  finish(w, p, 'home', 'apprentice plan sign letter carry');
  act(w, p, ask(w, p, 'ivo', 'learn', 'letter'));
  const heir = reopen(snapshot(w)).players.p1;
  assert.equal(heir.story.legacy.rank, 'craft');
  assert.equal(benefits(heir.story).guard, 1);
  assert.equal(benefits(heir.story).craft, 0);
  const copy = structuredClone(w);
  copy.players.p1.story.legacy.letter.carry = true;
  assert.throws(() => restore(JSON.stringify(copy)));
});
