// The move from play.adamwhite.work to pocketpicnic.party (bead lab-ad73): the carry-over rules in kit/move.js and the
// Worker's three phases on the first host (worker-settings.mjs handoffFrom, redirectFrom). Browser runs of the whole
// round trip are in experiments/kit/check/move.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { alreadyMoved, collectSite, progressOf, travels, FORMAT, groupOf, importSite, isNew, isOld, MOVE_PATH, never, NEW, OLD, pack, PART, safeTarget, SENT, SLUGS, unpack, encodeSite, digest, moveDigest, QUEUE as QUEUE_KEY } from '../experiments/kit/move.js';
import { createHandler, isMovePath, MOVE_HEADERS, movePhase, NOTICE_TAG, wantsNotice } from '../src/worker.mjs';
import { handoffFrom, redirectFrom, reservedPaths } from '../worker-settings.mjs';
import { first } from './worker-first-match.mjs';

globalThis.location ??= { origin: OLD };
class Store {
  constructor(entries = {}) { this.map = new Map(Object.entries(entries)); }
  get length() { return this.map.size; }
  key(i) { return [...this.map.keys()][i] ?? null; }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.map.set(k, String(v)); }
  removeItem(k) { this.map.delete(k); }
  dump() { return Object.fromEntries([...this.map].sort()); }
}
const ID = 'a'.repeat(32), ID2 = 'b'.repeat(32);
const OLD_LOCAL = {
  'hf-lab-player': ID, 'kit:src': 't1', 'kit:lang': 'tr', 'hub:opened': '2026-12-01', 'hub:seen': '["lantern"]',
  'lantern-night': '7', 'lantern-bank': '320', 'lantern-start': '1', 'lantern:set:river': 'classic',
  'kitchen-save': '{"day":4}', 'sling-save': '{"g":2}',
};
const payload = (local = OLD_LOCAL) => ({ format: FORMAT, from: OLD, localStorage: local, indexedDB: {} });
const queued = (id, at) => ({ r: { id: String(id), at, game: 'vine', player: ID }, n: 0 });
const LOOKALIKES = ['https://pocketpicnic.party.evil.example', 'https://evilpocketpicnic.party', 'https://www.pocketpicnic.party', 'http://pocketpicnic.party',
  'https://pocketpicnic.party:8443', 'https://pocketpicnic.partyy', 'https://play.adamwhite.work.evil.example', 'https://play-adamwhite.work', 'https://PLAY.adamwhite.work', 'null'];

test('taking an old save during a handoff keeps the invitation through the second pull', async t => {
  const target = '/haul/?src=friend#invite=abc';
  const stores = {
    [OLD]: new Store({ 'kitchen-save': '{"day":3}', 'lantern-night': '6' }),
    [NEW]: new Store({ 'kitchen-save': '{"day":9}' }),
  };
  const tab = new Store();
  const originals = new Map();
  function install(globals) {
    for (const [key, value] of Object.entries(globals)) {
      if (!originals.has(key)) originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
      Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    }
  }
  t.after(() => {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  let next = OLD + target, step = 0;
  async function open({ choice = false } = {}) {
    const url = new URL(next);
    next = null;
    const buttons = new Map();
    const element = () => ({
      dataset: {},
      append() {},
      addEventListener(event, callback) { if (event === 'click') buttons.set(this.dataset.slug ?? this.textContent, callback); },
    });
    const { promise, resolve } = Promise.withResolvers();
    install({
      location: Object.assign(url, { replace: destination => { next = destination; resolve(); } }),
      localStorage: stores[url.origin], sessionStorage: tab,
      navigator: { language: 'en' },
      history: { replaceState(_state, _title, path) { url.href = url.origin + path; } },
      document: { getElementById: element, createElement: element, body: { append(node) {
        if (choice && node.textContent === 'Continue') resolve();
      } } },
      fetch: async () => Response.json({ games: [] }),
    });
    await import(`../experiments/kit/move-page.js?handoff-test=${step++}`);
    await promise;
    return buttons;
  }
  await open(); // Old game link to new start.
  await open(); // New start to old pull.
  await open(); // Old pull to new data.
  const buttons = await open({ choice: true });
  assert.equal(next, null, 'waits for a choice');
  assert.ok(buttons.has('Continue'));
  assert.equal(stores[NEW].getItem('kitchen-save'), '{"day":9}');
  buttons.get('kitchen')();
  assert.equal(new URLSearchParams(new URL(next).hash.slice(1)).get('to'), target);
  assert.equal(new URL(next).pathname, MOVE_PATH);
  await open(); // Second pull.
  await open(); // Accept the chosen save.
  await open(); // Acknowledge the accepted snapshot on the old host.
  assert.equal(next, NEW + target);
  assert.equal(stores[NEW].getItem('kitchen-save'), '{"day":3}');
  assert.equal(stores[NEW].getItem('lantern-night'), '6');
});

test('an acknowledged move ignores visits and queued records but notices new progress', async () => {
  const store = new Store(OLD_LOCAL);
  const before = await collectSite(store);
  store.setItem(SENT, JSON.stringify({ at: '2026-12-16', d: await moveDigest(before) }));
  for (let visit = 1; visit <= 3; visit++) {
    store.setItem('hub:seen', JSON.stringify({ at: visit, prev: visit - 1 }));
    store.setItem('hub:opened', JSON.stringify({ lantern: visit }));
    store.setItem('hub:party', visit);
    store.setItem('hub:streak', JSON.stringify({ at: visit }));
    store.setItem('hf-lab-kit-queue', JSON.stringify([{ visit }]));
    store.setItem('lantern-howto-seen', '1');
    const after = await collectSite(store);
    assert.notEqual((await encodeSite(after)).digest, (await encodeSite(before)).digest, 'the old full-payload comparison asks again');
    assert.equal(await alreadyMoved(after, store), true);
  }
  store.setItem('lantern-night', '8');
  assert.equal(await alreadyMoved(await collectSite(store), store), false);
  const withDatabase = { ...before, indexedDB: { warren: { version: 1, stores: {} } } };
  assert.equal(await alreadyMoved(withDatabase, store), false, 'changed game database content counts too');
});

test('only the two exact origins count', () => {
  assert.ok(isOld('https://play.adamwhite.work') && isNew('https://pocketpicnic.party'));
  for (const origin of LOOKALIKES) assert.ok(!isOld(origin) && !isNew(origin), origin);
});

test('keys group by game; tester links, feedback names and the move markers never travel', () => {
  assert.equal(groupOf('lantern-night'), 'lantern');
  assert.equal(groupOf('lantern:set:river'), 'lantern');
  assert.equal(groupOf('lantern-tide:night'), 'lantern');
  assert.equal(groupOf('night-rubbing:save'), 'night-rubbing');
  assert.equal(groupOf('small-works-cast-local-v2'), 'smallworks');
  assert.equal(groupOf('night-vine:save'), 'vine');
  assert.equal(groupOf('kitchen-save'), 'kitchen');
  assert.equal(groupOf('ant-promotion:cover'), 'ant-promotion');
  for (const [key, slug] of [['his-word-save-v1', 'word'], ['alder-follow', 'neighbours'], ['alder-quay', 'neighbours'], ['named-town:a', 'neighbours'],
    ['lefthand-run@5', 'lefthand'], ['warren', 'warren'], ['warren.guide.seen', 'warren'], ['small-works-saves-hf4', 'smallworks'],
    ['checkpoint-revision', 'neighbours'], ['hf.cast.x', 'neighbours'], ['games-rope-v1', 'rope'], ['haul:finished-casual', 'haul'],
    ['haul-practice', 'haul'], ['crumbwar:updated', 'crumbwar']]) assert.equal(groupOf(key), slug, key);
  assert.equal(travels('hub:acct', 'another-device'), false);
  assert.equal(travels('hub:acct', 'same-browser'), true);
  assert.equal(groupOf('hf-lab-player'), 'lab');
  assert.equal(groupOf('kit:src'), 'lab');
  for (const key of ['kit:lang', 'hub:opened', 'hub:seen', 'all:set:look', 'hf-lab-events-off:vine', 'someday-new-key']) assert.equal(groupOf(key), 'site', key);
  for (const key of ['notes.k', 'hf-lab-feedback-name:glance', 'small-works-hf-lab-feedback-name', 'games-rope.feedback-name', 'kit:move:sent', 'kit:moved-notice:hidden'])
    assert.ok(never(key) && groupOf(key) === null, key);
});

test('two modes: the same browser moving takes its lab id, queue, switch and channel tag; another device never does', async () => {
  const device = ['hf-lab-player', 'hf-lab-player-from', 'hf-lab-top-level-player', 'hf-lab-kit-queue', 'hf-lab-recording-off', 'hf-lab-events-off:vine', 'hf-lab-privacy-override', 'hf-lab-privacy-override:vine', 'kit:src', 'hf-lab-notice-seen'];
  for (const key of device) assert.ok(travels(key, 'same-browser') && !travels(key, 'another-device'), key);
  for (const key of ['lantern-night', 'kit:lang', 'hub:opened']) assert.ok(travels(key, 'same-browser') && travels(key, 'another-device'), key);
  for (const key of ['notes.k', 'hf-lab-feedback-name:glance']) assert.ok(!travels(key, 'same-browser') && !travels(key, 'another-device'), key);
  assert.throws(() => travels('x', 'elsewhere'));
  const store = new Store({ ...OLD_LOCAL, 'hf-lab-kit-queue': '[{"r":1}]', 'notes.k': 'x' });
  const other = await collectSite(store, { mode: 'another-device' });
  assert.equal(other.mode, 'another-device');
  for (const key of device) assert.ok(!(key in other.localStorage), key);
  assert.equal(other.localStorage['lantern-night'], '7');
  const same = await collectSite(store);
  assert.equal(same.localStorage['hf-lab-kit-queue'], '[{"r":1}]');
  assert.ok(!('notes.k' in same.localStorage));
  await assert.rejects(importSite(other, new Store()), /not a move payload/, 'this move takes only a same-browser payload');
});

test('unsent lab records join the new queue once each', async () => {
  const now = Date.now(), records = [queued(0, now - 2), queued(1, now - 1), queued(2, now)];
  const here = new Store({ 'hf-lab-player': ID, 'hf-lab-kit-queue': JSON.stringify(records.slice(0, 1)) });
  const move = payload({ ...OLD_LOCAL, 'hf-lab-kit-queue': JSON.stringify(records) });
  const report = await importSite(move, here);
  assert.equal(report.queued, 2);
  assert.deepEqual(JSON.parse(here.getItem('hf-lab-kit-queue')), records);
  const again = await importSite(move, here);
  assert.equal(again.queued, 0, 'never twice');
});

test('a move retains the newest eligible pending records, and an opt-out on either address drops the queue', async () => {
  const time = Date.now(), newest = queued('newest', time);
  const old = Array.from({ length: 60 }, (_, i) => queued(i, time - 60 + i));
  const queue = 'hf-lab-kit-queue', off = 'hf-lab-recording-off';
  const history = { 'hf-lab-player': ID, [queue]: JSON.stringify(old) };
  const fresh = { 'hf-lab-player': ID, [queue]: JSON.stringify([newest]) };
  const here = new Store(fresh);
  const report = await importSite(payload(history), here);
  assert.equal(report.queued, 59);
  assert.deepEqual(JSON.parse(here.getItem(queue)), [...old.slice(1), newest]);
  for (const [source, target] of [[history, { ...fresh, [off]: '1' }], [{ ...history, [off]: '1' }, fresh]]) {
    const optedOut = new Store(target);
    assert.equal((await importSite(payload(source), optedOut)).queued, 0);
    assert.equal(optedOut.getItem(queue), null);
  }
});

test('every page of the site is a game group', () => {
  const dirs = d => readdirSync(d, { withFileTypes: true }).filter(e => e.isDirectory() && existsSync(`${d}/${e.name}/index.html`)).map(e => e.name);
  const pages = [...dirs('experiments'), ...dirs('experiments/small'), ...readdirSync('games', { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name)]
    .filter(name => !['kit', 'all', 'about', 'party', 'experiments', 'you', 'saves'].includes(name));
  for (const name of pages) assert.ok(SLUGS.includes(name), `add ${name} to SLUGS in experiments/kit/move.js`);
  assert.ok(reservedPaths.includes('move'));
});

test('a workshop welcome and old trials cannot block or replace a Fox save', async () => {
  const old = { 'intern:run:v3': 'workshop', 'fox-moon:run:v1': 'moon', 'fox-late:run:v1': 'late' };
  for (const key of Object.keys(old)) assert.equal(groupOf(key), 'site', key);
  const here = new Store({ ...old, 'fox:welcome': '1', 'fox:set:buying': 'quickBuy', 'fox:set:buying~def': 'quickBuy' });
  const run = payload({ 'fox:run:v1': 'theatre' });
  assert.deepEqual((await importSite(run, here)).brought, ['fox']);
  assert.equal(here.getItem('fox:run:v1'), 'theatre');
  assert.deepEqual((await importSite(payload({ 'fox:run:v1': 'other' }), here)).kept, ['fox']);
  assert.equal(here.getItem('fox:run:v1'), 'theatre');
  for (const [key, value] of Object.entries(old)) assert.equal(here.getItem(key), value);
});

test('a fresh new address takes everything: saves, settings, hub keys, the same browser id and channel tag', async () => {
  const here = new Store();
  const report = await importSite(payload(), here);
  assert.deepEqual(report.brought, ['kitchen', 'lantern', 'sling']);
  assert.deepEqual(report.kept, []);
  assert.equal(report.id, 'moved');
  assert.deepEqual(here.dump(), Object.fromEntries(Object.entries(OLD_LOCAL).sort()));
});

test('the homes\' maps by game are joined: a run played on the new address first does not drop the old entries', async () => {
  const p = payload(); p.localStorage['hub:opened'] = JSON.stringify({ duel: '2026-12-01', haul: 1796000000000, pitch: '2026-12-02' }); p.localStorage['hub:results'] = JSON.stringify({ duel: { runs: 3 } });
  const here = new Store({ 'hub:opened': JSON.stringify({ pitch: '2026-12-15' }), 'hub:results': '{' });
  await importSite(p, here);
  assert.deepEqual(JSON.parse(here.getItem('hub:opened')), { duel: '2026-12-01', haul: 1796000000000, pitch: '2026-12-15' }, 'every old game comes over; this address keeps its own entry');
  assert.equal(here.getItem('hub:results'), '{', 'an unreadable map here stays as it is');
});

test('a save already on the new address is kept per game; first-visit keys do not count as a save', async () => {
  const here = new Store({ 'kitchen-save': '{"day":9}', 'lantern-start': '9', 'lantern:set:river': 'calm', 'kit:lang': 'en', 'hf-lab-player': ID2 });
  const report = await importSite(payload(), here);
  assert.deepEqual(report.kept, ['kitchen']);
  assert.deepEqual(report.brought, ['lantern', 'sling']);
  assert.equal(here.getItem('kitchen-save'), '{"day":9}', 'newer kitchen save kept');
  assert.equal(here.getItem('lantern-night'), '7', 'Lantern progress came over a first visit');
  assert.equal(here.getItem('lantern:set:river'), 'classic', 'with its own settings');
  assert.equal(here.getItem('kit:lang'), 'en', 'site keys already here stay');
  assert.equal(here.getItem('hf-lab-player'), ID, 'one browser id: the old one');
  assert.equal(report.id, 'moved');
});

test('a kept save is offered as a choice with a progress note, and choosing the old one swaps only that game', async () => {
  const here = new Store({ 'kitchen-save': '{"day":9}', 'lantern-night': '2', 'lantern-start': '9' });
  const report = await importSite(payload(), here);
  assert.deepEqual(report.kept, ['kitchen', 'lantern']);
  assert.deepEqual(report.keptDetail, [
    { slug: 'kitchen', here: { at: ['day', 9] }, old: { at: ['day', 4] } },
    { slug: 'lantern', here: { at: ['night', 2] }, old: { at: ['night', 7] } },
  ]);
  const swap = await importSite(payload(), here, { replace: ['lantern'] });
  assert.deepEqual(swap.replaced, ['lantern']);
  assert.equal(here.getItem('lantern-night'), '7');
  assert.equal(here.getItem('lantern-start'), '1', 'the whole game group is the old one');
  assert.equal(here.getItem('kitchen-save'), '{"day":9}', 'the other kept game is untouched');
  assert.deepEqual(swap.keptDetail.map(k => k.slug), ['kitchen']);
  // The same save on both sides is no choice.
  assert.deepEqual((await importSite(payload(), new Store(OLD_LOCAL))).keptDetail, []);
  assert.deepEqual(progressOf([['x-save', '{"a":1}'], ['x:hint', '1']]), { items: 2 });
});

test('old first-visit defaults cannot offer or execute a move replacement', async () => {
  const here = new Store({ 'lantern-night': '19' }), defaults = payload({ 'lantern-tutorial': '1' });
  const before = here.dump();
  assert.deepEqual((await importSite(defaults, here)).keptDetail, []);
  assert.deepEqual((await importSite(defaults, here, { replace: ['lantern'] })).replaced, []);
  assert.deepEqual(here.dump(), before);
  const old = payload({ 'lantern-night': '3' });
  const offer = await importSite(old, here);
  here.setItem('lantern-night', '20');
  assert.deepEqual((await importSite(old, here, { replace: ['lantern'], expected: offer.choiceHashes })).refused, ['lantern']);
  assert.equal(here.getItem('lantern-night'), '20');
});

test('a second carry-over changes nothing', async () => {
  const here = new Store();
  await importSite(payload(), here);
  const before = here.dump();
  const report = await importSite(payload(), here);
  assert.deepEqual(here.dump(), before);
  assert.deepEqual(report.brought, []);
  assert.equal(report.id, 'same');
});

test('an opt-out on either side wins and no id is written', async () => {
  let here = new Store({ 'hf-lab-recording-off': '1' });
  assert.equal((await importSite(payload(), here)).id, 'off');
  assert.equal(here.getItem('hf-lab-player'), null);
  here = new Store({ 'hf-lab-player': ID2 });
  await importSite(payload({ ...OLD_LOCAL, 'hf-lab-recording-off': '1', 'hf-lab-player': undefined }), here);
  assert.equal(here.getItem('hf-lab-recording-off'), '1');
  assert.equal(here.getItem('hf-lab-player'), null);
});

test('a payload from anywhere but the old address is refused', async () => {
  for (const from of [...LOOKALIKES, NEW]) await assert.rejects(importSite({ ...payload(), from }, new Store()), /not a move payload/, from);
  await assert.rejects(importSite({ ...payload(), format: 'other' }, new Store()));
});

test('the landing address stays on the new host and never names the move page', () => {
  assert.equal(safeTarget('/lantern/?src=t1&via=x#f=1'), '/lantern/?src=t1&via=x#f=1');
  for (const bad of ['//evil.example/', '/\\evil.example', 'https://evil.example/', 'javascript:alert(1)', '/move/#nonce=x', '/move', null, undefined, ''])
    assert.equal(safeTarget(bad), '/', String(bad));
});

test('the payload survives packing, and a large one goes in parts with one digest', async () => {
  const p = payload({ ...OLD_LOCAL, 'kitchen-save': Array.from({ length: 60000 }, () => Math.random().toString(36).slice(2)).join('') });
  const text = await pack(p);
  assert.deepEqual(await unpack(text), p);
  const site = await encodeSite(structuredClone(p));
  assert.ok(site.parts.length > 1, `${site.text.length} characters in ${site.parts.length} parts`);
  assert.ok(site.parts.every(part => part.length <= PART && /^[A-Za-z0-9_-]+$/.test(part.replace(/^[zj]/, ''))));
  assert.equal(site.parts.join(''), site.text);
  assert.equal(site.digest, await digest(site.text));
  await assert.rejects(unpack('<script>'));
});

test('an oversized database leaves the whole game out of the wire and out of imports of older partial payloads', async () => {
  const local = { 'murmur-finished-v1': '1', 'kitchen-save': '{"day":4}' };
  const p = payload(local);
  p.indexedDB = {
    'murmur-week': { version: 1, stores: { week: { records: [['slot', 1]] } } },
    'murmur-source-archives': { version: 1, stores: { 'full-sources': { records: [['r1', randomBytes(3_000_000).toString('base64')]] } } },
  };
  const wire = await encodeSite(p);
  assert.deepEqual(wire.left.sort(), ['murmur-source-archives', 'murmur-week']);
  const carried = await unpack(wire.text);
  assert.deepEqual(carried.localStorage, { 'kitchen-save': local['kitchen-save'] });
  assert.deepEqual(carried.indexedDB, {});
  assert.equal(p.localStorage['murmur-finished-v1'], '1');
  assert.equal(Object.keys(p.indexedDB).length, 2);

  const here = new Store();
  const partial = { ...p, indexedDB: { 'murmur-week': p.indexedDB['murmur-week'] } };
  const report = await importSite(partial, here, { left: ['murmur-source-archives'] });
  assert.deepEqual(report.brought, ['kitchen']);
  assert.equal(here.getItem('murmur-finished-v1'), null);
});

// The Worker.
const games = [];
const ASSET = '<!doctype html><html><body><p>game</p></body></html>';
const env = { ASSETS: { fetch: request => new Response(ASSET, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Asked': new URL(request.url).pathname + new URL(request.url).search } }) }, VISITS: { writeDataPoint() {} } };
const page = { Accept: 'text/html,application/xhtml+xml' };
const at = (when, dates = {}) => { const h = createHandler(games); h.now = () => Date.parse(when); h.dates = dates; return h; };
const get = (h, url, headers = page, method = 'GET') => h.fetch(new Request(url, { headers, method, redirect: 'manual' }), env);

test('the handoff is on from the owner\'s date and the redirect is still off', () => {
  assert.equal(handoffFrom, '2026-12-12T00:00:00Z', 'the handoff is on from the owner\'s date');
  assert.equal(redirectFrom, null, 'the redirect is off; the owner\'s date is 2027-01-02T00:00:00Z');
  assert.equal(movePhase(Date.parse('2026-12-11T23:59:59Z')), 'notice');
  assert.equal(movePhase(Date.parse('2030-01-01')), 'handoff');
  const dates = { handoffFrom: '2026-12-12T00:00:00Z', redirectFrom: '2027-01-02T00:00:00Z' };
  assert.equal(movePhase(Date.parse('2026-12-11T23:59:59Z'), dates), 'notice');
  assert.equal(movePhase(Date.parse('2026-12-12T00:00:00Z'), dates), 'handoff');
  assert.equal(movePhase(Date.parse('2027-01-02T00:00:00Z'), dates), 'redirect');
});

const OFF = { handoffFrom: null, redirectFrom: null };
test('switch off: the first host serves its pages as today, with the notice on every page but frozen ones', async () => {
  const h = createHandler(games, undefined, null, OFF);
  for (const path of ['/vine/?src=t1', '/small/ring/', '/rope/', '/kit/lab.js']) {
    const res = await get(h, `${OLD}${path}`);
    assert.equal(res.status, 200, path);
    assert.equal(res.headers.get('X-Asked'), path, `${path} served from the assets`);
  }
  const url = p => new URL(`${OLD}${p}`), req = p => new Request(`${OLD}${p}`, { headers: page }), ok = new Response('', { headers: { 'Content-Type': 'text/html' } });
  assert.ok(wantsNotice(url('/vine/'), req('/vine/'), ok));
  assert.ok(wantsNotice(url('/'), req('/'), ok));
  assert.ok(!wantsNotice(url('/lantern/'), req('/lantern/'), ok), 'Lantern is frozen');
  assert.ok(!wantsNotice(url('/lantern/index.html'), req('/lantern/index.html'), ok));
  assert.ok(!wantsNotice(url('/move/'), req('/move/'), ok));
  assert.ok(!wantsNotice(new URL(`${NEW}/vine/`), new Request(`${NEW}/vine/`, { headers: page }), ok), 'never on the new host');
  assert.ok(!wantsNotice(url('/kit/lab.js'), new Request(`${OLD}/kit/lab.js`), new Response('', { headers: { 'Content-Type': 'text/javascript' } })));
  assert.ok(!wantsNotice(url('/vine/'), req('/vine/'), new Response('', { status: 404, headers: { 'Content-Type': 'text/html' } })));
  assert.match(NOTICE_TAG, /src="\/kit\/moved\.js"/);
});

test('the move page is served on both hosts in every phase, with no store, no referrer and no framing', async () => {
  for (const when of ['2026-12-10', '2026-12-13', '2027-02-01']) for (const origin of [OLD, NEW]) for (const path of ['/move/', '/move', '/move/?x=1']) {
    const h = createHandler(games); h.now = () => Date.parse(when);
    const res = await get(h, `${origin}${path}`);
    assert.equal(res.status, 200, `${origin}${path} ${when}`);
    for (const [k, v] of Object.entries(MOVE_HEADERS)) assert.equal(res.headers.get(k), v, k);
    const body = await res.text();
    assert.match(body, /<script type="module" src="\/kit\/move-page\.js"><\/script>/);
    assert.doesNotMatch(body, /<script>/, 'no inline script');
  }
  assert.ok(isMovePath('/move/') && isMovePath('/move') && !isMovePath('/movement/') && !isMovePath('/moved/'));
});

// The phases need the dates; the handler reads them from worker-settings.mjs, so these tests set the clock past dates
// passed in through a handler built with them (createHandler's fourth argument).
const phased = (when) => { const h = createHandler(games, [], null, { handoffFrom: '2026-12-12T00:00:00Z', redirectFrom: '2027-01-02T00:00:00Z' }); h.now = () => Date.parse(when); return h; };

test('switch on, handoff: every first-host page address is the move page at the same address; files and the new host are unchanged', async () => {
  const h = phased('2026-12-12T00:00:01Z');
  for (const path of ['/', '/lantern/?src=t1&via=x', '/small/ring/', '/proto/vine/', '/lab/flame-a/?src=hn', '/rope/', '/unknown/']) {
    const res = await get(h, `${OLD}${path}`);
    assert.equal(res.status, 200, path);
    assert.equal(res.headers.get('Cache-Control'), 'no-store', path);
    assert.match(await res.text(), /kit\/move-page\.js/, path);
  }
  const file = await get(h, `${OLD}/kit/lab.js`, {});
  assert.equal(file.headers.get('X-Asked'), '/kit/lab.js', 'a file request is not a page');
  const fresh = await get(h, `${NEW}/lantern/?src=t1`);
  assert.equal(fresh.headers.get('X-Asked'), '/lantern/?src=t1', 'the new host serves the page');
});

test('switch on, redirect: every first-host address gets a 302 to the same path and query on the new host, except the move page', async () => {
  const h = phased('2027-01-02T00:00:00Z');
  for (const path of ['/', '/lantern/?src=t1&via=x', '/small/ring/', '/kit/lab.js', '/proto/vine/?a=1', '/r', '/x%20y/?q=%2F', '/notes-like/']) {
    for (const headers of [page, {}]) {
      const res = await get(h, `${OLD}${path}`, headers);
      assert.equal(res.status, 302, path);
      assert.equal(res.headers.get('Location'), `${NEW}${path}`, path);
    }
  }
  for (const path of ['/move/', '/move']) assert.equal((await get(h, `${OLD}${path}`)).status, 200, path);
  assert.equal((await get(h, `${NEW}/lantern/?src=t1`)).headers.get('X-Asked'), '/lantern/?src=t1');
});

test('the routing sends every page address to the Worker on both hosts, so the switch reaches them', () => {
  for (const path of ['/', '/lantern/', '/small/ring/', '/rope/', '/move/', '/move']) assert.ok(first(path), path);
  // Files are not pages: the handoff does not need them, and the redirect phase leaves them to the assets.
  assert.ok(!first('/kit/move-page.js') && !first('/kit/moved.js'));
});

test('15: a move brings tutorial progress and only counts changed games', async () => {
  const here = new Store({ 'lantern-tutor-at': '0', 'lantern:set:sound': '1' });
  assert.deepEqual((await importSite(payload({ 'lantern:set:sound': '0' }), here)).brought, []);
  const old = payload({ 'lantern-tutorial': '1', 'lantern-tutor-at': '3' });
  assert.deepEqual((await importSite(old, here)).brought, ['lantern']);
  assert.equal(here.getItem('lantern-tutor-at'), '3');
  assert.deepEqual((await importSite(old, here)).brought, []);
  const other = new Store({ 'lantern-tutor-at': '4' });
  assert.equal((await importSite(old, other)).keptDetail[0].slug, 'lantern');
  assert.equal(other.getItem('lantern-tutor-at'), '4');
});

test('16: a chosen setting or a fresh pending record restarts an acknowledged move', async () => {
  const store = new Store({ 'hf-lab-player': ID, 'lantern:set:knob_hull~def': '1', 'lantern-night': '7' });
  const here = new Store();
  const before = await collectSite(store);
  await importSite(before, here);
  store.setItem(SENT, JSON.stringify({ d: await moveDigest(before) }));
  store.setItem('lantern:set:sound', '0');
  const changed = await collectSite(store);
  assert.equal(await alreadyMoved(changed, store), false, 'a chosen setting counts');
  assert.deepEqual((await importSite(changed, here)).keptDetail, [], 'a setting alone does not ask');
  assert.equal(here.getItem('lantern:set:sound'), '0', 'the setting reaches a game already moved');
  store.removeItem('lantern:set:sound');
  store.setItem(QUEUE_KEY, JSON.stringify([queued('fresh', Date.now())]));
  assert.equal(await alreadyMoved(await collectSite(store), store), false, 'a fresh record counts');
});

test('16: acknowledging a move clears its delivered queue without restarting the handoff', async t => {
  const store = new Store({ 'hf-lab-player': ID, [QUEUE_KEY]: JSON.stringify([queued('fresh', Date.now())]) });
  const snapshot = await collectSite(store), wire = await encodeSite(snapshot);
  const previous = location;
  const oldStorage = globalThis.localStorage, oldDocument = globalThis.document;
  t.after(() => {
    globalThis.location = previous;
    globalThis.localStorage = oldStorage;
    globalThis.document = oldDocument;
  });
  globalThis.localStorage = store;
  globalThis.document = { getElementById: () => ({}) };
  let land;
  const landed = new Promise(resolve => { land = resolve; });
  globalThis.location = {
    origin: OLD, pathname: '/move/', hash: `#ack=${ID}&d=${wire.digest}&s=${await moveDigest(snapshot)}&to=/`,
    replace: land,
  };
  await import('../experiments/kit/move-page.js?test=queue-ack');
  assert.equal(await landed, NEW + '/');
  assert.equal(store.getItem(QUEUE_KEY), null);
  assert.equal(await alreadyMoved(await collectSite(store), store), true);
});

test('17: a stale move choice is replaced by a choice for the current copies', async () => {
  const here = new Store({ 'lantern-night': '5' });
  const old = payload({ 'lantern-night': '7' });
  const first = await importSite(old, here);
  here.setItem('lantern:set:sound', '0');
  const second = await importSite(old, here, { replace: ['lantern'], expected: first.choiceHashes });
  assert.deepEqual(second.keptDetail, first.keptDetail);
  assert.ok(second.choiceHashes.lantern);
  assert.notEqual(second.choiceHashes.lantern, first.choiceHashes.lantern);
  assert.equal(here.getItem('lantern-night'), '5');
  await importSite(old, here, { replace: ['lantern'], expected: second.choiceHashes });
  assert.equal(here.getItem('lantern-night'), '7');
});

test('18: a handoff after reset leaves progress blank until the player chooses', async () => {
  const here = new Store({ 'hub:acct:reset:lantern': 'reset' });
  const old = payload({ 'lantern-night': '7' });
  const first = await importSite(old, here);
  assert.equal(here.getItem('lantern-night'), null);
  assert.ok(first.choiceHashes.lantern);
  here.setItem('hub:acct:reset:lantern', 'reset again');
  const stale = await importSite(old, here, { replace: ['lantern'], expected: first.choiceHashes });
  assert.equal(here.getItem('lantern-night'), null);
  assert.ok(stale.choiceHashes.lantern);
  await importSite(old, here, { replace: ['lantern'], expected: stale.choiceHashes });
  assert.equal(here.getItem('lantern-night'), '7');
});

test('shared browser: account markers and pending merge base stay local in both move modes', async () => {
  const store = new Store({ 'hub:acct:owner': 'aaaa0000aaaa0000', 'hub:acct:shared': 'bbbb0000bbbb0000', 'hub:acct:base': '{}' });
  for (const mode of ['same-browser', 'another-device']) assert.deepEqual((await collectSite(store, { mode })).localStorage, {});
});

for (const [key, value, before] of [
  ['kit:name', 'Ada', {}],
  ['hub:results', '{"vine":{"runs":2}}', { 'hub:results': '{"sling":{"runs":1}}' }],
  ['sling-best', '8', {}],
  ['lantern:set:sound', '0', { 'lantern-night': '5' }],
]) test(`shared browser: handoff pauses before importing ${key}, including the next root pass`, async t => {
  const { syncAccount } = await import('../experiments/kit/account.js');
  const account = 'bbbb0000bbbb0000';
  const here = new Store({ ...before, 'hub:acct': JSON.stringify({ account, groups: {} }), 'hub:acct:owner': account });
  let paused;
  t.mock.method(here, 'setItem', (k, v) => {
    if (k === key) paused = !here.getItem('hub:acct') && !!here.getItem('hub:acct:shared');
    Store.prototype.setItem.call(here, k, v);
  });
  await importSite(payload({ [key]: value, 'hub:acct': '{"groups":{}}' }), here);
  assert.equal(paused, true);
  assert.equal(here.getItem('hub:acct'), null);
  if (key === 'hub:results') assert.deepEqual(JSON.parse(here.getItem(key)), { vine: { runs: 2 }, sling: { runs: 1 } });
  else assert.equal(here.getItem(key), value);
  const writes = [];
  const pass = browser => syncAccount({ storage: here, sendOnly: true, keepalive: true, browser, fetch: async (url, init) => {
    if (init.method === 'GET') return Response.json({ account, groups: [] });
    writes.push(url);
    return Response.json({ version: 1 });
  } });
  const result = await pass();
  assert.deepEqual(writes, []);
  assert.equal(result.browserChoice.account, account);
  await pass({ ...result.browserChoice, pick: 'bring' });
  assert.ok(writes.length);
});

test('shared browser: a device-only or no-op handoff leaves the account alone', async () => {
  const signed = { 'hub:acct': '{"groups":{}}', 'hub:acct:owner': 'bbbb0000bbbb0000', 'kit:name': 'Bee' };
  const here = new Store(signed);
  await importSite(payload({ 'kit:name': 'Ada', 'hub:seen': '[]' }), here);
  assert.deepEqual(here.dump(), { ...signed, 'hub:seen': '[]' });
});
