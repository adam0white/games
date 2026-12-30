import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, addPlayer } from '../experiments/exile/frontier/simulation.js';
import { choose, dialogue, timeline } from '../experiments/exile/frontier/story/index.js';
import { residentSpot } from '../experiments/exile/frontier/economy.js';
import { renderPanel } from '../experiments/exile/frontier/panels.js';

const sign = 'Mara paints “Going home? Climb up.” on the cart. The first passenger is her mother.';
const driver = 'Mara’s sign says “Ask the driver.” When you come by she just pats the seat.';
const free = 'Take a passenger home for free. +1 rest until handover.';
const paid = 'Book the seat for paying riders. +1 trade until handover.';

function visit(t) {
  const w = createWorld({ difficulty: 'hearth', seed: 586122443 }), p = addPlayer(w, 'p1');
  const { x, z } = residentSpot(w, 'mara');
  Object.assign(p, { x, z });
  const host = { dataset: {}, querySelectorAll: () => [], querySelector: key => key === '.scroll' ? { scrollTop: 0 } : null };
  const original = globalThis.document;
  globalThis.document = { getElementById: () => host };
  t.after(() => { if (original) globalThis.document = original; else delete globalThis.document; });
  function show(page, reply, fromTalk, section) {
    renderPanel({ w, p, panel: { page, npc: 'mara', reply, fromTalk, section } }, true);
    return host.innerHTML;
  }
  function pick(topic, key, day = 2) {
    const ctx = { site: 'camp', day, stats: { trade: 2 }, bag: { wood: 2, rope: 1, grain: 2 } };
    const d = dialogue(p.story, 'mara', ctx, topic);
    assert.equal(d.topic, topic);
    const choice = d.choices.find(c => c.key === key);
    assert.ok(choice && !choice.disabled, key);
    const reply = choose(p.story, 'mara', choice.id, ctx);
    assert.ok(reply.ok, reply.message);
    return show('talk', reply);
  }
  assert.match(pick('opening', 'cart', 1), /data-value="help"/);
  const first = pick('personal', '0', 1);
  return { first, pick, show, story: p.story };
}

test('The sign belongs to the second Personal visit. A free seat is a separate choice.', t => {
  const { first, pick, show, story } = visit(t);
  assert.doesNotMatch(first + show('family') + show('history'), /first passenger|Ask the driver|Take a passenger home/);
  const reply = pick('personal', '0');
  assert.match(reply, /Lovely. That’s going on the side too./);
  assert.match(reply, /data-value="family"/);
  assert.ok(show('family').includes(sign));
  assert.ok(show('history').includes(sign));
  assert.doesNotMatch(show('history'), /Take a passenger home|paying riders/);
  assert.match(pick('favour', 'help'), /data-value="family"/);
  const ticket = pick('table', 'hire');
  assert.ok(ticket.includes(paid));
  assert.ok(show('history').includes(paid));
  assert.equal(timeline(story)[2].detail, sign);
  assert.ok(!timeline(story)[3].detail, 'the first visit must not claim the second visit’s outcome');
  assert.doesNotMatch(show('history'), /Ask the driver|Take a passenger home/);
});

test('The free ticket opens Household and records the exact agreement without changing saved replies', t => {
  const { pick, show, story } = visit(t);
  pick('personal', '1');
  pick('favour', 'help');
  const ticket = pick('table', 'open'), before = structuredClone(story);
  assert.match(ticket, /sets a blue ticket between you/);
  assert.match(ticket, /data-value="family"/);
  assert.doesNotMatch(ticket, /data-value="journal"/);
  assert.ok(ticket.includes(free));
  const recent = show('history');
  assert.ok(recent.includes(free));
  assert.match(recent, /data-do="readSection" data-value="story"[^>]*>.*All decisions/);
  for (const page of ['family', 'history']) {
    const content = show(page, null, undefined, page === 'history' ? 'story' : undefined);
    assert.ok(content.includes(driver), page);
    assert.ok(content.includes(free), page);
    assert.doesNotMatch(content, /first passenger|paying riders/);
  }
  assert.equal(timeline(story)[0].text, story.history[0].text);
  const direct = show('family', null, 'mara'), ordinary = show('family');
  assert.ok(direct.indexOf(free) < direct.indexOf(driver) && direct.indexOf(driver) < direct.indexOf('years old'));
  assert.equal(direct.split(free).length, 2);
  assert.equal(direct.split(driver).length, 2);
  assert.ok(ordinary.indexOf('years old') < ordinary.indexOf(free));
  const other = show('family', null, 'nell');
  assert.ok(other.indexOf('<h3>Nell</h3>') < other.indexOf('years old'));
  assert.ok(other.indexOf('years old') < other.indexOf(free), 'an unrelated deed stays by the household profile');
  assert.deepEqual(story, before);
  assert.doesNotMatch(pick('table', 'end'), /data-value="family"|Take a passenger home/);
  assert.doesNotMatch(show('history'), /Take a passenger home|paying riders/);
  assert.match(show('history', null, undefined, 'story'), /sets a blue ticket between you/);
});

test('History shows an earned memory once when a later reply already records it', t => {
  const { story, show } = visit(t);
  const pick = (day, key) => {
    const ctx = { site: 'mill', day };
    const scene = dialogue(story, 'nell', ctx, 'personal');
    const result = choose(story, 'nell', scene.choices.find(c => c.key === key).id, ctx);
    assert.ok(result.ok, result.message);
    return result;
  };
  pick(1, '0');
  const answer = pick(2, '0');
  const memory = timeline(story)[0].detail;
  assert.match(memory, /crooked loaf/);
  assert.equal(pick(2, 'friends').message, memory);
  assert.equal(show('history').split(memory).length, 2);
  assert.equal(timeline(story)[1].text, answer.message);
});
