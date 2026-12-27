/**
 * Release workflow for the lab (adam0white/games, folder lab/; moved from human-framework on 2026-12-15):
 * require HEAD to equal fetched origin/main, regardless of local branch, and a successful `lab-ci` check belonging to
 * the Lab workflow's run on main for that SHA (for the newest commit that touched lab/; a push run or a workflow_dispatch run). Wait up to 30 minutes for pending CI;
 * fail closed on missing/failed/unavailable CI except for a local --dry-run --full-check rehearsal.
 * Build and deploy only from a fresh detached temporary worktree of that exact SHA,
 * installed with pnpm install --frozen-lockfile; always remove it afterwards. Local checkout edits are excluded.
 * --dry-run uses the same guards, install, build and cleanup; --trust-ci is a legacy alias.
 * Stamp release.json with that SHA and verify the live manifest after a real upload.
 * Upload path (owner, 2026-11-13): Vite bundles the lab Worker and copies the stamped site into
 * .cloudflare/output, then `cf deploy --prebuilt` uploads exactly that. After a cf upload the live response must
 * also carry the `_headers` policy. --wrangler is the one-command rollback: it uploads with `wrangler deploy`
 * from wrangler.jsonc, which stays until cf has run clean (HANDOFF.md).
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const run = (cmd: string, args: string[], quiet = false, timeout?: number, cwd = root): string =>
  execFileSync(cmd, args, {
    cwd,
    encoding: 'utf8',
    stdio: quiet ? ['ignore', 'pipe', 'inherit'] : 'inherit',
    timeout,
  }) ?? '';
const git = (...args: string[]) => run('git', args, true).trim();

const pinned = readFileSync(join(root, '.node-version'), 'utf8').trim();
if (process.versions.node !== pinned)
  throw new Error(`Delivery needs Node ${pinned}, got ${process.versions.node}`);
const dryRun = process.argv.includes('--dry-run');
const fullCheck = process.argv.includes('--full-check');
const legacyWrangler = process.argv.includes('--wrangler');
const commit = git('rev-parse', 'HEAD');
git('fetch', 'origin', 'main');
const pushed = git('rev-parse', 'origin/main');
if (commit !== pushed) throw new Error(`HEAD ${commit} is not origin/main ${pushed}: push it first`);
// The Lab workflow runs only for commits that touch lab/ or its workflow file. The newest such commit has the same
// lab/ tree as HEAD, so its run is the evidence for HEAD; the build below still uses HEAD. --first-parent keeps the
// answer on main: without it git can name a pull request's own commit, which has no run on main.
const checked =
  git('log', '-1', '--first-parent', '--format=%H', commit, '--', '.', ':/.github/workflows/lab.yml') ||
  commit;

type WorkflowRun = {
  id: number;
  name: string;
  head_sha: string;
  head_branch: string;
  event: string;
  status: string;
  conclusion: string | null;
  check_suite_id: number;
};
type Check = {
  id: number;
  name: string;
  head_sha: string;
  status: string;
  conclusion: string | null;
  html_url: string;
  check_suite?: { id: number };
};
const apiPages = (endpoint: string): Record<string, unknown>[] => {
  const pages: unknown = JSON.parse(run('gh', ['api', '--paginate', '--slurp', endpoint], true, 30_000));
  if (!Array.isArray(pages) || pages.some((page) => !page || typeof page !== 'object'))
    throw new Error('Unexpected GitHub API response');
  return pages;
};
const pending = new Set(['queued', 'in_progress', 'waiting', 'requested', 'pending']);
let trustedCiUrl: string | undefined;
try {
  const deadline = Date.now() + 30 * 60_000;
  while (!trustedCiUrl) {
    const runs = apiPages(`repos/adam0white/games/actions/runs?head_sha=${checked}&per_page=100`).flatMap(
      (page) => {
        if (!Array.isArray(page.workflow_runs)) throw new Error('Unexpected workflow-runs page');
        return page.workflow_runs as WorkflowRun[];
      },
    );
    const workflow = runs
      .filter(
        (run) =>
          run.name === 'Lab' &&
          run.head_sha === checked &&
          run.head_branch === 'main' &&
          (run.event === 'push' || run.event === 'workflow_dispatch'),
      )
      .sort((a, b) => b.id - a.id)[0];
    if (!workflow)
      throw new Error(
        `Missing Lab workflow run on main for ${checked}. Start one: gh workflow run lab.yml --ref main`,
      );
    if (workflow.status === 'completed' && workflow.conclusion !== 'success')
      throw new Error(`CI workflow for ${commit} finished with ${workflow.conclusion ?? 'no conclusion'}`);
    const checks = apiPages(
      `repos/adam0white/games/commits/${checked}/check-runs?filter=all&per_page=100`,
    ).flatMap((page) => {
      if (!Array.isArray(page.check_runs)) throw new Error('Unexpected check-runs page');
      return page.check_runs as Check[];
    });
    const latestCi = checks
      .filter(
        (check) =>
          check.name === 'lab-ci' &&
          check.head_sha === checked &&
          typeof workflow.check_suite_id === 'number' &&
          check.check_suite?.id === workflow.check_suite_id,
      )
      .sort((a, b) => b.id - a.id)[0];
    if (latestCi?.status === 'completed' && latestCi.conclusion !== 'success')
      throw new Error(`CI for ${commit} finished with ${latestCi.conclusion ?? 'no conclusion'}`);
    if (workflow.status === 'completed' && latestCi?.status === 'completed') {
      if (typeof latestCi.html_url !== 'string' || !latestCi.html_url)
        throw new Error('CI check is missing its URL');
      trustedCiUrl = latestCi.html_url;
      break;
    }
    if (!pending.has(workflow.status) && !pending.has(latestCi?.status ?? ''))
      throw new Error(`Missing or invalid ci check for CI workflow on ${commit}`);
    console.log(`Waiting for CI for ${commit}: ${latestCi?.status ?? workflow.status}`);
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new Error(`Timed out after 30 minutes waiting for CI for ${commit}`);
    await new Promise((resolve) => setTimeout(resolve, Math.min(15_000, remaining)));
  }
} catch (error) {
  if (!dryRun || !fullCheck) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Cannot deploy without successful CI: ${reason}. Only --dry-run --full-check permits a local rehearsal.`,
      {
        cause: error,
      },
    );
  }
  console.warn('Could not trust CI; --full-check enabled local checks.', error);
}
if (trustedCiUrl) console.log(`Trusting successful CI: ${trustedCiUrl}`);

const temporary = mkdtempSync(join(tmpdir(), 'hf-deploy-'));
// The worktree is the whole games repository; the lab is its lab/ folder, a pnpm workspace of its own.
const tree = join(temporary, 'source');
const checkout = join(tree, 'lab');
let added = false;
try {
  git('worktree', 'add', '--detach', tree, commit);
  added = true;
  const isolated = (cmd: string, args: string[]) => run(cmd, args, false, undefined, checkout);
  isolated('pnpm', ['install', '--frozen-lockfile']);
  if (!trustedCiUrl) isolated('npm', ['run', 'check']);
  isolated('npm', ['run', 'build']);
  const pkg = (path: string) => JSON.parse(readFileSync(join(checkout, path), 'utf8')) as { version: string };
  // Execute the resolver from the detached checkout too: local helper edits must not stamp a release.
  const framework = JSON.parse(
    run(
      process.execPath,
      [
        '--input-type=module',
        '--eval',
        "import { resolveSiteFramework } from './apps/site/hf-resolution.ts'; process.stdout.write(JSON.stringify(resolveSiteFramework('./apps/site')))",
      ],
      true,
      30_000,
      checkout,
    ),
  ) as { framework: string; frameworkLibrary: string };
  const release = {
    app: pkg('package.json').version,
    framework: framework.framework,
    frameworkLibrary: framework.frameworkLibrary,
    commit,
    dirty: false,
  };
  writeFileSync(join(checkout, 'apps/site/dist/release.json'), `${JSON.stringify(release, null, 2)}\n`);
  // The lab Worker answers human.adamwhite.work/lab/* by route; the bare address belongs to the framework's home
  // page (owner, 2026-12-15), so the live check reads the copy under /lab/.
  writeFileSync(join(checkout, 'apps/site/dist/lab/release.json'), `${JSON.stringify(release, null, 2)}\n`);
  console.log('release', release);
  const dry = dryRun ? ['--dry-run'] : [];
  if (legacyWrangler) isolated('npx', ['wrangler', 'deploy', ...dry]);
  else {
    isolated('pnpm', ['exec', 'vite', 'build']);
    isolated('pnpm', ['exec', 'cf', 'deploy', '--prebuilt', '--mode', 'production', ...dry]);
  }
  if (!dryRun) {
    // The edge can serve the previous release for a few seconds after upload.
    let live = '';
    let frameOptions: string | null = null;
    for (let attempt = 0; attempt < 10 && live !== commit; attempt++) {
      if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 3000));
      try {
        const response = await fetch('https://human.adamwhite.work/lab/release.json', {
          cache: 'no-store',
          signal: AbortSignal.timeout(8_000),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const manifest: unknown = await response.json();
        if (
          !manifest ||
          typeof manifest !== 'object' ||
          !('commit' in manifest) ||
          typeof manifest.commit !== 'string'
        )
          throw new Error('Missing release commit');
        live = manifest.commit;
        frameOptions = response.headers.get('x-frame-options');
      } catch (error) {
        console.warn('Release verification attempt failed', attempt + 1, error);
      }
    }
    if (live !== commit) throw new Error(`Live commit ${live} != ${commit}`);
    // apps/site/public/_headers sets this on every path. Its absence means the upload dropped the header rules.
    if (frameOptions !== 'DENY')
      throw new Error(
        `Live site lost its _headers policy (X-Frame-Options: ${frameOptions}). Roll back: npm run deploy -- --wrangler`,
      );
    console.log('Verified live release at', commit);
  }
} finally {
  try {
    if (added) git('worktree', 'remove', '--force', tree);
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}
