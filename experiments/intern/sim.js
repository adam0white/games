// Intern to CEO. The caller supplies elapsed seconds. Deadlines are integer milliseconds
// so a closed tab and a running tab settle the same order at the same instant.
import { share } from '../kit/econ.js';

const TARGET = [3, 7];
const GOAL = [2, 3, 3, 3, 3, 3, 3];
const RESOURCES = [
  'cash', 'parts', 'reused', 'newParts', 'trust', 'crews', 'branches', 'stores',
  'freight', 'depots', 'kits', 'relays', 'worlds', 'ready',
];
const SHELF = 6;
const ms = seconds => Math.round(seconds * 1000);
const now = s => ms(s.elapsed);
const clock = (s, time) => { s.elapsed = time / 1000; };

function lamp(kind) {
  return { kind, phase: 'closed', gauge: 0, target: TARGET[kind], quality: 0, failed: false };
}

export function create(seed = 1) {
  seed = Number(seed) >>> 0;
  return {
    v: 1, seed, elapsed: 0, stage: 0, done: false, bench: lamp(seed % 2),
    manual: 0, jobs: 0, skill: [0, 0], first: null, solo: null, order: null,
    completed: GOAL.map(() => 0), carried: GOAL.map(() => 0), lastChoice: null, ledger: [], deliveries: [],
    cash: 6, parts: 0, reused: 0, newParts: 0, trust: 0, crews: 1, branches: 0,
    stores: 0, freight: 0, depots: 0, kits: 0, relays: 0, worlds: 0, ready: 0,
    nextJob: 0,
  };
}

// Once Mina knows both contacts she alternates them, including on the first solo
// repair. A rough bend works but takes an extra seating check on that shape.
function jobSeconds(s, job = s.jobs) {
  const kind = (s.seed % 2 + job) % 2;
  return s.skill[kind] === 2 ? 12 : 18;
}

// A worker can pack while the player is away. Demonstrated contact quality
// determines how much final fitting the receiving crew still needs to do.
function packingSeconds(s, lamps) {
  const [leaf, coil] = s.skill;
  return Math.round(lamps * (2 + leaf + coil) / 4);
}

function canHandoff(s) {
  if (s.done || s.solo || s.order || s.stage === 6) return false;
  return s.completed[s.stage] >= GOAL[s.stage];
}

function entry(s, stage) {
  const record = {
    stage, at: s.elapsed, choice: s.lastChoice, kind: s.first.kind,
    quality: s.first.quality, manual: s.manual, jobs: s.jobs, carried: [...s.carried],
  };
  for (const key of RESOURCES) record[key] = s[key];
  s.ledger.push(record);
}

// Resources are reserved at dispatch. Receipts are settled on delivery. A lamp
// already on the shelf is one less to pack; it cannot be promised to two orders.
function quote(s, choice) {
  const a = choice === 'a';
  const cost = {}, gain = {};
  const support = GOAL.map(() => 0);
  let seconds = 0;
  let prep = 0;
  if (s.done) return { seconds, prep, cost, gain, support, delta: {} };
  switch (s.stage) {
    case 1:
      if (a) { cost.parts = 1; gain.reused = 1; }
      else { cost.cash = 4; gain.newParts = 2; }
      gain.cash = a ? 5 : 6;
      gain.trust = a ? 1 : 2;
      seconds = a ? 72 : 62;
      break;
    case 2:
      if (a) { gain.trust = 3; gain.cash = 4; }
      else { cost.cash = 3; gain.cash = 14; gain.kits = 1; }
      seconds = (a ? 79 : 94) - 18 * share(s.trust, 5);
      break;
    case 3:
      if (a) { gain.crews = 2; }
      else { cost.cash = 4; gain.branches = 2; gain.cash = 2; }
      seconds = (a ? 83 : 94) - 19 * share(a ? s.trust : s.crews, 4);
      break;
    case 4:
      if (a) { gain.stores = 2; }
      else { gain.freight = 3; }
      seconds = (a ? 85 : 91) - 21 * share(a ? s.crews : s.branches, 3);
      break;
    case 5:
      if (a) { gain.depots = 2; }
      else { gain.kits = 4; }
      seconds = (a ? 91 : 85) - 20 * share(a ? s.stores : s.freight, 3);
      break;
    case 6: {
      const distance = [80, 111, 146][s.worlds];
      if (a) gain.relays = 1;
      gain.worlds = 1;
      const network = 0.12 * share(s.depots, 3) + 0.10 * share(s.kits, 4);
      // A relay costs a launch and helps this and every subsequent crossing.
      // Distance increases between settlements, so placement matters.
      prep = a ? 30 - 8 * share(s.freight, 4) : 0;
      const flight = distance * (1 - network) * (1 - 0.44 * share(s.relays + (a ? 1 : 0), 1.5));
      seconds = prep + flight;
      break;
    }
    default:
      return { seconds: 0, prep: 0, cost, gain, support, delta: {} };
  }
  const lamps = Math.min(3, s.ready);
  if (lamps) cost.ready = lamps;
  // Each delegate handles a specific task on the new commission: pack finished
  // lamps, pre-sort parts, verify customer addresses, assign crews, consolidate
  // loads, and equip the receiving depot. Their own earlier choices set capacity.
  const capacity = [0, s.reused + s.newParts, s.trust, s.crews + s.branches,
    s.stores + s.freight, s.depots + s.kits];
  support[0] = packingSeconds(s, lamps);
  for (let role = 1; role < s.stage; role++) support[role] = Math.round(4 * share(capacity[role], 4));
  const saved = support.reduce((sum, n) => sum + n, 0);
  seconds = Math.round(seconds - saved);
  prep = Math.round(prep);
  const delta = { ...gain };
  for (const [key, n] of Object.entries(cost)) delta[key] = (delta[key] || 0) - n;
  return { seconds, prep, cost, gain, support, delta };
}

function canOrder(s, option) {
  return !s.done && s.stage > 0 && !s.order &&
    Object.entries(option.cost).every(([key, n]) => s[key] >= n);
}

export function view(s) {
  const options = { a: quote(s, 'a'), b: quote(s, 'b') };
  const t = now(s);
  const soloEta = s.solo ? (s.solo.end - t) / 1000 : 0;
  const phaseEta = s.solo ? (s.solo.start + (s.solo.phase + 1) * s.solo.step - t) / 1000 : 0;
  let leg = null;
  if (s.order) leg = s.stage < 6 ? 'work' : t < s.order.launch ? 'relay' : 'flight';
  return {
    options, goal: GOAL[s.stage], canHandoff: canHandoff(s),
    canA: canOrder(s, options.a), canB: canOrder(s, options.b),
    leg, eta: s.order ? (s.order.end - t) / 1000 : 0, soloEta, phaseEta,
    benchSeconds: jobSeconds(s), batchSaving: packingSeconds(s, 3), jobEta: s.nextJob ? (s.nextJob - t) / 1000 : 0,
  };
}

function startOrder(s, choice) {
  const option = quote(s, choice);
  if (!canOrder(s, option)) return;
  for (const [key, n] of Object.entries(option.cost)) s[key] -= n;
  s.order = {
    stage: s.stage, choice, start: now(s), launch: now(s) + ms(option.prep),
    end: now(s) + ms(option.seconds), gain: option.gain, support: option.support,
  };
  if (!s.nextJob) s.nextJob = now(s) + ms(jobSeconds(s));
}

function finishOrder(s) {
  const o = s.order;
  for (const [key, n] of Object.entries(o.gain)) s[key] += n;
  for (let role = 0; role < s.stage; role++) if (o.support[role]) s.carried[role]++;
  s.completed[s.stage]++;
  s.lastChoice = o.choice;
  s.order = null;
  if (s.stage !== 6) return;
  s.deliveries.push({
    world: s.worlds, choice: o.choice, departed: o.launch / 1000,
    arrived: s.elapsed, relays: s.relays,
  });
  if (s.worlds === GOAL[6]) {
    s.done = true;
    s.nextJob = 0;
    entry(s, 6);
  }
}

function testLamp(s) {
  const b = s.bench;
  const error = Math.abs(b.target - b.gauge);
  if (error > 1) { b.failed = true; return; }
  b.phase = 'lit';
  b.failed = false;
  b.quality = error === 0 ? 2 : 1;
  s.first ??= { kind: b.kind, quality: b.quality };
  s.manual++;
  s.parts++;
  s.skill[b.kind] = Math.max(s.skill[b.kind], b.quality);
  s.completed[0] = s.skill.filter(Boolean).length;
  if (s.stage === 0) return;
  if (s.order && s.stage < 6) {
    // This hand-finished unit fills part of the current work order.
    s.order.end = Math.max(now(s), s.order.end - ms(4 * b.quality));
    if (s.order.end === now(s)) finishOrder(s);
  } else {
    s.ready = Math.min(SHELF, s.ready + 1);
    if (s.ready === SHELF) s.nextJob = 0;
  }
}

export function act(state, action, value) {
  if (state.done || state.solo) return state;
  const s = structuredClone(state);
  const b = s.bench;
  switch (action) {
    case 'open':
      if (b.phase === 'closed') b.phase = 'open';
      break;
    case 'adjust':
      if (b.phase === 'open' && Number.isFinite(value)) {
        b.gauge = Math.max(0, Math.min(10, Math.round(value)));
        b.failed = false;
      }
      break;
    case 'test':
      if (b.phase === 'open') testLamp(s);
      break;
    case 'next':
      if (b.phase === 'lit') s.bench = lamp(1 - b.kind);
      break;
    case 'handoff':
      if (!canHandoff(s)) break;
      if (s.stage === 0) {
        const start = now(s);
        const step = ms(jobSeconds(s)) / 3;
        s.solo = { kind: s.seed % 2, phase: 0, start, step, end: start + 3 * step };
      } else {
        entry(s, s.stage);
        s.stage++;
        s.lastChoice = null;
      }
      break;
    case 'a':
    case 'b':
      startOrder(s, action);
      break;
  }
  return s;
}

function fillShelf(s, until) {
  // Finite shelf capacity bounds this loop to six jobs, even after years away.
  while (s.nextJob && s.nextJob <= until) {
    s.jobs++;
    s.ready++;
    if (s.ready === SHELF) s.nextJob = 0;
    else s.nextJob += ms(jobSeconds(s));
  }
}

export function advance(state, seconds) {
  if (state.done || !Number.isFinite(seconds) || seconds <= 0) return state;
  const s = structuredClone(state);
  const until = Math.min(Number.MAX_SAFE_INTEGER, now(s) + ms(seconds));
  if (s.solo) {
    if (until < s.solo.end) {
      s.solo.phase = Math.floor((until - s.solo.start) / s.solo.step);
      clock(s, until);
      return s;
    }
    clock(s, s.solo.end);
    s.solo = null;
    s.jobs++;
    s.ready++;
    entry(s, 0);
    s.stage = 1;
    s.nextJob = now(s) + ms(jobSeconds(s));
  }
  if (s.order && s.order.end <= until) {
    fillShelf(s, s.order.end);
    clock(s, s.order.end);
    finishOrder(s);
    if (s.done) return s;
  }
  fillShelf(s, until);
  clock(s, until);
  return s;
}

const natural = n => Number.isSafeInteger(n) && n >= 0;
const validTime = n => Number.isFinite(n) && n >= 0 && Number.isSafeInteger(ms(n));
const choice = v => v === 'a' || v === 'b';
const fit = b => b && [0, 1].includes(b.kind) && [1, 2].includes(b.quality);

export function restore(data) {
  if (!data || data.v !== 1 || !natural(data.seed) || !validTime(data.elapsed) ||
      !natural(data.stage) || data.stage > 6 || typeof data.done !== 'boolean') return null;
  if (![...RESOURCES, 'manual', 'jobs', 'nextJob'].every(k => natural(data[k])) ||
      data.ready > SHELF || data.worlds > 3 || data.done !== (data.worlds === 3)) return null;
  if (!Array.isArray(data.skill) || data.skill.length !== 2 || !data.skill.every(n => natural(n) && n <= 2) ||
      !Array.isArray(data.completed) || data.completed.length !== 7 || !data.completed.every(natural)) return null;
  const counts = a => Array.isArray(a) && a.length === GOAL.length && a.every(natural);
  if (!counts(data.carried)) return null;
  const b = data.bench;
  if (!b || ![0, 1].includes(b.kind) || b.target !== TARGET[b.kind] || !natural(b.gauge) || b.gauge > 10 ||
      !['closed', 'open', 'lit'].includes(b.phase) || !natural(b.quality) || b.quality > 2 ||
      typeof b.failed !== 'boolean' || (data.manual ? !fit(data.first) : data.first !== null)) return null;
  const t = now(data);
  if (data.nextJob && (data.nextJob <= t || data.stage === 0 || data.done || data.ready === SHELF)) return null;
  const solo = data.solo;
  if (solo !== null && (!solo || data.stage !== 0 || ![0,1].includes(solo.kind) ||
      !natural(solo.start) || !natural(solo.step) || !solo.step || solo.start > t ||
      solo.end !== solo.start + 3 * solo.step || solo.end <= t ||
      solo.phase !== Math.floor((t - solo.start) / solo.step))) return null;
  const o = data.order;
  if (o !== null && (!o || !data.stage || data.done || o.stage !== data.stage || !choice(o.choice) ||
      !natural(o.start) || !natural(o.end) || !natural(o.launch) || o.start > t || o.end <= t ||
      o.launch < o.start || o.launch > o.end || !counts(o.support) || !o.gain || typeof o.gain !== 'object' ||
      !Object.entries(o.gain).every(([k,n]) => RESOURCES.includes(k) && natural(n)))) return null;
  if (!Array.isArray(data.ledger) || data.ledger.length !== data.stage + Number(data.done) ||
      !data.ledger.every((e, i) => e && e.stage === i && validTime(e.at) && fit(e) &&
        counts(e.carried) && RESOURCES.every(k => natural(e[k])) && natural(e.jobs) && natural(e.manual))) return null;
  if (!Array.isArray(data.deliveries) || data.deliveries.length !== data.worlds ||
      !data.deliveries.every((d, i) => d && d.world === i + 1 && choice(d.choice) &&
        validTime(d.departed) && validTime(d.arrived) && d.departed <= d.arrived && natural(d.relays))) return null;
  return structuredClone(data);
}
