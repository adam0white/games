import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { assertSourceHistory } from './history.mjs';
import { validateRegistry } from './lib.mjs';
import { repositoryEvidence } from './redirect-preflight.mjs';

test('source custody requires real ancestry', () => {
  const dir = mkdtempSync(join(tmpdir(), 'games-history-'));
  const run = (cmd, args) => execFileSync(cmd, args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  try {
    run('git', ['init', '-q']);
    run('git', ['config', 'user.name', 'Test']);
    run('git', ['config', 'user.email', 'test@example.invalid']);
    writeFileSync(join(dir, 'source'), 'qualified source');
    run('git', ['add', '.']);
    run('git', ['-c', 'commit.gpgsign=false', 'commit', '-qm', 'fixture']);
    const commit = run('git', ['rev-parse', 'HEAD']);
    const cousin = execFileSync('git', ['-c', 'commit.gpgsign=false', 'commit-tree', run('git', ['rev-parse', 'HEAD^{tree}'])], { cwd: dir, input: 'unrelated fixture\n', encoding: 'utf8' }).trim();
    const game = { slug: 'rope', source: { commit } };
    assertSourceHistory(game, run);
    assert.throws(() => assertSourceHistory({ ...game, source: { commit: '0'.repeat(40) } }, run));
    assert.throws(() => assertSourceHistory({ ...game, source: { commit: cousin } }, run));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a pre-archive registry still qualifies the other games for historical redirect evidence', () => {
  const commit = 'fd4e4ad80580939e3903213950bd5b3a3b2e63cc';
  const original = JSON.parse(execFileSync('git', ['show', `${commit}:games.json`], { encoding: 'utf8' }));
  assert.ok(original.games.find(game => game.slug === 'neighbours')?.source.history);
  assert.throws(() => validateRegistry(original, []), /source history/);
  assert.deepEqual(repositoryEvidence().registry(commit).games, original.games.filter(game => game.slug !== 'neighbours'));
});
