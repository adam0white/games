import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { changedPhones } from './phone-local.mjs';
import { PHONE_SMOKE } from './lib.mjs';

test('local phone selection follows the branch from its fork and includes every working tree state', t => {
  const root = mkdtempSync(join(tmpdir(), 'phone-local-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const env = { PATH: process.env.PATH, HOME: root, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' };
  const git = (...args) => execFileSync('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgSign=false',
    '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...args], { cwd: root, env });
  const write = (path, text = 'new') => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  const commit = () => { git('add', '.'); git('commit', '-qm', 'fixture'); };
  const check = (...names) => assert.equal(changedPhones(root), names.sort().join(','));
  git('init', '-q', '-b', 'main');
  write('experiments/duel/main.js');
  commit();
  write('experiments/lantern/main.js');
  commit();
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  git('switch', '-qc', 'topic', 'HEAD^');
  write('experiments/exile/README.md');
  write('scripts/unrelated.mjs');
  check();
  for (const path of ['workers/exile/index.js', 'scripts/bench-exile-travel.mjs',
    'scripts/check-exile-travel.mjs', 'scripts/exile-travel.mjs']) {
    write(path);
    check('exile');
    rmSync(join(root, path));
  }
  write('experiments/kit/check/phone.mjs');
  check(...PHONE_SMOKE);
  write('experiments/exile/frontier/main.js');
  check('exile');
  commit();
  check('exile');
  write('experiments/harvest/main.js');
  git('add', 'experiments/harvest/main.js');
  write('experiments/duel/main.js', 'edited');
  write('experiments/small/pitch/new file.js');
  check('duel', 'exile', 'harvest', 'small/pitch');
  write('experiments/kit/save.js');
  check(...PHONE_SMOKE, 'duel', 'exile', 'harvest', 'small/pitch');
});
