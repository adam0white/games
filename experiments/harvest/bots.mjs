// Proves the rules of Harvest Morning and measures the game: node bots.mjs  (exits non-zero on any failure)
//   node bots.mjs --mutate   breaks one rule on purpose (wages are never taken from the cart); the checks must then fail.
// 1. Rules, one at a time: cutting, carrying and the slower loaded walk, the old woman's double load, crows, the stone and
//    the whetstone, wind, the hare's nest, the rival who refuses, pay for time worked, the storm front from each side,
//    mud and spoiling and the oilskin, golden wheat, the shower, each tool, the fast neighbour.
// 2. Determinism: the same seed and the same inputs give the same morning, tick for tick.
// 3. The gradient: the curve's promises hold for 400 days at every pace; field sizes, morning lengths, star marks.
// 4. Players: idle and tap-only earn nothing; the first load inside 20 s; the order of cutting, the size of a load,
//    each tool and each neighbour change what is kept, and the same measure shows nothing with the rule switched off;
//    a whole season with and without tools.
// 6. The music claims (kit/check/music-claims.mjs).
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import * as sim from './sim.js';
import { careful, clumsy, play } from './brain.js';
import { run as measure, season } from './measure.mjs';

const MUTATE = process.argv.includes('--mutate');
// node bots.mjs music [--mutate]: only the music claims (section 6), and --mutate then breaks the music, not the rules.
const MUSIC_ONLY = process.argv.includes('music');
if (MUTATE && !MUSIC_ONLY) { sim.mutate('free-help'); console.log('MUTATION: wages are never taken from the cart'); }
const t0 = Date.now();
let failures = 0;

// ---------------------------------------------------------------- 6. music (kit/music.js through song.js, 2026-11-24)
// The careful bot (with the level's best simple roster) and the clumsy bot play mornings on a stand-in audio clock that runs
// with the sim (kit/check/music-claims.mjs). Claims: each sheaf the farmer bundles plays exactly one note of the morning's
// tune (or waits when four notes already wait), and nothing else plays one (not the neighbours' sheaves, not a lost one); a
// sheaf eaten, trampled or the nest cut is a missed note; the stone and the rain are blows that thin the music for two bars;
// every note is on the score's grid, in its chord and in the tune's order; the heartbeat sounds through the rain; the chords
// turn major only once four fifths of the field is cleared; the high note only in the last of the time before the rain;
// and the music never changes the rules (a twin morning without it ends the same, tick for tick).
// --mutate runs twice with song.js broken on purpose (the neighbours' sheaves play notes; a lost sheaf plays one) and must fail.
async function musicClaims(mutate) {
  const { bench } = await import('../kit/check/music-claims.mjs');
  const { readFile } = await import('node:fs/promises');
  let code = await readFile(new URL('./song.js', import.meta.url), 'utf8');
  const right = "notes: count(ev, e => e.type === 'pick' && e.who === 'me'),";
  if (!code.includes(right)) throw new Error('music mutation target is missing');
  if (mutate === 'anyone') code = code.replace(right, "notes: count(ev, e => e.type === 'pick'),");
  if (mutate === 'lost') code = code.replace(right, "notes: count(ev, e => e.type === 'pick' && e.who === 'me' || e.type === 'eaten'),");
  const { SONG, mood, heard, spaced } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
  const fail = [], sum = { runs: 0, minutes: 0, notes: 0, waits: 0, misses: 0, blows: 0, pulses: 0, highs: 0, storms: 0, worst: 0 };
  for (const lv of [0, 1, 3, 5, 6, 9, 11]) for (let seed = 1; seed <= 6; seed++) for (const who of ['careful', 'clumsy']) {
    const hires = who === 'careful' ? (lv >= 6 ? ['fast'] : lv >= 2 ? ['strong'] : []) : [];
    const s = sim.create({ level: lv, seed }), twin = sim.create({ level: lv, seed }), b = bench({ ...SONG }, s.seed);
    const brain = who === 'careful' ? careful() : clumsy(seed), where = `level ${lv + 1} seed ${seed} ${who}`;
    let hired = false, rainFrom = -1; const blow = spaced();
    for (let n = 0; !s.over && n < 30 * 400; n++) {
      if (!hired && s.t >= 1) { hired = true; for (const id of hires) { sim.hire(s, id); sim.hire(twin, id); } }
      let out = brain(s);
      if (out && out.whet) { sim.whet(s); sim.whet(twin); out = null; }
      sim.step(s, out); sim.step(twin, out);
      const ev = s.ev.splice(0), m = mood(s); b.mood({ on: !s.over, ...m });
      const h0 = heard(ev), h = { ...h0, blows: blow(h0.blows, s.t) }, got = b.heard(h), mine = ev.filter(e => e.type === 'pick' && e.who === 'me').length;
      if (h.notes !== mine) fail.push(`${where}: ${h.notes} notes for ${mine} sheaves the farmer bundled`);
      if (got.length && !mine) fail.push(`${where}: a note with no sheaf bundled`);
      if (h.misses !== ev.filter(e => ['eaten', 'trample', 'hare'].includes(e.type)).length) fail.push(`${where}: a lost sheaf is not a missed note`);
      if (h0.blows !== ev.filter(e => e.type === 'stone' || e.type === 'storm').length) fail.push(`${where}: the stone or the rain is not a blow`);
      if (ev.some(e => e.type === 'storm')) { rainFrom = b.clock; sum.storms++; }
      const pads = b.song.log.length; b.advance(sim.DT);
      for (const l of b.song.log.slice(pads)) {
        if (l.kind === 'pad' && l.major && m.progress <= b.P.turn) fail.push(`${where}: the chords turned major before four fifths of the field was cleared`);
        if (l.kind === 'high' && s.L.time - s.t > 0.28 * s.L.time + 0.5) fail.push(`${where}: the high note before the time runs low`);
      }
    }
    if (rainFrom >= 0 && s.t - s.L.time > 2 && !b.song.log.some(l => l.kind === 'pulse' && l.at >= rainFrom)) fail.push(`${where}: no heartbeat in the rain`);
    const log = b.close();
    if (sim.digest(s) !== sim.digest(twin) || JSON.stringify(s.result) !== JSON.stringify(twin.result) || JSON.stringify(s.stats) !== JSON.stringify(twin.stats)) fail.push(`${where}: the music changed the morning`);
    fail.push(...b.fail.map(f => `level ${lv + 1} ${who} ${f}`));
    sum.runs++; sum.minutes += s.t / 60; sum.highs += log.filter(l => l.kind === 'high').length; sum.pulses += log.filter(l => l.kind === 'pulse').length;
    for (const k of ['notes', 'waits', 'misses', 'blows']) sum[k] += b.n[k]; sum.worst = Math.max(sum.worst, b.n.worst);
  }
  console.log(`music${mutate ? ` (mutate ${mutate})` : ''}: ${sum.runs} mornings, ${sum.minutes.toFixed(1)} minutes: ${sum.notes} tune notes (${(sum.notes / sum.minutes).toFixed(1)} a minute), ${sum.waits} sheaves with no note (four waiting), ${sum.misses} lost sheaves (missed notes), ${sum.blows} blows (stones and rain), ${sum.storms} rains, ${sum.pulses} heartbeat pulses, ${sum.highs} high notes; latest note ${(sum.worst * 1000).toFixed(0)} ms after its sheaf; ${fail.length} failures${fail.length ? ': ' + [...new Set(fail)].slice(0, 4).join('; ') : ''}`);
  return fail.length;
}
if (MUSIC_ONLY) {
  if (MUTATE) {
    const caught = [await musicClaims('anyone'), await musicClaims('lost')].map(Boolean);
    console.log(caught.every(Boolean) ? 'mutation caught: both broken versions of the music fail' : 'MUTATION MISSED');
    process.exit(caught.every(Boolean) ? 1 : 2);
  }
  process.exit(await musicClaims() ? 1 : 0);
}
const check = (ok, text) => { if (!ok) { failures++; console.log('FAIL ' + text); } return ok; };
const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
const run = (s, n, inp = null) => { if (typeof s === 'number') return measure(s, n, inp ?? {}); for (let i = 0; i < n && !s.over; i++) sim.step(s, inp); };
const ticks = sec => Math.round(sec / sim.DT);
const { STAND, LYING, GONE } = sim;

// ---------------------------------------------------------------- 1. rules
{
  // Walking through standing wheat cuts it; standing on sheaves bundles them up to the carry limit; the cart takes them.
  const s = sim.create({ level: 0, seed: 1 });
  const row = 3, target = { x: s.cols - 0.5, y: row + 0.5 };
  s.me.x = 0.5; s.me.y = row + 0.5;
  run(s, ticks(3), target);
  const cutRow = [...Array(s.cols).keys()].map(x => s.st[row * s.cols + x]);
  check(cutRow.every(v => v !== STAND), `walking along a row cuts it (row states ${cutRow})`);
  check(s.me.carryN === sim.CARRY, `bundles up to the carry limit of ${sim.CARRY} (carries ${s.me.carryN})`);
  check(s.st.filter(v => v === LYING).length >= 1, 'sheaves beyond the limit stay lying');
  const before = s.cart.grain;
  run(s, ticks(5), { x: s.cart.x, y: s.cart.y });
  check(s.cart.grain - before >= sim.CARRY && s.me.carryN === 0, `the cart takes the load (${s.cart.grain})`);
  check(s.stats.firstLoad !== null && s.stats.firstLoad <= s.t && s.stats.loads >= 1, 'the first cart load is timed');
  // A loaded back walks slower.
  const walk = n => { const t = sim.create({ level: 4, seed: 1 }); const keep = t.st.lastIndexOf(STAND); for (let i = 0; i < t.st.length; i++) if (t.st[i] === STAND && i !== keep) t.st[i] = GONE; t.me.x = 0.5; t.me.y = 0.5; t.me.carryN = n; t.me.carry = n; run(t, ticks(1), { x: 0.5, y: 6 }); return t.me.y - 0.5; };
  check(walk(3) < walk(0) * 0.9, `three sheaves slow the walk (${walk(3).toFixed(2)} against ${walk(0).toFixed(2)} cells a second)`);
}
{
  // The old woman: you carry double while she works.
  const s = sim.create({ level: 6, seed: 1 });
  check(sim.limit(s) === sim.CARRY, 'carry limit alone');
  check(sim.hire(s, 'old') === 'hired' && sim.limit(s) === 2 * sim.CARRY, 'the old woman doubles the load');
}
{
  // Crows land and eat; the player walking close scares them off.
  const s = sim.create({ level: 1, seed: 4 });
  s.me.x = s.cart.x; s.me.y = s.cart.y;
  let c = null;
  for (let n = 0; n < ticks(s.L.time) && !c; n++) { sim.step(s); c = s.crows.find(k => k.eating) ?? null; }
  check(!!c, 'a crow lands and eats before the rain');
  const i = c?.target ?? 0, g0 = s.grain[i];
  run(s, ticks(0.5));
  check(s.grain[i] < g0, 'a crow eats the grain it sits on');
  run(s, ticks(3), c ? { x: c.x, y: c.y } : null);
  check(c?.flee && s.stats.scared >= 1, 'walking at a crow scares it off');
}
{
  // The hidden stone blunts the scythe; cutting is slow until the whetstone; the whetstone takes a second.
  const s = sim.create({ level: 3, seed: 2 });
  const stone = s.stones[0], p = sim.center(s, stone);
  check(s.stones.length === 1, 'day 4 hides one stone');
  s.me.x = p.x; s.me.y = p.y;
  run(s, ticks(1.5));
  check(s.me.blunt && s.found.includes(stone), 'cutting the stone blunts the scythe');
  const cell = s0 => { for (let i = 0; i < s0.st.length; i++) if (s0.st[i] === STAND && !s0.gold[i]) return i; };
  const timeToCut = (blunt, gold) => { const t = sim.create({ level: 3, seed: 2 }); t.stones.length = 0; t.me.blunt = blunt; const i = gold ? t.gold.indexOf(1) : cell(t), q = sim.center(t, i); t.me.x = q.x; t.me.y = q.y; let n = 0; while (t.st[i] === STAND && n < 600) { sim.step(t, null); n++; } return n * sim.DT; };
  const sharp = timeToCut(false), blunt = timeToCut(true), golden = timeToCut(false, true);
  check(blunt > 2.5 * sharp, `a blunt scythe cuts slower (${blunt.toFixed(2)} s against ${sharp.toFixed(2)} s a cell)`);
  check(golden > 1.8 * sharp, `golden wheat is slower to cut (${golden.toFixed(2)} s against ${sharp.toFixed(2)} s)`);
  check(sim.whet(s) && s.me.whet > 0, 'the whetstone starts');
  const x0 = s.me.x; run(s, ticks(0.5), { x: 0, y: 0 });
  check(s.me.x === x0, 'the farmer stands still while sharpening');
  run(s, ticks(0.6));
  check(!s.me.blunt, 'sharp again after a second');
}
{
  // Wind flattens a patch, and flattened wheat is slower to cut.
  const s = sim.create({ level: 5, seed: 3 });
  s.me.x = s.cart.x; s.me.y = s.cart.y;
  run(s, ticks(s.L.wind[0] + 1));
  const flat = s.flat.reduce((a, b) => a + b, 0);
  check(flat >= 3, `a gust flattens a patch (${flat} cells)`);
  check(sim.FLAT < 0.5, 'flattened wheat cuts at less than half speed');
}
{
  // The hare's nest: left standing on a worked field it pays a bonus; cut into, the hare runs and the bonus is gone;
  // on a field nobody worked it pays nothing.
  // The rain takes the nest like any wheat: the bonus is for a field brought in before the rain reaches it.
  const done = sim.create({ level: 7, seed: 5 });
  for (let i = 0; i < done.st.length; i++) if (done.st[i] === STAND && !done.nest.includes(i)) done.st[i] = GONE;
  done.cart.grain = done.L.stars[0]; sim.step(done);
  check(done.over && done.result.bonus === sim.NEST_BONUS && done.nestAlive, `everything else in the cart before the rain reaches the nest: +${sim.NEST_BONUS} (got ${done.result.bonus})`);
  const late = sim.create({ level: 7, seed: 5 }); late.cart.grain = late.L.stars[0];
  check(late.nest.every(i => sim.lineAt(late, i) >= Math.floor(late.lines * 0.45) - 1), 'the hare nests on the half the rain reaches last');
  let fled = false; while (!late.over) { sim.step(late); if (late.ev.some(e => e.type === 'hare' && e.rain)) fled = true; late.ev.length = 0; }
  check(fled && !late.nestAlive && late.result.bonus === 0, 'the rain reaches the nest: the hare runs and the bonus is gone');
  const s = sim.create({ level: 7, seed: 5 }), p = sim.center(s, s.nest[0]);
  s.me.x = p.x; s.me.y = p.y; run(s, ticks(1.5));
  check(!s.nestAlive, 'cutting into the nest loses the hare');
  const idle = play(sim, { level: 7, seed: 5, brain: () => null });
  check(idle.result.bonus === 0 && idle.result.kept === 0, 'an idle morning gets no nest bonus');
}
{
  // At the first-star boundary, the HUD and Stop use the same bonus and wages. The nest pays only when everything else
  // is in: Stop here with wheat still standing gets no bonus (2026-12-02: it did, and day 10 unlocked on it).
  const page = await readFile(new URL('./main.js', import.meta.url), 'utf8');
  const start = page.indexOf('  // second row: grain in the cart');
  const hud = page.slice(start, page.indexOf('\n}', start));
  for (const [nestAlive, allIn] of [[true, true], [true, false], [false, true]]) {
    const s = sim.create({ level: 7, seed: 7 });
    s.nestAlive = nestAlive; s.cart.grain = s.L.stars[0] - 1;
    if (allIn) for (let i = 0; i < s.st.length; i++) if (s.st[i] === STAND && !s.nest.includes(i)) s.st[i] = GONE;
    const paid = Number(nestAlive && allIn);
    const stars = [];
    runInNewContext(hud, {
      s, L: s.L, sim, g: { fill() {}, stroke() {} }, C: {}, x: 0, y: 0, w: 200, h: 0,
      banner: 0, rrect() {}, grain() {}, text() {}, paySoFar: () => 0, star: (...args) => stars.push(args.at(-1)),
    });
    sim.stop(s);
    check(stars.filter(Boolean).length === paid && s.result.stars === paid && s.result.bonus === paid * sim.NEST_BONUS,
      `live stars match settlement with nest ${nestAlive ? 'standing' : 'gone'}, ${allIn ? 'all else in' : 'wheat standing'} (${s.result.bonus})`);
  }
}
{
  // A load spoiled to nothing frees the back (day 1, seed 1: carry in the rain, then dry ground with sheaves to pick up).
  const s = sim.create({ level: 0, seed: 1 });
  while (!s.over && s.t < 18) sim.step(s, { x: 0.5, y: 0.5 });
  while (!s.over && s.t < 21) sim.step(s, { x: 2.5, y: 3.5 });
  check(!(s.me.carry < 1e-6 && s.me.carryN > 0), `a spoiled load leaves no full back (${s.me.carry.toFixed(2)} grain, ${s.me.carryN} sheaves)`);
  // The fast one never cuts the hare's nest on his way to other wheat (day 8, seed 1, the farmer in the lane).
  const f = sim.create({ level: 7, seed: 1 });
  sim.hire(f, 'fast');
  for (let n = 0; !f.over && f.t < 40 && f.nestAlive; n++) sim.step(f, { x: f.cart.x + (Math.floor(n / 30) % 2 ? 0.65 : -0.65), y: f.cart.y + 0.5 });
  check(f.nestAlive, `the fast one passes the nest (${f.t.toFixed(2)} s)`);
  // The end card: a field cleared before the rain but short of the first star says how short, not that the rain won.
  const page = await readFile(new URL('./main.js', import.meta.url), 'utf8');
  const at = page.indexOf("  $('endTitle').textContent"), title = page.slice(at, page.indexOf(';', at) + 1);
  const box = {};
  const say = (r, L) => runInNewContext(title, { $: () => box, daily: false, won: r.passed, r, L, t: (k, v) => k + (v ? ':' + v.n : '') }) && box.textContent;
  check(say({ passed: false, why: 'cleared', kept: 88 }, { stars: [90] }) === 'endShort:2', 'a cleared field short of the star says by how much');
  check(say({ passed: false, why: 'rain', kept: 50 }, { stars: [90] }) === 'endLost', 'a field the rain reached says the rain won');
}
{
  // The rival: the fast one will not work once the strong one has been hired. Sending someone home ends their work.
  const s = sim.create({ level: 8, seed: 1 });
  check(sim.hire(s, 'strong') === 'hired', 'hire the strong one');
  check(sim.hire(s, 'fast') === 'refused', 'the fast one refuses beside his rival');
  const t = sim.create({ level: 8, seed: 1 });
  check(sim.hire(t, 'fast') === 'hired' && sim.hire(t, 'strong') === 'hired', 'the strong one does not mind');
  // Pay for time worked: half a morning costs half the price.
  const u = sim.create({ level: 8, seed: 1 });
  sim.hire(u, 'old');
  run(u, ticks(sim.morning(u) / 2));
  check(sim.hire(u, 'old') === 'home', 'tap again: sent home');
  u.cart.grain = 20; sim.stop(u);
  const want = Math.ceil(sim.HELP.old.price / 2);
  check(u.result.each.old === want && u.result.pay === want, `half a morning costs half (${u.result.each.old} of ${sim.HELP.old.price})`);
  check(u.result.kept === Math.max(0, u.result.cart - want) && u.result.kept === 20 - want, 'pay comes out of the cart');
  check(sim.hire(u, 'old') === 'no', 'no hiring after the end');
}
{
  // The storm. A morning left alone ends with nothing. The rain front takes the field line by line from its side;
  // behind it the farmer is slow and the load on the back spoils; an oilskin stops both.
  for (const [lv, dir] of [[0, 'n'], [2, 'w'], [4, 'e']]) {
    const s = sim.create({ level: lv, seed: 1 });
    check(s.dir === dir, `day ${lv + 1}: the rain comes from ${dir}`);
    run(s, ticks(s.L.time - 0.5));
    check(s.front === -1 && !s.st.some(v => v === GONE), `day ${lv + 1}: nothing is lost before the rain reaches the field`);
    run(s, ticks(0.5 + s.sweep * 0.5 + 0.1));
    const half = Math.floor(s.lines / 2), wrong = [];
    for (let i = 0; i < s.st.length; i++) if (s.st[i] !== sim.NONE) { const line = sim.lineAt(s, i); if (line < half && s.st[i] !== GONE) wrong.push(i); if (line > half && s.st[i] === GONE) wrong.push(i); }
    check(!wrong.length && !s.over, `day ${lv + 1}: halfway through the storm the half on its side is lost and the rest stands (${wrong.length} cells wrong)`);
    run(s, ticks(s.sweep));
    check(s.over && s.why === 'rain' && s.st.every(v => v === 0 || v === GONE), `day ${lv + 1}: the rain soaks everything left standing`);
    check(s.result.kept === 0 && !s.result.passed && s.result.stars === 0, `day ${lv + 1}: nothing in the cart: nothing kept`);
    check(s.t > s.L.time + s.sweep * 0.7 && s.t <= sim.endTime(s) + 0.1, `day ${lv + 1}: the morning ends when the rain has the whole field (${s.t.toFixed(0)} s of ${sim.endTime(s)})`);
  }
  const wet = tools => { const s = sim.create({ level: 0, seed: 1, tools }); run(s, ticks(s.L.time + s.sweep * 0.5)); s.me.x = 2.5; s.me.y = 0.5; s.me.carryN = 3; s.me.carry = 3; run(s, ticks(1), { x: 2.5, y: 5 }); return { walked: s.me.y - 0.5, carry: s.me.carry }; };
  const bare = wet({}), cape = wet({ tarp: 1 });
  check(bare.carry < 2.3 && bare.walked < cape.walked * 0.8, `in the rain the load spoils and the mud slows (${bare.carry.toFixed(2)} of 3 left, ${bare.walked.toFixed(2)} cells)`);
  check(cape.carry === 3, `an oilskin keeps the load dry and the pace (${cape.carry} of 3 left, ${cape.walked.toFixed(2)} cells)`);
  // A field brought in before the rain ends at once.
  const early = play(sim, { level: 0, seed: 3, brain: careful(), tools: { boots: 4, straps: 3, glass: 3 } });
  check(early.result.why === 'cleared' && early.t < early.L.time + early.sweep && early.result.stars === 3, `a field all in the cart ends early with every star (${early.result.kept} of ${early.result.value}, ${early.t.toFixed(0)} s)`);
}
{
  // Golden wheat: three grain in a sheaf, in the far half of the field. A shower halves sheaves left lying.
  const s = sim.create({ level: 4, seed: 2 }), gi = s.gold.indexOf(1), p = sim.center(s, gi);
  check(s.L.goldN > 0 && s.gold.reduce((a, b) => a + b, 0) === s.L.goldN && s.value === s.total + (sim.GOLD - 1) * s.L.goldN, `day 5 grows ${s.L.goldN} golden cells and the field's grain counts them`);
  s.me.x = p.x; s.me.y = p.y; run(s, ticks(1.5));
  check(s.me.carry >= sim.GOLD, `a golden sheaf holds ${sim.GOLD} grain (carrying ${s.me.carry})`);
  const w = sim.create({ level: 8, seed: 2 });
  check(w.L.showers.length === 1, 'day 9 has a shower');
  let cell = -1, warned = false; const at = w.L.showers[0];
  for (let n = 0; n < ticks(at + sim.SHOWER_T + 0.5); n++) { if (cell < 0 && w.t >= at - 0.1) { w.crows.length = 0; cell = w.st.indexOf(STAND); w.st[cell] = LYING; w.grain[cell] = 1; } sim.step(w); if (w.ev.some(e => e.type === 'shower-warn')) warned = true; w.ev.length = 0; }
  check(warned, 'the shower is announced');
  check(w.soggy[cell] === 1 && Math.abs(w.grain[cell] - sim.SOGGY) < 0.3, `a sheaf left lying in the shower is soggy (${w.grain[cell].toFixed(2)} grain)`);
}
{
  // Tools (bought between mornings): each does what it says. Prices rise with each level (kit/econ.js).
  const base = sim.create({ level: 4, seed: 1 }), t = sim.create({ level: 4, seed: 1, tools: { boots: 2, straps: 2, glass: 1, ox: 1 } });
  check(sim.limit(t) === sim.limit(base) + 2, 'two straps: two more sheaves');
  check(t.L.time > base.L.time && t.sweep > base.sweep, `a weather glass makes the morning longer (${t.L.time}+${t.sweep} s against ${base.L.time}+${base.sweep})`);
  const walk = s => { const keep = s.st.lastIndexOf(STAND); for (let i = 0; i < s.st.length; i++) if (s.st[i] === STAND && i !== keep) s.st[i] = GONE; s.me.x = 0.5; s.me.y = 0.5; run(s, ticks(1), { x: 0.5, y: 6 }); return s.me.y - 0.5; };
  check(walk(t) > walk(base) * 1.15, 'boots walk faster');
  const o = sim.create({ level: 4, seed: 1, tools: { ox: 1 } }), x0 = o.cart.x;
  o.me.x = 0.5; o.me.y = 2; o.me.carryN = 2; o.me.carry = 2; run(o, ticks(2));
  check(o.cart.x < x0 - 1, `the ox brings the cart toward a loaded back (${x0} to ${o.cart.x.toFixed(1)})`);
  for (const id of sim.TOOL_IDS) { const p = Array.from({ length: sim.TOOLS[id].max }, (_, k) => sim.price(id, k)); check(p.every((v, k) => k === 0 || v > p[k - 1]) && sim.price(id, sim.TOOLS[id].max) === Infinity, `${id}: each level costs more (${p.join(', ')}) and there is a last one`); }
  check(Math.min(...sim.TOOL_IDS.map(id => sim.price(id, 0))) <= sim.LEVELS[0].stars[1], 'two stars on day 1 buy a first tool');
}
// The fast neighbour cuts, bundles and delivers on his own while the farmer works elsewhere; when the farmer does no
// work (cut, sharpen, pick up, unload, walk a load) for sim.IDLE seconds every neighbour stops, and starts again when
// the farmer works.
{
  const s = sim.create({ level: 6, seed: 7 });
  sim.hire(s, 'fast');
  let maxLoad = 0;
  const farmer = careful(), pace = () => { const out = farmer(s); if (out?.whet) { sim.whet(s); return null; } return out; };
  for (let n = 0; n < ticks(25); n++) { sim.step(s, pace(n)); maxLoad = Math.max(maxLoad, s.helpers.fast.carryN); }
  check(s.cart.grain >= 6 && s.stats.cut >= 6, `the fast neighbour cuts, bundles and delivers on his own (${s.cart.grain.toFixed(1)} in the cart)`);
  check(maxLoad === sim.HELP.fast.carry, `the fast neighbour carries at most ${sim.HELP.fast.carry} sheaves (${maxLoad})`);
  check(s.ev.some(e => e.type === 'drop' && e.who === 'fast'), 'fast deliveries use the ordinary cart ledger');
  s.ev.length = 0;
  run(s, ticks(sim.IDLE + 0.5));
  const at = { x: s.helpers.fast.x, y: s.helpers.fast.y, cut: s.stats.cut, cart: s.cart.grain, worked: s.helpers.fast.worked };
  check(s.lazy && s.ev.some(e => e.type === 'lazy'), `the farmer stands still for ${sim.IDLE} s: the neighbours notice`);
  run(s, ticks(4));
  check(s.helpers.fast.x === at.x && s.helpers.fast.y === at.y && s.stats.cut === at.cut && s.cart.grain === at.cart, 'while the farmer stands still the neighbour does nothing');
  check(s.helpers.fast.worked > at.worked + 3.9, 'and is still paid for the time');
  for (let n = 0; n < ticks(6); n++) sim.step(s, pace(n));
  check(!s.lazy && (s.helpers.fast.x !== at.x || s.helpers.fast.y !== at.y), 'the farmer works: the neighbour works again');
}
// Walking without working does not keep them busy (2026-12-02): day 7 seed 37, fast and child hired, the farmer by the
// cart. Standing still, stepping 0.002 cell either way, or pacing 0.6 cell along the lane earns nothing (before: 70, a star).
{
  for (const d of [0, 0.002, 0.6]) {
    let at = null;
    const s = play(sim, { level: 6, seed: 37, hires: ['fast', 'child'], hireAt: 31 * sim.DT,
      brain: s => { at ??= { x: s.cart.x, y: s.cart.y + 0.6 }; return { x: at.x + (Math.floor(s.t / 4.9) % 2 ? d : -d), y: at.y }; } });
    check(!s.result.passed && s.result.kept < s.L.stars[0], `a farmer stepping ${d} cell in the lane wins nothing with neighbours (kept ${s.result.kept})`);
  }
}

// ---------------------------------------------------------------- 2. determinism
{
  const trace = (seed, brainFn, hires) => { const d = []; const s = play(sim, { level: 9, seed, brain: brainFn(), hires, onTick: (s) => { if (Math.round(s.t / sim.DT) % 30 === 0) d.push(sim.digest(s)); } }); return { d: d.join(','), r: JSON.stringify(s.result) }; };
  const a = trace(7, careful, ['strong', 'child']), b = trace(7, careful, ['strong', 'child']), c = trace(8, careful, ['strong', 'child']);
  check(a.d === b.d && a.r === b.r, 'same seed and inputs: the same morning');
  check(a.d !== c.d, 'another seed: another morning');
  const d1 = trace(3, () => clumsy(3), []), d2 = trace(3, () => clumsy(3), []);
  check(d1.d === d2.d, 'the clumsy bot is reproducible too');
  const g = sim.dailyLevel(20261123), h = sim.dailyLevel(20261123);
  check(JSON.stringify(g) === JSON.stringify(h) && JSON.stringify(g) !== JSON.stringify(sim.dailyLevel(20261124)), "today's field is the same for everyone and changes daily");
  check(JSON.stringify(sim.dayLevel(20)) === JSON.stringify(sim.dayLevel(20)) && sim.LEVELS.length === 12 && JSON.stringify(sim.LEVELS[4]) === JSON.stringify(sim.dayLevel(5)), 'a day is the same field for everyone; the first twelve are LEVELS');
}

// ---------------------------------------------------------------- 3. the gradient (kit/curve.js)
{
  const steps = Array.from({ length: 400 }, (_, i) => i);
  for (const [name, pace] of Object.entries(sim.PACE)) { const bad = sim.CURVE.problems(steps, { mode: { sec: pace } }); check(bad.length === 0, `the curve keeps its promises for 400 days at pace ${name} (${bad.slice(0, 2).join('; ')})`); }
  const days = Array.from({ length: 60 }, (_, i) => sim.dayLevel(i + 1));
  check(steps.every(i => {
    const calm = sim.dayLevel(i + 1, { pace: sim.PACE.calm }), gentle = sim.dayLevel(i + 1, { pace: sim.PACE.gentle });
    return gentle.time > calm.time && gentle.sweep > calm.sweep && gentle.stars.every((n, k) => n === calm.stars[k]);
  }), 'Gentle delays and slows the rain without moving the star marks');
  check(days.every(L => L.cols <= 10 && L.rows <= 14 && L.cols >= 5), 'no field is wider than 10 or longer than 14 cells (a 320 px phone)');
  // The composed clock: a weather glass never takes a morning past 193 s, or past its own length when calm already is
  // longer (2026-12-02: day 73, calm, three glasses ran 247 s). Days 1 to 400, every pace, glass 0 to 3.
  let longest = 0, glassOver = 0;
  for (let d = 1; d <= 400; d++) for (const pace of Object.values(sim.PACE)) {
    const L = sim.dayLevel(d, { pace }), bare = sim.endTime(sim.create({ L, seed: 1 }));
    for (const glass of [1, 2, 3]) { const e = sim.endTime(sim.create({ L, seed: 1, tools: { glass } })); longest = Math.max(longest, e); if (e > Math.max(193, bare)) glassOver++; }
  }
  check(glassOver === 0, `no weather glass makes a morning longer than 193 s (${glassOver} cases; longest ${longest} s)`);
  check(days.every(L => L.time + L.sweep + sim.GRACE <= 180), `no morning is longer than 3 minutes (longest ${Math.max(...days.map(L => L.time + L.sweep))} s)`);
  check(days.every(L => L.stars[0] < L.stars[1] && L.stars[1] < L.stars[2] && L.stars[2] <= L.value), 'three rising star marks, the third within the field');
  const per = L => (L.time + L.sweep) / L.value;
  check(per(days[0]) > per(days[4]) && per(days[4]) > per(days[11]) && per(days[11]) > per(days[39]) && per(days[59]) >= 0.5, `seconds per grain fall and never under half a second (${[0, 4, 11, 39].map(i => per(days[i]).toFixed(2)).join(', ')})`);
  check(sim.LEVELS[0].crows === 0 && sim.LEVELS[1].crows > 0 && sim.LEVELS[2].help.includes('strong') && sim.LEVELS[2].goldN > 0 && sim.LEVELS[2].dir !== sim.LEVELS[0].dir, 'day 2 brings crows; day 3 brings a neighbour, golden wheat and a storm from another side');
  check(new Set(days.slice(12).map(L => L.shape)).size >= 5 && new Set(days.slice(12).map(L => L.dir)).size === 3, 'the days after twelve mix shapes and storm sides');
}

// ---------------------------------------------------------------- 4. players (measure.mjs has the tables)
{
  const SEEDS = [11, 28, 45, 62, 79, 96], opt = { on: SEEDS }, DAYS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  // An idle player, and one who only taps (hires and never moves), earns no star and no barn grain: every day, every daily.
  let idleBad = 0;
  for (let d = 1; d <= 40; d++) for (const L of [sim.dayLevel(d), sim.dailyLevel(d * 977)]) for (const hires of [[], L.help.filter(h => h !== 'strong'), L.help.filter(h => h !== 'fast')]) for (const tools of [{}, { boots: 4, straps: 3, glass: 3, tarp: 1, ox: 1 }]) {
    const r = play(sim, { level: d - 1, L, seed: d, hires, tools, brain: () => null }).result;
    if (r.stars > 0 || r.passed) idleBad++;
  }
  check(idleBad === 0, `an idle or tap-only player earns no star on days 1 to 40 and 40 daily fields (${idleBad} cases do)`);
  // The first minute: a skilled player has the first load in the cart inside 20 s and earns three stars on day 1; a
  // clumsy one earns a star. Both lose part of the field to the storm unless they go to it first.
  const one = SEEDS.map(seed => play(sim, { level: 0, seed, brain: careful() }));
  check(one.every(s => s.stats.firstLoad < 20), `day 1: the first cart load inside 20 s (${Math.max(...one.map(s => s.stats.firstLoad)).toFixed(1)} s at most)`);
  check(avg(one.map(s => s.result.stars)) >= 2.5, `day 1: storm-first earns three stars (${avg(one.map(s => s.result.stars)).toFixed(1)})`);
  const klutz = Array.from({ length: 20 }, (_, k) => play(sim, { level: 0, seed: 50 + k, brain: clumsy(50 + k) }).result);
  check(klutz.filter(r => r.passed).length >= 16 && avg(klutz.map(r => r.stars)) < 2.5, `day 1: a clumsy player passes (${klutz.filter(r => r.passed).length} of 20) without every star (${avg(klutz.map(r => r.stars)).toFixed(1)})`);
  // The order of cutting is a choice with a cost. With the storm, going to the storm's side first keeps more; with the
  // storm switched off (the same players, the same fields) the long walk only costs.
  const total = order => DAYS.reduce((a, d) => a + run(d, () => careful({ order }), opt).kept, 0);
  const storm = total('storm'), near = total('near');
  check(storm > near * 1.06, `days 1 to 12: storm-first keeps more than near-first (${storm.toFixed(0)} against ${near.toFixed(0)})`);
  sim.mutate('no-storm'); const storm0 = total('storm'), near0 = total('near'); sim.mutate(MUTATE ? 'free-help' : null);
  check(near0 > storm0, `with the storm switched off near-first is the better plan (${near0.toFixed(0)} against ${storm0.toFixed(0)}): the measure can fail`);
  check(near > 0.55 * storm, `near-first is not a dead plan (${near.toFixed(0)} against ${storm.toFixed(0)})`);
  // Small loads against full loads: walking to the cart with two sheaves keeps less.
  const two = DAYS.reduce((a, d) => a + run(d, () => careful({ order: 'storm', load: 2 }), opt).kept, 0);
  check(two < storm * 0.97, `carrying two at a time keeps less than full loads (${two.toFixed(0)} against ${storm.toFixed(0)})`);
  // Each tool changes an outcome somewhere, and nothing when tools are switched off.
  const T = [5, 12, 30], none = T.map(d => run(d, () => careful(), opt).kept);
  const gainOf = tools => T.map((d, i) => run(d, () => careful(), { ...opt, tools }).kept - none[i]);
  for (const id of sim.TOOL_IDS) { const g = gainOf({ [id]: sim.TOOLS[id].max }); check(Math.max(...g) >= 4, `${id}: changes what is kept on day ${T[g.indexOf(Math.max(...g))]} (+${Math.max(...g).toFixed(1)}; days ${T.join(', ')}: ${g.map(v => v.toFixed(1)).join(', ')})`); }
  sim.mutate('no-tools'); const dead = gainOf(Object.fromEntries(sim.TOOL_IDS.map(id => [id, sim.TOOLS[id].max]))); sim.mutate(MUTATE ? 'free-help' : null);
  check(dead.every(v => v === 0), 'with tools switched off no tool changes anything: the measure can fail');
  // Each neighbour is worth the pay somewhere, and hiring everyone is never the best plan.
  const H = [5, 7, 9, 12, 20], alone = Object.fromEntries(H.map(d => [d, run(d, () => careful(), opt).kept]));
  for (const id of sim.HELPERS) { const g = H.filter(d => sim.dayLevel(d).help.includes(id)).map(d => [d, run(d, () => careful(), { ...opt, hires: [id] }).kept - alone[d]]); const top = g.sort((a, b) => b[1] - a[1])[0]; check(top[1] >= 4, `${id}: worth the pay on day ${top[0]} (+${top[1].toFixed(1)} kept after wages)`); }
  // Whom to hire is a choice that changes with the day: the strong one pays on the day he is first offered; on days 7
  // and 9 a pair beats both trios (the fast one and the strong one never work together); the best single neighbour is
  // not the same on every day.
  check(run(3, () => careful(), { ...opt, hires: ['strong'] }).kept >= run(3, () => careful(), opt).kept + 4, 'day 3: the strong one is worth his pay on the day he is first offered');
  const keptWith = (d, hires) => run(d, () => careful(), { ...opt, hires }).kept;
  for (const d of [7, 9]) { const pairs = [['strong', 'child'], ['child', 'old'], ['strong', 'old'], ['fast', 'old']].map(h => keptWith(d, h)), trios = [['strong', 'child', 'old'], ['child', 'old', 'fast']].map(h => keptWith(d, h)); check(Math.max(...pairs) > Math.max(...trios), `day ${d}: the best pair beats hiring everyone who will come (${Math.max(...pairs).toFixed(0)} against ${Math.max(...trios).toFixed(0)})`); }
  const bestOne = d => sim.HELPERS.map(h => [keptWith(d, [h]), h]).sort((a, b) => b[0] - a[0])[0][1], picks = [7, 12, 20].map(bestOne);
  check(new Set(picks).size > 1, `the best single neighbour changes with the day (days 7, 12, 20: ${picks.join(', ')})`);
  // A whole season: tools carry a skilled player on; without them the days stop; the careless order stops sooner.
  const skilled = season(() => careful({ order: 'storm' }), { buy: 'cheap' }), bare = season(() => careful({ order: 'storm' }), { buy: 'none' }), lazy = season(() => careful({ order: 'near' }), { buy: 'cheap' }), weak = season(() => clumsy(3), { buy: 'cheap' });
  console.log(`season, storm-first with tools: ${skilled.row} ${skilled.bought.join(' ')}`);
  console.log(`season, storm-first, no tools:  ${bare.row}\nseason, near-first with tools:  ${lazy.row}\nseason, clumsy with tools:      ${weak.row}`);
  check(!skilled.stuck, `a skilled player who buys tools reaches day 30 (${skilled.row})`);
  check(bare.stuck >= 6 && bare.stuck <= 16, `the same player without tools sticks between day 6 and 16 (day ${bare.stuck})`);
  check(lazy.stuck > 0 && lazy.stuck < 30, `near-first with tools sticks before day 30 (day ${lazy.stuck})`);
  check(weak.stuck >= 3 && weak.stuck <= 8, `a clumsy player gets past day 2 and sticks by day 8 (day ${weak.stuck})`);
  check(skilled.bought.length && Number(skilled.bought[0].split('@')[1]) <= 3, `the first tool is bought by day 3 (${skilled.bought[0]})`);
  const lastBuy = Number(skilled.bought.at(-1).split('@')[1]);
  check(lastBuy >= 10, `the market lasts past day 10 (last tool on day ${lastBuy})`);
}

check(await musicClaims() === 0, 'the music claims hold (section 6)');
console.log(`${failures ? 'FAILED' : 'ok'}: ${failures} failure(s) in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
process.exit(failures ? 1 : 0);
