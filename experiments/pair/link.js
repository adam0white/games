// Know Each Other on two phones: the page's line to the table (kit/room.js) and the pairing. main.js draws; this file
// keeps the move list, works out the pair key, sends whatever this phone owes (net.js nextMove) and tells main.js what
// changed. Nothing here is shown to the player directly.
//
//   const d = duo({ onChange(state) {}, me: () => ({ name, colour, details, salt }), store: { keys, saveKeys, pairs, savePair } });
//   d.make() · d.join(code) · d.openPair(pair) · d.answer(round, selfIndex, guessIndex) · d.again() · d.profile() · d.leave()
//   d.vote('stop' | 'more' | 'finish', value) · d.nudge() · d.emoji(index) · d.fill(details) · d.argue(n, v, tally) · d.club(code) · d.go(game, room)
//   d.status(index) (net.js STATES: what this player is doing) · d.argIn(n) · d.argOut(n) · d.argPush(n, count)
//   onPoke(kind, index): the OTHER phone just sent a nudge, an emoji, an argue tally, "I'm in" for an argue ('argueAsk')
//   or "never mind" ('argueCancel'); 'argueStart': both are in (told to BOTH phones as the same move arrives, so both
//   count down together); 'lock': the other player locked an answer. Live moves only, never a replay.
//   state: { status, code, seat, pairing, key, pair, game: { code, game, seed }, view, seats, mine }
import { table, newCode, cleanCode } from '../kit/room.js';
import * as net from './net.js';

const subtle = () => globalThis.crypto?.subtle;
export const WIRE = 3; // net.js: wire 3 since round 6. The table tells a page on another version to reload (status 'version').
// The table closes a socket that sends more than 20 writing frames in 10 s (workers/lab-ai table.mjs). Answers, opens
// and votes always go; the small talk (what I am doing, my push count) goes only while this phone has sent fewer than
// CHAT_ROOM frames in the last 10 s, and at most one every CHAT_GAP ms.
const WINDOW_MS = 10000, CHAT_ROOM = 12, CHAT_GAP = 700;
const GIVE_UP_MS = 12000; // kit/room.js retries forever; after this long with no table, the page offers one-phone play

export function duo({ onChange = () => {}, onPoke = () => {}, me, store, timers = globalThis }) {
  let t = null, code = '', mode = '', key = null, pair = null, seat = null, game = 0, seed = 0, log = [], seats = [null, null];
  let status = 'off', priv = null, pub = null, picks = {}, gen = 1, deriving = false, giveUp = null, ready = false;
  let votes = { stop: 0, more: 0, finish: 0 }, nudges = 0, emojis = [], fill = null, fillFor = '', fillGen = 0, argues = {}, club = null, go = null, doing = null, arg = null;
  let sentAt = [], lastChat = 0, chatTimer = null;
  // session: raised at each table opened. A key exchange that awaits WebCrypto writes nothing once the phone has moved to
  // another table (review 2026-12-07: it could save the old pair under the new code and delete the new table's half).
  let session = 0;
  const fresh = () => { picks = {}; gen = 1; votes = { stop: 0, more: 0, finish: 0 }; nudges = 0; emojis = []; fillGen = 0; argues = {}; club = null; go = null; arg = null; };
  // After a reload the list holds what this phone already sent: carry on from there.
  const adopt = () => { if (seat === null || !key) return; const v = read(); votes = { ...v.votes[seat] }; nudges = Math.max(nudges, v.nudges[seat]); if (emojis.length < v.emojis[seat]) emojis = Array(v.emojis[seat]).fill(0); fillGen = Math.max(fillGen, v.fillGen[seat]); for (const [n, a] of Object.entries(v.argues)) if (a[seat]) argues[n] ??= a[seat]; club ??= v.club[seat]; };
  const ctx = () => ({ code, game, seed });
  const state = () => ({ status, code, seat, mode, key, pair, ready, game: ctx(), view: read(), seats, mine: picks });
  const read = () => net.readLog(log, ctx(), key);
  const changed = () => onChange(state());
  const bothSeated = () => seats[0] && seats[1];

  // Pairing: this phone's half of the key exchange, kept per table code so a reload can finish the exchange.
  async function half() {
    const mine = session, c = code, kept = store.keys().keys[c];
    let kp = null;
    if (kept) try { const p = await subtle().importKey('jwk', kept.jwk, { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']); const j = { ...kept.jwk }; delete j.d; j.key_ops = []; const q = await subtle().importKey('jwk', j, { name: 'ECDH', namedCurve: 'P-256' }, true, []); kp = { privateKey: p, publicKey: q }; } catch { kp = null; }
    if (!kp) {
      kp = await subtle().generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
      const jwk = await subtle().exportKey('jwk', kp.privateKey);
      if (mine !== session) return;
      store.saveKeys(c, jwk);
    }
    const raw = new Uint8Array(await subtle().exportKey('raw', kp.publicKey)).slice(1);
    if (mine !== session) return;
    priv = kp.privateKey; pub = raw;
  }
  async function derive(view) {
    if (deriving || key) return; deriving = true;
    const mine = session, c = code;
    try {
      const theirs = await subtle().importKey('raw', Uint8Array.of(4, ...view.pubs[1 - seat]), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
      const shared = new Uint8Array(await subtle().deriveBits({ name: 'ECDH', public: theirs }, priv, 256));
      if (mine !== session) return;
      key = net.pairKey(shared, view.pubs[0], view.pubs[1]);
      pair = store.savePair({ id: net.pairId(key), key: net.toHex(key), code: c, at: Date.now() });
      store.saveKeys(c, null);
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
      const mine = { seat, key, salt: store.salt(), t: ctx(), pub, profile: key && ready && net.toWire(me()), past: key && ready && store.past ? store.past(net.pairId(key)) : null, state: doing, arg, gen, picks, votes, nudges, emojis, fill: fill && key && fillFor === net.toHex(key) && { gen: fillGen, details: fill }, argues, club, go };
      const now = Date.now(), isChat = x => !!x && (x[0] === net.STATE || (x[0] === net.ARG && x[2] === net.ARG_PUSH));
      sentAt = sentAt.filter(at => now - at < WINDOW_MS);
      let m = net.nextMove(view, mine);
      if (isChat(m) && (sentAt.length >= CHAT_ROOM || now - lastChat < CHAT_GAP)) {
        // Not now: send what matters instead (if anything), and come back for the small talk.
        m = net.nextMove(view, { ...mine, state: null, arg: arg && { ...arg, push: 0 } });
        if (isChat(m)) m = null;
        timers.clearTimeout(chatTimer); chatTimer = timers.setTimeout(() => { if (t) step(); }, CHAT_GAP);
      }
      if (m) { sentAt.push(now); if (isChat(m)) lastChat = now; t.move(m); }
    }
    changed();
  }

  function open(c) {
    leave(true); session++;
    code = c; log = []; seats = [null, null]; fresh();
    status = 'connecting';
    t = table({
      game: 'pair', version: WIRE, name: () => '', // the server sees "Friend": the names go inside the sealed profile
      onState(s) { if (s.game !== game || s.seed !== seed) fresh(); seat = s.seat; game = s.game; seed = s.seed; log = s.log.slice(); seats = s.seats; adopt(); step(); },
      onMove(s, ints) {
        const was = ints[0] === net.ARG ? read().args[ints[1]]?.start ?? null : null;
        log.push([s, ...ints]);
        step();
        if (ints[0] === net.ARG) {
          const a = read().args[ints[1]];
          if (a && a.start !== null && was === null) onPoke('argueStart', ints[1]);
          else if (s !== seat && ints[2] === net.ARG_OPEN && a?.open[s] && a.start === null) onPoke('argueAsk', ints[1]);
          else if (s !== seat && ints[2] === net.ARG_CANCEL && a?.cancelled) onPoke('argueCancel', ints[1]);
        } else if (s !== seat && [net.NUDGE, net.EMOJI, net.ARGUE, net.LOCK].includes(ints[0])) onPoke({ [net.NUDGE]: 'nudge', [net.EMOJI]: 'emoji', [net.ARGUE]: 'argue', [net.LOCK]: 'lock' }[ints[0]], ints[1]);
      },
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
    timers.clearTimeout(giveUp); timers.clearTimeout(chatTimer);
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
    // The details belong to this pair's key (review 2026-12-07): after a switch to another pairing they are never sent there.
    fill(details) { if (!key) return; fill = details; fillFor = net.toHex(key); fillGen = Math.max(fillGen, read().fillGen[seat] ?? 0); step(); },
    // Argue it out: this phone's tally for try n (sim.js cleanTally), sent once.
    argue(n, v, tally) { if (argues[n] || !(n >= 0 && n < net.ARGUE_TRIES)) return false; argues = { ...argues, [n]: { v: v | 0, push: tally.push | 0, give: tally.give | 0 } }; step(); return true; },
    // What this player is doing now (an index into net.js STATES), for the other phone's status strip.
    status(i) { if (doing === i) return; doing = i; step(); },
    // Argue it out in step: "I'm in" for try n, "never mind", and my push count so far while it runs.
    argIn(n) { arg = { n, cancel: false, push: 0 }; step(); },
    argOut(n) { if (arg?.n === n) { arg = { n, cancel: true, push: 0 }; step(); } },
    argPush(n, count) { if (arg?.n === n && !arg.cancel && count > arg.push) { arg = { ...arg, push: count | 0 }; step(); } },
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
