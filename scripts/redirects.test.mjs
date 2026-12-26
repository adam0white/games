import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandler, ROOT_ICONS } from '../src/worker.mjs';
import { Script, runInNewContext } from 'node:vm';
import { validateRegistry } from './lib.mjs';
import { archivedHosts, labMoved, pageMoved, playHost, secondHost } from '../worker-settings.mjs';
import { existsSync } from 'node:fs';

const base = { source: { repository: 'https://github.com/adam0white/rope', commit: 'a'.repeat(40) }, saveSchema: 'v1' };
const games = [{ ...base, slug: 'rope', legacyOrigin: 'https://rope.adamwhite.work', redirectEnabled: true, verifiedRelease: 'b'.repeat(40) }, { ...base, slug: 'other', legacyOrigin: 'https://off.adamwhite.work', redirectEnabled: false }];
const handler = createHandler(games);
const assets = { ASSETS: { fetch: () => new Response('asset') } };
const get = url => handler.fetch(new Request(url), assets);
test('routes only enabled origins and preserves path and query', async () => {
  const response = await get('https://rope.adamwhite.work/a/b?x=1');
  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), 'https://play.adamwhite.work/rope/a/b?x=1');
  assert.equal((await get('https://off.adamwhite.work/a')).status, 404);
  assert.equal((await get('https://unknown.example/a')).status, 404);
  assert.equal((await get('https://rope.adamwhite.work//evil.example/x')).headers.get('location'), 'https://play.adamwhite.work/rope//evil.example/x');
});
test('play root is the all-games page and game paths reach assets', async () => {
  // The root is answered with the asset in experiments/all/, with no redirect; the address that page held goes to the root.
  const seen = [];
  const hub = { ASSETS: { fetch: request => { seen.push(new URL(request.url).pathname + new URL(request.url).search); return new Response('hub'); } } };
  for (const path of ['/', '/?x=1']) {
    const response = await handler.fetch(new Request(`https://play.adamwhite.work${path}`), hub);
    assert.equal(response.status, 200, path);
    assert.equal(await response.text(), 'hub', path);
  }
  assert.deepEqual(seen, ['/all/', '/all/?x=1']);
  for (const [from, to] of Object.entries({ '/all/': '/', '/all': '/', '/all/?x=1': '/?x=1' })) {
    const response = await get(`https://play.adamwhite.work${from}`);
    assert.equal(response.status, 302, from);
    assert.equal(response.headers.get('location'), `https://play.adamwhite.work${to}`, from);
  }
  // Files beside the page and look-alike names are still assets.
  for (const path of ['/all/NOTES.md', '/all-x/', '/alley/']) assert.equal(await (await get(`https://play.adamwhite.work${path}`)).text(), 'asset', path);
  assert.equal(await (await get('https://play.adamwhite.work/rope/')).text(), 'asset');
});
test('the retired experiments page goes to the root and keeps the query', async () => {
  const play = 'https://play.adamwhite.work';
  const live = createHandler(games, [], ['all', 'experiments', 'rope']);
  const seen = [];
  const env = { ASSETS: { fetch: request => { seen.push(new URL(request.url).pathname); return new Response('asset'); } } };
  for (const [path, target] of Object.entries({
    '/experiments': '/', '/experiments/': '/', '/experiments/?lang=tr&src=friend': '/?lang=tr&src=friend',
    '/experiments/index.html?lang=en': '/?lang=en',
  })) {
    const response = await live.fetch(new Request(play + path), env);
    assert.equal(response.status, 302, path);
    assert.equal(response.headers.get('location'), play + target, path);
  }
  assert.deepEqual(seen, [], 'the old page is never served from assets');
  assert.equal(await (await live.fetch(new Request(`${play}/experiments/catalog.js`), env)).text(), 'asset');
  assert.deepEqual(seen, ['/experiments/catalog.js']);
  assert.equal((await get('https://rope.adamwhite.work/experiments/')).headers.get('location'), `${play}/rope/experiments/`);
});
test('icons a browser asks for at the root are the root page\'s icons', async () => {
  // dist/ has no files at its top level, so with the real top-level list these were 404s (seen live, 2026-12-01).
  const live = createHandler(games, [], ['all', 'rope']), seen = [];
  const env = { ASSETS: { fetch: request => { seen.push(new URL(request.url).pathname); return new Response('icon'); } } };
  for (const [path, file] of Object.entries({ '/favicon.ico': '/all/favicon.ico', '/apple-touch-icon.png': '/all/apple-touch-icon.png', '/apple-touch-icon-precomposed.png': '/all/apple-touch-icon.png' })) {
    seen.length = 0;
    const response = await live.fetch(new Request(`https://play.adamwhite.work${path}`), env);
    assert.equal(response.status, 200, path);
    assert.deepEqual(seen, [file], path);
  }
  // The files they point at are in the root page's folder (the mock above would pass a missing one).
  for (const file of new Set(Object.values(ROOT_ICONS))) assert.ok(existsSync(new URL(`../experiments/all/${file}`, import.meta.url)), file);
  // Other root names stay probes.
  assert.equal((await live.fetch(new Request('https://play.adamwhite.work/favicon.png'), env)).status, 404);
});
test('old experiment links move permanently to the top level and keep the query', async () => {
  const cases = {
    '/proto/lantern/?x=1': '/lantern/?x=1', '/proto/lantern/': '/lantern/', '/proto/kit/save.js': '/kit/save.js',
    '/proto/lab/thankful/?a=b&c=d': '/lab/thankful/?a=b&c=d', '/proto/': '/', '/proto': '/', '/proto?x=1': '/?x=1',
    '/proto//evil.example/x': '//evil.example/x',
  };
  for (const [from, to] of Object.entries(cases)) {
    const response = await get(`https://play.adamwhite.work${from}`);
    assert.equal(response.status, 301, from);
    assert.equal(response.headers.get('location'), `https://play.adamwhite.work${to}`, from);
  }
  // Only the exact /proto segment moves; new paths and look-alikes reach the assets.
  for (const path of ['/lantern/', '/small/thankful/', '/kit/save.js', '/protocol/', '/proto-x/']) assert.equal(await (await get(`https://play.adamwhite.work${path}`)).text(), 'asset', path);
  // Another origin never gets this redirect.
  assert.equal((await get('https://rope.adamwhite.work/proto/lantern/')).headers.get('location'), 'https://play.adamwhite.work/rope/proto/lantern/');
});
test('a lab page that left the lab sends its old address on, with the query, by a 302', async () => {
  const cases = {
    '/lab/night-vine/?lang=tr': '/vine/?lang=tr', '/lab/ant-creatures/?lang=tr': '/ant-promotion/?look=4&lang=tr', '/lab/ant-creatures/': '/ant-promotion/?look=4', '/lab/night-flock-2/': '/flock/', '/lab/night-flock-2': '/flock/',
    '/lab/lantern-echo/echo.js': '/lantern/', '/lab/ant-nest/?a=b&c=d': '/ant-promotion/?a=b&c=d', '/lab/boat-b/': '/',
    // The small games (2026-11-25): shared links keep their query (a Paper Pitch room, a Splitlight or Podwire daily,
    // the way back to the home); a deeper path goes to the page, as for every moved name.
    '/lab/night-sand/?lang=tr': '/small/night-sand/?lang=tr', '/lab/thankful/': '/small/thankful/', '/lab/pitch/?room=ABCD': '/small/pitch/?room=ABCD',
    '/lab/night-splitlight/?daily&day=2026-11-25': '/small/night-splitlight/?daily&day=2026-11-25', '/lab/night-podwire/?daily': '/small/night-podwire/?daily',
    '/lab/wild-pour/?from=small&lang=tr': '/small/wild-pour/?from=small&lang=tr', '/lab/night-sand/words.js': '/small/night-sand/', '/lab/ring': '/small/ring/',
    // /lab/ retired (2026-11-28): the old index and any unknown name go to the all-games page. Pass the Flame A and B
    // are one mode of Lantern (2026-11-29): a shared flame link keeps its query after the mode's own, at both old addresses.
    '/lab/flame-a/': '/lantern/?mode=flame', '/lab/flame-b/?flame=1.abc&lang=tr': '/lantern/?mode=flame&flame=1.abc&lang=tr',
    '/flame-a/': '/lantern/?mode=flame', '/flame-a': '/lantern/?mode=flame', '/flame-a/main.js': '/lantern/?mode=flame', '/flame-b/?flame=1.23.64.41200.93ci.Sam*1840~pw2m1ui0': '/lantern/?mode=flame&flame=1.23.64.41200.93ci.Sam*1840~pw2m1ui0',
    '/lab/cinderhill-battle/main.js': '/cinderhill/', '/lab/cinderhill-tournament': '/cinderhill/',
    // Folded into Cinderhill the same day: the addresses they held for a few hours go to the game too.
    '/cinderhill-battle/': '/cinderhill/', '/cinderhill-tournament/main.js?x=1': '/cinderhill/?x=1', '/cinderhill-battle': '/cinderhill/',
    '/war': '/cinderhill/', '/war/': '/cinderhill/', '/war/?room=ABCD&side=1': '/cinderhill/?room=ABCD&side=1',
    // Folded with no parent game (2026-11-29): the all-games page, query kept.
    '/holdstill/': '/watch/', '/holdstill/?lang=tr': '/watch/?lang=tr',
    // Archived on 2026-12-26: the page, its files and a friend's old race link go to the small games.
    '/fixit/': '/small/', '/fixit': '/small/', '/fixit/main.js': '/small/', '/fixit/?race=8.nonsense&lang=tr': '/small/?race=8.nonsense&lang=tr',
    '/otterbend/': '/', '/otterbend/?lang=tr': '/?lang=tr',
    '/nightshift/': '/', '/boat/?lang=tr': '/?lang=tr', '/breath/main.js': '/', '/matchmaker': '/',
    '/lab/': '/', '/lab': '/', '/lab/?x=1': '/?x=1', '/lab/thankfully/': '/', '/lab/night-vine-x/a.js': '/', '/lab//evil.example/': '/', '/lab/pisti/': '/', '/lab/night-kite/?x=1': '/?x=1',
  };
  for (const [from, to] of Object.entries(cases)) {
    const response = await get(`https://play.adamwhite.work${from}`);
    assert.equal(response.status, 302, from);
    assert.equal(response.headers.get('location'), `https://play.adamwhite.work${to}`, from);
  }
  // Look-alike names outside /lab/ reach the assets.
  for (const path of ['/flame-ab/', '/small/thankful/', '/labs/night-vine/', '/lab-x/', '/flock/lab/night-vine/']) assert.equal(await (await get(`https://play.adamwhite.work${path}`)).text(), 'asset', path);
  // Every target is a plain path on this site, and nothing is a folder under experiments/lab any more.
  for (const [name, to] of Object.entries(labMoved)) {
    assert.match(to, /^(?:\/|(?:\/[a-z0-9-]+)+\/(?:\?[a-z0-9=&-]+)?)$/, name);
  }
  for (const name of Object.keys(pageMoved)) assert.equal(existsSync(new URL(`../experiments/${name}`, import.meta.url)), false, `${name} is folded: experiments/${name} must not come back`);
  assert.equal(existsSync(new URL('../experiments/lab', import.meta.url)), false, '/lab/ is retired: experiments/lab must not come back');
});
test('Intern and all five trial addresses lead to the Fox and keep the query', async () => {
  const site = `https://${secondHost}`;
  const live = createHandler(games, [], ['all', 'fox']);
  const open = path => live.fetch(new Request(site + path, { headers: { Accept: 'text/html' } }), assets);
  for (const slug of ['intern', 'intern-lamp', 'intern-water', 'intern-shadow', 'fox-moon', 'fox-late']) {
    for (const path of [`/${slug}`, `/${slug}/`, `/${slug}/index.html?lang=tr&src=friend`]) {
      const response = await open(path);
      assert.equal(response.status, 302, path);
      assert.equal(response.headers.get('location'), `${site}/fox/${new URL(site + path).search}`, path);
    }
  }
  assert.equal(await (await open('/fox/')).text(), 'asset');
  assert.equal((await open('/intern-x/')).status, 404);
});
test('the five closed story games lead to their save exports with the query', async () => {
  const site = `https://${secondHost}`;
  const live = createHandler(games, [], ['all', 'saves']);
  live.now = () => Date.parse('2026-12-16T00:00:00Z');
  const navigate = url => live.fetch(new Request(url, { headers: { Accept: 'text/html' } }), assets);
  for (const slug of ['smallworks', 'neighbours', 'lefthand', 'warren', 'word']) {
    const target = `/saves/${slug}/`;
    for (const path of [`/${slug}`, `/${slug}/`, `/${slug}/saves/?src=friend`]) {
      const response = await navigate(site + path);
      assert.equal(response.status, 302, path);
      assert.equal(response.headers.get('location'), site + target + new URL(site + path).search, path);
    }
    assert.equal(await (await navigate(site + target)).text(), 'asset');
    assert.ok(existsSync(new URL(`../experiments${target}index.html`, import.meta.url)), target);
    // During handoff, old-origin page requests must read their own storage before the redirect on the new host.
    const handoff = await navigate(`https://${playHost}/${slug}/`);
    assert.equal(handoff.status, 200);
    assert.match(await handoff.text(), /\/kit\/move-page\.js/);
  }
  assert.equal((await navigate(site + '/wordplay/')).status, 404);
});
test('old service worker is a same-origin non-cacheable tombstone', async () => {
  const response = await get('https://rope.adamwhite.work/sw.js');
  assert.match(response.headers.get('content-type'), /javascript/);
  assert.match(response.headers.get('cache-control'), /no-store/);
  assert.equal(response.headers.get('service-worker-allowed'), '/');
  const script = await response.text();
  assert.doesNotThrow(() => new Script(script));
  assert.match(script, /skipWaiting/); assert.match(script, /unregister/); assert.match(script, /client\.navigate/);
});
test('registry activation requires a verified owned exact origin', () => {
  const registry = { hfVersion: '4.17.0', games: [{ ...games[0] }] };
  assert.doesNotThrow(() => validateRegistry(registry));
  for (const patch of [{ verifiedRelease: undefined }, { verifiedRelease: 'bad' }, { verifiedRelease: ['b'.repeat(40)] }, { legacyOrigin: undefined }, { legacyOrigin: 'https://example.com' }, { legacyOrigin: 'https://human.adamwhite.work' }, { legacyOrigin: 'https://rope.adamwhite.work/' }, { legacyOrigin: 'https://rope.adamwhite.work:443' }, { legacyOrigin: 'http://rope.adamwhite.work' }]) {
    assert.throws(() => validateRegistry({ ...registry, games: [{ ...games[0], ...patch }] }));
  }
});
test('tombstone unregisters and navigates every matching window despite one failure', async () => {
  const response = await get('https://rope.adamwhite.work/sw.js');
  const handlers = {}, navigations = [];
  let unregistered = false, skipped = false;
  const clients = [
    { url: 'https://rope.adamwhite.work/first?x=1#memory', navigate: async url => { navigations.push(url); throw new Error('window closed'); } },
    { url: 'https://rope.adamwhite.work/second?file=1', navigate: async url => navigations.push(url) },
    { url: 'https://hearsay.adamwhite.work/foreign', navigate: async () => assert.fail('foreign window navigated') },
    { url: 'https://rope.adamwhite.work//evil.example/x', navigate: async url => navigations.push(url) },
  ];
  runInNewContext(await response.text(), { URL, self: {
    location: { origin: 'https://rope.adamwhite.work' },
    addEventListener: (name, fn) => { handlers[name] = fn; },
    skipWaiting: async () => { skipped = true; },
    registration: { unregister: async () => { unregistered = true; } },
    clients: { matchAll: async () => clients },
  } });
  let pending;
  handlers.install({ waitUntil: promise => { pending = promise; } }); await pending;
  handlers.activate({ waitUntil: promise => { pending = promise; } }); await pending;
  assert.equal(skipped, true); assert.equal(unregistered, true);
  assert.deepEqual(navigations, [
    'https://play.adamwhite.work/rope/first?x=1#memory',
    'https://play.adamwhite.work/rope/second?file=1',
    'https://play.adamwhite.work/rope//evil.example/x',
  ]);
});

test('zone-managed aliases serve only their old worker retirement response', async () => {
  const managed = createHandler([{ ...games[0], redirectMode: 'zone' }]);
  assert.equal((await managed.fetch(new Request('https://rope.adamwhite.work/experiments/'), assets)).status, 404);
  assert.equal((await managed.fetch(new Request('https://rope.adamwhite.work/'), assets)).status, 404);
  const response = await managed.fetch(new Request('https://rope.adamwhite.work/sw.js?update=1'), assets);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /unregister/);
  assert.throws(() => validateRegistry({ hfVersion: '4.17.0', games: [{ ...games[0], redirectMode: 'unknown' }] }), /mode/i);
});


test('the old Small Works host retires its pages and service worker to the save export', async () => {
  const old = 'https://repair.adamwhite.work';
  const destination = `https://${secondHost}/saves/smallworks/`;
  for (const path of ['/', '/experiments/', '/experiments/small-works/', '/experiments/repair-campaign/?lang=tr']) {
    const response = await get(old + path);
    assert.equal(response.status, 302, path);
    assert.equal(response.headers.get('location'), destination + new URL(old + path).search, path);
  }
  const response = await get(old + '/sw.js?update=1');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('cache-control'), /no-store/);
  const handlers = {}, navigations = [];
  let unregistered = false;
  runInNewContext(await response.text(), { URL, self: {
    location: { origin: old },
    addEventListener: (name, fn) => { handlers[name] = fn; },
    registration: { unregister: async () => { unregistered = true; } },
    clients: { matchAll: async () => [{
      url: old + '/experiments/repair-campaign/?lang=tr#chapter',
      navigate: async url => { navigations.push(url); },
    }] },
  } });
  let pending;
  handlers.activate({ waitUntil: promise => { pending = promise; } });
  await pending;
  assert.equal(unregistered, true);
  assert.deepEqual(navigations, [destination + '?lang=tr#chapter']);
});

test('archived game hosts without a save page send every path to the shelf', async () => {
  const hosts = ['oldgame.adamwhite.work'];
  const real = createHandler(games, hosts);
  for (const host of hosts) {
    for (const path of ['/', '/a/b?x=1&y=2', '/sw.js', '/release.json', '//evil.example/x', '/proto/lantern/']) {
      for (const method of ['GET', 'HEAD', 'POST']) {
        const response = await real.fetch(new Request(`https://${host}${path}`, { method }), assets);
        assert.equal(response.status, 302, `${method} ${host}${path}`);
        assert.equal(response.headers.get('location'), 'https://human.adamwhite.work/games/', `${method} ${host}${path}`);
      }
    }
  }
  // A live legacy host still goes to its game, and play.adamwhite.work is unchanged.
  const stairwell = createHandler([{ ...base, slug: 'stairwell', legacyOrigin: 'https://stairwell.adamwhite.work', redirectEnabled: true, verifiedRelease: 'b'.repeat(40) }]);
  const old = await stairwell.fetch(new Request('https://stairwell.adamwhite.work/a?x=1'), assets);
  assert.equal(old.status, 302);
  assert.equal(old.headers.get('location'), 'https://play.adamwhite.work/stairwell/a?x=1');
  assert.equal(await (await stairwell.fetch(new Request('https://play.adamwhite.work/stairwell/'), assets)).text(), 'asset');
  assert.equal(await (await stairwell.fetch(new Request('https://play.adamwhite.work/'), assets)).text(), 'asset');
  // Look-alike hosts are not archived, and removing a host from the list is the rollback: the Worker then has
  // nothing to say about it.
  const fixture = createHandler(games, ['old.adamwhite.work', 'gone.adamwhite.work']);
  assert.equal((await fixture.fetch(new Request('https://old.adamwhite.work/x?y=1'), assets)).headers.get('location'), 'https://human.adamwhite.work/games/');
  assert.equal((await fixture.fetch(new Request('https://old.adamwhite.work.evil.example/'), assets)).status, 404);
  assert.equal((await fixture.fetch(new Request('https://x.old.adamwhite.work/'), assets)).status, 404);
  const rolledBack = createHandler(games, ['gone.adamwhite.work']);
  assert.equal((await rolledBack.fetch(new Request('https://old.adamwhite.work/'), assets)).status, 404);
  assert.equal((await rolledBack.fetch(new Request('https://gone.adamwhite.work/'), assets)).status, 302);
});
test('a games.json legacy origin cannot also be an archived host', () => {
  const revived = { hfVersion: '4.17.0', games: [{ ...base, slug: 'old', legacyOrigin: 'https://old.adamwhite.work', redirectEnabled: true, verifiedRelease: 'b'.repeat(40) }] };
  assert.throws(() => validateRegistry(revived, ['old.adamwhite.work']), /archived host/);
  assert.throws(() => createHandler(revived.games, ['old.adamwhite.work']), /archived host/);
  assert.doesNotThrow(() => validateRegistry(revived, []));
  // The real list and the real registry agree.
  for (const host of archivedHosts) assert.throws(() => validateRegistry({ hfVersion: '4.17.0', games: [{ ...revived.games[0], legacyOrigin: `https://${host}` }] }), /archived host/, host);
});
