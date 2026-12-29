import assert from 'node:assert/strict';
import test from 'node:test';
import { openValley, snapshot, reopen } from '../experiments/exile/hf/host.js';
import { prime } from '../experiments/exile/hf/kernel.js';
import { addPlayer, command, MAX_PARTY, tick } from '../experiments/exile/frontier/simulation.js';
import { context } from '../experiments/exile/frontier/life.js';
import { CAST, createStory } from '../experiments/exile/frontier/story/index.js';
import { canInvite } from '../experiments/exile/frontier/story/table.js';
import { personal, favour } from '../experiments/exile/frontier/story/friends.js';
import { conversation } from '../experiments/exile/frontier/story/treaty.js';

for (const lived of [false, true]) test('an unknown speaker changes no seat or resident before a valid conversation · ' +
  (lived ? 'personal practice' : 'earlier party'), () => {
  const w = openValley({ seed: 8314, difficulty: 'road', lived });
  for (let i = 1; i <= MAX_PARTY; i++) addPlayer(w, 'p' + i);
  prime(w);
  const p = w.players.p1;
  const grain = p.bag.grain;
  const choice = conversation(w, p, 'mara', context(w, p), 'opening').choices.find(q => q.key === 'grain').id;
  const initial = snapshot(w);
  assert.equal(Object.hasOwn(initial, 'travellers'), lived);
  const before = JSON.stringify(initial);
  for (const npc of ['__proto__', 'missing-post', false, 1]) {
    for (const action of [{kind: 'choice', choice}, {kind: 'help'}, {kind: 'contract', action: 'read'}, {kind: 'contract', action: 'release'}]) {
      const result = command(w, 'p1', {...action, npc});
      assert.equal(result.ok, false);
      assert.equal(result.message, 'Choose a speaker.');
    }
  }
  assert.ok(JSON.stringify(snapshot(w)) === before, 'rejected conversations changed a saved field');
  assert.ok(command(w, 'p1', {kind: 'choice', npc: 'mara', choice}).ok);
  tick(w);
  const restored = reopen(snapshot(w));
  assert.equal(restored.players.p1.bag.grain, grain + 4);
  assert.equal(Object.keys(restored.players).length, MAX_PARTY);
  for (const other of Object.values(restored.players).slice(1)) assert.equal(other.story.opening, null);
});

test('only current posts can use a household tie', () => {
  const s = createStory({seed: 41, difficulty: 'road'});
  const id = 'retired-post';
  const tie = {state: 'friend', day: 2, first: 0, answer: 0, help: true};
  const c = {day: 3, stats: {}, built: {}, visited: [], finds: []};
  s.ties[id] = tie;
  const before = structuredClone(s);
  assert.equal(Boolean(canInvite(s, id)), false);
  assert.equal(personal(s, c, id), null);
  assert.equal(favour(s, c, id), null);
  assert.deepEqual(s, before);
  for (const post of CAST) {
    s.ties[post.id] = {...tie};
    assert.equal(canInvite(s, post.id), true);
  }
});
