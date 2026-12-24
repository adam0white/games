// The Daily page's picnic (experiments/today/picnic.js): a food for every daily, a visitor for every day, and the shared line.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FOODS, VISITORS, visitorFor, picnic, picnicText } from '../experiments/today/picnic.js';
import { DAILIES } from '../experiments/today/dailies.js';
import { TABLES } from '../experiments/today/words.js';

test('every daily brings its own food, named in both languages', () => {
  assert.deepEqual(Object.keys(FOODS).sort(), DAILIES.map(d => d.slug).sort(), 'add a food when a daily is added');
  const foods = Object.values(FOODS); assert.equal(new Set(foods.map(f => f.emoji)).size, foods.length, 'no two alike');
  for (const f of foods) assert.ok(f.en && f.tr && f.art);
});
test('one visitor a day, the same for everyone, the next one tomorrow; each has its words', () => {
  const days = Array.from({ length: VISITORS.length }, (_, i) => new Date(Date.UTC(2026, 11, 30 + i)).toISOString().slice(0, 10));
  assert.equal(new Set(days.map(d => visitorFor(d).id)).size, VISITORS.length, 'across a new year too'); assert.equal(visitorFor('2026-12-16'), visitorFor('2026-12-16'));
  for (const v of VISITORS) for (const l of ['en', 'tr']) { assert.ok(v[l].length >= 2); assert.ok(TABLES[l]['visitor_' + v.id], `${v.id}: its name in ${l}`); }
});
test('the shared picnic says foods and a count, never a score, a name or a past day', () => {
  assert.equal(picnicText({ site: 'Pocket Picnic Party', date: 'Dec 16', done: ['lantern', 'harvest'], of: 8, link: 'https://pocketpicnic.party/today/?src=friend' }), '🧺 Pocket Picnic Party · Dec 16\n🥧🍞 2/8\nhttps://pocketpicnic.party/today/?src=friend');
});

test('playing a daily fills its own dish and adds the visitor, leaving other links in place', t => {
  class Node {
    constructor(tag) {
      this.tag = tag; this.children = []; this.dataset = {}; this.style = {}; this.attrs = {}; this.classes = new Set(); this.events = {};
      this.classList = { add: cls => this.classes.add(cls), remove: cls => this.classes.delete(cls), toggle: (cls, show) => show && this.classes.add(cls) };
    }
    append(...nodes) { this.children.push(...nodes); }
    replaceChildren(...nodes) { this.children = nodes; }
    addEventListener(event, handler) { this.events[event] = handler; }
    contains() { return false; }
    querySelectorAll() { return []; }
    setAttribute(name, value) { this.attrs[name] = value; }
  }
  const doc = Object.getOwnPropertyDescriptor(globalThis, 'document'), session = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  const storage = new Map();
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: tag => new Node(tag) } });
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: { getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v) } });
  t.after(() => {
    if (doc) Object.defineProperty(globalThis, 'document', doc); else delete globalThis.document;
    if (session) Object.defineProperty(globalThis, 'sessionStorage', session); else delete globalThis.sessionStorage;
  });
  const lang = () => 'en', word = (key, vars = {}) => TABLES.en[key].replace(/\{(\w+)\}/g, (_, name) => vars[name]);
  const highlighted = [];
  const blanket = picnic({ t: word, lang, num: String, gameName: slug => slug, hrefOf: d => d.href, highlightDaily: slug => highlighted.push(slug) });
  const dailies = DAILIES.map(d => ({ ...d, done: false })), day = '2026-12-16';
  blanket.draw(day, dailies);
  const cloth = blanket.panel.children[0], [head, slots, footer] = cloth.children, [visitor, prompt, share] = footer.children;
  assert.deepEqual(slots.children.map(node => [node.tag, node.href]), dailies.map(d => ['a', d.href]));
  assert.equal(head.children[1].textContent, '0 of 9 done');
  assert.equal(prompt.textContent, 'Win a daily or score in it to fill its plate.');
  assert.ok(visitor.hidden && share.hidden);
  dailies[3].done = true;
  blanket.draw(day, dailies);
  assert.deepEqual(slots.children.map(node => node.dataset.slug), DAILIES.map(d => d.slug));
  assert.deepEqual(slots.children.filter(node => node.tag === 'button').map(node => [node.dataset.slug, node.classes.has('drop')]), [['flock', true]]);
  slots.events.click({ target: { closest: selector => selector === 'button.food' ? slots.children[3] : null } });
  assert.deepEqual(highlighted, ['flock']);
  assert.equal(head.children[1].textContent, '1 of 9 done');
  assert.equal(visitor.hidden, false); assert.equal(share.hidden, true);
  const unlocked = dailies.map(d => ({ ...d, locked: ['grapevine', 'harvest'].includes(d.slug), done: true }));
  blanket.draw(day, unlocked);
  assert.deepEqual(slots.children.map(node => node.dataset.slug), unlocked.filter(d => !d.locked).map(d => d.slug));
  assert.equal(head.children[1].textContent, '7 of 7 done');
  assert.equal(share.hidden, false, 'the seven available dailies complete the feast');
});

test('the Turkish Pour daily is named for its glass', () => {
  assert.equal(TABLES.tr['d_wild-pour'], 'Günün bardağı');
});

test('Daily reports zero and one completion in English and Turkish', () => {
  const count = (language, n) => TABLES[language].dayDone.replace('{n}', n).replace('{of}', 7);
  assert.deepEqual([count('en', 0), count('en', 1)], ['0 of 7 done', '1 of 7 done']);
  assert.deepEqual([count('tr', 0), count('tr', 1)], ['0/7 tamamlandı', '1/7 tamamlandı']);
});
