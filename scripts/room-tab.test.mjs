// kit/room.js, lab-b6r (2026-12-22): a duplicated tab starts with a copy of the first tab's sessionStorage, and so with
// its relay seat key; it took the first tab's seat and ended its match. Each page now holds a Web Lock named by its key.
// The lock manager here is a stand-in with the browser's rule: one holder per name, ifAvailable answers at once.
import test from 'node:test';
import assert from 'node:assert/strict';
import { relay, table } from '../experiments/kit/room.js';

const where = { protocol: 'https:', host: 'play.example', href: 'https://play.example/duel/' };
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise(r => setTimeout(r, 0)); };
function lockManager() {
  const heldBy = new Map();
  const page = id => ({ request(name, a, b) { const opts = b ? a : {}, cb = b ?? a;
    if (heldBy.has(name) && heldBy.get(name) !== id) { if (opts.ifAvailable) return Promise.resolve().then(() => cb(null)); return new Promise(() => {}); }
    heldBy.set(name, id); return Promise.resolve().then(() => cb({ name })); } });
  return { heldBy, page, close: id => { for (const [n, who] of [...heldBy]) if (who === id) heldBy.delete(n); } };
}
const storage = from => { const m = new Map(from ?? []); return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); } }; };
function tab(locks, store) {
  const sockets = []; class Socket { constructor(url) { this.url = url; this.readyState = 0; sockets.push(this); } close() { this.readyState = 3; } }
  const r = relay({ game: 'duel', Socket, where, store, locks, timers: globalThis });
  return { r, sockets, key: () => new URL(sockets.at(-1).url).searchParams.get('k') };
}

test('a duplicated tab gets a seat key of its own; a reload keeps its key', async () => {
  const locks = lockManager(), first = tab(locks.page('a'), storage());
  assert.equal(first.r.open('ABCD'), true); assert.equal(first.r.status, 'connecting');
  assert.equal(first.sockets.length, 0, 'no socket before the key is known to be this page\'s');
  await settle();
  const key = first.key(); assert.match(key, /^[a-z0-9]{18}$/);
  // The copy: the same sessionStorage contents, another page.
  const copyStore = storage(first.r && [...locks.heldBy.keys()].length ? [['kit-relay:duel:ABCD', key]] : []), copy = tab(locks.page('b'), copyStore);
  copy.r.open('ABCD'); await settle();
  assert.notEqual(copy.key(), key, 'the copy does not take the first tab\'s seat');
  assert.equal(copyStore.getItem('kit-relay:duel:ABCD'), copy.key(), 'and keeps its own key for its own reloads');
  // The copy reloads: its own lock went with the old page.
  locks.close('b'); const copyAgain = tab(locks.page('b2'), copyStore); copyAgain.r.open('ABCD'); await settle();
  assert.equal(copyAgain.key(), copy.key());
  // The first tab reloads: the key is free again, so the seat is its own.
  locks.close('a'); const again = tab(locks.page('a2'), storage([['kit-relay:duel:ABCD', key]])); again.r.open('ABCD'); await settle();
  assert.equal(again.key(), key, 'a reload keeps its seat');
});

test('the same page leaving and opening the room again keeps its key; leaving before the answer connects nothing', async () => {
  const locks = lockManager(), store = storage(), t = tab(locks.page('a'), store);
  t.r.open('ABCD'); await settle(); const key = t.key();
  t.r.leave(); t.r.open('ABCD'); await settle();
  assert.equal(t.key(), key); assert.equal(t.sockets.length, 2);
  const u = tab(locks.page('c'), storage()); u.r.open('WXYZ'); u.r.leave(); await settle();
  assert.equal(u.sockets.length, 0); assert.equal(u.r.status, 'off');
});

test('a lock manager that never answers, or throws, does not stop the room; none at all connects at once', async () => {
  const never = tab({ request: () => new Promise(() => {}) }, storage()); never.r.open('ABCD');
  await new Promise(r => setTimeout(r, 450)); assert.equal(never.sockets.length, 1);
  const throws = tab({ request: () => { throw new Error('no'); } }, storage()); throws.r.open('ABCD'); await settle(); assert.equal(throws.sockets.length, 1);
  const rejects = tab({ request: () => Promise.reject(new Error('no')) }, storage()); rejects.r.open('ABCD'); await settle(); assert.equal(rejects.sockets.length, 1);
  const none = tab(null, storage()); none.r.open('ABCD'); assert.equal(none.sockets.length, 1, 'as before the change');
});

test('a table move that the server would drop is not sent', () => {
  const sent = []; class Socket { constructor() { this.readyState = 1; Socket.last = this; } send(x) { sent.push(JSON.parse(x)); } close() {} }
  const t = table({ game: 'pisti', Socket, where, store: storage() }); t.open('ABCD');
  for (const bad of [[], [1.5], ['1'], [1, 2, 3, 4, 5, 6, 7, 8, 9], [2_000_000], [NaN], 'x', null]) { assert.equal(t.move(bad), false, JSON.stringify(bad)); assert.equal(t.waiting, false); }
  assert.equal(t.move([1, -1_000_000]), true); assert.equal(t.waiting, true);
  assert.deepEqual(sent.filter(q => q.t === 'm'), [{ t: 'm', i: 0, m: [1, -1_000_000] }]);
});
