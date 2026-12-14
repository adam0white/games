import { section, showScore } from '../../sets.js';
import {nextRow} from '../../take.js';
import { validate, retime, quality, sameRecording } from '../../take.js';
import { helpers, validHelpers, clamp, round } from './helpers.js';
import { sheet, sets, home, stageAt, light, distance } from './optics.js';
import { words as W } from './text.js';

export { sets };
export { bots } from './players.js';
export const meta = { id: 'lamp', number: 4, controls: 'drag-hold', parts: ['framing', 'sharpness', 'flow'] };

export function carried(m) {
  const from = m.marks.end;
  return [
    { to: 'street', label: W.link.sideRest, value: round(clamp(m.side, -0.5, 0.5)), from },
    { to: 'street', label: W.link.distance, value: round(clamp(m.distance)), from },
    { to: 'street', label: W.link.shake, value: round(clamp(m.shake)), from },
  ];
}
export function reads(g) {
  return g.p.kind === 'bite' && g.t <= g.p.shut ? [W.link.give, W.link.side] : [];
}

const empty = () => ({ framing: 0, sharpness: 0, flow: 0 });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const uint = (n) => Number.isSafeInteger(n) && n >= 0;
const bad = () => {
  throw Error('Invalid lamp recording');
};
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const fixed = (v) => Math.round(10000 * v);
const position = (x, y) => ({ x: x / 10000, y: y / 10000 });

function check({ mode, seed, set, pace, crew }) {
  if (
    !['learn', 'take', 'production', 'trick'].includes(mode) ||
    !uint(seed) ||
    !uint(set?.n) ||
    !set.n ||
    !['kitchen', 'loft', 'square'].includes(set.venue) ||
    !same({...sets(seed,set.n,set.venue),...(mode==='take' && set.arranged ? {arranged:true,...(set.short?{short:true}:{})} : {})},set) ||
    !['standard', 'gentler'].includes(pace) ||
    !validHelpers(crew)
  )
    bad();
}

function exposure() {
  return {
    ticks: 0,
    seen: 0,
    meetings: new Set(),
    front: 0,
    back: 0,
    middle: 0,
    depth: 0,
    side: 0,
    frame: 0,
    edge: 0,
    area: 0,
    length: 0,
    jump: 0,
    corners: 0,
    start: null,
    reach: 0,
    overlap: 0,
    broken: 0,
    arrived: null,
    early: false,
    last: null,
    fine: true,
  };
}

function move(a, old, hand, t) {
  // Measure travel, discontinuities, and hunting between pictures.
  // Very short reversals inside a fingertip are harmless.
  const length = dist(old, hand);
  a.start ??= {...hand};
  a.reach = Math.max(a.reach, dist(a.start, hand));
  if (t === 1) return;
  a.length += length;
  a.jump += Math.max(0, length - 0.026);
  if (!a.last) a.last = {...old};
  if (dist(a.last, hand) < 0.027) return;
  const dir = Math.atan2(hand.y - a.last.y, hand.x - a.last.x);
  if (a.dir !== undefined) a.corners += Math.max(0, -Math.cos(dir - a.dir) - 0.25);
  a.dir = dir;
  a.last.x=hand.x;a.last.y=hand.y;
}

function evaluate(a, p, easy) {
  const n = Math.max(1, a.ticks);
  const overlap = a.overlap >= (easy ? 14 : 5);
  const shown =
    a.reach > 0.064 && a.seen >= n * (easy ? 0.4 : 0.61) && a.front && a.middle && a.back && !overlap;
  const waste = Math.max(0, a.length - 1.03 - (p.set.motion === 'weave' ? 0.38 : 0));
  const shake = clamp(a.jump * 2.6 + waste * 0.92 + Math.max(0, a.corners - 1.65) * 0.085);
  const parts = shown
    ? {
        framing: round(a.frame / n),
        sharpness: round(a.edge / n),
        flow: round(((1 - shake) * a.seen) / n),
      }
    : empty();
  const arrival = clamp((a.arrived ?? p.shut) - p.open, -60, 60);
  const hit = !!shown && quality(parts) >= (easy ? 0.12 : 0.22);
  return {
    parts,
    hit,
    arrival,
    early: a.early,
    shake,
    overlap,
    perfect: a.fine && !a.overlap,
    side: a.side,
    distance: a.depth / n,
    crossings: a.meetings.size,
    work: hit ? round(a.area * (1 - 0.5 * shake)) : 0,
  };
}

function advice(g, rows, parts) {
  if (g.failed || rows.at(-1)?.overlap) return g.light.gap < 0 || rows.at(-1)?.overlap ? 'muddle' : 'safe';
  if (rows.length && rows.every((r) => r.perfect) && quality(parts) > 0.96) return 'perfect';
  const delay = rows.reduce((sum, r) => sum + r.arrival, 0) / (rows.length || 1);
  if (delay > 13) return 'late';
  if (rows.filter((r) => r.early).length > rows.length / 2) return 'early';
  if (rows.some((r) => r.overlap)) return 'muddle';
  if (g.light.size > 0.16 && g.hand.y > g.lead.y) return 'closer';
  return meta.parts.reduce((a, b) => (parts[a] <= parts[b] ? a : b));
}

function run(config, copy = false) {
  const { mode, seed, set, pace, crew } = config;
  const { pictures, anchors } = sheet(config);
  const learn = mode === 'learn',
    easy = learn || pace === 'gentler';
  const prod = mode === 'production',
    trick = mode === 'trick';
  const rows = [],
    events = [];
  const path = [[0, 0, fixed(home.x), fixed(home.y)]];
  const g = {
    crew,
    mode,
    set,
    pace,
    phase: copy ? 'copy' : 'ready',
    copy,
    count: pictures.length,
    t: 0,
    tickCount: 0,
    i: 0,
    intro: 0,
    hand: home,
    wait: false,
    bank: false,
    work: 0,
    streak: 0,
    hits: 0,
    crossings: 0,
    failed: false,
    feedback: null,
    signal: null,
  };
  let a,
    anchor = 0,
    best = 0,
    stake = 0,
    banked = false;
  const done = () => g.phase === 'end';
  function sound(kind) {
    g.signal = { tick: g.tickCount, kind, pitch: Math.min(3, g.streak) };
  }
  function say(word) {
    g.feedback = { tick: g.tickCount, word };
  }
  let projection;
  const finger={},old={};
  const value=(x,old,lo,hi)=>Number.isFinite(x)?round(clamp(x,lo,hi)):old;
  function place() {
    const s=stageAt(g.p,g.t,crew,projection);
    g.scene = s;
    g.lead = s.aim;
    g.light=light(s,g.hand,g.p,projection.light);
    const { delta, size, gap } = g.light;
    const extra = learn ? 1.85 : easy ? 1.38 : 1;
    g.aligned = delta <= 0.033 * extra && size <= 0.084 * extra && gap >= 0;
  }
  function begin(approach) {
    g.t = 0;
    // On the next picture either line starts at the lamp's real
    // position. The player can change plans without a jump.
    projection={light:{}};
    g.p = prod ? { ...pictures[g.i], from: {...g.hand} } : pictures[g.i];
    g.next = pictures[g.i + 1] ?? null;
    g.forecast = g.next ? stageAt(g.next, g.next.open, crew) : null;
    g.bank = g.wait = false;
    a = approach ?? exposure();
    place();
  }
  begin();

  function finish() {
    g.phase = 'end';
    g.wait = g.bank = false;

  }

  function meter() {
    const { p, light: l, hand, t } = g;
    const { delta, size, softness } = l;
    if (
      t >= p.open - 60 &&
      a.arrived === null &&
      g.aligned &&
      dist(hand, l.solo ? g.scene.safeTarget : g.scene.target) < 0.025
    ) {
      a.arrived = t;
      // Reaching the frame at the front of the moving ring is correct.
      // Only call it early if the lamp has actually outrun the guide.
      a.early = t < p.open - 13 && dist(hand, l.solo ? g.scene.safe : g.lead) > 0.025;
      if (a.early) say('early');
      else if (t > p.open + 13) say('late');
    }
    if (t === p.open - 36) sound('lead');
    if (t === p.open) {
      sound('knock');
      if (!g.aligned) say('late');
    }
    if (t < p.open || t > p.shut) return;
    const u = (t - p.open) / (p.shut - p.open);
    a.ticks++;
    a.depth += distance(hand.y);
    a.side = hand.x - 0.5;
    if (l.gap < 0) {
      a.overlap++;
      say('muddle');
      if (prod && a.overlap === 5) sound('miss');
    }
    if (!g.aligned) {
      a.fine = false;
      a.broken++;
      if (a.broken === 25) say(hand.y < g.lead.y ? 'soft' : 'lost');
      return;
    }
    a.broken = 0;
    a.seen++;
    if (u < 0.32) a.front++;
    if (u > 0.68) a.back++;
    if (Math.abs(t - p.beat) <= 20) a.middle++;
    const tolerance = learn ? 1.85 : easy ? 1.35 : 1;
    const frame = clamp(1 - (delta * 30 + 7 * size) / tolerance);
    const edge = clamp(1 - (softness * 760 + 3.5 * size) / tolerance);
    a.frame += frame;
    a.edge += edge;
    if (frame < 0.75 || edge < 0.8) a.fine = false;
    const pair = prod && set.crossing === 'double';
    const meet = pair ? Math.round(p.open + (p.shut - p.open) * (u < 0.5 ? 0.25 : 0.75)) : p.beat;
    if (t === meet) {
      say(l.solo ? 'solo' : p.kind === 'bird' ? 'together' : 'sharp');
      sound(p.kind === 'moon' ? 'note' : 'meet');
    }
    if (!prod) return;
    // A sharp moon earns throughout. Both pictures pay together only
    // during the brief passage over the disc, with the edges still apart.
    const [moon, bird] = l.shadows;
    const crossing = !l.solo && Math.abs(moon.x - bird.x) < moon.r + 0.4 * bird.r;
    if (crossing) a.meetings.add(meet);
    const lit = l.solo || crossing ? l.area : Math.PI * moon.r ** 2;
    a.area += (lit * l.sharp * edge * frame) / 1.68;
    g.work = round(stake + a.area);
  }

  function close() {
    const r = evaluate(a, g.p, easy);
    rows.push(r);
    if (r.hit) {
      g.hits++;
      best = Math.max(best, ++g.streak);
      g.crossings += r.crossings;
      if (prod) {
        stake = g.work = round(stake + r.work);

      }
    } else g.streak = 0;
    if (a.arrived !== null) events.push({ name: 'arrive', anchor: 'open' + g.i, dt: r.arrival });
    if (r.hit) events.push({ name: r.crossings ? 'cross' : 'show', anchor: 'meet' + g.i, dt: 0 });
    say(
      r.overlap
        ? 'muddle'
        : r.arrival > 13
          ? 'late'
          : !r.hit
            ? 'lost'
            : r.early
              ? 'early'
              : r.crossings
                ? 'together'
                : 'sharp'
    );
    sound(!r.hit ? 'miss' : r.crossings ? 'echo' : 'note');
    if (prod || mode==='take') section(g, r.hit, r.parts, r.overlap ? 'overlap' : 'miss');
    if (prod) {
      g.work = stake;
      g.bank = (g.i + 1) % 3 === 0;
    }
    // The rest is already the approach to the next shot. Keep counting
    // sudden moves and reversals even before the next ring starts.
    a = exposure();
  }

  function drive(hand) {
    const prev = path.at(-1);
    old.x=prev[2]/10000;old.y=prev[3]/10000;
    g.hand = hand;
    g.tickCount++;
    g.t++;
    if (anchors[anchor + 1]?.tick === g.tickCount) anchor++;
    {
      const point=nextRow(path,4);
      point[0]=anchor;
      point[1]=g.tickCount - anchors[anchor].tick;
      point[2]=fixed(hand.x);
      point[3]=fixed(hand.y);
      path.push(point);
    }
    place();
    move(a, old, hand, g.tickCount);
    if (g.t <= g.p.shut) {
      meter();
      if (done()) return;
      if (g.t === g.p.shut) close();
    }
    if (g.t === g.p.span) {
      if (!g.next) return finish();
      g.i++;
      begin(a);
    }
  }

  function step(input = {}) {
    if (done()) return;
    g.intro = Math.min(180, g.intro + 1);
    if (g.bank && input.key === 'bank') {
      banked = true;
      return finish();
    }
    if (!input.down && (g.phase === 'ready' || learn)) return;
    if(input.down){
      finger.x=value(input.x,g.hand.x,.08,.92);
      finger.y=value(input.y,g.hand.y,.565,.893);
    }
    const hand=input.down?finger:g.hand;
    g.phase = 'hold';
    const { p, t } = g;
    // Stop the first example of each move. Preview the actual projection
    // while waiting, without adding samples or points to the recording.
    const lessonMark = learn && (p.open===t+1 || p.beat===t+1 || p.shut===t+1);
    if (lessonMark || (!prod && !learn && !t && (!g.i || p.kind !== pictures[g.i - 1].kind))) {
      if (!input.down || (lessonMark && dist(hand, g.lead) > 0.065)) {
        g.wait = true;
        g.hand = hand;
        place();
        return;
      }
    }
    g.wait = false;
    drive(hand);
  }

  function result() {
    const parts = empty();
    const attempts = rows.length + Number(g.failed && rows.length <= g.i);
    const n = prod ? Math.max(1, attempts) : pictures.length;
    const mean = (f) => round(rows.reduce((sum, row) => sum + f(row), 0) / n);
    for (const name of meta.parts) parts[name] = Math.round(100 * mean((row) => row.parts[name])) / 100;
    const q = quality(parts);
    const band =
      trick && done() && rows[0]?.hit && !rows[0].overlap && q >= 0.8
        ? q >= 0.96 && rows[0].perfect
          ? 3
          : q >= 0.9
            ? 2
            : 1
        : 0;
    const passed =
      done() &&
      !g.failed &&
      (learn
        ? g.hits === pictures.length
        : trick
          ? band > 0
          : prod
            ? stake > 0 && g.hits >= .6 * n
            : g.hits >= 0.7 * n &&
              q >= 0.55 &&
              ['moon', 'bird', 'bite'].every(
                (kind) =>
                  rows.filter((r, i) => pictures[i].kind === kind && r.hit).length >=
                  0.5 * pictures.filter((p) => p.kind === kind).length
              ));
    const style = {
      distance: mean((r) => r.distance),
      arrival: mean((r) => r.arrival / 60),
      side: mean((r) => r.side),
      shake: mean((r) => r.shake),
    };
    const take =
      done() && !copy && mode === 'take'
        ? {
            v: 1,
            job: 'lamp',
            seed,
            set: { mode, spec: set, pace, crew },
            hz: 60,
            ticks: g.tickCount,
            anchors,
            path,
            events,
            parts,
            style,
            passed,
          }
        : null;
    return {
      mode,
      passed,
      parts,
      take,
      hits: g.hits,
      attempts,
      ...showScore(g, meta.parts),
      work: g.work,
      banked: done() && g.hits >= .6 * n ? stake : 0,
      seconds: g.tickCount / 60,
      creditedSeconds: prod && done() ? Math.max(0, g.tickCount - rows.reduce((sum,r,i) => sum + (r.hit ? 0 : pictures[i].span),0)) / 60 : 0,
      streak: best,
      crossings: g.crossings,
      band,
      tip: advice(g, rows, parts),
    };
  }
  return {
    view: () => g,
    done,
    result,
    step,
    pause() {
      if (!done()) g.phase = 'ready';
    },
    checkpoint: () => ({
      v: 1,
      ...config,
      intro: g.intro,
      moves: path.slice(1).map((p) => p[2] * 10000 + p[3]),
      banked,
    }),
  };
}

export function create({
  mode = 'take',
  set,
  seed = set?.seed ?? 12,
  inherit,
  pace = 'standard',
  checkpoint,
} = {}) {
  const config = {
    mode,
    seed,
    set: mode==='take' && (!checkpoint || checkpoint.set?.arranged) ? {...(set ?? sets(seed)),arranged:true,...(!checkpoint || checkpoint.set?.short?{short:true}:{})} : set ?? sets(seed),
    pace,
    crew: checkpoint ? checkpoint.crew : helpers(inherit),
  };
  check(config);
  const sim = run(config);
  if (checkpoint) {
    const { moves, v, banked, intro } = checkpoint;
    if (
      v !== 1 ||
      !Array.isArray(moves) ||
      moves.length > 36000 ||
      !uint(intro) ||
      intro > 180 ||
      typeof banked !== 'boolean'
    )
      bad();
    for (const m of moves) {
      if (!uint(m) || sim.done()) bad();
      sim.step({ ...position(Math.floor(m / 10000), m % 10000), down: true });
    }
    if (banked) sim.step({ key: 'bank' });
    sim.view().intro = intro;
    if (!same(sim.checkpoint(), checkpoint)) bad();
    sim.pause();
  }
  return sim;
}

export function unpack(take) {
  if (!validate(take) || take.job !== meta.id || take.set.mode !== 'take') bad();
  const { spec: set, pace, crew } = take.set;
  const config = { seed: take.seed, mode: 'take', set, pace, crew };
  check(config);
  const sim = run(config);
  for (const [, , x, y] of take.path.slice(1)) sim.step({ ...position(x, y), down: true });
  if (!sameRecording(sim.result().take, take)) bad();
  return take;
}

export function replay(take, changed, { motor, inherit } = {}) {
  unpack(take);
  const { spec, pace } = take.set;
  const set = spec.arranged ? {...(changed ?? spec),arranged:true,...(spec.short?{short:true}:{})} : changed ?? spec,
    seed = set.seed;
  const crew = inherit ? helpers(inherit) : take.set.crew;
  const config = { mode: 'take', set, seed, pace, crew };
  check(config);
  const old = sheet({ ...config, set: spec, crew: take.set.crew });
  const next = sheet(config);
  const tape = retime(take, next.anchors);
  const sim = run(config, true);
  const g = sim.view();
  function tick() {
    const [, , x, y] = tape.path[g.tickCount + 1];
    const original = old.pictures[g.i];
    const a = tape.path[g.tickCount + 1][0];
    const b = Math.min(a + 1, next.anchors.length - 1);
    const u =
      (g.tickCount + 1 - next.anchors[a].tick) / Math.max(1, next.anchors[b].tick - next.anchors[a].tick);
    const t = old.anchors[a].tick - original.start + u * (old.anchors[b].tick - old.anchors[a].tick);
    const before = stageAt(original, t, take.set.crew).aim;
    const after = stageAt(g.p, g.t + 1, crew).aim;
    sim.step({ x: x / 10000 + (motor?.offset(g.tickCount) ?? 0) + after.x - before.x, y: y / 10000 + after.y - before.y, down: true });
    if (!sim.done()) g.phase = 'copy';
  }
  return {
    view: sim.view,
    done: sim.done,
    result: sim.result,
    step(input = {}) {
      const until = input.key === 'skip' ? tape.ticks : g.tickCount + 1;
      while (!sim.done() && g.tickCount < until) tick();
    },
  };
}

// Recreate a full recording from the compact input trace.
export function rebuild(seed,set,rows,inherit){
  const {mode,spec,pace}=set;
  const sim=run({seed,mode,set:spec,pace,crew:helpers(inherit)});
  for(const [x,y] of rows)sim.step({...position(x,y),down:true});
  return sim.result().take;
}
export { helpers };
