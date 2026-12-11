import { HZ, DROP, create, script, tick, grip, primary, lift, retry, teach, flame, wind, judge, version } from './sim.js';
import { words as W } from './text.js';
import { radius } from './looks/theatre.js';
import { page, trace, moonX, steering } from './harness.mjs';

const careful = { lag: 15, noise: 0.062, offset: 6 };
const sloppy = { lag: 43, noise: 0.43, offset: 14 };
const rows = [];
function probe(label, ok, detail) {
  rows.push({ probe: label, result: ok ? 'PASS' : 'FAIL', detail });
  if (!ok) process.exitCode = 1;
}

function hand(set, t, style) {
  if (style.steer) return style.steer(t);
  const shake = Math.sin(t * 0.241) * 0.66 + Math.sin(t * 0.513) * 0.34;
  return -flame(set, t - style.lag) + style.noise * shake + (style.bias || 0);
}
function play(g, style) {
  grip(g);
  const set = g.set;
  const target = set.third === undefined ? set.first : set.third + style.offset;
  for (let t = 1; t <= target; t++) tick(g, hand(set, t, style));
  if (set.step) {
    lift(g);
    return target + watch(g);
  }
  return target;
}
function watch(g) {
  let ticks = 0;
  while (!['ready', 'practice', 'score', 'end'].includes(g.phase) && ticks < 6000) {
    tick(g);
    ticks++;
  }
  return ticks;
}
const stage = create();
let length = play(stage, careful);
length += play(stage, careful);
primary(stage);
const line = structuredClone(stage);
function run(style, seed = 12) {
  const g = structuredClone(line);
  g.seed = seed;
  play(g, style);
  return g;
}
length += play(stage, careful);
const good = stage.current, poor = run(sloppy).current;
const parts = t => [t.steady, t.release, t.quiet].join('/');
const describe = t => t.score + ' (' + parts(t) + ')';
probe('Read flame vs sloppy', good.passed && good.score >= poor.score * 1.5 && good.score > poor.score,
  describe(good) + ' vs ' + describe(poor));
const parked = run({ steer: () => 0, offset: 0 });
const waiting = structuredClone(line);
grip(waiting);
for (let i = 0; i < 180 * HZ; i++) tick(waiting);
probe('Park + timed lift', !parked.current.passed && parked.current.score === 0 && waiting.phase === 'hold',
  describe(parked.current) + ', no automatic drop');
const repeat = run({ steer: t => 2 * Math.sin(t * 2 * Math.PI / (3.5 * HZ)), offset: 0 }).current;
probe('Same sweep', !repeat.passed, describe(repeat));
const swing = run({ steer: t => 1.9 * Math.sin(2 * Math.PI * t / (2.2 * HZ)), offset: 0 }).current;
probe('Sweep through seven gusts', !swing.passed && swing.score < 60, describe(swing));
// Check a grid of fixed sweeps, including ones aligned to the pushes.
// Give each the best possible timing. Reuse arrays to keep the search small.
for (const pace of ['standard', 'gentler']) {
  const set = script(2, pace);
  const air = Array.from({ length: set.third + 1 }, (_, i) => wind(set, i));
  const path = air.map(() => [0, 0, 0, 0]);
  let passed = 0, trials = 0;
  for (let d = 5; d <= 140; d++) for (let phase = 0; phase < 20; phase++) {
    const cycle = air.map((_, i) => Math.sin(2 * Math.PI * (10 * i / (d * HZ) + phase / 20)));
    for (let a = 8; a <= 26; a += 2) {
      trials++;
      if (Math.abs(air.at(-1) + a * 0.1 * cycle.at(-1)) > 0.902) continue;
      for (let i = 0; i < path.length; i++) {
        path[i][2] = Math.round(a * 100 * cycle[i]) / 1000;
        path[i][3] = Math.round(1000 * (path[i][2] + air[i])) / 1000;
      }
      if (judge(set, path).passed) passed++;
    }
  }
  probe(pace + ' repeated sweeps', !passed, passed + '/' + trials + ' passed');
}
const rote = run({ steer: t => good.path[t][2], offset: good.lift }, 13).current;
probe('Memorised, reversed set', !rote.passed, describe(rote));
const first = run({ ...careful, offset: script(2).first - script(2).third }).current;
probe('Knock one', !first.passed && !first.caught, describe(first));
const tap = create();
for (let i = 0; i < 360; i++) {
  primary(tap);
  for (let j = 0; j < HZ; j++) {
    if (j === 6 && tap.phase === 'hold') lift(tap);
    tick(tap);
  }
}
probe('Primary each second', tap.step === 0 && !tap.attempts && !tap.chosen, tap.phase + ', step ' + (tap.step + 1));
const again = run({ ...careful, noise: 0.32 }), before = again.current;
retry(again);
play(again, careful);
probe('Quieter retry', again.improved && again.current.score > before.score, describe(before) + ' → ' + describe(again.current));

const exact = { lag: 18, noise: 0, offset: 0 };
const isolated = [
  ['steady', { ...exact, bias: -0.43 }, exact],
  ['release', { ...exact, offset: -13 }, exact],
  ['quiet', { steer: t => -flame(line.set, t - 18) + (t % 12 < 6 ? -0.15 : 0.15), offset: 0 }, { ...exact, bias: 0.15 }]
];
for (const [key, a, b] of isolated) {
  const x = run(a).current, y = run(b).current;
  probe(key, y[key] > x[key] && ['steady', 'release', 'quiet'].every(k => k === key || x[k] === y[k]),
    parts(x) + ' → ' + parts(y));
}
const early = run({ ...careful, bias: -0.58, offset: -21 }).current;
const late = run({ ...careful, offset: 10 }).current;
function performance(take) {
  const r = teach(take).take;
  const change = Math.max(...r.path.map((p, i) => Math.abs(p[3] - take.path[i][3])));
  return { ...r, change };
}
const left = performance(early), centre = performance(late);
const result = r => 'bias ' + r.wobble.bias + ', ' + Math.round(1000 * r.lift / HZ) + ' ms, ' + (r.caught ? 'catch' : 'bounce');
probe('Nell, left + early', !left.caught && left.lift === early.lift && left.change > 0.25 && left.wobble.bias < -0.35, result(left));
probe('Nell, centre + late', centre.caught && centre.lift === late.lift && centre.change > 0.25 && Math.abs(centre.wobble.bias) < 0.2, result(centre));
primary(parked);
watch(parked);
probe('Terrible take', parked.phase === 'end' && parked.chosen?.score === 0, parked.phase + ', ' + parked.chosen?.score);
primary(stage);
length += watch(stage);
probe('First touch to end', stage.phase === 'end' && stage.copy.caught && length >= 100 * HZ && length <= 150 * HZ, (length / HZ).toFixed(2) + ' s');
// Drive the real kit mouse/touch listeners. Read only the last moon draw
// on the cloth, never the simulated wind, flame, gain or position.
function attempt({ get, frames, event, state }, w, type, lag, noise, noiseSeed, predict = false) {
  let x = w / 2, from = x, to = x;
  event('down', x, type);
  const seen = [];
  let releaseAt = Infinity;
  // Respond only to displayed positions and changes of caption. On a
  // retry predict knock 3 from the observed spacing of knocks 1 and 2.
  const knocks = [];
  let rng = noiseSeed;
  for (let t = 0; t < releaseAt && t < HZ * 50; t++) {
    if (t >= lag && (t - lag) % 9 === 0) {
      const old = seen[t - lag];
      rng = (Math.imul(1664525, rng) + 1013904223) >>> 0;
      from = x;
      to = old.pointer - old.error + (rng >= 2 ** 31 ? noise : -noise);
    }
    const u = (Math.max(0, t - lag) % 9 + 1) / 9;
    x = Math.max(11, Math.min(w - 11, Math.round(from + (to - from) * u * u * (3 - 2 * u))));
    event('move', x, type);
    const ops = trace(() => frames(1));
    const centre = ops.find(([k,,, r]) => k === 'arc' && Math.abs(r - radius(w, get('stage').clientHeight) * 1.56) < 0.001)[1];
    seen.push({ pointer: x, error: moonX(ops) - centre });
    if (knocks.length < 3 && get('line').textContent === W.count[knocks.length]) {
      knocks.push(t + 1);
      if (predict && knocks.length === 2) releaseAt = Math.max(t + 1 + lag, 2 * knocks[1] - knocks[0]);
      else if (!predict && knocks.length === 3) releaseAt = t + 1 + lag;
    }
  }
  event('up', x, type);
  return state().current;
}
async function newcomer(w, h, type, seed = 12, noiseSeed = seed) {
  const p = await page({ ...line, seed }, w, h);
  p.get('begin').fire('click');
  return attempt(p, w, type, 15, 6, noiseSeed);
}
for (const [w, h] of [[1222, 883], [1280, 720], [320, 568], [390, 844], [414, 725]]) {
  const slow = await page(null, w, h);
  const playSlow = predict => attempt(slow, w, w > h ? 'mouse' : 'touch', 36, 10, 12, predict);
  slow.get('begin').fire('click');
  const practise = playSlow(false);
  slow.frames(DROP);
  probe(w + ' continuous lessons', practise?.step === 1 && practise.caught && practise.lift === 36 &&
    slow.state().phase === 'practice', practise?.verdict);
  slow.get('go').fire('click');
  const debut = playSlow(false);
  slow.frames(DROP);
  const predict = slow.get('advice').textContent === W.lateHint;
  slow.get('retry').fire('click');
  const second = playSlow(predict);
  probe(w + ' · 600 ms ±10 px, use tip', predict && debut.lift === 36 && debut.score >= 35 && second.score > debut.score &&
    second.lift === 0 && second.steady === debut.steady && second.quiet === debut.quiet,
    describe(debut) + ' → ' + describe(second));
}
const skilled = await page(line);
skilled.get('begin').fire('click');
const expert = attempt(skilled, 1222, 'mouse', 6, 2, 12);
probe('100 ms ±2 px', expert.passed && expert.score >= 87 && expert.score <= 94, describe(expert));
const measured = await steering(line);
console.log('Mouse 1222×883 · signed CSS pixels at 60 Hz · 0.2.0 baseline and current build');
const base = [0, 9.01, 26.98, 90.01];
console.table(measured.map(({air, dx, frame1, ms100, ms500}, i) => ({
  air, dx, before100: air === 'turn' ? [-14.30, -5.28, 12.68, 75.71][i % 4] : base[i % 4],
  before500: air === 'turn' ? [-217.57, -208.55, -190.58, -127.56][i % 4] : base[i % 4],
  frame1, ms100, ms500
})));
probe('First frame and sustained gain', measured.every((row, i) => ['frame1', 'ms100', 'ms500'].every(k =>
  Math.abs(row[k] - measured[i - i % 4][k] - row.dx) < 0.07)), 'Still hand subtracted for each wind');
for (const [w, h, type] of [[1222, 883, 'mouse'], [414, 725, 'touch']]) {
  const { get, event, frames } = await page(line, w, h);
  get('begin').fire('click');
  event('down', 160, type);
  const start = moonX(trace(() => frames(1)));
  event('move', 200, type);
  const gain = (moonX(trace(() => frames(1))) - start) / 40;
  probe(type + ' gain', Math.abs(gain - 1) < 0.002, gain.toFixed(3) + ' px/px, radius ' + radius(w, h).toFixed(3));
  const t = await newcomer(w, h, type);
  probe(w + '×' + h + ' 250 ms ±6 px', t.passed && t.score >= (type === 'mouse' ? 65 : 60) && t.score <= 71 && t.lift === 15,
    describe(t) + ', ' + t.pictures + '/7');
  const scores = [];
  for (let n = 1; n <= 12; n++) {
    scores.push(await newcomer(w, h, type, 12, 0x9e3779b1 * n));
  }
  const passes = scores.filter(t => t.passed).length;
  const range = scores.map(t => t.score);
  probe(type + ' first take, varied noise', passes > scores.length / 2,
    passes + '/12 passed, ' + Math.min(...range) + '–' + Math.max(...range));
}
console.log('The Fox Ate the Moon', version, '· total (in the ring / letting go / steady hand)');
console.table(rows);
