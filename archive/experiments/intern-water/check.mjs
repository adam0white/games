import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as s from './sim.js';

const use = (state, kind, value) => s.reduce(state, s.action(kind, value));
const run = (state, commands) => commands.reduce((next, [kind, value]) => use(next, kind, value), state);
function tender(kinds = ['bank', 'boost', 'bank']) {
  let state = use(s.create(), 'start');
  for (const kind of kinds) {
    const { need, supply } = s.order(state);
    const clinic = need + Number(kind === 'boost');
    state = run(state, [['gate', { at: 0, units: clinic }], ['gate', { at: 1, units: supply - clinic }], ['dispatch']]);
  }
  return state;
}
function district(kind = 'bank') {
  return run(tender(), [['teach', kind], ['audition'], ['unseen'], ['handoff']]);
}
function checkpoint(kind = 'bank', buffer = 'ridge') {
  return run(district(kind), [['inspect', 'hub'], ['link', 'ridge'], ['link', 'terrace'], ['buffer', buffer], ['districtTest'], ['checkpoint']]);
}

test('each real dispatch accepts two balances and rejects lost, overbooked and starved water', () => {
  let state = use(s.create(), 'start');
  for (let n = 0; n < 3; n++) {
    const job = s.order(state);
    for (const extra of [0, 1]) {
      const clinic = job.need + extra;
      const bank = job.supply - clinic;
      assert.equal(s.split(job, [clinic, bank]).ok, true);
      assert.equal(s.split(job, [clinic, bank - 1]).ok, false);
      assert.equal(s.split(job, [clinic, bank + 1]).ok, false);
    }
    assert.equal(s.split(job, [0, job.supply]).ok, false);
    if (n === 1) {
      const overbooked = s.split(job, [4, 6]);
      assert.equal(overbooked.bankGate, 6);
      assert.equal(overbooked.tank, 4);
      assert.deepEqual(s.splitIssue(job, [4, 6]), { key: 'inletOver', n: 2 });
      for (let tap = 0; tap < 10; tap++) assert.equal(use(state, 'dispatch'), state);
      const wrong = run(state, [['gate', { at: 0, units: 4 }], ['gate', { at: 1, units: 6 }], ['dispatch']]);
      assert.equal(wrong.notice, 'dispatchFail');
      assert.equal(use(wrong, 'gate', { at: 1, units: 4 }).notice, '');
    }
    assert.equal(s.split(job, [job.supply, 0]).ok, false);
    state = run(state, [['gate', { at: 0, units: job.need }], ['gate', { at: 1, units: job.supply - job.need }], ['dispatch']]);
  }
  assert.equal(state.stage, 'lesson');
  assert.deepEqual(s.lessonOptions(state), [{ kind: 'bank' }, { kind: 'fixed', gates: [2, 3] }]);
  assert.equal(use(state, 'teach', 'boost'), state);
});

test('both observed adaptive lessons pass two unseen jobs and the fixed copy can be revised', () => {
  const learned = tender();
  for (const kind of ['boost', 'bank']) {
    const first = run(learned, [['teach', kind], ['audition']]);
    assert.equal(s.order(first).supply, 4);
    assert.equal(use(first, 'handoff'), first);
    const second = use(first, 'unseen');
    assert.equal(s.order(second).supply, 7);
    assert.equal(second.audition.pass, true);
    const crew = use(second, 'handoff');
    const job = s.operation(crew);
    assert.equal(job.ok, true);
    assert.equal(job.clinic, 3 + Number(kind === 'boost'));
  }
  const wrong = run(learned, [['teach', 'fixed'], ['audition'], ['unseen']]);
  assert.equal(wrong.audition.pass, false);
  assert.equal(use(wrong, 'handoff'), wrong);
  assert.deepEqual(s.lessonOptions(use(wrong, 'revise')), s.lessonOptions(learned));
});

test('trace exposes Terrace and its tested buffer and lesson survive the checkpoint', () => {
  const before = district('boost');
  assert.equal(use(before, 'link', 'terrace'), before);
  assert.equal(use(before, 'checkpoint'), before);
  assert.deepEqual(s.districtPulse('ridge').direct, [2, 3]);
  assert.deepEqual(s.districtPulse('terrace').direct, [3, 2]);
  const after = checkpoint('boost', 'terrace');
  assert.equal(after.stage, 'steward');
  assert.equal(after.buffer, 'terrace');
  assert.equal(after.lesson.kind, 'boost');
  assert.equal(after.traced, true);
  assert.equal(s.operation(after).ok, true);
});

test('same Ridge buffer and incident favor different permits for the two lessons', () => {
  const bank = checkpoint();
  const boost = checkpoint('boost');
  const main = permit => ({ permit, policy: 'main' });
  const best = (state, permit) => Math.max(...s.POLICIES.map(policy => s.predict(state, { permit, policy }).total));
  assert.equal(best(bank, 'tank'), 18);
  assert.equal(best(bank, 'cross'), 17);
  assert.equal(best(boost, 'cross'), 18);
  assert.equal(best(boost, 'tank'), 17);
  const safe = s.predict(bank, main('tank'));
  assert.deepEqual(safe.turns.map(turn => turn.stock), [[2, 4, 0], [2, 3, 0], [2, 0, 0]]);
  const bypass = s.predict(boost, main('cross'));
  assert.equal(bypass.turns[2].closed, 1);
  assert.equal(bypass.turns[2].crossed, 3);
  assert.deepEqual(bypass.turns[2].relief, [1, 0]);
});

function build(state, permit, site = 'terrace') {
  return use(state, 'build', { from: permit === 'tank' ? 'token' : 'ridge', to: site });
}
const valve = (state, at, units) => use(state, 'valve', { at, units });
const bankSide = [[1, 2, 0], [2, 1, 1], [2, 0, 2]];
const boostSide = [[0, 2, 1], [1, 1, 2], [2, 2, 0]];
function tune(state, units) {
  return s.LATERALS.reduce((next, key, i) => valve(next, key, units[i]), state);
}

test('every shift rejects filling all marks, and different lesson and build choices ratify', () => {
  const outcomes = [];
  for (const [rule, permit, allocations] of [['bank', 'tank', bankSide], ['boost', 'cross', boostSide]]) {
    let state = build(checkpoint(rule), permit);
    assert.equal(state.steward.draft.policy, 'main');
    assert.equal(s.commitIssue(state), 'commitValve');
    for (const [turn, units] of allocations.entries()) {
      const brief = s.shiftBrief(state);
      const fillAll = tune(state, brief.needs);
      assert.equal(s.commitIssue(fillAll), 'commitOver');
      assert.equal(use(fillAll, 'commit', turn), fillAll);
      state = tune(state, units);
      assert.equal(s.canCommit(state), true);
      assert.equal(s.sideOrderMet(brief, s.currentShift(state)), true);
      state = use(state, 'commit', turn);
    }
    assert.equal(state.stage, 'end');
    assert.equal(state.result.live.passed, true);
    assert.equal(state.result.sideTotal, 11);
    outcomes.push(state);
  }
  for (let turn = 0; turn < 3; turn++) {
    const [a, b] = outcomes.map(state => state.steward.committed[turn].draft.valves);
    assert.notDeepEqual(a, b);
  }
  const [win, bypass] = outcomes;
  assert.deepEqual(win.result.live.turns.map(turn => turn.stock), [[2, 4, 0], [2, 3, 0], [2, 0, 0]]);
  assert.equal(win.result.held[1], 'heldCisternBank');
  assert.equal(win.result.neraHeld, true);
  assert.deepEqual(bypass.result.held, ['heldMain', 'heldCrossBoost']);
  assert.equal(bypass.result.neraHeld, true);
});

test('forecasts spend one view, leave water untouched, and survive save and restore', () => {
  let state = build(checkpoint(), 'tank');
  assert.equal(use(state, 'build', { from: 'token', to: 'orchard' }), state);
  assert.equal(use(state, 'commit', 0), state);
  state = tune(state, bankSide[0]);
  for (let i = 0; i < s.FORECASTS; i++) {
    const draft = state.steward.draft;
    state = use(state, 'forecast');
    assert.equal(state.forecasts, s.FORECASTS - i - 1);
    assert.deepEqual(state.ghost, s.currentShift(state));
    assert.equal(state.steward.draft, draft);
    assert.deepEqual(state.steward.committed, []);
    assert.equal(use(state, 'forecast'), state);
    assert.deepEqual(s.restore(JSON.parse(JSON.stringify(state))), state);
    if (state.forecasts) state = tune(use(state, 'resetShift'), bankSide[0]);
  }
  const preview = state.ghost;
  const advanced = use(state, 'commit', 0);
  assert.equal(advanced.ghost, null);
  assert.deepEqual(advanced.steward.committed[0].row, preview);
  assert.equal(use(advanced, 'commit', 0), advanced);
  assert.equal(use(advanced, 'forecast'), advanced);
  assert.equal(build(advanced, 'cross'), advanced);
});

test('a valve only takes one pip while moved, and returning it refunds the pip at the limit', () => {
  let state = build(checkpoint('boost'), 'cross');
  assert.equal(s.hasPriorityValve(state), false);
  assert.equal(valve(state, 'main', 'local'), state);
  state = use(tune(state, boostSide[0]), 'commit', 0);
  const committed = state.steward.committed;
  assert.equal(s.hasPriorityValve(state), true);
  assert.equal(valve(state, 'main', 'main'), state);
  state = tune(valve(state, 'main', 'local'), [0, 1, 2]);
  assert.equal(state.steward.draft.moves, 3);
  assert.equal(valve(state, 'mill', 1), state);
  assert.equal(valve(state, 'orchard', 2), state);
  state = valve(state, 'orchard', 1);
  assert.equal(state.steward.draft.moves, 3);
  state = valve(state, 'main', 'main');
  assert.equal(state.steward.draft.moves, 2);
  state = valve(state, 'orchard', 0);
  assert.equal(state.steward.draft.moves, 1);
  state = use(state, 'forecast');
  const reset = use(state, 'resetShift');
  assert.equal(reset.steward.draft.moves, 0);
  assert.equal(reset.steward.draft.policy, 'main');
  assert.equal(reset.steward.committed, committed);
  assert.equal(reset.forecasts, s.FORECASTS - 1);
  assert.equal(reset.ghost, null);
  const oldDraft = { ...reset, steward: { ...reset.steward, draft: { policy: null, valves: [2, 0, 0], moves: 4 } } };
  assert.deepEqual(s.restore(oldDraft).steward.draft, { policy: 'main', valves: [2, 0, 0], moves: 1 });
});

test('both charter outcomes finish immediately and expose title, replay and replanning', () => {
  const play = (rule, permit, final = bankSide[2]) => [bankSide[0], [2, 1, 1], final]
    .reduce((state, units, turn) => use(tune(state, units), 'commit', turn), build(checkpoint(rule), permit));
  const perfect = play('bank', 'tank');
  const imperfect = play('boost', 'tank', [2, 0, 2]);
  assert.equal(perfect.result.live.passed, true);
  assert.equal(imperfect.result.live.passed, false);
  for (const state of [perfect, imperfect]) {
    assert.equal(state.stage, 'end');
    assert.equal(state.charterRead, true);
    assert.equal(s.primary(state), null);
    assert.equal(use(state, 'commit', 2), state);
    assert.equal(use(state, 'title').stage, 'title');
    assert.equal(use(state, 'again').stage, 'tender');
    const reopened = use(state, 'reopen');
    assert.equal(reopened.stage, 'steward');
    assert.equal(reopened.steward.committed.length, 0);
    assert.equal(reopened.forecasts, s.FORECASTS);
    assert.equal(use(state, 'refit').buffer, 'ridge');
  }
  assert.equal(s.charterRepair(perfect), null);
  assert.deepEqual(s.charterRepair(imperfect), { key: 'repairRedirect', station: 'orchard', n: 1, shift: 1 });
  const mainShort = boostSide.reduce((state, units, turn) => use(tune(state, units), 'commit', turn), build(checkpoint('boost'), 'tank'));
  assert.deepEqual(s.charterRepair(mainShort), { key: 'repairBackline', station: 'terrace', n: 1, shift: 3 });
  const fromReview = s.restore({ ...imperfect, stage: 'review', charterRead: false });
  assert.equal(fromReview.stage, 'end');
  assert.equal(fromReview.charterRead, true);
  assert.deepEqual(fromReview.result, imperfect.result);
});

test('the backline remains affordable to lay after earlier water is committed', () => {
  let state = build(checkpoint('boost'), 'tank');
  for (let turn = 0; turn < 2; turn++) state = use(tune(state, boostSide[turn]), 'commit', turn);
  state = s.elapse(state, 135_000);
  assert.equal(s.canBuyBackline(state), true);
  const bought = use(state, 'buy');
  assert.equal(bought.steward.committed, state.steward.committed);
  assert.equal(s.pipeStock(bought), 0);
  assert.equal(use(tune(bought, boostSide[2]), 'commit', 2).result.live.passed, true);
});

test('legacy saves retain the storage key and resume before the first live shift', () => {
  const base = checkpoint('boost');
  const old = { ...base, steward: undefined, neraChecked: undefined, plan: { permit: 'tank', policy: 'main' },
    forecast: { turn: 1, turns: [] }, forecasts: 2 };
  const resumed = s.restore(old);
  assert.equal(s.SAVE_KEY, 'intern-water:run:v1');
  assert.equal(resumed.steward.site, 'terrace');
  assert.equal(resumed.steward.committed.length, 0);
  assert.equal(resumed.forecast, null);
  assert.equal(resumed.forecasts, s.FORECASTS);
  const historic = s.restore({ ...old, stage: 'end' });
  assert.equal(historic.charterRead, true);
  assert.equal(s.primary(historic), null);
});

test('restoring a five-unit forecast trims the draft and refunds only the active forecast', () => {
  const first = use(tune(build(checkpoint(), 'tank'), bankSide[0]), 'commit', 0);
  const saved = tune(first, [2, 1, 2]);
  saved.forecasts = 1;
  saved.ghost = { ...s.currentShift(saved), sideGiven: [2, 1, 2], sideOver: 0, sideSpill: 0 };
  assert.equal(s.commitIssue(saved), 'commitOver');

  const restored = s.restore(JSON.parse(JSON.stringify(saved)));
  assert.deepEqual(restored.steward.committed, first.steward.committed);
  assert.deepEqual(restored.steward.draft, { policy: 'main', valves: [2, 1, 1], moves: 3 });
  assert.equal(restored.ghost, null);
  assert.equal(restored.forecasts, 2);
  assert.equal(s.canCommit(restored), true);
  assert.equal(use(restored, 'commit', 1).steward.committed.length, 2);
  assert.deepEqual(s.restore(restored), restored);
});

test('restoring caps each valve and the move count while preserving the starred allocation', () => {
  const first = use(tune(build(checkpoint('boost'), 'cross'), boostSide[0]), 'commit', 0);
  const saved = { ...first, forecasts: 1, steward: { ...first.steward,
    draft: { policy: 'local', valves: [9, 3, 2], moves: 4 } } };
  const restored = s.restore(saved);
  assert.deepEqual(restored.steward.draft, { policy: 'local', valves: [2, 1, 0], moves: 3 });
  assert.equal(restored.forecasts, 1);
  assert.equal(s.canCommit(restored), true);
});

test('restoring invalidates a stale forecast even when its draft is still legal', () => {
  const current = use(tune(build(checkpoint(), 'tank'), bankSide[0]), 'forecast');
  const stale = { ...current, ghost: { ...current.ghost, sideSpill: current.ghost.sideSpill + 1 } };
  const restored = s.restore(stale);
  assert.deepEqual(restored.steward.draft, current.steward.draft);
  assert.equal(restored.ghost, null);
  assert.equal(restored.forecasts, s.FORECASTS);

  const empty = use(build(checkpoint(), 'tank'), 'forecast');
  assert.deepEqual(s.restore(empty), empty);
});

test('elapsed time and a save round trip preserve every pending choice and refill a spent cap', () => {
  const ready = checkpoint();
  const clone = JSON.parse(JSON.stringify(ready));
  for (const span of [0, 44_999, 45_000, 120_000, 300_000, 3_600_000, 86_400_000]) {
    let open = ready;
    for (let now = 8_000; now < span; now += 8_000) open = s.elapse(open, now);
    open = s.elapse(open, span);
    const closed = s.elapse(clone, span);
    assert.deepEqual(closed, open);
    assert.equal(s.pipeStock(open), Math.min(s.PIPE_CAP, Math.floor(span / s.PIPE_PERIOD)));
    assert.equal(s.elapse(open, -1), open);
  }
  const atCap = s.elapse(ready, 3_600_000);
  const built = use(atCap, 'buy');
  assert.equal(s.pipeStock(built), 3);
  assert.equal(s.pipeStock(s.elapse(built, atCap.clock + 44_999)), 3);
  assert.equal(s.pipeStock(s.elapse(built, atCap.clock + 45_000)), 4);
  assert.equal(use(built, 'buy'), built);
  assert.equal(s.predict(built, { permit: 'tank', policy: 'main' }).passed, true);
  const pressured = checkpoint('boost');
  const risky = { permit: 'tank', policy: 'main' };
  assert.equal(s.predict(pressured, risky).total, 17);
  assert.equal(s.predict(use(s.elapse(pressured, 135_000), 'buy'), risky).total, 18);
});
