import {sample3} from '../../take.js';
import { scoredSet, timingError } from '../timing.js';
import { quality, retime, validate, sameRecording } from '../../take.js';
import { words as W } from './text.js';
import {
  bigSpeed,
  clamp,
  collision,
  cue,
  front,
  half,
  music,
  round,
  sets,
  sources,
  stroke,
} from './score.js';

export { sets };
export const tips = W.tip;
export { bots } from './players.js';
export const meta = { id: 'answer', number: 7, parts: ['landed', 'timing'], controls: 'drag' };
const uint = (n) => Number.isSafeInteger(n) && n >= 0;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const mean = (a, fn) => (a.length ? a.reduce((sum, p) => sum + fn(p), 0) / a.length : 0);
const bad = () => {
  throw new TypeError('Invalid answer recording');
};
const anchor = (i) => 'call' + i;
const beat = (p) => ({ name: anchor(p.i), tick: p.at });
const initial = { name: 'start', tick: 0 };
const modes = ['learn', 'take', 'production', 'trick'];

function check({ mode, set, seed, pace, air }) {
  if (
    !modes.includes(mode) ||
    !uint(seed) ||
    !uint(set?.n) ||
    !set.n ||
    !['kitchen', 'loft', 'square'].includes(set.venue) ||
    !same(set, {...scoredSet({...sets(seed,set.n,set.venue),...(mode==='take' && set.short?{short:true}:{})},set.timed===true?mode:null),...(mode==='take' && set.varied ? {varied:true}:{})}) ||
    !['standard', 'gentler'].includes(pace) ||
    !Array.isArray(air?.knocks) ||
    air.knocks.length !== 4 ||
    !air.knocks.every((k) => Number.isInteger(k) && Math.abs(k) <= 18) ||
    !same(air, sources({ call: air, street: air }, { knocks: air.knocks }))
  )
    bad();
}

function style(history) {
  const hits = history.filter((p) => p.hit);
  const tempo = (p) => clamp(1 + 0.26 * (p.speed - 0.62), 0.82, 1.18);
  const pause = (p) => clamp(p.delay + p.error, 0, 90);
  const result = {};
  for (const [key, fn] of Object.entries({ tempo, pause })) {
    const avg = (a) => round(a.length ? mean(a, fn) : key === 'tempo' ? 1 : 30);
    result[key] = avg(hits);
    for (let i = 0; i < 8; i++) {
      const local = hits.filter((p) => p.id === i);
      result[key + i] = local.length ? avg(local) : result[key];
    }
    if (!hits.length) continue;
    const diff = (p) => Math.abs(fn(p) - result[key]);
    const sample = hits.reduce((x, y) => (diff(x) <= diff(y) ? x : y));
    result[key + 'Tick'] = sample.at;
    result[key + 'Index'] = sample.i;
    result[key + 'Section'] = sample.id;
  }
  return result;
}

export function carried(m) {
  return ['tempo', 'pause'].map((k) => ({
    to: 'towns',
    label: W.links[k],
    value: m[k + m[k + 'Section']] ?? m[k],
    from: m[k + 'Tick'] === undefined ? m.marks.end : { anchor: anchor(m[k + 'Index']), tick: m[k + 'Tick'] },
  }));
}
export const reads = (g) => (g.phase === 'end' ? [] : W.sources);

// Press and hold to draw a single downstroke using the keyboard.
// The player still has to choose the start of the stroke and lift.
export function primary(g, age = 0) {
  if (!g.f) return { x: 0.5, y: 0.5 };
  return { x: g.f.x, y: g.f.y - g.f.depth + g.f.depth * clamp(age / 23, 0, 1.24) };
}

function run(options, copy = false) {
  check(options);
  const { mode, seed, set, pace, air, used = 0 } = options;
  if (!uint(used) || used > 2) bad();
  const learn = mode === 'learn',
    prod = mode === 'production',
    trick = mode === 'trick';
  const score = music(options);
  const { calls, echoes } = score;
  const history = [],
    moves = [];
  const g = {
    mode,
    set,
    air,
    echoes,
    copy,
    phase: learn ? 'learn' : 'play',
    bank: false,
    practice: 0,
    t: 0,
    tickCount: 0,
    i: 0,
    count: calls.length,
    hits: 0,
    misses: 0,
    reminders: used,
    work: 0,
    streak: 0,
    recruited: 0,
    lost: '',
    reason: '',
    feedback: null,
    hand: null,
    f: null,
    next: null,
    waves: [],
    signals: [],
    warning: false,
    crack: false,
    songHits: 0,
  };
  let banked = false,
    reset = false,
    locked = false,
    pending = null,
    serial = 0;
  const done = () => g.phase === 'end';
  const signal = (kind, note = 0) => {
    g.signals = [...g.signals.slice(-6), { kind, note, tick: g.tickCount, serial: ++serial }];
  };
  const scheduled = (i, prev, t) => cue(calls[i], prod && i % 8 === 0 ? null : prev, t);
  const parts = () => {
    const n = prod ? Math.max(8, Math.ceil(g.i / 8) * 8) : g.count;
    return { landed: g.hits / n, timing: history.reduce((s, c) => s + c.accuracy, 0) / n };
  };
  function qualifies(p) {
    if (learn) return g.i === g.count && quality(p)>0;
    if (prod) return !g.lost && g.i > 0 && g.i % 8 === 0 && g.hits === g.i && quality(p) >= 0.55;
    if (trick) return g.hits === g.count && quality(p) >= 0.7;
    return (
      g.hits >= Math.ceil(g.count * 20/32) && new Set(history.filter((v) => v.hit).map((v) => v.id)).size === 8 && quality(p) >= 0.6
    );
  }
  function finish(loss = '') {
    g.phase = 'end';
    g.bank = false;
    g.hand = null;
    g.lost = loss;
    if (prod && !loss && !qualifies(parts())) g.lost = 'scattered';
    if (g.lost) {
      g.work = g.recruited = 0;
      signal('miss');
    } else if (qualifies(parts())) {
      g.crack = mode === 'take';
      signal('answer');
    }
  }
  function offer() {
    const i = g.i;
    g.f = scheduled(i, history.at(-1), g.t);
    g.next = prod && i % 8 === 7 ? null : (calls[i + 1] ?? null);
    if (i % 8 === 0) g.songHits = 0;
    g.warning = false;
    if (prod && g.next) {
      // Forecast two centred strokes. A broad wave accelerates the next
      // phrase. Leave five ticks of error on both strokes. Warn before the move, while a short wave is still possible.
      const fast = { ...g.f, speed: 1.32 };
      const next = scheduled(i + 1, fast, fast.at + 5);
      g.warning = !!collision(
        front(fast, fast.at + 5, true, score, true),
        front(next, next.at - 5, true, score, true)
      );
    }
  }
  offer();

  function feedback(word, x, y, error = null, hit = false) {
    g.feedback = { word, x, y, error, hit, tick: g.tickCount };
  }
  function practice(p) {
    const f = g.f;
    g.practice++;
    if (learn) answers(g.tickCount);
    if (g.practice % 135 === 93 - f.travel) signal('fall');
    const s = sweep(p, f);
    if (s && Math.abs(s.x - f.x) <= half + 1e-8) {
      pending = f;
      signal('sweep');
    }
    if (!p.down && pending) {
      pending = null;
      g.feedback = null;
      if (learn) {
        history.push({ ...f, accuracy: 1, hit: true });
        g.hits++;
        g.i++;
        g.songHits++;
        g.practice = 0;
        if (g.i === g.count) return finish();
        const sections = front(f, g.tickCount, false, score, false);
        g.waves = [{ id: f.id, at: g.tickCount + f.delay, accuracy: 1, sections, big: false }];
        offer();
        return;
      }
      return resume();
    }
    if (s && !pending) feedback('aim', s.x, f.y);
    if (!learn && g.practice >= 150) resume();
  }
  function resume() {
    locked = !!g.hand;
    g.hand = pending = null;
    g.phase = 'play';
    g.practice = g.misses = 0;
    g.feedback = null;
    signal('ready');
  }

  // A down/up pair is sufficient. Interpolate the crossing in both axes.
  // Only moving samples contribute to speed. A stationary grip has no speed.
  function sweep(p, f) {
    const d = g.hand;
    if (locked) {
      if (!p.down) locked = false;
      return null;
    }
    if (!d) {
      if (p.down) g.hand = { x: p.x, y: p.y, x0: p.x, y0: p.y, start: g.tickCount, sent: false };
      return null;
    }
    const y = p.point ? p.y : d.y,
      x = p.point ? p.x : d.x;
    const mark = d.expired || f;
    let result = null;
    if (y < d.y0 && !d.sent) {
      d.y0 = y;
      d.x0 = x;
      d.start = g.tickCount;
    }
    if (y - d.y0 < 0.012 && !d.sent) d.start = g.tickCount;
    if ((!d.sent || d.expired) && d.y < mark.y && y >= mark.y && mark.y - d.y0 >= mark.depth/2 - 1e-8) {
      const u = (mark.y - d.y) / (y - d.y);
      const cross = round(d.x + u * (x - d.x));
      const error = round(g.t - 1 + u - mark.at);
      const speed = round(((mark.y - d.y0) * 60) / Math.max(3, g.tickCount - 1 + u - d.start));
      if (d.expired) {
        feedback('miss', cross, mark.y, error);
        d.expired = null;
      } else result = { x: cross, error, speed };
      d.sent = true;
    }
    d.x = x;
    d.y = y;
    if (!p.down) {
      g.hand = null;
      if (!d.sent) feedback('again', x, y);
    }
    return result;
  }

  function judge(s) {
    const f = g.f,
      error = s?.error ?? null;
    const aim = s && Math.abs(s.x - f.x) > half + 1e-8;
    const hit = !!s && !aim && Math.abs(error) <= f.width;
    const accuracy = hit ? round(clamp((f.limit - timingError(error, set)) / (f.limit - f.centre))) : 0;
    const speed = s?.speed ?? 0,
      big = prod && speed >= bigSpeed;
    const call = { ...f, error, speed, hit, accuracy, tick: g.t, big };
    history.push(call);
    g.i++;
    feedback(
      hit ? (prod ? (big ? 'big' : 'small') : 'clear') : aim ? 'aim' : 'miss',
      s?.x ?? f.x,
      f.y,
      error,
      hit
    );
    if (hit) {
      g.hits++;
      g.songHits++;
      g.misses = 0;
      signal('sweep');
      const sections = front(f, g.t, big, score, prod);
      const clash =
        prod &&
        g.waves
          .map((wave) => collision(wave.sections, sections))
          .filter(Boolean)
          .sort((a, b) => a.tick - b.tick)[0];
      g.waves = [...g.waves, { id: f.id, at: g.t + f.delay, accuracy, sections, big }];
      if (clash) {
        // Both fronts keep moving until the first shared section
        // actually answers. The position and sound explain the loss.
        g.collision = clash;
        g.phase = 'reply';
        return;
      }
    } else {
      signal('miss');
      g.misses++;
      if (!s && g.hand && !g.hand.sent) {
        g.hand.sent = true;
        g.hand.expired = f;
      }
      if (prod) return finish('miss');
    }
    if (g.i === g.count || (prod && g.i % 8 === 0)) {
      g.phase = 'reply';
      return;
    }
    offer();
    if (!copy && mode === 'take' && g.misses === 2 && g.reminders < 2) {
      g.reason = aim ? 'off' : 'missed';
      g.phase = 'reminder';
      g.reminders++;
      g.practice = 0;
      locked = !!g.hand;
      g.hand = null;
      reset = true;
    }
  }

  function answers(now = g.t) {
    if (!g.waves.length) return;
    for (const wave of g.waves) {
      const k = echoes.indexOf(now - wave.at);
      if (k >= 0) signal(wave.accuracy >= 0.55 ? 'reply' : 'scatter', (wave.id + k) % 4);
      if (!prod) continue;
      for (const section of wave.sections) {
        if (section.at !== now) continue;
        // Each successive row of recruits can itself invite more voices.
        const joining = (1 + section.d) * (1 + Math.min(24, g.streak) / 24);
        g.recruited += Math.round(joining * 15);
        g.work = round(g.work + (joining * (0.35 + wave.accuracy * 0.65)) / 5);
        if (!section.d) g.streak++;
      }
    }
    let count=0;
    for(const wave of g.waves){
      for(const section of wave.sections)if(section.end>now){
        g.waves[count++]=wave;break;
      }
    }
    g.waves.length=count;
  }
  function pause() {
    if (g.hand) reset = true;
    g.hand = pending = null;
    locked = false;
  }
  // Archive normalized commands only on the scored clock. A reset bit
  // cancels an interrupted grip without ever synthesizing a release.
  const p={};
  function drive(row) {
    if (done() || moves.length >= 36000) bad();
    if (g.bank) {
      g.bank = false;
      g.phase = 'play';
      offer();
    }
    const [x, y, state] = row;
    if (
      row.length !== 3 ||
      !uint(state) ||
      state > 6 ||
      state === 3 ||
      !uint(x) || x>10000 || !uint(y) || y>10000
    )
      bad();
    if (state & 4) pause();
    reset = false;
    p.x=x/10000;p.y=y/10000;p.down=!!(state&1);p.point=!!(state&3);
    moves.push(row);
    g.tickCount++;
    g.t++;
    answers();
    if (g.phase === 'reply') {
      if (g.collision && g.t >= g.collision.tick) {
        g.clash = g.collision.id;
        return finish('clash');
      }
      if (g.t >= g.f.at && !g.waves.length) {
        if (g.i === g.count) finish();
        else if (quality(parts()) < 0.55) finish('scattered');
        else {
          g.phase = 'bank';
          g.bank = true;
          locked = p.down;
          g.hand = null;
          signal('ready');
        }
      }
      return;
    }
    const f = g.f;
    if (g.t === f.at - f.travel) signal('fall');
    const hit = sweep(p, f);
    if (hit && hit.error < -Math.max(f.width, f.travel + 21)) {
      feedback('early', hit.x, f.y, hit.error);
      signal('miss');
    } else if (hit || g.t > f.at + f.width) judge(hit);
  }
  const rehearsal={};
  function step(p = {}) {
    if (done()) return;
    const point = Number.isFinite(p.x) && Number.isFinite(p.y);
    const down = !!p.down && point;
    if (learn || g.phase === 'reminder') {
      g.tickCount++;
      rehearsal.x=p.x;rehearsal.y=p.y;
      rehearsal.down=down;rehearsal.point=point;
      return practice(rehearsal);
    }
    if (g.bank) {
      if (p.key === 'bank') {
        banked = true;
        return finish();
      }
      if (!down) locked = false;
      if (locked || (!down && p.key !== 'continue')) return;
      // The choice is outside the recording, as is time spent deciding.
      drive(sample3(moves,0,0,0));
      locked = down;
      return;
    }
    if (locked) {
      drive(sample3(moves,0,0,reset?4:0));
      locked = down;
      return;
    }
    const held=point && (down || g.hand);
    drive(sample3(moves,held?Math.round(clamp(p.x)*10000):0,held?Math.round(clamp(p.y)*10000):0,
      (reset?4:0)+(down?1:point&&g.hand?2:0)));
  }
  function record(parts, passed) {
    const anchors = [{ ...initial }, ...history.map(beat)];
    let i = 0;
    const path = [[0, 0, 0, 0, 0]];
    for (const [j, m] of moves.entries()) {
      const tick = j + 1;
      if (anchors[i + 1]?.tick <= tick) i++;
      path.push([i, tick - anchors[i].tick, ...m]);
    }
    return {
      v: 1,
      job: meta.id,
      seed,
      set: { mode, spec: set, pace, air, used },
      hz: 60,
      ticks: g.t,
      anchors,
      path,
      events: history
        .filter((c) => c.error !== null)
        .map((c) => ({ name: 'sweep', anchor: anchor(c.i), dt: c.tick - c.at })),
      parts,
      style: style(history),
      passed,
    };
  }
  function result() {
    const values = parts();
    const passed = done() && qualifies(values);
    const bias = mean(
      history.filter((c) => c.error != null),
      (c) => c.error
    );
    const tip =
      g.lost ||
      (trick && !passed
        ? 'trick'
        : bias > 6
          ? 'earlier'
          : bias < -6
            ? 'later'
            : g.hits < g.i
              ? 'aim'
              : 'follow');
    const save = !copy && done() && (mode === 'take' || (prod && passed && g.i === g.count));
    const seconds = (learn ? g.tickCount : g.t) / 60;
    return {
      mode,
      passed,
      parts: values,
      take: save ? record(values, passed) : null,
      seconds,
      hits: g.hits,
      attempts: g.i,
      meanMs: learn
        ? 0
        : Math.round(
            (mean(
              history.filter((c) => c.hit),
              (c) => Math.abs(c.error)
            ) *
              1000) /
              60
          ),
      work: g.work,
      streak: g.streak,
      banked: !copy && prod && passed ? g.work : 0,
      creditedSeconds: !copy && prod && passed ? seconds : 0,
      tip,
      reminders: g.reminders,
      band: trick && passed ? (quality(values) >= 0.96 ? 3 : quality(values) >= 0.85 ? 2 : 1) : 0,
    };
  }
  function checkpoint() {
    return {
      v: 1,
      ...options,
      moves: moves.slice(),
      banked,
      reminders: g.reminders,
      lesson: learn ? g.i : 0,
      practice: g.practice,
      tickCount: g.tickCount,
      reminder: g.phase === 'reminder',
    };
  }
  function restore(c) {
    if (
      c.v !== 1 ||
      !Array.isArray(c.moves) ||
      c.moves.length > 36000 ||
      !uint(c.reminders) ||
      c.reminders > 2 ||
      !uint(c.tickCount) ||
      c.tickCount < c.moves.length ||
      !uint(c.practice) ||
      !uint(c.lesson) ||
      c.lesson > 2 ||
      typeof c.reminder !== 'boolean' ||
      typeof c.banked !== 'boolean' ||
      (!learn && c.lesson) ||
      (learn && c.moves.length)
    )
      bad();
    if (!learn && (c.tickCount > c.moves.length + 300 || c.practice > 150)) bad();
    if (learn) {
      for (let i = 0; i < c.lesson; i++) history.push({ accuracy: 1 });
      g.i = g.hits = g.songHits = c.lesson;
      if (g.i === g.count) finish();
      else offer();
    } else {
      for (const row of c.moves) {
        if (g.phase === 'reminder') resume();
        drive(row);
      }
      if (g.phase === 'reminder' && !c.reminder) resume();
      if (c.reminder !== (g.phase === 'reminder') || c.reminders < g.reminders) bad();
      if (c.banked) {
        if (!g.bank) bad();
        step({ key: 'bank' });
      }
    }
    g.tickCount = c.tickCount;
    g.practice = c.practice;
    g.reminders = c.reminders;
    g.signals = [];
    pause();
  }
  return {
    api: { step, view: () => g, result, done, pause, checkpoint },
    drive,
    history,
    restore,
    scheduled,
    resume,
  };
}

export function create({
  mode = 'take',
  seed = 12,
  set = sets(seed),
  inherit,
  pace = 'standard',
  used = 0,
  checkpoint,
} = {}) {
  set = scoredSet(set ?? sets(seed, 1), mode);
  if(mode==='take' && (!checkpoint || checkpoint.set?.varied)) set={...set,varied:true};
  const sim = run({ mode, seed, set, pace, used, air: checkpoint?.air ?? sources(inherit) });
  if (checkpoint) sim.restore(checkpoint);
  return sim.api;
}

function source(t) {
  if (
    !validate(t) ||
    t.job !== meta.id ||
    !['take', 'production'].includes(t.set.mode) ||
    t.path[0].length !== 5
  )
    bad();
  const opts = {
    mode: t.set.mode,
    seed: t.seed,
    set: t.set.spec,
    pace: t.set.pace,
    air: t.set.air,
    used: t.set.used,
  };
  const sim = run(opts);
  for (const p of t.path.slice(1)) {
    if (sim.api.view().phase === 'reminder') sim.resume();
    sim.drive(p.slice(2));
  }
  if (!sameRecording(sim.api.result().take, t)) bad();
  return { opts, history: sim.history };
}
export function unpack(t) {
  source(t);
  return { ...t, score: Math.round(100 * quality(t.parts)) };
}
export function replay(t, changed = t.set.spec, { motor, original = false, inherit } = {}) {
  const { opts, history } = source(t);
  const set = original ? opts.set : opts.set.varied?{...changed,...(opts.set.short?{short:true}:{}),varied:true}:changed;
  const air = original || !inherit ? opts.air : sources(inherit, opts.air);
  const { api, drive, scheduled } = run({ ...opts, seed: set.seed, set, air }, true);
  // Map the original phrase to the new seats. Then play the interpolated
  // grip, including its aim error, through the live crossing and wave rules.
  const anchors = [initial];
  let prev = null,
    start = 0;
  for (const c of history) {
    if (opts.mode === 'production' && c.i && c.i % 8 === 0) start = prev.at + c.start - history[c.i - 1].at;
    const q = scheduled(c.i, prev, start);
    anchors.push(beat(q));
    prev = { ...q, speed: c.speed };
    start = q.at + c.tick - c.at;
  }
  // A press is discrete. Keep the continuous source index as an extra
  // channel so interpolation never draws a diagonal to an idle (0, 0).
  const tape = retime({ ...t, path: t.path.map((p, i) => [...p, i]) }, anchors);
  const edges = new Map(
    tape.events.map((e, i) => {
      const a = Number(e.anchor.slice(4)) + 1;
      return [anchors[a].tick + e.dt, t.path[t.anchors[a].tick + t.events[i].dt]];
    })
  );
  const g = api.view();
  const exact = same(t.anchors, anchors) && same(set, opts.set) && same(air, opts.air);
  let owner,
    cursor = 0;
  function tick() {
    if (exact) {
      const sample = tape.path[++cursor].slice(2, 5);
      if (motor && sample[2]) sample[0] = clamp(sample[0] + Math.round(10000 * motor.offset(cursor)), 0, 10000);
      return drive(sample);
    }
    const f = g.f;
    // Later intervals also depend on the speed of the *retimed* hand.
    // Rebase while it is aloft. Never jump within a stroke.
    if (!g.hand && g.phase === 'play') cursor = anchors[f.i + 1].tick + g.t - f.at;
    const p = tape.path[++cursor];
    if (!p || g.bank || g.phase === 'reply') return drive([0, 0, 0]);
    const nearest = t.path[Math.round(p[5])];
    const sample = edges.get(cursor) ?? (p[4] === 1 ? p : nearest);
    const state = sample[4];
    const down = state === 1 || state === 5;
    if (!g.hand) owner = f;
    if (!down && !g.hand) return drive([0, 0, 0]);
    const from = history[owner.i];
    const shift = (v, axis) => Math.round(clamp(v + 10000 * (owner[axis] - from[axis]), 0, 10000));
    const lift = state === 2 || state === 6;
    drive([shift(sample[2] + (motor?.offset(cursor) ?? 0) * 10000, 'x'), shift(sample[3], 'y'), down ? state : lift ? 2 : 0]);
  }
  return {
    view: api.view,
    done: api.done,
    result: api.result,
    step(p = {}) {
      do {
        if (api.done()) return;
        tick();
      } while (p.key === 'skip');
    },
  };
}

// Recreate a full recording from the compact input trace.
export function rebuild(seed,set,rows){
  const {mode,spec,pace,air}=set;
  const sim=run({mode,seed,set:spec,pace,air,used:set.used});
  for(const row of rows){
    if(sim.api.view().phase==='reminder')sim.resume();
    sim.drive(row);
  }
  return sim.api.result().take;
}
