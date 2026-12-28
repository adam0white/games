import { assertSourceHistory } from './history.mjs';
import { roomBundle } from './room-bundle.mjs';
import { exileBundle, exileAsset } from './exile-bundle.mjs';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { relative } from 'node:path';
import { registry, run, head, clean } from './context.mjs';
import { manifest, packageReleaseMetadata, scopedHeaders, scopedRedirects, secondHostHeaders } from './lib.mjs';
import { validateGame } from './game.mjs';
import { isProbe } from '../src/probe.mjs';
import { planExperiments } from './experiments.mjs';
import { addFresh } from './fresh.mjs';
if (!registry.games.length) throw new Error('Cannot build an empty game registry');
const commit = head();
if (!clean()) throw new Error('Build requires a clean checkout');
// Cloudflare's own Git build of main clones without history, and the redirect preflight below needs all of it.
// That build failed on every merge and showed a red check; GitHub Actions and local checkouts are never shallow.
if (run('git', ['rev-parse', '--is-shallow-repository']) === 'true') run('git', ['fetch', '--unshallow', 'origin'], { stdio: 'inherit' });
// The redirect preflight compares this checkout with the live release, which must be one of its ancestors. A
// branch that Cloudflare builds for a preview is behind live as soon as main deploys again, so every preview
// build failed there. A preview deploys nothing to production; scripts/deploy.mjs runs the preflight itself.
// A pull request's check has the same race: main merges and deploys while the check runs, the live release is then
// newer than the checked merge commit, and the check failed with "live release commit is not a clean known ancestor"
// (seen on games PR 593 three times running, 2026-12-01). main's own CI and scripts/deploy.mjs still run it.
const preview = (process.env.WORKERS_CI === '1' && process.env.WORKERS_CI_BRANCH !== 'main') || process.env.GITHUB_EVENT_NAME === 'pull_request';
if (preview) console.log('Preview or pull request build: redirect preflight skipped');
else run('node', ['scripts/check-redirects.mjs'], { stdio: 'inherit' });
// Checked before the long game builds, so a slug collision fails at once.
const experiments = planExperiments('.', registry);
rmSync('dist', { recursive: true, force: true });
const headers = [], redirects = [];
// A game or experiment keeps its service worker under its own path. The one exception is the site's own worker
// (bead lab-wece): experiments/kit/sw.js, which src/worker.mjs serves at /sw.js, registered only by kit/offline.js.
const SITE_WORKER = ['experiments/kit/sw.js', 'experiments/kit/offline.js'];
function rejectRootWorker(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = `${dir}/${entry.name}`;
    if (entry.isDirectory()) rejectRootWorker(file);
    else if (!SITE_WORKER.includes(file) && /\.(?:js|html)$/.test(file) && /["'`]\/sw\.js(?:["'`?])/.test(readFileSync(file, 'utf8'))) throw new Error(`${file}: root service worker reference`);
  }
}
for (const game of registry.games) {
  assertSourceHistory(game, run);
  const path = `games/${game.slug}`;
  const labVersion = validateGame(game, registry);
  rmSync(`${path}/dist`, { recursive: true, force: true });
  run('pnpm', ['--filter', `./${path}`, 'run', 'build'], { stdio: 'inherit' });
  rejectRootWorker(`${path}/dist`);
  const target = `dist/${game.slug}`;
  mkdirSync(target, { recursive: true });
  cpSync(`${path}/dist`, target, { recursive: true });
  for (const [file, list, scope] of [['_headers', headers, scopedHeaders], ['_redirects', redirects, scopedRedirects]]) {
    const source = `${target}/${file}`;
    if (existsSync(source)) { list.push(scope(game.slug, readFileSync(source, 'utf8'))); rmSync(source); }
  }
  const pkg = JSON.parse(readFileSync(`${path}/package.json`, 'utf8'));
  const metadata = packageReleaseMetadata(pkg, file => JSON.parse(readFileSync(`${path}/${file}`, 'utf8')));
  if (metadata) {
    const built = JSON.parse(readFileSync(`${target}/release.json`, 'utf8'));
    for (const [key, value] of Object.entries(metadata)) if (built[key] !== value) throw new Error(`${game.slug}: built release metadata mismatch: ${key}`);
    const expectedHF = game.hf === false ? undefined : registry.hfVersion;
    if (built.commit !== commit || built.dirty !== false || built.framework !== expectedHF || (metadata.concordiaUpstream !== undefined && built.hf !== expectedHF) || (metadata.engine !== undefined && built.engine !== expectedHF)) throw new Error(`${game.slug}: built release identity mismatch`);
  }
  writeFileSync(`${target}/release.json`, JSON.stringify(manifest(registry, game, commit, false, labVersion, pkg.version, metadata)) + '\n');
}
// Experiment lane: static directories served at /<slug>/. No registry entry, HF pin or release manifest.
for (const { slug, from } of experiments) {
  rejectRootWorker(from);
  // An experiment's own _headers file applies under its address, as a game's does; it is not served as a file.
  const own = `${from}/_headers`;
  if (existsSync(own)) headers.push(scopedHeaders(slug, readFileSync(own, 'utf8')));
  // Dotfiles (.gitignore) are for the repository, not for players. So are working notes (NOTES.md, HANDOFF.md) and
  // test programs: check.mjs and *-check.mjs, *.test.mjs, and test/, walks/ and check/ folders. They stay in the checkout, unpublished.
  const authoring = /(?:^|\/)(?:NOTES\.md|HANDOFF\.md|(?:[^/]+-)?check\.mjs|[^/]+\.test\.m?js|test|walks|check)$/;
  cpSync(from, `dist/${slug}`, { recursive: true, filter(source) {
    const path = relative(from, source).replaceAll('\\', '/');
    return source !== own && !/[/\\]\.[^/\\]+$/.test(source) && !authoring.test(path)
      && (slug !== 'exile' || exileAsset(path));
  } });
  if (slug === 'exile') {
    const { code, modules } = await exileBundle();
    writeFileSync('dist/exile/frontier/main.js', code);
    const solo = await exileBundle('.', 'solo');
    writeFileSync('dist/exile/hf/solo.js', solo.code);
    console.log(`Exile: ${modules.length} view modules, ${solo.modules.length} household modules, ${Buffer.byteLength(code)} + ${Buffer.byteLength(solo.code)} bytes`);
  }
  // A page that met two releases at once reloads itself, once (experiments/kit/fresh.js).
  for (const entry of readdirSync(`dist/${slug}`, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.html')) continue;
    const file = `${entry.parentPath}/${entry.name}`, html = readFileSync(file, 'utf8'), fresh = addFresh(html, commit);
    if (fresh !== html) writeFileSync(file, fresh);
  }
}
// Which build a page is (bead lab-g0cc: playtests could not tell). /kit/build.json names the commit and its date; both come
// from git, so the same commit always builds the same file.
if (existsSync('dist/kit')) writeFileSync('dist/kit/build.json', JSON.stringify({ commit: commit.slice(0, 8), committed: run('git', ['show', '-s', '--format=%cI', commit]) }) + '\n');
// The live server's own rooms as a browser file, for the two-player test page /kit/two-up/ (docs/agent-play.md).
if (existsSync('dist/kit/two-up')) writeFileSync('dist/kit/two-up/rooms.js', await roomBundle());
// Every built file must be one the Worker serves (src/probe.mjs), checked as the Worker would see it.
const topLevel = readdirSync('dist');
for (const entry of readdirSync('dist', { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const path = `${entry.parentPath}/${entry.name}`.replaceAll('\\', '/').replace(/^dist/, '');
  if (isProbe(path.split('/').map(encodeURIComponent).join('/'), topLevel)) throw new Error(`${path}: the Worker refuses this path (src/probe.mjs)`);
}
if (existsSync('dist/sw.js')) throw new Error('Root service worker forbidden');
// Only src/worker.mjs widens a worker's scope (/sw.js): no _headers file may set Service-Worker-Allowed (bead lab-wece).
if (/^\s*Service-Worker-Allowed\s*:/im.test(headers.join('\n'))) throw new Error('_headers: Service-Worker-Allowed is set; only the site worker at /sw.js may widen its scope');
// The second host's noindex rule (worker-settings.mjs secondHostNoindex) covers the static files, which never reach the
// Worker. It is a host rule, so play.adamwhite.work is untouched.
headers.push(...secondHostHeaders());
if (headers.length) writeFileSync('dist/_headers', headers.join('\n'));
if (redirects.length) writeFileSync('dist/_redirects', redirects.join('\n'));
if (head() !== commit || !clean()) throw new Error('Source changed while building');
