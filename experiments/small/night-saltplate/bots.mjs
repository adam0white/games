import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// --mutate breaks the salt's drift to the still lines; --mutate=handle makes the bow and the finger do
// nothing; --mutate=stiff takes the stiff plate's bent peak away; --mutate=mode adds a figure to a shape;
// --mutate=slow judges a slow page's drag by its step alone, as before 2026-12-22; --mutate=sixty gives a 60 Hz page's long
// frames a wider step; --mutate=flick never forgets a flick. Each must fail a claim below.
const MUTATIONS = {
  drift: [['const travel = Math.min(0.0095, distance * 0.38);', 'const travel = 0;']],
  handle: [
    ["if (spec.handle === 'bow' || (spec.free && handle)) e = mode.f(handle[0], handle[1]);", 'e = 1;'],
    ["else if (spec.handle === 'damp' && handle) e = Math.exp(-14 * mode.f(handle[0], handle[1]) ** 2);", ''],
  ],
  stiff: [['if (spec.stiff && mode.id === spec.mode && !caught) offset = Math.max(offset, 0.22);', '']],
  mode: [["      { id: 'lace', d: 0.98, f: sqPair(3, 2, 1) },", "      { id: 'lace', d: 0.98, f: sqPair(3, 2, 1) }, { id: 'added', d: 0.6, f: sqPair(4, 1, 1) },"]],
  slow: [['const reach = 0.06 * span;', 'const reach = 0.06;']],
  sixty: [['return dragged && seconds > 1 / 40 ? seconds * 60 : 1;', 'return dragged ? Math.ceil(seconds * 60) : 1;']],
  flick: [['else if (state.flicked > 0) state.flicked--;', '']],
};
const mutateArg = process.argv.find(arg => arg.startsWith('--mutate'));
const mutation = mutateArg ? (mutateArg.split('=')[1] || 'drift') : null;
async function loadSimulation() {
  if (!mutation) return import('./sim.js');
  let source = await readFile(new URL('./sim.js', import.meta.url), 'utf8');
  assert(MUTATIONS[mutation], `unknown mutation ${mutation}`);
  for (const [normal, broken] of MUTATIONS[mutation]) {
    assert(source.includes(normal), 'mutation must replace the actual code: ' + normal);
    source = source.replaceAll(normal, broken);
  }
  // A data: module cannot resolve relative imports: point them at the real files next to sim.js.
  const here = new URL('./sim.js', import.meta.url);
  source = source.replace(/(from\s+['"])(\.{1,2}\/[^'"]+)(['"])/g, (_, a, path, b) => a + new URL(path, here).href + b);
  return import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
}

const sim = await loadSimulation();
const { LEVELS: ALL, createPlate, field, tick } = sim;
// The first six plates keep their first checks unchanged; the twelve new plates have their own below.
const LEVELS = ALL.filter(spec => spec.kind === 'classic');
const GROUP_SIZE = 12;
const seeds = Array.from({ length: GROUP_SIZE }, (_, index) => 313 + 41 * index);
let checks = 0;

function run(level, seed, drive, seconds) {
  const state = createPlate(level, seed);
  for (let frame = 0; frame < seconds * 60 && !state.won; frame++) {
    tick(state, drive(frame));
  }
  return state;
}

function check(condition, message) {
  assert(condition, message);
  checks++;
}

// Diagonal has the independent analytic node x = y.
const diagonal = LEVELS.findIndex(config => config.name === 'Diagonal') + 1;
const diagonalTarget = LEVELS[diagonal - 1].target;
const start = createPlate(diagonal, seeds[0]);
const tuned = run(diagonal, seeds[0], () => diagonalTarget, 3);
const openingNotch = run(1, seeds[0], () => LEVELS[0].target, 3);
const meanDiagonalDistance = state => state.grains.reduce(
  (sum, grain) => sum + Math.abs(grain.x - grain.y) / Math.SQRT2, 0,
) / state.grains.length;
const startDistance = meanDiagonalDistance(start);
const endDistance = meanDiagonalDistance(tuned);
check(startDistance > 0.18, 'seeded sand starts dispersed');
check(endDistance < 0.015, `sand should migrate to x = y, mean distance ${endDistance.toFixed(4)}`);
check(openingNotch.won && openingNotch.t < 2.5, 'engraved notch wins the opening in under 2.5 seconds');

const idle = run(diagonal, seeds[0], () => null, 3);
assert.deepEqual(idle.grains, start.grains, 'idle sand holds position');
checks++;
check(!idle.won && idle.progress === 0 && idle.t === 3, 'idle cannot finish a plate');

const interrupted = createPlate(1, seeds[0]);
for (let frame = 0; interrupted.progress === 0 && frame < 120; frame++) {
  tick(interrupted, LEVELS[0].target);
}
check(interrupted.progress > 0 && !interrupted.won, 'hold starts before a win');
tick(interrupted, null);
check(interrupted.progress === 0, 'idle interrupts the hold');

const wrong = run(diagonal, seeds[0], () => 0, 3);
const meanVerticalDistance = wrong.grains.reduce((sum, grain) => sum + Math.abs(grain.x - 0.5), 0) / wrong.grains.length;
check(meanVerticalDistance < 0.005 && !wrong.won && wrong.match < 0.25,
  'wrong drive physically prints the wrong mode and scores poorly');

const poorSandAtCorrectDrive = createPlate(1, seeds[0]);
tick(poorSandAtCorrectDrive, LEVELS[0].target);
check(poorSandAtCorrectDrive.match < 0.35 && poorSandAtCorrectDrive.progress === 0,
  'a correct tuner position with dispersed sand earns no hold');

const signatures = LEVELS.map(config => {
  const raster = Array.from({ length: 20 * 20 }, (_, index) => {
    const x = (index % 20 + 0.5) / 20;
    const y = (Math.floor(index / 20) + 0.5) / 20;
    return Math.abs(field(1, config.target, x, y)) < 0.13 ? '1' : '0';
  });
  return raster.join('');
});
check(new Set(signatures).size === LEVELS.length && LEVELS.length === 6, 'classic prints are distinct');

const campaignTimes = [];
for (const [index, config] of LEVELS.entries()) {
  const results = seeds.map(seed => {
    const drive = frame => {
      if (frame < 30) return config.target - 0.08;
      return config.target + 0.017 * Math.sin(frame * 2.17 + seed);
    };
    return run(index + 1, seed, drive, 3.5);
  });
  const latest = Math.max(...results.map(state => state.t));
  check(results.every(state => state.won), `${config.name}: ${results.filter(state => state.won).length}/${GROUP_SIZE} wins`);
  check(results.every(state => state.grains.every(({ x, y }) => x >= 0 && x <= 1 && y >= 0 && y <= 1)),
    `${config.name}: all grains stay on the square`);
  campaignTimes.push(`${config.name} ${GROUP_SIZE}/${GROUP_SIZE}, latest ${latest.toFixed(2)}s`);
}

let latestRetune = 0;
let latestSweep = 0;
let wrongPairs = 0;
for (const [index, config] of LEVELS.entries()) {
  const finite = run(index + 1, 0x5517 + (index + 1) * 177, () => config.target, 3);
  check(finite.won && Number.isFinite(finite.match), `${config.name}: coverage and fit stay finite`);
  for (const other of LEVELS) {
    if (other === config) continue;
    const state = run(index + 1, 27, () => other.target, 2.5);
    check(!state.won, `${config.name}: ${other.name} alone cannot satisfy the full print`);
    for (let frame = 0; frame < 150 && !state.won; frame++) tick(state, config.target);
    check(state.won, `${config.name}: recovers after settling on ${other.name}`);
    latestRetune = Math.max(latestRetune, state.t - 2.5);
    wrongPairs++;
  }

  for (const direction of [0, 1]) {
    const framesToSweep = 105;
    const scanned = run(index + 1, seeds[direction], frame => {
      const phase = Math.min(1, frame / framesToSweep);
      return direction + (config.target - direction) * phase;
    }, 4.25);
    check(scanned.won, `${config.name}: completes after continuous sweep from ${direction}`);
    latestSweep = Math.max(latestSweep, scanned.t - framesToSweep / 60);
  }
}

const meterScanTimes = [];
for (const [index, config] of LEVELS.entries()) {
  const state = createPlate(index + 1, 7300 + index);
  for (let stop = 0; stop <= 36 && !state.won; stop++) {
    const drive = stop / 36;
    for (let frame = 0; frame < 45 && !state.won; frame++) tick(state, drive);
    if (state.match >= 0.72) {
      for (let frame = 0; frame < 87 && !state.won; frame++) tick(state, drive);
    }
  }
  check(state.won, `${config.name}: an uninformed scan guided by the meter can finish the print`);
  meterScanTimes.push(`${config.name} ${state.t.toFixed(2)}s`);
}

const offNotch = frame => LEVELS[0].target + 0.023 + 0.009 * Math.sin(frame * 1.72);
const opening = seeds.map(seed => run(1, seed, offNotch, 3));
check(opening.every(state => state.won), 'the opening accepts a noisy off-center tap');
assert.deepEqual(run(1, seeds[0], offNotch, 3), opening[0], 'identical inputs replay bit for bit');
checks++;
check(JSON.stringify(run(1, seeds[0] + 1, offNotch, 3)) !== JSON.stringify(opening[0]), 'different seeds change the sand');

const classicSummary = () => {
console.log(`Classic plates. Opening notch ${openingNotch.t.toFixed(2)}s. Off-center opening ${GROUP_SIZE}/${GROUP_SIZE}, latest ${Math.max(...opening.map(state => state.t)).toFixed(2)}s.`);
console.log(`Mean diagonal distance ${startDistance.toFixed(4)} → ${endDistance.toFixed(4)}. Wrong mode match ${wrong.match.toFixed(3)}.`);
console.log(campaignTimes.join('\n'));
console.log(`${wrongPairs}/${wrongPairs} wrong mode pairs rejected and retuned, latest ${latestRetune.toFixed(2)}s after retune. ${LEVELS.length * 2} sweeps completed, latest ${latestSweep.toFixed(2)}s after reaching the target.`);
console.log(`Meter-guided scan: ${meterScanTimes.join(', ')}.`);
};
// ---------- The eighteen plates (2026-11-24) ----------
const { SHAPES, answerHandle, setHandle, marks, dailySpec, freeSpec, DAILY_POOL } = sim;
const MODAL = ALL.filter(spec => spec.kind === 'modal');
const { createHash } = await import('node:crypto');

// The first six plates move every grain exactly as before the twelve were added (digest of main's sim.js).
const parity = createHash('sha256');
for (let level = 1; level <= 6; level++) {
  for (const seed of [313, 27, 0x5517 + level * 177]) {
    const state = createPlate(level, seed);
    for (let frame = 0; frame < 400; frame++) {
      const drive = frame < 40 ? null : frame < 120 ? 0.1 + frame / 400 : frame < 200 ? ALL[(level + 2) % 6].target : ALL[level - 1].target + 0.01 * Math.sin(frame);
      tick(state, drive);
      if (frame % 50 === 49) parity.update(JSON.stringify([state.grains.map(grain => [grain.x, grain.y]), state.match, state.progress, state.won, state.t]));
    }
  }
}
check(parity.digest('hex') === '0289351df62b5b6e4d9143a689089e45fe5459f81cdd5b1e3b5228b61056017c', 'the six first plates are unchanged, grain for grain');
check(ALL.length >= 18 && new Set(MODAL.map(spec => spec.idea)).size === MODAL.length, `${ALL.length} plates; each new plate has its own idea`);
check(new Set(MODAL.map(spec => spec.shape)).size === 4, 'square, round, triangle and violin plates');

// Free boundary: a plate held nowhere has no slope across its edge (Neumann). The slope across each
// edge, as a share of the mode's steepest slope anywhere, for every triangle mode and every disk mode
// and twin. The triangle's modes are exact; the disk's Bessel roots are given to four places.
const gradient = (f, x, y) => [(f(x + 1e-4, y) - f(x - 1e-4, y)) / 2e-4, (f(x, y + 1e-4) - f(x, y - 1e-4)) / 2e-4];
const SQ3 = Math.sqrt(3);
const RIM = Math.sqrt(0.2475);
const EDGES = {
  triangle: [[t => [t, 0.933], () => [0, 1]], [t => [t / 2, 0.933 - t * SQ3 / 2], () => [-SQ3 / 2, -0.5]], [t => [1 - t / 2, 0.933 - t * SQ3 / 2], () => [SQ3 / 2, -0.5]]],
  disk: [[t => [0.5 + RIM * Math.cos(t * 2 * Math.PI), 0.5 + RIM * Math.sin(t * 2 * Math.PI)], (x, y) => [(x - 0.5) / RIM, (y - 0.5) / RIM]]],
};
const worstEdge = { triangle: 0, disk: 0 };
for (const shape of Object.keys(EDGES)) {
  for (const mode of SHAPES[shape].modes) {
    for (const f of [mode.f, mode.twin].filter(Boolean)) {
      let steepest = 0;
      for (let j = 0; j <= 50; j++) for (let i = 0; i <= 50; i++) if (SHAPES[shape].inside(i / 50, j / 50)) steepest = Math.max(steepest, Math.hypot(...gradient(f, i / 50, j / 50)));
      for (const [point, normal] of EDGES[shape]) {
        for (let k = 1; k < 40; k++) {
          const [x, y] = point(k / 40);
          const [nx, ny] = normal(x, y);
          const [gx, gy] = gradient(f, x, y);
          worstEdge[shape] = Math.max(worstEdge[shape], Math.abs(gx * nx + gy * ny) / steepest);
        }
      }
    }
  }
}
check(worstEdge.triangle < 1e-3, `triangle edges are free (worst slope across ${worstEdge.triangle.toFixed(5)} of the steepest)`);
check(worstEdge.disk < 0.04, `the disk's rim is free (worst slope across ${worstEdge.disk.toFixed(4)} of the steepest)`);

function play(spec, seed, { drive, handle = undefined, seconds = 6 }) {
  const state = createPlate(spec, seed);
  if (handle) setHandle(state, ...handle);
  for (let frame = 0; frame < seconds * 60 && !state.won && !state.failed; frame++) tick(state, drive(frame, state));
  return state;
}
// A thumb's approach: slide up to the pitch from below, then wobble on it.
const thumb = (target, seed, wobble = 0.017) => frame => frame < 24
  ? target - 0.08 + 0.08 * frame / 24
  : target + wobble * Math.sin(frame * 2.17 + seed);

// The intended answer wins every new plate from twelve seeds.
const answerTimes = [];
for (const spec of MODAL) {
  const results = seeds.map(seed => play(spec, seed, { drive: thumb(spec.target, seed, 0), handle: answerHandle(spec) }));
  check(results.every(state => state.won), `${spec.name}: the answer prints ${results.filter(state => state.won).length}/${GROUP_SIZE}`);
  answerTimes.push(`${spec.name} ${Math.max(...results.map(state => state.t)).toFixed(2)}s`);
}

// One claim for each new idea.
const byIdea = idea => MODAL.find(spec => spec.idea === idea);
const wins = (spec, options) => play(spec, seeds[0], options).won;
const at = target => () => target;
{
  const bow = byIdea('bow');
  check(!wins(bow, { drive: at(bow.target) }), `${bow.name}: with the bow where it starts, the right pitch alone cannot print`);
  check(wins(bow, { drive: at(bow.target), handle: answerHandle(bow) }), `${bow.name}: the bow moved off the rival figure prints`);
  const turn = byIdea('turn');
  check(!wins(turn, { drive: at(turn.target) }), `${turn.name}: the star at the bow's start is turned the wrong way`);
  const [x, y] = answerHandle(turn);
  const mirror = [0.5 + (x - 0.5) * Math.cos(Math.PI / 3) - (y - 0.5) * Math.sin(Math.PI / 3) * -1, 0.5 + (x - 0.5) * Math.sin(-Math.PI / 3) + (y - 0.5) * Math.cos(Math.PI / 3)];
  check(wins(turn, { drive: at(turn.target), handle: mirror }), `${turn.name}: the bow a sixth of a turn round (the star's symmetry) prints too`);
  const finger = byIdea('finger');
  check(!wins(finger, { drive: at(finger.target) }), `${finger.name}: without the finger both figures ring and the print fails`);
  check(wins(finger, { drive: at(finger.target), handle: answerHandle(finger) }), `${finger.name}: the finger on the line prints`);
  const duet = byIdea('duet');
  check(marks(duet).spots.length >= 4, `${duet.name}: the engraving marks ${marks(duet).spots.length} still spots where both figures rest`);
  check(!wins(duet, { drive: at(duet.droneDrive) }), `${duet.name}: the drone's pitch alone cannot print`);
  const stiff = byIdea('stiff');
  check(!wins(stiff, { drive: at(stiff.target) }), `${stiff.name}: a jump onto the pitch lands on the quiet branch`);
  check(!wins(stiff, { drive: frame => Math.max(stiff.target, stiff.target + 0.1 - frame * 0.004) }), `${stiff.name}: sliding down from above stays quiet`);
  check(wins(stiff, { drive: frame => Math.min(stiff.target, stiff.target - 0.1 + frame * 0.004) }), `${stiff.name}: sliding up from below catches the loud branch`);
  // These slides start on a frame; the page's own loop, at any phase, is played further down.
  // A drag on a slow page (several ticks a frame, the finger seen once a frame) catches as it does at one tick a frame:
  // judged by its speed per tick. `frames` ticks a frame; the pitch goes from 0 to the plate's in `seconds`.
  const slid = (seconds, frames) => {
    const state = createPlate(stiff, 7), length = Math.round(seconds * 60);
    let seen = 0;
    for (let at = 0; at < length + 14; at += frames) {
      const now = stiff.target * Math.min(1, at / length);
      for (let i = 0; i < frames; i++) tick(state, now, i === 0 && now !== seen ? frames : 1);
      seen = now;
    }
    return state.caught;
  };
  for (const seconds of [0.3, 0.5, 1]) for (let frames = 1; frames <= 7; frames++) check(slid(seconds, frames), `${stiff.name}: a ${seconds} s slide catches at ${frames} ticks a frame`);
  for (let frames = 1; frames <= 7; frames++) check(!slid(0.1, frames), `${stiff.name}: a 0.1 s flick does not catch at ${frames} ticks a frame`);
  // A press (span 1) is a jump however long the pitch had stood still before it.
  const press = createPlate(stiff, 7);
  for (let i = 0; i < 200; i++) tick(press, i < 120 ? stiff.target - 0.09 : stiff.target);
  check(!press.caught, `${stiff.name}: a press 0.09 up the rail after two seconds is still a jump`);
  // The page's loop (frame() in main.js): frames at `fps` from a start `phase` of a frame, time stamps rounded to 0.1 ms as a
  // browser gives them, so a 60 Hz page runs 0, 1 or 2 ticks a frame. `path` is the finger's place after t seconds. No salt:
  // only the branch is asked. `before` is the rule of the first stiff plate, worked out here from the same ticks.
  const paged = (fps, phase, path, seconds) => {
    const state = createPlate(stiff, 7);
    state.grains = [];
    let last = null, debt = 0, drive = null, dragged = false, was = null, before = false;
    for (let n = 0; ; n++) {
      const now = Math.round((n + phase) / fps * 1e4) / 10;
      if (now > seconds * 1000) return { caught: state.caught, before };
      const dt = last === null ? 0 : Math.min(0.12, (now - last) / 1000);
      last = now;
      const to = Math.round(path(now / 1000) * 1000) / 1000;
      if (to !== drive) { drive = to; dragged = true; }
      debt += dt;
      while (debt >= 1 / 60) {
        debt -= 1 / 60;
        tick(state, drive, sim.changeSpan(dragged, dt));
        dragged = false;
        const step = was === null ? 1 : Math.abs(drive - was);
        if (drive < stiff.target - 0.1 || drive > stiff.target + 0.03 || step > 0.06) before = false;
        else if (was < stiff.target - 0.035 && drive >= stiff.target - 0.035) before = true;
        was = drive;
      }
    }
  };
  const PHASES = 40, phases = run => Array.from({ length: PHASES }, (_, n) => run(n / PHASES));
  const slide = seconds => t => stiff.target * Math.max(0, Math.min(1, (t - 0.5) / seconds));
  let both = 0;
  for (const fps of [50, 60, 120]) for (const seconds of [0.05, 0.07, 0.1, 0.13, 0.15, 0.2, 0.3, 0.5]) {
    const runs = phases(phase => paged(fps, phase, slide(seconds), 1.5));
    if (new Set(runs.map(run => run.before)).size === 2) both++;
    check(runs.every(run => run.caught === run.before), `${stiff.name}: at ${fps} Hz a ${seconds} s slide ends as under the first rule, at each of ${PHASES} phases`);
  }
  check(both >= 12, `${stiff.name}: the comparison holds slides that catch at some phases and not at others (${both})`);
  for (const fps of [10, 15, 20, 30]) for (const seconds of [0.2, 0.3, 0.5, 1]) check(phases(phase => paged(fps, phase, slide(seconds), 2.5)).every(run => run.caught), `${stiff.name}: at ${fps} frames a second a ${seconds} s slide catches at every phase`);
  // A flick to just below, a rest, then a slow slide up: the flick is forgotten.
  for (const fps of [10, 15, 20]) for (const [gap, seconds] of [[0.06, 0.2], [0.05, 0.3], [0.05, 0.15]]) {
    const path = t => t < 0.5 ? 0 : t < 3 ? (stiff.target - gap) * Math.min(1, (t - 0.5) / 0.05) : Math.min(stiff.target, stiff.target - gap + gap * (t - 3) / seconds);
    check(phases(phase => paged(fps, phase, path, 4)).every(run => run.caught), `${stiff.name}: at ${fps} frames a second a flick, a rest and a slide of ${gap} in ${seconds} s catch at every phase`);
  }
  const powder = byIdea('powder');
  const dusted = play(powder, seeds[0], { drive: at(powder.target) });
  check(dusted.won && dusted.powderMatch > 0.8 && dusted.saltMatch > 0.8, `${powder.name}: salt on the still lines and powder on the loudest places (${dusted.saltMatch.toFixed(2)}, ${dusted.powderMatch.toFixed(2)})`);
  const shaker = byIdea('shaker');
  const shaken = play(shaker, seeds[0], { drive: at(shaker.target - 0.15), seconds: 30 });
  check(shaken.failed && !shaken.won && shaken.salt < shaker.threshold, `${shaker.name}: a long ring at the wrong pitch shakes the salt off by ${shaken.t.toFixed(1)}s`);
  const ring = byIdea('ring');
  check(!wins(ring, { drive: at(ring.target) }), `${ring.name}: without the finger the ring's twin spoils it`);
}

// Cold taps on either side, including a misplaced bow and a stiff plate that hasn't caught.
for (const level of [8, 9, 10, 15]) {
  const spec = ALL[level - 1];
  for (const sign of [-1, 1]) {
    const readings = [0.30, 0.18, 0.08].map(distance => {
      const drive = spec.target + sign * distance;
      const state = play(spec, 0x5517 + level * 177, { drive: at(drive), seconds: 1.5 });
      assert.ok(!state.won && !state.progress);
      return sim.impression(state, drive);
    });
    check(readings[0] < readings[1] && readings[1] < readings[2] && readings[2] < spec.threshold,
      `plate ${level}: Impression rises toward the pitch without printing (${readings})`);
  }
}

// Count separate clusters around the printed rim, independently of the engraved field.
function clusters(grains) {
  const angles = grains.filter(g => Math.hypot(g.x - 0.5, g.y - 0.5) > 0.2)
    .map(g => Math.atan2(g.y - 0.5, g.x - 0.5)).sort((a, b) => a - b);
  return angles.filter((a, i) => a - (angles[i - 1] ?? angles.at(-1) - 2 * Math.PI) > Math.PI / 15).length;
}
{
  const star = play(ALL[4], 0x5517 + 5 * 177, { drive: at(ALL[4].target) });
  check(star.won && clusters(star.grains) === 8, 'plate 5 prints eight rays');
  const powder = play(ALL[15], 0x5517 + 16 * 177, { drive: at((350 - 110) / 330) });
  check(powder.won && marks(powder.spec).crests.length === 8 && clusters(powder.grains.filter(g => g.powder)) === 8
    && clusters(powder.grains.filter(g => !g.powder)) === 8, 'plate 16 at 350 Hz prints eight rays and eight powder heaps');
}

// The meter-only searcher: it knows nothing of the plate but the impression meter on screen. It
// sweeps the tuner up the scale in steps, waiting at each; where the meter rises past 0.72 it stays.
// On a plate with a bow or a finger it does that sweep with the bow or finger at each point of a
// 5 x 5 grid on the plate, in turn. When salt shakes off it salts again and goes on. At the end it
// returns to the best place the meter showed, sliding up into it. Its clock includes every resalt.
function meterSearch(spec, seed) {
  let state = createPlate(spec, seed);
  let clock = 0;
  let resalts = 0;
  let placed = null;
  const best = { match: 0, drive: null, handle: null };
  const place = point => { placed = point; if (point) setHandle(state, ...point); };
  const run = (drive, frames) => {
    for (let frame = 0; frame < frames && !state.won; frame++) {
      tick(state, drive);
      if (state.failed) {
        clock += state.t;
        resalts++;
        state = createPlate(spec, seed + 977 * resalts);
        place(placed);
      }
    }
  };
  const listen = (drive, frames) => {
    run(drive, frames);
    const reading = sim.impression(state, drive);
    if (reading > best.match) Object.assign(best, { match: reading, drive, handle: placed });
    if (reading >= 0.72) for (let k = 0; k < 4 && !state.won; k++) run(drive, 60);
  };
  const sweep = frames => { for (let stop = 0; stop <= 36 && !state.won; stop++) listen(stop / 36, frames); };
  if (!spec.handle) sweep(45);
  else {
    for (let j = 0; j < 5 && !state.won; j++) {
      for (let i = 0; i < 5 && !state.won; i++) {
        const point = [0.1 + 0.2 * i, 0.1 + 0.2 * j];
        if (!SHAPES[spec.shape].inside(...point)) continue;
        place(point);
        sweep(30);
      }
    }
  }
  // Then it nudges the bow or finger round the best place, keeping each nudge that lifts the meter.
  if (!state.won && best.handle) {
    for (const step of [0.06, 0.03, 0.015, 0.0075]) {
      let moved = true;
      while (moved && !state.won) {
        moved = false;
        const from = best.handle;
        for (let k = 0; k < 8 && !state.won; k++) {
          const point = [from[0] + step * Math.cos(k * Math.PI / 4), from[1] + step * Math.sin(k * Math.PI / 4)];
          if (!SHAPES[spec.shape].inside(...point)) continue;
          const before = best.match;
          place(point);
          listen(best.drive, 40);
          if (best.match > before + 0.01) moved = true;
        }
      }
    }
  }
  if (!state.won && best.drive !== null) {
    place(best.handle);
    for (let k = 6; k >= 0 && !state.won; k--) run(best.drive - k * 0.01, 4);
    run(best.drive, 300);
  }
  return { won: state.won, seconds: clock + state.t, resalts };
}
const searchTimes = [];
for (const spec of ALL) {
  const result = meterSearch(spec, 7300 + spec.level);
  check(result.won, `${spec.name}: the meter-only searcher clears it`);
  searchTimes.push(`${spec.level} ${spec.name} ${result.seconds.toFixed(1)}s${result.resalts ? ` (${result.resalts} resalts)` : ''}`);
}

// The clumsy player: slides in from below, wobbles on the pitch, and puts the bow or finger a little
// off the best place (0.015 of the plate, about 5 px on a phone). Clear rate over twelve seeds for every plate: no plate may fall off a cliff.
const clumsy = [];
for (const spec of ALL) {
  const answer = spec.handle ? answerHandle(spec) : null;
  const results = seeds.map((seed, index) => {
    const off = answer ? [answer[0] + 0.015 * Math.cos(index * 2.4), answer[1] + 0.015 * Math.sin(index * 2.4)] : undefined;
    return play(spec, seed, { drive: thumb(spec.target, seed), handle: off, seconds: 8 });
  });
  const cleared = results.filter(state => state.won).length;
  clumsy.push([spec, cleared, Math.max(...results.filter(state => state.won).map(state => state.t), 0)]);
}
const clumsyLine = () => `Clumsy player: ${clumsyTotal}/${ALL.length * GROUP_SIZE} clears. ${clumsy.map(([spec, cleared, slowest]) => `${spec.level} ${cleared}/${GROUP_SIZE} ${slowest.toFixed(2)}s`).join(', ')}.`;
const clumsyTotal = clumsy.reduce((sum, [, cleared]) => sum + cleared, 0);
console.log(clumsyLine());
check(clumsy.every(([, cleared]) => cleared >= GROUP_SIZE - 1), `the clumsy player clears every plate at least ${GROUP_SIZE - 1}/${GROUP_SIZE}`);

// How far off the bow or finger can be before a plate stops printing: the clumsy player again,
// with the handle 0.03 and 0.045 of the plate off (about 10 and 15 px on a phone). Reported, not asserted.
const spread = [];
for (const spec of ALL.filter(spec => spec.handle)) {
  const answer = answerHandle(spec);
  const rates = [0.03, 0.045].map(radius => seeds.filter((seed, index) => play(spec, seed, {
    drive: thumb(spec.target, seed), seconds: 8,
    handle: [answer[0] + radius * Math.cos(index * 2.4), answer[1] + radius * Math.sin(index * 2.4)],
  }).won).length);
  spread.push(`${spec.level} ${rates.join(' / ')}`);
}
console.log(`Handle off by 0.03 / 0.045 of the plate, clears of ${GROUP_SIZE}: ${spread.join(', ')}.`);

// A new plate forgives a wrong start: settle 2.5 s on a wrong pitch below, then slide up to the figure.
const retunes = [];
for (const spec of MODAL) {
  const low = Math.max(0, spec.target - 0.15);
  const results = seeds.map(seed => play(spec, seed, { handle: spec.handle ? answerHandle(spec) : undefined, seconds: 8,
    drive: frame => frame < 150 ? low
      : frame < 190 ? low + (spec.target - low) * (frame - 150) / 40
      : spec.target + 0.017 * Math.sin(frame * 2.17 + seed) }));
  const cleared = results.filter(state => state.won).length;
  retunes.push(`${spec.level} ${cleared}/${GROUP_SIZE}`);
  check(cleared >= GROUP_SIZE - 1, `${spec.name}: settling on a wrong pitch, then retuning, still prints (${cleared}/${GROUP_SIZE})`);
}
console.log(`Wrong pitch, then retune: ${retunes.join(', ')}.`);

// A wrong finger, then the right one, at the right pitch all along: moving the handle far shakes the settled salt
// loose, so the print re-forms without a detour off the pitch (review 2026-12-07, F2).
for (const spec of MODAL.filter(spec => spec.handle)) {
  const answer = answerHandle(spec);
  const wrongPlace = [answer[0] > 0.5 ? answer[0] - 0.3 : answer[0] + 0.3, answer[1] > 0.5 ? answer[1] - 0.3 : answer[1] + 0.3];
  const state = createPlate(spec, 0x5517 + spec.level * 177);
  setHandle(state, ...wrongPlace);
  for (let frame = 0; frame < 150; frame++) tick(state, spec.target);
  setHandle(state, ...answer);
  for (let frame = 0; frame < 600 && !state.won && !state.failed; frame++) tick(state, spec.target);
  check(state.won, `${spec.name}: a misplaced handle moved onto the answer prints at the held pitch`);
}

// The daily figure: the same for everyone on a day, different across days, and always printable.
check(dailySpec('2026-11-24').mode === dailySpec('2026-11-24').mode && dailySpec('2026-11-24').seed === dailySpec('2026-11-24').seed, 'one daily figure per date');
// What a day's plate does is pinned, not only its pitch: every figure of a shape sounds a little on every plate of that shape,
// so a figure added to SHAPES would change days people have played. If this fails for that reason, date the new figure
// (modeList and turnsFor in sim.js) instead of changing the pin. Days before and after TUNE_FROM, all four shapes.
{
  const pin = createHash('sha256'), shapes = new Set();
  let printed = 0;
  for (let n = 0; n < 32; n++) {
    const day = new Date(Date.parse('2026-12-06') + n * 864e5).toISOString().slice(0, 10), spec = dailySpec(day), state = createPlate(spec, spec.seed);
    shapes.add(spec.shape);
    const off = spec.target > 0.5 ? spec.target - 0.13 : spec.target + 0.13;
    for (let frame = 0; frame < 400 && !state.won; frame++) tick(state, frame < 60 ? off : spec.target);
    if (state.won) printed++;
    pin.update(JSON.stringify([day, spec.shape, spec.mode, state.frames, state.match, state.grains.map(grain => [grain.x, grain.y])]));
  }
  const digest = pin.digest('hex').slice(0, 16);
  check(digest === '262585236f704aa7' && printed === 32 && shapes.size === 4, `the finished plates of 32 days are the pinned ones (${digest}, ${printed} printed, ${shapes.size} shapes)`);
}
const month = new Set(Array.from({ length: 30 }, (_, day) => { const spec = dailySpec(`2026-12-${String(day + 1).padStart(2, '0')}`); return spec.shape + spec.mode; }));
check(month.size >= 12, `thirty days give ${month.size} different figures`);
let dailyCleared = 0;
for (const [shape, mode] of DAILY_POOL) {
  const spec = { ...dailySpec('pool'), shape, mode, target: SHAPES[shape].modes.find(item => item.id === mode).d, id: `pool-${shape}-${mode}` };
  delete spec.compiled; delete spec.tune;
  if (play(spec, 101, { drive: thumb(spec.target, 3) }).won) dailyCleared++;
}
check(dailyCleared === DAILY_POOL.length, `every daily figure prints: ${dailyCleared}/${DAILY_POOL.length}`);
// The day's tuning (2026-12-14 playtest: the daily printed in 1.2 s from a pitch learned in the plates). From TUNE_FROM
// each day's figure sits away from its place in the plates: it prints at the day's pitch and not at the plates' pitch.
// Earlier days keep their pitch.
{
  const place = spec => SHAPES[spec.shape].modes.find(item => item.id === spec.mode).d;
  const dayOf = n => new Date(Date.parse(sim.TUNE_FROM) + n * 864e5).toISOString().slice(0, 10);
  let kept = 0;
  for (let n = 1; n <= 40; n++) { const spec = dailySpec(dayOf(-n)); if (spec.target === place(spec) && !spec.tune) kept++; }
  check(kept === 40, `days before ${sim.TUNE_FROM} keep their pitch: ${kept}/40`);
  let prints = 0, old = 0, nearest = 1, inside = 0;
  const DAYS = 90;
  for (let n = 0; n < DAYS; n++) {
    const spec = dailySpec(dayOf(n));
    nearest = Math.min(nearest, Math.abs(spec.target - place(spec)));
    if (spec.target >= 0 && spec.target <= 1) inside++;
    if (play(spec, 101, { drive: thumb(spec.target, 3) }).won) prints++;
    const again = dailySpec(dayOf(n));
    if (play(again, 101, { drive: thumb(place(again), 3) }).won) old++;
  }
  check(inside === DAYS, 'every tuned daily pitch is on the tuner');
  check(nearest >= sim.TUNE_CLEAR, `a tuned daily sits away from its place in the plates (nearest ${nearest.toFixed(3)})`);
  check(prints === DAYS, `every tuned daily prints at the day's pitch: ${prints}/${DAYS}`);
  check(old === 0, `no tuned daily prints at the pitch learned in the plates: ${old}/${DAYS}`);
  // The turns are pinned: a new figure in SHAPES, or a change to dailyTune, would move days people have played.
  const pin = createHash('sha256').update(Array.from({ length: DAYS }, (_, n) => dailySpec(dayOf(n)).target.toFixed(6)).join(',')).digest('hex').slice(0, 16);
  check(sim.TUNE_FROM === '2026-12-22' && pin === 'bf2820d0584ec666', `ninety days of daily pitches from ${sim.TUNE_FROM} are the pinned ones (${pin})`);
  // Is a tuned daily still findable without knowing its pitch? The same uninformed scan as the plates' (37 stops, stay
  // where the meter reads 0.72), on the tuned days and on the same figures at their plates' pitch.
  const scan = spec => {
    const state = sim.createPlate(spec, 7300);
    for (let stop = 0; stop <= 36 && !state.won; stop++) {
      const drive = stop / 36;
      for (let frame = 0; frame < 45 && !state.won; frame++) sim.tick(state, drive);
      if (state.match >= 0.72) for (let frame = 0; frame < 87 && !state.won; frame++) sim.tick(state, drive);
    }
    return state;
  };
  const tunedScan = [], plainScan = [];
  for (let n = 0; n < DAYS; n++) {
    const spec = dailySpec(dayOf(n)), plain = { ...dailySpec(dayOf(n)), target: place(spec), id: 'plain-' + n };
    delete plain.tune; delete plain.compiled;
    const a = scan(spec), b = scan(plain);
    if (a.won) tunedScan.push(a.t); if (b.won) plainScan.push(b.t);
  }
  const mean = list => list.length ? (list.reduce((x, y) => x + y, 0) / list.length).toFixed(1) : '-';
  console.log(`Uninformed scan of ${DAYS} dailies: tuned ${tunedScan.length} finish (mean ${mean(tunedScan)} s, slowest ${Math.max(0, ...tunedScan).toFixed(1)} s); the same figures at the plates' pitch ${plainScan.length} finish (mean ${mean(plainScan)} s, slowest ${Math.max(0, ...plainScan).toFixed(1)} s).`);
}

// The instrument never ends a run and follows the bow.
for (const shape of Object.keys(SHAPES)) {
  const free = createPlate(freeSpec(shape), 9);
  setHandle(free, 0.4, 0.6);
  for (let frame = 0; frame < 120; frame++) tick(free, 0.5);
  check(!free.won && !free.failed && free.grains.every(grain => SHAPES[shape].inside(grain.x, grain.y)), `instrument (${shape}): plays on, salt stays on the plate`);
}

// The print run (2026-12-22): a run is its seed; no figure twice in a row; every figure prints at its own pitch and not
// at the pitch it has in the plates; and the clock leaves room between a player who reads nothing and one who knows.
{
  const place = spec => SHAPES[spec.shape].modes.find(item => item.id === spec.mode).d;
  const { runSpec, RUN_SECONDS } = sim;
  let twice = 0, prints = 0, old = 0, inside = 0, total = 0;
  for (const seed of [1, 77, 4242]) for (let i = 0; i < 16; i++) {
    const spec = runSpec(seed, i), again = runSpec(seed, i);
    total++;
    if (i && runSpec(seed, i - 1).shape + runSpec(seed, i - 1).mode === spec.shape + spec.mode) twice++;
    if (spec.target >= sim.TUNE_EDGE && spec.target <= 1 - sim.TUNE_EDGE && again.target === spec.target && again.seed === spec.seed) inside++;
    if (play(spec, spec.seed, { drive: thumb(spec.target, 3) }).won) prints++;
    const plain = runSpec(seed, i);
    if (play(plain, plain.seed, { drive: thumb(place(plain), 3) }).won) old++;
  }
  check(twice === 0, 'print run: no figure twice in a row');
  check(inside === total, `print run: every pitch is on the tuner and the same for the same seed: ${inside}/${total}`);
  check(prints === total, `print run: every figure prints at its own pitch: ${prints}/${total}`);
  check(old === 0, `print run: no figure prints at the pitch it has in the plates: ${old}/${total}`);
  const pin = createHash('sha256').update(Array.from({ length: 20 }, (_, i) => { const spec = runSpec(1, i); return spec.shape + spec.mode + spec.target.toFixed(6); }).join(',')).digest('hex').slice(0, 16);
  check(pin === '378897528618a44c', `print run: seed 1's first twenty figures are the pinned ones (${pin})`);
  // Three players on the same eight runs. The scanner knows nothing: 37 stops from the bottom of the tuner, staying where the
  // meter reads 0.72, the tuner left where the last print was taken. The reader sweeps the same way but at once, from where
  // it is, toward the pitch (as a player who knows the order of the figures round the ring would), at half the tuner a
  // second. The knower goes straight to the pitch. The tuner keeps its place between figures, as on the page.
  const runOf = (seed, mover) => {
    let left = RUN_SECONDS * 60, count = 0, drive = 0;
    for (let i = 0; left > 0; i++) {
      const spec = runSpec(seed, i), state = sim.createPlate(spec, spec.seed), step = mover(spec);
      while (left > 0 && !state.won) { drive = step(state, drive); sim.tick(state, drive); left--; }
      if (state.won) count++;
    }
    return count;
  };
  const scanner = () => { let stop = 0, wait = 0, stayed = false; return (state, drive) => {
    if (wait > 0) { wait--; return drive; }
    if (state.match >= 0.72 && state.frames && !stayed) { wait = 86; stayed = true; return drive; }
    const next = (stop++ % 37) / 36; wait = 44; stayed = false; return next; }; };
  const reader = spec => (_, drive) => drive + Math.max(-0.5 / 60, Math.min(0.5 / 60, spec.target - drive));
  const knower = spec => () => spec.target;
  const seedsOf = [11, 23, 37, 41, 59, 61, 73, 89];
  const mean = mover => seedsOf.reduce((sum, seed) => sum + runOf(seed, mover), 0) / seedsOf.length;
  const a = mean(scanner), b = mean(reader), c = mean(knower);
  check(a >= 3 && a <= 10, `print run: a player who reads nothing still prints some in ${RUN_SECONDS} s (mean ${a.toFixed(1)}, wanted 3 to 10)`);
  check(b >= 2.5 * a && c > b, `print run: reading the figures pays (scan ${a.toFixed(1)}, read ${b.toFixed(1)}, know ${c.toFixed(1)})`);
  console.log(`Print run, ${RUN_SECONDS} s, mean prints over ${seedsOf.length} runs: scanning ${a.toFixed(1)}, reading ${b.toFixed(1)}, knowing ${c.toFixed(1)}.`);
}
// New pitches (the player's setting): every plate of the second set, turned, still prints with its answer and no longer
// prints at the pitch learned before; the six square plates come back unchanged.
{
  const approach = (spec, target) => spec.stiff ? frame => Math.min(target, target - 0.1 + frame * 0.004) : thumb(target, 3, 0);
  let prints = 0, old = 0, total = 0;
  const counts = [];
  for (const base of MODAL) {
    counts.push(`${base.level} ${sim.retuned(base.level, 0).turns}`);
    for (let n = 0; n < 6; n++) {
      const spec = sim.retuned(base.level, 5 + n * 11);
      total++;
      check(spec !== base && spec.target !== base.target && spec.compiled === undefined && spec.level === base.level && spec.threshold === base.threshold && spec.hold === base.hold, `${base.name}: a turned copy with the plate's own rules`);
      if (play(spec, seeds[n], { drive: approach(spec, spec.target), handle: answerHandle(spec) }).won) prints++;
      const again = sim.retuned(base.level, 5 + n * 11);
      if (play(again, seeds[n], { drive: approach(again, base.target), handle: answerHandle(again) }).won) old++;
    }
  }
  check(prints === total, `new pitches: every turned plate prints with its answer: ${prints}/${total}`);
  check(old === 0, `new pitches: no turned plate prints at the pitch learned before: ${old}/${total}`);
  check(ALL.filter(spec => spec.kind === 'classic').every(spec => sim.retuned(spec.level, 3) === spec), 'new pitches: the six square plates are as they are');
  console.log(`New pitches, turns to draw from per plate: ${counts.join(', ')}. ${prints}/${total} print with the answer, ${old} at the old pitch.`);
}
// Days in a row (streak.js): one rule for a print credited to day D against the stored { last, run }.
{
  const { realDay, streakAfter, streakAlive, streakRead } = await import('./streak.js');
  const six = { v: 1, last: '2026-12-31', run: 6, best: 6, days: 9 };
  check(realDay('2026-12-31') && realDay('2028-02-29') && !realDay('2026-13-01') && !realDay('2026-02-30') && !realDay('2026-1-1') && !realDay(null), 'streak: only a real calendar day is a day');
  check(streakAfter(six, '2026-12-30', '2027-01-01') === null && streakAfter(six, '2026-12-31', '2026-12-31') === null, 'streak: an older day finished late, or a second print, leaves the record untouched');
  check(JSON.stringify(streakAfter(six, '2027-01-01', '2027-01-01')) === JSON.stringify({ v: 1, last: '2027-01-01', run: 7, best: 7, days: 10 }), 'streak: the next day adds one (across a year end)');
  check(JSON.stringify(streakAfter(six, '2027-01-03', '2027-01-03')) === JSON.stringify({ v: 1, last: '2027-01-03', run: 1, best: 6, days: 10 }), 'streak: a missed day starts at 1 and keeps the best');
  check(streakAfter(six, '2026-13-01', '2027-01-01') === null, 'streak: a day that is no day credits nothing');
  check(streakRead(six, '2026-12-20').run === 0 && streakRead(six, '2026-12-20').best === 6 && streakRead(six, '2026-12-30').run === 6, 'streak: a record more than a day ahead of the clock counts as absent, its best kept');
  check(streakAfter(six, '2026-12-20', '2026-12-20').run === 1 && streakAfter({}, '2026-12-20', '2026-12-20').run === 1 && streakAfter({ last: 'x', run: 'y' }, '2026-12-20', '2026-12-20').best === 1, 'streak: no record, or an unreadable one, starts at 1');
  check(streakAlive(six, '2026-12-31') === 6 && streakAlive(six, '2027-01-01') === 6 && streakAlive(six, '2027-01-02') === 0 && streakAlive(six, '2026-13-01') === 0, 'streak: alive today and the day after, gone once a day is missed');
}
// A streak a ?date= cannot cost: an older day against the real clock, and a day more than one ahead of it.
{
  const { streakAfter } = await import('./streak.js');
  const six = { v: 1, last: '2026-12-31', run: 6, best: 6, days: 9 };
  check(streakAfter(six, '2026-12-20', '2026-12-31') === null, 'streak: an older ?date= leaves the record untouched');
  check(streakAfter(six, '2027-06-01', '2026-12-31') === null && streakAfter(six, '2027-01-01', '2026-12-31')?.run === 7, 'streak: a day more than one ahead of the clock is not credited, the next day is');
}
// The daily's one slot (streak.js): an older day finished late does not take a newer day's best and tries.
{
  const { dailyAfter } = await import('./streak.js');
  const kept = { v: 1, day: '2026-12-31', best: 4.2, tries: 3 }, is = (value, want) => JSON.stringify(value) === JSON.stringify(want);
  check(dailyAfter(kept, '2026-12-30', 2, '2026-12-31') === null && dailyAfter(kept, '2026-12-30', 2, '2026-12-30') === null, 'daily: an older day leaves the newer record as it is, also when that is one day ahead of the clock');
  check(is(dailyAfter(kept, '2026-12-31', 5, '2027-01-01'), { v: 1, day: '2026-12-31', best: 4.2, tries: 4 }) && is(dailyAfter(kept, '2026-12-31', 3.9, '2026-12-31'), { v: 1, day: '2026-12-31', best: 3.9, tries: 4 }), 'daily: the same day keeps the faster time and counts the try');
  check(is(dailyAfter(kept, '2027-01-01', 9, '2027-01-01'), { v: 1, day: '2027-01-01', best: 9, tries: 1 }) && is(dailyAfter({}, '2026-12-20', 9, '2026-12-31'), { v: 1, day: '2026-12-20', best: 9, tries: 1 }), 'daily: a newer day, or no record, starts a new one');
  check(is(dailyAfter({ ...kept, day: '2027-06-01' }, '2026-12-31', 9, '2026-12-31'), { v: 1, day: '2026-12-31', best: 9, tries: 1 }) && dailyAfter({ ...kept, day: '2026-13-01' }, '2026-12-31', 9, '2026-12-31')?.best === 9, 'daily: a stored day far ahead of the clock, or no day at all, blocks nothing');
  check(dailyAfter(kept, '2027-06-01', 2, '2026-12-31') === null, 'daily: a ?date= far ahead does not take today\'s record');
}
// The engraving cache is bounded: a long sitting of runs does not hold every figure it has drawn (review, 2026-12-22).
{
  globalThis.Path2D ??= class { moveTo() {} lineTo() {} closePath() {} rect() {} arc() {} };
  const { thumb, engravingsHeld } = await import('./art.js');
  const c = new Proxy({}, { get: () => () => {}, set: () => true }), canvas = { width: 60, height: 60, getContext: () => c };
  for (const spec of LEVELS) thumb(canvas, spec, 'blue', true);
  for (let i = 0; i < 150; i++) thumb(canvas, { ...LEVELS[0], id: 'run-1-' + i }, 'blue', true);
  check(engravingsHeld() === 60, `engravings: sixty held after 156 figures, not ${engravingsHeld()}`);
}
// The instrument's second tone: with a tone held, salt comes to rest where both tones are still.
{
  const one = createPlate(freeSpec('square'), 9), two = createPlate(freeSpec('square', 2 / 7 + 0.0004), 9);
  check(two.spec.droneDrive === 0.286 && two.spec.free && one.spec.drone === undefined, 'instrument: a held tone is kept to the tuner\'s steps, and the plain instrument has none');
  for (let frame = 0; frame < 420; frame++) { tick(one, 0.62); tick(two, 0.62); }
  const loud = (state, at) => state.grains.reduce((sum, grain) => sum + sim.liveStrength(state, at, grain.x, grain.y), 0) / state.grains.length;
  const heldOne = loud(one, 0.286), heldTwo = loud(two, 0.286), liveTwo = loud(two, 0.62);
  check(!two.won && !two.failed && heldTwo < 0.6 * heldOne, `instrument: with a tone held the salt leaves that tone's loud places too (${heldTwo.toFixed(3)} against ${heldOne.toFixed(3)} without it; the live tone ${liveTwo.toFixed(3)})`);
}

console.log(`Answers: ${answerTimes.join(', ')}.`);
console.log(`Meter-only search: ${searchTimes.join(', ')}.`);
console.log(`Daily pool ${DAILY_POOL.length} figures; ${month.size} different in thirty days. Free edges: triangle ${worstEdge.triangle.toFixed(5)}, disk ${worstEdge.disk.toFixed(4)}.`);
classicSummary();
console.log(`${checks} checks passed.`);
