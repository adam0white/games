import { test } from 'node:test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

// No server runs. Cloudflare's DurableObject base is replaced; routing and room code are real.
test('mode routing, protocol guards, metrics isolation and same-round recovery', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const root = new URL('../', import.meta.url).pathname;
  let source = fs.readFileSync(root + 'src/index.mjs', 'utf8');
  source = source.replace(/export \{ (Room|Directory|Arena|ArenaMatch) \} from '[^']+';\n/g, '').replace(/from '([^']+)';/g, (_, spec) => `from '${pathToFileURL(root + 'src/' + spec).href}';`);
  const worker = (await import('data:text/javascript,' + encodeURIComponent(source))).default;
  const calls = [], points = [];
  const env = { LOADTEST_KEY: 'test-key', METRICS: { writeDataPoint: x => points.push(x) }, ROOM: {
   idFromName: name => name,
   get: name => ({ fetch: async req => { calls.push(['room', name, new URL(req.url).searchParams]); return new Response('joined'); } }),
   getByName: name => ({ stats: async () => { calls.push(['stats', name]); return {}; } }),
  }, DIRECTORY: { getByName: name => ({
   assign: async () => { calls.push(['dir', name]); return 'enam-0'; },
   metrics: async () => { calls.push(['metrics', name]); return []; },
   list: async () => { calls.push(['list', name]); return []; },
   report: async () => {},
  }) } };
  const ctx = { waitUntil: p => p };
  for (const [base, socket, mode] of [
    ...['classic', 'feast', 'rush', 'haul', 'haul-practice'].map(mode => ['/crumbwar', '/crumbwar/play', mode]),
    ...['haul', 'haul-practice'].map(mode => ['/haul', '/haul/socket', mode]),
  ]) {
   calls.length = 0;
   let r = await worker.fetch(new Request(`https://game.test${socket}?mode=${mode}&lt=test-key`, { headers: { Upgrade: 'websocket' } }), env, ctx);
   assert.equal(r.status, 200);
   assert.deepEqual(calls[0], ['dir', mode === 'classic' ? 'dir:enam' : `dir:${mode}:enam`]);
   assert.equal(calls[1][1], mode === 'classic' ? 'enam-0' : `${mode}:enam-0`);
   assert.equal(calls[1][2].get('name'), 'enam-0');
   assert.equal(calls[1][2].get('mode'), mode);
   calls.length = 0;
   r = await worker.fetch(new Request(`https://game.test${base}/api/metrics?mode=${mode}&lt=test-key`), env, ctx);
   assert.equal((await r.json()).mode, mode);
   assert.equal(calls.length, 7);
   assert.ok(calls.every(([, name]) => mode === 'classic' ? /^dir:[a-z]+$/.test(name) : name.startsWith(`dir:${mode}:`)));
   calls.length = 0;
   await worker.fetch(new Request(`https://game.test${base}/api/status?mode=${mode}&lt=test-key&room=enam-0`), env, ctx);
   assert.equal(calls[0][1], mode === 'classic' ? 'enam-0' : `${mode}:enam-0`);
  }
  for (const [from, to, dest] of [
    ['/haul?lang=tr', '/haul/?lang=tr'],
    ['/crumbwar/haul?lang=tr', '/haul/?lang=tr'],
    ['/crumbwar/haul/', '/haul/', 'document'],
    ['/crumbwar/duels/haul/?lang=tr#invite=test', '/haul/?lang=tr#invite=test', 'document'],
    ['/crumbwar/haul/', '/haul/play/', 'empty'],
    ['/crumbwar/haul/?queued=1', '/haul/play/?queued=1', 'iframe'],
    ['/crumbwar/haul/haul.js', '/haul/legacy-entry.js?entry=play', 'script'],
    ['/crumbwar/duels/haul/lobby.js', '/haul/legacy-entry.js?entry=lobby', 'script'],
    ['/crumbwar/duels/haul/transport.js', '/haul/ranked-transport.js', 'script'],
    ['/crumbwar/duels/ratings.js', '/haul/ratings.js', 'script'],
  ]) {
    const response = await worker.fetch(new Request('https://game.test' + from, {
      headers: dest ? { 'Sec-Fetch-Dest': dest } : {},
    }), env, ctx);
    assert.equal(response.status, 301, from);
    assert.equal(response.headers.get('Location'), 'https://game.test' + to, from);
  }
  for (const prefix of ['/haul/api/arena/', '/crumbwar/api/arena/haul/']) {
    const rankedEnv = { ARENA: { getByName: () => ({ board: () => [] }) } };
    const res = await worker.fetch(new Request('https://game.test' + prefix + 'board'), rankedEnv, ctx);
    assert.deepEqual(await res.json(), { board: [] });
  }
  assert.equal((await worker.fetch(new Request('https://game.test/haul/api/metrics?lt=test-key'), env, ctx)).status, 200);
  assert.equal((await worker.fetch(new Request('https://game.test/haul/socket?mode=feast'), env, ctx)).status, 400);
  calls.length = 0;
  const bad = await worker.fetch(new Request('https://game.test/crumbwar/play?mode=unknown', { headers: { Upgrade: 'websocket' } }), env, ctx);
  assert.equal(bad.status, 400);
  assert.equal(calls.length, 0);
  
  let roomSource = fs.readFileSync(root + 'src/room.mjs', 'utf8').replace("import { DurableObject } from 'cloudflare:workers';", 'class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }').replace(/from '([^']+)';/g, (_, spec) => `from '${pathToFileURL(root + 'src/' + spec).href}';`);
  const { Room } = await import('data:text/javascript,' + encodeURIComponent(roomSource));
  const sqlCalls = [];
  const roomCtx = { getWebSockets: () => [], waitUntil: p => p, storage: { sql: { exec: (...args) => { sqlCalls.push(args); return { toArray: () => [] }; } } } };
  const reports = [];
  const roomEnv = { DIRECTORY: { getByName: name => ({ report: async (...args) => reports.push([name, ...args]) }) } };
  const { PROTO } = await import(pathToFileURL(root + 'public/crumbwar/shared/config.js'));
  for (const mode of ['classic', 'feast', 'rush']) {
   const room = new Room(roomCtx, roomEnv);
   const rejected = await room.fetch(new Request(`https://room/?mode=${mode}&name=enam-0&v=${PROTO + 1}`));
   assert.equal(rejected.status, 421);
   assert.equal(room.mode, mode);
   assert.equal(reports.at(-1)[0], mode === 'classic' ? 'dir:enam' : `dir:${mode}:enam`);
   assert.equal(reports.at(-1)[1], 'enam-0');
   assert.equal((await room.fetch(new Request(`https://room/?mode=${mode === 'classic' ? 'feast' : 'classic'}`))).status, 421);
   assert.equal((await room.fetch(new Request('https://room/?mode=unknown'))).status, 400);
  }
  
  const sim = await import(pathToFileURL(root + 'src/sim.mjs'));
  const ghostRoom = new Room(roomCtx, roomEnv);
  ghostRoom.mode = 'feast'; ghostRoom.name = 'enam-0'; ghostRoom.world = sim.createWorld(19, 'feast');
  const ant = sim.addAnt(ghostRoom.world, 0, false, 1, 2);
  Object.assign(ant, { mass: 40, rank: 3, bestRank: 4, goal: { kind: 'deliver', progress: 2 } });
  const socket = {};
  ghostRoom.clients.set(socket, { ant, token: 'resume-token' });
  ghostRoom.drop(socket);
  const ghost = ghostRoom.ghosts.get('resume-token');
  assert.equal(ghost.ant, ant, 'the room keeps simulating its disconnected ant');
  assert.deepEqual([ant.mass, ant.rank, ant.bestRank, ant.goal], [40, 3, 4, { kind: 'deliver', progress: 2 }]);
  ghostRoom.world.round++;
  const oldRound = await ghostRoom.fetch(new Request('https://room/?mode=feast&name=enam-0&explicit=1&resume=resume-token'));
  assert.equal(oldRound.status, 410, 'old round progress cannot resume into the new round');
  assert.equal(ghostRoom.world, null, 'a paused room releases the prior round');
});

test('NEW hosts both games and OLD routes only the carry and compatibility paths', () => {
  const configText = fs.readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
  const config = JSON.parse(configText.replace(/^\s*\/\/.*$/gm, ''));
  const routes = config.routes.map(route => route.pattern);
  for (const suffix of ['/haul', '/haul/*', '/crumbwar', '/crumbwar/*']) {
    assert.ok(routes.includes('pocketpicnic.party' + suffix), suffix);
    assert.ok(!routes.includes('play.adamwhite.work' + suffix), suffix);
  }
  // Match the path and query as Cloudflare does. Page aliases which also served a shell are checked below.
  const matches = (host, path) => routes.some(pattern => pattern.endsWith('*') ?
    (host + path).startsWith(pattern.slice(0, -1)) : host + path === pattern);
  for (const path of ['/haul', '/haul/?src=friend', '/haul/index.html', '/crumbwar', '/crumbwar/?mode=rush',
    '/crumbwar/feast/', '/crumbwar/rush/']) assert.equal(matches('play.adamwhite.work', path), false, path);
  for (const path of ['/haul?src=friend', '/crumbwar?mode=rush']) assert.equal(matches('pocketpicnic.party', path), true, path);
  for (const path of ['/haul/api/arena/status', '/crumbwar/api/arena/haul/play?match=x&v=7', '/haul/socket?mode=haul',
    '/crumbwar/play?mode=rush', '/haul/play/?queued=1', '/haul/play/haul.js', '/crumbwar/haul/haul.js',
    '/crumbwar/duels/haul/lobby.js', '/crumbwar/duels/ratings.js', '/haul/lobby.js', '/haul/human-check.js',
    '/crumbwar/shared/version.js', '/crumbwar/api/health', '/haul/carry/', '/haul/carry/page.js', '/haul/carry.js',
    '/haul/carry-protocol.js']) assert.equal(matches('play.adamwhite.work', path), true, path);
  for (const path of ['/haul', '/haul/socket', '/haul/api/*', '/crumbwar/play', '/crumbwar/api/*']) {
    assert.ok(config.assets.run_worker_first.includes(path), path);
  }
  const headers = fs.readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');
  const blocks = Object.fromEntries(headers.trim().split(/\n\s*\n/).map(rule => {
    const [path, ...lines] = rule.split('\n');
    return [path, lines.join('\n')];
  }));
  assert.match(blocks['/crumbwar/*'], /X-Robots-Tag: noindex/i);
  assert.doesNotMatch(blocks['/haul/*'], /noindex/i);
  assert.match(blocks['https://pocketpicnic.party/haul/*'], /X-Robots-Tag: noindex/i);
  assert.match(blocks['/haul/carry/*'], /Cache-Control: no-store/);
  assert.match(blocks['/haul/carry/*'], /X-Robots-Tag: noindex/);
  assert.match(blocks['/haul/carry/*'], /Referrer-Policy: no-referrer/);
  assert.match(blocks['/haul/carry/*'], /script-src 'self'; connect-src 'self'/);
  assert.match(blocks['/haul/carry/*'], /frame-ancestors 'none'/);
  assert.match(blocks['/haul/*'], /frame-src 'self'/);
  assert.match(blocks['/haul/*'], /frame-ancestors 'self'/);
  for (const page of ['haul', 'haul/play', 'crumbwar', 'crumbwar/feast', 'crumbwar/rush']) {
    const html = fs.readFileSync(new URL(`../public/${page}/index.html`, import.meta.url), 'utf8');
    assert.ok(html.includes(`rel="canonical" href="https://pocketpicnic.party/${page}/"`), page);
    assert.ok(html.includes(`property="og:url" content="https://pocketpicnic.party/${page}/"`), page);
    assert.ok(html.includes(`property="og:image" content="https://pocketpicnic.party/${page.split('/')[0]}/share.jpg"`), page);
    assert.ok(html.includes('property="og:site_name" content="Pocket Picnic Party"'), page);
    assert.ok(!html.includes('play.adamwhite.work'), page);
  }
});

test('OLD navigation reaches games-static while the old ranked fetch and iframe still get game HTML', async t => {
  const url = new URL('../src/index.mjs', import.meta.url);
  const source = fs.readFileSync(url, 'utf8').replace(/export \{ (Room|Directory|Arena|ArenaMatch) \} from '[^']+';\n/g, '')
    .replace(/from '([^']+)';/g, (_, spec) => `from '${new URL(spec, url).href}';`);
  const worker = (await import('data:text/javascript,' + encodeURIComponent(source))).default;
  const old = 'https://play.adamwhite.work', next = 'https://pocketpicnic.party';
  const custom = t.mock.method(globalThis, 'fetch', async request => new Response('games-static', { headers: { 'X-Path': new URL(request.url).pathname } }));
  const env = { ASSETS: { fetch: request => new Response(request.method === 'HEAD' ? null : 'game HTML') } };
  const get = (path, dest, origin = old) => worker.fetch(new Request(origin + path, { headers: { 'Sec-Fetch-Dest': dest } }), env);
  for (const path of ['/haul/play/', '/crumbwar/haul/', '/crumbwar/duels/haul/index.html']) {
    assert.equal(await (await get(path + '?src=friend', 'document')).text(), 'games-static');
  }
  for (const [path, dest] of [['/haul/play/', 'empty'], ['/haul/play/?queued=1', 'iframe']]) {
    const response = await get(path, dest);
    assert.equal(await response.text(), 'game HTML');
    assert.match(response.headers.get('Vary'), /Sec-Fetch-Dest/);
  }
  const alias = await get('/crumbwar/haul/?queued=1', 'iframe');
  assert.equal(alias.headers.get('Location'), old + '/haul/play/?queued=1');
  for (const base of ['/haul', '/crumbwar']) {
    assert.equal((await get(base + '?src=friend', 'document', next)).headers.get('Location'), next + base + '/?src=friend');
  }
  assert.equal(await (await get('/hauler/?src=friend', 'document', next)).text(), 'games-static');
  assert.equal(custom.mock.callCount(), 4);
  for (const origin of [next, 'https://other.test']) {
    const head = await worker.fetch(new Request(old + '/haul/carry/', { method: 'HEAD', headers: { Origin: origin } }), env);
    assert.equal(head.headers.get('Access-Control-Allow-Origin'), origin === next ? next : null);
  }
});

test('legacy entry modules rescue partly loaded pages and hand a running ranked lobby its game exports', async t => {
  // Execute the real entry module. Only the game body is stubbed because it
  // needs a full game DOM. A previously loaded lobby awaits haulReady, then
  // calls start(), and later finishDuel() on the same module.
  const entry = fs.readFileSync(new URL('../public/haul/legacy-entry.js', import.meta.url), 'utf8');
  const game = 'data:text/javascript,' + encodeURIComponent(
    "export const haulReady = Promise.resolve('ready'), start = () => 'started', finishDuel = () => 'finished';");
  const source = entry.replace("import('./play/haul.js')", 'import(' + JSON.stringify(game) + ')');
  const visits = [];
  const oldLocation = Object.getOwnPropertyDescriptor(globalThis, 'location');
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  t.after(() => {
    if (oldLocation) Object.defineProperty(globalThis, 'location', oldLocation); else delete globalThis.location;
    if (oldWindow) Object.defineProperty(globalThis, 'window', oldWindow); else delete globalThis.window;
  });
  for (const [page, module, framed, expected] of [
    ['/crumbwar/duels/haul/', 'lobby', false, '/haul/'],
    ['/crumbwar/haul/', 'play', false, '/haul/'],
    ['/crumbwar/haul/', 'play', true, '/haul/play/'],
    ['/crumbwar/duels/haul/', 'play', false, null],
  ]) {
    globalThis.window = {};
    window.top = framed ? {} : window;
    globalThis.location = { pathname: page, search: '?lang=tr&queued=1', hash: '#invite=test', replace: url => visits.push(url) };
    visits.length = 0;
    const moduleUrl = 'https://game.test/haul/legacy-entry.js?entry=' + module;
    const loaded = source.replace('import.meta.url', JSON.stringify(moduleUrl));
    const entryModule = await import('data:text/javascript,' + encodeURIComponent(loaded) + '#' + page + framed);
    if (expected) {
      assert.deepEqual(visits, [expected + location.search + location.hash]);
    } else {
      assert.deepEqual(visits, []);
      assert.equal(await entryModule.haulReady, 'ready');
      assert.equal(entryModule.start(), 'started');
      assert.equal(entryModule.finishDuel(), 'finished');
    }
  }
});

// Anti-cheat round 2 (DECISIONS.md, "Anti-cheat, round 2"). On wrangler dev, 20 sockets with ?room=zz..-n and any
// resume token created 20 Room objects, each with its own SQLite file. Only <region>-<n> names reach a room now.
test('anti-cheat round 2: a resume names only a region room, and health reads are limited per address', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const root = new URL('../', import.meta.url).pathname;
  let source = fs.readFileSync(root + 'src/index.mjs', 'utf8');
  source = source.replace(/export \{ (Room|Directory|Arena|ArenaMatch) \} from '[^']+';\n/g, '').replace(/from '([^']+)';/g, (_, spec) => `from '${pathToFileURL(root + 'src/' + spec).href}';`);
  const worker = (await import('data:text/javascript,' + encodeURIComponent(source))).default;
  const rooms = [], counts = new Map();
  let alertReads = 0;
  const env = { ROOM: { idFromName: name => name, get: name => ({ fetch: async () => { rooms.push(name); return new Response('joined'); } }) },
    DIRECTORY: { getByName: () => ({ assign: async () => 'enam-0', report: async () => {}, alerts: async () => { alertReads++; return []; } }) },
    JOIN_LIMIT: { limit: async ({ key }) => { counts.set(key, (counts.get(key) ?? 0) + 1); return { success: counts.get(key) <= 60 }; } } };
  const ctx = { waitUntil: p => p };
  const socket = room => worker.fetch(new Request(`https://game.test/haul/socket?mode=haul&v=7&room=${room}&resume=0123456789abcdef`,
    { headers: { Upgrade: 'websocket', Origin: 'https://game.test', 'CF-Connecting-IP': '198.51.100.' + rooms.length } }), env, ctx);
  await socket('zzzzz-999');
  assert.deepEqual(rooms, ['haul:enam-0'], 'an unknown prefix is assigned by the directory, not created by name');
  await socket('weur-3');
  assert.equal(rooms.at(-1), 'haul:weur-3');
  for (const number of ['1000', '99999']) {
    await socket('weur-' + number);
    assert.equal(rooms.at(-1), 'haul:weur-' + number);
  }
  await socket('weur-100000');
  assert.equal(rooms.at(-1), 'haul:enam-0');
  const ip = { 'CF-Connecting-IP': '198.51.100.200' }, health = [];
  for (let n = 0; n < 61; n++) health.push((await worker.fetch(new Request('https://game.test/haul/api/health', { headers: ip }), env, ctx)).status);
  assert.equal(alertReads, 60);
  assert.equal(health.at(-1), 429);
  env.JOIN_LIMIT = { limit: async () => { throw new Error('limiter down'); } };
  assert.equal((await worker.fetch(new Request('https://game.test/haul/api/health', { headers: ip }), env, ctx)).status, 200);
});

test('health and socket joins apply their rate limits to IPv6 prefixes', async () => {
  const url = new URL('../src/index.mjs', import.meta.url);
  const source = fs.readFileSync(url, 'utf8').replace(/export \{ (Room|Directory|Arena|ArenaMatch) \} from '[^']+';\n/g, '')
    .replace(/from '([^']+)';/g, (_, spec) => `from '${new URL(spec, url).href}';`);
  const worker = (await import('data:text/javascript,' + encodeURIComponent(source))).default;
  const seen = new Set();
  const env = {
    JOIN_LIMIT: { limit: ({ key }) => { const success = !seen.has(key); seen.add(key); return { success }; } },
    DIRECTORY: { getByName: () => ({ alerts: () => [], assign: () => 'enam-0', report: async () => {} }) },
    ROOM: { idFromName: name => name, get: () => ({ fetch: () => new Response('joined') }) },
  };
  for (const path of ['/haul/api/health', '/crumbwar/play']) {
    const statuses = [];
    for (const ip of ['2001:db8::1', '2001:0DB8:0:0:abcd::2', '2001:db8:0:1::1']) {
      const request = new Request('https://game.test' + path, {
        headers: { Upgrade: 'websocket', Origin: 'https://game.test', 'CF-Connecting-IP': ip },
      });
      statuses.push((await worker.fetch(request, env, { waitUntil() {} })).status);
    }
    assert.deepEqual(statuses, [200, 429, 200], path);
  }
});

// Sweep 2026-12-02: the Room constructor made its `mark` table, so a resume for any well-formed room name the directory
// never issued left storage behind. The table is now made by the first mark of a running room.
test('a room nobody joined stores nothing; a running room still leaves its mark', async () => {
  const { DatabaseSync } = await import('node:sqlite'), { Room } = await import('./helpers/room.mjs');
  const db = new DatabaseSync(':memory:'), tables = () => db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(r => r.name);
  const sql = { exec: (q, ...b) => { const st = db.prepare(q); const rows = /^\s*SELECT/i.test(q) ? st.all(...b) : (st.run(...b), []); return { toArray: () => rows }; } };
  const alerts = [], ctx = { getWebSockets: () => [], acceptWebSocket() {}, waitUntil() {}, storage: { sql } };
  const env = { VERSION: { id: 'v1' }, DIRECTORY: { getByName: () => ({ report: async () => {}, alert: async (...a) => { alerts.push(a[0]); } }) } };
  const room = new Room(ctx, env);
  for (const mode of ['classic', 'haul']) await room.fetch(new Request(`https://room/?name=weur-77&mode=${mode}&resume=0123456789abcdef&explicit=1`)).catch(() => {});
  assert.deepEqual(tables(), [], 'no table for a room nobody joined');
  const running = new Room(ctx, env); running.name = 'weur-77'; running.mode = 'classic'; running.world = {}; running.mark();
  assert.deepEqual(tables(), ['mark']);
  new Room(ctx, { ...env, VERSION: { id: 'v2' } });
  assert.deepEqual(alerts, [], 'a redeploy is logged, not alerted');
  assert.deepEqual(db.prepare('SELECT COUNT(*) AS c FROM mark').get().c, 0, 'the mark was read and cleared');
});

test('metrics name a region whose directory failed and log it', async t => {
  const root = new URL('../', import.meta.url).pathname;
  let source = fs.readFileSync(root + 'src/index.mjs', 'utf8');
  source = source.replace(/export \{ (Room|Directory|Arena|ArenaMatch) \} from '[^']+';\n/g, '').replace(/from '([^']+)';/g, (_, spec) => `from '${pathToFileURL(root + 'src/' + spec).href}';`);
  const worker = (await import('data:text/javascript,' + encodeURIComponent(source) + '%0A//metrics-missing')).default;
  const errors = t.mock.method(console, 'error', () => {});
  const env = { LOADTEST_KEY: 'test-key', METRICS: { writeDataPoint: () => {} }, DIRECTORY: { getByName: name => ({ metrics: async () => { if (name === 'dir:enam') throw new Error('storage down'); return []; } }) } };
  const body = await (await worker.fetch(new Request('https://game.test/crumbwar/api/metrics?lt=test-key'), env, { waitUntil: p => p })).json();
  assert.deepEqual(body.missing, ['enam']);
  assert.ok(errors.mock.calls.some(c => c.arguments[1] === 'enam'));
});
