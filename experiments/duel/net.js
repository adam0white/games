// Thumb Duel by link: what one tick of a player's input looks like on the wire, and the few messages around a match.
// Pure, like sim.js: the page and bots.mjs use the same code. The lockstep itself is experiments/kit/lockstep.js.
//
// A tick's input { held, taps, px, py, heldFor, releases } becomes a short list of integers. Positions are whole
// thousandths of the board, times are whole milliseconds. Both phones apply the DECODED input, the sender included,
// so the rounding is the same on both and the duel stays identical tick for tick.
import { blank, step, DT, KINDS } from './sim.js';

export const VERSION = 5;         // 5 (2026-12-02): Quick Draw out of the deck by link. 4 (2026-12-02): no hockey hits or goals before the serve. 3 (2026-12-01): taps over TAP_CAP are dropped on both phones. 2 (2026-11-29): new duels, hockey and launch retuned, balance out of the deck. Raise when the rules, the codec or the messages change: two versions are not seated together
// The duels a match by link deals. Hockey is left out: it is decided by reacting to the puck within a few ticks, and a
// network delay takes that away. In bots.mjs a careful bot wins 98% of hockey duels against a clumsy one with 1 tick of
// delay, 53% with 6 (the smallest a link uses) and 45% with 14 (150 ms one way); every other duel keeps its order.
// An explicit list (2026-11-29), so a new duel joins a match by link only after bots.mjs section 8 shows it keeps its
// skill at 6 ticks of delay. Balance is retired from every default deck (it was the least clear duel; NOTES.md).
// Quick Draw is left out too (2026-12-02): a tap is judged on the tick it lands, a delay after the thumb, so a tap a
// little before the light lands after it and wins (link-bots.mjs). It can come back when each tap is judged against
// the light its own phone showed.
export const FRIEND_KINDS = ['tug', 'sumo', 'catch', 'memory', 'swipe', 'launch', 'pump', 'snap', 'potato'].filter(k => KINDS.includes(k));
export const MSG = { input: 1, hello: 2, go: 3, again: 4, bye: 5, ping: 6, pong: 7 };

const q = v => Math.max(-100000, Math.min(100000, Math.round(v * 1000)));
const ms = v => Math.max(0, Math.min(100000, Math.round(v * 1000)));
// [flags, px, py, heldFor, ...taps (x, y), ...releases (x0, y0, x, y, ms)]
// flags: 1 held · 2 a pointer (px, py follow) · 4 heldFor follows · taps × 8 · releases × 64
// At most PER_TICK taps and releases go in one tick, so the longest tick (about 100 characters) always fits in one
// lockstep frame: a tick too long for a frame could never be sent, and both phones would wait for it for ever. The page
// takes no more than these from its queues each tick and leaves the rest for the next one, so no tap is lost.
export const PER_TICK = { taps: 2, releases: 1 };
export function encode(inp) {
  const taps = (inp.taps ?? []).slice(0, PER_TICK.taps), rels = (inp.releases ?? []).slice(0, PER_TICK.releases);
  const pointer = inp.px !== null && inp.px !== undefined && inp.py !== null && inp.py !== undefined;
  const hf = inp.heldFor > 0 ? ms(inp.heldFor) : 0;
  const flags = (inp.held ? 1 : 0) | (pointer ? 2 : 0) | (hf > 0 ? 4 : 0) | (taps.length << 3) | (rels.length << 6);
  if (!flags) return [];
  const out = [flags];
  if (pointer) out.push(q(inp.px), q(inp.py));
  if (hf > 0) out.push(hf);
  for (const t of taps) out.push(q(t.x), q(t.y));
  // A keyboard launch release has only its time; its missing coordinates stay missing (NaN never reaches the sim).
  for (const r of rels) out.push(q(r.x0 ?? 0), q(r.y0 ?? 0), q(r.x ?? 0), q(r.y ?? 0), ms(r.seconds ?? 0));
  return out;
}
export function decode(a) {
  const inp = blank();
  if (!Array.isArray(a) || !a.length) return inp;
  const flags = a[0]; let i = 1;
  const next = () => (Number.isInteger(a[i]) ? a[i++] : (i++, 0));
  inp.held = !!(flags & 1);
  if (flags & 2) { inp.px = next() / 1000; inp.py = next() / 1000; }
  if (flags & 4) inp.heldFor = next() / 1000;
  for (let n = (flags >> 3) & 7; n > 0; n--) inp.taps.push({ x: next() / 1000, y: next() / 1000 });
  for (let n = (flags >> 6) & 7; n > 0; n--) inp.releases.push({ x0: next() / 1000, y0: next() / 1000, x: next() / 1000, y: next() / 1000, seconds: next() / 1000 });
  return inp;
}

// A 32-bit FNV-1a hash of the duel state, compared by both phones every 30 ticks (kit lockstep `check`).
export function stateHash(s) {
  const str = JSON.stringify([s.phase, s.kind, s.score, s.box.r, s.d]);
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// The input delay for a match, in ticks, from the round trip the host measured (ms). Each phone's input must reach the
// other within the delay or the duel stalls: one way is about half the round trip, plus up to one send interval (50 ms)
// and a margin for jitter. Both phones use the same delay, so neither thumb is faster than the other.
export const DELAY = { min: 6, max: 15, sendMs: 50, marginMs: 45 };
export function delayFor(rttMs) {
  if (!Number.isFinite(rttMs) || rttMs <= 0) return DELAY.min;
  const ticks = Math.ceil((rttMs / 2 + DELAY.sendMs + DELAY.marginMs) / (1000 / 60));
  return Math.max(DELAY.min, Math.min(DELAY.max, ticks));
}

// A tick's input with its taps and releases taken out: what fills the ticks skipped when a phone raises its delay
// (kit lockstep `fill`), so a thumb that was holding still holds there, and nothing is tapped twice.
export function hold(a) {
  const f = (Array.isArray(a) && Number.isInteger(a[0]) ? a[0] : 0) & 7;
  if (!f) return [];
  const out = [f]; let i = 1;
  if (f & 2) { out.push(a[1] ?? 0, a[2] ?? 0); i = 3; }
  if (f & 4) out.push(a[i] ?? 0);
  return out;
}
// How a phone's delay moves during a match (kit lockstep `adapt`): up 2 ticks at once after a stall, down 1 after
// 20 s without one, never below the delay the match started with or above DELAY.max.
export const adaptFor = delay => ({ up: 2, downAfter: 1200, min: delay, max: Math.max(delay, DELAY.max) });

// One phone's share of a frame: sample this phone's input once per tick, step every tick both inputs are there for, and
// compare state with the friend every 30 ticks. `m` is { ls, s, me, onTick }; `acc` is the time owed (s). Returns the
// time still owed and whether the duel is held up waiting for the friend. The page and bots.mjs both run this.
export const CHECK_EVERY = 30;
// The most taps a side may land by link (2026-12-01). Nothing checks a friend's phone, so a script could send PER_TICK
// taps every tick, 120 a second, and win tug in well under a second. Each side has a budget: it fills by `perSecond`
// a second up to `burst` taps, and a tap that finds it empty is dropped. Both phones apply the same decoded inputs in
// the same order, so both drop the same taps and the duel stays identical. 20 a second is above any thumb (bots tap
// at most 8.5 a second, brain.js THUMB) and the burst of 3 lets two thumbs land on one tick. Whole-number credit, in
// sixtieths of a tap, so no rounding differs between phones. A script at the cap still out-taps a person: this bounds
// the cheat; it does not remove it.
export const TAP_CAP = { perSecond: 20, burst: 3 };
const TICKS = Math.round(1 / DT);
export function capTaps(credit, side, inp) {
  credit[side] = Math.min(TAP_CAP.burst * TICKS, credit[side] + TAP_CAP.perSecond);
  let n = 0;
  while (n < inp.taps.length && credit[side] >= TICKS) { credit[side] -= TICKS; n++; }
  const dropped = inp.taps.length - n;
  inp.taps.length = n;
  return dropped;
}
// The sending side of the same budget: the page takes no more taps from its queue than the cap would let land, and
// leaves the rest queued for later ticks. Its budget refills once per sampled tick, as the stepping one does per
// stepped tick, and the ticks between (fill ticks after a stall) carry no taps, so a page's own taps are never dropped.
export function sendTaps(m, queue) {
  const credit = m.sendCredit ??= [TAP_CAP.burst * TICKS];
  credit[0] = Math.min(TAP_CAP.burst * TICKS, credit[0] + TAP_CAP.perSecond);
  const n = Math.min(PER_TICK.taps, queue.length, Math.floor(credit[0] / TICKS));
  credit[0] -= n * TICKS;
  return queue.splice(0, n);
}
// This phone's taps for one tick by link. A tap made while the count-in still shows is dropped here, as it is on one
// phone: sent, it would land a delay later, in play, and give a point away (2026-12-22). `phase` is what this phone shows.
export function tapsFor(m, queue, phase) {
  if (phase === 'intro') queue.length = 0;
  return sendTaps(m, queue);
}
// A thumb held while the count-in still shows is sent as not held, for the same reason: let go of before the go, it would
// still land in play and make the beetle miss. A thumb still down at the go counts from the first tick this phone shows in
// play, so it lands a delay after the go, as every press by link does (2026-12-22).
export const heldFrom = (held, phase) => held && phase !== 'intro';
// Beetle sumo reads only `held`: a press let go of before any tick saw it still counts as held for the tick that takes its
// tap, so it shoves. A key for one of Memory's circles (`pad`) is not a thumb on the glass.
export const tapHolds = (kind, taps) => kind === 'sumo' && taps.some(t => !t.pad);
export function drive(m, acc, sample) {
  while (acc >= DT && !m.s.over) {
    if (m.ls.canSample()) m.ls.push(encode(sample()));
    const pair = m.ls.ready();
    if (!pair) return { acc: Math.min(acc, DT) - (m.ls.takeOwed?.() ?? 0) * DT, stalled: true }; // adapt: fall back too
    const mine = decode(pair.mine), theirs = decode(pair.theirs), both = m.me === 0 ? [mine, theirs] : [theirs, mine];
    m.credit ??= [TAP_CAP.burst * TICKS, TAP_CAP.burst * TICKS];
    for (const side of [0, 1]) m.dropped = (m.dropped ?? 0) + capTaps(m.credit, side, both[side]);
    step(m.s, both);
    m.ls.advance();
    if (m.ls.tick % CHECK_EVERY === 0) m.ls.check(m.ls.tick, stateHash(m.s));
    m.onTick?.(mine, theirs);
    acc -= DT;
  }
  return { acc, stalled: false };
}
