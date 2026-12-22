import assert from 'node:assert/strict';
import { start, play, evening, reply, trust, danger, site, payday, save, replay, affordable, BONUS, PRICE } from './sim.js';
import { standing } from './people.js';

// Hand-worked rules. Each case sets up one evening and states what must follow.
const camp = { job: 'camp' }, all = job => [0, 1, 2, 3].map(() => ({ job }));
const fresh = (over = {}) => { const s = start({ level: 1, seed: 2 }); s.crews.forEach(c => { c.streak = 0; }); return Object.assign(s, over); };

// Same setup, same line. The daily is one seed and one middle line for everybody.
assert.deepEqual(start({ level: 3, seed: 7 }), start({ level: 3, seed: 7 }));
const day = start({ day: '2026-12-22' });
assert.deepEqual(day, start({ day: '2026-12-22', level: 5, gear: 'cook', trust: [.7, .7, .7, .7] }));
assert.ok(day.setup.level >= 1 && day.setup.level <= 4);
assert.notDeepEqual(day.sky.join() + day.setup.seed, start({ day: '2026-12-23' }).sky.join() + start({ day: '2026-12-23' }).setup.seed);
assert.throws(() => start({ level: 9 }));
assert.throws(() => start({ trust: [.5, .5, .5, .95] }));

// Human Framework holds the memory: a kept word raises trust, a broken one
// lowers it further than a kept one raised it, and the order of events matters.
const base = standing(0, .5, []);
assert.ok(Math.abs(base - .5) < 1e-9);
assert.ok(Math.abs(standing(0, .5, ['k:rest']) - .55) < .01);
assert.ok(Math.abs(standing(0, .5, ['b']) - .375) < .01);
assert.ok(standing(0, .5, ['b', 'b']) < standing(0, .5, ['b']));
assert.ok(standing(0, .5, ['-0.5']) < base && standing(0, .5, ['+0.3']) > base);

// A rested gang on its own trade says yes. The same gang, five nights in, says no.
let s = fresh();
assert.equal(reply(s, 0, { job: 'track' }).verdict, 'assented');
s.crews[0].streak = 5; s.crews[0].energy = 1;
assert.notEqual(reply(s, 0, { job: 'track' }).verdict, 'assented');

// Conviction is the foreman's own. Hale will not work for a company that owes
// his gang, however it is put. Insisting never turns a refusal.
s = fresh(); s.crews[1].owed = 'rest';
for (const order of [{ job: 'bridge' }, { job: 'bridge', promise: 'pay' }, { job: 'bridge', insist: true }])
  assert.equal(reply(s, 1, order).action, 'camp', JSON.stringify(order));
// Danger: a wet bridge without lamps. Lamps remove it.
s = fresh(); s.sky[0] = 'rain';
assert.equal(danger(s, 'bridge'), true);
assert.equal(reply(s, 1, { job: 'bridge' }).action, 'camp');
assert.equal(danger({ ...s, lamps: true }, 'bridge'), false);
assert.equal(reply({ ...s, lamps: true }, 1, { job: 'bridge' }).verdict, 'assented');
assert.equal(danger(fresh({ sky: ['storm'] }), 'track'), true);

// A night off, promised and given, is a kept promise.
s = fresh(); s.crews[0].rest = true;
let n = play(s, { orders: [camp, camp, camp, camp] });
assert.equal(n.crews[0].ledger.at(-1), 'k:rest');
assert.equal(n.tally.kept, 1); assert.equal(n.crews[0].rest, false);
assert.ok(trust(n, 0) > trust(s, 0));
// Promised and not given, it is broken: they are owed, and every tent hears.
n = play(s, { orders: [{ job: 'track' }, camp, camp, camp] });
assert.equal(n.last.said[0].job, 'track');
assert.equal(n.crews[0].owed, 'rest'); assert.equal(n.tally.broken, 1);
assert.ok(n.crews[0].ledger.includes('b'));
for (const i of [1, 2, 3]) { assert.deepEqual(n.crews[i].ledger, ['-0.3']); assert.ok(trust(n, i) < .5); }
// One night in camp makes a broken rest good.
const mended = play(n, { orders: [camp, camp, camp, camp] });
assert.equal(mended.crews[0].owed, '');

// Payday is every third night. A bonus is paid if the coin is there.
assert.deepEqual([0, 1, 2, 3, 4, 5].map(payday), [false, false, true, false, false, true]);
s = fresh({ night: 2 }); s.crews[2].pay = 1; s.coin = 5;
n = play(s, { orders: all('camp') });
assert.equal(n.coin, 5 - BONUS); assert.equal(n.crews[2].ledger.at(-1), 'k:pay'); assert.equal(n.tally.kept, 1);
s.coin = 1;
n = play(s, { orders: all('camp') });
assert.equal(n.coin, 1); assert.equal(n.crews[2].owed, 'pay'); assert.equal(n.tally.broken, 1);
assert.deepEqual(n.crews[0].ledger, ['-0.3']);
// A broken bonus is settled with coin, and only when there is one to settle.
assert.equal(affordable(n, { orders: all('camp'), settle: [2] }), false);
n.coin = PRICE.settle;
assert.equal(evening(n, { orders: all('camp'), settle: [2] }).crews[2].owed, '');
assert.equal(evening(n, { orders: all('camp'), settle: [2] }).coin, 0);
assert.equal(affordable(n, { orders: all('camp'), settle: [0] }), false);
// A bonus promised on payday itself waits for the next one.
s = fresh({ night: 2 }); s.crews[0].streak = 3;
assert.equal(reply(s, 0, { job: 'track', promise: 'pay' }).verdict, 'assented');
n = play(s, { orders: [{ job: 'track', promise: 'pay' }, camp, camp, camp] });
assert.equal(n.crews[0].pay, 1); assert.equal(n.coin, s.coin); assert.equal(n.tally.kept, 0);

// When the works close, a bonus still promised is paid or broken, and the gang remembers which.
s = fresh({ night: 7 }); s.crews[2].pay = 1; s.coin = BONUS;
n = play(s, { orders: all('camp') });
assert.equal(n.outcome, 'lost'); assert.equal(n.crews[2].ledger.at(-1), 'k:pay'); assert.ok(trust(n, 2) > .5);
s.coin = 0;
n = play(s, { orders: all('camp') });
assert.equal(n.crews[2].ledger.at(-1), 'b'); assert.ok(trust(n, 2) < .5); assert.deepEqual(n.crews[0].ledger, ['-0.3']);

// An evening at a gang's fire costs nothing and they remember it.
s = fresh();
n = play(s, { orders: all('camp'), fire: 3 });
assert.equal(n.coin, s.coin); assert.ok(trust(n, 3) > trust(s, 3)); assert.equal(trust(n, 0), trust(s, 0));
assert.deepEqual(n.last.events[0], ['fire', 3]);
assert.throws(() => play(s, { orders: all('camp'), fire: 4 }));

// The works: three with the platelayers' own trade, two without, capped by rails.
s = fresh();
n = play(s, { orders: [{ job: 'track' }, { job: 'track' }, camp, camp] });
assert.equal(n.works[0].done, 5); assert.equal(n.rails, s.rails - 5);
s.rails = 1;
assert.equal(play(s, { orders: [{ job: 'track' }, camp, camp, camp] }).works[0].done, 1);
// Hauliers bring five rails, anybody else three.
s = fresh();
n = play(s, { orders: [{ job: 'haul' }, camp, camp, { job: 'haul' }] });
assert.equal(n.rails, s.rails + 8);
// Sites are fixed at dusk: work finished tonight does not spill onto the next stretch.
s = fresh(); s.works[0].done = 8; s.rails = 20;
n = play(s, { orders: [{ job: 'track' }, { job: 'track' }, camp, camp] });
assert.equal(n.works[0].done, 10); assert.equal(n.works[2].done, 0); assert.equal(n.coin, s.coin + 2);
// Rock nobody has timbered cannot be ordered cut as safe work.
s = start({ level: 2, seed: 2 }); s.crews.forEach(c => { c.streak = 0; });
assert.equal(site(s, 'tunnel'), -1); assert.equal(danger(s, 'tunnel'), true);
n = play(s, { orders: [camp, camp, { job: 'shore' }, camp] });
assert.equal(n.works[1].shored, true); assert.equal(danger(n, 'tunnel'), false);

// A different equally skilled job must not send the crew back to the first one.
s = start({ level: 2, seed: 1 });
for (const job of ['track', 'bridge', 'track']) {
  const r = reply(s, 3, { job });
  assert.equal(r.plan, job);
  assert.equal(r.action, job);
  n = play(s, { orders: [camp, camp, camp, { job }] });
  assert.equal(n.works[site(s, job)].done, 2);
}

// Bracing tonight protects tomorrow. Only buying timber protects tonight.
s = start({ level: 2, seed: 4 });
const cut = { job: 'tunnel', promise: 'pay' };
for (const job of ['camp', 'shore']) {
  n = play(s, { orders: [{ job }, camp, cut, camp] });
  assert.equal(n.last.said[2].hurt, true);
}
assert.equal(play(s, { orders: [camp, camp, cut, camp], buy: ['timber'] }).last.said[2].hurt, false);

// Illegal evenings are refused before anything changes.
s = fresh();
for (const move of [{ orders: [camp, camp, camp] }, { orders: all('dig') }, { orders: all('camp'), buy: ['rails', 'rails'] },
  { orders: [{ job: 'camp', insist: true }, camp, camp, camp] }, { orders: all('tunnel') }])
  assert.equal(affordable(s, move), false, JSON.stringify(move));
assert.equal(affordable({ ...s, coin: 1 }, { orders: all('camp'), buy: ['rails'] }), false);
assert.throws(() => play({ ...s, outcome: 'won' }, { orders: all('camp') }));

// A save is the setup and the moves, and replays to the same line.
n = play(play(fresh(), { orders: all('camp'), fire: 1 }), { orders: [{ job: 'track' }, camp, camp, { job: 'haul' }], buy: ['rails'] });
const saved = JSON.parse(JSON.stringify(save(n)));
assert.deepEqual(Object.keys(saved), ['v', 'setup', 'moves']);
assert.throws(() => replay({ v: 2, moves: [] }));
assert.deepEqual(replay(save(start())), start());

// Each puzzle has a clean solution, even without visits. Sending everyone
// straight to the track fails. The orders are in the order shown on the page.
const track = { job: 'track' }, bridge = { job: 'bridge' }, tunnel = { job: 'tunnel' };
const bonus = order => ({ ...order, promise: 'pay' });
const span = { orders: [bridge, bonus(bridge), bridge, bridge] };
for (const [puzzle, moves] of [
  ['delivery', [{ orders: [track, { job: 'haul' }, bonus(track), track] }]],
  ['downpour', [span, { orders: [track, camp, bonus(track), track] }]],
  ['rock', [{ orders: [track, track, tunnel, bonus(track)], buy: ['timber'] },
    { orders: [bonus(tunnel), tunnel, tunnel, camp] }]],
  ['crossing', [span, { orders: [track, { job: 'shore', promise: 'rest' }, bonus(track), track], buy: ['rails'] },
    { orders: [tunnel, camp, { ...tunnel, promise: 'rest' }, tunnel] }]],
]) {
  const root = start({ puzzle });
  const solved = moves.reduce(play, root);
  assert.equal(solved.outcome, 'won', puzzle);
  assert.equal(solved.tally.broken + solved.tally.pushed + solved.tally.hurt, 0);
  assert.deepEqual(replay(JSON.parse(JSON.stringify(save(solved)))), solved);
  let missed = root;
  while (!missed.outcome) missed = play(missed, { orders: all(site(missed, 'track') < 0 ? 'camp' : 'track') });
  assert.equal(missed.outcome, 'lost');
}
console.log('rules ok');
