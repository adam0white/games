import test from 'node:test';
import assert from 'node:assert/strict';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { dawnLetter } from '../experiments/exile/frontier/dawn-letter.js';
import { addPlayer, command, createWorld, restore, tick } from '../experiments/exile/frontier/simulation.js';
import { context } from '../experiments/exile/frontier/life.js';
import { residentSpot } from '../experiments/exile/frontier/economy.js';
import { project } from '../experiments/exile/frontier/protocol.js';
import { conversation, entries } from '../experiments/exile/frontier/story/treaty.js';
import { homeFor, PLACES, SPAWN, WORKERS } from '../experiments/exile/frontier/valley.js';
import { NEEDLE_BELL } from '../experiments/exile/frontier/needle.js';

// Place travellers at the door. Let the authority decide every conversation,
// payment, night, survey reading and transfer.
const place = (p, { x, z }) => Object.assign(p, { x, z });
function act(w, p, action) {
  const result = command(w, p.id, action);
  assert.ok(result.ok, result.message);
  return result;
}
function choose(w, p, npc, topic, key) {
  place(p, npc === 'home' ? homeFor('home') : residentSpot(w, npc));
  const d = conversation(w, p, npc, context(w, p), topic);
  assert.equal(d?.topic, topic, npc);
  const offer = d.choices.find(c => c.key === key);
  assert.ok(offer, npc + ' · ' + key);
  return act(w, p, { kind: 'choice', npc, choice: offer.id });
}
function start(opening = 'cart', seed = 4) {
  const w = createWorld({ seed, difficulty: 'hearth' }), p = addPlayer(w, 'p1');
  choose(w, p, 'mara', 'opening', opening);
  return { w, p };
}
function rest(w) {
  const day = w.day;
  for (const p of Object.values(w.players)) {
    place(p, SPAWN);
    act(w, p, { kind: 'rest' });
  }
  assert.equal(w.day, day + 1);
}
function charters(w, p) {
  for (const [topic, path] of [
    ['bread', 'loan owed names wheels commons'],
    ['river', 'light wood three lease mix ferries'],
    ['crown', 'grain scrap ring petition hour assembly'],
  ]) for (const key of path.split(' ')) {
    const { npc } = entries(w, p, context(w, p)).find(q => q.id === topic && !q.done);
    choose(w, p, npc, topic, key);
  }
}

test('Mara writes once after a real dawn. Rereading or reloading changes nothing', () => {
  for (const [choice, detail] of [['grain', /Three sacks/], ['cart', /wheel/], ['case', /papers/]]) {
    const { w, p } = start(choice);
    assert.equal(dawnLetter(w, p), null);
    rest(w);
    const before = JSON.stringify(w), note = dawnLetter(w, p);
    assert.deepEqual([note.npc, note.name, note.site, note.day], ['mara', 'Mara', 'camp', 2]);
    assert.match(note.body, detail);
    assert.deepEqual(dawnLetter(w, p), note);
    assert.equal(JSON.stringify(w), before);
    const loaded = restore(before);
    assert.deepEqual(dawnLetter(loaded, loaded.players.p1), note);
    choose(w, p, note.npc, 'personal', '0');
    assert.equal(dawnLetter(w, p), null);
    rest(loaded);
    assert.equal(dawnLetter(loaded, loaded.players.p1), null, 'no repeat or catch-up mail');
  }
});

test('Nell remembers the mill decision. Answering never reveals a second letter from yesterday', () => {
  for (const [choice, detail] of [['seed', /red thread/], ['pot', /fish/], ['loan', /loan/]]) {
    const { w, p } = start();
    choose(w, p, 'nell', 'bread', choice);
    rest(w);
    const note = dawnLetter(w, p);
    assert.equal(note.site, 'mill');
    assert.match(note.body, detail);
    choose(w, p, note.npc, 'personal', '1');
    assert.equal(dawnLetter(w, p), null);
  }
});

test('talking to Nell before dividing the grain still leads to her second visit', () => {
  const { w, p } = start();
  choose(w, p, 'nell', 'personal', '0');
  choose(w, p, 'nell', 'bread', 'seed');
  rest(w);
  const note = dawnLetter(w, p);
  assert.equal(note?.npc, 'nell');
  assert.match(note.body, /board/);
  choose(w, p, 'nell', 'personal', '1');
  assert.equal(dawnLetter(w, p), null);
});

test('every personal reply has a distinct note with a playable second visit', () => {
  const bodies = new Set();
  for (const npc of ['mara', 'nell', 'tam', 'ren', 'ivo', 'oda', 'sefa', 'varric']) {
    for (const opening of npc === 'mara' ? ['grain', 'cart', 'case'] : ['cart']) {
      for (const answer of ['0', '1']) {
        const { w, p } = start(opening);
        if (npc === 'sefa' || npc === 'varric') charters(w, p);
        choose(w, p, npc, 'personal', answer);
        assert.equal(dawnLetter(w, p), null);
        rest(w);
        const note = dawnLetter(w, p);
        assert.equal(note.npc, npc);
        assert.equal(note.name, p.story.history[0].speaker);
        assert.equal(note.site, WORKERS.find(q => q.id === npc).site);
        assert.ok(note.body.length <= 150);
        bodies.add(note.body);
        choose(w, p, note.npc, 'personal', '0');
        assert.equal(p.story.ties[npc].state, 'friend');
        assert.equal(dawnLetter(w, p), null);
      }
    }
  }
  assert.equal(bodies.size, 20);
});

test('a closed post, an absent writer and a record read at a desk cannot issue invitations', () => {
  const { w, p } = start();
  rest(w);
  assert.ok(dawnLetter(w, p));
  for (const status of [
    { unavailable: ['mara'] }, { deceased: ['mara'] },
    { postTraffic: { mara: { action: 'sleep', retryAt: w.tick + 50 } } },
    { postTraffic: { mara: { point: PLACES.mill } } },
  ]) {
    const away = { ...w, ...status };
    assert.equal(dawnLetter(away, p), null);
    for (const page of ['journal', 'outlook', 'history']) {
      assert.notEqual(panelStateKey(away, p, page), panelStateKey(w, p, page),
        page+' must refresh when the writer leaves');
    }
  }

  const valley = createWorld(), reader = addPlayer(valley, 'p1');
  valley.deceased = ['mara'];
  assert.equal(choose(valley, reader, 'mara', 'opening', 'cart').paper, true);
  rest(valley);
  // Even without the death flag the receipt identifies a document.
  delete valley.deceased;
  assert.equal(dawnLetter(valley, reader), null);
});

test('a successor inherits the history without receiving the founder’s invitation', () => {
  const { w, p } = start();
  charters(w, p);
  choose(w, p, 'varric', 'personal', '1');
  rest(w);
  assert.match(dawnLetter(w, p).body, /pear/);
  for (const key of ['apprentice', 'plan', 'sign']) choose(w, p, 'home', 'home', key);
  assert.equal(p.story.generation, 2);
  assert.ok(p.story.history.some(row => row.speaker === 'Varric'));
  assert.equal(dawnLetter(w, p), null);
});

test('six private households share a dawn without sharing conversations', () => {
  const w = createWorld({ seed: 7 });
  for (const [i, choice] of ['case', 'grain', 'cart', 'grain', 'case', null].entries()) {
    const p = addPlayer(w, 'p' + (i + 1));
    if (choice) choose(w, p, 'mara', 'opening', choice);
    if (i === 3 || i === 4) choose(w, p, 'nell', 'personal', String(i - 3));
  }
  rest(w);
  const bodies = new Set();
  for (const p of Object.values(w.players)) {
    const wire = JSON.parse(JSON.stringify(project(w, p.id)));
    for (const q of Object.values(wire.players)) {
      if (q.id !== p.id) assert.equal(dawnLetter(wire, q), null);
      else {
        const note = dawnLetter(wire, q);
        assert.deepEqual(note, dawnLetter(w, p));
        if (q.id === 'p6') assert.equal(note, null);
        else bodies.add(note.body);
      }
    }
  }
  assert.equal(bodies.size, 5);
});

test('only an earned forecast from before dawn reaches the letter, and the weather follows it', () => {
  function ring(w, p) {
    for (const id of ['falls', 'summit', 'bell']) {
      place(p, id === 'bell' ? NEEDLE_BELL : PLACES[id]);
      act(w, p, { kind: 'survey', id });
      while (p.until > w.tick) tick(w);
    }
  }
  for (const beforeDawn of [false, true]) {
    const { w, p } = start('cart', 1);
    if (beforeDawn) ring(w, p);
    rest(w);
    if (!beforeDawn) {
      const sealed = dawnLetter(w, p);
      assert.doesNotMatch(sealed.body, /storm|Needle Gate/);
      ring(w, p);
      assert.deepEqual(dawnLetter(w, p), sealed);
    } else assert.match(dawnLetter(w, p).body, /a storm tomorrow/);
    rest(w);
    assert.equal(w.weather, 'storm');
  }
});
