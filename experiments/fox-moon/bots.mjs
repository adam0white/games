import { HZ, create, script, tick, grip, primary, lift, retry, teach, flame, version } from './sim.js';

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
console.log('The Fox Ate the Moon', version, '· total (steadiness / release / quiet hands)');
console.table(rows);
