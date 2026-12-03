// Know Each Other on two phones: the page's line to the table (kit/room.js) and the pairing. main.js draws; this file
// keeps the move list, works out the pair key, sends whatever this phone owes (net.js nextMove) and tells main.js what
// changed. Nothing here is shown to the player directly.
//
//   const d = duo({ onChange(state) {}, me: () => ({ name, colour, details, salt }), store: { keys, saveKeys, pairs, savePair } });
//   d.make() · d.join(code) · d.openPair(pair) · d.answer(round, selfIndex, guessIndex) · d.again() · d.profile() · d.leave()
//   d.vote('stop' | 'more' | 'finish', value) · d.nudge() · d.emoji(index) · d.fill(details) · d.argue(n, v, tally) · d.club(code) · d.go(game, room)
//   onPoke(kind, index): the OTHER phone just sent a nudge, an emoji or an argue tally (live moves only, never a replay)
//   state: { status, code, seat, pairing, key, pair, game: { code, game, seed }, view, seats, mine }
import { table, newCode, cleanCode } from '../kit/room.js';
import * as net from './net.js';

const subtle = () => globalThis.crypto?.subtle;
const GIVE_UP_MS = 12000; // kit/room.js retries forever; after this long with no table, the page offers one-phone play

export function duo({ onChange = () => {}, onPoke = () => {}, me, store, timers = globalThis }) {
  let t = null, code = '', mode = '', key = null, pair = null, seat = null, game = 0, seed = 0, log = [], seats = [null, null];
  let status = 'off', priv = null, pub = null, picks = {}, gen = 1, deriving = false, giveUp = null, ready = false;
  let votes = { stop: 0, more: 0, finish: 0 }, nudges = 0, emojis = [], fill = null, fillGen = 0, argues = {}, club = null, go = null;
  const fresh = () => { picks = {}; gen = 1; votes = { stop: 0, more: 0, finish: 0 }; nudges = 0; emojis = []; fillGen = 0; argues = {}; club = null; go = null; };
  // After a reload the list holds what this phone already sent: carry on from there.
  const adopt = () => { if (seat === null || !key) return; const v = read(); votes = { ...v.votes[seat] }; nudges = Math.max(nudges, v.nudges[seat]); if (emojis.length < v.emojis[seat]) emojis = Array(v.emojis[seat]).fill(0); fillGen = Math.max(fillGen, v.fillGen[seat]); for (const [n, a] of Object.entries(v.argues)) if (a[seat]) argues[n] ??= a[seat]; club ??= v.club[seat]; };
  const ctx = () => ({ code, game, seed });
  const state = () => ({ status, code, seat, mode, key, pair, ready, game: ctx(), view: read(), seats, mine: picks });
  const read = () => net.readLog(log, ctx(), key);
  const changed = () => onChange(state());
  const bothSeated = () => seats[0] && seats[1];

  // Pairing: this phone's half of the key exchange, kept per table code so a reload can finish the exchange.
  async function half() {
    const kept = store.keys().keys[code];
    let kp = null;
    if (kept) try { const p = await subtle().importKey('jwk', kept.jwk, { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']); const j = { ...kept.jwk }; delete j.d; j.key_ops = []; const q = await subtle().importKey('jwk', j, { name: 'ECDH', namedCurve: 'P-256' }, true, []); kp = { privateKey: p, publicKey: q }; } catch { kp = null; }
    if (!kp) {
      kp = await subtle().generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
      store.saveKeys(code, await subtle().exportKey('jwk', kp.privateKey));
    }
    priv = kp.privateKey; pub = new Uint8Array(await subtle().exportKey('raw', kp.publicKey)).slice(1);
  }
  async function derive(view) {
    if (deriving || key) return; deriving = true;
    try {
      const theirs = await subtle().importKey('raw', Uint8Array.of(4, ...view.pubs[1 - seat]), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
      const shared = new Uint8Array(await subtle().deriveBits({ name: 'ECDH', public: theirs }, priv, 256));
      key = net.pairKey(shared, view.pubs[0], view.pubs[1]);
      pair = store.savePair({ id: net.pairId(key), key: net.toHex(key), code, at: Date.now() });
      store.saveKeys(code, null);
      mode = 'pair';
    } catch { status = 'failed'; } finally { deriving = false; }
    step();
  }

  // Read the list, learn what is new, and send the one move this phone owes (one at a time: kit/room.js allows one).
  function step() {
    const view = read();
    if (!key && view.pubs[0] && view.pubs[1] && priv) { derive(view); changed(); return; }
    if (key && seat !== null && view.strangers[1 - seat]) status = 'stranger';
    // After a reload (or a resend), this phone's own locked answers come back from its own locks.
    if (key && seat !== null && Object.keys(view.locks).some(r => view.locks[r][seat] && !picks[r])) picks = { ...net.ownPicks(view, { seat, salt: store.salt(), t: ctx() }), ...picks };
    if (key && seat !== null) gen = Math.max(gen, view.gens[seat] || 0, 1);
    if (t && !t.waiting && bothSeated() && status === 'live') {
      const m = net.nextMove(view, { seat, key, salt: store.salt(), t: ctx(), pub, profile: key && ready && net.toWire(me()), gen, picks, votes, nudges, emojis, fill: fill && { gen: fillGen, details: fill }, argues, club, go });
      if (m) t.move(m);
    }
    changed();
  }

  function open(c) {
    leave(true);
    code = c; log = []; seats = [null, null]; fresh();
    status = 'connecting';
    t = table({
      game: 'pair', version: 2, name: () => '', // the server sees "Friend": the names go inside the sealed profile
      onState(s) { if (s.game !== game || s.seed !== seed) fresh(); seat = s.seat; game = s.game; seed = s.seed; log = s.log.slice(); seats = s.seats; adopt(); step(); },
      onMove(s, ints) { log.push([s, ...ints]); if (s !== seat && (ints[0] === net.NUDGE || ints[0] === net.EMOJI || ints[0] === net.ARGUE)) onPoke({ [net.NUDGE]: 'nudge', [net.EMOJI]: 'emoji', [net.ARGUE]: 'argue' }[ints[0]], ints[1]); step(); },
      onSeats(s) { seats = s; step(); },
      onGame(g) { game = g.game; seed = g.seed; log = []; fresh(); step(); },
      onAgain() { changed(); },
      onStatus(s) {
        if (s === 'live') { timers.clearTimeout(giveUp); status = status === 'stranger' ? status : 'live'; }
        else if (s === 'full' && mode === 'pair' && pair && (pair.tries ?? 0) < 9) { pair = store.savePair({ id: pair.id, tries: (pair.tries ?? 0) + 1 }); timers.setTimeout(() => openPair(pair), 50); return; }
        else if (['full', 'version', 'closed'].includes(s)) status = s;
        else if (s === 'waiting' && status !== 'live') status = 'connecting';
        step();
      },
    });
    timers.clearTimeout(giveUp);
    giveUp = timers.setTimeout(() => { if (t && t.status !== 'live') { status = 'unreachable'; changed(); } }, GIVE_UP_MS);
    t.open(code);
    changed();
  }
  // A new pairing at a fresh code (this phone shows the code), or joining one (a code typed, or from a link).
  async function invite(c) {
    mode = 'invite'; key = null; pair = null; ready = false; game = -1;
    // A reload at a table this phone already paired at (the invite table, or a remembered pair's own table)
    const known = store.pairs().pairs.find(p => p.code === c || net.pairCode(net.fromHex(p.key), p.tries ?? 0) === c);
    code = c;
    if (known) { mode = 'pair'; key = net.fromHex(known.key); pair = known; ready = true; open(c); return; }
    open(c);
    try { await half(); } catch { status = 'failed'; }
    step();
  }
  function openPair(p) {
    mode = 'pair'; pair = p; key = net.fromHex(p.key); priv = null; pub = null; ready = true; game = -1;
    open(net.pairCode(key, p.tries ?? 0));
  }
  function leave(quiet = false) {
    timers.clearTimeout(giveUp);
    if (t) { t.leave(); t = null; }
    if (!quiet) { status = 'off'; mode = ''; key = null; pair = null; seat = null; log = []; changed(); }
  }
  return {
    make: () => invite(newCode()),
    join: c => { const k = cleanCode(c); if (!k) return false; invite(k); return true; },
    openPair,
    // This phone's two answers for a round (option indexes): locked at once, opened when the other has locked too.
    answer(round, self, guess) { if (picks[round]) return false; picks[round] = { self, guess }; step(); return true; },
    // The player changed their details at the end: send a new sealed profile so the other phone has them.
    profile() { gen++; step(); },
    // Stop early (1 or 0), keep going (the number of sets wanted), see how we did (the set it was asked at).
    vote(what, value) { if (!(what in votes)) return false; votes = { ...votes, [what]: value | 0 }; step(); return true; },
    nudge() { if (nudges >= net.NUDGE_CAP) return false; nudges++; step(); return true; },
    emoji(i) { if (emojis.length >= net.EMOJI_CAP || !(i >= 0 && i < net.EMOJIS)) return false; emojis = [...emojis, i | 0]; step(); return true; },
    // Details this player filled in for the other one (sealed; the other phone shows them as "filled in by").
    fill(details) { fill = details; fillGen = Math.max(fillGen, read().fillGen[seat] ?? 0); step(); },
    // Argue it out: this phone's tally for try n (sim.js cleanTally), sent once.
    argue(n, v, tally) { if (argues[n] || !(n >= 0 && n < net.ARGUE_TRIES)) return false; argues = { ...argues, [n]: { v: v | 0, push: tally.push | 0, give: tally.give | 0 } }; step(); return true; },
    // A friends' club made for this pair: its code goes to the other phone sealed.
    club(code) { club = code; step(); },
    // This player left for another game (extra.js FOLLOW index), with a room code where that game has one.
    go(game, room = '') { if (!(game >= 0 && game < net.GO_GAMES)) return false; go = { game, room }; step(); return true; },
    // After a first pairing both players see the check pictures; Start sends this phone's profile, and the game begins
    // when both have.
    start() { ready = true; step(); },
    again() { return t?.again(); },
    retry() { if (code) (mode === 'pair' && pair ? openPair(pair) : invite(code)); },
    leave: () => leave(false),
    get state() { return state(); },
  };
}
