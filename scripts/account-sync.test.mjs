// The account sync rule (experiments/kit/account-sync.js, games bead lab-72tc), written from the spec before the code.
// Saves have no timestamps, so "newer" is never guessed: each game ("group") compares this device's content with what
// it had at the last sync (a hash) and the server's version with the one it last saw.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { plan, readRecord, splitBundle, databaseGroup, accountGroup, mergeSite, keyHashes, hashGroup, realSave, RECORD, MAX_BODY, encodeBody, decodeBody, SETTINGS, TAKE_WINDOW, describeGroup, takeMark, databaseMismatch } from '../experiments/kit/account-sync.js';
import { syncAccount, resolveConflict, applyGroup, settleConflict } from '../experiments/kit/account.js';
import { travels, groupOf, SLUGS } from '../experiments/kit/move.js';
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
const KNOWN_SETTINGS = ['all:set:look', 'all:set:previews', 'hub:opened', 'hub:results', 'hub:small:at', 'hub:small:open', 'hub:small:order', 'hub:small:sound', 'hub:small:three',
  'kit:ask:done:', 'kit:ask:first:', 'kit:clubs', 'kit:home:done:', 'kit:lang', 'kit:music'];
// Literals the walk finds that are not storage keys (an event name, a channel tag, a message type).
const NOT_STORAGE = [];
const unlisted = keys => keys.filter(k => !NOT_STORAGE.includes(k) && accountGroup(k) === 'site' && !KNOWN_SETTINGS.includes(k)).sort();
test('no literal key in the live games merges silently unless it is a known setting', () => {
  const keys = liveKeys();
  for (const known of ['his-word-save-v1', 'alder-follow', 'kit:lang', 'hub:results', 'all:set:look', 'hub:small:sound']) assert.ok(keys.includes(known), `the walk finds ${known}`);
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
  assert.deepEqual(JSON.parse(many.localStorage['kit:clubs']).list.map(x => x.c), ['AAAAAAAA', 'BBBBBBBB', 'CCCCCCCC', 'DDDDDDDD', 'EEEEEEEE'], 'at most five, as club.js keeps');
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
  class Failing extends Store { constructor(e, n) { super(e); this.n = n; } setItem(k, v) { if (--this.n === 0) throw new Error('quota'); super.setItem(k, v); } }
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
  assert.deepEqual(Object.keys(splitBundle({ localStorage: {}, indexedDB: { '/idbfs': { version: 21, stores: {} }, UnityCache: { version: 1, stores: {} } } })), ['db-unitycache']);
});

test('no record: a guest browser makes no request', async () => {
  const srv = server();
  const guest = new Store({ 'lantern-night': '3' });
  assert.deepEqual(await sync(guest, srv), { signedIn: false });
  assert.deepEqual(srv.log, []);
});
