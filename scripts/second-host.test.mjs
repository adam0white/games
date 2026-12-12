// The second host, pocketpicnic.party (worker-settings.mjs, docs/infrastructure.md "Second host"): the same site as
// play.adamwhite.work, with a guard for the paths that are protected only on the first host, and noindex while it is
// unannounced.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createHandler } from '../src/worker.mjs';
import { secondHostHeaders } from './lib.mjs';
import { first } from './worker-first-match.mjs';
import { notesPaths, playOnlyPaths, reservedPaths, secondHost, secondHostNoindex, secondHostRoutes, siteHosts } from '../worker-settings.mjs';

const SECOND = 'https://pocketpicnic.party', PLAY = 'https://play.adamwhite.work';
// The first host's own routing is tested with the move switches off (its handoff phase is covered in move.test.mjs).
const handler = createHandler([], undefined, null, { handoffFrom: null, redirectFrom: null });
// Every path is a file here, so a refusal can only come from the guard, never from a missing asset.
const ASSET = 'plain asset';
const env = { ASSETS: { fetch: request => new Response(ASSET, { headers: { 'X-Asked': new URL(request.url).pathname + new URL(request.url).search } }) }, VISITS: { writeDataPoint() {} } };
const page = { Accept: 'text/html,application/xhtml+xml' };
const get = (url, headers = {}) => handler.fetch(new Request(url, { headers, redirect: 'manual' }), env);

test('the settings name the two hosts, the noindex switch is on, and the guard paths run the Worker first', () => {
  assert.deepEqual(siteHosts, ['play.adamwhite.work', 'pocketpicnic.party']);
  assert.equal(secondHost, 'pocketpicnic.party');
  assert.equal(secondHostNoindex, true, 'turn this off only after the owner\'s clearance answer (bead lab-f83)');
  for (const name of [...notesPaths, ...playOnlyPaths]) for (const path of [`/${name}`, `/${name}/`, `/${name}/index.html`, `/${name}/x/`]) assert.ok(first(path), path);
});

test('every other Worker route on play.adamwhite.work is guarded on the second host or routed there too', () => {
  const workers = new URL('../workers/', import.meta.url);
  const routes = readdirSync(workers, { withFileTypes: true }).filter(e => e.isDirectory()).flatMap(e => {
    let text; try { text = readFileSync(new URL(`${e.name}/wrangler.jsonc`, workers), 'utf8'); } catch { return []; }
    return [...text.matchAll(/"pattern"\s*:\s*"([^"]+)"/g)].map(m => m[1]);
  });
  const segments = new Set(routes.filter(r => r.startsWith('play.adamwhite.work/')).map(r => r.slice('play.adamwhite.work/'.length).split(/[/*]/)[0]));
  assert.ok(segments.has('notes') && segments.has('haul') && segments.has('crumbwar') && segments.has('lab-api'), 'routes found');
  for (const segment of segments) {
    const guarded = notesPaths.includes(segment) || playOnlyPaths.includes(segment);
    const routed = secondHostRoutes.includes(segment) && routes.includes(`${secondHost}/${segment}/*`);
    assert.ok(guarded !== routed, `/${segment}/ is another Worker's route on the first host: guard it on the second host or route it there (exactly one)`);
  }
});

test('the notes page is no longer guarded on the second host: the notes Worker\'s routes and Access take it there', async () => {
  assert.deepEqual(notesPaths, []);
  assert.ok(secondHostRoutes.includes('notes'));
  const notes = readFileSync(new URL('../workers/feedback/wrangler.jsonc', import.meta.url), 'utf8');
  for (const pattern of ['pocketpicnic.party/notes', 'pocketpicnic.party/notes/*']) assert.ok(notes.includes(`"pattern": "${pattern}", "zone_name": "pocketpicnic.party"`), pattern);
  const nav = await get(`${SECOND}/notes/?game=lantern&src=test`, page);
  assert.notEqual(nav.status, 302, 'no redirect to the first host');
});

test('Haul and Crumbwar on the second host go to the first host with the query (Turnstile and their Worker live there)', async () => {
  for (const [path, to] of [['/haul', '/haul'], ['/haul/', '/haul/'], ['/haul/?src=friend', '/haul/?src=friend'], ['/crumbwar/?mode=rush&src=hn', '/crumbwar/?mode=rush&src=hn'], ['/haul/api/guest', '/haul/api/guest']]) {
    const response = await get(`${SECOND}${path}`, page);
    assert.equal(response.status, 302, path);
    assert.equal(response.headers.get('Location'), `${PLAY}${to}`, path);
  }
});

test('the first host is unchanged: the same paths pass to the assets (other Workers take them first in production)', async () => {
  for (const path of ['/notes/', '/notes/button.js', '/haul/', '/crumbwar/', '/lantern/']) {
    const response = await get(`${PLAY}${path}`);
    assert.equal(response.status, 200, path);
    assert.equal(await response.text(), ASSET, path);
    assert.equal(response.headers.get('X-Robots-Tag'), null, path);
  }
});

test('a visitor on the second host stays there, every redirect keeps the query, and every answer is noindex', async () => {
  const root = await get(`${SECOND}/?src=test`, page);
  assert.equal(root.status, 200);
  assert.equal(root.headers.get('X-Asked'), '/all/?src=test');
  assert.equal(root.headers.get('X-Robots-Tag'), 'noindex');
  for (const [path, to, status] of [
    ['/all/?src=hn', '/?src=hn', 302],
    ['/proto/lantern/?src=hn', '/lantern/?src=hn', 301],
    ['/lab/flame-a/?src=friend', '/lantern/?mode=flame&src=friend', 302],
    ['/boat?src=li', '/?src=li', 302],
    ['/lab/', '/', 302],
  ]) {
    const response = await get(`${SECOND}${path}`, page);
    assert.equal(response.status, status, path);
    assert.equal(response.headers.get('Location'), `${SECOND}${to}`, path);
    assert.equal(response.headers.get('X-Robots-Tag'), 'noindex', path);
    const old = await get(`${PLAY}${path}`, page);
    assert.equal(old.headers.get('Location'), `${PLAY}${to}`, `${path} on the first host`);
    assert.equal(old.headers.get('X-Robots-Tag'), null, `${path} on the first host`);
  }
  const lost = await createHandler([], [], ['lantern', 'all']).fetch(new Request(`${SECOND}/no-such-page/`, { headers: page }), env);
  assert.equal(lost.status, 404);
  assert.equal(lost.headers.get('X-Robots-Tag'), 'noindex');
});

test('the second host names no sitemap; the first host keeps its own', async () => {
  const robots = await (await get(`${SECOND}/robots.txt`)).text();
  assert.equal(robots, 'User-agent: *\nAllow: /\n');
  assert.equal((await get(`${SECOND}/sitemap.xml`)).status, 404);
  assert.equal(await (await get(`${PLAY}/robots.txt`)).text(), `User-agent: *\nAllow: /\n\nSitemap: ${PLAY}/sitemap.xml\n`);
  const sitemap = await (await get(`${PLAY}/sitemap.xml`)).text();
  assert.ok(sitemap.includes(`<loc>${PLAY}/</loc>`) && !sitemap.includes(secondHost));
  const feed = await (await get(`${SECOND}/feed.xml`)).text();
  assert.ok(feed.includes(`href="${SECOND}/today/"`), 'the feed read on the second host links there');
  assert.ok(!(await (await get(`${PLAY}/feed.xml`)).text()).includes(secondHost), 'the first host never names the second');
});

test('a lookalike host is not the site', async () => {
  for (const host of ['https://pocketpicnic.party.evil.com', 'https://evil-pocketpicnic.party', 'https://www.pocketpicnic.party', 'http://pocketpicnic.party']) {
    const response = await get(`${host}/notes/`, page);
    assert.equal(response.status, 404, host);
    assert.notEqual(await response.text(), ASSET, host);
  }
});

test('the static files on the second host get noindex from one host rule in dist/_headers', () => {
  assert.deepEqual(secondHostHeaders(), ['https://pocketpicnic.party/*\n  X-Robots-Tag: noindex\n']);
  assert.deepEqual(secondHostHeaders(false), []);
  assert.match(readFileSync('scripts/build.mjs', 'utf8'), /headers\.push\(\.\.\.secondHostHeaders\(\)\);\n(?:\/\/[^\n]*\n)*if \(headers\.length\) writeFileSync\('dist\/_headers'/);
});

test('/account-api/ is the account Worker\'s route on the second host only, a reserved path, and never the site\'s', async () => {
  const workers = new URL('../workers/', import.meta.url);
  const routes = readdirSync(workers, { withFileTypes: true }).filter(e => e.isDirectory()).flatMap(e => {
    let text; try { text = readFileSync(new URL(`${e.name}/wrangler.jsonc`, workers), 'utf8'); } catch { return []; }
    return [...text.matchAll(/"pattern"\s*:\s*"([^"]+)"/g)].map(m => [e.name, m[1]]);
  });
  assert.deepEqual(routes.filter(([, r]) => r.includes('account-api')), [['account', 'pocketpicnic.party/account-api/*']], 'accounts live on pocketpicnic.party alone (a passkey belongs to one site)');
  // Every route another Worker has on the second host is a reserved path, so no experiment or game can take its name.
  for (const [, route] of routes.filter(([, r]) => r.startsWith(`${secondHost}/`))) assert.ok(reservedPaths.includes(route.slice(secondHost.length + 1).split(/[/*]/)[0]), route);
  assert.ok(!secondHostRoutes.includes('account-api') && !playOnlyPaths.includes('account-api') && !notesPaths.includes('account-api'), 'not a route on the first host, not guarded there');
  // In production the account Worker's route runs before the site's custom domain. Should a request reach the site Worker,
  // it is only passed to the static files (where nothing lives), never redirected or answered with a page.
  for (const host of [SECOND, PLAY]) for (const path of ['/account-api/state', '/account-api/group/lantern']) {
    const response = await get(`${host}${path}`);
    assert.equal(response.headers.get('X-Asked'), path, `${host}${path}`);
    assert.equal(response.headers.get('Location'), null, `${host}${path}`);
  }
});
