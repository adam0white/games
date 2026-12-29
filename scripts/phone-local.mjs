import { execFileSync } from 'node:child_process';
import { PHONE_SMOKE, phoneChecks } from './lib.mjs';

// Reuse the PR selection for committed work, local edits and new files.
// Named checks and explicit "all" need no Git history.
export function changedPhones(root) {
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  let base;
  try {
    base = git('merge-base', 'HEAD', 'refs/remotes/origin/main').trim();
  } catch (cause) {
    throw new Error('Cannot compare with origin/main. Fetch branch history or name a game, e.g. phone.mjs exile.', { cause });
  }
  const paths = [
    ...git('diff', '--name-only', '--no-renames', '-z', base, '--').split('\0'),
    ...git('ls-files', '--others', '--exclude-standard', '-z').split('\0'),
  ].filter(path => path && !path.endsWith('.md'));
  // Exile also owns a room server and release scripts outside the page.
  if (paths.some(path => /^(?:workers\/exile\/|scripts\/(?:bench-|check-)?exile-.*\.mjs$)/.test(path))) {
    paths.push('experiments/exile/index.html');
  }
  const selected = phoneChecks(paths);
  if (selected) return selected;
  // A test change without a page gives no clue which game is under test.
  const harness = paths.some(path => path.startsWith('experiments/kit/check/') ||
    path === 'experiments/kit/games.json' || path === 'scripts/phone-local.mjs');
  return harness ? [...PHONE_SMOKE].sort().join(',') : '';
}
