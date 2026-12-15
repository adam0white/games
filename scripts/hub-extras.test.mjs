// The root page's two-minute pick and its list of played games (experiments/all/extras.js, played.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { quickPool, quickPick, QUICK_MIN } from '../experiments/all/extras.js';
import { playedAll, playedGames, ROW } from '../experiments/all/played.js';
import { SMALL, playersOf } from '../experiments/small/catalog.js';

test('the two-minute pick: short solo games in the page language, untried first, never the one just shown', () => {
  const en = quickPool('en'), tr = quickPool('tr');
  assert.ok(en.length >= 10 && tr.length >= 5 && tr.length <= en.length);
  for (const g of en) { assert.ok(g.time[1] <= QUICK_MIN, g.slug); assert.ok(playersOf(g).includes('solo'), g.slug); }
  assert.ok(tr.every(g => g.tr), 'a Turkish page is offered only games that play in Turkish');
  assert.ok(!en.some(g => ['advisors', 'pair', 'pitch'].includes(g.slug)), 'no eight-minute round, no two-player-only game');
  const tried = new Set(en.slice(1).map(g => g.slug));
  for (const r of [0, 0.3, 0.999, 1]) assert.equal(quickPick('en', tried, null, r).slug, en[0].slug, 'the one untried game wins');
  const all = new Set(en.map(g => g.slug));
  for (const r of [0, 0.5, 0.999]) assert.notEqual(quickPick('en', all, en[0].slug, r).slug, en[0].slug, 'Another gives another');
  assert.equal(quickPick('en', new Set(), null, 0).slug, en[0].slug); assert.equal(quickPick('en', new Set(), null, 1).slug, en.at(-1).slug);
});

test('every played game, past the Continue row\'s four', () => {
  const now = Date.UTC(2026, 11, 15), opened = Object.fromEntries(SMALL.slice(0, 7).map((g, i) => [g.slug, now - i * 1000]));
  const store = { text: () => null, json: k => (k === 'hub:opened' ? opened : null) }, games = SMALL.map(g => ({ slug: g.slug }));
  assert.equal(playedGames(store, games, ROW, now).length, ROW);
  assert.deepEqual(playedAll(store, games, now).map(g => g.slug), SMALL.slice(0, 7).map(g => g.slug), 'all seven, most recent first');
});
