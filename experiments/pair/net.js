// Know Each Other on two phones: what goes over the table, and how each phone reads it back. No page; runs in Node.
//
// The table (workers/lab-ai, /lab-api/table/pair/<CODE>, through kit/room.js) keeps one list of moves and sends every
// move to both phones. A move is at most 8 integers. So nothing private may go into a move in the clear:
//
// 1. Pairing (first time only): each phone sends its half of an ECDH P-256 key exchange (KEY moves, public keys). Both
//    phones then hold the same 32-byte pair key; the table only ever saw the public halves, so it cannot work it out.
// 2. Each game, each phone sends its profile (PROFILE moves): name, colour and self details, encrypted with the pair key
//    and sealed with a tag only the pair key can make, so a stranger who guesses the table code cannot pass as a partner.
// 3. Each question, each phone first sends a LOCK (a commitment): 12 bytes of SHA-256 over its two answers and an 88-bit
//    secret that only that phone can work out (from its own salt, saves.js). It cannot be opened, even with the pair
//    key, and it cannot be changed later. Only when the list holds BOTH locks for that question does a phone send its
//    OPEN move (the two answers and the secret, encrypted with the pair key). The other phone checks the open against
//    the lock. So neither phone can see the other's answers before it has locked its own.
// 4. Small plain moves (and, since wire 3, STATE, PAST and ARG: see below): a VOTE (stop early, keep going, see how we did), a NUDGE, an EMOJI (an index into a fixed list),
//    and a FILL: details one player filled in for the other, encrypted and sealed like a profile.
//
// What the table (the server) sees: the four-letter code, two random seat keys, "Friend" as both names, when each move
// came, the kind and question number of each move, and bytes it cannot read. It keeps them until the table has been
// idle for a day. It never sees names, colours, details, answers or the pair key. It could, if it were changed to lie,
// sit in the middle of the first pairing (as with any key exchange that has no other channel); the two "check" icons
// both phones show at pairing are there to catch that.
import { COLOURS, AGES, GENDERS, TAGS, cleanDetails } from './sim.js';

export const KEY = 1, PROFILE = 2, LOCK = 3, OPEN = 4, VOTE = 5, NUDGE = 6, EMOJI = 7, FILL = 8, ARGUE = 9, GO = 10, CLUB = 11;
// Wire 3 (round 6; link.js sits at the table with version 3, so a cached wire-2 page is told to reload and never meets these):
//   STATE [STATE, index]            what this player is doing now (an index into STATES): the status strip on the other phone
//   PAST  [PAST, part, 6 ints] x2   which questions this phone has played with this partner before (a 160-bit list by
//                                   bank position, encrypted and sealed): a question both lists hold may come back
//   ARG   [ARG, try, what, value]   argue it out, in step: what 0 "I'm in", 1 "never mind" (before both are in),
//                                   2 my push count so far (the other phone's bar moves with it)
export const STATE = 12, PAST = 13, ARG = 14;
// Never reorder; a new state is added at the end.
export const STATES = ['answer', 'wait', 'fun', 'reveal', 'paused', 'argue', 'about', 'more', 'end'];
export const STATE_CAP = 150, PAST_BITS = 160, PAST_BYTES = 20, ARG_OPEN = 0, ARG_CANCEL = 1, ARG_PUSH = 2;
export const ARGUE_TRIES = 20, GO_GAMES = 16;
export const STOP = 1, MORE = 2, FINISH = 3, EMOJIS = 6, NUDGE_CAP = 30, EMOJI_CAP = 30;
export const KEY_PARTS = 6, PROFILE_PARTS = 4, PROFILE_BYTES = 48, NAME_BYTES = 29;

// ---------------------------------------------------------------- SHA-256 and HMAC, plain JavaScript (synchronous, so the
// same reading of the list runs in Node and in the page with no waiting)
const K256 = new Uint32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
export function sha256(bytes) {
  const len = bytes.length, total = ((len + 9 + 63) >> 6) << 6, m = new Uint8Array(total);
  m.set(bytes); m[len] = 0x80;
  const bits = len * 8; m[total - 4] = bits >>> 24; m[total - 3] = bits >>> 16; m[total - 2] = bits >>> 8; m[total - 1] = bits; m[total - 5] = Math.floor(bits / 2 ** 32);
  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]), w = new Uint32Array(64);
  const rot = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < total; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = (m[o + 4 * i] << 24) | (m[o + 4 * i + 1] << 16) | (m[o + 4 * i + 2] << 8) | m[o + 4 * i + 3];
    for (let i = 16; i < 64; i++) { const a = w[i - 15], b = w[i - 2]; w[i] = (w[i - 16] + (rot(a, 7) ^ rot(a, 18) ^ (a >>> 3)) + w[i - 7] + (rot(b, 17) ^ rot(b, 19) ^ (b >>> 10))) >>> 0; }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K256[i] + w[i]) >>> 0;
      const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
  }
  const out = new Uint8Array(32); for (let i = 0; i < 8; i++) { out[4 * i] = h[i] >>> 24; out[4 * i + 1] = h[i] >>> 16; out[4 * i + 2] = h[i] >>> 8; out[4 * i + 3] = h[i]; }
  return out;
}
const enc = s => new TextEncoder().encode(s);
const cat = (...parts) => { const n = parts.reduce((s, p) => s + p.length, 0), out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
export function hmac(key, msg) {
  let k = key.length > 64 ? sha256(key) : key; const pad = new Uint8Array(64); pad.set(k);
  const ip = pad.map(b => b ^ 0x36), op = pad.map(b => b ^ 0x5c);
  return sha256(cat(op, sha256(cat(ip, typeof msg === 'string' ? enc(msg) : msg))));
}
export const toHex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
export const fromHex = s => new Uint8Array((String(s).match(/../g) ?? []).map(x => parseInt(x, 16)));
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
// Bytes to the table's small integers and back: two bytes to an integer (0..65535).
export const toInts = b => { const out = []; for (let i = 0; i < b.length; i += 2) out.push((b[i] << 8) | (b[i + 1] ?? 0)); return out; };
export const fromInts = (ints, n) => { const out = new Uint8Array(n); ints.forEach((x, i) => { if (2 * i < n) out[2 * i] = (x >> 8) & 255; if (2 * i + 1 < n) out[2 * i + 1] = x & 255; }); return out; };
const stream = (key, ctx, n) => { let out = new Uint8Array(0); for (let k = 0; out.length < n; k++) out = cat(out, hmac(key, `${ctx}|k${k}`)); return out.slice(0, n); };
const xor = (a, b) => a.map((x, i) => x ^ b[i]);
const okMove = m => Array.isArray(m) && m.length >= 2 && m.every(Number.isInteger);

// ---------------------------------------------------------------- pair key, pair id, table code
export const pairId = key => toHex(hmac(key, 'pair-id')).slice(0, 16);
// The table a remembered pair meets at: four letters from the pair key, so both phones go to the same one without being
// told. `tries` moves on when a table is taken by someone else (both phones see the same 'full' and move on together).
export function pairCode(key, tries = 0) {
  const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ', h = hmac(key, `table|${tries}`);
  return Array.from(h.slice(0, 4), b => LETTERS[b % LETTERS.length]).join('');
}
// Two icons both phones show when they pair: the same two on both means nobody sat in the middle.
export const checkIcons = (key, icons) => { const h = hmac(key, 'check'); return [icons[h[0] % icons.length], icons[h[1] % icons.length]]; };
// The pair key from the exchange: SHA-256 of the shared secret and both public halves (seat 0 first).
export const pairKey = (shared, pub0, pub1) => sha256(cat(enc('know-each-other|v1|'), shared, pub0, pub1));

// ---------------------------------------------------------------- moves
export const keyMoves = pub64 => Array.from({ length: KEY_PARTS }, (_, p) => [KEY, p, ...toInts(pub64.slice(12 * p, 12 * p + 12))]);

// A profile: { name, colour (index), details: { age, gender, tags } (indexes) }, 36 bytes, encrypted, then a 12-byte seal.
export function profileBytes({ name = '', colour = 0, age = 0, gender = 0, tags = 0, ready = 1 }) {
  const b = new Uint8Array(36); let n = new Uint8Array(0);
  for (const ch of String(name).slice(0, 14)) { const next = cat(n, enc(ch)); if (next.length > NAME_BYTES) break; n = next; } // whole letters only
  b.set([1, colour, age, gender, tags & 255, ready, n.length]); b.set(n, 7);
  return b;
}
export function readProfile(b) {
  if (b[0] !== 1) return null;
  let name = ''; try { name = new TextDecoder('utf-8', { fatal: true }).decode(b.slice(7, 7 + Math.min(NAME_BYTES, b[6]))); } catch { return null; }
  return { name, colour: b[1], age: b[2], gender: b[3], tags: b[4], ready: b[5] };
}
const pctx = (t, seat, gen) => `${t.code}|${t.game}|${t.seed}|${seat}|p|${gen}`;
export function profileMoves(key, t, seat, gen, profile) {
  const plain = profileBytes(profile), ctx = pctx(t, seat, gen);
  const box = xor(plain, stream(key, ctx, plain.length)), seal = hmac(key, cat(enc(ctx + '|seal|'), box)).slice(0, 12);
  const all = cat(box, seal);
  return Array.from({ length: PROFILE_PARTS }, (_, p) => [PROFILE, p, ...toInts(all.slice(12 * p, 12 * p + 12))]);
}
function openProfile(key, t, seat, gen, all) {
  const ctx = pctx(t, seat, gen), box = all.slice(0, 36), seal = all.slice(36, 48);
  if (!same(hmac(key, cat(enc(ctx + '|seal|'), box)).slice(0, 12), seal)) return null;
  return readProfile(xor(box, stream(key, ctx, 36)));
}

// A player as the page holds them ({ name, colour: 'teal', details }) to the small numbers of a profile, and back.
// `hide`: this phone made the code and keeps the cheat sheet to itself (a flag in the sealed byte `ready`).
export const HIDE = 4;
export function toWire({ name = '', colour = 'coral', details = null, hide = false }) {
  const d = cleanDetails(details);
  return { name, colour: Math.max(0, COLOURS.indexOf(colour)), age: d && d.age ? AGES.indexOf(d.age) + 1 : 0,
    gender: d ? GENDERS.indexOf(d.gender) : 3, tags: d ? TAGS.reduce((m, t, i) => (d.tags.includes(t) ? m | (1 << i) : m), 0) : 0, ready: (d ? 2 : 1) | (hide ? HIDE : 0) };
}
export function fromWire(p) {
  if (!p) return null;
  const details = (p.ready & 3) === 2 ? { age: AGES[p.age - 1] ?? '', gender: GENDERS[p.gender] ?? 'n', tags: TAGS.filter((_, i) => p.tags & (1 << i)) } : null;
  return { name: p.name, colour: COLOURS[p.colour] ?? COLOURS[0], details, hide: !!(p.ready & HIDE) };
}

// Details a player filled in for the OTHER player ("filled in by"): 6 bytes [1, age, gender, tags, 0, 0], encrypted,
// then a 6-byte seal. A FILL is [FILL, gen, 6 ints]; the latest sealed one per seat counts.
const fctx = (t, seat, gen) => `${t.code}|${t.game}|${t.seed}|${seat}|f|${gen}`;
export function fillMove(key, t, seat, gen, details) {
  const w = toWire({ details }), ctx = fctx(t, seat, gen);
  const box = xor(Uint8Array.of(1, w.age, w.gender, w.tags & 255, 0, 0), stream(key, ctx, 6)), seal = hmac(key, cat(enc(ctx + '|seal|'), box)).slice(0, 6);
  return [FILL, gen, ...toInts(cat(box, seal))];
}
function openFill(key, t, seat, gen, all) {
  const ctx = fctx(t, seat, gen), box = all.slice(0, 6);
  if (!same(hmac(key, cat(enc(ctx + '|seal|'), box)).slice(0, 6), all.slice(6, 12))) return null;
  const b = xor(box, stream(key, ctx, 6));
  return b[0] === 1 ? fromWire({ name: '', colour: 0, age: b[1], gender: b[2], tags: b[3], ready: 2 }).details : null;
}

// A friends' club made for this pair (kit/club.js): its 8-character code, encrypted, then a 4-byte seal. Only the two
// phones of the pair can read it; the table holds bytes. A CLUB is [CLUB, 0, 6 ints].
const cctx = (t, seat) => `${t.code}|${t.game}|${t.seed}|${seat}|club`;
const CLUB_CHARS = /^[A-HJ-NP-Z2-9]{8}$/;
export function clubMove(key, t, seat, code) {
  if (!CLUB_CHARS.test(code)) return null;
  const ctx = cctx(t, seat), box = xor(enc(code), stream(key, ctx, 8)), seal = hmac(key, cat(enc(ctx + '|seal|'), box)).slice(0, 4);
  return [CLUB, 0, ...toInts(cat(box, seal))];
}
function openClub(key, t, seat, all) {
  const ctx = cctx(t, seat), box = all.slice(0, 8);
  if (!same(hmac(key, cat(enc(ctx + '|seal|'), box)).slice(0, 4), all.slice(8, 12))) return null;
  const code = new TextDecoder().decode(xor(box, stream(key, ctx, 8)));
  return CLUB_CHARS.test(code) ? code : null;
}
// "Follow me": a player left for another game. [GO, game, room]: game is an index into extra.js FOLLOW (never text);
// room is a 4-letter kit/room.js code as a number + 1 (0: none), so the partner lands at the same table.
const ROOM_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const roomToInt = code => (/^[A-HJ-NP-Z]{4}$/.test(code ?? '') ? [...code].reduce((n, c) => n * 24 + ROOM_LETTERS.indexOf(c), 0) + 1 : 0);
export const intToRoom = n => { if (!(n >= 1 && n <= 24 ** 4)) return ''; let x = n - 1, s = ''; for (let i = 0; i < 4; i++) { s = ROOM_LETTERS[x % 24] + s; x = Math.floor(x / 24); } return s; };

// The questions this phone has played with this partner before: 20 bytes (bit k: the bank's k-th question), encrypted,
// then a 4-byte seal. Two moves of 12 bytes. Both phones send one each game (all zeros when there is nothing).
const hctx = (t, seat) => `${t.code}|${t.game}|${t.seed}|${seat}|past`;
export const pastBits = (bank, ids) => { const b = new Uint8Array(PAST_BYTES); bank.forEach((q, k) => { if (k < PAST_BITS && ids.includes(q.id)) b[k >> 3] |= 1 << (k & 7); }); return b; };
export const pastIds = (bank, bits) => bank.filter((_, k) => k < PAST_BITS && bits[k >> 3] & (1 << (k & 7))).map(q => q.id);
export function pastMoves(key, t, seat, bits) {
  const ctx = hctx(t, seat), plain = new Uint8Array(PAST_BYTES); plain.set(bits.slice(0, PAST_BYTES));
  const box = xor(plain, stream(key, ctx, PAST_BYTES)), all = cat(box, hmac(key, cat(enc(ctx + '|seal|'), box)).slice(0, 4));
  return [0, 1].map(p => [PAST, p, ...toInts(all.slice(12 * p, 12 * p + 12))]);
}
function openPast(key, t, seat, all) {
  const ctx = hctx(t, seat), box = all.slice(0, PAST_BYTES);
  if (!same(hmac(key, cat(enc(ctx + '|seal|'), box)).slice(0, 4), all.slice(PAST_BYTES, 24))) return null;
  return xor(box, stream(key, ctx, PAST_BYTES));
}
// The questions both phones have played together before (both lists hold them), as ids; [] until both lists are in.
export const knownBoth = (bank, view) => (view.pasts[0] && view.pasts[1] ? pastIds(bank, view.pasts[0].map((b, k) => b & view.pasts[1][k])) : []);

// The lock and the open for one question. `secret` is 11 bytes only this phone can work out (lockSecret).
const qctx = (t, seat, round) => `${t.code}|${t.game}|${t.seed}|${seat}|q|${round}`;
export const lockSecret = (salt, t, seat, round) => hmac(salt, 'lock|' + qctx(t, seat, round)).slice(0, 11);
const pack = (self, guess) => ((self & 7) << 3) | (guess & 7); // option indexes 0..5 (five answers and "None of these")
export const lockOf = (t, seat, round, self, guess, secret) => sha256(cat(enc(qctx(t, seat, round) + '|lock|'), Uint8Array.of(pack(self, guess)), secret)).slice(0, 12);
export const lockMove = (t, seat, round, self, guess, secret) => [LOCK, round, ...toInts(lockOf(t, seat, round, self, guess, secret))];
export function openMove(key, t, seat, round, self, guess, secret) {
  const plain = cat(Uint8Array.of(pack(self, guess)), secret);
  return [OPEN, round, ...toInts(xor(plain, stream(key, qctx(t, seat, round) + '|open', 12)))];
}

// ---------------------------------------------------------------- reading the list
// `t` is { code, game, seed }; `key` is the pair key (null while pairing). Returns, from the list alone:
//   pubs[seat]      the 64-byte public half (pairing), or null
//   profiles[seat]  the latest sealed profile, firsts[seat] the first one of this game (the draw uses it), or null
//   strangers[seat] true when that seat sent a profile the pair key did not seal (someone else at this table)
//   locks[round][seat], opens[round][seat] = { self, guess } once checked against the lock; bad: [[seat, round]]
//   lockAt / openAt [round][seat]: where in the list (for the order check)
//   votes[seat] = { stop, more, finish }: that seat's latest vote of each kind (0 when none)
//   stopK: once both seats' stop votes were 1 at the same time, how many questions (from the first) had both locks
//          then; the game keeps those and ends. null while not agreed. Later votes cannot undo it.
//   nudges[seat], emojis[seat] (counts), lastEmoji = [seat, index] of the latest; fills[seat]: details that seat filled
//   in for the other one (latest sealed), fillGen[seat]
export function readLog(log, t, key) {
  const pubs = [null, null], keyParts = [[], []], profiles = [null, null], firsts = [null, null], strangers = [false, false];
  const parts = [[], []], gens = [0, 0], keyCount = [0, 0], locks = {}, opens = {}, lockAt = {}, openAt = {}, bad = [];
  const votes = [{ stop: 0, more: 0, finish: 0 }, { stop: 0, more: 0, finish: 0 }], nudges = [0, 0], emojis = [0, 0], fills = [null, null], fillGen = [0, 0];
  const argues = {}, go = [null, null], club = [null, null];
  const states = [null, null], stateCount = [0, 0], pasts = [null, null], pastParts = [[], []], args = {};
  let stopK = null, lastEmoji = null;
  const bothLocked = () => { let k = 0; while (locks[k]?.[0] && locks[k]?.[1]) k++; return k; };
  log.forEach((row, at) => {
    if (!Array.isArray(row) || !okMove(row.slice(1))) return;
    const [seat, kind, n, ...ints] = row;
    if (seat !== 0 && seat !== 1) return;
    if (kind === KEY) { if (n * 6 === keyParts[seat].length && n < KEY_PARTS) { keyParts[seat].push(...ints.slice(0, 6)); keyCount[seat]++; if (n === KEY_PARTS - 1) pubs[seat] = fromInts(keyParts[seat], 64); } }
    else if (kind === PROFILE) {
      if (n === 0) parts[seat] = [];
      if (n * 6 !== parts[seat].length) return;
      parts[seat].push(...ints.slice(0, 6));
      if (n === PROFILE_PARTS - 1) {
        const p = key ? openProfile(key, t, seat, gens[seat], fromInts(parts[seat], PROFILE_BYTES)) : null;
        gens[seat]++; parts[seat] = [];
        if (!p) { strangers[seat] = true; return; }
        profiles[seat] = p; firsts[seat] ??= p;
      }
    } else if (kind === LOCK) { (locks[n] ??= [null, null]); (lockAt[n] ??= [null, null]); if (!locks[n][seat]) { locks[n][seat] = fromInts(ints, 12); lockAt[n][seat] = at; } }
    else if (kind === OPEN) {
      (opens[n] ??= [null, null]); (openAt[n] ??= [null, null]);
      const lock = locks[n]?.[seat];
      if (opens[n][seat] || !key || !lock) return;
      const plain = xor(fromInts(ints, 12), stream(key, qctx(t, seat, n) + '|open', 12));
      const self = plain[0] >> 3, guess = plain[0] & 7, secret = plain.slice(1);
      if (!same(lockOf(t, seat, n, self, guess, secret), lock)) { bad.push([seat, n]); return; }
      opens[n][seat] = { self, guess }; openAt[n][seat] = at;
    } else if (kind === VOTE) {
      const what = { [STOP]: 'stop', [MORE]: 'more', [FINISH]: 'finish' }[n];
      if (!what || !key) return;
      votes[seat][what] = Math.max(0, ints[0] | 0);
      if (stopK === null && votes[0].stop === 1 && votes[1].stop === 1) stopK = bothLocked();
    } else if (kind === NUDGE) nudges[seat]++;
    else if (kind === EMOJI) { if (n >= 0 && n < EMOJIS) { emojis[seat]++; lastEmoji = [seat, n]; } }
    else if (kind === ARGUE) {
      // [ARGUE, try, variant, push, give]: one tally per seat per try; the first one counts.
      if (!key || !(n >= 0 && n < ARGUE_TRIES)) return;
      (argues[n] ??= [null, null]);
      if (!argues[n][seat]) argues[n][seat] = { v: ints[0] | 0, push: Math.max(0, ints[1] | 0), give: Math.max(0, ints[2] | 0) };
    } else if (kind === GO) { if (key && n >= 0 && n < GO_GAMES) go[seat] = { game: n, room: intToRoom(ints[0]), at }; }
    else if (kind === CLUB) { if (key) { const c = openClub(key, t, seat, fromInts(ints, 12)); if (c) club[seat] = c; } }
    else if (kind === STATE) { if (key && n >= 0 && n < STATES.length) { states[seat] = n; stateCount[seat]++; } }
    else if (kind === PAST) {
      if (!key || pasts[seat] || n * 6 !== pastParts[seat].length || n > 1) return;
      pastParts[seat].push(...ints.slice(0, 6));
      if (n === 1) { pasts[seat] = openPast(key, t, seat, fromInts(pastParts[seat], 24)); if (!pasts[seat]) pastParts[seat] = []; }
    } else if (kind === ARG) {
      // One try: either seat says "I'm in"; it starts when both have (`start`: where in the list). "Never mind" before
      // that ends the try unplayed. A try that started is used up, whatever comes after.
      if (!key || !(n >= 0 && n < ARGUE_TRIES)) return;
      const a = (args[n] ??= { open: [false, false], start: null, cancelled: false, push: [0, 0] });
      if (ints[0] === ARG_OPEN && !a.cancelled && a.start === null) { a.open[seat] = true; if (a.open[0] && a.open[1]) a.start = at; }
      else if (ints[0] === ARG_CANCEL && a.start === null) a.cancelled = true;
      else if (ints[0] === ARG_PUSH && a.start !== null) a.push[seat] = Math.max(a.push[seat], Math.min(400, ints[1] | 0));
    } else if (kind === FILL) {
      if (!key || n < fillGen[seat]) return;
      const d = openFill(key, t, seat, n, fromInts(ints, 12));
      if (d) { fills[seat] = d; fillGen[seat] = n + 1; }
    }
  });
  const partCount = parts.map(p => p.length / 6), pastCount = pastParts.map(p => p.length / 6);
  return { states, stateCount, pasts, pastCount, args, pubs, keyCount, partCount, profiles, firsts, strangers, gens, locks, opens, lockAt, openAt, bad, votes, stopK, nudges, emojis, lastEmoji, fills, fillGen, argues, go, club };
}
// The order rule a phone keeps: it sends its OPEN for a question only after the list holds both locks for it.
export const mayOpen = (view, round) => !!(view.locks[round]?.[0] && view.locks[round]?.[1]);

// The one move this phone owes the table next, from the list alone, or null. Both the page (link.js) and the bots use it,
// so a reload, a resend or a lost move all come out the same: whatever is missing is sent again.
//   me = { seat, key, salt, t, pub (64 bytes, while pairing), profile, gen (how many profiles this phone wants sent this
//   game), picks: { [round]: { self, guess } } (option indexes), votes: { stop, more, finish }, fill: { gen, details }
//   or null, nudges (how many this phone has sent in all), emojis: [indexes, in order] }
export function nextMove(view, me, fns = {}) {
  const { seat } = me, secretOf = fns.lockSecret ?? lockSecret, may = fns.mayOpen ?? mayOpen;
  if (!me.key) return me.pub && view.keyCount[seat] < KEY_PARTS ? keyMoves(me.pub)[view.keyCount[seat]] : null;
  if (view.gens[seat] < (me.gen ?? 1) && me.profile) return profileMoves(me.key, me.t, seat, view.gens[seat], me.profile)[view.partCount[seat]];
  if (me.past && !view.pasts[seat]) return pastMoves(me.key, me.t, seat, me.past)[view.pastCount[seat] % 2];
  for (const [what, code] of [['stop', STOP], ['more', MORE], ['finish', FINISH]]) {
    const want = me.votes?.[what] ?? 0;
    if (want !== view.votes[seat][what] && (want || view.votes[seat][what])) return [VOTE, code, want];
  }
  const rounds = Object.keys(me.picks ?? {}).map(Number).sort((a, b) => a - b);
  for (const r of rounds) {
    const p = me.picks[r];
    if (view.stopK !== null && r >= view.stopK) break; // both agreed to stop: nothing more is locked
    if (!view.locks[r]?.[seat]) return lockMove(me.t, seat, r, p.self, p.guess, secretOf(me.salt, me.t, seat, r));
    if (may(view, r) && !view.opens[r]?.[seat] && !view.bad.some(([s, n]) => s === seat && n === r)) return openMove(me.key, me.t, seat, r, p.self, p.guess, secretOf(me.salt, me.t, seat, r));
  }
  if (me.arg) {
    const a = view.args[me.arg.n];
    if (me.arg.cancel) { if (a && !a.cancelled && a.start === null && a.open[seat]) return [ARG, me.arg.n, ARG_CANCEL, 0]; }
    else if (!a || (!a.cancelled && a.start === null && !a.open[seat])) return [ARG, me.arg.n, ARG_OPEN, 0];
    else if (a.start !== null && (me.arg.push | 0) > a.push[seat] && !view.argues[me.arg.n]?.[seat]) return [ARG, me.arg.n, ARG_PUSH, me.arg.push | 0];
  }
  for (const [n, a] of Object.entries(me.argues ?? {})) if (!view.argues[n]?.[seat]) return [ARGUE, Number(n), a.v | 0, a.push | 0, a.give | 0];
  if (me.club && view.club[seat] !== me.club) { const m = clubMove(me.key, me.t, seat, me.club); if (m) return m; }
  if (me.go && (view.go[seat]?.game !== me.go.game || view.go[seat]?.room !== (me.go.room || ''))) return [GO, me.go.game, roomToInt(me.go.room)];
  if (me.fill?.details && view.fillGen[seat] <= me.fill.gen) return fillMove(me.key, me.t, seat, Math.max(me.fill.gen, view.fillGen[seat]), me.fill.details);
  if ((me.nudges ?? 0) > view.nudges[seat] && view.nudges[seat] < NUDGE_CAP) return [NUDGE, view.nudges[seat]];
  const e = (me.emojis ?? []).filter(i => Number.isInteger(i) && i >= 0 && i < EMOJIS);
  if (e.length > view.emojis[seat] && view.emojis[seat] < EMOJI_CAP) return [EMOJI, e[view.emojis[seat]]];
  // Last of all: what this player is doing now. Never ahead of an answer, a vote or anything the other phone waits for.
  if (Number.isInteger(me.state) && me.state >= 0 && me.state < STATES.length && me.state !== view.states[seat] && view.stateCount[seat] < STATE_CAP) return [STATE, me.state];
  return null;
}
// After a reload this phone has lost its own answers for the questions it locked; it finds them again from its own
// locks (64 tries each), since only it can work out its secret.
export function ownPicks(view, me) {
  const out = {};
  for (const [r, pair] of Object.entries(view.locks)) {
    const lock = pair[me.seat]; if (!lock) continue;
    const secret = lockSecret(me.salt, me.t, me.seat, Number(r));
    for (let k = 0; k < 64; k++) if (same(lockOf(me.t, me.seat, Number(r), k >> 3, k & 7, secret), lock)) { out[r] = { self: k >> 3, guess: k & 7 }; break; }
  }
  return out;
}

// Argue it out, the try both phones are on: the first one that has neither started nor been called off.
export function argTry(view) { let n = 0; while (n < ARGUE_TRIES - 1 && (view.args[n]?.start !== null && view.args[n] !== undefined || view.args[n]?.cancelled || view.argues[n]?.[0] || view.argues[n]?.[1])) n++; return n; }
