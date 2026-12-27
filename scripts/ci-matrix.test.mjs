import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gameMatrix, gamesToCheck } from './lib.mjs';
import { registry } from './context.mjs';

const shards = ['1/4', '2/4', '3/4', '4/4'];
test('only selected Murmur expands, with the same files split on PRs and nightly', () => {
  const matrix = event => gameMatrix(gamesToCheck(registry, ['games/murmur/package.json'], event));
  const murmur = shards.map(shard => ({ game: 'murmur', shard }));
  assert.deepEqual(matrix('pull_request'), murmur);
  for (const event of ['schedule', 'workflow_dispatch']) {
    const rows = gameMatrix(gamesToCheck(registry, ['README.md'], event));
    assert.deepEqual(rows.filter(row => row.game === 'murmur'), murmur);
    assert.deepEqual(rows.filter(row => row.game !== 'murmur'),
      registry.games.filter(g => g.slug !== 'murmur').map(g => ({ game: g.slug })));
  }
  assert.deepEqual(matrix('push'), []);
});

test('CI runs Vitest by file and bounds concurrent render children only on shards', () => {
  const { scripts } = JSON.parse(readFileSync('games/murmur/package.json', 'utf8'));
  const args = shard => execFileSync('sh', ['-c', 'vitest() { echo "$@"; }\n' + scripts.test], {
    encoding: 'utf8', env: { MURMUR_SHARD: shard },
  }).trim();
  assert.equal(args(''), 'run --no-file-parallelism');
  for (const shard of shards) assert.equal(args(shard), `run --no-file-parallelism --shard=${shard} --maxConcurrency=2`);
});

test('ci needs every Murmur shard even if the matrix reports success', () => {
  const outputs = Object.fromEntries(shards.map((shard, i) => [`murmur${i + 1}`, shard]));
  const gate = overrides => spawnSync(process.execPath, ['scripts/aggregate.mjs'], { env: {
    TOOLS: 'success', CHANGES: 'success', WORKERS: 'success', BUILD: 'success', GAMES: 'success',
    CINDERHILL_REQUIRED: 'false', CINDERHILL_CHECK: 'skipped',
    PHONE_REQUIRED: 'false', PHONE_CHECK: 'skipped', COUNT: '2', TOTAL: '6',
    SELECTED_GAMES: '["rope","murmur"]', GAME_OUTPUTS: JSON.stringify(outputs), ...overrides,
  } }).status;
  assert.equal(gate({}), 0);
  assert.equal(gate({ COUNT: '1', SELECTED_GAMES: '["rope"]', GAME_OUTPUTS: '{}' }), 0);
  for (const result of ['failure', 'cancelled', 'skipped']) assert.notEqual(gate({ GAMES: result }), 0);
  for (const key of Object.keys(outputs)) {
    assert.notEqual(gate({ GAME_OUTPUTS: JSON.stringify({ ...outputs, [key]: undefined }) }), 0, key);
  }
  assert.notEqual(gate({ GAME_OUTPUTS: JSON.stringify({ ...outputs, murmur4: '3/4' }) }), 0);
  assert.notEqual(gate({ SELECTED_GAMES: '' }), 0);
});
