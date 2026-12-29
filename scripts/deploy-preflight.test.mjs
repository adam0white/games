import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkLatestMainCI } from './deploy-preflight.mjs';

test('each preflight re-reads main, latest push run and its jobs', () => {
  const sha = 'a'.repeat(40);
  let conclusion = 'success';
  const calls = [];
  const run = (command, args) => {
    calls.push([command, ...args]);
    if (command === 'git') return `${sha}\trefs/heads/main`;
    if (args.at(-1).includes('/jobs?')) return JSON.stringify([{ jobs: [{ name: 'ci', status: 'completed', conclusion: 'success' }] }]);
    return JSON.stringify({ workflow_runs: [{ id: 42, head_sha: sha, head_branch: 'main', event: 'push', status: 'completed', conclusion }] });
  };
  checkLatestMainCI(sha, run);
  conclusion = 'failure';
  assert.throws(() => checkLatestMainCI(sha, run), /CI is not green/);
  assert.equal(calls.filter(([command]) => command === 'git').length, 2);
  assert.equal(calls.filter(call => call.at(-1).includes('/jobs?')).length, 2);
});

test('a green commit that main has moved past still deploys; one that main does not contain does not', () => {
  const sha = 'a'.repeat(40), head = 'b'.repeat(40);
  const preflight = status => checkLatestMainCI(sha, (command, args) => {
    if (command === 'git') return `${head}\trefs/heads/main`;
    if (args.at(-1).includes('/compare/')) { assert.equal(args.at(-1), `repos/{owner}/{repo}/compare/${sha}...${head}`); assert.deepEqual(args.slice(0, -1), ['api', '--jq', '.status'], 'the whole answer can pass the 1 MiB that execFileSync keeps'); return status; }
    if (args.at(-1).includes('/jobs?')) return JSON.stringify([{ jobs: [{ name: 'ci', status: 'completed', conclusion: 'success' }] }]);
    return JSON.stringify({ workflow_runs: [{ id: 42, head_sha: sha, head_branch: 'main', event: 'push', status: 'completed', conclusion: 'success' }] });
  });
  preflight('ahead');
  for (const status of ['diverged', 'behind', 'identical']) assert.throws(() => preflight(status), /CI is not green/, status);
});

test('deployment checks latest CI again after redirects immediately before upload', () => {
  const source = readFileSync('scripts/deploy.mjs', 'utf8');
  assert.match(source, /checkLatestMainCI\(commit, run\);[\s\S]*check-redirects\.mjs[\s\S]*retainDeployBundle\([\s\S]*checkLatestMainCI\(commit, run\);\n\s*\/\/[^\n]*\n\s*if \(bundle\) verifyDeployBundle\(\{ dist: uploaded[^\n]*\n\s*\/\/[^\n]*\n\s*if \(process\.env\.GAMES_DEPLOYER === 'wrangler'\) run\('pnpm', \['exec', 'wrangler', 'deploy'\][^\n]*\n\s*else run\('pnpm', \['exec', 'cf', 'deploy', '--prebuilt', '--mode', 'production'\]/);
});

test('the Wrangler rollback config matches the cf config', async () => {
  const legacy = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'));
  const settings = await import('../worker-settings.mjs');
  assert.equal(legacy.name, settings.name);
  assert.equal(legacy.compatibility_date, settings.compatibilityDate);
  assert.deepEqual(legacy.routes.filter(route => route.custom_domain).map(route => route.pattern), settings.domains);
  assert.deepEqual(legacy.routes.filter(route => !route.custom_domain).map(route => [route.pattern, route.zone_name]), [...settings.legacyRoutes, ...settings.archivedRoutes].map(pattern => [pattern, settings.zone]));
  assert.deepEqual(settings.archivedRoutes, settings.archivedHosts.map(host => `${host}/*`));
  assert.deepEqual([legacy.assets.run_worker_first, legacy.assets.not_found_handling], [settings.assets.runWorkerFirst, settings.assets.notFoundHandling]);
  // cloudflare.config.ts must take these values from worker-settings.mjs, not restate them.
  const config = readFileSync('cloudflare.config.ts', 'utf8');
  assert.match(config, /import \{ archivedRoutes, assets, compatibilityDate, domains, legacyRoutes, name, observability, visitLimit, visitsDataset, zone \} from "\.\/worker-settings\.mjs";/);
  assert.deepEqual(legacy.analytics_engine_datasets, [{ binding: 'VISITS', dataset: settings.visitsDataset }]);
  assert.match(config, /VISITS: bindings\.analyticsEngineDataset\(\{ name: visitsDataset \}\),/);
  assert.deepEqual(legacy.ratelimits, [{ name: 'VISIT_LIMIT', namespace_id: settings.visitLimit.namespace, simple: settings.visitLimit.simple }]);
  assert.match(config, /VISIT_LIMIT: bindings\.rateLimit\(visitLimit\),/);
  assert.match(config, new RegExp(`previewUrls: ${legacy.preview_urls},`));
  assert.match(config, new RegExp(`workersDev: ${legacy.workers_dev},`));
  assert.match(config, /triggers: \[\.\.\.legacyRoutes, \.\.\.archivedRoutes\]\.map\(\(pattern\) => triggers\.fetch\(\{ pattern, zone \}\)\),/);
});
