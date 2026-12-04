// The gut lesson reads the same state as the field. It asks for actions but never pays for or performs them.
import { GROW, TPS, WORLD, canCall, canGrow, canGuard, canOpen, canSignal, canSwap, done, guardReady, nextWave, rangeOf } from './sim.js';
import { hostReach, need } from './explain.js';

const FIRST = 2; // the Eater can reach the left path from here
const COLLECT = { x: 58, y: 340 }; // open ground near the first Eater's catches
const VESSEL = { x: 180, y: 577 };
const GROW_ORDER = [5, 4, FIRST, 0, 1, 3, 6, 7];
const STEPS = ['open', 'watch', 'aim', 'gather', 'grow', 'signal', 'preview', 'call'];
const SIGNAL_STEP = STEPS.indexOf('signal');
const TIME = { open: 16000, watch: 38000, aim: 12000, gather: 17000, grow: 11000, signal: 12000, preview: 8000, call: 8000, reinforce: 9000, answer: 10000, guard: 9000 };

const grow = n => ({ t: 'grow', n, br: 'a' });
const lesson = (key, action = null, fields = {}) => ({ key, action, hold: false, ...fields });
const firstPool = s => s.pools[FIRST] ? FIRST : s.pools.findIndex(Boolean);

function collectorPoint(p) {
  if (!p) return COLLECT;
  // The player can open somewhere else. Move the aim lesson to open ground near that pool.
  const x = p.x > WORLD.w / 2 ? WORLD.w - COLLECT.x : COLLECT.x;
  const y = p.y < 250 ? 245 : p.y > 395 ? 494 : COLLECT.y;
  return { x, y };
}

function signalTarget(s) {
  if (s.phase !== 'wave' || s.stats.signals) return null;
  let best = null, most = s.wave >= 3 ? 0 : 1;
  for (const n of GROW_ORDER) {
    if (!canSignal(s, n)) continue;
    const p = s.pools[n], range = rangeOf(p);
    let count = 0;
    for (const f of s.foes) if (!f.dead && !f.gone && Math.hypot(f.x - p.x, f.y - p.y) <= range) count++;
    if (count > most) { best = n; most = count; }
  }
  // Fast clears and small pools can leave no crowd in reach. Ask by wave 3 while it can still help.
  const fallback = s.wave >= 3 && s.tick - (s.stats.waveAt?.[s.wave - 1] ?? 0) >= 8 * TPS;
  return best ?? (fallback ? GROW_ORDER.find(n => canSignal(s, n)) ?? null : null);
}

function coachAction(s) {
  if (s.wave < 1) return null;
  // Give the first viruses a marker at the crossing and an eater by the right tissue cell.
  // If a player already opened the spot, the ordinary Change control keeps its growth.
  const balance = ![4, 5].some(n => s.pools[n]?.kind === 'mark') ? { n: 4, kind: 'mark' }
    : hostReach(s, 1).state !== 'eater' ? { n: 1, kind: 'eat' } : null;
  if (balance) {
    const { n, kind } = balance, taken = !!s.pools[n];
    if (taken ? canSwap(s, n, kind) : canOpen(s, n, kind)) return lesson('answer', { t: taken ? 'swap' : 'open', n, kind });
  }
  if (s.prot < GROW[0]) return null;
  const answer = need(s);
  if (answer && !answer.mute && !s.pools.some(p => p?.kind === answer.kind)) {
    const { n, kind, swap } = answer;
    if (swap ? canSwap(s, n, kind) : canOpen(s, n, kind)) return lesson('answer', { t: swap ? 'swap' : 'open', n, kind });
  }
  const n = GROW_ORDER.find(i => s.pools[i]?.lv === 0 && canGrow(s, i)) ?? GROW_ORDER.find(i => canGrow(s, i));
  return n === undefined ? null : lesson('reinforce', grow(n));
}

export function createTraining() {
  let stage = 0, shownAt = null, skipped = false, run = null, started = null;
  let aimPoint = null, aimedAt = null, gathered = null, previewed = false, finished = false;
  let signal = null, signalSpent = false, signalWave = -1;
  let coach = null, coachAt = 0, guard = null, guardShown = false;

  function advance() { stage++; shownAt = null; }
  function show(key, time) {
    shownAt ??= time;
    return time - shownAt < TIME[key];
  }

  function coaching(s, time) {
    if (guardReady(s) && !guardShown) {
      guard ??= time;
      if (!s.guard && time - guard < TIME.guard) return lesson('guard', canGuard(s) ? { t: 'guard', ...VESSEL } : null, VESSEL);
      guardShown = true;
    }
    if (coach) {
      const { action, key, until } = coach;
      const p = s.pools[action.n];
      const relevant = key === 'reinforce' ? p?.lv === coach.level && canGrow(s, action.n)
        : action.t === 'swap' ? canSwap(s, action.n, action.kind) && p?.kind === coach.kind
          : canOpen(s, action.n, action.kind);
      if (relevant && time < until) return coach;
      coach = null;
      coachAt = s.tick + 5 * TPS; // let the player use the board between suggestions
    }
    if (s.tick < coachAt) return null;
    coachAt = s.tick + TPS;
    const ask = coachAction(s);
    if (!ask) return null;
    const p = s.pools[ask.action.n];
    coach = { ...ask, level: p?.lv, kind: p?.kind, until: time + TIME[ask.key] };
    return coach;
  }

  function prompt(s, time) {
    if (skipped || !s || done(s) || s.site !== 'gut' || s.opts.classic || s.opts.wild) return null;
    run = s;
    while (stage < STEPS.length) {
      const key = STEPS[stage], n = firstPool(s);
      // A late or distracted player still gets a Signal opportunity, even if an earlier exercise timed out.
      if (stage < SIGNAL_STEP && s.wave >= 3) { stage = SIGNAL_STEP; shownAt = null; continue; }
      if (key === 'open') {
        if (n !== -1) { started = n; advance(); continue; }
        if (canOpen(s, FIRST, 'eat') && show(key, time)) return lesson(key, { t: 'open', n: FIRST, kind: 'eat' });
      } else if (key === 'watch') {
        const target = s.pools[started] ? started : n;
        const fed = s.pools[target]?.kind === 'eat'
          ? s.cells.some(c => c.n === target && c.kind === 'eat' && c.rest > 0)
          : s.stats.cleared > 0;
        if (!fed && target !== -1 && s.wave < 2 && show(key, time)) return lesson(key, null, { n: target });
      } else if (key === 'aim') {
        if (aimedAt === null && show(key, time)) {
          aimPoint ??= collectorPoint(s.pools[started] ?? s.pools[n]);
          return lesson(key, { t: 'aim', ...aimPoint });
        }
      } else if (key === 'gather') {
        if (aimedAt !== null) {
          if (s.stats.gathered > aimedAt) gathered ??= { gathered: s.stats.gathered, wave: s.wave };
          else if (show(key, time)) return lesson(key, null, aimPoint);
        }
      } else if (key === 'grow') {
        if (!s.stats.grown && n !== -1 && show(key, time)) {
          const target = canGrow(s, started) ? started : (s.pools[started] ? started : n);
          if (canGrow(s, target)) return lesson(key, grow(target));
          return lesson('save', null, { n: target, cost: GROW[s.pools[target].lv] });
        }
      } else if (key === 'signal') {
        if (!s.stats.signals && s.wave < 6) {
          if (!signal && s.wave !== signalWave) {
            const target = signalTarget(s);
            if (target !== null) signal = { n: target, at: time };
          }
          if (!signal) return coaching(s, time);
          if (time - signal.at < TIME.signal) {
            if (!canSignal(s, signal.n)) signal.n = signalTarget(s);
            if (signal.n !== null) return lesson(key, { t: 'signal', n: signal.n }, { hold: !signalSpent });
            return coaching(s, time);
          }
          signalSpent = true; signalWave = s.wave; signal = null;
          return coaching(s, time);
        }
      } else if (key === 'preview') {
        if (!previewed && s.wave < 7) {
          if (!nextWave(s)) return coaching(s, time);
          if (show(key, time)) return lesson(key, { t: 'preview' });
        }
      } else if (key === 'call' && !s.stats.called && s.wave < 7) {
        if (s.phase !== 'calm' || !canCall(s)) return coaching(s, time);
        if (show(key, time)) return lesson(key, { t: 'call' });
      }
      advance();
    }
    // Done once every exercise has been offered: a lesson the player let pass still counts, or Auto would teach the same run again forever.
    finished = true;
    return coaching(s, time);
  }

  return {
    prompt,
    input(a) {
      if (a === 'preview') previewed = true;
      if (a?.t === 'aim' && STEPS[stage] === 'aim' && aimPoint && aimedAt === null && Math.hypot(a.x - aimPoint.x, a.y - aimPoint.y) < 30) aimedAt = run.stats.gathered;
    },
    skip() { skipped = true; },
    get skipped() { return skipped; },
    get finished() { return finished; },
    get gathered() { return gathered; },
  };
}
