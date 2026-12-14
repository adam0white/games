import { section, showScore } from '../../sets.js';
import {nextRow} from '../../take.js';
import { scoredSet, timingError } from '../timing.js';
import { quality, retime, validate, sameRecording } from '../../take.js';
import {
  clamp,
  round,
  bar,
  barCount,
  takePace,
  arrows,
  axes,
  names,
  sets,
  carriedIn,
  delays,
  pull,
  tail,
} from './score.js';
import { words as W } from './text.js';

export { sets };
export { bots } from './players.js';
export const meta = { id: 'call', number: 5, parts: ['entrances', 'together', 'calm'], controls: 'flick' };
const zero = () => [0, 0, 0, 0];
const mean = (sum, n) => (n ? sum / n : 0);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const uint = (n) => Number.isSafeInteger(n) && n >= 0;
function bad() {
  throw new TypeError('Invalid call recording');
}

export function carried(m) {
  const value = Math.round(clamp(m.offset, -12, 18)) || 0;
  const from =
    m.sampleTick === undefined
      ? m.marks.end
      : { anchor: m.sampleBeat < 0 ? 'start' : 'beat' + m.sampleBeat, tick: m.sampleTick };
  return [
    { to: 'street', label: W.links.lift, value, from },
    { to: 'answer', label: W.links.lead, value: round(clamp(m.lead, 0, 120)), from },
    { to: 'towns', label: W.links.offset, value, from },
  ];
}
export function reads(g) {
  return g.calls.filter((c) => c.answer?.tick === g.tickCount).map((c) => W.links[names[c.lane]]);
}

const neutral = [500, 500, 0, 0, 0];
const fixed = (n) => Math.round(1000 * clamp(Number.isFinite(n) ? n : 0.5));
const limit = (n) => Math.round(clamp(n, -1000, 1000)) || 0;
function direction(x, y) {
  if (x * x + y * y < 42 ** 2) return 0;
  const lane = Math.abs(x) > Math.abs(y) ? (x < 0 ? 1 : 2) : y < 0 ? 0 : 3;
  return 1 + lane + (x * x + y * y >= 132 ** 2 ? 4 : 0);
}

// Normalized coordinates throughout. A host with CSS dimensions can
// supply the aspect ratio, so a diagonal stays diagonal on a tall phone.
const longKeys=['w','a','d','s'];
export function stroke(input, grip, out) {
  const longKey = longKeys.indexOf(input.key?.toLowerCase?.());
  const keyboard = longKey >= 0 ? longKey : arrows.indexOf(input.key);
  if (keyboard >= 0) {
    const length = input.firm || longKey >= 0 ? 170 : 90;
    const x=axes[keyboard][0]*length, y=axes[keyboard][1]*length;
    return [500 + x, 720 + y, x, y, direction(x, y)];
  }
  if (!grip) return neutral;
  const x = fixed(input.x ?? grip.x / 1000),
    y = fixed(input.y ?? grip.y / 1000);
  const dx = limit((x - grip.x) * grip.sx),
    dy = limit((y - grip.y) * grip.sy);
  // A release can become g.last. Only held samples may share scratch.
  if(out && input.down){out[0]=x;out[1]=y;out[2]=dx;out[3]=dy;out[4]=0;return out;}
  return [x, y, dx, dy, input.down ? 0 : direction(dx, dy)];
}

function check(options) {
  const { mode, seed, set, pace, sources } = options;
  if (
    !['learn', 'take', 'production', 'trick'].includes(mode) ||
    !uint(seed) ||
    !['standard', 'gentler'].includes(pace) ||
    !uint(set?.n) ||
    !set.n ||
    !['kitchen', 'loft', 'square'].includes(set.venue) ||
    !same(set, scoredSet({...sets(seed,set.n,set.venue),...(mode==='take' && set.short ? {short:true}:{})},set.timed===true?mode:null)) ||
    !Number.isInteger(sources?.release) ||
    Math.abs(sources.release) > 24 ||
    !Number.isInteger(sources.knock) ||
    Math.abs(sources.knock) > 18 ||
    !Number.isFinite(sources.tempo) ||
    sources.tempo < 0 ||
    sources.tempo > 1 ||
    !Number.isFinite(sources.reach) ||
    Math.abs(sources.reach) > 60
  )
    bad();
}

function validMove(m) {
  return (
    Array.isArray(m) &&
    m.length === 5 &&
    m.every(Number.isInteger) &&
    m.every((n) => Math.abs(n) <= 1000) &&
    m[0] >= 0 &&
    m[1] >= 0 &&
    (!m[4] || m[4] === direction(m[2], m[3]))
  );
}

function tally(rows, waste) {
  let entrances = 0,
    together = 0,
    called = 0,
    total = 0,
    joints = 0;
  for (const row of rows) {
    total += row.count;
    entrances += row.points;
    called += row.called;
    if (row.count > 1) {
      joints++;
      if (row.complete) together += clamp(1 - row.spread / 28);
    }
  }
  return {
    entrances: round(mean(entrances, total)),
    together: round(mean(together, joints)),
    calm: round(mean(called, total + 2 * waste)),
  };
}
function inspect(beat, gentle, set) {
  const count = beat.calls.length;
  const errors = beat.calls.flatMap((c) => (c.answer ? [c.answer.error] : []));
  const called = errors.length,
    complete = called === count;
  const spread = complete ? Math.max(...errors) - Math.min(...errors) : 2 * tail;
  const points = errors.reduce((s, dt) => s + clamp(1 - timingError(dt, set) / (gentle ? 56 : 40)), 0);
  return { count, called, complete, spread, points, worst: Math.max(0, ...errors.map(Math.abs)) };
}

function style(calls) {
  const played = calls.filter((c) => c.answer);
  const average = (fn) =>
    round(
      mean(
        played.reduce((n, c) => n + fn(c), 0),
        played.length
      )
    );
  // Favour the crew given the most extra lead relative to its own delay.
  const byCrew = names.map((_, i) => {
    const group = played.filter((c) => c.lane === i);
    return group.length
      ? -mean(
          group.reduce((n, c) => n + c.answer.error, 0),
          group.length
        )
      : -100;
  });
  // The inspector shows a real arrival closest to the average offset.
  const offset = average((c) => c.answer.error);
  const distance = (c) => Math.abs(c.answer.error - offset);
  const sample = played.reduce((best, c) => (!best || distance(c) <= distance(best) ? c : best), null);
  return {
    sampleTick: sample?.answer.land ?? 0,
    sampleBeat: sample ? sample.index - Number(sample.answer.error < 0) : -1,
    lead: average((c) => c.beat - c.answer.tick),
    favour: byCrew.indexOf(Math.max(...byCrew)),
    firm: average((c) => Number(c.answer.firm)),
    offset,
  };
}
function advice(calls, waste, stats, margin) {
  if (waste > calls.length * 0.1) return 'once';
  if (Math.abs(stats.offset) > 4) return stats.offset > 0 ? 'earlier' : 'later';
  if (calls.some((c) => !c.answer)) return 'missing';
  if (margin) return 'margin';
  if (calls.some((c) => c.joint && Math.abs(c.answer.error) > 3)) return 'together';
  return 'firm';
}

function run(options, copy = false) {
  const { mode, seed, set, sources, pace } = options;
  const prod = mode === 'production',
    learn = mode === 'learn',
    trick = mode === 'trick';
  const gentle = learn || pace === 'gentler';
  const base = delays(sources);
  const anchors = [{ name: 'start', tick: 0 }],
    events = [],
    rows = [],
    played = [],
    speeds = [];
  const moves = [],
    path = [[0, 0, ...neutral, 0]];
  const count = set.short ? 6 : barCount(mode);
  const caps = [74, 78, 82, 86].map((n, k) => n - Math.round((base[k] - [106, 78, 50, 22][k]) / 3));
  const drift = zero();
  let anchor = 0,
    grip = null,
    releaseFirst = false,
    finished = false,
    banked = false;
  let streak = 0,
    credited = 0,
    secured = 0,
    sceneTicks = 0;
  let barWaste = 0,
    beatStart = 0,
    target = 82,
    serial = 0;
  const g = {
    mode,
    set,
    sources,
    pace,
    copy,
    age: 0,
    tickCount: 0,
    t: 0,
    i: 0,
    count,
    phase: copy ? 'copy' : 'ready',
    wait: null,
    bank: false,
    margin: 0,
    caps,
    last: null,
    holding: false,
    hand: neutral,
    feedback: null,
    signals: [],
    landed: [-200, -200, -200, -200],
    hits: 0,
    waste: 0,
    work: 0,
    streak: 0,
    drops: 0,
    lifts: 0,
    saves: 0,
    misses: 0,
    stake: 0,
    change: null,
    total: mode === 'learn' ? 8 : trick ? 1 : count * 4,
  };
  function signal(kind, lane = 0) {
    g.signals = [...g.signals.slice(-9), { kind, lane, id: ++serial, tick: g.tickCount }];
  }
  function say(word, hand, lane, error = 0) {
    g.feedback = { word, lane, error, x: hand[0] / 1000, y: hand[1] / 1000, tick: g.tickCount };
  }
  function startBar() {
    g.slow = caps.indexOf(Math.min(...caps));
    g.cap = caps[g.slow];
    g.bpm = prod ? Math.min(g.cap, target) : takePace(set, g.i);
    speeds.push(g.bpm);
    g.scene = set.short ? Math.min(g.i,4) : Math.floor(g.i / 3);
    g.start = g.tickCount;
    const sheet = bar(options, g.i, g.start, g.bpm, g.slow, drift);
    g.beats = sheet.beats;
    g.pulse = sheet.pulse;
    g.end = sheet.end;
    g.calls = g.beats.flatMap((b) => b.calls);
    g.delays = g.calls.reduceRight(
      (a, c) => {
        a[c.lane] = c.delay;
        return a;
      },
      [...base]
    );
    g.safety = g.margin;
    g.limit = set.spread + g.safety + (gentle ? 6 : 0);
    g.choice = null;
    beatStart = rows.length;
    barWaste = 0;
    for (const b of g.beats) anchors.push({ name: b.name, tick: b.at });
  }
  startBar();
  const heldStroke=new Array(5);
  g.preview=[];
  function update() {
    const t = g.tickCount;
    g.next = null;
    g.preview.length=0;
    g.wait = null;
    for (const c of g.calls) {
      if (c.answer || t >= c.at + tail) continue;
      const at = c.at + (c.force ? pull : 0);
      if(c.at-t<184)g.preview.push(c);
      if(!g.next || at<g.next.when){c.when=at;g.next=c;}
    }
    if (g.next?.guided && t + 1 === g.next.when) g.wait = g.next.lane;
    // The first choice can still be made at either ring. Stop only
    // when both the short and the long target have been reached.
    if (!prod && !copy && g.next?.attention && !g.i && t + 1 === g.next.at + pull) g.wait = g.next.lane;

  }
  update();

  function call(m) {
    const k = (m[4] - 1) % 4,
      firm = m[4] > 4,
      t = g.tickCount;
    const candidates = g.calls.filter((c) => c.lane === k && !c.answer && Math.abs(c.at - t) <= tail);
    const c = candidates[0];
    const close = c ?? g.calls.find((p) => p.lane === k && p.beat >= t) ?? g.calls.at(-1);
    const anchor = 'beat' + close.index;
    events.push({ name: (firm ? 'firm-' : 'light-') + names[k], anchor, dt: t - close.beat });
    g.last = { tick: t, lane: k, firm, hand: m };
    if (!c) {
      g.waste++;
      barWaste++;
      say(close.answer ? 'again' : t < close.at ? 'early' : 'late', m, k);
      signal('miss');
      return;
    }
    const land = t + c.delay - (firm ? pull : 0);
    const error = land - c.beat;
    c.answer = { tick: t, land, error, firm };
    say(error < -4 ? 'early' : error > 4 ? 'late' : firm ? 'firm' : 'good', m, k, error);
    signal(firm ? 'firm' : 'call', k);
    if (c.attention) g.choice = Math.abs(error) <= 12 + g.safety ? (firm ? 'lift' : 'margin') : 'lost';
  }
  function judge(b) {
    b.judged = true;
    const row = inspect(b, gentle, set);
    rows.push(row);
    played.push(...b.calls);
    const good = row.complete && row.worst <= (gentle ? 42 : 30) + g.safety && row.spread <= g.limit;
    row.good = good;
    if (prod || mode==='take') {
      const parts = tally([row], barWaste);
      // On a solo beat the whole crew is one hand.
      if (row.count === 1) parts.together = parts.entrances;
      section(g, good, parts, row.complete ? 'late' : 'miss');
    }
    if (good) {
      g.hits++;
      g.streak = Math.max(g.streak, ++streak);
    } else {
      streak = 0;
      g.misses++;
      if (!row.complete) {
        const missing = b.calls.find((c) => !c.answer);
        if (!g.feedback || g.tickCount - g.feedback.tick > 35) say('missing', g.hand, missing.lane);
      }
    }
    if (b.calls.length > 1) {
      g.joint = { tick: g.tickCount, good, spread: row.complete ? row.spread : null };
      signal(good ? 'together' : 'miss');
    }
  }
  function finish() {
    finished = true;
    grip = null;
    g.holding = false;
    g.phase = 'end';
    g.bank = false;
  }

  function settle() {
    // Firm corrections persist into the next passage. Late calls add
    // fatigue. Early hands can also let the next entrance come sooner.
    for (const c of g.calls) {
      const a = c.answer;
      const change = !a ? 2 : (a.firm ? -3 : 1) + Math.sign(a.error);
      drift[c.lane] = clamp(drift[c.lane] + change, -4, 5);
    }
    // At a scene change the crew takes a breath. Preserve the
    // ordering of the crews without leaving them at maximum drift.
    if (g.i % 3 === 2) for (let k = 0; k < 4; k++) drift[k] = Math.trunc(drift[k] / 2);
    if (prod) {
      const batch = rows.slice(beatStart);
      const parts = tally(batch, barWaste);
      const hit = parts.calm >= 0.5 && batch.every((r) => r.good);
      if (hit) {
        g.work = round(g.work + 4 * quality(parts) * (g.bpm / 74) ** 2);
        sceneTicks += g.end - g.start;

        target = g.bpm + 8;
        if (batch.some((r) => r.spread > g.limit - g.safety || r.worst > (gentle ? 42 : 30))) {
          g.margin = 0;
          g.saves++;
        }
        if (g.choice === 'lift') {
          caps[g.slow] = Math.min(106, caps[g.slow] + 12);
          g.lifts++;
        } else if (g.choice === 'margin') g.margin = Math.min(12, g.margin + 6);
      } else {
        // Keep the other entrances in a dropped bar.
        const shown = g.sections.slice(-batch.length).filter(r => r.parts);
        g.work = round(g.work + shown.reduce((sum,r) => sum + r.score, 0) * (g.bpm / 74) ** 2);
        sceneTicks += (g.end - g.start) * shown.length / batch.length;
        g.drops++;
        target = Math.max(56, g.bpm - 12);
        g.margin = 0;
      }
      g.change = {
        tick: g.tickCount,
        previous: g.bpm,
        lane: g.slow,
        word: !hit
          ? 'drop'
          : g.choice === 'lift' && g.cap < 106
            ? 'raised'
            : g.choice === 'margin'
              ? 'room'
              : 'kept',
      };
      if (g.i % 3 === 2) {
        // Only a quarter of this scene travels at risk to the next.
        g.stake = round((g.work - secured) / 4);
        secured = g.work;
        credited += sceneTicks;
        sceneTicks = 0;
        g.bank = !copy && g.i + 1 < count;
      }
    }
    if (g.i + 1 === count) return finish();
    g.i++;
    startBar();
    if (g.bank) {
      releaseFirst = false;
      grip = null;
      g.holding = false;
      g.phase = 'bank';
    }
  }

  function drive(m) {
    if (finished || !validMove(m)) bad();
    g.bank = false;
    g.phase = copy ? 'copy' : 'play';
    g.t = ++g.tickCount;
    const t = g.t;
    g.hand = m;
    if (m[4]) call(m);
    let mask = 0;
    for (const b of g.beats) {
      if (b.judged) continue;
      if (t === b.at) {
        g.beatAt = t;
        signal('beat');
      } else if (
        t < b.at &&
        (b.at - t) % g.pulse === 0 &&
        b.at - t <= 3 * g.pulse &&
        b === g.beats.find((v) => v.at > t)
      ) {
        signal('pulse');
      }
      for (const c of b.calls) {
        if (c.answer?.land === t) {
          mask |= 1 << c.lane;
          g.landed = g.landed.map((v, i) => (i === c.lane ? t : v));
          signal('answer', c.lane);
        }
      }
      if (t === b.at + tail) judge(b);
    }
    if (anchors[anchor + 1]?.tick === t) anchor++;
    if (!copy) {
      if(m!==neutral && (m[0]!==neutral[0] || m[1]!==neutral[1] || m[2] || m[3] || m[4])){
        const row=nextRow(moves,6);
        row[0]=t;
        for(let k=0;k<5;k++)row[k+1]=m[k];
        moves.push(row);
      }
      {
        const point=nextRow(path,8);
        point[0]=anchor;
        point[1]=t - anchors[anchor].tick;
        point[2]=m[0];
        point[3]=m[1];
        point[4]=m[2];
        point[5]=m[3];
        point[6]=m[4];
        point[7]=mask;
        path.push(point);
      }
    }
    if (t === g.end) settle();
    update();
  }
  function step(input = {}) {
    if (finished) return;
    g.age = Math.min(180, g.age + 1);
    if (input.key === 'bank' && g.bank) {
      banked = true;
      return finish();
    }
    const down = !!input.down;
    if (!down) releaseFirst = false;
    if (releaseFirst) return;
    if (!grip && down) {
      const aspect = clamp(Number.isFinite(input.aspect) ? input.aspect : 1, 0.2, 5);
      grip = {
        starting: g.phase === 'ready' || g.bank,
        x: fixed(input.x),
        y: fixed(input.y),
        sx: Math.max(1, aspect),
        sy: Math.max(1, 1 / aspect),
      };
    }
    g.holding = down;
    const m = stroke(input, grip, heldStroke);
    const tap = !down && grip && !grip.starting && !m[4];
    if (!down) grip = null;
    if (g.phase === 'ready' || g.bank) {
      if (!g.bank && !down && !m[4] && input.key !== 'start') return;
      g.phase = 'play';
    }
    if (prod && input.waitForFlick && !m[4]) {
      g.hand = m;
      return;
    }
    const right = m[4] && (m[4] - 1) % 4 === g.next?.lane;
    if (g.wait !== null && (!right || (g.next.force && m[4] <= 4))) {
      g.hand = m;
      if (tap || m[4]) say(right || tap ? 'longer' : 'wrong', m, g.next.lane);
      return;
    }
    if (learn && g.next?.guided) {
      // Rehearsal never consumes a premature call or loses a lesson.
      const near = g.next.when - g.tickCount <= 7 && right && (!g.next.force || m[4] > 4);
      if (g.wait === null && m[4] && !near) {
        say('early', m, g.next.lane);
        m[4] = 0;
      }
    }
    if (tap) say('longer', m, g.next?.lane ?? 0);
    drive(m);
  }
  function pause() {
    grip = null;
    releaseFirst = false;
    g.holding = false;
    if (!finished && !g.bank) {
      g.phase = 'ready';
      g.hand = neutral;
    }
  }
  function result() {
    const parts = tally(rows, g.waste);
    const stats = style(played);
    const last = rows.at(-1);
    const crews = new Set(played.filter((c) => c.answer).map((c) => c.lane));
    const story =
      mode !== 'take' ||
      (rows.some((r) => r.count === 4 && r.good) &&
        (set.short ? [0,4,8,12,16,20] : [0,12,24,36,48]).every((i) => rows.slice(i, i + (set.short?4:12)).some((r) => r.count > 1 && r.good)));
    const controlled = crews.size>1 && g.waste <= played.filter(c=>c.answer).length/2;
    const eligible =
      story &&
      finished &&
      crews.size === 4 &&
      parts.calm >= 0.5 &&
      parts.together > 0 &&
      parts.entrances > 0;
    const band =
      trick && eligible && !g.waste && last.complete && last.worst <= 12 && last.spread <= 9
        ? last.spread <= 3
          ? 3
          : last.spread <= 6
            ? 2
            : 1
        : 0;
    const passed =
      !!eligible &&
      (trick
        ? band > 0
        : learn
          ? g.hits >= 6
          : quality(parts) >= 0.55 && g.hits >= rows.length * 0.65 && (!prod || g.work > 0));
    const recording = finished && !copy && (mode === 'take' || (prod && passed && !banked));
    const take = recording
      ? {
          v: 1,
          job: 'call',
          seed,
          set: { mode, spec: set, sources, pace, speeds },
          hz: 60,
          ticks: g.tickCount,
          anchors,
          path,
          events,
          parts,
          style: stats,
          passed,
        }
      : null;
    return {
      mode,
      passed,
      parts,
      take,
      seconds: g.tickCount / 60,
      creditedSeconds: controlled ? credited / 60 : 0,
      hits: g.hits,
      attempts: rows.length,
      ...(!copy && showScore(g, meta.parts)),
      streak: g.streak,
      work: controlled ? g.work : 0,
      banked: finished && controlled ? g.work : 0,
      band,
      tip: advice(played, g.waste, stats, prod && g.drops),
      lifts: g.lifts,
      drops: g.drops,
      saves: g.saves,
      speeds: [...speeds],
    };
  }
  return {
    view: () => g,
    step,
    done: () => finished,
    result,
    pause,
    checkpoint: () => ({ v: 1, ...options, ticks: g.tickCount, moves: moves.slice(), banked, age: g.age }),
    drive,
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
  set = scoredSet(set ?? sets(seed, 1), mode);
  const options = {
    mode,
    seed,
    set: set ?? sets(seed),
    pace,
    sources: checkpoint?.sources ?? carriedIn(inherit),
  };
  check(options);
  const { drive, ...sim } = run(options);
  if (checkpoint) {
    const { v, ticks, moves, banked, age } = checkpoint;
    if (
      v !== 1 ||
      !uint(ticks) ||
      ticks > 36000 ||
      !Array.isArray(moves) ||
      moves.length > ticks ||
      !uint(age) ||
      age > 180 ||
      typeof banked !== 'boolean'
    )
      bad();
    let i = 0;
    for (let t = 1; t <= ticks; t++) drive(moves[i]?.[0] === t ? moves[i++].slice(1) : neutral);
    if (i !== moves.length) bad();
    if (banked) {
      if (!sim.view().bank) bad();
      sim.step({ key: 'bank' });
    }
    sim.pause();
    sim.view().age = age;
  }
  return sim;
}

// Verify every channel by running the strokes, including the actual
// landing mask. Never use a stored score or a stored tempo as proof.
function original(t) {
  if (!validate(t) || t.job !== 'call' || !['take', 'production'].includes(t.set.mode)) bad();
  const { mode, spec: set, sources, pace } = t.set;
  const options = { mode, seed: t.seed, set, sources, pace };
  check(options);
  const sim = run(options);
  for (let i = 1; i <= t.ticks; i++) sim.drive(t.path[i].slice(2, 7));
  if (!sameRecording(t, sim.result().take)) bad();
  return options;
}
export function unpack(t) {
  original(t);
  return { ...t, score: Math.round(100 * quality(t.parts)) };
}
export function replay(t, changed = t.set.spec, { motor, inherit, original: exact } = {}) {
  const src = original(t);
  const set = exact ? src.set : src.set.short ? {...changed,short:true} : changed;
  const opts = { ...src, set, seed: set.seed, sources: carriedIn(exact ? {} : inherit, src.sources) };
  check(opts);
  const sim = run(opts, true);
  const g = sim.view();
  let tape, strokes;
  // A changed production can lose tempo. Re-anchor one bar at a time,
  // after the preceding joint sets the new speed. Include the 46-tick
  // tail at its original length, even on a quicker return.
  function arrange() {
    const first = 4 * g.i;
    const origin = first ? t.anchors[first].tick + tail : 0;
    const end = t.anchors[first + 4].tick + tail;
    const local = (beats, at) => [
      { name: 'start', tick: 0 },
      ...beats.map((b) => ({ name: b.name, tick: b.tick - at })),
    ];
    const anchors = local(t.anchors.slice(first + 1, first + 5), origin);
    const target = local(
      g.beats.map((b) => ({ name: b.name, tick: b.at })),
      g.start
    );
    const path = t.path
      .slice(origin, end + 1)
      .map(([a, dt, ...data], i) => [a - first, a === first ? i : dt, ...data]);
    const events = t.events.filter((e) => anchors.some((a) => a.name === e.anchor));
    tape = retime({ ...t, anchors, path, events, ticks: end - origin }, target);
    strokes = new Map(
      tape.events.map((e) => {
        const tick = target.find((a) => a.name === e.anchor).tick + e.dt;
        const [force, name] = e.name.split('-');
        return [tick + (motor?.lag ?? 0), 1 + names.indexOf(name) + (force === 'firm' ? 4 : 0)];
      })
    );
  }
  return {
    view: sim.view,
    done: sim.done,
    result: sim.result,
    step(input = {}) {
      while (!sim.done()) {
        const tick = g.tickCount + 1 - g.start;
        if (tick === 1) arrange();
        const m = tape.path[tick].slice(2, 6).map(Math.round);
        const code = strokes.get(tick) ?? 0;
        if (code && direction(m[2], m[3]) !== code) {
          const [x, y] = axes[(code - 1) % 4];
          m[2] = x * (code > 4 ? 170 : 90);
          m[3] = y * (code > 4 ? 170 : 90);
        }
        sim.drive([...m, code]);
        if (input.key !== 'skip') break;
      }
    },
  };
}

// Recreate a full recording from the compact input trace.
export function rebuild(seed,set,rows){
  const {mode,spec,pace}=set;
  const sim=run({mode,seed,set:spec,sources:set.sources,pace});
  for(const row of rows)sim.drive(row);
  return sim.result().take;
}
