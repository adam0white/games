// The second host, pocketpicnic.party, publishes the sitemap while the first host hands off saves.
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
const workers = new URL('../workers/', import.meta.url);
function workerRoutes() {
  return readdirSync(workers, { withFileTypes: true }).filter(e => e.isDirectory()).flatMap(e => {
    let text; try { text = readFileSync(new URL(`${e.name}/wrangler.jsonc`, workers), 'utf8'); } catch (error) {
      if (error.code === 'ENOENT') return [];
      throw error;
    }
    return [...text.matchAll(/"pattern"\s*:\s*"([^"]+)"/g)].map(m => [e.name, m[1]]);
  });
}

test('the settings name the two hosts, the noindex switch is off, and the guard paths run the Worker first', () => {
  assert.deepEqual(siteHosts, ['play.adamwhite.work', 'pocketpicnic.party']);
  assert.equal(secondHost, 'pocketpicnic.party');
  assert.equal(secondHostNoindex, false, 'indexing enabled on the owner’s assumption, lab-f83 stays open');
  for (const name of [...notesPaths, ...playOnlyPaths]) for (const path of [`/${name}`, `/${name}/`, `/${name}/index.html`, `/${name}/x/`]) assert.ok(first(path), path);
});

test('every other Worker route on play.adamwhite.work is guarded on the second host or routed there too', () => {
  const routes = workerRoutes();
  const old = routes.filter(([, route]) => route.startsWith('play.adamwhite.work/'));
  const segments = new Set(old.map(([, route]) => route.split(/[/*]/)[1]));
  assert.ok(['notes', 'haul', 'crumbwar', 'lab-api'].every(segment => segments.has(segment)), 'route families found');
  for (const [worker, route] of old) {
    const segment = route.split(/[/*]/)[1];
    const guarded = notesPaths.includes(segment) || playOnlyPaths.includes(segment);
    const routed = secondHostRoutes.includes(segment) && routes.some(([owner, r]) => owner === worker && r === `${secondHost}/${segment}/*`);
    assert.ok(guarded !== routed, `${worker} has ${route}: guard the segment or route it to the same Worker (exactly one)`);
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

test('Haul and Crumbwar page links reach the first-host handoff and the second-host game routes', async () => {
  const routes = workerRoutes().filter(([worker]) => worker === 'crumbwar').map(([, route]) => route);
  const handoff = createHandler([]);
  handoff.now = () => Date.parse('2026-12-16T12:00:00Z');
  for (const game of ['haul', 'crumbwar']) {
    assert.ok(secondHostRoutes.includes(game));
    assert.ok(!playOnlyPaths.includes(game));
    for (const suffix of ['', '/*']) {
      assert.ok(routes.includes(`${secondHost}/${game}${suffix}`));
      assert.ok(!routes.includes(`play.adamwhite.work/${game}${suffix}`));
    }
  }
  // A slashless URL with a query can miss an exact Cloudflare route. The custom domain adds the slash.
  for (const [path, to] of [['/haul?src=friend', '/haul/?src=friend'], ['/crumbwar?mode=rush&src=hn', '/crumbwar/?mode=rush&src=hn']]) {
    const response = await get(`${SECOND}${path}`, page);
    assert.equal(response.status, 301);
    assert.equal(response.headers.get('Location'), SECOND + to);
    assert.equal(response.headers.get('X-Robots-Tag'), null);
  }
  for (const path of ['/haul/?src=friend', '/crumbwar/?mode=rush&src=hn', '/crumbwar/feast/', '/haul/api/arena/status']) {
    const response = await get(`${SECOND}${path}`, page);
    assert.equal(response.headers.get('Location'), null, path);
    assert.equal(response.headers.get('X-Asked'), path, path);
  }
  for (const path of ['/haul/?src=friend', '/haul/play/?lang=tr', '/crumbwar/?mode=rush', '/crumbwar/haul/?src=friend', '/crumbwar/duels/haul/index.html']) {
    const response = await handoff.fetch(new Request(`${PLAY}${path}`, { headers: page }), env);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get('X-Robots-Tag'), 'noindex', path);
    assert.match(await response.text(), /src="\/kit\/move-page\.js"/, path);
    assert.equal(response.headers.get('Cache-Control'), 'no-store', path);
  }
  assert.match(readFileSync('.github/workflows/crumbwar-watch.yml', 'utf8'), /https:\/\/pocketpicnic\.party\/crumbwar\/api\/health/);
});

test('with the handoff switched off, the first host passes ordinary requests to the assets', async () => {
  for (const path of ['/notes/', '/notes/button.js', '/haul/', '/crumbwar/', '/lantern/']) {
    const response = await get(`${PLAY}${path}`);
    assert.equal(response.status, 200, path);
    assert.equal(await response.text(), ASSET, path);
    assert.equal(response.headers.get('X-Robots-Tag'), null, path);
  }
});

test('the second host keeps queries and marks the 404, leaving the root and redirects indexable', async () => {
  const root = await get(`${SECOND}/?src=test`, page);
  assert.equal(root.status, 200);
  assert.equal(root.headers.get('X-Asked'), '/all/?src=test');
  assert.equal(root.headers.get('X-Robots-Tag'), null);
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
    assert.equal(response.headers.get('X-Robots-Tag'), null, path);
    const old = await get(`${PLAY}${path}`, page);
    assert.equal(old.headers.get('Location'), `${PLAY}${to}`, `${path} on the first host`);
    assert.equal(old.headers.get('X-Robots-Tag'), null, `${path} on the first host`);
  }
  const lost = await createHandler([], [], ['lantern', 'all']).fetch(new Request(`${SECOND}/no-such-page/`, { headers: page }), env);
  assert.equal(lost.status, 404);
  assert.equal(lost.headers.get('X-Robots-Tag'), 'noindex');
});

test('handoff keeps move pages and first-host HTML noindex even for a crawler accepting */*', async () => {
  const handoff = createHandler([]);
  handoff.now = () => Date.parse('2026-12-22T01:01:00Z');
  const html = { ASSETS: { fetch: () => new Response(ASSET, { headers: { 'Content-Type': 'text/html' } }) } };
  for (const url of [PLAY + '/lantern/', PLAY + '/move/', SECOND + '/move/']) {
    const response = await handoff.fetch(new Request(url, { headers: page }), html);
    assert.equal(response.headers.get('X-Robots-Tag'), 'noindex', url);
    assert.match(await response.text(), /<meta name="robots" content="noindex">/);
  }
  for (const origin of [PLAY, SECOND]) {
    const response = await handoff.fetch(new Request(origin + '/lantern/', { headers: { Accept: '*/*' } }), html);
    assert.equal(await response.text(), ASSET);
    assert.equal(response.headers.get('X-Robots-Tag'), origin === PLAY ? 'noindex' : null);
  }
});

test('only the second host advertises and serves a sitemap during handoff', async () => {
  const handoff = createHandler([]);
  handoff.now = () => Date.parse('2026-12-22T01:01:00Z');
  const fetchAt = url => handoff.fetch(new Request(url, { headers: page }), env);
  assert.equal(await (await fetchAt(PLAY + '/robots.txt')).text(), 'User-agent: *\nAllow: /\n');
  assert.equal((await fetchAt(PLAY + '/sitemap.xml')).status, 404);
  assert.equal(await (await fetchAt(SECOND + '/robots.txt')).text(), 'User-agent: *\nAllow: /\n\nSitemap: ' + SECOND + '/sitemap.xml\n');
  const sitemap = await (await fetchAt(SECOND + '/sitemap.xml')).text();
  assert.ok(sitemap.includes('<loc>' + SECOND + '/</loc>') && !sitemap.includes(PLAY));
  const feed = await (await get(`${SECOND}/feed.xml`)).text();
  assert.ok(feed.includes(`href="${SECOND}/today/"`), 'the feed read on the second host links there');
  assert.ok(!(await (await get(`${PLAY}/feed.xml`)).text()).includes(secondHost), 'the first host’s feed keeps its own links');
});

test('a lookalike host is not the site', async () => {
  for (const host of ['https://pocketpicnic.party.evil.com', 'https://evil-pocketpicnic.party', 'https://www.pocketpicnic.party', 'http://pocketpicnic.party']) {
    const response = await get(`${host}/notes/`, page);
    assert.equal(response.status, 404, host);
    assert.notEqual(await response.text(), ASSET, host);
  }
});

test('static assets and Haul have no blanket noindex rule, and the switch can restore the site rule', () => {
  assert.deepEqual(secondHostHeaders(true), ['https://pocketpicnic.party/*\n  X-Robots-Tag: noindex\n']);
  assert.deepEqual(secondHostHeaders(), []);
  assert.match(readFileSync('scripts/build.mjs', 'utf8'), /headers\.push\(\.\.\.secondHostHeaders\(\)\);\n(?:\/\/[^\n]*\n)*if \(headers\.length\) writeFileSync\('dist\/_headers'/);
  assert.doesNotMatch(readFileSync('workers/crumbwar/public/_headers', 'utf8'), /^https:\/\/pocketpicnic\.party\/haul\/\*$/m);
});

test('/account-api/ is the account Worker\'s route on the second host only, a reserved path, and never the site\'s', async () => {
  const routes = workerRoutes();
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

test('the private valley has its own API without taking the static Exile game route', async () => {
  assert.deepEqual(workerRoutes().filter(([worker]) => worker === 'exile'), [['exile', 'pocketpicnic.party/exile-api/*']]);
  assert.ok(reservedPaths.includes('exile-api'));
  assert.ok(!reservedPaths.includes('exile'));
  const response = await get(SECOND + '/exile/', page);
  assert.equal(response.status, 200);
});
