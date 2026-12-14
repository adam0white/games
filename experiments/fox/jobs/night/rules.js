import { section, showScore } from '../../sets.js';
import {nextRow, sample3} from '../../take.js';
import { scoredSet, timingError } from '../timing.js';
import { follow, trail } from '../../../kit/feel.js';
import { quality, retime, validate, sameRecording } from '../../take.js';
import { words as host } from '../../text.js';
import { words as towns } from '../towns/text.js';
import { words as W } from './text.js';
import {
  clamp,
  round,
  dist,
  mix,
  tau,
  conditions,
  route,
  sets,
  lightAt,
  choice,
  splitButton,
} from './course.js';

export { sets, primary } from './course.js';
export { bots } from './players.js';
export const meta = { id: 'night', number: 9, controls: 'drag-hold', parts: ['shape', 'moon', 'timing'] };
export const reads = (g) => [
  host.links.lean,
  host.links.walk,
  ...(g.tickCount <= 90 ? Object.values(towns.links) : []),
];

// There is no tenth job. The last lift returns as the chick's answer
// in this scene. Use its actual sample, even for an early lift.
const answer = (dt) => clamp(Math.round(dt), -38, 38) || 0;
export function carried(m) {
  return [{ to: 'night', label: W.link, value: answer(m.release), from: m.marks.end }];
}

const bad = () => {
  throw new TypeError('Invalid night recording');
};
const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
const uint = (x) => Number.isSafeInteger(x) && x >= 0;
const empty = () => ({ shape: 0, moon: 0, timing: 0 });
const inside = (p, q, dx = 0.085, dy = 0.081) =>
  Math.abs(p.x - q.x) <= dx + 1e-8 && Math.abs(p.y - q.y) <= dy + 1e-8;
const fixed = (x) => Math.round(clamp(x) * 10000) || 0;
const short = [21, 60, 99];
const mean = (a) => a.reduce((s, v) => s + v, 0) / (a.length || 1);

function check({ seed, mode, set, pace, air, used }) {
  if (
    !uint(seed) ||
    !uint(set?.n) ||
    !set.n ||
    !['kitchen', 'loft', 'square'].includes(set.venue) ||
    !same(set, scoredSet(sets(seed, set.n, set.venue), set.timed === true ? mode : null)) ||
    !['standard', 'gentler'].includes(pace) ||
    !['learn', 'take', 'production', 'trick'].includes(mode) ||
    !air ||
    !same(air, conditions({}, air)) ||
    !Object.values(air).flat().every(Number.isFinite) ||
    !uint(used) ||
    used > 2
  )
    bad();
}

function run(opts, copy = false) {
  check(opts);
  const { seed, mode, set, pace, air } = opts;
  const prod = mode === 'production',
    learn = mode === 'learn',
    trick = mode === 'trick';
  const course = route(opts);
  const { anchors, flashes, legs, centre, points } = course;
  const opening = points[0];
  const moves = [],
    choices = [],
    events = [],
    rows = [],
    releases = [];
  const path = [
    [
      0,
      0,
      fixed(opening.x),
      fixed(opening.y),
      0,
      fixed(opening.x),
      fixed(opening.y),
      10000,
      fixed(opening.x),
      fixed(opening.y),
    ],
  ];
  const width = (pace === 'gentler' ? 4 / 3 : 1) * (trick ? 25 : 38.4);
  const stagger =
    0.38 * air.amplitude + 0.2 * Math.abs(air.bias) + 0.2 * air.overlap + (0.22 * air.spread) / 60;
  const g = {
    mode,
    seed,
    pace,
    set,
    air,
    copy,
    width,
    centre,
    points,
    flashes,
    phase: 'ready',
    tickCount: 0,
    i: 0,
    t: 0,
    turn: 0,
    count: legs.length,
    hits: 0,
    close: 0,
    knocks: 0,
    release: null,
    hatch: false,
    streak: 0,
    work: 0,
    bank: false,
    lost: false,
    split: false,
    worst: 0,
    corrected: null,
    groups: [0, 0, 0, 0],
    head: opening,
    hand: opening,
    light: opening,
    target: opening,
    moon: centre,
    drift: 1,
    held: false,
    down: false,
    strain: 0,
    still: 0,
    speed: air.speed,
    layers: Array.from({ length: 20 }, (_, i) => ({
      ...opening,
      lag: 0.066 + i * 0.044 + (0.07 + i * 0.019) * stagger,
    })),
    feedback: null,
    signal: null,
    reason: null,
    demo: 0,
    reminders: opts.used,
    resume: false,
    blocked: false,
    misses: 0,
    waiting: false,
  };
  let anchor = 0,
    rest = opening,
    held = false,
    banked = false;
  let peak, tracking, moonError, samples, steady, moved, aim, lastMove, grip, countStart, countPose;
  function cue(kind) {
    g.signal = { kind, tick: g.tickCount, i: g.i, n: g.knocks };
  }
  function say(word, dt = null) {
    g.feedback = { word, dt, ...g.hand, tick: g.tickCount };
  }
  function leg() {
    g.f = g.leg = legs[g.i];
    // Start a turn only when the new path changes direction. Finger
    // jitter at the middle of the screen must not reverse the puppet.
    g.faceFrom = g.face ?? (g.leg.to.x >= g.leg.from.x ? -1 : 1);
    const dx = g.leg.to.x - g.leg.from.x;
    g.face = Math.abs(dx) < 0.04 ? g.faceFrom : dx > 0 ? -1 : 1;
    g.onStar = false;
    g.holdFill = 0;
    g.target = g.leg.to;
    g.light = g.leg.from;
    g.next = legs[g.i + 1]?.to ?? null;
    g.t = 0;
    tracking = peak = moonError = samples = steady = lastMove = 0;
    moved = false;
    g.firstPoint = null;
    aim = null;
    grip = {...g.hand};
  }
  leg();
  function startCount() {
    g.phase = 'count';
    g.width = g.split ? width * 1.25 : width;
    g.knocks = g.t = 0;
    g.waiting = !prod && !g.down;
    countStart = moves.length;
    // The last ranks keep walking while the hand counts. Reset only
    // this short settling motion if the player regrips before one.
    countPose = {
      rest:{...rest},
      layers: g.layers.map((row) => ({ ...row })),
      speed: g.speed,
      strain: g.strain,
      hand: {...g.hand},
      held: g.held,
      still: g.still,
      drift: g.drift,
      moon: {...g.moon},
    };
    g.light = g.target;
    cue('count');
  }
  function reminder(reason) {
    if (copy || mode !== 'take' || ++g.misses < 2 || g.reminders >= 2) return;
    g.misses = 0;
    g.reason = reason;
    g.reminders++;
    g.demo = 0;
    cue('example');
  }
  function example(p) {
    const count = g.reason === 'count';
    const k = ++g.demo;
    if (count && short.includes(k)) cue('knock');
    if (
      k >= 150 ||
      p.key === 'skip' ||
      (!count && p.down && inside(p, g.target) && k >= 15) ||
      (count && held && !p.down && k >= short[2])
    ) {
      g.reason = null;
      g.resume = true;
      g.blocked = !!p.down;
      g.feedback = null;
      cue('return');
    }
  }
  function end(lost = false) {
    g.lost = lost;
    if (lost) {
      g.forfeit = g.work;
      g.work = g.streak = 0;
    }
    g.phase = 'end';
    g.bank = false;
    g.echo = answer(g.release ?? 0);
    g.hatch = mode === 'take' && passed(ratings());
    cue(lost ? 'break' : g.hatch ? 'hatch' : 'end');
  }
  // Only the count checkpoint and the grip outlive their source pose.
  const turnKeys=['1','2','3','4','split'];
  const finger={},star={},moon={},nose={},still={},point={},motion={};
  function hand(p) {
    if (p.down && dist(p, g.hand) >= 0.0004) lastMove = g.t;
    g.down = p.down;
    if (p.down) {finger.x=p.x;finger.y=p.y;g.hand=finger;}
    if (!p.down || dist(rest, g.hand) > 0.012) {
      still.x=g.hand.x;still.y=g.hand.y;rest=still;
      g.still = 0;
    } else g.still++;
    g.held = g.still >= 15;
  }

  // A pointer stays at the front of the line. Near rows follow the nose
  // sooner than far ones. A turn stretches the tail until it catches up.
  function walk() {
    const time = g.tickCount / 60;
    const stride = Math.sin(tau * time * (1 + air.tempo));
    g.drift = follow(g.drift, g.held ? 0.02 : 1, 1 / 60, g.held ? 6.3 : 1.85);
    const angle = tau * time * air.hz;
    const dx = air.bias + (0.42 + air.amplitude) * Math.sin(angle + 0.3);
    const dy = (0.45 + air.amplitude * 0.6) * Math.cos(angle * 1.5);
    moon.x=centre.x+.066*dx*g.drift;
    moon.y=centre.y+.058*dy*g.drift;
    g.moon=moon;
    const gap = dist(g.head, g.hand);
    const speed = clamp(gap * 5.5, 0.03, 0.21) * (1 + 0.095 * stride);
    g.speed = follow(g.speed, speed, 1 / 60, 7);
    if (gap && g.phase !== 'count') g.head = mix(g.head, g.hand, Math.min(1, g.speed / (gap * 60)),nose);
    let far = 0;
    for(let i=0;i<g.layers.length;i++){
      const row=g.layers[i];
      const group = Math.floor(i / 5);
      const lag = row.lag * (g.split ? 0.65 : 1) + 0.34 * g.groups[group];
      row.x = trail(row.x, g.head.x, 1 / 60, lag);
      row.y = trail(row.y, g.head.y, 1 / 60, lag);
      far = Math.max(far, dist(row, g.head));
    }
    g.strain = far;
    return clamp((0.82 + 0.54 * Math.hypot(dx, dy)) * g.drift);
  }

  function lesson(p) {
    if (g.phase === 'count') return count(p);
    if (!p.down) {
      g.phase = 'ready';
      g.head = g.hand = rest = opening;
      g.t = g.tickCount = moves.length = 0;
      g.down = false;
      g.still = 0;
      leg();
      say('again');
      return;
    }
    g.t++;
    hand(p);
    g.light = lightAt(g.leg, g.t, 'even',star);
    walk();
    g.onStar = dist(g.hand, grip) >= 0.04 && inside(g.hand, g.target, 0.071, 0.071);
    steady = g.onStar ? steady + 1 : 0;
    g.holdFill = clamp(Math.min(steady, g.still) / 15);
    if (g.holdFill === 1) {
      g.hits = g.close = 1;
      rows.push({ shape: 1, moon: 1 });
      startCount();
    }
  }

  function missCount() {
    // A regrip before one restarts only the three flashes. Never
    // append idle retries to the dense path or to the active score.
    moves.length = g.tickCount = countStart;
    g.t = g.knocks = 0;
    g.waiting = !g.down;
    const { rest: pausedRest, ...pose } = countPose;
    Object.assign(g, pose, { layers: pose.layers.map((row) => ({ ...row })) });
    rest = pausedRest;
    say('countAgain');
    cue('miss');
    reminder('count');
  }
  function count(p) {
    if (g.waiting && !p.down) return;
    g.waiting = false;
    const lifted = g.down && !p.down;
    if (!learn || g.t < flashes[2]) {
      g.t++;
      hand(p);
      if (!lifted) walk();
    } else {
      g.down = p.down;
      if (p.down) {finger.x=p.x;finger.y=p.y;g.hand=finger;}
    }
    if (g.knocks < 3 && g.t === flashes[g.knocks]) {
      g.knocks++;
      cue('knock');
    }
    if (learn && p.down && !inside(p, g.target, 0.091, 0.091)) {
      g.phase = 'lead';
      g.down = g.onStar = g.held = false;
      g.still = g.hits = g.close = g.knocks = rows.length = 0;
      leg();
      grip = opening;
      say('again');
      return;
    }
    const timeout = prod && g.t > flashes[2] + 84;
    if (prod && lifted && g.t < flashes[2] - g.width) g.early = true;
    if (!timeout && (!lifted || g.early)) {
      if (!learn && g.t > flashes[2] + 84) {
        if (trick) return end(true);
        missCount();
      }
      return;
    }
    const dt = g.t - flashes[2];
    if (learn && dt < 0) {
      g.phase = 'ready';
      g.t = g.tickCount = g.knocks = g.hits = g.close = g.still = 0;
      g.head = g.hand = rest = opening;
      rows.length = moves.length = 0;
      leg();
      say('again', dt);
      return;
    }
    if (!g.knocks && !prod && !trick) return missCount();
    g.release = dt;
    const score = learn ? 1 : clamp(1 - timingError(dt, set) / g.width);
    const hit = score > 0;
    releases.push(score);
    say(hit ? 'caught' : 'missLift', dt);
    if(prod || mode==='take')section(g, hit, {timing: score}, 'lift');
    if (!prod) return end();
    g.early = false;
    if (!hit) g.streak = 0;
    if (g.hits) g.work = round(g.work + (g.split ? 1.35 : 1.8) * score * (1 + g.turn * 0.08));
    g.turn++;
    if (g.turn === set.turns) return end();
    g.phase = 'turn';
    g.choiceTicks = 0;
    g.bank = true;
    cue('turn');
  }

  function drift() {
    const d = (set.drift * (g.split ? 0.11 / 0.26 : 1) * (1 + 0.21 * stagger)) / (4 * g.leg.span);
    for (let j = 0; j < 4; j++) {
      const wind = (j + g.turn + seed) % 4;
      const fall = g.split ? (g.groups[j] * 0.32) / (4 * g.leg.span) : 0;
      g.groups[j] += d * (0.7 + 0.16 * wind + 0.1 * j) - fall;
    }
    g.worst = g.groups.indexOf(Math.max(...g.groups));
    if (g.groups[g.worst] >= 1) {
      g.scattered = true;
      g.groups[g.worst] = 0;
    }
  }

  function arrive() {
    const { length, meet, span } = g.leg;
    const shown = moved && aim !== null && dist(g.head, g.target) <= 0.079 && steady >= 12;
    const dt = shown ? aim - meet : null;
    const gap = peak / Math.max(0.095, length);
    const shape = shown ? clamp(1 - Math.max(0, gap - 0.535) * 1.18 - (tracking / span) * 1.35) : 0;
    const moon = shown ? clamp(1 - moonError / samples) : 0;
    const hit = !g.scattered && shown && shape >= (g.split ? 0.14 : 0.28) && moon >= (g.split ? 0.08 : 0.13);
    rows.push({ shape, moon });
    if (shown && gap <= 0.59) g.close++;
    if (hit) {
      g.hits++;
      g.misses = 0;
      g.streak++;
    } else g.streak = 0;
    say(!shown ? 'miss' : gap > 0.69 ? 'loose' : 'lit', dt);
    cue(hit ? 'light' : 'miss');
    if (mode === 'take' && shown) events.push({ name: 'aim', anchor: g.leg.name, dt });
    if (prod || mode==='take') section(g, hit, {shape, moon}, g.scattered ? 'drift' : 'miss');
    if (prod) {
      g.scattered = false;
      if (!hit) {
        // Regroup at the missed light so the next path is reachable.
        g.head = g.hand = {...g.target};
        for (const row of g.layers) Object.assign(row, g.target);
      }
      const together = mean(g.groups.map((a) => (1 + Math.cos(1.6 * a)) / 2));
      const reward = (g.split ? 1.35 : 1.8) * together * (1 + 0.08 * g.turn);
      if (hit) g.work = round(g.work + reward * quality({ shape, moon }));
    }
    g.i++;
    if (g.i === legs.length || (prod && g.i % 4 === 0)) return startCount();
    leg();
    if (!hit) reminder('lead');
  }
  function lead(p) {
    const f = g.leg;
    g.t++;
    hand(p);
    const error = walk();
    if (prod) {
      drift();
      if (g.lost) return;
    }
    g.light = lightAt(f, g.t, set.motion,star);
    if (p.down && prod && !g.firstPoint) g.firstPoint = {...g.hand};
    if (p.down && dist(prod ? g.firstPoint : grip, g.hand) >= 0.025) moved = true;
    const near = p.down && dist(g.hand, f.to) <= 0.072;
    g.onStar = near && moved;
    if (g.onStar && g.held) {
      steady++;
      if (aim === null || (g.still === 15 && lastMove > aim)) {
        aim = lastMove;
        say('held', aim - f.meet);
        cue('steady');
      }
    }
    // Measure only the required journey and the stable hold at its end.
    // Missing a picture zeros both parts. Extra time cannot dilute loss.
    peak = Math.max(peak, g.strain);
    tracking += p.down ? Math.max(0, dist(g.hand, g.light) - 0.024) / Math.max(0.095, f.length) : 1;
    if (g.t >= f.meet + 27) {
      moonError += near ? error : 1;
      samples++;
    }
    if (g.t === f.span) arrive();
  }

  function drive(row) {
    const [x, y, down] = row;
    if (!uint(x) || x > 10000 || !uint(y) || y > 10000 || (down !== 0 && down !== 1)) bad();
    const p=motion;
    p.x=x/10000;p.y=y/10000;p.down=!!down;
    if (g.phase === 'count' && g.waiting && !down) return;
    if (learn && g.phase === 'lead' && moves.length > 900) {
      // Untimed practice may sit on a grip indefinitely. Only the
      // opening and the last half-second affect the demonstration.
      moves.splice(1, moves.length - 31);
      g.tickCount = g.t = moves.length;
    }
    if (!learn || g.phase !== 'count' || g.t < flashes[2] || !down) {
      moves.push(row);
      g.tickCount++;
    }
    if (learn) return lesson(p);
    if (g.phase === 'count') count(p);
    else lead(p);
    if (!copy && mode === 'take') {
      while (anchor && anchors[anchor].tick > g.tickCount) anchor--;
      if (anchors[anchor + 1]?.tick === g.tickCount) anchor++;
      if (g.tickCount < path.length) path.length = g.tickCount + 1;
      else
        {
          const point=nextRow(path,10);
          point[0]=anchor;
          point[1]=g.tickCount - anchors[anchor].tick;
          point[2]=row[0];
          point[3]=row[1];
          point[4]=row[2];
          point[5]=fixed(g.head.x);
          point[6]=fixed(g.head.y);
          point[7]=fixed(g.drift);
          point[8]=fixed(g.light.x);
          point[9]=fixed(g.light.y);
          path.push(point);
        }
    }
  }

  function choose(k) {
    if (k === 4) {
      g.split = true;
      g.groups = g.groups.map((x) => x * 0.55);
    } else {
      g.split = false;
      g.groups[k] = 0;
    }
    choices.push(k);
    g.worst = g.groups.indexOf(Math.max(...g.groups));
    g.corrected = k;
    g.phase = 'ready';
    g.bank = false;
    g.release = null;
    g.knocks = 0;
    leg();
    cue('correct');
  }
  function step(p = {}) {
    if (g.phase === 'end') return;
    const down = !!p.down,
      press = down && !held;
    point.x=fixed(Number.isFinite(p.x)?p.x:.5)/10000;
    point.y=fixed(Number.isFinite(p.y)?p.y:.5)/10000;
    point.down=down;point.key=p.key;
    if (g.reason) {
      example(point);
      held = down;
      return;
    }
    held = down;
    if (g.bank && p.key === 'bank') {
      banked = true;
      return end();
    }
    if (g.blocked) {
      if (!down) g.blocked = false;
      return;
    }
    if (g.phase === 'turn') {
      let k = turnKeys.indexOf(p.key);
      if (press) {
        k = [0, 1, 2, 3].findIndex((j) => inside(point, choice(j)));
        if (inside(point, splitButton, 0.32, 0.085)) k = 4;
      }
      if (k >= 0) choose(k);
      else if (++g.choiceTicks >= 90) choose(4);
      return;
    }
    if (prod && g.phase === 'ready' && g.turn && !g.resume) {
      g.phase = 'lead';
      g.still = 0;
    }
    if (g.phase === 'ready' || g.resume) {
      const handle = g.resume ? g.hand : g.head;
      if (!copy && (!press || !inside(point, handle, 0.113, 0.106))) {
        g.blocked = down;
        if(press)g.findGrip=true;
        return;
      }
      delete g.findGrip;
      if (!g.resume) {
        g.phase = 'lead';
        g.hand = grip = rest = { x: point.x, y: point.y };
        g.still = 0;
        cue('run');
      }
      g.resume = false;
    }
    drive(sample3(moves,fixed(point.x),fixed(point.y),+down));
  }

  function ratings() {
    if (!rows.length) return empty();
    const fraction = prod ? 1 : rows.length / legs.length;
    return {
      shape: round(mean(rows.map((x) => x.shape)) * fraction),
      moon: round(mean(rows.map((x) => x.moon)) * fraction),
      timing: round((mean(releases) * fraction * rows.filter((r) => r.shape || r.moon).length) / rows.length),
    };
  }
  function passed(parts) {
    if (g.phase !== 'end' || g.lost) return false;
    if (prod) return g.hits > 0 && g.hits >= rows.length * .6;
    if (learn) return quality(parts)>0;
    return (
      rows.every((r) => r.shape > 0 || r.moon > 0) &&
      g.hits >= 0.7 * legs.length &&
      parts.timing > 0 &&
      quality(parts) >= (trick ? 0.7 : 0.55)
    );
  }
  function result() {
    const parts = ratings(),
      q = quality(parts);
    const ok = passed(parts),
      finished = g.phase === 'end';
    const timed = g.release ?? 0;
    const take =
      !copy && finished && mode === 'take'
        ? {
            v: 1,
            job: meta.id,
            seed,
            set: { spec: set, pace, air },
            hz: 60,
            ticks: g.tickCount,
            anchors,
            path,
            events: [...events, { name: 'release', anchor: 'flash3', dt: timed }],
            style: { lag: round(mean(events.map((e) => e.dt))), lift: timed, close: g.close },
            passed: ok,
            parts,
          }
        : null;
    const tip = g.lost
      ? 'split'
      : g.hits < rows.length
        ? 'path'
        : parts.timing < 0.85
          ? 'three'
          : parts.moon < parts.shape
            ? 'still'
            : 'turn';
    return {
      mode,
      passed: ok,
      parts,
      take,
      work: g.work,
      banked: prod && finished ? g.work : 0,
      streak: g.streak,
      seconds: g.tickCount / 60,
      creditedSeconds: prod && finished ? g.tickCount / 60 * (g.hits / Math.max(1,rows.length)) : 0,
      hits: g.hits,
      attempts: rows.length,
      ...showScore(g, meta.parts),
      close: g.close,
      total: rows.length,
      release: g.release,
      tip,
      band: trick && ok ? (q >= 0.95 ? 3 : q >= 0.83 ? 2 : 1) : 0,
      reminders: g.reminders,
      forfeit: g.forfeit ?? 0,
    };
  }
  function pause() {
    held = g.blocked = false;
    g.resume = g.phase === 'count' || g.phase === 'lead';
  }

  // Only applied samples survive. The bank, lesson clock and demonstration
  // budget can all be reconstructed without saving a pointer or a verdict.
  function checkpoint() {
    const data = {
      ...opts,
      v: 1,
      choices: choices.slice(),
      moves: moves.slice(),
      banked,
      reason: g.reason,
      demo: g.demo,
      reminders: g.reminders,
      misses: g.misses,
    };
    return data;
  }
  function restore(c) {
    if (
      c.v !== 1 ||
      !Array.isArray(c.moves) ||
      c.moves.length > 36000 ||
      !Array.isArray(c.choices) ||
      !uint(c.demo) ||
      c.demo > 150 ||
      !uint(c.reminders) ||
      c.reminders > 2 ||
      !uint(c.misses) ||
      ![null, 'count', 'lead'].includes(c.reason) ||
      typeof c.banked !== 'boolean'
    )
      bad();
    const resumeTurn = () => {
      const k = c.choices[choices.length];
      if (g.bank && k !== undefined) {
        if (!uint(k) || k > 4) bad();
        choose(k);
      }
    };
    for (const row of c.moves) {
      resumeTurn();
      if (g.bank || g.phase === 'end' || !Array.isArray(row) || row.length !== 3) bad();
      if (g.reason) {
        g.reason = null;
        g.resume = false;
      }
      if (g.phase === 'ready') {
        if (row[2] !== 1 && !g.turn) bad();
        held = false;
        step({ x: row[0] / 10000, y: row[1] / 10000, down: !!row[2] });
        if (g.phase === 'ready') bad();
      } else drive(row);
    }
    resumeTurn();
    if (c.banked) {
      if (!g.bank) bad();
      step({ key: 'bank' });
    }
    if (!same(choices, c.choices) || !same(moves, c.moves)) bad();
    Object.assign(g, { reason: c.reason, demo: c.demo, reminders: c.reminders, misses: c.misses });
    pause();
  }
  return {
    api: { step, aim: () => choice(g.worst), view: () => g, result, done: () => g.phase === 'end', pause, checkpoint },
    restore,
    drive,
    course,
  };
}

export function create({
  mode = 'take',
  seed = 12,
  set = sets(seed),
  pace = 'standard',
  inherit,
  checkpoint,
  used = 0,
} = {}) {
  set = scoredSet(set ?? sets(seed, 1), mode);
  const sim = run({ mode, seed, set, pace, air: checkpoint?.air ?? conditions(inherit), used });
  if (checkpoint) sim.restore(checkpoint);
  return sim.api;
}

function source(t) {
  if (!validate(t) || t.job !== 'night' || t.path[0].length !== 10) bad();
  const opts = { mode: 'take', seed: t.seed, set: t.set.spec, pace: t.set.pace, air: t.set.air, used: 0 };
  const { api, restore } = run(opts);
  restore({
    v: 1,
    moves: t.path.slice(1).map((r) => r.slice(2, 5)),
    choices: [],
    banked: false,
    demo: 0,
    reason: null,
    reminders: 0,
    misses: 0,
  });
  if (!sameRecording(api.result().take, t)) bad();
  return opts;
}
export function unpack(t) {
  source(t);
  return { ...t, score: Math.round(quality(t.parts) * 100) };
}
export function replay(t, changed = t.set.spec, { motor, inherit, original = false } = {}) {
  const opts = source(t);
  const set = original ? opts.set : changed;
  const air = original || !inherit ? opts.air : conditions(inherit, opts.air);
  const { api, course, drive } = run({ ...opts, seed: set.seed, set, air }, true);
  const tape = retime(t, course.anchors);
  // Each sample includes the light as the player saw it. Retiming
  // both channels keeps a held hand still on a different crossing.
  const g = api.view();
  const mirror = opts.air.x > 0.5 === air.x > 0.5 ? 1 : -1;
  let tick = 0;
  function step(p = {}) {
    do {
      if (api.done()) return;
      const [, , x, y, down, , , , lx, ly] = tape.path[++tick];
      const light = g.phase === 'count' ? g.target : lightAt(g.leg, g.t + 1, set.motion);
      const a = clamp(Math.round(fixed(light.x) + 10000 * (motor?.offset(tick) ?? 0) + mirror * (x - lx)), 0, 10000);
      const b = clamp(Math.round(fixed(light.y) + y - ly), 0, 10000);
      if (tick === 1) api.step({ down: true, x: a / 10000, y: b / 10000 });
      else {
        // A compressed tap must never invent a lift in the count.
        const counting = tick > course.anchors.at(-4).tick;
        drive([a, b, tick === tape.ticks ? 0 : Number(counting || down >= 0.5)]);
      }
    } while (p.key === 'skip');
  }
  return { view: api.view, result: api.result, done: api.done, step };
}

// Recreate a full recording from the compact input trace.
export function rebuild(seed,set,rows){
  const {spec,pace,air}=set;
  const sim=run({mode:'take',seed,set:spec,pace,air,used:0});
  sim.restore({v:1,moves:rows,choices:[],banked:false,demo:0,reason:null,reminders:0,misses:0});
  return sim.api.result().take;
}
