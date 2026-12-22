// The watcher's clone cleanup and result bookkeeping (watch/clones.sh), run in bash against a local bare
// remote. No network, no model, no notes service.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

const LIB = new URL('../watch/clones.sh', import.meta.url).pathname;

test('the pinned prompt requires a tracked proposal before a deferred note can be handled', () => {
  const prompt = readFileSync(new URL('../watch/handle-notes.md', import.meta.url), 'utf8');
  const proposal = prompt.slice(prompt.indexOf('**Something larger'), prompt.indexOf('**An answer'));
  assert.match(proposal, /Left as a proposal/);
  assert.match(proposal, /existing open bead/);
  assert.match(proposal, /same anchor/);
  assert.match(proposal, /bd dolt push/);
  assert.match(proposal, /leave the note open/);
  assert.match(proposal, /DEFER <path>\/NOTES\.md#<anchor> lab-<id>/);
});
const root = mkdtempSync(join(tmpdir(), 'feedback-watch-'));
after(() => rmSync(root, { recursive: true, force: true }));
const env = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 'test',
  GIT_AUTHOR_EMAIL: 'test@example.invalid',
  GIT_COMMITTER_NAME: 'test',
  GIT_COMMITTER_EMAIL: 'test@example.invalid',
};
const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], { env, stdio: 'pipe' }).toString();
const bash = (state, script) => {
  const out = spawnSync('bash', ['-c', `STATE="$1"; log() { echo "$*" >> "$STATE/watch.log"; }; tell() { echo "$1" >> "$STATE/told"; }; . "$2"; ${script}`, 'test', state, LIB], { env, encoding: 'utf8' });
  assert.equal(out.status, 0, out.stderr);
  return out.stdout;
};

function setup(name) {
  const dir = join(root, name);
  const remote = join(dir, 'remote.git');
  const state = join(dir, 'Application Support');
  mkdirSync(join(state, 'work'), { recursive: true });
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote], { env });
  const seed = join(dir, 'seed');
  execFileSync('git', ['clone', '-q', remote, seed], { env, stdio: 'pipe' });
  git(seed, 'checkout', '-q', '-b', 'main');
  writeFileSync(join(seed, 'a.txt'), 'one\n');
  git(seed, 'add', 'a.txt');
  git(seed, 'commit', '-q', '-m', 'one');
  git(seed, 'push', '-q', 'origin', 'main');
  const clone = (run) => {
    const path = join(state, 'work', run);
    execFileSync('git', ['clone', '-q', remote, path], { env, stdio: 'pipe' });
    return path;
  };
  return { dir, remote, state, clone };
}
const age = (path) => {
  const old = new Date(Date.now() - 4 * 86_400_000);
  utimesSync(path, old, old);
};

test('the age sweep removes only a fully published clean clone', () => {
  const { dir, state, clone } = setup('sweep');
  const runs = {};
  runs.clean = clone('games-1');
  runs.dirty = clone('games-2');
  writeFileSync(join(runs.dirty, 'a.txt'), 'changed\n');
  runs.untracked = clone('games-3');
  writeFileSync(join(runs.untracked, 'new.txt'), 'new\n');
  runs.stash = clone('games-4');
  writeFileSync(join(runs.stash, 'a.txt'), 'stashed\n');
  git(runs.stash, 'stash', '-q');
  runs.unpushed = clone('games-5');
  writeFileSync(join(runs.unpushed, 'a.txt'), 'two\n');
  git(runs.unpushed, 'commit', '-qam', 'two');
  runs.detached = clone('games-6');
  git(runs.detached, 'checkout', '-q', '--detach');
  writeFileSync(join(runs.detached, 'a.txt'), 'three\n');
  git(runs.detached, 'commit', '-qam', 'three');
  runs.worktree = clone('games-7');
  git(runs.worktree, 'worktree', 'add', '-q', join(dir, 'linked'), '-b', 'side');
  runs.offline = clone('games-8');
  git(runs.offline, 'remote', 'set-url', 'origin', join(dir, 'missing.git'));
  runs.notClone = join(state, 'work', 'games-9');
  mkdirSync(runs.notClone);
  writeFileSync(join(runs.notClone, 'keep.txt'), 'x\n');
  runs.other = join(state, 'work', 'someone-elses');
  mkdirSync(runs.other);
  runs.young = clone('games-10');
  for (const [name, path] of Object.entries(runs)) if (name !== 'young') age(path);

  bash(state, 'sweep_work');

  const gone = Object.entries(runs).filter(([, path]) => !existsSync(path)).map(([name]) => name);
  assert.deepEqual(gone, ['clean']);
  assert.match(readFileSync(join(state, 'told'), 'utf8'), /kept-games-5/);
});

test('a clean clone is kept when any git inspection fails', () => {
  const { dir, state, clone } = setup('broken');
  const real = execFileSync('bash', ['-c', 'command -v git'], { env }).toString().trim();
  const shims = join(dir, 'shims');
  mkdirSync(shims);
  for (const verb of ['status', 'stash', 'log', 'worktree']) {
    const run = clone(`games-${verb}`);
    // A git that fails only for this one inspection, with no output, as a broken repository would.
    writeFileSync(join(shims, 'git'), `#!/bin/bash\nfor a in "$@"; do [ "$a" = ${verb} ] && exit 1; done\nexec "${real}" "$@"\n`, { mode: 0o755 });
    bash(state, `PATH="${shims}:$PATH" finish_clone "$STATE/work/games-${verb}"`);
    assert.ok(existsSync(run), `deleted although git ${verb} failed`);
  }
  const clean = clone('games-clean');
  bash(state, 'finish_clone "$STATE/work/games-clean"');
  assert.ok(!existsSync(clean));
});

test('a successful batch marks only the notes it handled; the rest count as a try', () => {
  const { state } = setup('settle');
  bash(state, 'settle_run " 12 13 14" "RESULT ok: handled 12, 14; merged 7; left open 13"');
  assert.equal(readFileSync(join(state, 'fired'), 'utf8'), '12\n14\n');
  assert.equal(readFileSync(join(state, 'failed'), 'utf8'), '13\n');
  // A failed or unreadable result counts every note as a try; none is silenced.
  bash(state, 'settle_run " 15 16" "RESULT failed: push rejected"; settle_run " 17" "RESULT ok: done"; settle_run " 18" "RESULT ok: handled none; merged none; left open 18"');
  assert.equal(readFileSync(join(state, 'fired'), 'utf8'), '12\n14\n');
  assert.equal(readFileSync(join(state, 'failed'), 'utf8'), '13\n15\n16\n17\n18\n');
});

// Review 2026-12-07: check.sh retried a note that always fails every five minutes, without end. It runs here with
// its own state folder, a fake node and a fake notifier, so it never touches the live watcher or shows a notification.
test('a stuck note is retried at most five times, then shown to a person once', () => {
  const dir = join(root, 'retry-cap');
  const state = join(dir, 'state');
  mkdirSync(state, { recursive: true });
  const calls = join(dir, 'calls.log');
  const fakeNode = join(dir, 'node');
  writeFileSync(fakeNode, `#!/bin/bash\necho "$2 $3" >> "${calls}"\n[ "$2" = count ] && echo "open=1 ids=none stuck=7,9"\nexit 0\n`, { mode: 0o755 });
  const notified = join(dir, 'notified.log');
  const fakeNotify = join(dir, 'notify');
  writeFileSync(fakeNotify, `#!/bin/bash\necho "$2" >> "${notified}"\n`, { mode: 0o755 });
  const check = new URL('../watch/check.sh', import.meta.url).pathname;
  for (let tick = 0; tick < 8; tick++) {
    const out = spawnSync('bash', [check], { env: { ...env, GAMES_FEEDBACK_STATE: state, GAMES_FEEDBACK_NODE: fakeNode, GAMES_FEEDBACK_OSASCRIPT: fakeNotify, GAMES_FEEDBACK_DRY_RUN: '1' }, encoding: 'utf8' });
    assert.equal(out.status, 0, out.stderr);
  }
  const lines = readFileSync(calls, 'utf8').trim().split('\n');
  assert.equal(lines.filter(l => l.startsWith('count')).length, 8);
  assert.deepEqual(lines.filter(l => l.startsWith('retry')), Array(5).fill('retry 7,9'));
  assert.equal(readFileSync(notified, 'utf8').trim().split('\n').length, 2, 'one notification per given-up note');
});
