// node bots.mjs [--mutate | --mutate=fair | --mutate=sleep | --mutate=thorns] [--seeds=40] [--ladder [--main] [--first]] [--why=night,level,hand]
// Bots play the rules through thread positions only. Each --mutate breaks one rule and expects an assertion to fail:
// bare --mutate makes mixed rings score; =fair takes the moths' notice away; =sleep wakes the sleepers; =thorns blunts the thorns;
// =orb takes the red orb off its level; =still lets the fireflies move under the 'wait' option; =thread ignores the long thread;
// =meadow lets the still meadow's fireflies drift; =challenge asks every ring challenge for a ring of 40.
// --pin runs only the page-rules pin; --survey prints what each hand does on every level (for the challenges); --stillbot the still meadow's disc player.
import assert from 'node:assert/strict';
import { blank as blankTally, tally, earned, challenge, CHALLENGES, TOTAL } from './challenges.js';
import { STILL_RINGS, stillSeed, stillStars } from './sim.js';
import { create, step, JAR, levelDef, dailySeed, hashState, hashString, stars, NIGHT, NIGHTS, MAXC, FLY, MOTH, GOLD, ORB, ORB_LEVEL, ORB_BACK, THREAD, THORN, LEVELS, W, H } from './sim.js';

const MUTATE = process.argv.includes('--mutate');
const SEEDS = Number(process.argv.find(a => a.startsWith('--seeds='))?.slice(8)) || 40;
const MUTATION = (process.argv.find(a => a.startsWith('--mutate=')) || '').slice(9);
const OPTS = MUTATE ? { mixedScores: true } : {};
// The rules the page plays since 2026-11-24 (sim.js defaults stay main's): fair moths and a wick back for full jars.
const PAGE = { fair: MUTATION !== 'fair', relight: true, lift: true };
if (MUTATION === 'sleep') NIGHTS[1][7].sleep = false;
if (MUTATION === 'thorns') THORNS_OFF();
if (MUTATION === 'orb') ORB_LEVEL.orb = 0;
function THORNS_OFF() { for (const night of NIGHTS) for (const l of night) if (l.thorns) l.thorns = 0; }
const SPEED = 9;
const RMAX = Math.floor(THREAD / (2 * Math.PI + 0.9)) - 4;

// A lasso: comes in from outside, dips inside, then goes once round and crosses its own lead-in.
function radiusAt(t) { return t < 0.8 ? 1.25 - 0.4 * t / 0.8 : t < 1.4 ? 0.85 + 0.15 * (t - 0.8) / 0.6 : 1; }
// The finger is never teleported: between rings it travels (lifted) at TRAVEL units a step to the lasso's start.
const TRAVEL = 14;
function lasso(SPEED = 9) {
  let plan = null, fx = W / 2, fy = H * 0.8;
  return {
    get busy() { return !!plan; },
    get at() { return [fx, fy]; },
    start(cx, cy, r, members) { plan = { cx, cy, r, t: 0, a0: Math.atan2(H / 2 - cy, W / 2 - cx), members, travel: true }; },
    stop() { plan = null; },
    next(s) {
      if (!plan) return null;
      if (plan.travel) {
        const r0 = plan.r * radiusAt(0), tx = plan.cx + Math.cos(plan.a0) * r0, ty = plan.cy + Math.sin(plan.a0) * r0, d = Math.hypot(tx - fx, ty - fy);
        if (d > TRAVEL) { fx += (tx - fx) / d * TRAVEL; fy += (ty - fy) / d * TRAVEL; return null; }
        fx = tx; fy = ty; plan.travel = false;
        if (s.rekindle > 0) { plan.travel = true; return null; }
        return [fx, fy];
      }
      let mx = 0, my = 0, m = 0;
      for (const i of plan.members) if (s.kind[i] === FLY || s.kind[i] === GOLD || s.kind[i] === ORB) { mx += s.x[i]; my += s.y[i]; m++; }
      if (m) { plan.cx += (mx / m - plan.cx) * 0.2; plan.cy += (my / m - plan.cy) * 0.2; }
      const rr = plan.r * radiusAt(plan.t);
      plan.t += SPEED / Math.max(rr, 12);
      if (plan.t > 2 * Math.PI + 0.9) { plan = null; return null; }
      const a = plan.a0 + plan.t, r = plan.r * radiusAt(plan.t);
      fx = plan.cx + Math.cos(a) * r; fy = plan.cy + Math.sin(a) * r;
      return [fx, fy];
    },
  };
}
function mothNear(s, cx, cy, r) {
  for (let i = 0; i < MAXC; i++) if (s.kind[i] === MOTH && s.cool[i] === 0 && Math.hypot(s.x[i] - cx, s.y[i] - cy) < r) return true;
  return false;
}

// Careful: waits for the largest single-colour cluster that fits the thread, rings it whole.
// With a hand (clumsy), the same plan is carried out badly: the ring lands off centre and a size off, moths are
// noticed late (once every `late` steps while drawing) and only when close, and it rings small groups sooner.
// Without a hand it is exactly the careful bot of main (the parity check depends on that).
// On the red orb's level: `orb` set, it keeps the orb out of orange rings and draws mint rings wide enough to take it in;
// unset, it plays as if the orb were not there (the bot that must fail the level).
function careful(hand = null, orb = false, patient = false, speed = 9) {
  const pen = lasso(speed);
  let tick = 0, r = hand ? hand.seed | 0 : 0;
  const rand = () => { r = (r + 0x6D2B79F5) | 0; let t = Math.imul(r ^ (r >>> 15), r | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return s => {
    if (s.phase !== 'play') { pen.stop(); return null; }
    if (pen.busy) {
      const p = pen.next(s);
      if (p && (!hand || tick++ % hand.late === 0) && mothNear(s, p[0], p[1], 34)) { pen.stop(); return null; }
      return p;
    }
    if (++tick % 4) return null;
    // The thread this level allows (main's THREAD on the first night) and the thorns to keep the ring off.
    const RMAX = Math.floor(s.def.thread / (2 * Math.PI + 0.9)) - 4, th = s.def.thorn;
    let best = null, mothBlocked = false;
    for (let i = 0; i < MAXC; i++) {
      const k = s.kind[i];
      if ((k !== FLY && k !== GOLD) || s.scare[i] > 0) continue;
      let cx = 0, cy = 0, m = 0;
      for (let j = 0; j < MAXC; j++) {
        if (!((s.kind[j] === FLY && (k === GOLD || s.col[j] === s.col[i])) || s.kind[j] === GOLD)) continue;
        if (Math.hypot(s.x[j] - s.x[i], s.y[j] - s.y[i]) < RMAX) { cx += s.x[j]; cy += s.y[j]; m++; }
      }
      cx /= m; cy /= m;
      if (cx < 30 || cx > W - 30 || cy < 30 || cy > H - 30) continue;
      const colour = k === GOLD ? -1 : s.col[i];
      let other = Infinity;
      for (let j = 0; j < MAXC; j++) if (s.kind[j] === FLY && colour >= 0 && s.col[j] !== colour) other = Math.min(other, Math.hypot(s.x[j] - cx, s.y[j] - cy));
      const limit = Math.min(RMAX, other - 22);
      const members = []; let far = 0, gold = 0;
      for (let j = 0; j < MAXC; j++) {
        const ok = s.kind[j] === GOLD || (s.kind[j] === FLY && (colour < 0 ? false : s.col[j] === colour));
        if (!ok) continue;
        const d = Math.hypot(s.x[j] - cx, s.y[j] - cy);
        if (d + 16 <= limit) { members.push(j); far = Math.max(far, d); if (s.kind[j] === GOLD) gold++; }
      }
      if (!members.length || limit < 20) continue;
      let r = Math.max(20, far + 16), doubled = false;
      if (orb && s.def.orb) {
        let o = -1, d = Infinity, inside = false;
        for (let j = 0; j < MAXC; j++) if (s.kind[j] === ORB) { const dj = Math.hypot(s.x[j] - cx, s.y[j] - cy); if (dj < r + 14) inside = true; if (dj < d) { d = dj; o = j; } }
        // An orange flock with the orb in it: ring the part of it away from the orb, or leave it.
        if (colour === 0 && inside) {
          const keep = members.filter(j => Math.hypot(s.x[j] - s.x[o], s.y[j] - s.y[o]) > 34);
          if (keep.length < 2) continue;
          let kx = 0, ky = 0; for (const j of keep) { kx += s.x[j]; ky += s.y[j]; } kx /= keep.length; ky /= keep.length;
          let kr = 0; for (const j of keep) kr = Math.max(kr, Math.hypot(s.x[j] - kx, s.y[j] - ky));
          kr = Math.max(20, kr + 14);
          let clear = true;
          for (let j = 0; j < MAXC; j++) if (s.kind[j] === ORB && Math.hypot(s.x[j] - kx, s.y[j] - ky) < kr + 16) clear = false;
          if (!clear) continue;
          cx = kx; cy = ky; r = kr; members.length = 0; members.push(...keep);
        }
        if (colour === 1 && o >= 0 && d + 16 <= limit) { r = Math.max(r, d + 16); members.push(o); doubled = true; }
      }
      let thorny = false;
      for (let m = 0; m < th.length && !thorny; m += 2) { const d = Math.hypot(th[m] - cx, th[m + 1] - cy); thorny = d < r * 1.3 + THORN + 6 && d > r * 0.85 - THORN - 6; }
      if (thorny) continue;
      if (mothNear(s, cx, cy, r + (hand ? hand.mothGap : 60))) { mothBlocked = true; continue; }
      const batWants = s.batPhase > 0 && members.includes(s.batTarget);
      const weight = members.reduce((t, j) => t + (s.heavy[j] ? 2 : 1), 0);
      const value = weight ** 2 * (s.call >= 0 && colour === s.call ? 2 : 1) * (doubled ? 2 : 1) + gold * JAR + (batWants ? 30 : 0);
      if (!best || value > best.value) best = { cx, cy, r, members, value, n: members.length, batWants, gold };
    }
    if (globalThis.SEEN && tick % 60 === 0) globalThis.SEEN.push(best ? `${best.n}${best.batWants ? 'b' : ''}` : (mothBlocked ? 'm' : '-'));
    if (!best) return null;
    const left = s.dawn / s.dawnMax, need = s.target - s.light;
    const go = patient ? best.value >= need || best.gold || best.n >= 9 || (left < 0.7 && best.n >= 8) || (left < 0.55 && best.n >= 6) || (left < 0.4 && best.n >= 4) || left < 0.2 : best.value >= need || best.gold || (best.batWants && best.n >= 2) || best.n >= 6 || (left < 0.6 && best.n >= 4) || (left < 0.35 && best.n >= 3) || (left < 0.15) || (hand && best.n >= hand.rush) || (s.def.life && best.n >= 4);
    if (go && hand) pen.start(best.cx + (rand() - 0.5) * 2 * hand.off, best.cy + (rand() - 0.5) * 2 * hand.off, best.r * (1 + (rand() - 0.5) * 2 * hand.size), best.members);
    else if (go) pen.start(best.cx, best.cy, best.r, best.members);
    return null;
  };
}

// Greedy: rings the nearest firefly at once, small and tight, whatever is next to it.
function greedy() {
  const pen = lasso();
  return s => {
    if (s.phase !== 'play') { pen.stop(); return null; }
    if (pen.busy) {
      const p = pen.next(s);
      if (p && mothNear(s, p[0], p[1], 34)) { pen.stop(); return null; }
      return p;
    }
    let best = -1, bd = Infinity;
    for (let i = 0; i < MAXC; i++) {
      if (s.kind[i] !== FLY && s.kind[i] !== GOLD) continue;
      const d = Math.hypot(s.x[i] - pen.at[0], s.y[i] - pen.at[1]);
      if (d < bd && s.x[i] > 25 && s.x[i] < W - 25 && s.y[i] > 25 && s.y[i] < H - 25) { bd = d; best = i; }
    }
    if (best >= 0) pen.start(s.x[best], s.y[best], 22, [best]);
    return null;
  };
}
const idle = () => () => null;

function play(seed, bot, opts = OPTS) {
  const s = create(seed, opts), b = bot();
  let guard = 0;
  while (s.phase !== 'done' && guard++ < 60 * 60 * 10) {
    const p = b(s);
    step(s, p ? p[0] : NaN, p ? p[1] : NaN);
  }
  assert.equal(s.phase, 'done', 'run ends');
  let creatures = 0;
  for (let i = 0; i < MAXC; i++) if (s.kind[i]) creatures++;
  return { s, cleared: s.cleared, score: s.score, wicks: s.wicks, stars: stars(s), hash: hashState(s), creatures, l1: s.results[0] >= 1, best: s.bestRing, mixed: s.counts.mixed, mixedPoints: s.counts.mixedPoints, snapsLost: s.counts.snaps === s.counts.wicksLost && 3 - s.wicks === s.counts.wicksLost, rings: s.counts.rings, snaps: s.counts.snaps, eaten: s.counts.eaten };
}

// Each level alone (practice rules: one level, then dawn), so a level's rate is not hidden by wicks lost earlier.
const HANDS = { clumsy: { late: 8, mothGap: 25, rush: 3, off: 14, size: 0.25 }, shaky: { late: 14, mothGap: 10, rush: 2, off: 22, size: 0.35 } };
function single([night, level], seed, bot, opts = OPTS) {
  const s = create(seed, { ...opts, night, start: level, single: true }), b = bot();
  let guard = 0;
  while (s.phase !== 'done' && guard++ < 60 * 60 * 5) { const p = b(s); step(s, p ? p[0] : NaN, p ? p[1] : NaN); }
  return s.cleared === 1;
}
function ladder(levels, n, opts = OPTS) {
  const out = { careful: [], clumsy: [], shaky: [] };
  for (const l of levels) {
    const seedsL = Array.from({ length: n }, (_, i) => 3000 + i * 104729 + l[0] * 8 + l[1]);
    out.careful.push(Math.round(100 * seedsL.filter(sd => single(l, sd, () => careful(), opts)).length / n));
    for (const h of ['clumsy', 'shaky']) out[h].push(Math.round(100 * seedsL.filter((sd, i) => single(l, sd, () => careful({ ...HANDS[h], seed: sd * 31 + i }), opts)).length / n));
  }
  return out;
}
const ALL = NIGHTS.flatMap((levels, night) => levels.map((_, l) => [night, l]));
// Whole nights, wicks carried from level to level as the page plays them. OPEN is the page's rule for the next night.
export const OPEN = 4;
function wholeNights(night, n, hand, opts) {
  let full = 0, dawn = 0, open = 0;
  for (let i = 0; i < n; i++) {
    const sd = 5000 + i * 7919 + night * 131, s = create(sd, { ...opts, night }), b = hand ? careful({ ...HANDS[hand], seed: sd * 17 + i }) : careful();
    let guard = 0;
    while (s.phase !== 'done' && guard++ < 60 * 60 * 10) { const p = b(s); step(s, p ? p[0] : NaN, p ? p[1] : NaN); }
    full += s.cleared; if (s.reason !== 'wicks') dawn++; if (s.cleared >= OPEN) open++;
  }
  return { full: +(full / n).toFixed(1), dawn: Math.round(100 * dawn / n), open: Math.round(100 * open / n) };
}
if (process.argv.includes('--nights')) {
  const main = process.argv.includes('--main'), opts = main ? OPTS : { ...OPTS, ...PAGE };
  for (const night of main ? [0] : [0, 1, 2]) for (const hand of [null, 'clumsy', 'shaky']) {
    const r = wholeNights(night, SEEDS, hand, opts);
    console.log(`night ${night + 1} ${(hand || 'careful').padEnd(7)} levels full ${r.full}/8  dawn ${r.dawn}%  opens next ${r.open}%`);
  }
  process.exit(0);
}
if (process.argv.includes('--ladder')) {
  const lad = ladder(process.argv.includes('--first') ? ALL.slice(0, NIGHT) : ALL, SEEDS, process.argv.includes('--main') ? OPTS : { ...OPTS, ...PAGE });
  for (const k in lad) console.log(`${k.padEnd(8)} ${lad[k].join(' ')}`);
  process.exit(0);
}

// --why=night,level,hand: how the hand's failed runs of one level ended.
const WHY = process.argv.find(a => a.startsWith('--why='));
if (WHY) {
  const [night, level, h] = WHY.slice(6).split(','), out = {};
  for (let i = 0; i < SEEDS; i++) {
    const sd = 3000 + i * 104729 + +night * 8 + +level, s = create(sd, { ...OPTS, ...(process.argv.includes('--main') ? {} : PAGE), night: +night, start: +level, single: true }), b = h === 'careful' ? careful() : careful({ ...HANDS[h], seed: sd * 31 + i });
    while (s.phase !== 'done') { const p = b(s); step(s, p ? p[0] : NaN, p ? p[1] : NaN); }
    const k = s.cleared ? 'full' : `${s.reason} ${Math.round(10 * s.light / s.target) * 10}%`; out[k] = (out[k] || 0) + 1;
    out.snaps = (out.snaps || 0) + s.counts.snaps; out.mixed = (out.mixed || 0) + s.counts.mixed; out.eaten = (out.eaten || 0) + s.counts.eaten; out.thorns = (out.thorns || 0) + (s.counts.thorns || 0);
  }
  console.log(JSON.stringify(out)); process.exit(0);
}
const TRACE = process.argv.find(a => a.startsWith('--trace='));
if (TRACE) {
  globalThis.SEEN = [];
  for (const name of ['careful', 'greedy']) {
    const s = create(Number(TRACE.slice(8)), OPTS), b = { careful, greedy }[name]();
    let rings = [];
    while (s.phase !== 'done') {
      const p = b(s); step(s, p ? p[0] : NaN, p ? p[1] : NaN);
      for (const e of s.ev) {
        if (e.type === 'ring' || e.type === 'mixed') rings.push(e.type === 'mixed' ? `x${e.n}` : e.n);
        if (e.type === 'end') { console.log(`${name} L${e.level + 1} ${e.full ? 'full' : 'short'} light ${s.light}/${s.target} dawn left ${Math.round(100 * s.dawn / s.dawnMax)}% rings ${rings.join(' ')}${globalThis.SEEN ? ' seen ' + globalThis.SEEN.join(',') : ''}`); rings = []; if (globalThis.SEEN) globalThis.SEEN = []; }
      }
    }
  }
  process.exit(0);
}
// --orb: only the red orb's level, every hand with and without the orb (for tuning its jars).
function orbRate(hand, aware, n = SEEDS) {
  let full = 0, breaks = 0, doubles = 0, light = 0;
  for (let i = 0; i < n; i++) {
    const sd = 9000 + i * 104729, s = create(sd, { ...PAGE, orb: true, single: true }), b = careful(hand ? { ...HANDS[hand], seed: sd * 31 + i } : null, aware);
    let guard = 0;
    while (s.phase !== 'done' && guard++ < 60 * 60 * 5) { const p = b(s); step(s, p ? p[0] : NaN, p ? p[1] : NaN); }
    full += s.cleared; breaks += s.counts.orbBreaks || 0; doubles += s.counts.orbDoubles || 0; light += Math.min(1, s.light / s.target);
  }
  return { full: Math.round(100 * full / n), fill: Math.round(100 * light / n), breaks: +(breaks / n).toFixed(1), doubles: +(doubles / n).toFixed(1) };
}
const orbRates = () => ({ careful: orbRate(null, true), clumsy: orbRate('clumsy', true), shaky: orbRate('shaky', true), blind: orbRate(null, false), blindClumsy: orbRate('clumsy', false) });
const orbLine = r => Object.entries(r).map(([k, v]) => `${k} ${v.full}% fill ${v.fill}% (doubles ${v.doubles}, breaks ${v.breaks})`).join(' · ');
if (process.argv.includes('--orb')) { for (const a of process.argv) { const m = /^--set=(\w+):([\d.]+)$/.exec(a); if (m) ORB_LEVEL[m[1]] = +m[2]; } console.log(orbLine(orbRates())); process.exit(0); }
// The page's own rules, pinned on 2026-12-22 before the polish round (fair moths, relight, lift): nights 1 to 3 with three
// hands, endless, the orb level and ten dailies. The main parity above does not cover these options, so this is what
// shows that a new sim option left every existing level, the daily and endless step for step as they were.
const PAGE_PIN = { night1: "d54bbf9b", night2: "8a376608", night3: "401aba81", endless: "76ef8e3", orb: "3c4c5fcd", daily: "36d6e6a3", nolift: "aacbfcdb" };
function pagePin() {
  const run = (seed, bot, opts) => { const s = create(seed, opts), b = bot(); let guard = 0; while (s.phase !== 'done' && guard++ < 60 * 60 * 20) { const p = b(s); step(s, p ? p[0] : NaN, p ? p[1] : NaN); } return `${hashState(s)}:${s.score}:${s.cleared}:${s.wicks}:${s.counts.rings}`; };
  const sd = Array.from({ length: 4 }, (_, i) => 1000 + i * 7919), hands = sdv => [careful, () => careful({ ...HANDS.clumsy, seed: sdv * 31 }), () => careful({ ...HANDS.shaky, seed: sdv * 31 }), greedy];
  const day = Date.UTC(2026, 11, 14), dates = Array.from({ length: 10 }, (_, d) => new Date(day + d * 86400000).toISOString().slice(0, 10));
  const dig = list => hashString(list.join('|')).toString(16);
  return {
    night1: dig(sd.flatMap(v => hands(v).map(b => run(v, b, { ...PAGE })))),
    night2: dig(sd.flatMap(v => hands(v).map(b => run(v, b, { ...PAGE, night: 1 })))),
    night3: dig(sd.flatMap(v => hands(v).map(b => run(v, b, { ...PAGE, night: 2 })))),
    endless: dig(sd.map(v => run(v, careful, { ...PAGE, mode: 'endless' }))),
    orb: dig(sd.flatMap(v => [() => careful(null, true), () => careful({ ...HANDS.clumsy, seed: v }, false)].map(b => run(v, b, { ...PAGE, orb: true, single: true })))),
    daily: dig(dates.map(d => run(dailySeed(d), careful, { ...PAGE }))),
    nolift: dig(sd.map(v => run(v, () => careful({ ...HANDS.clumsy, seed: v }), { ...PAGE, lift: false, night: 1 }))),
  };
}
if (process.argv.includes('--pin')) {
  const got = pagePin(); console.log(JSON.stringify(got));
  if (PAGE_PIN) assert.deepEqual(got, PAGE_PIN);
  console.log(PAGE_PIN ? 'page pin holds' : 'no pin set'); process.exit(0);
}
// --slow: a hand that takes about ten seconds a ring (a keyboard, an agent, a loaded machine: lab-8tpb), on every level,
// under each value of the 'wait' option and the long thread. Prints levels full, mean fill and wicks lost.
function slowHand(opts, n = 10, speed = 0.75) {
  let full = 0, fill = 0, snaps = 0, runs = 0; const per = [];
  for (const [night, level] of ALL) {
    let f = 0;
    for (let i = 0; i < n; i++) {
      const sd = 7000 + i * 104729 + night * 8 + level, s = create(sd, { ...PAGE, ...opts, night, start: level, single: true }), b = careful(null, false, false, speed);
      let guard = 0;
      while (s.phase !== 'done' && guard++ < 60 * 60 * 30) { const p = b(s); step(s, p ? p[0] : NaN, p ? p[1] : NaN); }
      full += s.cleared; f += s.cleared; fill += Math.min(1, s.light / s.target); snaps += s.counts.snaps; runs++;
    }
    per.push(Math.round(100 * f / n));
  }
  return { full: Math.round(100 * full / runs), fill: Math.round(100 * fill / runs), snaps: +(snaps / runs).toFixed(2), per };
}
if (process.argv.includes('--slow')) {
  for (const [name, o] of [['off', {}], ['wait: fireflies', { still: 1 }], ['wait: + moths, bat', { still: 2 }], ['wait: + dawn', { still: 3 }], ['wait: + dawn, long thread', { still: 3, threadScale: 1.5 }], ['long thread only', { threadScale: 1.5 }]]) { const r = slowHand(o, SEEDS > 12 ? 10 : SEEDS); console.log(`${name.padEnd(26)} full ${r.full}% fill ${r.fill}% snaps ${r.snaps} | ${r.per.join(' ')}`); }
  process.exit(0);
}
// --survey: what each hand does on every level, for choosing and checking the challenges (challenges.js).
function survey(n = SEEDS) {
  const rows = [];
  for (const [night, level] of ALL) {
    const row = { id: `${night + 1}-${level + 1}`, idea: NIGHTS[night][level].idea || LEVELS[level].name };
    for (const h of ['careful', 'clumsy', 'big']) {
      const list = [];
      for (let i = 0; i < n; i++) {
        const sd = 3000 + i * 104729 + night * 8 + level, s = create(sd, { ...OPTS, ...PAGE, night, start: level, single: true });
        const b = h === 'careful' ? careful() : h === 'big' ? careful(null, false, true) : careful({ ...HANDS.clumsy, seed: sd * 31 + i }), st = blankTally();
        let guard = 0;
        while (s.phase !== 'done' && guard++ < 60 * 60 * 5) { const p = b(s); step(s, p ? p[0] : NaN, p ? p[1] : NaN); for (const e of s.ev) tally(st, e, s); }
        list.push({ st, got: earned(night, level, st) });
      }
      row[h] = list;
    }
    rows.push(row);
  }
  return rows;
}
const pct = (list, f) => Math.round(100 * list.filter(f).length / list.length);
if (process.argv.includes('--survey')) {
  for (const row of survey()) {
    const c = challenge(+row.id[0] - 1, +row.id[2] - 1);
    console.log(`${row.id} ${row.idea} [${c.kind}${c.n ? ' ' + c.n : ''}]`);
    for (const h of ['careful', 'clumsy', 'big']) {
      const l = row[h], m = f => (l.reduce((t, x) => t + f(x.st), 0) / l.length).toFixed(1);
      console.log(`   ${h.padEnd(7)} earned ${pct(l, x => x.got)}% full ${pct(l, x => x.st.full)}% | best ${m(s => s.best)} >=5 ${pct(l, x => x.st.best >= 5)} >=6 ${pct(l, x => x.st.best >= 6)} >=7 ${pct(l, x => x.st.best >= 7)} >=8 ${pct(l, x => x.st.best >= 8)} >=9 ${pct(l, x => x.st.best >= 9)} >=10 ${pct(l, x => x.st.best >= 10)} | clean ${pct(l, x => x.st.mixed === 0)} wicks ${pct(l, x => x.st.snaps === 0)} thorns ${pct(l, x => x.st.thorns === 0)} | rings ${m(s => s.pure)} <=3 ${pct(l, x => x.st.full && x.st.pure <= 3)} <=4 ${pct(l, x => x.st.full && x.st.pure <= 4)} <=5 ${pct(l, x => x.st.full && x.st.pure <= 5)} | eaten ${m(s => s.eaten)} <=2 ${pct(l, x => x.st.eaten <= 2)} <=3 ${pct(l, x => x.st.eaten <= 3)} <=4 ${pct(l, x => x.st.eaten <= 4)} | called ${m(s => s.called)} >=2 ${pct(l, x => x.st.called >= 2)} >=3 ${pct(l, x => x.st.called >= 3)} | left>=.3 ${pct(l, x => x.st.full && x.st.left >= 0.3)} .4 ${pct(l, x => x.st.full && x.st.left >= 0.4)} .5 ${pct(l, x => x.st.full && x.st.left >= 0.5)} .6 ${pct(l, x => x.st.full && x.st.left >= 0.6)} | gold ${pct(l, x => x.st.gold > 0)}`);
    }
  }
  process.exit(0);
}
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const t0 = performance.now();
const seeds = Array.from({ length: SEEDS }, (_, i) => 1000 + i * 7919);
const results = { careful: [], greedy: [], idle: [] };
let failures = 0;
// --only=<words>: run just the checks whose label contains them (the whole suite takes minutes on a loaded machine).
const ONLY = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7);
function check(label, fn) {
  if (ONLY && !label.includes(ONLY)) return;
  try { fn(); console.log(`ok   ${label}`); }
  catch (e) { failures++; console.log(`FAIL ${label}: ${e.message}`); }
}

check('every run reaches its end', () => {
  for (const seed of seeds) for (const [name, bot] of [['careful', careful], ['greedy', greedy], ['idle', idle]]) results[name].push(play(seed, bot));
});
check('mixed rings never score (every bot run)', () => {
  const all = [...results.careful, ...results.greedy], bad = all.filter(x => x.mixedPoints > 0);
  console.log(`     mixed rings closed: ${all.reduce((n, x) => n + x.mixed, 0)}, points from them: ${all.reduce((n, x) => n + x.mixedPoints, 0)}`);
  assert.equal(bad.length, 0, `${bad.length} runs scored from mixed rings`);
});
check('every snap cost exactly one wick (every bot run)', () => {
  assert.ok([...results.careful, ...results.greedy, ...results.idle].every(x => x.snapsLost));
});
const summary = name => {
  const r = results[name];
  if (!r.length) return `${name}: no runs`;
  const all = r.filter(x => x.cleared === NIGHT).length;
  const perLevel = Array.from({ length: NIGHT }, (_, l) => r.filter(x => x.s.results[l] >= 1).length);
  return `${name.padEnd(8)} all-8 ${all}/${r.length} (${Math.round(100 * all / r.length)}%)  mean cleared ${mean(r.map(x => x.cleared)).toFixed(2)}  mean score ${Math.round(mean(r.map(x => x.score)))}  min ${Math.min(...r.map(x => x.score))}  best ring mean ${mean(r.map(x => x.best)).toFixed(1)}  rings ${Math.round(mean(r.map(x => x.rings)))}  mixed ${mean(r.map(x => x.mixed)).toFixed(1)}  snaps ${mean(r.map(x => x.snaps)).toFixed(2)}  eaten ${mean(r.map(x => x.eaten)).toFixed(1)}  stars ${mean(r.map(x => x.stars)).toFixed(2)}  per level ${perLevel.join(' ')}`;
};
if (!ONLY) for (const name of ['careful', 'greedy', 'idle']) console.log(summary(name));

check('careful clears all 8 levels in at least 80% of runs', () => {
  const all = results.careful.filter(x => x.cleared === NIGHT).length;
  assert.ok(all >= 0.8 * SEEDS, `careful cleared all 8 in ${all}/${SEEDS}`);
});
check('careful does not coast: levels need most of the dawn (mean leftover under 55%)', () => {
  const left = [], per = Array.from({ length: NIGHT }, () => []), secs = [];
  for (const seed of seeds) {
    const s = create(seed, OPTS), b = careful();
    let ticks = 0;
    while (s.phase !== 'done') { const p = b(s); step(s, p ? p[0] : NaN, p ? p[1] : NaN); ticks++; for (const e of s.ev) if (e.type === 'end' && e.full) { left.push(s.dawn / s.dawnMax); per[e.level].push(s.dawn / s.dawnMax); } }
    secs.push(ticks / 60);
  }
  console.log(`     careful dawn left at a full level: mean ${(100 * mean(left)).toFixed(0)}%, min ${(100 * Math.min(...left)).toFixed(0)}%, max ${(100 * Math.max(...left)).toFixed(0)}%; per level ${per.map(a => Math.round(100 * mean(a))).join(' ')}; run length ${Math.round(mean(secs))} s (min ${Math.round(Math.min(...secs))}, max ${Math.round(Math.max(...secs))})`);
  assert.ok(mean(left) < 0.55, 'careful finishes levels with too much dawn left');
});
check('greedy clears fewer levels and scores clearly less than careful', () => {
  const c = mean(results.careful.map(x => x.cleared)), g = mean(results.greedy.map(x => x.cleared));
  const cs = mean(results.careful.map(x => x.score)), gs = mean(results.greedy.map(x => x.score));
  assert.ok(g < c, `greedy cleared ${g} vs careful ${c}`);
  assert.ok(gs < 0.6 * cs, `greedy scored ${gs} vs careful ${cs}`);
});
check('idle never clears level 1 or earns a star', () => {
  assert.equal(results.idle.filter(x => x.l1).length, 0);
  assert.ok(results.idle.every(x => x.stars === 0));
});
check('creature count stays under 60', () => {
  assert.ok(MAXC < 60);
  assert.ok(Math.max(...NIGHTS.flat().map(l => l.flies + (l.moths || 0) + 1)) < MAXC);
  assert.ok(ORB_LEVEL.flies + ORB_LEVEL.moths + ORB_LEVEL.orb < MAXC);
});

// The second and third nights: one new idea a level, each shown to work by a constructed case.
check('nights 2 and 3: 8 levels each, every level a new idea, none repeated', () => {
  assert.equal(NIGHTS.length, 3);
  const ideas = NIGHTS.slice(1).flat().map(l => l.idea);
  assert.equal(ideas.length, 16); assert.equal(new Set(ideas).size, 16);
  for (const night of NIGHTS) assert.equal(night.length, NIGHT);
});
const blank = (night, level, opts = {}) => { const s = create(11, { night, start: level, single: true, ...opts }); s.kind.fill(0); s.wait2.fill(0); s.batT = 1e6; s.mothT = 1e6; s.gustT = 1e6; s.goldenDone = true; return s; };
const put = (s, i, kind, c, x, y) => { s.kind[i] = kind; s.col[i] = c; s.x[i] = x; s.y[i] = y; s.vx[i] = 0; s.vy[i] = 0; s.age[i] = 0; s.scare[i] = 0; };
const circle = (s, cx, cy, r, each = () => {}) => { const b = lasso(); b.start(cx, cy, r, []); while (b.busy) { const p = b.next(s); each(); step(s, p ? p[0] : NaN, p ? p[1] : NaN); } each(); step(s, NaN, NaN); };
const idea = name => { const night = NIGHTS.findIndex(n => n.some(l => l.idea === name)); return [night, NIGHTS[night].findIndex(l => l.idea === name)]; };
check('big ones count twice; the called colour scores double and moves on', () => {
  let s = blank(...idea('big'));
  const c = s.def.colors[0];
  for (let i = 0; i < 3; i++) put(s, i, FLY, c, 175 + i * 6, 300);
  s.heavy[0] = 1; s.heavy[1] = 0; s.heavy[2] = 0;
  let before = s.score; circle(s, 181, 300, 40);
  assert.equal(s.score - before, 16, 'two plain and one big make a ring of 4');
  s = blank(...idea('call'));
  const call = s.call; assert.ok(s.def.colors.includes(call));
  for (let i = 0; i < 3; i++) put(s, i, FLY, call, 175 + i * 6, 300);
  before = s.score; circle(s, 181, 300, 40);
  assert.equal(s.score - before, 18, 'three of the called colour score 2 x 9');
  assert.notEqual(s.call, call, 'the call moved to another colour');
});
check('thorns cut the thread without costing a wick; fireflies keep off them', () => {
  const s = blank(...idea('thorns'));
  assert.ok(s.def.thorn.length >= 2, 'thorns placed');
  const tx = s.def.thorn[0], ty = s.def.thorn[1];
  for (let x = tx - 60; x <= tx + 60; x += 5) step(s, x, ty);
  assert.equal(s.wicks, 3); assert.ok((s.counts.thorns || 0) >= 1, 'the thread was cut');
  put(s, 0, FLY, s.def.colors[0], tx + 4, ty);
  for (let k = 0; k < 120; k++) step(s, NaN, NaN);
  assert.ok(Math.hypot(s.x[0] - tx, s.y[0] - ty) > 15, 'the firefly moved off the thorn');
});
check('sleepers: a firefly in its dark blink is not caught and does not spoil the ring', () => {
  const s = blank(...idea('sleep'));
  const [a, b] = s.def.colors;
  for (let i = 0; i < 3; i++) put(s, i, FLY, a, 175 + i * 6, 300);
  put(s, 3, FLY, b, 181, 306);
  const before = s.score; circle(s, 181, 302, 40, () => { s.blink[0] = s.blink[1] = s.blink[2] = 0.2; s.blink[3] = 0.9; });
  assert.equal(s.score - before, 9, 'three awake score 9, the sleeper of another colour does not mix the ring');
  assert.equal(s.kind[3], FLY, 'the sleeper is still in the meadow');
});
check('short lives go out and come back; the short thread holds 420; the slow lamp waits 1.2 s', () => {
  let s = blank(...idea('life'));
  put(s, 0, FLY, s.def.colors[0], 100, 100); s.age[0] = s.def.life * 60 - 2;
  for (let k = 0; k < 4; k++) step(s, NaN, NaN);
  assert.equal(s.kind[0], 0, 'went out');
  for (let k = 0; k < 50; k++) step(s, NaN, NaN);
  assert.equal(s.kind[0], FLY, 'came back');
  s = blank(...idea('short'));
  for (let x = 20; x <= 340; x += 5) step(s, x, 100);
  for (let x = 340; x >= 20; x -= 5) step(s, x, 140);
  assert.ok(s.tlen <= 420 + 1 && s.tlen > 380, `thread ${s.tlen}`);
  s = blank(...idea('slowLamp'));
  put(s, 0, FLY, s.def.colors[0], 180, 300); circle(s, 180, 300, 30);
  assert.ok(s.rekindle > 60, `rekindle ${s.rekindle} steps left (main's lamp waits 30)`);
});
check('fair moths (page rules) hover for half a second before they chase; main moths chase at once', () => {
  for (const [opts, hover] of [[{ fair: true }, true], [{}, false]]) {
    const s = blank(0, 2, opts);
    put(s, 0, MOTH, 0, 180, 300); s.cool[0] = 0;
    const moved = [];
    for (let k = 0; k < 40; k++) { const x0 = s.x[0], y0 = s.y[0]; step(s, 180 + (k % 2) * 6, 200); moved.push(Math.hypot(s.x[0] - x0, s.y[0] - y0)); }
    const early = Math.max(...moved.slice(0, 25));
    if (hover) assert.ok(early <= 0.26, `fair moth moved ${early} while noticing`);
    else assert.ok(early > 0.3, `main moth moved ${early}`);
  }
});
check('relight (page rules): full jars give one wick back, never above three', () => {
  const s = blank(0, 0, { relight: true });
  s.wicks = 1; s.light = s.target; step(s, NaN, NaN);
  assert.equal(s.wicks, 2);
  const t = blank(0, 0, {}); t.wicks = 1; t.light = t.target; step(t, NaN, NaN);
  assert.equal(t.wicks, 1, 'main rules: no relight');
});
check('careful clears every one of the 24 levels in at least 85% of seeds; a shaky hand falls gently (page rules)', () => {
  const lad = ladder(ALL, Math.max(SEEDS, 60), { ...OPTS, ...PAGE });
  for (const k in lad) console.log(`     ${k.padEnd(8)} ${lad[k].join(' ')}`);
  const sh = lad.shaky, drops = sh.slice(1).map((v, i) => sh[i] - v), n = NIGHT, mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  assert.ok(Math.min(...lad.careful) >= 85, `careful's weakest level ${Math.min(...lad.careful)}%`);
  assert.ok(sh[0] >= 90, `shaky on level 1: ${sh[0]}%`);
  assert.ok(Math.max(...drops) <= 15, `shaky's largest step down is ${Math.max(...drops)} points`);
  assert.ok(Math.min(...lad.clumsy) >= 70, `clumsy's weakest level ${Math.min(...lad.clumsy)}%`);
  const cdrops = lad.clumsy.slice(1).map((v, i) => lad.clumsy[i] - v);
  assert.ok(Math.max(...cdrops) <= 12, `clumsy's largest step down is ${Math.max(...cdrops)} points`);
  assert.ok(mean(sh.slice(2 * n)) < mean(sh.slice(n, 2 * n)), 'the third night is harder for the shaky hand than the second');
});
check(`whole nights: a clumsy hand reaches dawn and opens every next night (${OPEN} levels full); a shaky hand often does; on main rules it never saw dawn`, () => {
  const n = Math.max(SEEDS, 40), page = [0, 1, 2].map(night => ({ clumsy: wholeNights(night, n, 'clumsy', { ...OPTS, ...PAGE }), shaky: wholeNights(night, n, 'shaky', { ...OPTS, ...PAGE }) }));
  const main = wholeNights(0, n, 'shaky', OPTS);
  page.forEach((r, i) => console.log(`     night ${i + 1}: clumsy dawn ${r.clumsy.dawn}% opens ${r.clumsy.open}% · shaky dawn ${r.shaky.dawn}% opens ${r.shaky.open}%`));
  console.log(`     main rules night 1: shaky dawn ${main.dawn}% opens ${main.open}%`);
  for (const [i, r] of page.entries()) {
    assert.ok(r.clumsy.dawn >= 85 && r.clumsy.open >= 90, `night ${i + 1}: clumsy dawn ${r.clumsy.dawn}% opens ${r.clumsy.open}%`);
    assert.ok(r.shaky.dawn >= 35 && r.shaky.open >= 50, `night ${i + 1}: shaky dawn ${r.shaky.dawn}% opens ${r.shaky.open}%`);
  }
  assert.ok(main.dawn <= 20, `main rules: shaky dawn ${main.dawn}%`);
});
check('a moth touching the live thread always costs a wick (200 placements)', () => {
  for (let trial = 0; trial < 200; trial++) {
    const s = create(500 + trial, { ...OPTS, start: 2 });
    const y = 150 + (trial % 7) * 40;
    for (let x = 60; x <= 200; x += 6) step(s, x, y);
    const slot = Array.from(s.kind).findIndex(k => k === 0);
    const t = s.t0 + Math.floor((s.t1 - s.t0) * (trial % 10) / 10);
    s.kind[slot] = MOTH; s.x[slot] = s.tx[t] + 2; s.y[slot] = s.ty[t] - 2; s.vx[slot] = 0; s.vy[slot] = 0; s.cool[slot] = trial % 2 ? 200 : 0;
    const before = s.wicks;
    step(s, 206, y);
    assert.equal(s.wicks, before - 1, `trial ${trial}: wick lost`);
    assert.equal(s.t1 - s.t0, 0, 'thread snapped');
  }
});
check('a mixed ring scores nothing and startles; a pure ring scores n squared (constructed)', () => {
  const s = create(7, { ...OPTS, start: 1 });
  s.kind.fill(0);
  const put = (i, c, x, y) => { s.kind[i] = FLY; s.col[i] = c; s.x[i] = x; s.y[i] = y; s.vx[i] = 0; s.vy[i] = 0; };
  const c0 = s.def.colors[0], c1 = s.def.colors[1];
  put(0, c0, 180, 300); put(1, c1, 190, 305);
  const draw = (cx, cy, r) => { const b = lasso(); b.start(cx, cy, r, []); while (b.busy) { const p = b.next(s); step(s, p ? p[0] : NaN, p ? p[1] : NaN); } step(s, NaN, NaN); };
  const score = s.score; draw(185, 302, 45);
  assert.equal(s.score, score, 'mixed ring added nothing');
  assert.ok(s.scare[0] > 0 && s.scare[1] > 0, 'both startled');
  s.kind.fill(0); s.wait2.fill(0);
  for (let i = 0; i < 4; i++) put(i, c0, 170 + i * 8, 300 + (i % 2) * 8);
  const before = s.score; draw(182, 304, 50);
  assert.equal(s.score - before, 16, 'four fireflies score 16');
});
check('a short lift explains the miss once, and lifting after a crossing does not report a second result', () => {
  const s = create(7, PAGE);
  s.kind.fill(0);
  step(s, 180, 300); step(s, 200, 300); step(s, 200, 320); step(s, NaN, NaN);
  assert.equal(s.ev.filter(e => e.type === 'miss' && e.short).length, 1);
  assert.equal(s.score, 0);
  step(s, NaN, NaN);
  assert.equal(s.ev.length, 0);
  for (const wait of [0, 60]) {
    const loop = create(7, PAGE);
    loop.kind.fill(0);
    for (const [x, y] of [[100, 100], [200, 100], [200, 200], [150, 200], [150, 90]]) step(loop, x, y);
    assert.ok(loop.ev.some(e => e.type === 'empty'));
    for (let i = 0; i < wait; i++) step(loop, 150, 90);
    step(loop, NaN, NaN);
    assert.ok(!loop.ev.some(e => e.type === 'miss'));
  }
});
check('lift (page rules): a finger lifted near its own thread closes the ring there; a ring too big for the thread is a burnt miss (constructed)', () => {
  const trial = lift => {
    const s = create(7, { ...OPTS, start: 0, lift }); s.kind.fill(0);
    const c0 = s.def.colors[0];
    for (let i = 0; i < 4; i++) { s.kind[i] = FLY; s.col[i] = c0; s.x[i] = 170 + i * 7; s.y[i] = 295 + (i % 2) * 8; s.vx[i] = 0; s.vy[i] = 0; s.wait2[i] = 0; }
    const before = s.score, ev = [], go = (x, y) => { step(s, x, y); ev.push(...s.ev); };
    // A '6': a stem up from below, then once round the fireflies, lifted where the stem met the circle.
    for (let y = 450; y >= 350; y -= 3.5) go(180, y);
    for (let a = 0; a <= Math.PI * 2 - 0.15; a += 0.07) go(180 + 50 * Math.sin(a), 300 + 50 * Math.cos(a));
    step(s, NaN, NaN); ev.push(...s.ev);
    return { gain: s.score - before, miss: ev.filter(e => e.type === 'miss') };
  };
  const on = trial(true), off = trial(false);
  assert.equal(on.gain, 16, 'with lift, the 6 catches four fireflies');
  assert.equal(off.gain, 0, 'without it (main), the same stroke catches nothing');
  assert.equal(on.miss.length, 0);
  // A circle too big for the 600-unit thread: its tail burns away before the finger comes round.
  const s = create(7, { ...OPTS, start: 0, lift: true }); s.kind.fill(0); const ev = [];
  for (let a = 0; a <= Math.PI * 2; a += 0.03) { step(s, 180 + 110 * Math.sin(a), 300 + 110 * Math.cos(a)); ev.push(...s.ev); }
  step(s, NaN, NaN); ev.push(...s.ev);
  const miss = ev.filter(e => e.type === 'miss');
  assert.equal(miss.length, 1, 'one miss'); assert.equal(miss[0].burnt, true, 'and it says the thread burnt');
});
// The red orb (t1, notes #341, #346, #349): orange with it breaks the ring, mint with it doubles; its level needs it.
const orbBlank = () => { const s = create(11, { ...PAGE, orb: true, single: true }); s.kind.fill(0); s.wait2.fill(0); s.mothT = 1e6; s.orbWait = 0; return s; };
check('red orb: with orange the ring breaks and scores 0; with mint only it doubles, then a new orb drifts in (constructed)', () => {
  let s = orbBlank();
  assert.deepEqual(s.def.colors, [0, 1], 'the orb level has orange and mint only');
  for (let i = 0; i < 3; i++) put(s, i, FLY, 1, 172 + i * 8, 300);
  put(s, 5, ORB, 4, 180, 312);
  let before = s.score; const ev = []; circle(s, 180, 304, 42, () => ev.push(...s.ev));
  assert.equal(s.score - before, 18, 'three mint with the orb score 2 x 9');
  assert.ok(ev.some(e => e.type === 'ring' && e.doubled), 'the ring says it was doubled');
  assert.ok(![...s.kind].includes(ORB), 'the orb is used up');
  for (let k = 0; k < ORB_BACK + 2; k++) step(s, NaN, NaN);
  assert.equal([...s.kind].filter(k => k === ORB).length, 1, 'a new orb came in');
  s = orbBlank();
  for (let i = 0; i < 3; i++) put(s, i, FLY, 0, 172 + i * 8, 300);
  put(s, 5, ORB, 4, 180, 312);
  before = s.score; const ev2 = []; circle(s, 180, 304, 42, () => ev2.push(...s.ev));
  assert.equal(s.score - before, 0, 'orange with the orb scores nothing');
  assert.ok(ev2.some(e => e.type === 'orbBreak'), 'a break, not a ring');
  assert.ok(s.scare[0] > 0 && s.scare[5] > 0, 'the fireflies scatter and the orb is thrown clear');
  assert.equal([...s.kind].filter(k => k === ORB).length, 1, 'a break does not use the orb up');
  s = orbBlank();
  for (let i = 0; i < 3; i++) put(s, i, FLY, 0, 172 + i * 8, 300);
  put(s, 5, ORB, 4, 300, 500);
  before = s.score; circle(s, 180, 300, 40);
  assert.equal(s.score - before, 9, 'orange without the orb is an ordinary ring');
  s = orbBlank();
  for (let i = 0; i < 3; i++) put(s, i, FLY, 1, 172 + i * 8, 300);
  put(s, 5, ORB, 4, 300, 500);
  before = s.score; circle(s, 180, 300, 40);
  assert.equal(s.score - before, 9, 'mint without the orb is an ordinary ring');
});
check('red orb level: hands that use the orb fill it; hands that ignore it break far more rings', () => {
  const r = orbRates();
  console.log(`     orb level full: ${orbLine(r)}`);
  // Not asserted: that ignoring the orb fails. A break costs only that ring, and a hand ignoring the orb still fills the
  // jars nearly as often (NOTES 2026-12-18); what a break should cost is t1's call.
  assert.ok(r.careful.full >= 90, 'careful with the orb fills the level');
  assert.ok(r.clumsy.full >= 75, 'a clumsy hand with the orb fills it');
  assert.ok(r.careful.doubles >= r.blind.doubles && r.clumsy.doubles > r.blindClumsy.doubles, 'the orb-aware hands double at least as often');
  assert.ok(r.blind.breaks >= 3 * Math.max(0.1, r.careful.breaks) && r.blindClumsy.breaks >= 3 * Math.max(0.1, r.clumsy.breaks), 'the hands that ignore the orb break far more rings');
});
check('endless: rounds refill the jars with a shorter dawn, and the run ends', () => {
  const rounds = [], scores = [];
  for (const seed of seeds.slice(0, 10)) {
    const s = create(seed, { ...OPTS, mode: 'endless' }), b = careful();
    let guard = 0;
    while (s.phase !== 'done' && guard++ < 60 * 60 * 20) { const p = b(s); step(s, p ? p[0] : NaN, p ? p[1] : NaN); }
    assert.equal(s.phase, 'done', 'endless run ends');
    rounds.push(s.round); scores.push(s.score);
  }
  console.log(`     careful endless: rounds mean ${mean(rounds).toFixed(1)} (min ${Math.min(...rounds)}, max ${Math.max(...rounds)}), score mean ${Math.round(mean(scores))}`);
  assert.ok(Math.min(...rounds) >= 1);
});
check('daily seeds for 30 consecutive dates give 30 distinct level sets', () => {
  const sets = new Set(), day = Date.UTC(2026, 10, 24);
  for (let d = 0; d < 30; d++) {
    const date = new Date(day + d * 86400000).toISOString().slice(0, 10), seed = dailySeed(date);
    const parts = [];
    for (let l = 0; l < NIGHT; l++) { const def = levelDef(seed, l); parts.push(def.colors.join(','), Array.from(def.pos, v => v.toFixed(2)).join(','), Array.from(def.cols).join(''), def.windDir, def.goldenAt, def.batFirst); }
    sets.add(parts.join('|'));
  }
  assert.equal(sets.size, 30);
});
check('determinism: same seed and inputs give the same final state hash', () => {
  for (const seed of seeds.slice(0, 5)) {
    const a = play(seed, careful), b = play(seed, careful);
    assert.equal(a.hash, b.hash);
  }
  assert.notEqual(play(seeds[0], careful).hash, play(seeds[1], careful).hash, 'different seeds differ');
});
// 2026-12-22: the two easier options, the still meadow and the challenges.
check('option still: fireflies hold their place while the thread is down, moths do not; with it off they move (constructed)', () => {
  const run = on => {
    const s = blank(0, 2, { ...PAGE, still: on && MUTATION !== 'still' });
    for (let k = 0; k < 6; k++) put(s, k, FLY, k % 2, 80 + 30 * k, 200 + 10 * k);
    put(s, 6, MOTH, 0, 300, 520);
    const at = () => Array.from({ length: 7 }, (_, i) => [s.x[i], s.y[i]]);
    for (let k = 0; k < 5; k++) step(s, NaN, NaN);
    const a = at(); for (let k = 0; k < 40; k++) step(s, 40 + k, 40);
    const b = at(); for (let k = 0; k < 20; k++) step(s, NaN, NaN);
    const c = at(), moved = (p, q, i) => Math.hypot(p[i][0] - q[i][0], p[i][1] - q[i][1]);
    return { held: Math.max(...[0, 1, 2, 3, 4, 5].map(i => moved(a, b, i))), moth: moved(a, b, 6), after: Math.max(...[0, 1, 2, 3, 4, 5].map(i => moved(b, c, i))) };
  };
  const on = run(true), off = run(false);
  assert.equal(on.held, 0, 'with the option, no firefly moves under a live thread');
  assert.ok(on.moth > 1, 'the moth keeps flying'); assert.ok(on.after > 0.5, 'they move again once the finger lifts');
  assert.ok(off.held > 0.5, 'without the option they move while the thread is down');
});
check('option wait, as the page sets it (fireflies, moths, bat and dawn hold while the thread is down): a hand that takes ten seconds a ring fills most levels; without it, few', () => {
  const off = slowHand({}, 2), on = slowHand({ still: MUTATION === 'wait' ? 1 : 3 }, 2);
  console.log(`     ten-second hand, 24 levels x 2: off ${off.full}% full, ${off.snaps} snaps a level; waiting ${on.full}% full, ${on.snaps} snaps`);
  assert.ok(off.full < 25, `off ${off.full}%`); assert.ok(on.full >= 85, `waiting ${on.full}%`); assert.equal(on.snaps, 0);
});
check('option long thread: the thread holds 1.5 times its length, on the short-thread level too; normal is unchanged (constructed)', () => {
  const longest = (level, scale) => { const s = blank(...level, { ...PAGE, threadScale: MUTATION === 'thread' ? 1 : scale }); let most = 0; for (let k = 0; k < 400; k++) { step(s, 10 + (k % 80) * 4.2, 60 + Math.floor(k / 80) * 60 + (k % 80) * 0.3); most = Math.max(most, s.tlen); } return most; };
  assert.ok(longest([0, 0], 1) <= THREAD + 5 && longest([0, 0], 1) > THREAD - 10);
  assert.ok(longest([0, 0], 1.5) <= THREAD * 1.5 + 5 && longest([0, 0], 1.5) > THREAD * 1.5 - 10, `long ${longest([0, 0], 1.5)}`);
  assert.ok(longest(idea('short'), 1.5) <= 420 * 1.5 + 5 && longest(idea('short'), 1.5) > 420 * 1.5 - 10);
});
// The still meadow's plain player: the best three single-colour discs, found on a grid (no strokes).
function stillDiscs(s, RMAX = 80) {
  const pts = []; for (let i = 0; i < MAXC; i++) if (s.kind[i] === FLY) pts.push([s.x[i], s.y[i], s.col[i]]);
  const rings = [];
  for (let ring = 0; ring < STILL_RINGS; ring++) {
    let best = null;
    for (let cx = 20; cx <= W - 20; cx += 6) for (let cy = 20; cy <= H - 20; cy += 6) for (let r = 30; r <= RMAX; r += 10) {
      let mask = 0, n = 0;
      for (const p of pts) { if (!p) continue; const d = Math.hypot(p[0] - cx, p[1] - cy); if (d < r - 6) { mask |= 1 << p[2]; n++; } else if (d < r + 6) mask |= 8; }
      if (n && (mask === 1 || mask === 2 || mask === 4) && (!best || n > best.n)) best = { cx, cy, r, n };
    }
    if (!best) break;
    rings.push(best);
    for (let k = 0; k < pts.length; k++) if (pts[k] && Math.hypot(pts[k][0] - best.cx, pts[k][1] - best.cy) < best.r - 6) pts[k] = null;
  }
  return rings;
}
const stillScores = n => Array.from({ length: n }, (_, i) => stillDiscs(create(stillSeed(i + 1), { ...PAGE, mode: 'still' })).reduce((t, r) => t + r.n * r.n, 0));
if (process.argv.includes('--stillbot')) { const sc = stillScores(SEEDS).sort((a, b) => a - b); console.log(`three discs on ${SEEDS} meadows: min ${sc[0]} p25 ${sc[SEEDS >> 2]} median ${sc[SEEDS >> 1]} p75 ${sc[(SEEDS * 3) >> 2]} max ${sc[SEEDS - 1]} | stars ${[0, 1, 2, 3].map(k => sc.filter(v => stillStars(v) === k).length).join('/')}`); process.exit(0); }
check('still meadow: nothing moves, no dawn, three rings end it, the score is the rings\' squares, a meadow number is one layout', () => {
  const mk = n => create(stillSeed(n), { ...PAGE, mode: 'still' }), at = s => Array.from(s.x).join() + Array.from(s.y).join();
  const s = mk(1), before = at(s), dawn = s.dawn;
  assert.equal(at(mk(1)), before, 'meadow 1 is the same meadow every time'); assert.notEqual(at(mk(2)), before);
  let moths = 0; for (let i = 0; i < MAXC; i++) if (s.kind[i] === MOTH) moths++;
  for (let k = 0; k < 300; k++) { step(s, NaN, NaN); if (MUTATION === 'meadow') s.x[0] += 0.1; }
  assert.equal(at(s), before, 'nothing moves'); assert.equal(s.dawn, dawn, 'no dawn'); assert.equal(moths, 0); assert.equal(s.ringsLeft, STILL_RINGS);
  const plan = stillDiscs(s); let want = 0;
  for (const r of plan) { want += r.n * r.n; circle(s, r.cx, r.cy, r.r); for (let k = 0; k < 40 && s.phase !== 'done'; k++) step(s, NaN, NaN); }
  for (let k = plan.length; k < STILL_RINGS; k++) { circle(s, 40, 40, 25); for (let j = 0; j < 40 && s.phase !== 'done'; j++) step(s, NaN, NaN); }
  assert.equal(s.phase, 'done'); assert.equal(s.reason, 'rings'); assert.equal(s.counts.rings, STILL_RINGS);
  assert.ok(s.score >= want * 0.6 && s.score > 0, `strokes scored ${s.score}, the discs promised ${want}`);
  assert.equal(s.score, s.counts.pure ? s.score : 0);
});
check('still meadow stars: three plain discs earn a star on most meadows and three stars on few (winding rings are for that)', () => {
  const sc = stillScores(30), st = k => sc.filter(v => stillStars(v) >= k).length / sc.length;
  console.log(`     three discs on 30 meadows: ${sc.join(' ')}`);
  assert.ok(st(1) >= 0.8, `a star on ${Math.round(100 * st(1))}%`); assert.ok(st(3) <= 0.25, `three stars on ${Math.round(100 * st(3))}%`); assert.ok(st(2) >= 0.1 && st(2) <= 0.9, `two stars on ${Math.round(100 * st(2))}%`);
});
check('challenges: 24, one per level; the tally reads the sim\'s own events (constructed)', () => {
  assert.equal(TOTAL, 24); assert.deepEqual(CHALLENGES.map(n => n.length), [8, 8, 8]);
  const st = blankTally(), s = { dawn: 600, dawnMax: 1200 };
  for (const e of [{ type: 'ring', n: 4, gold: 0 }, { type: 'ring', n: 7, gold: 1, called: true }, { type: 'mixed' }, { type: 'snap' }, { type: 'thorn' }, { type: 'eat' }, { type: 'eat' }]) tally(st, e, s);
  assert.equal(earned(0, 7, st), false, 'nothing is earned before the level ends');
  tally(st, { type: 'end', full: true }, s);
  assert.deepEqual({ ...st }, { best: 7, pure: 2, mixed: 1, snaps: 1, thorns: 1, called: 1, eaten: 2, gold: 1, full: true, left: 0.5, done: true });
  assert.equal(earned(0, 7, st), true, 'night 1 level 8 asks for a ring of 7'); assert.equal(earned(0, 0, st), false, 'and level 1 for a ring of 8'); assert.equal(earned(0, 1, st), false, 'a mixed ring loses "no mixed ring"'); assert.equal(earned(0, 6, st), true, 'the golden one');
  assert.equal(earned(0, 0, { ...st, full: false }), false, 'jars not full: no challenge');
});
check('challenges: each is reachable (some hand earns it on 15% of seeds or more) and none is automatic (some hand under 85%)', () => {
  if (MUTATION === 'challenge') for (const n of CHALLENGES) for (const c of n) if (c[0] === 'ring') c[1] = 40;
  const rows = survey(16), bad = [];
  console.log('     ' + rows.map(r => `${r.id} ${Math.max(pct(r.careful, x => x.got), pct(r.big, x => x.got))}/${pct(r.clumsy, x => x.got)}`).join(' · '));
  for (const r of rows) { const all = ['careful', 'big', 'clumsy'].map(h => pct(r[h], x => x.got)), top = Math.max(...all), low = Math.min(...all); if (top < 15) bad.push(`${r.id} best hand ${top}%`); if (low > 85) bad.push(`${r.id} every hand ${low}% or more`); }
  assert.deepEqual(bad, []);
});
// Parity: with no new options, the rules are main's (a6693b00) step for step. The digests were taken from main's sim.js.
const MAIN = { nights: '6b475af2', endless: '33afed55', single: 'b6a972e7', daily: 'ee1491b0' };
check('parity: with the new options off, nights, endless, single levels and dailies match main exactly', () => {
  const run = (seed, bot, opts) => { const s = create(seed, opts), b = bot(); let guard = 0; while (s.phase !== 'done' && guard++ < 60 * 60 * 20) { const p = b(s); step(s, p ? p[0] : NaN, p ? p[1] : NaN); } return `${hashState(s)}:${s.score}:${s.cleared}:${s.wicks}`; };
  const day = Date.UTC(2026, 10, 24), dates = Array.from({ length: 30 }, (_, d) => new Date(day + d * 86400000).toISOString().slice(0, 10));
  const got = {
    nights: hashString(seeds.slice(0, 10).flatMap(seed => [careful, greedy, idle].map(b => run(seed, b, {}))).join('|')).toString(16),
    endless: hashString(seeds.slice(0, 5).map(seed => run(seed, careful, { mode: 'endless' })).join('|')).toString(16),
    single: hashString(LEVELS.flatMap((_, l) => seeds.slice(0, 3).map(seed => run(seed, careful, { start: l, single: true }))).join('|')).toString(16),
    daily: hashString(dates.map(d => run(dailySeed(d), careful, {})).join('|')).toString(16),
  };
  console.log(`     digests ${JSON.stringify(got)}`);
  assert.deepEqual(got, MAIN);
});
check('page parity: under the page rules every night, endless, the orb level and the dailies play step for step as on 2026-12-22', () => {
  if (MUTATE || MUTATION) return;
  assert.deepEqual(pagePin(), PAGE_PIN);
});
console.log(`${failures ? `${failures} check(s) failed` : 'all checks passed'} in ${((performance.now() - t0) / 1000).toFixed(1)} s${MUTATE ? ' (mutated rules: mixed rings score)' : MUTATION ? ` (mutated: ${MUTATION})` : ''}`);
if (MUTATE || MUTATION) {
  if (failures) console.log('mutation caught: an assertion failed, as it should');
  else console.log('mutation NOT caught');
  process.exitCode = failures ? 0 : 1;
} else process.exitCode = failures ? 1 : 0;
