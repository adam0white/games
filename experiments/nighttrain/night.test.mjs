import assert from 'node:assert/strict';
import { start, play, evening, lines, puzzles, finished } from './sim.js';
import { BOTS, choose } from './bots.js';
import { shift, frame, railhead, layout } from './night.js';

// The night on screen must add up to what the rules did. Beats are replayed
// here by hand, not with frame(), and frame() is then held to the same sums.
const seen = {};
function check(s, next, plan) {
  const works = structuredClone(s.works), counts = { built: 0, kept: 0, broke: 0, hurt: 0 }, outs = [0, 0, 0, 0];
  let rails = s.rails, crew = -1, from = 0;
  for (const b of plan.beats) {
    seen[b.kind + (b.why || '')] = (seen[b.kind + (b.why || '')] || 0) + 1;
    assert.ok(b.from >= from && b.to > b.from && b.to <= plan.length, 'beats run in order inside the night');
    from = b.from;
    if (b.kind in counts) counts[b.kind]++;
    if (['built', 'kept', 'broke'].includes(b.kind)) continue;
    assert.ok(b.crew >= crew, 'crews work in turn'); crew = b.crew;
    const r = next.last.said[b.crew];
    assert.equal(b.job, r.idle ? r.action : r.job);
    // Whoever turned back is seen going out, with the reason; nobody else is.
    if (r.idle) assert.deepEqual([b.kind, b.why], ['idle', r.idle]);
    outs[b.crew] += b.out;
    if (b.kind === 'work') {
      assert.equal(works[b.site].kind, b.job === 'track' ? 'plain' : b.job);
      assert.equal(works[b.site].done, b.before);
      works[b.site].done += b.out; assert.equal(works[b.site].done, b.after);
      if (b.job === 'track') rails -= b.out;
    } else if (b.kind === 'haul') rails += b.out;
    else if (b.kind === 'brace') works[b.site].shored = true;
    else assert.equal(b.out, 0);
  }
  const events = kind => next.last.events.filter(e => e[0] === kind).length;
  assert.equal(crew, 3);
  assert.deepEqual(works.map(w => w.done), next.works.map(w => w.done));
  assert.equal(rails, next.rails);
  assert.deepEqual(outs, next.last.said.map(r => r.out));
  assert.deepEqual(counts, { built: events('built'), kept: events('kept'), broke: events('broke'), hurt: next.last.said.filter(r => r.hurt).length });
  assert.ok(plan.length <= 5.0001 && plan.length > 1);
  assert.equal(plan.dawn.after, railhead(next.works));
  const last = frame(plan, plan.length), first = frame(plan, 0);
  assert.deepEqual(last.works.map(w => Math.round(w.done * 1e6) / 1e6), next.works.map(w => w.done));
  assert.deepEqual(last.works.map(w => w.shored), next.works.map(w => w.shored));
  assert.ok(Math.abs(last.rails - next.rails) < 1e-6 && Math.abs(last.head - plan.dawn.after) < 1e-9);
  assert.ok(first.crews.every(c => c.out === 0) && last.crews.every(c => c.out < 1e-9), 'everybody starts and ends in camp');
  assert.equal(first.head, plan.dawn.before);
}
function night(s, move) {
  const next = play(s, move), eve = evening(s, move), a = shift(eve, next);
  check(eve, next, a);
  // The state before shopping gives the same picture of the same night.
  const b = shift(s, next);
  assert.deepEqual(b.beats, a.beats); assert.deepEqual(b.begin, a.begin); assert.equal(b.length, a.length);
  return next;
}

let nights = 0;
const setups = [1, 2].flatMap(rules => [...lines.flatMap((_, level) => [1, 2, 3].map(seed => ({ level, seed, rules }))), ...puzzles.map(p => ({ puzzle: p.id, rules }))]);
for (const setup of setups) for (const bot of BOTS) {
  let s = start(setup);
  while (!s.outcome) { s = night(s, choose(s, bot)); nights++; }
}
// Nobody is sent for nothing by the bots under rules 2, so send them here: no rails, then timber already up.
let s = start({ level: 0, seed: 1 }); s.crews.forEach(c => { c.streak = 0; }); s.rails = 0;
s = night(s, { orders: [0, 1, 2, 3].map(() => ({ job: 'track' })) });
assert.deepEqual(s.last.said.map(r => r.idle), ['rails', 'rails', 'rails', 'rails']);
s = start({ level: 2, seed: 1 }); s.crews.forEach(c => { c.streak = 0; });
s = night(s, { orders: [0, 1, 2, 3].map(() => ({ job: 'shore' })) });
assert.ok(s.last.said.some(r => r.idle === 'braced'));
for (const kind of ['work', 'haul', 'brace', 'idle', 'camprest', 'camprefused', 'camphurt', 'hurt', 'built', 'kept', 'broke']) assert.ok(seen[kind], 'no night showed ' + kind);

// Timber from the shop and a cut on the same night, which no bot tries.
const camp = { job: 'camp' };
s = start({ level: 2, seed: 1 }); s.crews.forEach(c => { c.streak = 0; });
s = night(s, { orders: [camp, camp, { job: 'tunnel' }, camp], buy: ['timber'] });
assert.equal(s.works[1].done, 3); assert.ok(s.works[1].shored);
// Three crews on one stretch stack in turn; the last finds it finished.
s = start({ level: 0, seed: 1 }); s.crews.forEach(c => { c.streak = 0; }); s.works[0].done = 6;
const crowd = play(s, { orders: [0, 1, 2, 3].map(() => ({ job: 'track' })) }), plan = shift(s, crowd);
check(s, crowd, plan);
assert.equal(plan.beats[0].before, 6); assert.equal(plan.beats[1].before, plan.beats[0].after);

// A quiet night is short. The parts of the line meet end to end.
const quiet = start({ level: 0, seed: 1 });
assert.ok(shift(quiet, play(quiet, { orders: [camp, camp, camp, camp] })).length < 2.5);
assert.deepEqual(layout(quiet, 0, 3).map(p => p.map(Math.round)), [[0, 1], [1, 2], [2, 3]]);
// Half a bridge carries no train, and rails beyond it do not count.
assert.equal(railhead([{ kind: 'plain', need: 10, done: 10 }, { kind: 'bridge', need: 10, done: 9 }, { kind: 'plain', need: 20, done: 20 }]), .25);
assert.ok(!finished(quiet) && railhead(quiet.works) === 0);

// A known bad night must fail: one yard too many, or one beat lost.
const more = structuredClone(plan); more.beats[0].out++;
assert.throws(() => check(s, crowd, more));
const lost = structuredClone(plan); lost.beats.splice(1, 1);
assert.throws(() => check(s, crowd, lost));
console.log('night: ' + nights + ' bot nights add up', JSON.stringify(seen));
