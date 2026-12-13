import { existsSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validateGame } from './game.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { validateRegistry, affectedGames, gamesToCheck, phoneCheckNeeded, labAiTestsNeeded, checkResults, phoneChecks, PHONE_SMOKE, manifest, assertFrameworkGraph, scopedHeaders, scopedRedirects, checkRelease, checkMainCI } from './lib.mjs';
const game = { slug: 'rope', source: { repository: 'https://github.com/adam0white/rope', commit: 'a'.repeat(40) }, saveSchema: 'v1' };
const registry = { hfVersion: '4.17.0', games: [game] };
test('interactive cloud suites honor one shared configured lock without a home checkout', () => {
  const fixture = mkdtempSync(join(tmpdir(), 'games-cloud-lock-'));
  const env = { ...process.env, HOME: join(fixture, 'empty-home'), HF_SUITE_LOCK_DIR: join(fixture, 'shared', 'full-suite') };
  delete env.CI; delete env.SUITE_LOCK;
  try {
    for (const slug of ['glance', 'smallworks']) {
      const helper = new URL(`../games/${slug}/scripts/suite-lock.ts`, import.meta.url).href;
      const source = `import { acquireSuiteLock } from ${JSON.stringify(helper)};
import { existsSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const directory = process.env.HF_SUITE_LOCK_DIR;
const release = await acquireSuiteLock({repo:'cloud-control', branch:'control'});
try { assert.equal(JSON.parse(readFileSync(directory+'/owner.json')).pid, process.pid); }
finally { release(); }
assert.equal(existsSync(directory), false);
assert.equal(existsSync(process.env.HOME+'/code'), false);`;
      const result = spawnSync(process.execPath, ['--input-type=module', '-e', source], { env, encoding: 'utf8', timeout: 10000 });
      assert.equal(result.status, 0, `${slug}: ${result.stderr}`);
    }
  } finally { rmSync(fixture, { recursive: true, force: true }); }
});
test('rejects unsafe lineage and catches shared paths', () => {
  assert.throws(() => validateRegistry({ ...registry, games: [{...game, slug:'../bad'}] }));
  assert.deepEqual(affectedGames(registry, ['scripts/lib.mjs']), ['rope']);
  assert.deepEqual(affectedGames(registry, ['workers/wai-daily/src/run.ts']), []);
  assert.deepEqual(affectedGames(registry, ['workers/wai-daily/src/run.ts', 'pnpm-lock.yaml']), ['rope']);
  assert.deepEqual(affectedGames(registry, ['prototypes/lantern/index.html']), []);
  assert.deepEqual(affectedGames(registry, ['experiments/lantern/index.html', 'experiments/lab/x/index.html', 'prototypes/kit/save.js']), []);
  assert.deepEqual(affectedGames(registry, ['experiments.md']), registry.games.map(g => g.slug));
  assert.deepEqual(affectedGames(registry, ['archive/README.md', 'archive/prototypes/long-road/index.html']), []);
  assert.deepEqual(affectedGames(registry, ['docs/triage-2026-11-23.md', 'archive/README.md']), []);
});
test('a pull request checks each game it changes even when it also changes shared code; main checks none', async () => {
  const { registry: real } = await import('./context.mjs');
  const all = real.games.map(g => g.slug), pr = paths => gamesToCheck(real, paths, 'pull_request');
  assert.ok(all.length > 2 && all.includes('rope') && all.includes('glance'));
  assert.deepEqual(pr(['games/rope/src/main.ts']), ['rope']);
  assert.deepEqual(pr(['pnpm-lock.yaml']), [], 'shared only: every game waits for the nightly run');
  assert.deepEqual(pr(['games/rope/package.json', 'pnpm-lock.yaml']), ['rope']);
  assert.deepEqual(pr(['games/glance/src/ui/dawn.ts', 'scripts/lib.mjs']), ['glance']);
  assert.deepEqual(pr(['games/rope/a.ts', 'games/glance/b.ts', 'games.json', '.github/workflows/ci.yml']), all.filter(s => s === 'rope' || s === 'glance'));
  assert.deepEqual(pr(all.map(slug => `games/${slug}/x`)), all);
  for (const event of ['schedule', 'workflow_dispatch']) assert.deepEqual(gamesToCheck(real, ['README.md'], event), all, event);
  assert.deepEqual(gamesToCheck(real, ['games/rope/src/main.ts', 'pnpm-lock.yaml'], 'push'), []);
  // A one-game registry: a shared change is that game's own change.
  assert.deepEqual(gamesToCheck(registry, ['scripts/lib.mjs'], 'pull_request'), ['rope']);
});
test('the phone check runs for experiments, the notes button and what the check imports, not for games', () => {
  for (const path of ['experiments/lantern/index.html', 'experiments/kit/check/phone.mjs', 'prototypes/x/index.html', 'workers/feedback/public/notes/button.js', 'src/worker.mjs', 'scripts/experiments.mjs', '.github/workflows/ci.yml']) assert.equal(phoneCheckNeeded([path]), true, path);
  for (const path of ['games/rope/src/main.ts', 'workers/feedback/src/index.ts', 'workers/feedback/public/other.js', 'archive/README.md', 'docs/x.md', 'scripts/lib.mjs', 'experiments.md', '.github/workflows/deploy.yml', 'src/worker.mjs.bak']) assert.equal(phoneCheckNeeded([path]), false, path);
  // The lab-ai Worker's tests (CI step "lab-ai Worker"): its own code and every page module those tests import or read.
  for (const path of ['workers/lab-ai/src/table.mjs', 'workers/lab-ai/test/table.test.mjs', 'experiments/kit/room.js', 'experiments/lantern/sim.js', 'experiments/sling/proof.mjs', 'experiments/duel/net.js', 'experiments/ant-promotion/sim.js', 'experiments/small/pitch/referee.js', '.github/workflows/ci.yml']) assert.equal(labAiTestsNeeded([path]), true, path);
  for (const path of ['workers/crumbwar/src/index.mjs', 'workers/lab-ai-x/a.mjs', 'experiments/small/pisti/main.js', 'experiments/grapevine/index.html', 'docs/x.md', 'games/rope/src/main.ts', '.github/workflows/deploy.yml']) assert.equal(labAiTestsNeeded([path]), false, path);
  assert.equal(phoneCheckNeeded([]), false);
});
test('a change inside one experiment runs only that experiment\'s phone checks', () => {
  assert.equal(phoneChecks(['experiments/lantern/index.html', 'games/rope/src/main.ts']), 'lantern');
  assert.equal(phoneChecks(['experiments/lab/ant-nest/game.js', 'experiments/lantern/a/b.js', 'experiments/lab/ant-nest/index.html']), 'lab/ant-nest,lantern');
  // A small game is its own check; a file of the home itself is the home's check ('small').
  assert.equal(phoneChecks(['experiments/small/night-sand/main.js', 'experiments/small/pitch/sim.js']), 'small/night-sand,small/pitch');
  assert.equal(phoneChecks(['experiments/small/catalog.js', 'experiments/small/index.html']), 'small');
  assert.equal(phoneChecks(['experiments/intern/index.html', 'experiments/fox-late/main.js', 'experiments/fox/main.js']), 'fox', 'retired paths do not select deleted phone checks');
  assert.equal(phoneChecks(['experiments/all/hub.js', 'experiments/all/previews/sizes.json']), 'experiments', 'the root page folder is never the every-check argument');
  assert.equal(phoneChecks(['experiments/small/thankful/a/b.js', 'experiments/small/marks.js']), 'small,small/thankful');
  // Shared code picks the quick smoke set on a pull request, never every check (that runs nightly).
  for (const path of ['experiments/kit/save.js', 'prototypes/x/index.html', 'workers/feedback/public/notes/button.js', 'src/worker.mjs', 'scripts/experiments.mjs', '.github/workflows/ci.yml']) assert.equal(phoneChecks(['experiments/lantern/index.html', path]), [...PHONE_SMOKE, 'lantern'].sort().join(), path);
  // The check code and the catalogue ride along with the game they register.
  assert.equal(phoneChecks(['experiments/kitchen/index.html', 'experiments/kit/check/phone.mjs', 'experiments/kit/check/pages.mjs', 'experiments/kit/games.json']), 'kitchen');
  assert.equal(phoneChecks(['experiments/kit/check/phone.mjs']), '');
  for (const paths of [[], ['games/rope/src/main.ts'], ['experiments/NOTES.md', 'experiments/lantern/README.md'], ['experiments/lab/index.html']]) assert.equal(phoneChecks(paths), '', paths.join());
});
test('the ci gate requires the phone check exactly when its paths changed', () => {
  const gate = env => spawnSync(process.execPath, ['scripts/aggregate.mjs'], { env: { ...process.env, TOOLS:'success', CHANGES:'success', WORKERS:'success', GAMES:'skipped', BUILD:'success', COUNT:'0', TOTAL:'1', LEFTHAND_REQUIRED:'false', LEFTHAND_BROWSER:'skipped', ...env } }).status;
  assert.equal(gate({ PHONE_REQUIRED:'true', PHONE_CHECK:'success' }), 0);
  assert.equal(gate({ PHONE_REQUIRED:'false', PHONE_CHECK:'skipped' }), 0);
  for (const result of ['failure', 'skipped', 'cancelled']) assert.notEqual(gate({ PHONE_REQUIRED:'true', PHONE_CHECK:result }), 0, result);
  assert.notEqual(gate({ PHONE_REQUIRED:'false', PHONE_CHECK:'failure' }), 0);
  assert.notEqual(gate({ PHONE_CHECK:'success' }), 0, 'a missing requirement fails');
});
test('required CI results cannot be skipped or fail', () => {
  assert.throws(() => checkResults({ tools:'success', changes:'failure', workers:'success', games:'success', build:'success' }, 1));
  assert.throws(() => checkResults({ tools:'success', changes:'success', workers:'success', games:'skipped', build:'success' }, 1));
  assert.doesNotThrow(() => checkResults({ tools:'success', changes:'success', workers:'success', games:'skipped', build:'skipped' }, 0));
  assert.throws(() => checkResults({ tools:'success', changes:'success', workers:'skipped', games:'skipped', build:'skipped' }, 0));
  const actual = spawnSync(process.execPath, ['scripts/aggregate.mjs'], { env: {...process.env, TOOLS:'failure', CHANGES:'success', WORKERS:'success', GAMES:'skipped', BUILD:'skipped', COUNT:'0', TOTAL:'0'} });
  assert.notEqual(actual.status, 0);
});
test('only latest successful push and ci job permit release', () => {
  const sha='b'.repeat(40);
  assert.throws(() => checkMainCI(sha, 'c'.repeat(40), [{head_sha:sha, head_branch:'main', event:'push', status:'completed', conclusion:'success'}], [{name:'ci', conclusion:'success'}]));
  assert.throws(() => checkMainCI(sha, sha, [{head_sha:sha, head_branch:'main', event:'push', status:'completed', conclusion:'success'}], [{name:'ci', status:'completed', conclusion:'skipped'}]));
  assert.throws(() => checkMainCI(sha, sha, [{head_sha:sha, head_branch:'main', event:'pull_request', status:'completed', conclusion:'success'}], [{name:'ci', status:'completed', conclusion:'success'}]));
  assert.throws(() => checkMainCI(sha, sha, [{head_sha:sha, head_branch:'main', event:'push', status:'completed', conclusion:'failure'}], [{name:'ci', status:'completed', conclusion:'success'}]));
  assert.doesNotThrow(() => checkMainCI(sha, sha, [{head_sha:sha, head_branch:'main', event:'push', status:'completed', conclusion:'success'}], [{name:'ci', status:'completed', conclusion:'success'}]));
});
test('rejects HF legacy aliases and transitive different versions', () => {
  assert.throws(() => assertFrameworkGraph([{ name:'@adam0white/human-framework', version:'3.0.0' }], '4.17.0'));
  assert.throws(() => assertFrameworkGraph([{ name:'@adam0white/human-framework-legacy', version:'3.0.0' }], '4.17.0'));
  assert.doesNotThrow(() => assertFrameworkGraph([{ name:'@adam0white/human-framework', version:'4.17.0' }], '4.17.0'));
});
test('headers and redirects are constrained to game prefix', () => {
  assert.match(scopedHeaders('rope', '/sw.js\n  Cache-Control: no-cache\n'), /^\/rope\/sw\.js/m);
  assert.match(scopedRedirects('rope', '/old /new 302\n'), /^\/rope\/old \/rope\/new 302/m);
  assert.throws(() => scopedHeaders('rope', '/../other\n  X: y\n'));
  assert.throws(() => scopedRedirects('rope', '/old https://evil.example 302\n'));
});
test('the root page previews get a short cache under /all/ (build.mjs lifts an experiment\'s _headers)', () => {
  assert.match(scopedHeaders('all', readFileSync('experiments/all/_headers', 'utf8')), /^\/all\/previews\/\*\n  Cache-Control: public, max-age=3600$/m);
  assert.match(readFileSync('scripts/build.mjs', 'utf8'), /headers\.push\(scopedHeaders\(slug, readFileSync\(own/);
});
test('release rejects mismatched lineage, version or redirected response', () => {
  const expected=manifest(registry, game, 'b'.repeat(40), false, '0.5.8', '0.2.0');
  assert.equal(expected.framework, '4.17.0');
  assert.equal(expected.app, '0.2.0');
  assert.throws(() => checkRelease(expected, {...expected, hfVersion:'4.16.3'}, false));
  assert.throws(() => checkRelease(expected, expected, true));
});

test('Godot release metadata preserves its runtime version and refuses a different HF engine', () => {
  const metadata = { app: 'lefthand', engine: '4.17.0', godot: '4.7.2' };
  const release = manifest(registry, game, 'b'.repeat(40), false, '0.5.17', '0.1.0', metadata);
  assert.equal(release.app, 'lefthand');
  assert.equal(release.godot, '4.7.2');
  assert.equal(release.engine, registry.hfVersion);
  assert.deepEqual(release.source, game.source);
  assert.throws(() => manifest(registry, game, 'b'.repeat(40), false, '0.5.17', '0.1.0', { ...metadata, engine: '4.16.3' }), /engine/i);
  assert.throws(() => manifest(registry, game, 'b'.repeat(40), false, '0.5.17', '0.1.0', { ...metadata, godot: 'latest' }), /metadata/i);
  assert.throws(() => manifest(registry, game, 'b'.repeat(40), false, '0.5.17', '0.1.0', { ...metadata, commit: 'c'.repeat(40) }), /metadata/i);
});

test('scoped headers preserve Cloudflare removal directives', () => {
  assert.match(scopedHeaders('rope', '/assets/*\n  ! Cache-Control\n  Cache-Control: immutable\n'), /\/rope\/assets\/\*\n  ! Cache-Control/);
  assert.throws(() => scopedHeaders('rope', '/assets/*\n  ! Cache-Control injected\n'));
});

test('recorded viewers explicitly omit a Lab client without weakening game manifests', () => {
  const viewer = { ...game, slug: 'island', kind: 'recorded-viewer' };
  const viewers = { ...registry, games: [viewer] };
  assert.equal(manifest(viewers, viewer, 'b'.repeat(40), false, null, '0.1.0').labVersion, null);
  assert.throws(() => manifest(registry, game, 'b'.repeat(40), false, null, '0.1.0'));
  assert.throws(() => manifest(viewers, viewer, 'b'.repeat(40), false, '0.5.17', '0.1.0'));
  assert.throws(() => validateRegistry({ ...registry, games: [{ ...game, kind: 'unknown' }] }));
});

test('a recorded viewer still requires the exact npm HF game engine and forbids aliases', () => {
  const cwd = process.cwd(), root = mkdtempSync(join(tmpdir(), 'viewer-graph-'));
  const viewer = { ...game, slug: 'island', kind: 'recorded-viewer' };
  const viewers = { ...registry, games: [viewer] };
  const deps = { '@adam0white/human-framework': '4.17.0' };
  mkdirSync(join(root, 'games/island/node_modules/@adam0white/human-framework'), { recursive: true });
  writeFileSync(join(root, 'games/island/node_modules/@adam0white/human-framework/package.json'), JSON.stringify({ name: '@adam0white/human-framework', version: '4.17.0' }));
  const pkg = () => writeFileSync(join(root, 'games/island/package.json'), JSON.stringify({ dependencies: deps }));
  try {
    process.chdir(root); pkg();
    assert.equal(validateGame(viewer, viewers), null);
    assert.throws(() => validateGame({ ...viewer, kind: 'game' }, viewers));
    deps.hfLegacy = 'npm:@adam0white/human-framework@2.9.0'; pkg();
    assert.throws(() => validateGame(viewer, viewers), /alias/i);
    delete deps.hfLegacy; deps['@adam0white/human-framework'] = '3.0.0'; pkg();
    assert.throws(() => validateGame(viewer, viewers), /pin/i);
    deps['@adam0white/human-framework'] = '4.17.0'; deps['@adam0white/lab-client'] = '0.5.17'; pkg();
    assert.throws(() => validateGame(viewer, viewers), /unused Lab/i);
    delete deps['@adam0white/lab-client']; deps.alias = 'npm:@adam0white/lab-client@0.5.17'; pkg();
    assert.throws(() => validateGame(viewer, viewers), /unused Lab/i);
  } finally { process.chdir(cwd); rmSync(root, { recursive: true, force: true }); }
});

test('Neighbours cannot stamp a different nested runtime SDK as the outer game version', () => {
  const cwd = process.cwd(), fixture = mkdtempSync(join(tmpdir(), 'neighbours-runtime-pins-'));
  const script = join(cwd, 'games/neighbours/scripts/copy-dist.mjs');
  const dependencies = { '@adam0white/human-framework': '4.17.0', '@adam0white/lab-client': 'client18', '@adam0white/lab-kit': 'kit35' };
  const write = (path, value) => writeFileSync(join(fixture, path), JSON.stringify(value));
  try {
    mkdirSync(join(fixture, 'neighbours/dist'), { recursive: true });
    mkdirSync(join(fixture, 'dist'));
    write('dist/previous.json', { retain: true });
    write('neighbours/dist/current.json', { built: true });
    write('package.json', { dependencies });
    write('neighbours/package.json', { dependencies: { ...dependencies, '@adam0white/lab-client': 'client17' } });
    const refused = spawnSync(process.execPath, [script], { cwd: fixture, encoding: 'utf8' });
    assert.notEqual(refused.status, 0, 'A stale nested client must refuse before copying');
    assert.match(refused.stderr, /nested runtime pin mismatch.*lab-client/i);
    assert.deepEqual(JSON.parse(readFileSync(join(fixture, 'dist/previous.json'), 'utf8')), { retain: true });
    write('neighbours/package.json', { dependencies });
    const accepted = spawnSync(process.execPath, [script], { cwd: fixture, encoding: 'utf8' });
    assert.equal(accepted.status, 0, accepted.stderr);
  } finally { rmSync(fixture, { recursive: true, force: true }); }
});

test('manual deploy selects main and keeps the exact-main CI preflight', () => {
  const workflow = readFileSync('.github/workflows/deploy.yml', 'utf8');
  assert.match(workflow, /\n  workflow_dispatch:/);
  assert.match(workflow, /github\.event_name == 'workflow_dispatch' && github\.ref == 'refs\/heads\/main'/);
  assert.match(workflow, /ref: \$\{\{ github\.event\.workflow_run\.head_sha \|\| github\.sha \}\}/);
  const deploy = readFileSync('scripts/deploy.mjs', 'utf8');
  assert.match(deploy, /checkLatestMainCI\(commit, run\)/);
});
test('CI runs every standalone Worker\'s tests', () => {
  const ci = readFileSync('.github/workflows/ci.yml', 'utf8');
  const missing = readdirSync('workers').filter(name => existsSync(`workers/${name}/test`))
    .filter(name => !ci.includes(`node --test workers/${name}/test/`) && !(existsSync(`workers/${name}/package.json`) && ci.includes(`pnpm --filter ${JSON.parse(readFileSync(`workers/${name}/package.json`, 'utf8')).name} run check`)));
  assert.deepEqual(missing, [], 'add these Workers\' tests to the Standalone Workers step of .github/workflows/ci.yml');
});
