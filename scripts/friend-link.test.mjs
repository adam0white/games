// Links a player shares carry src=friend (bead lab-96f), so the visit count (experiments/kit/visit.js, src/visit.mjs)
// can count friends' links. experiments/kit/friend.js adds it; the kit's link builders use it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withSrc } from '../experiments/kit/friend.js';
import { linkFor, codeFromLink, shareLink, table, relay } from '../experiments/kit/room.js';
import { dareLink, dareRead } from '../experiments/kit/dare.js';
import { clubLink, clubFromLink } from '../experiments/kit/club.js';
import { dayCard, SITE } from '../experiments/kit/daycard.js';
import { SOURCES, sourceOf } from '../src/visit.mjs';

const where = { href: 'https://play.adamwhite.work/small/pitch/?lang=tr&room=ZZZZ#x' };
const srcOf = href => new URL(href).searchParams.getAll('src');

test('rooms remove wake listeners when left and restore them on reopen', t => {
  const visible = new Set(), online = new Set(), page = new Set(), sockets = []; // page: relay()'s pagehide and pageshow
  const globals = {
    document: { addEventListener: (_, fn) => visible.add(fn), removeEventListener: (_, fn) => visible.delete(fn) },
    addEventListener: (type, fn) => (type === 'online' ? online : page).add(fn), removeEventListener: (type, fn) => (type === 'online' ? online : page).delete(fn),
  };
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => { if (previous) Object.defineProperty(globalThis, key, previous); else delete globalThis[key]; });
  }
  class Socket { constructor() { sockets.push(this); } close() {} }
  for (const connect of [relay, table]) {
    const r = connect({ game: 'example', Socket, where, Channel: null }); // no other tabs to ask first (relay)
    assert.deepEqual([visible.size, online.size, page.size], [0, 0, 0]);
    for (let i = 0; i < 2; i++) {
      const before = sockets.length;
      assert.equal(r.open('ABCD'), true);
      assert.deepEqual([visible.size, online.size], [1, 1]);
      sockets.at(-1).readyState = 3;
      for (const wake of online) wake();
      assert.equal(sockets.length, before + 2, 'online wakes the reopened room');
      r.leave();
      assert.deepEqual([visible.size, online.size, page.size], [0, 0, 0]);
    }
  }
  const r = table({ game: 'example', Socket, where });
  for (const [code, status] of [[4001, 'full'], [4002, 'version'], [4003, 'closed'], [4004, 'closed']]) {
    assert.equal(r.open('ABCD'), true);
    sockets.at(-1).onclose({ code });
    assert.equal(r.status, status);
    assert.deepEqual([visible.size, online.size], [0, 0], 'a terminal reply stops listening');
  }
});

test('withSrc adds src=friend once and keeps the rest of the address as written', () => {
  assert.ok(SOURCES.includes('friend') && sourceOf('friend') === 'friend', 'friend is on the visit count list');
  assert.equal(withSrc('https://play.adamwhite.work/lantern/'), 'https://play.adamwhite.work/lantern/?src=friend');
  assert.equal(withSrc('https://play.adamwhite.work/x/?daily'), 'https://play.adamwhite.work/x/?daily&src=friend', 'a bare key stays bare');
  assert.equal(withSrc('https://a.b/x/?daily&day=2026-12-01'), 'https://a.b/x/?daily&day=2026-12-01&src=friend');
  assert.equal(withSrc('https://a.b/x/?race=1~2%203'), 'https://a.b/x/?race=1~2%203&src=friend', 'no re-encoding');
  assert.equal(withSrc('https://a.b/haul/#invite=abc'), 'https://a.b/haul/?src=friend#invite=abc', 'the fragment stays last');
  assert.equal(withSrc('https://a.b/l/?mode=flame#f=3~a?b&src=hn'), 'https://a.b/l/?mode=flame&src=friend#f=3~a?b&src=hn', 'a fragment is not read as query');
  assert.equal(withSrc('https://a.b/x/?src=hn&k=1'), 'https://a.b/x/?src=friend&k=1', 'another src is replaced in place');
  assert.equal(withSrc('https://a.b/x/?src=hn&k=1&src=x'), 'https://a.b/x/?src=friend&k=1', 'never two');
  assert.equal(withSrc('https://a.b/x/?srcset=1'), 'https://a.b/x/?srcset=1&src=friend', 'a longer key is not src');
  const once = withSrc('https://a.b/x/?k=1');
  assert.equal(withSrc(once), once, 'idempotent');
  assert.equal(withSrc(''), '', 'an empty link stays empty');
  assert.equal(withSrc(null), '');
  assert.equal(withSrc('/today/'), '/today/?src=friend', 'a path works too');
  assert.equal(withSrc('https://a.b/x/?'), 'https://a.b/x/?src=friend');
});

test('the kit link builders tag their links and still read their own parameters back', async () => {
  const room = linkFor('ABCD', where);
  assert.equal(room, 'https://play.adamwhite.work/small/pitch/?room=ABCD&src=friend');
  assert.equal(codeFromLink({ href: room }), 'ABCD');

  const dare = dareLink({ seed: 123456, score: 412, extra: 5, name: 'Sam' }, where);
  assert.deepEqual(srcOf(dare), ['friend']);
  assert.deepEqual(dareRead({ href: dare }), { seed: 123456, score: 412, extra: 5, name: 'Sam' });
  const nameless = dareLink({ seed: 1, score: 2 }, where);
  assert.deepEqual(dareRead({ href: nameless }), { seed: 1, score: 2, extra: 0, name: '' });
  assert.equal(dareLink({ seed: -1, score: 2 }, where), '', 'a bad dare is still no link');

  const club = clubLink('ABCDEFGH', where);
  assert.equal(club, 'https://play.adamwhite.work/today/?club=ABCDEFGH&src=friend');
  assert.equal(clubFromLink({ href: club }), 'ABCDEFGH');

  const card = dayCard({ game: 'vine', day: '2026-12-01', marks: ['hit'] });
  assert.equal(card.split('\n').at(-1), `${SITE}/today/?src=friend`);

  // shareLink tags whatever it is handed, on both the share sheet and the clipboard path.
  const sent = [];
  const nav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  try {
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { share: async data => { sent.push(data.url); } } });
    assert.equal(await shareLink('https://play.adamwhite.work/lantern/?mode=race&room=ABCD', 'w'), 'shared');
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { writeText: async text => { sent.push(text); } } } });
    assert.equal(await shareLink('https://play.adamwhite.work/haul/?src=friend#invite=t', 'w'), 'copied');
  } finally {
    if (nav) Object.defineProperty(globalThis, 'navigator', nav); else delete globalThis.navigator;
  }
  assert.deepEqual(sent, ['https://play.adamwhite.work/lantern/?mode=race&room=ABCD&src=friend', 'https://play.adamwhite.work/haul/?src=friend#invite=t']);
});

// visit.js reads src from the page's own address, so every page a shared link lands on must load it.
test('pages that shared links land on load the visit beacon', () => {
  for (const page of ['lantern', 'cinderhill', 'today', 'small', 'small/pitch', 'small/ring', 'small/night-channels', 'small/night-podwire', 'small/night-splitlight', 'fixit', 'duel']) {
    const html = readFileSync(new URL(`../experiments/${page}/index.html`, import.meta.url), 'utf8');
    assert.match(html, /<script type="module" src="(\.\.\/)+kit\/visit\.js"><\/script>/, `${page} loads kit/visit.js`);
  }
  assert.match(readFileSync(new URL('../workers/crumbwar/public/haul/index.html', import.meta.url), 'utf8'), /src="\/kit\/visit\.js"/);
  assert.match(readFileSync(new URL('../workers/crumbwar/public/haul/lobby.js', import.meta.url), 'utf8'), /url\.searchParams\.set\('src', 'friend'\)/, 'the Haul invite is tagged');
});

// Stranger playtests (2026-12-07, docs/playtest/README.md): an invite's channel tag is kept once, and a link the player shares
// carries it as via= beside src=friend, so a friend's arrival is counted for that channel.
test('a shared link carries the channel the sharer first came from', async () => {
  const { noteArrival } = await import('../experiments/kit/lab.js');
  const { CHANNEL, channelOf } = await import('../experiments/kit/friend.js');
  const store = new Map(), storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
  assert.deepEqual(noteArrival('https://play.adamwhite.work/lantern/', storage), { src: '', via: '' });
  assert.equal(channelOf(storage), '', 'no tag, no channel');
  assert.deepEqual(noteArrival('https://play.adamwhite.work/lantern/?src=PMG&lang=en', storage), { src: 'pmg', via: '' });
  assert.equal(store.get(CHANNEL), 'pmg');
  noteArrival('https://play.adamwhite.work/lantern/?src=wg', storage);
  assert.equal(channelOf(storage), 'pmg', 'first touch is kept');
  assert.deepEqual(noteArrival('https://a.b/?src=x1&via=<b>', storage), { src: '', via: '' }, 'only letters, 1 to 10');
  assert.equal(withSrc('https://a.b/lantern/?dare=k.4.0', 'friend', channelOf(storage)), 'https://a.b/lantern/?dare=k.4.0&src=friend&via=pmg');
  assert.equal(withSrc('https://a.b/lantern/?src=friend&via=wg&k=1', 'friend', 'pmg'), 'https://a.b/lantern/?src=friend&k=1&via=pmg', 'one via, the sharer\'s');
  assert.equal(withSrc('https://a.b/lantern/?src=friend&via=wg', 'friend', ''), 'https://a.b/lantern/?src=friend&via=wg', 'no channel here: the link keeps what it had');
  const once = withSrc('https://a.b/x/?k=1', 'friend', 'pmg'); assert.equal(withSrc(once, 'friend', 'pmg'), once, 'idempotent');
  // A friend's friend: the browser that arrived by a friend's link keeps the first channel.
  const store2 = new Map(), storage2 = { getItem: k => store2.get(k) ?? null, setItem: (k, v) => store2.set(k, String(v)) };
  noteArrival('https://play.adamwhite.work/lantern/?dare=k.4.0&src=friend&via=pmg', storage2);
  assert.equal(channelOf(storage2), 'pmg');
  const store3 = new Map(), storage3 = { getItem: k => store3.get(k) ?? null, setItem: (k, v) => store3.set(k, String(v)) };
  noteArrival('https://play.adamwhite.work/lantern/?src=friend', storage3);
  assert.equal(channelOf(storage3), '', 'a friend\'s link with no via gives no channel');
  // A launch from the home screen (the manifest's start_url, 2026-12-08) is recorded as src=home but is never a channel.
  const store4 = new Map(), storage4 = { getItem: k => store4.get(k) ?? null, setItem: (k, v) => store4.set(k, String(v)) };
  assert.deepEqual(noteArrival('https://play.adamwhite.work/lantern/?src=home', storage4), { src: 'home', via: '' }, 'the record still says home');
  assert.equal(channelOf(storage4), '', 'home is not kept as the first channel');
  noteArrival('https://play.adamwhite.work/lantern/?src=pmg', storage4);
  assert.equal(channelOf(storage4), 'pmg', 'a channel after a home launch is still kept');
  assert.ok(SOURCES.includes('home') && sourceOf('home') === 'home', 'home is on the visit count list');
});
