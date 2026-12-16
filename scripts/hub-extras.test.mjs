// The list of played games the sticker book reads (experiments/all/played.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { earnedGames, playedAll, playedGames, ROW } from '../experiments/all/played.js';
import { SMALL } from '../experiments/small/catalog.js';

test('every played game, past the Continue row\'s four', () => {
  const now = Date.UTC(2026, 11, 15), opened = Object.fromEntries(SMALL.slice(0, 7).map((g, i) => [g.slug, now - i * 1000]));
  const store = { text: () => null, json: k => (k === 'hub:opened' ? opened : null) }, games = SMALL.map(g => ({ slug: g.slug }));
  assert.equal(playedGames(store, games, ROW, now).length, ROW);
  assert.deepEqual(playedAll(store, games, now).map(g => g.slug), SMALL.slice(0, 7).map(g => g.slug), 'all seven, most recent first');
});

test('stickers need a finished run or saved play, even when Continue has a recent visit', () => {
  const now = Date.UTC(2026, 11, 16);
  const values = {
    'hub:opened': { ring: now, exile: now - 1, crumbwar: now - 2, flock: '2026-12-15' },
    'hub:results': { flock: { runs: 0, at: now }, 'night-bells': { runs: 2, at: now - 10 } },
    'lantern-best-endless': '47',
    'lantern-start': '1',
    'haul:finished-casual': '1',
    'glance-cast-local-v3': { runId: 'run', run: { inputs: [{ kind: 'ask', keeper: 'dai', job: 'gate', target: 4 }], state: { phase: 'watch' } } },
    'ant-promotion:v1': { sound: false },
  };
  const store = { text: k => values[k], json: k => values[k] };
  const games = ['ring', 'flock', 'exile', 'crumbwar', 'night-bells', 'lantern', 'haul', 'glance', 'vine', 'watch', 'ant-promotion'].map(slug => ({ slug }));
  assert.deepEqual(earnedGames(store, games, new Set(['vine', 'watch']), now).map(g => g.slug), ['night-bells', 'lantern', 'haul', 'glance', 'vine', 'watch']);
  assert.deepEqual(playedGames(store, games, ROW, now).map(g => g.slug), ['ring', 'flock', 'exile', 'crumbwar']);
  delete values['lantern-best-endless'];
  assert.ok(!earnedGames(store, games).some(g => g.slug === 'lantern'), 'Lantern writes its start key on page load');
});
