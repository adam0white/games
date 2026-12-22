import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createHandler } from '../src/worker.mjs';
import { first } from './worker-first-match.mjs';

const OLD = 'https://play.adamwhite.work', NEW = 'https://pocketpicnic.party';
const handler = createHandler([], undefined, null, { redirectFrom: '2027-01-02T00:00:00Z' });
handler.now = () => Date.parse('2027-01-03T00:00:00Z');
const asset = () => new Response('asset');
const env = { ASSETS: { fetch: asset } };
const fetchFrom = (origin, path, method = 'GET') =>
  handler.fetch(new Request(origin + path + '?src=day&v=2', { method }), env);

test('old requests that reach games-static redirect with the path and query intact', async () => {
  for (const [path, method] of [
    ['/'], ['/glance/'], ['/exile/index.html'], ['/crumbwar/'], ['/haul/'], ['/kit/'],
    ['/r', 'POST'], ['/feed.xml'], ['/sitemap.xml'], ['/robots.txt'], ['/sw.js'],
  ]) {
    assert.ok(first(path), path);
    const response = await fetchFrom(OLD, path, method);
    assert.equal(response.status, 302, path);
    assert.equal(response.headers.get('location'), NEW + path + '?src=day&v=2', path);
  }
});

test('both hosts still serve the move page and its scripts remain available on the old host', async () => {
  for (const origin of [OLD, NEW]) {
    for (const path of ['/move', '/move/']) {
      assert.ok(first(path), path);
      const response = await fetchFrom(origin, path);
      assert.equal(response.status, 200, origin + path);
      assert.equal(response.headers.get('X-Robots-Tag'), 'noindex');
      assert.match(await response.text(), /\/kit\/move-page\.js/);
    }
  }
  // The asset router serves matching excluded files before games-static on either host.
  for (const path of ['/kit/move-page.js', '/kit/move.js', '/kit/save-export.js', '/kit/account-sync.js', '/you/local-saves.js',
    '/experiments/catalog.js', '/all/rooms.css',
    '/glance/sw.js', '/glance/release.json', '/all/mark.svg', '/exile/Build/webgl.data.unityweb']) {
    assert.ok(!first(path), path);
    const response = first(path) ? await fetchFrom(OLD, path) : asset();
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get('location'), null, path);
  }
});

test('the new custom domain keeps serving pages, the feed and its service worker', async () => {
  for (const path of ['/crumbwar/', '/feed.xml', '/robots.txt', '/sw.js']) {
    assert.equal((await fetchFrom(NEW, path)).status, 200, path);
  }
  assert.equal((await fetchFrom(NEW, '/sitemap.xml')).status, 200);
  assert.ok((await (await fetchFrom(NEW, '/robots.txt')).text()).includes('Sitemap: ' + NEW + '/sitemap.xml'));
});

test('old API and carry routes take precedence over the custom domain', async () => {
  for (const [worker, pattern, path] of [
    ['crumbwar', '/haul/api/arena/*', '/haul/api/arena/status'],
    ['crumbwar', '/crumbwar/api/arena/*', '/crumbwar/api/arena/status'],
    ['crumbwar', '/haul/carry*', '/haul/carry/'],
    ['crumbwar', '/crumbwar/api/health*', '/crumbwar/api/health'],
    ['lab-ai', '/lab-api/*', '/lab-api/run'],
    ['feedback', '/notes', '/notes'],
    ['feedback', '/notes/*', '/notes/button.js'],
  ]) {
    const config = readFileSync(new URL(`../workers/${worker}/wrangler.jsonc`, import.meta.url), 'utf8');
    assert.ok(config.includes(`"pattern": "${new URL(OLD).hostname}${pattern}"`), pattern);
    assert.ok(first(path, [pattern]), path);
    // If the upstream Worker loses its route, the custom domain's handler instead redirects.
    assert.equal((await fetchFrom(OLD, path)).status, 302, path);
  }
});
