// Proves the rules of Fix-It Stall: node experiments/fixit/bots.mjs
// Bots play through the same input interface the page uses (down/move/up in object-local units), one step per tick,
// with finger speeds capped at what a thumb can do (moves.js SKILLS). Exits non-zero when a claim fails.
import { isDeepStrictEqual } from 'node:util';
import { create, dailySeed, dailyJobs, dailyOptions, DAILY_STEADY_FROM, step, input, guide, rand, stars, chooseTicket, selectLane, callNext, HURRY_WAIT, HURRY_TIP, SKIP_COST, goalState, DT, KINDS, TUTOR, PATIENCE, LEVELS, HIT, RAMP, TWO_PATIENCE, THREAD_UP, THREAD_EYE, COIN, SEAM_POINTS } from './sim.js';
import { ghost, plan, SKILLS, THUMB_MAX } from './moves.js';
import { drawGhost } from './art.js';
import { MAP, COUNT, INTRO, BUSY_END, OPEN_ORDER, levelDef, goalLine, canAssist, levelReward, RIVAL, makeRival, stepRival, raceText, raceFrom, RACE_FLOOR, raceTicksText, raceLinkText, RACE_HEARTS, RACE_HZ } from './levels.js';

let failed = 0;
function claim(ok, text) { console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); if (!ok) failed++; }

// A skilled bot: wait its reaction time on every new job, then play the plan from the job's guide; if the
// plan runs out before the job is done, pause briefly and plan again from the job's current state.
// calls: how the bot treats a hurried customer in the queue (the queue choice). 'smart' calls a hurried customer up
// past a calm one once it has seen them for its reaction time, 'fifo' never calls, 'wrong' calls the calm one past a
// hurried one. A skilled player is 'smart' unless told otherwise.
function skilled(skill, calls = 'smart') {
  const playJob = s => {
    const steps = [...Array(Math.round(skill.react / DT)).fill(null), ...plan(guide(s.rep), skill, [50, 110], Math.round(skill.react / DT) * DT)];
    return { steps, again: () => [...Array(Math.round(0.15 / DT)).fill(null), ...plan(guide(s.rep), skill, [50, 50], Math.round(0.15 / DT) * DT)] };
  };
  playJob.usesTickets = true; playJob.calls = calls; playJob.react = skill.react;
  return playJob;
}
// A skilled bot with a human wobble: each job its reaction time and finger speed vary (react x0.75..1.25, speed
// x0.9..1.1), drawn from its own seed, so a level can be played many slightly different ways.
function noisy(skill, seed, calls = 'smart') {
  const box = { r: seed * 7 + 3 };
  const playJob = s => {
    const k = { ...skill, react: skill.react * (0.75 + 0.5 * rand(box)), speed: skill.speed * (0.9 + 0.2 * rand(box)) };
    return skilled(k)(s);
  };
  playJob.usesTickets = true; playJob.calls = calls; playJob.react = skill.react;
  return playJob;
}
// A bot that never touches anything.
const idle = () => ({ steps: [], again: () => Array(60).fill(null) });
// A bot that scribbles: random taps and short random drags over the bench box, from its own seed.
function scribbler(seed) {
  const box = { r: seed };
  const scribble = () => {
    const out = [...Array(Math.round(0.3 / DT)).fill(null)];
    let x = 10 + rand(box) * 80, y = 10 + rand(box) * 80;
    out.push({ type: 'down', x, y });
    const n = Math.floor(rand(box) * 25);
    const vx = (rand(box) - 0.5) * 6, vy = (rand(box) - 0.5) * 6;
    for (let i = 0; i < n; i++) { x += vx; y += vy; out.push({ type: 'move', x, y }); }
    out.push({ type: 'up', x, y });
    return out;
  };
  return () => ({ steps: scribble(), again: scribble });
}

// Plays one shift to its end. Returns the sim and what the bot did.
function play(opts, policy, maxSeconds = 400) {
  const s = create(opts);
  let rep = null, steps = [], i = 0, ctl = null, down = false, maxSpeed = 0, last = null;
  const times = {};
  let started = 0, firstLoss = null;
  const paid = [];
  while (!s.over && s.t < maxSeconds) {
    if (s.rep !== rep) {
      if (rep && rep.done) (times[rep.kind] ??= []).push(s.t - started);
      if (down) { input(s, { type: 'up', x: last.x, y: last.y }); down = false; }
      rep = s.rep; started = s.t; ctl = policy(s); steps = ctl.steps; i = 0; last = null;
    }
    if (s.hurry && policy.calls && policy.calls !== 'fifo' && s.queue.length > 1) {
      const [a, b] = s.queue, seen = q => q.hurry && q.waitFull - q.wait >= policy.react;
      if (policy.calls === 'smart' ? !a.hurry && b.hurry && seen(b) : a.hurry && !b.hurry && seen(a)) callNext(s, 1);
    }
    if (s.choosing && policy.usesTickets && i === Math.round(0.35 / DT)) {
      chooseTicket(s, s.stepN);
      ctl = policy(s); steps = ctl.steps; i = 0;
    }
    if (s.choosing && policy.usesTickets) {
      i++;
    } else if (s.phase === 'work') {
      if (i >= steps.length) { if (down) { input(s, { type: 'up', x: last.x, y: last.y }); down = false; } steps = ctl.again(); i = 0; }
      const st = steps[i++];
      if (st) {
        if (st.type === 'move' && last) maxSpeed = Math.max(maxSpeed, Math.hypot(st.x - last.x, st.y - last.y) / DT);
        input(s, st); last = st; down = st.type !== 'up';
      }
    }
    step(s);
    if (firstLoss === null && s.events.some(e => e.e === 'lost')) firstLoss = s.clock;
    for (const e of s.events) if (e.e === 'paid') paid.push(e);
    s.events.length = 0;
  }
  if (rep && rep.done && !times[rep.kind]?.includes(s.t - started)) (times[rep.kind] ??= []).push(s.t - started);
  return { s, times, maxSpeed, firstLoss, paid };
}
const ALL = { unlocked: KINDS };
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const median = a => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : NaN; };

const t0 = Date.now();
if (process.argv.includes('--calibrate')) { calibrate(); process.exit(0); }
const TOP = (LEVELS - 1) * RAMP; // the shift clock where the hardest level begins

// The opening teaches one motion, then mixes it with the next two jobs.
const opening = MAP.slice(0, 3);
claim(opening[0].goal.fix === 3 && !goalState(create({ lv: opening[0] })).safe,
  'three bells finish the first lesson and a single walk-off allows another try');
claim(opening[1].goal.fix === 6 && opening[2].goal.list?.length === 6,
  'the next two lessons mix new and familiar jobs over six customers');
claim(goalLine(opening[2].goal).includes('One walk-off ends the level'),
  'the set-list briefing names the consequence of losing a customer');

// Phone gestures observed before reading the move plans.
{
  const pin = create({ only: 'pin' });
  input(pin, { type: 'down', x: 50, y: 45 });
  input(pin, { type: 'move', x: 50, y: -3 });
  input(pin, { type: 'up', x: 50, y: -3 });
  claim(pin.served === 1, 'a full upward swipe extracts the pin even if lifted before the next tick');
  const partial = create({ only: 'pin' });
  input(partial, { type: 'down', x: 50, y: 45 });
  input(partial, { type: 'move', x: 50, y: 25 });
  for (let i = 0; i < 20; i++) step(partial);
  input(partial, { type: 'up', x: 50, y: 25 });
  for (let i = 0; i < 90; i++) step(partial);
  claim(partial.rep.p === 0 && partial.served === 0, 'the progress ring empties when a partly lifted pin slides back');
  const canceled = create({ only: 'pin' });
  input(canceled, { type: 'down', x: 50, y: 45 });
  input(canceled, { type: 'move', x: 50, y: -3 });
  input(canceled, { type: 'cancel', x: 50, y: -3 });
  claim(canceled.served === 0, 'a canceled fast pull earns no repair');

  const door = create({ only: 'oil' });
  for (let i = 0; i < 60 && guide(door.rep).open < 0.7; i++) step(door);
  const oilGuide = guide(door.rep);
  input(door, { type: 'down', x: 72, y: 80 });
  const afterDrop = guide(door.rep);
  claim(ghost(oilGuide, 0).press && !ghost(afterDrop, 0).press,
    'the oil-can cue turns off as soon as its drop lands, including while the door remains wide open');
  claim(oilGuide.ready && oilGuide.at[0] === door.rep.cx && oilGuide.at[1] === door.rep.cy, 'the timing demonstration lands on the ready oil can');

  const jacket = create({ only: 'zip' });
  input(jacket, { type: 'down', x: 50, y: 95 });
  input(jacket, { type: 'move', x: 50, y: 35 });
  for (let i = 0; i < 30; i++) step(jacket);
  const snag = guide(jacket.rep);
  const lines = [];
  const pen = new Proxy({ lineTo: (x, y) => lines.push([x, y]) }, { get: (obj, key) => obj[key] ?? (() => {}) });
  drawGhost(pen, snag, 0.5, 1);
  const left = ghost(snag, 0.3375).p, right = ghost(snag, 0.1125).p;
  claim(snag.stuck && left[1] === right[1] && right[0] - left[0] >= 10, 'a blocked zipper shows a lateral wiggle');
  claim(!lines.some(([, y]) => y === snag.top), 'a blocked zipper no longer draws the upward trail to the collar');

  // Middle and late game audit: the toy car and the needle only work if the finger stays down, but the demonstration
  // showed a plain drag, so touch players let go early. The demonstration now shows the hold clock at the end of the drag.
  for (const kind of ['spring', 'thread']) {
    const arcs = [], gd = guide(create({ only: kind }).rep);
    const meter = new Proxy({ arc: (x, y, r) => arcs.push(r) }, { get: (obj, key) => obj[key] ?? (() => {}) });
    drawGhost(meter, gd, 1.8 * 0.8, 1);
    claim(arcs.includes(4.6), `the ${kind} demonstration shows that the finger must stay down at the end`);
  }

  // Open items 2026-11-24: touch players pressed the drawn thread tip (or the tile pen's nozzle) and dragged it onto the
  // target, which missed: only the knob or pen body took hold, and the thread's tip stood 26 units right of the thumb.
  // Now a press anywhere on the thread or pen takes hold, and the tip stands straight above the thumb.
  {
    const needle = create({ only: 'thread' }), r = needle.rep;
    input(needle, { type: 'down', x: r.tx, y: r.ty });
    claim(r.grab, 'a press on the drawn thread tip takes hold of the thread');
    input(needle, { type: 'up', x: r.tx, y: r.ty });
    const below = create({ only: 'thread' }), b = below.rep;
    input(below, { type: 'down', x: b.tx, y: b.ty + THREAD_UP });
    for (let i = 0; i < 40; i++) { input(below, { type: 'move', x: 64, y: b.ey + THREAD_UP }); step(below); }
    for (let i = 0; i < 120 && !below.served; i++) { input(below, { type: 'move', x: 64, y: b.ey + THREAD_UP }); step(below); }
    claim(below.served === 1, 'holding the thumb straight below the needle eye threads it');
    const wide = create({ only: 'thread' }), w = wide.rep;
    input(wide, { type: 'down', x: w.tx, y: w.ty + THREAD_UP });
    for (let i = 0; i < 160 && !wide.served; i++) { input(wide, { type: 'move', x: 57, y: w.ey + THREAD_UP }); step(wide); }
    claim(wide.served === 1, 'a tip held 7 units beside the swaying eye still goes through');
    const g = guide(create({ only: 'thread' }).rep);
    claim(g.to[0] === g.eye[0] && g.to[1] - g.eye[1] - THREAD_EYE >= 16, `the thumb holds ${g.to[1] - g.eye[1] - THREAD_EYE} units below the eye's catch ring, not on it`);
    const tile = create({ only: 'trace' }), t = tile.rep, [nx, ny] = t.samples[0];
    input(tile, { type: 'down', x: nx, y: ny });
    claim(t.grab, 'a press on the tile pen nozzle takes hold of the pen');
  }

  // Open items 2026-11-24: on two-repair jobs the first circle round the screw was sometimes ignored. Reproduced: when the
  // first repair ends with the finger still down (rubbing, sewing, sliding, holding), the sim blocked that finger until it
  // lifted, so a circle that went straight on did nothing. A fresh circle after lifting worked in every case tried.
  {
    const twoStep = kind => {
      const s = create({ seed: 1, unlocked: KINDS, only: kind, two: 1, golden: 0 });
      let steps = plan(guide(s.rep), { ...SKILLS.average, react: 0 }), i = 0, last = null;
      for (let n = 0; n < 1800 && s.stepN === 0; n++) {
        if (i >= steps.length) { steps = plan(guide(s.rep), { ...SKILLS.average, react: 0 }, [50, 50]); i = 0; }
        const st = steps[i++];
        if (st) { input(s, st); last = st; }
        step(s);
      }
      return { s, last };
    };
    let carried = 0, tried = 0;
    for (const kind of ['rub', 'sew', 'balance', 'sharpen', 'glue', 'zip']) {
      const { s, last } = twoStep(kind);
      if (s.stepN !== 1 || !s.finger.down) continue;
      tried++;
      const { cx, cy } = s.rep;
      for (let i = 1; i <= 10; i++) { input(s, { type: 'move', x: last.x + (cx + 20 - last.x) * i / 10, y: last.y + (cy - last.y) * i / 10 }); step(s); }
      for (let i = 1; i <= 36; i++) { input(s, { type: 'move', x: cx + 20 * Math.cos(i * Math.PI / 12), y: cy + 20 * Math.sin(i * Math.PI / 12) }); step(s); }
      if (s.rep.p >= 0.25) carried++;
    }
    claim(tried >= 4 && carried === tried, `a circle that goes straight on from the first repair turns the screw (${carried} of ${tried})`);
    // ...but a finger left down from the last customer still does nothing to the next customer's job until it lifts.
    const s = create({ seed: 2, unlocked: KINDS, only: 'sharpen', two: 0, golden: 0 });
    const g = guide(s.rep);
    input(s, { type: 'down', x: g.from[0], y: g.from[1] });
    for (let i = 0; i < 600 && s.served === 0; i++) { input(s, { type: 'move', x: i % 20 < 10 ? g.from[0] : g.to[0], y: g.from[1] }); step(s); }
    for (let i = 0; i < 60; i++) step(s);
    for (let i = 0; i < 60; i++) { input(s, { type: 'move', x: i % 20 < 10 ? g.from[0] : g.to[0], y: g.from[1] }); step(s); }
    claim(s.served === 1 && s.rep.best === 0, 'a finger still down from the last customer does nothing to the next job until it lifts');
  }

  // The teddy's seam has corners to follow (2026-12-02). Before, the needle took the nearest seam point anywhere ahead of
  // it, so a finger held at the seam's far end, or dragged straight down its middle, sewed the whole teddy.
  {
    const sew = (path, every) => { // press at path[0], visit the rest (every: units between move events), then hold 3 s
      const s = create({ seed: 1, unlocked: KINDS, only: 'sew', two: 0, golden: 0 });
      input(s, { type: 'down', x: path[0][0], y: path[0][1] });
      for (let i = 1; i < path.length; i++) {
        const [ax, ay] = path[i - 1], [bx, by] = path[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / every));
        for (let j = 1; j <= n; j++) { input(s, { type: 'move', x: ax + (bx - ax) * j / n, y: ay + (by - ay) * j / n }); step(s); }
      }
      for (let i = 0; i < 180 && !s.served; i++) step(s);
      return s.served ? 1 : s.rep.p;
    };
    const P = SEAM_POINTS, inward = d => P.map((p, i) => i === 0 || i === P.length - 1 ? p : [p[0] + (p[0] > 50 ? -d : d), p[1]]);
    const hold = sew([P[0], P.at(-1)], 999), straight = sew([P[0], [50, 46], [50, 82]], 1);
    const sparse = sew(P, 999), dense = sew(P, 1), cut = sew(inward(4), 1);
    console.log(`sew: hold at the end ${hold.toFixed(2)}, straight down the middle ${straight.toFixed(2)}, corners sparse ${sparse}, dense ${dense}, corners cut by 4 ${cut}`);
    claim(hold < 0.4 && straight < 0.4 && sparse === 1 && dense === 1 && cut === 1, `the teddy is sewn by following its corners (one move per corner or one per unit; cut by 4 units still counts), not by holding at the far end (${hold.toFixed(2)}) or dragging straight down its middle (${straight.toFixed(2)})`);
  }

  // Middle and late game audit: in both browsers the clock hand stopped just short of the star after the finger was lifted
  // on it, and needed a second push. A release within 20 degrees of the star now finishes the turn.
  {
    const clock = create({ only: 'clock' }), r = clock.rep, at = a => [r.cx + 30 * Math.cos(a * Math.PI / 180), r.cy + 30 * Math.sin(a * Math.PI / 180)];
    let a = r.hand;
    input(clock, { type: 'down', x: at(a)[0], y: at(a)[1] });
    while (a < r.target - 18) { a = Math.min(r.target - 18, a + 4); input(clock, { type: 'move', x: at(a)[0], y: at(a)[1] }); step(clock); }
    input(clock, { type: 'up', x: at(a)[0], y: at(a)[1] });
    for (let i = 0; i < 90; i++) step(clock);
    claim(clock.served === 1, 'lifting the finger just short of the clock star still sets the clock');
    const early = create({ only: 'clock' }), e = early.rep;
    let b = e.hand;
    const on = d => [e.cx + 30 * Math.cos(d * Math.PI / 180), e.cy + 30 * Math.sin(d * Math.PI / 180)];
    input(early, { type: 'down', x: on(b)[0], y: on(b)[1] });
    while (b < e.target - 60) { b = Math.min(e.target - 60, b + 4); input(early, { type: 'move', x: on(b)[0], y: on(b)[1] }); step(early); }
    input(early, { type: 'up', x: on(b)[0], y: on(b)[1] });
    for (let i = 0; i < 90; i++) step(early);
    claim(early.served === 0, 'lifting the finger well before the clock star does not set it');
  }

  const scale = create({ only: 'balance' }), g = guide(scale.rep);
  const approach = ghost(g, 0.25), holding = ghost(g, 1.2), stillHolding = ghost(g, 1.5);
  input(scale, { type: 'down', x: g.from[0], y: g.from[1] });
  input(scale, { type: 'move', x: g.targets[0], y: g.from[1] });
  for (let i = 0; i < 22; i++) step(scale);
  claim(approach.p[0] !== holding.p[0] && holding.p[0] === g.targets[0] && holding.press && stillHolding.press &&
    holding.p[0] === stillHolding.p[0] && scale.rep.grab && scale.rep.dwell > 0, 'the scale shows sliding and then staying pressed on the mark');
  const bell = create({ only: 'screw' }).rep, circle = guide(bell);
  const sweep = [0, 0.225, 0.45, 0.675].map(t => ghost(circle, t).p);
  claim(circle.type === 'circle' && sweep.every(([x, y]) => Math.abs(Math.hypot(x - bell.cx, y - bell.cy) - circle.r) < 1e-8) &&
    sweep[0][0] > bell.cx && sweep[2][0] < bell.cx && sweep[1][1] > bell.cy && sweep[3][1] < bell.cy,
  'the bell demonstrates a circle centered on the screw');
}

const setList = create({ lv: opening[2], hearts: 4 });
claim(setList.maxHearts === 1 && setList.hearts === 1,
  'the hearts on a set-list job show the one walk-off allowed before failure');

// 1. Determinism: the same seed and the same inputs give the same shift, for a skilled bot and a scribbler.
for (const [name, pol] of [['competent', skilled(SKILLS.competent)], ['scribbler', scribbler(9)]]) {
  const a = play({ seed: 1234, ...ALL }, pol).s, b = play({ seed: 1234, ...ALL }, name === 'scribbler' ? scribbler(9) : pol).s;
  claim(JSON.stringify([a.log, a.coins, a.t, a.r]) === JSON.stringify([b.log, b.coins, b.t, b.r]), `deterministic: ${name} plays seed 1234 the same twice (${a.served} served, ${a.coins} coins)`);
}
{ const a = create({ seed: 5, ...ALL }), b = create({ seed: 6, ...ALL }); claim(JSON.stringify(a.queue) !== JSON.stringify(b.queue), 'different seeds give different queues'); }
// The daily stall's promise: the same seed brings the same customers with the same jobs whoever plays it.
{
  const daily = { seed: 2026, ...ALL, two: true, hearts: 99 };
  // (whether a customer also brings a second repair still follows the level when they step up, which is time)
  const seen = pol => play(daily, pol).s.log.map(l => l.kind.split('+')[0]);
  const a = seen(skilled(SKILLS.expert)), b = seen(skilled(SKILLS.slow)), n = Math.min(a.length, b.length);
  claim(n >= 10 && a.slice(0, n).every((k, i) => k === b[i]), `same seed, any speed: an expert and a slow bot meet the same ${n} objects in the same order`);
}
// From DAILY_STEADY_FROM the second repairs are the same too (lab-2de). Before it, the daily is made as it always was.
{
  const whole = (date, pol) => play({ ...dailyOptions(date), hearts: 99, day: 90 }, pol).s.log.map(l => l.kind);
  const days = (from, k) => Array.from({ length: k }, (_, i) => new Date(Date.parse(from + 'T00:00:00Z') + i * 864e5).toISOString().slice(0, 10));
  const differ = dates => dates.filter(d => { const a = whole(d, skilled(SKILLS.expert)), b = whole(d, skilled(SKILLS.slow)), c = whole(d, skilled(SKILLS.average)), n = Math.min(a.length, b.length), m = Math.min(a.length, c.length); return !(a.slice(0, n).every((k, i) => k === b[i]) && a.slice(0, m).every((k, i) => k === c[i])); }).length;
  const after = days(DAILY_STEADY_FROM, 8), before = days('2026-12-16', 8), old = differ(before), now = differ(after);
  claim(now === 0 && old > 0, `from ${DAILY_STEADY_FROM} slow, average and expert bots meet the same jobs, second repairs included (${now} of ${after.length} days differ); under the old rule ${old} of ${before.length} days differ, so the check can fail`);
  const prior = days('2026-12-03', 25);
  claim(prior.at(-1) < DAILY_STEADY_FROM && prior.every(d => isDeepStrictEqual(dailyOptions(d), { seed: dailySeed(d), unlocked: dailyJobs(d), two: true })) && dailyOptions(DAILY_STEADY_FROM).steadyTwo === true
    && !('steadyTwo' in create({ ...dailyOptions(prior.at(-1)), hearts: 3 })),
    `every daily before ${DAILY_STEADY_FROM} is created with the options it always had (${prior[0]} to ${prior.at(-1)})`);
}

// 2. Every repair alone, at the hardest ramp level, done by a competent bot inside its patience; and a slow bot's times.
console.log('\nOne repair at the hardest level (patience ' + PATIENCE[LEVELS - 1] + ' s). Median seconds from the job appearing to fixed, 20 seeds:');
console.log('kind      competent  average  slow   slow fits');
for (const kind of KINDS) {
  const row = {};
  for (const sk of ['competent', 'average', 'slow']) {
    const all = [];
    let lost = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const { s } = play({ seed, ...ALL, only: kind, two: false, golden: 0, startLevel: LEVELS - 1, day: TOP + 60, hearts: 99 }, skilled(SKILLS[sk]), 70);
      all.push(...s.log.filter(l => l.ok).map(l => l.ms / 1000)); lost += s.lost;
    }
    row[sk] = { med: median(all), max: Math.max(...all), lost };
  }
  console.log(`${kind.padEnd(9)} ${row.competent.med.toFixed(2).padStart(6)}     ${row.average.med.toFixed(2).padStart(5)}   ${row.slow.med.toFixed(2).padStart(5)}  ${row.slow.lost ? 'no' : 'yes'}`);
  claim(row.competent.lost === 0 && row.competent.max < PATIENCE[LEVELS - 1] * 0.6, `${kind}: competent bot always inside patience at the top level (worst ${row.competent.max.toFixed(2)} s)`);
  claim(row.competent.med >= 1.0 && row.competent.med <= 6, `${kind}: a practised repair takes 1 to 6 s (${row.competent.med.toFixed(2)} s)`);
}
// The two-repair jobs: the worst pair, at the top level, still fits for a competent bot.
{
  let worst = 0, worstKind = '', lost = 0;
  for (const kind of KINDS) for (let seed = 1; seed <= 6; seed++) {
    const { s } = play({ seed, ...ALL, only: kind, two: 1, golden: 0, startLevel: LEVELS - 1, day: TOP + 40, hearts: 99 }, skilled(SKILLS.competent), 50);
    lost += s.lost;
    for (const l of s.log) if (l.ok && l.kind.includes('+') && l.ms > worst) { worst = l.ms; worstKind = l.kind; }
  }
  claim(lost === 0, `two-repair jobs at the top level: competent bot loses none (worst ${worstKind} in ${(worst / 1000).toFixed(2)} s, patience ${(PATIENCE[LEVELS - 1] * TWO_PATIENCE).toFixed(1)} s)`);
}

// Golden customers: with every eligible customer golden, a competent bot at the top level loses none of them,
// and they pay four times over. In ordinary shifts they are rare: about one shift in three or four meets one.
{
  let lost = 0, golden = 0, paidOk = true, worst = 0, wageOk = true;
  for (let seed = 1; seed <= 10; seed++) {
    const { s, paid } = play({ seed, ...ALL, golden: 1, startLevel: LEVELS - 1, day: TOP + 60, hearts: 99 }, skilled(SKILLS.competent), 90);
    for (const l of s.log.filter(l => l.golden)) { golden++; if (!l.ok) lost++; else worst = Math.max(worst, l.ms); }
    for (const e of paid) if (e.golden && e.coins < 4 * e.kinds.length * 2) paidOk = false;
    // the page shows the goal's share of each pay apart from the wallet's: the event must say what that share is
    for (const e of paid) if (e.wage !== e.kinds.reduce((a, k) => a + COIN[k], 0) || (e.golden && !(e.wage < e.coins))) wageOk = false;
    if (paid.reduce((a, e) => a + e.wage, 0) !== s.goalCoins) wageOk = false;
  }
  claim(wageOk, 'each pay names its goal share (the repairs\' prices), the shares add up to the goal count, and a golden pay is more than its share');
  claim(golden >= 20 && lost === 0, `golden jobs at the top level: competent bot fixes all ${golden} (worst ${(worst / 1000).toFixed(2)} s)`);
  claim(paidOk, 'a golden job pays four times over (at least 8 coins a repair)');
  let met = 0;
  for (let seed = 1; seed <= 40; seed++) { const { s } = play({ seed, ...ALL }, skilled(SKILLS.average)); if (s.log.some(l => l.golden)) met++; }
  claim(met >= 4 && met <= 20, `golden customers are rare: an average bot meets one in ${met} of 40 shifts`);
}

// 3. Wrong gestures do nothing: taps on a job that wants a drag, and taps beside the dents.
{
  let moved = [];
  for (const kind of KINDS) {
    const s = create({ seed: 3, ...ALL, only: kind, two: false });
    const box = { r: 77 };
    for (let i = 0; i < 300; i++) {
      if (i % 15 === 0) {
        let x = 5 + rand(box) * 90, y = 5 + rand(box) * 90;
        if (kind === 'dent') { // keep clear of every dent
          if (s.rep.dents.some(d => Math.hypot(d.x - x, d.y - y) < HIT.dent + 1)) continue;
        }
        // a tap on the oil can or on the thread's end is the job itself, so keep clear of those too
        const g = guide(s.rep), spot = kind === 'oil' ? g.at : kind === 'thread' ? g.from : null;
        if (spot && Math.hypot(spot[0] - x, spot[1] - y) < HIT[kind] + 1) continue;
        input(s, { type: 'down', x, y }); input(s, { type: 'up', x, y });
      }
      step(s); s.events.length = 0;
    }
    if (s.rep.best > 0) moved.push(kind);
  }
  claim(moved.length === 0, `taps that are not the job make no progress on any kind${moved.length ? ' (moved: ' + moved.join(', ') + ')' : ''}`);
}

// A gesture that would pass an older repair must not skip the distinguishing steps here.
{
  const gesture = (s, type, [x, y]) => input(s, { type, x, y });
  const wind = create({ only: 'wind' });
  const crank = guide(wind.rep);
  gesture(wind, 'down', [crank.cx + crank.r * Math.cos(crank.from * Math.PI / 180),
    crank.cy + crank.r * Math.sin(crank.from * Math.PI / 180)]);
  for (let a = crank.from + 2; a < crank.from + 360 * 4; a += 2) {
    gesture(wind, 'move', [crank.cx + crank.r * Math.cos(a * Math.PI / 180),
      crank.cy + crank.r * Math.sin(a * Math.PI / 180)]);
  }
  claim(wind.served === 0, 'going around the winding drum in one direction does not finish');

  const scale = create({ only: 'balance' }), g = guide(scale.rep);
  gesture(scale, 'down', g.from);
  gesture(scale, 'move', [g.targets[0], g.from[1]]);
  for (let i = 0; i < 90; i++) step(scale);
  claim(scale.rep.stage === 1 && scale.served === 0, 'parking the scale at the first balance does not finish');

  const tile = create({ only: 'trace' }), path = guide(tile.rep).pts;
  gesture(tile, 'down', path[0]);
  gesture(tile, 'move', path.at(-1));
  claim(tile.served === 0 && tile.rep.p < 0.5, 'a straight shortcut does not seal the crack');
}

// 4. Whole shifts by skill: idle fails early, slow fails late, skilled bots finish the day.
console.log(`\nWhole shifts, all ${KINDS.length} jobs unlocked, 40 seeds each:`);
console.log('bot         coins  served  lost  ended by hearts  first heart lost at (s)');
const table = {};
const policies = { idle: () => idle, scribbler: seed => scribbler(seed), slow: () => skilled(SKILLS.slow), average: () => skilled(SKILLS.average), competent: () => skilled(SKILLS.competent), expert: () => skilled(SKILLS.expert) };
for (const [name, make] of Object.entries(policies)) {
  const coins = [], served = [], lost = [], firstLoss = [], endClock = [];
  let byHearts = 0, fastest = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const { s: done, maxSpeed, firstLoss: fl } = play({ seed, ...ALL }, make(seed));
    if (fl !== null) firstLoss.push(fl);
    fastest = Math.max(fastest, maxSpeed);
    coins.push(done.coins); served.push(done.served); lost.push(done.lost); endClock.push(done.clock);
    if (done.over === 'hearts') byHearts++;
  }
  table[name] = { someLoss: lost.filter(n => n > 0).length, coins: mean(coins), served: mean(served), lost: mean(lost), byHearts, firstLoss: median(firstLoss), endClock: mean(endClock), fastest };
  console.log(`${name.padEnd(10)} ${mean(coins).toFixed(0).padStart(6)}  ${mean(served).toFixed(1).padStart(6)}  ${mean(lost).toFixed(1).padStart(4)}  ${String(byHearts).padStart(8)}/40       ${firstLoss.length ? median(firstLoss).toFixed(0) : '-'}`);
}
claim(table.idle.byHearts === 40 && table.idle.endClock < 45, `idle bot fails early: all 40 shifts end by hearts, mean at ${table.idle.endClock.toFixed(0)} s of 90`);
claim(table.slow.firstLoss >= 30, `slow bot fails late: median first heart lost at ${table.slow.firstLoss.toFixed(0)} s`);
claim(table.slow.someLoss > 0 && table.slow.someLoss < 40, `slow bot loses a heart in ${table.slow.someLoss} of 40 shifts once the ramp is up`);
claim(table.competent.byHearts === 0 && table.competent.lost <= 0.3, `competent bot finishes the day (lost ${table.competent.lost.toFixed(2)} hearts a shift)`);
claim(table.scribbler.coins < table.average.coins / 3, `a scribbler does clearly worse than an average bot (${table.scribbler.coins.toFixed(0)} vs ${table.average.coins.toFixed(0)} coins)`);
claim(table.slow.coins < table.average.coins && table.average.coins < table.competent.coins && table.competent.coins <= table.expert.coins, 'coins rise with skill');
const fastest = Math.max(...Object.values(table).map(t => t.fastest));
claim(fastest <= THUMB_MAX + 1, `no bot finger moved faster than ${THUMB_MAX} units/s (fastest ${fastest.toFixed(0)})`);

// 5. The economy: an average player's first two shifts (the first with the tutorial and three jobs) buy the cheapest shop item.
{
  const CHEAPEST = 50, two = [], slowTwo = [];
  for (let seed = 1; seed <= 20; seed++) {
    const a = play({ seed, unlocked: TUTOR, tutorial: true }, skilled(SKILLS.average)).s.coins;
    const b = play({ seed: seed + 100, unlocked: [...TUTOR, 'wheel'], newJob: 'wheel' }, skilled(SKILLS.average)).s.coins;
    two.push(a + b);
    slowTwo.push(play({ seed, unlocked: TUTOR, tutorial: true }, skilled(SKILLS.slow)).s.coins + play({ seed: seed + 100, unlocked: [...TUTOR, 'wheel'], newJob: 'wheel' }, skilled(SKILLS.slow)).s.coins);
  }
  claim(median(slowTwo) >= CHEAPEST, `a slow player's first two shifts earn a median ${median(slowTwo)} coins (cheapest item ${CHEAPEST})`);
  claim(Math.min(...two) >= CHEAPEST, `first two shifts of an average player earn ${Math.min(...two)} to ${Math.max(...two)} coins; the cheapest item is ${CHEAPEST}`);
  const slowFirst = play({ seed: 1, unlocked: TUTOR, tutorial: true }, skilled(SKILLS.slow)).s;
  claim(slowFirst.lost === 0 || slowFirst.served >= 3, `the tutorial customers wait for a slow player (slow bot served ${slowFirst.served} on its first shift)`);
}

levels();
nightPace();
queueChoice();

// Sweep checks (2026-12-02): hearts end at zero, a failed repair logs the time it took, a fast first pin keeps its link.
{
  const s = create({ seed: 6, hurry: true, regular: 0 }); let i = 0;
  while (!s.over && i++ < 60 * 600) step(s);
  const failedCount = s.log.filter(l => !l.ok).length;
  claim(s.hearts === 0 && s.lost === 3 && failedCount === 3, `a three-heart shift ends at three losses (seed 6: hearts ${s.hearts}, lost ${s.lost}, failed repairs ${failedCount})`);
}
{
  const s = create({ lv: levelDef(1), assisted: true }); let i = 0, ticks = 0;
  while (!s.over && !s.log.some(l => !l.ok) && i++ < 60 * 600) { const c = s.cust; step(s); if (c === s.cust || s.log.some(l => !l.ok)) ticks++; }
  const miss = s.log.find(l => !l.ok);
  claim(miss && Math.abs(miss.ms - ticks * DT * 1000) < 100, `a walk-off logs the time it waited (${miss?.ms} ms logged, about ${Math.round(ticks * DT * 1000)} ms waited)`);
}
{
  const def = levelDef(16), n = def.goal.fix, g = (def.stars[0] - 0.3) / (n - 1);
  const times = Array.from({ length: n }, (_, i) => 0.3 + i * g);
  claim(g >= RACE_FLOOR.gap && raceFrom(raceText(16, times)) !== null, `a race whose first pin comes out in 0.3 s keeps its link (level 16, later gaps ${g.toFixed(2)} s)`);
}

console.log(`\n${failed ? failed + ' claim(s) FAILED' : 'all claims hold'} in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
process.exit(failed ? 1 : 0);

// ---------- the map levels (levels.js)
// Plays one level to its end; returns what a player would see: cleared, stars, the seconds the goal took, the whole length.
function level(def, policy, assisted = false, tools = null) {
  const { s } = play({ lv: def, assisted, tools }, policy, 400);
  return { cleared: s.over === 'clear', why: s.over, stars: stars(s), secs: s.clearT, len: s.t, coins: s.coins, served: s.served, lost: s.lost, s };
}
// Measures the time limits, coin targets and star times for every level and prints them as TUNE for levels.js.
// A level's goal is played without a time limit by the slow, average, competent and expert bots (no wobble). Coin
// targets are 94% of the fixed wages a competent bot has credited when it has fixed the shape's number of customers. A time limit runs
// from 1.15 x the slow bot's time (level 2) to 1.25 x the competent bot's time (the last level), so early levels wait
// for a slow player and late ones need a quick one. Three stars need the expert's time plus 10%; two stars the
// average bot's time plus 5%, capped at the competent bot's time plus 30%. The slow time counts at most 1.6 x average.
function calibrate() {
  const out = {};
  for (let n = 1; n <= COUNT; n++) {
    const base = levelDef(n), shape = base.shape, free = { ...base, goal: { ...base.goal } };
    delete free.goal.time;
    if (shape.coinJobs) {
      const probe = { ...free, goal: { fix: shape.coinJobs } };
      free.goal.coins = Math.round(level(probe, skilled(SKILLS.competent)).s.goalCoins * 0.94);
    }
    const [sl, av, c, e] = ['slow', 'average', 'competent', 'expert'].map(k => level(free, skilled(SKILLS[k])));
    if (!c.cleared || !e.cleared || !av.cleared) { console.log(`level ${n}: average ${av.why}, competent ${c.why}, expert ${e.why}`); continue; }
    const k = Math.max(0, n - 2) / (COUNT - 2), slowT = Math.min(sl.cleared ? sl.secs : Infinity, av.secs * 1.6);
    const t = { stars: [Math.ceil(e.secs * 1.1), Math.max(Math.ceil(e.secs * 1.1) + 2, Math.min(Math.ceil(av.secs * 1.05), Math.ceil(c.secs * 1.3)))] };
    if (shape.time) t.time = Math.max(t.stars[1] + 4, Math.ceil(((1 - k) * slowT * 1.15 + k * c.secs * 1.25) / 5) * 5);
    if (shape.coinJobs) t.coins = free.goal.coins;
    out[n] = t;
    console.log(`level ${String(n).padStart(2)}: slow ${sl.cleared ? sl.secs.toFixed(1) : sl.why}, average ${av.secs.toFixed(1)}, competent ${c.secs.toFixed(1)}, expert ${e.secs.toFixed(1)} s -> ${JSON.stringify(t)}`);
  }
  console.log('export const TUNE = {\n' + Object.entries(out).map(([n, t]) => `  ${n}: ${JSON.stringify(t).replace(/"/g, '').replace(/,/g, ', ').replace(/:/g, ': ')},`).join('\n') + '\n};');
}

function withRetries(def, makePolicy) {
  let failures = 0;
  do {
    const used = canAssist(failures);
    const run = level(def, makePolicy(), used);
    if (run.cleared || used) return { ...run, failures, used };
    failures++;
  } while (true);
}

function nightPace() {
  const standard = MAP.slice(BUSY_END);
  const rising = standard.map(d => levelDef(d.n, 'rising'));
  const allowances = [rising.filter(d => d.rule !== 'rush'), rising.filter(d => d.rule === 'rush')];
  claim(MAP.slice(0, BUSY_END).every(d => isDeepStrictEqual(d, levelDef(d.n, 'rising'))),
    'rising pace applies only to the Night market');
  claim(standard.every(d => isDeepStrictEqual(d, levelDef(d.n, 'standard'))),
    'the explicit Standard setting matches the default chapter');
  const busyEnd = MAP[BUSY_END - 1];
  claim(rising[0].patience === busyEnd.patience && rising.every((d, i) => d.patience < standard[i].patience && d.ramp === busyEnd.ramp),
    'rising pace starts at the last Busy street patience, shortens every Night market base allowance, and keeps the dent ramp');
  claim(allowances.every(defs => defs.every((d, i) => i === 0 || d.patience < defs[i - 1].patience)),
    'rising pace shortens single-lane and rush base allowances as levels advance');

  const tries = 7;
  const rows = rising.map(def => {
    const row = { n: def.n, rule: def.rule, slow: 0, retries: 0, competent: 0, expertThree: 0 };
    for (let seed = 0; seed < tries; seed++) {
      const policy = skill => seed ? noisy(SKILLS[skill], seed) : skilled(SKILLS[skill]);
      const slow = withRetries(def, () => policy('slow'));
      row.slow += Number(!slow.used);
      row.retries += Number(slow.cleared);
      row.competent += Number(level(def, policy('competent')).cleared);
      row.expertThree += Number(level(def, policy('expert')).stars === 3);
    }
    return row;
  });
  const count = rows.length * tries;
  const sum = (key, group = rows) => group.reduce((total, row) => total + row[key], 0);
  const slow = sum('slow'), retries = sum('retries'), competent = sum('competent'), expertThree = sum('expertThree');
  const first = sum('slow', rows.slice(0, 4)), last = sum('slow', rows.slice(-4));
  claim(last < first, `rising pace: slow unaided clears fall from ${first}/${4 * tries} in levels 33–36 to ${last}/${4 * tries} in 41–44 (${slow}/${count} overall)`);
  claim(retries === count && competent === count && expertThree === count,
    `rising pace: slow with retries ${retries}/${count}, competent clears ${competent}/${count}, expert three-stars ${expertThree}/${count}`);
  const rush = rows.filter(r => r.rule === 'rush');
  claim(rush.every(r => r.slow >= 5), `rising pace: slow unaided rush clears (${rush.map(r => `${r.n}: ${r.slow}/${tries}`).join(', ')})`);
}

function levels() {
  const wobble = 6, rows = [];
  console.log(`\nMap levels, ${COUNT} of them. The slow bot replays after two closed failures, then chooses the slower clock.`);
  console.log('lvl rule/intro  comp★   exp★   comp s  exp s   avg★   slow normal  slow with retries  assisted');
  let competentClear = 0, expertThree = 0, skilledUnchanged = true;
  for (const def of MAP) {
    const c = level(def, skilled(SKILLS.competent)), e = level(def, skilled(SKILLS.expert));
    const row = { n: def.n, c, e, slow: 0, clears: 0, assists: 0, stars: 0, len: 0, assistFailures: [] };
    for (let k = 0; k <= wobble; k++) {
      const policy = skill => k ? noisy(SKILLS[skill], k) : skilled(SKILLS[skill]);
      for (const skill of ['competent', 'expert']) {
        const before = level(def, policy(skill)), after = withRetries(def, () => policy(skill));
        if (skill === 'competent') competentClear += Number(before.cleared);
        else expertThree += Number(before.stars === 3);
        skilledUnchanged &&= !after.used && before.why === after.why && before.stars === after.stars
          && before.coins === after.coins && before.secs === after.secs;
      }
      const run = withRetries(def, () => policy('slow'));
      if (!run.used) row.slow++;
      if (run.cleared) row.clears++;
      if (run.used) {
        row.assists++;
        if (!run.cleared || run.stars > 2 || run.failures !== 2) row.assistFailures.push(k);
      }
      const avg = level(def, policy('average'));
      row.stars += avg.stars; row.len += avg.len;
    }
    rows.push(row);
    const attempts = wobble + 1;
    const label = def.rule ?? def.intro ?? (def.goal.coins ? 'coins' : 'mixed');
    console.log(`${String(def.n).padStart(3)} ${label.padEnd(10)} ${c.stars}       ${e.stars}    ${c.secs.toFixed(1).padStart(6)} ${e.secs.toFixed(1).padStart(6)}    ${(row.stars / attempts).toFixed(1)}     ${row.slow}/${attempts}          ${row.clears}/${attempts}               ${row.assists}`);
  }
  const total = COUNT * (wobble + 1);
  claim(competentClear === total, `competent clears ${competentClear}/${total}`);
  claim(rows.every(r => r.c.stars >= 2), 'the plain competent bot earns at least two stars on each level');
  claim(rows.every(r => r.e.stars === 3) && expertThree >= total * 0.8, `the plain expert three-stars every level and expert three-stars ${expertThree}/${total} across all runs`);
  claim(skilledUnchanged, 'the retry policy changes no competent or expert clear, coins, stars or clear time');
  // Middle and late game audit: two touch players lost level 42 on every first try; the slow bot needed the assist on 38 and 42.
  const rushRows = rows.filter(r => MAP[r.n - 1].rule === 'rush');
  claim(rushRows.every(r => r.slow >= 5), `a slow player can clear every rush level without the assist (${rushRows.map(r => `${r.n}: ${r.slow}/${wobble + 1}`).join(', ')})`);
  const stuck = rows.flatMap(r => r.assistFailures.map(k => `${r.n}/${k}`));
  claim(!stuck.length && rows.some(r => r.assists > 0), `the slow bot clears every level on each input profile with up to two failures and the assist when needed${stuck.length ? ' (stuck on ' + stuck.join(', ') + ')' : ''}`);
  const capped = level(MAP[0], skilled(SKILLS.expert), true);
  claim(capped.secs <= MAP[0].stars[0] && capped.stars === 2, 'an assisted three-star time earns only two stars');
  const allUnskilled = MAP.every(d => !level(d, idle).cleared && !level(d, scribbler(d.n)).cleared && !level(d, idle, true).cleared);
  claim(allUnskilled, 'idle and random pointer bots clear no level, and help alone does not clear one');

  console.log('band        slow unaided  slow with retries  average stars  average length (s)');
  const attempts = wobble + 1;
  for (const [start, end] of [[1, 15], [16, BUSY_END], [BUSY_END + 1, COUNT]]) {
    const range = rows.slice(start - 1, end), count = range.length * attempts;
    const sum = key => range.reduce((total, row) => total + row[key], 0);
    console.log(`${start}-${end}        ${sum('slow')}/${count}       ${sum('clears')}/${count}             ${(sum('stars') / count).toFixed(2)}        ${(sum('len') / count).toFixed(0)}`);
  }
  const coinRows = rows.filter(r => MAP[r.n - 1].goal.coins);
  const coinPlain = coinRows.reduce((total, r) => total + r.slow, 0);
  const coinClear = coinRows.reduce((total, r) => total + r.clears, 0);
  console.log(`Coin goals: ${coinPlain}/${coinRows.length * attempts} slow unaided, ${coinClear}/${coinRows.length * attempts} with retries`);
  const lessons = MAP.filter(d => d.intro);
  claim(lessons.length === KINDS.length && lessons.every((d, i) => create({ lv: d }).cust.kinds[0] === OPEN_ORDER[i]), 'every repair is the first job in its lesson');
  claim(new Set(MAP.slice(BUSY_END).map(d => d.rule)).size === 4 && COUNT - BUSY_END === 12, 'night market has 12 levels across four rules');

  const timed = MAP.filter(d => d.goal.time);
  claim(timed.every(d => !level({ ...d, goal: { ...d.goal, time: rows[d.n - 1].c.secs * 0.8 } }, skilled(SKILLS.competent)).cleared), 'an ordinary timed level fails if its deadline is shortened to 80% of the competent time');
  // The rival (notes #205, #233), on its own: the rules it plays by, for a player who is behind, level, or far ahead.
  const races = MAP.filter(d => d.rival);
  claim(races.length === 6, `six levels are races (${races.map(d => d.n).join(', ')})`);
  const alone = (def, mine) => { // runs the rival to its goal against a player whose count is mine(clock)
    const r = makeRival(def, def.goal.time), seen = {}; let clock = 0, rise = 0;
    while (r.n < r.goal && clock < def.goal.time * 3) { clock += DT; const was = r.n, what = stepRival(r, DT, clock, mine(clock)); if (what) seen[what] = (seen[what] || 0) + 1; if (r.n > was + 1) rise++; }
    return { secs: clock, seen, rise };
  };
  let hurried = 0, gags = {};
  for (const def of races) {
    const behind = alone(def, () => 0), far = alone(def, () => 99), lead = far.secs / behind.secs;
    if (lead < 0.9) hurried++; for (const r of [behind, far]) for (const k of Object.keys(r.seen)) gags[k] = (gags[k] || 0) + r.seen[k];
    claim(behind.secs > def.goal.time && far.secs < behind.secs && !behind.seen.hurry && far.seen.hurry > 0 && !behind.rise && !far.rise,
      `level ${def.n}: the rival takes ${behind.secs.toFixed(0)} s against a player who is behind (limit ${def.goal.time}), ${far.secs.toFixed(0)} s against one far ahead`);
  }
  claim(hurried === races.length && ['drop', 'sneeze', 'nap'].every(k => gags[k] > 0), `it hurries on every race and makes every mistake (${JSON.stringify(gags)})`);
  { // a player who races ahead and then stops loses to it; the limit alone would come later
    const def = races[0], s = create({ lv: def }); s.served = def.goal.fix - 1; s.goalCoins = 0; let i = 0; s.hearts = 99; while (!s.over && i++ < 60 * 300) { s.cust.left = 99; step(s); }
    claim(s.over === 'rival' || s.over === 'time', `a player who stops one short loses (${s.over} at ${s.clock.toFixed(0)} of ${def.goal.time} s)`);
  }
  // A friend's run in a link: the same seconds come out, the rival is as fast as the friend was, and a bad link is refused.
  { // a link faster than a thumb is refused; the fastest bot that could exist is not (lab-ny6)
    const fastest = { speed: THUMB_MAX, flick: 4000, react: 0.08, tapGap: 0.05 };
    let margin = Infinity, gap = Infinity, kept = 0;
    for (const def of races) {
      const r = level(def, skilled(fastest)), times = r.s.times.slice(0, def.goal.fix);
      margin = Math.min(margin, times.at(-1) / (def.stars[0] * RACE_FLOOR.total)); gap = Math.min(gap, ...times.map((v, i) => v - (times[i - 1] ?? 0)));
      if (r.cleared && raceFrom(raceText(def.n, times))) kept++;
    }
    claim(kept === races.length && margin >= 1.4 && gap >= RACE_FLOOR.gap + 0.15, `a link from the fastest possible bot passes the floor on every race (${kept}/${races.length}; its time is at least ${margin.toFixed(2)} x the floor, its shortest gap ${gap.toFixed(2)} s)`);
    const forged = raceText(8, Array.from({ length: levelDef(8).goal.fix }, (_, i) => (i + 1) * 0.1));
    const late = raceText(8, Array.from({ length: levelDef(8).goal.fix }, (_, i) => (i < 16 ? (i + 1) * 0.1 : 30)));
    const even = raceText(8, Array.from({ length: levelDef(8).goal.fix }, (_, i) => (i + 1) * 0.5)); // every gap allowed, the whole run too fast
    claim(raceFrom(forged) === null && raceFrom(late) === null && raceFrom(even) === null, `a hand-made link is refused: level 8 in ${(levelDef(8).goal.fix * 0.1).toFixed(1)} s, 16 repairs in 1.6 s then one at 30 s, and ${(levelDef(8).goal.fix * 0.5).toFixed(1)} s in even 0.5 s steps`);
  }
  for (const def of races) {
    const won = level(def, skilled(SKILLS.average)), times = won.s.times.slice(0, def.goal.fix), back = raceFrom(raceText(def.n, times));
    claim(won.cleared && back?.n === def.n && times.every((v, i) => Math.abs(v - back.times[i]) < 0.11), `level ${def.n}: a won race survives the link`);
    const faster = play({ lv: def, ghost: back.times }, skilled(SKILLS.expert)).s, slower = play({ lv: def, ghost: back.times }, idle).s;
    claim(faster.over === 'clear' && slower.over !== 'clear', `level ${def.n}: an expert beats an average friend, a player who does nothing does not`);
    const ex = level(def, skilled(SKILLS.expert)).s.times.slice(0, def.goal.fix), lost = play({ lv: def, ghost: raceFrom(raceText(def.n, ex)).times }, skilled(SKILLS.slow)).s;
    claim(lost.over === 'rival' && Math.abs(lost.clock - ex.at(-1)) < 0.2, `level ${def.n}: a slow player loses to an expert friend at the friend's time`);
  }
  claim(['', null, '8', '8.', '7.1-2', '8.1-2', '8.' + Array(99).fill('1').join('-'), '99.1', '8.<script>', `8.${Array(races[0].goal.fix).fill('zzz').join('-')}`, `8.${Array(races[0].goal.fix).fill('0').join('-')}`].every(v => raceFrom(v) === null), 'a link that is not a race is refused');
  // The second link format (lab-8t2w): whole sim steps and the Night market pace. First-format links read as they always did.
  { // fixtures decoded by the code before this format existed (2026-12-22, commit 38cef969)
    const OLD = [["8.q-k-r-l-s-m-t-n-u-o-i-p-j-q-k-r-l",{"n":8,"times":[2.6,4.6,7.3,9.4,12.2,14.4,17.3,19.6,22.6,25,26.8,29.3,31.2,33.8,35.8,38.5,40.6]}],["11.t-n-u-o-i-p-j-q-k-r-l-s-m-t-n-u-o",{"n":11,"times":[2.9,5.2,8.2,10.6,12.4,14.9,16.8,19.4,21.4,24.1,26.2,29,31.2,34.1,36.4,39.4,41.8]}],["14.j-q-k-r-l-s-m-t-n-u-o-i-p-j-q-k-r",{"n":14,"times":[1.9,4.5,6.5,9.2,11.3,14.1,16.3,19.2,21.5,24.5,26.9,28.7,31.2,33.1,35.7,37.7,40.4]}],["16.l-s-m-t-n-u-o-i-p-j-q-k-r",{"n":16,"times":[2.1,4.9,7.1,10,12.3,15.3,17.7,19.5,22,23.9,26.5,28.5,31.2]}],["23.s-m-t-n-u-o-i-p-j-q-k-r-l-s-m",{"n":23,"times":[2.8,5,7.9,10.2,13.2,15.6,17.4,19.9,21.8,24.4,26.4,29.1,31.2,34,36.2]}],["28.k-r-l-s-m-t-n-u-o-i-p-j-q-k-r-l",{"n":28,"times":[2,4.7,6.8,9.6,11.8,14.7,17,20,22.4,24.2,26.7,28.6,31.2,33.2,35.9,38]}],["8.1-2",null]];
    claim(OLD.every(([text, was]) => isDeepStrictEqual(raceFrom(text), was)), `first-format links decode exactly as before (${OLD.length} fixtures, the same seconds and no new fields)`);
    claim(raceText(8, Array.from({ length: 17 }, (_, i) => 2.349 * (i + 1))) === '8.n-o-n-o-n-o-n-o-n-o-n-o-n-o-n-o-n', 'the first-format writer is unchanged');
    claim(races.every(d => d.n <= BUSY_END), `no race level is in the Night market, so the pace in a link changes no race today (${races.map(d => d.n).join(', ')})`);
  }
  let exact = 0, tied = 0, beaten = 0, oldWrong = 0;
  for (const def of races) {
    const run = level(def, skilled(SKILLS.average)).s, ticks = run.ticks.slice(0, def.goal.fix), text = raceTicksText(def.n, ticks), back = raceFrom(text);
    if (back && isDeepStrictEqual(back.ticks, ticks) && back.pace === 'standard' && ticks.every((k, i) => Math.abs(k / RACE_HZ - run.times[i]) < 1e-6) && !/^\d/.test(text) && raceFrom(text.replace('.s.', '.r.'))?.pace === 'rising') exact++;
    // the same run again ties, and a tie goes to the friend; against the friend one step later, the same run wins
    if (play({ lv: def, ghost: { ticks } }, skilled(SKILLS.average)).s.over === 'rival') tied++;
    if (play({ lv: def, ghost: { ticks: ticks.map((k, i) => i === ticks.length - 1 ? k + 1 : k) } }, skilled(SKILLS.average)).s.over === 'clear') beaten++;
    // the first format: the same run against its own rounded link either beats itself or loses to itself by up to 0.05 s
    const v1 = raceFrom(raceText(def.n, run.times.slice(0, def.goal.fix)));
    if (v1 && Math.abs(v1.times.at(-1) - run.times[def.goal.fix - 1]) > 1 / RACE_HZ) oldWrong++;
  }
  {
    // A real run with the lucky horseshoe (four hearts) that lets customers walk off, then clears. The challenger of a
    // tick race has three hearts, so only a run with fewer than three walk-offs may become a tick link.
    const def = races[0], fast = skilled(SKILLS.expert);
    const lazy = upTo => { const f = st => st.lost < upTo && st.served >= 1 ? { steps: Array(1200).fill(null), again: () => Array(120).fill(null) } : fast(st); f.calls = fast.calls; f.react = fast.react; return f; };
    const three = play({ lv: def, hearts: 4 }, lazy(3)).s, two = play({ lv: def, hearts: 4 }, lazy(2)).s;
    const link3 = raceLinkText(def.n, three), link2 = raceLinkText(def.n, two);
    const forced = raceTicksText(def.n, three.ticks.slice(0, def.goal.fix));
    const replay3 = play({ lv: def, hearts: RACE_HEARTS, ghost: { ticks: raceFrom(forced)?.ticks ?? [] } }, lazy(3)).s;
    const replay2 = play({ lv: def, hearts: RACE_HEARTS, ghost: { ticks: raceFrom(link2)?.ticks ?? [] } }, lazy(2)).s;
    claim(three.over === 'clear' && three.lost === 3 && two.over === 'clear' && two.lost === 2, `level ${def.n} with the horseshoe: a recorded run clears after three walk-offs (${three.clearT?.toFixed(2)} s) and another after two (${two.clearT?.toFixed(2)} s)`);
    claim(/^\d/.test(link3) && !!raceFrom(link3) && !raceFrom(link3).ticks, 'the run the horseshoe saved is written as a first-format link, not a tick link');
    claim(!!raceFrom(forced) && replay3.over === 'hearts', `(its steps as a tick link would be valid, and the same inputs on three hearts run out of hearts at ${replay3.clock.toFixed(2)} s: the case this rule removes)`);
    claim(link2.startsWith('t') && replay2.over === 'rival' && replay2.lost === 2 && Math.abs(replay2.clock - two.clearT) < 1e-6, 'the run with two walk-offs is a tick link, and the same inputs on three hearts reach its last repair on the same step (a tie, kept by the maker)');
    claim(raceLinkText(def.n, { ...two, ticks: two.ticks.map(k => k + 5) }).match(/^\d/) && raceLinkText(def.n, { times: null }) === '' && raceLinkText(99, two) === '', 'steps that do not fit the times give a first-format link; a run with no times or no race level gives none');
    claim([null, undefined, 8, {}, { toString: null }, ['t8.s.1']].every(v => raceFrom(v) === null), 'a link that is not text is refused without an error');
  }
  claim(exact === races.length, `a tick link carries a run step for step on every race, with its pace (${exact}/${races.length})`);
  claim(tied === races.length && beaten === races.length, `in a tick race one sim step decides: the same run ties and the friend keeps it (${tied}/${races.length}); the friend one step slower loses (${beaten}/${races.length})`);
  console.log(`     (the first format moved the friend's finish by more than one step on ${oldWrong} of ${races.length} of these runs)`);
  {
    const fix = levelDef(8).goal.fix, quick = raceTicksText(8, Array.from({ length: fix }, (_, i) => (i + 1) * 6)), even = raceTicksText(8, Array.from({ length: fix }, (_, i) => (i + 1) * 30));
    claim([quick, even, 't8.s.', 't8.x.' + Array(fix).fill('2s').join('-'), 't7.s.2s-2s', 't33.r.2s-2s-2s', 't8.s.' + Array(fix - 1).fill('2s').join('-'), 't8.s.<script>', 'T8.s.2s'].every(v => raceFrom(v) === null),
      'a hand-made or broken tick link is refused: too fast, wrong pace letter, not a race level, too few repairs');
  }
  const same = () => level(MAP[20], noisy(SKILLS.average, 3));
  const a = same(), b = same();
  claim(a.secs === b.secs && a.coins === b.coins && a.stars === b.stars, 'a seeded level is deterministic with the same input profile');
  claim(levelReward(27, 2, 0) === 37 && levelReward(90, 2, 2) === 0
    && levelReward(90, 3, 2) === 5 && levelReward(90, 0, 0) === 0, 'only the first clear pays repair coins; new stars pay once');

  const rush = create({ lv: MAP[41] });
  const waitBefore = rush.lanes[1].left;
  step(rush);
  const first = rush.rep;
  const switchedBack = selectLane(rush, 1) && selectLane(rush, 0);
  claim(switchedBack && rush.lanes[1].left < waitBefore && rush.rep === first, 'both rush clocks tick and switching preserves the repair');
  for (let i = 0; i < 2000 && !rush.over; i++) step(rush);
  claim(rush.over === 'lost' && rush.station === 1 && rush.lost === 1, 'ignoring the more urgent rush customer loses the level');
  const order = create({ lv: MAP[32] });
  const initial = order.cust.left;
  claim(!chooseTicket(order, 1) && order.choosing && order.cust.left < initial
    && chooseTicket(order, 0) && !order.choosing, 'a wrong ticket costs patience and the right ticket opens the repair');
  const baseWage = create({ lv: MAP[3] });
  Object.assign(baseWage, { coins: 1000, goalCoins: 2 });
  claim(goalState(baseWage).parts[0].have === 2 && !goalState(baseWage).met, 'coin goals ignore quick and combo bonuses');
}

// ---------- the queue choice (2026-11-29): call a hurried customer up, or serve in order.
// Every level with hurried customers, played by each skill with three ways of treating the queue, plain and 6 wobbles.
// `--off` plays the same runs with nobody in a hurry, which must make the three ways the same: the measure can fail.
function queueChoice() {
  const off = process.argv.includes('--off'), wob = 6;
  const defs = MAP.filter(d => d.hurry).map(d => off ? { ...d, hurry: false } : d);
  console.log(`\nThe queue choice${off ? ' (--off: nobody hurries)' : ''}: ${defs.length} levels (${defs.map(d => d.n).join(', ')}), ${wob + 1} runs each`);
  console.log('skill      calls  cleared  stars  hearts lost  walked off in queue  tips  coins');
  const R = {};
  for (const skill of ['slow', 'average', 'competent']) for (const calls of ['smart', 'fifo', 'wrong']) {
    const r = { cleared: 0, stars: 0, lost: 0, walked: 0, tips: 0, coins: 0, n: 0 };
    for (const d of defs) for (let k = 0; k <= wob; k++) {
      const run = level(d, k ? noisy(SKILLS[skill], k, calls) : skilled(SKILLS[skill], calls));
      r.cleared += run.cleared; r.stars += run.stars; r.lost += run.lost; r.walked += run.s.walked; r.tips += run.s.tips; r.coins += run.coins; r.n++;
    }
    R[skill + calls] = r;
    console.log(`${skill.padEnd(10)} ${calls.padEnd(6)} ${String(r.cleared).padStart(3)}/${r.n}  ${(r.stars / r.n).toFixed(2)}   ${(r.lost / r.n).toFixed(2).padStart(6)}      ${(r.walked / r.n).toFixed(2).padStart(6)}             ${(r.tips / r.n).toFixed(1).padStart(4)}  ${(r.coins / r.n).toFixed(0).padStart(4)}`);
  }
  const idleRuns = defs.map(d => level(d, idle));
  console.log(`idle: cleared ${idleRuns.filter(r => r.cleared).length}/${defs.length}, coins ${idleRuns.reduce((a, r) => a + r.coins, 0)}`);
  if (off) {
    claim(['slow', 'average', 'competent'].every(k => R[k + 'smart'].walked === 0 && R[k + 'fifo'].lost === R[k + 'smart'].lost && R[k + 'fifo'].coins === R[k + 'smart'].coins), '--off: with nobody in a hurry, calling changes nothing');
    return;
  }
  for (const k of ['average', 'competent']) {
    claim(R[k + 'fifo'].walked > 0.5 && R[k + 'smart'].walked < R[k + 'fifo'].walked / 2, `${k}: serving in order lets hurried customers walk off (${(R[k + 'fifo'].walked / R[k + 'fifo'].n).toFixed(2)} a level), calling them up mostly saves them (${(R[k + 'smart'].walked / R[k + 'smart'].n).toFixed(2)})`);
    claim(R[k + 'smart'].coins > R[k + 'fifo'].coins * 1.03 && R[k + 'fifo'].coins > R[k + 'wrong'].coins, `${k}: calling earns more coins than serving in order, and calling the wrong one earns no more than order (${(R[k + 'smart'].coins / R[k + 'smart'].n).toFixed(0)} / ${(R[k + 'fifo'].coins / R[k + 'fifo'].n).toFixed(0)} / ${(R[k + 'wrong'].coins / R[k + 'wrong'].n).toFixed(0)})`);
  }
  claim(R.averagesmart.cleared > R.averagefifo.cleared && R.averagefifo.cleared > R.averagewrong.cleared, `average: levels cleared calling / in order / calling wrongly: ${R.averagesmart.cleared} / ${R.averagefifo.cleared} / ${R.averagewrong.cleared} of ${R.averagesmart.n}`);
  claim(idleRuns.every(r => !r.cleared && r.coins === 0), 'an idle player clears no level with hurried customers and earns nothing');
  // 2026-12-15 playtest: on levels 7 and 13 two hurried customers left together while the first repair was being learned.
  for (const d of MAP.filter(d => d.hurry)) {
    const s = create({ lv: d, hearts: 3 }); let early = 0, last = -9, together = 0;
    for (let i = 0; i < 60 / DT && !s.over; i++) { const learning = !!s.cust?.fresh; step(s, DT); for (const e of s.events.splice(0)) if (e.e === 'walked') { if (learning) early++; if (i - last < 1 / DT) together++; last = i; } }
    if (early || together) claim(false, `level ${d.n}: no hurried customer leaves during the new repair (${early}) or together with another (${together})`);
  }
  claim(true, 'hurried customers never leave during a new repair, nor two within a second');
  // The first minute: level 2 sends a hurried customer fourth. Served in order an average player loses them; called up, they tip.
  const two = MAP[1], inOrder = level(two, skilled(SKILLS.average, 'fifo')), called = level(two, skilled(SKILLS.average, 'smart'));
  console.log(`level 2 in order: walked ${inOrder.s.walked}, ${inOrder.why}; called: walked ${called.s.walked}, calls ${called.s.calls}, tips ${called.s.tips}, ${called.why}`);
  claim(inOrder.s.walked >= 1 && called.s.walked === 0 && called.s.tips >= 1 && called.s.calls >= 1, `level 2: an average player who serves in order loses the hurried customer (${inOrder.s.walked} walked off, ${inOrder.s.clock.toFixed(0)} s); one who calls them up keeps them and is tipped (${called.s.tips} tips)`);
  { // the cost of a call: the customer jumped arrives with less patience
    const t = create({ lv: two }); let guard = 0;
    const finish = () => { if (t.phase === 'work') { t.rep.p = 1; input(t, { type: 'down', x: -999, y: -999 }); input(t, { type: 'up', x: -999, y: -999 }); } step(t); };
    while (!(t.queue[1]?.hurry && !t.queue[0].hurry) && guard++ < 6000 && !t.over) finish();
    const jumped = t.queue[0], ok = callNext(t, 1);
    while (t.cust !== jumped && guard++ < 12000 && !t.over) finish();
    claim(ok && t.cust === jumped && jumped.left / jumped.patience < 0.9 && Math.abs(jumped.left / jumped.patience - (1 - SKIP_COST)) < 0.02, `a customer who was jumped arrives with ${(100 * (1 - SKIP_COST)).toFixed(0)}% of their patience`);
  }
  { // A called customer waits for the bench (2026-12-02): finishing the bench repair with one tick left on their clock
    // serves them after the "it works" moment; one tick too late, they walk off. Level 2, its hurried fourth customer.
    const trial = ticksLeft => {
      const t = create({ lv: two }); let guard = 0;
      const finish = () => { if (t.phase === 'work') { t.rep.p = 1; input(t, { type: 'down', x: -999, y: -999 }); input(t, { type: 'up', x: -999, y: -999 }); } step(t); };
      while (!(t.queue[1]?.hurry && !t.queue[0].hurry) && guard++ < 6000 && !t.over) finish();
      const called = t.queue[1]; callNext(t, 1);
      while (t.phase === 'work' && called.wait > ticksLeft * DT + 1e-9 && t.walked === 0 && guard++ < 12000) step(t);
      if (ticksLeft > 0) finish(); else step(t);
      while (t.cust !== called && t.walked === 0 && guard++ < 12000 && !t.over) step(t);
      return { served: t.cust === called, walked: t.walked };
    };
    const inTime = trial(1), late = trial(0);
    claim(inTime.served && inTime.walked === 0 && !late.served && late.walked === 1, `a called customer whose clock has one tick left when the bench repair is finished is served (${inTime.served ? 'served' : 'walked off'}); one tick later they walk off (${late.walked} walked)`);
  }
  { // Quick pay for a jumped customer is one real-time deadline on either clock (2026-12-02): half the full allowance,
    // counted from the patience they arrive with. The same repair two ticks either side of it pays the same with help.
    const trial = (assisted, off) => {
      const t = create({ lv: two, assisted }); let guard = 0;
      const finish = () => { if (t.phase === 'work') { t.rep.p = 1; input(t, { type: 'down', x: -999, y: -999 }); input(t, { type: 'up', x: -999, y: -999 }); } step(t); };
      while (!(t.queue[1]?.hurry && !t.queue[0].hurry) && guard++ < 6000 && !t.over) finish();
      const jumped = t.queue[0]; callNext(t, 1);
      while (t.cust !== jumped && guard++ < 12000 && !t.over) finish();
      const by = jumped.patience * (1 - SKIP_COST) - jumped.patience * 0.5;
      t.events.length = 0;
      while (jumped.elapsed < by + off * DT - 1e-9 && guard++ < 12000) step(t);
      finish();
      return t.events.find(e => e.e === 'paid')?.quick;
    };
    const rows = [false, true].map(a => [trial(a, -2), trial(a, 2)]);
    claim(rows.every(([early, late]) => early === true && late === false), `a jumped customer paid two ticks before / after the quick-pay deadline: quick ${rows[0].join(' / ')} unaided, ${rows[1].join(' / ')} on the slower clock`);
  }
  // The shop choice: the tea urn (hurried customers wait longer) against keeping the coins. Played by a slow player
  // who serves in order, the one it is for.
  console.log('\nThe tea urn, slow and average bots serving in order, same levels and runs:');
  const teaRows = [0, 1, 2, 3].map(tea => {
    const r = { tea, walked: 0, cleared: 0, coins: 0, n: 0 };
    for (const skill of ['slow', 'average']) for (const d of defs) for (let k = 0; k <= wob; k++) {
      const run = level(d, k ? noisy(SKILLS[skill], k, 'fifo') : skilled(SKILLS[skill], 'fifo'), false, { tea });
      r.walked += run.s.walked; r.cleared += run.cleared; r.coins += run.coins; r.n++;
    }
    console.log(`tea ${tea}: walked off ${(r.walked / r.n).toFixed(2)} a level, cleared ${r.cleared}/${r.n}, coins ${(r.coins / r.n).toFixed(0)}`);
    return r;
  });
  claim(teaRows[1].walked < teaRows[0].walked && teaRows[3].walked < teaRows[1].walked && teaRows[3].cleared > teaRows[0].cleared, `each tea level saves hurried customers for a player who serves in order (walk-offs ${teaRows.map(r => (r.walked / r.n).toFixed(2)).join(' > ')}), and more levels are cleared (${teaRows[0].cleared} → ${teaRows[3].cleared})`);
  const smartTea = defs.reduce((a, d) => a + level(d, skilled(SKILLS.competent, 'smart'), false, { tea: 3 }).s.walked, 0);
  claim(smartTea <= R.competentsmart.walked / (wob + 1) + 1, `tea does not replace calling: a competent caller loses about as few with it (${smartTea}) as without`);
}
