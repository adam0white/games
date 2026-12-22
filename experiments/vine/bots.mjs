// fnm exec --using=26.12.0 -- node experiments/vine/bots.mjs [--mutate] | music [--mutate]
// Scripted gardeners (gardener.js) play the rules (sim.js) with the inputs a person has: carry the lamp, flick to cut.
// None of them reads cue(), the finger the page draws. The claims are at the bottom of the file, each with its number.
// --mutate turns the lamp's light into daylight everywhere (the vine grows without being led) and must exit 1.
// music --mutate breaks the music two ways and must exit 1.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { WHO, gardener, fairSeed, dailySeed, dailyBedSeed, DAILY_MIX_FROM } from './gardener.js';

const source = new URL('./sim.js', import.meta.url);
const curveUrl = JSON.stringify(new URL('../kit/curve.js', import.meta.url).href);
const SWAP = {
  light: ['const light = lightAt(s, tip);', 'const light = 1;'],
  anger: ['s.anger * 1.22', 's.anger * 1'],
  feed: ['(s.tune.creep + (1 - s.tune.creep) * light)', 's.tune.creep'],
  dawn: ["else if (s.time >= s.night) s.status = 'dawn';", ''],
  guide: ['g.idle >= CUE.leadIdle || g.stalled', 'g.idle >= CUE.leadIdle'],
};
async function load(off) {
  let code = await readFile(source, 'utf8');
  if (off) { assert.ok(code.includes(SWAP[off][0]), `rule switch "${off}" still matches sim.js`); code = code.replace(SWAP[off][0], SWAP[off][1]); }
  return import('data:text/javascript;base64,' + Buffer.from(code.replace("'../kit/curve.js'", curveUrl)).toString('base64'));
}
const musicOnly = process.argv.includes('music');
const sim = await load(process.argv.includes('--mutate') && !musicOnly ? 'light' : null);
const { aim, createBed, prune, tick, cue, stars, BEDS, CURVE, PACE } = sim;
const seeds = Array.from({ length: 12 }, (_, i) => Math.imul(i + 1, 2654435761) >>> 0);

// ---------- Music (kit/music.js through song.js, 2026-11-24): node bots.mjs music [--mutate]
// Gardeners play beds on a stand-in audio clock that runs with the sim: one follows the bed's finger (cue), two others put a
// quarter, then three fifths, of their inputs somewhere random (a tap or a cut across a random spot), and one leaves the lamp
// on the window and never cuts. Claims: each tendril caught, bunch ripened, window reached and cut plays exactly one note of
// the bed's tune (or waits when four notes already wait) and nothing else plays one; a cut that drops a held tendril plays no
// note and is a missed note; a wilted flower, and a bed lost to dawn or bindweed, is a blow that thins the music; every note
// is on the score's grid, in its chord and in the tune's order (kit/check/music-claims.mjs); the heartbeat sounds only while
// a flower is under stress or the night is running out, the high note only when one of those is nearly over; the chords
// turn major only past four fifths of the bed's steps; and the music never changes the bed (a twin bed without it ends the same).
// --mutate runs twice with song.js broken on purpose (a cut that drops a tendril still plays; notes on a clock) and must fail.
async function musicClaims(mutate) {
  const { bench } = await import('../kit/check/music-claims.mjs');
  let code = await readFile(new URL('./song.js', import.meta.url), 'utf8');
  const right = '(lost ? 0 : cut)';
  assert.ok(code.includes(right), 'music mutation target exists');
  if (mutate === 'cut') code = code.replace(right, 'cut');
  if (mutate === 'clock') code = code.replace(right, '(Math.floor(s.time * 2) > Math.floor(s.time * 2 - 1 / 15) ? 1 : 0)');
  const { SONG, mood, look, heard } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
  const fail = [], sum = { beds: 0, minutes: 0, notes: 0, waits: 0, misses: 0, blows: 0, pulses: 0, highs: 0, worst: 0 };
  const count = g => ({ grips: g.arms.filter(a => a.grip >= 0).length, ripe: g.arms.filter(a => a.ripe).length, window: g.window.reached ? 1 : 0 });
  for (let level = 1; level <= BEDS; level++) for (let k = 0; k < 4; k++) for (const who of ['follow', 'quarter', 'most', 'neglect']) {
    const seed = 8731 + level * 271 + k, bed = createBed(level, seed), twin = createBed(level, seed), b = bench({ preset: SONG.preset }, seed);
    let r = (seed * 2654435761) >>> 0; const rnd = () => (r = (Math.imul(1664525, r) + 1013904223) >>> 0) / 4294967296;
    const wrong = { follow: 0, quarter: .25, most: .6, neglect: 0 }[who];
    let cuts = 0;
    for (let f = 0; f < 90 * 30 && bed.status === 'growing'; f++) {
      const before = look(bed, cuts), was = count(bed), deadBefore = bed.flowers.filter(x => x.dead).length;
      let cutNow = false;
      if (f % 15 === 0) {
        if (who === 'neglect') { aim(bed, bed.window.x, bed.window.y); aim(twin, twin.window.x, twin.window.y); }
        else if (wrong && rnd() < wrong) {
          const x = 30 + rnd() * 300, y = 60 + rnd() * 380;
          if (rnd() < .5) { aim(bed, x, y); aim(twin, x, y); } else { cutNow = prune(bed, x - 25, y, x + 25, y) > 0; prune(twin, x - 25, y, x + 25, y); }
        } else {
          const c = cue(bed);
          if (c && c.kind !== 'flick') { aim(bed, c.at.x, c.at.y); aim(twin, c.at.x, c.at.y); }
          else if (c) { cutNow = prune(bed, c.from.x, c.from.y, c.to.x, c.to.y) > 0; prune(twin, c.from.x, c.from.y, c.to.x, c.to.y); }
        }
      }
      if (cutNow) cuts++;
      tick(bed); tick(twin);
      const m = mood(bed); b.mood({ on: bed.status === 'growing', ...m });
      const h = heard(before, bed, cuts), got = b.heard(h), now = count(bed), dropped = Math.max(0, was.grips - now.grips);
      const earned = Math.max(0, now.grips - was.grips) + Math.max(0, now.ripe - was.ripe) + Math.max(0, now.window - was.window) + (cutNow && !dropped ? 1 : 0);
      if (h.notes !== earned) fail.push(`bed ${level} seed ${seed} (${who}): ${h.notes} notes for ${earned} steps and cuts`);
      if (h.misses !== dropped) fail.push(`bed ${level} seed ${seed} (${who}): a dropped tendril is not a missed note`);
      if (dropped && got.length > Math.max(0, now.grips - was.grips) + Math.max(0, now.ripe - was.ripe) + Math.max(0, now.window - was.window)) fail.push(`bed ${level} seed ${seed} (${who}): a cut that dropped a tendril played a note`);
      if (h.blows !== bed.flowers.filter(x => x.dead).length - deadBefore + (bed.status === 'dawn' || bed.status === 'choked' ? 1 : 0)) fail.push(`bed ${level} seed ${seed} (${who}): a wilted flower or a lost bed is not exactly one blow`);
      const n = b.song.log.length; b.advance(1 / 30);
      for (const l of b.song.log.slice(n)) {
        if (l.kind === 'pad' && l.major && m.progress <= b.P.turn) fail.push(`bed ${level} seed ${seed} (${who}): the chords turned major before four fifths of the bed`);
        if (l.kind === 'pulse' && m.danger <= .15) fail.push(`bed ${level} seed ${seed} (${who}): a heartbeat with no flower under stress and the night not running out`);
        if (l.kind === 'high' && m.light >= .28) fail.push(`bed ${level} seed ${seed} (${who}): the high note with no flower about to wilt and dawn not near`);
      }
    }
    const log = b.close();
    if (JSON.stringify(bed) !== JSON.stringify(twin)) fail.push(`bed ${level} seed ${seed} (${who}): the music changed the bed`);
    fail.push(...b.fail.map(f => `bed ${level} ${f}`));
    sum.beds++; sum.minutes += bed.time / 60; sum.pulses += log.filter(l => l.kind === 'pulse').length; sum.highs += log.filter(l => l.kind === 'high').length;
    for (const key of ['notes', 'waits', 'misses', 'blows']) sum[key] += b.n[key]; sum.worst = Math.max(sum.worst, b.n.worst);
  }
  console.log(`music${mutate ? ` (mutate ${mutate})` : ''}: ${sum.beds} beds, ${sum.minutes.toFixed(1)} minutes: ${sum.notes} tune notes (${(sum.notes / sum.minutes).toFixed(1)} a minute), ${sum.waits} with no note (four waiting), ${sum.misses} dropped tendrils (missed notes), ${sum.blows} wilts (blows), ${sum.pulses} heartbeat pulses, ${sum.highs} high notes; latest note ${(sum.worst * 1000).toFixed(0)} ms after its moment; ${fail.length} failures${fail.length ? ': ' + [...new Set(fail)].slice(0, 4).join('; ') : ''}`);
  return fail.length;
  return fail.length;
}
if (musicOnly) {
  if (process.argv.includes('--mutate')) {
    const caught = [await musicClaims('cut'), await musicClaims('clock')];
    console.log(caught.every(Boolean) ? 'mutation caught: both broken versions of the music fail' : 'MUTATION MISSED');
    process.exit(caught.every(Boolean) ? 1 : 2);
  }
  process.exit(await musicClaims() ? 1 : 0);
}

// ---------- The rules
// One gardener on one bed. kind: a name from gardener.js WHO, or 'name:option=value'.
function play(rules, level, seed, kind, mode = 'bed', pace = 'brisk', { hand = seed + level, rest } = {}) {
  const [name, ...kv] = typeof kind === 'string' ? kind.split(':') : [kind];
  const spec = typeof kind !== 'string' ? kind : kv.length ? { ...WHO[name], ...Object.fromEntries(kv.map(x => x.split('=')).map(([a, b]) => [a, Number(b)])) } : name;
  const s = rules.createBed(level, seed, mode, { pace, rest }), step = gardener(spec, hand);
  while (s.status === 'growing' && s.time < 200) {
    const a = step(s);
    if (a?.aim) rules.aim(s, a.aim.x, a.aim.y); else if (a?.cut) rules.prune(s, a.cut.from.x, a.cut.from.y, a.cut.to.x, a.cut.to.y);
    rules.tick(s);
  }
  return s;
}
function row(kind, { rules = sim, mode = 'bed', pace = 'brisk', levels = BEDS, rest } = {}) {
  return Array.from({ length: levels }, (_, i) => {
    const runs = seeds.map(seed => play(rules, i + 1, seed, kind, mode, pace, { rest })), won = runs.filter(s => s.status === 'won');
    return { level: i + 1, wins: won.length, opens: runs.filter(s => rules.stars(s) >= 2).length, stars: runs.reduce((a, s) => a + rules.stars(s), 0) / runs.length,
      time: won.length ? won.reduce((a, s) => a + s.time, 0) / won.length : null, night: runs[0].night,
      cuts: runs.reduce((a, s) => a + s.weedCuts, 0) / runs.length, why: [...new Set(runs.filter(s => s.status !== 'won').map(s => s.status))].join('+') };
  });
}
const N = seeds.length, show = r => r.map(c => `${c.wins}`).join(' ');
const report = [];
const say = (name, r, extra = '') => report.push(`${name.padEnd(22)} wins of ${N} per bed: ${show(r)}${extra}`);
const withWeed = [], bare = [];
for (let level = 1; level <= BEDS; level++) (createBed(level, 1).roots.length ? withWeed : bare).push(level);

// 1. A player who does nothing loses every bed, in every mode and at both paces: dawn comes, or the bindweed takes the window.
for (const pace of ['brisk', 'calm']) {
  const idle = row('idle', { pace });
  assert.ok(idle.every(c => c.wins === 0), `idle (${pace}) never wins: ${show(idle)}`);
  if (pace === 'brisk') say('idle', idle, `; ends: ${idle.map(c => c.why).join(' ')}`);
}
assert.ok(row('idle', { mode: 'endless', levels: 14 }).every(c => c.wins === 0), 'idle never wins an arbour span');
assert.ok(row('idle', { mode: 'daily', levels: 1 })[0].wins === 0, 'idle never wins the daily glasshouse');

// 2. One input is not enough: a single tap that puts the lamp on the window wins nothing, on bed 1 or any other.
const oneTap = row('oneTap');
assert.ok(oneTap.every(c => c.wins === 0), `one tap never wins: ${show(oneTap)}`);
say('one tap on the window', oneTap);
// 3. Nor is parking the lamp on each goal and waiting: the light does not reach the vine from there.
const parker = row('parker');
assert.ok(parker.every(c => c.wins === 0), `parking the lamp on the goals never wins: ${show(parker)}`);
say('lamp parked on goals', parker);

// 4. A skilled gardener (leads the lamp, ripens every bunch, cuts when it matters) wins every bed with three stars
// nearly always, and reaches the first window within 20 seconds.
const skilled = row('skilled');
assert.ok(skilled.every(c => c.wins === N), `skilled wins every bed: ${show(skilled)}`);
assert.ok(skilled.every(c => c.stars >= 2.5), `skilled keeps at least 2.5 stars a bed: ${skilled.map(c => c.stars.toFixed(1))}`);
assert.ok(skilled[0].time <= 20, `first window within 20 s (${skilled[0].time.toFixed(1)} s)`);
assert.ok(skilled.every(c => c.time < c.night - 1.5), 'skilled finishes each bed at least 1.5 s before dawn');
say('skilled', skilled, `; seconds: ${skilled.map(c => c.time.toFixed(0)).join(' ')}; nights: ${skilled.map(c => c.night.toFixed(0)).join(' ')}`);

// 5. Choice: cut or not. A gardener who never cuts loses every bed that has bindweed and wins beds that have none.
const walker = row('walker');
for (const level of withWeed) assert.equal(walker[level - 1].wins, 0, `never cutting loses bed ${level}`);
for (const level of [1, 2, 6]) assert.equal(walker[level - 1].wins, N, `never cutting still wins bed ${level}, which has no bindweed`);
say('never cuts', walker);

// 6. Choice: when to cut. Every cut makes the bindweed faster and its rest shorter. Cutting it the moment it moves
// runs the night out on the beds with two roots; holding the cut until it is close wins them.
const mower = row('skilled:guard=999');
const twoRoots = Array.from({ length: BEDS }, (_, i) => i + 1).filter(level => createBed(level, 1).roots.length >= 2);
for (const level of twoRoots) assert.equal(mower[level - 1].wins, 0, `cutting at once, always, loses bed ${level}`);
say('cuts at once, always', mower, `; bindweed cuts: ${mower.map(c => c.cuts.toFixed(0)).join(' ')}`);
// The measurement can fail: with the anger rule switched off the same gardener wins those beds.
const tame = row('skilled:guard=999', { rules: await load('anger') });
for (const level of twoRoots) assert.ok(tame[level - 1].wins >= N - 1, `with no anger, cutting at once wins bed ${level} (${tame[level - 1].wins})`);
say('  same, anger off', tame);

// A bed's first six cuts take anger from its initial value to its cap. Inspect actual regrowth after each cut.
for (const [mode, day, rest, minimum] of [
  ['bed', null, 'classic', 0.6], ['bed', null, 'long', 0.9],
  ['daily', '2026-12-11', 'long', 1.925 / 3], ['daily', '2026-12-12', 'long', 0.9],
]) {
  const s = createBed(15, 68229, mode, { day, rest });
  const step = gardener({ ...WHO.skilled, guard: 999 });
  let shortest = Infinity;
  while (s.status === 'growing' && s.weedCuts < 6) {
    const action = step(s);
    if (action?.aim) aim(s, action.aim.x, action.aim.y);
    if (action?.cut) {
      const before = new Set(s.tips);
      prune(s, action.cut.from.x, action.cut.from.y, action.cut.to.x, action.cut.to.y);
      for (const tip of s.tips) {
        if (!tip.weed || before.has(tip)) continue;
        if (s.weedCuts === 1) assert.equal(tip.sleep, s.tune.regrow / 1.22, 'the first cut still buys the full rest');
        shortest = Math.min(shortest, tip.sleep);
      }
    }
    tick(s);
  }
  assert.equal(s.weedCuts, 6);
  assert.equal(shortest, minimum, `${mode} ${day ?? ''} ${rest}: shortest bindweed rest after six cuts`);
}
const longRest = row('skilled:guard=999', { rest: 'long' });
for (const level of twoRoots) assert.equal(longRest[level - 1].wins, N, `with the 0.9 s rest, cutting at once wins bed ${level}`);
say('  same, 0.9 s minimum', longRest);

// 7. Choice: grapes or the window. A dash for the window alone finishes sooner and earns one star; the bunches and
// flowers are the second star, and the third needs them and the moon's mark.
const dasher = row('dasher');
for (const c of dasher) {
  const s = createBed(c.level, 1);
  if (s.arms.length && c.wins) assert.ok(c.stars <= 1.3, `a dash earns about one star on bed ${c.level} (${c.stars})`);
  if (s.arms.length >= 2) assert.ok(c.time < skilled[c.level - 1].time - 1, `a dash is quicker on bed ${c.level}`);
}
// Two stars open the next bed (main.js), so the dash opens nothing where there are grapes, cuts or no cuts.
const blind = row('dasher:cuts=0');
for (const c of [...dasher, ...blind]) if (createBed(c.level, 1).arms.length) assert.equal(c.opens, 0, `a dash opens nothing on bed ${c.level}`);
say('dash, never cutting', blind, `; opens the next bed: ${blind.map(c => c.opens).join(' ')}`);
say('dash for the window', dasher, `; stars: ${dasher.map(c => c.stars.toFixed(1)).join(' ')}`);

// 8. Where the lamp stands matters twice: the vine grows only in its light, and bindweed runs faster in it.
// With that second rule off, the gardener who never cuts gets further.
const unfed = row('walker', { rules: await load('feed') });
const walked = walker.reduce((a, c) => a + c.wins, 0), unfedWins = unfed.reduce((a, c) => a + c.wins, 0);
assert.ok(unfedWins > walked, `bindweed feeding on lamplight costs the never-cutter beds (${walked} wins with it, ${unfedWins} without)`);
say('  never cuts, feed off', unfed);

// 9. A slower, less exact gardener (an input every 0.55 s, one in eight off target) clears the early beds and is
// stretched by the late ones; the longer night (the Night setting) helps.
const casual = row('casual'), calm = row('casual', { pace: 'calm' });
for (const c of casual) assert.ok(c.wins >= (c.level <= 10 ? N - 2 : N / 2), `casual on bed ${c.level}: ${c.wins} of ${N}`);
assert.ok(casual.slice(10).some(c => c.stars < 2.5), 'the last beds cost the casual gardener stars');
assert.ok(calm.reduce((a, c) => a + c.wins, 0) >= casual.reduce((a, c) => a + c.wins, 0), 'the long night is no harder');
assert.ok(casual.slice(0, 10).every(c => c.opens >= N - 3) && casual.every(c => c.opens >= 3), `casual opens the next bed: ${casual.map(c => c.opens)}`);
say('casual', casual, `; opens the next bed: ${casual.map(c => c.opens).join(' ')}; stars: ${casual.map(c => c.stars.toFixed(1)).join(' ')}`);
say('casual, long night', calm);

// 10b. The beds as planted. The rows above use seeds 1 to N; the page plants each numbered bed with one seed of its own
// (sim.js bedSeed), so that exact bed is held to its own line. (The first table of seeds failed this: on bed 15's page
// seed the skilled gardener lost a flower every time.)
{
  const one = (level, kind, seed, pace) => { const s = play(sim, level, sim.bedSeed(level), kind, 'bed', pace, { hand: seed }); return s.status === 'won' ? stars(s) : 0; };
  const opens = [];
  for (let level = 1; level <= BEDS; level++) {
    for (const every of [0.2, 0.3, 0.45]) for (const pace of ['brisk', 'calm'])
      assert.equal(one(level, { ...WHO.skilled, every }, 1, pace), 3, `planted bed ${level}: skilled, an input every ${every} s, ${pace} night`);
    opens.push(Array.from({ length: N }, (_, i) => one(level, 'casual', i + 1, 'brisk')).filter(n => n >= 2).length);
    assert.equal(one(level, 'idle', 1, 'brisk'), 0, `planted bed ${level}: idle`);
    if (createBed(level, 1).arms.length) assert.ok(one(level, 'dasher', 1, 'brisk') < 2, `planted bed ${level}: the dash opens nothing`);
  }
  assert.ok(opens.slice(0, 11).every(n => n >= N - 2) && opens.every(n => n >= N / 2), `planted beds: casual opens the next bed ${opens}`);
  report.push(`as planted            skilled three stars on all ${BEDS} at an input every 0.2, 0.3 and 0.45 s, both nights; casual opens the next bed, of ${N}: ${opens.join(' ')}`);
}

// 10. Something new keeps arriving: bindweed on bed 3, a flower under an old bough on 4, frost on 6, a second plant on 7,
// two bindweed roots by 9, a third plant on 10.
assert.ok(createBed(3, 1).roots.length === 1 && !createBed(2, 1).roots.length, 'bindweed arrives on bed 3');
assert.ok(createBed(4, 1).flowers.length === 1, 'a flower arrives on bed 4');
assert.ok(createBed(6, 1).frost.length === 1, 'frost arrives on bed 6');
assert.ok(createBed(7, 1).kind !== createBed(1, 1).kind && createBed(10, 1).kind !== createBed(7, 1).kind, 'three plants');
assert.ok(createBed(9, 1).roots.length === 2, 'two bindweed roots on bed 9');
// Frost is a rule, not a picture: a gardener who keeps leading from far off in a cold pane takes longer, or loses.
{
  const near = row('skilled'), far = row('skilled:thaw=0');
  const frosty = near.filter(c => { const s = createBed(c.level, 1); return s.frost.length && !s.plant.hardy; }).map(c => c.level);
  const cost = frosty.map(l => far[l - 1].wins < N ? Infinity : far[l - 1].time - near[l - 1].time);
  assert.ok(cost.every(c => c > 1), `leading from far off in frost costs more than a second on beds ${frosty}: ${cost.map(c => c.toFixed(1))}`);
  report.push(`frost (beds ${frosty.join(' ')}): seconds lost by not bringing the lamp close: ${cost.map(c => c.toFixed(1)).join(' ')}`);
}

// 11. The gradient (kit/curve.js) is sound far past the last bed, at both paces, and its floors hold: the night is never
// shorter than 1.08 times the skilled route.
const far = [0, 1, 2, 3, 4, 6, 8, 10, 14, 20, 40, 100, 400];
for (const pace of ['brisk', 'calm']) assert.deepEqual(CURVE.problems(far, { mode: PACE[pace] }), [], `the gradient has no problems (${pace})`);
assert.ok(CURVE.at(1e6).slack >= 1.08 && CURVE.at(1e6).wilt >= 5 && CURVE.at(1e6).regrow >= 0.9, 'floors in human units hold');
for (let level = 2; level <= BEDS; level++) assert.ok(createBed(level, 1).tune.slack < createBed(level - 1, 1).tune.slack, 'each bed has a tighter night than the last');

// 12. The arbour and tonight's glasshouse are generated; a bed is offered only if the skilled gardener can take two
// stars on it (fairSeed). The arbour ends for the casual gardener somewhere: it is a run, not a walk.
{
  let fair = 0, total = 0;
  for (let level = 1; level <= 14; level++) for (const seed of seeds.slice(0, 6)) {
    const use = fairSeed(sim, level, seed, 'endless'); total++;
    if (stars(play(sim, level, use, 'skilled', 'endless')) >= 2) fair++;
  }
  assert.ok(fair >= total - 1, `arbour spans the skilled gardener takes two stars on: ${fair} of ${total}`);
  for (const seed of [20260401, ...seeds.slice(0, 6)]) {
    const brisk = fairSeed(sim, 1, seed, 'daily', 'brisk');
    const calm = fairSeed(sim, 1, seed, 'daily', 'calm');
    assert.equal(brisk, calm, 'a daily bed has the same seed at every pace');
    const geometry = (use, pace) => {
      const { window, arms, flowers, frost } = createBed(1, use, 'daily', { pace });
      return { window, arms, flowers, frost };
    };
    assert.deepEqual(geometry(brisk, 'brisk'), geometry(calm, 'calm'));
    for (const pace of ['brisk', 'calm'])
      assert.ok(stars(play(sim, 1, brisk, 'skilled', 'daily', pace)) >= 2, `daily ${seed}: two stars at ${pace}`);
  }
  // The first trellis eye's side changes with the date (sweep 2026-12-02: the date's digits kept it on the right for
  // 307 days in a row). Dates before DAILY_MIX_FROM keep their seed.
  assert.equal(dailySeed('2026-12-02'), 20261202, 'a glasshouse already played keeps its seed');
  const sides = Array.from({ length: 90 }, (_, i) => {
    const day = new Date(Date.parse(DAILY_MIX_FROM + 'T12:00:00Z') + i * 86400000).toISOString().slice(0, 10);
    return createBed(1, fairSeed(sim, 1, dailySeed(day), 'daily'), 'daily').arms[0].x > 180;
  });
  let run = 1, longest = 1;
  for (let i = 1; i < sides.length; i++) longest = Math.max(longest, run = sides[i] === sides[i - 1] ? run + 1 : 1);
  const right = sides.filter(Boolean).length;
  assert.ok(longest <= 10 && right >= 27 && right <= 63, `first eye on the right on ${right} of 90 days, longest run ${longest}`);
  const daily = seeds.map(seed => fairSeed(sim, 1, seed, 'daily')).map(seed => [stars(play(sim, 1, seed, 'skilled', 'daily')), play(sim, 1, seed, 'casual', 'daily').status === 'won']);
  assert.ok(daily.every(d => d[0] >= 2), 'every daily glasshouse can be won with two stars');
  const casualDaily = daily.filter(d => d[1]).length;
  assert.ok(casualDaily >= 3 && casualDaily < N, `the daily glasshouse is hard but not closed to a casual gardener (${casualDaily} of ${N})`);
  const deep = row('casual', { mode: 'endless', levels: 14 });
  assert.ok(deep.slice(0, 4).every(c => c.wins >= N - 2) && deep.slice(7).some(c => c.wins <= N / 2), 'the arbour starts kind and ends runs');
  report.push(`arbour: skilled two stars on ${fair} of ${total} offered spans; casual wins per span ${show(deep)}; daily: casual wins ${casualDaily} of ${N}`);
}

// 13. The same seed grows the same bed, and the bed stays a tree.
for (const level of [1, 5, 9, 15]) {
  const a = play(sim, level, 99, 'casual'), b = play(sim, level, 99, 'casual');
  assert.equal(JSON.stringify(a), JSON.stringify(b), 'deterministic');
  a.nodes.forEach((n, i) => {
    assert.ok(Number.isFinite(n.x) && Number.isFinite(n.y) && n.x >= 0 && n.x <= 360 && n.y >= 0 && n.y <= 440);
    assert.ok(n.parent < i);
    if (n.alive && n.parent >= 0) assert.ok(a.nodes[n.parent].alive, 'living wood connects to its root');
  });
  for (const t of a.tips) assert.ok(a.nodes[t.node].alive, 'a growing tip has living wood');
}

// 14. The teaching is sound, and the gardeners above do not lean on it: a player who only does what the finger shows
// (cue) wins beds 1 to 7, and gardener.js never calls cue.
assert.ok(!/\bcue\s*\(/.test((await readFile(new URL('./gardener.js', import.meta.url), 'utf8')).replace(/\/\/.*$/gm, '')), 'gardener.js does not read the cue');
// The finger is timed as the page times it (sim.js guide(), steer() at 60 Hz, the bed at 30 Hz); the player does each
// newly shown step 150 ms after it appears. Sweep 2026-12-02: with the 2.2 s wait after every input this player lost
// beds 3, 5, 6 and 7. --guide-old swaps in that timing, and must fail.
{
  const rules = process.argv.includes('--guide-old') ? await load('guide') : sim;
  for (let level = 1; level <= 7; level++) {
    const s = rules.createBed(level, rules.bedSeed(level)), g = { idle: 0, threat: 0, planned: null, plannedAt: -1 };
    let elapsed = 0, started = false, shown = null, key = '', seenAt = 0, last = -1, done = null;
    for (let f = 1; s.status === 'growing'; f++) {
      elapsed += 1 / 60;
      if (f % 2 === 0) rules.tick(s);
      if (s.status !== 'growing') break;
      const next = rules.guide(s, g, 1 / 60, elapsed, { started });
      const k = !next ? '' : next.kind === 'flick' ? 'flick' + next.why + Math.round(next.from.x / 60) + ':' + Math.round(next.from.y / 60) : next.kind + Math.round(next.at.x / 24) + ':' + Math.round(next.at.y / 24);
      if (k !== key) { key = k; shown = next; seenAt = elapsed; }
      if (!shown || shown === done || elapsed - seenAt < 0.15 || elapsed - last < 0.15) continue;
      done = shown; last = elapsed; started = true;
      const idle = g.idle; g.idle = 0;
      if (shown.kind === 'flick') { if (rules.prune(s, shown.from.x, shown.from.y, shown.to.x, shown.to.y)) rules.afterCut(g, idle); }
      else { rules.aim(s, shown.at.x, shown.at.y); if (!s.tips.some(t => !t.weed && rules.lightAt(s, t) > 0)) g.idle = rules.CUE.leadIdle; }
    }
    assert.ok(rules.stars(s) >= 2, `following the finger as shown takes two stars on bed ${level} (${s.status}, ${rules.stars(s)} stars)`);
  }
}

// A daily can be the first bed. On Dec 4 the shade cue used to hide the cut until the bed was lost.
for (const day of ['2026-12-03', '2026-12-04']) {
  const s = createBed(1, dailyBedSeed(sim, day), 'daily', { day });
  const g = { idle: 0, threat: 0, plannedAt: -1 };
  while (s.status === 'growing' && !s.weedCuts) {
    tick(s);
    const c = sim.guide(s, g, sim.DT, s.time, { teachWeed: true });
    if (c?.why !== 'weed') continue;
    assert.equal(c.kind, 'flick');
    assert.ok(Math.hypot(c.to.x - c.from.x, c.to.y - c.from.y) >= 30, 'a long enough stroke');
    prune(s, c.from.x, c.from.y, c.to.x, c.to.y);
    assert.equal(s.weedCuts, 1, 'the demonstrated stroke cuts bindweed');
  }
  assert.equal(s.status, 'growing', `${day}: a cut before bindweed reaches the window`);
}

// 15. A careless cut costs: a flick across the player's own stem under a held bunch drops the bunch.
{
  const s = createBed(2, 5), step = gardener('skilled', 5);
  while (s.status === 'growing' && !s.arms[0].ripe) { const a = step(s); if (a?.aim) aim(s, a.aim.x, a.aim.y); tick(s); }
  const n = s.nodes[2];
  assert.ok(prune(s, n.x - 30, n.y, n.x + 30, n.y) > 0 && s.arms[0].grip === -1 && !s.arms[0].ripe, 'cutting the stem drops the bunch');
}

// 16. A wilted flower is past danger (sweep 2026-12-02): it held the danger music at full for the rest of the night.
{
  const { mood } = await import('./song.js');
  const s = createBed(4, 5);
  for (const f of s.flowers) { f.dead = true; f.stress = 1; }
  assert.ok(s.flowers.length > 0 && mood(s).danger < 0.5, `danger ${mood(s).danger} with only wilted flowers early in the night`);
}

// 17. A lamp held right on a frozen tip thaws it (sweep 2026-12-02): the frost warning stayed on while the tip waited.
{
  const sim = await import('./sim.js');
  const s = sim.createBed(6, sim.bedSeed(6)), tip = s.tips.find(t => !t.weed);
  s.plant.hardy = false; s.frost = [{ x: tip.x, y: tip.y, r: 60 }];
  s.lamp = { x: tip.x, y: tip.y - 50 }; sim.tick(s); assert.ok(tip.cold, 'a tip in frost, lamp 50 away: cold');
  s.lamp = { x: tip.x, y: tip.y }; sim.tick(s);
  assert.ok(!tip.cold, 'the lamp on the tip thaws it');
}

// 18. A close finish goes to the first tip across the window's edge, and only before dawn (sweep 2026-12-02: the order of
// the checks decided it; bed 13 casual 1737 lost to bindweed that arrived 5 ms later, bed 12 casual 142 won after dawn).
{
  const sim = await import('./sim.js');
  // A bed with one vine tip and one bindweed tip aimed straight at the window; `v` and `w` say where along this tick's
  // step each crosses the window's edge (0 start, 1 end); `dawn` is where along the tick the night ends.
  const race = (v, w, dawn = 9) => {
    const s = sim.createBed(3, sim.bedSeed(3)), vine = sim.leader(s), weed = s.tips.find(t => t.weed);
    s.tips = [weed, vine]; s.lamp = { ...s.window };
    const set = (t, gap) => { const a = Math.atan2(t.y - s.window.y, t.x - s.window.x) || 1; t.x = s.window.x + Math.cos(a) * gap; t.y = s.window.y + Math.sin(a) * gap; t.angle = a + Math.PI; t.sleep = 0; t.budget = Infinity; };
    for (const t of s.tips) set(t, 60);
    const dry = structuredClone(s), step = new Map();   // how far each tip moves in one tick from here
    sim.tick(dry); dry.tips.forEach((t, i) => step.set(i, Math.hypot(t.x - s.tips[i].x, t.y - s.tips[i].y)));
    set(weed, 22 + step.get(0) * w); set(vine, 22 + step.get(1) * v);
    s.night = s.time + sim.DT * dawn;
    sim.tick(s);
    return s.status + (s.window.reached ? '+window' : '');
  };
  assert.equal(race(0.2, 0.8), 'won+window', 'the vine crossed first: the window is the vine\'s');
  assert.equal(race(0.8, 0.2), 'choked', 'the bindweed crossed first');
  assert.equal(race(0, 0), 'choked', 'a tie (both on the edge as the tick starts) goes to the bindweed');
  assert.equal(race(0.6, 2, 0.3), 'dawn', 'the vine crossed after dawn: the night is lost');
  assert.equal(race(0.3, 2, 0.6), 'won+window', 'the vine crossed before dawn');
}

// 20. The music turns on the final approach on every bed (sweep 2026-12-02: with two trellis eyes or fewer the
// progress the chords read never passed four fifths, so the turn to major never came before the window).
{
  const sim = await import('./sim.js'), { mood } = await import('./song.js');
  for (let level = 1; level <= BEDS; level++) {
    const s = sim.createBed(level, sim.bedSeed(level));
    let top = 0;
    for (let f = 0; s.status === 'growing'; f++) {
      if (f % 9 === 0) { const c = sim.cue(s); if (c?.kind === 'flick') sim.prune(s, c.from.x, c.from.y, c.to.x, c.to.y); else if (c) sim.aim(s, c.at.x, c.at.y); }
      sim.tick(s);
      if (s.status === 'growing') top = Math.max(top, mood(s).progress);
    }
    assert.ok(s.status !== 'won' || top > 0.8, `bed ${level}: the music turns before the window (progress reached ${top.toFixed(2)})`);
  }
}

// 21. A flick across the trunk and its first side branch (2026-12-22, lab-wozb item 2): both stems hang from one joint, and
// the bud left there took the side branch's five joints, so three seconds later the bed had no growing tip and no finger.
{
  const old = createBed(1, sim.bedSeed(1)); prune(old, 120, 380, 180, 380); aim(old, 160, 300);
  for (let i = 0; i < 150; i++) tick(old);
  assert.equal(old.tips.filter(t => !t.weed).length, 0, 'without fork: lead the same cut leaves no tip (the daily filter keeps this rule)');
  const s = createBed(1, sim.bedSeed(1), 'bed', { fork: 'lead' });
  assert.ok(prune(s, 120, 380, 180, 380) > 0, 'the low flick cuts');
  assert.ok(s.tips.some(t => !t.weed && t.depth === 0 && t.budget === Infinity), 'the bud at a fork is the leading shoot');
  aim(s, 160, 300);
  for (let i = 0; i < 150; i++) tick(s);
  assert.ok(s.tips.some(t => !t.weed), 'five seconds after the low cut the vine still has a growing tip');
}

// 22. Gentle bindweed (a setting, off by default, 2026-12-22). Off, the bed is the same bed tick for tick; on, uncut bindweed
// takes longer to reach the window. The owner's question is how long a player should have; these are the measured times.
{
  const uncut = (level, seed, mode, who, o) => {
    const s = createBed(level, seed, mode, o), step = gardener(who, 3);
    while (s.status === 'growing' && s.time < 200) { const a = step(s); if (a?.aim) aim(s, a.aim.x, a.aim.y); tick(s); }
    return s;
  };
  for (const level of [3, 9, 15]) {
    const a = uncut(level, sim.bedSeed(level), 'bed', 'walker', {}), b = uncut(level, sim.bedSeed(level), 'bed', 'walker', { weed: 'classic' });
    assert.deepEqual(b, a, `bed ${level}: the standard bindweed is the bed as it was`);
    assert.equal(a.gentle, undefined);
  }
  const day = '2026-12-22', seed = dailyBedSeed(sim, day), t = s => s.status === 'choked' ? s.time.toFixed(1) + ' s' : `${s.status} at ${s.time.toFixed(1)} s`;
  const cells = [];
  for (const [name, level, sd, mode] of [['bed 3', 3, sim.bedSeed(3), 'bed'], [`daily ${day}`, 1, seed, 'daily']]) {
    const c = ['walker', 'idle'].map(who => uncut(level, sd, mode, who, { day })), g = ['walker', 'idle'].map(who => uncut(level, sd, mode, who, { day, weed: 'gentle' }));
    assert.equal(c[1].status, 'choked', `${name}: left alone, standard bindweed takes the window`);
    assert.equal(g[1].status, 'choked', `${name}: left alone, gentle bindweed still takes the window`);
    assert.ok(g[1].time >= c[1].time * 1.4, `${name}: gentle bindweed takes at least 1.4 times as long (${t(c[1])} against ${t(g[1])})`);
    cells.push(`${name}: standard ${t(c[0])} lamp led, ${t(c[1])} lamp left; gentle ${t(g[0])} lamp led, ${t(g[1])} lamp left`);
  }
  if (!process.argv.includes('--mutate')) assert.equal(uncut(3, sim.bedSeed(3), 'bed', 'walker', {}).time.toFixed(2), '5.90', 'bed 3, lamp led, no cut: the bindweed arrives at 5.90 s, as measured for the owner');
  report.push('uncut bindweed at the window   ' + cells.join(' · '));
}

// 23. The fork rule is dated for the daily (review 2026-12-22): the same shared bed must give the same result to a player
// before and after a deploy, so tonight's glasshouse keeps the old rule until sim.FORK_FROM and takes the new one from it.
// The campaign and the arbour take it at once. The bed each day draws is still chosen under the old rule (gardener.js is
// not changed), so the played rule is vetted here: on 60 days from the switch the skilled gardener keeps two stars.
{
  const twoStem = (mode, day) => {
    const s = createBed(1, mode === 'daily' ? dailyBedSeed(sim, day) : sim.bedSeed(1), mode, { fork: 'lead', day });
    assert.ok(prune(s, 120, 380, 180, 380) > 0, `${mode} ${day ?? ''}: the two-stem flick cuts`);
    aim(s, 160, 300);
    for (let i = 0; i < 150 && s.status === 'growing'; i++) tick(s);
    return s.tips.filter(t => !t.weed).length;
  };
  const before = new Date(Date.parse(sim.FORK_FROM) - 864e5).toISOString().slice(0, 10);
  assert.equal(sim.FORK_FROM, '2026-12-26');
  assert.equal(twoStem('daily', '2026-12-22'), 0, 'today\'s daily keeps the old fork rule');
  assert.equal(twoStem('daily', before), 0, 'the daily before the switch keeps the old fork rule');
  assert.ok(twoStem('daily', sim.FORK_FROM) > 0, 'the daily of the switch day has the new fork rule');
  assert.ok(twoStem('bed') > 0 && twoStem('endless') > 0, 'the campaign and the arbour have the new fork rule at once');
  let kept = 0;
  for (let i = 0; i < 60; i++) {
    const day = new Date(Date.parse(sim.FORK_FROM) + i * 864e5).toISOString().slice(0, 10), seed = dailyBedSeed(sim, day);
    const ok = Object.keys(PACE).every(pace => { const s = createBed(1, seed, 'daily', { pace, fork: 'lead', day }), step = gardener('skilled', seed);
      while (s.status === 'growing' && s.time < 200) { const a = step(s); if (a?.aim) aim(s, a.aim.x, a.aim.y); else if (a?.cut) prune(s, a.cut.from.x, a.cut.from.y, a.cut.to.x, a.cut.to.y); tick(s); }
      return stars(s) >= 2; });
    kept += ok;
  }
  assert.equal(kept, 60, `on 60 dailies from ${sim.FORK_FROM} the skilled gardener keeps two stars under the rule the page plays (${kept})`);
  // The moon's-star cue is for a third star still open: every flower alive and no trellis eye taken by bindweed.
  const s = createBed(9, sim.bedSeed(9));
  assert.equal(sim.thirdStarOpen(s), true);
  s.arms[0].choked = 3;
  assert.equal(sim.thirdStarOpen(s), false, 'a choked eye has already cost the third star');
}

console.log(report.join('\n'));
assert.equal(await musicClaims(), 0, 'the music claims hold');
console.log('bots ok');
