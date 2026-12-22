// Friends' clubs on the page side: experiments/kit/club.js (the device's list, links, what is sent) and the card on /today/
// (experiments/today/clubs.js renderClub). The server side is tested in workers/lab-ai/test/club.test.mjs.
import assert from 'node:assert/strict';
import test from 'node:test';
import { clubs, makeClub, joinClub, leaveClub, readClub, clubScore, clubForget, clubLink, clubFromLink, cleanClubCode, memberKey, CLUB_KEY, CLUB_MAX, CLUB_WAITING } from '../experiments/kit/club.js';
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

// A stand-in for the club server's body routes: clubs by code with their member keys, and a switch for the network.
function server() {
  const clubsBy = new Map(), calls = []; let n = 0;
  const s = { clubsBy, calls, down: false, lose: 0, full: new Set(),
    fetcher: async (url, init = {}) => {
      const kind = url.split('/').pop(), body = JSON.parse(init.body);
      if (s.down) throw new Error('offline');
      calls.push({ kind, body, method: init.method, url });
      const reply = (status, out) => new Response(JSON.stringify(out), { status });
      let out;
      if (kind === 'make') {
        let code = [...clubsBy].find(([, c]) => c.madeBy === body.k)?.[0];
        if (!code) { code = `ABCDEFG${'23456789'[n++]}`; clubsBy.set(code, { name: body.name, keys: new Set([body.k]), madeBy: body.k }); }
        out = reply(200, { code, name: clubsBy.get(code).name });
      } else {
        const c = clubsBy.get(body.c);
        if (!c) out = reply(404, { error: 'none' });
        else if (kind === 'join') { if (s.full.has(body.c) && !c.keys.has(body.k)) out = reply(409, { error: 'full' }); else { c.keys.add(body.k); out = reply(200, { name: c.name, members: c.keys.size }); } }
        else if (kind === 'leave') { c.keys.delete(body.k); if (!c.keys.size) clubsBy.delete(body.c); out = reply(200, { ok: true }); }
        else out = reply(200, { name: c.name, members: c.keys.size, day: '2026-12-22', rows: [] });
      }
      // lose: the server did the work and the answer never arrived.
      if (s.lose > 0) { s.lose--; throw new Error('reply lost'); }
      return out;
    } };
  return s;
}
const waitingOf = store => store.readJson(CLUB_WAITING, null);

test('make, join, leave: what is sent and what is kept', async () => {
  const store = memory(), srv = server(), opts = { store, fetcher: srv.fetcher };
  srv.clubsBy.set('HHHHHHHH', { name: 'Their club', keys: new Set(['x', 'y']) }); srv.clubsBy.set('FFFFFFFF', { name: 'Packed', keys: new Set(['x']) }); srv.full.add('FFFFFFFF');
  const made = await makeClub('River crew', opts);
  assert.deepEqual(made, { code: 'ABCDEFG2', name: 'River crew' });
  assert.equal(srv.calls[0].url, '/lab-api/club/make'); assert.deepEqual(Object.keys(srv.calls[0].body).sort(), ['k', 'name']);
  const k = clubs(store)[0].k; assert.equal(srv.calls[0].body.k, k);
  assert.deepEqual(await joinClub('HHHHHHHH', opts), { name: 'Their club', members: 3 });
  assert.deepEqual(srv.calls[1].body, { c: 'HHHHHHHH', k: clubs(store)[1].k }); assert.notEqual(clubs(store)[1].k, k, 'a new key for each club');
  assert.deepEqual(await joinClub('ZZZZZZZZ', opts), { error: 'none' }); assert.deepEqual(await joinClub('FFFFFFFF', opts), { error: 'full' });
  assert.deepEqual(clubs(store).map(c => c.c), ['ABCDEFG2', 'HHHHHHHH'], 'a refused join keeps nothing');
  assert.deepEqual(waitingOf(store), { v: 1, leave: [], join: [], make: null }, 'and nothing is left waiting');
  await joinClub('HHHHHHHH', opts); assert.equal(clubs(store).length, 2, 'joining again is the same club, same key'); assert.equal(srv.calls.at(-1).body.k, clubs(store)[1].k);
  assert.equal(srv.clubsBy.get('HHHHHHHH').keys.size, 3);
  const theirs = clubs(store)[1].k;
  assert.deepEqual(await leaveClub('HHHHHHHH', opts), { ok: true }); assert.deepEqual(srv.calls.at(-1), { kind: 'leave', body: { c: 'HHHHHHHH', k: theirs }, method: 'POST', url: '/lab-api/club/leave' });
  assert.deepEqual(clubs(store).map(c => c.c), ['ABCDEFG2']);
  assert.ok(srv.calls.every(c => c.method === 'POST' && !/[A-Z0-9]{8}/.test(c.url)), 'the code is never in an address (lab-30s)');
  for (let i = 0; i < CLUB_MAX - 1; i++) { srv.clubsBy.set(`AAAAAAA${'23456789'[i]}`, { name: 'x', keys: new Set(['x']) }); await joinClub(`AAAAAAA${'23456789'[i]}`, opts); }
  const before = srv.calls.length;
  assert.deepEqual(await makeClub('Six', opts), { error: 'max' }); assert.deepEqual(await joinClub('BBBBBBBB', opts), { error: 'max' });
  assert.equal(srv.calls.length, before, 'over the limit nothing is sent');
});

// lab-igx, 2026-12-22. Each case below lost a seat, a key or a club before.
test('leaving offline keeps the key and finishes when the server can be reached', async () => {
  const store = memory(), srv = server(), opts = { store, fetcher: srv.fetcher };
  srv.clubsBy.set('HHHHHHHH', { name: 'Crew', keys: new Set(['friend']) });
  await joinClub('HHHHHHHH', opts); const k = clubs(store)[0].k;
  srv.down = true;
  assert.deepEqual(await leaveClub('HHHHHHHH', opts), { error: 'net' });
  assert.deepEqual(clubs(store), [], 'the club is forgotten here at once');
  assert.deepEqual(waitingOf(store).leave, [{ c: 'HHHHHHHH', k }], 'and its key waits');
  assert.ok(srv.clubsBy.get('HHHHHHHH').keys.has(k), 'the server still holds the seat');
  srv.down = false;
  await readClub('HHHHHHHH', opts); await new Promise(r => setTimeout(r, 5)); // any later club call asks again
  assert.ok(!srv.clubsBy.get('HHHHHHHH').keys.has(k), 'the seat is given up with the original key');
  assert.deepEqual(waitingOf(store).leave, []);
});

test('joining again after an unfinished leave: the old seat goes first and the new seat has its own key', async () => {
  const store = memory(), srv = server(), opts = { store, fetcher: srv.fetcher };
  srv.clubsBy.set('HHHHHHHH', { name: 'Crew', keys: new Set(['friend']) });
  await joinClub('HHHHHHHH', opts); const old = clubs(store)[0].k;
  srv.down = true; await leaveClub('HHHHHHHH', opts);
  assert.deepEqual(await joinClub('HHHHHHHH', opts), { error: 'net' }, 'still offline: nothing joins, the leave still waits');
  srv.down = false;
  assert.deepEqual(await joinClub('HHHHHHHH', opts), { name: 'Crew', members: 2 });
  const now = clubs(store)[0].k; assert.notEqual(now, old);
  assert.deepEqual([...srv.clubsBy.get('HHHHHHHH').keys].sort(), ['friend', now].sort(), 'one seat, the new one');
  assert.deepEqual(srv.calls.slice(-2).map(c => c.kind), ['leave', 'join'], 'the leave is sent before the join');
  // A stale leave asked again cannot touch the new seat: it names the old key.
  await srv.fetcher('/lab-api/club/leave', { method: 'POST', body: JSON.stringify({ c: 'HHHHHHHH', k: old }) });
  assert.ok(srv.clubsBy.get('HHHHHHHH').keys.has(now));
});

test('a join whose answer is lost takes one seat however often it is asked again', async () => {
  const store = memory(), srv = server(), opts = { store, fetcher: srv.fetcher };
  srv.clubsBy.set('HHHHHHHH', { name: 'Crew', keys: new Set(['friend']) });
  srv.lose = 2;
  assert.deepEqual(await joinClub('HHHHHHHH', opts), { error: 'net' }); assert.deepEqual(await joinClub('HHHHHHHH', opts), { error: 'net' });
  assert.deepEqual(clubs(store), [], 'not a member here until the server answers');
  assert.equal(waitingOf(store).join.length, 1, 'the key waits');
  assert.deepEqual(await joinClub('HHHHHHHH', opts), { name: 'Crew', members: 2 });
  assert.equal(srv.clubsBy.get('HHHHHHHH').keys.size, 2, 'one seat for three tries');
  assert.deepEqual(waitingOf(store).join, []);
  // The key survives a reload: the record is in storage, not in the page.
  const store2 = memory(), srv2 = server(), o2 = { store: store2, fetcher: srv2.fetcher };
  srv2.clubsBy.set('HHHHHHHH', { name: 'Crew', keys: new Set() }); srv2.lose = 1;
  await joinClub('HHHHHHHH', o2); const kept = waitingOf(store2).join[0].k;
  await joinClub('HHHHHHHH', o2); assert.equal(clubs(store2)[0].k, kept);
});

test('a make whose answer is lost gives one club when asked again', async () => {
  const store = memory(), srv = server(), opts = { store, fetcher: srv.fetcher };
  srv.lose = 1;
  assert.deepEqual(await makeClub('Crew', opts), { error: 'net' });
  assert.equal(srv.clubsBy.size, 1, 'the server made it');
  assert.deepEqual(await makeClub('Crew', opts), { code: 'ABCDEFG2', name: 'Crew' });
  assert.equal(srv.clubsBy.size, 1, 'and the second ask found it');
  assert.equal(waitingOf(store).make, null);
  await makeClub('Another', opts); assert.equal(srv.clubsBy.size, 2, 'a make after a finished one is a new club');
  // The next day the key is not used again (the server keeps its record for the UTC day only).
  const s2 = memory(), srv2 = server(); srv2.lose = 1;
  await makeClub('Late', { store: s2, fetcher: srv2.fetcher, now: () => Date.parse('2026-12-22T23:59:00Z') });
  await makeClub('Late', { store: s2, fetcher: srv2.fetcher, now: () => Date.parse('2026-12-23T00:01:00Z') });
  assert.notEqual(srv2.calls[0].body.k, srv2.calls[1].body.k);
});

// Independent review of the page part, 2026-12-22.
test('review: a make with another name is another make; a refused key is replaced once; the note is this make\'s own', async () => {
  const store = memory(), srv = server(), opts = { store, fetcher: srv.fetcher };
  srv.lose = 1; await makeClub('Today', opts);
  assert.deepEqual(await makeClub('Pair', opts), { code: 'ABCDEFG3', name: 'Pair' }, 'not the club the lost make made');
  assert.notEqual(srv.calls[0].body.k, srv.calls[1].body.k);
  // The server refuses a key that made a club today and left it: one more try with a new key.
  const s2 = memory(), keys = []; let n = 0;
  const fetcher = async (url, init) => { const b = JSON.parse(init.body); keys.push(b.k); return n++ ? new Response(JSON.stringify({ code: 'ABCDEFG2', name: 'Crew' })) : new Response(JSON.stringify({ error: 'made' }), { status: 409 }); };
  assert.deepEqual(await makeClub('Crew', { store: s2, fetcher }), { code: 'ABCDEFG2', name: 'Crew' });
  assert.equal(keys.length, 2); assert.notEqual(keys[0], keys[1]); assert.equal(clubs(s2)[0].k, keys[1]);
});

test('review: a join answered after the club was left is not listed, and its seat is given back', async () => {
  const store = memory(), srv = server(); srv.clubsBy.set('HHHHHHHH', { name: 'Crew', keys: new Set(['friend']) });
  // Tab A's join is held on its way back; tab B (same storage, its own module line) leaves meanwhile.
  let hold; const held = new Promise(r => { hold = r; }); let first = true;
  const slow = async (url, init) => { const out = await srv.fetcher(url, init); if (first) { first = false; await held; } return out; };
  const a = joinClub('HHHHHHHH', { store, fetcher: slow });
  await new Promise(r => setTimeout(r, 0)); await new Promise(r => setTimeout(r, 0));
  const k = waitingOf(store).join[0].k; assert.ok(srv.clubsBy.get('HHHHHHHH').keys.has(k), 'the server sat it down');
  // What another tab's leave does to storage: the join note goes and the key waits to be given up.
  store.writeJson(CLUB_WAITING, { v: 1, leave: [{ c: 'HHHHHHHH', k }], join: [], make: null });
  hold(); assert.deepEqual(await a, { error: 'net' });
  assert.deepEqual(clubs(store), []); assert.deepEqual([...srv.clubsBy.get('HHHHHHHH').keys], ['friend']);
  assert.deepEqual(waitingOf(store).leave, []);
  // And the next join takes a key of its own.
  await joinClub('HHHHHHHH', { store, fetcher: srv.fetcher }); assert.notEqual(clubs(store)[0].k, k);
});

test('review: a leave whose list write fails says so and keeps the seat; scores and removals read any 404 as none', async () => {
  const store = memory(), srv = server(), opts = { store, fetcher: srv.fetcher };
  const made = await makeClub('Crew', opts), write = store.writeJson; store.writeJson = (key, v) => (key === CLUB_KEY ? false : write(key, v));
  assert.deepEqual(await leaveClub(made.code, opts), { error: 'store' });
  assert.equal(srv.clubsBy.size, 1, 'the seat stays'); assert.deepEqual(waitingOf(store).leave, []); assert.equal(clubs(store).length, 1);
  store.writeJson = write;
  const page404 = async () => new Response('<html>', { status: 404 });
  assert.deepEqual(await clubForget('RUN1', { store, fetcher: page404 }), { error: 'none' }, 'as before this change (Lantern keeps its queue rule)');
  assert.deepEqual(await readClub(made.code, { store, fetcher: page404 }), { error: 'net' });
  assert.equal(CLUB_WAITING.startsWith('kit-room:'), true, 'under the prefix account sync has always kept out');
});

test('review 2: a club listed again cancels its waiting leave; a late make answer does not list a club left meanwhile; a leave that cannot be noted keeps the club', async () => {
  const store = memory(), srv = server(), opts = { store, fetcher: srv.fetcher };
  const made = await makeClub('Crew', opts), mine = clubs(store)[0];
  srv.down = true; await leaveClub(made.code, opts); assert.equal(waitingOf(store).leave.length, 1);
  store.writeJson(CLUB_KEY, { v: 1, list: [mine] }); // an account brings the club back, same key
  srv.down = false; await readClub(made.code, opts); await new Promise(r => setTimeout(r, 5));
  assert.deepEqual(waitingOf(store).leave, []); assert.ok(srv.clubsBy.get(made.code).keys.has(mine.k), 'the seat is kept');
  // Two tabs make the same name: the second to be answered finds the note gone and the club not listed (it was left).
  const s2 = memory(), srv2 = server(); let hold, first = true; const held = new Promise(r => { hold = r; });
  const slow = async (u, i) => { const out = await srv2.fetcher(u, i); if (first) { first = false; await held; } return out; };
  const a = makeClub('Same', { store: s2, fetcher: slow }); await new Promise(r => setTimeout(r, 0)); await new Promise(r => setTimeout(r, 0));
  s2.writeJson(CLUB_WAITING, { v: 1, leave: [], join: [], make: null }); // the other tab made it, listed it and left it
  hold(); assert.deepEqual(await a, { error: 'net' }); assert.deepEqual(clubs(s2), []);
  // The waiting record cannot be written: the leave is refused and nothing is removed.
  const s3 = memory(), srv3 = server(), m3 = await makeClub('Stay', { store: s3, fetcher: srv3.fetcher }), w3 = s3.writeJson;
  s3.writeJson = (k, v) => (k === CLUB_WAITING ? false : w3(k, v));
  assert.deepEqual(await leaveClub(m3.code, { store: s3, fetcher: srv3.fetcher }), { error: 'store' }); assert.equal(clubs(s3).length, 1);
});

test('storage that cannot be written: nothing is made or joined, and a seat that cannot be kept is given back', async () => {
  const blocked = { readJson: (k, f) => f, writeJson: () => false }, srv = server();
  srv.clubsBy.set('HHHHHHHH', { name: 'Crew', keys: new Set(['friend']) });
  assert.deepEqual(await makeClub('Crew', { store: blocked, fetcher: srv.fetcher }), { error: 'store' });
  assert.deepEqual(await joinClub('HHHHHHHH', { store: blocked, fetcher: srv.fetcher }), { error: 'store' });
  assert.equal(srv.calls.length, 0, 'no request: no seat to lose');
  // The waiting record can be written and the list cannot (it is full of something else): the seat goes back.
  const half = memory(), write = half.writeJson; half.writeJson = (k, v) => (k === CLUB_KEY ? false : write(k, v));
  assert.deepEqual(await joinClub('HHHHHHHH', { store: half, fetcher: srv.fetcher }), { error: 'store' });
  assert.deepEqual([...srv.clubsBy.get('HHHHHHHH').keys], ['friend'], 'the seat was given back');
  assert.deepEqual(await makeClub('Mine', { store: half, fetcher: srv.fetcher }), { error: 'store' });
  assert.equal(srv.clubsBy.size, 1, 'the club made was left again, and so deleted');
});

test('two tabs: each change reads the list again, so neither undoes the other', async () => {
  const store = memory(), srv = server(), opts = { store, fetcher: srv.fetcher };
  for (const c of ['HHHHHHHH', 'JJJJJJJJ']) srv.clubsBy.set(c, { name: c, keys: new Set(['friend']) });
  // The other tab joins JJJJJJJJ while this tab's join of HHHHHHHH is on its way.
  const slow = { store, fetcher: async (url, init) => { const out = await srv.fetcher(url, init); if (url.endsWith('/join')) store.writeJson(CLUB_KEY, { v: 1, list: [...clubs(store), { c: 'JJJJJJJJ', k: KEY, n: 'Other tab' }] }); return out; } };
  await joinClub('HHHHHHHH', slow);
  assert.deepEqual(clubs(store).map(c => c.c).sort(), ['HHHHHHHH', 'JJJJJJJJ']);
  // The other tab joined the same club first: its seat stays, this tab's is given back.
  const s2 = memory(), other = { store: s2, fetcher: async (url, init) => { const out = await srv.fetcher(url, init); if (url.endsWith('/join')) s2.writeJson(CLUB_KEY, { v: 1, list: [{ c: 'HHHHHHHH', k: KEY, n: 'First' }] }); return out; } };
  srv.clubsBy.get('HHHHHHHH').keys.add(KEY);
  const before = srv.clubsBy.get('HHHHHHHH').keys.size;
  assert.equal((await joinClub('HHHHHHHH', other)).name, 'HHHHHHHH');
  assert.equal(clubs(s2)[0].k, KEY); assert.equal(srv.clubsBy.get('HHHHHHHH').keys.size, before, 'no extra seat is left');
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
  // A club left here and still waiting on the server gets no score: it is not in the list.
  assert.equal(store.m.has(CLUB_WAITING), false, 'scores never touch the waiting record');
});

test('reading a club: the shape is checked; an error says which', async () => {
  const sent = [];
  const opts = { fetcher: async (url, init) => { sent.push([url, init.method, init.body]); return new Response(JSON.stringify({ name: 'Crew', members: 2, day: '2026-11-30', rows: [{ g: 'lantern-daily', n: 'Ada', s: 9.7 }, { g: 1 }, null, { g: 'lantern-daily', n: 'x'.repeat(50), s: 3 }] })); }, store: memory() };
  assert.deepEqual(await readClub('ABCDEFGH', opts), { name: 'Crew', members: 2, day: '2026-11-30', rows: [{ g: 'lantern-daily', n: 'Ada', s: 9 }, { g: 'lantern-daily', n: 'x'.repeat(32), s: 3 }] });
  assert.deepEqual(sent, [['/lab-api/club/read', 'POST', '{"c":"ABCDEFGH"}']]);
  assert.deepEqual(await readClub('ABCDEFGH', { store: memory(), fetcher: async () => new Response('{"error":"none"}', { status: 404 }) }), { error: 'none' });
  // A 404 that is not the club server's own (a missing route, an edge page) is a failed request, not a deleted club.
  assert.deepEqual(await readClub('ABCDEFGH', { store: memory(), fetcher: async () => new Response('{}', { status: 404 }) }), { error: 'net' });
  assert.deepEqual(await readClub('ABCDEFGH', { store: memory(), fetcher: async () => new Response('<html>not found</html>', { status: 404 }) }), { error: 'net' });
  assert.deepEqual(await readClub('ABCDEFGH', { store: memory(), fetcher: async () => new Response('<html>', { status: 200 }) }), { error: 'net' });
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
