// The site's service worker (experiments/kit/sw.js, bead lab-wece): which requests it answers and how, the paths it
// must leave alone, the Lantern freeze, where it registers, and how the Worker serves it. The browser runs are in
// experiments/kit/check/offline.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { createHandler, SW_HEADERS, ROOT_ICONS } from '../src/worker.mjs';
import { PREVIEWS } from '../experiments/all/facts.js';
import { playOnlyPaths, reservedPaths, movePath, secondHost, playHost } from '../worker-settings.mjs';
import { allowed, siteHost, optedOut, byDefault, DEFAULT_ON, manifestPage, installKind, copiedGames, OFFLINE_CACHE } from '../experiments/kit/offline.js';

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
    [nav('/move'), 'pass'], [nav('/move/'), 'pass'], [nav('/move/?x=1'), 'pass'], [ask('/kit/move.js'), 'file'], [ask('/kit/move-page.js'), 'pass'], [ask('/kit/moved.js'), 'pass'],
    [ask('/account-api/me'), 'pass'], [ask('/account-api/me', { method: 'POST' }), 'pass'], [ask('/kit/account.js'), 'file'], [ask('/kit/account-sync.js'), 'file'], [nav('/you/'), 'page'],
    [ask('/lab-api/board/lantern'), 'pass'], [ask('/r'), 'pass'], [nav('/notes/'), 'pass'], [ask('/cdn-cgi/rum'), 'pass'], [nav('/proto/vine/'), 'pass'], [nav('/lab/ring/'), 'pass'],
    [ask('/sw.js'), 'pass'], [ask('/kit/sw.js'), 'pass'], [ask('/kit/offline.js'), 'file'], [nav('/feed.xml'), 'pass'],
    // Server-backed games: a page gets the network or the "needs a connection" page, never a copy; their files pass.
    [nav('/crumbwar/'), 'server'], [nav('/haul/?x=1'), 'server'], [ask('/crumbwar/client.js'), 'pass'], [ask('/haul/app.js'), 'pass'],
    // Registered games keep their own service workers under their own paths.
    [nav('/rope/'), 'pass'], [ask('/glance/sw.js'), 'pass'], [nav('/pass/'), 'pass'],
    // The closed game addresses always use the network redirect, and the save page is an ordinary page.
    ...['smallworks', 'neighbours', 'lefthand', 'warren', 'word'].flatMap(slug => [[nav(`/${slug}/`), 'pass'], [nav(`/saves/${slug}/`), 'page']]),
    // A file asked for by a page under a passed path (a Lantern page, a registered game, the move page) passes too.
    [ask('/kit/save.js', { client: `${SITE}/lantern/` }), 'pass'], [ask('/kit/move.js', { client: `${SITE}/move/` }), 'pass'], [ask('/kit/save.js', { client: `${SITE}/rope/` }), 'pass'],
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
    const file = path === '/' ? 'experiments/all/index.html' : ROOT_ICONS[path] ?
      join('experiments/all', ROOT_ICONS[path]) : join('experiments', path.endsWith('/') ? `${path}index.html` : path);
    assert.ok(existsSync(file), `${path}: ${file}`);
    assert.equal(ask(path, { mode: path.endsWith('/') ? 'navigate' : 'no-cors' }), path.endsWith('/') ? 'page' : 'file', path);
  }
});

test('the offline startup graphs cover every room and the local save controls', () => {
  const roots = ['/', '/small/', '/today/', '/party/', '/you/'], graph = new Set();
  function visit(path) {
    if (graph.has(path)) return;
    graph.add(path);
    const url = new URL(path, SITE), name = url.pathname;
    const file = name === '/' ? '/all/index.html' : name.endsWith('/') ? name + 'index.html' : name;
    const text = readFileSync(join('experiments', file), 'utf8');
    const imports = /(?:\b(?:import|export)\s+(?:[^;'"]*?\sfrom\s*)?|\bimport\s*\(\s*)['"]([^'"]+)['"]/g;
    const tags = /<(?:script\b[^>]*\bsrc|link\b[^>]*\brel="stylesheet"[^>]*\bhref)="([^"]+)"/g;
    const references = name.endsWith('/') ? tags : name.endsWith('.js') ? imports : /@import\s+['"]([^'"]+)['"]/g;
    for (const [, specifier] of text.matchAll(references)) {
      const dependency = new URL(specifier, url);
      if (dependency.origin === SITE) visit(dependency.pathname + dependency.search);
    }
  }
  roots.forEach(visit);
  // The installation manifest, game names and drawings used by cold Daily
  // and You loads are not JS imports. Do not depend on the preceding page's HTTP cache.
  for (const path of ['/manifest.webmanifest', '/kit/games.json', '/all/previews/lantern-m.webp',
    ...Array.from(PREVIEWS, slug => `/all/previews/${slug}-s.webp`)]) graph.add(path);
  // The badge stylesheet is linked on demand, outside the HTML and module imports above.
  assert.ok(graph.has('/all/badge-sheet.js'));
  const chip = readFileSync('experiments/all/badge-chip.js', 'utf8');
  const css = chip.match(/\.href = '([^']+\.css)'/)?.[1];
  assert.equal(css, '/all/badges.css');
  visit(css);
  assert.deepEqual(Array.from(sw.PRECACHE).filter(path => path.startsWith('/all/badge') && !graph.has(path)), []);
  assert.deepEqual([...graph].filter(path => !sw.PRECACHE.includes(path) ||
    ask(path, { mode: roots.includes(path) ? 'navigate' : 'no-cors' }) === 'pass').sort(), []);
});

test('the "needs a connection" page: English or Turkish, no script, the address escaped', async () => {
  const en = sw.offlinePage(new URL(`${SITE}/crumbwar/?a="<b>'x`), 'en-GB');
  assert.equal(en.status, 503); assert.equal(en.headers.get('Cache-Control'), 'no-store');
  const html = await en.text();
  assert.match(html, /Needs a connection/); assert.match(html, /href="\/"/); assert.doesNotMatch(html, /<script/i); assert.doesNotMatch(html, /"<b>/);
  assert.match(html, /id="offline-retry" href="\/crumbwar\/\?a=%22%3Cb%3E%27x"/);
  assert.match(await sw.offlinePage(new URL(`${SITE}/haul/`), 'tr-TR').text(), /Bağlantı gerekiyor[\s\S]*lang="tr"|lang="tr"[\s\S]*Bağlantı gerekiyor/);
});

test('registration is on by default on the second host (localhost with the check key), never on the first; kit:offline = 0 opts out', () => {
  // On since 2026-12-10 (coordinator): Lantern pages are controlled but every Lantern request passes through unanswered
  // (docs/playtest/lantern-freeze.md). The measured WebKit repeat-load cost stays (no If-None-Match on a controlled page).
  assert.equal(DEFAULT_ON, true);
  const store = (agent, choice) => ({ getItem: k => k === 'kit:offline:agent' ? (agent ? '1' : null) : k === 'kit:offline' ? choice : null });
  const at = (href, webdriver = false, agent = false, choice = null, on = true) => allowed(new URL(href), { webdriver, userAgent: 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' }, store(agent, choice), on);
  assert.equal(at(`https://${secondHost}/`), true, 'on by default');
  assert.equal(at(`https://${secondHost}/`, false, false, '0'), false, 'kit:offline = 0 opts out');
  assert.equal(at(`https://${secondHost}/`, false, false, '1', false), true, 'the opt-in key still works if the default is turned off again');
  assert.equal(at(`https://${secondHost}/`, false, false, null, false), false);
  assert.equal(at(`https://${secondHost}/today/`), true);
  assert.equal(at(`https://${playHost}/`), false);
  assert.equal(at(`https://${playHost}/`, true, true), false);
  assert.equal(at(`https://${playHost}/`, false, false, '1'), false);
  assert.equal(at(`https://${secondHost}/`, true), false, 'an automated browser without the check key');
  assert.equal(at(`https://${secondHost}/`, true, true), true);
  assert.equal(at('http://localhost:8080/'), false);
  assert.equal(at('http://localhost:8080/', true, true), true);
  assert.equal(at('http://localhost:8080/', true, true, '0'), false);
  assert.equal(at('http://127.0.0.1:8080/', true, true), false, '127.0.0.1 stands in for the first host in the checks');
  assert.equal(at(`http://${secondHost}/`), false);
  assert.equal(optedOut({ getItem: k => k === 'kit:offline' ? '0' : null }), true);
  assert.equal(optedOut({ getItem: () => null }), false);
  assert.equal(optedOut({ getItem: () => { throw new Error('blocked'); } }), false);
  assert.equal(siteHost(new URL(`https://${playHost}/`), {}, store(false, null)), false, 'no manifest link on the first host');
  assert.equal(siteHost(new URL(`https://${secondHost}/`), {}, store(false, null)), true);
  // The rollback switch (ON = false) and the opt-out both unregister the site's worker before anything registers.
  const src = readFileSync('experiments/kit/offline.js', 'utf8');
  assert.match(src, /^const ON = true;$/m);
  assert.ok(src.includes(`name.startsWith('${sw.PREFIX}')`), 'opting out deletes the copies by the cache prefix sw.js uses');
  assert.match(src, /if \(!ON \|\| optedOut\(\)\) \{[\s\S]*?unregister\(\)[\s\S]*?return;\s*\}\s*if \(!allowed\(\)\) return;/);
  // Only rooms and the manifest-only account page load it, never a game.
  const loaders = [];
  for (const file of readdirSync('experiments', { recursive: true })) if (/\.(?:html|js)$/.test(file) && !file.startsWith('kit/check') && file !== 'kit/sw.js' && /(?:src=|from\s*)["'][^"']*kit\/offline\.js/.test(readFileSync(join('experiments', file), 'utf8'))) loaders.push(file);
  assert.deepEqual(loaders.sort(), ['all/index.html', 'party/index.html', 'small/index.html', 'today/index.html', 'you/index.html']);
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
  assert.equal(second.headers.get('X-Robots-Tag'), null, 'no blanket noindex on the second host');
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
  // Linked by kit/offline.js on the second host only, never in the HTML (the first host would offer it too).
  const linking = readdirSync('experiments', { recursive: true }).filter(f => f.endsWith('.html') && /rel="manifest" href="\/manifest\.webmanifest"/.test(readFileSync(join('experiments', f), 'utf8')));
  assert.deepEqual(linking, []);
  for (const path of ['/', '/today/', '/small/', '/party/', '/you/']) {
    assert.equal(manifestPage(new URL(SITE + path + '?lang=tr'), {}, null), path === '/you/' ? 'you' : 'room');
    assert.equal(manifestPage(new URL(`https://${playHost}${path}`), {}, null), null);
  }
  for (const path of ['/vine/', '/small/ring/', '/about/']) assert.equal(manifestPage(new URL(SITE + path), {}, null), null);
});

test('Install app needs a browser offer or iOS Safari, and stays hidden in the app and after install', () => {
  const phone = { userAgent: 'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Version/19.0 Mobile/15E148 Safari/604.1' };
  const mac = { userAgent: 'Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 Version/19.0 Safari/605.1.15' };
  assert.equal(installKind(phone, {}), 'ios');
  assert.equal(installKind({ ...mac, maxTouchPoints: 5 }, {}), 'ios', 'iPad requesting the desktop site');
  assert.equal(installKind(mac, {}), null);
  for (const browser of ['CriOS', 'FxiOS', 'EdgiOS', 'OPiOS']) {
    assert.equal(installKind({ userAgent: phone.userAgent.replace('Mobile', browser + '/140 Mobile') }, {}), null);
  }
  assert.equal(installKind({ userAgent: 'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148' }, {}), null);
  assert.equal(installKind({}, {}), null);
  assert.equal(installKind({}, { offer: true }), 'prompt');
  assert.equal(installKind({}, { offer: true, installed: true }), null);
  assert.equal(installKind({}, { offer: true, standalone: true }), null);
  assert.equal(installKind({ ...phone, standalone: true }, {}), null);
});

test('the page lists only same-origin game indexes in the worker cache, once in catalogue order', () => {
  assert.equal(OFFLINE_CACHE, sw.CACHE);
  const games = ['/defence/', '/small/ring/', '/vine/', '/fox/'].map(href => ({ href }));
  const keys = ['/small/ring/index.html', '/vine/main.js', '/fox/level/', '/defence/', '/defence/index.html', '/small/']
    .map(path => ({ url: SITE + path }));
  keys.push({ url: `https://${playHost}/vine/` });
  assert.deepEqual(copiedGames(keys, SITE, games), [games[0], games[1]]);
  assert.deepEqual(copiedGames([], SITE, games), []);
});

test('a copy only replaces another with an answer of the right type', () => {
  const rows = [
    ['text/html; charset=utf-8', 'document', '/vine/', true], ['text/html', '', '/', true], ['application/javascript', 'document', '/vine/', false],
    ['text/javascript; charset=utf-8', 'script', '/kit/save.js', true], ['application/javascript', '', '/kit/save.js', true],
    ['text/html; charset=utf-8', 'script', '/kit/save.js', false], ['text/html', '', '/kit/save.js', false], ['text/plain', 'script', '/x.mjs', false],
    ['text/css', 'style', '/all/hub.css', true], ['text/html', 'style', '/all/hub.css', false], ['text/html', '', '/all/hub.css', false],
    ['application/json', '', '/x/levels.json', true], ['text/html', '', '/x/levels.json', false],
    ['image/png', 'image', '/all/icon-192.png', true], ['text/html', 'image', '/all/icon-192.png', false], ['image/svg+xml', 'image', '/all/mark.svg', true],
    ['application/octet-stream', '', '/exile/Build/webgl.data.unityweb', true], ['text/html', '', '/exile/Build/webgl.data.unityweb', false],
    ['', 'script', '/kit/save.js', false], ['audio/mpeg', 'audio', '/x/a.mp3', true],
  ];
  for (const [type, dest, path, want] of rows) assert.equal(sw.fits(type, dest, path), want, `${type} for ${dest || '(none)'} ${path}`);
});

// The fetch handler run in node:vm with a stand-in for the service worker globals. Each call to worker() is a fresh
// worker (a restart): nothing kept in memory survives, the cache does.
function worker({ cache = new Map(), clients = {}, net } = {}) {
  const listeners = {}, fetched = [];
  const basic = res => { Object.defineProperty(res, 'type', { value: 'basic' }); return res; };
  const keyOf = key => typeof key === 'string' ? key : key.url;
  const box = {
    self: { addEventListener: (type, fn) => { listeners[type] = fn; }, location: new URL(SITE), registration: {}, skipWaiting: async () => {}, navigator: { language: 'en' },
      clients: { get: async id => clients[id] ?? null } },
    caches: { open: async () => ({ match: async key => cache.get(keyOf(key))?.clone(), put: async (key, res) => { cache.set(keyOf(key), res); }, keys: async () => [...cache.keys()], delete: async key => cache.delete(keyOf(key)) }), keys: async () => ['pp-offline-v1'], delete: async () => true },
    fetch: async (req, init) => { const url = keyOf(req); fetched.push(url); const res = await net(url, req, init); return basic(res); },
    URL, Response, Headers, Request, setTimeout, Promise,
  };
  vm.runInNewContext(source, box, { filename: 'sw.js' });
  const later = [];
  const send = ({ path, mode = 'no-cors', dest = mode === 'navigate' ? 'document' : 'script', clientId = '', resultingClientId = '', referrer = '' }) => {
    let answer = null;
    const request = { url: SITE + path, method: 'GET', mode, destination: dest, cache: 'default', referrer: referrer && SITE + referrer, headers: new Headers() };
    listeners.fetch({ request, clientId, resultingClientId, respondWith: p => { answer = Promise.resolve(p); }, waitUntil: p => later.push(p) });
    return answer;
  };
  return { send, fetched, cache, settle: async () => { while (later.length) await later.shift(); await new Promise(r => setTimeout(r, 10)); } };
}
const js = (body, more = {}) => new Response(body, { headers: { 'Content-Type': 'text/javascript', ...more } });
const html = body => new Response(body, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
const stored = (body, type = 'text/javascript') => new Response(body, { headers: { 'Content-Type': type, 'X-Offline-At': String(Date.now() - 2 * 86400000) } });

test('a Lantern page: the worker answers none of its requests, nested imports included', async () => {
  const w = worker({ net: async url => url.endsWith('/') ? html('lantern') : js('x') });
  assert.equal(w.send({ path: '/lantern/', mode: 'navigate', resultingClientId: 'L' }), null);
  // A nested import: its referrer is the module that imported it, not the page; the client id is the page's.
  for (const path of ['/kit/friend.js', '/kit/music.js', '/kit/room.js', '/kit/names.js', '/kit/community.js', '/all/mark.svg'])
    assert.equal(w.send({ path, clientId: 'L', referrer: '/kit/room.js' }), null, path);
  // Another page's request for the same file is answered (and copied).
  assert.ok(w.send({ path: '/kit/room.js', clientId: 'V', referrer: '/kit/room.js' }));
  // After a restart the worker no longer knows the client: it must answer (respondWith is synchronous), and then it
  // only passes the request to the network after clients.get names a Lantern page: same request, nothing copied.
  const r = worker({ clients: { L: { url: `${SITE}/lantern/` } }, net: async () => js('fresh') });
  const answer = r.send({ path: '/kit/friend.js', clientId: 'L', referrer: '/kit/room.js' });
  assert.equal(await (await answer).text(), 'fresh'); await r.settle();
  assert.equal(r.cache.size, 0, 'nothing from a Lantern page is copied');
  // And the next Lantern navigation is remembered again, so its requests are left alone.
  assert.equal(r.send({ path: '/lantern/', mode: 'navigate', resultingClientId: 'L2' }), null);
  assert.equal(r.send({ path: '/kit/friend.js', clientId: 'L2', referrer: '/kit/room.js' }), null);
});

test('a redirect from a passed address to a game: the game requests are answered (the client id carries over)', async () => {
  const w = worker({ net: async url => url.endsWith('/') ? html('vine') : js('x') });
  // /proto/vine/ redirects to /vine/ (src/worker.mjs): both hops carry the same resultingClientId.
  assert.equal(w.send({ path: '/proto/vine/', mode: 'navigate', resultingClientId: 'R' }), null);
  assert.ok(w.send({ path: '/vine/', mode: 'navigate', resultingClientId: 'R' }));
  assert.ok(w.send({ path: '/vine/main.js', clientId: 'R', referrer: '/vine/' }), 'the game\'s file is answered (and copied)');
});

test('online, a failed file fails as without the worker; the copy is only for an offline or unknown page', async () => {
  const cache = new Map([[`${SITE}/kit/save.js`, stored('old')], [`${SITE}/vine/`, stored('<p>vine', 'text/html')]]);
  let up = true;
  const w = worker({ cache, net: async url => { if (!up || url.endsWith('save.js')) throw new TypeError('network'); return url.endsWith('/') ? html('vine') : js('new'); } });
  await w.send({ path: '/vine/', mode: 'navigate', resultingClientId: 'V' });
  await assert.rejects(w.send({ path: '/kit/save.js', clientId: 'V' }), TypeError, 'an online page never gets the old copy');
  // Unknown page (the worker restarted, or a client it never saw): the network, the copy when it fails.
  assert.equal(await (await w.send({ path: '/kit/save.js', clientId: 'unknown' })).text(), 'old');
  // An offline page: the copy first, without asking the network.
  await w.settle(); up = false;
  assert.equal(await (await w.send({ path: '/vine/', mode: 'navigate', resultingClientId: 'O' })).text(), 'vine', 'the copy the online load wrote');
  const before = w.fetched.length;
  assert.equal(await (await w.send({ path: '/kit/save.js', clientId: 'O' })).text(), 'old');
  assert.equal(w.fetched.length, before);
});

test('an answer of the wrong type never replaces a good copy', async () => {
  const cache = new Map([[`${SITE}/kit/save.js`, stored('good')]]);
  const w = worker({ cache, net: async url => url.endsWith('/') ? html('page') : html('<!doctype html>not found') });
  await w.send({ path: '/vine/', mode: 'navigate', resultingClientId: 'V' });
  const res = await w.send({ path: '/kit/save.js', clientId: 'V' });
  assert.match(await res.text(), /not found/, 'the page gets the network answer as it is');
  await w.settle();
  assert.equal(await cache.get(`${SITE}/kit/save.js`).clone().text(), 'good');
  // A right-typed answer does replace it.
  const v = worker({ cache, net: async url => url.endsWith('/') ? html('page') : js('better') });
  await v.send({ path: '/vine/', mode: 'navigate', resultingClientId: 'V' });
  await (await v.send({ path: '/kit/save.js', clientId: 'V' })).text(); await v.settle();
  assert.equal(await cache.get(`${SITE}/kit/save.js`).clone().text(), 'better');
});

test('on by default only in Chrome-family browsers; Safari, iOS browsers and Firefox stay opt-in', () => {
  const store = c => ({ getItem: k => (k === 'kit:offline' ? c : null) });
  const UA = {
    safari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Safari/605.1.15',
    iosChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0 Mobile/15E148 Safari/604.1',
    iosFirefox: 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/140.0 Mobile/15E148 Safari/605.1.15',
    chrome: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36',
    edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0',
    firefox: 'Mozilla/5.0 (Android 15; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0',
  };
  const loc = new URL('https://pocketpicnic.party/');
  for (const k of ['safari', 'iosChrome', 'iosFirefox', 'firefox']) {
    assert.equal(byDefault({ userAgent: UA[k] }), false, k);
    assert.equal(allowed(loc, { userAgent: UA[k] }, store(null), true), false, k);
    assert.equal(allowed(loc, { userAgent: UA[k] }, store('1'), true), true, k + ' opted in');
  }
  for (const k of ['chrome', 'edge']) {
    assert.equal(byDefault({ userAgent: UA[k] }), true, k);
    assert.equal(allowed(loc, { userAgent: UA[k] }, store(null), true), true, k);
    assert.equal(allowed(loc, { userAgent: UA[k] }, store('0'), true), false, k + ' opted out');
  }
});
