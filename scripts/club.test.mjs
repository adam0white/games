// Friends' clubs on the page side: experiments/kit/club.js (the device's list, links, what is sent) and the card on /today/
// (experiments/today/clubs.js renderClub). The server side is tested in workers/lab-ai/test/club.test.mjs.
import assert from 'node:assert/strict';
import test from 'node:test';
import { clubs, makeClub, joinClub, leaveClub, readClub, clubScore, clubForget, clubLink, clubFromLink, cleanClubCode, memberKey, CLUB_KEY, CLUB_MAX } from '../experiments/kit/club.js';
import { renderClub, renderInvite, CLUB_GAMES } from '../experiments/today/clubs.js';
import { TABLES } from '../experiments/today/words.js';
import { CLUB } from '../workers/lab-ai/src/club.mjs';

const memory = () => { const m = new Map(); return { m, readJson: (k, f) => (m.has(k) ? JSON.parse(m.get(k)) : f), writeJson: (k, v) => { m.set(k, JSON.stringify(v)); return true; } }; };
// A fetch stand-in that records each call and answers from a function of (path, body).
function fakeFetch(answer) {
  const calls = [];
  const fetcher = async (url, init = {}) => { const body = init.body ? JSON.parse(init.body) : null; calls.push({ url, method: init.method ?? 'GET', body }); const [status, out] = answer(url, body); return new Response(JSON.stringify(out), { status }); };
  return { calls, fetcher };
}
const KEY = 'abcdefghijklmnopqrstuvwx';

test('the device list: checked on read, at most five, one per code', () => {
  const store = memory();
  assert.deepEqual(clubs(store), []);
  store.writeJson(CLUB_KEY, { v: 1, list: [{ c: 'ABCDEFGH', k: KEY, n: 'Crew' }, { c: 'ABCDEFGH', k: KEY, n: 'Again' }, { c: 'abcdefgh', k: KEY }, { c: 'ABCDEFGI', k: KEY }, { c: 'ZZZZZZZZ', k: 'short' }, null, { c: 'YYYYYYYY', k: KEY, n: '' }] });
  assert.deepEqual(clubs(store), [{ c: 'ABCDEFGH', k: KEY, n: 'Crew' }, { c: 'YYYYYYYY', k: KEY, n: 'Friends' }]);
  store.writeJson(CLUB_KEY, { v: 2, list: [{ c: 'ABCDEFGH', k: KEY }] }); assert.deepEqual(clubs(store), [], 'an unknown format reads as none');
  store.writeJson(CLUB_KEY, { v: 1, list: Array.from({ length: 9 }, (_, i) => ({ c: `ABCDEFG${'23456789J'[i]}`, k: KEY, n: 'x' })) });
  assert.equal(clubs(store).length, CLUB_MAX);
  assert.equal(CLUB_MAX, CLUB.perDevice, 'the page and the server agree on five');
  assert.match(memberKey(), /^[a-z0-9]{24}$/);
});

test('links: /today/?club=CODE, read back only when it is a real code', () => {
  const where = new URL('https://play.adamwhite.work/lantern/?daily=1#x');
  assert.equal(clubLink('ABCDEFGH', where), 'https://play.adamwhite.work/today/?club=ABCDEFGH&src=friend');
  assert.equal(clubFromLink(new URL('https://play.adamwhite.work/today/?club=abcd-efgh')), 'ABCDEFGH');
  for (const bad of ['?club=ABCDEFGI', '?club=ABC', '?club=', '', '?table=ABCDEFGH']) assert.equal(clubFromLink(new URL('https://play.adamwhite.work/today/' + bad)), '', bad);
  assert.equal(cleanClubCode('<script>'), '');
});

test('make, join, leave: what is sent and what is kept', async () => {
  const store = memory(), { calls, fetcher } = fakeFetch((url, body) => url.endsWith('/new') ? [200, { code: 'ABCDEFGH', name: body.name }] : url.endsWith('/ZZZZZZZZ') ? [404, { error: 'none' }] : url.endsWith('/FFFFFFFF') ? [409, { error: 'full' }] : [200, { name: 'Their club', members: 3, ok: true }]);
  const opts = { store, fetcher };
  assert.deepEqual(await makeClub('River crew', opts), { code: 'ABCDEFGH', name: 'River crew' });
  assert.equal(calls[0].url, '/lab-api/club/new'); assert.deepEqual(Object.keys(calls[0].body).sort(), ['k', 'name']);
  const k = clubs(store)[0].k; assert.equal(calls[0].body.k, k);
  assert.deepEqual(await joinClub('HHHHHHHH', opts), { name: 'Their club', members: 3 });
  assert.deepEqual(calls[1].body, { join: clubs(store)[1].k }); assert.notEqual(clubs(store)[1].k, k, 'a new key for each club');
  assert.deepEqual(await joinClub('ZZZZZZZZ', opts), { error: 'none' }); assert.deepEqual(await joinClub('FFFFFFFF', opts), { error: 'full' });
  assert.deepEqual(clubs(store).map(c => c.c), ['ABCDEFGH', 'HHHHHHHH'], 'a refused join keeps nothing');
  await joinClub('HHHHHHHH', opts); assert.equal(clubs(store).length, 2, 'joining again is the same club, same key'); assert.equal(calls.at(-1).body.join, clubs(store)[1].k);
  await leaveClub('HHHHHHHH', opts); assert.deepEqual(calls.at(-1).body, { leave: calls[1].body.join });
  assert.deepEqual(clubs(store).map(c => c.c), ['ABCDEFGH']);
  const down = { store, fetcher: async () => { throw new Error('offline'); } };
  await leaveClub('ABCDEFGH', down); assert.deepEqual(clubs(store), [], 'leaving offline still forgets the club here');
  for (let i = 0; i < CLUB_MAX; i++) await joinClub(`AAAAAAA${'23456789'[i]}`, opts);
  const before = calls.length;
  assert.deepEqual(await makeClub('Six', opts), { error: 'max' }); assert.deepEqual(await joinClub('BBBBBBBB', opts), { error: 'max' });
  assert.equal(calls.length, before, 'over the limit nothing is sent');
});

test('scores: nothing is sent from a device in no club; otherwise one request with every club', async () => {
  const store = memory(), { calls, fetcher } = fakeFetch(() => [200, { kept: ['ABCDEFGH'], gone: [], ok: true }]), opts = { store, fetcher };
  assert.equal(await clubScore({ g: 'lantern-daily', id: 'id', n: 'Ada', s: 5, r: 'r' }, opts), null);
  assert.equal(await clubForget('some-id', opts), null);
  assert.equal(calls.length, 0, 'no club, no request');
  store.writeJson(CLUB_KEY, { v: 1, list: [{ c: 'ABCDEFGH', k: KEY, n: 'A' }, { c: 'HHHHHHHH', k: KEY.toUpperCase(), n: 'B' }] });
  await clubScore({ g: 'lantern-daily', id: 'player-id', n: 'Ada', s: 500, r: 'run-id' }, opts);
  assert.deepEqual(calls[0], { url: '/lab-api/club/score', method: 'POST', body: { g: 'lantern-daily', id: 'player-id', n: 'Ada', s: 500, r: 'run-id', c: [['ABCDEFGH', KEY], ['HHHHHHHH', KEY.toUpperCase()]] } });
  await clubForget('player-id', opts);
  assert.deepEqual(calls[1].body, { id: 'player-id', c: ['ABCDEFGH', 'HHHHHHHH'] }, 'a removal names the codes, never the member keys');
});

test('reading a club: the shape is checked; an error says which', async () => {
  const opts = { fetcher: async () => new Response(JSON.stringify({ name: 'Crew', members: 2, day: '2026-11-30', rows: [{ g: 'lantern-daily', n: 'Ada', s: 9.7 }, { g: 1 }, null, { g: 'lantern-daily', n: 'x'.repeat(50), s: 3 }] })) };
  assert.deepEqual(await readClub('ABCDEFGH', opts), { name: 'Crew', members: 2, day: '2026-11-30', rows: [{ g: 'lantern-daily', n: 'Ada', s: 9 }, { g: 'lantern-daily', n: 'x'.repeat(32), s: 3 }] });
  assert.deepEqual(await readClub('ABCDEFGH', { fetcher: async () => new Response('{}', { status: 404 }) }), { error: 'none' });
  assert.deepEqual(await readClub('ABCDEFGH', { fetcher: async () => new Response('<html>', { status: 200 }) }), { error: 'net' });
});

// ---------- the card ----------
class Text { constructor(s) { this.textContent = String(s); } }
class El {
  constructor(tag) { this.tagName = tag.toUpperCase(); this.childNodes = []; this.attrs = {}; this.className = ''; }
  set innerHTML(v) { throw new Error('innerHTML was set: ' + v); }
  set textContent(v) { this.childNodes = [new Text(v)]; }
  get textContent() { return this.childNodes.map(n => n.textContent).join(''); }
  append(...nodes) { for (const n of nodes) this.childNodes.push(typeof n === 'string' ? new Text(n) : n); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
}
const doc = { createElement: tag => new El(tag), createTextNode: s => new Text(s) };
const all = node => [node, ...(node.childNodes ?? []).flatMap(all)];
const byClass = (node, cls) => all(node).filter(n => n.className?.split(' ').includes(cls));
const words = lang => (key, vars) => { const s = TABLES[lang][key] ?? key; return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : s; };
const ctx = { t: words('en'), num: n => new Intl.NumberFormat('en').format(n) };
const club = { c: 'ABCDEFGH', k: KEY, n: 'Crew' };

test('the card counts members who shared a score, shows scores best first and keeps names as text', () => {
  const nasty = '<img src=x onerror=alert(1)>';
  const box = renderClub(doc, club, { name: 'River crew', members: 4, rows: [{ g: 'lantern-daily', n: 'Bo', s: 900 }, { g: 'lantern-daily', n: nasty, s: 1200 }, { g: 'sling', n: 'Zed', s: 5 }] }, ctx);
  assert.equal(byClass(box, 'club-name')[0].textContent, 'River crew');
  assert.equal(byClass(box, 'club-who')[0].textContent, "Lantern · Today's river · 2 of 4 shared a score today");
  assert.deepEqual(byClass(box, 'club-row').map(r => r.textContent), [`${nasty}1,200`, 'Bo900'], 'a name with markup is its own text; the old all-time Sling board is excluded');
  assert.equal(byClass(box, 'place').length, 0, 'no numbered places');
  assert.equal(byClass(box, 'club-line')[0].textContent, TABLES.en.clubSome);
  const line = info => byClass(renderClub(doc, club, info, ctx), 'club-line')[0].textContent;
  assert.equal(line({ name: 'x', members: 1, rows: [] }), TABLES.en.clubAlone);
  assert.equal(line({ name: 'x', members: 3, rows: [] }), 'Nobody here has shared a score today. Everyone gets the same river.');
  assert.equal(line({ name: 'x', members: 2, rows: [{ g: 'lantern-daily', n: 'A', s: 1 }, { g: 'lantern-daily', n: 'B', s: 2 }] }), 'Everyone here shared a score today.');
  assert.equal(line({ error: 'none' }), 'This club has closed.'); assert.equal(line({ error: 'net' }), TABLES.en.clubOff); assert.equal(line(undefined), TABLES.en.clubOff);
  assert.equal(byClass(renderClub(doc, club, { error: 'net' }, ctx), 'club-name')[0].textContent, 'Crew', 'offline, the name this device kept');
  const tr = renderClub(doc, club, { name: 'x', members: 3, rows: [{ g: 'lantern-daily', n: 'A', s: 1 }] }, { ...ctx, t: words('tr') });
  assert.equal(byClass(tr, 'club-who')[0].textContent, 'Fener · Günün nehri · Bugün 3 kişiden 1 kişi puan paylaştı');
});

test('the club card shows Seed Sling after Lantern, with seeds and seconds in both languages', () => {
  const info = { members: 2, rows: [{ g: 'sling-daily', n: 'Fern', s: 994_996 }, { g: 'lantern-daily', n: 'Bo', s: 900 }] };
  for (const [lang, heading, score] of [['en', "Seed Sling · Today's garden", '5 seeds, 4s'], ['tr', 'Tohum Sapanı · Bugünün bahçesi', '5 tohum, 4 sn']]) {
    const locale = { t: words(lang), num: n => new Intl.NumberFormat(lang).format(n) };
    const box = renderClub(doc, club, info, locale);
    assert.equal(byClass(box, 'club-who')[1].childNodes[0].textContent, heading);
    assert.deepEqual(byClass(box, 'club-row').map(r => r.textContent), ['Bo900', 'Fern' + score]);
    assert.match(byClass(box, 'club-line')[1].textContent, /garden|bahçe/i);
    const empty = renderClub(doc, club, { ...info, rows: [] }, locale);
    assert.match(byClass(empty, 'club-line')[1].textContent, /garden|bahçe/i);
  }
});

test('a club link asks first (2026-12-01): the club\'s name as text, Join and Not now, in both languages', () => {
  const nasty = '<img src=x onerror=alert(1)>';
  const { box, join, skip } = renderInvite(doc, { code: 'ABCDEFGH', name: nasty }, ctx);
  assert.equal(box.attrs['data-code'], 'ABCDEFGH');
  assert.equal(byClass(box, 'club-name')[0].textContent, nasty, 'the name is its own text');
  assert.equal(byClass(box, 'club-line')[0].textContent, TABLES.en.clubJoinAsk);
  assert.deepEqual([join.textContent, join.type, skip.textContent, skip.type], ['Join', 'button', 'Not now', 'button']);
  const tr = renderInvite(doc, { code: 'ABCDEFGH', name: 'x' }, { ...ctx, t: words('tr') });
  assert.deepEqual([tr.join.textContent, tr.skip.textContent], [TABLES.tr.clubJoin, TABLES.tr.clubNotNow]);
});

test('every club word is in both languages, and the games a club shows are the server\'s', () => {
  for (const k of Object.keys(TABLES.en).filter(k => /^clubs?[A-Z]/.test(k))) assert.ok(TABLES.tr[k], `tr ${k}`);
  for (const k of Object.keys(TABLES.tr).filter(k => /^clubs?[A-Z]/.test(k))) assert.ok(TABLES.en[k], `en ${k}`);
  assert.deepEqual(CLUB_GAMES, CLUB.games);
  for (const g of CLUB_GAMES) assert.ok(TABLES.en['b_' + g] && TABLES.tr['b_' + g], g);
});
