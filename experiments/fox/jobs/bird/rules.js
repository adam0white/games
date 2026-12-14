import { section, showScore } from '../../sets.js';
import {nextRow} from '../../take.js';
import { scoredSet, timingError } from '../timing.js';
import { quality, retime, validate, swingFrom, sameRecording } from '../../take.js';
import {
  peckLead,
  clamp,
  round,
  mix,
  sets,
  scoreSheet,
  fromMoon,
  breeze,
  guide,
  fly,
  gates,
  heightAt,
  rise,
} from './flight.js';
import { words as W } from '../../text.js';

export function carried(m) {
  return [
    { to: 'bite', label: W.links.swing, value: swingFrom(m), from: m.marks.swing },
    { to: 'call', label: W.links.bird, value: round(clamp(m.tempo)), from: m.marks.beat },
    { to: 'street', label: W.links.stride, value: swingFrom(m), from: m.marks.swing },
    { to: 'towns', label: W.links.rhythm, value: clamp(m.tempo), from: m.marks.beat },
    { to: 'night', label: W.links.walk, value: m.tempo, from: m.marks.beat },
  ];
}
export { sets };
export { bots } from './players.js';
export const meta = { id: 'bird', number: 2, parts: ['landing', 'rhythm', 'economy'], controls: 'drag-hold' };

const modes = ['learn', 'take', 'production', 'trick'];
const empty = () => ({ landing: 0, rhythm: 0, economy: 0 });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const bad = () => {
  throw Error('Invalid bird recording');
};
const integer = (n) => Number.isSafeInteger(n) && n >= 0;
const proportion = (n, d) => (d ? n / d : 0);
const seat = 48;
const peckRadius = (gentle) => 0.078 * (gentle ? 1.42 : 1.18);
const peckLimit = (gentle) => (gentle ? 58 : 48);

// Count actual strokes, ignoring reversals smaller than a few pixels.
function stroke(a, rod) {
  a.low = Math.min(a.low, rod);
  a.high = Math.max(a.high, rod);
  if ((rod - a.edge) * a.direction > 0) a.edge = rod;
  const dx = rod - a.edge;
  if (Math.abs(dx) < 0.022 || Math.sign(dx) === a.direction) return;
  a.travel += Math.abs(a.edge - a.turn);
  a.turn = a.edge;
  a.edge = rod;
  a.direction = Math.sign(dx);
  a.strokes++;
}

function attempt(rod) {
  return {
    low: 1,
    high: 0,
    turn: rod,
    edge: rod,
    travel: 0,
    direction: 0,
    strokes: 0,
    width: 0,
    far: 0,
    start: false,
    through: false,
    strikes: [],
    crossed: [],
    best: 0,
    at: 0,
    settled: false,
    missed: false,
    reserve: 1,
  };
}

function evaluate(f, a, gentle, trick, set) {
  const distance = f.distance;
  const shown =
    a.high - a.low > 0.11 * distance &&
    a.start &&
    a.through &&
    a.far >= 0.79 * distance &&
    a.width >= distance * (trick ? 0.43 : 0.18);
  const p = a.strikes[0];
  const error = Math.abs(p?.dt ?? 1000);
  const timed = p && error <= peckLimit(gentle) && p.error <= peckRadius(gentle);
  const peck = !f.peck || !!timed;
  const landed = shown && a.settled;
  const hit = landed && peck && !a.missed;
  const travel = a.travel + Math.abs(a.edge - a.turn);
  const waste = Math.max(0, travel / distance - 1.5);
  const clean = set.pushes ? clamp(1-.12*Math.max(0,Math.ceil(a.strokes/2)-2)) : clamp(1 - waste * 0.91 - 0.062 * Math.max(0, a.strokes - 3));
  const parts = {
    landing: landed ? a.best : 0,
    rhythm:
      (f.peck ? shown : landed) && peck
        ? f.peck
          ? clamp(1 - (timingError(p.dt, set) / (gentle ? 70 : 54)) ** 0.78) / a.strikes.length
          : a.best
        : 0,
    economy: hit ? clean : 0,
  };
  return {
    hit,
    peck,
    landed,
    shown,
    parts,
    strokes: a.strokes,
    width: a.width,
    arrival: a.at,
    offset: p?.dt ?? 0,
  };
}

function ratings(history,set,required=history.length) {
  const parts = empty();
  for (const h of history) for (const k of meta.parts) parts[k] += h.parts[k];
  for (const k of meta.parts) parts[k] = Math.round(100 * proportion(parts[k], required)) / 100;
  if(set.pushes && history.length){
    const pushes=history.reduce((sum,h)=>sum+Math.ceil(h.strokes/2),0);
    const hits=history.filter(h=>h.hit).length;
    parts.economy=Math.round(100*hits/required*clamp(1-.12*Math.max(0,pushes/history.length-2)))/100;
  }
  return parts;
}

function style(history, anchors, events) {
  const mean = (fn) =>
    proportion(
      history.reduce((sum, h) => sum + fn(h), 0),
      history.length
    );
  const beats = new Map(anchors.map((a) => [a.name, a.tick]));
  const pecks = events.filter((e) => e.name === 'peck').map((e) => beats.get(e.anchor) + e.dt);
  const elapsed = pecks.at(-1) - pecks[0];
  return {
    width: round(clamp(mean((h) => h.width) / 0.32)),
    arrival: round(clamp(mean((h) => h.arrival) / seat, -1, 1)),
    tempo: elapsed > 0 ? round(clamp((60 * (pecks.length - 1)) / elapsed)) : 0,
    offset: round(clamp(mean((h) => h.offset) / 60, -1, 1)),
  };
}

function advice(history, parts, trick) {
  if (history.some((h) => !h.shown)) return 'wider';
  if (trick) return history[0]?.strokes > 3 ? 'pumps' : 'soft';
  const late = history.filter((h) => h.offset > 6).length;
  const early = history.filter((h) => h.offset < -peckLead).length;
  if (Math.max(late, early) > history.length / 2) return late > early ? 'earlier' : 'later';
  if (history.some((h) => !h.peck)) return 'peck';
  if (parts.economy < parts.landing) return 'pumps';
  return 'soft';
}

function checkOptions({ mode, seed, set, pace, air }) {
  const {weather,sky,...base}=set??{};
  if (
    !modes.includes(mode) ||
    !integer(seed) ||
    !['standard', 'gentler'].includes(pace) ||
    !integer(set?.n) ||
    !set.n ||
    !['kitchen', 'square', 'loft'].includes(set.venue) ||
    (sky!==undefined && (!weather || !Number.isSafeInteger(sky) || sky<1)) ||
    (weather!==undefined && weather!==true) ||
    !same(base, {...scoredSet(sets(seed, set.n, set.venue), set.timed === true ? mode : null),
      ...(mode==='take' && set.arranged ? {arranged:true} : {}),
      ...(set.pushes ? {pushes:true} : {})}) ||
    ![air?.bias, air?.amplitude, air?.hz].every(Number.isFinite) ||
    Math.abs(air.bias) > 1 ||
    air.amplitude < 0 ||
    air.amplitude > 1 ||
    air.hz < 0.08 ||
    air.hz > 1.4 ||
    !Array.isArray(air.offsets) ||
    air.offsets.length !== 4 ||
    !air.offsets.every((x) => Number.isInteger(x) && Math.abs(x) <= 18)
  )
    bad();
}

export function create({ mode = 'take', seed = 12, set, inherit, pace = 'standard', checkpoint, exercise=false } = {}) {
  set = scoredSet(set ?? sets(seed, 1), mode);
  if (mode==='take' && (!checkpoint || checkpoint.set?.arranged)) set={...set,arranged:true};
  if(!checkpoint || checkpoint.set?.pushes) set={...set,pushes:true};
  const options = {
    mode,
    seed,
    set: set ?? sets(seed),
    pace,
    air: checkpoint?.air ?? fromMoon(inherit?.moon),
    ...(exercise===true && mode==='take'?{exercise:true}:{}),
  };
  checkOptions(options);
  // Two guided flights teach steering. Only a full round can be copied.
  const sim = run(options,false,options.exercise?2:undefined);
  if (checkpoint) {
    if (
      checkpoint.v !== 1 ||
      typeof checkpoint.banked !== 'boolean' ||
      !Array.isArray(checkpoint.moves) ||
      checkpoint.moves.length > 18000
    )
      bad();
    for (const m of checkpoint.moves) {
      if (!integer(m) || m > 19000 || m % 10000 < 1000 || m % 10000 > 9000 || sim.done()) bad();
      sim.drive(m);
    }
    if (checkpoint.banked) {
      if (!sim.view().bank) bad();
      sim.step({ key: 'bank' });
    }
    sim.pause();
  }
  const { drive, ...api } = sim;
  return api;
}

// A checkpoint is the sequence of rod positions and releases only. Rebuild
// the pendulum, contacts, stored swing and work from it, never from a save's
// claims about points. The high digit is the player's peck on this tick.
function run(options, copy = false, count) {
  const { mode, seed, set, pace, air } = options;
  const production = mode === 'production',
    learn = mode === 'learn',
    trick = mode === 'trick';
  const gentle = learn || pace === 'gentler';
  const sheet = scoreSheet(mode, set, pace, air, count);
  const { flights, anchors } = sheet;
  const history = [],
    events = [],
    moves = [];
  const first = flights[0].from;
  const path = [[0, 0, Math.round(first * 10000), Math.round(first * 10000)]];
  const g = {
    mode,
    set,
    pace,
    phase: copy ? 'copy' : 'ready',
    copy,
    t: 0,
    tickCount: 0,
    i: 0,
    count: flights.length,
    rod: first,
    bird: first,
    speed: 0,
    work: 0,
    streak: 0,
    hits: 0,
    bank: false,
    stored: 0,
    bursts: 0,
    signal: null,
    stalled:0,furthest:0,
    peckAt: -100,
    feedback: null,
    limits: {
      radius: peckRadius(gentle),
      ticks: peckLimit(gentle),
      distance: gentle ? 0.102 : 0.077,
      speed: gentle ? 0.151 : 0.118,
    },
  };
  let a,
    anchor = 0,
    best = 0,
    held = false,
    finished = false;
  const distances=new Float64Array(19),speeds=new Float64Array(19),arrival={};
  let samples=0,
    serial = 0,
    banked = false;

  function cue(kind, value = 0) {
    g.signal = { id: ++serial, kind, value, tick: g.tickCount };
  }
  function say(word) {
    g.feedback = { word, tick: g.tickCount };
  }
  function begin() {
    g.f = flights[g.i];
    g.next = flights[g.i + 1] ?? null;
    g.keep = g.next?.gate ? g.next.sign * 0.086 : 0;
    g.t = 0;
    g.seated = false;
    g.struck = false;
    g.burst = false;
    g.wait = null;
    g.mark = g.arrival = g.preview = null;
    a = attempt(g.rod);
    samples=0;
    update();
  }
  function update() {
    const { f, t } = g;
    g.lead = guide(f, t, g.keep, g.stored);
    g.ahead = guide(f, t + 32, g.keep, g.stored);
    g.air = breeze(f, t);
    g.warning = f.squall && t>=f.onset-60 && t<=f.onset+100 ? Math.sign(f.squall) : 0;
    g.height = heightAt(f, t);
    g.rise = g.seated ? 0 : rise(f, g.bird - g.rod);
    g.moon = (f.from + f.to) / 2 + g.air * 0.64;
    g.gates = gates(f, t, g.gates);
    g.swing = g.keep ? clamp((Math.sign(g.keep) * (g.rod - f.to)) / 0.086) : 0;
    // Only tension still on the thread at contact survives. Pulling
    // after the bird sits down cannot restore energy already lost.
    if (t >= f.land + seat - 12) a.reserve = Math.min(a.reserve, g.swing);
    if (g.seated) g.swing = a.reserve;
    g.pumps = Math.ceil(a.strokes / 2);
  }
  begin();

  function strike() {
    const { f, t } = g;
    const dt = t - f.beat;
    g.peckAt = g.tickCount;
    g.peckOffset=dt;
    events.push({ name: 'peck', anchor: 'beat' + f.i, dt });
    cue('peck');
    // Keep scoring extra strikes, but only the first can set the verdict.
    if (a.strikes.length) {
      if (Math.abs(dt) <= g.limits.ticks) a.strikes.push({ dt, error: Math.hypot(g.bird - g.moon, g.rise) });
      return;
    }
    if (Math.abs(dt) > g.limits.ticks) {
      say(dt < 0 ? 'early' : 'late');
      return;
    }
    const error = Math.hypot(g.bird - g.moon, g.rise);
    a.strikes.push({ dt, error });
    g.struck = true;
    if (error > g.limits.radius) {
      g.mark = { x: g.moon, y: g.height, bird: g.bird, top: g.height - g.rise, radius: g.limits.radius };
      say('wide');
    } else say(dt < -peckLead ? 'early' : dt > 6 ? 'late' : 'beat');
  }

  function passage(prev) {
    const { f, bird, rod, t } = g;
    const pos = (bird - f.from) * f.sign;
    if (pos <= f.distance * 0.19 && Math.abs(pos) < 0.11) a.start = true;
    a.width = Math.max(a.width, (rod - bird) * f.sign);
    a.far = Math.max(a.far, pos);
    if (a.start && pos >= f.distance * 0.5 && (prev - f.from) * f.sign < f.distance * 0.5) a.through = true;
    for (let j=0;j<g.gates.length;j++) {
      const gate=g.gates[j];
      if (a.crossed[j] || (bird - gate.x) * f.sign < 0 || (prev - gate.x) * f.sign > 0) continue;
      a.crossed[j] = true;
      if (Math.abs(g.height - g.rise - gate.y) > gate.half) {
        a.missed = true;
        cue('miss');
        say('cloth');
      }
      if (!g.relaunch && !a.missed && a.crossed.filter(Boolean).length === g.gates.length && g.stored >= 0.5 && a.start) {
        g.work += 2 * g.stored;
        g.bursts++;
        g.stored = 0;
        g.burst = true;
        cue('burst');
        say('burst');
      }
    }
    if(f.peck && (t===f.beat-60 || t===f.beat-30))cue('lead');
    if (t === f.beat-peckLead && f.peck && g.peckAt !== g.tickCount) cue('beat');
    if (t === f.beat + g.limits.ticks + 1 && f.peck && !g.struck) say('miss');
  }

  // Judge a sustained arrival, not the best single frame of a fly-by.
  function contact() {
    const { f, bird, speed, t } = g;
    const dt = t - f.land;
    if (dt < -40 || dt > seat) return;
    const distance = Math.hypot(bird - f.to, g.rise);
    const slot=samples%19;
    distances[slot]=distance;speeds[slot]=Math.abs(speed)*60;
    if(++samples<19)return;
    // Keep the addition order of the original nineteen samples.
    let error=0,velocity=0;
    for(let k=samples;k<samples+19;k++){
      error+=distances[k%19];velocity+=speeds[k%19];
    }
    error/=19;velocity/=19;
    arrival.error=error;arrival.velocity=velocity;g.arrival=arrival;
    const close = error < g.limits.distance && velocity < g.limits.speed;
    const score = clamp(1 - error * 6 - velocity * 2.7 - Math.abs(dt - 9) / 119);
    if (score > a.best) {
      a.best = score;
      a.at = dt - 9;
    }
    a.settled = close;
    if (dt !== seat) return;
    if (f.gate && a.crossed.filter(Boolean).length !== g.gates.length) a.missed = true;
    const h = evaluate(f, a, gentle, trick, set);
    // A reset from a missed perch is not a hand movement.
    if (production && a.high - a.low < .045) h.hit = false;
    if (h.peck && h.shown && !h.landed) {
      g.mark = {
        x: f.to,
        y: g.height,
        bird: g.bird,
        top: g.height - g.rise,
        radius: g.limits.distance,
        error,
        velocity,
      };
    }
    const landingMiss = error >= g.limits.distance ? 'offPerch' : 'fast';
    g.seated = h.landed;
    if (h.landed) {
      events.push({ name: 'land', anchor: 'land' + f.i, dt: h.arrival });
      g.bird = f.to;
      g.speed = g.rise = 0;
    }
    if (learn && !h.hit) {
      // Try this same picture again. No earlier lesson is forfeited.
      g.retryLesson = true;
      say(!h.shown ? 'wider' : !h.peck ? (g.mark ? 'wide' : 'miss') : landingMiss);
      cue('miss');
      return;
    }
    history.push(h);
    g.streak = h.hit ? g.streak + 1 : 0;
    best = Math.max(best, g.streak);
    if (production) section(g, h.hit, h.parts, !h.peck ? 'peck' : 'miss');
    if (h.hit) g.hits++;
    if (production) {
      if (!h.hit) a.reserve = g.swing = 0;
      if (h.hit) g.work += quality(h.parts) * (g.swing >= 0.5 ? 0.55 : 1.15);
      g.bank = true;
    }
    say(
      !h.shown
        ? 'wider'
        : a.missed
          ? 'cloth'
          : !h.landed
            ? landingMiss
            : !h.peck
              ? 'miss'
              : h.arrival < -12
                ? 'perchEarly'
                : h.arrival > 12
                  ? 'perchLate'
                  : 'soft'
    );
    cue(h.hit ? 'land' : 'miss', Math.min(3, g.streak));
  }

  function finish() {
    finished = true;
    g.phase = 'end';
    g.grip = false;
    g.bank = false;
  }

  const swing=[0,0];
  function drive(move) {
    const f = g.f;
    const prev = g.bird;
    g.wait = null;
    moves.push(move);
    g.tickCount++;
    g.t++;
    g.rod = (move % 10000) / 10000;
    if (!g.seated) {
      fly(f,g.t,prev,g.speed,g.rod,swing);
      g.bird=swing[0];g.speed=swing[1];
      stroke(a, g.rod);
    }
    update();
    if (move >= 10000 && !g.retryLesson) strike();
    if (g.t <= f.land + seat) {
      passage(prev);
      contact();
    }
    if (!learn && !copy) {
      if (anchors[anchor + 1]?.tick === g.tickCount) anchor++;
      {
        const point=nextRow(path,4);
        point[0]=anchor;
        point[1]=g.tickCount - anchors[anchor].tick;
        point[2]=move % 10000;
        point[3]=Math.round(g.bird * 10000);
        path.push(point);
      }
    }
    if (learn && g.mark && g.struck && !g.retryLesson && !g.arrival) {
      // The first peck is final. Don't ask for a landing on a missed peck.
      g.retryLesson = true;
      say('wide');
      cue('miss');
    } else if (g.t < f.span) return;
    if (g.retryLesson) {
      const downAtMiss = held;
      g.retryLesson = false;
      g.bird = g.rod = f.from;
      g.speed = 0;
      g.phase = 'ready';
      g.grip = held = false;
      g.peckAt = -100;
      moves.length = f.start;
      g.tickCount = f.start;
      // Keep the evidence on the cloth until a new grip. A held pointer
      // cannot inadvertently start a second flight after the rewind.
      const mark = g.mark;
      const word = g.feedback.word;
      begin();
      g.retry = word;
      g.mark = mark;
      g.releaseFirst = downAtMiss;
      say(word);
      return;
    }
    if (g.i === flights.length - 1) return finish();
    if (production && !g.seated) {
      // Restore the launch perch for the next flight.
      g.bird = f.to;
      g.speed = 0;
    }
    // A narrow gate can require launch speed from the previous perch.
    // Restore the launch on a miss, but never pay a burst for that help.
    g.relaunch = production && !history.at(-1)?.hit && !!g.next?.gate;
    g.stored = g.relaunch ? 1 : g.seated && history.at(-1)?.hit ? g.swing : 0;
    // Releasing the loaded thread turns some potential energy into
    // launch speed. The same rod motion reaches the gap sooner.
    if (g.stored) g.speed = g.next.sign * g.stored * 0.086 * (3.48 / g.next.land) * 1.15 * g.next.distance;
    g.bank = false;
    g.i++;
    begin();
  }

  function step(input = {}) {
    if (finished) return;
    // Repeating a miss cannot restart the clock. Pause stops stepping.
    if(learn){
      if(g.tickCount>g.furthest){g.furthest=g.tickCount;g.stalled=0;}
      else g.stalled++;
      if(g.stalled>=660){
        g.timedOut=true;
        return finish();
      }
    }
    if(mode==='take' && set.sky && !copy && !g.bank){
      if(g.phase==='ready' && !input.down){
        if(++g.stalled>=660){g.timedOut=true;return finish();}
      }else {
        if(g.phase==='ready')g.stalled=0;
        const x=input.x??g.rod;
        g.anchorX??=g.rod;
        if(Math.abs(x-g.anchorX)>.012){g.stalled=0;g.anchorX=x;}
        else if(++g.stalled>=660){g.timedOut=true;return finish();}
      }
    }
    if (g.bank && input.key === 'bank') {
      banked = true;
      return finish();
    }
    const down = !!input.down;
    if (g.retry) {
      if (!down) g.releaseFirst = false;
      if (!down || g.releaseFirst) return;
      g.retry = g.feedback = g.mark = null;
    }
    if (!production && g.bank && !down) {
      g.grip = held = false;
      g.wait = 'bank';
      return;
    }
    const rod = clamp(Number.isFinite(input.x) ? input.x : g.rod, 0.1, 0.9);
    if (g.phase === 'ready') {
      if (!down) return;
      g.phase = 'hold';
    }
    const peck = g.f.peck && !g.seated && (input.key === 'peck' || (held && !down));
    g.grip = held = down;
    if (learn) {
      g.preview = down ? rod : null;
      if (!g.i && g.t === 60 && (!down || (rod - g.f.from) * g.f.sign < 0.04)) {
        g.wait = 'push';
        return;
      }
      if (!g.i && g.t === Math.floor(g.f.land * 0.71)) {
        const peak = g.f.sign > 0 ? a.high : a.low;
        if (!down || (peak - rod) * g.f.sign < 0.014) {
          g.wait = 'backPull';
          g.lead = g.f.sign * Math.min(g.lead * g.f.sign, peak * g.f.sign - 0.018);
          return;
        }
      }
      if (!g.i && g.t === g.f.land && (!down || Math.abs(rod - g.f.to) > 0.07)) {
        g.wait = 'rest';
        return;
      }
      if (g.i === 1 && g.t === g.f.beat - 1 && !g.struck && !peck) {
        g.wait = 'lift';
        return;
      }
      if (g.i === 1 && g.t === g.f.beat && !down) {
        g.wait = 'catch';
        return;
      }
    }
    drive(Math.round((down || peck ? rod : g.rod) * 10000) + (peck ? 10000 : 0));
  }

  function result() {
    const parts = ratings(history,set,g.timedOut?flights.length:history.length);
    const attempts = history.length;
    const pass =
      finished && !g.timedOut &&
      attempts > 0 &&
      Math.min(...Object.values(parts)) > 0 &&
      (learn
        ? g.hits === flights.length
        : trick
          ? g.hits === 1 && parts.landing >= 0.9
          : g.hits >= 0.65 * attempts && quality(parts) >= 0.55);
    const take =
      finished && !g.timedOut && !copy && !options.exercise && (mode === 'take' || (production && pass && g.tickCount === sheet.ticks))
        ? {
            v: 1,
            job: 'bird',
            seed,
            set: { mode, spec: set, pace, air },
            hz: 60,
            ticks: g.tickCount,
            path,
            anchors,
            events,
            parts,
            style: style(history, anchors, events),
            passed: pass,
          }
        : null;
    return {
      mode,
      parts,
      passed: pass,
      take,
      hits: g.hits,
      attempts,
      seconds: g.tickCount / 60,
      ...showScore(g, meta.parts, 100),
      creditedSeconds: production
        ? Math.min(
            g.tickCount,
            history.reduce((ticks, h, i) => ticks + (h.hit ? flights[i].span : 0), 0)
          ) / 60
        : 0,
      work: g.work,
      banked: finished ? g.work : 0,
      streak: best,
      bursts: g.bursts,
      band: trick && pass ? (g.pumps <= 2 ? 3 : g.pumps === 3 ? 2 : 1) : 0,
      pumps: g.pumps,
      problemFlight:g.i,
      tip: g.timedOut?'stalled':advice(history, parts, trick),
    };
  }
  return {
    step,
    drive,
    view: () => g,
    done: () => finished,
    result,
    checkpoint: () => ({ v: 1, ...options, moves: moves.slice(), banked }),
    pause() {
      if (!finished) g.phase = 'ready';
      g.grip = held = false;
    },
  };
}

function source(take) {
  if (!validate(take) || take.job !== 'bird' || !['take', 'production'].includes(take.set.mode)) bad();
  const { mode, spec: set, pace, air } = take.set;
  const opts = { mode, set, seed: take.seed, pace, air };
  checkOptions(opts);
  const sim = run(opts);
  const pecks = new Set(
    take.events
      .filter((e) => e.name === 'peck')
      .map((e) => take.anchors.find((a) => a.name === e.anchor).tick + e.dt)
  );
  for (let t = 1; t <= take.ticks; t++) {
    const pos = take.path[t][2];
    if (!integer(pos) || pos < 1000 || pos > 9000 || sim.done()) bad();
    sim.drive(pos + (pecks.has(t) ? 10000 : 0));
  }
  const actual = sim.result().take;
  if (!actual || !sameRecording(actual, take)) bad();
  return opts;
}

export function unpack(take) {
  source(take);
  return { ...take, score: Math.round(100 * quality(take.parts)) };
}

export function replay(take, changed = take.set.spec, { motor, inherit } = {}) {
  const opts = source(take);
  if (opts.set.arranged) changed={...changed,arranged:true};
  if(opts.set.pushes)changed={...changed,pushes:true};
  if(opts.set.weather)changed={...changed,weather:true,...(opts.set.sky?{sky:opts.set.sky}:{})};
  const count = (take.anchors.length - 1) / 3;
  const air = inherit?.moon ? fromMoon(inherit.moon) : opts.air;
  const sheet = scoreSheet(opts.mode, changed, opts.pace, air, count);
  const next = retime(take, sheet.anchors);
  const events = new Set(
    next.events
      .filter((e) => e.name === 'peck')
      .map((e) => next.anchors.find((a) => a.name === e.anchor).tick + e.dt)
  );
  const sim = run({ ...opts, air, seed: changed.seed, set: changed }, true, count);
  const old = scoreSheet(opts.mode, opts.set, opts.pace, opts.air).flights;
  const g = sim.view();
  function tick() {
    const t = g.tickCount + 1;
    const a = old[g.i],
      b = g.f;
    // Map the rod to the new pair of perches. Replay every deviation
    // from the recorded trip through the new breeze, length and timing.
    const u = (next.path[t][2] / 10000 - a.from) / (a.to - a.from);
    const rod = Math.round(10000 * clamp(mix(b.from, b.to, u) + (motor?.offset(t) ?? 0), 0.1, 0.9));
    sim.drive(rod + (events.has(t) ? 10000 : 0));
  }
  return {
    view: sim.view,
    done: sim.done,
    result: sim.result,
    step(input = {}) {
      const end = input.key === 'skip' ? next.ticks : g.tickCount + 1;
      while (!sim.done() && g.tickCount < end) tick();
    },
  };
}

// The rod feels the air throughout a flight. Its fourth beat is the
// player's answer. The other three are the three kitchen knocks.
export function reads(g) {
  if (!g.f || g.seated || g.t > g.f.land) return [];
  return g.f.peck && g.i % 4 === 3 && g.t === g.f.beat ? [W.links.breeze, W.links.beat] : [W.links.breeze];
}

// Recreate a full recording from the compact input trace.
export function rebuild(seed,set,rows){
  const {mode,spec,pace,air}=set;
  const sim=run({mode,seed,set:spec,pace,air});
  for(const [pos,peck] of rows)sim.drive(pos+10000*peck);
  return sim.result().take;
}
