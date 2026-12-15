import { section, showScore } from '../../sets.js';
import {nextRow} from '../../take.js';
import { scoredSet, timingError } from '../timing.js';
import { quality, retime, validate, sameRecording } from '../../take.js';
import { words as W } from './text.js';
import {
  bonus,
  clamp,
  conditions,
  distances,
  even,
  move,
  round,
  route,
  primary,
  runButton,
  sets,
  target,
  travel,
} from './street.js';

export { sets };
export { bots } from './players.js';
export const meta = { id: 'street', number: 6, parts: ['unbroken', 'single', 'pace'], controls: 'drag-hold' };
export function carried(m) {
  const from = (k) =>
    m[k + 'Tick'] === undefined ? m.marks.end : { anchor: 'gap' + m[k + 'Gap'], tick: m[k + 'Tick'] };
  return ['answer', 'towns'].flatMap(to => [
    { to, label: W.links.arrival, value: clamp(m.arrival, -36, 36), from: from('arrival') },
    { to, label: W.links.corner, value: clamp(m.corner, -36, 36), from: from('corner') },
    { to, label: W.links.spread, value: clamp(m.spread, 0, 36), from: from('spread') },
  ]);
}
export function reads(g) {
  const { delay, ...always } = W.source;
  const names = [...W.lampLinks, ...Object.values(always)];
  if (g.air.delay || g.air.hasCall) names.push(delay);
  return names;
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const uint = (n) => Number.isSafeInteger(n) && n >= 0;
const bad = () => {
  throw new TypeError('Invalid street recording');
};
const mean = (rows, fn) => (rows.length ? rows.reduce((s, r) => s + fn(r), 0) / rows.length : 0);
const empty = () => ({ unbroken: 0, single: 0, pace: 0 });
const afterglow = 6;

const inReach = (p, q) => Math.abs(p.x - q.x) <= 0.103 && Math.abs(p.y - q.y) <= 0.126;
export { primary } from './street.js';

function check({ mode, seed, set, pace, air, lamps }) {
  if (
    !['learn', 'trick', 'production', 'take'].includes(mode) ||
    !uint(seed) ||
    !['standard', 'gentler'].includes(pace) ||
    !uint(set?.n) ||
    !set.n ||
    !['loft', 'kitchen', 'square'].includes(set.venue) ||
    !same(set, {...scoredSet({...sets(seed,set.n,set.venue),...(mode==='take' && set.short?{short:true}:{})},set.timed===true?mode:null),
      ...((mode==='take'||mode==='production') && set.varied ? {varied:true}:{}),
      ...(mode==='take' && set.coverage ? {coverage:true}:{})}) ||
    !Array.isArray(lamps) ||
    lamps.length !== 4 ||
    lamps[0] !== 100 ||
    lamps[3] !== 900 ||
    !lamps.every(uint) ||
    distances(lamps).some((d) => d < 0.6 || d > 1.403) ||
    (mode !== 'production' && !same(lamps, even)) ||
    !air ||
    typeof air.hasCall !== 'boolean' ||
    ![air.side, air.distance, air.shake, air.swing, air.reach, air.wobble, air.hz, air.delay].every(
      Number.isFinite
    ) ||
    Math.abs(air.side) > 0.5 ||
    air.distance < 0 ||
    air.distance > 1 ||
    air.shake < 0 ||
    air.shake > 1 ||
    air.swing < 0.6 ||
    air.swing > 1.55 ||
    air.wobble < 0 ||
    air.wobble > 1 ||
    air.hz < 0.08 ||
    air.hz > 1.4 ||
    !Number.isInteger(air.reach) ||
    Math.abs(air.reach) > 65 ||
    !Number.isInteger(air.delay) ||
    air.delay < -12 ||
    air.delay > 18
  )
    bad();
}

function style(history) {
  const shown = history.filter((h) => h.shown);
  const arrival = mean(shown, (h) => h.arrival);
  // The host's generic summary supplies only an end mark for Street.
  // Keep a real seam near each mean, so the inspector shows the hand.
  const corners = shown.filter((h) => h.turn);
  const corner = mean(corners, (h) => h.arrival);
  const spread = mean(shown, (h) => Math.abs(h.arrival - arrival));
  const representative = (rows, key, distance) => {
    if (!rows.length) return {};
    const r = rows.reduce((a, b) => (distance(a) <= distance(b) ? a : b));
    return { [key + 'Gap']: r.gap, [key + 'Tick']: r.tick };
  };
  return {
    timing: round(arrival / 60),
    overlap: round(mean(shown, (h) => h.duration) / 120),
    turning: round(corner / 60),
    spacing: round(mean(shown, (h) => Math.abs(h.d - 1))),
    arrival: round(arrival),
    corner: round(corner),
    spread: round(spread),
    ...representative(shown, 'arrival', (h) => Math.abs(h.arrival - arrival)),
    ...representative(corners, 'corner', (h) => Math.abs(h.arrival - corner)),
    ...representative(shown, 'spread', (h) => Math.abs(Math.abs(h.arrival - arrival) - spread)),
    hold: round(mean(shown, (h) => h.duration)),
  };
}

// The new keeper needs "rise" ticks to swing the lamp up. The far
// wall stops the old beam and the near wall masks the new one. Fading
// paper bridges up to 100 ms in the dark, never two distinct shadows.
function beams(g) {
  const { f, t, down, up } = g;
  const lit = Math.max(f.seam - f.margin, (down ?? Infinity) + f.rise);
  const out = Math.min(f.seam + f.margin, up ?? Infinity);
  const old = t < out,
    next = t >= lit;
  const fade = !next && t < out + afterglow;
  g.old = old ? 1 : fade ? 1 - (t - out) / (afterglow + 1) : 0;
  g.light = next ? 1 : down === null ? 0 : 0.75 * clamp((t - down + 1) / f.rise);
  g.shadows = +(old || fade) + 2 * Number(next);
  if (g.shadows === 0) g.dark++;
  if (g.shadows === 3) g.double++;
  // If the old hand lets go off the mark, the runner checks her
  // stride until the later of the two events, then catches up.
  const brake = Math.abs(Math.max(0, t - f.seam) - Math.max(0, t - (up ?? Infinity)));
  const catchUp = clamp((t - Math.max(f.seam, up ?? Infinity)) / 50);
  g.lag = 0.55 * Math.min(44, brake) * (1 - catchUp);
  g.progress = travel(f, t - g.lag);
  g.step = (f.at + f.d * g.progress) * (5.6 - g.air.swing * 1.45);
}
function grade(g) {
  const { f, down, up, dark, double } = g;
  const shown =
    down !== null &&
    up !== null &&
    up - down >= 6 &&
    Math.abs(up - f.seam) <= 65 &&
    Math.abs(down - f.press) <= 65 &&
    down + f.rise < f.span;
  const dt = shown ? up - f.seam : 0;
  const parts = shown
    ? {
        unbroken: clamp(1 - dark / 40),
        single: clamp(1 - double / 34),
        pace: clamp(1 - timingError(dt, g.set) / 36),
      }
    : empty();
  const hit = shown && dark === 0 && double <= 12 && Math.abs(dt) <= (g.mode === 'learn' ? 45 : 32);
  function correction() {
    if (down === null) return 'start';
    if (dark || !shown) {
      if (!dark && up === null) return 'long';
      return up !== null && up < f.seam ? 'short' : 'earlier';
    }
    if (double) return dt > 0 ? 'long' : 'later';
    if (dt > 3) return 'earlier';
    return dt < -3 ? 'later' : 'pace';
  }
  return {
    gap: f.i + 1,
    tick: f.start + f.seam,
    kind: f.kind,
    shown,
    hit,
    parts,
    tip: correction(),
    dark,
    double,
    dt,
    turn: f.turn,
    d: f.d,
    duration: shown ? up - down : 0,
    arrival: shown ? Math.max(-f.margin, down - f.press) : 0,
  };
}
function advice(rows, lost) {
  if (!rows.length) return 'start';
  if (lost) return rows.at(-1).tip;
  const misses = rows.filter((r) => !r.hit);
  const count = {};
  for (const h of misses.length ? misses : rows) count[h.tip] = (count[h.tip] || 0) + 1;
  return Object.keys(count).sort((a, b) => count[b] - count[a])[0];
}

function run(options, copy = false, count) {
  check(options);
  const { mode, seed, set, pace, air } = options;
  const learn = mode === 'learn',
    prod = mode === 'production',
    trick = mode === 'trick';
  const events = [],
    moves = [],
    history = [];
  const path = [[0, 0, 0, 1, 0]];
  let course,
    held = false,
    anchor = 0,
    banked = false,
    selected = 1,
    drag = null;
  const g = {
    mode,
    seed,
    set,
    pace,
    air,
    copy,
    phase: copy ? 'copy' : prod ? 'place' : 'ready',
    i: 0,
    tickCount: 0,
    hits: 0,
    streak: 0,
    work: 0,
    bank: false,
    lost: false,
    intro: 0,
    feedback: null,
    retry: null,
    wait: null,
    blocked: false,
    resetHand: false,
    answer: false,
    signal: null,
    selected,
    lamps: options.lamps.slice(),
  };
  function cue(kind) {
    g.signal = { kind, tick: g.tickCount };
  }
  function say(word, x = g.target.x, y = g.target.y) {
    g.feedback = { word, x, y, tick: g.tickCount };
  }
  function layout() {
    const gaps = distances(g.lamps);
    g.longest = Math.max(...gaps);
    g.pays = gaps.map(bonus);
    g.maxPay = Math.max(...g.pays);
  }
  function begin() {
    const f = course.legs[g.i];
    Object.assign(g, {
      f,
      t: 0,
      prev: course.legs[g.i - 1] ?? null,
      next: course.legs[g.i + 1] ?? null,
      target: target(f, 0),
      down: null,
      up: null,
      grip: false,
      wait: null,
      dark: 0,
      double: 0,
      offset: 0,
    });
    beams(g);
  }
  function build() {
    layout();
    course = route({ ...options, lamps: g.lamps }, count);
    g.count = course.legs.length;
    begin();
  }
  build();

  function takePassed() {
    return (
      g.hits >= 0.65 * g.count &&
      history.at(-1)?.shown &&
      // The opening lamp starts the clock. A player must also show a
      // short crossing in the moving sequence, as on the other terrain.
      ['near', 'long', 'corner', 'crossing'].every((kind) =>
        history.some((r,i) => (i>0 || !set.varied) && r.kind===kind && r.hit)) &&
      quality(ratings()) >= 0.55
    );
  }
  function finish() {
    g.phase = 'end';
    g.tip = prod && !g.lost && g.longest < 1.01 ? 'risk' : advice(history, g.lost);
    g.grip = g.bank = false;

    if (mode === 'take' && takePassed()) {
      g.answer = true;
      cue('answer');
    }
  }
  function arrive() {
    const row = grade(g);
    if (learn && !row.hit) {
      // Only the missed crossing rewinds. Time spent on a cue is free.
      const blocked = held;
      moves.length = g.tickCount = g.f.start;
      g.phase = 'ready';
      g.retry = row.tip;
      g.blocked = blocked;
      held = false;
      say(row.dark ? 'missed' : row.double ? 'double' : row.dt < 0 ? 'early' : 'late');
      cue('miss');
      begin();
      return;
    }
    history.push(row);
    if (row.hit) {
      g.hits++;
      g.streak++;
    } else g.streak = 0;
    if (prod || mode==='take') section(g, row.hit, row.parts, row.double > 12 ? 'double' : 'miss');
    if (prod) {
      if (!row.hit && !copy) cue('miss');
      if (row.hit) g.work = round(g.work + g.f.pay * quality(row.parts) * (1 + 0.04 * (g.streak - 1)));
    }
    if (g.i === g.count - 1) return finish();
    g.bank = prod && !copy && g.f.square;
    if (g.bank) cue('square');
    g.i++;
    begin();
  }

  // One resolved command per tick. Positive means a press with its
  // signed horizontal offset from the lamp in thousandths, -1 a lift.
  function drive(m) {
    const f = g.f;
    const handX = g.target.x;
    g.wait = null;
    g.t++;
    g.tickCount++;
    moves.push(m);
    g.target = target(f,g.t,g.target);
    if (m > 0) {
      if (g.down !== null || Math.abs(m - 200) > 103) bad();
      g.down = g.t;
      g.grip = true;
      g.offset = (m - 200) / 1000;
      g.touchX = handX + g.offset;
      if (!learn) events.push({ name: 'raise', anchor: f.name, dt: g.t - f.seam });
      const error = g.t - f.press;
      say(error < -5 ? 'early' : error > 5 ? 'late' : 'together', g.touchX);
      cue('raise');
    } else if (m === -1) {
      if (!g.grip) bad();
      g.up = g.t;
      g.grip = false;
      if (!learn) events.push({ name: 'release', anchor: f.name, dt: g.t - f.seam });
      const error = g.t - f.seam;
      say(error < -5 ? 'early' : error > 5 ? 'late' : 'together', g.touchX);
      cue('release');
    } else if (m !== 0) bad();
    beams(g);
    if (!m && g.t === f.press - 36) cue('lead');
    if (!m && g.t === f.seam) cue('star');
    if (g.dark === 1 && g.shadows === 0) {
      cue('miss');
      say('missed');
    }
    if (g.double === 3 && g.shadows === 3) {
      cue('double');
      say('double');
    }
    if (g.t === f.seam + 68 && !g.dark && !g.double && g.up !== null) {
      say('clean');
      cue('clean');
    }
    if (!copy && (prod || mode === 'take')) {
      if (course.anchors[anchor + 1]?.tick === g.tickCount) anchor++;
      {
        const point=nextRow(path,5);
        point[0]=anchor;
        point[1]=g.tickCount - course.anchors[anchor].tick;
        point[2]=m;
        point[3]=g.shadows;
        point[4]=Math.round(10000 * g.progress);
        path.push(point);
      }
    }
    if (g.t === f.span) arrive();
  }
  function place(p, press) {
    if (p.key === 'ArrowUp' || p.key === 'ArrowDown') g.selected = selected = 3 - selected;
    if (p.key === 'ArrowRight' || p.key === 'ArrowLeft') {
      g.lamps = move(g.lamps, selected, g.lamps[selected] / 1000 + (p.key === 'ArrowRight' ? 0.02 : -0.02));
      layout();
    }
    function run() {
      build();
      // Run ends placement. A new press on the lit lamp starts the clock.
      g.phase = 'ready';
      g.blocked = !!p.down;
      cue('run');
    }
    if (press) {
      const i = Math.abs(p.x - g.lamps[1] / 1000) < Math.abs(p.x - g.lamps[2] / 1000) ? 1 : 2;
      const distance = Math.abs(p.x - g.lamps[i] / 1000);
      const button = inReach(p, runButton);
      if (button && (distance > .08 || Math.abs(p.x-runButton.x) < distance)) return run();
      if (distance <= 0.08) {
        g.selected = selected = i;
        drag = { from: g.lamps, x: p.x, button };
        cue('raise');
      }
    }
    // A moved lamp can lie over Run. Reserve horizontal motion for
    // the lamp and a stationary tap for Run in that overlap.
    if (drag?.button) {
      if (Math.abs(p.x-drag.x) > .012) drag.button=false;
      else {
        if (!p.down) { drag=null; run(); }
        return;
      }
    }
    if (drag && Number.isFinite(p.x)) {
      g.lamps = move(drag.from, selected, drag.from[selected] / 1000 + p.x - drag.x);
      layout();
    }
    if (drag && !p.down) {
      drag = null;
      cue('release');
    }
  }
  const point={};
  function step(p = {}) {
    if (g.phase === 'end') return;
    g.intro = Math.min(180, g.intro + 1);
    if (g.bank && p.key === 'bank') {
      banked = true;
      return finish();
    }
    const down = !!p.down,
      press = down && !held;
    held = down;
    point.key=p.key;point.down=down;
    point.x=Number.isFinite(p.x)?p.x:.5;
    point.y=Number.isFinite(p.y)?p.y:.5;
    g.resetHand = down && g.down === null && !press;
    if (g.phase === 'place') return place(p, press);
    if (g.blocked) {
      if (!down) g.blocked = false;
      return;
    }
    if (g.phase === 'ready') {
      if (!press) return;
      g.phase = 'hold';
      g.bank = false;
      g.retry = g.feedback = null;
      cue('run');
      return;
    }
    g.bank = false;
    const t = g.t + 1;
    const raise = press && g.down === null;
    const release = g.grip && !down;
    if (learn && g.i < 4) {
      if (!raise && g.down === null && t === g.f.press) {
        g.wait = 'press';
        g.resetHand = down;
        return;
      }
      if (!release && g.grip && t === g.f.seam) {
        g.wait = 'lift';
        return;
      }
    }
    // A press anywhere raises the lit lamp. Preserve small offsets on old recordings.
    const offset = raise && inReach(point, g.target) ? Math.round(1000 * (point.x - g.target.x)) : 0;
    const m = raise ? 200 + offset : release ? -1 : 0;
    drive(m);
  }
  function pause() {
    held = g.blocked = g.resetHand = false;
    if (drag) {
      g.lamps = drag.from;
      drag = null;
      layout();
    }
    if (g.phase === 'hold' && !g.bank) g.phase = 'ready';
  }
  function ratings() {
    const parts = empty();
    // Practice needs the same coverage as a pass before we grade control.
    // A late lift can still earn a grade even when it misses the crossing.
    if(mode==='take' && set.coverage && history.filter(r=>r.shown).length < .65*g.count) return parts;
    for (const key of meta.parts) parts[key] = round(mean(history, (h) => h.parts[key]));
    return parts;
  }
  function result() {
    const finished = g.phase === 'end';
    const parts = ratings();
    const q = quality(parts);
    const passed =
      finished &&
      (learn
        ? g.hits === g.count
        : trick
          ? g.hits === 1 && history[0].double === 0 && q >= 0.7
          : prod
            ? g.work > 0 && g.hits >= history.length * .6
            : takePassed());
    const take =
      finished && !copy && (mode === 'take' || (prod && passed && !banked))
        ? {
            v: 1,
            job: 'street',
            seed,
            set: { mode, spec: set, pace, air, lamps: g.lamps.slice() },
            hz: 60,
            ticks: g.tickCount,
            anchors: course.anchors,
            path,
            events,
            parts,
            style: style(history),
            passed,
          }
        : null;
    return {
      mode,
      passed,
      parts,
      take,
      hits: g.hits,
      attempts: history.length,
      ...showScore(g, meta.parts, 10000),
      seconds: g.tickCount / 60,
      creditedSeconds: prod ? history.reduce((sum,r,i) => sum + (r.hit ? course.legs[i].span : 0), 0) / 60 : 0,
      work: g.work,
      banked: prod && finished ? g.work : 0,
      streak: g.streak,
      band: trick && passed ? (q >= 0.96 ? 3 : q >= 0.85 ? 2 : 1) : 0,
      tip: g.tip ?? advice(history, g.lost),
    };
  }
  function checkpoint() {
    return {
      v: 1,
      ...options,
      lamps: (drag?.from ?? g.lamps).slice(),
      moves: moves.slice(),
      placed: g.phase !== 'place',
      banked,
      intro: g.intro,
    };
  }
  function restore(c) {
    if (
      c.v !== 1 ||
      !Array.isArray(c.moves) ||
      c.moves.length > course.ticks ||
      !uint(c.intro) ||
      c.intro > 180 ||
      typeof c.placed !== 'boolean' ||
      typeof c.banked !== 'boolean' ||
      (!c.placed && (!prod || c.moves.length))
    )
      bad();
    if (c.placed) g.phase = 'hold';
    for (const m of c.moves) {
      if (!Number.isInteger(m) || g.phase === 'end') bad();
      g.bank = false;
      drive(m);
    }
    if (c.banked) {
      if (!g.bank) bad();
      step({ key: 'bank' });
    }
    g.intro = c.intro;
    pause();
  }
  return {
    api: { step, releasePress(){ held=false; }, aim: () => primary(g), view: () => g, done: () => g.phase === 'end', result, pause, checkpoint },
    drive,
    restore,
    course,
  };
}

export function create({
  mode = 'take',
  seed = 12,
  set = sets(seed),
  inherit,
  pace = 'standard',
  checkpoint,
} = {}) {
  set = scoredSet(set ?? sets(seed, 1), mode);
  if((mode==='take'||mode==='production') && (!checkpoint || checkpoint.set?.varied)) set={...set,varied:true};
  // Unmarked attempts keep their recorded scores, including failed ones.
  if(mode==='take' && (!checkpoint || checkpoint.set?.coverage)) set={...set,coverage:true};
  const sim = run({
    mode,
    seed,
    set,
    pace,
    air: checkpoint?.air ?? conditions(inherit),
    lamps: checkpoint?.lamps ?? even,
  });
  if (checkpoint) sim.restore(checkpoint);
  return sim.api;
}

function source(t) {
  if (!validate(t) || t.job !== 'street' || !['take', 'production'].includes(t.set.mode)) bad();
  const { mode, spec: set, pace, air, lamps } = t.set;
  const opts = { mode, seed: t.seed, set, pace, air, lamps };
  const sim = run(opts);
  if (t.ticks !== sim.course.ticks) bad();
  for (let i = 1; i <= t.ticks; i++) {
    const m = t.path[i][2];
    if (!Number.isInteger(m) || sim.api.done()) bad();
    sim.drive(m);
  }
  if (!sameRecording(sim.api.result().take, t)) bad();
  return opts;
}
export function unpack(t) {
  source(t);
  return { ...t, score: Math.round(100 * quality(t.parts)) };
}
export function replay(t, changed = t.set.spec, { motor, inherit, original = false } = {}) {
  const opts = source(t);
  const set = original ? opts.set : opts.set.varied?{...changed,...(opts.set.short?{short:true}:{}),varied:true,
    ...(opts.set.coverage?{coverage:true}:{})}:changed;
  const air = original || !inherit ? opts.air : conditions(inherit, opts.air);
  const { api, drive, course } = run({ ...opts, seed: set.seed, set, air }, true, t.anchors.length - 2);
  const next = retime(t, course.anchors);
  const commands = new Map();
  for (let i = 0; i < t.events.length; i++) {
    const e = next.events[i];
    const a = next.anchors.findIndex((x) => x.name === e.anchor);
    const f = course.legs[a - 1];
    // A shortened wall can move an action past its boundary. Keep it
    // with its own lamp, preserving the order of a very short tap.
    const tick = clamp(next.anchors[a].tick + e.dt + (motor?.lag ?? 0), f.start + 1, f.start + f.span);
    const m = t.path[t.anchors[a].tick + t.events[i].dt][2];
    if (m < 0 && commands.has(tick)) {
      if (tick === f.start + f.span) {
        commands.set(tick - 1, commands.get(tick));
      } else {
        commands.set(tick + 1, m);
        continue;
      }
    }
    commands.set(tick, m);
  }
  return {
    view: api.view,
    done: api.done,
    result: api.result,
    step(p = {}) {
      do {
        if (api.done()) return;
        drive(commands.get(api.view().tickCount + 1) ?? 0);
      } while (p.key === 'skip');
    },
  };
}

// Recreate a full recording from the compact input trace.
export function rebuild(seed,set,rows){
  const {mode,spec,pace,air}=set;
  const sim=run({mode,seed,set:spec,pace,air,lamps:set.lamps});
  for(const [m] of rows)sim.drive(m);
  return sim.api.result().take;
}
