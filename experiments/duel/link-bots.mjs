// Claims for playing a friend by link, run by bots.mjs (section 8, or alone with `node bots.mjs --friend`).
// Two phones are two sims fed each other's inputs through channel.mjs: a pretend network with delay, jitter, frames
// that overtake each other, dropped frames that are sent again, and cuts with a reconnect. They must stay identical
// tick for tick. --mutate=late files the friend's inputs one tick early on one phone (the wrong tick): the identity
// claims must then fail.
import { createMatch, step, KINDS, DT, LAUNCH } from './sim.js';
import { makeBot, STRENGTHS } from './brain.js';
import { encode, decode, delayFor, FRIEND_KINDS, DELAY, PER_TICK, TAP_CAP, sendTaps, tapsFor, heldFrom, tapHolds, drive, stateHash } from './net.js';
import { friendLink } from './friend.js';
import { blank } from './sim.js';
import { linkMatch, replay, mulberry } from './channel.mjs';
import { lockstep } from '../kit/lockstep.js';

const fnv = (h, str) => { for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const pct = (a, n) => `${Math.round(100 * a / n)}%`;
const median = a => { const b = [...a].sort((x, y) => x - y); return b.length ? b[b.length >> 1] : NaN; };

export function linkClaims({ claim, quick = false, late = false }) {
  const skew = late ? -1 : 0;
  if (late) console.log('MUTATION (late): one phone files the friend\'s inputs at the wrong tick\n');

  // 8a. With the friend mode not chosen, the rules are exactly as recorded. The hash is of every tick of bot matches
  // (seeds 1-40, the full deck and each duel alone, medium v hard). Baselines: main 295d12a3 gave 3675900658 over
  // 1364242 ticks; the 2026-11-29 change (three new duels, a bigger hockey puck, five launch shots, the decider flag)
  // gave 3277862346 over 1771824, the fair hockey contact (both paddles resolved together) 89572490 over 1773384, and a still seed before
  // the hockey serve (2026-12-02) 892847938 over 1755145, and the Hot Seed bot taking one try per pass it sees (2026-12-02,
  // a bot change only) 3512728204 over 1768401.
  // The seven duels that change did not touch (tug, draw, sumo, catch, memory, balance,
  // swipe) still step exactly as on main 1281167c: 1264999271 over 941108 ticks, alone.
  {
    const SAME = ['tug', 'draw', 'sumo', 'catch', 'memory', 'balance', 'swipe'];
    let h = 0x811c9dc5, ticks = 0, h7 = 0x811c9dc5, t7 = 0;
    for (let seed = 1; seed <= 40; seed++) for (const only of [null, ...KINDS]) {
      const s = createMatch({ seed, only }), a = makeBot('medium', seed), b = makeBot('hard', seed + 7), old = SAME.includes(only);
      while (!s.over && s.t < 400) {
        step(s, [a.act(s, 0), b.act(s, 1)]); s.events.length = 0; ticks++; if (old) t7++;
        if (s.d) { const j = JSON.stringify([s.d, s.score]); h = fnv(h, j); if (old) h7 = fnv(h7, j); }
      }
      const j = JSON.stringify(s.duels); h = fnv(h, j); if (old) h7 = fnv(h7, j);
    }
    claim(h === 3512728204 && ticks === 1768401, `parity: one-phone and bot play step exactly as recorded (hash ${h} over ${ticks} ticks; recorded 3512728204 over 1768401)`);
    claim(h7 === 1264999271 && t7 === 941108, `parity: the seven unchanged duels step exactly as on main (hash ${h7} over ${t7} ticks; main 1264999271 over 941108)`);
  }

  // 8b. The wire: a tick's input survives the codec, and decoding is a fixed point (what both phones apply is the same).
  {
    let n = 0, bad = 0, longest = 0, outOfRange = 0;
    for (let seed = 1; seed <= (quick ? 6 : 20); seed++) for (const only of KINDS) {
      const s = createMatch({ seed, only, intro: 0.2 }), bots = [makeBot('careful', seed), makeBot('clumsy', seed + 1)];
      while (!s.over && s.t < 60) {
        const inp = [bots[0].act(s, 0), bots[1].act(s, 1)];
        for (const x of inp) {
          const e = encode(x), d = decode(e); n++; longest = Math.max(longest, e.length);
          if (e.some(v => !Number.isInteger(v) || v < -2147483648 || v > 4294967295)) outOfRange++;
          const close = d.held === !!x.held && d.taps.length === Math.min(PER_TICK.taps, x.taps.length) && d.releases.length === Math.min(PER_TICK.releases, x.releases.length)
            && (x.px === null ? d.px === null : Math.abs(d.px - x.px) <= 0.0005 + 1e-12 && Math.abs(d.py - x.py) <= 0.0005 + 1e-12);
          if (!close || JSON.stringify(encode(d)) !== JSON.stringify(e)) bad++;
        }
        step(s, inp); s.events.length = 0;
      }
    }
    // The longest input a tick can carry (every field at its extreme, more taps and releases than fit) still goes out in
    // one frame, late in a long match with a full-size state check in the header: else both phones would wait for ever.
    const far = -100, worst = encode({ held: true, px: far, py: far, heldFor: 100, taps: Array(9).fill({ x: far, y: far }), releases: Array(9).fill({ x0: far, y0: far, x: far, y: far, seconds: 100 }) });
    const ls = lockstep({ id: 9999, delay: 15 });
    for (let t = 0; t < 99999; t++) { ls.push([]); ls.receive([9999, t + 15, -1, 0, t + 15, 1, 0]); ls.advance(); } // 28 minutes of play
    ls.check(99990, 4294967295); ls.push(worst); const f = ls.frame(0);
    claim(f && f[5] === 1 && JSON.stringify({ t: 'r', d: [1, ...f] }).length <= 200, `the longest tick (${worst.length} integers, ${JSON.stringify(worst).length} characters) fits one frame of ${JSON.stringify({ t: 'r', d: [1, ...(f ?? [])] }).length} bytes (the relay takes 200)`);
    claim(bad === 0 && outOfRange === 0, `codec: ${n} bot inputs survive encode/decode within half a thousandth, and decode is a fixed point (${bad} bad); longest ${longest} integers`);
  }

  // 8c. Two phones over a bad network finish every match identically, tick for tick, and a replay of the inputs one
  // phone applied gives the same match. Each match draws its network at random.
  {
    const N = quick ? 40 : 160, rnd = mulberry(2026);
    let same = 0, over = 0, replayed = 0, quiet = 0, dropped = 0, maxChars = 0, maxInts = 0, perSecond = 0, ticks = 0, cuts = 0, lost = 0, sent = 0;
    for (let i = 0; i < N; i++) {
      const latency = Math.round(10 + rnd() * 390), jitter = Math.round(rnd() * Math.min(150, latency)), drop = rnd() < 0.5 ? 0 : rnd() * 0.15;
      const cut = rnd() < 0.35 ? (() => { const a = 3000 + Math.round(rnd() * 20000); return [a, a + 500 + Math.round(rnd() * 3000)]; })() : null;
      const bots = [STRENGTHS[Math.floor(rnd() * 3)], ['clumsy', 'careful', 'medium'][Math.floor(rnd() * 3)]];
      const hz = rnd() < 0.3 ? [60, 30 + Math.round(rnd() * 90)] : [60, 60];
      const opts = { seed: 1000 + i, kinds: FRIEND_KINDS, delay: delayFor(2 * latency), latency, jitter, drop, cut, bots, hz, skew, net: i };
      const r = linkMatch(opts);
      dropped += r.phones[0].dropped + r.phones[1].dropped;
      if (r.same) same++; if (r.over) over++; if (r.mismatch.every(m => m === null)) quiet++;
      const rp = replay(opts, r.phones[0].pairs);
      if (rp.hashes.length === r.phones[0].hashes.length && rp.hashes.every((h, j) => h === r.phones[0].hashes[j]) && JSON.stringify(rp.s.duels) === JSON.stringify(r.phones[1].s.duels)) replayed++;
      maxChars = Math.max(maxChars, r.maxChars); maxInts = Math.max(maxInts, r.maxInts); perSecond = Math.max(perSecond, r.perSecond); ticks += r.ticks[0]; if (cut) cuts++; lost += r.lost; sent += r.sent;
    }
    claim(same === N && over === N, `lockstep: ${same}/${N} matches identical on both phones to the last tick (${over} finished; ${ticks} ticks; one-way 10-400 ms, jitter to 150 ms, up to 15% of frames lost (${lost}/${sent}), ${cuts} cuts with a reconnect, one phone at 30-120 fps in some)`);
    claim(dropped === 0, `thumb-rate bots lose no tap to the tap cap (${TAP_CAP.perSecond} a second): ${dropped} dropped over ${N} matches`);
    claim(replayed === N, `replay: in ${replayed}/${N} matches the inputs one phone applied, replayed with no network, give the same match`);
    claim(quiet === N, `checks: the phones' state checks every 30 ticks and at the end agree in ${quiet}/${N} matches`);
    claim(maxChars <= 200 && maxInts <= 64 && perSecond <= 30, `frames: the longest is ${maxChars} bytes and ${maxInts} integers (the relay takes 200 and 64) and a phone sends at most ${perSecond} a second (the relay takes 30)`);
  }

  // 8c2. A script that sends PER_TICK taps every tick (what a phone could send, 120 a second) lands no more than the tap
  // cap on either phone, and both phones still agree. Before the cap (2026-12-01) it landed all of them.
  {
    const script = { act: () => ({ ...blank(), taps: Array.from({ length: PER_TICK.taps }, () => ({ x: 0.5, y: 0.5 })) }) };
    const r = linkMatch({ seed: 11, only: 'tug', intro: 0.2, kinds: FRIEND_KINDS, delay: 6, latency: 40, bots: [script, 'careful'] });
    let most = 0;
    for (const p of r.phones) {
      const at = []; p.pairs.forEach((pair, t) => { for (let k = 0; k < pair[0].taps.length; k++) at.push(t); });
      for (let i = 0, j = 0; i < at.length; i++) { while (at[i] - at[j] >= 60) j++; most = Math.max(most, i - j + 1); }
    }
    const won = r.phones[0].s.duels[0];
    claim(r.same && most <= TAP_CAP.perSecond + TAP_CAP.burst, `a script tapping ${PER_TICK.taps} a tick lands at most ${most} taps in any second on either phone (cap ${TAP_CAP.perSecond} a second, burst ${TAP_CAP.burst}); both phones agree`);
    console.log(`     (at the cap the script still wins tug against the careful bot: winner ${won?.winner === 0 ? "the script" : "the bot"}, first duel won in ${won?.t} s)`);
  }

  // 8c3. A person mashing with two thumbs faster than the cap (30 taps a second, queued as the page queues them) loses
  // none: the page sends no more than the cap lets land and keeps the rest for later ticks (net.js sendTaps).
  {
    const masher = () => { const m = {}, queue = []; let t = 0; return { m, act: () => { t++; if (t % 2 === 0) queue.push({ x: 0.5, y: 0.5 }); return { ...blank(), taps: sendTaps(m, queue) }; } }; };
    const a = masher(), b = masher();
    const r = linkMatch({ seed: 12, only: 'tug', intro: 0.2, kinds: FRIEND_KINDS, delay: 6, latency: 60, jitter: 30, bots: [a, b] });
    const landed = r.phones[0].pairs.reduce((n, [x]) => n + x.taps.length, 0);
    claim(r.same && r.phones[0].dropped + r.phones[1].dropped === 0 && landed > 0, `a page that queues 30 taps a second sends them at the cap and loses none (${landed} landed for one side, ${r.phones[0].dropped + r.phones[1].dropped} dropped)`);
  }

  // 8d. The detector: a phone that files the friend's inputs one tick early comes apart, and both phones notice.
  {
    const r = linkMatch({ seed: 7, kinds: FRIEND_KINDS, delay: 6, latency: 40, skew: -1 });
    claim(!r.same && r.mismatch.every(m => m !== null), `a wrong-tick input is caught: the phones differ from tick ${r.firstDiff} and both checks flag it (ticks ${r.mismatch.join(', ')})`);
  }

  // 8e. How it feels. Felt delay: from a thumb's input to the tick that applies it. Speed: ticks stepped per second of
  // play over 60 (1 = full speed; less means the duel stalls waiting for the friend). One-way phone-to-phone time L,
  // the host's delay from its measured round trip (2L).
  {
    console.log('\nBy link: felt input delay and game speed (medium v medium, 20 matches per row, one duel kind)');
    console.log('kind    one-way  jitter  delay        felt median / p90   speed  stalls a match (median / p90)');
    const rows = {};
    for (const only of ['tug', 'hockey']) for (const L of [20, 75, 150, 400]) {
      const D = delayFor(2 * L), felt = [], p90 = [], speed = [], stalls = [];
      for (let seed = 1; seed <= (quick ? 6 : 20); seed++) {
        const r = linkMatch({ seed, only, intro: 0.5, delay: D, latency: L, jitter: L * 0.2 });
        for (const p of r.phones) { if (p.playMs) speed.push(p.playTicks / (p.playMs / 1000) / 60); }
        if (r.felt[0]) { felt.push(r.felt[0].med); p90.push(r.felt[0].p90); }
        stalls.push(Math.max(...r.stalls));
      }
      const st = [...stalls].sort((x, y) => x - y);
      rows[`${only}${L}`] = { felt: median(felt), speed: median(speed) };
      console.log(`${only.padEnd(7)} ${String(L).padStart(4)} ms  ${String(L * 0.2).padStart(4)} ms  ${String(D).padStart(2)} ticks (${Math.round(D * 1000 / 60)} ms)  ${String(median(felt)).padStart(4)} / ${String(median(p90)).padStart(4)} ms   ${median(speed).toFixed(2)}   ${median(st)} / ${st[Math.floor(st.length * 0.9)]}`);
    }
    claim(rows.tug20.felt <= 130 && rows.tug75.felt <= 200, `felt delay on a good line: ${rows.tug20.felt} ms at 20 ms one-way, ${rows.tug75.felt} ms at 75 ms (the floor is 6 ticks, 100 ms)`);
    claim(rows.tug150.felt <= 270 && rows.hockey150.felt <= 270, `at 150 ms one-way the thumb feels under 270 ms (tug ${rows.tug150.felt}, hockey ${rows.hockey150.felt})`);
    claim(rows.tug150.speed >= 0.95 && rows.hockey150.speed >= 0.95, `at 150 ms one-way the duel runs at full speed (tug ${rows.tug150.speed.toFixed(2)}, hockey ${rows.hockey150.speed.toFixed(2)}); the thumb feels ${rows.tug150.felt} ms`);
    console.log(`     at 400 ms one-way the delay is capped at ${DELAY.max} ticks, so the duel runs at about ${rows.tug400.speed.toFixed(2)} speed (stalls while it waits) and the thumb feels ${rows.tug400.felt} ms`);
  }

  // 8g. Stalls on an ordinary line: 40-70 ms one way with up to 30 ms of jitter. The host measures the round trip from 4
  // noisy pings, as the page does, and starts its delay from it; each phone then moves its own delay (net.js adaptFor).
  // Counted on the phone that stalls more, per match. Also: a host that starts a whole one-way trip early (the page before
  // this change waited nothing) still settles, because each stall raises the delay and falls back.
  {
    const N = quick ? 12 : 40, rnd = mulberry(4070), worst = [], early = [], felt = [];
    for (let i = 0; i < N; i++) {
      const L = 40 + Math.round(rnd() * 30), J = 30;
      const rtt = [0, 1, 2, 3].map(() => 2 * L + rnd() * J + rnd() * J).sort((a, b) => a - b)[2], D = delayFor(rtt);
      const base = { seed: 3000 + i, kinds: FRIEND_KINDS, delay: D, latency: L, jitter: J, net: i, skew };
      const r = linkMatch({ ...base, hold: rtt / 2 }); worst.push(Math.max(...r.stalls)); felt.push(Math.max(r.felt[0]?.med ?? 0, r.felt[1]?.med ?? 0));
      const e = linkMatch({ ...base, hold: 0 }); early.push(Math.max(...e.stalls));
    }
    const p = a => { const b = [...a].sort((x, y) => x - y); return [b[b.length >> 1], b[Math.floor(b.length * 0.9)], b.at(-1)]; };
    const [m, p9, mx] = p(worst), [em, ep9] = p(early);
    claim(m === 0 && p9 <= 2, `stalls at 40-70 ms one way, 30 ms jitter: median ${m}, p90 ${p9}, most ${mx} a match over ${N} matches; felt delay median ${median(felt)} ms (a host that starts early: median ${em}, p90 ${ep9})`);
  }

  // 8f. Hockey is left out of the friend deck: a delay takes the skill out of it. A careful player's share of duels
  // against a clumsy one, from either seat, with no network and a delay of 1 tick vs 6 (the smallest a link uses);
  // hockey also at 14 (the delay for 150 ms one way).
  {
    const N = quick ? 6 : 15, share = {};
    for (const only of KINDS) for (const D of only === 'hockey' ? [1, 6, 14] : [1, 6]) {
      let cw = 0, n = 0;
      for (let seed = 1; seed <= N; seed++) for (const flip of [0, 1]) {
        const r = linkMatch({ seed, only, intro: 0.5, delay: D, adapt: false, latency: 0, sendMs: 1, bots: flip ? ['clumsy', 'careful'] : ['careful', 'clumsy'] });
        for (const d of r.phones[0].s.duels) { n++; if (d.winner === (flip ? 1 : 0)) cw++; }
      }
      share[`${only}${D}`] = cw / n;
    }
    console.log(`     careful's share of duels v clumsy, 1 tick → 6 ticks of delay: ${KINDS.map(k => `${k} ${pct(share[k + 1], 1)}→${pct(share[k + 6], 1)}`).join(', ')}`);
    claim(share.hockey1 >= 0.85 && share.hockey6 <= 0.65 && share.hockey14 <= 0.65 && !FRIEND_KINDS.includes('hockey'), `hockey loses its skill to a delay (careful wins ${pct(share.hockey1, 1)} at 1 tick, ${pct(share.hockey6, 1)} at 6, ${pct(share.hockey14, 1)} at 14), so the friend deck leaves it out`);
    const kept = FRIEND_KINDS.filter(k => share[k + 6] >= share[k + 1] - 0.15);
    claim(kept.length === FRIEND_KINDS.length, `every duel in the friend deck keeps its skill at 6 ticks of delay (within 15 points): ${kept.length}/${FRIEND_KINDS.length}`);
  }

  // 8h. Quick Draw is left out of the friend deck too (2026-12-02): a tap lands a delay after the thumb, so a tap a little
  // before the light lands after it. Seed 2, the bottom seat taps once a flash when the wait shows under 55 ms, the top
  // seat never taps: on one phone the bottom loses every flash; by link (6 ticks, no network) it wins them.
  {
    const idle = { act: () => blank() };
    const early = () => { let n = -1; return { act(s) { const inp = blank(), d = s.d;
      if (s.phase === 'play' && s.kind === 'draw' && d.st === 'wait' && d.timer < 0.055 && n !== d.flashes) { n = d.flashes; inp.taps.push({ x: 0.5, y: 0.5 }); }
      return inp; } }; };
    const one = createMatch({ seed: 2, only: 'draw', intro: 0.1 }), a = early();
    while (!one.over && !one.duels.length) { step(one, [a.act(one, 0), idle.act()]); one.events.length = 0; }
    const linked = linkMatch({ seed: 2, only: 'draw', intro: 0.1, delay: 6, latency: 0, adapt: false, sendMs: 1, bots: [early(), idle] }).phones[0].s.duels[0];
    claim(one.duels[0]?.winner === 1 && linked?.winner === 0 && !FRIEND_KINDS.includes('draw'), `a tap 55 ms before the light loses Quick Draw on one phone (winner ${one.duels[0]?.winner}) and wins it by link (winner ${linked?.winner}), so the friend deck leaves it out`);
  }

  // 8i. Seed Launch by link (2026-12-02): a player who lets go when their own meter reaches the mark scores about full
  // marks at any delay. The release is scored on the thumb's own clock, so the page draws its own meter from that clock
  // (main.js heldNow); the duel's shared charge runs a delay behind it. Bottom seat only, the top seat idle, 6 and 15 ticks.
  {
    const idle = { act: () => blank() };
    const launcher = (own, out) => { let held = 0, shot = -1; return { act(s, side) {
      const inp = blank(), d = s.d;
      if (s.phase !== 'play' || s.kind !== 'launch' || s.duels.length) return inp;
      out.score = d.scores[side]; out.shots = d.shots[side];
      if (d.shots[side] >= LAUNCH.shots || d.shots[side] === shot) return inp; // wait for the next mark
      held += DT;
      if ((own ? held : d.charge[side]) >= d.targets[d.shots[side]]) { inp.releases.push({ seconds: held }); shot = d.shots[side]; held = 0; return inp; }
      return { ...inp, held: true, heldFor: held };
    } }; };
    const per = {};
    for (const own of [false, true]) for (const D of [6, 15]) {
      const out = {};
      linkMatch({ seed: 2, only: 'launch', intro: 0.1, delay: D, latency: 0, adapt: false, sendMs: 1, bots: [launcher(own, out), idle], limit: 40_000 });
      per[`${own ? 'own' : 'shared'}${D}`] = out.shots ? out.score / out.shots : 0;
    }
    const f = v => Math.round(v);
    claim(per.own6 >= 95 && per.own15 >= 95 && per.shared15 < 90, `Seed Launch by link: letting go at the mark on this phone's own meter scores ${f(per.own6)} a shot at 6 ticks and ${f(per.own15)} at 15 (on the duel's shared meter, a delay behind: ${f(per.shared6)} and ${f(per.shared15)})`);
  }

  // 8j. A tap during the count-in (2026-12-22). The bottom seat taps once, 4 ticks before the go, as the page queues it
  // (net.js tapsFor); the top seat is idle. On one phone it does nothing; by link it used to land in play, a delay later.
  {
    const idle = { act: () => blank() }, N = quick ? 10 : 40;
    const early = drop => { const m = {}, queue = []; let done = false; return { act(s) {
      if (!done && s.phase === 'intro' && s.timer <= 4.5 * DT) { done = true; queue.push({ x: 0.5, y: 0.5 }); }
      return { ...blank(), taps: drop ? tapsFor(m, queue, s.phase) : sendTaps(m, queue) }; } }; };
    const landed = (drop, D) => { let n = 0; for (const only of FRIEND_KINDS) for (let seed = 1; seed <= N; seed++) {
      const r = linkMatch({ seed, only, intro: 0.3, delay: D, latency: 0, adapt: false, sendMs: 1, bots: [early(drop), idle], limit: 1200 });
      n += r.phones[0].pairs.reduce((k, [x]) => k + x.taps.length, 0);
    } return n; };
    const all = FRIEND_KINDS.length * N, before = landed(false, 6), after = [6, 10, 15].map(D => landed(true, D));
    claim(before === all && after.every(n => n === 0), `a tap 4 ticks before the go never reaches a duel by link (${after.join(', ')} of ${all} at 6, 10 and 15 ticks of delay; sent without the rule, ${before})`);
  }

  // 8j2. A thumb held in the count-in of Beetle sumo, the duel that reads `held`. Down 6 ticks before the go and up 3 ticks
  // later: nothing, as on one phone (held in the count-in it used to land in play and miss). Still down at the go: one press.
  {
    const idle = { act: () => blank() }, down = 6;
    const thumb = (ticks, rule) => { let n = 0; return { act(s) {
      const on = (s.phase !== 'intro' || s.timer <= (down + 0.5) * DT) && n < ticks; if (on) n++;
      return { ...blank(), held: rule ? heldFrom(on, s.phase) : on }; } }; };
    const whiffs = (ticks, rule, D) => linkMatch({ seed: 5, only: 'sumo', intro: 0.5, delay: D, latency: 0, adapt: false, sendMs: 1, bots: [thumb(ticks, rule), idle], limit: 2500 }).phones[0].s.d.whiffs.join('-');
    const all = (ticks, rule) => [6, 10, 15].map(D => whiffs(ticks, rule, D)), is = (a, v) => a.every(x => x === v);
    const before = all(3, false), after = all(3, true), through = all(40, true);
    claim(is(before, '1-0') && is(after, '0-0') && is(through, '1-0'), `Beetle sumo by link: a thumb lifted before the go does nothing (misses ${after.join(', ')} at 6, 10 and 15 ticks of delay; sent without the rule, ${before.join(', ')}); one still down at the go presses once (${through.join(', ')})`);
  }

  // 8k. Three presses in one tick (a stall, or fast keys on Memory) all arrive, in order, over the next ticks; and a press
  // let go of before a tick saw it still shoves in Beetle sumo, which a circle's key does not.
  {
    const m = {}, queue = [0, 1, 2].map(n => ({ x: n / 10, y: 0.5, pad: true })), got = [];
    for (let t = 0; t < 4; t++) got.push(...decode(encode({ ...blank(), taps: tapsFor(m, queue, 'play') })).taps.map(a => a.x));
    claim(JSON.stringify(got) === '[0,0.1,0.2]', `three presses made in one tick all reach both phones, in order (${got.join(', ')})`);
    const shoves = tap => { const s = createMatch({ seed: 3, only: 'sumo', intro: 0.05 }); while (s.phase === 'intro') step(s, [blank(), blank()]); s.events.length = 0;
      const inp = { ...blank(), taps: [tap] }; inp.held = tapHolds(s.kind, inp.taps); step(s, [decode(encode(inp)), blank()]); return s.events.filter(e => e.side === 0 && (e.e === 'shove' || e.e === 'whiff')).length; };
    claim(shoves({ x: 0.5, y: 0.5 }) === 1 && shoves({ x: 0.5, y: 0.5, pad: true }) === 0 && !tapHolds('launch', [{ x: 0.5, y: 0.5 }]), 'Beetle sumo: a press shorter than a tick shoves once; a circle\'s key does not; no other duel turns a tap into a hold');
  }

  // 8l and 8m run friend.js itself, on a relay in memory with a clock of its own (30 ms each way, the frames in order).
  const room = () => {
    let now = 0; const wire = [], seats = [], pages = [];
    const at = (ms, fn) => wire.push({ at: now + ms, fn });
    const page = (role, { slow = 0, ...on } = {}) => { // slow: ms added to each frame this page sends
      let h = null; const seat = { hooks: null, here: true };
      const others = () => seats.filter(s => s !== seat && s.here);
      const link = friendLink({ role, now: () => now, newSeed: () => 77, intro: 0.1, only: 'tug', ...on, relay: hooks => { h = seat.hooks = hooks; return {
        open() {}, leave() { p.close(); }, code: 'ABCD', send(q) { const text = JSON.stringify(q); for (const o of others()) at(30 + slow, () => { if (o.here) o.hooks.onFrame(JSON.parse(text)); }); return true; } }; } });
      const p = { link, seat, close() { if (!seat.here) return; seat.here = false; for (const o of others()) at(30, () => { if (o.here) o.hooks.onPeer(others().some(x => x !== o)); }); } };
      seats.push(seat); pages.push(p);
      h.onStatus('live'); if (others().length) h.onPeer(true); for (const o of others()) at(30, () => { if (o.here) o.hooks.onPeer(true); });
      return p;
    };
    const run = (until, each = () => {}) => { for (; now < until; now++) {
      for (let i = 0; i < wire.length; i++) if (wire[i].at <= now) { wire.splice(i, 1)[0].fn(); i--; }
      if (now % 16 === 0) for (const p of pages) if (p.seat.here) p.link.pump(now);
      each(now);
    } };
    return { page, run, get now() { return now; } };
  };

  // 8l. A guest whose page reloads while the phones are meeting plays the match (2026-12-22): the host used to keep the
  // old page's nonce, start at once, and end the match at the new page's first hello (here on its way as the host starts).
  {
    const play = reload => { const r = room(), left = []; let g;
      const h = r.page('host', { onLeft: why => left.push(why) }); g = r.page('guest');
      if (reload) { r.run(100); g.close(); r.run(1800); g = r.page('guest', { slow: 20 }); }
      r.run(5000); return { states: [h.link.state, g.link.state], left }; };
    const [plain, again] = [play(false), play(true)], ok = x => x.states.every(s => s === 'match') && !x.left.length;
    claim(ok(plain) && ok(again), `a guest that reloads while the phones meet gets its match (host ${again.states[0]}, guest ${again.states[1]}${again.left.length ? `, the host was told "${again.left}"` : ''})`);
  }

  // 8m. The last word (2026-12-22): both phones can tell that the friend's phone saw the same last tick, without a new
  // message; a player who leaves the moment their match ends still sends theirs first; a different state is never agreed.
  {
    const play = ({ lie = false, leave = false } = {}) => { const r = room(), ps = [], out = [null, null], byes = [];
      const make = (role, me) => { const p = r.page(role, { onLeft: why => byes.push([me, why, ps[me].agreed()]), onGo: (go, ls) => {
        const s = createMatch({ seed: go.seed, only: go.only, intro: go.intro }), bot = makeBot(me ? 'clumsy' : 'careful', me + 1);
        Object.assign(ps[me], { s, bot, acc: 0, last: r.now, m: { ls, s, me, onTick() { s.events.length = 0; if (s.over) ls.check(ls.tick, (stateHash(s) ^ (lie && me === 1 ? 1 : 0)) >>> 0); } } });
      } }); ps[me] = Object.assign(p, { agreed: () => !!p.m && p.s.over && p.link.agreed(p.m.ls.tick, stateHash(p.s)) }); };
      make('host', 0); make('guest', 1);
      r.run(120_000, now => { if (now % 16) return; for (const p of ps) { if (!p.m || !p.seat.here) continue;
        p.acc = drive(p.m, Math.min(0.1, p.acc + (now - p.last) / 1000), () => p.bot.act(p.s, p.m.me)).acc; p.last = now;
        if (p.agreed()) out[p.m.me] ??= now;
        if (leave && p.m.me === 1 && p.s.over) p.link.leave(); } });
      return { over: ps.map(p => p.s.over), agreed: ps.map(p => p.agreed()), mismatch: ps.map(p => p.m.ls.mismatch), byes, tick: ps.map(p => p.m.ls.tick) }; };
    const plain = play(), lie = play({ lie: true }), left = play({ leave: true });
    claim(plain.over.every(Boolean) && plain.agreed.every(Boolean) && plain.mismatch.every(m => m === null), `the last tick is agreed on both phones (tick ${plain.tick.join(' and ')})`);
    claim(!lie.agreed[0] && lie.mismatch[0] === lie.tick[0], `a phone whose last state differs is never agreed with, and is caught at the last tick (${lie.mismatch[0]})`);
    claim(left.byes.length === 1 && left.byes[0][0] === 0 && left.byes[0][1] === 'bye' && left.byes[0][2], `a player who leaves the moment the match ends sends their last state before the goodbye (${JSON.stringify(left.byes)})`);
  }
}
