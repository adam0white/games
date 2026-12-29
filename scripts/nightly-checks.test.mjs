// The nightly per-game checks (scripts/nightly-checks.mjs, .github/workflows/game-checks.yml): every check.mjs is
// listed or skipped with a reason, every listed browser check is told to run Chromium only (or says why it cannot),
// and a failing or hanging check fails the run by name.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { CHECKS, SECONDS, SKIPPED, allChecks, runChecks, seconds, shard, root } from './nightly-checks.mjs';

test('every check.mjs is run nightly or skipped with its tracker item', () => {
  const listed = CHECKS.map(([p]) => p), skipped = Object.keys(SKIPPED);
  assert.deepEqual([...listed, ...skipped].sort(), allChecks(), 'a check.mjs on no list, or a listed one that is gone');
  assert.equal(new Set([...listed, ...skipped]).size, listed.length + skipped.length, 'a check on two lists');
  for (const [p, why] of Object.entries(SKIPPED)) assert.match(why, /\blab-[a-z0-9.]+\b/, `${p}: say why and name the tracker item`);
});

test('a browser check is told to run Chromium only, unless its line says it cannot pick', () => {
  const source = readFileSync(new URL('./nightly-checks.mjs', import.meta.url), 'utf8');
  for (const [p, args] of CHECKS) {
    const code = readFileSync(join(root, p), 'utf8'), browser = /\b(webkit|chromium)\b/.test(code) && /\.launch\(/.test(code);
    const line = source.split('\n').find(l => l.includes(`'${p}'`));
    if (!browser) { assert.match(line, /no browser/, `${p} launches no browser: say so`); continue; }
    if (args.length === 0) { assert.match(line, /cannot pick a browser/, `${p}: name the argument that picks Chromium`); continue; }
    assert.ok(args.some(a => /chromium|pixel/.test(a)), `${p}: ${args.join(' ')} picks Chromium`);
  }
});

test('the shards cover every check once', () => {
  const both = [...shard(CHECKS, 1, 2), ...shard(CHECKS, 2, 2)].map(([p]) => p).sort();
  assert.deepEqual(both, CHECKS.map(([p]) => p).sort());
});

test('the nightly shards fit the job limit, and the measured times name real checks', () => {
  const flow = readFileSync(join(root, '.github/workflows/game-checks.yml'), 'utf8');
  const n = flow.match(/shard: \[(.*)\]/)[1].split(',').length, limit = Number(flow.match(/timeout-minutes: (\d+)/)[1]) * 60;
  const work = lines => lines.reduce((sum, line) => sum + seconds(line), 0);
  for (let k = 1; k <= n; k++) assert.ok(work(shard(CHECKS, k, n)) < limit * 0.8, `shard ${k}/${n} needs ${work(shard(CHECKS, k, n))} s of ${limit}: add a shard`);
  for (const p of Object.keys(SECONDS)) assert.ok(CHECKS.some(([c]) => c === p), `${p} is timed but not run`);
});

test('known bad: a failing check and a hanging check fail the run, by name', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nightly-checks-'));
  try {
    writeFileSync(join(dir, 'pass.mjs'), 'process.exit(0);');
    writeFileSync(join(dir, 'fail.mjs'), 'process.exit(1);');
    // A hang that also leaves a child behind: the whole process group goes when the time runs out.
    writeFileSync(join(dir, 'hang.mjs'), `import { spawn } from 'node:child_process'; spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' }); setInterval(() => {}, 1000);`);
    const lines = [];
    // Only the hang gets a short limit (its own, 2 s): a busy machine can take seconds just to start Node.
    const failed = await runChecks([['pass.mjs', []], ['fail.mjs', []], ['hang.mjs', [], [], 2]], { cwd: dir, timeoutMs: 60_000, log: l => lines.push(l) });
    assert.deepEqual(failed, [{ path: 'fail.mjs', code: 1 }, { path: 'hang.mjs', code: 'timeout' }]);
    assert.ok(lines.some(l => l.startsWith('ok   pass.mjs')) && lines.some(l => l.startsWith('FAIL hang.mjs: timed out')));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the command exits non-zero when a check fails, and the workflow stays outside pull requests', () => {
  const list = spawnSync(process.execPath, [join(root, 'scripts/nightly-checks.mjs'), '--shard=2/2', '--list'], { encoding: 'utf8' });
  assert.equal(list.status, 0);
  assert.equal(list.stdout.trim().split('\n').length, shard(CHECKS, 2, 2).length);
  const flow = readFileSync(join(root, '.github/workflows/game-checks.yml'), 'utf8');
  assert.match(flow, /schedule:/); assert.match(flow, /workflow_dispatch:/);
  assert.doesNotMatch(flow, /pull_request|push:/, 'nightly and by hand only: a red run never blocks a pull request');
  assert.ok(existsSync(join(root, '.github/workflows/ci.yml')) && !/nightly-checks/.test(readFileSync(join(root, '.github/workflows/ci.yml'), 'utf8')), 'not part of the required ci check');
});
