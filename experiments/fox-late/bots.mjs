import { pointer, timeline } from './clock.js';
import { guide, card } from './guide.js';
import { hand as coldHand } from './hand.mjs';
import { T } from './text.js';
import * as g from './sim.js';
import { pathToFileURL } from 'node:url';

const { Hz, step, input, time, action } = g;
const reaction = Hz / 4;
const copy = structuredClone;
const miss = (i, accuracy) => (i * 37 + 17) % 100 >= accuracy;
function noise(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  };
}

// Wall ticks include time spent watching the first cue, which can stand still.
function operator(s, count) {
  let t = 0;
  const tape = [];
  return {
    s,
    count,
    tape,
    get ticks() {
      return t;
    },
    send(type, x = 0.5, y = 0.5) {
      tape.push([t, type, x, y, count]);
      input(s, type, x, y, count);
    },
    tick(n = 1) {
      for (let i = 0; i < n && s.mode === 'play'; i++) {
        t++;
        step(s);
        s.events.length = 0;
      }
    }
  };
}
export const careful = { accuracy: 95, noise: 1 },
  sloppy = { accuracy: 60, noise: 3.6 };
// The original precision benchmarks still exercise the full scored job.
// Teach with pointer events so replays include every unscored motion too.
function practice({ s, send, tick }) {
  if (!s.lesson) return;
  tick(reaction);
  if (s.lesson === 'sweep') {
    send('down', s.cue.x, s.cue.y - g.sweepLength);
    tick(28);
    send('up', s.cue.x, s.cue.y + 0.03);
  } else if (s.lesson === 'town') {
    tick(40);
    const x = s.offer.side * 0.5 + 0.25;
    send('down', x, 0.78);
    send('up', x, 0.78);
  } else if (s.rehearsing) {
    tick(2 * Hz + reaction);
  } else {
    send('down', s.head.x, s.head.y);
    tick(reaction);
    const { x, y } = g.aim(s);
    send('move', x, y);
    for (let i = 0; i < 6 * Hz && s.knocks !== 3; i++) tick();
    tick(6);
    send('up', x, y);
  }
  if (s.lesson) throw Error('lesson stalled ' + s.lesson);
}
export function taught(start, count = 2) {
  const o = operator(copy(start), count);
  practice(o);
  return o.s;
}
function conduct(o, p) {
  const { s, tick, send } = o,
    rnd = noise(62);
  let last;
  while (s.mode === 'play' && o.ticks < Hz * 145) {
    if (s.lesson) practice(o);
    const q = s.cue;
    if (last === q || q.swept) {
      tick();
      continue;
    }
    last = q;
    const bad = miss(s.calls.length, p.accuracy);
    const err = bad ? 0.88 : p.noise * 0.13;
    const x = q.x + (bad ? 0.21 : p.noise * 0.036) * rnd() + (p.aim || 0);
    const length = g.sweepLength;
    const duration = Math.max(2, Math.round(((Hz * length) / q.stroke) * (1 + err * rnd() * 1.35) * (p.rate || 1)));
    const at = Math.round(Hz * (q.at + err * rnd() + (p.offset || 0)));
    tick(at - s.tick - duration - reaction);
    tick(reaction);
    if (q !== s.cue) continue;
    send('down', x, q.y - length);
    for (let i = 1; i <= duration; i++) {
      tick();
      send(
        i === duration ? 'up' : 'move',
        x + 0.004 * rnd(),
        i === duration ? q.y : q.y - length + (length * i) / duration
      );
    }
  }
}

// The precision benchmark anticipates each meeting. The newcomer below
// only sees labels and pixels and has to wait for a visible change.
function project(o, p) {
  const { s, send, tick } = o,
    rnd = noise(173);
  for (let attempts = 0; s.mode === 'play' && attempts < 25; attempts++) {
    practice(o);
    const i = s.cuts.length;
    const bad = miss(i, p.accuracy);
    const side = p.left ? 0 : bad ? 1 - s.offer.side : s.offer.side;
    const x = 0.25 + 0.5 * side + 0.01 * p.noise * rnd();
    const offset = (p.offset || 0) + 0.13 * p.noise * rnd();
    const at = Math.round((s.offer.at + offset) * Hz);
    tick(at - s.tick - reaction);
    tick(reaction);
    if (s.cuts.length !== i) continue;
    send('down', x, 0.78);
    send('up', x, 0.78);
  }
}

function lead(o, p) {
  const { s, send, tick } = o,
    rnd = noise(1000);
  let n = 0;
  practice(o);
  tick(reaction);
  send('down', s.head.x, s.head.y);
  while (s.mark < s.route.length && o.ticks < Hz * 175) {
    if (s.lesson) {
      practice(o);
      send('down', s.head.x, s.head.y);
    }
    const i = s.mark,
      bad = miss(n++, p.accuracy);
    const to = s.route[Math.min(i + (p.look ?? (bad ? 3 : 1)), s.route.length - 1)];
    const err = bad ? 0.057 : 0.009 * p.noise;
    const x = to.x + err * rnd(),
      y = to.y + err * rnd();

    send('move', x, y);

    for (let k = 0; k < Hz * 4 && i === s.mark; k++) {
      tick();
      if (p.shake || bad) {
        if (k % 8 === 0) send('move', x + (k % 16 === 0 ? 0.017 : -0.017), y);
      }
    }
    if (i === s.mark) {
      send('move', s.route[i].x, s.route[i].y);
      for (let k = 0; k < Hz * 7 && i === s.mark; k++) tick();
    }
    tick(reaction);
  }
  if (s.mark < s.route.length) return;
  // Anticipate from the visible count-in, with a quarter-second motor delay.
  const goal = g.beats(s)[2] + (p.drop ?? 0.115 * p.noise);
  while (s.knockAt === null || time(s) - s.knockAt < goal - reaction / Hz) {
    if (o.ticks > 190 * Hz) throw Error('no knock');
    tick();
  }
  tick(reaction);
  if (s.space) send('free');
  else send('up', s.drag.x, s.drag.y);
}

export function perform(start, p = careful, count = 2) {
  const o = operator(copy(start), count);
  [conduct, project, lead][start.stage - 7](o, p);
  return o;
}
export function play(hand, p = careful, count = 2) {
  let s = g.create(hand),
    duration = 0;
  const starts = [],
    jobs = [];
  for (let i = 0; i < 3; i++) {
    starts.push(copy(s));
    const o = perform(s, p, count);
    jobs.push(o);
    s = copy(o.s);
    if (s.mode === 'play') throw Error('unfinished job ' + s.stage);
    if (s.mode === 'result') action(s, 'next');
    duration += o.ticks;
    while (s.mode === 'promote' || s.mode === 'hatch') {
      step(s);
      duration++;
    }
  }
  return { starts, jobs, duration: duration / Hz, scores: s.scores };
}

function replay(start, source, settle = 25) {
  const s = copy(start);
  let t = 0;
  for (const [at, ...e] of source.tape) {
    for (; t < at; t++) step(s);
    input(s, ...e);
  }
  for (; t < source.ticks + Hz * settle; t++) step(s);
  return s;
}
const result = (s) => s.scores[s.stage - 7] ?? { parts: g.budgets[s.stage].map(() => 0), score: 0, passed: false };
const scores = (a) => a.map((s) => result(s).score);
function shortcuts(start, kind, count = 2) {
  const o = operator(copy(start), count),
    { s, send, tick } = o;
  practice(o);
  if (kind === 'still') {
    send('down', 0.5, 0.85);
    tick(Hz * 160);
  } else if (kind === 'straight') {
    send('down', s.head.x, s.head.y);
    for (let i = 0; i <= 900; i++) {
      send('move', i / 900, 0.62);
      tick(6);
    }
    send('up', 1, 0.62);
  } else if (kind === 'primary') {
    for (let i = 0; i < 160 && s.mode === 'play'; i++) {
      action(s, 'next');
      send('hold');
      const v = guide(s, 1222, 705);
      const x = (v?.tx ?? v?.x ?? 611) / 1222,
        y = (v?.ty ?? v?.y ?? 352) / 705;
      send('down', x, y);
      tick(6);
      send('up', x, y);
      send('free');
      tick(54);
    }
  } else {
    if (kind === 'metro') tick(Math.round(s.cue.at * Hz) - 20); // First stroke perfectly on time.
    for (let i = 0; i < 65 && s.mode === 'play'; i++) {
      const q = s.cue;
      const x = kind === 'metro' ? q.x : 0.38;
      const y = kind === 'metro' ? q.y : 0.82;
      send('down', x, kind === 'metro' ? y - 0.21 : s.stage === 8 ? 0.85 : 0.24);
      tick(20);
      send('up', x, y + 0.001);
      tick(kind === 'metro' ? 169 : 70);
    }
  }
  return s;
}
export { replay, shortcuts, result };

// Probe alternatives every half second on the actual careful run. Count even
// the skippable promotions and the hatch as entirely unavailable.
function agency(start, job) {
  let silence = 0,
    max = 0,
    j = 0;
  const s = copy(start);
  for (let t = 0; t < job.ticks; t++) {
    while (job.tape[j]?.[0] === t) input(s, ...job.tape[j++].slice(1));
    if (t % (Hz / 2) === 0 && s.mode === 'play') {
      const u = copy(s),
        v = copy(s);
      if (s.lesson) {
        if (job.tape[j]?.[0] - t <= Hz * 3) silence = 0;
      } else if (s.stage === 7 && !s.drag && !s.cue.swept) {
        const { x, y } = s.cue;
        input(u, 'down', x, y - 0.21);
        for (let i = 0; i < 20; i++) step(u);
        input(u, 'up', x, y + 0.01);
        if (u.calls.at(-1)?.joined > 0 && u.calls.length > s.calls.length) silence = 0;
      } else if (s.stage === 8) {
        input(u, 'down', 0.25, 0.78);
        input(v, 'down', 0.75, 0.78);
        if (u.live.town !== v.live.town) silence = 0;
      } else if (s.stage === 9) {
        if (s.knockAt !== null) {
          input(u, 'up');
          if (u.mode === 'hatch') silence = 0;
        } else {
          for (const [test, x] of [
            [u, 0.2],
            [v, 0.8]
          ]) {
            input(test, test.drag ? 'move' : 'down', x, 0.5);
            step(test);
          }
          if (u.head.x !== v.head.x) silence = 0;
        }
      }
    }
    step(s);
    s.events.length = 0;
    max = Math.max(max, ++silence);
  }
  return max / Hz;
}

export function newcomer(width, height, career = 'steady', seed, profile = {}) {
  const top = width <= 600 ? 60 : 76;
  const rect = { top, left: 0, width, height: height - top - (width <= 600 ? 94 : 102) };
  const s = profile.retry ?? g.create(career);
  if (profile.retry) action(s, 'retry');
  const jobs = [];
  for (let i = 0; i < 3; i++) {
    const timer = timeline(
      () => step(s),
      () => {
        throw Error('unexpected slow frame');
      }
    );
    let first = Infinity,
      learned = Infinity,
      t = 0;
    const hand = coldHand(
      (type, x, y) => {
        const event = { clientX: x, clientY: y + top, timeStamp: (t * 1000) / Hz };
        input(s, type, ...pointer(event, rect), 2, timer.input(event.timeStamp));
      },
      seed,
      profile
    );
    for (; t < Hz * 240 && s.mode === 'play'; t++) {
      timer.frame((t * 1000) / Hz);
      hand(guide(s, width, rect.height), t);
      if (!s.lesson) learned = Math.min(learned, t / Hz);
      if (s.hits) first = Math.min(first, t / Hz);
      s.events.length = 0;
    }
    jobs.push({
      ...result(s),
      first,
      learned,
      duration: t / Hz,
      hits: s.hits,
      firstRound: s.calls.slice(0, 8).filter((c) => c.hit).length,
      reminders: s.reminders,
      tip: s.mode === 'play' ? null : card(s).tip
    });
    if (profile.onlyFirst) {
      jobs[0].run = s;
      break;
    }
    if (s.mode === 'play') break;
    action(s, 'next');
    if (s.mode === 'promote') action(s, 'next');
  }
  return jobs;
}

function run() {
  const rows = [];
  function test(label, pass, values) {
    rows.push({ test: label, '7 · 8 · 9 or observation': values.join(' / '), result: pass ? 'PASS' : 'FAIL' });
  }
  const a = play('steady'),
    b = play('quick');
  for (const run of [a, b]) {
    const h = run.starts[0].hand;
    const base = run.scores.map((x) => x.score);
    const bad = play(h, sloppy).scores.map((x) => x.score);
    const better = play(h, { ...careful, noise: 0.35 }).scores.map((x) => x.score);
    const same = run.starts.map((s) => result(perform(s, sloppy).s).score);
    test(
      h + ' careful vs sloppy',
      base.every((n, i) => run.scores[i].passed && n >= 1.5 * bad[i] && n >= 1.5 * same[i]),
      base.map((n, i) => n + ' vs ' + bad[i])
    );
    test(
      h + ' less noise',
      better.every(
        (n, i) => n > base[i] && result(perform(run.starts[i], { ...careful, noise: 0.35 }).s).score > base[i]
      ),
      better
    );
    test(h + ' seconds', run.duration >= 240 && run.duration <= 390, [
      ...run.jobs.map((o) => (o.ticks / Hz).toFixed(1)),
      run.duration.toFixed(1) + ' total'
    ]);
    const gaps = run.jobs.map((job, i) => agency(run.starts[i], job));
    test(h + ' longest gap (s)', Math.max(...gaps, g.promotion, g.finale) <= 8, [
      ...gaps.map((x) => x.toFixed(2)),
      g.promotion + ' pullback',
      g.finale + ' hatch'
    ]);
    for (const key of ['still', 'repeat', 'primary', 'special']) {
      const attempts = run.starts.map((s, i) =>
        key !== 'special'
          ? shortcuts(s, key)
          : i === 1
            ? perform(s, { ...careful, left: true }).s
            : shortcuts(s, i === 0 ? 'metro' : 'straight')
      );
      test(
        h + ' ' + (key === 'special' ? 'metronome · left · straight' : key),
        attempts.every((s) => !result(s).passed && result(s).score < 60),
        scores(attempts)
      );
    }
    const f = run.starts[2],
      entry = f.cuts.at(-1).exit;
    const fmt = (ns) => ns.map((v) => v.toFixed(3)).join(' ');
    console.log(
      h,
      'handoffs',
      fmt(g.hands[h].street.fromHandoff),
      'town rates',
      fmt(f.towns.slice(0, 8).map((t) => t.tempo)),
      'drift',
      fmt(g.wobble(h, 0.35)),
      'entry x y speed',
      fmt([entry.x, entry.y, entry.speed])
    );
  }
  let changed = g.create('quick');
  const joined = [];
  for (const job of a.jobs) {
    changed = replay(changed, job, 0);
    // The changed set can still have calls remaining at the end of a
    // shorter tape. Let unattended calls expire, without supplying input.
    for (let i = 0; i < 60 * Hz && changed.mode === 'play' && changed.stage < 9; i++) step(changed);
    joined.push(result(changed).score);
    if (changed.mode === 'play') break;
    if (changed.stage < 9) {
      action(changed, 'next');
      for (let i = 0; i < Hz * g.promotion; i++) step(changed);
    }
  }
  test(
    'Whole Steady run on Quick vs fresh',
    joined.every((n, i) => n <= b.scores[i].score - 15) && changed.stage === 9,
    changed.mode === 'play' ? ['stalled on job ' + changed.stage] : joined.map((v, i) => v + ' vs ' + b.scores[i].score)
  );
  const tape = scores(b.starts.map((s, i) => replay(s, a.jobs[i])));
  test(
    'Steady tape on Quick vs fresh',
    tape.every((n, i) => n <= b.scores[i].score - 15),
    tape.map((v, i) => v + ' vs ' + b.scores[i].score)
  );
  // For coverage in isolation, compare hits outside the precision band
  // with spatial misses at exactly the same lateness.
  const variants = [
    [
      ['calls landed', { offset: 0.55, aim: 0.15 }, { offset: 0.55 }],
      ['timing', { offset: 0.25 }]
    ],
    [
      ['story pieces', { offset: 0.66, left: true }, { offset: 0.66 }],
      ['smooth switches', { offset: 0.25 }]
    ],
    [
      ['shape', { look: 2 }],
      ['moon', { shake: true }],
      ['release', { drop: 0.44 }]
    ]
  ];
  for (const [i, opts] of variants.entries()) {
    const parts = (p) => result(perform(a.starts[i], { accuracy: 100, noise: 0, ...p }).s).parts;
    for (const [j, [label, p, baseline = {}]] of opts.entries()) {
      const ref = parts(baseline),
        got = parts(p);
      test(
        label,
        got.every((x, k) => (k === j ? x < ref[k] : x === ref[k])),
        [ref.join(' '), got.join(' ')]
      );
    }
  }
  const slow = { delay: 600, noise: 10 };
  const jobs = newcomer(1222, 883, 'steady', 5821, slow);
  test(
    '600 ms · 10 px · 1222×883',
    jobs.length === 3 && jobs.every((j) => j.score >= 35 && j.learned < 20 && j.first < 40 && !j.reminders),
    jobs.map((j) => j.score + ' at ' + j.first.toFixed(2) + 's')
  );
  const [first] = newcomer(1222, 883, 'steady', 5821, { ...slow, onlyFirst: true });
  const [second] = newcomer(1222, 883, 'steady', 5821, { ...slow, onlyFirst: true, retry: first.run, tip: first.tip });
  test(
    '600 ms · same hand follows card tip',
    first.tip === T.earlier && first.score === jobs[0].score && second.score > first.score && second.passed,
    [first.score, second.score, first.tip]
  );
  const expert = play('steady', { ...careful, noise: 0.35 }).scores;
  test(
    'expert',
    expert.every((j) => j.passed && j.score >= 90),
    expert.map((j) => j.score)
  );
  for (const [w, h] of [
    [1222, 883],
    [414, 725]
  ]) {
    const jobs = newcomer(w, h);
    test(
      '250 ms · 6 px · ' + w + '×' + h,
      jobs.length === 3 &&
        jobs[0].firstRound >= 6 &&
        jobs.every((j) => j.passed && j.score >= 65 && j.score <= 85 && j.learned < 20 && j.first < 40),
      jobs.map((j) => j.score + ' at ' + j.first.toFixed(2) + 's')
    );
  }
  console.table(rows);
  if (rows.some((r) => r.result === 'FAIL')) process.exitCode = 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) run();
