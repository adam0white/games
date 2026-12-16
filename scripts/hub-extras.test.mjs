// The list of played games the sticker book reads (experiments/all/played.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playedAll, playedGames, ROW } from '../experiments/all/played.js';
import { SMALL } from '../experiments/small/catalog.js';

test('every played game, past the Continue row\'s four', () => {
  const now = Date.UTC(2026, 11, 15), opened = Object.fromEntries(SMALL.slice(0, 7).map((g, i) => [g.slug, now - i * 1000]));
  const store = { text: () => null, json: k => (k === 'hub:opened' ? opened : null) }, games = SMALL.map(g => ({ slug: g.slug }));
  assert.equal(playedGames(store, games, ROW, now).length, ROW);
  assert.deepEqual(playedAll(store, games, now).map(g => g.slug), SMALL.slice(0, 7).map(g => g.slug), 'all seven, most recent first');
});
