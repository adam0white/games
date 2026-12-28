// Which requests run the Worker before the static assets (worker-settings.mjs workerFirst). A request outside the list
// that names a file in dist/ never reaches src/worker.mjs, so every path the Worker answers differently from the plain
// asset must be on the list. Also covers the anonymous visit count (src/visit.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHandler } from '../src/worker.mjs';
import { hostOf, pageOf, SOURCES, sourceOf, visit } from '../src/visit.mjs';
import { archivedHosts, archivedSavePages, assets, labMoved, legacyRoutes, pageMoved, workerFirst } from '../worker-settings.mjs';

import { first } from './worker-first-match.mjs';

const games = [{ source: { repository: 'https://github.com/adam0white/rope', commit: 'a'.repeat(40) }, saveSchema: 'v1', slug: 'rope', legacyOrigin: 'https://rope.adamwhite.work', redirectEnabled: true, verifiedRelease: 'b'.repeat(40) }];
const handler = createHandler(games);
const ASSET = 'plain asset';
const env = { ASSETS: { fetch: () => new Response(ASSET) }, VISITS: { writeDataPoint() {} } };

test('every path the Worker answers itself is on the worker-first list', async () => {
  const paths = ['/', '/?x=1', '/all', '/all/', '/experiments', '/experiments/', '/experiments/index.html', '/r', '/proto', '/proto/', '/proto/lantern/', '/lab', '/lab/', '/lab/unknown/'];
  for (const name of Object.keys(labMoved)) paths.push(`/lab/${name}`, `/lab/${name}/`, `/lab/${name}/index.html`);
  for (const name of Object.keys(pageMoved)) paths.push(`/${name}`, `/${name}/`, `/${name}/index.html`);
  for (const path of paths) {
    // The Worker answers it itself unless it passed the same request on to the assets unchanged.
    const url = `https://play.adamwhite.work${path}`, asked = [];
    const response = await handler.fetch(new Request(url), { ...env, ASSETS: { fetch: request => { asked.push(request.url); return new Response(ASSET); } } });
    const own = !(asked.length === 1 && asked[0] === url && response.headers.get('Content-Encoding') === null && response.status === 200);
    assert.ok(own, `${path} is answered by the Worker in this test`);
    assert.ok(first(path.split('?')[0]), `${path} is answered by the Worker but is not in workerFirst`);
  }
});

test('files are served by the assets alone; every page address runs the Worker (the move, bead lab-ad73)', () => {
  for (const path of ['/kit/lab.js', '/kit/visit.js', '/kit/move.js', '/kit/move-page.js', '/all/hub.js', '/all/previews/a.png', '/experiments/catalog.js', '/rope/assets/x.js',
    '/lantern/music.js', '/small/ring/main.js', '/lantern/release.json', '/exile/Build/x.data.unityweb', '/rope/fonts/a.woff2', '/lantern/manifest.webmanifest', '/lefthand/engine/game-0123abcd.wasm.gz']) {
    assert.ok(!first(path), `${path} should not invoke the Worker`);
  }
  for (const path of ['/', '/lantern/', '/lantern/index.html', '/small/', '/small/ring/', '/lefthand/', '/alley/', '/rope', '/move/', '/move', '/feed.xml', '/sw.js', '/r', '/lefthand/engine/game-0123abcd.wasm'])
    assert.ok(first(path), `${path} should run the Worker`);
  // A sketch of the matcher's own failure: without the exclusions every file would cost an invocation.
  assert.ok(first('/kit/lab.js', ['/*']));
});

test('the list fits the platform and archived save redirects and service workers reach the Worker', () => {
  assert.equal(assets.runWorkerFirst, workerFirst);
  // Cloudflare accepts at most 100 entries.
  assert.ok(workerFirst.length <= 100, `${workerFirst.length} worker-first patterns`);
  assert.equal(new Set(workerFirst).size, workerFirst.length);
  for (const host of archivedHosts) {
    assert.ok(Object.hasOwn(archivedSavePages, host), `${host}: add its own worker-first paths before using a generic archive redirect`);
    // Asset matching is host-blind. Page addresses and the root service worker must reach the Worker's host check.
    for (const path of ['/', '/experiments/', '/experiments/edition/index.html', '/sw.js']) assert.ok(first(path), `${host}${path}`);
  }
  for (const route of legacyRoutes) assert.ok(first(route.slice(route.indexOf('/'))), `${route} is not in workerFirst`);
  // wrangler.jsonc (the rollback deploy) repeats the list.
  assert.deepEqual(JSON.parse(readFileSync('wrangler.jsonc', 'utf8')).assets.run_worker_first, workerFirst);
});

test('a visit is counted with five coarse labels and nothing else', async () => {
  const points = [];
  const counting = { VISITS: { writeDataPoint: point => points.push(point) } };
  const ua = { 'User-Agent': 'Mozilla/5.0 (iPhone) Mobile Safari' };
  const post = (body, headers = {}) => visit(new Request('https://play.adamwhite.work/r', { method: 'POST', body, headers: { ...ua, ...headers } }), counting, ['lantern', 'all']);
  let response = await post('p=%2Flantern%2F%3Fsrc%3Dhn&ref=news.ycombinator.com&src=hn&d=phone', {});
  assert.equal(response.status, 204);
  assert.deepEqual(points.at(-1), { blobs: ['lantern', 'news.ycombinator.com', 'hn', 'XX', 'phone'], doubles: [1], indexes: ['visit'] });
  await post('p=/&ref=&src=evil&d=fridge', { Referer: 'https://play.adamwhite.work/' });
  assert.deepEqual(points.at(-1).blobs, ['/', 'none', 'other', 'XX', 'unknown']);
  await post('p=/secret-page/&ref=https://www.linkedin.com/feed/?x=1&src=LI');
  assert.deepEqual(points.at(-1).blobs.slice(0, 3), ['other', 'linkedin.com', 'li']);
  // No ref field: the Referer header's host. Haul and Crumbwar pages are other Workers' pages.
  await visit(new Request('https://play.adamwhite.work/r?p=/haul/&d=desktop', { headers: { ...ua, Referer: 'https://t.co/abc' } }), counting, ['lantern']);
  assert.deepEqual(points.at(-1).blobs, ['haul', 't.co', 'none', 'XX', 'desktop']);
  const before = points.length;
  assert.equal((await post('p=/', { 'Sec-GPC': '1' })).status, 204);
  assert.equal((await post('p=/', { DNT: '1' })).status, 204);
  assert.equal((await visit(new Request('https://play.adamwhite.work/r', { method: 'POST', body: 'p=/', headers: { 'User-Agent': 'curl/8.0' } }), counting)).status, 204);
  assert.equal(points.length, before, 'privacy signals and self-declared bots write nothing');
  assert.equal((await visit(new Request('https://play.adamwhite.work/r', { method: 'PUT', body: '' }), counting)).status, 405);
  // A missing binding never fails the page.
  assert.equal((await visit(new Request('https://play.adamwhite.work/r', { method: 'POST', body: 'p=/', headers: ua }), {})).status, 204);
  // Through the Worker: /r is not a dist/ folder, so it must be answered before the probe check.
  const viaWorker = createHandler([], [], ['lantern']);
  assert.equal((await viaWorker.fetch(new Request('https://play.adamwhite.work/r', { method: 'POST', body: 'p=/', headers: ua }), counting)).status, 204);
});

test('a visit from another site, an oversized body or a busy address writes nothing', async () => {
  const points = [];
  const ua = { 'User-Agent': 'Mozilla/5.0 (iPhone) Mobile Safari' };
  const env = (limit = async () => ({ success: true })) => ({ VISITS: { writeDataPoint: point => points.push(point) }, VISIT_LIMIT: { limit } });
  const send = (init, e = env(), url = 'https://play.adamwhite.work/r') => visit(new Request(url, { method: 'POST', body: 'p=/lantern/&d=phone', ...init, headers: { ...ua, ...init?.headers } }), e, ['lantern']);
  // Another site's page cannot spend its visitors on this count: an <img> GET, a form or a beacon from there.
  assert.equal((await send({ method: 'GET', body: undefined, headers: { 'Sec-Fetch-Site': 'cross-site' } }, env(), 'https://play.adamwhite.work/r?p=/lantern/&ref=spam.example')).status, 204);
  assert.equal((await send({ headers: { 'Sec-Fetch-Site': 'same-site' } })).status, 204);
  assert.equal((await send({ headers: { Origin: 'https://evil.example' } })).status, 204);
  assert.equal(points.length, 0, 'a cross-site visit is not counted');
  // An oversized body is refused before it is read in full.
  assert.equal((await send({ body: 'p=/lantern/&pad=' + 'x'.repeat(4096) })).status, 204);
  assert.equal(points.length, 0, 'an oversized body is not counted');
  // One address past the limit is not counted; a limiter that fails does not lose real visits.
  assert.equal((await send({}, env(async () => ({ success: false })))).status, 204);
  assert.equal(points.length, 0, 'a limited address is not counted');
  await send({}, env(async () => { throw new Error('limiter down'); }));
  assert.equal(points.length, 1);
  // The page's own beacon, with and without the fetch metadata headers older browsers leave out.
  await send({ headers: { 'Sec-Fetch-Site': 'same-origin', Origin: 'https://play.adamwhite.work' } });
  await send({});
  // Haul and Crumbwar pages set Referrer-Policy: no-referrer, so their beacon (a no-cors POST) carries Origin: null.
  // Sec-Fetch-Site still says same-origin, and that decides.
  await send({ headers: { 'Sec-Fetch-Site': 'same-origin', Origin: 'null' } });
  assert.equal(points.length, 4, 'a same-origin beacon from a no-referrer page is counted');
  // Without Sec-Fetch-Site (an older browser), a foreign Origin is still refused.
  await send({ headers: { Origin: 'https://evil.example' } });
  assert.equal(points.length, 4);
  assert.deepEqual(points.at(-1).blobs, ['lantern', 'none', 'none', 'XX', 'phone']);
});

test('visit labels are bounded', () => {
  assert.deepEqual(SOURCES, ['hn', 'gt', 'li', 'friend', 'x', 'rd', 'dc', 'wa', 'fw', 'itch', 'itb', 'pmg', 'wg', 'dmg', 'cg', 'jam', 'home']);
  assert.equal(sourceOf('friend'), 'friend');
  assert.equal(sourceOf('newsletter'), 'other');
  assert.equal(sourceOf(''), '');
  assert.equal(hostOf('https://news.ycombinator.com/item?id=1'), 'news.ycombinator.com');
  assert.equal(hostOf('localhost'), 'other');
  assert.equal(hostOf('a b'), 'other');
  assert.equal(pageOf('/lantern/play?x=1'), 'lantern');
  assert.equal(pageOf('/LANTERN/'), 'lantern');
  assert.equal(pageOf('/x'.repeat(30)), 'x');
  assert.equal(pageOf('/no_such/', ['lantern']), 'other');
  assert.equal(pageOf(''), '/');
});

test('Notes interest carries a fixed label only, excluded from visits and campaign data', async () => {
  const points = [], env = { VISITS: { writeDataPoint: p => points.push(p) } };
  const post = (body, headers = {}) => visit(new Request('https://pocketpicnic.party/r', {
    method: 'POST', body, headers: { Referer: 'https://test.example/private', ...headers },
  }), env);
  for (const name of ['party-notes', 'settings-notes', 'tester-notes']) {
    const body = 'interest=' + name;
    for (const header of [{ DNT: '1' }, { 'Sec-GPC': '1' }, { 'Sec-Fetch-Site': 'cross-site' }]) await post(body, header);
    for (const extra of ['&email=private', '&interest=' + name, '&d=phone', 'x']) await post(body + extra);
    assert.deepEqual(points, []);
    assert.equal((await post(body)).status, 204);
    assert.deepEqual(points.shift(), { blobs: [name], indexes: ['interest'], doubles: [1] });
  }
});
