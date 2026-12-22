// The "not here" page, /sitemap.xml and /robots.txt (src/notfound.mjs, answered in src/worker.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createHandler, experimentPath, foldedPath, labPath } from '../src/worker.mjs';
import registry from '../games.json' with { type: 'json' };
import { MAIN, EXPERIMENTS } from '../experiments/experiments/catalog.js';
import { SMALL } from '../experiments/small/catalog.js';
import { SITE_NAME } from '../experiments/all/site.js';
import { listedPaths, NOINDEX } from '../src/notfound.mjs';
import { rootRedirects } from '../worker-settings.mjs';

const SECOND = 'https://pocketpicnic.party';
const top = ['all', 'small', 'experiments', 'today', 'about', 'kit', 'lantern', 'rope'];
const handler = createHandler(registry.games, [], top);
const HTML = 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8';
const call = async (path, { accept = HTML, lang, method = 'GET', status = 200 } = {}) => {
  const asked = [];
  const env = { ASSETS: { fetch: async request => { asked.push(new URL(request.url).pathname); return new Response(status === 404 ? '' : 'asset', { status }); } } };
  const headers = { ...(accept ? { Accept: accept } : {}), ...(lang ? { 'Accept-Language': lang } : {}) };
  const res = await handler.fetch(new Request(`${SECOND}${path}`, { method, headers }), env);
  return { res, body: await res.text(), asked };
};

test('a page address the site does not have answers the "not here" page, 404, noindex, English or Turkish', async () => {
  for (const [path, asked] of [['/no-such-game/', 0], ['/lantern/no-such-page', 1], ['/small/gone/', 1], ['/old.html', 0]]) {
    const { res, body, asked: seen } = await call(path, { status: 404 });
    assert.equal(res.status, 404, path);
    assert.equal(seen.length, asked, `${path}: an unknown top-level name never reaches the assets`);
    assert.match(res.headers.get('Content-Type'), /^text\/html/, path);
    assert.equal(res.headers.get('X-Robots-Tag'), 'noindex');
    assert.match(body, /<meta name="robots" content="noindex">/);
    assert.match(body, /<link rel="stylesheet" href="\/all\/hub.css">/, 'the root page\'s look');
    assert.match(body, /<a href="\/">Pick a game<\/a>/);
    assert.match(body, /<a href="\/small\/">Pocket games<\/a>/);
    assert.match(body, /This page isn’t here\./);
    assert.ok(body.includes(SITE_NAME.en), 'the site name');
    for (const bit of ['no-such', 'gone', 'old.html']) assert.ok(!body.includes(bit), `${path}: the address asked for is not echoed`);
    assert.doesNotMatch(body, /<script/i, 'no script');
  }
  const tr = await call('/yok/', { lang: 'tr-TR,tr;q=0.9,en;q=0.5' });
  assert.equal(tr.res.status, 404);
  assert.match(tr.body, /<html lang="tr">/);
  assert.match(tr.body, /<a href="\/">Bir oyun seç<\/a>/);
  assert.match(tr.body, /Cep oyunları/);
  assert.match((await call('/yok/?lang=tr')).body, /lang="tr"/, '?lang=tr');
  assert.match((await call('/yok/?lang=de', { lang: 'de-DE,en;q=0.5' })).body, /lang="en"/, 'another language falls back to English');
  for (const [header, path] of [['tr;q=0, en', 'en'], ['de,en;q=0.1,tr;q=0.9', 'tr'], ['TR', 'tr'], ['', 'en']]) assert.match((await call('/yok/', { lang: header })).body, new RegExp(`<html lang="${path}">`), `Accept-Language: ${header}`);
  const head = await call('/yok/', { method: 'HEAD' });
  assert.equal(head.res.status, 404);
  assert.equal(head.body, '');
  const page = await call('/yok/');
  for (const res of [head.res, page.res]) {
    assert.equal(res.headers.get('X-Robots-Tag'), 'noindex');
    assert.match(res.headers.get('Content-Type'), /^text\/html/);
    assert.equal(res.headers.get('Cache-Control'), 'no-store');
    assert.match(res.headers.get('Vary'), /Accept-Language/);
    assert.match(res.headers.get('Content-Security-Policy'), /default-src 'none'/);
  }
  assert.equal((await call('/%C3%BCst/')).res.headers.get('X-Robots-Tag'), 'noindex', 'a mistyped address with a non-ASCII letter gets the page too');
});

test('a scanner\'s probe, a script or an image keeps the short 404', async () => {
  for (const [path, opts] of [['/.env', {}], ['/wp-login.php', {}], ['/no-such-game/', { accept: null }], ['/no-such-game/', { accept: '*/*' }], ['/lantern/missing.js', { status: 404 }], ['/lantern/missing.png', { status: 404, accept: 'image/avif,image/webp,*/*' }], ['/no-such-game/', { method: 'POST' }], ['/%2eenv/', {}], ['/%252e%252egit/', {}]]) {
    const { res, body, asked } = await call(path, opts);
    assert.equal(res.status, 404, path);
    if (!opts.status) assert.equal(asked.length, 0, `${path} never reaches the assets`);
    assert.doesNotMatch(body, /<html/, `${path} ${JSON.stringify(opts)}`);
  }
  // A real page still comes from the assets untouched.
  const ok = await call('/lantern/');
  assert.equal(ok.res.status, 200);
  assert.equal(ok.body, 'asset');
});

test('the classes the "not here" page uses are in the root stylesheet', () => {
  const css = readFileSync(new URL('../experiments/all/hub.css', import.meta.url), 'utf8');
  for (const selector of ['.top', '.title .brand', '.lost nav a']) assert.ok(css.includes(selector), selector);
});

test('/sitemap.xml lists the root, the homes, every main game, experiment and small game; none of them redirects', async () => {
  const { res, body, asked } = await call('/sitemap.xml', { accept: 'application/xml' });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('X-Robots-Tag'), null);
  assert.equal(asked.length, 0);
  assert.match(res.headers.get('Content-Type'), /^application\/xml/);
  assert.match(body, /^<\?xml version="1.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9">/);
  const locs = [...body.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  assert.equal(locs[0], `${SECOND}/`);
  for (const path of ['/move/', '/404/', '/no-such-game/']) {
    assert.ok(!locs.includes(SECOND + path), path);
  }
  // Owner, 2026-12-22: "Unhide all games".
  for (const path of ['/cinderhill/', '/exile/', '/crumbwar/']) assert.ok(locs.includes(SECOND + path), path);
  const want = ['/', '/small/', '/today/', '/party/', '/about/', ...MAIN.map(e => e[0]), ...EXPERIMENTS.map(e => e[0]), ...SMALL.map(g => g.href)].filter(p => !NOINDEX.includes(p));
  assert.deepEqual(new Set(locs), new Set(want.map(p => SECOND + p)));
  assert.equal(locs.length, new Set(locs).size, 'no duplicates');
  for (const loc of locs) {
    const path = loc.slice(SECOND.length);
    assert.ok(!rootRedirects.includes(path), `${path} is not a root redirect`);
    assert.equal(experimentPath(path) ?? labPath(path) ?? foldedPath(path), null, `${path} is not a redirect`);
  }
  assert.equal((await call('/sitemap.xml', { method: 'POST' })).res.status, 405);
});

test('/robots.txt allows everything and names the sitemap', async () => {
  const { res, body } = await call('/robots.txt', { accept: 'text/plain' });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('X-Robots-Tag'), null);
  assert.match(res.headers.get('Content-Type'), /^text\/plain/);
  assert.match(body, /^User-agent: \*$/m);
  assert.match(body, /^Allow: \/$/m);
  assert.match(body, /^Sitemap: https:\/\/pocketpicnic\.party\/sitemap\.xml$/m);
});

// Where a listed page's HTML lives in the repo: the root in experiments/all/, most under experiments/, a page a separate
// Worker serves under workers/<name>/public/.
function pageFile(path) {
  if (path === '/') return 'experiments/all/index.html';
  const candidates = [`experiments${path}index.html`, `games${path}index.html`, ...readdirSync('workers').map(name => `workers/${name}/public${path}index.html`)];
  return candidates.find(file => existsSync(file));
}
test('the sitemap leaves out exactly the listed pages marked noindex', () => {
  const marked = [];
  for (const path of listedPaths()) {
    const file = pageFile(path);
    assert.ok(file, `${path}: its index.html is in the repo`);
    if (/<meta\s+name="robots"\s+content="[^"]*noindex/i.test(readFileSync(file, 'utf8'))) marked.push(path);
  }
  assert.deepEqual([...marked].sort(), [...NOINDEX].sort(), 'NOINDEX in src/notfound.mjs matches the pages');
});
