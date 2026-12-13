export const VERSION = '0.3.2';
export const SEED = 4302;
export const SAVE_KEY = 'intern-water:run:v1';
export const PIPE_PERIOD = 45_000;
export const PIPE_CAP = 6;
export const PIPE_COST = 3;
export const FORECASTS = 3;
export const TANK_CAP = 4;
export const BUFFER_CAP = 2;
export const INLET_CAP = 2;
export const PERMITS = ['cross', 'tank'];
export const POLICIES = ['main', 'local'];
export const DISTRICTS = ['ridge', 'terrace'];
export const LATERALS = ['mill', 'baths', 'orchard'];
export const MOVE_LIMITS = [3, 3, 3];
const SIDE_DRAW = [[1, 2, 1], [2, 1, 2], [2, 2, 2]];
const SIDE_INLET = [3, 4, 4];
const emptyDraft = () => ({ policy: 'main', valves: [0, 0, 0], moves: 0 });
const moveCount = draft => Number(draft.policy === 'local') + draft.valves.filter(Boolean).length;
const begin = (permit = null, site = null) => ({ permit, site, draft: emptyDraft(), committed: [] });

export const action = (kind, value) => ({ kind, value });
const orders = [
  { supply: 6, need: 3, cap: 4 },
  { supply: 8, need: 4, cap: 4 },
  { supply: 5, need: 2, cap: 3 },
];
const tests = [{ supply: 4, need: 3, cap: 3 }, { supply: 7, need: 3, cap: 5 }];
const routines = [{ supply: 8, need: 3, cap: 5 }, { supply: 6, need: 3, cap: 4 }, { supply: 7, need: 4, cap: 4 }];
export const zeroGates = () => [0, 0];

export function create(seed = SEED) {
  return {
    v: 1, seed, stage: 'title', job: 0, gates: zeroGates(), samples: [], notice: '',
    lesson: null, audition: null, clock: 0, crewAt: null, stockAt: null, backline: false,
    traced: false, links: [], buffer: null, district: null, inspect: null, logs: 0,
    plan: { permit: null, policy: null }, forecast: null, seenForecast: false,
    ghost: null, forecasts: FORECASTS, steward: null, result: null, neraChecked: false, charterRead: false,
  };
}

// Time is an input supplied by the host. Layout and animation never advance this clock themselves.
export function elapse(state, stamp) {
  return Number.isSafeInteger(stamp) && stamp > state.clock ? { ...state, clock: stamp } : state;
}
export function pipeStock(state) {
  return state.crewAt === null ? 0 : Math.min(PIPE_CAP, Math.floor((state.clock - state.stockAt) / PIPE_PERIOD));
}

export function order(state) {
  if (state.stage === 'tender') return orders[state.job];
  if (state.stage === 'audition') return tests[state.audition.turn];
  return orders.at(-1);
}

export function split({ supply, need, cap }, [clinicGate, bankGate]) {
  const clinic = Math.min(supply, clinicGate);
  const tank = Math.min(supply - clinic, bankGate, cap);
  const spill = supply - clinic - tank;
  const ok = clinic >= need && clinic <= need + 1 && tank >= 1 && !spill && clinicGate + bankGate === supply && bankGate <= cap;
  return { clinic, tank, spill, ok, over: Math.max(0, clinicGate + bankGate - supply), need, clinicGate, bankGate };
}

export function splitIssue(job, gates) {
  const flow = split(job, gates);
  if (flow.over) return { key: 'inletOver', n: flow.over };
  if (flow.bankGate > job.cap) return { key: 'tankOver', n: flow.bankGate - job.cap };
  if (flow.clinicGate < job.need) return { key: 'clinicUnder', n: job.need - flow.clinicGate };
  if (flow.clinicGate > job.need + 1) return { key: 'clinicOver', n: flow.clinicGate - job.need - 1 };
  if (flow.bankGate < 1) return { key: 'tankUnder' };
  if (flow.spill) return { key: 'inletUnder', n: flow.spill };
  return null;
}

export function lessonOptions(state) {
  const found = new Map();
  for (const [index, gates] of state.samples.entries()) {
    const kind = gates[0] === orders[index].need ? 'bank' : 'boost';
    found.set(kind, { kind });
  }
  const last = state.samples.at(-1);
  if (last) found.set('fixed', { kind: 'fixed', gates: last });
  return [...found.values()];
}

export function prescribe(lesson, job) {
  if (lesson.kind === 'fixed') return lesson.gates;
  const clinic = Math.min(job.supply, job.need + Number(lesson.kind === 'boost' && job.supply > job.need + 1));
  return [clinic, job.supply - clinic];
}

export function operation(state) {
  if (state.crewAt === null) return null;
  const cycle = Math.floor(Math.max(0, state.clock - state.crewAt) / 7_000);
  const job = routines[(cycle + state.logs) % routines.length];
  return { ...split(job, prescribe(state.lesson, job)), supply: job.supply };
}

export function districtPulse(buffer) {
  const local = DISTRICTS.indexOf(buffer);
  const direct = [3, 3];
  direct[local]--;
  return { given: [3, 3], direct, use: local };
}

// The first sheet is authored. Subsequent sheets vary the prefill, two shortage flows and closed branch.
export function incident(seed) {
  if (seed === SEED) return { supply: [10, 5, 3], closed: 1 };
  const draw = (salt, count) => {
    let n = Math.imul((seed ^ salt) >>> 0, 0x45d9f3b);
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    return ((n ^ (n >>> 16)) >>> 0) % count;
  };
  return { supply: [8 + draw(15, 3), 4 + draw(97, 2), 3 + draw(55, 3)], closed: draw(87, 2) };
}

export function forecastTurn(sheet, lesson, buffer, backline, plan, turn, carried = [0, 0, 0]) {
  const localFirst = plan.policy === 'local';
  const cross = plan.permit === 'cross';
  const cap = capacities(buffer, plan.permit, plan.site);
  const stock = [...carried];
  const closed = turn === 2 ? sheet.closed : -1;
  const extra = turn === 0 && lesson.kind === 'bank' ? 2 : 0;
  const relief = [turn && lesson.kind === 'boost' ? 1 : 0, turn === 2 && backline ? 1 : 0];
  const given = [...relief];
  const local = [0, 0];
  const shared = [0, 0];
  const direct = [0, 0];
  const stored = [0, 0, 0];
  let supply = sheet.supply[turn];
  let crossed = 0;
  const open = closed === 0 ? 1 : 0;
  const drawLocal = at => {
    const units = Math.min(3 - given[at], stock[at]);
    local[at] += units;
    given[at] += units;
    stock[at] -= units;
  };
  const moveMain = (at, throughCross = false) => {
    const limit = throughCross ? 3 - crossed : 3;
    const units = Math.min(3 - given[at], supply, limit);
    if (throughCross) crossed += units;
    direct[at] += units;
    given[at] += units;
    supply -= units;
  };
  const drawShared = (at, throughCross = false) => {
    const limit = throughCross ? 3 - crossed : 3;
    const units = Math.min(3 - given[at], stock[2], limit);
    if (throughCross) crossed += units;
    shared[at] += units;
    given[at] += units;
    stock[2] -= units;
  };

  if (plan.policy) {
    if (localFirst) DISTRICTS.forEach((_, at) => drawLocal(at));
    moveMain(open);
    if (closed < 0) moveMain(1 - open);
    else if (cross) moveMain(closed, true);
    if (!localFirst) DISTRICTS.forEach((_, at) => drawLocal(at));
    drawShared(open);
    if (closed < 0 || cross) drawShared(1 - open, closed >= 0);
  }

  // Water already banked by the apprentice joins the surplus only after today's orders are filled.
  supply += extra;
  const fills = cap.map((_, at) => at).sort((a, b) => {
    const first = DISTRICTS.indexOf(buffer);
    return Number(b === first) - Number(a === first) || b - a;
  });
  if (turn === 0 && plan.policy) {
    for (const at of fills) {
      const units = Math.min(cap[at] - stock[at], supply);
      stock[at] += units;
      stored[at] = units;
      supply -= units;
    }
  }
  return { given, local, shared, direct, relief, closed, crossed, extra, stored, stock, spill: supply };
}

export function capacities(buffer, permit, site = 'terrace') {
  return [
    ...DISTRICTS.map(key => BUFFER_CAP * Number(buffer === key) + TANK_CAP * Number(permit === 'tank' && (site ?? 'terrace') === key)),
    INLET_CAP * Number(permit === 'cross'),
  ];
}

export function shiftBrief(state, turn = state.steward.committed.length) {
  const sheet = incident(state.seed);
  return {
    turn, main: sheet.supply[turn], closed: turn === 2 ? sheet.closed : -1,
    side: SIDE_INLET[turn], needs: SIDE_DRAW[turn], moves: MOVE_LIMITS[turn],
    priority: turn === 2 ? (state.seed >>> 0) % LATERALS.length :
      state.lesson.kind === 'boost' ? [2, 1][turn] : [1, 0][turn],
  };
}

export function runShift(state, turn, draft, carried) {
  const { permit, site } = state.steward;
  const row = forecastTurn(incident(state.seed), state.lesson, state.buffer, state.backline, { permit, site, policy: draft.policy }, turn, carried);
  const { side, needs } = shiftBrief(state, turn);
  const requested = draft.valves.reduce((a, b) => a + b, 0);
  // A pressure interlock closes the side header if its settings exceed the branch inlet.
  const sideGiven = draft.valves.map((units, i) => requested > side ? 0 : Math.min(units, needs[i]));
  return { ...row, sideGiven, sideOver: Math.max(0, requested - side), sideSpill: side - sideGiven.reduce((a, b) => a + b, 0) };
}

export function currentShift(state, draft = state.steward.draft) {
  const turn = state.steward.committed.length;
  return runShift(state, turn, draft, state.steward.committed.at(-1)?.row.stock);
}

const totalSide = row => row.sideGiven.reduce((sum, units) => sum + units, 0);

export function sideOrderMet(brief, row) {
  return totalSide(row) >= brief.side && row.sideGiven[brief.priority] >= brief.needs[brief.priority];
}

export function hasPriorityValve(state) {
  if (state.stage !== 'steward' || state.steward.permit !== 'cross') return false;
  const carried = state.steward.committed.at(-1)?.row.stock;
  if (!carried?.slice(0, 2).some(Boolean)) return false;
  const draft = state.steward.draft;
  const main = currentShift(state, { ...draft, policy: 'main' });
  const stock = currentShift(state, { ...draft, policy: 'local' });
  return main.local.some((units, i) => units !== stock.local[i]);

}

function tally(turns) {
  const totals = DISTRICTS.map((_, at) => turns.reduce((sum, row) => sum + row.given[at], 0));
  const total = totals[0] + totals[1];
  return { turns, totals, total, final: turns.at(-1).given, passed: total === 18 };
}

// Model the original hydraulic contract with a fixed main-handle position across the three shifts.
export function predict(state, plan) {
  const sheet = incident(state.seed);
  const turns = [];
  for (let turn = 0; turn < 3; turn++) turns.push(forecastTurn(sheet, state.lesson, state.buffer, state.backline, plan, turn, turns.at(-1)?.stock));
  return tally(turns);
}

function replay(state, patch, policy) {
  const turns = [];
  for (const [turn, { draft }] of state.steward.committed.entries()) {
    turns.push(runShift({ ...state, ...patch }, turn, policy ? { ...draft, policy } : draft, turns.at(-1)?.stock));
  }
  return turns;
}

function settle(state) {
  const turns = state.steward.committed.map(({ row }) => row);
  const live = tally(turns);
  const withoutNera = replay(state, { lesson: { kind: 'neutral' } });
  const withoutBuild = replay(state, { steward: { ...state.steward, permit: null } });
  const withoutBuffer = replay(state, { buffer: null });
  const withoutBackline = replay(state, { backline: false });
  const final = turns[2];
  const held = DISTRICTS.map((_, at) => {
    if (final.given[at] !== 3) return 'heldShort';
    const needsNera = withoutNera[2].given[at] < 3;
    if (withoutBuild[2].given[at] < 3) {
      const build = state.steward.permit === 'cross' ? 'heldCross' : 'heldCistern';
      return needsNera ? build + (state.lesson.kind === 'bank' ? 'Bank' : 'Boost') : build;
    }
    if (needsNera) return 'heldNera';
    if (withoutBuffer[2].given[at] < 3) return 'heldBuffer';
    if (withoutBackline[2].given[at] < 3) return 'heldBackline';
    return final.local[at] > 0 ? 'heldReserve' : 'heldMain';
  });
  const sideTotal = turns.reduce((sum, row) => sum + totalSide(row), 0);
  const passed = live.passed && turns.every((row, turn) => sideOrderMet(shiftBrief(state, turn), row));
  const neraHeld = final.given.some((units, at) => units === 3 && withoutNera[2].given[at] < 3);
  return { live: { ...live, passed }, sideTotal, held, neraHeld };
}

export function commitIssue(state) {
  if (state.stage !== 'steward') return 'commitUnavailable';
  if (!state.steward.permit) return 'commitBuild';
  if (!state.steward.draft.valves.some(Boolean)) return 'commitValve';
  if (currentShift(state).sideOver) return 'commitOver';
  return null;
}

export const canCommit = state => commitIssue(state) === null;

export function charterRepair(state) {
  const turns = state.result?.live.turns;
  if (!turns || state.result.live.passed) return null;
  for (const [turn, row] of turns.entries()) {
    const at = row.given.findIndex(units => units < 3);
    if (at !== -1) {
      const alternatives = [
        ['repairBackline', { backline: true }],
        ['repairCross', { steward: { ...state.steward, permit: 'cross', site: null } }],
        ['repairCistern', { steward: { ...state.steward, permit: 'tank', site: DISTRICTS[at] } }, 'main'],
      ];
      const repair = alternatives.find(([, patch, policy]) => replay(state, patch, policy)[turn].given[at] === 3);
      return { key: repair?.[0] ?? 'repairWater', station: DISTRICTS[at], n: 3 - row.given[at], shift: turn + 1 };
    }
    const brief = shiftBrief(state, turn);
    const recordedInlet = totalSide(row) + row.sideSpill;
    if (recordedInlet > brief.side) {
      brief.side = recordedInlet;
      if (turn < 2) brief.priority = row.sideGiven.findIndex((units, i) => units < brief.needs[i]);
      if (brief.priority === -1) continue;
    }
    if (!sideOrderMet(brief, row)) {
      const priorityShort = row.sideGiven[brief.priority] < brief.needs[brief.priority];
      const at = priorityShort ? brief.priority : row.sideGiven.findIndex((units, i) => units < brief.needs[i]);
      const n = brief.needs[at] - row.sideGiven[at];
      return { key: n > row.sideSpill ? 'repairRedirect' : 'repairValve', station: LATERALS[at], n, shift: turn + 1 };
    }
  }
  return null;
}

// Live inputs and the timing bots use these same control names. null means the primary slot is an instruction.
export function primary(state) {
  switch (state.stage) {
    case 'title': return action('start');
    case 'tender': return action('dispatch');
    case 'lesson': return state.lesson ? action('audition') : null;
    case 'audition':
      if (state.audition.turn === 0) return action('unseen');
      return state.audition.pass ? action('handoff') : action('revise');
    case 'district':
      if (state.district) return action('checkpoint');
      return state.traced && state.links.length === 2 && state.buffer ? action('districtTest') : null;
    case 'steward': return state.steward.permit && state.forecasts > 0 && !state.ghost ? action('forecast') : null;
    case 'end': return state.charterRead ? null : action('readCharter');
    default: return null;
  }
}

export const buildingLocked = state => ['end', 'review'].includes(state.stage) ||
  state.stage === 'steward' && state.steward.committed.length > 0;

export const canLayBackline = state => ['district', 'steward'].includes(state.stage) && !state.backline;
export const canBuyBackline = state => canLayBackline(state) && pipeStock(state) >= PIPE_COST;

function restoreSteward(saved) {
  const pending = saved.steward.draft;
  const draft = emptyDraft();
  const state = { neraChecked: false, ...saved, steward: { ...saved.steward, draft } };
  if (pending?.policy === 'local' && hasPriorityValve(state)) draft.policy = 'local';

  const { needs, side, moves, priority } = shiftBrief(state);
  let waterLeft = side;
  let movesLeft = moves - moveCount(draft);
  // Preserve the starred order first when the old allocations no longer fit.
  for (const i of [priority, ...needs.keys()].filter((i, position) => position === 0 || i !== priority)) {
    if (!waterLeft || !movesLeft) break;
    const units = pending?.valves?.[i];
    if (!Number.isInteger(units) || units <= 0) continue;
    draft.valves[i] = Math.min(units, needs[i], waterLeft);
    waterLeft -= draft.valves[i];
    movesLeft--;
  }
  draft.moves = moveCount(draft);

  if (state.ghost) {
    const compatible = state.steward.permit && Object.entries(currentShift(state)).every(([key, value]) =>
      JSON.stringify(value) === JSON.stringify(state.ghost[key]));
    if (!compatible) {
      state.ghost = null;
      state.forecasts = Math.min(FORECASTS, (saved.forecasts ?? FORECASTS) + 1);
    }
  }
  return state;
}

export function restore(saved) {
  if (saved?.v !== 1 || !['tender', 'lesson', 'audition', 'district', 'steward', 'review', 'end'].includes(saved.stage)) return null;
  if (saved.steward && saved.stage === 'steward') return restoreSteward(saved);
  if (saved.steward && saved.result) return { neraChecked: false, ...saved, stage: 'end', charterRead: true };
  if (!['steward', 'review', 'end'].includes(saved.stage)) return { neraChecked: false, ...saved };
  // A 0.1 preview never committed any water. Keep completed charters and carry the
  // permit into a new playable incident for old in-progress and returned charters.
  if (saved.stage === 'end') return { ...saved, legacyEnd: true, neraChecked: true, charterRead: true };
  return {
    ...saved, stage: 'steward', steward: begin(saved.plan?.permit, saved.plan?.permit === 'tank' ? 'terrace' : null),
    forecast: null, ghost: null, forecasts: FORECASTS, result: null, inspect: null, neraChecked: true,
  };
}

export function reduce(state, input) {
  if (!input) return state;
  const { kind, value } = input;
  const { stage } = state;
  const next = patch => ({ ...state, notice: '', ...patch });
  if (kind === 'inspect' && state.crewAt !== null && ['station', 'ridge', 'terrace', 'hub', ...LATERALS].includes(value)) {
    return next({ inspect: state.inspect === value ? null : value, traced: state.traced || stage === 'district' && value === 'hub',
      neraChecked: state.neraChecked || value === 'station' });
  }
  if (kind === 'buy' && canBuyBackline(state)) {
    const base = Math.max(state.stockAt, state.clock - PIPE_CAP * PIPE_PERIOD);
    return next({ backline: true, stockAt: base + PIPE_COST * PIPE_PERIOD, ghost: null, notice: 'purchased' });
  }
  switch (stage) {
    case 'title':
      if (kind === 'start') return next({ stage: 'tender' });
      break;
    case 'tender':
      if (kind === 'gate' && Number.isInteger(value?.at) && [0, 1].includes(value.at) && Number.isInteger(value.units) && value.units >= 0 && value.units <= order(state).supply) {
        if (state.gates[value.at] === value.units) return state;
        const gates = [...state.gates];
        gates[value.at] = value.units;
        return next({ gates });
      }
      if (kind === 'dispatch') {
        if (!split(order(state), state.gates).ok) {
          if (state.notice === 'dispatchPass' || state.notice === 'dispatchFail') return state;
          return next({ notice: 'dispatchFail' });
        }
        const samples = [...state.samples, state.gates];
        if (samples.length === orders.length) return next({ stage: 'lesson', samples });
        return next({ job: state.job + 1, gates: zeroGates(), samples, notice: 'dispatchPass' });
      }
      break;
    case 'lesson':
      if (kind === 'teach') {
        const lesson = lessonOptions(state).find(option => option.kind === value);
        if (lesson) return next({ lesson });
      }
      if (kind === 'audition' && state.lesson) {
        return next({ stage: 'audition', audition: { turn: 0, pass: split(tests[0], prescribe(state.lesson, tests[0])).ok } });
      }
      break;
    case 'audition':
      if (kind === 'unseen' && state.audition.turn === 0) {
        const pass = state.audition.pass && split(tests[1], prescribe(state.lesson, tests[1])).ok;
        return next({ audition: { turn: 1, pass } });
      }
      if (kind === 'revise' && state.audition.turn === 1 && !state.audition.pass) return next({ stage: 'lesson', lesson: null, audition: null });
      if (kind === 'handoff' && state.audition.turn === 1 && state.audition.pass) return next({ stage: 'district', crewAt: state.clock, stockAt: state.clock });
      break;
    case 'district':
      if (kind === 'link' && DISTRICTS.includes(value) && !state.links.includes(value) && (value !== 'terrace' || state.traced)) {
        return next({ links: [...state.links, value], logs: state.logs + 1, inspect: null, notice: 'linked' });
      }
      if (kind === 'buffer' && state.links.includes(value) && state.buffer !== value) return next({ buffer: value, district: null, inspect: null });
      if (kind === 'districtTest' && primary(state)?.kind === kind) return next({ district: districtPulse(state.buffer), inspect: null });
      if (kind === 'checkpoint' && state.district) return next({ stage: 'steward', steward: begin(), inspect: null });
      break;
    case 'steward': {
      const { steward } = state;
      const { draft, committed } = steward;
      if (!buildingLocked(state) && kind === 'build') {
        const { from, to } = value ?? {};
        const site = from === 'token' && DISTRICTS.includes(to) ? to : null;
        const permit = site ? 'tank' : DISTRICTS.includes(from) && DISTRICTS.includes(to) && from !== to ? 'cross' : null;
        if (permit && (steward.permit !== permit || steward.site !== site)) {
          return next({ steward: { ...steward, permit, site }, ghost: null });
        }
      }
      if (kind === 'valve') {
        const { at, units } = value ?? {};
        const index = LATERALS.indexOf(at);
        const adjusted = { ...draft };
        if (at === 'main' && hasPriorityValve(state) && POLICIES.includes(units) && units !== draft.policy) {
          adjusted.policy = units;
        } else if (index >= 0 && Number.isInteger(units) && units >= 0 && units <= SIDE_DRAW[committed.length][index] && units !== draft.valves[index]) {
          adjusted.valves = draft.valves.map((prior, i) => i === index ? units : prior);
        } else return state;
        adjusted.moves = moveCount(adjusted);
        if (adjusted.moves <= MOVE_LIMITS[committed.length]) {
          return next({ steward: { ...steward, draft: adjusted }, ghost: null });
        }
      }
      if (kind === 'forecast' && primary(state)?.kind === kind) {
        return next({ forecasts: state.forecasts - 1, ghost: currentShift(state) });
      }
      if (kind === 'resetShift' && draft.moves > 0) {
        return next({ steward: { ...steward, draft: emptyDraft() }, ghost: null });
      }
      if (kind === 'commit' && value === committed.length && canCommit(state)) {
        const after = { ...steward, committed: [...committed, { draft, row: currentShift(state) }], draft: emptyDraft() };
        if (after.committed.length < 3) return next({ steward: after, ghost: null, inspect: null });
        const result = settle({ ...state, steward: after });
        return next({ stage: 'end', steward: after, ghost: null, result, inspect: null, charterRead: true });
      }
      break;
    }
    case 'end':
      if (kind === 'readCharter' && !state.charterRead) return next({ charterRead: true });
      if (kind === 'title') return create(state.seed);
      if (kind === 'again') return reduce(create(state.seed), action('start'));
      if (!state.steward) break;
      if (kind === 'refit') return next({ stage: 'district', district: null, steward: null, forecasts: FORECASTS, ghost: null, result: null, inspect: null });
      if (kind === 'reopen') return next({ stage: 'steward', steward: begin(state.steward.permit, state.steward.site), forecasts: FORECASTS, ghost: null, result: null, inspect: null });
      break;
  }
  return state;
}
