// Proves the rules: node bots.mjs  (exits non-zero on any failure)
//  1. determinism: the generator, the route walk and the daily village give the same result twice;
//     the hand-made teaching levels 1 to 3 are unchanged (a hash);
//  2. small hand-made cases for each newer element (one-way lane, gate and bell ringer, keeper), next to the
//     older rules (U-turn, sleepy, timid, parrot, loops);
//  3. every shipped level is solvable; its stored shortest length is the solver's; a brute-force search
//     that uses only walk() (the route checker the page uses) agrees with the solver on the shortest
//     length and on the number of routes up to two hops longer; the same on random villages with every element;
//  4. after level 3, no shortest-by-distance path solves the level, and each level's new idea matters;
//  5. bots: the solver bot wins every level with 3 stars; a do-nothing bot never wins; a random bot that
//     wanders along paths (three sends a level, like a player before the hint) wins clearly less;
//  6. daily villages: each one generates, is solvable, and is the same on a second run, for every tier;
//  7. the ramp, chapter by chapter;
//  8. after the keeper's teaching level, no keeper starts with the listener's news;
//  9. after the teaching levels, no decoy bells, keepers, parrots, timid or sleepy villagers or gates, and no forced filler;
// 10. the hub refresh (2026-11-29): random routing does not win, a player who only looks one step ahead (sim.js greedy)
//     rarely wins, and on each level of a news-changing kind the best route meets one who really changes the news;
// 11. More villages (2026-11-29): every village generates, is the same twice, is solvable with 3 stars by the
//     solver, never by doing nothing or by a straight path, never by the one-step player; the curve rises from
//     level 60 (shortest route up, random wins down) and keeps going far past it; a flat spec fails the same test.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { nearest } from '../kit/keys.js';
import { WIDE, BOARD_HALF } from './art.js';
import { LEVELS, CHAPTERS } from './levels.js';
import { walk, refuse, solve, straightPaths, essential, generate, daily, dailySeed, wander, stars, rng, step, startState, lane,
  DAILY_SPEC, DAILY_TIERS, KINDS, ONEWAY, GATE_OPEN, GATE_SHUT, tierFor, decoys, filler, greedyRate, same,
  moreVillage, moreSpec, moreSeed, wanderRate } from './sim.js';

const t0 = Date.now();
// Time limits are in this process's own processor time, not clock time: on a busy machine the clock ran for 46 minutes
// while the bots used 46 s, and the three clock limits below were the only failures (2026-12-22, lab-0oa).
const cpuMs = () => process.cpuUsage().user / 1000;
const OPENING_HASH = '239f4f3b079579d1f33ba032ed3dea2cde915bb6e92cdac2af70351221c27f08';
let failures = 0;
const fail = text => { failures++; console.log('FAIL ' + text); };
const check = (ok, text) => { if (!ok) fail(text); };

// A tap on a villager already on the route cuts the route back to them, at the 14-hop limit too (2026-12-22 review:
// a refusal there kept all 14 hops on this daily, where the page had always cut back to [0,7,3,2,6]).
{
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const tapCode = html.slice(html.indexOf('function tap(v) {'), html.indexOf('// Keys: arrows move a ring'));
  const lv = daily(dailySeed(2026, 12, 22), LEVELS[20], 2), drawn = [0, 7, 3, 2, 6, 4, 7, 3, 2, 7, 3, 2, 7, 3, 2];
  check(walk(lv, drawn).valid && drawn.length === 15, 'the 2026-12-22 tier-2 daily takes the 14-hop route of the review');
  const ctx = { level: lv, walk, refuse, drawn, tone: () => {}, SCALE: Array(20).fill(1), react: [] };
  const after = runInNewContext('var route = drawn, trail = walk(level, route), cut = null, finger = null, entered = -1, said = null;'
    + 'function setRoute(r) { route = r; trail = walk(level, route); } function enter(v) { entered = v; } function refused(v, why) { said = why; }'
    + tapCode + '; tap(6); ({ route, entered, said })', ctx);
  check(after.route.join() === '0,7,3,2,6' && after.entered === -1 && after.said === null, `at 14 hops a tap on a villager on the route cuts back to them: ${JSON.stringify(after)}`);
}

// Run page handlers without a browser. Each context represents a tab with its own cached state.
const crowdedDaily = daily(dailySeed(2026, 12, 22), LEVELS[20], 3);
{
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const part = (start, end) => html.slice(html.indexOf(start), html.indexOf(end, html.indexOf(start)));
  for (const [W, H] of [[390, 664], [412, 839], [500, 700]]) {
    const ctx = { W, H, innerHeight: H, WIDE, BOARD_HALF, safe: { l: 0, r: 0, t: 0, b: 0 },
      level: LEVELS[1], nearest, lane, hintBox: { style: {} } };
    runInNewContext('var pos, R, keyAt;' + part('function layout()', '// ---------------------------------------------------------------- game state')
      + part('function moveRing(', "canvas.addEventListener('pointermove'") + part('let hintLeft', 'const help = firstHint')
      + 'layout();', ctx);
    const pick = (from, d) => { ctx.keyAt = from; return ctx.moveRing(d); };
    const { from, to } = ctx.level, right = pick(from, [1, 0]);
    check(pick(from, [-1, 0]) === 2 && right === 3 && pick(right, [0, -1]) === to, `village 2: both painters and the listener reachable at ${W}×${H}`);
    check([2, 3].includes(pick(from, [0, -1])) && [2, 3].includes(pick(to, [0, 1])), `village 2: vertical arrows stop at a painter at ${W}×${H}`);

    // Check the kit's four dots and the hand at both ends of the drag against check.mjs's villager bounds.
    ctx.level = crowdedDaily;
    ctx.layout();
    for (const reduced of [false, true]) {
      ctx.reduced = reduced;
      const y = H - ctx.hintBottom(), x = runInNewContext('hintLeft', ctx);
      const scale = Number(ctx.hintBox.style.transform.match(/scale\((.+)\)/)[1]);
      const parts = [-57, -19, 19, 57].map((cx, i) => [cx, i % 2 ? -16 : 16, 9, 9]);
      if (reduced) parts.push([0, -58, 90, 22], [22, 39, 20, 26]);
      else parts.push([-54, 39, 20, 26], [60, 7, 20, 26], [-43, 67, 22, 28], [71, 35, 22, 28]);
      for (const [cx, cy, w, h] of parts) {
        const dx = x + cx * scale, dy = y + cy * scale;
        check(dx >= w * scale && dx <= W - w * scale && dy >= h * scale && dy <= H - h * scale, 'daily hint stays on screen');
        check(!ctx.pos.some(p => Math.abs(dx - Math.round(p.x)) < ctx.R * 1.15 + w * scale
          && dy + h * scale > Math.round(p.y) - ctx.R * 1.25 && dy - h * scale < Math.round(p.y) + ctx.R * 1.85),
          `2026-12-22 tier 3: hint clears villagers at ${W}×${H} (reduced motion ${reduced})`);
      }
    }
  }
  const noop = () => {};
  const callbacks = {};
  const $ = id => ({ addEventListener: (_, callback) => { callbacks[id] = callback; }, click: () => callbacks[id]() });
  const snd = { unlock: noop, release: noop, hold: noop };
  let saved = {}, failWrite = false;
  const tab = () => ({ readJson: (_, fallback) => structuredClone(saved ?? fallback), structuredClone,
    writeJson: (_, value) => { if (failWrite) { failWrite = false; return false; } saved = structuredClone(value); return true; }, $, snd, tone: noop, word: x => x, paused: false });
  const saveCode = part("const KEY = 'grapevine-save'", '// More villages, the endless run');
  const staleSoundTab = { ...tab(), mus: { draw: noop } };
  runInNewContext(saveCode + part('const soundLabel', "$('sound2').addEventListener"), staleSoundTab);
  const outcomes = [];
  let frames = 0, sendsAfterWin = 0;
  const state = { ...tab(), PACE: {}, SCALE: [], set: { get: noop }, level: LEVELS[0], winningRoute: solve(LEVELS[0]).best, walk,
    checkpoint: noop, starsFor: stars, pos: [{}, {}, {}], R: 1, burst: noop, COLOUR: [], setTimeout: noop, CHAPTERS, LEVELS,
    rec: { end: outcome => outcomes.push(outcome), event: () => { sendsAfterWin++; } }, performance: { now: () => 0 }, draw: noop, updateBoardCue: noop,
    requestAnimationFrame: () => { frames++; }, showEnd: () => { if (!state.level.min) throw Error('result needs its level'); } };
  runInNewContext(saveCode + part('const DT =', 'const next =') + part('function send()', 'function miss(')
    + part('function tick()', '// ---------------------------------------------------------------- drawing') + part('function pause()', "$('pause').addEventListener")
    + part('const replay =', "$('next').addEventListener")
    + '\nfunction show(name) { screen = name; if (name === "menu") level = null; }'
    + '\nroute = sentRoute = winningRoute; trail = walk(level, route); screen = "play";'
    + '\nfunction tryLateSend() { send(); sending = null; }', state);
  saved = { sound: true, best: { 1: 3 }, opened: 2 };
  $('sound').click();
  check(saved.opened === 2 && saved.best[1] === 3 && saved.sound === false, 'sound changes preserve another tab’s campaign progress');
  saved = { sound: false, best: { 1: 3, 2: 3 }, opened: 3 };
  state.win();
  check(saved.opened === 3 && saved.best[2] === 3 && saved.sound === false, 'a stale replay preserves new progress and the sound preference');
  // One failed write between two wins: the next reread must not drop the unsaved win.
  saved = { sound: false, best: { 1: 3 }, opened: 2 };
  failWrite = true;
  runInNewContext('index = 1; win();', state);
  runInNewContext('index = 2; win(); index = 0;', state);
  check(saved.best[2] === 3 && saved.best[3] === 3 && saved.opened === 4, 'a failed write keeps its win for the next save: ' + JSON.stringify(saved));
  // Open and win a daily on a fresh tab. Practice must leave even an older campaign save untouched.
  for (const [day, late, seed, tierOverride, practice] of [
    ['2026-12-11', false, 0, null, true], ['2026-12-11', true, null, 3, false],
    ['2026-12-12', false, null, 0, true], ['2026-12-12', true, null, 3, true],
    ['2026-12-12', false, 1, 2, true], ['2026-12-12', false, 0, null, true],
    ['2026-12-12', false, null, null, false],
  ]) {
    saved = { best: { 1: 1 }, opened: 31, daily: {} };
    if (seed === null && tierOverride === null) saved.dailyTier = { [day]: 3 };
    const before = JSON.stringify(saved);
    const ctx = { ...state, day, playedLate: late, urlSeed: seed, urlTier: tierOverride, tierFor, streak: () => 1 };
    const openedTier = runInNewContext(saveCode + part('const DT =', 'const next =')
      + part('function dailyTier(', 'function begin(') + part('function win()', 'function miss(')
      + "\nmode = 'daily'; dailyKey = day; late = playedLate; tier = dailyTier(day); sentRoute = winningRoute; win(); tier;", ctx);
    check(openedTier === (tierOverride ?? (seed === null ? 3 : 0)), 'a URL override or saved pin opens the expected tier');
    if (day === '2026-12-11' && seed !== null) {
      check(saved.dailyTier?.[day] === 0 && saved.daily[day] === undefined && saved.dailyHops[day] === undefined
        && saved.best[1] === 1 && saved.bestStreak === 0, 'an older seeded visit only pins the official tier');
      saved.opened = 32; // another tab unlocks tier 1 before the first official play
      ctx.urlSeed = null;
      check(runInNewContext('dailyTier(day)', ctx) === 0, 'the older official board keeps tier 0 after campaign progress');
    } else if (practice) {
      check(JSON.stringify(saved) === before, `practice preserves the whole save (day ${day}, late ${late}, seed ${seed}, tier ${tierOverride}): ${JSON.stringify(saved)}`);
    } else {
      check(saved[late ? 'dailyLate' : 'daily'][day] === 3 && saved.dailyHops[day] === state.winningRoute.length - 1
        && (late || (saved.bestStreak === 1 && saved.dailyTier[day] === 3)), `an official solve records its stars and hops on ${day}`);
    }
  }
  outcomes.splice(1); // keep the first win's record for the exit check below
  state.tryLateSend();
  check(sendsAfterWin === 0, 'a late pointer release cannot send a second delivery after winning');
  state.pause();
  $('toMenu').click();
  try { for (let ms = 250; ms <= 1500; ms += 250) state.frame(ms); }
  catch (error) { fail(`exiting a victory breaks the frame loop (${error.message})`); }
  check(frames === 6 && outcomes.join(',') === 'won', 'exiting a victory keeps the frame loop and records only the win');

  for (const style of ['', 'b', 'quiet']) {
    const anchor = style ? null : { dataset: {} };
    let replaced = false;
    const notice = { dataset: style ? { style } : {}, querySelector: () => anchor, replaceChildren: () => { replaced = true; } };
    try {
      runInNewContext(part('const notice = rec.notice', '// ---------------------------------------------------------------- canvas'), {
        $, document: { createElement: () => ({}) }, rec: { notice: () => notice, toggle: noop },
      });
      check(replaced === !style, `recording notice ${style || 'default'} retains its controls`);
    } catch (error) { fail(`recording notice ${style || 'default'} stops startup (${error.message})`); }
  }

  // Refusal cues: a vine at the hop limit says so; a shut gate on a board with no bell does not promise one.
  {
    const cueBox = { textContent: '' };
    const ctx = { $: () => cueBox, word: x => x, tone: noop, reduced: true, shake: 0, route: [0, 1], refuseT: [0, 0, 0], laneFlash: null, refusal: null, lesson: null,
      level: { nodes: [{ kind: 'teller' }, { kind: 'painter' }, { kind: 'listener' }] } };
    runInNewContext('var laneFlash, refusal, lesson, shake;' + part('let lastRefused', '// ---------------------------------------------------------------- input'), ctx);
    runInNewContext("refused(2, 'long')", ctx);
    check(cueBox.textContent === 'tooLong', 'a refusal at the hop limit names the limit: ' + cueBox.textContent);
    runInNewContext("refused(1, 'shut')", ctx);
    check(cueBox.textContent === 'gateShutNoBell', 'a shut gate on a board with no bell does not promise a bell: ' + cueBox.textContent);
    ctx.level.nodes[1].kind = 'bell';
    runInNewContext("lastRefused = -1; refused(1, 'shut')", ctx);
    check(cueBox.textContent === 'gateShut', 'a shut gate with a bell on the board names the bell');
  }
  // Village 26's shortest route visits parrot 3 twice: during the delivery its badge shows the visit reached so far.
  {
    const lv = LEVELS[25], best = solve(lv).best, parrot = best.find((v, k) => lv.nodes[v].kind === 'parrot' && best.indexOf(v) !== best.lastIndexOf(v));
    const ctx = { route: best, trail: walk(lv, best), sending: null };
    runInNewContext(part('function parrotCopy', 'function person('), ctx);
    const first = best.indexOf(parrot), second = best.lastIndexOf(parrot);
    ctx.sending = { i: first };
    const atFirst = runInNewContext(`parrotCopy(${parrot})`, ctx);
    ctx.sending = { i: second };
    const atSecond = runInNewContext(`parrotCopy(${parrot})`, ctx);
    check(parrot !== undefined && atFirst === (ctx.trail.changes[first - 1] ?? null) && atSecond === ctx.trail.changes[second - 1] && atFirst !== atSecond,
      `a parrot's badge follows the delivery (${best.join('→')}: ${atFirst}, ${atSecond})`);
  }
  // Village 36 has one reachable outcome, so no wrong delivery can earn the hint: asking in Pause offers it; "never" still hides it.
  {
    check(solve(LEVELS[35], { any: true }).size === 1, 'village 36 has a single reachable outcome');
    let hintsSetting = '3';
    const ctx = { set: { get: () => hintsSetting } };
    runInNewContext('var fails = 0, asked = false;' + part('const hintDue', 'function arrive('), ctx);
    const due = code => runInNewContext(code + '; hintDue()', ctx);
    check(!due('asked = false') && due('asked = true'), 'asking for a hint in Pause offers it before any wrong delivery');
    hintsSetting = 'off';
    check(!due('asked = true'), 'hints set to never stay hidden after asking');
  }
  // Lifting off the listener leaves the vine; lifting on it sends.
  {
    let sent = 0;
    const ctx = { screen: 'play', paused: false, sending: null, route: [0, 2], level: { to: 2 }, R: 20, send: () => sent++,
      nodeAt: (x, y) => Math.hypot(x - 100, y - 100) < 32 ? 2 : -1, finger: null };
    runInNewContext('var finger;' + part('const lift =', "canvas.addEventListener('pointerup'"), ctx);
    runInNewContext('finger = { id: 1, reached: true }; lift({ pointerId: 1, clientX: 180, clientY: 100 })', ctx);
    check(sent === 0, 'a finger lifted 80 px past the listener does not send');
    runInNewContext('finger = { id: 1, reached: true }; lift({ pointerId: 1, clientX: 104, clientY: 100 })', ctx);
    check(sent === 1, 'a finger lifted on the listener sends');
  }

  const today = () => '2026-12-02', yesterday = '2026-12-01';
  const started = [];
  const daily = { today, $, nextDayFrom: () => yesterday,
    dailyOpen: () => true, begin: (_, mode, day) => started.push(`${mode}:${day}`),
    query: new URLSearchParams('daily=1'), screen: 'menu', save: { daily: { [today()]: 3 }, dailyLate: {} } };
  runInNewContext(part('const dailyTarget', 'const openTo') + part("$('daily').addEventListener", "$('more').addEventListener")
    + part("if (query.get('daily')", 'requestAnimationFrame(frame);\n</script>'), daily);
  $('daily').click();
  check(started.join(',') === `daily:${today()},daily:${yesterday}`, 'Today reopens today’s solved village while the menu offers catch-up');
}
if (process.argv.includes('--page')) {
  if (!failures) console.log('Grapevine page handler checks passed');
  process.exit(failures ? 1 : 0);
}

// 1. Determinism, and chapter 1 as it was.
{
  const a = generate(424242, DAILY_SPEC), b = generate(424242, DAILY_SPEC);
  check(JSON.stringify(a) === JSON.stringify(b), 'generate is deterministic');
  const lv = LEVELS[10], route = solve(lv).best;
  check(JSON.stringify(walk(lv, route)) === JSON.stringify(walk(lv, route)), 'walk is deterministic');
  const r1 = rng(7), r2 = rng(7);
  check([1, 2, 3, 4].every(() => r1() === r2()), 'rng is deterministic');
  // Levels 4 to 60 were picked again on one difficulty gradient in the hub refresh (make-levels.mjs); the three
  // hand-made opening lessons stay as they were.
  const hash = createHash('sha256').update(JSON.stringify(LEVELS.slice(0, 3))).digest('hex');
  check(hash === OPENING_HASH, `levels 1 to 3 unchanged (hash ${hash.slice(0, 12)})`);
  check(CHAPTERS.length === 3 && CHAPTERS[CHAPTERS.length - 1][1] === LEVELS.length, 'chapters cover every level');
}

// 2. Small cases for the newer elements. Villagers: 0 teller, 1 listener, then the ones each case needs.
{
  const M = (s, c, n = 1) => ({ s, c, n });
  const lv = (nodes, edges, start = M(0, 2), want = M(0, 0)) => ({
    nodes: [{ kind: 'teller' }, { kind: 'listener' }, ...nodes].map((n, i) => ({ x: 0, y: 0, ...n })), edges, from: 0, to: 1, start, want,
  });
  const reason = (level, route) => walk(level, route).reason;
  // One-way lane: 2 -> 1 only. Going 0, 2, 1 is fine; 1 cannot be left anyway, so test 3 -> 2 against a lane 2 -> 3.
  const lane = lv([{ kind: 'paint', arg: 0 }, { kind: 'honest' }], [[0, 2], [2, 3, ONEWAY], [0, 3], [3, 1]]);
  check(reason(lane, [0, 3, 2]) === 'oneway', 'one-way: a lane cannot be walked against its direction');
  check(walk(lane, [0, 2, 3, 1]).correct, 'one-way: with the lane, the route works');
  check(solve(lane).min === 3 && solve(lane, { twoWay: true }).min === 3, 'one-way: solver');
  // Gate and bell: the gate 3-1 starts shut; the bell 2 swaps it.
  const gate = lv([{ kind: 'bell' }, { kind: 'paint', arg: 0 }], [[0, 2], [0, 3], [2, 3], [3, 1, GATE_SHUT]]);
  check(reason(gate, [0, 3, 1]) === 'shut', 'gate: a shut gate stops the route');
  check(walk(gate, [0, 2, 3, 1]).correct, 'gate: the bell opens it');
  check(solve(gate).min === 3 && essential(gate, 'bell'), 'gate: the bell matters');
  // Two rings shut it again: bell, other bell, then the gate.
  const twice = lv([{ kind: 'bell' }, { kind: 'bell' }, { kind: 'paint', arg: 0 }], [[0, 2], [2, 3], [3, 4], [2, 4], [4, 1, GATE_SHUT]]);
  check(reason(twice, [0, 2, 3, 4, 1]) === 'shut' && walk(twice, [0, 2, 4, 1]).correct, 'gate: a second bell shuts it again');
  // An open gate that a bell shuts.
  const open = lv([{ kind: 'bell' }, { kind: 'paint', arg: 0 }], [[0, 2], [2, 3], [0, 3, GATE_OPEN], [3, 1]]);
  check(walk(open, [0, 3, 1]).correct && reason(open, [0, 2, 3, 0]) !== null, 'gate: an open gate lets the route through');
  // Keeper: hands on what they hold, keeps the new news; through a loop they hand back the teller's news.
  const keep = lv([{ kind: 'keeper', memo: M(3, 3, 2) }, { kind: 'more' }, { kind: 'honest' }], [[0, 2], [2, 3], [3, 4], [4, 2], [2, 1]], M(1, 1), M(1, 1, 1));
  const w1 = walk(keep, [0, 2, 1]);
  check(w1.msgs[1].s === 3 && w1.msgs[1].n === 2 && w1.memos[1][0] === 16 * 1 + 4 * 1 + 0, 'keeper: hands on the old news and keeps the new');
  const w2 = walk(keep, [0, 2, 3, 4, 2, 1]);
  check(w2.correct, 'keeper: after a loop, hands back the news they kept');
  check(solve(keep).min === 5 && essential(keep, 'keeper'), 'keeper: solver finds the loop');
  // A parrot after a keeper repeats nothing; a timid villager after a keeper judges the keeper's news.
  const pk = lv([{ kind: 'keeper', memo: M(0, 0) }, { kind: 'parrot' }, { kind: 'timid' }], [[0, 2], [2, 3], [3, 1], [2, 4], [4, 1]], M(0, 2), M(0, 0));
  check(walk(pk, [0, 2, 3, 1]).correct && walk(pk, [0, 2, 3, 1]).changes[2] === 0, 'keeper then parrot: the parrot repeats nothing');
  check(reason(pk, [0, 2, 4]) === 'red', 'keeper then timid: the timid villager refuses the red news the keeper handed on');
  // A sleepy keeper speaks once.
  const sk = lv([{ kind: 'keeper', memo: M(0, 0), once: true }, { kind: 'honest' }, { kind: 'honest' }], [[0, 2], [2, 3], [3, 4], [4, 2], [2, 1]]);
  check(reason(sk, [0, 2, 3, 4, 2]) === 'asleep', 'sleepy keeper: goes home after speaking');
  // U-turn rule stays: 0, 2, 3, 2 is a U-turn.
  check(reason(keep, [0, 2, 3, 2]) === 'back', 'U-turns are still refused');
  // step and walk agree.
  const s = step(gate, step(gate, startState(gate), 2), 3);
  check(s.phase === 1 && s.node === 3, 'step: the bell parity rides along');
}

// 3 and 4. Every level.
function brute(level, limit) {
  // Count solving routes by length using only walk(): extend each valid prefix by every villager.
  const counts = [];
  const go = route => {
    const w = walk(level, route);
    if (!w.valid) return;
    if (w.arrived) { if (w.correct) counts[route.length - 1] = (counts[route.length - 1] || 0) + 1; return; }
    if (route.length - 1 >= limit) return;
    for (let v = 0; v < level.nodes.length; v++) go([...route, v]);
  };
  go([level.from]);
  return counts;
}
const agrees = (level, what) => {
  const sol = solve(level);
  const counts = brute(level, sol.min + 2);
  const bruteMin = counts.findIndex(c => c > 0), bruteUpTo = counts.reduce((a, c, h) => a + (h <= sol.min + 2 ? c || 0 : 0), 0);
  check(bruteMin === sol.min, `${what}: brute-force shortest ${bruteMin} = solver ${sol.min}`);
  check(bruteUpTo === sol.countUpTo, `${what}: brute-force routes up to +2 ${bruteUpTo} = solver ${sol.countUpTo}`);
};
const randomBot = (level, r) => { const res = wander(level, r); return res.won ? { ...res, stars: stars(res.hops, level.min) } : res; };
const chapterOf = n => CHAPTERS.findIndex(([a, b]) => n >= a && n <= b) + 1;
const HANDMADE = new Set([1, 2, 3, 31, 36, 46]);

const rows = [], rates = [], greedy = [];
let solverStars = 0, randomStars = 0, randomWins = 0, randomTrials = 0, straightWins = 0;
LEVELS.forEach((level, i) => {
  const n = i + 1, sol = solve(level);
  check(sol.solvable, `level ${n} solvable`);
  if (!sol.solvable) return;
  check(sol.min === level.min, `level ${n} stored shortest ${level.min} = solver ${sol.min}`);
  check(walk(level, sol.best).correct, `level ${n} solver route is correct by walk()`);
  solverStars += stars(sol.best.length - 1, level.min);
  agrees(level, `level ${n}`);
  const straightOk = straightPaths(level).some(p => walk(level, p).correct);
  if (straightOk) straightWins++;
  if (!HANDMADE.has(n) || n === 31 || n === 36) check(!straightOk, `level ${n}: no shortest-by-distance path solves it`);
  for (const idea of [level.must, ...(level.also ?? [])].filter(Boolean)) check(essential(level, idea), `level ${n}: the new idea (${idea}) matters`);
  const r = rng(n * 31);
  let wins = 0, starSum = 0;
  const trials = 400;
  for (let t = 0; t < trials; t++) { const res = randomBot(level, r); if (res.won) { wins++; starSum += res.stars; } }
  randomWins += wins; randomTrials += trials; rates[n] = wins / trials;
  greedy[n] = greedyRate(level, n * 17);
  randomStars += starSum;
  const lanes = level.edges.filter(e => e[2] === ONEWAY).length, gates = level.edges.filter(e => e[2] >= 2).length;
  rows.push({ n, ch: chapterOf(n), name: level.name, villagers: level.nodes.length, paths: level.edges.length, lanes, gates, min: sol.min, shortest: sol.countMin, upTo2: sol.countUpTo,
    straight: straightOk ? 'solves' : 'fails', random: (100 * wins / trials).toFixed(0) + '%', oneStep: (100 * greedy[n]).toFixed(0) + '%', newIdea: [level.must ?? (n <= 3 ? 'paint' : 'mix'), ...(level.also ?? [])].join('+') });
});

// Random villages with every element: the solver and the brute-force walk() agree.
{
  let n = 0;
  for (let seed = 1; n < 40 && seed < 4000; seed += 37) {
    const lv = generate(seed, { ...DAILY_TIERS[3], gates: [1, 2], oneway: [1, 2], put: { bell: [1, 1], keeper: [1, 2] }, hops: [3, 7], straight: false, maxMin: 0 }, 20);
    if (!lv) continue;
    n++; agrees(lv, `random village ${seed}`);
  }
  check(n >= 30, `random villages with every element: ${n} made`);
}

// 5. A do-nothing bot sends the teller's message without a route; it must never be what the listener wants.
const nothingWins = LEVELS.filter(level => walk(level, [level.from]).correct || (level.start.s === level.want.s && level.start.c === level.want.c && level.start.n === level.want.n)).length;
check(nothingWins === 0, 'the do-nothing bot never wins');

// 6. Daily villages: a year at tier 0 (the village every player has had since the start), and a sample of days for
//    each newer tier. The browser makes one on a tap, so the slowest one is timed.
const dailyRows = [];
for (let tier = 0; tier < DAILY_TIERS.length; tier++) {
  let ok = 0, lower = 0, fallback = 0, slow = 0, days = 0, matters = 0;
  const mins = [];
  const day = new Date(2026, 0, 1);
  for (let d = 0; d < 365; d += tier ? 2 : 1) {
    day.setTime(new Date(2026, 0, 1 + d).getTime());
    const seed = dailySeed(day.getFullYear(), day.getMonth() + 1, day.getDate());
    const t = cpuMs(), a = daily(seed, LEVELS[20], tier); slow = Math.max(slow, Math.round(cpuMs() - t));
    const b = daily(seed, LEVELS[20], tier);
    days++;
    if (a === LEVELS[20]) fallback++;
    else if (a.tier !== undefined) lower++;
    const must = DAILY_TIERS[a.tier ?? tier].must;
    if (!must || essential(a, must)) matters++;
    const sol = solve(a);
    if (sol.solvable && JSON.stringify(a) === JSON.stringify(b) && straightPaths(a).every(p => !walk(a, p).correct)) ok++;
    else fail(`daily tier ${tier} ${day.toDateString()} (seed ${seed})`);
    mins.push(sol.min);
  }
  dailyRows.push({ tier, opensAt: tierFor(0) === tier ? 'level 1' : `level ${[1, 32, 37, 47][tier]}`, days, ok, newIdeaMatters: matters, lowerTier: lower, fallback, shortest: `${Math.min(...mins)}-${Math.max(...mins)}`, mean: (mins.reduce((x, y) => x + y, 0) / mins.length).toFixed(1), slowestMs: slow });
  check(matters >= days * 0.95, `daily tier ${tier}: the tier's new idea matters on ${matters} of ${days} days`);
  check(slow < 1500, `daily tier ${tier}: slowest village made in ${slow} ms`);
}
check(tierFor(1) === 0 && tierFor(31) === 0 && tierFor(32) === 1 && tierFor(37) === 2 && tierFor(47) === 3 && tierFor(61) === 3, 'daily tiers open in order');

console.table(rows);
console.table(dailyRows);
const avg = list => (list.reduce((a, b) => a + b, 0) / list.length);
console.log(`solver bot: won ${LEVELS.length}/${LEVELS.length} levels, ${solverStars}/${3 * LEVELS.length} stars`);
console.log(`random bot (three sends a level): won ${(100 * randomWins / randomTrials).toFixed(1)}% of ${randomTrials} level attempts, ${(randomStars / randomTrials).toFixed(2)} stars per attempt (solver: 3.00)`);
console.log(`do-nothing bot: won ${nothingWins}/${LEVELS.length}`);
console.log(`levels a shortest-by-distance path solves: ${straightWins} (only levels 1 to 3 and the keeper's first level, 46, may)`);

// 7. The ramp, on the random bot's win rate, leaving out the hand-made teaching levels. The levels form a sawtooth
//    (make-levels.mjs `relief`): the first level of each idea is a breather, at most BREATHER easier than the group
//    before it; every other level is within RAMP_TOL of the median of its non-breather neighbours (two each side in
//    its chapter; levels 4 to 7 are the warm-up and only need to stay under WARMUP_MAX); and each group is no easier on average than the group before, give or take RAMP_STEP. A chapter's
//    first group may be easier than the last group before it by at most CHAPTER_STEP.
const RAMP_TOL = 0.12, RAMP_STEP = 0.05, CHAPTER_STEP = 0.1, BREATHER = 0.25, WARMUP_MAX = 0.5;
for (let n = 4; n <= 7; n++) check(rates[n] <= WARMUP_MAX, `warm-up level ${n}: random routing wins ${(100 * rates[n]).toFixed(0)}% (at most ${100 * WARMUP_MAX}%)`);
const BREATHERS = new Set([4, 7, 10, 13, 16, 19, 22, 25, 28, 32, 37, 41, 47, 51, 56]);
const GROUPS = [
  Array.from({ length: 9 }, (_, i) => [4 + 3 * i, 6 + 3 * i]),
  [[32, 35], [37, 40], [41, 45]],
  [[47, 50], [51, 55], [56, 60]],
];
const range = ([a, b]) => Array.from({ length: b - a + 1 }, (_, k) => a + k);
const median = list => { const l = [...list].sort((a, b) => a - b); return l.length % 2 ? l[(l.length - 1) / 2] : (l[l.length / 2 - 1] + l[l.length / 2]) / 2; };
let lastMean = null;
GROUPS.forEach((groups, c) => {
  // group averages leave out the breather, which has its own bound below (set after the 2026-11-29 run showed
  // level 25's breather alone lifting its group 5 points over the sleepy levels)
  const means = groups.map(g => avg(range(g).filter(n => !BREATHERS.has(n)).map(n => rates[n])));
  const plain = groups.flatMap(range).filter(n => !BREATHERS.has(n));
  plain.forEach((n, i) => {
    if (n < 8) return;
    const med = median(plain.slice(Math.max(0, i - 2), i + 3).map(k => rates[k]));
    check(Math.abs(rates[n] - med) <= RAMP_TOL, `ramp: level ${n} random win ${(100 * rates[n]).toFixed(0)}% is within ${100 * RAMP_TOL} points of its neighbours' median ${(100 * med).toFixed(0)}%`);
  });
  groups.forEach(([a], i) => {
    const before = i ? means[i - 1] : lastMean;
    if (before !== null) check(rates[a] <= before + BREATHER, `ramp: breather level ${a} random win ${(100 * rates[a]).toFixed(0)}% is at most ${100 * BREATHER} points easier than the group before (${(100 * before).toFixed(0)}%)`);
  });
  means.forEach((m, i) => { if (i) check(m <= means[i - 1] + RAMP_STEP, `ramp: chapter ${c + 1} levels ${groups[i].join('-')} average ${(100 * m).toFixed(0)}% is not easier than the group before (${(100 * means[i - 1]).toFixed(0)}%)`); });
  if (lastMean !== null) check(means[0] <= lastMean + CHAPTER_STEP, `ramp: chapter ${c + 1} starts within ${100 * CHAPTER_STEP} points of where chapter ${c} ended (${(100 * means[0]).toFixed(0)}% after ${(100 * lastMean).toFixed(0)}%)`);
  lastMean = means[means.length - 1];
  console.log(`ramp, chapter ${c + 1}: random-bot win rate by group without its breather (${groups.map(g => g.join('-')).join(', ')}): ${means.map(m => (100 * m).toFixed(0) + '%').join(' ')}`);
});
// 8. Middle and late game audit: after the keeper's teaching level (46), no keeper starts out holding the
//    listener's news. Otherwise the level is "walk to the keeper, deliver", and every hop before her is wasted.
for (let n = 47; n <= LEVELS.length; n++) {
  const lv = LEVELS[n - 1], k = lv.nodes.find(v => v.kind === 'keeper' && v.memo.s === lv.want.s && v.memo.c === lv.want.c && v.memo.n === lv.want.n);
  check(!k, `level ${n}: no keeper starts with the listener's news`);
}
// 9. Open items after the audits: from chapter 2 on, every bell, keeper, parrot, timid or sleepy villager and every
//    gate matters to the best route or spoils a route that would otherwise be good (no decoys), and no route opens
//    with two or more forced hops that do nothing (sim.js decoys and filler). Levels 37, 40, 42, 44 and 57 had
//    decoy bells or gates, and 47 opened with two forced hops into a keeper who swallowed their news.
for (let n = 4; n <= LEVELS.length; n++) {
  if (HANDMADE.has(n)) continue;
  const lv = LEVELS[n - 1], d = decoys(lv), f = filler(lv);
  check(!d.length, `level ${n}: no decoys (${d.join(', ')})`);
  check(!f, `level ${n}: no forced filler at the start (${f} hops)`);
}
// 10. Random routing does not win, and a plan is needed. From level 8 on (leaving out the hand-made lessons) a player
//     who walks at random with three sends wins at most RANDOM_MAX of the time on any level, and a player who takes
//     the best-looking next step wins at most GREEDY_MAX on the first send. A breather level (the first of a new idea)
//     may let the random player win up to BREATHER_MAX. Over levels 4 to 60 the random player
//     averages under RANDOM_MEAN.
const RANDOM_MAX = 0.3, BREATHER_MAX = 0.4, GREEDY_MAX = 0.25, RANDOM_MEAN = 0.2;
const late = LEVELS.map((_, i) => i + 1).filter(n => n >= 8 && !HANDMADE.has(n));
for (const n of late) {
  const max = BREATHERS.has(n) ? BREATHER_MAX : RANDOM_MAX;
  check(rates[n] <= max, `level ${n}: random routing wins ${(100 * rates[n]).toFixed(0)}% (at most ${100 * max}%)`);
  check(greedy[n] <= GREEDY_MAX, `level ${n}: the one-step player wins ${(100 * greedy[n]).toFixed(0)}% (at most ${100 * GREEDY_MAX}%)`);
}
const generated = LEVELS.map((_, i) => i + 1).filter(n => n >= 4 && !HANDMADE.has(n));
const randomMean = avg(generated.map(n => rates[n]));
check(randomMean < RANDOM_MEAN, `random routing averages ${(100 * randomMean).toFixed(0)}% over the generated levels (under ${100 * RANDOM_MEAN}%)`);
// The new villager acts: on each generated level of a kind that changes news, the best route meets one of them who
// changes it (not a grump at one or a parrot with nothing new to copy).
for (let n = 4; n <= 30; n++) {
  const lv = LEVELS[n - 1], kind = lv.must;
  if (HANDMADE.has(n) || !['more', 'less', 'swap', 'carve', 'flip', 'parrot'].includes(kind)) continue;
  const best = solve(lv, { extra: 0 }).best, w = walk(lv, best);
  check(best.some((v, i) => i > 0 && lv.nodes[v].kind === kind && !same(w.msgs[i], w.msgs[i - 1])), `level ${n}: a ${kind} changes the news on the best route`);
}
console.log(`random routing over levels 4 to 60: ${(100 * randomMean).toFixed(0)}% on average; the one-step player wins on ${late.filter(n => greedy[n] > 0).length} of ${late.length} levels from 8 on`);
// 11. More villages. Village n at each tier, n = 1..MORE_N, then a few far along. A village is "plain" when the
//     solver wins it with 3 stars, the do-nothing bot and every straight path lose, and the one-step player
//     (greedy, 200 tries) wins at most MORE_GREEDY of the time. At most MORE_FALLBACK of villages fall back to the
//     daily village, which must meet the random-router cap. The curve rises: in blocks of 20 the mean shortest route never falls (give or
//     take 0.25 hops) and the last block is at least MORE_RISE hops longer than the first; the random player's mean win rate in the last block is below
//     the first; village 1 to 10 is no shorter on average than level 60. The same test on a flat generator (village
//     1's spec for every n) must fail, so the test can tell.
const MORE_N = 60, MORE_BLOCK = 20, MORE_GREEDY = 0.1, MORE_FALLBACK = 0.05, MORE_RISE = 0.5;
const moreRows = [];
const rises = (mins, rand) => {
  const blocks = [];
  for (let a = 0; a < mins.length; a += MORE_BLOCK) blocks.push([avg(mins.slice(a, a + MORE_BLOCK)), avg(rand.slice(a, a + MORE_BLOCK))]);
  return blocks.every((b, i) => i === 0 || b[0] >= blocks[i - 1][0] - 0.25) && blocks.at(-1)[0] >= blocks[0][0] + MORE_RISE && blocks.at(-1)[1] < blocks[0][1];
};
const LAST = LEVELS[LEVELS.length - 1];
// Exhaust all searches: honest villagers cannot produce different news.
// The supplied first campaign village also exceeds the cap, so the final reserve must be playable.
const originalTier = DAILY_TIERS[0];
try {
  DAILY_TIERS[0] = { ...originalTier, kinds: [['honest', 1]] };
  const reserve = moreVillage(100000, 0, LEVELS[0]);
  check(reserve.fallback && reserve.tier === 0 && walk(reserve, solve(reserve).best).correct,
    'the More reserve has a winning route when every search fails');
  check(wanderRate(reserve, 7, 40) <= 0.02, 'the More reserve meets the limiting 2% cap');
} finally {
  DAILY_TIERS[0] = originalTier;
}
let moreSlow = 0, moreIdle = 0;
for (let tier = 0; tier < DAILY_TIERS.length; tier++) {
  const mins = [], rand = [], flatMins = [], flatRand = [], boards = new Set();
  let ok = 0, fallback = 0;
  const checkCap = (village, n) => {
    const rate = wanderRate(village, 7, 40), cap = moreSpec(n, tier).randomCap;
    check(rate <= cap, `more village ${n} tier ${tier}: random wins ${rate * 40}/40 exceed the cap ${(cap * 100).toFixed(1)}%`);
  };
  for (let n = 1; n <= MORE_N; n++) {
    const t = cpuMs(), a = moreVillage(n, tier, LAST); moreSlow = Math.max(moreSlow, Math.round(cpuMs() - t));
    const b = moreVillage(n, tier, LAST);
    checkCap(a, n);
    if (tier === 1 && n === 1) check(greedyRate(a, n, 200) <= MORE_GREEDY, 'the replacement for tier 1 village 1 still needs a plan');
    if (a.fallback) fallback++;
    const sol = solve(a), w = sol.solvable && walk(a, sol.best);
    if (walk(a, [a.from]).correct) moreIdle++;
    const plain = sol.solvable && w.correct && stars(sol.best.length - 1, a.min) === 3 && JSON.stringify(a) === JSON.stringify(b)
      && straightPaths(a).every(p => !walk(a, p).correct) && (a.fallback || greedyRate(a, n, 200) <= MORE_GREEDY);
    if (plain) ok++; else fail(`more village ${n} at tier ${tier} (seed ${moreSeed(n, tier)})`);
    mins.push(a.min); rand.push(wanderRate(a, n, 200)); boards.add(JSON.stringify([a.nodes, a.edges, a.want]));
    if (tier === 0) {
      const f = generate(moreSeed(n, tier), moreSpec(1, tier), 200);
      flatMins.push(f.min); flatRand.push(wanderRate(f, n, 200));
    }
  }
  check(fallback <= MORE_N * MORE_FALLBACK, `more villages tier ${tier}: ${fallback} of ${MORE_N} fall back to the daily village`);
  const far = [500, 2000, 100000].map(n => moreVillage(n, tier, LAST));
  for (const lv of far) {
    checkCap(lv, lv.more);
    boards.add(JSON.stringify([lv.nodes, lv.edges, lv.want]));
  }
  check(boards.size === MORE_N + far.length, `more villages tier ${tier}: ${boards.size} different boards in ${MORE_N + far.length} villages`);
  check(far.every(lv => solve(lv).solvable && lv.min >= avg(mins.slice(-MORE_BLOCK)) - 1), `more villages tier ${tier}: villages 500, 2000 and 100000 are solvable and as long as 41 to 60`);
  check(avg(mins.slice(0, 10)) >= LAST.min, `more villages tier ${tier}: villages 1 to 10 average ${avg(mins.slice(0, 10)).toFixed(1)} hops, no shorter than level 60 (${LAST.min})`);
  check(rises(mins, rand), `more villages tier ${tier}: the curve rises (shortest ${mins.length} villages in blocks of ${MORE_BLOCK})`);
  if (tier === 0) check(!rises(flatMins, flatRand), 'more villages: a flat generator fails the rising-curve test');
  const block = list => [0, 1, 2].map(k => avg(list.slice(k * MORE_BLOCK, (k + 1) * MORE_BLOCK)));
  moreRows.push({ tier, villages: MORE_N, plain: ok, fallback, shortest: block(mins).map(x => x.toFixed(2)).join(' → '),
    randomWin: block(rand).map(x => (100 * x).toFixed(1) + '%').join(' → '), far: far.map(lv => lv.min).join('/'),
    ...(tier === 0 ? { flatShortest: block(flatMins).map(x => x.toFixed(2)).join(' → ') } : {}) });
}
check(moreIdle === 0, 'the do-nothing bot never wins a More village');
check(moreSlow < 1500, `more villages: slowest village made in ${moreSlow} ms`);
console.table(moreRows);
console.log(`more villages: slowest ${moreSlow} ms; do-nothing wins ${moreIdle}`);
for (const n of HANDMADE) check(rates[n] >= 0.5, `teaching level ${n} is easy for a wanderer (${(100 * rates[n]).toFixed(0)}%)`);
check(randomWins / randomTrials < 0.6 && randomStars / randomTrials < 1.5, 'the random bot does clearly worse than the solver bot');
check(cpuMs() < 60000, `bots use under 60 seconds of processor time (${(cpuMs() / 1000).toFixed(1)} s)`);
console.log(`${failures ? 'FAILED' : 'all checks passed'} in ${((Date.now() - t0) / 1000).toFixed(1)} s (kinds known: ${KINDS.length})`);
process.exit(failures ? 1 : 0);
