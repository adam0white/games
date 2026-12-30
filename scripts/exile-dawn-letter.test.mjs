import test from 'node:test';
import { newsPage } from '../experiments/exile/frontier/valley-news.js';
import { renderPanel } from '../experiments/exile/frontier/panels.js';
import assert from 'node:assert/strict';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { today } from '../experiments/exile/frontier/folio.js';
import { dawnLetter } from '../experiments/exile/frontier/dawn-letter.js';
import { addPlayer, command, createWorld, restore, tick } from '../experiments/exile/frontier/simulation.js';
import { context, travelCost } from '../experiments/exile/frontier/life.js';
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
    if (choice === 'grain') assert.doesNotMatch(note.body, /by the cart/);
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
  for (const [choice, detail] of [['seed', /red thread/], ['pot', /fish/], ['loan', /sack of barley.*yours to keep/i]]) {
    const { w, p } = start();
    choose(w, p, 'nell', 'bread', choice);
    rest(w);
    const note = dawnLetter(w, p);
    assert.equal(note.site, 'mill');
    assert.match(note.body, detail);
    if (choice === 'loan') assert.doesNotMatch(note.body, /loan|repay|owe/i);
    choose(w, p, note.npc, 'personal', '1');
    assert.equal(dawnLetter(w, p), null);
  }
});

test('The free delivery carries Nell’s barley. The traveller keeps the sack and the free ride home', () => {
  const { w, p } = start();
  const quest = () => entries(w, p, context(w, p)).find(q => q.id === 'bread');
  assert.match(quest().text, /cart.*delivery.*free/i);
  place(p, PLACES.mill);
  tick(w);
  assert.equal(travelCost(w, p, 'camp').coin, 0);
  const before = { ...p.bag };
  const result = choose(w, p, 'nell', 'bread', 'loan');
  assert.match(result.message, /sack of barley.*yours/i);
  assert.equal(p.pact, null);
  assert.match(quest().text, /deliver.*barley.*free/i);
  place(p, SPAWN);
  const offer = conversation(w, p, 'mara', context(w, p), 'bread').choices.find(c => c.key === 'owed');
  assert.match(offer.label, /free delivery/i);
  assert.match(offer.detail, /still ride.*free/i);
  choose(w, p, 'mara', 'bread', 'owed');
  assert.deepEqual(p.bag, { ...before, grain: before.grain + 1 });
  place(p, PLACES.mill);
  assert.equal(travelCost(w, p, 'camp').coin, 0);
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
    for (const page of ['journal', 'outlook', 'history', 'pause']) {
      assert.notEqual(panelStateKey(away, p, page), panelStateKey(w, p, page),
        page+' must refresh when the writer leaves');
    }
  }

  const quiet = { ...w, postTraffic: { mara: { action: 'idle' } } };
  const asleep = { ...w, postTraffic: { mara: { action: 'sleep', retryAt: w.tick + 50 } } };
  assert.notEqual(panelStateKey(quiet, p, 'pause'), panelStateKey(asleep, p, 'pause'));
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

function history(w, id, section, app = {}) {
  const view = project(w, id), host = { dataset: {}, querySelectorAll: () => [], querySelector: () => null };
  const original = globalThis.document;
  globalThis.document = { getElementById: () => host };
  try { renderPanel(Object.assign(app, { w: view, p: view.players[id], panel: { page: 'history', section } })); }
  finally { if (original) globalThis.document = original; else delete globalThis.document; }
  return host.innerHTML;
}

test('Today offers the household letter once in place of routine news, keeping the trail and deadlines', () => {
  const { w, p } = start('grain'), other = addPlayer(w, 'p2');
  choose(w, other, 'mara', 'opening', 'cart');
  const app = { w, p }, lead = () => today(app);
  assert.doesNotMatch(lead(), /Letter from/);
  rest(w);
  const ready = JSON.stringify(w);
  assert.match(lead(), /The last sowing.*data-value="history".*Letter from Mara.*Seven sacks and a bit/);
  assert.doesNotMatch(lead(), /The spare seat/);
  assert.match(today({ w, p: other }), /Letter from Mara.*The spare seat/);
  assert.match(newsPage(app), /A wagon for Lambing Hill/);
  const count = lead().match(/class="feature"/g).length;
  assert.match(history(w, p.id, 'valley', app), /The valley/);
  assert.match(lead(), /Letter from Mara/);
  assert.match(history(w, p.id, undefined, app), /I found a handful in my cap/);
  assert.match(lead(), /The last sowing.*data-value="outlook".*A wagon for Lambing Hill/);
  assert.equal(lead().match(/class="feature"/g).length, count);
  assert.doesNotMatch(lead(), /Letter from/);
  assert.match(history(w, p.id), /I found a handful in my cap/);
  assert.match(today({ ...app, w, p: other }), /Letter from Mara.*The spare seat/);
  assert.equal(JSON.stringify(w), ready);

  // Reading needs no reply. The next personal exchange can earn new mail.
  choose(w, p, 'mara', 'personal', '0');
  assert.doesNotMatch(today({ w, p }), /Letter from/);
  rest(w);
  assert.match(today({ ...app, w, p }), /Letter from Mara.*A few words/);
  assert.doesNotMatch(today({ w, p: other }), /Letter from/);
});

test('Today keeps the local carrier’s arrival ahead of the letter', () => {
  const { w, p } = start('grain', 23047);
  rest(w);
  assert.equal(dawnLetter(w, p).name, 'Mara');
  assert.match(today({ w, p }), /Cora is bound for Greywood Camp/);
});

test('Cold, hunger and a promised delivery keep their place over a letter', () => {
  const { w, p } = start('grain');
  rest(w);
  const lead = () => today({ w, p });
  assert.match(lead(), /Letter from Mara/);
  p.warmth = 8;
  assert.match(lead(), /You’re cold/);
  p.warmth = 100;
  p.hunger = 15;
  assert.match(lead(), /Your last meal is wearing off/);
  p.hunger = 100;
  place(p, residentSpot(w, 'mara'));
  act(w, p, { kind: 'contract', npc: 'mara', action: 'read', id: 0, day: w.day, price: 0 });
  act(w, p, { kind: 'contract', npc: 'mara', action: 'sign', id: p.pact.serial, price: p.pact.wage });
  assert.match(lead(), /Before dawn .*Mara is expecting you/);
  assert.doesNotMatch(lead(), /Letter from/);
  assert.equal(dawnLetter(w, p).name, 'Mara');
});

test('News dates the last choice for its owner and leaves the older public record in History', () => {
  const { w, p } = start('case');
  const peer = addPlayer(w, 'p2');
  const news = id => {
    const v = project(w, id);
    return newsPage({ w: v, p: v.players[id] });
  };
  assert.match(news(p.id), /Your choice.*king’s order.*data-value="history"/);
  assert.doesNotMatch(news(peer.id), /king’s order/);
  Object.assign(p.bag, { wood: 12, stone: 8 });
  act(w, p, { kind: 'research', id: 'kiln' });
  assert.match(news(p.id), /Charcoal kiln learned/);
  rest(w);
  assert.match(news(p.id), /king’s order/);
  rest(w);
  assert.doesNotMatch(news(p.id), /king’s order|Charcoal kiln learned/);
  assert.match(history(w, p.id), /data-do="readSection" data-value="valley"[^>]*>.*Valley records/);
  assert.match(history(w, p.id, 'valley'), /Charcoal kiln learned/);
  assert.match(history(w, peer.id, 'valley'), /Charcoal kiln learned/);
});

test('the next household can find its letter without inheriting the founder’s news', () => {
  const { w, p } = start();
  const peer = addPlayer(w, 'p2');
  charters(w, p);
  const before = JSON.stringify(w);
  assert.match(newsPage({ w, p }), /Your charter.*Thirteen chairs.*Each displaced family/);
  assert.doesNotMatch(newsPage({ w, p: peer }), /Thirteen chairs/);
  assert.equal(JSON.stringify(w), before);
  for (const key of ['apprentice', 'plan', 'sign']) choose(w, p, 'home', 'home', key);
  assert.doesNotMatch(newsPage({ w, p }), /Thirteen chairs|Your choice/);
  assert.match(newsPage({ w, p }), /Generation 2.*keys from .*left a letter/);
  assert.match(history(w, p.id), /22 years.*calendar.*letter from.*data-do="talk" data-value="home"/);
  assert.doesNotMatch(history(w, peer.id), /22 years|letter from/);
  place(p, PLACES.mill);
  assert.match(history(w, p.id), /letter from.*data-do="place" data-value="camp"/);
  choose(w, p, 'home', 'home', 'letter');
  choose(w, p, 'home', 'home', 'reply');
  assert.doesNotMatch(history(w, p.id), /waits in the chest/);
});
