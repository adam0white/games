// Pass the Flame: one leg of the relay. Pure and seeded: no window, no document, no Math.random.
// These are the lab page flame-a's rules (archive/lab/flame-a/sim.js). With pace 'brisk' a leg plays as it did there, state
// by state (flame-bots.mjs compares the two). The boat's place across the river is x, -1 (left bank) to 1 (right bank);
// things on the river arrive at a time (`at`, seconds into the leg) and a place (x). The flame is a percentage.
//
// Pace (a setting, default brisk):
//   brisk  flame-a's: a 60 s leg, a sheltered start, then a drain only embers can beat
//   short  the same rules in 40 s (the sheltered start and the spacing shrink with it)
//   calm   flame-b's cadence: an ember every 2.3 to 3.8 s worth 8.5, blows scaled by how strong the flame is, and a slow
//          steady drain. flame-b drained 0.7 a second and lost idle boats to its bends; this river has no drift, so the
//          drain is 3 a second (2.4 gentle, 3.8 fierce): an idle boat drops in about 28 to 45 s, and a boat that steers
//          for the embers about holds its flame. The drain waits for the first ember (2.2 s, dead ahead), so the
//          faintest flame a link can bring (1%) still reaches it.
export const PACES = ['brisk', 'short', 'calm'];
export const DIFFICULTIES = ['gentle', 'steady', 'fierce'];
export const LEG_SECONDS = { brisk: 60, short: 40, calm: 60 };
export const START_FLAME = { brisk: 76, short: 76, calm: 100 }; // a flame nobody has carried yet

export function newChain(seed, pace = 'brisk') {
  return { count: 0, flame: START_FLAME[pace] ?? 76, total: 0, seed: seed >>> 0, carriers: [] };
}

function randomFrom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let n = Math.imul(state ^ (state >>> 15), state | 1);
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

const riverRules = {
  gentle: { emberOffset: 0.19, emberSpread: 0.62, rockSpacing: 7.2, shelter: 35,
    earlyDrain: 0.5, lateDrain: 5.3, warmth: 30, minSpeed: 28 },
  steady: { emberOffset: 0.23, emberSpread: 1.06, rockSpacing: 3.2, shelter: 21,
    earlyDrain: 1.1, lateDrain: 4.65, warmth: 22, minSpeed: 28 },
  fierce: { emberOffset: 0.48, emberSpread: 0.78, rockSpacing: 3.2, shelter: 12,
    earlyDrain: 1.1, lateDrain: 7.2, warmth: 38, minSpeed: 32 }
};
// What a pace changes. k scales every time in the leg; the rest are brisk's values unless given.
const paceRules = {
  brisk: { k: 1, emberEvery: [4.8, 1.5], firstWarmth: 22, earlyWarmth: 10, rock: 12, bank: 8, cling: false, drainFrom: 3 },
  short: { k: 2 / 3, emberEvery: [4.8, 1.5], firstWarmth: 22, earlyWarmth: 10, rock: 12, bank: 8, cling: false, drainFrom: 3 },
  calm: { k: 1, emberEvery: [2.3, 1.5], firstWarmth: 8.5, earlyWarmth: 8.5, warmth: 8.5, rock: 20, bank: 7, cling: true, drainFrom: 2.3,
    drain: { gentle: 2.4, steady: 3, fierce: 3.8 } },
};
// A guttering flame clings (flame-b): a blow takes less from a weak flame than from a strong one.
const cling = flame => 0.45 + 0.55 * Math.max(0, Math.min(1, flame / 100));

export function createRun(chain, difficulty = 'steady', pace = 'brisk') {
  const rules = riverRules[difficulty], P = paceRules[pace], k = P.k, legSeconds = LEG_SECONDS[pace];
  const random = randomFrom(chain.seed);
  const pairRandom = randomFrom(chain.seed ^ 0x764fb097);
  const shelter = rules.shelter * k;
  const items = [{ at: 2.2 * k, x: 0, kind: 'ember', used: false }];
  for (let at = 6 * k; at < 58 * k; at += (P.emberEvery[0] + random() * P.emberEvery[1]) * k) {
    const side = random() - 0.5;
    items.push({ at, x: (side < 0 ? -1 : 1) * (rules.emberOffset + Math.abs(side) * rules.emberSpread), kind: 'ember', used: false });
  }
  for (let at = (12 + random() * 2) * k; at < 58 * k; at += (rules.rockSpacing + random() * 2.5) * k) {
    let x = (random() - 0.5) * 1.62;
    // Adjacent rocks make a gate around an ember instead of hiding it.
    const ember = items.find(item => item.kind === 'ember' && Math.abs(item.at - at) < 0.85 * k);
    if (ember && Math.abs(ember.x - x) < 0.3) x = ember.x + (ember.x < 0 ? 0.32 : -0.32);
    if (at < shelter && Math.abs(x) < 0.18) x = x < 0 ? -0.22 : 0.22;
    items.push({ at, x, kind: 'rock', used: false });
    if (difficulty === 'fierce') {
      // The second rock guards the other side of the channel.
      const otherBank = x < 0 ? 1 : -1;
      items.push({ at: at + 0.65 * k, x: otherBank * (0.42 + pairRandom() * 0.45), kind: 'rock', used: false });
    }
  }
  items.sort((a, b) => a.at - b.at);
  return {
    elapsed: 0, progress: 0, distance: 0, x: 0, flame: chain.flame, difficulty, pace, legSeconds,
    speed: rules.minSpeed + random() * (34 - rules.minSpeed),
    items, nextItem: 0, lastHit: -100, lastEmber: -100, outcome: null
  };
}

export function step(run, dt, targetX) {
  const events = [];
  if (run.outcome || !Number.isFinite(dt) || dt <= 0 || !Number.isFinite(targetX)) return events;
  const P = paceRules[run.pace], rules = riverRules[run.difficulty], k = P.k;
  const delta = Math.min(0.1, dt, run.legSeconds - run.elapsed);
  const target = Math.max(-1, Math.min(1, targetX));
  run.x += Math.sign(target - run.x) * Math.min(Math.abs(target - run.x), delta * 1.65);
  run.elapsed += delta;
  run.progress = run.elapsed / run.legSeconds;
  run.distance = run.elapsed * run.speed;
  const shelter = rules.shelter * k;
  if (run.elapsed > P.drainFrom * k) run.flame -= delta * (P.drain ? P.drain[run.difficulty] : (run.elapsed < shelter ? rules.earlyDrain : rules.lateDrain) / k);

  function hit(kind) {
    if (run.elapsed - run.lastHit < 1.3) return;
    run.lastHit = run.elapsed;
    run.flame -= (kind === 'bank' ? P.bank : P.rock) * (P.cling ? cling(run.flame) : 1);
    events.push({ type: 'hit', kind });
  }

  while (run.nextItem < run.items.length && run.items[run.nextItem].at <= run.elapsed) {
    const item = run.items[run.nextItem++];
    if (Math.abs(item.x - run.x) > (item.kind === 'rock' ? 0.125 : 0.17)) continue;
    item.used = true;
    if (item.kind === 'rock') hit('rock');
    else {
      // The first ember lights the lantern. The sheltered reach holds small coals.
      const warmth = item.at <= 3 * k ? P.firstWarmth : item.at < shelter ? P.earlyWarmth : P.warmth ?? rules.warmth;
      run.flame = Math.min(100, run.flame + warmth);
      run.lastEmber = run.elapsed;
      events.push({ type: 'ember', kind: 'ember' });
    }
  }
  if (Math.abs(run.x) >= 0.94) hit('bank');
  run.flame = Math.max(0, run.flame);
  if (run.flame === 0) run.outcome = 'drop';
  else if (run.elapsed >= run.legSeconds) run.outcome = 'handoff';
  return events;
}

// The scripted player the checks use: steer for the next ember within 3.5 s (flame-a's check). With `rocks`, it also
// leaves the line of a rock that is about to arrive (flame-b's seeker did; a thumb does).
export function followEmbers(run, { rocks = false } = {}) {
  const ahead = run.items.slice(run.nextItem).filter(item => item.at - run.elapsed <= 3.5);
  let want = ahead.find(item => item.kind === 'ember')?.x ?? run.x;
  if (rocks) {
    const rock = ahead.find(item => item.kind === 'rock' && item.at - run.elapsed < 0.7 && Math.abs(item.x - want) < 0.2);
    if (rock) want = rock.x + (want >= rock.x ? 0.24 : -0.24);
  }
  return want;
}
