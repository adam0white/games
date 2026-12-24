import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const mutation = process.argv.includes('--mutate');
// node bots.mjs music [--mutate]: only the music claims (below), and --mutate then breaks the music, not the rules.
const musicOnly = process.argv.includes('music');
const source = new URL('./sim.js', import.meta.url);
let simulation = await import(source);
if (mutation && !musicOnly) {
  const normal = 'vy += dogY * force;';
  const broken = 'vy -= dogY * force;';
  const code = await readFile(source, 'utf8');
  assert.ok(code.includes(normal), 'mutation target exists');
  // sim.js imports the kit by a relative path, which a data: URL cannot resolve: point it at the real file.
  const kit = new URL('../kit/curve.js', import.meta.url).href;
  assert.ok(code.includes("'../kit/curve.js'"), 'kit import target exists');
  simulation = await import('data:text/javascript;base64,' + Buffer.from(code.replace(normal, broken).replace("'../kit/curve.js'", `'${kit}'`)).toString('base64'));
}
const { createGame, step, command, leftEdge, rightEdge, GATE, PEN, HOME_POINTS, RESCUE_POINTS } = simulation;
const { cue, steerable } = await import('./teach.js');
const { players } = await import('./players.mjs');
const FRAME = 1 / 30;

// A stationary press on the gate cue must wait for the approaching dog.
{
  const page = await readFile(new URL('./main.js', import.meta.url), 'utf8');
  const hold = page.slice(page.indexOf('function holdIfStill('), page.indexOf('const hints ='));
  for (const dragged of [false, true]) {
    const game = createGame(2, 2), gate = game.terrain.gate, point = { x: 180, y: 275 };
    Object.assign(game.dog, { x: 180, y: 490 });
    Object.assign(game.sheep[0], { x: gate.x, y: gate.y + gate.height + 1 });
    const gesture = { held: false, stillFor: 0, start: dragged ? { x: 180, y: 490 } : point };
    const advance = runInNewContext(hold + '\n() => { holdIfStill(1/60); step(game, 1/60, target); }', {
      game, step, gesture, target: point, steerable, PRESS: { firm: .43 }, options: { get: () => 'firm' },
      whistle: type => command(game, type),
    });
    for (let i = 0; i < 450; i++) advance();
    assert.ok(gate.open, dragged ? 'drag then hold opens the gate' : 'a direct hold opens the gate');
  }
}

const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

const { sweep, distance, intent, careful, drive, bulk, play } = players(simulation);

function penCount(game) {
  return game.sheep.filter(animal => animal.status === 'home').length;
}

function checkPen(game) {
  assert.equal(penCount(game), game.home);
  assert.equal(game.sheep.filter(animal => animal.status === 'lost').length, game.lost);
  assert.equal(game.sheep.filter(animal => animal.rescued).length, game.rescued);
  assert.equal(game.score, game.home * HOME_POINTS + game.rescued * RESCUE_POINTS);
  for (const animal of game.sheep) {
    assert.ok(Number.isFinite(animal.x) && Number.isFinite(animal.y), 'animal stays in finite world coordinates');
    if (animal.status === 'home') {
      assert.ok(animal.x > PEN.left && animal.x < PEN.right && animal.y > PEN.top && animal.y < PEN.bottom);
      assert.equal(animal.vx, 0);
      assert.equal(animal.vy, 0);
      assert.ok(animal.homeAt <= game.time);
    }
  }
}

// ---------- Music (kit/music.js through song.js, 2026-11-24): node bots.mjs music [--mutate]
// The careful shepherd and two clumsy ones (a quarter, then three fifths, of their targets a random spot) play evenings on a stand-in audio clock
// that runs with the sim. Claims: each sheep into the fold plays exactly one note of the evening's tune (or waits when four
// notes already wait) and nothing else plays one; a sheep breaking away is a missed note; a sheep lost is a blow that thins
// the music for two bars (a loss while it is already thin adds nothing, as on the page); every note is on the score's grid, in its chord and in the tune's order (kit/check/music-claims.mjs);
// the heartbeat sounds while the wolf runs; the chords turn major only once four fifths of the flock is home; the high note
// sounds only in the last of the light; and the music never changes the rules (a twin evening without it ends the same).
// --mutate runs twice with song.js broken on purpose (a stray plays a note; notes on a clock instead of on the fold) and must fail.
async function musicClaims(mutate) {
  const { bench } = await import('../kit/check/music-claims.mjs');
  let code = await readFile(new URL('./song.js', import.meta.url), 'utf8');
  const right = 'notes: now.home - before.home,';
  assert.ok(code.includes(right), 'music mutation target exists');
  if (mutate === 'stray') code = code.replace(right, 'notes: now.home - before.home + now.strays - before.strays,');
  if (mutate === 'clock') code = code.replace(right, 'notes: Math.floor(game.time) - Math.floor(game.time - 1 / 30),');
  const { SONG, mood, look, heard } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
  const fail = [], sum = { runs: 0, minutes: 0, notes: 0, waits: 0, misses: 0, blows: 0, pulses: 0, wolfRuns: 0, highs: 0, worst: 0 };
  for (const level of [1, 3, 4, 8, 12, 16, 20, 23]) for (let seed = 1; seed <= 8; seed++) for (const wrong of [0, .25, .6]) {
    const game = createGame(level, seed), twin = createGame(level, seed), b = bench({ preset: SONG.preset }, seed), random = randomFrom(seed * 31 + level);
    let target = game.dog, twinTarget = twin.dog, wolfFrom = -1, wolfHeard = true;
    for (let frame = 0; game.status === 'play' && frame <= (game.limit + 1) / FRAME; frame++) {
      if (frame % 3 === 0) {
        if (wrong && random() < wrong) target = twinTarget = { x: 40 + random() * 280, y: 130 + random() * 370 };
        else { target = careful(game); twinTarget = careful(twin); }
      }
      const before = look(game), home = game.home, lost = game.lost, strays = game.sheep.filter(s => s.stray).length;
      step(game, FRAME, steerable(game) ? target : null); step(twin, FRAME, steerable(twin) ? twinTarget : null);
      const m = mood(game); b.mood({ on: game.status === 'play', ...m });
      const h = heard(before, game), got = b.heard({ ...h, blows: b.song.bare ? 0 : Math.min(1, h.blows) });
      if (h.notes !== game.home - home) fail.push(`evening ${level} seed ${seed}: ${h.notes} notes for ${game.home - home} sheep into the fold`);
      if (h.misses !== game.sheep.filter(s => s.stray).length - strays) fail.push(`evening ${level} seed ${seed}: a stray is not a missed note`);
      if (h.blows !== game.lost - lost) fail.push(`evening ${level} seed ${seed}: a lost sheep is not a blow`);
      if (got.length && game.home === home) fail.push(`evening ${level} seed ${seed}: a note with no sheep into the fold`);
      if (m.light >= .28 && b.song.log.some(l => l.kind === 'high' && l.at > b.clock + .4)) fail.push(`evening ${level} seed ${seed}: the high note before the light runs low`);
      // The wolf's run: some heartbeat must be scheduled while it lasts (it lasts up to 4 s).
      if (game.wolf?.active && wolfFrom < 0) { wolfFrom = b.clock; sum.wolfRuns++; }
      if (!game.wolf?.active && wolfFrom >= 0) { if (b.clock - wolfFrom > 1.2 && !b.song.log.some(l => l.kind === 'pulse' && l.at >= wolfFrom && l.at <= b.clock + .4)) wolfHeard = false; wolfFrom = -1; }
      const pads = b.song.log.length; b.advance(FRAME);
      if (b.song.log.slice(pads).some(l => l.kind === 'pad' && l.major) && m.progress <= b.P.turn) fail.push(`evening ${level} seed ${seed}: the chords turned major before four fifths of the flock was home`);
    }
    if (!wolfHeard) fail.push(`evening ${level} seed ${seed}: no heartbeat while the wolf ran`);
    const log = b.close();
    if (JSON.stringify(game) !== JSON.stringify(twin)) fail.push(`evening ${level} seed ${seed}: the music changed the evening`);
    fail.push(...b.fail.map(f => `evening ${level} ${f}`));
    sum.runs++; sum.minutes += game.time / 60; sum.highs += log.filter(l => l.kind === 'high').length; sum.pulses += log.filter(l => l.kind === 'pulse').length;
    for (const k of ['notes', 'waits', 'misses', 'blows']) sum[k] += b.n[k]; sum.worst = Math.max(sum.worst, b.n.worst);
  }
  console.log(`music${mutate ? ` (mutate ${mutate})` : ''}: ${sum.runs} evenings, ${sum.minutes.toFixed(1)} minutes: ${sum.notes} tune notes (${(sum.notes / sum.minutes).toFixed(1)} a minute), ${sum.waits} sheep with no note (four waiting), ${sum.misses} strays (missed notes), ${sum.blows} lost sheep (blows), ${sum.wolfRuns} wolf runs, ${sum.pulses} heartbeat pulses, ${sum.highs} high notes; latest note ${(sum.worst * 1000).toFixed(0)} ms after its sheep; ${fail.length} failures${fail.length ? ': ' + [...new Set(fail)].slice(0, 4).join('; ') : ''}`);
  return fail.length;
}
if (musicOnly) {
  if (mutation) {
    const caught = [await musicClaims('stray'), await musicClaims('clock')];
    console.log(caught.every(Boolean) ? 'mutation caught: both broken versions of the music fail' : 'MUTATION MISSED');
    process.exit(caught.every(Boolean) ? 1 : 2);
  }
  process.exit(await musicClaims() ? 1 : 0);
}

const waiting = createGame(1, 1);
step(waiting, 65, null);
assert.equal(waiting.time, 0, 'the timer waits for first touch');
assert.equal(waiting.started, false);
assert.equal(waiting.status, 'play');
step(waiting, FRAME, waiting.dog);
assert.equal(waiting.started, true);
step(waiting, waiting.limit, null);
assert.equal(waiting.status, 'lost', 'touching once and leaving the dog there times out');
assert.equal(waiting.time, waiting.limit);
// A fold shut on the exact par tick earns the time star; one tick later does not (evening 4: 19.000000000000203 s).
const onPar = createGame(4, 4), ticks = Math.round(onPar.par * 60);
for (let i = 0; i < ticks; i++) onPar.time += 1 / 60;
assert.ok(onPar.time > onPar.par && simulation.underPar(onPar), `the par tick earns the time star (${onPar.time})`);
onPar.time += 1 / 60;
assert.ok(!simulation.underPar(onPar), 'one tick after par misses the time star');
// The calm reason never shows the needed percentage beside a missed star (evening 11: 0.7779531 read 78%).
assert.equal(simulation.calmPercent(.7779531), 77);
assert.equal(simulation.calmPercent(.78), 78);
assert.equal(waiting.home, 0);

const tutorial = play(1, 1, sweep);
assert.equal(tutorial.home, 12, 'a straight upward drag from behind pens the whole first flock');
assert.equal(tutorial.status, 'won');
assert.ok(tutorial.time < 15, 'the straight tutorial takes under 15 seconds');
assert.deepEqual(play(1, 1, sweep), tutorial, 'equal seed and targets produce equal final state');
step(tutorial, 3, { x: 80, y: 430 });
assert.deepEqual(play(1, 1, sweep), tutorial, 'a clear freezes the simulation');
assert.notDeepEqual(createGame(1, 1).sheep, createGame(1, 2).sheep);
checkPen(tutorial);

function singleSheep(kind, dogY) {
  const game = createGame(2, 20);
  game.sheep.length = 1;
  game.leadId = 1; game.nextWolf = Infinity; // one sheep alone: no bellwether to follow, no wolf
  Object.assign(game.sheep[0], { x: 180, y: 305, kind });
  Object.assign(game.dog, { x: 180, y: dogY });
  step(game, 1, { x: 180, y: dogY });
  return game.sheep[0];
}

const ewe = singleSheep('ewe', 360);
const lamb = singleSheep('lamb', 360);
const ram = singleSheep('ram', 360);
const closeRam = singleSheep('ram', 331);
assert.ok(ewe.y < lamb.y - 8, 'the lamb visibly lags when pushed alongside an ewe');
assert.ok(lamb.y < ram.y - 3, 'the ram ignores pressure that already moves the lamb');
assert.ok(closeRam.y < ram.y - 22, 'the dog can move the ram at closer range');

const together = createGame(2);
together.sheep.length = 2;
Object.assign(together.sheep[0], { x: 160, y: 255, phase: 0, kind: 'ewe' });
Object.assign(together.sheep[1], { x: 207, y: 255, phase: Math.PI, kind: 'ewe' });
const apart = structuredClone(together);
apart.sheep[1].x = 240;
step(together, 1, together.dog);
step(apart, 1, apart.dog);
assert.ok(together.sheep[0].x > apart.sheep[0].x + 8, 'nearby sheep attract one another within sight');

for (const [hazard, edge, sign] of [['woods', leftEdge, -1], ['stream', rightEdge, 1]]) {
  const game = createGame(2, 4);
  const animal = game.sheep[0];
  Object.assign(animal, { x: edge(270) - sign * 2, y: 270, kind: 'ewe' });
  // The banks give sheep a foothold from evening 2 on. A dog close behind still drives one over.
  Object.assign(game.dog, { x: edge(270) - sign * 13, y: 270 });
  step(game, 0.35, { ...game.dog });
  assert.equal(animal.status, 'field', 'a sheep can be brought back just after crossing a bank');
  assert.ok(animal.hazardFor > 0 && animal.stray);
  const rescue = structuredClone(game);
  const outside = { x: edge(270) + sign * 25, y: 270 };
  step(rescue, 0.5, outside);
  assert.equal(rescue.sheep[0].status, 'field', 'the dog can get beyond the bank to drive a sheep inland');
  step(rescue, 0.8, outside);
  assert.equal(rescue.sheep[0].hazardFor, 0);
  assert.ok(rescue.sheep[0].stray, 'a saved stray keeps its rescue mark until home');

  step(game, 1.35, { ...game.dog });
  assert.equal(animal.status, 'lost');
  assert.equal(animal.lostTo, hazard);
  // Since 2026-11-29 a lost sheep costs the "none lost" star, not the evening: the fold must still reach its need.
  assert.equal(game.status, 'play', 'one sheep lost leaves the evening running');
  assert.ok(game.need < game.sheep.length, 'the fold can still reach its need');
  checkPen(game);
}

const closedFence = createGame(1);
closedFence.sheep.length = 1;
Object.assign(closedFence.sheep[0], { x: 105, y: 131, vy: -41 });
Object.assign(closedFence.dog, { x: 105, y: 157 });
step(closedFence, 0.7, { x: 105, y: 157 });
assert.equal(closedFence.home, 0, 'sheep cannot cross the fence outside the opening');
assert.equal(closedFence.sheep[0].y, GATE.y);

const risk = createGame(4, 4);
const stationary = { x: 260, y: 470 };
for (let i = 0; i < 500 && !risk.wolf; i++) step(risk, FRAME, stationary);
assert.equal(risk.wolf?.phase, 'eyes', 'eyes appear at the forest before the wolf runs');
assert.ok(risk.wolf.x < leftEdge(risk.wolf.y));
risk.sheep.length = 2;
risk.need = 1;
const flank = risk.wolf.y;
const front = risk.wolf.x + 68;
Object.assign(risk.sheep[0], { x: front, y: flank - 24, vx: 0, vy: 0, kind: 'ewe' });
Object.assign(risk.sheep[1], { x: front, y: flank + 24, vx: 0, vy: 0, kind: 'ewe' });
const control = structuredClone(risk);
control.wolf = null;
control.wolves = [];
control.nextWolf = Infinity;
step(risk, 0.7, stationary);
step(control, 0.7, stationary);
assert.deepEqual(risk.sheep, control.sheep, 'eyes alone do not change animal motion');
// Since 2026-11-29 the running wolf hunts the most separated sheep and takes one it reaches alone.
const hunt = structuredClone(risk);
for (let i = 0; i < 6 / FRAME && !hunt.taken; i++) step(hunt, FRAME, stationary);
assert.equal(hunt.taken, 1, 'a wolf left alone takes a separated sheep');
assert.equal(hunt.sheep.filter(s => s.status === 'lost' && s.lostTo === 'wolf').length, 1);
assert.equal(hunt.status, 'play', 'a sheep taken costs the star, not the evening');
for (let i = 0; i < 4 / FRAME && hunt.wolves.length; i++) step(hunt, FRAME, stationary);
assert.equal(hunt.wolves.length, 0, 'the wolf leaves with what it took');
assert.ok(hunt.nextWolf > hunt.time + 6, 'and the next one waits its gap');
// The same two ewes packed among six flock-mates: nobody is apart, so the wolf scatters but takes nothing in its run.
const packed = createGame(4, 4);
for (let i = 0; i < 500 && !packed.wolf; i++) step(packed, FRAME, stationary);
packed.sheep.length = 8;
packed.need = 1;
packed.sheep.forEach((s, i) => Object.assign(s, { x: packed.wolf.x + 150 + (i % 3) * 9, y: packed.wolf.y - 9 + Math.floor(i / 3) * 9, vx: 0, vy: 0, kind: 'ewe', status: 'field' }));
const packedHome = packed.sheep.map(s => ({ x: s.x, y: s.y }));
while (!packed.wolf.active) step(packed, FRAME, stationary);
for (let i = 0; i < 3 / FRAME; i++) step(packed, FRAME, stationary);
assert.equal(packed.taken, 0, 'a packed flock is not taken in the first 3 s of the run');
const scattered = packed.sheep.reduce((m, s, i) => Math.max(m, distance(s, packedHome[i])), 0);
assert.ok(scattered > 8, 'the running wolf still scatters the sheep it runs at');
console.log(`Wolf: a separated ewe is taken at ${hunt.sheep.find(s => s.lostTo === 'wolf').lostAt.toFixed(1)} s; a packed eight lose none in the first 3 s of its run and spread ${scattered.toFixed(1)} units.`);
// The dog sent at the wolf ends its run early.
const chased = structuredClone(risk), uninterrupted = structuredClone(risk);
for (let i = 0; i < 2 / FRAME; i++) { step(chased, FRAME, stationary); step(uninterrupted, FRAME, stationary); }
assert.equal(chased.wolf?.phase, 'run');
for (let i = 0; i < 0.9 / FRAME; i++) { step(chased, FRAME, { x: chased.wolf.x, y: chased.wolf.y }); step(uninterrupted, FRAME, stationary); }
assert.equal(chased.wolf?.phase, 'leave', 'the dog ends the run early');
assert.equal(chased.taken, 0, 'and nothing was taken');

const tutorialSeeds = [1, 2, 3, 4, 5, 23, 55, 100, 846];
for (const speed of [10, 26, 80, 200]) {
  const runs = tutorialSeeds.map(seed => play(1, seed, game => sweep(game, speed), 1));
  assert.ok(runs.every(game => game.status === 'won' && game.home === 12), `the tutorial drive works at ${speed} units/s`);
  const times = runs.map(game => game.time);
  console.log(`Tutorial drag at ${speed} units/s: ${runs.length}/${runs.length}, ${Math.min(...times).toFixed(1)}–${Math.max(...times).toFixed(1)} s`);
}
const side = createGame(1);
step(side, 0.2, { x: 250, y: 414 });
assert.ok(side.dog.x > 210, 'the tutorial still allows fast sideways movement');
const later = createGame(2);
step(later, 0.2, { x: 180, y: 148 });
assert.ok(later.dog.y < 384, 'the later dog keeps its full uphill speed');

const campaign = [];
const seeds = [1, 23, 55, 846];
for (let level = 1; level <= 20; level++) {
  const rounds = [...new Set([level, ...seeds])].map(seed => play(level, seed, careful));
  assert.ok(rounds.every(game => game.status === 'won'), `careful bot should win level ${level} on all tested seeds`);
  assert.ok(rounds.every(game => game.sheep.filter(animal => animal.kind === 'ram').length === (level >= 17 ? 3 : level >= 3 ? 1 : 0)));
  rounds.forEach(checkPen);
  campaign.push(...rounds);
  const times = rounds.map(game => game.time);
  console.log(`Level ${level}: ${rounds.length}/${rounds.length}, ${rounds[0].home} sheep, ${Math.min(...times).toFixed(1)}–${Math.max(...times).toFixed(1)} s`);
}

const herd = play(5, 5, careful);
const ordinary = play(5, 5, bulk);
assert.equal(herd.rescued, 1, 'the careful run retrieves the lone sheep on the far bank');
assert.ok(ordinary.home >= 10 && ordinary.rescued === 0, 'the bulk run collects the flock without retrieving the stray');
assert.ok(RESCUE_POINTS > 60 * HOME_POINTS, 'one rescue is worth more than the largest ordinary flock');
assert.ok(RESCUE_POINTS > 99 * HOME_POINTS, 'one rescue exceeds 99 ordinary arrivals');
assert.ok(herd.score >= ordinary.score + RESCUE_POINTS);
// A detour that splits a sheep off and fetches it back must not outscore the clean drive (2026-12-02: 2,900 against 400).
const clean = play(2, 2, careful), detour = play(2, 2, g => g.time < 4 ? { x: 140, y: 330 } : careful(g));
assert.ok(detour.sheep.some(s => s.stray && s.status === 'home'), 'the detour still brings a stray home');
assert.equal(detour.rescued, 0, 'a sheep the dog split off is not a rescue');
assert.ok(detour.score <= clean.score, `the detour (${detour.score}) does not beat the clean drive (${clean.score})`);
console.log(`Evening 2 detour: ${detour.home} home, ${detour.score} points against the clean drive's ${clean.home} home, ${clean.score} points.`);
console.log(`Level 5 rescue: ${herd.home}/${herd.sheep.length}, ${herd.rescued} rescued, ${herd.score} points. Bulk: ${ordinary.home}/${ordinary.sheep.length}, ${ordinary.score} points.`);

const endless = [21, 22, 25, 28, 50].flatMap(level => seeds.map(seed => play(level, seed, careful)));
for (const [level, count] of [[21, 32], [22, 36], [25, 48], [28, 60], [50, 60]]) {
  const rounds = endless.filter(game => game.level === level);
  assert.ok(rounds.every(game => game.status === 'won' && game.sheep.length === count && game.home >= game.need));
  assert.ok(rounds.every(game => game.sheep.filter(animal => animal.kind === 'ram').length === 1));
  rounds.forEach(checkPen);
  console.log(`Endless wave ${level - 20}: ${rounds.length}/${rounds.length}, ${count} sheep, ${rounds.map(g => g.home).join(' ')} home`);
}
console.log(`${campaign.length}/${campaign.length} campaign runs, ${endless.length}/${endless.length} sampled endless runs. Movement, timer, hazards, pen, rescue, wolf and determinism checks passed.`);

for (let level = 1; level <= 20; level++) {
  for (const seed of [level, ...Array.from({length: 16}, (_, day) => 20261124 + day)]) {
    const initial = createGame(level, seed);
    const features = [initial.terrain.gate, initial.terrain.bridge, initial.terrain.lane].filter(Boolean);
    for (const sheep of initial.sheep) {
      assert.ok(features.every(b => sheep.y <= b.y || sheep.y >= b.y + b.height ||
        (b.open !== false && Math.abs(sheep.x - b.x) < b.width / 2 - 4)), 'sheep start on pasture or inside the passage');
    }
  }
}
function specimen(n = 1) {
  const game = createGame(2, 4);
  game.sheep.length = n;
  game.leadId = 0;
  game.terrain.gate = null;
  game.started = true;
  for (const [i, s] of game.sheep.entries()) {
    Object.assign(s, {x: 180 + i * 18, y: 305, kind: 'ewe', phase: 0, eweId: -1});
  }
  return game;
}

// Keep the general boids forces identical and change only who a lamb follows.
const families = specimen(3);
Object.assign(families.sheep[0], {kind: 'lamb', eweId: 1});
families.sheep[1].x = 144;
families.sheep[2].x = 216;
const foster = structuredClone(families);
foster.sheep[0].eweId = 2;
step(families, 1);
step(foster, 1);
const familyPull = foster.sheep[0].x - families.sheep[0].x;
assert.ok(familyPull > 3, 'a lamb turns specifically toward its own ewe');

const trust = specimen(3);
trust.sheep[1].x = 141;
trust.sheep[2].x = 219;
trust.leadId = 1;
const otherBell = structuredClone(trust);
otherBell.leadId = 2;
step(trust, 1);
step(otherBell, 1);
const bellPull = otherBell.sheep[0].x - trust.sheep[0].x;
assert.ok(bellPull > .8, 'changing the bellwether changes a field ewe’s choice of direction');

const alarm = specimen(3);
alarm.sheep[0].panic = 1;
step(alarm, .18);
assert.ok(alarm.sheep[1].panic > .25 && alarm.sheep[2].panic > .08,
  'panic crosses two neighbour links beyond the source’s immediate radius');
const rest = specimen();
Object.assign(rest.dog, {x: 180, y: 332});
const standing = structuredClone(rest);
command(rest, 'hold');
step(rest, 1);
step(standing, 1);
assert.ok(rest.sheep[0].grazing && !standing.sheep[0].grazing);
assert.ok(rest.sheep[0].y > standing.sheep[0].y + 20, 'a lying dog can hold sheep on open grass');

const sight = specimen(2);
sight.sheep[1].x = 236;
sight.leadId = 1;
const mist = structuredClone(sight);
mist.weather.mist = true;
step(sight, .8);
step(mist, .8);
assert.ok(sight.sheep[0].x > mist.sheep[0].x + 4, 'mist removes a formerly visible neighbour');

const downwind = specimen();
Object.assign(downwind.dog, {x: 80, y: 305});
downwind.weather.wind = .85;
command(downwind, 'outrun', -1);
const upwind = structuredClone(downwind);
upwind.weather.wind = -.85;
step(downwind, .3);
step(upwind, .3);
const windLift = downwind.sheep[0].x - upwind.sheep[0].x;
assert.ok(windLift > .12, 'the same flank whistle turns a downwind sheep earlier');

for (const obstacle of ['lane', 'bridge']) {
  const track = specimen();
  const level = obstacle === 'lane' ? 6 : 4;
  const barrier = createGame(level).terrain[obstacle];
  track.terrain[obstacle] = barrier;
  const start = barrier.y + barrier.height + 4;
  Object.assign(track.sheep[0], {x: barrier.x - barrier.width / 2 - 23, y: start});
  Object.assign(track.dog, {x: track.sheep[0].x, y: start + 22});
  const crossing = structuredClone(track);
  crossing.sheep[0].x = crossing.dog.x = barrier.x;
  step(track, .55);
  step(crossing, .55);
  assert.ok(track.sheep[0].y >= barrier.y + barrier.height && crossing.sheep[0].y < start - 9,
    obstacle + ' stops a driven sheep outside its opening and admits one on the route');
}

const mud = specimen();
mud.terrain.bog = {x: 180, y: 305, rx: 44, ry: 58};
Object.assign(mud.dog, {x: 180, y: 330});
const dry = structuredClone(mud);
dry.terrain.bog = null;
step(mud, .6);
step(dry, .6);
const mudLag = mud.sheep[0].y - dry.sheep[0].y;
assert.ok(mudLag > 4, 'the same drive moves sheep less far in the bog');
console.log(`Family pull ${familyPull.toFixed(2)}, bell pull ${bellPull.toFixed(2)}, wind lift ${windLift.toFixed(2)}, bog lag ${mudLag.toFixed(2)} world units.`);

for (const [feature, ability] of [['outrun', 'wide'], ['gate', 'lie']]) {
  for (let level = 1; level <= 20; level++) {
    if (!createGame(level).terrain[feature]) continue;
    const runs = [...new Set([level, ...seeds])].map(seed => play(level, seed, g => careful(g, {[ability]: false})));
    console.log(`Without ${ability}, evening ${level}: ${runs.filter(g => g.status === 'won').length}/${runs.length} cleared.`);
    // Since 2026-11-29 the fold needs only its share, so skipping the flick can still win at dark: it never brings every
    // sheep home (the bellwether and her lambs stay out). Without the lie-down the gate never opens and nothing gets home.
    assert.ok(runs.every(g => feature === 'outrun' ? g.home < g.sheep.length && !g.terrain.outrun.gathered
      : g.status === 'lost' && !g.terrain.gate.open), 'restricted policy should fail the field');
  }
}

const holdFields = [2, 7, 11, 14, 17, 20];
for (const level of holdFields) {
  const parked = play(level, level, game => careful(game, {lie: false, park: true}));
  assert.ok(parked.status === 'lost' && !parked.terrain.gate.open,
    'parking a standing dog outside flight distance cannot secure the gate');
}
console.log(`Standing dog parked outside pressure: 0/${holdFields.length} drafting gates opened.`);

function oneFlick(level, seed, contact) {
  const game = createGame(level, seed);
  const side = Math.sign(game.terrain.outrun.x - 180);
  step(game, .06, game.dog);
  step(game, contact, {x: 180 + side * 70, y: 409});
  command(game, 'outrun', side);
  step(game, 2.5);
  assert.ok(game.terrain.outrun.gathered, 'one correctly aimed flick gathers evening ' + level + ' seed ' + seed + ' after contact ' + contact);
  assert.equal(game.dog.mode, 'run', 'a finished outrun leaves the dog standing');
}
function leadFirst(game) {
  const patch = game.terrain.outrun;
  const lead = game.sheep[game.leadId];
  if (lead.status !== 'field') return careful(game, {wide: false});
  const side = Math.sign(patch.x - 180);
  const offset = side * (lead.x - 180);
  const flank = offset > 15 ? 18 : offset > -4 ? 8.82 : 4.86;
  return {x: lead.x + side * flank, y: lead.y + (offset > 30 ? 11 : 15)};
}
const wideFields = [3, 8, 12, 15, 18, 20];
for (const level of wideFields) {
  for (const seed of [level, ...seeds]) {
    for (const contact of [.10, .20, .30]) oneFlick(level, seed, contact);
  }
  const led = play(level, level, leadFirst, 1);
  assert.ok(led.home < led.sheep.length && !led.terrain.outrun.gathered,
    'driving the uncalled bellwether first cannot take it beyond the grazing strip');
}
console.log(`Lead-first drag: 0/${wideFields.length} outrun fields brought every sheep home.`);
// What ended a lost evening: evening 3 reaches dark with enough sheep after one early loss; on evening 8 the fifth
// loss, to the stream, is the one that leaves too few (the first lost in the list was a wolf's).
for (const [level, short, to] of [[3, false, 'stream'], [8, true, 'stream']]) {
  const game = createGame(level, level);
  step(game, 1 / 60, { x: game.dog.x, y: game.dog.y });
  while (game.status === 'play') step(game, 1 / 60, null);
  assert.equal(game.status, 'lost');
  assert.equal(simulation.tooFew(game), short, `evening ${level}: ${short ? 'too few left' : 'dark, not lost'}`);
  assert.equal(simulation.decisive(game).lostTo, to, `evening ${level}: the decisive loss`);
}
// A bellwether lost to the stream before she is called: the flank cue gives way and the next flick circles the flock.
{
  const game = createGame(3, 3);
  step(game, 1 / 60, { x: game.dog.x, y: game.dog.y });
  while (game.time < 6.3 && game.status === 'play') step(game, 1 / 60, null);
  assert.equal(game.sheep[game.leadId].status, 'lost', 'evening 3 seed 3: the waiting bellwether is lost by 6.3 s');
  assert.notEqual(cue(game)?.kind, 'outrun', 'no flank cue for a lost bellwether');
  command(game, 'outrun', 1);
  const lead = game.sheep[game.leadId], end = game.dog.route.at(-1);
  assert.ok(Math.hypot(end.x - lead.x, end.y - lead.y) > 40, 'the outrun circles the flock, not the lost ewe');
  for (let i = 0; i < 400 && game.status === 'play'; i++) step(game, 1 / 60, null);
  assert.ok(steerable(game) && cue(game)?.kind !== 'outrun', 'after the outrun the dog takes orders and the cue moves on');
}

const median = values => values.toSorted((a,b) => a - b)[Math.floor(values.length / 2)];
const stages = [[1,6], [7,13], [14,20]];
const farmTimes = stages.map(([first,last]) => median(campaign.filter(g => g.level >= first && g.level <= last).map(g => g.time)));
assert.ok(farmTimes[0] + 4 < farmTimes[1] && farmTimes[1] + 3 < farmTimes[2], 'each farm takes more work');
const medians = Array.from({length: 20}, (_, i) => median(campaign.filter(g => g.level === i + 1).map(g => g.time)));
const largestRise = Math.max(...medians.slice(1).map((time, i) => time - medians[i]));
assert.ok(largestRise < 16, 'one evening adds less than sixteen seconds to the median drive');
const leastMargin = Math.min(...campaign.map(g => 1 - g.time / g.limit));
assert.ok(leastMargin > .35, 'the slowest sampled clear still has over one third of its evening to spare');
const calmStars = campaign.filter(g => g.minCalm >= .78).length;
const timeStars = campaign.filter(g => g.time <= g.par).length;
const allStars = campaign.filter(g => g.minCalm >= .78 && g.time <= g.par).length;
console.log(`Farm medians ${farmTimes.map(n=>n.toFixed(2)).join(', ')} s; largest evening rise ${largestRise.toFixed(2)} s; least time left ${(leastMargin*100).toFixed(1)}%. Calm stars ${calmStars}, time stars ${timeStars}, both ${allStars} of ${campaign.length} clears.`);
assert.ok(calmStars > 4 && calmStars < campaign.length);
assert.ok(timeStars > 4 && timeStars < campaign.length);

// ---------- First-minute and finish audit (2026-11-24)
// A finger on the field, as main.js reads one: a moving contact is the dog's target, a contact kept still for
// 0.43 s once the dog has reached it is the lie-down, a quick sideways stroke is the outrun. `late` delays every
// decision by that many seconds. `wrong` is the share of half-second inputs replaced by a mistake: a touch on a
// random spot, a lie-down nobody wanted, or a flick to a random side.
function randomFrom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}
function playFinger(level, seed, brain, {late = 0, wrong = 0} = {}) {
  const game = createGame(level, seed);
  const random = randomFrom(seed * 7919 + level);
  const queue = [];
  let act = {kind: 'lift'}, still = 0, slip = null, slipUntil = 0, nextInput = 0;
  for (let frame = 0; game.status === 'play' && frame <= (game.limit + 1) / FRAME; frame++) {
    const now = frame * FRAME;
    let next = brain(game, now);
    if (wrong && now >= nextInput) {
      nextInput = now + .5;
      slip = null;
      if (random() < wrong) {
        const kind = random();
        slip = kind < .5 ? {kind: 'run', x: 40 + random() * 280, y: 130 + random() * 370}
          : kind < .75 ? {kind: 'hold', x: game.dog.x, y: game.dog.y} : {kind: 'flick', dir: random() < .5 ? -1 : 1};
        slipUntil = nextInput;
        queue.push({at: now + late, action: slip});
      }
    }
    if (slip && now < slipUntil) next = null;
    else if (slip) { slip = null; act = {kind: 'lift'}; }
    if (next) queue.push({at: now + late, action: next});
    while (queue.length && queue[0].at <= now + 1e-9) {
      const {action} = queue.shift();
      if (action.kind === 'flick') { command(game, 'outrun', action.dir); act = {kind: 'lift'}; continue; }
      if (action.kind !== act.kind || action.kind === 'hold' && distance(action, act) > 8) still = 0;
      act = action;
    }
    let target = null;
    if (act.kind === 'run') target = act;
    else if (act.kind === 'hold' && game.dog.mode !== 'hold') {
      target = act;
      if (distance(act, game.dog) > 14) still = 0;
      else if ((still += FRAME) >= .43) { command(game, 'hold'); target = null; }
    }
    step(game, FRAME, steerable(game) ? target : null);
  }
  return game;
}

// Clumsy: the careful shepherd's intent through a slow, unreliable finger.
function clumsyBrain() {
  let last = -1;
  return (game, now) => {
    if (now - last < .1 - 1e-9) return null;
    last = now;
    const want = intent(game);
    if (want.kind === 'outrun') return {kind: 'flick', dir: want.dir};
    if (want.kind === 'hold') return {kind: 'hold', x: game.dog.x, y: game.dog.y};
    if (want.kind === 'run') return {kind: 'run', x: want.target.x, y: want.target.y};
    return {kind: 'lift'};
  };
}

// Naive: knows only what the screen pictures (teach.js, the same answer the page draws from). It does the pictured
// gesture one second after the picture appears. With no picture it repeats the one thing that worked on the first
// evening: a finger below the lowest sheep, moved straight uphill at the first evening's pace, again and again.
// It never aims at an opening, reads no weather and does not know what a bridge, a lane or a bog is.
function naiveBrain(react = 1) {
  let stroke = null, seen = null, since = 0, last = -1, flicked = -9;
  return (game, now) => {
    if (now - last < .1 - 1e-9) return null;
    last = now;
    const picture = cue(game), kind = picture?.kind ?? null;
    if (kind !== seen) { seen = kind; since = now; }
    const shown = now - since >= react;
    const field = game.sheep.filter(s => s.status === 'field');
    if (!field.length) return null;
    if (shown && kind === 'circle') { stroke = null; return {kind: 'lift'}; }
    if (shown && kind === 'outrun') {
      stroke = null;
      if (now - flicked < 2.5) return {kind: 'lift'};
      flicked = now;
      return {kind: 'flick', dir: picture.dir};
    }
    if (shown && ['hold', 'wolf', 'edge'].includes(kind)) {
      stroke = null;
      return {kind: kind === 'hold' ? 'hold' : 'run', x: picture.x, y: picture.y};
    }
    const low = picture?.from ?? field.reduce((a, b) => b.y > a.y ? b : a); // where the dotted line starts
    if (shown && kind === 'bring') {
      // The dotted line runs from the rearmost sheep to the opening: drag along it from behind the last sheep.
      const dx = picture.x - low.x, dy = picture.y - low.y, far = Math.hypot(dx, dy) || 1;
      if (!stroke?.along || stroke.done >= 80) {
        stroke = {along: true, done: 0, x: Math.min(340, Math.max(20, low.x - 40 * dx / far)), y: Math.min(505, low.y - 40 * dy / far)};
      }
      stroke.x += 2.6 * dx / far;
      stroke.y += 2.6 * dy / far;
      stroke.done += 2.6;
      return {kind: 'run', x: stroke.x, y: stroke.y};
    }
    if (!stroke || stroke.along || stroke.y <= 140) stroke = {x: low.x, y: Math.min(505, low.y + 40)};
    stroke.y -= 26 * .1;
    return {kind: 'run', x: stroke.x, y: stroke.y};
  };
}

const fresh = Array.from({length: 60}, (_, i) => 5000 + i * 37);
const share = runs => runs.filter(g => g.status === 'won').length / runs.length;
const percent = n => Math.round(n * 100) + '%';
const table = {careful: [], clumsy: [], naive: [], naiveOwn: []};
for (let level = 1; level <= 20; level++) {
  // The campaign always plays seed = level, so that seed is checked beside the sixty fresh ones.
  const own = play(level, level, careful);
  const runs = fresh.map(seed => play(level, seed, careful));
  assert.equal(own.status, 'won', `careful bot wins evening ${level} as the campaign deals it`);
  assert.ok(share(runs) >= .85, `careful bot wins evening ${level} on at least 85% of 60 fresh seeds: ${percent(share(runs))}`);
  table.careful.push(share(runs));
  const blunt = fresh.map(seed => playFinger(level, seed, clumsyBrain(), {late: .15, wrong: .15}));
  table.clumsy.push(share(blunt));
  const simple = fresh.slice(0, 20).map(seed => playFinger(level, seed, naiveBrain()));
  table.naive.push(share(simple));
  table.naiveOwn.push(playFinger(level, level, naiveBrain()));
}
console.log('Evening            ' + table.careful.map((_, i) => String(i + 1).padStart(4)).join(''));
console.log('Careful, 60 seeds  ' + table.careful.map(n => percent(n).padStart(4)).join(''));
console.log('Clumsy, 60 seeds   ' + table.clumsy.map(n => percent(n).padStart(4)).join(''));
console.log('Naive, 20 seeds    ' + table.naive.map(n => percent(n).padStart(4)).join(''));
console.log('Naive, own seed    ' + table.naiveOwn.map(g => (g.status === 'won' ? Math.round(g.time) + 's' : g.lost ? 'lost' : g.home + '/' + g.sheep.length).padStart(4)).join(' '));
const reach = table.naiveOwn.findIndex(g => g.status !== 'won');
console.log(`Naive bot, campaign as dealt: clears evenings 1 to ${reach < 0 ? 20 : reach} in a row` + (reach < 0 ? '.' : `, then fails evening ${reach + 1}.`));
// A known bad case: a player half a second late with half the inputs wrong must do visibly worse,
// or the lateness and the wrong inputs are not reaching the field.
const worse = [3, 12, 20].map(level => share(fresh.slice(0, 20).map(seed => playFinger(level, seed, clumsyBrain(), {late: .5, wrong: .5}))));
console.log('Very clumsy (500 ms late, 50% wrong), 20 seeds, evenings 3, 12, 20: ' + worse.map(percent).join(', '));
assert.ok(worse.slice(1).every((rate, i) => rate <= table.clumsy[[12, 20][i] - 1] - .2), 'a much clumsier player wins evenings 12 and 20 clearly less often');
for (let level = 1; level <= 7; level++) {
  assert.ok(table.clumsy[level - 1] >= .5, `clumsy bot (150 ms late, 15% wrong) wins evening ${level} on at least half of 60 seeds: ${percent(table.clumsy[level - 1])}`);
}
// A flock at rest a little below the cross-gate opens it: three rows of sheep reach 60 units down, and until 2026-12-23 one sheep more than
// 30 below the rail kept the gate shut for good.
for (const depth of [5, 20, 32, 45]) for (const side of [-60, 60]) {
  const game = createGame(2, 1), gate = game.terrain.gate;
  game.started = true;
  game.sheep.forEach((s, i) => Object.assign(s, { x: gate.x + (i % 4 - 1.5) * 18, y: gate.y + depth + Math.floor(i / 4) * 16, vx: 0, vy: 0, panic: 0 }));
  Object.assign(game.dog, { x: gate.x + side, y: gate.y + depth + 45 });
  command(game, 'hold');
  while (game.time < 8 && !gate.open) step(game, 1 / 60);
  assert.ok(gate.open, `the cross-gate opens for a flock ${depth} below it with the dog ${side} to the side`);
}
// A flock just left or right of the panel opens it too; one well to the side does not.
for (const [aside, opens] of [[-55, true], [55, true], [-120, false]]) {
  const game = createGame(2, 1), gate = game.terrain.gate;
  game.started = true;
  game.sheep.forEach((s, i) => Object.assign(s, { x: gate.x + aside + (i % 3 - 1) * 14, y: gate.y + 20 + Math.floor(i / 3) * 16, vx: 0, vy: 0, panic: 0 }));
  Object.assign(game.dog, { x: gate.x, y: gate.y + 75 });
  command(game, 'hold');
  while (game.time < 4 && !gate.open) step(game, 1 / 60);
  assert.equal(gate.open, opens, `a flock ${aside} to the side of the cross-gate ${opens ? 'opens it' : 'does not'}`);
}
// The music claims (above) run with the rest; `node bots.mjs music` runs them alone.
assert.equal(await musicClaims(), 0, 'the music claims hold');
