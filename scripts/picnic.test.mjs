// The Daily page's picnic (experiments/today/picnic.js): a food for every daily, a visitor for every day, and the shared line.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FOODS, VISITORS, visitorFor, picnicText } from '../experiments/today/picnic.js';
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
