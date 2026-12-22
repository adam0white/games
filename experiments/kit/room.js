// A table for friends: share a four-letter code or a link, no account. For turn-based games.
// The server (workers/lab-ai, /lab-api/table/<game>/<code>) keeps the one true list of moves; this file keeps a page in step with it.
// A move is a short array of integers that means something to the game's own sim.js. Apply a move only when `onMove` hands it over,
// your own moves included: that is what keeps both phones identical, and what lets a dropped player get the whole game back.
//
//   const t = table({ game: 'pitch', version: 1, name: () => nameField.value,
//     onState(s) {},   // { seat, game, seed, seats: [{ n, on } | null], log: [[seat, ...ints]], again: [seat] }: start or replace the game
//     onMove(seat, ints, index) {}, onSeats(seats) {}, onGame({ game, seed }) {}, onAgain(seat) {},
//     onStatus(status) {} });   // 'connecting' | 'live' | 'waiting' (retrying) | 'full' | 'version' | 'closed' | 'off'
//   t.open(code) · t.move([..]) · t.again() · t.leave() · t.code · newCode() · linkFor(code) · codeFromLink() · share(code, words)

import { withSrc } from './friend.js';

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export function newCode(random = Math.random) { let s = ''; for (let i = 0; i < 4; i++) s += LETTERS[Math.floor(random() * LETTERS.length)]; return s; }
export const cleanCode = v => { const s = String(v ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); return s.length === 4 ? s : ''; };
export function linkFor(code, where = globalThis.location) { const u = new URL(where.href); u.search = ''; u.hash = ''; u.searchParams.set('room', code); return withSrc(u.href); } // src=friend: friend.js
export function codeFromLink(where = globalThis.location) { try { return cleanCode(new URL(where.href).searchParams.get('room')); } catch { return ''; } }

// Hand the link to the phone's share sheet; where there is none, copy it. Resolves to 'shared', 'copied' or 'shown'.
// Every link it hands on carries src=friend (friend.js); a builder that tags its own link first loses nothing.
export async function share(code, words = 'Play with me') { return shareLink(linkFor(code), words); }
export async function shareLink(url, words = 'Play with me') { // any link; the same three answers
  url = withSrc(url);
  try { if (navigator.share) { await navigator.share({ text: words, url }); return 'shared'; } } catch (e) { if (e?.name === 'AbortError') return 'shown'; }
  try { await navigator.clipboard.writeText(url); return 'copied'; } catch { return 'shown'; }
}

function seatKey(game, code, store) {
  const at = `kit-room:${game}:${code}`;
  try { const had = store?.getItem(at); if (had && /^[A-Za-z0-9]{16,40}$/.test(had)) return had; } catch {}
  const bytes = new Uint8Array(18); (globalThis.crypto ?? { getRandomValues: a => { for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256); return a; } }).getRandomValues(bytes);
  const key = Array.from(bytes, b => (b % 36).toString(36)).join('');
  try { store?.setItem(at, key); } catch {}
  return key;
}

export function table({ game, version = 1, name = () => '', onState = () => {}, onMove = () => {}, onSeats = () => {}, onGame = () => {}, onAgain = () => {}, onRefused = () => {}, onStatus = () => {},
  Socket = globalThis.WebSocket, where = globalThis.location, store = (() => { try { return globalThis.localStorage; } catch { return null; } })(), timers = globalThis }) {
  let socket = null, epoch = 0, code = '', key = '', tries = 0, timer = null, wanted = false;
  // `count` is how many moves of the current game this page has been handed. `pending` is a move sent and not yet seen back.
  let count = 0, pending = null, seat = null, status = 'off';
  const say = s => { if (s !== status) { status = s; onStatus(s); } };
  const post = q => { try { if (socket && socket.readyState === 1) { socket.send(JSON.stringify(q)); return true; } } catch {} return false; };
  function close() { epoch++; timers.clearTimeout(timer); const old = socket; socket = null; if (old) { old.onopen = old.onmessage = old.onclose = old.onerror = null; try { old.close(); } catch {} } }
  function stop(status) {
    wanted = false;
    globalThis.document?.removeEventListener?.('visibilitychange', wake);
    globalThis.removeEventListener?.('online', wake);
    close(); say(status);
  }
  function retry() {
    if (!wanted) return;
    close(); say('waiting');
    // Half a second, then doubling to eight: a phone that wakes is back at the table quickly, and a dead network is not hammered.
    const wait = Math.min(8000, 500 * 2 ** Math.min(tries, 4)); tries++;
    timer = timers.setTimeout(connect, wait);
  }
  function connect() {
    if (!wanted) return;
    close(); const mine = epoch;
    if (!Socket) { stop('off'); return; }
    if (tries === 0) say('connecting');
    try { socket = new Socket(`${where.protocol === 'https:' ? 'wss' : 'ws'}://${where.host}/lab-api/table/${game}/${code}`); } catch { retry(); return; }
    socket.onopen = () => { if (mine === epoch) post({ t: 'hi', n: String(name() ?? '').slice(0, 24), k: key, v: version }); };
    socket.onmessage = event => { if (mine !== epoch) return; let q; try { q = JSON.parse(event.data); } catch { return; } if (q && typeof q === 'object') receive(q); };
    socket.onerror = () => { if (mine === epoch) retry(); };
    socket.onclose = event => {
      if (mine !== epoch) return;
      // 4001 full, 4002 a different version of the game, 4003 this seat opened somewhere else, 4004 the table was cleared away.
      if (event?.code === 4001) stop('full');
      else if (event?.code === 4002) stop('version');
      else if (event?.code === 4003 || event?.code === 4004) stop('closed');
      else retry();
    };
  }
  function receive(q) {
    if (q.t === 'you' && Array.isArray(q.log) && Array.isArray(q.seats)) {
      tries = 0; seat = q.seat; count = q.log.length; say('live');
      // A move this page sent and the table never got goes out again; one the table already has is forgotten.
      if (pending && pending.i < count) pending = null;
      onState({ seat: q.seat, game: q.game, seed: q.seed, seats: q.seats, log: q.log, again: q.again ?? [] });
      if (pending && pending.i === count) post({ t: 'm', i: pending.i, m: pending.m });
    } else if (q.t === 'seats' && Array.isArray(q.seats)) onSeats(q.seats);
    else if (q.t === 'm' && Number.isInteger(q.i) && Array.isArray(q.m)) {
      if (q.i < count) return;
      // A gap means this page missed something; ask for everything again by reconnecting.
      if (q.i > count) { tries = 0; connect(); return; }
      count++; if (pending && pending.i === q.i) pending = null;
      onMove(q.s, q.m, q.i);
    } else if (q.t === 'game') { count = 0; pending = null; onGame({ game: q.game, seed: q.seed }); }
    else if (q.t === 'again') onAgain(q.s);
    // The table's referee refused this page's move (workers/lab-ai REFEREES): forget it, so the page can move again.
    else if (q.t === 'refused' && pending && pending.i === q.i) { pending = null; onRefused(q.i); }
  }
  // A phone that comes back to the page reconnects at once instead of waiting out the timer.
  const wake = () => { if (wanted && globalThis.document?.visibilityState !== 'hidden' && (!socket || socket.readyState > 1)) { tries = 0; connect(); } };
  return {
    open(c) {
      const next = cleanCode(c); if (!next) return false;
      code = next; key = seatKey(game, code, store); wanted = true; tries = 0; count = 0; pending = null; seat = null;
      globalThis.document?.addEventListener?.('visibilitychange', wake);
      globalThis.addEventListener?.('online', wake);
      connect(); return true;
    },
    // One move at a time: a second move before the first has come back is refused (false), so nothing can be sent out of order.
    // Only a move the table could take is sent (workers/lab-ai TABLE: one to eight whole numbers within a million): one it
    // would drop without an answer would leave this page waiting for ever (lab-b6r).
    move(ints) { if (!wanted || pending || !Array.isArray(ints) || ints.length < 1 || ints.length > 8 || !ints.every(x => Number.isInteger(x) && Math.abs(x) <= 1_000_000)) return false; pending = { i: count, m: ints.slice() }; post({ t: 'm', i: pending.i, m: pending.m }); return true; },
    again() { return post({ t: 'again' }); },
    leave() { pending = null; stop('off'); },
    get code() { return code; }, get seat() { return seat; }, get status() { return status; }, get waiting() { return !!pending; },
  };
}

// A relay room for a real-time game between two phones (Thumb Duel): `/lab-api/room/<game>/<CODE>` passes short frames
// of integers from one phone to the other and stores nothing. The pages keep the game in lockstep themselves
// (kit/lockstep.js). Unlike a table, nothing comes back after a reload: a page that is reloaded has left.
//
//   const r = relay({ game: 'duel',
//     onFrame(ints) {},            // a frame from the friend
//     onPeer(here) {},             // the friend's phone joined (true) or left (false) the room
//     onStatus(status) {} });      // 'connecting' | 'live' | 'waiting' (lost, retrying) | 'full' | 'closed' | 'failed' | 'off'
//   r.open(code) · r.send([..ints]) → true when sent · r.leave() · r.code · r.peer · r.status
// 'failed': the room could not be reached (3 more tries after the first before ever getting in, 6 in a row after): offer the bot.
// 'closed': this seat was opened in another tab. 'full': two phones are in the room already.
// The seat key lives in sessionStorage (`kit-relay:<game>:<code>`), so two tabs are two seats, and a phone whose old
// socket the server still holds takes its own seat back instead of finding the room full.
// A duplicated tab starts with a copy of sessionStorage, and so with the first tab's key: it would take that tab's seat
// and end its match (lab-b6r). Each page therefore holds a Web Lock named by its key for as long as it lives. A page that
// finds the lock held is a copy and makes a key of its own; a reload finds it free (the old page is gone) and keeps its
// seat. Measured 2026-12-22 in Chromium and WebKit: 15 reloads kept the key, a window opened from the page got a new
// one. A browser without Web Locks behaves as before.
const heldBy = new WeakMap(); // the lock names this page holds, by lock manager (a page has one)
function ownKey(at, key, store, locks, timers) {
  const name = `${at}:${key}`;
  if (!locks?.request) return Promise.resolve(key);
  if (!heldBy.has(locks)) heldBy.set(locks, new Set());
  const held = heldBy.get(locks);
  if (held.has(name)) return Promise.resolve(key);
  return new Promise(done => {
    let said = false; const say = k => { if (!said) { said = true; timers.clearTimeout(slow); done(k); } };
    const slow = timers.setTimeout(() => say(key), 400); // a lock manager that does not answer must not stop the room
    const forLife = () => new Promise(() => {}); // never settles: the lock goes when the page does
    try {
      Promise.resolve(locks.request(name, { ifAvailable: true }, lock => {
        if (said) return undefined; // too late to matter: the room went on with the key it had
        if (lock) { held.add(name); say(key); return forLife(); }
        const fresh = seatKey('', '', null), mine = `${at}:${fresh}`; try { store?.setItem(at, fresh); } catch {}
        held.add(mine); Promise.resolve(locks.request(mine, forLife)).catch(() => {});
        say(fresh); return undefined;
      })).catch(() => say(key));
    } catch { say(key); }
  });
}
export function relay({ game, onFrame = () => {}, onPeer = () => {}, onStatus = () => {}, Socket = globalThis.WebSocket, where = globalThis.location,
  store = (() => { try { return globalThis.sessionStorage; } catch { return null; } })(), timers = globalThis, firstTries = 3, laterTries = 6,
  locks = (() => { try { return globalThis.document ? globalThis.navigator?.locks ?? null : null; } catch { return null; } })() }) {
  let socket = null, epoch = 0, code = '', key = '', tries = 0, timer = null, wanted = false, wasLive = false, peer = false, status = 'off', opened = 0, claiming = false;
  const say = s => { if (s !== status) { status = s; onStatus(s); } };
  const setPeer = here => { if (here !== peer) { peer = here; onPeer(here); } };
  function close() { epoch++; timers.clearTimeout(timer); const old = socket; socket = null; if (old) { old.onopen = old.onmessage = old.onclose = old.onerror = null; try { old.close(); } catch {} } }
  function stop(status) {
    wanted = false;
    globalThis.document?.removeEventListener?.('visibilitychange', wake);
    globalThis.removeEventListener?.('online', wake);
    close(); setPeer(false); say(status);
  }
  function retry() {
    if (!wanted) return;
    close(); setPeer(false);
    if (tries >= (wasLive ? laterTries : firstTries)) { stop('failed'); return; }
    say('waiting');
    const wait = Math.min(8000, 500 * 2 ** Math.min(tries, 4)); tries++;
    timer = timers.setTimeout(connect, wait);
  }
  function connect() {
    if (!wanted) return;
    close(); const mine = epoch;
    if (!Socket) { stop('failed'); return; }
    if (!wasLive && tries === 0) say('connecting');
    try { socket = new Socket(`${where.protocol === 'https:' ? 'wss' : 'ws'}://${where.host}/lab-api/room/${game}/${code}?k=${key}`); } catch { retry(); return; }
    socket.onmessage = event => {
      if (mine !== epoch) return;
      let q; try { q = JSON.parse(event.data); } catch { return; }
      if (!q || typeof q !== 'object') return;
      if (q.t === 'you') { tries = 0; wasLive = true; say('live'); setPeer(Array.isArray(q.peers) && q.peers.length > 0); }
      else if (q.t === 'join') setPeer(true);
      else if (q.t === 'leave') setPeer(false);
      else if (q.t === 'r' && Array.isArray(q.d)) onFrame(q.d);
    };
    socket.onerror = () => { if (mine === epoch) retry(); };
    socket.onclose = event => {
      if (mine !== epoch) return;
      if (event?.code === 4001) stop('full');
      else if (event?.code === 4003) stop('closed');
      else retry();
    };
  }
  const wake = () => { if (wanted && !claiming && globalThis.document?.visibilityState !== 'hidden' && (!socket || socket.readyState > 1)) { tries = 0; connect(); } };
  return {
    open(c) {
      code = cleanCode(c); if (!code) return false;
      const at = `kit-relay:${game}:${code}`;
      try { key = store?.getItem(at) || ''; } catch { key = ''; }
      if (!/^[a-z0-9]{16,40}$/.test(key)) { key = seatKey(game, code, null); try { store?.setItem(at, key); } catch {} }
      globalThis.document?.addEventListener?.('visibilitychange', wake);
      globalThis.addEventListener?.('online', wake);
      wanted = true; wasLive = false; tries = 0; setPeer(false);
      if (!locks?.request) { connect(); return true; }
      // Connect once this page knows the key is its own (see ownKey above). leave() or another open() in between wins.
      say('connecting'); const mine = ++opened; claiming = true;
      ownKey(at, key, store, locks, timers).then(k => { if (mine !== opened) return; claiming = false; if (wanted) { key = k; connect(); } });
      return true;
    },
    send(ints) { try { if (socket && socket.readyState === 1 && Array.isArray(ints)) { socket.send(JSON.stringify({ t: 'r', d: ints })); return true; } } catch {} return false; },
    leave() { stop('off'); },
    get code() { return code; }, get peer() { return peer; }, get status() { return status; },
  };
}
