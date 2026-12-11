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
function tune(state, policy, skip) {
  const brief = s.shiftBrief(state);
  state = valve(state, 'main', policy);
  for (const [i, key] of s.LATERALS.entries()) {
    if (key !== skip) state = valve(state, key, brief.needs[i]);
  }
  return state;
}

test('forecasts spend one view, leave water untouched, and survive save/restore', () => {
  let state = build(checkpoint(), 'tank');
  const invalid = use(state, 'build', { from: 'token', to: 'orchard' });
  assert.equal(invalid, state);
  assert.equal(use(state, 'commit', 0), state);
  state = tune(state, 'main');
  for (let i = 0; i < s.FORECASTS; i++) {
    const draft = state.steward.draft;
    state = use(state, 'forecast');
    assert.equal(state.forecasts, s.FORECASTS - i - 1);
    assert.deepEqual(state.ghost, s.currentShift(state));
    assert.equal(state.steward.draft, draft);
    assert.deepEqual(state.steward.committed, []);
    assert.equal(use(state, 'forecast'), state);
    assert.deepEqual(s.restore(JSON.parse(JSON.stringify(state))), state);
    if (state.forecasts) state = tune(use(state, 'resetShift'), 'main');
  }
  const preview = state.ghost;
  const advanced = use(state, 'commit', 0);
  assert.equal(advanced.ghost, null);
  assert.deepEqual(advanced.steward.committed[0].row, preview);
  assert.equal(use(advanced, 'commit', 0), advanced);
  const tuned = tune(advanced, 'main');
  assert.equal(use(tuned, 'commit', 0), tuned);
  assert.equal(use(tuned, 'forecast'), tuned);
  assert.equal(build(advanced, 'cross'), advanced);
});

test('all three live shifts preserve reserve and causally distinguish lesson and construction', () => {
  const play = (rule, permit, skip = 'baths') => {
    let state = build(checkpoint(rule), permit);
    for (let turn = 0; turn < 3; turn++) state = use(tune(state, 'main', turn === 2 ? skip : null), 'commit', turn);
    return state;
  };
  const win = play('bank', 'tank');
  assert.equal(win.stage, 'end');
  assert.equal(win.charterRead, false);
  assert.equal(use(win, 'readCharter').charterRead, true);
  assert.deepEqual(win.result.live.turns.map(turn => turn.stock), [[2, 4, 0], [2, 3, 0], [2, 0, 0]]);
  assert.equal(win.result.held[1], 'heldCisternBank');
  assert.equal(win.result.neraHeld, true);
  const short = play('boost', 'tank');
  assert.equal(short.result.live.total, 17);
  assert.equal(short.stage, 'review');
  assert.equal(use(short, 'reopen').forecasts, s.FORECASTS);
  assert.equal(use(short, 'refit').buffer, 'ridge');
  const bypass = play('boost', 'cross');
  assert.equal(bypass.stage, 'end');
  assert.deepEqual(bypass.result.held, ['heldMain', 'heldCrossBoost']);
  assert.equal(bypass.result.neraHeld, true);
  assert.deepEqual(bypass.result.live.turns[2].sideGiven, [2, 0, 2]);
  assert.equal(play('boost', 'cross', 'orchard').stage, 'end');
  assert.equal(play('boost', 'cross', 'mill').stage, 'review');
});

test('a closure misallocation can be reset without refunding a forecast or changing committed water', () => {
  let state = build(checkpoint(), 'tank');
  for (let turn = 0; turn < 2; turn++) state = use(tune(state, 'main'), 'commit', turn);
  const committed = state.steward.committed;
  for (const key of s.LATERALS) state = valve(state, key, 2);
  assert.equal(s.currentShift(state).sideOver, 2);
  assert.equal(valve(state, 'main', 'main'), state);
  assert.equal(use(state, 'commit', 2), state);
  state = use(state, 'forecast');
  const reset = use(state, 'resetShift');
  assert.equal(reset.steward.committed, committed);
  assert.equal(reset.forecasts, s.FORECASTS - 1);
  assert.equal(reset.ghost, null);
  assert.equal(use(tune(reset, 'main', 'baths'), 'commit', 2).stage, 'end');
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
