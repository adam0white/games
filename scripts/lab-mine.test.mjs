import { test } from 'node:test';
import assert from 'node:assert/strict';
import { settings, firstSessions, silentPresses, afterEnd } from './lab-mine.mjs';

const run = (player, started, events, start = null) => ({ player, at: started, data: { started, start, events } });
const set = (t, name, from, to) => ({ t, type: 'setting', data: { name, from, to } });

test('settings: changers, changes, last pick per player, runs per value', () => {
  const runs = [
    run('a', 1000, [set(10, 'look', 'diner', 'comic'), set(20, 'look', 'comic', 'storybook')], { look: 'diner' }),
    run('b', 2000, [set(5, 'look', 'diner', 'comic')], { look: 'diner' }),
    run('a', 3000, [], { look: 'storybook' }),
  ];
  const between = [run('c', 500, [{ t: 0, type: 'setting', data: { id: 'sound', value: 'off', from: 'on', def: 'on' } }])];
  const out = settings(runs, between);
  assert.deepEqual(out.map(x => x.name), ['look', 'sound']);
  const look = out[0];
  assert.equal(look.changers, 2);
  assert.equal(look.changes, 3);
  assert.deepEqual(look.finalPick.sort(), [['comic', 1], ['storybook', 1]]);
  assert.deepEqual(look.runsWith, [['diner', 2], ['storybook', 1]]);
  assert.equal(out[1].changers, 1);
});

test('settings: nothing to report without setting events', () => {
  assert.deepEqual(settings([run('a', 0, [{ t: 0, type: 'serve', data: {} }])], []), []);
});

test('firstSessions: the earliest session of each player id, outcomes reached once each', () => {
  const r = (started, outcome, mode = 'night') => ({ data: { started, outcome, start: { mode } } });
  const out = firstSessions([
    { player: 'a', runs: [r(500, 'bank'), r(600, 'bank'), r(700, 'dawn')] },
    { player: 'a', runs: [r(100, 'rock')] },
    { player: 'b', runs: [r(200, 'bank', 'dare'), r(300, null)] },
    { player: 'c', runs: [] },
  ]);
  assert.equal(out.players, 2); assert.equal(out.oneRun, 1);
  assert.deepEqual(Object.fromEntries(out.reached), { rock: 1, bank: 1, unfinished: 1 });
  assert.deepEqual(Object.fromEntries(out.byMode), { night: 1, dare: 1 });
});

test('per device id: runs, sessions, days and outcomes, heaviest id first', async () => {
  const { perId } = await import('./lab-mine.mjs');
  const run = (player, session, started, outcome) => ({ player: player.padEnd(32, '0'), session, data: { started, outcome } });
  const day = Date.parse('2026-11-24T10:00:00Z');
  const rows = perId([run('aaaaaa', 's1', day, 'dawn'), run('aaaaaa', 's2', day + 864e5, 'rock'), run('aaaaaa', 's2', day + 864e5, 'rock'), run('bbbbbb', 's3', day, null)]);
  assert.deepEqual(rows.map(r => [r.id, r.runs, r.sessions, r.days]), [['aaaaaa', 3, 2, 2], ['bbbbbb', 1, 1, 1]]);
  assert.deepEqual(rows[0].outcomes, [['rock', 2], ['dawn', 1]]);
  assert.deepEqual(rows[1].outcomes, [['unfinished', 1]]);
});

test('firstSessions: ids that shared a tab are one browser; a carried save is not a fresh first session', async () => {
  const { firstSessions, freshStart } = await import('./lab-mine.mjs');
  const run = (started, start, outcome) => ({ data: { started, start, outcome } });
  const sessions = [
    { player: 'a', runs: [run(1, { night: 4 }, 'dawn')] },        // a carried save
    { player: 'b', runs: [run(5, { night: 1 }, 'rock')] },        // same tab as a: same browser, later
    { player: 'c', runs: [run(2, { night: 1 }, 'dawn'), run(3, { night: 1 }, 'rock')] },
    { player: 'd', runs: [run(4, { mode: 'endless' }, 'rock')] },
  ];
  const out = firstSessions(sessions, new Map([['s1', new Set(['a', 'b'])]]));
  assert.equal(out.players, 3, 'a and b are one browser');
  assert.equal(out.ids, 4);
  assert.equal(out.fresh.players, 2, 'c and d; a started at night 4');
  assert.deepEqual(Object.fromEntries(out.fresh.reached), { dawn: 1, rock: 2 });
  assert.equal(freshStart({ level: 18 }), false); assert.equal(freshStart({ level: 1 }), true); assert.equal(freshStart(undefined), true);
});

test('firstSessions: an id made by switching recording back on is not a new browser', () => {
  const r = (started, idFrom) => ({ data: { started, outcome: 'dawn', start: { night: 1 }, env: idFrom ? { idFrom } : { device: 'phone' } } });
  const out = firstSessions([{ player: 'a', runs: [r(100)] }, { player: 'b', runs: [r(900, 'switch')] }]);
  assert.equal(out.players, 1); assert.equal(out.switched, 1); assert.equal(out.fresh.players, 1);
  // Known bad case: if the filter were dropped, b would count as a second browser.
  assert.notEqual(out.players, 2);
||||||| parent of c5a380df (Lab miner: idle only for traced runs, button presses with no tap, choice after a run (lab-fsf))

test('silentPresses: a button press with no click after it is counted; a press then click is not', () => {
  const runs = [{ data: { trace: [[0, 'p', 'Brace', 'grip'], [100, 'p', 'Play', 'play'], [150, 'b', 'Play', 'play'], [3000, 'p', 'Brace', 'grip'], [5000, 'b', 'Brace', 'grip']] } }];
  assert.deepEqual(silentPresses(runs), [['Brace', 2]]);
});

test('afterEnd: a choice between runs is tied to the run of its session that ended just before', () => {
  const runs = [{ session: 's', data: { ended: 100, outcome: 'rock' } }, { session: 's', data: { ended: 500, outcome: 'dawn' } }, { session: 't', data: { ended: 50, outcome: 'bank' } }];
  const between = [{ session: 's', at: 600, data: { events: [{ type: 'share' }] } }, { session: 's', at: 200, data: { events: [{ type: 'retry' }] } }, { session: 'u', at: 1, data: { events: [{ type: 'menu' }] } }];
  assert.deepEqual(afterEnd(runs, between).sort(), [['dawn → share', 1], ['rock → retry', 1]]);
});
