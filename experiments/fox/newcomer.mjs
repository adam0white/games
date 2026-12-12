// 60 Hz desktop. Read the moon from actual drawing commands. For the other
// guest jobs drive pointers from a parallel run of the same visible cues.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { page, trace, moonX } from './harness.mjs';
import { handFor, compare, prior } from './page-bot.mjs';
import { roster } from './jobs/index.js';
import { follower } from './jobs/bird/players.js';
import { player } from './jobs/bite/hands.js';
import { words as W } from './text.js';
import { compact } from './progress.js';
import { view } from './sim.js';
import { mulberry32 } from '../kit/seed.js';
import { radius } from './jobs/moon/theatre.js';

const lag = 36,
  noise = 10,
  w = 1222,
  h = 883;
const clock = (n) =>
  n == null ? '—' : Math.floor(n / 3600) + ':' + String(Math.floor(n / 60) % 60).padStart(2, '0');
function moonHand(p, production, random, predict) {
  // Track at ~7 Hz. In crossings project the last 200 ms of motion 225 ms ahead.
  const stride = production ? 12 : 9;
  let previous;
  let x = w / 2,
    from = x,
    to = x,
    k = 0,
    next = 0,
    lift = Infinity;
  const seen = [],
    knocks = [];
  p.event('down', x);
  return () => {
    if (k === lift) {
      p.event('up', x);
      p.frame();
      return false;
    }
    if (k === next + lag) {
      from = x;
      const target = seen.shift();
      to =
        target +
        (production ? 1.125 * (target - (previous ?? target)) : 0) +
        (random() < 0.5 ? -noise : noise);
      next += stride;
      previous = target;
    }
    const u = ((Math.max(k - lag, 0) % stride) + 1) / stride;
    x = Math.max(11, Math.min(w - 11, Math.round(from + (to - from) * u * u * (3 - 2 * u))));
    p.event('move', x);
    if (k % stride === 0) {
      const ops = trace(p.frame);
      const ring = ops.find(([op, , , r]) => op === 'arc' && Math.abs(r - radius(w, h) * 1.56) < 0.001);
      seen.push(x + ring[1] - moonX(ops));
    } else p.frame();
    k++;
    if (knocks.length < 3 && p.get('line').textContent === W.count[knocks.length]) {
      knocks.push(k);
      if (predict && knocks.length === 2) lift = Math.max(k + lag, 2 * k - knocks[0]);
      if (!predict && knocks.length === 3) lift = k + lag;
    }
    return true;
  };
}
export async function newcomer(verbose = false, seed = 12) {
  const p = await page(w, h),
    { get, click, frame, state, event } = p;
  const stage = get('stage'),
    visible = (id) => !get(id).hidden;
  const ready = (id) => visible(id) && get(id).dataset.ready === 'yes';
  const look = mulberry32(seed),
    random = mulberry32(seed ^ 139);
  const times = {},
    receipts = [],
    scores = [],
    careful = [],
    gear = ['wicks', 'cloth', 'seats'];
  let t = 0,
    gap = 0,
    wait = 0,
    idle = 0,
    earned = 0,
    retry = false,
    retaken = false,
    triedTrick = false;
  let outcome,
    endTime,
    hand,
    guest,
    last = '',
    next = 0,
    opening,
    paid = true,
    sampled = -1,
    best = 0;
  let activeShare,
    improved = false;
  const log = (...a) => {
    if (verbose) console.log(clock(t), ...a);
  };
  const tap = (id) => {
    gap = 0;
    log(id);
    click(id);
  };
  function manage() {
    const { run } = state(),
      c = run.company;
    if (visible('ticket')) {
      if (visible('loft') && !get('loft').disabled) {
        tap('loft');
        times.tour ??= t;
      } else if (c.tours && !c.orders.encore && !get('next').disabled && !run.unlocked.includes('class'))
        tap('next');
      else if (!get('reset').disabled) {
        const school = get('reset').textContent === W.teachClass;
        tap('reset');
        times[school ? 'school' : run.unlocked.includes('school') ? 'opening' : 'encore'] ??= t;
      } else tap('close');
      return;
    }
    if (visible('pupils')) {
      const child = get('pupils').children.find((el) => !el.dataset.placed);
      if (child) {
        gap = 0;
        event('down', w / 2, child, h * 0.75);
        event('up', w * (0.15 + 0.35 * (Number(child.textContent) % 3)), child, h * 0.4);
        return;
      }
      if (ready('open') && !run.unlocked.includes('opening')) return tap('open');
    }
    for (const name of ['bird', 'bite', 'lamp']) {
      if (!times[name] && ready(name)) {
        tap(name);
        assert.equal(stage.dataset.guest, 'yes');
        times[name] = t;
        return;
      }
    }
    for (const id of ['school', 'tour', 'encore']) if (!times[id] && ready(id)) return tap(id);
    if (visible('trick') && !triedTrick) {
      if (run.job !== 1) return tap('moon');
      triedTrick = true;
      retry = false;
      return tap('trick');
    }
    if (visible('auto') && !c.auto.wicks) return tap('auto');
    if (get('story').textContent === W.learnOrder && (c.auto.encore || c.stars >= 4)) return tap('encore');
    const item = gear.filter(ready).sort((a, b) => view(c).shop[a].price - view(c).shop[b].price)[0];
    if (item) return tap(item);
    if (!retaken && receipts.length) {
      retaken = true;
      retry = false;
      return tap('retake');
    }
    // Sample once, then give new scenery another try. A bonus worth
    // less than passive receipts isn't an activity to fill the wait.
    const kinds = gear.slice(1).filter((k) => c.gear[k]).length;
    if (!paid && kinds <= sampled) return;
    sampled = kinds;
    if (run.job !== 1) return tap('moon');
    tap('perform');
    const openingRun = state().run;
    opening = { t, lifetime: openingRun.company.lifetime };
    const v = view(openingRun.company);
    log('gross', Math.floor(c.school.gross), 'rate', v.perSecond.toFixed(2));
    for (const j of openingRun.company.jobs.filter((j) => j.take))
      careful.push(compare(openingRun.company, roster.get(j.job), 1, prior(openingRun)));
  }
  function card() {
    const { run, scene, result } = outcome;
    const mode = run.mode;
    const passed = result?.passed ?? scene?.top?.passed;
    const score = parseInt(get('verdict').textContent);
    log(run.job, mode, score, passed);
    if (run.job === 4 && passed) times['lamp_' + mode] ??= t;
    if (run.change?.waiting !== undefined && mode !== 'learn' && run.change.before) {
      assert.ok(get('receipt').textContent.includes(compact(run.change.waiting)));
      if (mode === 'take' && run.job === 1 && run.change.factor > run.change.oldFactor) {
        assert.ok(get('change').textContent.includes(run.change.oldFactor.toFixed(2)));
        improved = true;
      }
    }
    if (mode === 'production') {
      const bonus = run.change.burst;
      const waiting = run.company.lifetime - opening.lifetime - bonus;
      if (run.change.waiting !== undefined) {
        assert.ok(Math.abs(waiting - run.change.waiting) < 1e-6);
        assert.ok(get('receipt').textContent.includes(compact(waiting)));
      }
      const ratio = bonus / waiting;
      paid = ratio >= 1;
      receipts.push({
        ratio,
        hits: result.hits,
        total: result.attempts,
        bonus,
        waiting,
        seconds: (endTime - opening.t) / 60,
      });
      log(receipts.at(-1));
    } else if (mode !== 'learn') {
      if (mode === 'take') {
        scores.push([run.job, score, passed]);
        if (run.job === 1) best = Math.max(best, score);
      }
      if (!passed && !retry) {
        retry = true;
        return tap('retry');
      }
    }
    retry = false;
    tap('go');
  }
  tap('begin');
  frame();
  while (t < 45 * 3600) {
    const phase = stage.dataset.hold;
    const screen = visible('card')
      ? 'card'
      : visible('house')
        ? 'house'
        : stage.dataset.guest === 'yes'
          ? 'guest'
          : phase;
    if (last !== screen) {
      if (screen === 'card') {
        outcome = state();
        if (outcome.run.mode !== 'learn') earned += outcome.run.change?.burst ?? 0;
        endTime = t;
      }
      if (screen === 'house' && improved) {
        assert.equal(get('aside').dataset.up, 'yes');
        improved = false;
      }
      last = screen;
      next = t + Math.round((4 + 4 * look()) * 60);
      if (screen !== 'guest') guest = null;
      if (screen === 'guest') {
        const save = state();
        const fn =
          save.run.job === 4 ? roster.get(4).bots[retry ? 'slowRetry' : 'slow600'] :
          save.run.job === 2
            ? follower(lag, (noise * 390) / w, retry ? 13 : 0)
            : player(lag, noise, { early: 18, w, h });
        guest = handFor(save, w, h, event, fn);
      }
    }
    if (t >= next && ['card', 'house'].includes(screen)) {
      if (screen === 'card') card();
      else manage();
      next = t + Math.round((4 + 4 * look()) * 60);
    } else if (screen === 'ready' && !hand && t >= next) {
      const { mode } = state().run;
      hand = moonHand(p, mode === 'production', random, mode !== 'learn');
    }
    const busy = hand || (guest && t >= next);
    if (!busy) {
      wait = Math.max(wait, ++gap);
      idle++;
    } else gap = 0;
    if (hand) {
      if (!hand()) hand = null;
    } else {
      if (busy) guest();
      frame();
    }
    t++;
    if (t === 45 * 3600) activeShare = earned / state().run.company.lifetime;
  }
  const minimum = Math.min(...receipts.map((r) => r.ratio));
  const good = Math.min(...careful);
  const { encore, bird, tour, bite, school } = times;
  const ok =
    wait <= 40 * 60 &&
    encore >= 6 * 3600 &&
    encore <= 11 * 3600 &&
    bird - encore <= 8 * 60 + 1 &&
    tour >= 14 * 3600 &&
    bite >= tour &&
    bite <= 24 * 3600 &&
    school <= 35 * 3600 &&
    activeShare > 0.5 &&
    receipts.length > 0 &&
    minimum >= 2.5 &&
    Number.isFinite(good) &&
    good >= 5 &&
    best >= 55 &&
    best <= 70 &&
    times.lamp_learn < times.lamp_take && times.opening < t &&
    state().run.company.jobs.some(j => j.rehearsal.record > 0) &&
    [1, 2, 3, 4].every((n) => scores.some(([job, , passed]) => job === n && passed)) &&
    scores.every(([job, score, passed]) => !passed || (score >= 55 && score <= (job === 4 ? 80 : 70)));
  const row = {
    wait: (wait / 60).toFixed(1) + 's',
    encore: clock(encore),
    bird: clock(bird),
    tour: clock(tour),
    bite: clock(bite),
    school: clock(school), opening: clock(times.opening), lamp: clock(times.lamp),
    learned: clock(times.lamp_learn), passed: clock(times.lamp_take),
    bonus: receipts.map((r) => r.ratio.toFixed(2)).join(' / '),
    careful: good.toFixed(2),
    takes: scores.map(([, s]) => s).join(' / '),
    check: ok ? 'PASS' : 'FAIL',
  };
  return { row, ok, receipts, scores, times, idle, activeShare };
}
export async function report(verbose = false) {
  const { row, ok, activeShare } = await newcomer(verbose);
  // Same driver against 57a4a1b3, recorded once. No git or browser needed to run this gate.
  const before = {
    wait: '255.7s',
    encore: '25:00',
    bird: '25:06',
    tour: '—',
    bite: '—',
    school: '—',
    bonus: '0.25 / 0.26 / 0.00',
    careful: '6.44',
    takes: '65 / 69 / 57',
    check: 'Historical miss',
  };
  console.table({ '0.2.1 recorded': before, '0.5.0 · 45 min': row });
  console.log('Extra echoes from play at 45 min', (activeShare * 100).toFixed(1) + '% of gross');
  assert.ok(ok, 'newcomer pacing and production pay');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await report(process.argv.includes('--trace'));
