// The account sync rule (experiments/kit/account-sync.js, games bead lab-72tc), written from the spec before the code.
// Saves have no timestamps, so "newer" is never guessed: each game ("group") compares this device's content with what
// it had at the last sync (a hash) and the server's version with the one it last saw.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { plan, readRecord, splitBundle, databaseGroup, mergeSite, keyHashes, hashGroup, realSave, RECORD, MAX_BODY, encodeBody, decodeBody } from '../experiments/kit/account-sync.js';
import { syncAccount, resolveConflict } from '../experiments/kit/account.js';
import { travels } from '../experiments/kit/move.js';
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
  const base = keyHashes(ls({ 'kit:lang': 'en', 'kit:music': '1', 'hub:seen': '1', 'kit:gone': 'x' }));
  const merged = mergeSite(
    ls({ 'kit:lang': 'en', 'kit:music': '0', 'hub:seen': '2', 'kit:gone': 'x', 'kit:mine': 'a' }), // changed music, seen; added mine
    ls({ 'kit:lang': 'tr', 'kit:music': '1', 'hub:seen': '3', 'kit:theirs': 'b' }), // changed lang, seen; removed gone; added theirs
    base,
  );
  assert.deepEqual(merged.localStorage, {
    'kit:lang': 'tr', // only the account changed it
    'kit:music': '0', // only this device changed it
    'hub:seen': '2', // both changed it: this device's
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
  const dbs = splitBundle({ localStorage: { 'kit:lang': 'en' }, indexedDB: { '/idbfs': { version: 21, stores: {} }, UnityCache: { version: 3, stores: {} } } });
  assert.deepEqual(Object.keys(dbs).sort(), ['db-idbfs', 'db-unitycache', 'site']);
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
  dump() { return Object.fromEntries([...this.map].filter(([k]) => k !== RECORD).sort()); }
}
// The account Worker's group endpoints, in memory, with its version rule (409 with the current version on a mismatch).
function server() {
  const groups = new Map(); const log = []; const race = new Set(); const onGet = new Map();
  const fetch = async (url, init = {}) => {
    const path = new URL(url, 'https://pocketpicnic.party').pathname.replace('/account-api/', ''), method = init.method ?? 'GET';
    log.push(`${method} ${path}`);
    const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
    if (path === 'state') return reply(200, { account: 'abcd0001abcd0001', passkeys: 1, groups: [...groups].map(([slug, g]) => ({ slug, version: g.version, updatedAt: g.at, size: g.body.length })) });
    const slug = path.slice('group/'.length), g = groups.get(slug);
    if (method === 'GET') onGet.get(slug)?.();
    if (method === 'GET') return g ? reply(200, { slug, version: g.version, body: g.body }) : reply(404, { version: 0 });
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
  const a = signedIn({ 'kit:lang': 'en', 'hub:seen': '1' }), b = signedIn({ 'kit:lang': 'en', 'hub:seen': '1' });
  await sync(a, srv); await sync(b, srv);
  a.setItem('kit:lang', 'tr');
  let n = 1;
  for (const s of [a, b, a, b]) { s.setItem('hub:seen', String(++n)); assert.deepEqual((await sync(s, srv)).conflicts, []); }
  assert.equal(b.getItem('kit:lang'), 'tr');
  assert.equal(a.getItem('kit:lang'), 'tr', 'and A did not get its old value back');
  b.setItem('kit:music', '0');
  for (const s of [b, a]) { s.setItem('hub:seen', String(++n)); await sync(s, srv); }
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
  await sync(b, srv);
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

test('no record: a guest browser makes no request', async () => {
  const srv = server();
  const guest = new Store({ 'lantern-night': '3' });
  assert.deepEqual(await sync(guest, srv), { signedIn: false });
  assert.deepEqual(srv.log, []);
});
