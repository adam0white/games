// scripts/playtest-gate.mjs counts the stranger-playtest gate per channel from lab records (docs/playtest/README.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { gate, table } from './playtest-gate.mjs';

const T0 = Date.parse('2026-12-15T00:00:00Z'), H = 3600e3;
let n = 0;
const hex = () => (++n).toString(16).padStart(32, '0');
// One run record (a single final part) and, optionally, between-run events after it.
function play(list, { player, session = player, at, src, via, idFrom, mode = 'night', night = 1, seed = 7, outcome = 'rock', events = [] }) {
  const env = { device: 'phone', ...(src ? { src } : {}), ...(via ? { via } : {}), ...(idFrom ? { idFrom } : {}) };
  list.push({ v: 2, id: hex(), player, session, runId: hex(), game: 'lantern', kind: 'run', at,
    data: { format: 'kit-lab/1', part: 0, final: true, parts: 1, started: at, ended: at + 60e3, outcome, start: { mode, night, seed }, events: [], trace: [], env } });
  for (const e of events) list.push({ v: 2, id: hex(), player, session, runId: hex(), game: 'lantern', kind: 'run', at: at + 61e3,
    data: { format: 'kit-lab/1', started: at, ended: at, outcome: 'between-runs', start: null, events: [{ t: 0, ...e }], env } });
}
const P = k => k.padStart(32, 'a');

test('new browsers are counted per channel; untagged, old, excluded, switched and agent-only ids are not', () => {
  const r = [];
  play(r, { player: P('1'), at: T0 + H, src: 'pmg', outcome: 'dawn', events: [{ type: 'dare_send', data: {} }, { type: 'ask', data: { q: 'almostStop', a: 'rocks', skipped: false, after: 'dawn' } }] });
  play(r, { player: P('2'), at: T0 + 2 * H, src: 'pmg' });
  play(r, { player: P('3'), at: T0 + 2 * H, src: 'fw', outcome: 'dawn' });
  play(r, { player: P('4'), at: T0 + 3 * H }); // untagged: the owner's usual device
  play(r, { player: P('5'), at: T0 - 5 * H, src: 'pmg' }); // seen before the gate opened
  play(r, { player: P('6'), at: T0 + 4 * H, src: 'pmg' }); // on the exclude list
  play(r, { player: P('7'), at: T0 + 4 * H, src: 'pmg', idFrom: 'switch' });
  // An old id and a new one in one tab session: one browser, first seen before the gate.
  play(r, { player: P('8'), session: 's8', at: T0 - H, src: 'wg' }); play(r, { player: P('9'), session: 's8', at: T0 + 5 * H, src: 'wg' });
  // A friend's dare from browser 1 (same seed), a day later: a tied recommendation for pmg; a dare arrival is not a start.
  play(r, { player: P('a'), at: T0 + 26 * H, src: 'friend', via: 'pmg', mode: 'dare', seed: 7 });
  // A friend's link 9 days after the sharer's first session: too late.
  play(r, { player: P('b'), at: T0 + 9 * 24 * H, src: 'friend', via: 'pmg' });
  // A night-4 save carried into a tagged visit is not a fresh start.
  play(r, { player: P('c'), at: T0 + 6 * H, src: 'fw', night: 4 });
  // A launch from the home screen with fresh storage (a new id whose first record says src=home): a returning player, not new.
  play(r, { player: P('d'), at: T0 + 7 * H, src: 'home', outcome: 'dawn' });
  const g = gate(r, { opens: '2026-12-15T00:00:00Z', sent: { pmg: 1, fw: 3 }, exclude: [P('6')] });
  const pmg = g.rows.find(x => x.channel === 'pmg'), fw = g.rows.find(x => x.channel === 'fw'), wg = g.rows.find(x => x.channel === 'wg');
  assert.deepEqual(pmg, { channel: 'pmg', sent: 1, starts: 2, dawn1: 1, dares: 0, shares: 1, recs: 1, recBy: 1, recByUpper: false, asked: 1 });
  assert.deepEqual(fw, { channel: 'fw', sent: 3, starts: 1, dawn1: 1, dares: 0, shares: 0, recs: 0, recBy: 0, recByUpper: false, asked: 0 });
  assert.equal(wg.starts, 0, 'an id that churned in a tab seen before the gate is not new');
  assert.equal(g.total.starts, 3);
  assert.ok(!g.rows.some(x => x.channel === 'home'), 'home is never a channel');
  assert.deepEqual(g.answers, [{ channel: 'pmg', after: 'dawn', a: 'rocks' }]);
  assert.match(g.verdict.finish, /^waiting: 3 of 10/);
  assert.match(table([...g.rows, g.total]), /^channel\s+sent\s+starts\s+dawn1/);
});

test('the two-stage verdicts at 10 and 29', () => {
  const run = (dawns, shares) => {
    const r = [];
    for (let i = 0; i < 29; i++) play(r, { player: P(`f${i.toString(16)}`), at: T0 + i * H, src: 'fw', outcome: i < dawns ? 'dawn' : 'rock', seed: 100 + i, events: i < shares ? [{ type: 'dare_send', data: {} }] : [] });
    return r;
  };
  const first10 = r => r.filter(x => x.data.outcome !== 'between-runs').slice(0, 10).flatMap(x => r.filter(y => y.player === x.player));
  assert.match(gate(first10(run(1, 1)), { opens: '2026-12-15' }).verdict.finish, /^STOP at 10: 1 of 10/);
  assert.match(gate(first10(run(2, 0)), { opens: '2026-12-15' }).verdict.recommend, /^STOP at 10: none of the first 10 shared/);
  assert.match(gate(first10(run(2, 1)), { opens: '2026-12-15' }).verdict.finish, /^continue: 2 of the first 10/);
  assert.match(gate(run(6, 3), { opens: '2026-12-15' }).verdict.finish, /^PASS at 29: 6 of 29/);
  assert.match(gate(run(5, 3), { opens: '2026-12-15' }).verdict.finish, /^FAIL at 29: 5 of 29/);
  // Four tied dare recommendations from four sharers pass; untied ones are an upper bound.
  const r = run(6, 4);
  for (let i = 0; i < 4; i++) play(r, { player: P(`d${i}`), at: T0 + 30 * H + i, src: 'friend', via: 'fw', mode: 'dare', seed: 100 + i });
  assert.match(gate(r, { opens: '2026-12-15' }).verdict.recommend, /^PASS at 29: 4 recommending players$/);
  const u = run(6, 4);
  for (let i = 0; i < 4; i++) play(u, { player: P(`e${i}`), at: T0 + 30 * H + i, src: 'friend', via: 'fw' });
  assert.match(gate(u, { opens: '2026-12-15' }).verdict.recommend, /^PASS at 29: at most 4 recommending players/);
});

test('with a frozen build named, first sessions on other builds are left out and counted', () => {
  const r = [];
  play(r, { player: P('1'), at: T0 + H, src: 'fw' }); r.at(-1).build = { a: 'pt1' };
  play(r, { player: P('2'), at: T0 + H, src: 'fw' }); r.at(-1).build = { a: 'pt1.1' };
  play(r, { player: P('3'), at: T0 + H, src: 'fw' }); r.at(-1).build = {};
  const g = gate(r, { opens: '2026-12-15', build: 'pt1' });
  assert.equal(g.total.starts, 2); assert.equal(g.otherBuild, 1);
});
