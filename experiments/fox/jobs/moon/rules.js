import { section, showScore } from '../../sets.js';
import { mulberry32 } from '../../../kit/seed.js';
import { grade, toward } from '../../../kit/curve.js';
import { retime, validate, airFrom, releaseFrom, sameRecording } from '../../take.js';
import { words as W } from '../../text.js';
import * as L from './lesson.js';

export const meta = { id: 'moon', number: 1, parts: ['steady', 'release', 'quiet'], controls: 'drag-hold' };
const { clamp, script, windowAt, sample, record, wind, picture, pictureEnd, IMPACT } = L;
const parts = (t) => ({ steady: t.steady / 40, release: t.release / 40, quiet: t.quiet / 20 });
const anchors = (set) =>
  set.anchors.map((tick, i) => ({
    tick,
    name: !i ? 'start' : set.knocks.includes(tick) ? 'knock'+(set.knocks.indexOf(tick)+1) :
        'wind'+(set.gusts.findIndex(g=>g.at===tick)+1),
  }));

export function sets(seed = 12, n = 1, venue = 'kitchen', hard = false) {
  if (hard) return { ...sets(seed, n, venue), hard: true, motion: 'backwash', crossing: 'switchback',
    cue: 'offbeat', gap: 55, wind: (venue === 'square' ? 1.13 : 1) * 1.12 };
  const kind = n >= 25 ? 2 : n >= 6 ? 1 : 0;
  return {
    seed,
    n,
    venue,
    motion: ['slide', 'sway', 'backwash'][kind],
    crossing: ['near', 'long', 'switchback'][kind],
    cue: ['single', 'double', 'offbeat'][kind],
    passages: 3,
    width: venue === 'loft' ? 0.76 : 1,
    wind: venue === 'square' ? 1.13 : 1,
    gap: Math.round(toward(109, 59, grade(n - 1, 12))),
  };
}
function validRoute(spec,seed) {
  const now=sets(seed,spec.n,spec.venue,spec.hard);
  const old={...now,passages:5+(spec.n>=25?2:spec.n>=6?1:0)+
    Math.floor(2*mulberry32(seed ^ Math.imul(spec.n,397))())};
  return sameRecording(spec,now) || sameRecording(spec,old);
}
function scene(spec, i, pace, seed, copy = false, repeatAnchor = -1) {
  const set = script(2, pace, seed, copy, repeatAnchor);
  // Preserve the seven wind anchors on every telling. Old tapes without
  // a telling number still reconstruct their original 25-second wind.
  if (spec?.tale) {
    if (!Number.isSafeInteger(spec.tale) || spec.tale < 1) throw Error('Bad telling');
    const opening = spec.tale === 1;
    const gentle = pace === 'gentler';
    const draught=spec.draught && spec.tale===2;
    const beat = spec.short ? (opening ? 330 : draught ? 540 : 360)+(gentle?32:0) : (gentle ? 72 : 60) - (spec.tale % 3 === 2 ? 9 : spec.tale % 3 === 0 ? 5 : 0);
    const starts = spec.short ? (opening ? [.9,3.5,6,8.5,10.7,14.1,18.4] :
      [.7,2.6,4.7,7.1,9.9,12.9,16.2]) : opening ? [4, 9, 14, 19, 24, 29, 34] :
      spec.tale % 2 ? [.5,3,5.6,8,10.3,12.8,15] : [.6,3,5.4,8.3,10,12.6,14.7];
    set.tale = spec.tale;
    if (opening && spec.calm) set.calm = true;
    if(draught)set.draught=true;
    set.first = (spec.short ? opening ? 11 : draught ? 9.5 : 7.5 : opening ? 39 : 17) * 60;
    set.knocks = [set.first,set.first+beat,set.first+2*beat];
    set.third = set.knocks[2];
    for (const [k,g] of set.gusts.entries()) {
      g.at = Math.round(starts[k]*60*(draught?1.4:1));
      g.rise = opening && k<2 ? 99 : spec.lead && !k && spec.tale<=3 ? 86 : gentle ? 66 : 51;
      g.peak = g.at + g.rise;
      g.size *= (spec.short && !opening ? .91 : opening && k<2 ? .68 : 1) * (spec.tale%2 ? 1 : -1);
      if (k===6) g.fade = g.fall = Infinity;
      else {
        g.fall = Math.round(starts[k+1]*60*(draught?1.4:1)) + 12;
        g.fade = Math.max(g.peak+23,g.fall-49);
      }
    }
    set.anchors = [0,...set.gusts.map(g=>g.at),...set.knocks].sort((a,b)=>a-b);
    return set;
  }
  if (!spec?.motion) return set;
  set.route = spec;
  const rng = mulberry32((spec.seed + spec.n * 47) ^ Math.imul(i + 1, 817));
  const trick = spec.motion === 'trick';
  const beat = trick ? 48 : spec.cue === 'offbeat' ? 44 + (i % 3) * 8 : set.knocks[1] - set.first;
  set.first = trick ? (spec.quick?552:1104) : spec.passages===3 ? 1392 : set.first;
  set.knocks = [set.first, set.first + beat, set.first + beat * 2];
  set.third = set.knocks[2];
  let last = 0;
  for (const [k, g] of set.gusts.entries()) {
    const double = spec.cue !== 'single' && (k === 4 || (k === 2 && i % 2));
    // On the short tour the turn must be visible before a 600 ms
    // reaction. Keep the double cues and the full hard route.
    const turn = spec.passages===3 && !spec.hard && spec.motion==='backwash';
    const gap = double ? 38 : Math.max(turn ? 80 : 0,spec.gap) + (pace === 'gentler' ? 16 : 0);
    const at = trick
      ? (spec.quick?[16,96,178,260,342,424,506]:[45,201,350,521,630,793,955])[k]
      : [60, 254, 469, 684, 845, 1060, 1270][k] + Math.round((rng() - 0.5) * 26);
    g.at = at + (copy && (k < repeatAnchor - 2 || k > repeatAnchor) ? (k % 2 ? -7 : 8) : 0);
    g.size =
      Math.sign(g.size) * (rng() < 0.47 ? -1 : 1) * Math.min(2.48, Math.abs(g.size) * spec.wind * 0.82);
    g.rise = trick ? (spec.quick?33:44) : Math.min(g.rise, 57);
    g.peak = g.at + g.rise;
    g.fade = k === 6 ? Infinity : g.peak + (trick ? 21 : 37);
    g.fall = k === 6 ? Infinity : g.fade + 48;
    g.arrive = g.peak - 12;
    g.start = Math.max(0, last, g.arrive - gap);
    last = g.peak + 46;
    const distance =
      spec.crossing === 'near' ? 0.96 : spec.crossing === 'long' ? 1.66 : k % 3 === 1 ? 0.58 : 2.03;
    g.window = distance * spec.width * ((i + k) % 2 ? 1 : -1) * (0.78 + 0.22 * rng());
    g.sway = spec.motion === 'sway' ? 0.35 : spec.motion === 'backwash' ? (turn ? -.36 : -.65) * Math.sign(g.window) : 0;
  }
  set.anchors = [0, ...set.gusts.map((g) => g.at), ...set.knocks];
  return set;
}
// After a picture the rod can rest only in the gap before a crossing.
// The seventh picture ends at the catch and the following drop.
export function bankTimes(spec, pace) {
  const set = scene(spec, 0, pace, spec.seed);
  return [...set.gusts.slice(1).map(g => g.start / L.HZ), (set.third + L.DROP) / L.HZ];
}
function pack(t, set, spec, index) {
  const knocks = set.knocks.map((_, i) => ({ name: 'knock', anchor: 'knock' + (i + 1), dt: 0 }));
  return {
    v: 1,
    job: 'moon',
    seed: t.seed,
    set: { pace: t.pace, spec, index, ...(set.timed && { timed: true }), ...(t.regripped && { regripped: true }) },
    hz: 60,
    ticks: t.path.length - 1,
    path: t.path,
    anchors: anchors(set),
    events: [
      ...knocks,
      { name: 'release', anchor: 'knock3', dt: t.lift },
      { name: 'knock', anchor: 'knock3', dt: t.answer },
    ],
    parts: parts(t),
    style: t.wobble,
    passed: t.passed,
  };
}
// A 0.1.0 recording can have a different release score. Rejudge
// the original path, then apply the same geometry checks as a new take.
export function rescore(t) {
  if (!validate(t) || t.job !== 'moon') throw Error('Bad moon');
  const set = scene(t.set.spec, t.set.index, t.set.pace, t.seed);
  set.timed = t.set.timed === true;
  const take = record(set, t.path, t.set.regripped === true);
  const updated = { ...t, parts: parts(take), passed: take.passed };
  unpack(updated);
  return updated;
}
// Expand stored hand positions through the same wind and score functions.
export function expandHand({seed,set,index,pace},hand){
  const g=scene(set,index,pace,seed);
  return hand.map((x,k)=>sample(g,k,x/1000));
}
export function rebuild(seed,set,rows){
  const g=scene(set.spec,set.index,set.pace,seed);
  g.timed=set.timed===true;
  const path=rows.map(([x],i)=>sample(g,i,x/1000));
  return pack(record(g,path,set.regripped===true),g,set.spec,set.index);
}
export function unpack(t) {
  if (!validate(t) || t.job !== 'moon') throw Error('Bad moon');
  if (
    !['standard', 'gentler', 'opening'].includes(t.set.pace) ||
    !Number.isInteger(t.set.index) ||
    t.set.index < 0 ||
    t.set.index > 8
  )
    throw Error('Bad scene');
  const s = scene(t.set.spec, t.set.index, t.set.pace, t.seed);
  if (
    JSON.stringify(anchors(s)) !== JSON.stringify(t.anchors) ||
    t.path.some((p, k) => p.length !== 4 || sample(s, k, p[2])[3] !== p[3] || Math.abs(p[2]) > 5)
  )
    throw Error('Bad path');
  s.timed = t.set.timed === true;
  const take = record(s, t.path, t.set.regripped === true);
  if (take.passed !== t.passed || meta.parts.some((k) => parts(take)[k] !== t.parts[k]))
    throw Error('Bad score');
  return take;
}

export function carried(m) {
  const air = airFrom(m);
  const links = [
    { to: 'bird', label: W.links.breeze, value: air.amplitude, from: m.marks.drift },
    { to: 'bird', label: W.links.beat, value: air.offsets[3], from: m.marks.end },
    { to: 'bite', label: W.links.drop, value: releaseFrom(m), from: m.marks.end },
    { to: 'call', label: W.links.moon, value: releaseFrom(m), from: m.marks.end },
    { to: 'call', label: W.links.drum, value: air.offsets[3], from: m.marks.end },
    { to: 'street', label: W.links.wobble, value: Math.round(air.amplitude * 10000) / 10000, from: m.marks.drift },
    { to: 'answer', label: W.links.reply, value: m.knocks[3], from: m.marks.end },
    { to: 'night', label: W.links.lean, value: m.bias, from: m.marks.drift },
  ];
  return m.flourishes?.length ? links.map(link=>({...link,
    flourishes:m.flourishes.map(({n,side})=>({n,side}))})) : links;
}

export function replay(t, changed = t.set.spec, { original = false, motor } = {}) {
  const src = unpack(t);
  const peak = src.path[src.peak];
  const set = scene(changed, t.set.index, t.set.pace, changed?.seed ?? t.seed, !original, peak[3] ? peak[0] : -1);
  set.timed = t.set.timed === true;
  const timed = retime(t, anchors(set));
  const path = timed.path.map((p, k) => {
    if (!motor) return sample(set, k, p[2]);
    for (const f of motor.flourishes??[]) {
      const i=k-set.gusts[f.n-1].at;
      if (i>=0 && i<f.offsets.length) return sample(set,k,Math.max(-5,Math.min(5,p[2]+f.offsets[i])));
    }
    const prior = timed.path[Math.max(0, k - motor.lag)];
    const lean = (motor.style[0] ?? 0) - src.wobble.bias;
    const pose=sample(set,k,prior[2]+7*motor.offset(k)+lean);
    const bit=motor.stretch;
    if (!bit) return pose;
    const i=k-bit.start;
    if (i<0 || i>=bit.hand.length) return pose;
    const mix=.8*Math.min(1,i/12,(bit.hand.length-i)/9);
    const corrected=sample(set,k,pose[2]*(1-mix)+bit.hand[i]*mix);
    return Math.abs(corrected[3])<Math.abs(pose[3]) ? corrected : pose;
  });
  if (motor) for (let i = 0; i < motor.lag; i++) path.push(sample(set, path.length, path.at(-1)[2]));
  const g = { phase: 'handoff', step: 2, set, current: src, copy: record(set, path), t: 0, path: src.path };
  return {
    view: () => g,
    done: () => g.phase === 'end',
    result: () => g.copy,
    rewind(inline = false) { g.t = 0; g.phase = inline ? 'copy' : 'handoff'; },
    step(input = {}) {
      if (input.key === 'skip' && g.phase === 'copy') g.t = L.skipTo(g);
      L.tick(g);
    },
  };
}
const empty = () => ({ steady: 0, release: 0, quiet: 0 });
export function create({
  mode = 'take',
  seed = 12,
  set = null,
  pace = 'standard',
  checkpoint,
  practice = false,
} = {}) {
  const prod = mode === 'production',
    trick = mode === 'trick',
    learn = mode === 'learn';
  const spec = prod ? set || sets(seed, 1) : trick ? { ...sets(seed, 10), motion: 'trick', gap: 67, ...(!checkpoint||checkpoint.set?.quick?{quick:true}:{}) } : mode==='take' && set?.tale ? (checkpoint ? set : {...set,short:true}) : null;
  const g = L.create(pace, seed);
  if (learn && practice) L.lesson(g, 1, pace);
  let index = 0,
    streak = 0,
    best = 0,
    work = 0,
    ticks = 0,
    credited = 0,
    hits = 0,
    attempts = 0,
    finished = false;
  let top = null,
    total = empty(),
    wasDown = false,
    clock = 0;
  function prepare() {
    if (!learn) {
      L.lesson(g, 2, pace);
      g.set = scene(spec, index, pace, seed);
      g.set.timed = (mode === 'take'||mode==='trick') && (!checkpoint?.top || checkpoint.top.set.timed === true);
      g.wait = 0;
    }
    g.mode = mode;
    g.index = index;
    g.tickCount = ticks;
    g.attempted = attempts;
    g.streak = streak;
    g.work = work;
    g.bank = prod && attempts > 0;
    g.rest = false;
    g.lastBeat = null;
  }
  prepare();
  function checkpointData() {
    return {
      mode,
      seed,
      set: spec,
      pace,
      index,
      streak,
      best,
      work,
      ticks,
      credited,
      hits,
      attempts,
      total,
      top,
      step: g.step,
      phase: g.phase,
      t: g.t,
      path: g.path,
      grace: g.grace,
      wait: g.wait,
      regripped: g.regripped,
      lastBeat: g.lastBeat,
      ...(prod ? {sections:g.sections, absent:g.absent} : {}),
    };
  }
  if (checkpoint) {
    const c = checkpoint;
    if (
      ![c.index, c.ticks, c.step, c.t, c.hits, c.attempts, c.streak, c.best].every(
        (v) => Number.isSafeInteger(v) && v >= 0
      ) ||
      !(c.work >= 0 && c.work < 1e7) ||
      c.t > 5500 ||
      !['ready', 'hold', 'drop', 'practice', 'score'].includes(c.phase) ||
      !Array.isArray(c.path) ||
      c.path.length > 5500 ||
      c.step > 2 ||
      !c.total ||
      !meta.parts.every((k) => Number.isFinite(c.total[k])) ||
      (c.top && !validate(c.top))
    )
      throw Error('Bad checkpoint');
    if (
      !['standard', 'gentler', 'opening'].includes(pace) ||
      !Number.isInteger(seed) ||
      seed < 0 ||
      (learn ? c.step > 1 : c.step !== 2) ||
      (c.phase === 'drop' && c.t >= L.DROP) ||
      (c.phase === 'score' && (prod || trick || learn)) ||
      (c.phase === 'practice' && !learn) ||
      (!c.step && c.t >= 1200) ||
      (prod &&
        (!set ||
          c.index >= spec.passages ||
          !validRoute(spec,seed)))
    )
      throw Error('Bad scene');
    if (c.top) unpack(c.top);
    ({ index, streak, best, work, ticks, hits, attempts, total, top } = c);
    // Saves made before 0.3 have no clock for completed crossings.
    credited = c.credited ?? Math.min(ticks, index * 28 * 60);
    if (!Number.isSafeInteger(credited) || credited < 0 || credited > ticks) throw Error('Bad credit');
    prepare();
    clock = g.tickCount = ticks;
    if (prod) {
      if (c.sections && (!Array.isArray(c.sections) || c.sections.length !== attempts ||
        c.sections.some(r=>!Number.isFinite(r?.score) || r.score<0 || r.score>1))) throw Error('Bad rings');
      g.sections = c.sections?.slice() ?? [];
      g.absent = !!c.absent;
    }
    if (learn) L.lesson(g, c.step, pace);
    if (
      c.path.some(
        (p, k) =>
          !Array.isArray(p) ||
          p.length !== 4 ||
          !Number.isFinite(p[2]) ||
          sample(g.set, k, p[2]).some((n, j) => n !== p[j])
      )
    )
      throw Error('Bad sample');
    if (
      c.grace &&
      (!Number.isInteger(c.grace) ||
        c.grace < 1 ||
        c.grace > L.HZ ||
        mode !== 'take' ||
        c.phase !== 'ready' ||
        !c.path.length ||
        c.t >= g.set.first ||
        c.regripped)
    )
      throw Error('Bad release');
    Object.assign(g, {
      grace: c.grace || 0,
      wait: Number.isSafeInteger(c.wait) && c.wait > 0 ? c.wait : 0,
      regripped: c.regripped === true,
      t: c.t,
      path: c.path,
      phase: c.phase === 'hold' ? 'ready' : c.phase,
      lastBeat: c.lastBeat,
    });
    g.rest = prod && g.set.gusts.some((v) => g.t >= v.start && g.t < v.arrive);
    g.bank = prod && attempts > 0 && (g.rest || !g.path.length);
    if (g.phase === 'ready') {
      if (g.t !== Math.max(0, g.path.length - 1)) throw Error('Bad tick');
    } else {
      if (!g.path.length || !g.step) throw Error('Bad drop');
      g.current = record(g.set, g.path, g.regripped);
      // The on-screen recording is authoritative on a scored card.
      // Never teach a missing or stale copy from another try.
      if (g.phase === 'score') {
        const scored = pack(g.current, g.set, spec, index);
        if (sameRecording(top, scored)) g.path = g.current.path = top.path;
        else top = scored;
      }
      finished = ['score', 'practice'].includes(g.phase);
    }
  }
  function beat() {
    const gust = g.set.gusts.find((v) => pictureEnd(v) === g.t);
    if (!gust) return;
    g.attempted = ++attempts;
    const span = g.path.slice(gust.peak - 4, gust.peak + 29);
    const close = span.filter((p) => Math.abs(p[3]) <= 0.9).length;
    const settled = span.filter((p, i) => i && Math.abs(p[3] - span[i - 1][3]) < 0.092).length;
    const ok = !g.absent && picture(gust, g.path) && close >= 18 && settled >= 21;
    streak = ok ? streak + 1 : 0;
    const accuracy = span.reduce((s, p) => s + clamp(1 - Math.abs(p[3]) / 1.1), 0) / span.length;
    if (prod) section(g, ok, {steady: accuracy, release: close/span.length, quiet: settled/(span.length-1)});
    if (ok) {
      hits++;
      total.steady += accuracy;
      total.release += close / span.length;
      total.quiet += settled / (span.length - 1);
      work += accuracy * (1 + Math.sqrt(streak) / 2);
    }
    best = Math.max(streak, best);
    g.lastBeat = { ok, at: g.t };
  }
  // Use the actual credit rule for an immediate bank and its live quote.
  function credit(bank) {
    const length = Math.min(g.path.length, g.set.third);
    let faced = 0, shown = 0, inside = 0;
    for (const gust of g.set.gusts) if (pictureEnd(gust) < length) {
      faced++;
      if (picture(gust, g.path, length - 1)) shown++;
    }
    for (let i = 0; i < length; i++) if (Math.abs(g.path[i][3]) <= L.LIMIT) inside++;
    return shown && shown * 2 >= faced && inside * 2 >= length
      ? Math.min(ticks, credited + length + (bank ? 0 : L.DROP)) : credited;
  }
  function preview() {
    const now = credit(true);
    const next = g.set.gusts.find(v => pictureEnd(v) > g.t);
    const span = next ? pictureEnd(next) : g.set.third;
    const more = next ? 1 + Math.sqrt(streak + 1) / 2 : 0;
    return { now: now / 60, work: now ? work : 0, best,
      then: (credited + span) / 60, expected: work + more, streak: Math.max(best, streak + Number(!!next)) };
  }
  function complete(bank = false) {
    const t = g.current;
    if (t && !learn && !bank) {
      const candidate = pack(t, g.set, spec, index);
      if (t.passed && (!top || t.score > Math.round(40 * top.parts.steady + 40 * top.parts.release + 20 * top.parts.quiet))) top = candidate;
      if (!prod) top = candidate;

      if (!t.caught) streak = 0;

    }
    // A stray hit followed by an abandoned rod cannot buy minutes of pay.
    // Credit time only on a followed route, up to the third knock. Banking
    // part way through counts only pictures the player has already faced.
    if (prod && g.path.length) credited = credit(bank);
    if (prod && !bank && ++index < spec.passages) {
      prepare();
      return;
    }
    finished = true;
    if (prod) g.phase = 'banked';
  }
  function step(input = {}) {
    if (finished) return;
    if (prod && !ticks && !input.down && g.phase === 'ready') return;
    g.tickCount = ++clock;
    if (prod && g.bank && input.key === 'bank') return complete(true);
    const hand = (clamp(input.x ?? 0.5) - 0.5) * 10;
    if (g.phase === 'ready') {
      if (!input.down && !(prod && index && !g.path.length)) {
        if (g.grace) L.tick(g);
        return;
      }
      L.grip(g, pace);
    }
    ticks++;
    if (prod) g.absent = !input.down;
    if (g.phase === 'hold' && !input.down && wasDown && (!prod || g.t >= g.set.third - g.set.tolerance)) {
      L.lift(g, hand);
    } else {
      L.tick(g, prod && !input.down ? 0 : hand);
      if (g.phase === 'ready' && input.down) L.grip(g, pace);
      if ((prod || trick) && g.phase === 'hold') beat();
    }
    wasDown = !!input.down;
    g.streak = streak;
    g.work = work;
    g.rest=false;
    if(g.phase==='hold'||g.phase==='ready')for(const v of g.set.gusts){
      if(g.t>=v.start && g.t<v.arrive){g.rest=true;break;}
    }
    g.bank = prod && g.rest && attempts > 0;
    if (g.phase === 'practice' || g.phase === 'score') complete();
  }
  function result() {
    const t = g.current;
    const scores = prod
      ? Object.fromEntries(meta.parts.map((k) => [k, total[k] / Math.max(1, attempts)]))
      : t
        ? parts(t)
        : empty();
    const passed = prod ? hits > 0 && hits >= attempts * 0.6 : !!t?.passed;
    return {
      mode,
      passed,
      parts: scores,
      take: top,
      seconds: ticks / 60,
      work: prod ? work : 0,
      banked: prod && credited ? work : 0,
      creditedSeconds: credited / 60,
      streak: best,
      hits,
      attempts,
      ...(g.sections?.length === attempts ? showScore(g, meta.parts) : {}),
      band: trick && passed ? (t.score >= 90 ? 3 : t.score >= 74 ? 2 : 1) : 0,
    };
  }
  return {
    step,
    view: () => g,
    done: () => finished,
    result,
    checkpoint: checkpointData,
    preview,
    settle() { if (prod && !finished) complete(true); return result(); },
    // A down and up can land between the same two animation frames.
    grip() {
      if (!finished && g.phase === 'ready') {
        L.grip(g, pace);
        wasDown = true;
      }
    },
    pause: () => {
      L.pause(g);
      wasDown = false;
    },
  };
}

function player(lag, noise, delay, bias = 0, shake = false) {
  return (sim) => {
    const g = sim.view(),
      t = g.t + 1,
      s = g.set;
    const at = t + 18 - lag;
    const x =
      windowAt(s, at) -
      wind(s, at) +
      bias +
      (shake
        ? t % 12 < 6
          ? -0.15
          : 0.15
        : noise * (0.66 * Math.sin(0.241 * t) + 0.34 * Math.sin(0.513 * t)));
    return { x: clamp(0.5 + x / 10), y: 0.5, down: !g.step || g.t < s.third + delay };
  };
}
export const bots = {
  careful: player(15, 0.06, 6),
  sloppy: player(43, 0.48, 15),
  retry: player(15, 0.31, 6),
  still: (sim) => ({ x: 0.5, y: 0.5, down: sim.view().t < sim.view().set.third }),
  repeat: (sim) => ({
    x: 0.5 + 0.2 * Math.sin((sim.view().t * Math.PI) / 105),
    y: 0.5,
    down: sim.view().t < sim.view().set.third,
  }),
  primary: (sim) => ({ x: 0.5, y: 0.5, down: sim.view().tickCount % 60 < 6 }),
  styles: [player(18, 0, 0, -0.4), player(18, 0, 0, 0.4)],
  isolate: {
    steady: [player(18, 0, 0, -0.43), player(18, 0, 0)],
    release: [player(18, 0, -13), player(18, 0, 0)],
    quiet: [player(18, 0, 0, 0, true), player(18, 0, 0, 0.15)],
  },
};
