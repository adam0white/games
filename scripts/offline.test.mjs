// The site's service worker (experiments/kit/sw.js, bead lab-wece): which requests it answers and how, the paths it
// must leave alone, the Lantern freeze, where it registers, and how the Worker serves it. The browser runs are in
// experiments/kit/check/offline.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { createHandler, SW_HEADERS } from '../src/worker.mjs';
import { playOnlyPaths, reservedPaths, movePath, secondHost, playHost } from '../worker-settings.mjs';
import { allowed, siteHost, DEFAULT_ON } from '../experiments/kit/offline.js';

const registry = JSON.parse(readFileSync('games.json', 'utf8'));
const source = readFileSync('experiments/kit/sw.js', 'utf8');
// The worker file run as a plain script with no service worker globals: it only defines self.offline.
const sandbox = { self: {}, URL, Response, Headers };
vm.runInNewContext(source, sandbox, { filename: 'sw.js' });
const sw = sandbox.self.offline;
const SITE = `https://${secondHost}`;
const ask = (path, more = {}) => sw.route({ url: path.startsWith('http') ? path : SITE + path, method: 'GET', mode: 'no-cors', range: false, cache: 'default', client: null, ...more }, SITE);
const nav = (path, more = {}) => ask(path, { mode: 'navigate', ...more });

test('the switches as deployed: on, Lantern frozen', () => {
  assert.equal(typeof sw.OFF, 'boolean'); // true is the rollback (sw.js header), so it must pass CI too
  // Lantern is frozen for the stranger playtest (docs/playtest/lantern-freeze.md). Flip this only when the playtest ends.
  assert.equal(sw.LANTERN_FROZEN, true);
  assert.match(sw.CACHE, /^pp-offline-v\d+$/);
});

test('routing table', () => {
  const rows = [
    // Pages: the network first, the copy when it fails.
    [nav('/'), 'page'], [nav('/?src=home'), 'page'], [nav('/vine/'), 'page'], [nav('/small/ring/?daily=1'), 'page'], [nav('/today/'), 'page'],
    // Files: the copy, fetched again behind it; a versioned file is not fetched again.
    [ask('/kit/save.js'), 'file'], [ask('/all/hub.css'), 'file'], [ask('/exile/Build/webgl.data.unityweb'), 'file'],
    // No cache-first rule for versioned names: this repository reuses ?v= across content changes.
    [ask('/kitchen/models/a.glb?v=3f2a'), 'file'], [ask('/rope/assets/index-0a1b2c3d.js'), 'pass'], [ask('/x/assets/index-0a1b2c3d4e.js'), 'file'],
    // Never: another method, another origin, a range, no-store.
    [ask('/kit/save.js', { method: 'POST' }), 'pass'], [ask('/kit/save.js', { method: 'HEAD' }), 'pass'],
    [ask('https://human.adamwhite.work/lab/api/linked'), 'pass'], [ask('https://static.cloudflareinsights.com/beacon.min.js'), 'pass'],
    [ask(`https://${playHost}/kit/save.js`), 'pass'], [nav(`https://${playHost}/`), 'pass'],
    [ask('/kit/save.js', { range: true }), 'pass'], [ask('/kit/save.js', { cache: 'no-store' }), 'pass'],
    // The move, the accounts and the other Workers' routes.
    [nav('/move'), 'pass'], [nav('/move/'), 'pass'], [nav('/move/?x=1'), 'pass'], [ask('/kit/move.js'), 'pass'], [ask('/kit/move-page.js'), 'pass'], [ask('/kit/moved.js'), 'pass'],
    [ask('/account-api/me'), 'pass'], [ask('/account-api/me', { method: 'POST' }), 'pass'], [ask('/kit/account.js'), 'file'], [ask('/kit/account-sync.js'), 'file'], [nav('/you/'), 'page'],
    [ask('/lab-api/board/lantern'), 'pass'], [ask('/r'), 'pass'], [nav('/notes/'), 'pass'], [ask('/cdn-cgi/rum'), 'pass'], [nav('/proto/vine/'), 'pass'], [nav('/lab/ring/'), 'pass'],
    [ask('/sw.js'), 'pass'], [ask('/kit/sw.js'), 'pass'], [ask('/kit/offline.js'), 'pass'], [nav('/feed.xml'), 'pass'],
    // Server-backed games: a page gets the network or the "needs a connection" page, never a copy; their files pass.
    [nav('/crumbwar/'), 'server'], [nav('/haul/?x=1'), 'server'], [ask('/crumbwar/client.js'), 'pass'], [ask('/haul/app.js'), 'pass'],
    // Registered games keep their own service workers under their own paths.
    [nav('/rope/'), 'pass'], [ask('/glance/sw.js'), 'pass'], [nav('/pass/'), 'pass'],
    // A file asked for by a page under a passed path (a Lantern page, a registered game, the move page) passes too.
    [ask('/kit/save.js', { client: `${SITE}/lantern/` }), 'pass'], [ask('/kit/save.js', { client: `${SITE}/move/` }), 'pass'], [ask('/kit/save.js', { client: `${SITE}/rope/` }), 'pass'],
    [ask('/kit/save.js', { client: `${SITE}/vine/` }), 'file'], [ask('/kit/save.js', { client: 'https://evil.example/lantern/' }), 'file'],
  ];
  for (const [i, [got, want]] of rows.entries()) assert.equal(got, want, `row ${i}`);
});

test('Lantern is never answered or copied while frozen, and is an ordinary game after', () => {
  for (const path of ['/lantern/', '/lantern/index.html', '/lantern/?mode=race&room=KITE', '/LANTERN/', '/lantern/music.js', '/lantern/manifest.webmanifest']) {
    assert.equal(nav(path), 'pass', path); assert.equal(ask(path), 'pass', path);
  }
  for (const path of ['/kit/lab.js', '/kit/save.js', '/kit/i18n.js', '/all/mark.svg']) assert.equal(ask(path, { client: `${SITE}/lantern/?daily=1` }), 'pass', path);
  // The switch is what holds it: after the playtest Lantern is cached like any game.
  const open = (path, more = {}) => sw.route({ url: SITE + path, method: 'GET', mode: 'no-cors', range: false, cache: 'default', client: null, ...more }, SITE, false);
  assert.equal(open('/lantern/', { mode: 'navigate' }), 'page');
  assert.equal(open('/kit/save.js', { client: `${SITE}/lantern/` }), 'file');
});

test('every reserved path, server game and registered game is passed through', () => {
  for (const part of [...reservedPaths, movePath, 'account-api']) assert.ok(sw.PASS_PARTS.includes(part), `${part} (worker-settings.mjs reservedPaths) is missing from sw.js PASS_PARTS`);
  for (const part of playOnlyPaths) assert.ok(sw.SERVER_PARTS.includes(part), `${part} (playOnlyPaths) is missing from sw.js SERVER_PARTS`);
  for (const { slug } of registry.games) assert.ok(sw.PASS_PARTS.includes(slug), `${slug} (games.json) keeps its own service worker: add it to sw.js PASS_PARTS`);
  // Every game that registers a worker of its own is a registered game.
  for (const slug of readdirSync('games')) {
    const src = join('games', slug, 'src');
    if (!existsSync(src)) continue;
    const text = readdirSync(src, { recursive: true }).filter(f => /\.(?:ts|js)$/.test(f)).map(f => readFileSync(join(src, f), 'utf8')).join('\n');
    if (/serviceWorker\.register\(/.test(text)) assert.ok(sw.PASS_PARTS.includes(slug), `${slug} registers a service worker`);
  }
});

test('the precache list names files that exist', () => {
  for (const path of sw.PRECACHE) {
    const file = path === '/' ? 'experiments/all/index.html' : join('experiments', path.endsWith('/') ? `${path}index.html` : path);
    assert.ok(existsSync(file), `${path}: ${file}`);
    assert.equal(ask(path, { mode: path.endsWith('/') ? 'navigate' : 'no-cors' }), path.endsWith('/') ? 'page' : 'file', path);
  }
});

test('the "needs a connection" page: English or Turkish, no script, the address escaped', async () => {
  const en = sw.offlinePage(new URL(`${SITE}/crumbwar/?a="<b>'x`), 'en-GB');
  assert.equal(en.status, 503); assert.equal(en.headers.get('Cache-Control'), 'no-store');
  const html = await en.text();
  assert.match(html, /Needs a connection/); assert.match(html, /href="\/"/); assert.doesNotMatch(html, /<script/i); assert.doesNotMatch(html, /"<b>/);
  assert.match(html, /id="offline-retry" href="\/crumbwar\/\?a=%22%3Cb%3E%27x"/);
  assert.match(await sw.offlinePage(new URL(`${SITE}/haul/`), 'tr-TR').text(), /Bağlantı gerekiyor[\s\S]*lang="tr"|lang="tr"[\s\S]*Bağlantı gerekiyor/);
});

test('registration ships off; it registers only on the second host (localhost with the check key), never on the first', () => {
  // Off until the Lantern stranger playtest ends: in Playwright WebKit a page under any service worker loads Lantern's files
  // in full instead of 304s (docs/playtest/lantern-freeze.md). Flip DEFAULT_ON in kit/offline.js after the playtest.
  assert.equal(DEFAULT_ON, false);
  const store = (agent, optIn) => ({ getItem: k => (k === 'kit:offline:agent' && agent) || (k === 'kit:offline' && optIn) ? '1' : null });
  const at = (href, webdriver = false, agent = false, optIn = true, on = false) => allowed(new URL(href), { webdriver }, store(agent, optIn), on);
  assert.equal(at(`https://${secondHost}/`, false, false, false), false, 'off by default');
  assert.equal(at(`https://${secondHost}/`, false, false, false, true), true, 'on once DEFAULT_ON is true');
  assert.equal(at(`https://${secondHost}/`), true, 'the opt-in key');
  assert.equal(at(`https://${secondHost}/today/`), true);
  assert.equal(at(`https://${playHost}/`), false);
  assert.equal(at(`https://${playHost}/`, true, true), false);
  assert.equal(at(`https://${playHost}/`, false, false, true, true), false);
  assert.equal(at(`https://${secondHost}/`, true), false, 'an automated browser without the check key');
  assert.equal(at(`https://${secondHost}/`, true, true), true);
  assert.equal(at('http://localhost:8080/'), false);
  assert.equal(at('http://localhost:8080/', true, true), true);
  assert.equal(at('http://localhost:8080/', true, true, false), false, 'the check key alone is not the opt-in');
  assert.equal(at('http://127.0.0.1:8080/', true, true), false, '127.0.0.1 stands in for the first host in the checks');
  assert.equal(at(`http://${secondHost}/`), false);
  assert.equal(siteHost(new URL(`https://${playHost}/`), {}, store(false, false)), false, 'no manifest link on the first host');
  assert.equal(siteHost(new URL(`https://${secondHost}/`), {}, store(false, false)), true, 'the manifest link does not wait for the opt-in');
  // With it off, an opted-in browser's worker is left alone: run() unregisters only on the rollback switch ON = false.
  const src = readFileSync('experiments/kit/offline.js', 'utf8');
  assert.match(src, /^const ON = true;$/m);
  assert.match(src, /if \(!ON\) \{[\s\S]*?unregister\(\)[\s\S]*?return;\s*\}\s*if \(!allowed\(\)\) return;/);
  // Only the hub pages load it, never a game (Lantern is frozen; one registration covers the site).
  const loaders = [];
  for (const file of readdirSync('experiments', { recursive: true })) if (/\.(?:html|js)$/.test(file) && !file.startsWith('kit/check') && file !== 'kit/sw.js' && /(?:src=|from\s*)["'][^"']*kit\/offline\.js/.test(readFileSync(join('experiments', file), 'utf8'))) loaders.push(file);
  assert.deepEqual(loaders.sort(), ['all/index.html', 'small/index.html', 'today/index.html']);
});

test('every other service worker stays under its own path; no _headers widens a scope', () => {
  const files = [];
  const walk = dir => { for (const e of readdirSync(dir, { withFileTypes: true })) { const f = join(dir, e.name); if (e.isDirectory()) { if (!['node_modules', 'dist', 'check', 'test'].includes(e.name)) walk(f); } else files.push(f); } };
  walk('experiments'); for (const g of readdirSync('games')) if (existsSync(join('games', g, 'src'))) walk(join('games', g, 'src'));
  for (const f of files.filter(f => /\.(?:js|ts|html)$/.test(f))) {
    const text = readFileSync(f, 'utf8');
    for (const m of text.matchAll(/serviceWorker\.register\(\s*([^,)]+)\s*(?:,\s*\{([^}]*)\})?/g)) {
      if (f === join('experiments', 'kit', 'offline.js')) { assert.equal(m[1].trim(), 'SCRIPT', f); continue; }
      const slug = f.split('/')[1] === 'src' ? null : f.split('/')[1];
      const own = f.startsWith('games/') ? f.split('/')[1] : slug;
      assert.match(m[1].trim(), new RegExp(`^['"\`]/${own}/[^'"\`]*sw\\.js['"\`]$`), `${f}: a worker at its own path, never a relative or root sw.js`);
      assert.match(m[2] ?? '', new RegExp(`scope:\\s*['"]/${own}/['"]`), `${f}: scope is its own path`);
    }
  }
  for (const f of files.filter(f => f.endsWith('_headers'))) assert.doesNotMatch(readFileSync(f, 'utf8'), /Service-Worker-Allowed/i, f);
  for (const g of readdirSync('games')) for (const f of [join('games', g, 'public', '_headers'), join('games', g, '_headers')]) if (existsSync(f)) assert.doesNotMatch(readFileSync(f, 'utf8'), /Service-Worker-Allowed/i, f);
  assert.match(readFileSync('scripts/build.mjs', 'utf8'), /Service-Worker-Allowed is set/);
});

test('only the site worker and its registration name /sw.js (scripts/build.mjs rejects any other)', () => {
  const named = [];
  for (const file of readdirSync('experiments', { recursive: true })) if (/\.(?:js|html)$/.test(file) && /["'`]\/sw\.js(?:["'`?])/.test(readFileSync(join('experiments', file), 'utf8'))) named.push(file);
  assert.deepEqual(named.sort(), ['kit/offline.js', 'kit/sw.js']);
  assert.match(readFileSync('scripts/build.mjs', 'utf8'), /const SITE_WORKER = \['experiments\/kit\/sw\.js', 'experiments\/kit\/offline\.js'\];/);
});

test('the Worker serves /sw.js on the second host only, no-cache, scope /; the manifest at the root', async () => {
  const asked = [];
  const env = { ASSETS: { fetch: async request => { const path = new URL(request.url).pathname; asked.push(path); return path === '/kit/sw.js' ? new Response(source, { headers: { 'Content-Type': 'application/javascript', 'Cache-Control': 'public, max-age=0, must-revalidate' } }) : path === '/all/manifest.webmanifest' ? new Response('{}', { headers: { 'Content-Type': 'application/manifest+json' } }) : new Response('nope', { status: 404 }); } } };
  const handler = createHandler([], [], null);
  const second = await handler.fetch(new Request(`${SITE}/sw.js`), env);
  assert.equal(second.status, 200);
  for (const [k, v] of Object.entries(SW_HEADERS)) assert.equal(second.headers.get(k), v, k);
  assert.equal(second.headers.get('Cache-Control'), 'no-cache'); assert.equal(second.headers.get('Service-Worker-Allowed'), '/');
  assert.equal(second.headers.get('X-Robots-Tag'), 'noindex', 'the second host stays noindex');
  assert.equal(await second.text(), source);
  const first = await handler.fetch(new Request(`https://${playHost}/sw.js`), env);
  assert.equal(first.status, 404); assert.equal(first.headers.get('Cache-Control'), 'no-store');
  assert.equal((await handler.fetch(new Request(`${SITE}/sw.js`, { method: 'POST' }), env)).status, 405);
  assert.deepEqual(asked, ['/kit/sw.js']);
  const manifest = await handler.fetch(new Request(`${SITE}/manifest.webmanifest`), env);
  assert.equal(manifest.status, 200); assert.equal(asked.at(-1), '/all/manifest.webmanifest');
  const n = asked.length, oldManifest = await handler.fetch(new Request(`https://${playHost}/manifest.webmanifest`), env);
  assert.equal(oldManifest.status, 404, 'no manifest on the first host'); assert.equal(asked.length, n);
});

test('the web app manifest and its icons', () => {
  const m = JSON.parse(readFileSync('experiments/all/manifest.webmanifest', 'utf8'));
  assert.equal(m.name, 'Pocket Picnic Party'); assert.equal(m.short_name, 'Pocket Picnic'); assert.equal(m.start_url, '/?src=home');
  assert.equal(m.display, 'standalone'); assert.equal(m.theme_color, '#0b0d14'); assert.equal(m.background_color, '#0b0d14');
  const png = file => { const b = readFileSync(file); assert.equal(b.toString('latin1', 1, 4), 'PNG'); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; };
  for (const icon of m.icons) {
    const file = join('experiments', icon.src);
    assert.ok(existsSync(file), icon.src);
    if (icon.type === 'image/png') assert.equal(png(file), icon.sizes, icon.src);
  }
  assert.ok(m.icons.some(i => i.purpose === 'maskable' && i.sizes === '512x512'));
  assert.ok(m.icons.some(i => i.sizes === '192x192'));
  // Linked by kit/offline.js on the root page of the second host only, never in the HTML (the first host would offer it too).
  const linking = readdirSync('experiments', { recursive: true }).filter(f => f.endsWith('.html') && /rel="manifest" href="\/manifest\.webmanifest"/.test(readFileSync(join('experiments', f), 'utf8')));
  assert.deepEqual(linking, []);
  assert.match(readFileSync('experiments/kit/offline.js', 'utf8'), /siteHost\(\) && location\.pathname === '\/'/);
});
