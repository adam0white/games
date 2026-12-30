// The account sync rule (experiments/kit/account-sync.js, games bead lab-72tc), written from the spec before the code.
// Saves have no timestamps, so "newer" is never guessed: each game ("group") compares this device's content with what
// it had at the last sync (a hash) and the server's version with the one it last saw.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { plan, readRecord, splitBundle, databaseGroup, accountGroup, mergeSite, keyHashes, hashGroup, realSave, RECORD, MAX_BODY, encodeBody, decodeBody, SETTINGS, TAKE_WINDOW, describeGroup, takeMark, databaseMismatch, keyProgress, TOOK } from '../experiments/kit/account-sync.js';
import { createAccount, signIn, signOut, turn, Superseded, syncAccount, resolveConflict, applyGroup, settleConflict, EmptyCopy, refuseEarlierUploads, resetInTurn } from '../experiments/kit/account.js';
import { travels, groupOf, SLUGS } from '../experiments/kit/move.js';
import { savedGames, resetGames, resetSelectedGames } from '../experiments/you/local-saves.js';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

// collectSite (kit/move.js) names the page's origin; Node has no page.
globalThis.location ??= { origin: 'https://pocketpicnic.party' };

const R = (v, h) => ({ v, h });
const L = (h, real = true, big = false) => ({ h, real, big });
const S = v => ({ v });

// One row per case: the record (what this device saw at its last sync), this device's group, the server's, the action.
// 'compare' fetches the server's body: the same content is adopted, other content is a conflict for the player.
// 'merge' is the site group's version of compare (settings and the root page's own keys): see account-sync.js.
const TABLE = [
  ['local unchanged, server newer', R(1, 'a'), L('a'), S(2), 'take'],
  ['local changed, server unchanged', R(1, 'a'), L('b'), S(1), 'send'],
  ['both changed', R(1, 'a'), L('b'), S(2), 'compare'],
  ['neither changed', R(1, 'a'), L('a'), S(1), 'none'],
  ['local has only fresh keys, server has a save', R(1, 'a'), L('f', false), S(1), 'take'],
  ['local has only fresh keys and no record, server has a save', undefined, L('f', false), S(3), 'take'],
  ['nothing local, server has a save, no record', undefined, undefined, S(1), 'take'],
  ['group deleted locally, server unchanged', R(2, 'a'), undefined, S(2), 'take'],
  ['server has none, local has a save', undefined, L('a'), undefined, 'send'],
  ['server has none, local has a save, record says it had one', R(4, 'a'), L('a'), undefined, 'send'],
  ['server has none, local has only fresh keys', undefined, L('f', false), undefined, 'none'],
  ['no record, both have a save', undefined, L('a'), S(1), 'compare'],
  ['local group over the cap', R(1, 'a'), L('b', true, true), S(2), 'big'],
  ['local group over the cap, no server copy', undefined, L('b', true, true), undefined, 'big'],
];

test('the rule, row by row', () => {
  for (const [name, rec, local, server, want] of TABLE) {
    const got = plan({ record: { groups: rec ? { lantern: rec } : {} }, local: local ? { lantern: local } : {}, server: server ? { lantern: server } : {} });
    assert.equal(got.lantern, want, name);
  }
});

test('the site group never asks the player: where a game would compare, it merges', () => {
  for (const [name, rec, local, server, want] of TABLE) {
    const got = plan({ record: { groups: rec ? { site: rec } : {} }, local: local ? { site: local } : {}, server: server ? { site: server } : {} });
    assert.equal(got.site, want === 'compare' ? 'merge' : want, name);
  }
});

test('the site merge is per key against what both sides last agreed on', () => {
  const ls = o => ({ localStorage: o, indexedDB: {} });
  const base = keyHashes(ls({ 'kit:lang': 'en', 'kit:music': '1', 'hub:small:sound': '1', 'kit:gone': 'x' }));
  const merged = mergeSite(
    ls({ 'kit:lang': 'en', 'kit:music': '0', 'hub:small:sound': '2', 'kit:gone': 'x', 'kit:mine': 'a' }), // changed music, sound; added mine
    ls({ 'kit:lang': 'tr', 'kit:music': '1', 'hub:small:sound': '3', 'kit:theirs': 'b' }), // changed lang, sound; removed gone; added theirs
    base,
  );
  assert.deepEqual(merged.localStorage, {
    'kit:lang': 'tr', // only the account changed it
    'kit:music': '0', // only this device changed it
    'hub:small:sound': '2', // both changed it: this device's
    'kit:mine': 'a', 'kit:theirs': 'b', // new on one side
  }, 'kit:gone was removed on the account and unchanged here, so it goes');
  // No base (a first sync): every key either side has, this device's where both have one.
  assert.deepEqual(mergeSite(ls({ a: '1', b: '1' }), ls({ b: '2', c: '2' }), null).localStorage, { a: '1', b: '1', c: '2' });
});

test('a missing, corrupt or foreign record is read safely', () => {
  assert.equal(readRecord(null), null, 'no record: a guest; nothing syncs');
  for (const text of ['', '{', '[]', '"x"', '{"groups":7}', '{"groups":{"lantern":{"v":"1","h":2}}}', '{"groups":{"Lan tern":{"v":1,"h":"a"}}}']) {
    const rec = readRecord(text);
    assert.ok(rec && typeof rec.groups === 'object', text);
    assert.deepEqual(Object.keys(rec.groups).filter(k => !(Number.isInteger(rec.groups[k].v) && typeof rec.groups[k].h === 'string')), [], text);
  }
  assert.deepEqual(readRecord('{"account":"abcd1234","groups":{"vine":{"v":2,"h":"x","t":5}}}'), { account: 'abcd1234', groups: { vine: { v: 2, h: 'x', t: 5 } } });
  // A corrupt record plans like no record: games with saves on both sides are compared, never overwritten.
  assert.equal(plan({ record: readRecord('{'), local: { vine: L('a') }, server: { vine: S(3) } }).vine, 'compare');
});

test('the bundle splits by group; the lab group, device keys and the record itself never travel', async () => {
  const groups = splitBundle({
    localStorage: { 'lantern-night': '6', 'lantern-start': '1', 'kit:lang': 'tr', 'hub:opened': '{}', [RECORD]: '{"groups":{}}', 'night-vine:save': '{}' },
    indexedDB: { 'small-works-saves-hf4': { version: 1, stores: {} } },
  });
  assert.deepEqual(Object.keys(groups).sort(), ['lantern', 'site', 'smallworks', 'vine']);
  assert.deepEqual(Object.keys(groups.site.localStorage).sort(), ['hub:opened', 'kit:lang'], 'hub:acct stays out of the site body');
  // The keys collectSite leaves out in this mode, if a payload ever held them, are dropped here too.
  const extra = splitBundle({ localStorage: { 'hf-lab-player': 'abc', 'hf-lab-kit-queue': '[]', 'kit:src': 'hn', 'notes.k': 'x', 'hf-lab-recording-off': '1' }, indexedDB: {} });
  assert.deepEqual(extra, {});
  // A database with no game's name in it is a group of its own, never part of the site's settings.
  const dbs = splitBundle({ localStorage: { 'kit:lang': 'en' }, indexedDB: { 'other-db': { version: 21, stores: {} }, UnityCache: { version: 3, stores: {} } } });
  assert.deepEqual(Object.keys(dbs).sort(), ['db-other-db', 'db-unitycache', 'site']);
  assert.deepEqual(dbs.site.indexedDB, {});
  assert.equal(databaseGroup('small-works-saves-hf4'), 'smallworks');
  assert.match(databaseGroup('Ä weird name '.repeat(9)), /^db-[a-z0-9-]{1,37}$/);
});

test('the hash ignores fresh keys, so opening a game is not a change; a real save is a key outside FRESH', async () => {
  const opened = { localStorage: { 'lantern-start': '1', 'lantern-howto-seen': '1' }, indexedDB: {} };
  const played = { localStorage: { 'lantern-start': '2', 'lantern-night': '3' }, indexedDB: {} };
  assert.equal(realSave('lantern', opened), false);
  assert.equal(realSave('lantern', played), true);
  assert.equal(await hashGroup('lantern', opened), await hashGroup('lantern', { localStorage: {}, indexedDB: {} }));
  assert.equal(await hashGroup('lantern', played), await hashGroup('lantern', { localStorage: { 'lantern-night': '3' }, indexedDB: {} }));
  // Key order never changes the hash.
  assert.equal(await hashGroup('vine', { localStorage: { 'vine-a': '1', 'vine-b': '2' }, indexedDB: {} }), await hashGroup('vine', { localStorage: { 'vine-b': '2', 'vine-a': '1' }, indexedDB: {} }));
  assert.equal(realSave('smallworks', { localStorage: {}, indexedDB: { 'small-works-saves-hf4': { version: 1, stores: { s: { records: [] } } } } }), false, 'an empty database is not a save');
});

test('a body round-trips, compressed where the runtime can, and the cap matches the Worker', async () => {
  const group = { localStorage: { 'lantern-night': '6', 'lantern-owned': JSON.stringify(['red', 'blue']) }, indexedDB: {} };
  const text = await encodeBody(group);
  assert.match(text, /^z[A-Za-z0-9_-]+$/);
  assert.deepEqual(await decodeBody(text), group);
  assert.deepEqual(await decodeBody('j' + Buffer.from(JSON.stringify(group)).toString('base64url')), group);
  const worker = readFileSync(new URL('../workers/account/src/core.mjs', import.meta.url), 'utf8');
  assert.equal(Number(/export const MAX_BODY = ([\d_]+);/.exec(worker)[1].replaceAll('_', '')), MAX_BODY);
  await assert.rejects(decodeBody('q123'));
});

// ---- The driver against a server stand-in: two browsers taking turns. ----

class Store {
  constructor(entries = {}) { this.map = new Map(Object.entries(entries)); }
  get length() { return this.map.size; }
  key(i) { return [...this.map.keys()][i] ?? null; }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.map.set(k, String(v)); }
  removeItem(k) { this.map.delete(k); }
  dump() { return Object.fromEntries([...this.map].filter(([k]) => k !== RECORD && k !== TOOK).sort()); }
}
// The account Worker's group endpoints, in memory, with its version rule (409 with the current version on a mismatch).
function server() {
  const groups = new Map(); const log = []; const race = new Set(); const onGet = new Map();
  const fetch = async (url, init = {}) => {
    const path = new URL(url, 'https://pocketpicnic.party').pathname.replace('/account-api/', ''), method = init.method ?? 'GET';
    log.push(`${method} ${path}`);
    const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
    if (path === 'state') return reply(200, { account: 'abcd0001abcd0001', passkeys: 1, groups: [...groups].map(([slug, g]) => ({ slug, version: g.version, updatedAt: g.at, size: g.body.length })) });
    if (path === 'reset') { for (const slug of JSON.parse(init.body).slugs) if (groups.has(slug)) groups.set(slug, { ...groups.get(slug), version: groups.get(slug).version + 1 }); return reply(200, { ok: true }); }
    const slug = path.slice('group/'.length), g = groups.get(slug);
    if (method === 'GET') onGet.get(slug)?.();
    if (method === 'GET') return g ? reply(200, { slug, version: g.version, body: g.body }) : reply(404, { version: 0 });
    if (method === 'DELETE') { groups.delete(slug); return reply(200, { ok: true }); }
    const { base, body } = JSON.parse(init.body);
    // Another device writes between this device's state read and its write.
    if (race.has(slug)) { race.delete(slug); groups.set(slug, { ...g, version: g.version + 1 }); }
    const now = groups.get(slug);
    if ((now?.version ?? 0) !== base) return reply(409, { error: 'conflict', version: now?.version ?? 0 });
    groups.set(slug, { version: base + 1, body, at: Date.now() });
    return reply(200, { ok: true, version: base + 1 });
  };
  return { fetch, groups, log, race, onGet, async body(slug) { return decodeBody(groups.get(slug).body); } };
}
const signedIn = (entries = {}) => new Store({ ...entries, [RECORD]: '{"groups":{}}' });
const sync = (store, srv) => syncAccount({ storage: store, fetch: srv.fetch });

test('accept a save once, browse on both devices, then get a prompt only for real new progress', async () => {
  const srv = server(), a = signedIn({ 'lantern-night': '4', 'hub:party': '100' }), b = signedIn();
  const look = store => syncAccount({ storage: store, fetch: srv.fetch, sendOnly: true, settings: true, cards: true });
  await look(a);
  assert.deepEqual((await look(b)).waiting, ['lantern']);
  assert.deepEqual((await sync(b, srv)).taken, ['lantern']);
  assert.equal(b.getItem('lantern-night'), '4');
  for (let i = 1; i <= 3; i++) {
    a.setItem('hub:party', 100 + i);
    b.setItem('hub:party', 200 + i);
    b.setItem('hub:seen', JSON.stringify({ at: 200 + i }));
    b.setItem('lantern-howto-seen', '1');
    for (const browser of [a, b]) {
      const result = await look(browser);
      assert.deepEqual([result.waiting, result.choices], [[], []]);
    }
  }
  assert.equal(b.getItem('hub:party'), '203', 'each browser has its own last Party visit');
  a.setItem('lantern-night', '5');
  await look(a);
  assert.deepEqual((await look(b)).waiting, ['lantern']);
  assert.equal(b.getItem('lantern-night'), '4', 'browsing does not overwrite the local save');
});

test('a legacy copy with only first-visit keys stays quiet on reload and on a second browser', async () => {
  const srv = server(), a = signedIn();
  const look = storage => syncAccount({ storage, fetch: srv.fetch, sendOnly: true, settings: true, cards: true });
  const put = async (version, localStorage) => {
    srv.groups.set('lantern', { version, body: await encodeBody({ localStorage, indexedDB: {} }), at: version });
  };
  await put(1, { 'lantern-start': '1' });
  // The player may already have pressed Bring in on the old client.
  await sync(a, srv);
  assert.equal(a.getItem(TOOK), null, 'a defaults-only copy is never announced as a take');
  srv.log.length = 0;
  for (const visit of [{}, { 'hub:seen': '{"at":100}' }, { 'kit:lang': 'tr' }, { 'lantern-intro': '1' },
    { 'hub:party': '100' }, { 'lantern-howto-seen': '1' }]) {
    for (const [key, value] of Object.entries(visit)) a.setItem(key, value);
    const result = await look(a);
    assert.deepEqual([result.waiting, result.choices, result.taken], [[], [], []]);
  }
  assert.ok(!srv.log.includes('GET group/lantern'), 'a checked version stays checked across reloads');
  const b = signedIn({ 'lantern-start': '2' });
  const first = await look(b);
  assert.deepEqual([first.waiting, first.choices, first.taken.filter(slug => slug !== 'site')], [[], [], []]);
  assert.equal(b.getItem('lantern-start'), '2', 'an account default does not overwrite a local default');
  assert.equal(b.getItem(TOOK), null);
  await put(2, { 'lantern-start': '1', 'lantern-night': '7' });
  assert.deepEqual((await look(b)).waiting, ['lantern']);
  assert.deepEqual((await sync(b, srv)).taken, ['lantern']);
  assert.equal(b.getItem('lantern-night'), '7');
  assert.deepEqual((await look(b)).waiting, []);
});

test('a stale keep choice cannot replace a real account save with first-visit defaults', async () => {
  const srv = server(), a = signedIn({ 'lantern-night': '7' }), b = signedIn({ 'lantern-night': '4' });
  await sync(a, srv);
  const [card] = (await sync(b, srv)).conflicts;
  b.removeItem('lantern-night');
  b.setItem('lantern-start', '1');
  await assert.rejects(resolveConflict('lantern', 'keep', { storage: b, fetch: srv.fetch, version: card.v }), { status: 409 });
  assert.equal((await srv.body('lantern')).localStorage['lantern-night'], '7');
});

test('reset in a signed-in browser leaves later account progress intact and requires an explicit take', async () => {
  const srv = server(), a = signedIn({ 'lantern-night': '4' }), b = signedIn();
  await sync(a, srv);
  await sync(b, srv);
  a.setItem('lantern-night', '7');
  await sync(a, srv);
  assert.equal(await resetGames(await savedGames(b), b), true);
  srv.log.length = 0;
  const result = await syncAccount({ storage: b, fetch: srv.fetch, sendOnly: true, settings: true, cards: true });
  assert.deepEqual(result.waiting, ['lantern']);
  assert.equal(b.getItem('lantern-night'), null);
  assert.equal((await srv.body('lantern')).localStorage['lantern-night'], '7');
  assert.ok(!srv.log.some(call => /^(DELETE|PUT) /.test(call)));
});

test('starting over after a local reset requires a choice before replacing the account save', async () => {
  const srv = server(), device = signedIn({ 'lantern-night': '19' });
  await sync(device, srv);
  assert.equal(await resetGames(await savedGames(device), device), true);
  device.setItem('lantern-night', '1');
  const pass = await syncAccount({ storage: device, fetch: srv.fetch, sendOnly: true });
  assert.deepEqual(pass.choices, ['lantern']);
  assert.equal(device.getItem('lantern-night'), '1');
  assert.equal((await srv.body('lantern')).localStorage['lantern-night'], '19');
  device.setItem('lantern-night', '2');
  const options = choice => ({ storage: device, fetch: srv.fetch, version: choice.v, choice });
  await assert.rejects(resolveConflict('lantern', 'keep', options(pass.conflicts[0])), { status: 409 });
  const [updated] = (await sync(device, srv)).conflicts;
  await resolveConflict('lantern', 'keep', options(updated));
  assert.equal((await srv.body('lantern')).localStorage['lantern-night'], '2');
  device.setItem('lantern-night', '3');
  assert.deepEqual((await sync(device, srv)).sent, ['lantern']);
});

test('a reset made while a first pass is sending is kept, and the old save is not uploaded', async () => {
  const srv = server(), device = signedIn({ 'harvest-save': '{"stars":[3]}', 'lantern-night': '19' });
  let reset = false;
  const fetch = async (url, options = {}) => {
    const answer = await srv.fetch(url, options);
    // Another tab starts Lantern over after this pass read the saves and before it sends Lantern's.
    if (options.method === 'PUT' && !reset) {
      reset = true; assert.ok(!String(url).includes('lantern'), 'another group goes first');
      assert.equal(await resetGames(new Map([...await savedGames(device)].filter(([slug]) => slug === 'lantern')), device), true);
    }
    return answer;
  };
  const pass = await syncAccount({ storage: device, fetch });
  assert.ok(reset && !pass.sent.includes('lantern'));
  assert.equal(srv.groups.has('lantern'), false, 'night 19 was not sent');
  assert.ok(device.getItem('hub:acct:reset:lantern'), 'the reset mark stays');
});

test('a game reset before the account ever had it is sent like any new save, and its reset mark ends', async () => {
  const srv = server(), device = signedIn({ 'lantern-night': '19' });
  assert.equal(await resetGames(await savedGames(device), device), true);
  device.setItem('lantern-night', '2');
  const pass = await sync(device, srv);
  assert.deepEqual([pass.sent, pass.failed, pass.choices], [['lantern'], [], []]);
  assert.equal((await srv.body('lantern')).localStorage['lantern-night'], '2');
  assert.equal(device.getItem('hub:acct:reset:lantern'), null);
});

test('two devices used in turn: A plays one game, B another, both sync: nothing conflicts and both end the same', async () => {
  const srv = server();
  const a = signedIn({ 'lantern-night': '4', 'lantern-start': '1', 'kit:lang': 'tr', 'hf-lab-player': 'aaaa', 'hub:opened': '{"lantern":1}' });
  const b = signedIn({ 'night-vine:save': '{"day":2}', 'kit:music': '0', 'hf-lab-player': 'bbbb', 'hub:opened': '{"vine":2}' });
  assert.deepEqual((await sync(a, srv)).conflicts, []);
  assert.deepEqual((await sync(b, srv)).conflicts, []);
  assert.deepEqual((await sync(a, srv)).conflicts, []);
  assert.equal(b.getItem('lantern-night'), '4', 'B got A\'s game');
  assert.equal(a.getItem('night-vine:save'), '{"day":2}', 'A got B\'s game');
  assert.equal(a.getItem('hf-lab-player'), 'aaaa'); assert.equal(b.getItem('hf-lab-player'), 'bbbb', 'each keeps its own lab id');
  for (const s of [a, b]) { assert.equal(s.getItem('kit:lang'), 'tr'); assert.equal(s.getItem('kit:music'), '0'); }
  // A plays more, B plays more of the other game: still nothing to ask.
  a.setItem('lantern-night', '5'); b.setItem('night-vine:save', '{"day":3}');
  for (const s of [a, b, a, b]) assert.deepEqual((await sync(s, srv)).conflicts, []);
  assert.deepEqual({ ...a.dump(), 'hf-lab-player': 'x' }, { ...b.dump(), 'hf-lab-player': 'x' }, 'the same saves and settings on both');
  // Nothing the server holds came from a device key or the record.
  for (const [slug] of srv.groups) for (const key of Object.keys((await srv.body(slug)).localStorage)) assert.ok(travels(key, 'another-device') && key !== RECORD, key);
  // A pass with nothing new writes nothing.
  srv.log.length = 0; await sync(a, srv);
  assert.deepEqual(srv.log.filter(l => l.startsWith('PUT')), []);
});

test('a setting changed on one device reaches the other, though the root page writes its own keys on every visit', async () => {
  const srv = server();
  const a = signedIn({ 'kit:lang': 'en', 'hub:opened': '{"lantern":1}' }), b = signedIn({ 'kit:lang': 'en', 'hub:opened': '{"lantern":1}' });
  await sync(a, srv); await sync(b, srv);
  a.setItem('kit:lang', 'tr');
  let n = 1;
  const press = s => { const o = JSON.parse(s.getItem('hub:opened')); o.lantern = ++n; s.setItem('hub:opened', JSON.stringify(o)); };
  for (const s of [a, b, a, b]) { press(s); assert.deepEqual((await sync(s, srv)).conflicts, []); }
  assert.equal(b.getItem('kit:lang'), 'tr');
  assert.equal(a.getItem('kit:lang'), 'tr', 'and A did not get its old value back');
  b.setItem('kit:music', '0');
  for (const s of [b, a]) { press(s); await sync(s, srv); }
  assert.equal(a.getItem('kit:music'), '0');
  // Nothing new on either side: no write.
  await sync(a, srv); await sync(b, srv);
  srv.log.length = 0; await sync(a, srv); await sync(b, srv);
  assert.deepEqual(srv.log.filter(l => l.startsWith('PUT')), []);
});

test('two devices that played the same game: a conflict, nothing lost on either side until the player picks', async () => {
  for (const pick of ['keep', 'use']) {
    const srv = server();
    const a = signedIn({ 'lantern-night': '7' }), b = signedIn({ 'lantern-night': '2', 'lantern-bank': '90' });
    await sync(a, srv);
    const first = await sync(b, srv);
    assert.deepEqual(first.conflicts.map(c => c.slug), ['lantern']);
    assert.deepEqual(first.conflicts[0].here, { at: ['night', 2] }, 'a one-line summary of each side');
    assert.deepEqual(first.conflicts[0].account, { at: ['night', 7] });
    assert.equal(b.getItem('lantern-night'), '2', 'B keeps its own until it picks');
    assert.equal((await srv.body('lantern')).localStorage['lantern-night'], '7', 'the account keeps A\'s');
    assert.deepEqual((await sync(b, srv)).conflicts.map(c => c.slug), ['lantern'], 'asked again, nothing sent meanwhile');
    await resolveConflict('lantern', pick, { storage: b, fetch: srv.fetch });
    const want = pick === 'keep' ? '2' : '7';
    assert.equal(b.getItem('lantern-night'), want);
    assert.equal(b.getItem('lantern-bank'), pick === 'keep' ? '90' : null, '"Use my account\'s" replaces the whole game');
    assert.equal((await srv.body('lantern')).localStorage['lantern-night'], want);
    assert.deepEqual((await sync(a, srv)).conflicts, [], 'A had not changed since its sync, so it takes the result');
    assert.equal(a.getItem('lantern-night'), want);
  }
});

test('a write that loses the race (409) is not lost: the next pass compares it', async () => {
  const srv = server();
  const a = signedIn({ 'lantern-night': '3' }), b = signedIn();
  await sync(a, srv); await sync(b, srv);
  a.setItem('lantern-night', '4');
  srv.race.add('lantern');
  const raced = await sync(a, srv);
  assert.ok(srv.log.includes('PUT group/lantern'));
  assert.deepEqual(raced.conflicts, [], 'nothing to ask yet');
  assert.equal((await srv.body('lantern')).localStorage['lantern-night'], '3', 'the 409 wrote nothing');
  const next = await sync(a, srv);
  assert.equal(a.getItem('lantern-night'), '4', 'this device\'s change is still here');
  // The other write left the same content (a version bump only), so the next pass adopts it and sends.
  assert.deepEqual(next.conflicts, []);
  assert.equal((await srv.body('lantern')).localStorage['lantern-night'], '4');
  // A race lost to different content is a conflict on the next pass, and this device keeps its own meanwhile.
  await sync(b, srv);
  a.setItem('lantern-night', '5'); b.setItem('lantern-night', '9');
  // B took Lantern a moment ago and plays on (night 9 is ahead of what it took): an ordinary send.
  assert.deepEqual((await sync(b, srv)).sent, ['lantern']);
  assert.deepEqual((await sync(a, srv)).conflicts.map(c => c.slug), ['lantern']);
  assert.equal(a.getItem('lantern-night'), '5');
});

test('fresh keys only on this device take the account\'s save; an oversize game is named and not sent', async () => {
  const srv = server();
  const a = signedIn({ 'lantern-night': '8', 'exile-big': 'x'.repeat(10) });
  const big = signedIn({ 'exile-big': randomBytes(900_000).toString('base64') }); // does not compress
  await sync(a, srv);
  const b = signedIn({ 'lantern-start': '1', 'lantern-howto-seen': '1' });
  const got = await sync(b, srv);
  assert.deepEqual(got.conflicts, []);
  assert.equal(b.getItem('lantern-night'), '8');
  const over = await sync(big, srv);
  assert.ok(over.big.includes('exile'), 'named as not kept');
  assert.equal((await srv.body('exile')).localStorage['exile-big'], 'x'.repeat(10), 'the server copy is untouched');
});

test('a corrupt record is not a reason to overwrite: saves on both sides are compared', async () => {
  const srv = server();
  const a = signedIn({ 'lantern-night': '5' });
  await sync(a, srv);
  a.setItem(RECORD, '{not json');
  const again = await sync(a, srv);
  assert.deepEqual(again.conflicts, [], 'the same content is adopted, not asked about');
  assert.ok(readRecord(a.getItem(RECORD)).groups.lantern, 'the record is whole again');
  a.setItem(RECORD, '{not json'); a.setItem('lantern-night', '6');
  assert.deepEqual((await sync(a, srv)).conflicts.map(c => c.slug), ['lantern']);
});

test('a server body cannot write device keys, the record, or another game\'s keys', async () => {
  const srv = server();
  srv.groups.set('lantern', { version: 1, body: await encodeBody({ localStorage: { 'lantern-night': '9', 'hf-lab-player': 'evil', [RECORD]: '{}', 'night-vine:save': 'x', 'notes.k': 'x' }, indexedDB: {} }) });
  const b = signedIn({ 'hf-lab-player': 'mine' });
  await sync(b, srv);
  assert.deepEqual(b.dump(), { 'hf-lab-player': 'mine', 'lantern-night': '9' });
});

test('a take never writes over a game that changed during the pass, and the pass on the way out only sends', async () => {
  const srv = server();
  const a = signedIn({ 'lantern-night': '3' }), b = signedIn({ 'lantern-night': '3' });
  await sync(a, srv); await sync(b, srv);
  a.setItem('lantern-night', '4'); await sync(a, srv);
  // B's Lantern tab writes while B's pass fetches the account's copy.
  srv.onGet.set('lantern', () => { b.setItem('lantern-night', '5'); srv.onGet.delete('lantern'); });
  const pass = await sync(b, srv);
  assert.equal(b.getItem('lantern-night'), '5', 'the game\'s own write stays');
  assert.ok(!pass.taken.includes('lantern'));
  assert.deepEqual((await sync(b, srv)).conflicts.map(c => c.slug), ['lantern'], 'the next pass sees both changed');
  // sendOnly: a change here is sent, the account's newer copy of another game is not taken.
  const c = server(), x = signedIn({ 'night-vine:save': '1' }), y = signedIn();
  await sync(x, c); y.setItem('kitchen-save', '{"day":1}');
  const away = await syncAccount({ storage: y, fetch: c.fetch, sendOnly: true });
  assert.deepEqual([away.sent, away.taken], [['kitchen'], []]);
  assert.equal(y.getItem('night-vine:save'), null);
});

// ---- Review round 2026-12-09 (PR 841). ----

// H1: only settings merge silently. These are written out, not derived: a change to the list is a change to this test.
test('only plain settings merge silently; every other key move.js puts in the site group is a group of its own', () => {
  assert.deepEqual(SETTINGS.map(r => r.source), ['^kit:', '^all:set:', '^[a-z0-9-]+:set:', '^hub:opened$', '^hub:results$', '^hub:small:']);
  const want = {
    'kit:lang': 'site', 'kit:music': 'site', 'kit:clubs': 'site', 'kit:home:done:lantern': 'site', 'all:set:look': 'site', 'all:set:previews': 'site',
    'hub:opened': 'site', 'hub:results': 'site', 'hub:small:intro': 'site', 'hub:small:sound': 'site', 'hub:small:order': 'site',
    // move.js (PR 844) files these under their game, so they are that game's group like any other of its keys.
    'his-word-save-v1': 'word', 'alder-follow': 'neighbours', 'haul:finished-casual': 'haul', 'crumbwar:set:sound': 'crumbwar', 'crumbwar:updated': 'crumbwar',
    // Saves move.js still puts in the site group: one group per game, by the key's prefix, asked about like any game.
    'concordia.editor.layout.v1': 'misc-concordia', 'hub:c:streak': 'misc-hub-c', 'hub:c:night': 'misc-hub-c',
    // Never in the account: this device's own record, visit times and visit streak, consent-like switches, and agent markers.
    'hub:acct': null, 'hub:seen': null, 'hub:streak': null, 'hf-persona-opt-in': null, 'hf-persona-recording:x': null, 'kit:home:agent': null, 'kit:ask:agent': null, 'vine:agent': null, 'kit:offline': null, 'kit:offline:agent': null,
    // Games keep their own groups.
    'lantern-night': 'lantern', 'lantern:set:look': 'lantern', 'night-vine:save': 'vine',
  };
  for (const [key, group] of Object.entries(want)) assert.equal(accountGroup(key), group, key);
});

// Every literal storage key in the live games: a key the site group would merge silently must be a setting.
const ROOT = new URL('..', import.meta.url).pathname;
function liveKeys() {
  const files = [];
  const SKIP = /^(node_modules|check|Build|dist|test|tests|e2e|archive|__tests__)$/;
  const walk = dir => { let names; try { names = readdirSync(dir); } catch { return; } for (const n of names) { if (SKIP.test(n)) continue; const p = join(dir, n); if (statSync(p).isDirectory()) walk(p); else if (/\.(js|ts|tsx|html)$/.test(n) && !/(check|test|spec|bots)/.test(n)) files.push(p); } };
  walk(join(ROOT, 'experiments'));
  for (const g of readdirSync(join(ROOT, 'games'))) for (const sub of ['src', join(g, 'src')]) walk(join(ROOT, 'games', g, sub));
  walk(join(ROOT, 'workers/crumbwar/public'));
  const call = /\b(?:getItem|setItem|removeItem|readJson|writeJson)\(\s*(['"`])([^'"`$\s]{2,80})\1/g;
  // Constants: a name with key/KEY/STORAGE in it, or an upper-case name holding a lower-case 'a:b' (RESULTS = 'hub:results').
  const named = /\b[A-Za-z_$][\w$]*(?:key|Key|KEY|STORAGE)[\w$]*\s*[:=]\s*(['"`])([^'"`$\s]{2,80})\1/g;
  const upper = /\b[A-Z][A-Z0-9_]*\s*=\s*(['"`])([a-z][a-z0-9-]*:[a-z0-9:._-]+)\1/g;
  const keys = new Set();
  for (const f of files) { const text = readFileSync(f, 'utf8'); for (const m of text.matchAll(call)) keys.add(m[2]); for (const m of text.matchAll(named)) keys.add(m[2]); for (const m of text.matchAll(upper)) keys.add(m[2]); }
  return [...keys].filter(k => /^[A-Za-z0-9][A-Za-z0-9:._@-]{1,80}$/.test(k) && !/\.(js|css|html|json|png|svg|jpg|webp|mp3|ogg|wav)$/.test(k));
}
// Every literal key the site group would merge silently, written out. SETTINGS is a set of patterns (kit:*, <name>:set:*),
// so a new save named kit:something would match it; this list makes such a key a change to this test, for a person to
// read. Prefixes (a literal ending in ':') stand for the keys a page builds from them.
const KNOWN_SETTINGS = ['all:set:look', 'all:set:previews', 'hub:opened', 'hub:results', 'hub:small:at', 'hub:small:open', 'hub:small:order', 'hub:small:sound', 'hub:small:three', 'hub:small:view',
  'kit:ask:done:', 'kit:ask:first:', 'kit:clubs', 'kit:home:done:', 'kit:lang', 'kit:music', 'kit:name',
  'kit:room:residents'];
// Literals the walk finds that no sync can meet: not storage keys (an event name, a channel tag, a message type), or
// keys of session storage, which stays in its tab (kit:fresh:at, kit/fresh.js).
const NOT_STORAGE = ['kit:fresh:at'];
const unlisted = keys => keys.filter(k => !NOT_STORAGE.includes(k) && accountGroup(k) === 'site' && !KNOWN_SETTINGS.includes(k)).sort();
test('no literal key in the live games merges silently unless it is a known setting', () => {
  assert.equal(accountGroup('kit-room:quiet'), null);
  const keys = liveKeys();
  for (const known of ['games-rope.save.cast.v1', 'pass-lab-feedback-name', 'kit:lang', 'hub:results', 'all:set:look', 'hub:small:sound']) assert.ok(keys.includes(known), `the walk finds ${known}`);
  assert.deepEqual(unlisted(keys), []);
  // The check can fail: a new save under kit: would merge silently, and is named.
  assert.deepEqual(unlisted([...keys, 'kit:newsave']), ['kit:newsave']);
  // The groups a browser that played everything could send in its first pass: every game slug move.js knows, the site,
  // and the misc groups of the walked keys (some walked constants are not storage keys, so this overcounts). Under the
  // account's group cap, and so under the Worker's per-account write limit (WRITE_LIMIT, 200 a minute).
  const groups = new Set([...SLUGS, 'site', ...keys.map(accountGroup).filter(g => g?.startsWith('misc-'))]);
  assert.ok(groups.size <= 120, `${groups.size} groups`);
});

// hub:c:* is the small games' home's night streak: progress that move.js still files under the site group.
test('the probe: a save the site group held is not merged, so night 9 and night 2 are both kept until the player picks', async () => {
  const srv = server();
  const a = signedIn({ 'hub:c:night': '{"night":9}' });
  await sync(a, srv);
  const b = signedIn({ 'hub:c:night': '{"night":2}' });
  const first = await sync(b, srv);
  assert.deepEqual(first.conflicts.map(c => c.slug), ['misc-hub-c']);
  assert.equal(b.getItem('hub:c:night'), '{"night":2}');
  assert.equal((await srv.body('misc-hub-c')).localStorage['hub:c:night'], '{"night":9}');
  await sync(a, srv);
  assert.equal(a.getItem('hub:c:night'), '{"night":9}');
});

test('hub:results and hub:opened merge per game, the later entry winning, and the same entries in another order are no change', async () => {
  const ls = o => ({ localStorage: o, indexedDB: {} });
  const merged = mergeSite(
    ls({ 'hub:results': JSON.stringify({ pitch: { runs: 3, at: 50 }, ring: { runs: 1, at: 10 } }), 'hub:opened': JSON.stringify({ lantern: 100, vine: '2026-12-01' }) }),
    ls({ 'hub:results': JSON.stringify({ ring: { runs: 4, at: 40 }, pitch: { runs: 2, at: 20 }, pond: { runs: 1, at: 5 } }), 'hub:opened': JSON.stringify({ lantern: 300, sling: 7 }) }),
    null,
  );
  assert.deepEqual(JSON.parse(merged.localStorage['hub:results']), { pitch: { runs: 3, at: 50 }, pond: { runs: 1, at: 5 }, ring: { runs: 4, at: 40 } });
  assert.deepEqual(JSON.parse(merged.localStorage['hub:opened']), { lantern: 300, sling: 7, vine: '2026-12-01' });
  const srv = server();
  const a = signedIn({ 'hub:results': JSON.stringify({ pitch: { at: 1 }, ring: { at: 2 } }) });
  const b = signedIn({ 'hub:results': JSON.stringify({ ring: { at: 2 }, pitch: { at: 1 } }) });
  for (const s of [a, b, a, b]) await sync(s, srv);
  srv.log.length = 0;
  for (const s of [a, b, a, b]) await sync(s, srv);
  assert.deepEqual(srv.log.filter(l => l.startsWith('PUT')), []);
  // A page that writes the same entries back in its own order has changed nothing.
  a.setItem('hub:results', JSON.stringify({ ring: { at: 2 }, pitch: { at: 1 } })); b.setItem('hub:results', JSON.stringify({ pitch: { at: 1 }, ring: { at: 2 } }));
  for (const s of [a, b]) await sync(s, srv);
  assert.deepEqual(srv.log.filter(l => l.startsWith('PUT')), []);
});

// The pages' own passes (experiments/all/hub.js, experiments/you/you.js): the root page only sends; /you/ on load only
// sends and draws the cards; Bring them in is a full pass.
const pages = (srv, clock) => {
  const o = store => ({ storage: store, fetch: srv.fetch, now: () => clock.t });
  return {
    root: store => syncAccount({ ...o(store), sendOnly: true }),
    you: store => syncAccount({ ...o(store), sendOnly: true, settings: true, cards: true }),
    bring: store => syncAccount(o(store)),
    pick: (store, c, pick) => settleConflict(c.slug, pick, c.v, o(store)),
  };
};

// The second review's journey: B signs in, brings the account's saves in, plays a minute, opens the root page.
test('the journey: B brings A\'s save in, plays a minute, and its first root visit puts the play in the account; A brings it in', async () => {
  const srv = server(), clock = { t: Date.parse('2026-12-10T12:00:00Z') }, p = pages(srv, clock);
  const a = signedIn({ 'lantern-night': '4', 'lantern-bank': '90' });
  await p.you(a);
  const b = signedIn({ 'lantern-start': '1' });
  assert.deepEqual((await p.you(b)).waiting, ['lantern'], 'B signs in: the account has newer saves');
  assert.deepEqual((await p.bring(b)).taken, ['lantern']);
  clock.t += 60_000;
  b.setItem('lantern-night', '5'); b.setItem('lantern-bank', '130');
  const root = await p.root(b);
  assert.deepEqual([root.sent, root.choices, root.waiting], [['lantern'], [], []]);
  assert.equal((await srv.body('lantern')).localStorage['lantern-night'], '5');
  assert.deepEqual((await p.you(a)).waiting, ['lantern'], 'A\'s /you/: newer saves, nothing to choose');
  assert.deepEqual((await p.bring(a)).taken, ['lantern']);
  assert.equal(a.getItem('lantern-night'), '5');
  // The send within the window kept the take marker, so B's state from before the take is still recognised (the marker
  // goes only with a send after the window).
  assert.equal(typeof readRecord(b.getItem(RECORD)).groups.lantern.p, 'string');
  // B keeps playing past the window: still plain sends.
  clock.t += TAKE_WINDOW;
  b.setItem('lantern-night', '6');
  assert.deepEqual((await p.root(b)).sent, ['lantern']);
});

// The first review's probe sequence. A game tab left open on B writes its old state back after B took the account's copy.
test('a stale game tab after a take: the old state is asked about, never sent, and the root page says a choice is waiting', async () => {
  const srv = server(), clock = { t: Date.parse('2026-12-10T12:00:00Z') }, p = pages(srv, clock);
  const a = signedIn({ 'lantern-night': '3' }), b = signedIn({ 'lantern-night': '3' });
  await p.bring(a); await p.bring(b);
  a.setItem('lantern-night', '4'); await p.root(a); // A plays on
  const root = await p.root(b);
  assert.deepEqual([root.taken, root.waiting, root.choices], [[], ['lantern'], []], 'B\'s root page: newer saves, nothing taken');
  assert.deepEqual((await p.bring(b)).taken, ['lantern']);
  b.setItem('lantern-night', '3'); // B's Lantern tab, still open, saves its old state
  clock.t += 60_000;
  const rootAgain = await p.root(b);
  assert.deepEqual([rootAgain.sent, rootAgain.choices, rootAgain.waiting], [[], ['lantern'], []], 'not sent; the footer says a choice is waiting');
  const you = await p.you(b);
  assert.deepEqual(you.conflicts.map(c => [c.slug, c.v]), [['lantern', 2]], '/you/ shows the card on load, without Bring');
  assert.equal(b.getItem('lantern-night'), '3', 'drawing the card wrote nothing here');
  assert.equal((await srv.body('lantern')).localStorage['lantern-night'], '4');
  await p.bring(a);
  assert.equal(a.getItem('lantern-night'), '4', 'A did not take the old night');
  // Past the window: the old state is still what B had before the take, so it is still not sent.
  clock.t += TAKE_WINDOW + 60_000;
  srv.log.length = 0;
  await p.root(b); await p.root(b);
  assert.ok(!srv.log.includes('PUT group/lantern'), 'no Lantern write at +2 and +20 minutes');
  // "Use my account's": night 4 back. After the window, playing on is sent.
  await p.pick(b, (await p.you(b)).conflicts[0], 'use');
  assert.equal(b.getItem('lantern-night'), '4');
  clock.t += TAKE_WINDOW + 1000;
  b.setItem('lantern-night', '5');
  assert.deepEqual((await p.root(b)).sent, ['lantern']);
  // The marker is gone once a send after the window succeeded: night 4 again later is an ordinary change.
  assert.equal(readRecord(b.getItem(RECORD)).groups.lantern.p, undefined);
  // A send within the window keeps the marker: device C takes night 6 over its night 5, plays on (night 7 is sent), and
  // then a tab open since before the take writes night 5 back: still held.
  const c = signedIn({ 'lantern-start': '1' }); await p.bring(c); // C has night 5
  await p.bring(a); a.setItem('lantern-night', '6'); await p.root(a);
  assert.deepEqual((await p.bring(c)).taken, ['lantern']); // night 6 over night 5
  clock.t += 60_000; c.setItem('lantern-night', '7');
  assert.deepEqual((await p.root(c)).sent, ['lantern']);
  clock.t += 60_000; c.setItem('lantern-night', '5');
  assert.deepEqual([(await p.root(c)).sent, (await p.root(c)).choices], [[], ['lantern']], 'the stale state after a send is still held');
});

test('a fresh tab on a new device that saves night 1 after a take is asked about; the window running out lets it through', async () => {
  const srv = server(), clock = { t: Date.parse('2026-12-10T12:00:00Z') }, p = pages(srv, clock);
  const a = signedIn({ 'lantern-night': '4', 'lantern-bank': '90' }); await p.bring(a);
  const b = signedIn({ 'lantern-start': '1' }); // a Lantern tab open, nothing saved yet
  assert.deepEqual((await p.bring(b)).taken, ['lantern']);
  clock.t += 60_000;
  b.setItem('lantern-night', '1'); // that tab saves its new game
  const root = await p.root(b);
  assert.deepEqual([root.sent, root.choices], [[], ['lantern']]);
  assert.deepEqual((await p.you(b)).conflicts.map(c => c.slug), ['lantern']);
  // Nothing went to the account meanwhile.
  assert.equal((await srv.body('lantern')).localStorage['lantern-night'], '4');
  // The gap, pinned: if the player never opens /you/ (no card drawn), past the window night 1 is sent.
  const c = signedIn({ 'lantern-start': '1' }); await p.bring(c);
  clock.t += 60_000; c.setItem('lantern-night', '1');
  assert.deepEqual((await p.root(c)).choices, ['lantern']);
  clock.t += TAKE_WINDOW;
  assert.deepEqual((await p.root(c)).sent, ['lantern'], 'known gap: only content equal to before the take is held past the window');
});

test('a card drawn on /you/ stays until the player picks; the root page never makes one stick', async () => {
  const srv = server(), clock = { t: Date.parse('2026-12-10T12:00:00Z') }, p = pages(srv, clock);
  const a = signedIn({ 'lantern-night': '4' }); await p.bring(a);
  const b = signedIn({ 'lantern-start': '1' }); await p.bring(b);
  clock.t += 60_000; b.setItem('lantern-night', '1');
  assert.deepEqual((await p.you(b)).conflicts.map(c => c.slug), ['lantern']);
  clock.t += TAKE_WINDOW;
  assert.deepEqual((await p.root(b)).sent, [], 'the player saw the card: past the window it still waits for the pick');
  const card = (await p.you(b)).conflicts[0];
  await p.pick(b, card, 'keep');
  assert.equal((await srv.body('lantern')).localStorage['lantern-night'], '1');
  b.setItem('lantern-night', '2');
  assert.deepEqual((await p.root(b)).sent, ['lantern'], 'after Keep a change is sent');
});

test('the same save on both sides with no record: the root page adopts it and says nothing is waiting', async () => {
  const srv = server(), clock = { t: 1 }, p = pages(srv, clock);
  await p.bring(signedIn({ 'lantern-night': '4' }));
  const b = signedIn({ 'lantern-night': '4' });
  const root = await p.root(b);
  assert.deepEqual([root.choices, root.waiting, root.sent], [[], [], []]);
  assert.equal(readRecord(b.getItem(RECORD)).groups.lantern.v, 1);
  // Different saves on both sides with no record: a choice, and the root page draws no card that sticks.
  const c = signedIn({ 'lantern-night': '2' });
  assert.deepEqual((await p.root(c)).choices, ['lantern']);
  assert.equal(readRecord(c.getItem(RECORD)).groups.lantern, undefined);
});

// M1: Keep this device's writes over the version the card showed, never over a newer one it did not show.
test('Keep this device\'s is refused when the account changed after the card was drawn, and the card is drawn again', async () => {
  const srv = server(), clock = { t: 1 }, p = pages(srv, clock);
  const a = signedIn({ 'lantern-night': '7' }); await p.bring(a);
  const b = signedIn({ 'lantern-night': '2' });
  const card = (await p.you(b)).conflicts[0];
  assert.equal(card.v, 1);
  a.setItem('lantern-night', '8'); await p.root(a); // A writes version 2 while B's card shows version 1
  await assert.rejects(p.pick(b, card, 'keep'), e => e.status === 409);
  assert.equal((await srv.body('lantern')).localStorage['lantern-night'], '8', 'A\'s night 8 is not overwritten');
  const again = (await p.you(b)).conflicts[0];
  assert.deepEqual([again.v, again.account], [2, { at: ['night', 8] }]);
  await assert.rejects(p.pick(b, card, 'use'), e => e.status === 409, 'Use is held to the card\'s version too');
  assert.equal(b.getItem('lantern-night'), '2');
  await p.pick(b, again, 'keep');
  assert.equal((await srv.body('lantern')).localStorage['lantern-night'], '2');
});

// M4: a pick settles that game only; the pass after it never takes another.
test('after a pick only this device\'s changes are sent; another game\'s newer copy waits for Bring', async () => {
  const srv = server(), clock = { t: 1 }, p = pages(srv, clock);
  const a = signedIn({ 'lantern-night': '7', 'night-vine:save': '{"day":1}' }); await p.bring(a);
  const b = signedIn({ 'lantern-night': '2', 'night-vine:save': '{"day":1}', 'kit:lang': 'en' });
  const card = (await p.you(b)).conflicts.find(c => c.slug === 'lantern');
  a.setItem('night-vine:save', '{"day":5}'); await p.root(a);
  b.setItem('kit:music', '0');
  const after = await p.pick(b, card, 'use');
  assert.equal(b.getItem('night-vine:save'), '{"day":1}', 'Vine was not taken');
  assert.deepEqual(after.waiting, ['vine']);
  assert.ok(after.sent.includes('site'), 'a setting changed here was sent');
});

// M2 and L2: the site group's two keys that are lists, merged by entry, never one side's whole value.
test('kit:clubs merges by club code up to five; hub:results keeps the most runs and wins of each game', async () => {
  const ls = o => ({ localStorage: o, indexedDB: {} });
  const club = (c, k = 'k'.repeat(16) + c, n = c) => ({ c, k, n });
  const clubs = list => JSON.stringify({ v: 1, list });
  const base = keyHashes(ls({ 'kit:clubs': clubs([club('AAAAAAAA')]) }));
  const merged = mergeSite(ls({ 'kit:clubs': clubs([club('AAAAAAAA'), club('BBBBBBBB')]) }), ls({ 'kit:clubs': clubs([club('AAAAAAAA', 'x'.repeat(20)), club('CCCCCCCC')]) }), base);
  assert.deepEqual(JSON.parse(merged.localStorage['kit:clubs']), { v: 1, list: [club('AAAAAAAA'), club('BBBBBBBB'), club('CCCCCCCC')] }, 'both joined one: both kept, this device\'s key for a club both have');
  const many = mergeSite(ls({ 'kit:clubs': clubs(['AAAAAAAA', 'BBBBBBBB', 'CCCCCCCC'].map(c => club(c))) }), ls({ 'kit:clubs': clubs(['DDDDDDDD', 'EEEEEEEE', 'FFFFFFFF'].map(c => club(c))) }), null);
  // Six clubs between them, five allowed: dropping one silently would lose it and its member key (review round three
  // M2), so this device's list stays and the player chooses.
  assert.deepEqual(JSON.parse(many.localStorage['kit:clubs']).list.map(x => x.c), ['AAAAAAAA', 'BBBBBBBB', 'CCCCCCCC'], 'past the cap: this device\'s list, and a choice');
  assert.deepEqual(many.clubChoice.account, ['DDDDDDDD', 'EEEEEEEE', 'FFFFFFFF']);
  // Left on one device and unchanged on the other: the leave carries (a per-key change on one side only).
  // Either device merging the same two lists writes the same text.
  const x = ls({ 'kit:clubs': clubs([club('CCCCCCCC'), club('AAAAAAAA')]) }), y = ls({ 'kit:clubs': clubs([club('BBBBBBBB')]) });
  assert.equal(mergeSite(x, y, null).localStorage['kit:clubs'], mergeSite(y, x, null).localStorage['kit:clubs']);
  const left = mergeSite(ls({ 'kit:clubs': clubs([]) }), ls({ 'kit:clubs': clubs([club('AAAAAAAA')]) }), base);
  assert.deepEqual(JSON.parse(left.localStorage['kit:clubs']).list, []);
  // hub:results: the later entry's last and at, the most runs and wins either side counted, the later win.
  const r = mergeSite(
    ls({ 'hub:results': JSON.stringify({ pitch: { runs: 3, wins: 1, last: 'win', at: 50, wonAt: 50 }, ring: { runs: 2, last: 'end', at: 9 } }) }),
    ls({ 'hub:results': JSON.stringify({ pitch: { runs: 5, wins: 0, last: 'end', at: 20, wonAt: 0 }, ring: { runs: 1, last: 'end', at: 30 } }) }),
    null,
  );
  assert.deepEqual(JSON.parse(r.localStorage['hub:results']), { pitch: { runs: 5, wins: 1, last: 'win', at: 50, wonAt: 50 }, ring: { runs: 2, last: 'end', at: 30 } });
  // Merged values are written in one order, so two devices that merged the same entries stop writing.
  const srv = server();
  const a = signedIn({ 'kit:clubs': clubs([club('AAAAAAAA')]), 'hub:results': JSON.stringify({ pitch: { runs: 1, at: 1 } }) });
  const b = signedIn({ 'kit:clubs': clubs([club('BBBBBBBB')]), 'hub:results': JSON.stringify({ ring: { runs: 2, at: 2 } }) });
  for (const st of [a, b, a, b]) await sync(st, srv);
  assert.equal(a.getItem('kit:clubs'), b.getItem('kit:clubs'));
  assert.equal(JSON.parse(a.getItem('kit:clubs')).list.length, 2);
  srv.log.length = 0;
  for (const st of [a, b, a, b]) await sync(st, srv);
  assert.deepEqual(srv.log.filter(l => l.startsWith('PUT')), []);
});

test('a database copy whose shape differs from this browser\'s, or that this browser lacks, is not written', () => {
  const here = { version: 3, stores: { saves: { keyPath: 'id', autoIncrement: false, records: [] } } };
  assert.equal(databaseMismatch(here, { version: 3, stores: { saves: { keyPath: 'id', autoIncrement: false, records: [['a', 'b']] } } }), null);
  assert.equal(databaseMismatch(null, { version: 3, stores: {} }), 'missing');
  assert.equal(databaseMismatch(here, { version: 2, stores: { saves: { keyPath: 'id', autoIncrement: false, records: [] } } }), 'version');
  assert.equal(databaseMismatch(here, { version: 3, stores: { other: { keyPath: 'id', autoIncrement: false, records: [] } } }), 'store');
  assert.equal(databaseMismatch(here, { version: 3, stores: { saves: { keyPath: null, autoIncrement: false, records: [] } } }), 'keyPath');
  assert.equal(databaseMismatch(here, { version: 3, stores: { saves: { keyPath: 'id', autoIncrement: true, records: [] } } }), 'autoIncrement');
});

test('a setting changed on one device reaches the other through the pages\' own passes (root page, then /you/ loading)', async () => {
  const srv = server();
  const a = signedIn({ 'kit:lang': 'en' }), b = signedIn({ 'kit:lang': 'en' });
  await syncAccount({ storage: a, fetch: srv.fetch, sendOnly: true, settings: true });
  await syncAccount({ storage: b, fetch: srv.fetch, sendOnly: true, settings: true });
  a.setItem('kit:lang', 'tr');
  await syncAccount({ storage: a, fetch: srv.fetch, sendOnly: true }); // A's root page
  const root = await syncAccount({ storage: b, fetch: srv.fetch, sendOnly: true }); // B's root page: settings wait
  assert.equal(b.getItem('kit:lang'), 'en');
  assert.deepEqual(root.waiting, [], 'settings alone never light the footer label');
  await syncAccount({ storage: b, fetch: srv.fetch, sendOnly: true, settings: true }); // B opens /you/
  assert.equal(b.getItem('kit:lang'), 'tr');
});

test('a record with a malformed take marker or hold plans compare, never a send or a take', async () => {
  const pre = await describeGroup('lantern', { localStorage: { 'lantern-night': '3' }, indexedDB: {} });
  const taken = await describeGroup('lantern', { localStorage: { 'lantern-night': '4' }, indexedDB: {} });
  const good = { v: 2, h: taken.h, t: 1, ...takeMark(pre, taken, 5) };
  assert.deepEqual(readRecord(JSON.stringify({ groups: { lantern: { ...good, hold: true } } })).groups.lantern, { ...good, hold: true });
  const local = { lantern: { ...pre, h: 'other', real: true } }, server = { lantern: S(2) };
  for (const bad of [{ hold: 'yes' }, { hold: 1 }, { p: 7 }, { w: 'x' }, { pk: [] }, { tk: { a: 1 } }, { pg: ['night'] }, { k: 'x' }, { t: 'x' }, { p: undefined, w: undefined }]) {
    const g = { ...good, ...bad }; for (const k of Object.keys(g)) if (g[k] === undefined) delete g[k];
    const rec = readRecord(JSON.stringify({ groups: { lantern: g } }));
    assert.equal(plan({ record: rec, local, server: { lantern: S(3) }, now: 6 }).lantern, 'compare', JSON.stringify(bad));
    assert.equal(plan({ record: rec, local, server, now: 6 }).lantern, 'compare', `${JSON.stringify(bad)}, server unchanged`);
  }
});

// H1 (second review): what a change here just after a take is. The rule, on content (describeGroup) rather than time alone.
test('after a take: a change back to what was here before is asked about; playing on is sent', async () => {
  const d = (ls, dbs = {}) => describeGroup('lantern', { localStorage: ls, indexedDB: dbs });
  const now = 10_000_000, inWindow = now + 60_000, after = now + TAKE_WINDOW + 1000;
  const at = async (pre, taken, here, when, slug = 'lantern') => {
    const [P, T, H] = [await d(pre), await d(taken), await d(here)];
    return plan({ record: { groups: { [slug]: { v: 2, h: T.h, t: now, ...takeMark(P, T, now) } } }, local: { [slug]: { ...H, real: true } }, server: { [slug]: S(2) }, now: when })[slug];
  };
  const pre = { 'lantern-night': '3', 'lantern-bank': '40' }, taken = { 'lantern-night': '4', 'lantern-bank': '90' };
  // The stale tab writes the old state back: asked about at any time.
  assert.equal(await at(pre, taken, pre, inWindow), 'ask');
  assert.equal(await at(pre, taken, pre, after), 'ask', 'still asked after the window');
  // Playing on: night 5, more in the bank. Sent at once.
  assert.equal(await at(pre, taken, { 'lantern-night': '5', 'lantern-bank': '120' }, inWindow), 'send');
  // R2: one key back at its old value while the other moved on (the stale tab wrote only that key).
  assert.equal(await at(pre, taken, { 'lantern-night': '5', 'lantern-bank': '40' }, inWindow), 'ask');
  // R2: a key the account's copy brought is gone again (the stale state lacks it): reverted.
  assert.equal(await at({ 'lantern-night': '3' }, { 'lantern-night': '4', 'lantern-owned': '["red"]' }, { 'lantern-night': '5' }, inWindow), 'ask');
  // R3: progress went back (a tab opened before the take, with no save, saves night 1).
  assert.equal(await at({}, taken, { 'lantern-night': '1', 'lantern-bank': '90' }, inWindow), 'ask');
  // Outside the window only "the same as before the take" is asked about: these two are sent.
  assert.equal(await at(pre, taken, { 'lantern-night': '5', 'lantern-bank': '40' }, after), 'send');
  assert.equal(await at({}, taken, { 'lantern-night': '1', 'lantern-bank': '90' }, after), 'send');
  // The remaining gap: a game whose save is one key with no night, day or level in it, written fresh by a tab opened
  // before the take. Nothing in its content says it is older, so it is sent.
  assert.equal(await at({}, { 'lantern-blob': '{"seed":7}' }, { 'lantern-blob': '{"seed":2}' }, inWindow), 'send', 'the one-key gap');
  // Known false asks of the rule as written, pinned: within the window, on a device that had nothing before the take, a
  // game that removes a key in ordinary play (Alibi's and Grapevine's saves end with the run, Sky Kitchen's tray) looks
  // reverted; and a counter that starts again each run (turn, round, level) looks like progress going back.
  assert.equal(await at({}, { 'lantern-night': '4', 'lantern-tray': '["a"]' }, { 'lantern-night': '5' }, inWindow), 'ask', 'false ask: a key the game removed');
  assert.equal(await at({}, { 'lantern-turn': '9' }, { 'lantern-turn': '1', 'lantern-best': '12' }, inWindow), 'ask', 'false ask: a counter that restarts');
  // The site group never asks.
  assert.equal(await at({ 'kit:lang': 'en' }, { 'kit:lang': 'tr' }, { 'kit:lang': 'en' }, inWindow, 'site'), 'send');
  // A database counts as one key of the group.
  const db = n => ({ 'small-works-saves-hf4': { version: 1, stores: { s: { keyPath: null, autoIncrement: false, records: [['k', String(n)]] } } } });
  const D = async (ls, dbs) => describeGroup('smallworks', { localStorage: ls, indexedDB: dbs });
  const [P, T, H] = [await D({}, db(1)), await D({}, db(2)), await D({ 'small-works-cast-local-v2': '{"x":1}' }, db(1))];
  assert.equal(plan({ record: { groups: { smallworks: { v: 2, h: T.h, ...takeMark(P, T, now) } } }, local: { smallworks: { ...H, real: true } }, server: { smallworks: S(2) }, now: inWindow }).smallworks, 'ask');
});

// M2: a write the account refuses for room is named on the page, not called up to date.
test('a game the account has no room for is named as not kept', async () => {
  const srv = server();
  const full = new Map([['kitchen', [409, { error: 'too many groups', version: 0 }]], ['vine', [413, { error: 'account full' }]]]);
  const fetch = async (url, init = {}) => { const slug = new URL(url, 'https://x').pathname.split('/').pop(); if (init.method === 'PUT' && full.has(slug)) { const [st, body] = full.get(slug); return new Response(JSON.stringify(body), { status: st }); } return srv.fetch(url, init); };
  const a = signedIn({ 'kitchen-save': '{"day":1}', 'night-vine:save': '{"day":2}', 'lantern-night': '1' });
  const r = await syncAccount({ storage: a, fetch });
  assert.deepEqual([r.full.sort(), r.sent], [['kitchen', 'vine'], ['lantern']]);
});

// M3: writing a group is all or nothing.
test('a write that fails half way puts this browser\'s copy back', async () => {
  class Failing extends Store { constructor(e, n) { super(e); this.n = n; } setItem(k, v) { if (!k.startsWith('hub:acct') && --this.n === 0) throw new Error('quota'); super.setItem(k, v); } }
  const store = new Failing({ 'lantern-night': '3', 'lantern-bank': '90', 'lantern-owned': '["red"]', 'kit:lang': 'tr' }, 2);
  const before = store.dump();
  await assert.rejects(applyGroup('lantern', { localStorage: { 'lantern-night': '8', 'lantern-best': '12' }, indexedDB: {} }, store));
  assert.deepEqual(store.dump(), before);
  // Through a sync: the take fails, the game is named as failed, the local copy is whole and nothing is recorded as taken.
  const srv = server();
  const a = signedIn({ 'lantern-night': '9', 'lantern-best': '4' }); await sync(a, srv);
  const b = new Failing({ [RECORD]: '{"groups":{}}', 'lantern-start': '1', 'lantern-howto-seen': '1' }, 1);
  const r = await sync(b, srv);
  assert.deepEqual([r.failed, r.taken], [['lantern'], []]);
  assert.deepEqual(b.dump(), { 'lantern-howto-seen': '1', 'lantern-start': '1' });
});

// M4: a database written during the pass stops the take.
test('a take re-reads the game\'s databases just before writing', async () => {
  const srv = server();
  const a = signedIn({ 'small-works-cast-local-v2': '{"turn":4}' }); await sync(a, srv);
  const b = signedIn({ 'small-works-cast-local-v2': '{"turn":4}' }); await sync(b, srv);
  a.setItem('small-works-cast-local-v2', '{"turn":5}'); await sync(a, srv);
  const db = { version: 1, stores: { saves: { keyPath: null, autoIncrement: false, records: [['slot-1', '{"turn":9}']] } } };
  const r = await syncAccount({ storage: b, fetch: srv.fetch, databasesOf: async slug => (slug === 'smallworks' ? { 'small-works-saves-hf4': db } : {}) });
  assert.deepEqual(r.taken, []);
  assert.equal(b.getItem('small-works-cast-local-v2'), '{"turn":4}');
});

// L3: a body without plain objects is refused, and a take never empties a game that has a save here.
test('a malformed or empty account copy never wipes a save here', async () => {
  for (const value of [{ localStorage: null, indexedDB: {} }, { localStorage: [], indexedDB: {} }, { localStorage: {}, indexedDB: null }, { localStorage: {}, indexedDB: [] }])
    await assert.rejects(decodeBody('j' + Buffer.from(JSON.stringify(value)).toString('base64url')), JSON.stringify(value));
  const srv = server();
  const b = signedIn({ 'lantern-night': '6' }); await sync(b, srv);
  // The account's copy is replaced by an empty one (another device wrote nothing of Lantern's).
  srv.groups.set('lantern', { version: 2, body: await encodeBody({ localStorage: {}, indexedDB: {} }), at: 1 });
  const r = await sync(b, srv);
  assert.ok(!r.taken.includes('lantern'));
  assert.equal(b.getItem('lantern-night'), '6');
  await assert.rejects(resolveConflict('lantern', 'use', { storage: b, fetch: srv.fetch }));
  assert.equal(b.getItem('lantern-night'), '6');
});

// L4: Unity's shared file database is not kept, and the page can say so.
test('Unity\'s /idbfs is not kept in the account', async () => {
  assert.equal(databaseGroup('/idbfs'), null);
  // Legacy saves travel. Complete HF households, photos and invitations stay here.
  assert.equal(accountGroup('exile:alder:slot-1'), 'exile');
  assert.equal(databaseGroup('exile:field-album:v1'), null);
  assert.equal(databaseGroup('exile:alder:residents'), null);
  assert.equal(accountGroup('exile:alder:residents'), null);
  assert.equal(accountGroup('exile:alder:lastParty'), null);
  assert.equal(accountGroup('exile:alder:story'), null);
  assert.equal(accountGroup('exile:alder:prices:1'), null);
  assert.equal(accountGroup('exile:alder:prices:party'), null);
  for (const mode of ['same-browser', 'another-device']) {
    assert.equal(travels('exile:field-album:v1', mode), false);
    assert.equal(travels('exile:alder:residents', mode), false);
    assert.equal(travels('exile:alder:lastParty', mode), false);
    assert.equal(travels('exile:alder:story', mode), false);
    assert.equal(travels('exile:alder:prices:1', mode), false);
    assert.equal(travels('exile:alder:prices:party', mode), false);
  }
  assert.deepEqual(Object.keys(splitBundle({ localStorage: {}, indexedDB: { '/idbfs': { version: 21, stores: {} }, UnityCache: { version: 1, stores: {} } } })), ['db-unitycache']);
});

test('no record: a guest browser makes no request', async () => {
  const srv = server();
  const guest = new Store({ 'lantern-night': '3', 'kit:name': 'Fern' });
  assert.deepEqual(await sync(guest, srv), { signedIn: false });
  assert.deepEqual(srv.log, []);
  assert.equal(guest.getItem('kit:name'), 'Fern');
});

for (const [who, enter, returning] of [['B creates an account', createAccount, false], ['B signs in', signIn, false], ['A signs back in', signIn, true]]) {
  test(`shared browser after sign-out: ${who}`, async t => {
    const a = server(), next = returning ? a : server();
    // Leave a setting here so the first sync must send or merge the site group.
    const settings = { 'kit:lang': 'en' }, profile = { ...settings, 'kit:name': 'Fern' };
    const storage = signedIn(profile);
    await sync(storage, a);
    assert.deepEqual((await a.body('site')).localStorage, profile);
    assert.equal(storage.getItem('kit:name'), 'Fern');

    const credential = async () => ({ rawId: new ArrayBuffer(0), response: { clientDataJSON: new ArrayBuffer(0) } });
    t.mock.getter(globalThis, 'navigator', () => ({ credentials: { create: credential, get: credential } }));
    const puts = [];
    t.mock.method(globalThis, 'fetch', async (url, init) => {
      if (url.endsWith('/options')) return Response.json({ id: 'test', options: { challenge: 'AA', user: { id: 'AA' } } });
      if (init.method === 'POST') return Response.json({ ok: true });
      if (init.method === 'PUT') puts.push((await decodeBody(JSON.parse(init.body).body)).localStorage);
      return next.fetch(url, init);
    });
    await signOut({ storage });
    const afterSignOut = storage.getItem('kit:name');
    await enter({ storage });
    const expected = returning ? profile : settings;
    assert.deepEqual(puts, [expected]);
    assert.equal(afterSignOut, null);
    assert.deepEqual(storage.dump(), expected);
    assert.deepEqual((await next.body('site')).localStorage, expected);
  });
}

test('sign-out clears only the record and shared name, and only once the session ends', async t => {
  const keep = { 'sling-name': 'Ivy', 'lantern-night': '3', 'kit:lang': 'tr' };
  const storage = signedIn({ ...keep, 'kit:name': 'Fern' });
  const request = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 401 }));
  request.mock.mockImplementationOnce(async () => new Response(null, { status: 503 }));
  await assert.rejects(signOut({ storage }), { status: 503 });
  assert.equal(storage.getItem('kit:name'), 'Fern');
  assert.ok(storage.getItem(RECORD));
  await signOut({ storage });
  assert.deepEqual(Object.fromEntries(storage.map), keep);
});

// ---- Review round three 2026-12-10. Key sets are the games' own (read from their code, 2026-12-10). ----

// plan() for one group after a take: the state before it (pre), what was taken, what is here now, when; `had` is whether
// this device had any key or database of the game before the take (a tab of it could be open).
async function afterTake(slug, pre, taken, here, when, had = Object.keys(pre).length > 0, dbs = {}) {
  const d = (ls, db = {}) => describeGroup(slug, { localStorage: ls, indexedDB: db });
  const now = 10_000_000;
  const [P, T, H] = [await d(pre, dbs.pre), await d(taken, dbs.taken), await d(here, dbs.here)];
  return plan({ record: { groups: { [slug]: { v: 2, h: T.h, t: now, ...takeMark(P, T, now, had) } } }, local: { [slug]: { ...H, real: true } }, server: { [slug]: S(2) }, now: now + (when === 'after' ? TAKE_WINDOW + 1000 : 60_000) })[slug];
}

test('H1: a game opened here before the take needs positive evidence that a change descends from what was taken', async () => {
  // Grapevine: no night, day or level in its save; opening it writes nothing, a pace setting was chosen here before.
  const pre = { 'grapevine:set:pace': 'slow' };
  const taken = { 'grapevine:set:pace': 'slow', 'grapevine-save': '{"v":1,"sound":true,"best":{"1":3,"2":2},"opened":7,"daily":{}}' };
  const fresh = { 'grapevine:set:pace': 'slow', 'grapevine-save': '{"v":1,"sound":true,"best":{},"opened":1,"daily":{}}' };
  assert.equal(await afterTake('grapevine', pre, taken, fresh, 'in'), 'ask', 'a tab opened before the take writes its fresh state: asked');
  assert.equal(await afterTake('grapevine', pre, taken, fresh, 'after'), 'send', 'past the window, today\'s rule');
  // The device that had nothing of the game: no tab of it could have written (today's rule); listed as the remaining gap
  // for games that write nothing when opened (kit/took.js reloads such a tab on the take).
  assert.equal(await afterTake('grapevine', {}, taken, fresh, 'in', false), 'send');
  // A database game (Small Works) is always one this device had (a copy is written only into the game's own database):
  // with no progress reader for it, every change within the window is asked about.
  const db = n => ({ 'small-works-saves-hf4': { version: 1, stores: { saves: { keyPath: null, autoIncrement: false, records: [['small-works-cast-local-v2', `{"day":${n}}`]] } } } });
  assert.equal(await afterTake('smallworks', {}, {}, {}, 'in', true, { pre: db(1), taken: db(4), here: db(5) }), 'ask');
});

test('H1: progress is read per key, so Sky Kitchen\'s rush turn cannot hide its day going back to 1', async () => {
  const pre = { 'kitchen-look': 'warm' };
  const taken = { 'kitchen-look': 'warm', 'kitchen-save': '{"v":1,"coins":50,"tier":2,"day":9,"served":80}', 'kitchen-rush': '{"plays":4,"turn":30,"rung":2}' };
  const stale = { 'kitchen-look': 'warm', 'kitchen-save': '{"v":1,"coins":0,"tier":0,"day":1,"served":0}', 'kitchen-rush': '{"plays":5,"turn":40,"rung":2}' };
  assert.equal(await afterTake('kitchen', pre, taken, stale, 'in'), 'ask');
  assert.equal(await afterTake('kitchen', {}, taken, stale, 'in', false), 'ask', 'on a device that had nothing too');
  const on = { 'kitchen-look': 'warm', 'kitchen-save': '{"v":1,"coins":12,"tier":2,"day":10,"served":91}', 'kitchen-rush': '{"plays":4,"turn":30,"rung":2}' };
  assert.equal(await afterTake('kitchen', pre, taken, on, 'in'), 'send', 'playing on: every progress key at or above the take');
  const { 'kitchen-rush': _, ...lost } = on;
  assert.equal(await afterTake('kitchen', pre, taken, lost, 'in'), 'ask', 'a key the taken state has is missing');
  // A key that was here before the take, which the take left as it was, gone now: no sign the change descends from the
  // taken state, so asked about (only the rule for a game this device had says so).
  const gear = '{"own":["tray"]}';
  const { 'kitchen-gear': __, ...noGear } = { ...on, 'kitchen-gear': gear };
  assert.equal(await afterTake('kitchen', { ...pre, 'kitchen-gear': gear }, { ...taken, 'kitchen-gear': gear }, noGear, 'in'), 'ask');
});

test('M1: a "current level" lower than an unlocked one is not going back; settings and Pitch\'s ladder are not progress', async () => {
  assert.equal(keyProgress('vine', 'night-vine:save', '{"v":1,"unlocked":6,"level":2,"best":40}'), 6);
  assert.equal(keyProgress('pitch', 'pitch:v1', '{"played":14,"level":0,"lossStreak":0,"wins":5}'), 14);
  assert.equal(keyProgress('cinderhill', 'cinderhill:war:day', '20'), null);
  assert.equal(keyProgress('vine', 'night-vine:set:level', '3'), null);
  assert.equal(keyProgress('lantern', 'lantern-night', '6'), 6);
  // Vine: choosing a lower bed lowers `level` in both keys.
  const vt = { 'night-vine:save': '{"v":1,"unlocked":6,"level":6,"best":40,"sound":true}', 'night-vine:garden': '{"v":1,"unlocked":9,"level":9,"stars":{"1":3}}' };
  const vl = { 'night-vine:save': '{"v":1,"unlocked":6,"level":2,"best":40,"sound":true}', 'night-vine:garden': '{"v":1,"unlocked":9,"level":3,"stars":{"1":3}}' };
  assert.equal(await afterTake('vine', { 'night-vine:music': '1' }, { ...vt, 'night-vine:music': '1' }, { ...vl, 'night-vine:music': '1' }, 'in'), 'send');
  assert.equal(await afterTake('vine', {}, vt, vl, 'in', false), 'send');
  // Night Sand and Night Rubbing: a lower bed or plate.
  assert.equal(await afterTake('night-sand', {}, { 'night-sand:save': '{"v":1,"unlocked":5,"level":5,"completed":4,"best":30}' }, { 'night-sand:save': '{"v":1,"unlocked":5,"level":2,"completed":4,"best":30}' }, 'in', false), 'send');
  assert.equal(await afterTake('night-rubbing', {}, { 'night-rubbing:save': '{"level":5,"unlocked":6}', 'night-rubbing:more': '{"v":1,"level":9,"unlocked":11}' }, { 'night-rubbing:save': '{"level":2,"unlocked":6}', 'night-rubbing:more': '{"v":1,"level":2,"unlocked":11}' }, 'in', false), 'send');
  // Pitch: two losses move the ladder down; the played count still grows. A stale tab's lower count is asked about.
  const pt = { 'pitch:v1': '{"played":12,"level":1,"lossStreak":1,"wins":5}' };
  assert.equal(await afterTake('pitch', {}, pt, { 'pitch:v1': '{"played":14,"level":0,"lossStreak":0,"wins":5}' }, 'in', false), 'send');
  assert.equal(await afterTake('pitch', {}, pt, { 'pitch:v1': '{"played":3,"level":2,"lossStreak":0,"wins":1}' }, 'in', false), 'ask');
  // Cinderhill: the day-length setting going from 30 to 12 is not progress going back.
  const ct = { 'cinderhill:war:day': '30', 'cinderhill:war:campaign': '{"v":1,"done":{"m1":{"won":true,"best":3}},"caste":null,"forks":{}}' };
  assert.equal(await afterTake('cinderhill', {}, ct, { 'cinderhill:war:day': '12', 'cinderhill:war:campaign': '{"v":1,"done":{"m1":{"won":true,"best":3},"m2":{"won":true,"best":1}},"caste":null,"forks":{}}' }, 'in', false), 'send');
  // Pinned: what asked before still asks (a stale tab's lower night, a key back at its old value, a key gone again).
  assert.equal(await afterTake('lantern', {}, { 'lantern-night': '4', 'lantern-bank': '90' }, { 'lantern-night': '1', 'lantern-bank': '90' }, 'in', false), 'ask');
  assert.equal(await afterTake('lantern', { 'lantern-night': '3', 'lantern-bank': '40' }, { 'lantern-night': '4', 'lantern-bank': '90' }, { 'lantern-night': '5', 'lantern-bank': '40' }, 'in'), 'ask');
  assert.equal(await afterTake('night-vine', {}, vt, { 'night-vine:save': '{"v":1,"unlocked":2,"level":2}', 'night-vine:garden': '{"v":1,"unlocked":9,"level":9,"stars":{"1":3}}' }, 'in', false), 'ask', 'a stale tab\'s lower unlocked');
});

test('the unproven cases, from the games\' own code: Rope and Small Works move a legacy key into their database; Murmur and Glance clear, then write', async () => {
  // Rope (games/rope src/ui/store.ts): the record goes into games-rope-v1 first, then the legacy key with the same name
  // is removed. On a device that had nothing of Rope, that is not a key "gone again".
  const rope = s => ({ 'games-rope-v1': { version: 1, stores: { pages: { keyPath: null, autoIncrement: false, records: [['games-rope.save.cast.v1', s]] } } } });
  const legacy = { 'games-rope.save.cast.v1': '{"v":2,"minute":40}' };
  assert.equal(await afterTake('rope', {}, legacy, {}, 'in', false, { pre: {}, taken: rope('{"v":2,"minute":40}'), here: rope('{"v":2,"minute":41}') }), 'send');
  // Small Works (src/workshop-storage.ts): the same order for its three slot keys.
  const sw = s => ({ 'small-works-saves-hf4': { version: 1, stores: { saves: { keyPath: null, autoIncrement: false, records: [['small-works-cast-local-v2', s]] } } } });
  assert.equal(await afterTake('smallworks', {}, { 'small-works-cast-local-v2': 'x' }, {}, 'in', false, { pre: {}, taken: sw('a'), here: sw('b') }), 'send');
  // A legacy key gone while the database did not change is still a key gone again.
  assert.equal(await afterTake('smallworks', {}, { 'small-works-cast-local-v2': 'x' }, {}, 'in', false, { pre: {}, taken: sw('a'), here: sw('a') }), 'ask');
  // Glance (src/app.ts beginWeek): the save is removed, then the new week written. Read between the two, the key the
  // take brought is gone: asked about (a pass lands there only by chance). The new week itself starts at night 1: asked
  // about within the window, as a stale tab's night 1 would be.
  const g = n => ({ 'glance-cast-local-v3': `{"run":{"state":{"night":${n}}},"runId":"r"}` });
  assert.equal(await afterTake('glance', {}, g(5), {}, 'in', false), 'ask');
  assert.equal(await afterTake('glance', {}, g(5), g(1), 'in', false), 'ask');
  assert.equal(await afterTake('glance', {}, g(5), g(6), 'in', false), 'send');
  // Murmur (src/ui/app.ts newWeek): the same order; its week counter is "minute" and "day" inside the state.
  const m = d => ({ 'murmur-save-v1': `{"format":"murmur-save/2","state":{"day":${d},"minute":10}}` });
  assert.equal(await afterTake('murmur', {}, m(3), m(4), 'in', false), 'send');
  assert.equal(await afterTake('murmur', {}, m(3), m(1), 'in', false), 'ask');
});

test('Two Voices: Halil\'s month, the finished marks and the call travel with Dilan\'s week as one group', async () => {
  const keys = [
    'murmur-week-v1',
    'murmur-halil-v1',
    'murmur-finished-v1',
    'murmur-call-v1',
    'murmur-call-delivery-v2',
    'murmur-call-collection-v2',
  ];
  for (const key of keys) { assert.equal(groupOf(key), 'murmur', key); assert.equal(travels(key, 'another-device'), true, key); }
  const week = d => `{"format":"murmur-week/1","day":${d}}`;
  const month = n => JSON.stringify({ format: 'murmur-halil/1', rules: 'h2', inputs: Array(n).fill('go'), at: '' });
  const both = (d, n) => ({ 'murmur-week-v1': week(d), 'murmur-halil-v1': month(n) });
  assert.equal(realSave('murmur', { localStorage: { 'murmur-halil-v1': month(1) }, indexedDB: {} }), true, 'a month alone is a save');
  assert.equal(await afterTake('murmur', both(1, 1), both(3, 9), both(3, 10), 'in'), 'send', 'his month played on');
  assert.equal(await afterTake('murmur', both(1, 1), both(3, 9), both(3, 1), 'in'), 'ask', 'an open tab wrote the old month back');
  assert.equal(await afterTake('murmur', both(1, 1), both(3, 9), { 'murmur-week-v1': week(3) }, 'in'), 'ask', 'his month is gone');
});

test('H1: the take records whether the game was here before, and leaves a marker the account never keeps', async () => {
  const srv = server(), clock = { t: Date.parse('2026-12-10T12:00:00Z') }, p = pages(srv, clock);
  const a = signedIn({ 'grapevine-save': '{"v":1,"opened":6}' }); await p.bring(a);
  // B played Grapevine here and synced; A plays on; B brings A's copy in while a Grapevine tab may still be open.
  const b = signedIn({}); await p.bring(b);
  clock.t += TAKE_WINDOW + 1000;
  a.setItem('grapevine-save', '{"v":1,"opened":7}'); await p.root(a);
  assert.deepEqual((await p.bring(b)).taken, ['grapevine']);
  const g = readRecord(b.getItem(RECORD)).groups.grapevine;
  assert.equal(g.had, true);
  assert.deepEqual(JSON.parse(b.getItem(TOOK)).slug, 'grapevine');
  assert.equal(accountGroup(TOOK), null, 'the marker never goes to the account');
  const c = signedIn({}); await p.bring(c);
  assert.equal(readRecord(c.getItem(RECORD)).groups.grapevine.had, false);
  // B's open tab writes its fresh state: asked; C plays on with no tab open before: sent.
  clock.t += 60_000;
  b.setItem('grapevine-save', '{"v":1,"opened":1}');
  assert.deepEqual((await p.root(b)).choices, ['grapevine']);
  c.setItem('grapevine-save', '{"v":1,"opened":8}');
  assert.deepEqual((await p.root(c)).sent, ['grapevine']);
  // The record keeps had and the per-key progress through a send in the window, and reads them back.
  const kept = readRecord(c.getItem(RECORD)).groups.grapevine;
  assert.equal(kept.had, false); assert.equal(typeof kept.tp, 'object');
  // A malformed had or tp is a bad group (compare), never a send.
  assert.equal(readRecord(JSON.stringify({ groups: { x: { v: 1, h: 'a', p: 'b', w: 1, pk: {}, tk: {}, had: 'yes' } } })).groups.x.bad, true);
  assert.equal(readRecord(JSON.stringify({ groups: { x: { v: 1, h: 'a', p: 'b', w: 1, pk: {}, tk: {}, tp: { k: 'NaN' } } } })).groups.x.bad, true);
});

test('H1(b): kit/took.js reloads an open page of the game a take wrote, and nothing it writes on the way out lands', async () => {
  const listeners = {}, writes = [];
  let reloaded = 0;
  const proto = { setItem(k, v) { writes.push([k, v]); }, removeItem(k) { writes.push([k, null]); } };
  globalThis.window = globalThis;
  globalThis.addEventListener = (type, fn) => { (listeners[type] ??= []).push(fn); };
  globalThis.Storage = function Storage() {}; globalThis.Storage.prototype = proto;
  const saved = globalThis.location;
  globalThis.location = { origin: 'https://pocketpicnic.party', pathname: '/small/pitch/', reload: () => { reloaded++; } };
  try {
    const { watchTakes, TOOK: key } = await import('../experiments/kit/took.js');
    assert.equal(key, TOOK, 'took.js listens for the key account.js writes');
    watchTakes();
    const fire = slug => listeners.storage.forEach(fn => fn({ key: TOOK, newValue: JSON.stringify({ slug, at: 1 }) }));
    fire('kitchen');
    assert.equal(reloaded, 0, 'another game\'s take leaves this page alone');
    fire('pitch');
    assert.equal(reloaded, 1);
    proto.setItem('pitch:v1', '{"played":1}'); proto.removeItem('pitch:v1');
    assert.deepEqual(writes, [], 'a write on the way out is dropped');
    // A tab shown again after a take it missed (suspended, or restored from the back-forward cache) reloads; a marker
    // from before this page loaded does not.
    const { watchTakes: again } = await import('../experiments/kit/took.js?shown');
    const win = { listeners: {}, addEventListener(t, f) { (this.listeners[t] ??= []).push(f); }, performance: { timeOrigin: 1000 }, document: { visibilityState: 'visible' },
      Storage: { prototype: {} }, location: { pathname: '/kitchen/', reload() { win.reloads++; } }, reloads: 0, mark: null, localStorage: { getItem: () => win.mark } };
    again(win);
    win.mark = JSON.stringify({ slug: 'kitchen', at: 500 });
    win.listeners.pageshow.forEach(f => f()); win.listeners.visibilitychange.forEach(f => f());
    assert.equal(win.reloads, 0, 'a take before this page loaded');
    win.mark = JSON.stringify({ slug: 'kitchen', at: 2000 });
    win.listeners.visibilitychange.forEach(f => f());
    assert.equal(win.reloads, 1, 'a take it missed while hidden');
  } finally { globalThis.location = saved; delete globalThis.addEventListener; delete globalThis.Storage; }
});

test('M2: a club left on one device while the other joined another, or two lists past the cap, is the player\'s choice', async () => {
  const ls = o => ({ localStorage: o, indexedDB: {} });
  const club = c => ({ c, k: 'k'.repeat(16) + c[0], n: `Club ${c[0]}` });
  const clubs = cs => JSON.stringify({ v: 1, list: cs.map(club) });
  const A = 'AAAAAAAA', B = 'BBBBBBBB', C = 'CCCCCCCC', D = 'DDDDDDDD', E = 'EEEEEEEE', F = 'FFFFFFFF', G = 'GGGGGGGG';
  const base = keyHashes(ls({ 'kit:clubs': clubs([A, B]) }));
  // Left B here, joined C there: merging would bring B back.
  const left = mergeSite(ls({ 'kit:clubs': clubs([A]) }), ls({ 'kit:clubs': clubs([A, B, C]) }), base, { clubsBase: [A, B] });
  assert.equal(left.localStorage['kit:clubs'], clubs([A]), 'this device\'s list stays');
  assert.deepEqual(left.clubChoice, { here: ['Club A'], account: ['Club A', 'Club B', 'Club C'] });
  // Both at the cap with different clubs.
  const cap = mergeSite(ls({ 'kit:clubs': clubs([A, B, C, D, E]) }), ls({ 'kit:clubs': clubs([A, B, C, D, F]) }), keyHashes(ls({ 'kit:clubs': clubs([A, B, C, D]) })), { clubsBase: [A, B, C, D] });
  assert.ok(cap.clubChoice);
  // Both joined one each, under the cap, nothing left: merged as before.
  const joined = mergeSite(ls({ 'kit:clubs': clubs([A, B, G]) }), ls({ 'kit:clubs': clubs([A, B, C]) }), base, { clubsBase: [A, B] });
  assert.equal(joined.clubChoice, undefined);
  assert.deepEqual(JSON.parse(joined.localStorage['kit:clubs']).list.map(x => x.c), [A, B, C, G]);
  // Through the pages: B left club B, A joined C; B's /you/ shows one card, sends nothing of the site, and each pick
  // does what it says.
  for (const [pick, want] of [['keep', [A]], ['use', [A, B, C]]]) {
    const srv = server(), clock = { t: Date.parse('2026-12-10T12:00:00Z') }, p = pages(srv, clock);
    const a = signedIn({ 'kit:clubs': clubs([A, B]), 'kit:lang': 'en' }); await p.you(a);
    const b = signedIn({}); await p.you(b);
    assert.equal(b.getItem('kit:clubs'), clubs([A, B]));
    b.setItem('kit:clubs', clubs([A])); a.setItem('kit:clubs', clubs([A, B, C])); a.setItem('kit:lang', 'tr');
    await p.you(a);
    srv.log.length = 0;
    const y = await p.you(b);
    assert.deepEqual(y.conflicts.map(c => [c.slug, c.kind, c.here, c.account]), [['site', 'clubs', ['Club A'], ['Club A', 'Club B', 'Club C']]]);
    assert.ok(!srv.log.includes('PUT group/site'), 'the site group is not sent while the clubs wait');
    assert.equal(b.getItem('kit:lang'), 'tr', 'other settings still came in');
    assert.equal(b.getItem('kit:clubs'), clubs([A]));
    await p.pick(b, y.conflicts[0], pick);
    assert.deepEqual(JSON.parse(b.getItem('kit:clubs')).list.map(x => x.c), want);
    assert.deepEqual(JSON.parse((await srv.body('site')).localStorage['kit:clubs']).list.map(x => x.c), want);
    assert.deepEqual((await p.you(b)).conflicts, []);
    await p.you(a);
    assert.deepEqual(JSON.parse(a.getItem('kit:clubs')).list.map(x => x.c), want, 'A follows on its next pass');
  }
});

test('L5: "Use the account\'s" over an empty copy and a Keep the account cannot hold each say what happened', async () => {
  const srv = server(), clock = { t: Date.parse('2026-12-10T12:00:00Z') }, p = pages(srv, clock);
  const a = signedIn({ 'lantern-night': '4' }); await p.bring(a);
  const b = signedIn({ 'lantern-night': '2' });
  const c = (await p.bring(b)).conflicts[0];
  // The account's copy loses its save (another device wrote an empty one).
  srv.groups.set('lantern', { version: 9, body: await encodeBody({ localStorage: {}, indexedDB: {} }), at: 1 });
  await assert.rejects(resolveConflict('lantern', 'use', { storage: b, fetch: srv.fetch, version: 9 }), e => e instanceof EmptyCopy);
  const you = readFileSync(new URL('../experiments/you/you.js', import.meta.url), 'utf8');
  for (const k of ['empty', 'tooBig']) assert.equal((you.match(new RegExp(`\\b${k}: '`, 'g')) ?? []).length, 2, `${k} in English and Turkish`);
  assert.match(you, /EmptyCopy/); assert.match(you, /413/);
  assert.ok(c);
});

test('the unproven progress fields, from the games\' own modules: Defence, Fox, Ant Promotion and Advisors', async () => {
  const d = await import('../experiments/defence/sim.js'), camp = await import('../experiments/defence/campaign.js');
  const run = d.newRun(7, {}, 'gut'); const start = JSON.stringify(d.toSave(run));
  for (let i = 0; i < 6000; i++) d.step(run);
  for (const [k, v] of [['defence:run:v2', start], ['defence:run:v2', JSON.stringify(d.toSave(run))], ['defence:run:v2', 'null'], ['defence:campaign:v1', JSON.stringify({ ...camp.fresh(), runs: 3 })]]) assert.equal(keyProgress('defence', k, v), null, k);
  // The current Fox save holds progress inside a compressed book. The generic account scan cannot compare it.
  const { oldSave } = await import('../experiments/fox/fixtures.mjs'), { compact } = await import('../experiments/fox/traces.js');
  const { key } = await import('../experiments/fox/storage.js');
  const book = oldSave();
  assert.ok(book.run.company.completed > 0);
  assert.equal(keyProgress('fox', key, JSON.stringify(compact(book))), null);
  // Ant Promotion's rival keeps its temperament's chase turn rate: not progress.
  const ant = await import('../experiments/ant-promotion/sim.js');
  const knobs = Object.values(ant.TEMPERAMENTS);
  assert.ok(knobs.some(k => Number.isInteger(k.turn)), 'a knob a progress scan would misread');
  assert.equal(keyProgress('ant-promotion', 'ant-promotion:v1', JSON.stringify({ stack: [0, 1], xp: 3, nem: { gen: 1, sim: { f: 2, knobs: knobs[0] } } })), null);
  // Advisors: seasons of seeds and acts (advisors/sim.js toSave).
  const adv = await import('../experiments/advisors/sim.js');
  assert.equal(keyProgress('advisors', 'advisors:season:v3', JSON.stringify(adv.toSave({ chain: [], seed: 4, acts: ['a', 'n'], r: 3 }))), null);
});

test('kit/took.js reloads a page only when the game\'s group is in its path: every page that loads it, by its literal keys', () => {
  const call = /\b(?:getItem|setItem|removeItem|readJson|writeJson)\(\s*(['"`])([^'"`$\s]{2,80})\1/g;
  const named = /\b[A-Za-z_$][\w$]*(?:key|Key|KEY|STORAGE)[\w$]*\s*[:=]\s*(['"`])([^'"`$\s]{2,80})\1/g;
  const pages = [];
  for (const top of readdirSync(join(ROOT, 'experiments'))) {
    for (const dir of top === 'small' ? readdirSync(join(ROOT, 'experiments/small')).map(x => `small/${x}`) : [top]) {
      const file = join(ROOT, 'experiments', dir, 'index.html');
      try { if (/<script type="module" src="[./]*kit\/took\.js"><\/script>/.test(readFileSync(file, 'utf8'))) pages.push(dir); } catch { /* not a page */ }
    }
  }
  assert.equal(pages.length, 34);
  assert.ok(pages.includes('exile'));
  assert.ok(pages.includes('bucketline'));
  assert.ok(pages.includes('nighttrain') && pages.includes('threecrowns'));
  assert.ok(pages.includes('shadow') && pages.includes('substitute'));
  assert.ok(!pages.includes('holdstill') && !pages.includes('fixit'));
  assert.ok(pages.includes('fox'));
  assert.ok(!pages.includes('lantern'));
  const misses = [];
  for (const dir of pages) {
    const keys = new Set();
    const walk = d => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) { if (!/^(check|test|node_modules)$/.test(n)) walk(p); } else if (/\.(js|html)$/.test(n) && !/(check|test|bots)/.test(n)) { const t = readFileSync(p, 'utf8'); for (const m of t.matchAll(call)) keys.add(m[2]); for (const m of t.matchAll(named)) keys.add(m[2]); } } };
    walk(join(ROOT, 'experiments', dir));
    const segments = `/${dir}/`.split('/');
    for (const k of keys) { const g = accountGroup(k); if (g && g !== 'site' && !segments.includes(g)) misses.push(`${dir}: ${k} -> ${g}`); }
  }
  // Keys of these pages whose group is not in the page's path: a take of that group does not reload the page.
  // The only ones are not storage keys: HTML enterkeyhint values and duel's control map (hockey: 'drag'), which the
  // walk's "name with key in it" pattern reads as keys.
  assert.deepEqual(misses.sort(), ['duel: drag -> misc-drag', 'duel: go -> misc-go', 'pair: done -> misc-done', 'pair: go -> misc-go', 'pair: next -> misc-next']);
});

// ---- Header and /you/ round (2026-12-10). ----

// Privacy: keys the lab, the tester notes page and live tables write. The about page says the lab's id and records are
// not part of an account; tester notes and a table seat (an 18-character key that holds a seat) belong to one browser.
test('lab keys, tester notes keys and table seats never go to the account', () => {
  for (const key of ['hf-lab-debug', 'hf-lab-send-localhost', 'hf-lab:once:telemetry-notice-v1', 'hf-lab-recording', 'hf-lab-run:glance', 'hf-lab-session:glance',
    'hf-lab-preference', 'notes.k', 'notes.tried', 'notes.lang', 'notes.outbox', 'kit-room:pitch:QWER12', 'kit-room:ring:ABCD'])
    assert.equal(accountGroup(key), null, key);
  // Retired games and pages keep their saves in the account: they are saves, not device keys.
  assert.equal(accountGroup('matchmaker-save'), 'misc-matchmaker');
  assert.equal(accountGroup('exp:opened'), 'misc-exp-opened');
});

// A group whose every key this client now keeps out of the account is deleted from the account on the next pass. Only
// then: a group with a database, one with a key that still travels (under any group), and the site group stay.
test('a group the client no longer owns is deleted from the account on the next pass, and only such a group', async () => {
  const srv = server();
  const put = async (slug, group) => srv.groups.set(slug, { version: 3, at: 1, body: await encodeBody(group) });
  await put('misc-hf-lab', { localStorage: { 'hf-lab-debug': '1', 'hf-lab:once:telemetry-notice-v1': 'x' }, indexedDB: {} });
  await put('misc-kit-room', { localStorage: { 'kit-room:pitch:QWER12': 'abcdefghijklmnopqr' }, indexedDB: {} });
  await put('misc-notes', { localStorage: { 'notes.tried': 'pitch', 'notes.lang': 'en' }, indexedDB: {} });
  // Another device's game, a group with one key that still travels, and an empty one: kept.
  await put('misc-matchmaker', { localStorage: { 'matchmaker-save': '{"a":1}' }, indexedDB: {} });
  await put('misc-hf-mixed', { localStorage: { 'hf-lab-debug': '1', 'matchmaker-save': '{}' }, indexedDB: {} });
  await put('misc-empty', { localStorage: {}, indexedDB: {} });
  await put('misc-hf-db', { localStorage: { 'hf-lab-debug': '1' }, indexedDB: { 'hf-db': { version: 1, stores: {} } } });
  const store = signedIn({ 'lantern-night': '4' });
  const out = await syncAccount({ storage: store, fetch: srv.fetch, sendOnly: true });
  assert.deepEqual([...srv.groups.keys()].sort(), ['lantern', 'misc-empty', 'misc-hf-db', 'misc-hf-mixed', 'misc-matchmaker']);
  assert.deepEqual(srv.log.filter(l => l.startsWith('DELETE')).sort(), ['DELETE group/misc-hf-lab', 'DELETE group/misc-kit-room', 'DELETE group/misc-notes']);
  for (const slug of ['misc-hf-lab', 'misc-kit-room', 'misc-notes']) { assert.ok(!out.waiting.includes(slug), slug); assert.ok(!(slug in out.groups), slug); }
  assert.ok(out.waiting.includes('misc-matchmaker'), 'a kept group is still waiting to be brought in');
  // The next pass reads none of them again: each kept group was checked at its version.
  srv.log.length = 0; await syncAccount({ storage: store, fetch: srv.fetch, sendOnly: true });
  assert.deepEqual(srv.log.filter(l => !l.startsWith('GET state')), []);
  // A newer version is checked again.
  srv.groups.get('misc-matchmaker').version = 4;
  srv.log.length = 0; await syncAccount({ storage: store, fetch: srv.fetch, sendOnly: true });
  assert.deepEqual(srv.log.filter(l => !l.startsWith('GET state')), ['GET group/misc-matchmaker']);
});

test('a device that synced a group before the rule changed: the group goes from the account and from its list', async () => {
  const srv = server();
  const store = signedIn({ 'lantern-night': '4' });
  // What an older client sent: the key travelled then.
  srv.groups.set('misc-hf-lab', { version: 1, at: 1, body: await encodeBody({ localStorage: { 'hf-lab-debug': '1' }, indexedDB: {} }) });
  store.setItem(RECORD, JSON.stringify({ groups: { 'misc-hf-lab': { v: 1, h: 'old', t: 1 } } }));
  store.setItem('hf-lab-debug', '1');
  const out = await sync(store, srv);
  assert.ok(!srv.groups.has('misc-hf-lab'));
  assert.ok(!('misc-hf-lab' in out.groups));
  assert.equal(store.getItem('hf-lab-debug'), '1', 'this browser keeps its own key');
});

test('a delete that fails does not fail the pass, and is tried again on the next one', async () => {
  const srv = server();
  srv.groups.set('misc-kit-room', { version: 1, at: 1, body: await encodeBody({ localStorage: { 'kit-room:pitch:QWER12': 'abcdefghijklmnopqr' }, indexedDB: {} }) });
  const fetch = async (url, init = {}) => (init.method === 'DELETE' ? new Response('{"error":"failed"}', { status: 500 }) : srv.fetch(url, init));
  const store = signedIn({ 'lantern-night': '4' });
  const out = await syncAccount({ storage: store, fetch, sendOnly: true });
  assert.deepEqual(out.failed, []);
  assert.ok(out.sent.includes('lantern'));
  srv.log.length = 0; await syncAccount({ storage: store, fetch: srv.fetch, sendOnly: true });
  assert.ok(!srv.groups.has('misc-kit-room'));
});

test('readRecord keeps the versions of groups checked for ownership, and drops a malformed list', () => {
  assert.deepEqual(readRecord(JSON.stringify({ groups: {}, checked: { 'misc-a': 2, 'BAD SLUG': 1, 'misc-b': 'x' } })).checked, { 'misc-a': 2 });
  assert.equal(readRecord(JSON.stringify({ groups: {}, checked: [] })).checked, undefined);
});

test('1: tutorial progress waits for a choice and a take preserves chosen Lantern settings', async () => {
  const srv = server(), original = signedIn({ 'lantern-tutorial': '1', 'lantern-tutor-at': '3', 'lantern:set:sound': '1' });
  const other = signedIn({ 'lantern-start': '1', 'lantern-tutor-at': '0', 'lantern:set:sound': '0' });
  assert.deepEqual((await sync(original, srv)).sent, ['lantern']);
  const look = () => syncAccount({ storage: other, fetch: srv.fetch, sendOnly: true });
  assert.deepEqual((await look()).waiting, ['lantern']);
  assert.deepEqual((await sync(other, srv)).taken, ['lantern']);
  assert.equal(other.getItem('lantern-tutor-at'), '3');
  assert.equal(other.getItem('lantern:set:sound'), '0');
  const onlySettings = signedIn({});
  srv.groups.set('lantern', { version: 2, at: 2, body: await encodeBody({ localStorage: { 'lantern:set:lamp': 'band' }, indexedDB: {} }) });
  assert.deepEqual((await syncAccount({ storage: onlySettings, fetch: srv.fetch, sendOnly: true })).waiting, []);
});

// As /you/ resets: the server hears of it between the reset marks and the clearing.
const resetAs = async (device, srv) => resetGames(await savedGames(device), device, { fence: slugs => refuseEarlierUploads(slugs, { storage: device, fetch: srv.fetch }) });
test('2: an already dispatched upload cannot change the account after reset', async () => {
  const srv = server(), device = signedIn({ 'lantern-night': '3' });
  await sync(device, srv);
  device.setItem('lantern-night', '4');
  const fetch = async (url, init) => {
    if (init.method === 'PUT') assert.equal(await resetAs(device, srv), true);
    return srv.fetch(url, init);
  };
  await syncAccount({ storage: device, fetch, sendOnly: true });
  assert.equal((await srv.body('lantern')).localStorage['lantern-night'], '3');
  const look = () => syncAccount({ storage: device, fetch: srv.fetch, sendOnly: true });
  assert.deepEqual((await look()).restorable, ['lantern'], 'the account copy is offered');
  device.setItem('lantern-night', '1');
  assert.deepEqual((await look()).choices, ['lantern'], 'a new save asks before it replaces the account copy');
  assert.equal((await srv.body('lantern')).localStorage['lantern-night'], '3');
});

test('a reset on one device costs another device nothing: no false "newer saves", and its own progress is still sent', async () => {
  const srv = server(), a = signedIn({ 'lantern-night': '4' }), b = signedIn();
  await sync(a, srv); await sync(b, srv);
  assert.equal(await resetAs(a, srv), true);
  const quiet = await syncAccount({ storage: b, fetch: srv.fetch, sendOnly: true });
  assert.deepEqual([quiet.waiting, quiet.choices, quiet.failed], [[], [], []]);
  // B's upload is on its way when A resets again: refused once, sent on the next pass.
  const c = signedIn({ 'night-vine:save': '{"day":2}' });
  await sync(c, srv); await sync(b, srv);
  c.setItem('night-vine:save', '{"day":3}');
  const fetch = async (url, init) => { if (init.method === 'PUT') assert.equal(await resetAs(b, srv), true); return srv.fetch(url, init); };
  assert.deepEqual((await syncAccount({ storage: c, fetch, sendOnly: true })).sent, []);
  assert.deepEqual((await syncAccount({ storage: c, fetch: srv.fetch, sendOnly: true })).sent, ['vine']);
  assert.equal((await srv.body('vine')).localStorage['night-vine:save'], '{"day":3}');
});

test('a reset goes on when the account server cannot be told: offline, signed out there, or an older Worker', async () => {
  for (const fetch of [async () => { throw new TypeError('offline'); }, async () => new Response('{}', { status: 401 }), async () => new Response('{}', { status: 404 })]) {
    const device = signedIn({ 'lantern-night': '4' });
    assert.equal(await resetAs(device, { fetch }), true);
    assert.equal(device.getItem('lantern-night'), null);
    assert.ok(device.getItem(RECORD) && device.getItem('hub:acct:reset:lantern'));
  }
  assert.equal(await refuseEarlierUploads(['lantern'], { storage: new Store(), fetch: () => assert.fail('a guest makes no request') }), false);
});

// Another tab holds the turn (kit/save-export.js inTurn) while the account's copy waits to be written, and the game
// saves meanwhile. run() starts the copy; change() is what the game writes during the wait.
async function whileWaiting(t, run, change) {
  let free;
  const held = new Promise(resolve => { free = resolve; });
  t.after(() => free());
  await new Promise(resolve => { navigator.locks.request('hub:acct:saves', () => { resolve(); return held; }); });
  const pending = run().then(value => ({ value }), error => ({ error }));
  for (const end = performance.now() + 5000; !(await navigator.locks.query()).pending.some(l => l.name === 'hub:acct:saves');) {
    assert.ok(performance.now() < end, 'the copy waits its turn');
    await new Promise(resolve => { setImmediate(resolve); });
  }
  change();
  free();
  return pending;
}

test('progress saved while the account copy waits its turn is kept: Bring them in', async t => {
  const srv = server(), a = signedIn({ 'lantern-night': '3' }), b = signedIn();
  await sync(a, srv); await sync(b, srv);
  a.setItem('lantern-night', '4'); await sync(a, srv);
  const { value } = await whileWaiting(t, () => sync(b, srv), () => b.setItem('lantern-night', '9'));
  assert.equal(b.getItem('lantern-night'), '9');
  assert.deepEqual([value.taken, value.failed], [[], ['lantern']]);
  assert.equal((await srv.body('lantern')).localStorage['lantern-night'], '4');
  // The next pass decides again: both sides changed, so the player picks.
  assert.deepEqual((await sync(b, srv)).choices, ['lantern']);
  assert.equal(b.getItem('lantern-night'), '9');
});

test('a key the game writes during the last look before the copy is written is kept', async () => {
  const store = new Store({ 'lantern-night': '3' });
  const same = async () => { store.setItem('lantern-night', '9'); return true; };
  await assert.rejects(applyGroup('lantern', { localStorage: { 'lantern-night': '4' }, indexedDB: {} }, store, { same }), { status: 409 });
  assert.equal(store.getItem('lantern-night'), '9');
});

test('a result saved while the settings merge waits its turn is kept', async t => {
  const srv = server(), a = signedIn({ 'kit:lang': 'en' }), b = signedIn({ 'kit:music': '0' });
  await sync(a, srv);
  const { value } = await whileWaiting(t, () => sync(b, srv), () => b.setItem('hub:results', '{"pour":{"100":"3"}}'));
  assert.equal(b.getItem('hub:results'), '{"pour":{"100":"3"}}');
  assert.deepEqual(value.failed, ['site']);
  assert.deepEqual((await sync(b, srv)).failed, []);
  assert.equal(b.getItem('hub:results'), '{"pour":{"100":"3"}}');
  assert.deepEqual([b.getItem('kit:lang'), b.getItem('kit:music')], ['en', '0'], 'the next pass merges');
});

test("progress saved while a card's pick waits its turn is kept, and the card is drawn again", async t => {
  const srv = server(), a = signedIn({ 'lantern-night': '4', 'kit:lang': 'en' }), b = signedIn({ 'lantern-night': '3', 'kit:music': '0' });
  await sync(a, srv);
  const use = await whileWaiting(t, () => resolveConflict('lantern', 'use', { storage: b, fetch: srv.fetch }), () => b.setItem('lantern-night', '9'));
  assert.equal(b.getItem('lantern-night'), '9');
  assert.equal(use.error?.status, 409);
  const site = await whileWaiting(t, () => resolveConflict('site', 'use', { storage: b, fetch: srv.fetch }), () => b.setItem('hub:results', '{"pour":{"100":"3"}}'));
  assert.equal(b.getItem('hub:results'), '{"pour":{"100":"3"}}');
  assert.equal(site.error?.status, 409);
});

test('4: resetting Night Watch protects the existing scene settings group', async () => {
  const srv = server(), key = 'hf-watch-scene-look', device = signedIn({ [key]: 'ink' });
  assert.deepEqual((await sync(device, srv)).sent, ['misc-hf-watch']);
  assert.equal(await resetGames(await savedGames(device), device), true);
  device.setItem(key, 'ember');
  const report = await syncAccount({ storage: device, fetch: srv.fetch, sendOnly: true, cards: true });
  assert.deepEqual(report.choices, ['misc-hf-watch']);
  assert.equal((await srv.body('misc-hf-watch')).localStorage[key], 'ink');
});

test('12: a reset copy is available again without fetching the same version again', async () => {
  const srv = server(), device = signedIn({ 'lantern-night': '4' });
  await sync(device, srv);
  assert.equal(await resetGames(await savedGames(device), device), true);
  const look = () => syncAccount({ storage: device, fetch: srv.fetch, sendOnly: true });
  assert.deepEqual((await look()).waiting, ['lantern']);
  const next = await look();
  assert.equal(srv.log.filter(s => s === 'GET group/lantern').length, 1);
  assert.deepEqual(next.restorable, ['lantern']);
  assert.deepEqual((await sync(device, srv)).taken, ['lantern']);
});

const carbonDefaults = { 'night-rubbing:save': '{"level":1,"unlocked":1,"sound":true,"ink":"black"}' };
async function carbonAccount(srv) {
  srv.groups.set('night-rubbing', { version: 1, at: 1, body: await encodeBody({ localStorage: carbonDefaults, indexedDB: {} }) });
}
test('13: a checked empty account copy never gets a sync date', async () => {
  const srv = server(), device = signedIn();
  await carbonAccount(srv);
  await sync(device, srv);
  const report = await sync(device, srv);
  assert.equal(readRecord(device.getItem(RECORD)).groups['night-rubbing'].t, undefined);
  assert.ok(!('night-rubbing' in report.groups));
});

test('14: an empty account reset conflict allows keeping the device save', async () => {
  const srv = server(), device = signedIn({ 'night-rubbing:save': '{"level":2,"unlocked":2}' });
  await carbonAccount(srv);
  assert.equal(await resetGames(await savedGames(device), device), true);
  device.setItem('night-rubbing:save', '{"level":3,"unlocked":3}');
  const [card] = (await syncAccount({ storage: device, fetch: srv.fetch, sendOnly: true, cards: true })).conflicts;
  assert.equal(card.accountEmpty, true);
  const result = await settleConflict(card.slug, 'keep', card.v, { storage: device, fetch: srv.fetch, choice: card });
  assert.deepEqual(result.conflicts, []);
  assert.equal((await srv.body(card.slug)).localStorage['night-rubbing:save'], '{"level":3,"unlocked":3}');
});

// Thankful Garden's "Start over" writes an empty garden (it does not remove the key). The confirm card tells a
// signed-in player that the account's copy goes too; this holds the rule that makes the sentence true.
test('Thankful Garden: Start over sends the empty garden, and another signed-in device takes it', async () => {
  const { load, addStar } = await import('../experiments/small/thankful/sim.js');
  const slug = accountGroup('thankful:v1'), group = s => ({ localStorage: { 'thankful:v1': JSON.stringify(s) }, indexedDB: {} });
  const garden = load(null);
  assert.equal(addStar(garden, '2026-12-20', 'bread', ''), true);
  const full = await describeGroup(slug, group(garden)), cleared = await describeGroup(slug, group(load(null)));
  assert.equal(cleared.real, true, 'the empty garden still counts as a save, so it is not replaced by the account copy');
  const record = { groups: { [slug]: { v: 5, h: full.h } } };
  assert.deepEqual(plan({ record, local: { [slug]: cleared }, server: { [slug]: { v: 5 } }, emptyHash: 'none' }), { [slug]: 'send' });
  assert.deepEqual(plan({ record, local: { [slug]: full }, server: { [slug]: { v: 6 } }, emptyHash: 'none' }), { [slug]: 'take' });
  const words = readFileSync(new URL('../experiments/small/thankful/words.js', import.meta.url), 'utf8');
  assert.match(words, /clearText: '[^']*in your account if you are signed in/);
  assert.match(words, /clearText: '[^']*hesabındakileri de/);
});

// ---- One tab at a time (bead lab-vr4w; the design's review, 2026-12-24). Two tabs are two calls on one Store, with this
// runtime's own Web Locks. ----
const turns = { locks: globalThis.navigator?.locks, poll: 5, silence: 8 };
const gate = () => { let open; const opened = new Promise(r => { open = r; }); return { open, opened }; };
const soon = () => new Promise(r => setTimeout(r, 15));
/** srv.fetch that stops at the first request `at` matches, before it ('ask') or after the server did it ('answer'). */
function held(srv, at, where = 'ask') {
  const reached = gate(), go = gate(); let once = false;
  const fetch = async (url, init = {}) => {
    const stop = !once && at(`${init.method ?? 'GET'} ${url.replace('/account-api/', '')}`);
    if (!stop) return srv.fetch(url, init);
    once = true;
    const early = where === 'answer' ? await srv.fetch(url, init) : null;
    reached.open(); await go.opened;
    return early ?? srv.fetch(url, init);
  };
  return { fetch, reached: reached.opened, go: go.open };
}
// A device whose lantern save is older than the account's.
async function behind() {
  const srv = server(), other = signedIn({ 'lantern-night': '3' }); await sync(other, srv);
  const store = signedIn({}); await sync(store, srv); store.removeItem(TOOK);
  store.setItem(RECORD, JSON.stringify({ ...JSON.parse(store.getItem(RECORD)), groups: { lantern: { v: 1, h: (await describeGroup('lantern', { localStorage: { 'lantern-night': '3' } })).h, t: 1 } } }));
  other.setItem('lantern-night', '4'); await sync(other, srv);
  return { srv, store };
}

test('two tabs: a pass begun before a take does not write the older record back over the take\'s marker', async () => {
  const { srv, store } = await behind();
  const slow = held(srv, r => r === 'GET state', 'answer');
  const first = syncAccount({ storage: store, fetch: slow.fetch, sendOnly: true, turns });
  await slow.reached;
  const second = syncAccount({ storage: store, fetch: srv.fetch, turns }); // Bring them in, in the other tab
  await soon(); slow.go(); await first; await second;
  assert.equal(store.getItem('lantern-night'), '4');
  store.setItem('lantern-night', '3'); // a game tab left open writes its old state
  const later = await syncAccount({ storage: store, fetch: srv.fetch, sendOnly: true, turns });
  assert.deepEqual(later.choices, ['lantern'], 'asked about');
  assert.equal((await srv.body('lantern')).localStorage['lantern-night'], '4', 'never sent over the newer save');
});

// lab-3ikz: the account has no copy yet, another tab's first upload starts while the reset waits for the server, and its
// answer comes after the clearing. Without the turn the answer took the mark away and the new save went out unasked.
test('a reset waits for the pass that is running and holds off the next: a late first upload cannot end its mark', async () => {
  const scene = async inTurn => {
    const srv = server(), store = signedIn({ 'lantern-night': '9' });
    const fence = held(srv, r => r === 'POST reset'), late = held(srv, r => r === 'PUT group/lantern', 'answer');
    const work = async () => resetGames(await savedGames(store), store, { fence: slugs => refuseEarlierUploads(slugs, { storage: store, fetch: fence.fetch }) });
    const reset = inTurn ? resetInTurn(work, { storage: store, turns }) : work();
    await fence.reached;
    const pass = syncAccount({ storage: store, fetch: late.fetch, sendOnly: true, turns });
    if (!inTurn) await late.reached; else await soon();
    fence.go(); await reset; late.go(); await pass;
    assert.equal(store.getItem('lantern-night'), null, 'cleared');
    store.setItem('lantern-night', '1');
    await syncAccount({ storage: store, fetch: srv.fetch, sendOnly: true, turns });
    return { srv, store };
  };
  const bad = await scene(false);
  assert.equal((await bad.srv.body('lantern')).localStorage['lantern-night'], '1', 'the known bad case: night 9 replaced without a question');
  const good = await scene(true);
  assert.deepEqual([...good.srv.groups.keys()], ['lantern'], 'only the new save was ever sent');
  assert.equal(good.srv.groups.get('lantern').version, 1);
});

test('a reset waits for a first upload already on its way, and the copy it leaves in the account is asked about', async () => {
  const srv = server(), store = signedIn({ 'lantern-night': '9' }), late = held(srv, r => r === 'PUT group/lantern', 'answer');
  const pass = syncAccount({ storage: store, fetch: late.fetch, sendOnly: true, turns });
  await late.reached;
  let began = false;
  const reset = resetInTurn(async () => { began = true; return resetGames(await savedGames(store), store, { fence: slugs => refuseEarlierUploads(slugs, { storage: store, fetch: srv.fetch }) }); }, { storage: store, turns });
  await soon(); assert.equal(began, false, 'nothing is cleared under a running pass');
  late.go(); await pass; assert.equal(await reset, true);
  store.setItem('lantern-night', '1');
  assert.deepEqual((await syncAccount({ storage: store, fetch: srv.fetch, sendOnly: true, turns })).choices, ['lantern']);
  assert.equal((await srv.body('lantern')).localStorage['lantern-night'], '9', 'the old save is still in the account');
});

test('a reset that stood still until another tab took its turn clears nothing more', async () => {
  const srv = server(), store = signedIn({ 'lantern-night': '9' });
  const fence = held(srv, r => r === 'POST reset'), late = held(srv, r => r === 'PUT group/lantern', 'answer');
  const reset = resetInTurn(async step => resetGames(await savedGames(store), store, { step, fence: slugs => refuseEarlierUploads(slugs, { storage: store, fetch: fence.fetch }) }), { storage: store, turns });
  const told = assert.rejects(reset, Superseded);
  await fence.reached;
  const pass = syncAccount({ storage: store, fetch: late.fetch, sendOnly: true, turns }); // takes over after the silence
  await late.reached;
  fence.go(); await told;
  assert.equal(store.getItem('lantern-night'), '9', 'the save is still here');
  late.go(); await pass;
  assert.equal((await srv.body('lantern')).localStorage['lantern-night'], '9');
  assert.equal(store.getItem('hub:acct:reset:lantern'), null, 'no mark is left behind');
  assert.deepEqual((await syncAccount({ storage: store, fetch: srv.fetch, sendOnly: true, turns })).choices, []);
});

test('a reset taken over between two games says which it cleared and keeps the rest', async () => {
  const store = signedIn({ 'lantern-night': '9', 'night-vine:save': '{"day":2}' });
  let n = 0;
  const result = await resetSelectedGames(await savedGames(store), store, { step: () => { if (++n > 1) throw new Superseded(); } });
  assert.equal(result.reset.length, 1); assert.equal(result.skipped.length, 1);
  const kept = result.skipped[0];
  assert.equal(store.getItem(`hub:acct:reset:${kept}`), null);
  assert.ok(store.getItem(kept === 'vine' ? 'night-vine:save' : 'lantern-night'));
});

test('a guest\'s reset waits for nobody', async () => {
  const locks = { request: () => assert.fail('a guest takes no turn') };
  assert.equal(await resetInTurn(async () => 'done', { storage: new Store(), turns: { locks } }), 'done');
});

test('a sign-out waits for the pass that is running, and no pass brings the record back', async t => {
  const srv = server(), store = signedIn({ 'lantern-night': '3' });
  const slow = held(srv, r => r.startsWith('PUT'));
  const pass = syncAccount({ storage: store, fetch: slow.fetch, turns });
  await slow.reached;
  let out = false; t.mock.method(globalThis, 'fetch', async () => { out = true; return Response.json({ ok: true }); });
  const leaving = signOut({ storage: store, turns });
  await soon(); assert.equal(out, false, 'the session is not ended under a running pass');
  slow.go(); await pass; await leaving;
  assert.equal(store.getItem(RECORD), null);
  assert.deepEqual(await syncAccount({ storage: store, fetch: srv.fetch, turns }), { signedIn: false });
  assert.deepEqual(Object.keys(Object.fromEntries(store.map)), ['lantern-night'], 'nothing of the turn is left either');
});

test('a sign-in to another account waits: the running pass sends nothing there', async t => {
  const a = server(), b = server(), store = signedIn({ 'lantern-night': '3', 'vine-night': '2' });
  let session = a; const jar = { fetch: (url, init) => session.fetch(url, init) }; // one cookie jar, as in a browser
  const slow = held(jar, r => r === 'PUT group/lantern');
  const pass = syncAccount({ storage: store, fetch: slow.fetch, turns });
  await slow.reached;
  const credential = async () => ({ rawId: new ArrayBuffer(0), response: { clientDataJSON: new ArrayBuffer(0) } });
  t.mock.getter(globalThis, 'navigator', () => ({ credentials: { create: credential, get: credential } }));
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (url.endsWith('/options')) return Response.json({ id: 'test', options: { challenge: 'AA', user: { id: 'AA' } } });
    if (url.endsWith('/verify')) { session = b; return Response.json({ ok: true }); }
    return jar.fetch(url, init);
  });
  const entering = signIn({ storage: store, turns });
  await soon(); assert.equal(session, a, 'the session does not change under a running pass');
  slow.go(); await pass; assert.ok(a.groups.has('lantern'));
  await entering; assert.ok(store.getItem(RECORD));
});

test('a tab that is silent while it holds the turn is passed over, and does nothing when it goes on', async () => {
  const { srv, store } = await behind();
  const stuck = held(srv, r => r === 'GET group/lantern', 'answer');
  const first = syncAccount({ storage: store, fetch: stuck.fetch, turns }); const ended = assert.rejects(first, Superseded);
  await stuck.reached;
  const second = await syncAccount({ storage: store, fetch: srv.fetch, turns });
  assert.deepEqual(second.taken, ['lantern']);
  store.setItem('lantern-night', '5'); store.setItem('lantern-best', '5');
  const now = store.getItem(RECORD), asked = srv.log.length;
  stuck.go(); await ended;
  assert.equal(store.getItem('lantern-night'), '5'); assert.equal(store.getItem(RECORD), now); assert.equal(srv.log.length, asked);
});

test('a turn that keeps moving is never taken over, however long others wait', async () => {
  const store = new Store(), order = [];
  const long = turn(store, async step => { for (let i = 0; i < 30; i++) { await new Promise(r => setTimeout(r, 5)); step(); } order.push('long'); }, turns);
  const short = [1, 2].map(n => turn(store, async () => { order.push(n); }, turns));
  await Promise.all([long, ...short]);
  assert.deepEqual(order, ['long', 1, 2]);
});

test('cancelling a queued review immediately releases that page without affecting the holder', async () => {
  const store = new Store(), entered = gate(), leave = gate(), controller = new AbortController();
  const holder = turn(store, async step => { entered.open(); await leave.opened; step(); }, turns);
  await entered.opened;
  let ran = 0;
  const review = () => turn(store, () => ran++, { ...turns, signal: controller.signal });
  try {
    const waiting = review();
    controller.abort();
    await assert.rejects(waiting, { name: 'AbortError' });
    await assert.rejects(review(), { name: 'AbortError' });
  } finally { leave.open(); await holder; }
  await turn(store, () => {}, turns);
  assert.equal(ran, 0);
});

test('without Web Locks the last turn to start goes on and the earlier one stops', async () => {
  const srv = server(), store = signedIn({ 'lantern-night': '3' });
  const slow = held(srv, r => r === 'GET state', 'answer');
  const first = assert.rejects(syncAccount({ storage: store, fetch: slow.fetch }), Superseded);
  await slow.reached;
  assert.deepEqual((await syncAccount({ storage: store, fetch: srv.fetch })).sent, ['lantern']);
  slow.go(); await first;
});

test('the 401 of an old pass does not remove the record of a newer sign-in', async () => {
  const store = signedIn({}), wait = gate();
  const old = assert.rejects(syncAccount({ storage: store, fetch: async () => { await wait.opened; return new Response('{}', { status: 401 }); } }), Superseded);
  await turn(store, async () => store.setItem(RECORD, '{"groups":{},"account":"abcd0002abcd0002"}'));
  wait.open(); await old;
  assert.ok(store.getItem(RECORD));
});

test('a tab that ends between the save and the record leaves the take\'s marker; the next pass finishes the take', async () => {
  for (const by of ['bring', 'use']) {
    const { srv, store } = await behind();
    if (by === 'use') store.setItem('lantern-night', '2');
    // The tab ends here: from the first write of the save on, nothing else of this pass reaches storage.
    let dead = false; const own = store.setItem.bind(store);
    store.setItem = (k, v) => { if (dead) throw new Error('gone'); own(k, v); if (k === 'lantern-night') { dead = true; store.removeItem = () => {}; } };
    await (by === 'bring' ? syncAccount({ storage: store, fetch: srv.fetch }) : resolveConflict('lantern', 'use', { storage: store, fetch: srv.fetch })).catch(() => {});
    delete store.setItem; delete store.removeItem; store.removeItem('hub:acct:turn');
    assert.equal(store.getItem('lantern-night'), '4', `${by}: the save was written`);
    const next = await syncAccount({ storage: store, fetch: srv.fetch, sendOnly: true });
    assert.deepEqual([next.sent, next.conflicts], [[], []], by);
    assert.equal(JSON.parse(store.getItem(TOOK) ?? '{}').slug, 'lantern', `${by}: an open page of the game is told`);
    store.setItem('lantern-night', by === 'use' ? '2' : '3');
    assert.deepEqual((await syncAccount({ storage: store, fetch: srv.fetch, sendOnly: true })).choices, ['lantern'], `${by}: old state is asked about`);
    assert.equal((await srv.body('lantern')).localStorage['lantern-night'], '4');
  }
});

test('storage that cannot keep the marker keeps the save as it is', async () => {
  const { srv, store } = await behind(), own = store.setItem.bind(store);
  store.setItem = (k, v) => { if (k === RECORD) throw new Error('quota'); own(k, v); };
  await assert.rejects(syncAccount({ storage: store, fetch: srv.fetch }), /quota/);
  assert.equal(store.getItem('lantern-night'), '3');
});

test('an upload whose answer is lost is this browser\'s own: play goes on and no card is drawn', async () => {
  const srv = server(), store = signedIn({ 'lantern-night': '3' });
  const lost = async (url, init = {}) => { const r = await srv.fetch(url, init); if (init.method === 'PUT') throw new TypeError('network'); return r; };
  const first = await syncAccount({ storage: store, fetch: lost });
  assert.deepEqual([first.failed, first.groups], [['lantern'], {}], 'not named as kept');
  store.setItem('lantern-night', '4');
  await syncAccount({ storage: store, fetch: lost }); store.setItem('lantern-night', '5'); // twice in a row
  const next = await syncAccount({ storage: store, fetch: srv.fetch });
  assert.deepEqual([next.sent, next.conflicts], [['lantern'], []]);
  assert.equal((await srv.body('lantern')).localStorage['lantern-night'], '5');
  // Another device's save there is still a choice.
  const c = server(), theirs = signedIn({ 'lantern-night': '9' }); await sync(theirs, c);
  const mine = signedIn({ 'lantern-night': '3' }); mine.setItem(RECORD, JSON.stringify({ groups: { lantern: { v: 0, h: '', up: 'ff' } } }));
  assert.deepEqual((await syncAccount({ storage: mine, fetch: c.fetch, sendOnly: true })).choices, ['lantern']);
});

test('full storage does not stop a sign-out', async t => {
  const store = signedIn({}); store.setItem = () => { throw new Error('quota'); };
  t.mock.method(globalThis, 'fetch', async () => Response.json({ ok: true }));
  await signOut({ storage: store, turns });
  assert.equal(store.getItem(RECORD), null);
});

test('the turn and the take marker never leave this browser', () => {
  for (const key of ['hub:acct:turn', TOOK]) { assert.equal(accountGroup(key), null); for (const mode of ['same-browser', 'another-device']) assert.equal(travels(key, mode), false); }
});

// Ends the tab at a storage write: after `last` is written, nothing more of this pass reaches storage.
async function dies(store, last, work) {
  let dead = false; const own = store.setItem.bind(store), take = store.removeItem.bind(store);
  store.setItem = (k, v) => { if (dead) throw new Error('gone'); own(k, v); if (k === last) dead = true; };
  store.removeItem = k => { if (!dead) take(k); };
  await work().catch(() => {});
  delete store.setItem; delete store.removeItem; store.removeItem('hub:acct:turn');
  assert.ok(dead, `the tab ended at ${last}`);
}
const at = (store, srv, minutes = 0, more = {}) => syncAccount({ storage: store, fetch: srv.fetch, now: () => Date.now() + minutes * 60_000, ...more });

test('a take cut in half is never sent over the account\'s whole save, however late', async () => {
  const srv = server(), other = signedIn({ 'lantern-night': '5', 'lantern-best': '7', 'lantern-owned': '["red"]' }); await sync(other, srv);
  const store = signedIn({}); await sync(store, srv);
  store.removeItem('lantern-night'); store.removeItem('lantern-best'); store.removeItem('lantern-owned'); // gone here, whole there
  await dies(store, 'lantern-best', () => sync(store, srv));
  assert.equal(store.getItem('lantern-owned'), null, 'half of it is here');
  const later = await at(store, srv, 16, { sendOnly: true });
  assert.deepEqual([later.sent, later.choices], [[], ['lantern']]);
  assert.equal((await srv.body('lantern')).localStorage['lantern-owned'], '["red"]');
});

test('a take that was cut off is finished by the next one, though the account moved on', async () => {
  const { srv, store } = await behind(), other = signedIn({ 'lantern-night': '4' }); await sync(other, srv);
  await dies(store, 'lantern-night', () => sync(store, srv));
  other.setItem('lantern-night', '6'); await sync(other, srv);
  const next = await sync(store, srv);
  assert.deepEqual([next.taken, next.conflicts, store.getItem('lantern-night')], [['lantern'], [], '6']);
  // Settings: what a cut-off take wrote is not this device's own change.
  const s = server(), a = signedIn({ 'kit:lang': 'en' }), b = signedIn({ 'kit:lang': 'en' }); await sync(a, s); await sync(b, s);
  a.setItem('kit:lang', 'tr'); await sync(a, s);
  await dies(b, 'kit:lang', () => sync(b, s));
  a.setItem('kit:lang', 'de'); await sync(a, s); await sync(b, s); await sync(a, s);
  assert.deepEqual([a.getItem('kit:lang'), b.getItem('kit:lang'), (await s.body('site')).localStorage['kit:lang']], ['de', 'de', 'de']);
});

test('the window in which old state is asked about counts from when a cut-off take was finished', async () => {
  const { srv, store } = await behind();
  await dies(store, 'lantern-night', () => sync(store, srv));
  const finished = Date.now() + 30 * 60_000;
  await at(store, srv, 30, { sendOnly: true });
  const R = JSON.parse(store.getItem(RECORD)).groups.lantern;
  assert.ok(R.w >= finished && R.pend === undefined);
});

test('a take that fails leaves the group\'s record as it was', async () => {
  const { srv, store } = await behind(), before = JSON.parse(store.getItem(RECORD)).groups.lantern;
  const own = store.setItem.bind(store); let once = true;
  store.setItem = (k, v) => { if (k === 'lantern-night' && once) { once = false; throw new Error('quota'); } own(k, v); };
  assert.deepEqual((await sync(store, srv)).failed, ['lantern']);
  assert.deepEqual(JSON.parse(store.getItem(RECORD)).groups.lantern, before);
});

test('a tab that lost its turn writes no save, and puts nothing back over what came after', async () => {
  const group = { localStorage: { 'lantern-night': '9', 'lantern-best': '9' }, indexedDB: {} };
  const store = new Store({ 'lantern-night': '3' });
  await assert.rejects(applyGroup('lantern', group, store, { step: () => { throw new Superseded(); } }), Superseded);
  assert.deepEqual(store.dump(), { 'lantern-night': '3' });
  let steps = 0; const own = store.setItem.bind(store);
  store.setItem = (k, v) => { if (k === 'lantern-best') throw new Error('quota'); own(k, v); };
  await assert.rejects(applyGroup('lantern', group, store, { step: () => { if (++steps > 1) throw new Superseded(); } }), Superseded);
  assert.equal(store.getItem('lantern-night'), '9');
});

test('with storage full a tab that was passed over still stops', async () => {
  const store = new Store({ 'hub:acct:turn': 'left-by-a-closed-tab 4' }), wait = gate(), done = [];
  store.setItem = () => { throw new Error('quota'); };
  const old = assert.rejects(turn(store, async step => { await wait.opened; step(); done.push('old'); }, turns), Superseded);
  await turn(store, async step => { step(); done.push('new'); }, turns);
  wait.open(); await old;
  assert.deepEqual(done, ['new']);
});

test('a sign-out passed over while the server answered is still a sign-out, and spares a sign-in made since', async t => {
  for (const since of [false, true]) {
    const store = signedIn({ 'kit:name': 'Fern', 'lantern-night': '3' }), wait = gate(), reached = gate(); let session = true;
    t.mock.method(globalThis, 'fetch', async url => {
      if (url.endsWith('/signout')) { session = false; reached.open(); await wait.opened; return Response.json({ ok: true }); }
      return session ? Response.json({ account: 'abcd0002abcd0002', passkeys: 1, groups: [] }) : Response.json({}, { status: 401 });
    });
    const leaving = signOut({ storage: store, turns });
    await reached.opened;
    await turn(store, async () => { if (since) { session = true; store.setItem('kit:name', 'Ivy'); } }, turns);
    wait.open(); await leaving;
    assert.deepEqual([store.getItem(RECORD) !== null, store.getItem('kit:name')], since ? [true, 'Ivy'] : [false, null]);
    assert.equal(store.getItem('lantern-night'), '3');
  }
});

test('settings taken only in part are not this device\'s own change', async () => {
  for (const moved of [false, true]) {
    const s = server(), a = signedIn({ 'kit:lang': 'en', 'kit:music': '1' }), b = signedIn({ 'kit:lang': 'en', 'kit:music': '1', 'kit:mine': 'x' }); await sync(a, s); await sync(b, s); await sync(a, s);
    a.setItem('kit:lang', 'tr'); a.setItem('kit:music', '0'); a.setItem('kit:new', 'n'); await sync(a, s);
    await dies(b, 'kit:lang', () => sync(b, s));
    assert.equal(b.getItem('kit:music'), '1', 'not written yet');
    b.setItem('kit:mine', 'y'); // changed here since: that one is
    if (moved) { a.setItem('kit:lang', 'de'); await sync(a, s); }
    await sync(b, s); await sync(a, s);
    const want = { 'kit:lang': moved ? 'de' : 'tr', 'kit:music': '0', 'kit:new': 'n', 'kit:mine': 'y' };
    for (const got of [Object.fromEntries(a.map), Object.fromEntries(b.map), (await s.body('site')).localStorage]) for (const [k, v] of Object.entries(want)) assert.equal(got[k], v, k);
    assert.equal(JSON.parse(b.getItem(RECORD)).groups.site.pend, undefined);
  }
});

test('a pass or a pick that waited while another tab signed out asks the server nothing', async () => {
  for (const work of [(store, srv) => syncAccount({ storage: store, fetch: srv.fetch, turns }), (store, srv) => settleConflict('lantern', 'keep', 1, { storage: store, fetch: srv.fetch, turns }).catch(e => ({ signedIn: false, e }))]) {
    const srv = server(), store = signedIn({ 'lantern-night': '3' }), wait = gate(), began = gate();
    const leaving = turn(store, async () => { began.open(); await wait.opened; store.removeItem(RECORD); }, turns);
    await began.opened; const pass = work(store, srv); wait.open(); await leaving;
    assert.equal((await pass).signedIn, false);
    assert.deepEqual(srv.log, []);
  }
});

test('a list changed here after a take was cut off before it is combined, and clubs ask', async () => {
  const clubs = (...cs) => JSON.stringify({ v: 1, list: cs.map(c => ({ c, k: 'k'.repeat(16) + c[0], n: `Club ${c[0]}` })) });
  const start = { 'aa:first': '1', 'hub:opened': JSON.stringify({ lantern: 100 }), 'kit:clubs': clubs('AAAAAAAA'), 'kit:lang': 'en' };
  const s = server(), a = signedIn(start), b = signedIn(start); await sync(a, s); await sync(b, s); await sync(a, s);
  a.setItem('hub:opened', JSON.stringify({ lantern: 100, vine: 200 })); a.setItem('kit:lang', 'tr'); await sync(a, s);
  await dies(b, 'kit:lang', () => sync(b, s));
  b.setItem('hub:opened', JSON.stringify({ lantern: 900 })); // the root page notes a visit
  assert.deepEqual((await sync(b, s)).choices ?? [], []); await sync(a, s);
  for (const got of [a.getItem('hub:opened'), b.getItem('hub:opened'), (await s.body('site')).localStorage['hub:opened']]) assert.deepEqual(JSON.parse(got), { lantern: 900, vine: 200 });

  a.setItem('kit:clubs', clubs('AAAAAAAA', 'BBBBBBBB')); a.setItem('kit:lang', 'de'); await sync(a, s);
  await dies(b, 'kit:lang', () => sync(b, s));
  b.setItem('kit:clubs', clubs('AAAAAAAA', 'CCCCCCCC'));
  const out = await sync(b, s);
  assert.deepEqual(out.choices, ['site'], 'the player is asked');
  assert.deepEqual(JSON.parse((await s.body('site')).localStorage['kit:clubs']).list.map(x => x.c), ['AAAAAAAA', 'BBBBBBBB'], 'the club joined there is still in the account');
});
